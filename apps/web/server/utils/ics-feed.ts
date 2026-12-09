import { findEvents, getView, type ViewRecord } from '@sc/db';
import { DISCIPLINES, feedIcsEvents, generateIcs, type EventView, type FeedTarget, type RuleNames } from '@sc/shared';
import type { H3Event } from 'h3';

/** Names used by the feed titles and rule names, shared by the combined and per-rule feeds. */
export const FEED_RULE_NAMES: RuleNames = { disciplines: Object.fromEntries(DISCIPLINES.map((d) => [d.slug, d.name])) };

/** View of a feed URL, 404 when unknown (ICS-06): never an empty calendar for a missing view. */
export async function feedView(slug: string): Promise<ViewRecord> {
  const view = await getView(useDb(), slug, { touch: true });
  if (!view) throw createError({ statusCode: 404, statusMessage: 'calendar not found' });
  return view;
}

/**
 * Events of a subscription feed: the whole programme, or with `firstRuleId` the feed of one rule
 * (filtered in SQL, ICS-10). Cancelled events are included (STATUS:CANCELLED) so calendar apps remove them.
 */
export function feedEvents(view: ViewRecord, firstRuleId?: string): Promise<EventView[]> {
  const now = Date.now();
  return findEvents(useDb(), view.config, {
    from: new Date(now - 14 * 86_400_000),
    to: new Date(now + 240 * 86_400_000),
    includeCancelled: true,
    limit: 5000,
    firstRuleId,
  });
}

/**
 * Renders and sends a feed with the headers shared by the combined and per-rule feeds.
 * `target` says which one it is: only the combined feed may prefix titles (#14, ICS-13).
 */
export function sendIcsFeed(
  event: H3Event,
  feed: { name: string; filename: string; color?: string; events: EventView[]; target: FeedTarget },
): string {
  const domain = appDomain();
  const body = generateIcs({
    name: feed.name,
    description: `Calendrier généré par ${useRuntimeConfig().public.appName}`,
    refreshIntervalMinutes: 60,
    prodId: `-//${domain}//sports-calendar//FR`,
    color: feed.color,
    events: feedIcsEvents(feed.events, domain, feed.target, FEED_RULE_NAMES),
  });

  setHeader(event, 'content-type', 'text/calendar; charset=utf-8');
  setHeader(event, 'content-disposition', `inline; filename="${feed.filename}"`);
  setHeader(event, 'cache-control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=600');
  return body;
}
