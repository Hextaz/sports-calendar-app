import { desc, eq } from 'drizzle-orm';
import type { Db } from './client.ts';
import { syncLogs } from './schema.ts';

export type SyncLogInput = typeof syncLogs.$inferInsert;

export async function writeSyncLog(db: Db, log: SyncLogInput): Promise<void> {
  await db.insert(syncLogs).values(log);
}

/** Number of consecutive failed runs for a source (most recent first). */
export async function consecutiveFailures(db: Db, source: string, lookback = 10): Promise<number> {
  const rows = await db
    .select({ ok: syncLogs.ok })
    .from(syncLogs)
    .where(eq(syncLogs.source, source))
    .orderBy(desc(syncLogs.ranAt), desc(syncLogs.id))
    .limit(lookback);
  let n = 0;
  for (const r of rows) {
    if (r.ok) break;
    n++;
  }
  return n;
}

export async function lastSyncs(db: Db, limit = 50) {
  return db.select().from(syncLogs).orderBy(desc(syncLogs.ranAt), desc(syncLogs.id)).limit(limit);
}
