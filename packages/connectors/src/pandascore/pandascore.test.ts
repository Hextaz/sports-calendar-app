import { NormalizedEventInputSchema } from '@sc/shared';
import { describe, expect, it } from 'vitest';
import { fixtureContext, HttpError } from '../http.ts';
import codPast from './__fixtures__/codmw-past.json' with { type: 'json' };
import codUpcoming from './__fixtures__/codmw-upcoming.json' with { type: 'json' };
import csUpcoming from './__fixtures__/csgo-upcoming-with-stale.json' with { type: 'json' };
import dotaRunning from './__fixtures__/dota2-running.json' with { type: 'json' };
import { pandascoreConnector } from './index.ts';

const now = new Date('2026-12-07T12:00:00Z');

function ctxFor(routes: Record<string, unknown>) {
  return { ...fixtureContext(routes, now, { PANDASCORE_TOKEN: 'test' }), only: ['cod', 'cs2', 'dota2'] as const };
}

const routes = {
  '/codmw/matches/upcoming': codUpcoming,
  '/codmw/matches/running': [],
  '/codmw/matches/past': codPast,
  '/csgo/matches/upcoming': csUpcoming,
  '/csgo/matches/running': [],
  '/csgo/matches/past': [],
  '/dota2/matches/upcoming': [],
  '/dota2/matches/running': dotaRunning,
  '/dota2/matches/past': [],
};

describe('pandascore connector (real snapshots, 2026-12-07)', () => {
  it('normalizes CDL matches with teams, format, streams and series', async () => {
    const res = await pandascoreConnector.fetch('cold', ctxFor(routes));
    for (const ev of res.events) expect(() => NormalizedEventInputSchema.parse(ev)).not.toThrow();

    const m8 = res.events.find((e) => e.slots?.some((s) => s.participant?.externalId === '137632'));
    expect(m8).toMatchObject({
      discipline: 'cod',
      kind: 'match',
      status: 'scheduled',
      series: { slug: 'cod-mw-call-of-duty-league', name: 'Call of Duty League' },
      competition: { externalId: 'serie-11239', season: '2027' },
    });
    expect(m8!.tags).toEqual(expect.arrayContaining(['bo5', 'playoffs']));
    expect(m8!.streams![0]!.url).toBe('https://www.youtube.com/@CODLeague/live');
    expect(m8!.slots!.find((s) => s.participant?.externalId === '137632')!.participant!.countryCode).toBe('FR');
  });

  it('keeps TBD bracket matches as tentative with placeholder slots', async () => {
    const res = await pandascoreConnector.fetch('cold', ctxFor(routes));
    const tbd = res.events.filter((e) => e.status === 'tentative' && e.discipline === 'cod');
    expect(tbd).toHaveLength(2);
    for (const e of tbd) {
      expect(e.slots).toHaveLength(2);
      expect(e.slots!.some((s) => !s.participant && s.label === 'TBD')).toBe(true);
    }
  });

  it('carries scores for finished and running matches', async () => {
    const res = await pandascoreConnector.fetch('hot', ctxFor(routes));
    const finished = res.events.find((e) => e.status === 'finished')!;
    expect(finished.slots!.map((s) => s.score)).toEqual(['3', '0']);
    const live = res.events.find((e) => e.discipline === 'dota2')!;
    expect(live.status).toBe('live');
    expect(live.slots!.every((s) => s.score != null)).toBe(true);
  });

  it('ignores stale "upcoming" matches that are weeks old', async () => {
    const res = await pandascoreConnector.fetch('cold', ctxFor(routes));
    expect(res.events.some((e) => e.title === 'Round 3: LPH vs LK')).toBe(false);
    expect(res.warnings.join()).toContain('stale');
  });

  it('declares coverage only for games fetched completely', async () => {
    const res = await pandascoreConnector.fetch('cold', ctxFor({ ...routes, '/csgo/matches/upcoming': new HttpError(500, 'x', 'boom') }));
    expect(res.coverage.map((c) => c.discipline).sort()).toEqual(['cod', 'dota2']);
    expect(res.warnings.join()).toContain('pandascore csgo');
  });

  it('fails the run when every game fails', async () => {
    const err = new HttpError(401, 'x', 'Token is missing');
    await expect(
      pandascoreConnector.fetch('hot', ctxFor({ '/codmw/': err, '/csgo/': err, '/dota2/': err })),
    ).rejects.toThrow('401');
  });
});
