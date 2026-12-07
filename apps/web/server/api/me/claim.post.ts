import { claimViews } from '@sc/db';
import { z } from 'zod';

const Body = z.object({ items: z.array(z.object({ slug: z.string().max(40), editToken: z.string().max(200) })).max(50) });

/** Attach anonymous calendars of this device to the logged-in account. */
export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event);
  const { items } = await readValidatedBody(event, Body.parse);
  return { claimed: await claimViews(useDb(), user.id, items) };
});
