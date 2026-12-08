import { statusBadge, type EventView } from '@sc/shared';

const TONE_COLOR = { live: 'error', warning: 'warning', neutral: 'neutral' } as const;

/** Status badge of an event as Nuxt UI renders it: same label and colour on cards and in the match detail. */
export function statusBadgeProps(event: Pick<EventView, 'status' | 'timeTbd'>) {
  const b = statusBadge(event);
  return b ? { label: b.label, color: TONE_COLOR[b.tone] } : null;
}
