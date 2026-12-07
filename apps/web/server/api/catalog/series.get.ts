import { listSeries } from '@sc/db';
import { z } from 'zod';

const Query = z.object({ discipline: z.string().trim().max(80).optional() });

export default defineEventHandler(async (event) => {
  const { discipline } = await getValidatedQuery(event, Query.parse);
  return listSeries(useDb(), discipline || undefined);
});
