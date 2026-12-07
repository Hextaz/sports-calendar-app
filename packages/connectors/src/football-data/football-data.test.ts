import { NormalizedEventInputSchema } from '@sc/shared';
import { describe, expect, it } from 'vitest';
import { fixtureContext, HttpError } from '../http.ts';
import cl from './__fixtures__/cl-matches.json' with { type: 'json' };
import fl1 from './__fixtures__/fl1-matches.json' with { type: 'json' };
import hot from './__fixtures__/matches-hot.json' with { type: 'json' };
import { footballDataConnector, stageTags } from './index.ts';

const now = new Date('2026-12-07T12:00:00Z');
const env = { FOOTBALL_DATA_TOKEN: 'test', FOOTBALL_DATA_COMPETITIONS: 'CL,FL1' };

describe('football-data connector (real snapshots, 2026-12-07)', () => {
  it('maps TIMED to a confirmed time and SCHEDULED to "time TBD"', async () => {
    const ctx = fixtureContext({ '/competitions/CL/matches': cl, '/competitions/FL1/matches': fl1 }, now, env);
    const res = await footballDataConnector.fetch('cold', ctx);
    for (const ev of res.events) expect(() => NormalizedEventInputSchema.parse(ev)).not.toThrow();

    const ligue1 = res.events.filter((e) => e.series.slug === 'football-fl1');
    expect(ligue1).toHaveLength(4);
    const tbd = ligue1.filter((e) => e.timeTbd);
    expect(tbd).toHaveLength(2);
    for (const e of tbd) expect(e.startAt.endsWith('T00:00:00Z')).toBe(true);
    expect(ligue1.filter((e) => !e.timeTbd)).toHaveLength(2);

    const ucl = res.events.find((e) => e.series.slug === 'football-cl')!;
    expect(ucl.tags).toEqual(expect.arrayContaining(['cup', 'league_stage']));
    expect(ucl.competition.season).toBe('2026/2027');
    expect(ucl.slots![0]!.participant!.name).toBe('Villarreal CF');
    expect(res.coverage).toHaveLength(1);
  });

  it('hot window uses one multi-competition request and filters wanted competitions', async () => {
    const ctx = fixtureContext({ '/matches?dateFrom=': hot }, now, { FOOTBALL_DATA_TOKEN: 'x', FOOTBALL_DATA_COMPETITIONS: 'SA' });
    const res = await footballDataConnector.fetch('hot', ctx);
    expect(res.events.map((e) => e.series.slug)).toEqual(['football-sa', 'football-sa']);
    // coverage is scoped to the wanted competitions: the others must not lose events
    expect(res.coverage[0]).toEqual({ discipline: 'football', from: '2026-12-06T00:00:00Z', to: '2026-12-10T00:00:00Z', seriesSlugs: ['football-sa'] });
  });

  it('declares no coverage if one competition fails', async () => {
    const ctx = fixtureContext({ '/competitions/CL/matches': cl, '/competitions/FL1/matches': new HttpError(429, 'x', 'slow down') }, now, env);
    const res = await footballDataConnector.fetch('cold', ctx);
    expect(res.coverage).toEqual([]);
    expect(res.events.length).toBe(2);
  });

  it('tags knockout stages', () => {
    expect(stageTags({ stage: 'QUARTER_FINALS', competition: { id: 1, name: 'x', code: 'CL', type: 'CUP' } })).toEqual(['cup', 'knockout']);
    expect(stageTags({ stage: 'FINAL', competition: { id: 1, name: 'x', code: 'CL', type: 'CUP' } })).toEqual(['cup', 'knockout', 'final']);
    expect(stageTags({ stage: 'REGULAR_SEASON', competition: { id: 1, name: 'x', code: 'FL1', type: 'LEAGUE' } })).toEqual(['league']);
  });
});
