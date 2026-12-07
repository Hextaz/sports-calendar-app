import type { H3Event } from 'h3';

/** Current account id, or null for anonymous visitors. */
export async function currentUserId(event: H3Event): Promise<string | null> {
  const session = await getUserSession(event);
  return session.user?.id ?? null;
}

export function editTokenFrom(event: H3Event): string | null {
  const header = getHeader(event, 'x-edit-token');
  return header && header.length < 200 ? header : null;
}
