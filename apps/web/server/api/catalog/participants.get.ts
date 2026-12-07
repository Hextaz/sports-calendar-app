import { searchParticipants } from '@sc/db';

export default defineEventHandler(async (event) => {
  const q = getQuery(event);
  const str = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 80) : undefined);
  return searchParticipants(useDb(), { q: str(q.q), discipline: str(q.discipline), series: str(q.series), limit: 60 });
});
