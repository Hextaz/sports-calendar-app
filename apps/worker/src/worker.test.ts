import type { SportConnector } from '@sc/shared';
import { createTestDb } from '@sc/db/testing';
import { lastSyncs } from '@sc/db';
import { describe, expect, it } from 'vitest';
import { backoffMs, planRuns, type ConnectorState } from './plan.ts';
import { runSync } from './sync.ts';

const mk = (id: string, disciplines: SportConnector['disciplines'], fetchImpl?: SportConnector['fetch']): SportConnector => ({
  id,
  disciplines,
  fetch: fetchImpl ?? (async () => ({ events: [], coverage: [], warnings: [] })),
  healthCheck: async () => ({ ok: true, latencyMs: 0 }),
});

const HOUR = 3_600_000;
const base = { hotIntervalMs: 20 * 60_000, coldIntervalMs: 12 * HOUR };

describe('planRuns', () => {
  const f1 = mk('openf1', ['f1']);
  const ps = mk('pandascore', ['cod', 'rl', 'lol']);

  it('starts with a cold run for everything', () => {
    const runs = planRuns({ ...base, now: 0, connectors: [f1, ps], state: new Map(), hotDisciplines: [] });
    expect(runs.map((r) => [r.connector.id, r.window])).toEqual([
      ['openf1', 'cold'],
      ['pandascore', 'cold'],
    ]);
  });

  it('runs hot only for connectors with hot disciplines, restricted to them', () => {
    const now = 10 * HOUR;
    const state = new Map<string, ConnectorState>([
      ['openf1', { lastColdAt: now - HOUR }],
      ['pandascore', { lastColdAt: now - HOUR }],
    ]);
    const runs = planRuns({ ...base, now, connectors: [f1, ps], state, hotDisciplines: ['cod', 'football'] });
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ window: 'hot', only: ['cod'] });
    expect(runs[0]!.connector.id).toBe('pandascore');
  });

  it('respects the hot interval and failure backoff', () => {
    const now = 10 * HOUR;
    const recent = new Map<string, ConnectorState>([['pandascore', { lastColdAt: now - HOUR, lastHotAt: now - 5 * 60_000 }]]);
    expect(planRuns({ ...base, now, connectors: [ps], state: recent, hotDisciplines: ['cod'] })).toEqual([]);
    const backoff = new Map<string, ConnectorState>([['pandascore', { retryAfter: now + 1000 }]]);
    expect(planRuns({ ...base, now, connectors: [ps], state: backoff, hotDisciplines: ['cod'] })).toEqual([]);
  });

  it('backs off exponentially up to an hour', () => {
    expect([1, 2, 3, 10].map(backoffMs)).toEqual([60_000, 120_000, 240_000, 3_600_000]);
  });
});

describe('runSync', () => {
  it('upserts, logs, and alerts once after N consecutive failures', async () => {
    const { db, close } = await createTestDb();
    const alerts: string[] = [];
    const deps = { db, baseContext: { fetchJson: async () => ({}) as never, env: {}, log: () => {} }, alert: async (t: string) => void alerts.push(t), alertAfterFailures: 2 };

    const okConnector = mk('openf1', ['f1'], async () => ({
      events: [
        {
          source: 'openf1',
          externalId: 's1',
          discipline: 'f1',
          series: { slug: 'f1', name: 'Formula 1' },
          competition: { externalId: '2027', name: 'F1 2027' },
          kind: 'session',
          title: 'GP – Race',
          status: 'scheduled',
          startAt: '2027-03-14T15:00:00Z',
        },
      ],
      coverage: [],
      warnings: ['minor'],
    }));
    const ok = await runSync(deps, okConnector, 'cold');
    expect(ok).toMatchObject({ ok: true, inserted: 1, warnings: ['minor'] });

    const broken = mk('pandascore', ['cod'], async () => {
      throw new Error('HTTP 401');
    });
    const f1 = await runSync(deps, broken, 'hot');
    const f2 = await runSync(deps, broken, 'hot');
    const f3 = await runSync(deps, broken, 'hot');
    expect([f1.consecutiveFailures, f2.consecutiveFailures, f3.consecutiveFailures]).toEqual([1, 2, 3]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain('pandascore');

    const logs = await lastSyncs(db);
    expect(logs.filter((l) => !l.ok)).toHaveLength(3);
    await close();
  });
});
