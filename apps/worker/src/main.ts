import { CONNECTORS, createFetchJson, HOST_MIN_INTERVAL_MS } from '@sc/connectors';
import { createDb, hotDisciplines, migrate, purgeCancelled, seedCatalog } from '@sc/db';
import { loadConfig } from './config.ts';
import { backoffMs, planRuns, type ConnectorState } from './plan.ts';
import { discordAlert, missingEnv, runSync } from './sync.ts';

const TICK_MS = 60_000;

function log(msg: string, extra?: Record<string, unknown>) {
  console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }));
}

const config = loadConfig();
const { db, close } = createDb(config.databaseUrl, { max: 4 });

await migrate(db);
await seedCatalog(db);
log('database ready');

const enabled = CONNECTORS.filter((c) => {
  const missing = missingEnv(c, config.env);
  if (missing.length) log('connector disabled', { connector: c.id, missing });
  return missing.length === 0;
});

const deps = {
  db,
  baseContext: {
    fetchJson: createFetchJson({ userAgent: config.userAgent, minIntervalMsByHost: HOST_MIN_INTERVAL_MS }),
    env: config.env,
    log,
  },
  alert: discordAlert(config.discordWebhookUrl),
  alertAfterFailures: config.alertAfterFailures,
};

const state = new Map<string, ConnectorState>();
let lastPurge = 0;
let stopping = false;
let running: Promise<void> | null = null;

async function tick() {
  const now = Date.now();
  const hot = await hotDisciplines(db, config.hotHorizonHours).catch(() => [] as string[]);
  const runs = planRuns({
    now,
    connectors: enabled,
    state,
    hotDisciplines: hot,
    hotIntervalMs: config.hotIntervalMin * 60_000,
    coldIntervalMs: config.coldIntervalHours * 3_600_000,
  });

  for (const run of runs) {
    if (stopping) return;
    const outcome = await runSync(deps, run.connector, run.window, run.only);
    const st = state.get(run.connector.id) ?? {};
    if (outcome.ok) {
      st.retryAfter = undefined;
      if (run.window === 'cold') st.lastColdAt = now;
      st.lastHotAt = now;
    } else {
      st.retryAfter = Date.now() + backoffMs(outcome.consecutiveFailures);
    }
    state.set(run.connector.id, st);
    const { warnings, ...summary } = outcome;
    log('sync', { ...summary, only: run.only, warnings: warnings.length, firstWarning: warnings[0] });
  }

  if (now - lastPurge > 24 * 3_600_000) {
    const purged = await purgeCancelled(db, 7);
    lastPurge = now;
    if (purged) log('purged cancelled events', { purged });
  }
}

async function loop() {
  while (!stopping) {
    running = tick().catch((err) => log('tick failed', { error: String(err) }));
    await running;
    running = null;
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log('stopping', { signal });
  await running;
  await close();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

log('worker started', { connectors: enabled.map((c) => c.id), hotIntervalMin: config.hotIntervalMin, coldIntervalHours: config.coldIntervalHours });
void loop();
