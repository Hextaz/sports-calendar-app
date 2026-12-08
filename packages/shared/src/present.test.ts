import { describe, expect, it } from 'vitest';
import { CalendarViewConfigSchema, FilterRuleSchema } from './contracts/filters.ts';
import {
  applyAntiSpoiler,
  describeRule,
  describeRuleKind,
  estimatedEnd,
  eventSummary,
  filterOnlyConfig,
  matchedRuleDisplays,
  ruleDisplays,
  statusBadge,
  toIcsEvent,
  type EventView,
} from './present.ts';

const match: EventView = {
  id: '00000000-0000-4000-8000-000000000001',
  discipline: 'cod',
  series: { slug: 'cod-mw-call-of-duty-league', name: 'Call of Duty League' },
  competition: { ref: 'pandascore:11239', name: 'Kickoff Classic 2027', season: '2027' },
  kind: 'match',
  title: 'Upper bracket quarterfinal 3: TOR vs PAR',
  status: 'finished',
  startAt: '2026-12-11T19:00:00Z',
  endAt: null,
  timeTbd: false,
  tags: ['bo5', 'playoffs'],
  matchedRuleIds: ['m8'],
  slots: [
    { slot: 2, participant: { ref: 'pandascore:137632', name: 'Paris Gentle Mates', shortName: 'PAR', countryCode: 'FR', logoUrl: null, organization: 'gentle-mates' }, label: null, score: '3' },
    { slot: 1, participant: { ref: 'pandascore:137601', name: 'Toronto KOI', shortName: 'TOR', countryCode: 'CA', logoUrl: null, organization: null }, label: null, score: '1' },
  ],
  streams: [{ url: 'https://www.youtube.com/@CODLeague/live', main: true }],
  url: null,
  venue: null,
  icsSequence: 3,
  updatedAt: '2026-12-11T22:00:00Z',
};

describe('eventSummary', () => {
  it('orders slots and shows scores', () => {
    expect(eventSummary(match)).toBe('[CoD] TOR (1) vs PAR (3) · Call of Duty League');
  });

  it('hides scores in anti-spoiler mode', () => {
    expect(eventSummary(applyAntiSpoiler(match))).toBe('[CoD] TOR vs PAR · Call of Duty League');
  });

  it('falls back to labels for unknown participants', () => {
    const tbd: EventView = { ...match, slots: [{ slot: 1, participant: null, label: null, score: null }, { slot: 2, participant: null, label: 'Winner UB SF1', score: null }] };
    expect(eventSummary(tbd)).toBe('[CoD] TBD vs Winner UB SF1 · Call of Duty League');
  });
});

describe('statusBadge', () => {
  it('labels the statuses shown in the app, a plain scheduled event has no badge', () => {
    expect(statusBadge({ status: 'tentative', timeTbd: false })).toEqual({ label: 'À confirmer', tone: 'warning' });
    expect(statusBadge({ status: 'live', timeTbd: false })).toEqual({ label: 'En direct', tone: 'live' });
    expect(statusBadge({ status: 'postponed', timeTbd: false })?.label).toBe('Reporté');
    expect(statusBadge({ status: 'finished', timeTbd: false })?.label).toBe('Terminé');
    expect(statusBadge({ status: 'scheduled', timeTbd: true })).toEqual({ label: 'Horaire à confirmer', tone: 'warning' });
    expect(statusBadge({ status: 'scheduled', timeTbd: false })).toBeNull();
  });
});

describe('estimatedEnd', () => {
  it('scales esport duration with best-of format', () => {
    const end = estimatedEnd(match);
    // CoD 30 min * ceil(5 * 0.75) = 120 min
    expect(end.toISOString()).toBe('2026-12-11T21:00:00.000Z');
  });
});

describe('toIcsEvent', () => {
  it('maps status, uid and stream url', () => {
    const ics = toIcsEvent({ ...match, status: 'tentative' }, 'cal.example.test');
    expect(ics.uid).toBe(`${match.id}@cal.example.test`);
    expect(ics.status).toBe('TENTATIVE');
    expect(ics.url).toBe('https://www.youtube.com/@CODLeague/live');
    expect(ics.sequence).toBe(3);
  });
});

describe('filter schemas', () => {
  it('accepts the modular examples', () => {
    const cfg = CalendarViewConfigSchema.parse({
      rules: [
        { id: 'ucl', series: ['football-cl'] },
        { id: 'm8-rl-cod', organizations: ['gentle-mates'], disciplines: ['rl', 'cod'] },
        { id: 'biathlon', disciplines: ['biathlon'], excludeTags: ['individual'] },
        { id: 'f1', disciplines: ['f1'], includeTags: ['qualifying', 'sprint', 'race'] },
        { id: 'kc-lol', participants: ['pandascore:134078'] },
      ],
    });
    expect(cfg.version).toBe(1);
    expect(cfg.antiSpoiler).toBe(false);
    expect(cfg.rules[0]?.includeTbd).toBe(true);
  });

  it('rejects a rule without any selector', () => {
    expect(FilterRuleSchema.safeParse({ id: 'x', includeTags: ['race'] }).success).toBe(false);
  });

  it('FLT-12: accepts a #RRGGBB rule colour and rejects anything else', () => {
    const base = { id: 'r', disciplines: ['f1'] as const };
    expect(FilterRuleSchema.parse({ ...base, color: '#D97706' }).color).toBe('#D97706');
    expect(FilterRuleSchema.parse({ ...base, color: '#a1b2c3' }).color).toBe('#a1b2c3');
    expect(FilterRuleSchema.parse({ ...base }).color).toBeUndefined();
    for (const color of ['red', '#fff', '#12345g', 'D97706', '#D97706;background:url(x)', '#D97706 ']) {
      expect(FilterRuleSchema.safeParse({ ...base, color }).success, color).toBe(false);
    }
  });

  it('rejects malformed refs', () => {
    expect(FilterRuleSchema.safeParse({ id: 'x', participants: ['137632'] }).success).toBe(false);
  });
});

describe('describeRuleKind / describeRule', () => {
  const names = { disciplines: { lol: 'League of Legends', f1: 'Formule 1' } };
  const rule = (r: Record<string, unknown>) => FilterRuleSchema.parse({ id: 'r', ...r });

  it('names the most specific criterion first, then the sports', () => {
    expect(describeRuleKind(rule({ participants: ['pandascore:1'], organizations: ['karmine-corp'], disciplines: ['lol'] }), names)).toBe('Équipe · League of Legends');
    expect(describeRuleKind(rule({ organizations: ['karmine-corp'], series: ['lec'] }), names)).toBe('Club esport');
    expect(describeRuleKind(rule({ series: ['lec'], countries: ['FR'] }), names)).toBe('Compétition');
    expect(describeRuleKind(rule({ competitions: ['pandascore:9'] }), names)).toBe('Compétition');
    expect(describeRuleKind(rule({ countries: ['FR'], disciplines: ['f1'] }), names)).toBe('Pays · Formule 1');
    expect(describeRuleKind(rule({ disciplines: ['f1'] }), names)).toBe('Discipline · Formule 1');
  });

  it('falls back to the slug for a discipline missing from the catalogue', () => {
    expect(describeRuleKind(rule({ disciplines: ['cs2'] }), names)).toBe('Discipline · cs2');
  });

  it('prefers the label, else lists the criteria', () => {
    expect(describeRule(rule({ label: 'Karmine Corp', organizations: ['karmine-corp'] }), names)).toBe('Karmine Corp');
    expect(describeRule(rule({ participants: ['pandascore:1', 'pandascore:2'], disciplines: ['lol'] }), names)).toBe('2 équipe(s) · League of Legends');
  });
});

describe('ruleDisplays / matchedRuleDisplays', () => {
  const names = { disciplines: { f1: 'Formule 1', rl: 'Rocket League' } };
  const rules = [
    { id: 'kc', label: 'KC', participants: ['pandascore:129570'], includeTbd: true },
    { id: 'f1', disciplines: ['f1' as const], color: '#123456', includeTbd: true },
    { id: 'rl', disciplines: ['rl' as const], includeTbd: true },
  ];

  it('gives each rule its label and colour tokens (explicit or positional)', () => {
    const map = ruleDisplays(rules, names);
    expect([...map.keys()]).toEqual(['kc', 'f1', 'rl']);
    expect(map.get('kc')).toMatchObject({ label: 'KC', tokens: { base: '#D97706' } });
    expect(map.get('f1')).toMatchObject({ label: 'Formule 1', tokens: { base: '#123456' } });
    expect(map.get('rl')!.tokens.base).toBe('#2563EB');
  });

  it('FLT-10: keeps the order of matchedRuleIds (first = colour) and ignores unknown ids', () => {
    const map = ruleDisplays(rules, names);
    expect(matchedRuleDisplays(['rl', 'gone', 'kc'], map).map((r) => r.id)).toEqual(['rl', 'kc']);
    expect(matchedRuleDisplays([], map)).toEqual([]);
  });

  it('FLT-13: duplicate rule ids are shown once, with the first rule of that id', () => {
    const dup = [...rules, { id: 'kc', label: 'Autre KC', disciplines: ['rl' as const], includeTbd: true }];
    const map = ruleDisplays(dup, names);
    expect(map.size).toBe(3);
    expect(map.get('kc')!.label).toBe('KC');
    expect(matchedRuleDisplays(['kc', 'kc', 'rl'], map).map((r) => r.id)).toEqual(['kc', 'rl']);
  });
});

describe('filterOnlyConfig', () => {
  it('drops display fields (colour, label) so they do not change the events query', () => {
    const config = CalendarViewConfigSchema.parse({
      antiSpoiler: true,
      rules: [{ id: 'a', label: 'KC', color: '#123456', participants: ['pandascore:129570'] }],
    });
    const filtered = filterOnlyConfig(config);
    expect(filtered.rules[0]).not.toHaveProperty('color');
    expect(filtered.rules[0]).not.toHaveProperty('label');
    expect(filtered).toMatchObject({ antiSpoiler: true, rules: [{ id: 'a', participants: ['pandascore:129570'] }] });
    expect(filterOnlyConfig({ ...config, rules: [{ ...config.rules[0]!, color: '#ABCDEF', label: 'X' }] })).toEqual(filtered);
    expect(CalendarViewConfigSchema.safeParse(filtered).success).toBe(true);
  });
});
