import { getDiscipline } from './contracts/disciplines.ts';
import type { EventKind, EventStatus, Stream } from './contracts/event.ts';
import type { CalendarViewConfig, FilterRule } from './contracts/filters.ts';
import type { IcsEvent } from './ics/generate.ts';
import { ruleColor, ruleColorTokens, type RuleColorTokens } from './palette.ts';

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
  /** Ids of the view's rules matching this event, in rule order (the first one gives the colour). */
  matchedRuleIds: string[];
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

/** Name shown for a slot: short name, full name, label (« Vainqueur QF1 »), else TBD. */
export function slotName(slot: EventView['slots'][number] | undefined): string {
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

/** Status badge of an event in the app (list cards and grid slots); `null` for a plain scheduled event. */
export interface StatusBadge {
  label: string;
  tone: 'live' | 'warning' | 'neutral';
}

export function statusBadge(event: Pick<EventView, 'status' | 'timeTbd'>): StatusBadge | null {
  switch (event.status) {
    case 'live':
      return { label: 'En direct', tone: 'live' };
    case 'tentative':
      return { label: 'À confirmer', tone: 'warning' };
    case 'postponed':
      return { label: 'Reporté', tone: 'warning' };
    case 'finished':
      return { label: 'Terminé', tone: 'neutral' };
    case 'cancelled':
      return { label: 'Annulé', tone: 'neutral' };
    default:
      return event.timeTbd ? { label: 'Horaire à confirmer', tone: 'warning' } : null;
  }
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

/** Display names used to describe a rule (catalogue loaded by the client). */
export interface RuleNames {
  disciplines: Record<string, string>;
}

/** Short human description of a rule, used in chips and the left column. */
export function describeRule(rule: FilterRule, names: RuleNames): string {
  if (rule.label) return rule.label;
  const parts: string[] = [];
  if (rule.organizations?.length) parts.push(rule.organizations.join(', '));
  if (rule.participants?.length) parts.push(`${rule.participants.length} équipe(s)`);
  if (rule.series?.length) parts.push(`${rule.series.length} compétition(s)`);
  if (rule.countries?.length) parts.push(rule.countries.join(', '));
  if (rule.disciplines?.length) parts.push(rule.disciplines.map((d) => names.disciplines[d] ?? d).join(', '));
  return parts.join(' · ') || 'Règle';
}

/**
 * Secondary line of a rule in the left column: what it follows, then its sports.
 * The most specific criterion wins (a team rule may also list its discipline).
 */
export function describeRuleKind(rule: FilterRule, names: RuleNames): string {
  const kind = rule.participants?.length
    ? 'Équipe'
    : rule.organizations?.length
      ? 'Club esport'
      : rule.series?.length || rule.competitions?.length
        ? 'Compétition'
        : rule.countries?.length
          ? 'Pays'
          : 'Discipline';
  const sports = (rule.disciplines ?? []).map((d) => names.disciplines[d] ?? d);
  return [kind, ...sports].join(' · ');
}

/** What an event card needs to know about one rule of the programme. */
export interface RuleDisplay {
  id: string;
  label: string;
  tokens: RuleColorTokens;
}

/** Display data of the rules, keyed by id, in rule order (the first matching rule colours an event). */
export function ruleDisplays(rules: readonly FilterRule[], names: RuleNames): Map<string, RuleDisplay> {
  const map = new Map<string, RuleDisplay>();
  rules.forEach((rule, index) => {
    // duplicate ids (never generated by the app): the first rule of that id is shown (FLT-13)
    if (map.has(rule.id)) return;
    map.set(rule.id, { id: rule.id, label: describeRule(rule, names), tokens: ruleColorTokens(ruleColor(rule, index)) });
  });
  return map;
}

/**
 * Rules matching an event (`EventView.matchedRuleIds`), in rule order: the first gives the colour.
 * Ids missing from `displays` (events fetched for a previous version of the rules) are skipped.
 */
export function matchedRuleDisplays(matchedRuleIds: readonly string[], displays: ReadonlyMap<string, RuleDisplay>): RuleDisplay[] {
  return [...new Set(matchedRuleIds)].flatMap((id) => displays.get(id) ?? []);
}

/**
 * The config without display-only fields (colour, label): they do not change which events match,
 * so leaving them out of `?c=` keeps the events query and its CDN cache key stable when they change.
 */
export function filterOnlyConfig(config: CalendarViewConfig): CalendarViewConfig {
  return { ...config, rules: config.rules.map(({ color: _color, label: _label, ...rule }) => rule) };
}
