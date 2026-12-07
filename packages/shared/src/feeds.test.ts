import { describe, expect, it } from 'vitest';
import type { FilterRule } from './contracts/filters.ts';
import { overlapCount, parseRuleFeedFile, ruleFeedEvents, ruleFeedFile, ruleFeedName } from './feeds.ts';
import { generateIcs } from './ics/generate.ts';
import { toIcsEvent, type EventView } from './present.ts';

function ev(id: string, matchedRuleIds: string[]): EventView {
  return {
    id,
    discipline: 'football',
    series: { slug: 'football-cl', name: 'Ligue des champions' },
    competition: { ref: 'football-data:CL', name: 'UEFA Champions League', season: '2026' },
    kind: 'match',
    title: 'PSG – Bayern',
    status: 'scheduled',
    startAt: '2026-12-09T20:00:00Z',
    endAt: null,
    timeTbd: false,
    tags: [],
    matchedRuleIds,
    slots: [],
    streams: [],
    url: null,
    venue: null,
    icsSequence: 0,
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

const rule = (id: string, extra: Partial<FilterRule> = {}): FilterRule => ({ id, disciplines: ['football'], includeTbd: true, ...extra });

describe('ruleFeedEvents', () => {
  const events = [ev('a', ['psg']), ev('b', ['psg', 'cl']), ev('c', ['cl']), ev('d', ['top14'])];

  it('keeps only the events whose first matching rule is the requested one', () => {
    expect(ruleFeedEvents(events, 'psg').map((e) => e.id)).toEqual(['a', 'b']);
    expect(ruleFeedEvents(events, 'cl').map((e) => e.id)).toEqual(['c']);
  });

  it('ICS-08: an event in two rules appears in one feed only, and moves (same UID) when the order changes', () => {
    const feeds = ['psg', 'cl', 'top14'].map((id) => ruleFeedEvents(events, id).map((e) => e.id));
    expect(feeds.flat().sort()).toEqual(['a', 'b', 'c', 'd']);

    // rules reordered: findEvents returns matchedRuleIds in the new rule order (FLT-10)
    const reordered = [ev('b', ['cl', 'psg'])];
    expect(ruleFeedEvents(reordered, 'psg')).toEqual([]);
    const moved = ruleFeedEvents(reordered, 'cl');
    expect(moved.map((e) => toIcsEvent(e, 'example.test').uid)).toEqual([toIcsEvent(events[1]!, 'example.test').uid]);
  });

  it('ICS-07: a rule missing from the programme gets no event, and the feed stays a valid empty calendar', () => {
    const none = ruleFeedEvents(events, 'deleted-rule');
    expect(none).toEqual([]);
    const body = generateIcs({ name: 'Mon programme · PSG', events: none.map((e) => toIcsEvent(e, 'example.test')) });
    expect(body.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(body.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(body).not.toContain('BEGIN:VEVENT');
  });
});

describe('overlapCount', () => {
  it('counts events matching several distinct rules', () => {
    expect(overlapCount([ev('a', ['psg']), ev('b', ['psg', 'cl']), ev('c', ['cl', 'psg', 'top14'])])).toBe(2);
  });

  it('FLT-13: the same id twice is not an overlap', () => {
    expect(overlapCount([ev('a', ['psg', 'psg'])])).toBe(0);
  });
});

describe('ruleFeedFile / parseRuleFeedFile', () => {
  it('ICS-09: special characters round-trip through the URL and compare exactly', () => {
    for (const id of ['abc123', 'a/b', 'règle PSG', 'x.ics', '%41', '?#&']) {
      const file = ruleFeedFile(id);
      expect(file.endsWith('.ics')).toBe(true);
      expect(file.slice(0, -4)).not.toMatch(/[/?#\s]/);
      expect(parseRuleFeedFile(file)).toBe(id);
    }
  });

  it('ICS-09: rejects a missing extension, an empty, too long or malformed id', () => {
    expect(parseRuleFeedFile('abc')).toBeNull();
    expect(parseRuleFeedFile('.ics')).toBeNull();
    expect(parseRuleFeedFile(`${'a'.repeat(65)}.ics`)).toBeNull();
    expect(parseRuleFeedFile('%E0%A4%A.ics')).toBeNull();
    expect(parseRuleFeedFile(`${'a'.repeat(64)}.ics`)).toBe('a'.repeat(64));
  });
});

describe('ruleFeedName', () => {
  const names = { disciplines: { football: 'Football' } };

  it('joins the programme name and the rule label', () => {
    expect(ruleFeedName('Mon programme', rule('psg', { label: 'PSG' }), names)).toBe('Mon programme · PSG');
  });

  it('describes a rule without label', () => {
    expect(ruleFeedName('Mon programme', rule('foot'), names)).toBe('Mon programme · Football');
  });
});
