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

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** The rule's name is already in the event title (« Karmine Corp » for « Karmine Corp – Fnatic »): not repeated in the list (#29). */
export function ruleLabelIsRedundant(label: string, title: string): boolean {
  const l = fold(label);
  return l.length > 0 && fold(title).includes(l);
}

/** Human title: "[CoD] TOR vs PAR · Call of Duty League" or "[F1] Bahrain Grand Prix – Race". */
export function eventSummary(event: EventView): string {
  const d = getDiscipline(event.discipline);
  return `[${d?.shortName ?? event.discipline}] ${summaryBody(event)}`;
}

/** Title without its bracketed prefix: "TOR vs PAR · Call of Duty League". */
function summaryBody(event: EventView): string {
  if (event.kind === 'match' && event.slots.length >= 2) {
    const sorted = [...event.slots].sort((a, b) => a.slot - b.slot);
    const vs = sorted.map((s) => {
      const name = slotName(s);
      return s.score != null ? `${name} (${s.score})` : name;
    });
    return `${vs.join(' vs ')} · ${event.series.name}`;
  }
  return event.title;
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

/** Date line of the match detail: « Samedi 6 décembre · 20:45 », the year only when it is not `now`'s. */
export function detailWhen(event: Pick<EventView, 'startAt' | 'timeTbd'>, now: Date): string {
  const start = new Date(event.startAt);
  // time TBD: stored at 00:00Z, shown on its UTC date like the list (PRE-04)
  const timeZone = event.timeTbd ? 'UTC' : undefined;
  const year = Number(start.toLocaleDateString('fr-FR', { year: 'numeric', timeZone }));
  const date = start.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(year !== now.getFullYear() ? { year: 'numeric' } : {}),
    timeZone,
  });
  const time = event.timeTbd ? 'Horaire à confirmer' : start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${date.charAt(0).toUpperCase()}${date.slice(1)} · ${time}`;
}

/** « ≈ 1 h 55 » (estimated from the discipline and the format), « 1 h 45 » when the end is known; `null` if the time is unknown. */
export function durationLabel(event: EventView): string | null {
  if (event.timeTbd) return null;
  const minutes = Math.round((estimatedEnd(event).getTime() - new Date(event.startAt).getTime()) / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const text = h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
  return event.endAt ? text : `≈ ${text}`;
}

export type DetailScore = { kind: 'score'; scores: string[] } | { kind: 'hidden' };

/**
 * Score of the match detail, in slot order, for the two sides it shows (first two slots). Anti-spoiler:
 * « Score masqué » for a finished or live match, never a score (the API already strips them, FLT-07).
 * `null`: nothing to show.
 */
export function detailScore(event: EventView, antiSpoiler: boolean): DetailScore | null {
  if (antiSpoiler) return event.status === 'finished' || event.status === 'live' ? { kind: 'hidden' } : null;
  const scores = [...event.slots].sort((a, b) => a.slot - b.slot).slice(0, 2).map((s) => s.score);
  if (scores.length < 2 || scores.some((s) => s == null)) return null;
  return { kind: 'score', scores: scores.filter((s): s is string => s != null) };
}

/** Shown in place of a missing or broken logo: short name up to 4 characters, else initials (« SRF »). */
export function participantInitials(p: { name: string; shortName: string | null }): string {
  const short = p.shortName?.trim();
  if (short && short.length <= 4) return short.toUpperCase();
  const words = p.name.split(/[\s\-–]+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter((w) => /^\p{L}/u.test(w));
  if (!words.length) return '?';
  // « Olympique de Marseille » ⇒ OM: lowercase particles are skipped when capitalised words remain
  const capitalised = words.filter((w) => /^\p{Lu}/u.test(w));
  const kept = capitalised.length >= 2 ? capitalised : words;
  const text = kept.length === 1 ? kept[0]!.slice(0, 3) : kept.slice(0, 3).map((w) => w[0]).join('');
  return text.toUpperCase();
}

/** Stage tags, most specific first. */
const PHASE_TAGS = ['final', 'knockout', 'playoffs', 'group_stage', 'league_stage'] as const;

/** Phase shown next to the competition in the match detail (most specific stage tag), `null` if none. */
export function phaseTag(tags: readonly string[]): (typeof PHASE_TAGS)[number] | null {
  return PHASE_TAGS.find((t) => tags.includes(t)) ?? null;
}

/**
 * `summaryPrefix` (combined feed, #14): text shown in brackets in place of the discipline
 * (« [PSG] Lens vs PSG · Ligue 1 »). Escaped with the rest of the SUMMARY by generateIcs (ICS-11).
 */
export function toIcsEvent(event: EventView, domain: string, options: { summaryPrefix?: string } = {}): IcsEvent {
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
    summary: options.summaryPrefix ? `[${options.summaryPrefix}] ${summaryBody(event)}` : eventSummary(event),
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
 * The config without display-only fields (colour, label, feed title prefix): they do not change which events match,
 * so leaving them out of `?c=` keeps the events query and its CDN cache key stable when they change.
 */
export function filterOnlyConfig(config: CalendarViewConfig): CalendarViewConfig {
  const { prefixSummary: _prefixSummary, ...rest } = config;
  return { ...rest, rules: config.rules.map(({ color: _color, label: _label, ...rule }) => rule) };
}

/** How far ahead « À suivre » looks (PRE-16): past it, the banner is hidden. */
export const NEXT_HORIZON_MS = 24 * 3_600_000;

/**
 * Banner above the planning (#32, PRE-16): matches in progress (`live`), then the next match with a
 * known time that starts within 24 h (`scheduled` or `tentative`). `events`: already filtered by the
 * rules shown (PRE-07), in any order. Nothing to show: `{ live: [], next: null }`.
 */
export function liveAndNext(events: readonly EventView[], now: number): { live: EventView[]; next: EventView | null } {
  const byStart = [...events].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  const live = byStart.filter((e) => e.status === 'live');
  const next =
    byStart.find((e) => {
      const start = Date.parse(e.startAt);
      return !e.timeTbd && (e.status === 'scheduled' || e.status === 'tentative') && start > now && start - now <= NEXT_HORIZON_MS;
    }) ?? null;
  return { live, next };
}

/** « dans 2 h 10 », « dans 45 min » (PRE-16). */
export function countdownLabel(start: number, now: number): string {
  const minutes = Math.floor((start - now) / 60_000);
  if (minutes < 1) return 'dans moins d’une minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `dans ${m} min`;
  return m ? `dans ${h} h ${String(m).padStart(2, '0')}` : `dans ${h} h`;
}

/**
 * « Mis à jour il y a 3 min » (#35, PRE-17). Both times come from this device's clock, so a wrong
 * clock does not matter; one changed meanwhile (load time in the future) reads « à l'instant ».
 */
export function updatedAgoLabel(loadedAt: number, now: number): string {
  const minutes = Math.floor((now - loadedAt) / 60_000);
  if (minutes < 1) return 'Mis à jour à l’instant';
  if (minutes < 60) return `Mis à jour il y a ${minutes} min`;
  return `Mis à jour il y a ${Math.floor(minutes / 60)} h`;
}
