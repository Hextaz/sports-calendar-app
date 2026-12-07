import { getDiscipline, type ConnectorResult, type NormalizedEventInput, type SportConnector } from '@sc/shared';
import { z } from 'zod';
import { errorMessage, statusFromTimes, toUtc } from '../util.ts';

/**
 * Formula 1 schedule from OpenF1 (https://openf1.org), no API key needed.
 * Verified 2026-12-07: /v1/sessions?year=2027 already lists the 2027 season
 * (Jolpica/Ergast did not yet), and each session carries `is_cancelled`.
 */
const BASE = 'https://api.openf1.org/v1';

const SessionSchema = z.object({
  session_key: z.number(),
  session_type: z.string(),
  session_name: z.string(),
  date_start: z.string(),
  date_end: z.string().nullable().optional(),
  meeting_key: z.number(),
  circuit_short_name: z.string().nullable().optional(),
  country_name: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  year: z.number(),
  is_cancelled: z.boolean().nullable().optional(),
});

const MeetingSchema = z.object({
  meeting_key: z.number(),
  meeting_name: z.string(),
  meeting_official_name: z.string().nullable().optional(),
  circuit_short_name: z.string().nullable().optional(),
  country_name: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  date_start: z.string(),
  date_end: z.string().nullable().optional(),
  year: z.number(),
  is_cancelled: z.boolean().nullable().optional(),
});

type Session = z.infer<typeof SessionSchema>;
type Meeting = z.infer<typeof MeetingSchema>;

export function sessionTag(s: Pick<Session, 'session_type' | 'session_name'>, meetingName = ''): string {
  const name = s.session_name.toLowerCase();
  if (/testing/i.test(meetingName) || /^day \d/.test(name)) return 'testing';
  if (name === 'sprint qualifying' || name === 'sprint shootout') return 'sprint_qualifying';
  if (name === 'sprint') return 'sprint';
  if (name === 'qualifying') return 'qualifying';
  if (name === 'race') return 'race';
  if (s.session_type === 'Practice') return 'practice';
  return s.session_type.toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

const SERIES = { slug: 'f1', name: 'Formula 1' };

/** Fallbacks when OpenF1 has no date_end: a meeting spans a weekend, a session the discipline's default duration. */
const MEETING_DURATION_MIN = 4 * 24 * 60;
const SESSION_DURATION_MIN = getDiscipline('f1')?.defaultDurationMin ?? 120;

export function normalizeOpenF1(meetings: Meeting[], sessions: Session[], now: Date): NormalizedEventInput[] {
  const byKey = new Map(meetings.map((m) => [m.meeting_key, m]));
  const out: NormalizedEventInput[] = [];

  for (const m of meetings) {
    const start = toUtc(m.date_start);
    if (!start) continue;
    const end = toUtc(m.date_end ?? undefined);
    out.push({
      source: 'openf1',
      externalId: `meeting-${m.meeting_key}`,
      discipline: 'f1',
      series: SERIES,
      competition: { externalId: String(m.year), name: `Formula 1 ${m.year}`, season: String(m.year) },
      kind: 'container',
      title: m.meeting_name,
      status: m.is_cancelled ? 'cancelled' : statusFromTimes(new Date(start), end ? new Date(end) : undefined, now, MEETING_DURATION_MIN),
      startAt: start,
      endAt: end,
      tags: /testing/i.test(m.meeting_name) ? ['testing'] : [],
      venue: [m.circuit_short_name, m.country_name].filter(Boolean).join(', ') || undefined,
      metadata: { officialName: m.meeting_official_name ?? null },
    });
  }

  for (const s of sessions) {
    const start = toUtc(s.date_start);
    if (!start) continue;
    const end = toUtc(s.date_end ?? undefined);
    const meeting = byKey.get(s.meeting_key);
    const meetingName = meeting?.meeting_name ?? s.location ?? 'Grand Prix';
    const cancelled = Boolean(s.is_cancelled || meeting?.is_cancelled);
    out.push({
      source: 'openf1',
      externalId: `session-${s.session_key}`,
      discipline: 'f1',
      series: SERIES,
      competition: { externalId: String(s.year), name: `Formula 1 ${s.year}`, season: String(s.year) },
      parentExternalId: `meeting-${s.meeting_key}`,
      kind: 'session',
      title: `${meetingName} – ${s.session_name}`,
      status: cancelled ? 'cancelled' : statusFromTimes(new Date(start), end ? new Date(end) : undefined, now, SESSION_DURATION_MIN),
      startAt: start,
      endAt: end,
      tags: [sessionTag(s, meetingName)],
      venue: [s.circuit_short_name, s.country_name].filter(Boolean).join(', ') || undefined,
      metadata: { sessionType: s.session_type },
    });
  }
  return out;
}

export const openf1Connector: SportConnector = {
  id: 'openf1',
  disciplines: ['f1'],

  async fetch(_window, ctx): Promise<ConnectorResult> {
    // The whole season is ~130 sessions: the same cheap fetch serves hot and cold.
    const year = ctx.now.getUTCFullYear();
    const years = [year, year + 1];
    const meetings: Meeting[] = [];
    const sessions: Session[] = [];
    const warnings: string[] = [];
    let complete = true;

    for (const y of years) {
      try {
        const [rawM, rawS] = await Promise.all([
          ctx.fetchJson<unknown[]>(`${BASE}/meetings?year=${y}`),
          ctx.fetchJson<unknown[]>(`${BASE}/sessions?year=${y}`),
        ]);
        for (const r of rawM) {
          const p = MeetingSchema.safeParse(r);
          if (p.success) meetings.push(p.data);
          else warnings.push(`openf1 meeting skipped: ${p.error.issues[0]?.message}`);
        }
        for (const r of rawS) {
          const p = SessionSchema.safeParse(r);
          if (p.success) sessions.push(p.data);
          else warnings.push(`openf1 session skipped: ${p.error.issues[0]?.message}`);
        }
      } catch (err) {
        complete = false;
        warnings.push(`openf1 ${y}: ${errorMessage(err)}`);
      }
    }

    if (!meetings.length && !sessions.length && !complete) {
      throw new Error(warnings.join(' | '));
    }

    return {
      events: normalizeOpenF1(meetings, sessions, ctx.now),
      coverage: complete ? [{ discipline: 'f1', from: `${years[0]}-01-01T00:00:00Z`, to: `${years[1]}-12-31T23:59:59Z` }] : [],
      warnings,
    };
  },

  async healthCheck(ctx) {
    const t = Date.now();
    try {
      await ctx.fetchJson(`${BASE}/meetings?year=${ctx.now.getUTCFullYear()}`);
      return { ok: true, latencyMs: Date.now() - t };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - t, error: errorMessage(err) };
    }
  },
};
