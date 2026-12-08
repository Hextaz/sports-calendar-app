import { participantSeries } from '@sc/db';
import { StableRefSchema } from '@sc/shared';
import { z } from 'zod';

const Query = z.object({ ref: StableRefSchema.max(120) });

/** GET /api/catalog/team-series?ref=<source>:<externalId> — competitions of a team (« Équipe » panel). */
export default defineEventHandler(async (event) => {
  const { ref } = await getValidatedQuery(event, Query.parse);
  return participantSeries(useDb(), ref);
});
