import { mergeViews, ViewConflictError, ViewForbiddenError } from '@sc/db';
import { z } from 'zod';

const ViewRef = z.object({ slug: z.string().min(1).max(40), editToken: z.string().max(200).optional() });
const Body = z.object({ keep: ViewRef, others: z.array(ViewRef).min(1).max(50) });

/**
 * Merge calendars into one programme (#10). Every calendar needs its edit token
 * or the session of its owner (SEC-13); the merge is atomic.
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, Body.parse);
  try {
    const res = await mergeViews(useDb(), { ...body, userId: await currentUserId(event) });
    if (!res) throw createError({ statusCode: 404, statusMessage: 'calendar not found' });
    // never expose the owner's account id (same as GET)
    return { ...res, view: { ...res.view, userId: undefined } };
  } catch (err) {
    if (err instanceof ViewForbiddenError) throw createError({ statusCode: 403, statusMessage: 'not allowed to merge these calendars' });
    if (err instanceof ViewConflictError) throw createError({ statusCode: 409, statusMessage: 'calendar already merged into a programme' });
    throw err;
  }
});
