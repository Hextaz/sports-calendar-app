import { CalendarViewConfigSchema, type CalendarViewConfig } from '@sc/shared';
import { z } from 'zod';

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

/** Optional ISO date query param (`from`, `to`...). */
export const DateParamSchema = z
  .string()
  .max(40)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), 'invalid date')
  .transform((v) => new Date(v))
  .optional();

export function appDomain(): string {
  try {
    return new URL(useRuntimeConfig().public.appUrl).host;
  } catch {
    return 'localhost';
  }
}
