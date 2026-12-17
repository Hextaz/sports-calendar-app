import { describe, expect, it } from 'vitest';
import type { FilterRule } from './contracts/filters.ts';
import { combinedSummaryPrefix, feedIcsEvents, parseCalendarClient, singleEventCalendar, subscribeAction, overlapCount, parseRuleFeedFile, resolveRuleFeed, ruleFeedEvents, ruleFeedFile, ruleFeedName } from './feeds.ts';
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

describe('resolveRuleFeed', () => {
  const names = { disciplines: { football: 'Football' } };
  const rules = [rule('psg', { label: 'PSG', color: '#123456' }), rule('foot'), rule('psg', { label: 'Doublon' })];

  it('resolves a rule of the programme with its name and colour', () => {
    expect(resolveRuleFeed('Mon programme', { rules }, 'psg', names)).toEqual({
      kind: 'rule',
      ruleId: 'psg',
      name: 'Mon programme · PSG',
      color: '#123456',
    });
    // no stored colour: the palette colour of its position, as in the app
    expect(resolveRuleFeed('Mon programme', { rules }, 'foot', names)).toEqual({ kind: 'rule', ruleId: 'foot', name: 'Mon programme · Football', color: '#7C3AED' });
  });

  it('FLT-13: a duplicated id resolves to the first rule of that id', () => {
    expect(resolveRuleFeed('Mon programme', { rules }, 'psg', names)).toMatchObject({ name: 'Mon programme · PSG' });
  });

  it('ICS-07: a rule missing from the programme is an empty feed named as removed, not an error', () => {
    expect(resolveRuleFeed('Mon programme', { rules }, 'deleted-rule', names)).toEqual({ kind: 'removed', name: 'Mon programme · règle supprimée' });
  });
});

describe('combinedSummaryPrefix (#14)', () => {
  const names = { disciplines: { football: 'Football' } };
  const config = {
    prefixSummary: true,
    rules: [rule('psg', { label: 'PSG' }), rule('cl', { label: 'Ligue des champions' }), rule('foot')],
  };

  it('is the label of the first matching rule, else its generated name', () => {
    expect(combinedSummaryPrefix(ev('a', ['psg']), config, names)).toBe('PSG');
    expect(combinedSummaryPrefix(ev('b', ['foot']), config, names)).toBe('Football');
  });

  it('ICS-13: an event in two rules gets the prefix of the first one; none without a known rule', () => {
    expect(combinedSummaryPrefix(ev('a', ['cl', 'psg']), config, names)).toBe('Ligue des champions');
    expect(combinedSummaryPrefix(ev('a', []), config, names)).toBeUndefined();
    expect(combinedSummaryPrefix(ev('a', ['deleted-rule']), config, names)).toBeUndefined();
  });

  it('a label of blanks only falls back to the generated name, as describeRule without a label', () => {
    expect(combinedSummaryPrefix(ev('a', ['x']), { prefixSummary: true, rules: [rule('x', { label: ' \n ' })] }, names)).toBe('Football');
  });

  it('ICS-12: no prefix unless the view opted in', () => {
    expect(combinedSummaryPrefix(ev('a', ['psg']), { rules: config.rules }, names)).toBeUndefined();
    expect(combinedSummaryPrefix(ev('a', ['psg']), { ...config, prefixSummary: false }, names)).toBeUndefined();
  });

  it('ICS-11: a long or special label is collapsed, truncated to 20 characters and cannot inject a property', () => {
    const tricky = { prefixSummary: true, rules: [rule('x', { label: 'Mes équipes;\r\nSUMMARY:pwned, et plus encore' })] };
    const prefix = combinedSummaryPrefix(ev('a', ['x']), tricky, names);
    expect(prefix).toBe('Mes équipes; SUMMAR…');
    expect([...prefix!].length).toBe(20);
    const body = generateIcs({ name: 'Mon programme', events: [toIcsEvent(ev('a', ['x']), 'example.test', { summaryPrefix: prefix })] });
    const lines = body.split('\r\n');
    expect(lines.filter((l) => l.startsWith('SUMMARY:'))).toEqual(['SUMMARY:[Mes équipes\\; SUMMAR…] PSG – Bayern']);
    expect(combinedSummaryPrefix(ev('a', ['x']), { prefixSummary: true, rules: [rule('x', { label: 'Exactement vingt car' })] }, names)).toBe('Exactement vingt car');
  });

  it('ICS-11: truncation never splits a grapheme (flag, emoji sequence)', () => {
    const flags = { prefixSummary: true, rules: [rule('x', { label: 'Équipe de France! 🇫🇷 et encore' })] };
    expect(combinedSummaryPrefix(ev('a', ['x']), flags, names)).toBe('Équipe de France! 🇫🇷…');
    const family = { prefixSummary: true, rules: [rule('x', { label: 'Mes équipes 👨‍👩‍👧‍👦 de foot' })] };
    expect(combinedSummaryPrefix(ev('a', ['x']), family, names)).toBe('Mes équipes 👨‍👩‍👧‍👦 de fo…');
  });
});

describe('feedIcsEvents (#14)', () => {
  const names = { disciplines: { football: 'Football' } };
  const config = { prefixSummary: true, rules: [rule('psg', { label: 'PSG' }), rule('cl', { label: 'Ligue des champions' })] };
  const events = [ev('a', ['psg']), ev('b', ['cl', 'psg'])];

  it('ICS-13: the combined feed prefixes each title with its first rule', () => {
    expect(feedIcsEvents(events, 'example.test', { kind: 'combined', config }, names).map((e) => e.summary)).toEqual([
      '[PSG] PSG – Bayern',
      '[Ligue des champions] PSG – Bayern',
    ]);
  });

  it('ICS-13: a rule feed is never prefixed, even when the programme opted in', () => {
    expect(feedIcsEvents(events, 'example.test', { kind: 'rule' }, names).map((e) => e.summary)).toEqual(['[Foot] PSG – Bayern', '[Foot] PSG – Bayern']);
  });

  it('ICS-12: the combined feed of a programme that did not opt in keeps its titles', () => {
    const legacy = feedIcsEvents(events, 'example.test', { kind: 'combined', config: { rules: config.rules } }, names);
    expect(legacy).toEqual(events.map((e) => toIcsEvent(e, 'example.test')));
  });
});

describe('singleEventCalendar (#33, ICS-14)', () => {
  it('ICS-14: one VEVENT with the UID of the feeds, so the calendar merges instead of duplicating', () => {
    const e = ev('11111111-1111-4111-8111-111111111111', ['a']);
    const cal = singleEventCalendar(e, 'cal.example', 'Sports Calendar');
    expect(cal.events).toEqual([toIcsEvent(e, 'cal.example')]);
    expect(cal.events[0]!.uid).toBe(feedIcsEvents([e], 'cal.example', { kind: 'rule' }, { disciplines: {} })[0]!.uid);
    expect(cal.refreshIntervalMinutes).toBeUndefined(); // an import, not a subscription
    const ics = generateIcs(cal);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('UID:11111111-1111-4111-8111-111111111111@cal.example');
  });

  it('ICS-14: a cancelled event stays CANCELLED, so an already added copy is removed', () => {
    const e = { ...ev('22222222-2222-4222-8222-222222222222', []), status: 'cancelled' as const };
    expect(generateIcs(singleEventCalendar(e, 'cal.example', 'Sports Calendar'))).toContain('STATUS:CANCELLED');
  });
});

describe('subscribeAction (#31)', () => {
  const links = { ics: 'https://x/ics/a.ics', webcal: 'webcal://x/ics/a.ics', google: 'https://g/?cid=a', outlook: 'https://o/?url=a' };

  it('one button per feed, named after the chosen calendar app', () => {
    expect(subscribeAction('google', links)).toEqual({ kind: 'open', href: links.google, label: 'Ajouter à Google Agenda' });
    expect(subscribeAction('apple', links)).toEqual({ kind: 'open', href: links.webcal, label: 'Ajouter à Apple Calendrier' });
    expect(subscribeAction('outlook', links)).toEqual({ kind: 'open', href: links.outlook, label: 'Ajouter à Outlook' });
  });

  it('« Autre » copies the .ics link', () => {
    expect(subscribeAction('other', links)).toEqual({ kind: 'copy', value: links.ics, label: 'Copier le lien' });
  });

  it('a stored choice is only trusted if it is a known calendar app', () => {
    expect(parseCalendarClient('apple')).toBe('apple');
    expect(parseCalendarClient('icloud')).toBeNull();
    expect(parseCalendarClient(null)).toBeNull();
  });
});
