import { getDiscipline, type ConnectorResult, type Coverage, type NormalizedEventInput, type SportConnector } from '@sc/shared';
import { z } from 'zod';
import { errorMessage, statusFromTimes, toUtc } from '../util.ts';

/**
 * Biathlon from the IBU datacenter JSON API (biathlonresults.com).
 *
 * STATUS — NOT VERIFIED END-TO-END. On 2026-12-07, from a cloud IP, only
 * /Seasons answered (200); /Events, /Competitions and /Cups answered 401.
 * The open-source "biathlon" PyPI client calls the same URLs without any
 * credential, so this is most likely IP-based blocking. Field names and codes
 * below come from that client (constants.py, api.py). The connector is
 * therefore disabled unless IBU_ENABLED=true; enable it after checking from
 * the homelab that /Events answers, and replace the reconstructed fixture with
 * a captured one.
 */
const BASE = 'https://biathlonresults.com/modules/sportapi/api';

const SeasonSchema = z.object({
  SeasonId: z.string(),
  Description: z.string().optional(),
  IsCurrent: z.boolean().optional(),
  IsCurrentScheduled: z.boolean().optional(),
});

const EventSchema = z.object({
  EventId: z.string(),
  ShortDescription: z.string().nullable().optional(),
  Description: z.string().nullable().optional(),
  Organizer: z.string().nullable().optional(),
  Nat: z.string().nullable().optional(),
  StartDate: z.string(),
  EndDate: z.string().nullable().optional(),
  Level: z.number().nullable().optional(),
});

const RaceSchema = z.object({
  RaceId: z.string(),
  StartTime: z.string(),
  DisciplineId: z.string().nullable().optional(),
  catId: z.string().nullable().optional(),
  CatId: z.string().nullable().optional(),
  ShortDescription: z.string().nullable().optional(),
  Description: z.string().nullable().optional(),
  StatusText: z.string().nullable().optional(),
});

type IbuEvent = z.infer<typeof EventSchema>;
type IbuRace = z.infer<typeof RaceSchema>;

export const DISCIPLINE_TAGS: Record<string, string> = {
  SP: 'sprint',
  PU: 'pursuit',
  IN: 'individual',
  SI: 'short_individual',
  MS: 'mass_start',
  RL: 'relay',
  MR: 'mixed_relay',
  SR: 'single_mixed_relay',
  TM: 'relay',
};

const DISCIPLINE_NAMES: Record<string, string> = {
  SP: 'Sprint',
  PU: 'Poursuite',
  IN: 'Individuel',
  SI: 'Individuel court',
  MS: 'Mass start',
  RL: 'Relais',
  MR: 'Relais mixte',
  SR: 'Relais mixte simple',
  TM: 'Équipe',
};

const CATEGORY: Record<string, { tag: string; label: string }> = {
  SW: { tag: 'women', label: 'Femmes' },
  SM: { tag: 'men', label: 'Hommes' },
  MX: { tag: 'mixed', label: 'Mixte' },
};

function seriesFor(ev: IbuEvent): { slug: string; name: string } {
  const text = `${ev.Description ?? ''} ${ev.ShortDescription ?? ''}`;
  if (/olympic/i.test(text)) return { slug: 'biathlon-olympics', name: 'Jeux Olympiques – Biathlon' };
  if (/world championships?/i.test(text)) return { slug: 'biathlon-world-championships', name: 'Championnats du monde de biathlon' };
  return { slug: 'biathlon-world-cup', name: 'Coupe du monde de biathlon' };
}

export function normalizeRace(race: IbuRace, ev: IbuEvent, seasonId: string, now: Date): NormalizedEventInput | null {
  const start = toUtc(race.StartTime);
  if (!start) return null;
  const code = (race.DisciplineId ?? '').toUpperCase();
  const cat = CATEGORY[(race.catId ?? race.CatId ?? '').toUpperCase()];
  const tags = [DISCIPLINE_TAGS[code], cat?.tag].filter((t): t is string => Boolean(t));
  if (code === 'MR' || code === 'SR') tags.push('mixed');
  const place = ev.ShortDescription || ev.Organizer || ev.Description || ev.EventId;
  const label = [DISCIPLINE_NAMES[code] ?? race.ShortDescription ?? race.Description ?? 'Course', cat && code !== 'MR' && code !== 'SR' ? cat.label : null]
    .filter(Boolean)
    .join(' ');
  const cancelled = /cancel/i.test(race.StatusText ?? '');
  const series = seriesFor(ev);

  return {
    source: 'ibu',
    externalId: race.RaceId,
    discipline: 'biathlon',
    series,
    competition: { externalId: `${series.slug}-${seasonId}`, name: `${series.name} ${seasonId.slice(0, 2)}/${seasonId.slice(2)}`, season: seasonId },
    parentExternalId: ev.EventId,
    kind: 'race',
    title: `${place} – ${label}`,
    status: cancelled ? 'cancelled' : statusFromTimes(new Date(start), undefined, now, RACE_DURATION_MIN),
    startAt: start,
    tags: [...new Set(tags)],
    url: `https://www.biathlonworld.com/`,
    venue: place,
    metadata: { disciplineCode: code || null, category: race.catId ?? race.CatId ?? null, statusText: race.StatusText ?? null },
  };
}

/** IBU gives no end time: assume a race lasts the discipline's default duration. */
const RACE_DURATION_MIN = getDiscipline('biathlon')?.defaultDurationMin ?? 90;

export const ibuConnector: SportConnector = {
  id: 'ibu',
  disciplines: ['biathlon'],
  requiredEnv: ['IBU_ENABLED'],

  async fetch(_window, ctx): Promise<ConnectorResult> {
    if (ctx.env.IBU_ENABLED !== 'true') return { events: [], coverage: [], warnings: ['ibu disabled (set IBU_ENABLED=true)'] };
    const level = ctx.env.IBU_LEVEL ?? '1';
    const seasons = z.array(SeasonSchema).parse(await ctx.fetchJson(`${BASE}/Seasons`));
    const season = seasons.find((s) => s.IsCurrentScheduled) ?? seasons.find((s) => s.IsCurrent);
    if (!season) throw new Error('ibu: no current season');

    const evs = z.array(EventSchema).parse(await ctx.fetchJson(`${BASE}/Events?SeasonId=${season.SeasonId}&Level=${level}`));
    const events: NormalizedEventInput[] = [];
    const warnings: string[] = [];
    let failures = 0;
    for (const ev of evs) {
      try {
        const races = z.array(RaceSchema).parse(await ctx.fetchJson(`${BASE}/Competitions?EventId=${encodeURIComponent(ev.EventId)}`));
        for (const r of races) {
          const n = normalizeRace(r, ev, season.SeasonId, ctx.now);
          if (n) events.push(n);
        }
      } catch (err) {
        failures++;
        warnings.push(`ibu ${ev.EventId}: ${errorMessage(err)}`);
      }
    }
    const first = evs.map((e) => toUtc(e.StartDate)).filter(Boolean).sort()[0];
    const last = evs.map((e) => toUtc(e.EndDate ?? e.StartDate)).filter(Boolean).sort().at(-1);
    const coverage: Coverage[] = failures === 0 && first && last ? [{ discipline: 'biathlon', from: first, to: new Date(new Date(last).getTime() + 86_400_000).toISOString() }] : [];
    return { events, coverage, warnings };
  },

  async healthCheck(ctx) {
    const t = Date.now();
    try {
      await ctx.fetchJson(`${BASE}/Seasons`);
      return { ok: true, latencyMs: Date.now() - t };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - t, error: errorMessage(err) };
    }
  },
};
