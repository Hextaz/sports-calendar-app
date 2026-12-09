import { z } from 'zod';
import { DISCIPLINE_SLUGS } from './disciplines.ts';

/**
 * A calendar view = a list of rules combined with OR.
 * Inside one rule every provided criterion must match (AND).
 * Inside one criterion, any of the listed values matches (OR).
 *
 * Rules only reference STABLE identifiers (never DB UUIDs), so a view keeps
 * working across seasons and even after a full database rebuild:
 *  - disciplines:   discipline slugs ("rl", "football")
 *  - series:        series slugs, season-independent ("cod-mw-call-of-duty-league", "football-cl")
 *  - competitions:  "<source>:<externalId>" of one specific season/edition
 *  - participants:  "<source>:<externalId>" of one team/player
 *  - organizations: organization slugs, grouping a club's teams across games ("gentle-mates")
 */

const ref = z.string().regex(/^[a-z0-9-]+:[^\s]+$/, 'expected "<source>:<externalId>"');
/** "<source>:<externalId>" of a participant or competition (also validates API query params). */
export const StableRefSchema = ref;

/** Participants of one rule. */
export const MAX_RULE_PARTICIPANTS = 100;
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
const tag = z.string().regex(/^[a-z0-9_]+$/);

export const FilterRuleSchema = z
  .object({
    id: z.string().min(1).max(64),
    /** Optional label shown in the UI ("M8 sur CoD"). */
    label: z.string().max(80).optional(),
    /**
     * Display colour (#RRGGBB) chosen by the user. Optional: stored views without it
     * stay valid and get the palette colour of the rule's position (see ruleColor).
     * The order of the rules is the colour priority of an event matching several rules.
     */
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    disciplines: z.array(z.enum(DISCIPLINE_SLUGS)).max(20).optional(),
    series: z.array(slug).max(50).optional(),
    competitions: z.array(ref).max(50).optional(),
    participants: z.array(ref).max(MAX_RULE_PARTICIPANTS).optional(),
    organizations: z.array(slug).max(50).optional(),
    /** ISO 3166-1 alpha-2, matches events where at least one participant has this country. */
    countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(50).optional(),
    /** Event must have at least one of these tags. */
    includeTags: z.array(tag).max(30).optional(),
    /** Event must have none of these tags. */
    excludeTags: z.array(tag).max(30).optional(),
    /** Keep matches whose participants are not known yet ("TBD vs TBD"). */
    includeTbd: z.boolean().default(true),
  })
  .refine(
    (r) =>
      Boolean(
        r.disciplines?.length ||
          r.series?.length ||
          r.competitions?.length ||
          r.participants?.length ||
          r.organizations?.length ||
          r.countries?.length,
      ),
    { message: 'a rule needs at least one of disciplines, series, competitions, participants, organizations, countries' },
  );

export type FilterRule = z.output<typeof FilterRuleSchema>;
export type FilterRuleInput = z.input<typeof FilterRuleSchema>;

/** Rules of one calendar view (programme). */
export const MAX_VIEW_RULES = 30;

export const CalendarViewConfigSchema = z.object({
  version: z.literal(1).default(1),
  /** Hide scores in the app and in .ics feeds. */
  antiSpoiler: z.boolean().default(false),
  /**
   * Start the titles of the combined .ics feed with the first matching rule (« [PSG] … », #14).
   * Optional, no default: views stored before #14 keep their titles (ICS-12); the editor turns it on for new views.
   */
  prefixSummary: z.boolean().optional(),
  rules: z.array(FilterRuleSchema).min(1).max(MAX_VIEW_RULES),
});

export type CalendarViewConfig = z.output<typeof CalendarViewConfigSchema>;
export type CalendarViewConfigInput = z.input<typeof CalendarViewConfigSchema>;

export function parseRef(value: string): { source: string; externalId: string } {
  const i = value.indexOf(':');
  if (i <= 0) throw new Error(`invalid ref "${value}"`);
  return { source: value.slice(0, i), externalId: value.slice(i + 1) };
}

export function makeRef(source: string, externalId: string): string {
  return `${source}:${externalId}`;
}
