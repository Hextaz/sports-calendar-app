import { NormalizedEventInputSchema } from '@sc/shared';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../http.ts';
import cancelled2026 from './__fixtures__/sessions-2026-cancelled.json' with { type: 'json' };
import meetings2027 from './__fixtures__/meetings-2027.json' with { type: 'json' };
import sessions2027 from './__fixtures__/sessions-2027.json' with { type: 'json' };
import { openf1Connector } from './index.ts';

const now = new Date('2026-12-07T12:00:00Z');

describe('openf1 connector (real 2027 snapshot)', () => {
  const ctx = fixtureContext(
    {
      'meetings?year=2026': [],
      'sessions?year=2026': cancelled2026,
      'meetings?year=2027': meetings2027,
      'sessions?year=2027': sessions2027,
    },
    now,
  );

  it('normalizes meetings as containers and sessions as children', async () => {
    const res = await openf1Connector.fetch('cold', ctx);
    for (const ev of res.events) expect(() => NormalizedEventInputSchema.parse(ev)).not.toThrow();

    const containers = res.events.filter((e) => e.kind === 'container');
    expect(containers.map((c) => c.title)).toEqual(['Pre-Season Testing', 'Bahrain Grand Prix']);

    const bahrain = res.events.filter((e) => e.kind === 'session' && e.title.startsWith('Bahrain Grand Prix'));
    expect(bahrain.map((e) => e.tags?.[0]).sort()).toEqual(['practice', 'qualifying', 'race', 'sprint', 'sprint_qualifying']);
    for (const s of bahrain) expect(s.parentExternalId).toBe('meeting-1310');
    expect(bahrain.find((e) => e.tags?.[0] === 'race')).toMatchObject({ series: { slug: 'f1' }, competition: { externalId: '2027' }, status: 'scheduled' });

    const testing = res.events.filter((e) => e.kind === 'session' && e.tags?.[0] === 'testing');
    expect(testing.length).toBeGreaterThan(0);
  });

  it('marks cancelled sessions and declares full coverage', async () => {
    const res = await openf1Connector.fetch('hot', ctx);
    const cancelled = res.events.filter((e) => e.status === 'cancelled');
    expect(cancelled).toHaveLength(2);
    expect(res.coverage).toEqual([{ discipline: 'f1', from: '2026-01-01T00:00:00Z', to: '2027-12-31T23:59:59Z' }]);
  });

  it('declares no coverage when a year fails, so nothing gets cancelled by mistake', async () => {
    const partial = fixtureContext({ 'meetings?year=2027': meetings2027, 'sessions?year=2027': sessions2027 }, now);
    const res = await openf1Connector.fetch('cold', partial);
    expect(res.coverage).toEqual([]);
    expect(res.warnings.join()).toContain('openf1 2026');
    expect(res.events.length).toBeGreaterThan(0);
  });
});
