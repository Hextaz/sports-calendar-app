import { disciplineCounts } from '@sc/db';
import { DISCIPLINES } from '@sc/shared';

/** Static discipline catalogue + number of upcoming events per discipline. */
export default defineEventHandler(async () => {
  const counts = await disciplineCounts(useDb());
  return DISCIPLINES.map((d) => ({ ...d, upcoming: counts[d.slug] ?? 0 }));
});
