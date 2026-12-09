import { searchParticipants } from '@sc/db';
import { z } from 'zod';

const Param = z.string().trim().max(80).optional().transform((v) => v || undefined);
const Query = z.object({ q: Param, discipline: Param, series: Param, organization: Param });

export default defineEventHandler(async (event) => {
  const q = await getValidatedQuery(event, Query.parse);
  return searchParticipants(useDb(), { ...q, limit: 60 });
});
