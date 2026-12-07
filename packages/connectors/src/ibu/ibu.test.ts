import { NormalizedEventInputSchema } from '@sc/shared';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../http.ts';
import competitions from './__fixtures__/competitions.reconstructed.json' with { type: 'json' };
import events from './__fixtures__/events.reconstructed.json' with { type: 'json' };
import { ibuConnector } from './index.ts';

// NOTE: reconstructed fixtures (see __fixtures__/README.md), not captured responses.
const now = new Date('2026-12-07T12:00:00Z');
const seasons = [{ SeasonId: '2627', Description: '2026/2027', IsCurrent: true, IsCurrentScheduled: true }];

describe('ibu connector (reconstructed fixtures)', () => {
  it('is disabled unless IBU_ENABLED=true', async () => {
    const res = await ibuConnector.fetch('cold', fixtureContext({}, now));
    expect(res.events).toEqual([]);
    expect(res.warnings[0]).toContain('disabled');
  });

  it('maps discipline and category codes to filterable tags', async () => {
    const ctx = fixtureContext({ '/Seasons': seasons, '/Events?': events, '/Competitions?': competitions }, now, { IBU_ENABLED: 'true' });
    const res = await ibuConnector.fetch('cold', ctx);
    for (const ev of res.events) expect(() => NormalizedEventInputSchema.parse(ev)).not.toThrow();
    expect(res.events.map((e) => e.tags)).toEqual([
      ['sprint', 'women'],
      ['sprint', 'men'],
      ['pursuit', 'women'],
      ['mass_start', 'men'],
      ['single_mixed_relay', 'mixed'],
    ]);
    expect(res.events[0]).toMatchObject({
      title: 'Annecy-Le Grand-Bornand – Sprint Femmes',
      series: { slug: 'biathlon-world-cup' },
      parentExternalId: 'BT2627SWRLCP03',
      kind: 'race',
    });
    expect(res.events[3]!.status).toBe('cancelled');
    expect(res.coverage).toHaveLength(1);
  });
});
