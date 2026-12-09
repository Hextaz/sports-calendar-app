import { findEvents, getView, type ViewRecord } from '@sc/db';
import { generateIcs, toIcsEvent, type EventView } from '@sc/shared';
import type { H3Event } from 'h3';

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

/** Renders and sends a feed with the headers shared by the combined and per-rule feeds (only the combined one prefixes titles, #14). */
export function sendIcsFeed(
  event: H3Event,
  feed: { name: string; filename: string; color?: string; events: EventView[]; summaryPrefix?: (e: EventView) => string | undefined },
): string {
  const domain = appDomain();
  const body = generateIcs({
    name: feed.name,
    description: `Calendrier généré par ${useRuntimeConfig().public.appName}`,
    refreshIntervalMinutes: 60,
    prodId: `-//${domain}//sports-calendar//FR`,
    color: feed.color,
    events: feed.events.map((e) => toIcsEvent(e, domain, { summaryPrefix: feed.summaryPrefix?.(e) })),
  });

  setHeader(event, 'content-type', 'text/calendar; charset=utf-8');
  setHeader(event, 'content-disposition', `inline; filename="${feed.filename}"`);
  setHeader(event, 'cache-control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=600');
  return body;
}
