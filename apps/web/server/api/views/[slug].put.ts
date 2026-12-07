import { updateView, ViewForbiddenError } from '@sc/db';
import { CalendarViewConfigSchema } from '@sc/shared';
import { z } from 'zod';

const Body = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  config: CalendarViewConfigSchema.optional(),
});

export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, Body.parse);
  try {
    const view = await updateView(useDb(), getRouterParam(event, 'slug') ?? '', { editToken: editTokenFrom(event), userId: await currentUserId(event) }, body);
    if (!view) throw createError({ statusCode: 404, statusMessage: 'calendar not found' });
    // never expose the owner's account id (same as GET)
    return { ...view, userId: undefined };
  } catch (err) {
    if (err instanceof ViewForbiddenError) throw createError({ statusCode: 403, statusMessage: 'not allowed to edit this calendar' });
    throw err;
  }
});
