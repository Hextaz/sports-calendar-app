import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Db, DbHandle } from './client.ts';
import { MIGRATIONS_FOLDER } from './migrate.ts';
import * as schema from './schema.ts';
import { seedCatalog } from './seed/index.ts';

/** In-memory Postgres (WASM) with migrations applied and catalog seeded. For tests only. */
export async function createTestDb(): Promise<DbHandle> {
  const client = new PGlite();
  const pg = drizzle(client, { schema });
  await migrate(pg, { migrationsFolder: MIGRATIONS_FOLDER });
  const db = pg as unknown as Db;
  await seedCatalog(db);
  return { db, close: () => client.close() };
}
