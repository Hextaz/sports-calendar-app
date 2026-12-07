import { deleteView, ViewForbiddenError } from '@sc/db';

export default defineEventHandler(async (event) => {
  try {
    const ok = await deleteView(useDb(), getRouterParam(event, 'slug') ?? '', { editToken: editTokenFrom(event), userId: await currentUserId(event) });
    if (!ok) throw createError({ statusCode: 404, statusMessage: 'calendar not found' });
    setResponseStatus(event, 204);
    return null;
  } catch (err) {
    if (err instanceof ViewForbiddenError) throw createError({ statusCode: 403, statusMessage: 'not allowed to delete this calendar' });
    throw err;
  }
});
