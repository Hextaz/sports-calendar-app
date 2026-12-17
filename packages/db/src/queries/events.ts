import type { CalendarViewConfig, EventView, FilterRule } from '@sc/shared';
import { applyAntiSpoiler } from '@sc/shared';
import { sql, type SQL } from 'drizzle-orm';
import type { Db } from '../client.ts';

function textArray(values: string[]): SQL {
  return sql`array[${sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  )}]::text[]`;
}

function inList(values: string[]): SQL {
  return sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  );
}

/** Translate one rule into a SQL predicate on alias `e` (events). Criteria are ANDed. */
export function ruleToSql(rule: FilterRule): SQL {
  const parts: SQL[] = [];
  if (rule.disciplines?.length) {
    parts.push(sql`e.discipline_id in (select id from disciplines where slug in (${inList(rule.disciplines)}))`);
  }
  if (rule.series?.length) {
    parts.push(sql`e.series_id in (select id from series where slug in (${inList(rule.series)}))`);
  }
  if (rule.competitions?.length) {
    parts.push(sql`e.competition_id in (select id from competitions where source || ':' || external_id in (${inList(rule.competitions)}))`);
  }
  if (rule.participants?.length) {
    parts.push(sql`exists (
      select 1 from event_participants ep join participants p on p.id = ep.participant_id
      where ep.event_id = e.id and p.source || ':' || p.external_id in (${inList(rule.participants)}))`);
  }
  if (rule.organizations?.length) {
    parts.push(sql`exists (
      select 1 from event_participants ep
      join participants p on p.id = ep.participant_id
      join organizations o on o.id = p.organization_id
      where ep.event_id = e.id and o.slug in (${inList(rule.organizations)}))`);
  }
  if (rule.countries?.length) {
    parts.push(sql`exists (
      select 1 from event_participants ep join participants p on p.id = ep.participant_id
      where ep.event_id = e.id and p.country_code in (${inList(rule.countries)}))`);
  }
  if (rule.includeTags?.length) {
    parts.push(sql`e.tags && ${textArray(rule.includeTags)}`);
  }
  if (rule.excludeTags?.length) {
    parts.push(sql`not (e.tags && ${textArray(rule.excludeTags)})`);
  }
  if (!rule.includeTbd) {
    parts.push(sql`not exists (select 1 from event_participants ep where ep.event_id = e.id and ep.participant_id is null)`);
  }
  return parts.length ? sql`(${sql.join(parts, sql` and `)})` : sql`false`;
}

export function configToSql(config: CalendarViewConfig): SQL {
  return sql`(${sql.join(config.rules.map(ruleToSql), sql` or `)})`;
}

/**
 * Ids of the rules matching the current row, in config order: the first one gives the
 * event's colour in the app. Evaluated in the same query as the filter (no extra round trip).
 * Each rule is evaluated twice per returned row (here and in the WHERE, which must stay a plain
 * OR to use the indexes): bounded by `limit` and the 30 rules max, to measure before optimising.
 */
function matchedRulesSql(config: CalendarViewConfig): SQL {
  const cases = config.rules.map((r) => sql`case when ${ruleToSql(r)} then ${r.id} end`);
  return sql`array_remove(array[${sql.join(cases, sql`, `)}]::text[], null)`;
}

export interface FindEventsOptions {
  from: Date;
  to: Date;
  /** Keep cancelled events (needed by .ics so calendars delete them). */
  includeCancelled?: boolean;
  limit?: number;
  /**
   * Feed of one rule (#9, ICS-08/ICS-10): only the events whose FIRST matching rule is this id.
   * Filtered in SQL, so `limit` applies to that rule alone and a broad rule of the same programme
   * cannot push the events of a narrow one out of its own feed.
   */
  firstRuleId?: string;
}

interface EventRow extends Record<string, unknown> {
  id: string;
  discipline: string;
  series_slug: string;
  series_name: string;
  competition_ref: string;
  competition_name: string;
  competition_season: string | null;
  kind: EventView['kind'];
  title: string;
  status: EventView['status'];
  start_at: string | Date;
  end_at: string | Date | null;
  time_tbd: boolean;
  tags: string[];
  matched_rule_ids: string[];
  streams: EventView['streams'];
  url: string | null;
  venue: string | null;
  ics_sequence: number;
  updated_at: string | Date;
}

interface SlotRow extends Record<string, unknown> {
  event_id: string;
  slot: number;
  label: string | null;
  score: string | null;
  participant_ref: string | null;
  name: string | null;
  short_name: string | null;
  country_code: string | null;
  logo_url: string | null;
  organization: string | null;
}

function iso(v: string | Date): string {
  return (v instanceof Date ? v : new Date(v)).toISOString();
}

function rowsOf<T>(res: unknown): T[] {
  // postgres-js returns an array, PGlite returns { rows }
  return (Array.isArray(res) ? res : (res as { rows: T[] }).rows) as T[];
}

/** Columns of an `EventRow` (without `matched_rule_ids`), shared by findEvents and findEventById. */
const EVENT_COLUMNS = sql.raw(`e.id, d.slug as discipline, s.slug as series_slug, s.name as series_name,
           c.source || ':' || c.external_id as competition_ref, c.name as competition_name, c.season as competition_season,
           e.kind, e.title, e.status, e.start_at, e.end_at, e.time_tbd, e.tags, e.streams, e.url, e.venue,
           e.ics_sequence, e.updated_at`);
const EVENT_JOINS = sql.raw(`from events e
    join disciplines d on d.id = e.discipline_id
    join series s on s.id = e.series_id
    join competitions c on c.id = e.competition_id`);

export async function findEvents(db: Db, config: CalendarViewConfig, opts: FindEventsOptions): Promise<EventView[]> {
  const limit = Math.min(opts.limit ?? 2000, 5000);
  const statusFilter = opts.includeCancelled ? sql`true` : sql`e.status <> 'cancelled'`;
  let ruleFilter = configToSql(config);
  if (opts.firstRuleId !== undefined) {
    const own = config.rules.filter((r) => r.id === opts.firstRuleId);
    if (!own.length) return [];
    // plain OR of the rule's own conditions keeps the indexes usable; the array check excludes
    // events claimed by an earlier rule, exactly as matchedRuleIds[0] does
    ruleFilter = sql`${configToSql({ ...config, rules: own })} and (${matchedRulesSql(config)})[1] = ${opts.firstRuleId}`;
  }

  const res = await db.execute(sql`
    select ${EVENT_COLUMNS}, ${matchedRulesSql(config)} as matched_rule_ids
    ${EVENT_JOINS}
    where e.kind <> 'container'
      and e.start_at >= ${opts.from.toISOString()}::timestamptz
      and e.start_at < ${opts.to.toISOString()}::timestamptz
      and ${statusFilter}
      and ${ruleFilter}
    order by e.start_at asc, e.id asc
    limit ${limit}
  `);
  const views = await hydrate(db, rowsOf<EventRow>(res));
  return config.antiSpoiler ? views.map(applyAntiSpoiler) : views;
}

/**
 * One event, outside any programme (#33: « Ajouter à mon agenda » from the match detail, ICS-14):
 * cancelled ones included (STATUS:CANCELLED removes an added copy), containers excluded, no rule
 * matched, scores always hidden (the .ics shows none, the app decides elsewhere). `null` if unknown.
 * `id` must be a UUID (validated by the caller): the cast would fail otherwise.
 */
export async function findEventById(db: Db, id: string): Promise<EventView | null> {
  const res = await db.execute(sql`
    select ${EVENT_COLUMNS}, array[]::text[] as matched_rule_ids
    ${EVENT_JOINS}
    where e.id = ${id}::uuid and e.kind <> 'container'
  `);
  const [view] = await hydrate(db, rowsOf<EventRow>(res));
  return view ? applyAntiSpoiler(view) : null;
}

/** Event rows completed with their participants, in the order given. */
async function hydrate(db: Db, rows: EventRow[]): Promise<EventView[]> {
  if (!rows.length) return [];

  const slotRes = await db.execute(sql`
    select ep.event_id, ep.slot, ep.label, ep.score,
           p.source || ':' || p.external_id as participant_ref, p.name, p.short_name, p.country_code, p.logo_url,
           o.slug as organization
    from event_participants ep
    left join participants p on p.id = ep.participant_id
    left join organizations o on o.id = p.organization_id
    where ep.event_id in (${inList(rows.map((r) => r.id))})
    order by ep.event_id, ep.slot
  `);
  const slotsByEvent = new Map<string, EventView['slots']>();
  for (const s of rowsOf<SlotRow>(slotRes)) {
    const list = slotsByEvent.get(s.event_id) ?? [];
    list.push({
      slot: Number(s.slot),
      label: s.label,
      score: s.score,
      participant: s.participant_ref
        ? {
            ref: s.participant_ref,
            name: s.name!,
            shortName: s.short_name,
            countryCode: s.country_code,
            logoUrl: s.logo_url,
            organization: s.organization,
          }
        : null,
    });
    slotsByEvent.set(s.event_id, list);
  }

  return rows.map<EventView>((r) => ({
    id: r.id,
    discipline: r.discipline,
    series: { slug: r.series_slug, name: r.series_name },
    competition: { ref: r.competition_ref, name: r.competition_name, season: r.competition_season },
    kind: r.kind,
    title: r.title,
    status: r.status,
    startAt: iso(r.start_at),
    endAt: r.end_at ? iso(r.end_at) : null,
    timeTbd: r.time_tbd,
    tags: r.tags ?? [],
    matchedRuleIds: r.matched_rule_ids,
    slots: slotsByEvent.get(r.id) ?? [],
    streams: r.streams ?? [],
    url: r.url,
    venue: r.venue,
    icsSequence: Number(r.ics_sequence),
    updatedAt: iso(r.updated_at),
  }));
}
