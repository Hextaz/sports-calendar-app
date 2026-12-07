import type { EventStatus } from '@sc/shared';

/** Normalise any parseable date to "YYYY-MM-DDTHH:mm:ssZ". Returns undefined if unparseable. */
export function toUtc(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function countryCode(value: string | null | undefined): string | undefined {
  return value && /^[A-Za-z]{2}$/.test(value) ? value.toUpperCase() : undefined;
}

export function httpUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Status from a time window when the source gives no explicit status.
 * Without an end time, the event is assumed to last `fallbackDurationMin`
 * minutes: otherwise anything that started would stay "live" forever.
 */
export function statusFromTimes(start: Date, end: Date | undefined, now: Date, fallbackDurationMin: number): EventStatus {
  const effectiveEnd = end ?? new Date(start.getTime() + fallbackDurationMin * 60_000);
  if (effectiveEnd <= now) return 'finished';
  if (start <= now) return 'live';
  return 'scheduled';
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
