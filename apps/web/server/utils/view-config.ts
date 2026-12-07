import { CalendarViewConfigSchema, type CalendarViewConfig } from '@sc/shared';

/** Decode the `c` query param: base64url-encoded JSON CalendarViewConfig. */
export function decodeConfigParam(value: unknown): CalendarViewConfig {
  if (typeof value !== 'string' || !value || value.length > 8000) {
    throw createError({ statusCode: 400, statusMessage: 'missing or too long "c" parameter' });
  }
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'invalid "c" parameter' });
  }
  const parsed = CalendarViewConfigSchema.safeParse(json);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'invalid calendar config', data: parsed.error.issues.slice(0, 5) });
  }
  return parsed.data;
}

export function parseDateParam(value: unknown, fallback: Date): Date {
  if (typeof value !== 'string' || !value) return fallback;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

export function appDomain(): string {
  try {
    return new URL(useRuntimeConfig().public.appUrl).host;
  } catch {
    return 'localhost';
  }
}
