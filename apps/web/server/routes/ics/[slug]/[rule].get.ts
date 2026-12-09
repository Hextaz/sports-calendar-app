import { parseRuleFeedFile, resolveRuleFeed } from '@sc/shared';

/**
 * GET /ics/<slug>/<encodeURIComponent(ruleId)>.ics — feed of one rule (#9).
 * An event is only in the feed of its first matching rule (ICS-08). A rule removed from the
 * programme serves a valid empty calendar so subscribed apps drop its events (ICS-07);
 * an unknown programme is still a 404 (ICS-06).
 */
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') ?? '';
  // raw segment, decoded once here: an encoded "/" stays inside the rule id (ICS-09)
  const ruleId = parseRuleFeedFile(getRouterParam(event, 'rule') ?? '');
  if (ruleId === null) throw createError({ statusCode: 400, statusMessage: 'invalid rule feed' });

  const view = await feedView(slug);
  const feed = resolveRuleFeed(view.name, view.config, ruleId, FEED_RULE_NAMES);
  const filename = `${slug}-regle.ics`;
  if (feed.kind === 'removed') return sendIcsFeed(event, { name: feed.name, filename, events: [], target: { kind: 'rule' } });
  return sendIcsFeed(event, { name: feed.name, filename, color: feed.color, events: await feedEvents(view, feed.ruleId), target: { kind: 'rule' } });
});
