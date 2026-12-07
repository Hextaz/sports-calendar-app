/**
 * One-shot sync, handy in dev and for cron-less setups:
 *   pnpm sync                 # cold sync of every enabled connector
 *   pnpm sync openf1          # one connector
 *   pnpm sync pandascore hot  # hot window
 */
import { CONNECTORS, createFetchJson, HOST_MIN_INTERVAL_MS } from '@sc/connectors';
import { createDb, migrate, seedCatalog } from '@sc/db';
import type { SyncWindow } from '@sc/shared';
import { loadConfig } from './config.ts';
import { missingEnv, runSync } from './sync.ts';

const [, , only, windowArg] = process.argv;
const window: SyncWindow = windowArg === 'hot' ? 'hot' : 'cold';
const config = loadConfig();
const { db, close } = createDb(config.databaseUrl, { max: 2 });

try {
  await migrate(db);
  await seedCatalog(db);
  const selected = CONNECTORS.filter((c) => !only || c.id === only);
  if (!selected.length) throw new Error(`unknown connector "${only}". Known: ${CONNECTORS.map((c) => c.id).join(', ')}`);
  const deps = {
    db,
    baseContext: {
      fetchJson: createFetchJson({ userAgent: config.userAgent, minIntervalMsByHost: HOST_MIN_INTERVAL_MS }),
      env: config.env,
      log: (m: string) => console.log(m),
    },
  };
  let failed = false;
  for (const c of selected) {
    const missing = missingEnv(c, config.env);
    if (missing.length) {
      console.log(`- ${c.id}: skipped (missing ${missing.join(', ')})`);
      continue;
    }
    const o = await runSync(deps, c, window);
    failed ||= !o.ok;
    console.log(
      `- ${c.id} [${window}] ${o.ok ? 'ok' : 'FAILED'} fetched=${o.fetched} inserted=${o.inserted} updated=${o.updated} unchanged=${o.unchanged} cancelled=${o.cancelled} ${o.durationMs}ms`,
    );
    for (const w of o.warnings.slice(0, 5)) console.log(`    warn: ${w}`);
    if (o.error) console.log(`    error: ${o.error}`);
  }
  process.exitCode = failed ? 1 : 0;
} finally {
  await close();
}
