import { getDiscipline } from './contracts/disciplines.ts';
import type { EventKind, EventStatus, Stream } from './contracts/event.ts';
import type { IcsEvent } from './ics/generate.ts';

/** Read model returned by the API and consumed by the PWA and the .ics feed. */
export interface EventView {
  id: string;
  discipline: string;
  series: { slug: string; name: string };
  competition: { ref: string; name: string; season: string | null };
  kind: EventKind;
  title: string;
  status: EventStatus;
  startAt: string;
  endAt: string | null;
  timeTbd: boolean;
  tags: string[];
  slots: Array<{
    slot: number;
    participant: {
      ref: string;
      name: string;
      shortName: string | null;
      countryCode: string | null;
      logoUrl: string | null;
      organization: string | null;
    } | null;
    label: string | null;
    score: string | null;
  }>;
  streams: Stream[];
  url: string | null;
  venue: string | null;
  icsSequence: number;
  updatedAt: string;
}

/** Remove everything that could reveal a result. Applied at read time only. */
export function applyAntiSpoiler(event: EventView): EventView {
  return {
    ...event,
    slots: event.slots.map((s) => ({ ...s, score: null })),
  };
}

function slotName(slot: EventView['slots'][number] | undefined): string {
  if (!slot) return 'TBD';
  return slot.participant?.shortName || slot.participant?.name || slot.label || 'TBD';
}

/** Human title: "[CoD] TOR vs PAR · Call of Duty League" or "[F1] Bahrain Grand Prix – Race". */
export function eventSummary(event: EventView): string {
  const d = getDiscipline(event.discipline);
  const prefix = `[${d?.shortName ?? event.discipline}]`;
  if (event.kind === 'match' && event.slots.length >= 2) {
    const sorted = [...event.slots].sort((a, b) => a.slot - b.slot);
    const vs = sorted.map((s) => {
      const name = slotName(s);
      return s.score != null ? `${name} (${s.score})` : name;
    });
    return `${prefix} ${vs.join(' vs ')} · ${event.series.name}`;
  }
  return `${prefix} ${event.title}`;
}

const STATUS_LABEL: Record<EventStatus, string> = {
  scheduled: 'Programmé',
  tentative: 'À confirmer',
  live: 'En cours',
  finished: 'Terminé',
  postponed: 'Reporté',
  cancelled: 'Annulé',
};

export function statusLabel(status: EventStatus): string {
  return STATUS_LABEL[status];
}

export function estimatedEnd(event: EventView): Date {
  if (event.endAt) return new Date(event.endAt);
  const minutes = getDiscipline(event.discipline)?.defaultDurationMin ?? 90;
  const bo = event.tags.find((t) => /^bo\d+$/.test(t));
  const factor = bo && event.kind === 'match' ? Math.max(1, Math.ceil(Number(bo.slice(2)) * 0.75)) : 1;
  return new Date(new Date(event.startAt).getTime() + minutes * factor * 60_000);
}

export function toIcsEvent(event: EventView, domain: string): IcsEvent {
  const lines: string[] = [];
  if (event.kind === 'match') lines.push(event.title);
  lines.push(event.competition.name);
  if (event.timeTbd) lines.push('Horaire à confirmer');
  if (event.status === 'postponed') lines.push('Reporté');
  const mainStream = event.streams.find((s) => s.main) ?? event.streams[0];
  if (mainStream) lines.push(`Stream : ${mainStream.url}`);
  if (event.url) lines.push(event.url);

  const status: IcsEvent['status'] =
    event.status === 'cancelled' ? 'CANCELLED' : event.status === 'tentative' || event.status === 'postponed' || event.timeTbd ? 'TENTATIVE' : 'CONFIRMED';

  return {
    uid: `${event.id}@${domain}`,
    sequence: event.icsSequence,
    updatedAt: new Date(event.updatedAt),
    start: new Date(event.startAt),
    end: estimatedEnd(event),
    allDay: event.timeTbd,
    summary: eventSummary(event),
    description: lines.join('\n'),
    location: event.venue ?? undefined,
    url: mainStream?.url ?? event.url ?? undefined,
    status,
    categories: [getDiscipline(event.discipline)?.name ?? event.discipline, event.series.name],
  };
}
