import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { CalendarViewConfigSchema, planMerge, type CalendarViewConfig, type CalendarViewConfigInput, type MergePlan } from '@sc/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { savedViews, userIdentities, users } from './schema.ts';

const ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789'; // no 0/1/l to avoid confusion

/** 14 chars from a 33-char alphabet ≈ 70 bits: unguessable public id. */
export function newSlug(length = 14): string {
  const bytes = randomBytes(length);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

export function newEditToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function tokenMatches(token: string | undefined | null, hash: string): boolean {
  if (!token) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface ViewRecord {
  slug: string;
  name: string;
  color: string | null;
  config: CalendarViewConfig;
  userId: string | null;
  /** Merged into the programme (#10): still served, listed under « Anciens flux ». */
  legacy: boolean;
  createdAt: string;
  updatedAt: string;
}

type Row = typeof savedViews.$inferSelect;

function toRecord(row: Row): ViewRecord {
  return {
    slug: row.slug,
    name: row.name,
    color: row.color,
    config: CalendarViewConfigSchema.parse(row.config),
    userId: row.userId,
    legacy: row.legacy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createView(
  db: Db,
  input: { name: string; color?: string | null; config: CalendarViewConfigInput; userId?: string | null },
): Promise<{ view: ViewRecord; editToken: string }> {
  const config = CalendarViewConfigSchema.parse(input.config);
  const editToken = newEditToken();
  const [row] = await db
    .insert(savedViews)
    .values({
      slug: newSlug(),
      name: input.name.slice(0, 80),
      color: input.color ?? null,
      config,
      editTokenHash: hashToken(editToken),
      userId: input.userId ?? null,
    })
    .returning();
  return { view: toRecord(row!), editToken };
}

export async function getView(db: Db, slug: string, opts: { touch?: boolean } = {}): Promise<ViewRecord | null> {
  const [row] = await db.select().from(savedViews).where(eq(savedViews.slug, slug)).limit(1);
  if (!row) return null;
  if (opts.touch) {
    // cheap "last used" signal, at most once per hour per view
    await db
      .update(savedViews)
      .set({ lastAccessedAt: sql`now()` })
      .where(and(eq(savedViews.id, row.id), sql`(${savedViews.lastAccessedAt} is null or ${savedViews.lastAccessedAt} < now() - interval '1 hour')`));
  }
  return toRecord(row);
}

export interface Actor {
  editToken?: string | null;
  userId?: string | null;
}

async function authorize(db: Db, slug: string, actor: Actor, opts: { lock?: boolean } = {}): Promise<Row | null> {
  const query = db.select().from(savedViews).where(eq(savedViews.slug, slug)).limit(1);
  const [row] = opts.lock ? await query.for('update') : await query;
  if (!row) return null;
  const isOwner = actor.userId != null && row.userId === actor.userId;
  if (isOwner || tokenMatches(actor.editToken, row.editTokenHash)) return row;
  throw new ViewForbiddenError();
}

export class ViewForbiddenError extends Error {
  constructor() {
    super('forbidden');
  }
}

/** The request is based on a stale state (e.g. keeping a calendar already merged into another programme). */
export class ViewConflictError extends Error {
  constructor(message = 'conflict') {
    super(message);
  }
}

export async function updateView(
  db: Db,
  slug: string,
  actor: Actor,
  patch: { name?: string; color?: string | null; config?: CalendarViewConfigInput },
): Promise<ViewRecord | null> {
  const row = await authorize(db, slug, actor);
  if (!row) return null;
  const [updated] = await db
    .update(savedViews)
    .set({
      ...(patch.name != null ? { name: patch.name.slice(0, 80) } : {}),
      ...(patch.color !== undefined ? { color: patch.color } : {}),
      ...(patch.config ? { config: CalendarViewConfigSchema.parse(patch.config) } : {}),
      updatedAt: sql`now()`,
    })
    .where(eq(savedViews.id, row.id))
    .returning();
  return toRecord(updated!);
}

export async function deleteView(db: Db, slug: string, actor: Actor): Promise<boolean> {
  const row = await authorize(db, slug, actor);
  if (!row) return false;
  await db.delete(savedViews).where(eq(savedViews.id, row.id));
  return true;
}

export async function listUserViews(db: Db, userId: string): Promise<ViewRecord[]> {
  const rows = await db.select().from(savedViews).where(eq(savedViews.userId, userId)).orderBy(desc(savedViews.updatedAt));
  return rows.map(toRecord);
}

/**
 * Attach anonymous views (proved by their edit token) to an account, typically
 * right after the first login on a device. Returns the slugs actually claimed.
 */
export async function claimViews(db: Db, userId: string, items: Array<{ slug: string; editToken: string }>): Promise<string[]> {
  const claimed: string[] = [];
  for (const item of items.slice(0, 50)) {
    const [row] = await db.select().from(savedViews).where(eq(savedViews.slug, item.slug)).limit(1);
    if (!row || !tokenMatches(item.editToken, row.editTokenHash)) continue;
    if (row.userId && row.userId !== userId) continue;
    await db.update(savedViews).set({ userId, updatedAt: sql`now()` }).where(eq(savedViews.id, row.id));
    claimed.push(row.slug);
  }
  return claimed;
}

export interface MergeResult extends Pick<MergePlan, 'overflow' | 'alreadyPresent'> {
  /** The programme, same slug (its /ics/<slug>.ics URL does not change). */
  view: ViewRecord;
  /** Calendars turned into legacy feeds. */
  legacy: string[];
  /** Calendars not merged, so that a device with a stale list can catch up (drop or flag them). */
  skipped: Array<{ slug: string; reason: 'missing' | 'legacy' }>;
}

/**
 * Merge calendars into one programme (#10), atomically: every calendar is proved
 * by its edit token or owned by the session (SEC-13), else nothing changes. The
 * others keep their rules and stay served, flagged `legacy`; rules beyond the
 * 30-rule cap are reported, never dropped (SEC-14). Calendars already gone or
 * already legacy are skipped and reported. Keeping a legacy calendar is refused
 * (ViewConflictError): it would move the programme to another URL. Returns null
 * if the kept calendar does not exist.
 */
export async function mergeViews(
  db: Db,
  input: { userId?: string | null; keep: { slug: string; editToken?: string | null }; others: Array<{ slug: string; editToken?: string | null }> },
): Promise<MergeResult | null> {
  const refs = [input.keep, ...input.others.slice(0, 50)];
  const tokens = new Map<string, string | null | undefined>();
  for (const ref of refs) if (!tokens.has(ref.slug)) tokens.set(ref.slug, ref.editToken);

  return db.transaction(async (tx) => {
    // library boundary: Drizzle's transaction type, used as a Db (same API)
    const t = tx as unknown as Db;
    // rows locked in slug order, so that two concurrent merges cannot deadlock
    const rows = new Map<string, Row | null>();
    for (const slug of [...tokens.keys()].sort()) {
      rows.set(slug, await authorize(t, slug, { userId: input.userId, editToken: tokens.get(slug) }, { lock: true }));
    }

    const kept = rows.get(input.keep.slug);
    if (!kept) return null;
    if (kept.legacy) throw new ViewConflictError('kept calendar is already merged into a programme');

    const others: Row[] = [];
    const skipped: MergeResult['skipped'] = [];
    for (const slug of new Set(input.others.slice(0, 50).map((o) => o.slug))) {
      if (slug === kept.slug) continue;
      const row = rows.get(slug);
      if (!row) skipped.push({ slug, reason: 'missing' });
      else if (row.legacy) skipped.push({ slug, reason: 'legacy' });
      else others.push(row);
    }

    const plan = planMerge(
      CalendarViewConfigSchema.parse(kept.config),
      others.map((r) => ({ slug: r.slug, config: CalendarViewConfigSchema.parse(r.config) })),
    );
    const [updated] = await t
      .update(savedViews)
      .set({ config: CalendarViewConfigSchema.parse(plan.config), updatedAt: sql`now()` })
      .where(eq(savedViews.id, kept.id))
      .returning();
    for (const row of others) {
      await t.update(savedViews).set({ legacy: true, updatedAt: sql`now()` }).where(eq(savedViews.id, row.id));
    }
    return { view: toRecord(updated!), legacy: others.map((r) => r.slug), skipped, overflow: plan.overflow, alreadyPresent: plan.alreadyPresent };
  });
}

export interface UserRecord {
  id: string;
  displayName: string;
  avatarUrl: string | null;
}

export async function upsertUserFromIdentity(
  db: Db,
  identity: { provider: 'discord' | 'google'; providerUserId: string; displayName: string; avatarUrl?: string | null; email?: string | null },
): Promise<UserRecord> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const [link] = await t
      .select({ userId: userIdentities.userId })
      .from(userIdentities)
      .where(and(eq(userIdentities.provider, identity.provider), eq(userIdentities.providerUserId, identity.providerUserId)))
      .limit(1);
    if (link) {
      const [u] = await t
        .update(users)
        .set({ displayName: identity.displayName, avatarUrl: identity.avatarUrl ?? null, lastLoginAt: sql`now()` })
        .where(eq(users.id, link.userId))
        .returning();
      return { id: u!.id, displayName: u!.displayName, avatarUrl: u!.avatarUrl };
    }
    const [u] = await t.insert(users).values({ displayName: identity.displayName, avatarUrl: identity.avatarUrl ?? null }).returning();
    await t.insert(userIdentities).values({
      provider: identity.provider,
      providerUserId: identity.providerUserId,
      userId: u!.id,
      email: identity.email ?? null,
    });
    return { id: u!.id, displayName: u!.displayName, avatarUrl: u!.avatarUrl };
  });
}
