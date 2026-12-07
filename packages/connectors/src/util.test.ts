import { describe, expect, it } from 'vitest';
import { statusFromTimes } from './util.ts';

describe('statusFromTimes', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  const at = (iso: string) => new Date(iso);

  it('uses the real end when the source gives one', () => {
    expect(statusFromTimes(at('2026-12-07T11:00:00Z'), at('2026-12-07T13:00:00Z'), now, 60)).toBe('live');
    expect(statusFromTimes(at('2026-12-07T09:00:00Z'), at('2026-12-07T11:00:00Z'), now, 600)).toBe('finished');
  });

  it('falls back to an estimated end, so a started event does not stay live forever', () => {
    expect(statusFromTimes(at('2026-12-07T11:30:00Z'), undefined, now, 60)).toBe('live');
    expect(statusFromTimes(at('2026-12-06T14:00:00Z'), undefined, now, 60)).toBe('finished');
  });

  it('is scheduled before the start', () => {
    expect(statusFromTimes(at('2026-12-08T14:00:00Z'), undefined, now, 60)).toBe('scheduled');
  });
});
