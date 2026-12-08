import { ruleDisplays, type FilterRule, type RuleDisplay } from '@sc/shared';

/** Label and colour of each rule, keyed by id, in rule order (the first matching rule colours an event). */
export function useRuleDisplays(rules: MaybeRefOrGetter<readonly FilterRule[]>): ComputedRef<Map<string, RuleDisplay>> {
  const { data: disciplines } = useDisciplines();
  return computed(() =>
    ruleDisplays(toValue(rules), { disciplines: Object.fromEntries((disciplines.value ?? []).map((d) => [d.slug, d.name])) }),
  );
}
