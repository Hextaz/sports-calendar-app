/**
 * GET /ics/<slug>.ics — combined subscription feed: every event of the programme, once.
 */
export default defineEventHandler(async (event) => {
  const file = getRouterParam(event, 'file') ?? '';
  const slug = file.replace(/\.ics$/, '');
  const view = await feedView(slug);
  return sendIcsFeed(event, { name: view.name, filename: `${slug}.ics`, events: await feedEvents(view) });
});
