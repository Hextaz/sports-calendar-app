import { describe, expect, it } from 'vitest';
import type { CalendarViewConfig, FilterRule } from './contracts/filters.ts';
import { RULE_PALETTE } from './palette.ts';
import { planMerge } from './programme.ts';

const [AMBER, VIOLET, BLUE] = RULE_PALETTE.map((c) => c.base) as [string, string, string];

function rule(id: string, overrides: Partial<FilterRule> = {}): FilterRule {
  return { id, series: [`series-${id}`], includeTbd: true, ...overrides };
}

function config(rules: FilterRule[], antiSpoiler = false): CalendarViewConfig {
  return { version: 1, antiSpoiler, rules };
}

describe('planMerge', () => {
  it('puts the kept rules first, then the other calendars in order, and keeps the kept settings', () => {
    const plan = planMerge(config([rule('a')], true), [
      { slug: 'one', config: config([rule('b')]) },
      { slug: 'two', config: config([rule('c')]) },
    ]);
    expect(plan.config.rules.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(plan.config.antiSpoiler).toBe(true);
    expect(plan.overflow).toEqual([]);
  });

  it('gives every rule the colour it is displayed with today in its own calendar', () => {
    const plan = planMerge(config([rule('a'), rule('b', { color: '#123456' })]), [
      { slug: 'one', config: config([rule('c'), rule('d')]) },
    ]);
    // positional colours are computed in the old calendar, not in the merged list
    expect(plan.config.rules.map((r) => r.color)).toEqual([AMBER, '#123456', AMBER, VIOLET]);
  });

  it('WEB-06: makes duplicate rule ids unique with a suffix, within 64 characters', () => {
    const long = 'x'.repeat(64);
    const plan = planMerge(config([rule('kc'), rule(long)]), [
      { slug: 'one', config: config([rule('kc', { series: ['other'] }), rule(long, { series: ['other-long'] })]) },
      { slug: 'two', config: config([rule('kc', { series: ['third'] })]) },
    ]);
    const ids = plan.config.rules.map((r) => r.id);
    expect(ids).toEqual(['kc', long, 'kc-2', `${'x'.repeat(62)}-2`, 'kc-3']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length <= 64)).toBe(true);
  });

  it('WEB-08: skips a rule identical (except id and colour) to one already in the programme', () => {
    const plan = planMerge(config([rule('a', { color: BLUE })]), [
      { slug: 'one', config: config([rule('a2', { series: ['series-a'] }), rule('b')]) },
    ]);
    expect(plan.config.rules.map((r) => r.id)).toEqual(['a', 'b']);
    expect(plan.alreadyPresent).toBe(1);
  });

  it('WEB-08: merging the same calendars again adds nothing', () => {
    const others = [{ slug: 'one', config: config([rule('b'), rule('c')]) }];
    const first = planMerge(config([rule('a')]), others);
    const again = planMerge(first.config, others);
    expect(again.config.rules).toEqual(first.config.rules);
  });

  it('SEC-14: keeps the first 30 rules and reports the others with their calendar, losing none', () => {
    const many = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => rule(`${prefix}${i}`));
    const plan = planMerge(config(many('k', 20)), [
      { slug: 'one', config: config(many('o', 8)) },
      { slug: 'two', config: config(many('t', 5)) },
    ]);
    expect(plan.config.rules).toHaveLength(30);
    expect(plan.config.rules.at(-1)!.id).toBe('t1');
    expect(plan.overflow).toEqual([{ slug: 'two', ruleIds: ['t2', 't3', 't4'] }]);
  });
});
