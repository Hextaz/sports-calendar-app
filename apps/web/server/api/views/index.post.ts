import { createView } from '@sc/db';
import { CalendarViewConfigSchema } from '@sc/shared';
import { z } from 'zod';

const Body = z.object({
  name: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  config: CalendarViewConfigSchema,
});

/** Create a calendar. Anonymous callers get an edit token (shown once). Logged-in callers own it. */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, Body.parse);
  const userId = await currentUserId(event);
  const { view, editToken } = await createView(useDb(), { ...body, userId });
  setResponseStatus(event, 201);
  return { view: { ...view, userId: undefined }, editToken };
});
