import { createDb } from './client.ts';
import { migrate } from './migrate.ts';
import { seedCatalog } from './seed/index.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}
const { db, close } = createDb(url, { max: 1 });
try {
  await migrate(db);
  await seedCatalog(db);
  console.log('migrations applied, catalog seeded');
} finally {
  await close();
}
