import { findEvents } from '@sc/db';

/**
 * GET /api/events?c=<base64url config>&from=<iso>&to=<iso>
 * Read-only, never calls an external API, CDN-cacheable (see routeRules).
 */
export default defineEventHandler(async (event) => {
  const q = getQuery(event);
  const config = decodeConfigParam(q.c);
  const now = Date.now();
  const from = parseDateParam(q.from, new Date(now - 6 * 3_600_000));
  let to = parseDateParam(q.to, new Date(now + 30 * 86_400_000));
  if (to.getTime() - from.getTime() > 120 * 86_400_000) to = new Date(from.getTime() + 120 * 86_400_000);
  return findEvents(useDb(), config, { from, to, limit: 1500 });
});
