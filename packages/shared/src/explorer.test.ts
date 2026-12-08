import { describe, expect, it } from 'vitest';
import {
  checkSelectionLimits,
  foldSearch,
  isSearchable,
  keptTags,
  MAJOR_TIER_TAGS,
  overlapWarnings,
  POPULAR,
  ruleFromSelection,
  searchRank,
  selectionError,
  selectionFromRule,
  tagFilter,
  type ExplorerSelection,
} from './explorer.ts';
import { DISCIPLINES, getDiscipline } from './contracts/disciplines.ts';
import { FilterRuleSchema, MAX_RULE_PARTICIPANTS, MAX_VIEW_RULES, type FilterRuleInput } from './contracts/filters.ts';

const F1_TAGS = getDiscipline('f1')!.tags;

describe('tagFilter (include / exclude)', () => {
  it('keeping every tag adds no tag criterion', () => {
    expect(tagFilter(F1_TAGS, [...F1_TAGS])).toEqual({});
  });

  it('keeping no tag is not a valid choice', () => {
    expect(tagFilter(F1_TAGS, [])).toBeNull();
  });

  it('unchecking a few tags among many excludes them, so tags added later stay included', () => {
    expect(tagFilter(F1_TAGS, ['sprint_qualifying', 'sprint', 'qualifying', 'race'])).toEqual({ excludeTags: ['testing', 'practice'] });
  });

  it('keeping a few tags among many includes only them', () => {
    expect(tagFilter(F1_TAGS, ['race'])).toEqual({ includeTags: ['race'] });
  });

  it('on a tie, prefers excludeTags', () => {
    expect(tagFilter(['a', 'b', 'c', 'd'], ['a', 'b'])).toEqual({ excludeTags: ['c', 'd'] });
  });

  it('ignores kept tags unknown to the list and keeps the list order', () => {
    expect(tagFilter(['a', 'b', 'c', 'd', 'e'], ['zz', 'd', 'a'])).toEqual({ includeTags: ['a', 'd'] });
  });

  it('keptTags is the inverse of tagFilter', () => {
    for (const kept of [[...F1_TAGS], ['race'], ['sprint_qualifying', 'sprint', 'qualifying', 'race'], ['practice', 'race', 'testing']]) {
      const filter = tagFilter(F1_TAGS, kept)!;
      expect(keptTags(F1_TAGS, filter).sort()).toEqual([...kept].sort());
    }
  });
});

describe('search text', () => {
  it('folds case and accents', () => {
    expect(foldSearch('  Stade FRANÇAIS Évry ')).toBe('stade francais evry');
  });

  it('folds letters beyond French accents, including those without a Unicode decomposition', () => {
    expect(foldSearch('Šašić Ærø Łódź Straße Nguyễn')).toBe('sasic aero lodz strasse nguyen');
  });

  it('folds decomposed input (combining marks typed separately) like precomposed text', () => {
    expect(foldSearch('Stade Franc\u0327ais')).toBe('stade francais');
  });

  it('needs at least 2 characters to search', () => {
    expect(isSearchable('')).toBe(false);
    expect(isSearchable(' p ')).toBe(false);
    expect(isSearchable('ps')).toBe(true);
  });

  it('ranks exact, then prefix, then word prefix, then substring, and rejects non-matches', () => {
    expect(searchRank('PSG', 'psg')).toBe(0);
    expect(searchRank('Paris FC', 'paris')).toBe(1);
    expect(searchRank('Stade Français Paris', 'paris')).toBe(2);
    expect(searchRank('Toulouse FC', 'ulous')).toBe(3);
    expect(searchRank('Lens', 'paris')).toBeNull();
  });
});

describe('POPULAR', () => {
  it('only uses stable references (slugs, source:externalId) and known disciplines', () => {
    const slugs = new Set(DISCIPLINES.map((d) => d.slug as string));
    for (const [discipline, section] of Object.entries(POPULAR.byDiscipline)) {
      expect(slugs.has(discipline)).toBe(true);
      for (const s of section.series) expect(s).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      for (const p of section.participants) expect(p).toMatch(/^[a-z0-9-]+:[^\s]+$/);
    }
    for (const o of POPULAR.organizations) expect(o).toMatch(/^[a-z0-9][a-z0-9-]*$/);
    for (const item of POPULAR.featured) expect(['series', 'participant', 'organization', 'discipline']).toContain(item.type);
  });
});

const psg: ExplorerSelection = { type: 'participant', ref: 'football-data:524', name: 'Paris Saint-Germain FC', discipline: 'football', includeTbd: true };
const ucl: ExplorerSelection = { type: 'series', ref: 'football-cl', name: 'UEFA Champions League', discipline: 'football', includeTbd: true };
const kc: ExplorerSelection = { type: 'organization', ref: 'karmine-corp', name: 'Karmine Corp', discipline: null, includeTbd: true };
const f1: ExplorerSelection = { type: 'discipline', ref: 'f1', name: 'Formule 1', discipline: 'f1', includeTbd: true };

describe('ruleFromSelection / selectionFromRule', () => {
  it('team: participant + chosen competitions', () => {
    const rule = ruleFromSelection({ ...psg, series: ['football-fl1', 'football-cl'], color: '#D97706' }, 'r1');
    expect(rule).toEqual({ id: 'r1', label: 'Paris Saint-Germain FC', color: '#D97706', participants: ['football-data:524'], series: ['football-fl1', 'football-cl'], includeTbd: true });
    expect(FilterRuleSchema.safeParse(rule).success).toBe(true);
  });

  it('esport club: organization + games + major tournaments + one team only', () => {
    const rule = ruleFromSelection({ ...kc, disciplines: ['lol', 'rl'], majorOnly: true, participants: ['pandascore:128268'] }, 'r2');
    expect(rule).toEqual({
      id: 'r2',
      label: 'Karmine Corp',
      organizations: ['karmine-corp'],
      disciplines: ['lol', 'rl'],
      participants: ['pandascore:128268'],
      includeTags: [...MAJOR_TIER_TAGS],
      includeTbd: true,
    });
  });

  it('competition: series + phases + French clubs only', () => {
    const rule = ruleFromSelection({ ...ucl, keptTags: ['knockout', 'final'], frenchOnly: true, includeTbd: false }, 'r3');
    expect(rule).toEqual({ id: 'r3', label: 'UEFA Champions League', series: ['football-cl'], countries: ['FR'], includeTags: ['knockout', 'final'], includeTbd: false });
  });

  it('sport: discipline + event types', () => {
    const rule = ruleFromSelection({ ...f1, keptTags: ['sprint_qualifying', 'sprint', 'qualifying', 'race'] }, 'r4');
    expect(rule).toEqual({ id: 'r4', label: 'Formule 1', disciplines: ['f1'], excludeTags: ['testing', 'practice'], includeTbd: true });
  });

  it('keeps a custom label, truncated to the schema limit', () => {
    expect(ruleFromSelection({ ...psg, label: 'PSG' }, 'x').label).toBe('PSG');
    expect(ruleFromSelection({ ...psg, label: 'x'.repeat(120) }, 'x').label).toHaveLength(80);
  });

  it('round-trips every type (edit mode reopens the explorer already refined)', () => {
    const cases: ExplorerSelection[] = [
      { ...psg, series: ['football-fl1'], color: '#2563EB', label: 'PSG' },
      { ...kc, disciplines: ['valorant'], majorOnly: true, participants: ['pandascore:136165'] },
      { ...ucl, keptTags: ['knockout', 'final'], frenchOnly: true, includeTbd: false },
      { ...ucl, keptTags: ['league_stage', 'knockout', 'final', 'group_stage'] },
      { ...f1, keptTags: ['race'] },
      { ...f1 },
    ];
    for (const sel of cases) {
      const rule = ruleFromSelection(sel, 'id');
      const back = selectionFromRule(FilterRuleSchema.parse(rule), sel.type === 'series' ? sel.discipline : null);
      expect(back).not.toBeNull();
      expect(ruleFromSelection(back!, 'id')).toEqual(rule);
    }
  });

  it('a series rule with excluded tags needs the series discipline to be reopened', () => {
    const rule = FilterRuleSchema.parse({ id: 'a', series: ['football-cl'], excludeTags: ['league'] });
    expect(selectionFromRule(rule)).toBeNull();
    expect(selectionFromRule(rule, 'football')?.keptTags).toEqual(['cup', 'group_stage', 'league_stage', 'knockout', 'final']);
  });

  it('a team reopened in edit mode keeps the sport given by the catalogue', () => {
    const rule = FilterRuleSchema.parse({ id: 'a', participants: ['football-data:524'] });
    expect(selectionFromRule(rule, 'football')?.discipline).toBe('football');
    expect(selectionFromRule(rule)?.discipline).toBeNull();
  });

  it('FLT-20: a selection with no kept tag is refused instead of becoming « every match »', () => {
    expect(selectionError({ ...ucl, keptTags: [] })).toMatch(/au moins un type/);
    expect(selectionError({ ...f1, keptTags: ['knockout'] })).toMatch(/au moins un type/);
    expect(selectionError({ ...ucl, discipline: null, keptTags: [] })).toMatch(/au moins un type/);
    expect(() => ruleFromSelection({ ...ucl, keptTags: [] }, 'x')).toThrow(/au moins un type/);
    expect(selectionError({ ...ucl, keptTags: ['final'] })).toBeNull();
    expect(selectionError(psg)).toBeNull();
  });

  it('a rule the explorer cannot represent (several series, legacy) is not reopened', () => {
    expect(selectionFromRule(FilterRuleSchema.parse({ id: 'a', series: ['football-fl1', 'football-cl'] }))).toBeNull();
    expect(selectionFromRule(FilterRuleSchema.parse({ id: 'b', countries: ['FR'] }))).toBeNull();
  });
});

describe('FLT-17: selection limits', () => {
  it('accepts a selection within the limits', () => {
    expect(checkSelectionLimits(MAX_VIEW_RULES - 2, [{ id: 'a', series: ['x'] }, { id: 'b', series: ['y'] }])).toEqual({ ok: true });
  });

  it('FLT-17: refuses a selection that would exceed the rules of a programme, with an explanation', () => {
    const res = checkSelectionLimits(MAX_VIEW_RULES - 1, [{ id: 'a', series: ['x'] }, { id: 'b', series: ['y'] }]);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.reason).toMatch(/30 règles/);
  });

  it('FLT-17: refuses a rule with too many participants', () => {
    const big: FilterRuleInput = { id: 'a', participants: Array.from({ length: MAX_RULE_PARTICIPANTS + 1 }, (_, i) => `pandascore:${i}`) };
    const res = checkSelectionLimits(0, [big]);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.reason).toMatch(/100 équipes/);
  });

  it('FLT-17: an empty selection cannot be added', () => {
    expect(checkSelectionLimits(0, []).ok).toBe(false);
  });
});

describe('overlapWarnings', () => {
  it('warns when a team plays in a selected competition', () => {
    const w = overlapWarnings([psg, ucl], { 'football-data:524': ['football-fl1', 'football-cl'] });
    expect(w).toEqual([`Paris Saint-Germain FC et UEFA Champions League se recoupent : les matchs communs iront dans la règle placée en premier.`]);
  });

  it('respects the team competitions chosen in its refinement', () => {
    expect(overlapWarnings([{ ...psg, series: ['football-fl1'] }, ucl], { 'football-data:524': ['football-fl1', 'football-cl'] })).toEqual([]);
  });

  it('warns when a team or a competition is inside a whole selected sport', () => {
    const football: ExplorerSelection = { type: 'discipline', ref: 'football', name: 'Football', discipline: 'football', includeTbd: true };
    expect(overlapWarnings([psg, ucl, football], {})).toHaveLength(2);
  });

  it('no warning for unrelated items', () => {
    expect(overlapWarnings([psg, f1, kc], { 'football-data:524': ['football-fl1'] })).toEqual([]);
  });
});
