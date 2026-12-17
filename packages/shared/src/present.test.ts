import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CalendarViewConfigSchema, FilterRuleSchema } from './contracts/filters.ts';
import {
  applyAntiSpoiler,
  describeRule,
  describeRuleKind,
  detailScore,
  detailWhen,
  durationLabel,
  estimatedEnd,
  eventSummary,
  countdownLabel,
  filterOnlyConfig,
  liveAndNext,
  matchedRuleDisplays,
  participantInitials,
  phaseTag,
  ruleLabelIsRedundant,
  ruleDisplays,
  statusBadge,
  toIcsEvent,
  updatedAgoLabel,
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

  it('keeps the discipline prefix of eventSummary without a summary prefix', () => {
    expect(toIcsEvent(match, 'cal.example.test').summary).toBe(eventSummary(match));
  });

  it('#14: a summary prefix replaces the discipline prefix, uid and sequence unchanged', () => {
    const ics = toIcsEvent(match, 'cal.example.test', { summaryPrefix: 'M8' });
    expect(ics.summary).toBe('[M8] TOR (1) vs PAR (3) · Call of Duty League');
    expect(ics.uid).toBe(`${match.id}@cal.example.test`);
    expect(ics.sequence).toBe(3);
    const race: EventView = { ...match, kind: 'race', discipline: 'f1', title: 'Bahrain Grand Prix – Race', slots: [] };
    expect(toIcsEvent(race, 'cal.example.test', { summaryPrefix: 'F1 2027' }).summary).toBe('[F1 2027] Bahrain Grand Prix – Race');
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

  it('ICS-12: a stored config without prefixSummary stays valid and is not prefixed', () => {
    const cfg = CalendarViewConfigSchema.parse({ rules: [{ id: 'a', disciplines: ['f1'] }] });
    expect(cfg.prefixSummary).toBeUndefined();
    expect(CalendarViewConfigSchema.parse({ prefixSummary: true, rules: cfg.rules }).prefixSummary).toBe(true);
    expect(CalendarViewConfigSchema.safeParse({ prefixSummary: 'yes', rules: cfg.rules }).success).toBe(false);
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
  it('drops display fields (colour, label, title prefix) so they do not change the events query', () => {
    const config = CalendarViewConfigSchema.parse({
      antiSpoiler: true,
      prefixSummary: true,
      rules: [{ id: 'a', label: 'KC', color: '#123456', participants: ['pandascore:129570'] }],
    });
    const filtered = filterOnlyConfig(config);
    expect(filtered.rules[0]).not.toHaveProperty('color');
    expect(filtered.rules[0]).not.toHaveProperty('label');
    expect(filtered).not.toHaveProperty('prefixSummary');
    expect(filtered).toMatchObject({ antiSpoiler: true, rules: [{ id: 'a', participants: ['pandascore:129570'] }] });
    expect(filterOnlyConfig({ ...config, rules: [{ ...config.rules[0]!, color: '#ABCDEF', label: 'X' }] })).toEqual(filtered);
    expect(CalendarViewConfigSchema.safeParse(filtered).success).toBe(true);
  });
});

describe('match detail (#12)', () => {
  // dates are shown in the browser's local time: pin a zone so the tests never depend on the machine
  const previousTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'Europe/Paris';
  });
  afterAll(() => {
    if (previousTz === undefined) delete process.env.TZ;
    else process.env.TZ = previousTz;
  });

  const now = new Date('2026-12-01T12:00:00Z');
  const football: EventView = {
    ...match,
    discipline: 'football',
    status: 'scheduled',
    startAt: '2026-12-06T19:45:00Z',
    tags: ['league'],
    slots: [
      { slot: 1, participant: { ref: 'football-data:524', name: 'Paris Saint-Germain FC', shortName: 'PSG', countryCode: 'FR', logoUrl: null, organization: null }, label: null, score: null },
      { slot: 2, participant: { ref: 'football-data:529', name: 'Stade Rennais FC 1901', shortName: 'Stade Rennais', countryCode: 'FR', logoUrl: null, organization: null }, label: null, score: null },
    ],
  };

  it('WEB-10: date and local time, year only when it is not the current one', () => {
    expect(detailWhen(football, now)).toBe('Dimanche 6 décembre · 20:45');
    expect(detailWhen({ ...football, startAt: '2027-01-09T19:45:00Z' }, now)).toBe('Samedi 9 janvier 2027 · 20:45');
  });

  it('WEB-10: unknown time shows « Horaire à confirmer » on its UTC date, and no duration', () => {
    // stored at 00:00Z: Sunday 6 December, never shifted to 01:00 or to the previous day
    const tbd = { ...football, startAt: '2026-12-06T00:00:00Z', timeTbd: true };
    expect(detailWhen(tbd, now)).toBe('Dimanche 6 décembre · Horaire à confirmer');
    expect(durationLabel(tbd)).toBeNull();
  });

  it('WEB-11: estimated duration from the discipline and the format, exact when the end is known', () => {
    expect(durationLabel(football)).toBe('≈ 1 h 55');
    expect(durationLabel(match)).toBe('≈ 2 h'); // CoD bo5
    expect(durationLabel({ ...football, discipline: 'ow', tags: [] })).toBe('≈ 20 min');
    expect(durationLabel({ ...football, endAt: '2026-12-06T21:30:00Z' })).toBe('1 h 45');
  });

  it('WEB-12: score of a match, ordered by slot', () => {
    expect(detailScore(match, false)).toEqual({ kind: 'score', scores: ['1', '3'] });
  });

  it('WEB-12: anti-spoiler shows « Score masqué » for a finished or live match, never a score', () => {
    expect(detailScore(applyAntiSpoiler(match), true)).toEqual({ kind: 'hidden' });
    expect(detailScore({ ...applyAntiSpoiler(match), status: 'live' }, true)).toEqual({ kind: 'hidden' });
    // defensive: even if a score slipped through, anti-spoiler never shows it
    expect(detailScore(match, true)).toEqual({ kind: 'hidden' });
  });

  it('WEB-12: nothing for a match not played yet, cancelled, or with a missing score', () => {
    expect(detailScore(football, false)).toBeNull();
    expect(detailScore(football, true)).toBeNull();
    expect(detailScore({ ...football, status: 'cancelled' }, true)).toBeNull();
    const half: EventView = { ...match, slots: match.slots.map((s, i) => (i === 0 ? { ...s, score: null } : s)) };
    expect(detailScore(half, false)).toBeNull();
  });

  it('WEB-12: only the two sides shown get a score, never a third slot', () => {
    const third = { slot: 3, participant: null, label: 'TBD', score: '2' };
    expect(detailScore({ ...match, slots: [third, ...match.slots] }, false)).toEqual({ kind: 'score', scores: ['1', '3'] });
  });

  it('WEB-13: initials when the logo is missing or broken', () => {
    expect(participantInitials({ name: 'Paris Saint-Germain FC', shortName: 'PSG' })).toBe('PSG');
    expect(participantInitials({ name: 'Stade Rennais FC 1901', shortName: 'Stade Rennais' })).toBe('SRF');
    // particles (« de », « la »…) are skipped
    expect(participantInitials({ name: 'Olympique de Marseille', shortName: 'Marseille' })).toBe('OM');
    expect(participantInitials({ name: 'Fnatic', shortName: null })).toBe('FNA');
    expect(participantInitials({ name: 'G2 Esports', shortName: 'g2' })).toBe('G2');
    expect(participantInitials({ name: '  ', shortName: null })).toBe('?');
  });

  it('WEB-14: phase from the most specific stage tag', () => {
    expect(phaseTag(['knockout', 'final'])).toBe('final');
    expect(phaseTag(['bo5', 'playoffs'])).toBe('playoffs');
    expect(phaseTag(['group_stage', 'cup'])).toBe('group_stage');
    expect(phaseTag(['league', 'bo3'])).toBeNull();
  });
});

describe('ruleLabelIsRedundant', () => {
  it('hides a rule name the match title already says, whatever the accents and case', () => {
    expect(ruleLabelIsRedundant('Karmine Corp', 'Karmine Corp – Fnatic')).toBe(true);
    expect(ruleLabelIsRedundant('Stade Francais', 'Stade Français – Toulon')).toBe(true);
    expect(ruleLabelIsRedundant('psg', 'Marseille – PSG')).toBe(true);
  });

  it('keeps a rule name that adds something', () => {
    expect(ruleLabelIsRedundant('Ligue des champions', 'Bayern – PSG')).toBe(false);
    expect(ruleLabelIsRedundant('F1 hors essais', 'Grand Prix')).toBe(false);
    expect(ruleLabelIsRedundant('', 'Bayern – PSG')).toBe(false);
  });
});

describe('PRE-16: « En direct » and « À suivre » (#32)', () => {
  const now = Date.parse('2026-12-11T20:00:00Z');
  const at = (id: string, startAt: string, over: Partial<EventView> = {}): EventView => ({ ...match, id, startAt, status: 'scheduled', ...over });

  it('PRE-16: live matches first, then the next timed match within 24 h', () => {
    const live = at('live', '2026-12-11T19:00:00Z', { status: 'live' });
    const soon = at('soon', '2026-12-11T22:10:00Z');
    const later = at('later', '2026-12-12T08:00:00Z');
    expect(liveAndNext([later, soon, live], now)).toEqual({ live: [live], next: soon });
  });

  it('PRE-16: an unknown time, a cancelled, postponed or finished match, or one past 24 h is never « À suivre »', () => {
    const events = [
      at('tbd', '2026-12-12T00:00:00Z', { timeTbd: true }),
      at('cancelled', '2026-12-11T21:00:00Z', { status: 'cancelled' }),
      at('postponed', '2026-12-11T21:00:00Z', { status: 'postponed' }),
      at('finished', '2026-12-11T21:00:00Z', { status: 'finished' }),
      at('started', '2026-12-11T19:59:00Z'),
      at('far', '2026-12-12T20:00:01Z'),
    ];
    expect(liveAndNext(events, now)).toEqual({ live: [], next: null });
  });

  it('PRE-16: a tentative match (teams to confirm) can be « À suivre »', () => {
    const t = at('t', '2026-12-11T21:00:00Z', { status: 'tentative' });
    expect(liveAndNext([t], now).next).toBe(t);
  });

  it('PRE-16: countdown in hours and minutes', () => {
    expect(countdownLabel(Date.parse('2026-12-11T22:10:00Z'), now)).toBe('dans 2 h 10');
    expect(countdownLabel(Date.parse('2026-12-11T22:00:00Z'), now)).toBe('dans 2 h');
    expect(countdownLabel(Date.parse('2026-12-11T20:45:30Z'), now)).toBe('dans 45 min');
    expect(countdownLabel(Date.parse('2026-12-11T20:00:20Z'), now)).toBe('dans moins d’une minute');
  });
});

describe('PRE-17: data freshness (#35)', () => {
  const now = Date.parse('2026-12-11T20:00:00Z');
  it('PRE-17: « à l’instant », minutes, then hours', () => {
    expect(updatedAgoLabel(now - 20_000, now)).toBe('Mis à jour à l’instant');
    expect(updatedAgoLabel(now - 3 * 60_000, now)).toBe('Mis à jour il y a 3 min');
    expect(updatedAgoLabel(now - 2 * 3_600_000 - 60_000, now)).toBe('Mis à jour il y a 2 h');
  });

  it('PRE-17: a load time in the future (clock changed meanwhile) reads « à l’instant », never negative', () => {
    expect(updatedAgoLabel(now + 5 * 60_000, now)).toBe('Mis à jour à l’instant');
  });
});
