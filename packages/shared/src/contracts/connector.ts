import type { DisciplineSlug } from './disciplines.ts';
import type { NormalizedEventInput } from './event.ts';

/**
 * hot  = short horizon (now-6h .. now+3d), refreshed every 15-30 min on days with action.
 * cold = whole season / long horizon, refreshed once or twice a day.
 */
export type SyncWindow = 'hot' | 'cold';

/**
 * A slice of the calendar the connector fetched *completely* during this run.
 * Future events of this source/discipline inside [from, to] that were NOT
 * returned are considered removed upstream and get cancelled by the upserter.
 * Only declare coverage when every page of the slice was fetched successfully.
 */
export interface Coverage {
  discipline: DisciplineSlug;
  from: string;
  to: string;
  /**
   * Restrict the slice to these series. Required when the connector fetched
   * only part of the discipline (e.g. a competition list set by env): without
   * it, events of every series of the discipline are removal candidates.
   */
  seriesSlugs?: string[];
}

export interface ConnectorResult {
  events: NormalizedEventInput[];
  coverage: Coverage[];
  /** Non-fatal problems (one game failed, one item skipped...). */
  warnings: string[];
}

export interface ConnectorContext {
  now: Date;
  fetchJson: <T = unknown>(url: string, init?: { headers?: Record<string, string> }) => Promise<T>;
  env: Record<string, string | undefined>;
  log: (msg: string, extra?: Record<string, unknown>) => void;
  /**
   * Restrict the run to these disciplines (the scheduler passes the "hot" ones).
   * Undefined = all disciplines of the connector.
   */
  only?: readonly DisciplineSlug[];
}

export interface SportConnector {
  /** Stable id stored in events.source, e.g. "openf1". */
  readonly id: string;
  readonly disciplines: readonly DisciplineSlug[];
  /** Env vars that must be set for the connector to run (else it is skipped). */
  readonly requiredEnv?: readonly string[];
  fetch(window: SyncWindow, ctx: ConnectorContext): Promise<ConnectorResult>;
  healthCheck(ctx: ConnectorContext): Promise<{ ok: boolean; latencyMs: number; error?: string }>;
}
