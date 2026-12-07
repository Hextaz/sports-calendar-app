import type { DisciplineSlug, SportConnector, SyncWindow } from '@sc/shared';

export interface ConnectorState {
  lastHotAt?: number;
  lastColdAt?: number;
  /** Earliest time a new attempt is allowed after a failure (exponential backoff). */
  retryAfter?: number;
}

export interface PlannedRun {
  connector: SportConnector;
  window: SyncWindow;
  only?: DisciplineSlug[];
}

export interface PlanInput {
  now: number;
  connectors: readonly SportConnector[];
  state: Map<string, ConnectorState>;
  hotDisciplines: readonly string[];
  hotIntervalMs: number;
  coldIntervalMs: number;
}

/**
 * Pure scheduling decision (unit-tested):
 *  - cold run when never run or older than coldInterval (cold also refreshes hot data)
 *  - otherwise hot run when the connector has hot disciplines and the last
 *    hot/cold run is older than hotInterval, restricted to those disciplines
 *  - nothing while a failure backoff is pending
 */
export function planRuns(input: PlanInput): PlannedRun[] {
  const runs: PlannedRun[] = [];
  for (const connector of input.connectors) {
    const st = input.state.get(connector.id) ?? {};
    if (st.retryAfter && input.now < st.retryAfter) continue;

    if (!st.lastColdAt || input.now - st.lastColdAt >= input.coldIntervalMs) {
      runs.push({ connector, window: 'cold' });
      continue;
    }
    const hot = connector.disciplines.filter((d) => input.hotDisciplines.includes(d));
    if (!hot.length) continue;
    const lastAny = Math.max(st.lastHotAt ?? 0, st.lastColdAt ?? 0);
    if (input.now - lastAny >= input.hotIntervalMs) {
      runs.push({ connector, window: 'hot', only: hot });
    }
  }
  return runs;
}

/** 1 min, 2, 4, 8 ... capped at 60 min. */
export function backoffMs(consecutiveFailures: number): number {
  return Math.min(60, 2 ** Math.max(0, consecutiveFailures - 1)) * 60_000;
}
