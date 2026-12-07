import { listOrganizations } from '@sc/db';

export default defineEventHandler(async (event) => {
  const { q } = getQuery(event);
  return listOrganizations(useDb(), typeof q === 'string' ? q.slice(0, 80) : undefined);
});
