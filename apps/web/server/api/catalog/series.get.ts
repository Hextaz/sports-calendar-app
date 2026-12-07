import { listSeries } from '@sc/db';

export default defineEventHandler(async (event) => {
  const { discipline } = getQuery(event);
  return listSeries(useDb(), typeof discipline === 'string' && discipline ? discipline : undefined);
});
