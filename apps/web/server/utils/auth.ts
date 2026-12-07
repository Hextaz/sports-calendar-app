import type { H3Event } from 'h3';
import { z } from 'zod';

const EditTokenSchema = z.string().min(1).max(200);

/** Current account id, or null for anonymous visitors. */
export async function currentUserId(event: H3Event): Promise<string | null> {
  const session = await getUserSession(event);
  return session.user?.id ?? null;
}

/** `x-edit-token` header, validated. Absent → null; malformed → 400. */
export function editTokenFrom(event: H3Event): string | null {
  const header = getHeader(event, 'x-edit-token');
  if (header === undefined) return null;
  const parsed = EditTokenSchema.safeParse(header);
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'invalid x-edit-token header' });
  return parsed.data;
}
