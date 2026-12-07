import { createDb, type Db } from '@sc/db';

let handle: ReturnType<typeof createDb> | undefined;

/** Lazily-created, process-wide connection pool. */
export function useDb(): Db {
  if (!handle) {
    const url = useRuntimeConfig().databaseUrl || process.env.DATABASE_URL;
    if (!url) throw createError({ statusCode: 500, statusMessage: 'DATABASE_URL is not configured' });
    handle = createDb(url, { max: 10 });
  }
  return handle.db;
}
