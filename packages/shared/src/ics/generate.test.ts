import { describe, expect, it } from 'vitest';
import { escapeText, foldLine, generateIcs, type IcsEvent } from './generate.ts';

const base: IcsEvent = {
  uid: 'abc@example.test',
  sequence: 2,
  updatedAt: new Date('2026-12-07T10:00:00Z'),
  start: new Date('2026-12-11T19:00:00Z'),
  end: new Date('2026-12-11T21:30:00Z'),
  allDay: false,
  summary: '[CoD] TOR vs PAR · Call of Duty League',
  status: 'CONFIRMED',
};

describe('escapeText', () => {
  it('escapes RFC 5545 special characters', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });
});

describe('foldLine', () => {
  it('keeps short lines untouched', () => {
    expect(foldLine('SUMMARY:short')).toBe('SUMMARY:short');
  });

  it('folds at 75 octets without breaking multi-byte characters', () => {
    const line = `SUMMARY:${'é'.repeat(80)}`;
    const folded = foldLine(line);
    const physical = folded.split('\r\n');
    const enc = new TextEncoder();
    expect(physical.length).toBeGreaterThan(1);
    for (const [i, l] of physical.entries()) {
      expect(enc.encode(l).length).toBeLessThanOrEqual(75);
      if (i > 0) expect(l.startsWith(' ')).toBe(true);
    }
    expect(physical.map((l, i) => (i === 0 ? l : l.slice(1))).join('')).toBe(line);
  });
});

describe('generateIcs', () => {
  it('produces a valid calendar with CRLF endings and stable fields', () => {
    const ics = generateIcs({ name: 'Mon calendrier', refreshIntervalMinutes: 60, events: [base] });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(ics).toContain('UID:abc@example.test');
    expect(ics).toContain('SEQUENCE:2');
    expect(ics).toContain('DTSTART:20261211T190000Z');
    expect(ics).toContain('DTEND:20261211T213000Z');
    expect(ics).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT60M');
    expect(ics).toContain('STATUS:CONFIRMED');
  });

  it('renders time-unknown events as all-day transparent events', () => {
    const ics = generateIcs({
      name: 'x',
      events: [{ ...base, allDay: true, start: new Date('2027-02-06T00:00:00Z') }],
    });
    expect(ics).toContain('DTSTART;VALUE=DATE:20270206');
    expect(ics).toContain('DTEND;VALUE=DATE:20270207');
    expect(ics).toContain('TRANSP:TRANSPARENT');
  });

  it('emits cancelled events so subscribed calendars remove them', () => {
    const ics = generateIcs({ name: 'x', events: [{ ...base, status: 'CANCELLED', sequence: 5 }] });
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).toContain('SEQUENCE:5');
  });

  it('emits the calendar colour hint for Apple when given', () => {
    const body = generateIcs({ name: 'Mon programme · PSG', color: '#d97706', events: [base] });
    expect(body).toContain('\r\nX-APPLE-CALENDAR-COLOR:#D97706\r\n');
    // RFC 7986 COLOR expects a CSS3 colour name, not #RRGGBB: never emitted
    expect(body).not.toMatch(/^COLOR:/m);
  });

  it('leaves the combined feed unchanged without colour (no colour line)', () => {
    const body = generateIcs({ name: 'Mon programme', events: [base] });
    expect(body).not.toContain('X-APPLE-CALENDAR-COLOR');
    expect(body).toContain('UID:abc@example.test\r\n');
    expect(body).toContain('SEQUENCE:2\r\n');
  });
});
