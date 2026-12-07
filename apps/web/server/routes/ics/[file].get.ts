import { findEvents, getView } from '@sc/db';
import { generateIcs, toIcsEvent } from '@sc/shared';

/**
 * GET /ics/<slug>.ics — subscription feed.
 * Includes cancelled events (STATUS:CANCELLED) so calendar apps remove them.
 */
export default defineEventHandler(async (event) => {
  const file = getRouterParam(event, 'file') ?? '';
  const slug = file.replace(/\.ics$/, '');
  const db = useDb();
  const view = await getView(db, slug, { touch: true });
  if (!view) throw createError({ statusCode: 404, statusMessage: 'calendar not found' });

  const now = Date.now();
  const events = await findEvents(db, view.config, {
    from: new Date(now - 14 * 86_400_000),
    to: new Date(now + 240 * 86_400_000),
    includeCancelled: true,
    limit: 5000,
  });
  const domain = appDomain();
  const body = generateIcs({
    name: view.name,
    description: `Calendrier généré par ${useRuntimeConfig().public.appName}`,
    refreshIntervalMinutes: 60,
    prodId: `-//${domain}//sports-calendar//FR`,
    events: events.map((e) => toIcsEvent(e, domain)),
  });

  setHeader(event, 'content-type', 'text/calendar; charset=utf-8');
  setHeader(event, 'content-disposition', `inline; filename="${slug}.ics"`);
  setHeader(event, 'cache-control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=600');
  return body;
});
