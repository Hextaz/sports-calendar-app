import { estimatedEnd, slotName, type EventView } from './present.ts';

/**
 * Pure helpers of the week and month views (#11). Everything is in the browser's local time:
 * days are `YYYY-MM-DD` keys, positions are minutes of wall-clock time (0–1440), so a 25 h or 23 h
 * day (DST change) still lines up with the hour labels.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of a date. */
export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of a day key. */
export function dayStart(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

/** Day key `n` days later (calendar days: never drifts across a DST change). */
export function addDays(key: string, n: number): string {
  const d = dayStart(key);
  d.setDate(d.getDate() + n);
  return localDayKey(d);
}

/** Day an event belongs to: time-TBD events are stored at 00:00Z of their date, so their UTC date. */
export function eventDayKey(e: Pick<EventView, 'startAt' | 'timeTbd'>): string {
  const d = new Date(e.startAt);
  return e.timeTbd ? d.toISOString().slice(0, 10) : localDayKey(d);
}

/** The seven days (Monday to Sunday) of the week containing `date`. */
export function weekDays(date: Date): string[] {
  const first = localDayKey(date);
  const monday = addDays(first, -((date.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * `count` consecutive days from `first` (rolling « Semaine » view: today and the next days).
 * Calendar days, so a DST change never shifts them (PRE-05).
 */
export function rollingDays(first: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(first, i));
}

/**
 * Day selected when a month opens on a phone (PRE-13): today if it is in that month, else the first
 * day of the month with an event (`eventDays`: day keys), else the 1st. Days of the neighbouring months
 * shown in the grid are never chosen.
 */
export function defaultMonthDay(weeks: readonly string[][], month: number, today: string, eventDays: ReadonlySet<string>): string {
  const own = weeks.flat().filter((d) => dayStart(d).getMonth() === month);
  if (own.includes(today)) return today;
  return own.find((d) => eventDays.has(d)) ?? own[0]!;
}

/** Weeks (Monday to Sunday) covering a month: 4 to 6 rows, at most 42 days. `month` is 0-based. */
export function monthGrid(year: number, month: number): string[][] {
  const last = localDayKey(new Date(year, month + 1, 0));
  const weeks: string[][] = [];
  let week = weekDays(new Date(year, month, 1));
  for (;;) {
    weeks.push(week);
    if (week[6]! >= last) return weeks;
    week = weekDays(dayStart(addDays(week[6]!, 1)));
  }
}

/** Part of a timed event inside one day of the grid. */
export interface DaySegment {
  event: EventView;
  day: string;
  /** Wall-clock minutes since local midnight, 0–1440. */
  startMin: number;
  endMin: number;
  /** The event started the day before / goes on after midnight. */
  continuesBefore: boolean;
  continuesAfter: boolean;
}

const wallMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();
const MAX_DAYS = 14;

/**
 * Cut a timed event at local midnight (PRE-01). Time-TBD events have no segment: they go in the
 * « Heure à confirmer » row, never at 00:00 (PRE-04). The end is `estimatedEnd` when unknown.
 */
export function splitAtMidnight(event: EventView): DaySegment[] {
  if (event.timeTbd) return [];
  const start = new Date(event.startAt);
  const end = estimatedEnd(event);
  const endDay = localDayKey(end);
  const segments: DaySegment[] = [];
  let day = localDayKey(start);
  let startMin = wallMinutes(start);
  for (let i = 0; i < MAX_DAYS; i++) {
    const last = day >= endDay;
    segments.push({
      event,
      day,
      startMin,
      endMin: last ? Math.max(startMin, wallMinutes(end)) : 1440,
      continuesBefore: i > 0,
      continuesAfter: false,
    });
    if (last) break;
    const next = addDays(day, 1);
    // ending exactly at midnight: no empty segment on the next day
    if (next === endDay && wallMinutes(end) === 0) break;
    segments[segments.length - 1]!.continuesAfter = true;
    day = next;
    startMin = 0;
  }
  return segments;
}

export interface HourRange {
  startHour: number;
  endHour: number;
}

export const DEFAULT_HOUR_RANGE: Readonly<HourRange> = Object.freeze({ startHour: 12, endHour: 23 });

/**
 * First to last hour of the displayed events, one hour of margin, within 0–24 (12–23 when empty).
 * The end of a match started the day before does not count (PRE-01): a 23:00–00:30 match would
 * otherwise stretch the whole week down to 00:00; `clampToRange` keeps it on the grid.
 */
export function computeHourRange(segments: readonly DaySegment[]): HourRange {
  const own = segments.filter((s) => !s.continuesBefore);
  if (!own.length) return { ...DEFAULT_HOUR_RANGE };
  const first = Math.min(...own.map((s) => s.startMin));
  const last = Math.max(...own.map((s) => s.endMin));
  return {
    startHour: Math.max(0, Math.floor(first / 60) - 1),
    endHour: Math.min(24, Math.ceil(last / 60) + 1),
  };
}

export interface ClampedSegment extends DaySegment {
  /** Ends before the start of the grid: shown at its top, « jusqu'à HH:MM ». */
  clipped: boolean;
}

/**
 * Keep every segment inside the hour range (PRE-01): cut at the top, or pinned to it when it ends before;
 * cut at the bottom too (the end of a match started the day before does not set the range, so it may end after it).
 */
export function clampToRange(segments: readonly DaySegment[], range: HourRange): ClampedSegment[] {
  const top = range.startHour * 60;
  const bottom = range.endHour * 60;
  const within = (m: number) => Math.min(Math.max(m, top), bottom);
  return segments.map((s) => ({ ...s, startMin: within(s.startMin), endMin: within(s.endMin), clipped: s.endMin <= top }));
}

export interface LaidOutSegment extends DaySegment {
  /** Column of the event within its group of overlapping events, from 0. */
  lane: number;
  /** Number of columns of that group. */
  lanes: number;
  /** Group of overlapping events of the day, from 0 (PRE-14), and its span in minutes (minimum duration applied). */
  group: number;
  groupStart: number;
  groupEnd: number;
}

/**
 * Side-by-side columns for overlapping events of one day (PRE-03). An event shorter than
 * `minDurationMin` is laid out as if it lasted that long, like its box on screen.
 */
export function layoutDay<S extends DaySegment>(segments: readonly S[], minDurationMin = 30): Array<S & LaidOutSegment> {
  const sorted = [...segments].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin || a.event.id.localeCompare(b.event.id));
  const out: Array<S & LaidOutSegment> = [];
  let group: Array<S & LaidOutSegment> = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;
  let groupIndex = -1;
  const close = () => {
    const start = group[0]?.startMin ?? 0;
    for (const s of group) Object.assign(s, { lanes: laneEnds.length, groupStart: start, groupEnd });
    group = [];
    laneEnds = [];
  };
  for (const s of sorted) {
    const end = Math.max(s.endMin, s.startMin + minDurationMin);
    if (s.startMin >= groupEnd) {
      close();
      groupIndex++;
    }
    let lane = laneEnds.findIndex((e) => e <= s.startMin);
    if (lane === -1) lane = laneEnds.push(end) - 1;
    else laneEnds[lane] = end;
    const laid = { ...s, lane, lanes: 1, group: groupIndex, groupStart: s.startMin, groupEnd: end };
    group.push(laid);
    out.push(laid);
    groupEnd = Math.max(groupEnd, end);
  }
  close();
  return out;
}

/**
 * Clickable legend: the event without its unchecked rules (the first remaining one gives the colour),
 * or `null` when all its rules are unchecked. An event with no known rule is always kept.
 */
export function visibleMatches(event: EventView, hidden: ReadonlySet<string>): EventView | null {
  if (!hidden.size || !event.matchedRuleIds.length) return event;
  const kept = event.matchedRuleIds.filter((id) => !hidden.has(id));
  if (!kept.length) return null;
  return kept.length === event.matchedRuleIds.length ? event : { ...event, matchedRuleIds: kept };
}

/**
 * Most events `/api/events` returns for one query (sorted by start). A response of that size may be
 * cut: the app says so instead of showing the last days as empty (PRE-09).
 */
export const EVENTS_API_LIMIT = 1500;

/**
 * `/api/events` window for days `first`..`last` (inclusive), one extra day on each side (PRE-06):
 * time-TBD events sit at 00:00Z, outside the local days west of UTC, and an event started the night
 * before still shows after midnight. The caller files events by day and drops the rest.
 */
export function fetchWindow(first: string, last: string): { from: string; to: string } {
  return {
    from: dayStart(addDays(first, -1)).toISOString(),
    to: dayStart(addDays(last, 2)).toISOString(),
  };
}

/** Title of a slot in the week and month grids: « Lens – PSG » for a match, the event title otherwise. */
export function shortTitle(event: Pick<EventView, 'kind' | 'title' | 'slots'>): string {
  if (event.kind !== 'match' || event.slots.length < 2) return event.title;
  return [...event.slots]
    .sort((a, b) => a.slot - b.slot)
    .map(slotName)
    .join(' – ');
}

export type PlanningViewMode = 'week' | 'month' | 'list';
export type PlanningKeyAction = { shift: -1 | 1 } | { today: true } | { mode: PlanningViewMode };

const MODE_KEYS: Readonly<Record<string, PlanningViewMode>> = { s: 'week', m: 'month', l: 'list' };

/**
 * Planning shortcut for a key press (PRE-15): `←` / `→` previous / next period and `T` today (week and
 * month only, the list has no period), `S` / `M` / `L` the view. Keys with Ctrl, Cmd or Alt stay the
 * browser's. The caller ignores keys typed in a field or while a window is open.
 */
export function planningKeyAction(
  e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean },
  mode: PlanningViewMode,
): PlanningKeyAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const view = MODE_KEYS[e.key.toLowerCase()];
  if (view) return { mode: view };
  if (mode === 'list') return null;
  if (e.key === 'ArrowLeft') return { shift: -1 };
  if (e.key === 'ArrowRight') return { shift: 1 };
  if (e.key.toLowerCase() === 't') return { today: true };
  return null;
}

/** Minimum horizontal distance of a swipe (px), and how much more horizontal than vertical it must be. */
const SWIPE_MIN_PX = 50;
const SWIPE_RATIO = 1.5;

/**
 * Period step of a finished touch on the week or month grid (PRE-15): a clearly horizontal swipe moves
 * it (to the left: next), a short touch or a mostly vertical one (scrolling the page) does nothing.
 */
export function swipeStep(dx: number, dy: number): -1 | 1 | null {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < SWIPE_RATIO * Math.abs(dy)) return null;
  return dx < 0 ? 1 : -1;
}
