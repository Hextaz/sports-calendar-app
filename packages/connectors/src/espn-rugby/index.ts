import type { ConnectorResult, Coverage, EventStatus, NormalizedEventInput, SportConnector } from '@sc/shared';
import { z } from 'zod';
import { addDays, errorMessage, httpUrl, toUtc } from '../util.ts';

/**
 * Rugby union from ESPN's public site API.
 *
 * Caveats (verified 2026-12-07): undocumented and unversioned, so it may change
 * without notice. `dates=YYYYMM` (one month) works, while ranges like
 * `dates=20261201-20261231` answer 400. Competitions expose `timeValid`
 * (false = kick-off time not fixed yet).
 */
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/rugby';

export interface RugbyLeague {
  id: string;
  slug: string;
  name: string;
  type: 'league' | 'cup';
}

/** League ids resolved via sports.core.api.espn.com/v2/sports/rugby/leagues/{id}. */
export const RUGBY_LEAGUES: RugbyLeague[] = [
  { id: '270559', slug: 'rugby-top14', name: 'Top 14', type: 'league' },
  { id: '271937', slug: 'rugby-champions-cup', name: 'Champions Cup', type: 'cup' },
  { id: '272073', slug: 'rugby-challenge-cup', name: 'Challenge Cup', type: 'cup' },
  { id: '180659', slug: 'rugby-six-nations', name: 'Six Nations', type: 'cup' },
  { id: '17567', slug: 'rugby-nations-championship', name: 'Nations Championship', type: 'cup' },
  { id: '244293', slug: 'rugby-championship', name: 'The Rugby Championship', type: 'cup' },
  { id: '164205', slug: 'rugby-world-cup', name: 'Rugby World Cup', type: 'cup' },
  { id: '289234', slug: 'rugby-test-matches', name: 'Test matches internationaux', type: 'cup' },
  { id: '267979', slug: 'rugby-premiership', name: 'Premiership (Angleterre)', type: 'league' },
  { id: '270557', slug: 'rugby-urc', name: 'United Rugby Championship', type: 'league' },
];

const CompetitorSchema = z.object({
  homeAway: z.string().optional(),
  score: z.string().nullable().optional(),
  team: z.object({
    id: z.string(),
    displayName: z.string(),
    abbreviation: z.string().nullable().optional(),
    logo: z.string().nullable().optional(),
  }),
});

const EventSchema = z.object({
  id: z.string(),
  date: z.string(),
  name: z.string(),
  status: z.object({ type: z.object({ name: z.string(), state: z.string().optional() }) }),
  season: z.object({ year: z.number() }).optional(),
  competitions: z
    .array(
      z.object({
        timeValid: z.boolean().optional(),
        venue: z.object({ fullName: z.string().optional() }).optional(),
        competitors: z.array(CompetitorSchema),
      }),
    )
    .min(1),
});

const ScoreboardSchema = z.object({
  leagues: z.array(z.object({ season: z.object({ year: z.number() }).optional() })).optional(),
  events: z.array(z.unknown()).default([]),
});

type EspnEvent = z.infer<typeof EventSchema>;

function mapStatus(e: EspnEvent): EventStatus {
  const name = e.status.type.name;
  if (name.includes('POSTPONED') || name.includes('DELAYED')) return 'postponed';
  if (name.includes('CANCEL') || name.includes('ABANDONED')) return 'cancelled';
  const state = e.status.type.state;
  if (state === 'in') return 'live';
  if (state === 'post' || name.includes('FINAL') || name.includes('FULL_TIME')) return 'finished';
  return 'scheduled';
}

export function normalizeRugbyEvent(e: EspnEvent, league: RugbyLeague, seasonYear?: number): NormalizedEventInput | null {
  const start = toUtc(e.date);
  if (!start) return null;
  const comp = e.competitions[0]!;
  const status = mapStatus(e);
  const showScore = status === 'live' || status === 'finished';
  const ordered = [...comp.competitors].sort((a, b) => (a.homeAway === 'home' ? -1 : b.homeAway === 'home' ? 1 : 0));
  const year = e.season?.year ?? seasonYear;

  return {
    source: 'espn-rugby',
    externalId: e.id,
    discipline: 'rugby',
    series: { slug: league.slug, name: league.name },
    competition: { externalId: `${league.id}-${year ?? 'unknown'}`, name: `${league.name}${year ? ` ${year}` : ''}`, season: year ? String(year) : undefined },
    kind: 'match',
    title: ordered.map((c) => c.team.displayName).join(' vs ') || e.name,
    status,
    startAt: start,
    timeTbd: comp.timeValid === false,
    tags: [league.type],
    slots: ordered.slice(0, 2).map((c, i) => ({
      slot: i + 1,
      participant: {
        externalId: c.team.id,
        type: 'team' as const,
        name: c.team.displayName,
        // ESPN rugby abbreviations are cryptic (STA = Stade Toulousain, SEC = ?): show full names.
        logoUrl: httpUrl(c.team.logo),
      },
      score: showScore && c.score != null && c.score !== '' ? c.score : undefined,
    })),
    venue: comp.venue?.fullName,
    metadata: { espnLeagueId: league.id },
  };
}

function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthStart(d: Date, offset = 0): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
}

export function leaguesFromEnv(value: string | undefined): RugbyLeague[] {
  if (!value) return RUGBY_LEAGUES;
  const ids = new Set(value.split(',').map((s) => s.trim()));
  return RUGBY_LEAGUES.filter((l) => ids.has(l.id) || ids.has(l.slug));
}

export const espnRugbyConnector: SportConnector = {
  id: 'espn-rugby',
  disciplines: ['rugby'],

  async fetch(window, ctx): Promise<ConnectorResult> {
    const leagues = leaguesFromEnv(ctx.env.ESPN_RUGBY_LEAGUES);
    const monthsAhead = window === 'hot' ? (addDays(ctx.now, 3).getUTCMonth() !== ctx.now.getUTCMonth() ? 1 : 0) : Number(ctx.env.ESPN_RUGBY_MONTHS ?? 7);
    const months = Array.from({ length: monthsAhead + 1 }, (_, i) => monthStart(ctx.now, i));

    const events: NormalizedEventInput[] = [];
    const warnings: string[] = [];
    let failures = 0;
    let calls = 0;

    for (const league of leagues) {
      for (const month of months) {
        calls++;
        try {
          const raw = ScoreboardSchema.parse(await ctx.fetchJson(`${BASE}/${league.id}/scoreboard?dates=${monthKey(month)}`));
          const seasonYear = raw.leagues?.[0]?.season?.year;
          for (const item of raw.events) {
            const p = EventSchema.safeParse(item);
            if (!p.success) {
              warnings.push(`espn-rugby ${league.slug}: event skipped (${p.error.issues[0]?.path.join('.')} ${p.error.issues[0]?.message})`);
              continue;
            }
            const ev = normalizeRugbyEvent(p.data, league, seasonYear);
            if (ev) events.push(ev);
          }
        } catch (err) {
          failures++;
          warnings.push(`espn-rugby ${league.slug} ${monthKey(month)}: ${errorMessage(err)}`);
        }
      }
    }
    if (calls && failures === calls) throw new Error(warnings.slice(0, 5).join(' | '));

    const coverage: Coverage[] =
      failures === 0 && months.length
        ? [
            {
              discipline: 'rugby',
              from: months[0]!.toISOString(),
              to: new Date(monthStart(months[months.length - 1]!, 1).getTime() - 1000).toISOString(),
              // Only the configured leagues were fetched.
              seriesSlugs: leagues.map((l) => l.slug),
            },
          ]
        : [];
    return { events, coverage, warnings };
  },

  async healthCheck(ctx) {
    const t = Date.now();
    try {
      await ctx.fetchJson(`${BASE}/270559/scoreboard`);
      return { ok: true, latencyMs: Date.now() - t };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - t, error: errorMessage(err) };
    }
  },
};
