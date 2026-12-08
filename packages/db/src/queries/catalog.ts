import { DISCIPLINES, foldSearch, isSearchable, POPULAR, searchRank, type CatalogItemType, type DisciplineSlug } from '@sc/shared';
import { sql, type SQL } from 'drizzle-orm';
import type { Db } from '../client.ts';

function rowsOf<T>(res: unknown): T[] {
  return (Array.isArray(res) ? res : (res as { rows: T[] }).rows) as T[];
}

/* ------------------------------------------------------------------ */
/* Shared SQL pieces                                                  */
/* ------------------------------------------------------------------ */

/** Window of the "upcoming" counts shown in the catalogue. */
export const UPCOMING_WINDOW_DAYS = 30;
/** A team's competitions: series with events since this many days (or upcoming). */
const TEAM_SERIES_LOOKBACK_DAYS = 90;

interface Clock {
  now: SQL;
  horizon: SQL;
}

function clock(now: Date): Clock {
  const horizon = new Date(now.getTime() + UPCOMING_WINDOW_DAYS * 86_400_000);
  return { now: sql`${now.toISOString()}::timestamptz`, horizon: sql`${horizon.toISOString()}::timestamptz` };
}

/** Upcoming non-cancelled events within the window (`e` must exclude containers in its join). */
const upcoming = (c: Clock) =>
  sql`count(distinct e.id) filter (where e.start_at >= ${c.now} and e.start_at < ${c.horizon} and e.status <> 'cancelled')::int`;
/** Next non-cancelled event, even beyond the window ("reprise prévue", FLT-16). */
const nextAt = (c: Clock) => sql`min(e.start_at) filter (where e.start_at >= ${c.now} and e.status <> 'cancelled')`;

const toIso = (v: string | Date | null): string | null => (v ? new Date(v).toISOString() : null);

/*
 * Accent folding in SQL, same result as foldSearch() for the Latin letters of
 * team and competition names (no unaccent extension: not available in PGlite).
 */
const ACCENTED = 'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿ';
const PLAIN = 'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOoooooUUUUuuuuYyy';
const fold = (col: SQL) => sql`lower(translate(${col}, ${ACCENTED}, ${PLAIN}))`;

/** LIKE pattern from user text: % _ and \ are plain characters. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** SQL twin of searchRank(): 0 exact, 1 prefix, 2 word prefix, 3 anywhere, null no match. */
function rankSql(col: SQL, folded: string): SQL {
  const e = likeEscape(folded);
  const f = fold(col);
  return sql`case when ${f} = ${folded} then 0 when ${f} like ${`${e}%`} then 1 when ${f} like ${`% ${e}%`} then 2 when ${f} like ${`%${e}%`} then 3 end`;
}

/* ------------------------------------------------------------------ */
/* Catalogue items (explorer, #13)                                    */
/* ------------------------------------------------------------------ */

export interface CatalogItem {
  type: CatalogItemType;
  /** Stable reference used by filter rules: slug, or "<source>:<externalId>" for a participant. */
  ref: string;
  name: string;
  /** Sport of the item, always given except for an organization (see `disciplines`). FLT-15. */
  discipline: DisciplineSlug | null;
  /** Organization: games of its teams. Other types: [discipline]. */
  disciplines: string[];
  /** Participant: its main competitions ("Ligue 1 · UEFA Champions League"). */
  meta: string | null;
  logoUrl: string | null;
  countryCode: string | null;
  /** Upcoming events in the next 30 days. */
  upcoming: number;
  /** Next event, even beyond 30 days; null when nothing is planned. FLT-16. */
  nextAt: string | null;
}

interface Ranked {
  item: CatalogItem;
  rank: number;
}

interface ItemQuery {
  clock: Clock;
  /** Folded search text: keep matching rows, with their rank. */
  folded?: string;
  refs?: readonly string[];
  discipline?: string;
  limit: number;
}

const asDiscipline = (s: string) => s as DisciplineSlug;

async function seriesItems(db: Db, q: ItemQuery): Promise<Ranked[]> {
  const rank = q.folded ? rankSql(sql`s.name`, q.folded) : sql`0`;
  const res = await db.execute(sql`
    select * from (
      select s.slug, s.name, d.slug as discipline, ${rank} as rank,
             ${upcoming(q.clock)} as upcoming, ${nextAt(q.clock)} as next_at
      from series s
      join disciplines d on d.id = s.discipline_id
      left join events e on e.series_id = s.id and e.kind <> 'container'
      where ${q.refs ? sql`s.slug in (${sql.join(q.refs.map((r) => sql`${r}`), sql`, `)})` : sql`true`}
        and ${q.discipline ? sql`d.slug = ${q.discipline}` : sql`true`}
      group by s.slug, s.name, d.slug
    ) x
    where rank is not null
    order by rank, upcoming desc, name
    limit ${q.limit}
  `);
  return rowsOf<{ slug: string; name: string; discipline: string; rank: number; upcoming: number; next_at: string | Date | null }>(res).map((r) => ({
    rank: Number(r.rank),
    item: {
      type: 'series',
      ref: r.slug,
      name: r.name,
      discipline: asDiscipline(r.discipline),
      disciplines: [r.discipline],
      meta: null,
      logoUrl: null,
      countryCode: null,
      upcoming: Number(r.upcoming),
      nextAt: toIso(r.next_at),
    },
  }));
}

async function organizationItems(db: Db, q: ItemQuery): Promise<Ranked[]> {
  const rank = q.folded ? rankSql(sql`o.name`, q.folded) : sql`0`;
  const res = await db.execute(sql`
    select * from (
      select o.slug, o.name, o.country_code, ${rank} as rank,
             coalesce(array_agg(distinct d.slug) filter (where d.slug is not null), '{}') as disciplines,
             ${upcoming(q.clock)} as upcoming, ${nextAt(q.clock)} as next_at
      from organizations o
      left join participants p on p.organization_id = o.id
      left join disciplines d on d.id = p.discipline_id
      left join event_participants ep on ep.participant_id = p.id
      left join events e on e.id = ep.event_id and e.kind <> 'container'
      where ${q.refs ? sql`o.slug in (${sql.join(q.refs.map((r) => sql`${r}`), sql`, `)})` : sql`true`}
      group by o.id
    ) x
    where rank is not null
    order by rank, upcoming desc, name
    limit ${q.limit}
  `);
  return rowsOf<{ slug: string; name: string; country_code: string | null; rank: number; disciplines: string[]; upcoming: number; next_at: string | Date | null }>(
    res,
  ).map((r) => ({
    rank: Number(r.rank),
    item: {
      type: 'organization',
      ref: r.slug,
      name: r.name,
      discipline: null,
      disciplines: [...(r.disciplines ?? [])].sort(),
      meta: null,
      logoUrl: null,
      countryCode: r.country_code,
      upcoming: Number(r.upcoming),
      nextAt: toIso(r.next_at),
    },
  }));
}

async function participantItems(db: Db, q: ItemQuery): Promise<Ranked[]> {
  const rank = q.folded ? sql`least(${rankSql(sql`p.name`, q.folded)}, ${rankSql(sql`coalesce(p.short_name, '')`, q.folded)})` : sql`0`;
  const lookback = sql`(${q.clock.now} - make_interval(days => ${TEAM_SERIES_LOOKBACK_DAYS}))`;
  const res = await db.execute(sql`
    select * from (
      select p.source || ':' || p.external_id as ref, p.name, d.slug as discipline, p.country_code, p.logo_url, ${rank} as rank,
             ${upcoming(q.clock)} as upcoming, ${nextAt(q.clock)} as next_at,
             (select array_agg(t.name) from (
                select s.name from event_participants ep2
                join events e2 on e2.id = ep2.event_id and e2.kind <> 'container' and e2.status <> 'cancelled'
                join series s on s.id = e2.series_id
                where ep2.participant_id = p.id and e2.start_at >= ${lookback}
                group by s.name order by count(*) desc, s.name limit 3
             ) t) as series_names
      from participants p
      join disciplines d on d.id = p.discipline_id
      left join event_participants ep on ep.participant_id = p.id
      left join events e on e.id = ep.event_id and e.kind <> 'container'
      where ${q.refs ? sql`(p.source || ':' || p.external_id) in (${sql.join(q.refs.map((r) => sql`${r}`), sql`, `)})` : sql`true`}
      group by p.id, d.slug
    ) x
    where rank is not null
    order by rank, upcoming desc, name
    limit ${q.limit}
  `);
  return rowsOf<{
    ref: string;
    name: string;
    discipline: string;
    country_code: string | null;
    logo_url: string | null;
    rank: number;
    upcoming: number;
    next_at: string | Date | null;
    series_names: string[] | null;
  }>(res).map((r) => ({
    rank: Number(r.rank),
    item: {
      type: 'participant',
      ref: r.ref,
      name: r.name,
      discipline: asDiscipline(r.discipline),
      disciplines: [r.discipline],
      meta: r.series_names?.length ? r.series_names.join(' · ') : null,
      logoUrl: r.logo_url,
      countryCode: r.country_code,
      upcoming: Number(r.upcoming),
      nextAt: toIso(r.next_at),
    },
  }));
}

async function disciplineStats(db: Db, c: Clock): Promise<Map<string, { upcoming: number; nextAt: string | null }>> {
  const res = await db.execute(sql`
    select d.slug, ${upcoming(c)} as upcoming, ${nextAt(c)} as next_at
    from disciplines d left join events e on e.discipline_id = d.id and e.kind <> 'container'
    group by d.slug`);
  return new Map(
    rowsOf<{ slug: string; upcoming: number; next_at: string | Date | null }>(res).map((r) => [r.slug, { upcoming: Number(r.upcoming), nextAt: toIso(r.next_at) }]),
  );
}

async function disciplineItems(db: Db, c: Clock, folded?: string): Promise<Ranked[]> {
  const stats = await disciplineStats(db, c);
  return DISCIPLINES.flatMap((d) => {
    const rank = folded ? [searchRank(d.name, folded), searchRank(d.shortName, folded)].filter((r) => r !== null).sort()[0] : 0;
    if (rank === undefined) return [];
    const s = stats.get(d.slug) ?? { upcoming: 0, nextAt: null };
    return [
      {
        rank,
        item: { type: 'discipline', ref: d.slug, name: d.name, discipline: d.slug, disciplines: [d.slug], meta: null, logoUrl: null, countryCode: null, ...s },
      },
    ];
  });
}

export const CATALOG_SEARCH_LIMIT = 30;

/**
 * One search over the whole catalogue: sports, competitions, clubs and teams,
 * sorted by relevance, then upcoming events (30 days), then name.
 * Case and accent insensitive. Off-season items (0 upcoming) are kept (FLT-16).
 */
export async function searchCatalog(db: Db, opts: { q: string; now?: Date; limit?: number }): Promise<CatalogItem[]> {
  if (!isSearchable(opts.q)) return [];
  const folded = foldSearch(opts.q);
  const limit = Math.min(opts.limit ?? CATALOG_SEARCH_LIMIT, CATALOG_SEARCH_LIMIT);
  const q: ItemQuery = { clock: clock(opts.now ?? new Date()), folded, limit };
  const ranked = [
    ...(await disciplineItems(db, q.clock, folded)),
    ...(await seriesItems(db, q)),
    ...(await organizationItems(db, q)),
    ...(await participantItems(db, q)),
  ];
  return ranked
    .sort((a, b) => a.rank - b.rank || b.item.upcoming - a.item.upcoming || a.item.name.localeCompare(b.item.name, 'fr'))
    .slice(0, limit)
    .map((r) => r.item);
}

export interface TeamSeries {
  slug: string;
  name: string;
  /** Upcoming events of this team in this series (30 days). */
  upcoming: number;
  nextAt: string | null;
}

/** Competitions of a team: series where it has events in the last 90 days or upcoming. */
export async function participantSeries(db: Db, ref: string, now: Date = new Date()): Promise<TeamSeries[]> {
  const c = clock(now);
  const res = await db.execute(sql`
    select s.slug, s.name, ${upcoming(c)} as upcoming, ${nextAt(c)} as next_at
    from participants p
    join event_participants ep on ep.participant_id = p.id
    join events e on e.id = ep.event_id and e.kind <> 'container' and e.status <> 'cancelled'
    join series s on s.id = e.series_id
    where (p.source || ':' || p.external_id) = ${ref}
      and e.start_at >= (${c.now} - make_interval(days => ${TEAM_SERIES_LOOKBACK_DAYS}))
    group by s.slug, s.name
    order by upcoming desc, s.name
  `);
  return rowsOf<{ slug: string; name: string; upcoming: number; next_at: string | Date | null }>(res).map((r) => ({
    slug: r.slug,
    name: r.name,
    upcoming: Number(r.upcoming),
    nextAt: toIso(r.next_at),
  }));
}

export type CatalogSection = 'featured' | 'clubs' | DisciplineSlug;

export interface CatalogBrowse {
  /** « Tout le football »: the whole sport, for a sport section. */
  head: CatalogItem | null;
  items: CatalogItem[];
}

const BROWSE_SERIES_LIMIT = 30;

/** Curated order first (items absent from the database are left out), then the others. */
function curated(order: readonly string[], items: readonly CatalogItem[]): CatalogItem[] {
  const pos = new Map(order.map((r, i) => [r, i]));
  const picked = items.filter((i) => pos.has(i.ref)).sort((a, b) => pos.get(a.ref)! - pos.get(b.ref)!);
  return [...picked, ...items.filter((i) => !pos.has(i.ref))];
}

/** Navigation of the explorer: « À la une », « Clubs esport », or one sport. */
export async function browseCatalog(db: Db, section: CatalogSection, now: Date = new Date()): Promise<CatalogBrowse> {
  const c = clock(now);
  const items = (rs: Ranked[]) => rs.map((r) => r.item);
  if (section === 'clubs') {
    return { head: null, items: curated(POPULAR.organizations, items(await organizationItems(db, { clock: c, limit: 200 }))) };
  }
  if (section === 'featured') {
    const refsOf = (t: CatalogItemType) => POPULAR.featured.filter((f) => f.type === t).map((f) => f.ref);
    const all = [
      ...items(await disciplineItems(db, c)).filter((i) => refsOf('discipline').includes(i.ref)),
      ...items(await seriesItems(db, { clock: c, refs: refsOf('series'), limit: 50 })),
      ...items(await organizationItems(db, { clock: c, refs: refsOf('organization'), limit: 50 })),
      ...items(await participantItems(db, { clock: c, refs: refsOf('participant'), limit: 50 })),
    ];
    const ordered = POPULAR.featured.flatMap((f) => all.filter((i) => i.type === f.type && i.ref === f.ref));
    return { head: null, items: ordered };
  }
  const popular = POPULAR.byDiscipline[section] ?? { series: [], participants: [] };
  const head = items(await disciplineItems(db, c)).find((i) => i.ref === section) ?? null;
  const series = curated(popular.series, items(await seriesItems(db, { clock: c, discipline: section, limit: 500 }))).slice(0, BROWSE_SERIES_LIMIT);
  const teams = popular.participants.length ? items(await participantItems(db, { clock: c, refs: popular.participants, limit: 100 })) : [];
  return { head, items: [...series, ...curated(popular.participants, teams)] };
}

/* ------------------------------------------------------------------ */
/* Lists (per type)                                                   */
/* ------------------------------------------------------------------ */

export interface SeriesSummary {
  slug: string;
  name: string;
  discipline: string;
  /** Upcoming events in the next 30 days. */
  upcoming: number;
  nextAt: string | null;
}

/** Series of a discipline (or all), most active first. */
export async function listSeries(db: Db, discipline?: string, now: Date = new Date()): Promise<SeriesSummary[]> {
  const rows = await seriesItems(db, { clock: clock(now), discipline, limit: 1000 });
  return rows.map(({ item }) => ({ slug: item.ref, name: item.name, discipline: item.disciplines[0]!, upcoming: item.upcoming, nextAt: item.nextAt }));
}

export interface ParticipantSummary {
  ref: string;
  name: string;
  shortName: string | null;
  discipline: string;
  countryCode: string | null;
  logoUrl: string | null;
  organization: string | null;
  /** Upcoming events in the next 30 days. */
  upcoming: number;
}

export async function searchParticipants(
  db: Db,
  opts: { q?: string; discipline?: string; series?: string; limit?: number; now?: Date },
): Promise<ParticipantSummary[]> {
  const q = opts.q?.trim();
  const limit = Math.min(opts.limit ?? 50, 200);
  const c = clock(opts.now ?? new Date());
  const res = await db.execute(sql`
    select p.source || ':' || p.external_id as ref, p.name, p.short_name, d.slug as discipline,
           p.country_code, p.logo_url, o.slug as organization,
           ${upcoming(c)} as upcoming
    from participants p
    join disciplines d on d.id = p.discipline_id
    left join organizations o on o.id = p.organization_id
    left join event_participants ep on ep.participant_id = p.id
    left join events e on e.id = ep.event_id and e.kind <> 'container'
    where ${opts.discipline ? sql`d.slug = ${opts.discipline}` : sql`true`}
      and ${q ? sql`(p.name ilike ${`%${likeEscape(q)}%`} or p.short_name ilike ${`%${likeEscape(q)}%`})` : sql`true`}
      and ${opts.series ? sql`exists (select 1 from event_participants ep2 join events e2 on e2.id = ep2.event_id join series s2 on s2.id = e2.series_id where ep2.participant_id = p.id and s2.slug = ${opts.series})` : sql`true`}
    group by p.id, d.slug, o.slug
    order by upcoming desc, p.name asc
    limit ${limit}
  `);
  return rowsOf<{
    ref: string;
    name: string;
    short_name: string | null;
    discipline: string;
    country_code: string | null;
    logo_url: string | null;
    organization: string | null;
    upcoming: number;
  }>(res).map((r) => ({
    ref: r.ref,
    name: r.name,
    shortName: r.short_name,
    discipline: r.discipline,
    countryCode: r.country_code,
    logoUrl: r.logo_url,
    organization: r.organization,
    upcoming: Number(r.upcoming),
  }));
}

export interface OrganizationSummary {
  slug: string;
  name: string;
  countryCode: string | null;
  disciplines: string[];
  /** Upcoming events of its teams in the next 30 days. */
  upcoming: number;
  nextAt: string | null;
}

export async function listOrganizations(db: Db, q?: string, now: Date = new Date()): Promise<OrganizationSummary[]> {
  const folded = q?.trim() ? foldSearch(q) : undefined;
  const rows = await organizationItems(db, { clock: clock(now), folded, limit: 1000 });
  return rows
    .map(({ item }) => ({ slug: item.ref, name: item.name, countryCode: item.countryCode, disciplines: item.disciplines, upcoming: item.upcoming, nextAt: item.nextAt }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** Upcoming (next 30 days, non-cancelled, non-container) event count per discipline slug. */
export async function disciplineCounts(db: Db, now: Date = new Date()): Promise<Record<string, number>> {
  const stats = await disciplineStats(db, clock(now));
  return Object.fromEntries([...stats].map(([slug, s]) => [slug, s.upcoming]));
}
