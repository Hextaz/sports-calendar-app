import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  availabilityLabel,
  checkSelectionLimits,
  itemKindLabel,
  foldSearch,
  isSearchable,
  keptTags,
  MAJOR_TIER_TAGS,
  overlapWarnings,
  POPULAR,
  previewConfig,
  previewCountLabel,
  previewSummary,
  previewWhen,
  ruleFromSelection,
  searchRank,
  selectionError,
  selectionFromItem,
  selectionFromRule,
  tagFilter,
  type CatalogItem,
  type ExplorerSelection,
} from './explorer.ts';
import type { EventView } from './present.ts';
import { EVENTS_API_LIMIT } from './calendar.ts';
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

  it('also warns against the rules already in the programme, never between two existing rules', () => {
    const existing = [ucl, { ...ucl, ref: 'football-fl1', name: 'Ligue 1' }, { ...psg, ref: 'football-data:1', name: 'Autre' }];
    const w = overlapWarnings([psg], { 'football-data:524': ['football-cl'], 'football-data:1': ['football-fl1'] }, existing);
    expect(w).toEqual([`Paris Saint-Germain FC et UEFA Champions League se recoupent : les matchs communs iront dans la règle placée en premier.`]);
  });
});

const item = (over: Partial<CatalogItem>): CatalogItem => ({
  type: 'series',
  ref: 'football-cl',
  name: 'UEFA Champions League',
  discipline: 'football',
  disciplines: ['football'],
  meta: null,
  logoUrl: null,
  countryCode: null,
  upcoming: 0,
  nextAt: null,
  ...over,
});

describe('selectionFromItem', () => {
  it('starts every type unrefined, with « adversaire à confirmer » included', () => {
    expect(selectionFromItem(item({}))).toEqual(ucl);
    expect(selectionFromItem(item({ type: 'participant', ref: 'football-data:524', name: 'Paris Saint-Germain FC' }))).toEqual(psg);
    expect(selectionFromItem(item({ type: 'organization', ref: 'karmine-corp', name: 'Karmine Corp', discipline: null, disciplines: ['lol', 'rl'] }))).toEqual(kc);
    expect(selectionFromItem(item({ type: 'discipline', ref: 'f1', name: 'Formule 1', discipline: 'f1' }))).toEqual(f1);
  });

  it('FLT-16: an off-season item is selectable and gives a valid rule', () => {
    const sel = selectionFromItem(item({ upcoming: 0, nextAt: null }));
    expect(selectionError(sel)).toBeNull();
    expect(FilterRuleSchema.safeParse(ruleFromSelection(sel, 'a')).success).toBe(true);
  });

  it('a rule edited in the explorer keeps its id (its .ics link does not change) and its colour', () => {
    const rule = FilterRuleSchema.parse({ id: 'kept-id', label: 'PSG', color: '#2563EB', participants: ['football-data:524'] });
    const sel = selectionFromRule(rule, 'football')!;
    const edited = ruleFromSelection({ ...sel, series: ['football-fl1'] }, rule.id);
    expect(edited).toMatchObject({ id: 'kept-id', color: '#2563EB', series: ['football-fl1'] });
  });
});

describe('labels of a catalogue item', () => {
  it('FLT-15: the kind always names the sport, or the games of a club', () => {
    expect(itemKindLabel(item({ type: 'participant', discipline: 'football' }))).toBe('Équipe · Football');
    expect(itemKindLabel(item({ type: 'series', discipline: 'rugby' }))).toBe('Compétition · Rugby à XV');
    expect(itemKindLabel(item({ type: 'organization', discipline: null, disciplines: ['lol', 'rl'] }))).toBe('Club esport · LoL · RL');
    expect(itemKindLabel(item({ type: 'organization', discipline: null, disciplines: [] }))).toBe('Club esport');
    expect(itemKindLabel(item({ type: 'discipline', discipline: 'f1' }))).toBe('Sport');
  });

  it('FLT-16: upcoming matches, else the restart date (Paris time), else nothing planned', () => {
    expect(availabilityLabel(item({ upcoming: 1 }))).toBe('1 match / 30 j');
    expect(availabilityLabel(item({ upcoming: 190 }))).toBe('190 matchs / 30 j');
    expect(availabilityLabel(item({ upcoming: 0, nextAt: '2027-01-20T19:00:00Z' }), 'Europe/Paris')).toBe('Reprise prévue le 20 janv.');
    expect(availabilityLabel(item({ upcoming: 0, nextAt: '2027-01-20T23:30:00Z' }), 'Europe/Paris')).toBe('Reprise prévue le 21 janv.');
    expect(availabilityLabel(item({ upcoming: 0, nextAt: null }))).toBe('Pas de match prévu');
  });
});

describe('preview of a selection', () => {
  it('asks for the matches of the rule only: no colour or label in the query', () => {
    const cfg = previewConfig({ ...psg, color: '#2563EB', label: 'PSG', series: ['football-fl1'] });
    expect(cfg).toEqual({ version: 1, antiSpoiler: true, rules: [{ id: 'preview', participants: ['football-data:524'], series: ['football-fl1'], includeTbd: true }] });
  });

  it('FLT-20: an invalid selection has no preview', () => {
    expect(previewConfig({ ...f1, keptTags: [] })).toBeNull();
  });

  const ev = (id: string, startAt: string, status: EventView['status'] = 'scheduled') => ({ id, startAt, status }) as EventView;

  it('counts the next 30 days without cancelled or past matches, and keeps the first ones', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const events = [
      ev('past', '2026-12-08T09:00:00Z'),
      ev('c', '2026-12-12T17:00:00Z'),
      ev('x', '2026-12-10T20:00:00Z', 'cancelled'),
      ev('a', '2026-12-08T20:00:00Z'),
      ev('b', '2026-12-09T20:00:00Z'),
      ev('d', '2026-12-20T17:00:00Z'),
      ev('far', '2027-01-20T17:00:00Z'),
    ];
    const res = previewSummary(events, now);
    expect(res.count).toBe(4);
    expect(res.next.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('a match in progress still counts', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    expect(previewSummary([ev('live', '2026-12-08T11:00:00Z', 'live')], now).count).toBe(1);
  });

  it('says when /api/events hit its limit: the count is a minimum, not the total', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const many = Array.from({ length: EVENTS_API_LIMIT }, (_, i) => ev(`m${i}`, new Date(now.getTime() + (i + 1) * 60_000).toISOString()));
    expect(previewSummary(many, now)).toMatchObject({ count: EVENTS_API_LIMIT, capped: true });
    expect(previewSummary(many.slice(1), now)).toMatchObject({ count: EVENTS_API_LIMIT - 1, capped: false });
  });

  it('previewCountLabel: none, one, several, and « au moins » when capped', () => {
    expect(previewCountLabel({ count: 0, capped: false })).toBe('Aucun match dans les 30 prochains jours');
    expect(previewCountLabel({ count: 1, capped: false })).toBe('1 match dans les 30 prochains jours');
    expect(previewCountLabel({ count: 12, capped: false })).toBe('12 matchs dans les 30 prochains jours');
    expect(previewCountLabel({ count: 1490, capped: true })).toBe('Au moins 1490 matchs dans les 30 prochains jours');
  });
});

describe('previewWhen', () => {
  let tz: string | undefined;
  beforeAll(() => {
    tz = process.env.TZ;
    process.env.TZ = 'Europe/Paris';
  });
  afterAll(() => {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  });

  it('short day and local time', () => {
    expect(previewWhen({ startAt: '2026-12-08T20:00:00Z', timeTbd: false })).toBe('mar. 8 · 21:00');
  });

  it('time to be confirmed: shown on its UTC date (PRE-04)', () => {
    expect(previewWhen({ startAt: '2026-12-13T00:00:00Z', timeTbd: true })).toBe('dim. 13 · à conf.');
  });
});
