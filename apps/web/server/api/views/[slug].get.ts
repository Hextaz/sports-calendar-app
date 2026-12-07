import { getView } from '@sc/db';

export default defineEventHandler(async (event) => {
  const view = await getView(useDb(), getRouterParam(event, 'slug') ?? '');
  if (!view) throw createError({ statusCode: 404, statusMessage: 'calendar not found' });
  const userId = await currentUserId(event);
  return { ...view, userId: undefined, isOwner: userId != null && view.userId === userId };
});
