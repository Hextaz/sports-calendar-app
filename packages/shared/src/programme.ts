import { MAX_VIEW_RULES, type CalendarViewConfig, type FilterRule } from './contracts/filters.ts';
import { withExplicitColors } from './palette.ts';

/** A calendar whose rules join the programme (#10). */
export interface MergeSource {
  slug: string;
  config: CalendarViewConfig;
}

export interface MergePlan {
  /** The programme's new config: its own rules first, then the others in order. */
  config: CalendarViewConfig;
  /** Rules left out by the 30-rule cap, per calendar (they stay in that calendar, SEC-14). */
  overflow: Array<{ slug: string; ruleIds: string[] }>;
  /** Rules not added because an identical one is already in the programme (WEB-08). */
  alreadyPresent: number;
}

const MAX_RULE_ID = 64;

/** What a rule selects and shows, without its id and colour: two rules with the same key are the same rule. */
function ruleKey(rule: FilterRule): string {
  const { id: _id, color: _color, ...criteria } = rule;
  const sorted = Object.keys(criteria)
    .sort()
    .map((k) => [k, criteria[k as keyof typeof criteria]]);
  return JSON.stringify(sorted);
}

/** `id`, or `id-2`, `id-3`… (shortened to stay within 64 characters) if already taken (WEB-06). */
function uniqueId(id: string, taken: ReadonlySet<string>): string {
  if (!taken.has(id)) return id;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = `${id.slice(0, MAX_RULE_ID - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * Merge calendars into the programme `kept`. Every rule keeps the colour it is
 * displayed with today in its own calendar (positional colours become explicit).
 * Pure: the source calendars are not touched, so nothing is lost beyond the cap.
 */
export function planMerge(kept: CalendarViewConfig, others: readonly MergeSource[]): MergePlan {
  const rules = withExplicitColors(kept.rules);
  const ids = new Set(rules.map((r) => r.id));
  const keys = new Set(rules.map(ruleKey));
  const overflow: MergePlan['overflow'] = [];
  let alreadyPresent = 0;

  for (const source of others) {
    const left: string[] = [];
    for (const rule of withExplicitColors(source.config.rules)) {
      const key = ruleKey(rule);
      if (keys.has(key)) {
        alreadyPresent++;
        continue;
      }
      if (rules.length >= MAX_VIEW_RULES) {
        left.push(rule.id);
        continue;
      }
      const id = uniqueId(rule.id, ids);
      rules.push({ ...rule, id });
      ids.add(id);
      keys.add(key);
    }
    if (left.length) overflow.push({ slug: source.slug, ruleIds: left });
  }

  return { config: { ...kept, rules }, overflow, alreadyPresent };
}
