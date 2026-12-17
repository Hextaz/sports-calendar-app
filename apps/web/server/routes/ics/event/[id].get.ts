import { findEventById } from '@sc/db';
import { generateIcs, singleEventCalendar } from '@sc/shared';
import { z } from 'zod';

const EventFile = z.string().regex(/^[0-9a-f-]+\.ics$/i).transform((f) => f.slice(0, -4)).pipe(z.uuid());

/**
 * GET /ics/event/<uuid>.ics — one event to add to a calendar, from the match detail (#33, ICS-14).
 * Same UID as in the feeds (the calendar merges, never duplicates); a cancelled event is served
 * with STATUS:CANCELLED; no score (anti-spoiler). An id that is not a UUID is a 400, an unknown one a 404.
 * View slugs are 14 characters long: the static « event » segment never hides a rule feed.
 */
export default defineEventHandler(async (event) => {
  const parsed = EventFile.safeParse(getRouterParam(event, 'id') ?? '');
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'invalid event id' });

  const found = await findEventById(useDb(), parsed.data);
  if (!found) throw createError({ statusCode: 404, statusMessage: 'event not found' });

  const body = generateIcs(singleEventCalendar(found, appDomain(), useRuntimeConfig().public.appName));
  setHeader(event, 'content-type', 'text/calendar; charset=utf-8');
  setHeader(event, 'content-disposition', `attachment; filename="match-${parsed.data.slice(0, 8)}.ics"`);
  setHeader(event, 'cache-control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=600');
  return body;
});
