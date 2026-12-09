import { combinedSummaryPrefix, DISCIPLINES } from '@sc/shared';

const names = { disciplines: Object.fromEntries(DISCIPLINES.map((d) => [d.slug, d.name])) };

/**
 * GET /ics/<slug>.ics — combined subscription feed: every event of the programme, once.
 * Titles start with the first matching rule when the programme opted in (#14, ICS-11 to ICS-13).
 */
export default defineEventHandler(async (event) => {
  const file = getRouterParam(event, 'file') ?? '';
  const slug = file.replace(/\.ics$/, '');
  const view = await feedView(slug);
  return sendIcsFeed(event, {
    name: view.name,
    filename: `${slug}.ics`,
    events: await feedEvents(view),
    summaryPrefix: (e) => combinedSummaryPrefix(e, view.config, names),
  });
});
