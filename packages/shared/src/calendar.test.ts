import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addDays,
  clampToRange,
  computeHourRange,
  eventDayKey,
  fetchWindow,
  layoutDay,
  localDayKey,
  monthGrid,
  shortTitle,
  splitAtMidnight,
  visibleMatches,
  rollingDays,
  defaultMonthDay,
  planningKeyAction,
  swipeStep,
  weekDays,
  type DaySegment,
} from './calendar.ts';
import type { EventView } from './present.ts';

// The calendar works in the browser's local time: pin a zone with DST so the tests never depend on the machine.
const previousTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Paris';
});
afterAll(() => {
  // assigning `undefined` would store the string "undefined", an invalid zone
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
});

function ev(over: Partial<EventView> = {}): EventView {
  return {
    id: over.id ?? '00000000-0000-4000-8000-000000000001',
    discipline: 'football',
    series: { slug: 'football-fl1', name: 'Ligue 1' },
    competition: { ref: 'football-data:2015', name: 'Ligue 1', season: '2026' },
    kind: 'match',
    title: 'Lens – PSG',
    status: 'scheduled',
    startAt: '2026-12-12T16:00:00Z',
    endAt: null,
    timeTbd: false,
    tags: [],
    matchedRuleIds: ['psg'],
    slots: [],
    streams: [],
    url: null,
    venue: null,
    icsSequence: 0,
    updatedAt: '2026-12-01T00:00:00Z',
    ...over,
  };
}

const seg = (id: string, startMin: number, endMin: number): DaySegment => ({
  event: ev({ id }),
  day: '2026-12-07',
  startMin,
  endMin,
  continuesBefore: false,
  continuesAfter: false,
});

describe('days and weeks', () => {
  it('starts weeks on Monday', () => {
    // Wednesday 9 December 2026
    expect(weekDays(new Date(2026, 11, 9, 15))).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
    ]);
    // a Sunday belongs to the week that started six days earlier
    expect(weekDays(new Date(2026, 11, 13, 23, 30))[0]).toBe('2026-12-07');
  });

  it('PRE-11: the rolling view starts on the given day, whatever the weekday, across a DST change', () => {
    // a Thursday: today and the six next days, not Monday to Sunday
    expect(rollingDays('2026-12-17', 7)).toEqual([
      '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23',
    ]);
    expect(rollingDays('2026-10-24', 3)).toEqual(['2026-10-24', '2026-10-25', '2026-10-26']);
    expect(rollingDays('2026-12-31', 2)).toEqual(['2026-12-31', '2027-01-01']);
  });

  it('PRE-13: the month selects today, else its first day with an event, else its 1st', () => {
    const dec = monthGrid(2026, 11);
    expect(defaultMonthDay(dec, 11, '2026-12-17', new Set(['2026-12-20']))).toBe('2026-12-17');
    // another month: the first day of that month with an event, not a day of the previous month shown in the grid
    const jan = monthGrid(2027, 0);
    expect(defaultMonthDay(jan, 0, '2026-12-17', new Set(['2026-12-29', '2027-01-09', '2027-01-04']))).toBe('2027-01-04');
    expect(defaultMonthDay(jan, 0, '2026-12-17', new Set())).toBe('2027-01-01');
  });

  it('builds the month grid from the Monday before the 1st to the Sunday after the last day', () => {
    const dec = monthGrid(2026, 11);
    expect(dec).toHaveLength(5);
    expect(dec[0]![0]).toBe('2026-11-30');
    expect(dec[4]![6]).toBe('2027-01-03');
    // a month needing six rows stays within 42 days (the API accepts 120)
    const aug = monthGrid(2026, 7);
    expect(aug).toHaveLength(6);
    expect(aug.flat()).toHaveLength(42);
  });

  it('adds days across a DST change without drifting', () => {
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2026-03-29', -1)).toBe('2026-03-28');
  });

  it('PRE-04: a time-TBD event stays on its UTC date, a timed one on its local date', () => {
    expect(eventDayKey(ev({ timeTbd: true, startAt: '2026-12-13T00:00:00Z' }))).toBe('2026-12-13');
    // 23:30Z is already the next day in Paris
    expect(eventDayKey(ev({ startAt: '2026-12-12T23:30:00Z' }))).toBe('2026-12-13');
    expect(localDayKey(new Date('2026-12-12T22:59:00Z'))).toBe('2026-12-12');
  });
});

describe('splitAtMidnight', () => {
  it('keeps an event inside its day, in minutes of local wall-clock time', () => {
    // 20:00Z = 21:00 Paris, football lasts 2 h by default
    const [s, ...rest] = splitAtMidnight(ev({ startAt: '2026-12-08T20:00:00Z', endAt: '2026-12-08T22:00:00Z' }));
    expect(rest).toEqual([]);
    expect(s).toMatchObject({ day: '2026-12-08', startMin: 21 * 60, endMin: 23 * 60, continuesBefore: false, continuesAfter: false });
  });

  it('PRE-01: an event from 23:00 to 01:00 is cut at midnight and shown on both days', () => {
    const segments = splitAtMidnight(ev({ startAt: '2026-12-08T22:00:00Z', endAt: '2026-12-09T00:00:00Z' }));
    expect(segments).toEqual([
      expect.objectContaining({ day: '2026-12-08', startMin: 23 * 60, endMin: 24 * 60, continuesBefore: false, continuesAfter: true }),
      expect.objectContaining({ day: '2026-12-09', startMin: 0, endMin: 60, continuesBefore: true, continuesAfter: false }),
    ]);
  });

  it('PRE-01: an event ending exactly at midnight does not leave an empty segment the next day', () => {
    const segments = splitAtMidnight(ev({ startAt: '2026-12-08T21:00:00Z', endAt: '2026-12-08T23:00:00Z' }));
    expect(segments).toHaveLength(1);
    expect(segments[0]).toMatchObject({ endMin: 24 * 60, continuesAfter: false });
  });

  it('uses the estimated duration when the end is unknown', () => {
    const [s] = splitAtMidnight(ev({ discipline: 'lol', startAt: '2026-12-08T09:00:00Z', tags: ['bo3'] }));
    expect(s!.startMin).toBe(10 * 60);
    expect(s!.endMin).toBeGreaterThan(s!.startMin);
  });

  it('PRE-04: a time-TBD event has no segment (never placed at 00:00)', () => {
    expect(splitAtMidnight(ev({ timeTbd: true, startAt: '2026-12-13T00:00:00Z' }))).toEqual([]);
  });

  it('PRE-05: on the day clocks go back, positions follow the wall clock', () => {
    // 25 October 2026: 03:00 CEST becomes 02:00 CET; 19:00Z = 20:00 CET
    const [s] = splitAtMidnight(ev({ startAt: '2026-10-25T19:00:00Z', endAt: '2026-10-25T21:00:00Z' }));
    expect(s).toMatchObject({ day: '2026-10-25', startMin: 20 * 60, endMin: 22 * 60 });
    // 29 March 2026: 02:00 CET becomes 03:00 CEST; 18:00Z = 20:00 CEST
    const [t] = splitAtMidnight(ev({ startAt: '2026-03-29T18:00:00Z', endAt: '2026-03-29T20:00:00Z' }));
    expect(t).toMatchObject({ day: '2026-03-29', startMin: 20 * 60, endMin: 22 * 60 });
  });
});

describe('computeHourRange', () => {
  it('spans the first to the last hour of the week with one hour of margin', () => {
    expect(computeHourRange([seg('a', 12 * 60 + 30, 14 * 60 + 30), seg('b', 21 * 60, 23 * 60)])).toEqual({ startHour: 11, endHour: 24 });
    expect(computeHourRange([seg('a', 18 * 60, 19 * 60 + 15)])).toEqual({ startHour: 17, endHour: 21 });
  });

  it('falls back to 12:00–23:00 for an empty week', () => {
    expect(computeHourRange([])).toEqual({ startHour: 12, endHour: 23 });
  });

  it('PRE-02: a morning event (LCK at 10:00) extends the range down to it', () => {
    expect(computeHourRange([seg('lck', 10 * 60, 12 * 60), seg('psg', 21 * 60, 23 * 60)]).startHour).toBe(9);
  });

  it('never goes past 0–24', () => {
    expect(computeHourRange([seg('a', 0, 60), seg('b', 23 * 60, 24 * 60)])).toEqual({ startHour: 0, endHour: 24 });
  });

  it('PRE-01: the end of a match started the day before does not stretch the grid to midnight', () => {
    const tail = { ...seg('a', 0, 30), continuesBefore: true };
    expect(computeHourRange([seg('a', 23 * 60, 24 * 60), tail, seg('b', 18 * 60, 20 * 60)])).toEqual({ startHour: 17, endHour: 24 });
  });
});

describe('clampToRange', () => {
  it('PRE-01: puts the end of a match started the day before at the top of the grid, never above it', () => {
    const tail = { ...seg('a', 0, 30), continuesBefore: true };
    const [c] = clampToRange([tail], { startHour: 17, endHour: 24 });
    expect(c).toMatchObject({ startMin: 17 * 60, endMin: 17 * 60, clipped: true });
    // still visible after the start of the grid: only cut
    const [d] = clampToRange([{ ...seg('b', 0, 19 * 60), continuesBefore: true }], { startHour: 17, endHour: 24 });
    expect(d).toMatchObject({ startMin: 17 * 60, endMin: 19 * 60, clipped: false });
    // inside the range: unchanged
    const [e] = clampToRange([seg('c', 18 * 60, 20 * 60)], { startHour: 17, endHour: 24 });
    expect(e).toMatchObject({ startMin: 18 * 60, endMin: 20 * 60, clipped: false });
  });

  it('PRE-01: cuts at the bottom of the grid the end of a match that goes past it', () => {
    // started the day before and lasting the whole day (bad end time from a source): never below the grid
    const [c] = clampToRange([{ ...seg('a', 0, 1440), continuesBefore: true }], { startHour: 17, endHour: 23 });
    expect(c).toMatchObject({ startMin: 17 * 60, endMin: 23 * 60, clipped: false });
  });
});

describe('layoutDay', () => {
  it('gives non-overlapping events a full-width lane', () => {
    const out = layoutDay([seg('a', 600, 720), seg('b', 720, 840)]);
    expect(out.map((o) => [o.event.id, o.lane, o.lanes])).toEqual([['a', 0, 1], ['b', 0, 1]]);
  });

  it('puts overlapping events side by side', () => {
    const out = layoutDay([seg('b', 1020, 1140), seg('a', 995, 1100)]);
    expect(out.map((o) => [o.event.id, o.lane, o.lanes])).toEqual([['a', 0, 2], ['b', 1, 2]]);
  });

  it('PRE-14: numbers the groups of overlapping events and gives each its time span', () => {
    const out = layoutDay([seg('a', 600, 660), seg('b', 630, 720), seg('c', 700, 760), seg('d', 800, 860)]);
    const byId = Object.fromEntries(out.map((s) => [s.event.id, s]));
    // a–b–c chain into one group (a overlaps b, b overlaps c), d is alone
    expect([byId.a!.group, byId.b!.group, byId.c!.group]).toEqual([0, 0, 0]);
    expect(byId.d!.group).toBe(1);
    expect([byId.a!.groupStart, byId.a!.groupEnd]).toEqual([600, 760]);
    expect([byId.d!.groupStart, byId.d!.groupEnd]).toEqual([800, 860]);
  });

  it('PRE-14: a group spans at least the minimum duration of its shortest event', () => {
    const [only] = layoutDay([seg('a', 600, 605)], 30);
    expect([only!.groupStart, only!.groupEnd]).toEqual([600, 630]);
  });

  it('PRE-03: four simultaneous events take four lanes', () => {
    const out = layoutDay(['a', 'b', 'c', 'd'].map((id) => seg(id, 1200, 1320)));
    expect(out.map((o) => o.lane)).toEqual([0, 1, 2, 3]);
    expect(new Set(out.map((o) => o.lanes))).toEqual(new Set([4]));
  });

  it('reuses a freed lane and counts lanes per group of overlapping events', () => {
    // a overlaps b and c, b ends before c starts: two lanes; d is alone later
    const out = layoutDay([seg('a', 600, 900), seg('b', 600, 700), seg('c', 720, 800), seg('d', 1000, 1100)]);
    const byId = Object.fromEntries(out.map((o) => [o.event.id, [o.lane, o.lanes]]));
    expect(byId).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2], d: [0, 1] });
  });

  it('treats very short events as lasting a minimum time, so their boxes never overlap', () => {
    const out = layoutDay([seg('a', 600, 600), seg('b', 610, 615)], 30);
    expect(out.map((o) => o.lanes)).toEqual([2, 2]);
  });
});

describe('visibleMatches (clickable legend)', () => {
  it('hides an event only when all its rules are unchecked, and recolours it with the first checked rule', () => {
    const e = ev({ matchedRuleIds: ['kc', 'rlcs'] });
    expect(visibleMatches(e, new Set())).toBe(e);
    expect(visibleMatches(e, new Set(['kc']))?.matchedRuleIds).toEqual(['rlcs']);
    expect(visibleMatches(e, new Set(['kc', 'rlcs']))).toBeNull();
  });

  it('keeps an event without known rule (never hidden by mistake)', () => {
    const e = ev({ matchedRuleIds: [] });
    expect(visibleMatches(e, new Set(['kc']))).toBe(e);
  });
});

describe('fetchWindow', () => {
  it('PRE-06: asks one extra day on each side, so TBD events (00:00Z) and events started the night before are not lost', () => {
    expect(fetchWindow('2026-12-07', '2026-12-13')).toEqual({
      // Monday 7 December 00:00 Paris minus one day, Monday 14 December 00:00 Paris plus one day
      from: '2026-12-05T23:00:00.000Z',
      to: '2026-12-14T23:00:00.000Z',
    });
  });
});

describe('shortTitle', () => {
  const participant = (name: string, shortName: string | null) => ({ ref: `x:${name}`, name, shortName, countryCode: null, logoUrl: null, organization: null });
  it('names a match by its participants in slot order, TBD when unknown', () => {
    expect(
      shortTitle(ev({ slots: [
        { slot: 2, participant: participant('Paris Saint-Germain', 'PSG'), label: null, score: null },
        { slot: 1, participant: participant('RC Lens', null), label: null, score: null },
      ] })),
    ).toBe('RC Lens – PSG');
    expect(shortTitle(ev({ slots: [{ slot: 1, participant: null, label: 'Vainqueur QF1', score: null }, { slot: 2, participant: null, label: null, score: null }] }))).toBe('Vainqueur QF1 – TBD');
  });
  it('keeps the title of a race or a session', () => {
    expect(shortTitle(ev({ kind: 'race', title: 'Sprint 7,5 km', slots: [] }))).toBe('Sprint 7,5 km');
  });
});

describe('PRE-15: keyboard and swipe navigation (#34)', () => {
  const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...mods,
  });

  it('PRE-15: arrows move the week or month, T goes to today, S / M / L choose the view (any case)', () => {
    expect(planningKeyAction(key('ArrowLeft'), 'week')).toEqual({ shift: -1 });
    expect(planningKeyAction(key('ArrowRight'), 'month')).toEqual({ shift: 1 });
    expect(planningKeyAction(key('t'), 'week')).toEqual({ today: true });
    expect(planningKeyAction(key('T'), 'month')).toEqual({ today: true });
    expect(planningKeyAction(key('s'), 'list')).toEqual({ mode: 'week' });
    expect(planningKeyAction(key('M'), 'week')).toEqual({ mode: 'month' });
    expect(planningKeyAction(key('l'), 'month')).toEqual({ mode: 'list' });
  });

  it('PRE-15: the list has no period: arrows and T do nothing there', () => {
    expect(planningKeyAction(key('ArrowLeft'), 'list')).toBeNull();
    expect(planningKeyAction(key('t'), 'list')).toBeNull();
  });

  it('PRE-15: keys with Ctrl, Cmd or Alt are left to the browser, other keys are ignored', () => {
    expect(planningKeyAction(key('ArrowLeft', { altKey: true }), 'week')).toBeNull(); // history back
    expect(planningKeyAction(key('l', { ctrlKey: true }), 'week')).toBeNull(); // address bar
    expect(planningKeyAction(key('t', { metaKey: true }), 'week')).toBeNull(); // new tab
    expect(planningKeyAction(key('ArrowUp'), 'week')).toBeNull();
    expect(planningKeyAction(key('x'), 'week')).toBeNull();
  });

  it('PRE-15: a horizontal swipe moves the period (left = next), a vertical scroll or a short touch does not', () => {
    expect(swipeStep(-80, 10)).toBe(1);
    expect(swipeStep(80, -10)).toBe(-1);
    expect(swipeStep(-30, 0)).toBeNull(); // too short: a tap or a hesitation
    expect(swipeStep(-80, 70)).toBeNull(); // diagonal: the page scrolls
    expect(swipeStep(5, 300)).toBeNull(); // vertical scroll
  });
});
