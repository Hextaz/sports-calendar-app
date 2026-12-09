import type { NormalizedEventInput } from '@sc/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, DbHandle } from './client.ts';
import { FOLD_MAP, foldSearch } from '@sc/shared';
import { sql } from 'drizzle-orm';
import { browseCatalog, disciplineCounts, foldSql, listOrganizations, listSeries, participantSeries, searchCatalog, searchParticipants } from './queries/catalog.ts';
import { createTestDb } from './testing.ts';
import { upsertEvents } from './upserter.ts';

/** Catalogue queries of the explorer (#13), with a fixed clock. */
const NOW = new Date('2027-03-01T12:00:00Z');
const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString().replace('.000Z', 'Z');

let handle: DbHandle;
let db: Db;

const psg = { externalId: '524', type: 'team' as const, name: 'Paris Saint-Germain FC', shortName: 'PSG', countryCode: 'FR' };
const lens = { externalId: '546', type: 'team' as const, name: 'Racing Club de Lens', shortName: 'RC Lens', countryCode: 'FR' };
const parisFc = { externalId: '1045', type: 'team' as const, name: 'Paris FC', shortName: 'Paris FC', countryCode: 'FR' };
const bayern = { externalId: '5', type: 'team' as const, name: 'FC Bayern München', shortName: 'Bayern', countryCode: 'DE' };
const sfp = { externalId: '25921', type: 'team' as const, name: 'Stade Français Paris', shortName: 'SFP', countryCode: 'FR' };
const toulon = { externalId: '25986', type: 'team' as const, name: 'Toulon', shortName: 'RCT', countryCode: 'FR' };
const m8cod = { externalId: '137632', type: 'team' as const, name: 'Paris Gentle Mates', shortName: 'PAR', countryCode: 'FR' };
const tor = { externalId: '137601', type: 'team' as const, name: 'Toronto KOI', shortName: 'TOR', countryCode: 'CA' };
const psgTalon = { externalId: '2000', type: 'team' as const, name: 'PSG Talon', shortName: 'PSG', countryCode: 'TW' };
const sibenik = { externalId: '2002', type: 'team' as const, name: 'Šibenik Ørn', shortName: 'SIB', countryCode: 'HR' };
const cfo = { externalId: '2001', type: 'team' as const, name: 'CTBC Flying Oyster', shortName: 'CFO', countryCode: 'TW' };

type Seed = Omit<NormalizedEventInput, 'source' | 'kind' | 'status' | 'tags' | 'title'> & Partial<NormalizedEventInput>;
const ev = (source: string, e: Seed): NormalizedEventInput => ({ source, kind: 'match', status: 'scheduled', tags: [], title: e.externalId, ...e });

const FL1 = { slug: 'football-fl1', name: 'Ligue 1' };
const CL = { slug: 'football-cl', name: 'UEFA Champions League' };
const comp = (code: string) => ({ externalId: `${code}-2027`, name: `${code} 2027` });
const vs = (a: typeof psg, b: typeof psg) => [
  { slot: 1 as const, participant: a },
  { slot: 2 as const, participant: b },
];

beforeAll(async () => {
  handle = await createTestDb();
  db = handle.db;
  const runStartedAt = new Date();
  await upsertEvents(
    db,
    [
      ev('football-data', { externalId: 'f1', discipline: 'football', series: FL1, competition: comp('FL1'), startAt: at(3), slots: vs(psg, lens) }),
      ev('football-data', { externalId: 'f2', discipline: 'football', series: CL, competition: comp('CL'), startAt: at(10), slots: vs(psg, bayern) }),
      // beyond the 30-day window
      ev('football-data', { externalId: 'f3', discipline: 'football', series: FL1, competition: comp('FL1'), startAt: at(40), slots: vs(parisFc, lens) }),
      // cancelled: never counted
      ev('football-data', { externalId: 'f4', discipline: 'football', series: FL1, competition: comp('FL1'), startAt: at(5), status: 'cancelled', slots: vs(lens, parisFc) }),
      // past, inside the 90-day window of the team's competitions
      ev('football-data', { externalId: 'f5', discipline: 'football', series: { slug: 'football-tdc', name: 'Trophée des champions' }, competition: comp('TDC'), startAt: at(-30), status: 'finished', slots: vs(psg, lens) }),
      // past, too old to be one of the team's competitions; series with nothing planned
      ev('football-data', { externalId: 'f6', discipline: 'football', series: { slug: 'football-cdf', name: 'Coupe de France' }, competition: comp('CDF'), startAt: at(-200), status: 'finished', slots: vs(psg, parisFc) }),
    ],
    { source: 'football-data', runStartedAt },
  );
  await upsertEvents(
    db,
    [ev('espn-rugby', { externalId: 'r1', discipline: 'rugby', series: { slug: 'rugby-top14', name: 'Top 14' }, competition: comp('T14'), startAt: at(5), slots: vs(sfp, toulon) })],
    { source: 'espn-rugby', runStartedAt },
  );
  await upsertEvents(
    db,
    [
      ev('pandascore', { externalId: 'c1', discipline: 'cod', series: { slug: 'cod-mw-call-of-duty-league', name: 'Call of Duty League' }, competition: comp('CDL'), startAt: at(2), slots: vs(tor, m8cod) }),
      ev('pandascore', { externalId: 's1', discipline: 'cs2', series: { slug: 'cs-go-esl-challenger', name: 'ESL Challenger' }, competition: comp('ESL'), startAt: at(8), slots: vs(sibenik, cfo) }),
      ev('pandascore', { externalId: 'l1', discipline: 'lol', series: { slug: 'league-of-legends-pcs', name: 'PCS' }, competition: comp('PCS'), startAt: at(6), slots: vs(psgTalon, cfo) }),
    ],
    { source: 'pandascore', runStartedAt },
  );
  // off-season: the next event is after the 30-day window
  await upsertEvents(
    db,
    [ev('ibu', { externalId: 'b1', discipline: 'biathlon', kind: 'race', series: { slug: 'biathlon-world-cup', name: 'Coupe du monde de biathlon' }, competition: comp('WC'), startAt: at(60), tags: ['sprint', 'men'] })],
    { source: 'ibu', runStartedAt },
  );
});

afterAll(async () => {
  await handle.close();
});

const brief = (items: Awaited<ReturnType<typeof searchCatalog>>) => items.map((i) => `${i.type}:${i.ref}`);

describe('searchCatalog', () => {
  it('mixes types, sorted by relevance then by upcoming matches (30 days)', async () => {
    const res = await searchCatalog(db, { q: 'paris', now: NOW });
    expect(brief(res)).toEqual([
      'participant:football-data:524', // prefix, 2 upcoming
      'participant:pandascore:137632', // prefix, 1 upcoming
      'participant:football-data:1045', // prefix, 0 in 30 days
      'participant:espn-rugby:25921', // start of a word
    ]);
    expect(res[0]).toMatchObject({ name: 'Paris Saint-Germain FC', discipline: 'football', upcoming: 2, meta: 'Ligue 1 · Trophée des champions · UEFA Champions League' });
  });

  it('FLT-15: namesakes in two sports always carry their sport', async () => {
    const res = await searchCatalog(db, { q: 'PSG', now: NOW });
    expect(res.map((i) => [i.name, i.discipline])).toEqual([
      ['Paris Saint-Germain FC', 'football'],
      ['PSG Talon', 'lol'],
    ]);
  });

  it('ignores case and accents in both directions', async () => {
    expect(brief(await searchCatalog(db, { q: 'stade francais', now: NOW }))).toEqual(['participant:espn-rugby:25921']);
    expect(brief(await searchCatalog(db, { q: 'MÜNCHEN', now: NOW }))).toEqual(['participant:football-data:5']);
    expect(brief(await searchCatalog(db, { q: 'trophee', now: NOW }))).toEqual(['series:football-tdc']);
  });

  it('folds letters beyond French accents in both directions (Š, Ø…)', async () => {
    expect(brief(await searchCatalog(db, { q: 'sibenik orn', now: NOW }))).toEqual(['participant:pandascore:2002']);
    expect(brief(await searchCatalog(db, { q: 'ŠIBENIK  ØRN', now: NOW }))).toEqual(['participant:pandascore:2002']);
  });

  it('folds in SQL exactly like foldSearch, for every letter of the folding table', async () => {
    const text = `  ${[...FOLD_MAP.keys()].join('')} Stade  Franc\u0327ais `;
    const res = await db.execute(sql`select ${foldSql(sql`${text}::text`)} as f`);
    const rows = (Array.isArray(res) ? res : (res as { rows: Array<{ f: string }> }).rows) as Array<{ f: string }>;
    expect(rows[0]?.f).toBe(foldSearch(text));
  });

  it('finds sports, competitions and clubs', async () => {
    const foot = await searchCatalog(db, { q: 'foot', now: NOW });
    expect(foot[0]).toMatchObject({ type: 'discipline', ref: 'football', name: 'Football', discipline: 'football', upcoming: 2 });
    const ligue = await searchCatalog(db, { q: 'ligue 1', now: NOW });
    expect(ligue[0]).toMatchObject({ type: 'series', ref: 'football-fl1', discipline: 'football', upcoming: 1 });
    const gentle = await searchCatalog(db, { q: 'gentle', now: NOW });
    expect(brief(gentle)).toEqual(['organization:gentle-mates', 'participant:pandascore:137632']);
    expect(gentle[0]).toMatchObject({ discipline: null, disciplines: ['cod'], upcoming: 1 });
  });

  it('FLT-16: off-season items are returned with 0 upcoming and their next date, or none', async () => {
    const biathlon = await searchCatalog(db, { q: 'coupe du monde', now: NOW });
    expect(biathlon[0]).toMatchObject({ ref: 'biathlon-world-cup', upcoming: 0, nextAt: at(60).replace('Z', '.000Z') });
    const cdf = await searchCatalog(db, { q: 'coupe de france', now: NOW });
    expect(cdf[0]).toMatchObject({ ref: 'football-cdf', upcoming: 0, nextAt: null });
  });

  it('treats % and _ as plain characters', async () => {
    expect(await searchCatalog(db, { q: '%%', now: NOW })).toEqual([]);
    expect(await searchCatalog(db, { q: 'p_g', now: NOW })).toEqual([]);
  });

  it('respects the limit and refuses a query of one character', async () => {
    expect(await searchCatalog(db, { q: 'pa', now: NOW, limit: 2 })).toHaveLength(2);
    expect(await searchCatalog(db, { q: ' ', now: NOW })).toEqual([]);
    expect(await searchCatalog(db, { q: 'p ', now: NOW })).toEqual([]);
  });
});

describe('participantSeries', () => {
  it('lists the competitions of a team with recent or upcoming events', async () => {
    const res = await participantSeries(db, 'football-data:524', NOW);
    expect(res.map((s) => [s.slug, s.upcoming])).toEqual([
      ['football-fl1', 1],
      ['football-cl', 1],
      ['football-tdc', 0],
    ]);
  });

  it('unknown team: empty list', async () => {
    expect(await participantSeries(db, 'football-data:999999', NOW)).toEqual([]);
  });
});

describe('browseCatalog', () => {
  it('a sport: « all of it » card, curated competitions first, then curated teams found in the database', async () => {
    const res = await browseCatalog(db, 'football', NOW);
    expect(res.head).toMatchObject({ type: 'discipline', ref: 'football', upcoming: 2 });
    expect(brief(res.items)).toEqual([
      'series:football-fl1',
      'series:football-cl',
      'series:football-cdf',
      'series:football-tdc',
      'participant:football-data:524',
      'participant:football-data:546',
      'participant:football-data:5',
    ]);
  });

  it('featured: curated mix, items missing from the database left out', async () => {
    const res = await browseCatalog(db, 'featured', NOW);
    expect(res.head).toBeNull();
    expect(brief(res.items)).toEqual([
      'series:football-fl1',
      'series:football-cl',
      'discipline:f1',
      'series:rugby-top14',
      'participant:football-data:524',
      'organization:karmine-corp',
      'organization:gentle-mates',
      'series:biathlon-world-cup',
    ]);
  });

  it('esport clubs: curated clubs first', async () => {
    const res = await browseCatalog(db, 'clubs', NOW);
    expect(brief(res.items)).toEqual(['organization:karmine-corp', 'organization:gentle-mates', 'organization:team-vitality']);
  });
});

describe('upcoming counts (30 days)', () => {
  it('series, organizations and disciplines count the next 30 days only, cancelled excluded', async () => {
    const series = await listSeries(db, 'football', NOW);
    expect(series.find((s) => s.slug === 'football-fl1')).toMatchObject({ upcoming: 1, nextAt: at(3).replace('Z', '.000Z') });
    const orgs = await listOrganizations(db, undefined, NOW);
    expect(orgs.find((o) => o.slug === 'gentle-mates')).toMatchObject({ upcoming: 1, disciplines: ['cod'] });
    expect(orgs.find((o) => o.slug === 'team-vitality')).toMatchObject({ upcoming: 0 });
    const counts = await disciplineCounts(db, NOW);
    expect(counts).toMatchObject({ football: 2, rugby: 1, biathlon: 0, cod: 1 });
  });
});

describe('searchParticipants by organization (« seulement une équipe du club »)', () => {
  it('lists the teams of a club, and nothing for an unknown club', async () => {
    const teams = await searchParticipants(db, { organization: 'gentle-mates', now: NOW });
    expect(teams.map((t) => t.ref)).toEqual(['pandascore:137632']);
    expect(teams[0]?.organization).toBe('gentle-mates');
    expect(await searchParticipants(db, { organization: 'nobody', now: NOW })).toEqual([]);
  });
});
