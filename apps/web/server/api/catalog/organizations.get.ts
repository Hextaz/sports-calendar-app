import { listOrganizations } from '@sc/db';
import { z } from 'zod';

const Query = z.object({ q: z.string().trim().max(80).optional() });

export default defineEventHandler(async (event) => {
  const { q } = await getValidatedQuery(event, Query.parse);
  return listOrganizations(useDb(), q || undefined);
});
