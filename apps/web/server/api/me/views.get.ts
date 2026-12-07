import { listUserViews } from '@sc/db';

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event);
  return listUserViews(useDb(), user.id);
});
