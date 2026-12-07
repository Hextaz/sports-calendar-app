import type { ConnectorResult, Coverage, EventStatus, NormalizedEventInput, SportConnector } from '@sc/shared';
import { z } from 'zod';
import { addDays, errorMessage, httpUrl, toUtc } from '../util.ts';

/**
 * Football from football-data.org (free plan: 10 req/min, key in X-Auth-Token).
 * Verified 2026-12-07: TIER_ONE = BSA, ELC, PL, CL, EC, FL1, BL1, SA, DED, PPL, CLI, PD, WC.
 *
 * Important quirk: status "SCHEDULED" means the kick-off time is NOT fixed yet
 * and utcDate carries a 00:00Z placeholder (140/189 Ligue 1 matches on that
 * date). "TIMED" means the time is confirmed. We map SCHEDULED to timeTbd.
 */
const BASE = 'https://api.football-data.org/v4';
export const DEFAULT_COMPETITIONS = ['CL', 'PL', 'FL1', 'PD', 'SA', 'BL1', 'DED', 'PPL', 'ELC', 'BSA', 'CLI', 'EC', 'WC'];

const TeamSchema = z.object({
  id: z.number().nullable(),
  name: z.string().nullable(),
  shortName: z.string().nullable().optional(),
  tla: z.string().nullable().optional(),
  crest: z.string().nullable().optional(),
});

const MatchSchema = z.object({
  id: z.number(),
  utcDate: z.string(),
  status: z.string(),
  matchday: z.number().nullable().optional(),
  stage: z.string().nullable().optional(),
  group: z.string().nullable().optional(),
  competition: z.object({ id: z.number(), name: z.string(), code: z.string(), type: z.string().nullable().optional() }),
  season: z.object({ id: z.number(), startDate: z.string(), endDate: z.string() }),
  homeTeam: TeamSchema,
  awayTeam: TeamSchema,
  score: z
    .object({ fullTime: z.object({ home: z.number().nullable(), away: z.number().nullable() }).optional() })
    .optional(),
});

const MatchesResponseSchema = z.object({ matches: z.array(z.unknown()) });

type FdMatch = z.infer<typeof MatchSchema>;

const STATUS: Record<string, EventStatus> = {
  SCHEDULED: 'scheduled',
  TIMED: 'scheduled',
  IN_PLAY: 'live',
  PAUSED: 'live',
  EXTRA_TIME: 'live',
  PENALTY_SHOOTOUT: 'live',
  FINISHED: 'finished',
  AWARDED: 'finished',
  POSTPONED: 'postponed',
  SUSPENDED: 'postponed',
  CANCELLED: 'cancelled',
};

const KNOCKOUT = /^(LAST_|ROUND_|PLAYOFF|PLAYOFFS|QUARTER|SEMI|THIRD_PLACE|PRELIMINARY|QUALIFICATION)/;

export function stageTags(m: Pick<FdMatch, 'stage' | 'competition'>): string[] {
  const tags: string[] = [];
  const type = m.competition.type?.toUpperCase();
  if (type === 'LEAGUE') tags.push('league');
  if (type === 'CUP') tags.push('cup');
  const stage = m.stage?.toUpperCase() ?? '';
  if (stage === 'LEAGUE_STAGE') tags.push('league_stage');
  else if (stage === 'GROUP_STAGE') tags.push('group_stage');
  else if (stage === 'FINAL') tags.push('knockout', 'final');
  else if (KNOCKOUT.test(stage)) tags.push('knockout');
  return tags;
}

function seasonLabel(season: FdMatch['season']): string {
  const a = season.startDate.slice(0, 4);
  const b = season.endDate.slice(0, 4);
  return a === b ? a : `${a}/${b}`;
}

function teamName(t: FdMatch['homeTeam']): string | undefined {
  return t.shortName || t.name || undefined;
}

export function normalizeFootballMatch(m: FdMatch): NormalizedEventInput | null {
  const start = toUtc(m.utcDate);
  if (!start) return null;
  const status = STATUS[m.status] ?? 'scheduled';
  const showScore = status === 'live' || status === 'finished';
  const ft = m.score?.fullTime;

  const slot = (n: 1 | 2, t: FdMatch['homeTeam'], score: number | null | undefined) =>
    t.id != null && t.name
      ? {
          slot: n,
          participant: {
            externalId: String(t.id),
            type: 'team' as const,
            name: t.name,
            shortName: t.shortName ?? t.tla ?? undefined,
            logoUrl: httpUrl(t.crest),
          },
          score: showScore && score != null ? String(score) : undefined,
        }
      : { slot: n, label: 'TBD' };

  const home = teamName(m.homeTeam) ?? 'TBD';
  const away = teamName(m.awayTeam) ?? 'TBD';
  const season = seasonLabel(m.season);
  const unknownTeams = m.homeTeam.id == null || m.awayTeam.id == null;

  return {
    source: 'football-data',
    externalId: String(m.id),
    discipline: 'football',
    series: { slug: footballSeriesSlug(m.competition.code), name: m.competition.name },
    competition: { externalId: `${m.competition.code}-${m.season.id}`, name: `${m.competition.name} ${season}`, season },
    kind: 'match',
    title: `${home} vs ${away}`,
    status: status === 'scheduled' && unknownTeams ? 'tentative' : status,
    startAt: start,
    timeTbd: m.status === 'SCHEDULED',
    tags: stageTags(m),
    slots: [slot(1, m.homeTeam, ft?.home), slot(2, m.awayTeam, ft?.away)],
    metadata: { matchday: m.matchday ?? null, stage: m.stage ?? null, group: m.group ?? null },
  };
}

export function footballSeriesSlug(code: string): string {
  return `football-${code.toLowerCase()}`;
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export const footballDataConnector: SportConnector = {
  id: 'football-data',
  disciplines: ['football'],
  requiredEnv: ['FOOTBALL_DATA_TOKEN'],

  async fetch(window, ctx): Promise<ConnectorResult> {
    const headers = { 'X-Auth-Token': ctx.env.FOOTBALL_DATA_TOKEN ?? '' };
    const wanted = (ctx.env.FOOTBALL_DATA_COMPETITIONS?.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)) ?? DEFAULT_COMPETITIONS;
    const wantedSet = new Set(wanted);
    // Only the wanted competitions are fetched: removal must not touch the others.
    const seriesSlugs = wanted.map(footballSeriesSlug);
    const events: NormalizedEventInput[] = [];
    const coverage: Coverage[] = [];
    const warnings: string[] = [];

    const ingest = (raw: unknown[]) => {
      for (const r of raw) {
        const p = MatchSchema.safeParse(r);
        if (!p.success) {
          warnings.push(`football-data: match skipped (${p.error.issues[0]?.path.join('.')} ${p.error.issues[0]?.message})`);
          continue;
        }
        if (!wantedSet.has(p.data.competition.code)) continue;
        const ev = normalizeFootballMatch(p.data);
        if (ev) events.push(ev);
      }
    };

    if (window === 'hot') {
      // One request covers every competition of the plan.
      const from = addDays(ctx.now, -1);
      const to = addDays(ctx.now, 3);
      const res = MatchesResponseSchema.parse(await ctx.fetchJson(`${BASE}/matches?dateFrom=${ymd(from)}&dateTo=${ymd(to)}`, { headers }));
      ingest(res.matches);
      coverage.push({ discipline: 'football', from: `${ymd(from)}T00:00:00Z`, to: `${ymd(to)}T00:00:00Z`, seriesSlugs });
      return { events, coverage, warnings };
    }

    // Cold: whole current season, one request per competition (throttled by the HTTP client).
    let failures = 0;
    for (const code of wanted) {
      try {
        const res = MatchesResponseSchema.parse(await ctx.fetchJson(`${BASE}/competitions/${code}/matches`, { headers }));
        ingest(res.matches);
      } catch (err) {
        failures++;
        warnings.push(`football-data ${code}: ${errorMessage(err)}`);
      }
    }
    if (failures === wanted.length) throw new Error(warnings.join(' | '));
    if (failures === 0) {
      coverage.push({ discipline: 'football', from: ctx.now.toISOString(), to: addDays(ctx.now, 400).toISOString(), seriesSlugs });
    }
    return { events, coverage, warnings };
  },

  async healthCheck(ctx) {
    const t = Date.now();
    try {
      await ctx.fetchJson(`${BASE}/competitions/CL`, { headers: { 'X-Auth-Token': ctx.env.FOOTBALL_DATA_TOKEN ?? '' } });
      return { ok: true, latencyMs: Date.now() - t };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - t, error: errorMessage(err) };
    }
  },
};
