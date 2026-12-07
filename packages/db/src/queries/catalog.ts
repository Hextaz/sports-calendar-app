import { sql } from 'drizzle-orm';
import type { Db } from '../client.ts';

function rowsOf<T>(res: unknown): T[] {
  return (Array.isArray(res) ? res : (res as { rows: T[] }).rows) as T[];
}

export interface SeriesSummary {
  slug: string;
  name: string;
  discipline: string;
  upcoming: number;
  nextAt: string | null;
}

/** Series that have events in the future (or recently), most active first. */
export async function listSeries(db: Db, discipline?: string): Promise<SeriesSummary[]> {
  const res = await db.execute(sql`
    select s.slug, s.name, d.slug as discipline,
           count(e.id) filter (where e.start_at >= now() and e.status <> 'cancelled')::int as upcoming,
           min(e.start_at) filter (where e.start_at >= now() and e.status <> 'cancelled') as next_at
    from series s
    join disciplines d on d.id = s.discipline_id
    left join events e on e.series_id = s.id and e.kind <> 'container'
    where ${discipline ? sql`d.slug = ${discipline}` : sql`true`}
    group by s.slug, s.name, d.slug
    order by upcoming desc, s.name asc
  `);
  return rowsOf<{ slug: string; name: string; discipline: string; upcoming: number; next_at: string | Date | null }>(res).map((r) => ({
    slug: r.slug,
    name: r.name,
    discipline: r.discipline,
    upcoming: Number(r.upcoming),
    nextAt: r.next_at ? new Date(r.next_at).toISOString() : null,
  }));
}

export interface ParticipantSummary {
  ref: string;
  name: string;
  shortName: string | null;
  discipline: string;
  countryCode: string | null;
  logoUrl: string | null;
  organization: string | null;
  upcoming: number;
}

export async function searchParticipants(
  db: Db,
  opts: { q?: string; discipline?: string; series?: string; limit?: number },
): Promise<ParticipantSummary[]> {
  const q = opts.q?.trim();
  const limit = Math.min(opts.limit ?? 50, 200);
  const res = await db.execute(sql`
    select p.source || ':' || p.external_id as ref, p.name, p.short_name, d.slug as discipline,
           p.country_code, p.logo_url, o.slug as organization,
           count(e.id) filter (where e.start_at >= now() and e.status <> 'cancelled')::int as upcoming
    from participants p
    join disciplines d on d.id = p.discipline_id
    left join organizations o on o.id = p.organization_id
    left join event_participants ep on ep.participant_id = p.id
    left join events e on e.id = ep.event_id
    where ${opts.discipline ? sql`d.slug = ${opts.discipline}` : sql`true`}
      and ${q ? sql`(p.name ilike ${`%${q}%`} or p.short_name ilike ${`%${q}%`})` : sql`true`}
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
}

export async function listOrganizations(db: Db, q?: string): Promise<OrganizationSummary[]> {
  const res = await db.execute(sql`
    select o.slug, o.name, o.country_code,
           coalesce(array_agg(distinct d.slug) filter (where d.slug is not null), '{}') as disciplines
    from organizations o
    left join participants p on p.organization_id = o.id
    left join disciplines d on d.id = p.discipline_id
    where ${q?.trim() ? sql`o.name ilike ${`%${q.trim()}%`}` : sql`true`}
    group by o.id
    order by o.name
  `);
  return rowsOf<{ slug: string; name: string; country_code: string | null; disciplines: string[] }>(res).map((r) => ({
    slug: r.slug,
    name: r.name,
    countryCode: r.country_code,
    disciplines: r.disciplines ?? [],
  }));
}

/** Upcoming (non-cancelled, non-container) event count per discipline slug. */
export async function disciplineCounts(db: Db): Promise<Record<string, number>> {
  const res = await db.execute(sql`
    select d.slug, count(e.id) filter (where e.start_at >= now() and e.status <> 'cancelled')::int as upcoming
    from disciplines d left join events e on e.discipline_id = d.id and e.kind <> 'container'
    group by d.slug`);
  return Object.fromEntries(rowsOf<{ slug: string; upcoming: number }>(res).map((r) => [r.slug, Number(r.upcoming)]));
}
