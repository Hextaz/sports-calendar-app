/**
 * Minimal, dependency-free RFC 5545 generator tailored to subscription feeds.
 *
 * Guarantees:
 *  - stable UID per event (so calendar apps update instead of duplicating)
 *  - SEQUENCE bumped by the DB on every meaningful change
 *  - cancelled events are emitted with STATUS:CANCELLED (apps remove them)
 *  - all-day rendering for events whose time is not confirmed yet
 *  - CRLF line endings and 75-octet line folding (UTF-8 safe)
 */

export interface IcsEvent {
  uid: string;
  sequence: number;
  /** Last modification of the event (used for DTSTAMP and LAST-MODIFIED). */
  updatedAt: Date;
  start: Date;
  end: Date;
  /** Render as an all-day event on the UTC date of `start`. */
  allDay: boolean;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  status: 'CONFIRMED' | 'TENTATIVE' | 'CANCELLED';
  categories?: string[];
}

export interface IcsCalendar {
  name: string;
  description?: string;
  /** Hint for clients that honour it (Apple, Outlook). Google ignores it. */
  refreshIntervalMinutes?: number;
  prodId?: string;
  /**
   * Calendar colour (#RRGGBB), a hint for Apple (`X-APPLE-CALENDAR-COLOR`); other clients ignore it.
   * RFC 7986 `COLOR` is not emitted: it expects a CSS3 colour name, not a hex value.
   */
  color?: string;
  events: IcsEvent[];
}

const CRLF = '\r\n';

export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Fold a content line at 75 octets without splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (currentBytes + bytes > limit) {
      parts.push(current);
      current = '';
      currentBytes = 0;
      limit = 74; // continuation lines start with a space
    }
    current += char;
    currentBytes += bytes;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

export function formatUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function formatDate(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;
}

function prop(name: string, value: string): string {
  return foldLine(`${name}:${value}`);
}

export function generateIcs(calendar: IcsCalendar): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    prop('PRODID', calendar.prodId ?? '-//sports-calendar//EN'),
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    prop('X-WR-CALNAME', escapeText(calendar.name)),
    prop('NAME', escapeText(calendar.name)),
  ];
  if (calendar.description) {
    lines.push(prop('X-WR-CALDESC', escapeText(calendar.description)));
  }
  if (calendar.refreshIntervalMinutes) {
    const duration = `PT${calendar.refreshIntervalMinutes}M`;
    lines.push(`REFRESH-INTERVAL;VALUE=DURATION:${duration}`, `X-PUBLISHED-TTL:${duration}`);
  }
  if (calendar.color) {
    // invariant guard, not input validation: the colour comes from FilterRuleSchema or RULE_PALETTE,
    // so a bad value is a bug; failing loudly beats emitting a property clients would misread
    if (!/^#[0-9a-fA-F]{6}$/.test(calendar.color)) throw new Error(`invalid calendar color: ${calendar.color}`);
    lines.push(`X-APPLE-CALENDAR-COLOR:${calendar.color.toUpperCase()}`);
  }

  for (const ev of calendar.events) {
    lines.push('BEGIN:VEVENT');
    lines.push(prop('UID', ev.uid));
    lines.push(`DTSTAMP:${formatUtc(ev.updatedAt)}`);
    lines.push(`LAST-MODIFIED:${formatUtc(ev.updatedAt)}`);
    lines.push(`SEQUENCE:${ev.sequence}`);
    if (ev.allDay) {
      const endDay = new Date(Date.UTC(ev.start.getUTCFullYear(), ev.start.getUTCMonth(), ev.start.getUTCDate() + 1));
      lines.push(`DTSTART;VALUE=DATE:${formatDate(ev.start)}`);
      lines.push(`DTEND;VALUE=DATE:${formatDate(endDay)}`);
      lines.push('TRANSP:TRANSPARENT');
    } else {
      lines.push(`DTSTART:${formatUtc(ev.start)}`);
      lines.push(`DTEND:${formatUtc(ev.end)}`);
    }
    lines.push(prop('SUMMARY', escapeText(ev.summary)));
    if (ev.description) lines.push(prop('DESCRIPTION', escapeText(ev.description)));
    if (ev.location) lines.push(prop('LOCATION', escapeText(ev.location)));
    if (ev.url) lines.push(prop('URL', ev.url));
    if (ev.categories?.length) lines.push(prop('CATEGORIES', ev.categories.map(escapeText).join(',')));
    lines.push(`STATUS:${ev.status}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join(CRLF) + CRLF;
}
