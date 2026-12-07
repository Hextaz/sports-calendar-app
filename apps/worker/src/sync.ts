import type { ConnectorContext, DisciplineSlug, SportConnector, SyncWindow } from '@sc/shared';
import { consecutiveFailures, type Db, upsertEvents, writeSyncLog } from '@sc/db';

export interface SyncOutcome {
  ok: boolean;
  source: string;
  window: SyncWindow;
  fetched: number;
  inserted: number;
  updated: number;
  unchanged: number;
  cancelled: number;
  warnings: string[];
  error?: string;
  durationMs: number;
  consecutiveFailures: number;
}

export interface SyncDeps {
  db: Db;
  baseContext: Omit<ConnectorContext, 'now' | 'only'>;
  alert?: (text: string) => Promise<void>;
  alertAfterFailures?: number;
}

export function missingEnv(connector: SportConnector, env: Record<string, string | undefined>): string[] {
  return (connector.requiredEnv ?? []).filter((k) => !env[k]);
}

/** Fetch → validate/upsert → log. Never throws: failures are recorded and alerted. */
export async function runSync(
  deps: SyncDeps,
  connector: SportConnector,
  window: SyncWindow,
  only?: DisciplineSlug[],
): Promise<SyncOutcome> {
  const started = Date.now();
  const runStartedAt = new Date(started);
  const base = { source: connector.id, window, fetched: 0, inserted: 0, updated: 0, unchanged: 0, cancelled: 0 };
  let outcome: SyncOutcome;
  try {
    const result = await connector.fetch(window, { ...deps.baseContext, now: runStartedAt, only });
    const up = await upsertEvents(deps.db, result.events, { source: connector.id, coverage: result.coverage, runStartedAt });
    const warnings = [...result.warnings, ...up.warnings].slice(0, 50);
    outcome = {
      ok: true,
      ...base,
      fetched: up.fetched,
      inserted: up.inserted,
      updated: up.updated,
      unchanged: up.unchanged,
      cancelled: up.cancelled,
      warnings,
      durationMs: Date.now() - started,
      consecutiveFailures: 0,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const durationMs = Date.now() - started;
    await writeSyncLog(deps.db, { ...base, ok: false, warnings: [], error: error.slice(0, 2000), durationMs }).catch(() => {});
    const failures = await consecutiveFailures(deps.db, connector.id).catch(() => 1);
    const threshold = deps.alertAfterFailures ?? 3;
    if (deps.alert && failures === threshold) {
      await deps
        .alert(`⚠️ Connecteur **${connector.id}** en échec ${failures} fois de suite (${window}).\n\`${error.slice(0, 500)}\``)
        .catch(() => {});
    }
    return { ok: false, ...base, warnings: [], error, durationMs, consecutiveFailures: failures };
  }
  // Outside the try: the data is committed, a failing log write must not turn
  // a successful run into a failure (backoff, alert).
  await writeSyncLog(deps.db, { ...outcome, error: null }).catch((err) => {
    deps.baseContext.log(`sync_logs write failed for ${connector.id}`, { error: err instanceof Error ? err.message : String(err) });
  });
  return outcome;
}

export function discordAlert(webhookUrl: string | undefined): ((text: string) => Promise<void>) | undefined {
  if (!webhookUrl) return undefined;
  return async (text: string) => {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: text.slice(0, 1900) }),
    });
  };
}
