import type { ConnectorContext, ConnectorResult, Coverage, DisciplineSlug, EventStatus, NormalizedEventInput, SportConnector } from '@sc/shared';
import { z } from 'zod';
import { addDays, countryCode, errorMessage, httpUrl, slugify, toUtc } from '../util.ts';

/**
 * Esport fixtures from PandaScore (free "Fixtures" plan: 1 000 req/h).
 * Verified 2026-12-07 with a free key: upcoming/running/past match lists work
 * for lol, valorant, csgo, rl, codmw, dota2, r6siege, ow. Route slugs differ
 * from /videogames slugs (e.g. "codmw" vs "cod-mw").
 */
const BASE = 'https://api.pandascore.co';
const PER_PAGE = 100;

export const PANDASCORE_GAMES: Record<string, DisciplineSlug> = {
  lol: 'lol',
  valorant: 'valorant',
  csgo: 'cs2',
  rl: 'rl',
  codmw: 'cod',
  dota2: 'dota2',
  r6siege: 'r6',
  ow: 'ow',
};

const OpponentSchema = z.object({
  type: z.string(),
  opponent: z.object({
    id: z.number(),
    name: z.string(),
    acronym: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    image_url: z.string().nullable().optional(),
  }),
});

const MatchSchema = z.object({
  id: z.number(),
  name: z.string(),
  begin_at: z.string().nullable(),
  scheduled_at: z.string().nullable().optional(),
  end_at: z.string().nullable().optional(),
  status: z.string(),
  match_type: z.string().nullable().optional(),
  number_of_games: z.number().nullable().optional(),
  opponents: z.array(OpponentSchema),
  results: z.array(z.object({ score: z.number().nullable(), team_id: z.number().nullable().optional(), player_id: z.number().nullable().optional() })).optional(),
  streams_list: z
    .array(z.object({ raw_url: z.string().nullable().optional(), language: z.string().nullable().optional(), official: z.boolean().nullable().optional(), main: z.boolean().nullable().optional() }))
    .optional(),
  league: z.object({ id: z.number(), name: z.string(), slug: z.string() }),
  serie: z.object({ id: z.number(), full_name: z.string().nullable().optional(), name: z.string().nullable().optional(), year: z.number().nullable().optional() }),
  tournament: z.object({ id: z.number(), name: z.string(), tier: z.string().nullable().optional(), has_bracket: z.boolean().nullable().optional() }),
});

export type PandaMatch = z.infer<typeof MatchSchema>;

function mapStatus(m: PandaMatch, opponentsKnown: boolean): EventStatus {
  switch (m.status) {
    case 'running':
      return 'live';
    case 'finished':
      return 'finished';
    case 'canceled':
      return 'cancelled';
    case 'postponed':
      return 'postponed';
    default:
      return opponentsKnown ? 'scheduled' : 'tentative';
  }
}

export function normalizeMatch(m: PandaMatch, discipline: DisciplineSlug): NormalizedEventInput | null {
  const start = toUtc(m.begin_at ?? m.scheduled_at ?? undefined);
  if (!start) return null;

  const scoreOf = (id: number) => {
    const r = m.results?.find((x) => x.team_id === id || x.player_id === id);
    return r?.score != null ? String(r.score) : undefined;
  };
  const showScores = m.status === 'running' || m.status === 'finished';

  const slots: NonNullable<NormalizedEventInput['slots']> = m.opponents.slice(0, 2).map((o, i) => ({
    slot: i + 1,
    participant: {
      externalId: String(o.opponent.id),
      type: o.type === 'Player' ? ('player' as const) : ('team' as const),
      name: o.opponent.name,
      shortName: o.opponent.acronym ?? undefined,
      countryCode: countryCode(o.opponent.location),
      logoUrl: httpUrl(o.opponent.image_url),
    },
    score: showScores ? scoreOf(o.opponent.id) : undefined,
  }));
  for (let i = slots.length; i < 2; i++) slots.push({ slot: i + 1, label: 'TBD' });

  const tags: string[] = [];
  if (m.match_type === 'best_of' && m.number_of_games) tags.push(`bo${m.number_of_games}`);
  const tier = m.tournament.tier?.toLowerCase();
  if (tier && /^[a-z]$/.test(tier)) tags.push(`tier_${tier}`);
  if (/playoff|bracket|final/i.test(`${m.tournament.name} ${m.name}`)) tags.push('playoffs');

  const serieName = m.serie.full_name || m.serie.name || String(m.serie.year ?? '');
  const streams = (m.streams_list ?? [])
    .map((s) => ({ url: httpUrl(s.raw_url), language: s.language ?? undefined, official: s.official ?? undefined, main: s.main ?? undefined }))
    .filter((s): s is { url: string; language: string | undefined; official: boolean | undefined; main: boolean | undefined } => Boolean(s.url));

  return {
    source: 'pandascore',
    externalId: String(m.id),
    discipline,
    series: { slug: slugify(m.league.slug), name: m.league.name },
    competition: {
      externalId: `serie-${m.serie.id}`,
      name: `${m.league.name} ${serieName}`.trim(),
      season: m.serie.year != null ? String(m.serie.year) : undefined,
    },
    kind: 'match',
    title: m.name,
    status: mapStatus(m, m.opponents.length >= 2),
    startAt: start,
    endAt: m.status === 'finished' ? toUtc(m.end_at ?? undefined) : undefined,
    tags,
    slots,
    streams,
    metadata: { tournament: m.tournament.name, tournamentId: m.tournament.id, numberOfGames: m.number_of_games ?? null },
  };
}

async function fetchPages(ctx: ConnectorContext, url: string, maxPages: number): Promise<{ items: unknown[]; truncated: boolean }> {
  const items: unknown[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const sep = url.includes('?') ? '&' : '?';
    const batch = await ctx.fetchJson<unknown[]>(`${url}${sep}per_page=${PER_PAGE}&page=${page}`);
    items.push(...batch);
    if (batch.length < PER_PAGE) return { items, truncated: false };
  }
  return { items, truncated: true };
}

export const pandascoreConnector: SportConnector = {
  id: 'pandascore',
  disciplines: Object.values(PANDASCORE_GAMES),
  requiredEnv: ['PANDASCORE_TOKEN'],

  async fetch(window, ctx): Promise<ConnectorResult> {
    const token = ctx.env.PANDASCORE_TOKEN;
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
    const get = <T>(url: string) => ctx.fetchJson<T>(url, { headers });
    const ctxAuth: ConnectorContext = { ...ctx, fetchJson: get };

    const maxPages = Number(ctx.env.PANDASCORE_MAX_PAGES ?? 10);
    const events: NormalizedEventInput[] = [];
    const coverage: Coverage[] = [];
    const warnings: string[] = [];
    let failures = 0;
    const games = Object.entries(PANDASCORE_GAMES).filter(([, d]) => !ctx.only || ctx.only.includes(d));

    for (const [game, discipline] of games) {
      try {
        const pastFrom = addDays(ctx.now, window === 'hot' ? -1 : -3).toISOString();
        const nowIso = ctx.now.toISOString();
        const [upcoming, running, past] = await Promise.all([
          fetchPages(ctxAuth, `${BASE}/${game}/matches/upcoming`, window === 'hot' ? 2 : maxPages),
          fetchPages(ctxAuth, `${BASE}/${game}/matches/running`, 1),
          fetchPages(ctxAuth, `${BASE}/${game}/matches/past?range[end_at]=${pastFrom},${nowIso}&sort=-end_at`, 1),
        ]);
        let stale = 0;
        for (const raw of [...upcoming.items, ...running.items, ...past.items]) {
          const parsed = MatchSchema.safeParse(raw);
          if (!parsed.success) {
            warnings.push(`pandascore ${game}: match skipped (${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message})`);
            continue;
          }
          const m = parsed.data;
          // Observed: some "upcoming" CS matches were weeks in the past. Do not publish them as future events.
          if (m.status === 'not_started' && m.begin_at && new Date(m.begin_at).getTime() < ctx.now.getTime() - 12 * 3_600_000) {
            stale++;
            continue;
          }
          const ev = normalizeMatch(m, discipline);
          if (ev) events.push(ev);
        }
        if (stale) warnings.push(`pandascore ${game}: ${stale} stale "upcoming" matches ignored`);
        if (!upcoming.truncated) {
          coverage.push({ discipline, from: ctx.now.toISOString(), to: addDays(ctx.now, 365).toISOString() });
        } else {
          warnings.push(`pandascore ${game}: upcoming truncated at ${maxPages} pages (no removal detection)`);
        }
      } catch (err) {
        failures++;
        warnings.push(`pandascore ${game}: ${errorMessage(err)}`);
      }
    }
    if (games.length && failures === games.length) throw new Error(warnings.join(' | '));
    return { events, coverage, warnings };
  },

  async healthCheck(ctx) {
    const t = Date.now();
    try {
      await ctx.fetchJson(`${BASE}/videogames`, { headers: { Authorization: `Bearer ${ctx.env.PANDASCORE_TOKEN ?? ''}` } });
      return { ok: true, latencyMs: Date.now() - t };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - t, error: errorMessage(err) };
    }
  },
};
