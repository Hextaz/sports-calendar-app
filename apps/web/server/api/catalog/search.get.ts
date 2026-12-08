import { searchCatalog } from '@sc/db';
import { MAX_SEARCH_LENGTH, MIN_SEARCH_LENGTH } from '@sc/shared';
import { z } from 'zod';

const Query = z.object({ q: z.string().trim().min(MIN_SEARCH_LENGTH).max(MAX_SEARCH_LENGTH) });

/** GET /api/catalog/search?q= — sports, competitions, clubs and teams mixed (#13), at most 30. */
export default defineEventHandler(async (event) => {
  const { q } = await getValidatedQuery(event, Query.parse);
  return searchCatalog(useDb(), { q });
});
