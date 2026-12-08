import { browseCatalog } from '@sc/db';
import { DISCIPLINE_SLUGS } from '@sc/shared';
import { z } from 'zod';

const Query = z.object({ section: z.enum(['featured', 'clubs', ...DISCIPLINE_SLUGS]) });

/** GET /api/catalog/browse?section=featured|clubs|<discipline> — explorer navigation (#13). */
export default defineEventHandler(async (event) => {
  const { section } = await getValidatedQuery(event, Query.parse);
  return browseCatalog(useDb(), section);
});
