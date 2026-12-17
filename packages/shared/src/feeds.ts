import { z } from 'zod';
import type { CalendarViewConfig, FilterRule } from './contracts/filters.ts';
import { ruleColor } from './palette.ts';
import type { IcsCalendar, IcsEvent } from './ics/generate.ts';
import { describeRule, eventSummary, toIcsEvent, type EventView, type RuleNames } from './present.ts';

/**
 * One .ics feed per rule (#9): calendar apps apply a single colour per subscription,
 * so a feed per rule is the only way to keep the rule colours in Google, Apple or Outlook.
 */

/**
 * Events of the feed of `ruleId`: those whose FIRST matching rule (config order, FLT-10) is `ruleId`.
 * Client-side counterpart of `findEvents({ firstRuleId })` (the feed itself filters in SQL, ICS-10),
 * used for the per-rule counts of the subscription window.
 * An event matching several rules is in one rule feed only, so subscribing to every feed never
 * shows it twice (ICS-08). An unknown or deleted rule gets no event (ICS-07).
 */
export function ruleFeedEvents(events: readonly EventView[], ruleId: string): EventView[] {
  return events.filter((e) => e.matchedRuleIds[0] === ruleId);
}

/** Events matching several distinct rules: shown once only, in the feed of the first one. */
export function overlapCount(events: readonly EventView[]): number {
  return events.filter((e) => new Set(e.matchedRuleIds).size > 1).length;
}

/** Same bound as `FilterRuleSchema.id`, which is deliberately not narrowed (stored views). */
const RuleIdSchema = z.string().min(1).max(64);

/** Last path segment of a rule feed URL: the rule id, URL-encoded (any character allowed), + `.ics`. */
export function ruleFeedFile(ruleId: string): string {
  return `${encodeURIComponent(ruleId)}.ics`;
}

/** Inverse of `ruleFeedFile` on the raw (still encoded) path segment; null if malformed (ICS-09). */
export function parseRuleFeedFile(raw: string): string | null {
  if (!raw.endsWith('.ics')) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw.slice(0, -'.ics'.length));
  } catch {
    // malformed percent-encoding: not a URL this app produced
    return null;
  }
  const parsed = RuleIdSchema.safeParse(decoded);
  return parsed.success ? parsed.data : null;
}

/** `X-WR-CALNAME` of a rule feed: "<programme> · <rule>". */
export function ruleFeedName(viewName: string, rule: FilterRule, names: RuleNames): string {
  return `${viewName} · ${describeRule(rule, names)}`;
}

export type RuleFeed =
  | { kind: 'rule'; ruleId: string; name: string; color: string }
  | { kind: 'removed'; name: string };

/**
 * What the feed of `ruleId` serves. The first rule of that id wins (FLT-13), with its colour
 * as in the app. A rule missing from the programme is not an error (ICS-07): its subscribers get
 * a valid empty calendar, named so it cannot be mistaken for the combined feed.
 */
export function resolveRuleFeed(viewName: string, config: Pick<CalendarViewConfig, 'rules'>, ruleId: string, names: RuleNames): RuleFeed {
  const index = config.rules.findIndex((r) => r.id === ruleId);
  const rule = config.rules[index];
  if (!rule) return { kind: 'removed', name: `${viewName} · règle supprimée` };
  return { kind: 'rule', ruleId, name: ruleFeedName(viewName, rule, names), color: ruleColor(rule, index) };
}

/** Longest rule prefix in the combined feed titles, in user-perceived characters (« … » included). */
export const SUMMARY_PREFIX_MAX = 20;

const graphemes = new Intl.Segmenter('fr', { granularity: 'grapheme' });

/**
 * Prefix of an event title in the combined feed (#14): the name of its FIRST matching rule
 * (as the colour in the app, FLT-10), on one line and at most SUMMARY_PREFIX_MAX characters (ICS-11).
 * Undefined when the view did not opt in (ICS-12) or no rule of the view matches (ICS-13).
 * The per-rule feeds never use it: their subscription colour already tells the rule apart.
 */
export function combinedSummaryPrefix(
  event: EventView,
  config: Pick<CalendarViewConfig, 'rules' | 'prefixSummary'>,
  names: RuleNames,
): string | undefined {
  if (!config.prefixSummary) return undefined;
  const firstId = event.matchedRuleIds[0];
  const rule = config.rules.find((r) => r.id === firstId);
  if (!rule) return undefined;
  // a label of blanks only (stored before the explorer trimmed it) names nothing: use the generated name
  const { label: _label, ...unlabelled } = rule;
  const label = describeRule(rule.label?.trim() ? rule : unlabelled, names).replace(/\s+/g, ' ').trim();
  // cut between graphemes, never inside a flag or an emoji sequence
  const chars = Array.from(graphemes.segment(label), (s) => s.segment);
  return chars.length > SUMMARY_PREFIX_MAX ? `${chars.slice(0, SUMMARY_PREFIX_MAX - 1).join('').trimEnd()}…` : label;
}

/** Which feed is rendered: only the combined one may prefix titles (ICS-13). */
export type FeedTarget = { kind: 'combined'; config: Pick<CalendarViewConfig, 'rules' | 'prefixSummary'> } | { kind: 'rule' };

/**
 * ICS events of a subscription feed. The combined feed prefixes each title with its rule when the
 * programme opted in (#14); a rule feed never does, its subscription colour already names the rule.
 */
export function feedIcsEvents(events: readonly EventView[], domain: string, target: FeedTarget, names: RuleNames): IcsEvent[] {
  return events.map((e) =>
    toIcsEvent(e, domain, { summaryPrefix: target.kind === 'combined' ? combinedSummaryPrefix(e, target.config, names) : undefined }),
  );
}

/**
 * .ics of a single event (#33, ICS-14), downloaded from the match detail. Same VEVENT and UID as in
 * the feeds, so a calendar that also subscribes merges the two instead of showing the match twice.
 * No refresh interval: it is imported once, not subscribed to.
 */
export function singleEventCalendar(event: EventView, domain: string, appName: string): IcsCalendar {
  return {
    name: eventSummary(event),
    description: `Ajouté depuis ${appName}`,
    prodId: `-//${domain}//sports-calendar//FR`,
    events: [toIcsEvent(event, domain)],
  };
}

/** Calendar app chosen in the subscription window (#31), « other » = copy the link. */
export const CALENDAR_CLIENTS = ['google', 'apple', 'outlook', 'other'] as const;
export type CalendarClient = (typeof CALENDAR_CLIENTS)[number];

/** Stored choice of calendar app, `null` when missing or unknown (asked again). */
export function parseCalendarClient(raw: string | null): CalendarClient | null {
  return CALENDAR_CLIENTS.find((c) => c === raw) ?? null;
}

const CLIENT_NAMES: Record<Exclude<CalendarClient, 'other'>, string> = { google: 'Google Agenda', apple: 'Apple Calendrier', outlook: 'Outlook' };

export type SubscribeAction = { kind: 'open'; href: string; label: string } | { kind: 'copy'; value: string; label: string };

/** The single button of a feed in the subscription window (#31): it names the calendar app it opens. */
export function subscribeAction(client: CalendarClient, links: { ics: string; webcal: string; google: string; outlook: string }): SubscribeAction {
  if (client === 'other') return { kind: 'copy', value: links.ics, label: 'Copier le lien' };
  const href = client === 'google' ? links.google : client === 'outlook' ? links.outlook : links.webcal;
  return { kind: 'open', href, label: `Ajouter à ${CLIENT_NAMES[client]}` };
}
