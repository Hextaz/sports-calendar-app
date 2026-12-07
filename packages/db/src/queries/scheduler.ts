import { sql } from 'drizzle-orm';
import type { Db } from '../client.ts';

/**
 * Disciplines that deserve the "hot" sync cadence: something live, or
 * starting within `hoursAhead`, or started within the last 6 hours.
 */
export async function hotDisciplines(db: Db, hoursAhead = 48): Promise<string[]> {
  const res = await db.execute(sql`
    select distinct d.slug
    from events e join disciplines d on d.id = e.discipline_id
    where e.status in ('scheduled','tentative','live')
      and e.start_at between now() - interval '6 hours' and now() + make_interval(hours => ${hoursAhead})
  `);
  const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as Array<{ slug: string }>;
  return rows.map((r) => r.slug);
}
