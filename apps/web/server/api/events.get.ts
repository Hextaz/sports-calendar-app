import { findEvents } from '@sc/db';
import { EVENTS_API_LIMIT } from '@sc/shared';
import { z } from 'zod';

const Query = z.object({
  c: z.string().min(1).max(8000),
  from: DateParamSchema,
  to: DateParamSchema,
});

/**
 * GET /api/events?c=<base64url config>&from=<iso>&to=<iso>
 * Read-only, never calls an external API, CDN-cacheable (see routeRules).
 */
export default defineEventHandler(async (event) => {
  const q = await getValidatedQuery(event, Query.parse);
  const config = decodeConfigParam(q.c);
  const now = Date.now();
  const from = q.from ?? new Date(now - 6 * 3_600_000);
  let to = q.to ?? new Date(now + 30 * 86_400_000);
  if (to.getTime() - from.getTime() > 120 * 86_400_000) to = new Date(from.getTime() + 120 * 86_400_000);
  return findEvents(useDb(), config, { from, to, limit: EVENTS_API_LIMIT });
});
