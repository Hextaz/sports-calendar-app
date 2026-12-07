import { createHash } from 'node:crypto';
import {
  NormalizedEventInputSchema,
  type Coverage,
  type NormalizedEvent,
  type NormalizedEventInput,
  type ParticipantInput,
} from '@sc/shared';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import { applyOrganizationMap } from './seed/index.ts';
import { competitions, disciplines, eventParticipants, events, participants, series } from './schema.ts';

export interface UpsertResult {
  fetched: number;
  inserted: number;
  updated: number;
  unchanged: number;
  cancelled: number;
  invalid: number;
  warnings: string[];
}

const CHUNK = 500;

function chunks<T>(arr: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Fields that change what a calendar app displays. Any change here bumps
 * ics_sequence so subscribed calendars replace their copy.
 */
export function contentHash(ev: NormalizedEvent): string {
  const payload = {
    title: ev.title,
    status: ev.status,
    startAt: new Date(ev.startAt).toISOString(),
    endAt: ev.endAt ? new Date(ev.endAt).toISOString() : null,
    timeTbd: ev.timeTbd,
    kind: ev.kind,
    tags: [...ev.tags].sort(),
    venue: ev.venue ?? null,
    url: ev.url ?? null,
    streams: ev.streams.map((s) => s.url).sort(),
    slots: [...ev.slots]
      .sort((a, b) => a.slot - b.slot)
      .map((s) => [
        s.slot,
        s.participant?.externalId ?? null,
        s.participant?.name ?? null,
        s.participant?.shortName ?? null,
        s.label ?? null,
        s.score ?? null,
      ]),
    parent: ev.parentExternalId ?? null,
    competition: ev.competition.externalId,
    competitionName: ev.competition.name,
    seriesName: ev.series.name,
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 32);
}

function dedupe<T>(items: T[], key: (t: T) => string): T[] {
  const map = new Map<string, T>();
  for (const it of items) map.set(key(it), it);
  return [...map.values()];
}

export interface UpsertOptions {
  source: string;
  coverage?: Coverage[];
  /** Start of the sync run; events not seen since then are removal candidates. */
  runStartedAt: Date;
}

export async function upsertEvents(db: Db, rawEvents: NormalizedEventInput[], opts: UpsertOptions): Promise<UpsertResult> {
  const result: UpsertResult = { fetched: rawEvents.length, inserted: 0, updated: 0, unchanged: 0, cancelled: 0, invalid: 0, warnings: [] };

  const valid: NormalizedEvent[] = [];
  for (const raw of rawEvents) {
    const parsed = NormalizedEventInputSchema.safeParse(raw);
    if (!parsed.success) {
      result.invalid++;
      if (result.warnings.length < 20) {
        result.warnings.push(`invalid event ${raw.source}:${raw.externalId}: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
      }
      continue;
    }
    if (parsed.data.source !== opts.source) {
      result.invalid++;
      result.warnings.push(`event ${parsed.data.externalId} has source ${parsed.data.source}, expected ${opts.source}`);
      continue;
    }
    valid.push(parsed.data);
  }
  const evs = dedupe(valid, (e) => e.externalId);

  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;

    /* disciplines */
    const discRows = await t.select({ id: disciplines.id, slug: disciplines.slug }).from(disciplines);
    const discId = new Map(discRows.map((d) => [d.slug, d.id]));
    const disciplineOf = (slug: string): number => {
      const id = discId.get(slug);
      if (id == null) throw new Error(`discipline "${slug}" missing from DB: run seedCatalog first`);
      return id;
    };

    /* series */
    const seriesInputs = dedupe(
      evs.map((e) => ({ slug: e.series.slug, name: e.series.name, disciplineId: disciplineOf(e.discipline) })),
      (s) => s.slug,
    );
    const seriesId = new Map<string, string>();
    for (const part of chunks(seriesInputs)) {
      const rows = await t
        .insert(series)
        .values(part)
        .onConflictDoUpdate({ target: series.slug, set: { name: sql`excluded.name` } })
        .returning({ id: series.id, slug: series.slug });
      for (const r of rows) seriesId.set(r.slug, r.id);
    }

    /* competitions */
    const compInputs = dedupe(
      evs.map((e) => ({
        source: opts.source,
        externalId: e.competition.externalId,
        name: e.competition.name,
        season: e.competition.season ?? null,
        seriesId: seriesId.get(e.series.slug)!,
        disciplineId: disciplineOf(e.discipline),
      })),
      (c) => c.externalId,
    );
    const compId = new Map<string, string>();
    for (const part of chunks(compInputs)) {
      const rows = await t
        .insert(competitions)
        .values(part)
        .onConflictDoUpdate({
          target: [competitions.source, competitions.externalId],
          set: { name: sql`excluded.name`, season: sql`excluded.season`, seriesId: sql`excluded.series_id` },
        })
        .returning({ id: competitions.id, externalId: competitions.externalId });
      for (const r of rows) compId.set(r.externalId, r.id);
    }

    /* participants */
    const partInputs = dedupe(
      evs.flatMap((e) =>
        e.slots
          .map((s) => s.participant)
          .filter((p): p is ParticipantInput => Boolean(p))
          .map((p) => ({
            source: opts.source,
            externalId: p.externalId,
            disciplineId: disciplineOf(e.discipline),
            type: p.type,
            name: p.name,
            shortName: p.shortName ?? null,
            countryCode: p.countryCode ?? null,
            logoUrl: p.logoUrl ?? null,
          })),
      ),
      (p) => p.externalId,
    );
    const partId = new Map<string, string>();
    for (const part of chunks(partInputs)) {
      const rows = await t
        .insert(participants)
        .values(part)
        .onConflictDoUpdate({
          target: [participants.source, participants.externalId],
          set: {
            name: sql`excluded.name`,
            shortName: sql`excluded.short_name`,
            countryCode: sql`coalesce(excluded.country_code, ${participants.countryCode})`,
            logoUrl: sql`coalesce(excluded.logo_url, ${participants.logoUrl})`,
            type: sql`excluded.type`,
            updatedAt: sql`now()`,
          },
        })
        .returning({ id: participants.id, externalId: participants.externalId });
      for (const r of rows) partId.set(r.externalId, r.id);
    }

    /* events */
    const existing = new Map<string, { id: string; contentHash: string; icsSequence: number }>();
    for (const part of chunks(evs.map((e) => e.externalId))) {
      const rows = await t
        .select({ id: events.id, externalId: events.externalId, contentHash: events.contentHash, icsSequence: events.icsSequence })
        .from(events)
        .where(and(eq(events.source, opts.source), inArray(events.externalId, part)));
      for (const r of rows) existing.set(r.externalId, r);
    }

    const now = new Date();
    const touchedIds: Array<{ id: string; ev: NormalizedEvent }> = [];
    const unchangedIds: string[] = [];

    for (const ev of evs) {
      const hash = contentHash(ev);
      const prev = existing.get(ev.externalId);
      const values = {
        disciplineId: disciplineOf(ev.discipline),
        seriesId: seriesId.get(ev.series.slug)!,
        competitionId: compId.get(ev.competition.externalId)!,
        source: opts.source,
        externalId: ev.externalId,
        kind: ev.kind,
        title: ev.title,
        status: ev.status,
        startAt: new Date(ev.startAt),
        endAt: ev.endAt ? new Date(ev.endAt) : null,
        timeTbd: ev.timeTbd,
        tags: ev.tags,
        streams: ev.streams,
        url: ev.url ?? null,
        venue: ev.venue ?? null,
        metadata: ev.parentExternalId ? { ...ev.metadata, parentExternalId: ev.parentExternalId } : ev.metadata,
        contentHash: hash,
        lastSeenAt: now,
        cancelledAt: ev.status === 'cancelled' ? now : null,
      };
      if (!prev) {
        const [row] = await t.insert(events).values({ ...values, icsSequence: 0 }).returning({ id: events.id });
        touchedIds.push({ id: row!.id, ev });
        result.inserted++;
      } else if (prev.contentHash !== hash) {
        await t
          .update(events)
          .set({ ...values, icsSequence: prev.icsSequence + 1, updatedAt: now })
          .where(eq(events.id, prev.id));
        touchedIds.push({ id: prev.id, ev });
        result.updated++;
      } else {
        unchangedIds.push(prev.id);
        result.unchanged++;
      }
    }

    for (const part of chunks(unchangedIds)) {
      await t.update(events).set({ lastSeenAt: now }).where(inArray(events.id, part));
    }

    /* slots of inserted/changed events */
    for (const part of chunks(touchedIds)) {
      await t.delete(eventParticipants).where(
        inArray(
          eventParticipants.eventId,
          part.map((p) => p.id),
        ),
      );
      const slotRows = part.flatMap(({ id, ev }) =>
        dedupe(ev.slots, (s) => String(s.slot)).map((s) => ({
          eventId: id,
          slot: s.slot,
          participantId: s.participant ? (partId.get(s.participant.externalId) ?? null) : null,
          label: s.label ?? null,
          score: s.score ?? null,
        })),
      );
      if (slotRows.length) await t.insert(eventParticipants).values(slotRows);
    }

    /* parent links (same source) */
    const withParent = touchedIds.filter((x) => x.ev.parentExternalId);
    if (withParent.length) {
      await t.execute(sql`
        update events c set parent_event_id = p.id
        from events p
        where c.source = ${opts.source} and p.source = ${opts.source}
          and c.external_id in (${sql.join(withParent.map((x) => sql`${x.ev.externalId}`), sql`, `)})
          and p.external_id = c.metadata->>'parentExternalId'
      `);
    }

    /* removals: future events of a fully-covered slice that were not returned */
    for (const cov of opts.coverage ?? []) {
      const from = new Date(Math.max(new Date(cov.from).getTime(), opts.runStartedAt.getTime()));
      const to = new Date(cov.to);
      if (to <= from) continue;
      const dId = discId.get(cov.discipline);
      if (dId == null) continue;
      // Coverage scoped to some series: only those series may lose events.
      let seriesScope: string[] | undefined;
      if (cov.seriesSlugs) {
        if (!cov.seriesSlugs.length) continue;
        const rows = await t.select({ id: series.id }).from(series).where(inArray(series.slug, cov.seriesSlugs));
        seriesScope = rows.map((r) => r.id);
        if (!seriesScope.length) continue;
      }
      const rows = await t
        .update(events)
        .set({
          status: 'cancelled',
          cancelledAt: now,
          updatedAt: now,
          icsSequence: sql`${events.icsSequence} + 1`,
          // Forget the hash so an event that comes back unchanged takes the
          // update path (status restored, cancelled_at cleared, SEQUENCE bumped).
          contentHash: '',
        })
        .where(
          and(
            eq(events.source, opts.source),
            eq(events.disciplineId, dId),
            seriesScope ? inArray(events.seriesId, seriesScope) : undefined,
            sql`${events.startAt} >= ${from.toISOString()}::timestamptz`,
            sql`${events.startAt} <= ${to.toISOString()}::timestamptz`,
            inArray(events.status, ['scheduled', 'tentative', 'postponed']),
            lt(events.lastSeenAt, opts.runStartedAt),
          ),
        )
        .returning({ id: events.id });
      result.cancelled += rows.length;
    }

    await applyOrganizationMap(t);
  });

  return result;
}

/**
 * Hard-delete events cancelled more than `days` ago (calendars had time to sync
 * the cancellation). Events the source still returns as cancelled are kept:
 * deleting them would only re-insert them under a new id (new ICS UID).
 */
export async function purgeCancelled(db: Db, days = 7): Promise<number> {
  const rows = await db
    .delete(events)
    .where(
      and(
        eq(events.status, 'cancelled'),
        sql`${events.cancelledAt} < now() - make_interval(days => ${days})`,
        sql`${events.lastSeenAt} < now() - make_interval(days => ${days})`,
      ),
    )
    .returning({ id: events.id });
  return rows.length;
}
