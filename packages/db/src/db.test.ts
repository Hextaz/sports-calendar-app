import type { CalendarViewConfigInput, NormalizedEventInput } from '@sc/shared';
import { CalendarViewConfigSchema } from '@sc/shared';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db, DbHandle } from './client.ts';
import { findEvents } from './queries/events.ts';
import { listOrganizations, listSeries, searchParticipants } from './queries/catalog.ts';
import { events } from './schema.ts';
import { createTestDb } from './testing.ts';
import { purgeCancelled, upsertEvents } from './upserter.ts';
import { claimViews, createView, getView, updateView, upsertUserFromIdentity, ViewForbiddenError } from './views.ts';

let handle: DbHandle;
let db: Db;

const future = (days: number, hour = 18) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString().replace('.000Z', 'Z');
};

const m8cod = { externalId: '137632', type: 'team' as const, name: 'Paris Gentle Mates', shortName: 'PAR', countryCode: 'FR' };
const tor = { externalId: '137601', type: 'team' as const, name: 'Toronto KOI', shortName: 'TOR', countryCode: 'CA' };
const m8rl = { externalId: '134452', type: 'team' as const, name: 'Gentle Mates', shortName: 'M8', countryCode: 'FR' };
const kcrl = { externalId: '129570', type: 'team' as const, name: 'Karmine Corp', shortName: 'KC', countryCode: 'FR' };

function codMatch(overrides: Partial<NormalizedEventInput> = {}): NormalizedEventInput {
  return {
    source: 'pandascore',
    externalId: '1834897',
    discipline: 'cod',
    series: { slug: 'cod-mw-call-of-duty-league', name: 'Call of Duty League' },
    competition: { externalId: '11239', name: 'Kickoff Classic 2027', season: '2027' },
    kind: 'match',
    title: 'Upper bracket quarterfinal 3: TOR vs PAR',
    status: 'scheduled',
    startAt: future(2, 19),
    tags: ['bo5', 'playoffs'],
    slots: [
      { slot: 1, participant: tor },
      { slot: 2, participant: m8cod },
    ],
    streams: [{ url: 'https://www.youtube.com/@CODLeague/live', main: true }],
    ...overrides,
  };
}

const rlMatch: NormalizedEventInput = {
  source: 'pandascore',
  externalId: '9000001',
  discipline: 'rl',
  series: { slug: 'rl-rlcs', name: 'RLCS' },
  competition: { externalId: '777', name: 'RLCS 2027 Kick-Off' },
  kind: 'match',
  title: 'M8 vs KC',
  status: 'scheduled',
  startAt: future(3, 17),
  tags: ['bo7'],
  slots: [
    { slot: 1, participant: m8rl },
    { slot: 2, participant: kcrl },
  ],
};

const rlTbd: NormalizedEventInput = {
  ...rlMatch,
  externalId: '9000002',
  title: 'Upper bracket final: TBD vs TBD',
  status: 'tentative',
  startAt: future(4, 17),
  slots: [
    { slot: 1, label: 'Winner UB SF1' },
    { slot: 2, label: 'Winner UB SF2' },
  ],
};

const f1Race: NormalizedEventInput = {
  source: 'openf1',
  externalId: 'session-1',
  discipline: 'f1',
  series: { slug: 'f1', name: 'Formula 1 World Championship' },
  competition: { externalId: '2027', name: 'F1 2027', season: '2027' },
  kind: 'session',
  title: 'Bahrain Grand Prix – Race',
  status: 'scheduled',
  startAt: future(5, 15),
  endAt: future(5, 17),
  tags: ['race'],
};
const f1Practice: NormalizedEventInput = { ...f1Race, externalId: 'session-2', title: 'Bahrain Grand Prix – Practice 1', tags: ['practice'], startAt: future(3, 11) };

const cfg = (input: CalendarViewConfigInput) => CalendarViewConfigSchema.parse(input);
const window = () => ({ from: new Date(Date.now() - 86400_000), to: new Date(Date.now() + 30 * 86400_000) });

beforeAll(async () => {
  handle = await createTestDb();
  db = handle.db;
  const r1 = await upsertEvents(db, [codMatch(), rlMatch, rlTbd], { source: 'pandascore', runStartedAt: new Date() });
  expect(r1.inserted).toBe(3);
  const r2 = await upsertEvents(db, [f1Race, f1Practice], { source: 'openf1', runStartedAt: new Date() });
  expect(r2.inserted).toBe(2);
});

afterAll(async () => {
  await handle.close();
});

describe('upsertEvents', () => {
  it('is idempotent and keeps ics_sequence when nothing changed', async () => {
    const r = await upsertEvents(db, [codMatch()], { source: 'pandascore', runStartedAt: new Date() });
    expect(r).toMatchObject({ inserted: 0, updated: 0, unchanged: 1 });
    const [row] = await db.select().from(events).where(eq(events.externalId, '1834897'));
    expect(row!.icsSequence).toBe(0);
  });

  it('bumps ics_sequence when the start time moves', async () => {
    const r = await upsertEvents(db, [codMatch({ startAt: future(2, 21) })], { source: 'pandascore', runStartedAt: new Date() });
    expect(r.updated).toBe(1);
    const [row] = await db.select().from(events).where(eq(events.externalId, '1834897'));
    expect(row!.icsSequence).toBe(1);
  });

  it('rejects invalid events without failing the batch', async () => {
    const bad = { ...codMatch({ externalId: 'bad' }), startAt: '2026-12-11 19:00' } as NormalizedEventInput;
    const r = await upsertEvents(db, [bad], { source: 'pandascore', runStartedAt: new Date() });
    expect(r.invalid).toBe(1);
    expect(r.warnings[0]).toContain('startAt');
  });

  it('links curated organizations to participants', async () => {
    const orgs = await listOrganizations(db);
    const m8 = orgs.find((o) => o.slug === 'gentle-mates');
    expect(m8?.disciplines.sort()).toEqual(['cod', 'rl']);
  });

  it('cancels future events missing from a fully covered slice, never past ones', async () => {
    const extra: NormalizedEventInput = { ...f1Race, externalId: 'session-3', title: 'Will disappear', startAt: future(6, 12) };
    await upsertEvents(db, [extra], { source: 'openf1', runStartedAt: new Date() });

    const runStartedAt = new Date(Date.now() + 1000);
    await new Promise((r) => setTimeout(r, 1100));
    const r = await upsertEvents(db, [f1Race, f1Practice], {
      source: 'openf1',
      runStartedAt,
      coverage: [{ discipline: 'f1', from: new Date(Date.now() - 30 * 86400_000).toISOString(), to: future(60) }],
    });
    expect(r.cancelled).toBe(1);
    const [row] = await db.select().from(events).where(eq(events.externalId, 'session-3'));
    expect(row!.status).toBe('cancelled');
    expect(row!.icsSequence).toBe(1);

    // cancelled events stay for .ics consumers, but are hidden from the app
    const app = await findEvents(db, cfg({ rules: [{ id: 'f1', disciplines: ['f1'] }] }), window());
    expect(app.map((e) => e.title)).not.toContain('Will disappear');
    const ics = await findEvents(db, cfg({ rules: [{ id: 'f1', disciplines: ['f1'] }] }), { ...window(), includeCancelled: true });
    expect(ics.map((e) => e.title)).toContain('Will disappear');

    expect(await purgeCancelled(db, 7)).toBe(0);
    expect(await purgeCancelled(db, -1)).toBe(1);
  });

  // keep the shared fixture set intact for the filter tests below
  afterEach(async () => {
    await db.delete(events).where(inArray(events.externalId, ['session-flaky', 'session-f1-academy', 'session-gone', 'session-off']));
  });

  const sleepPast = async () => {
    const at = new Date(Date.now() + 50);
    await new Promise((r) => setTimeout(r, 60));
    return at;
  };
  const f1Coverage = () => [{ discipline: 'f1' as const, from: new Date(Date.now() - 86400_000).toISOString(), to: future(60) }];

  it('restores an event cancelled by coverage when it comes back unchanged', async () => {
    const flaky: NormalizedEventInput = { ...f1Race, externalId: 'session-flaky', title: 'Briefly missing', startAt: future(7, 12) };
    await upsertEvents(db, [flaky], { source: 'openf1', runStartedAt: new Date() });

    const r1 = await upsertEvents(db, [f1Race, f1Practice], { source: 'openf1', runStartedAt: await sleepPast(), coverage: f1Coverage() });
    expect(r1.cancelled).toBe(1);

    const r2 = await upsertEvents(db, [f1Race, f1Practice, flaky], { source: 'openf1', runStartedAt: await sleepPast(), coverage: f1Coverage() });
    expect(r2).toMatchObject({ updated: 1, cancelled: 0 });
    const [row] = await db.select().from(events).where(eq(events.externalId, 'session-flaky'));
    expect(row!.status).toBe('scheduled');
    expect(row!.cancelledAt).toBeNull();
    expect(row!.icsSequence).toBe(2);
  });

  it('bumps ics_sequence when a participant short name changes', async () => {
    const before = codMatch({ startAt: future(2, 21) });
    await upsertEvents(db, [before], { source: 'pandascore', runStartedAt: new Date() });
    const [prev] = await db.select().from(events).where(eq(events.externalId, '1834897'));
    const renamed = codMatch({ startAt: future(2, 21), slots: [{ slot: 1, participant: { ...tor, shortName: 'TKOI' } }, { slot: 2, participant: m8cod }] });
    const r = await upsertEvents(db, [renamed], { source: 'pandascore', runStartedAt: new Date() });
    expect(r.updated).toBe(1);
    const [row] = await db.select().from(events).where(eq(events.externalId, '1834897'));
    expect(row!.icsSequence).toBe(prev!.icsSequence + 1);
  });

  it('only cancels events of the series listed in a scoped coverage', async () => {
    const other: NormalizedEventInput = { ...f1Race, externalId: 'session-f1-academy', series: { slug: 'f1-academy', name: 'F1 Academy' }, title: 'Other series', startAt: future(8, 12) };
    const gone: NormalizedEventInput = { ...f1Race, externalId: 'session-gone', title: 'Gone', startAt: future(8, 14) };
    await upsertEvents(db, [other, gone], { source: 'openf1', runStartedAt: new Date() });

    const flaky = { ...f1Race, externalId: 'session-flaky', title: 'Briefly missing', startAt: future(7, 12) };
    const r = await upsertEvents(db, [f1Race, f1Practice, flaky], {
      source: 'openf1',
      runStartedAt: await sleepPast(),
      coverage: f1Coverage().map((c) => ({ ...c, seriesSlugs: ['f1'] })),
    });
    expect(r.cancelled).toBe(1);
    const rows = await db.select().from(events).where(eq(events.source, 'openf1'));
    expect(rows.find((e) => e.externalId === 'session-gone')!.status).toBe('cancelled');
    expect(rows.find((e) => e.externalId === 'session-f1-academy')!.status).toBe('scheduled');
  });

  it('does not purge cancelled events the source still returns', async () => {
    const off: NormalizedEventInput = { ...f1Race, externalId: 'session-off', title: 'Called off', status: 'cancelled', startAt: future(9, 12) };
    await upsertEvents(db, [off], { source: 'openf1', runStartedAt: new Date() });
    const tenDaysAgo = new Date(Date.now() - 10 * 86400_000);
    await db.update(events).set({ cancelledAt: tenDaysAgo }).where(eq(events.externalId, 'session-off'));
    expect(await purgeCancelled(db, 7)).toBe(0);

    await db.update(events).set({ lastSeenAt: tenDaysAgo }).where(eq(events.externalId, 'session-off'));
    expect(await purgeCancelled(db, 7)).toBe(1);
  });
});

describe('findEvents (filter engine)', () => {
  it('follows an organization across disciplines', async () => {
    const res = await findEvents(db, cfg({ rules: [{ id: 'm8', organizations: ['gentle-mates'] }] }), window());
    expect(res.map((e) => e.discipline).sort()).toEqual(['cod', 'rl']);
  });

  it('restricts an organization to some disciplines', async () => {
    const res = await findEvents(db, cfg({ rules: [{ id: 'm8', organizations: ['gentle-mates'], disciplines: ['rl'] }] }), window());
    expect(res).toHaveLength(1);
    expect(res[0]!.discipline).toBe('rl');
  });

  it('takes a whole series including TBD matches', async () => {
    const res = await findEvents(db, cfg({ rules: [{ id: 'rlcs', series: ['rl-rlcs'] }] }), window());
    expect(res).toHaveLength(2);
    const tbd = res.find((e) => e.status === 'tentative')!;
    expect(tbd.slots.map((s) => s.label)).toEqual(['Winner UB SF1', 'Winner UB SF2']);
  });

  it('can drop TBD matches', async () => {
    const res = await findEvents(db, cfg({ rules: [{ id: 'rlcs', series: ['rl-rlcs'], includeTbd: false }] }), window());
    expect(res).toHaveLength(1);
  });

  it('filters by tags (F1 without practice)', async () => {
    const res = await findEvents(db, cfg({ rules: [{ id: 'f1', disciplines: ['f1'], excludeTags: ['practice'] }] }), window());
    expect(res.map((e) => e.tags)).toEqual([['race']]);
  });

  it('combines rules with OR', async () => {
    const res = await findEvents(
      db,
      cfg({ rules: [{ id: 'kc', participants: ['pandascore:129570'] }, { id: 'f1', disciplines: ['f1'], includeTags: ['race'] }] }),
      window(),
    );
    expect(res.map((e) => e.discipline)).toEqual(['rl', 'f1']);
  });

  it('FLT-10: lists the matching rules of each event in config order', async () => {
    const rules = [
      { id: 'kc', participants: ['pandascore:129570'] },
      { id: 'rlcs', series: ['rl-rlcs'] },
    ];
    const res = await findEvents(db, cfg({ rules }), window());
    const byStatus = (r: typeof res, s: string) => r.find((e) => e.status === s)!.matchedRuleIds;
    expect(byStatus(res, 'scheduled')).toEqual(['kc', 'rlcs']);
    expect(byStatus(res, 'tentative')).toEqual(['rlcs']);

    const reversed = await findEvents(db, cfg({ rules: [...rules].reverse() }), window());
    expect(byStatus(reversed, 'scheduled')).toEqual(['rlcs', 'kc']);
  });

  it('ICS-10: firstRuleId keeps only the events whose first matching rule is that rule, before the limit', async () => {
    // the race (day 5) is the latest event: with the whole programme cut at `limit`, it would be lost
    const rules = cfg({
      rules: [
        { id: 'race', disciplines: ['f1'], includeTags: ['race'] },
        { id: 'all', disciplines: ['rl', 'cod', 'f1'] },
      ],
    });
    const race = await findEvents(db, rules, { ...window(), limit: 1, firstRuleId: 'race' });
    expect(race.map((e) => e.tags)).toEqual([['race']]);

    const all = await findEvents(db, rules, { ...window(), firstRuleId: 'all' });
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((e) => e.matchedRuleIds[0] === 'all')).toBe(true);
    expect(all.some((e) => e.tags.includes('race'))).toBe(false);

    expect(await findEvents(db, rules, { ...window(), firstRuleId: 'deleted' })).toEqual([]);
  });

  it('filters by participant country', async () => {
    const res = await findEvents(db, cfg({ rules: [{ id: 'ca', countries: ['CA'] }] }), window());
    expect(res).toHaveLength(1);
    expect(res[0]!.discipline).toBe('cod');
  });

  it('strips scores in anti-spoiler mode', async () => {
    await upsertEvents(
      db,
      [{ ...rlMatch, status: 'finished', slots: [{ slot: 1, participant: m8rl, score: '4' }, { slot: 2, participant: kcrl, score: '2' }] }],
      { source: 'pandascore', runStartedAt: new Date() },
    );
    const spoil = await findEvents(db, cfg({ rules: [{ id: 'rl', disciplines: ['rl'] }] }), window());
    expect(spoil.find((e) => e.status === 'finished')!.slots.map((s) => s.score)).toEqual(['4', '2']);
    const safe = await findEvents(db, cfg({ antiSpoiler: true, rules: [{ id: 'rl', disciplines: ['rl'] }] }), window());
    expect(safe.find((e) => e.status === 'finished')!.slots.map((s) => s.score)).toEqual([null, null]);
    expect(safe.find((e) => e.status === 'finished')!.matchedRuleIds).toEqual(['rl']);
  });
});

describe('catalog', () => {
  it('lists series with upcoming counts', async () => {
    const s = await listSeries(db, 'rl');
    expect(s[0]).toMatchObject({ slug: 'rl-rlcs', upcoming: 2 });
  });

  it('searches participants', async () => {
    const p = await searchParticipants(db, { q: 'gentle' });
    expect(p.map((x) => x.ref).sort()).toEqual(['pandascore:134452', 'pandascore:137632']);
    expect(p.every((x) => x.organization === 'gentle-mates')).toBe(true);
  });
});

describe('saved views', () => {
  it('creates, protects and claims a view', async () => {
    const { view, editToken } = await createView(db, { name: 'Esport FR', config: { rules: [{ id: 'm8', organizations: ['gentle-mates'] }] } });
    expect(view.slug).toMatch(/^[a-z2-9]{14}$/);
    expect((await getView(db, view.slug, { touch: true }))?.name).toBe('Esport FR');

    await expect(updateView(db, view.slug, { editToken: 'nope' }, { name: 'x' })).rejects.toBeInstanceOf(ViewForbiddenError);
    const updated = await updateView(db, view.slug, { editToken }, { name: 'Esport FR + F1' });
    expect(updated?.name).toBe('Esport FR + F1');

    const user = await upsertUserFromIdentity(db, { provider: 'discord', providerUserId: '42', displayName: 'Tester' });
    const again = await upsertUserFromIdentity(db, { provider: 'discord', providerUserId: '42', displayName: 'Tester2' });
    expect(again.id).toBe(user.id);

    expect(await claimViews(db, user.id, [{ slug: view.slug, editToken: 'wrong' }])).toEqual([]);
    expect(await claimViews(db, user.id, [{ slug: view.slug, editToken }])).toEqual([view.slug]);
    const asOwner = await updateView(db, view.slug, { userId: user.id }, { color: '#ff0000' });
    expect(asOwner?.color).toBe('#ff0000');
  });
});
