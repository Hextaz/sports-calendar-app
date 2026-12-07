import { NormalizedEventInputSchema } from '@sc/shared';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../http.ts';
import championsCup from './__fixtures__/champions-cup-202612.json' with { type: 'json' };
import top14 from './__fixtures__/top14-202612.json' with { type: 'json' };
import { espnRugbyConnector, leaguesFromEnv } from './index.ts';

const now = new Date('2026-12-07T12:00:00Z');

describe('espn rugby connector (real snapshots, 2026-12-07)', () => {
  const ctx = fixtureContext(
    { '/270559/scoreboard?dates=202612': top14, '/271937/scoreboard?dates=202612': championsCup },
    now,
    { ESPN_RUGBY_LEAGUES: '270559,271937' },
  );

  it('normalizes matches with home team in slot 1', async () => {
    const res = await espnRugbyConnector.fetch('hot', ctx);
    for (const ev of res.events) expect(() => NormalizedEventInputSchema.parse(ev)).not.toThrow();
    expect(res.events).toHaveLength(5);
    const lyon = res.events.find((e) => e.title === 'Lyon vs Toulon')!;
    expect(lyon).toMatchObject({ series: { slug: 'rugby-top14' }, status: 'scheduled', timeTbd: false, tags: ['league'] });
    expect(lyon.slots![0]!.participant!.name).toBe('Lyon');
  });

  it('ignores the "0" placeholder score ESPN sends for scheduled matches', async () => {
    const res = await espnRugbyConnector.fetch('hot', ctx);
    const scheduled = res.events.filter((e) => e.status === 'scheduled');
    for (const e of scheduled) expect(e.slots!.every((s) => s.score === undefined)).toBe(true);
    const final = res.events.find((e) => e.status === 'finished')!;
    expect(final.slots!.map((s) => s.score)).toEqual(['29', '12']);
  });

  it('covers exactly the fetched months, scoped to the configured leagues', async () => {
    const res = await espnRugbyConnector.fetch('hot', ctx);
    expect(res.coverage).toEqual([
      {
        discipline: 'rugby',
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-31T23:59:59.000Z',
        seriesSlugs: ['rugby-top14', 'rugby-champions-cup'],
      },
    ]);
  });

  it('selects leagues by id or slug', () => {
    expect(leaguesFromEnv('rugby-top14,180659').map((l) => l.name)).toEqual(['Top 14', 'Six Nations']);
    expect(leaguesFromEnv(undefined).length).toBeGreaterThan(5);
  });
});
