import { getDiscipline, isDisciplineSlug, type DisciplineSlug } from './contracts/disciplines.ts';
import { MAX_RULE_PARTICIPANTS, MAX_VIEW_RULES, type CalendarViewConfigInput, type FilterRule, type FilterRuleInput } from './contracts/filters.ts';
import type { EventView } from './present.ts';
import { EVENTS_API_LIMIT } from './calendar.ts';

/**
 * Pure logic of the "add to my programme" explorer (#13): what to suggest,
 * how a selected catalogue item becomes a filter rule and back (edit mode),
 * and the checks shown before adding. No I/O: the catalogue comes from the API.
 */

export type CatalogItemType = 'discipline' | 'series' | 'organization' | 'participant';

/** One result of /api/catalog/search and /browse (built by packages/db). */
export interface CatalogItem {
  type: CatalogItemType;
  /** Stable reference used by filter rules: slug, or "<source>:<externalId>" for a participant. */
  ref: string;
  name: string;
  /** Sport of the item, always given except for an organization (see `disciplines`). FLT-15. */
  discipline: DisciplineSlug | null;
  /** Organization: games of its teams. Other types: [discipline]. */
  disciplines: string[];
  /** Participant: its main competitions ("Ligue 1 · UEFA Champions League"). */
  meta: string | null;
  logoUrl: string | null;
  countryCode: string | null;
  /** Upcoming events in the next 30 days. */
  upcoming: number;
  /** Next event, even beyond 30 days; null when nothing is planned. FLT-16. */
  nextAt: string | null;
}

export type CatalogSection = 'featured' | 'clubs' | DisciplineSlug;

export interface CatalogBrowse {
  /** « Tout le football »: the whole sport, for a sport section. */
  head: CatalogItem | null;
  items: CatalogItem[];
}

/* ------------------------------------------------------------------ */
/* Search text                                                        */
/* ------------------------------------------------------------------ */

export const MIN_SEARCH_LENGTH = 2;
export const MAX_SEARCH_LENGTH = 80;

/** Letters without a Unicode decomposition, folded by hand (Æ → ae, Ø → o, ß → ss…). */
const FOLD_EXTRA: Readonly<Record<string, string>> = {
  Æ: 'ae', æ: 'ae', Œ: 'oe', œ: 'oe', ß: 'ss', ẞ: 'ss', Þ: 'th', þ: 'th',
  Ø: 'o', ø: 'o', Ł: 'l', ł: 'l', Đ: 'd', đ: 'd', Ð: 'd', ð: 'd', Ħ: 'h', ħ: 'h', ı: 'i',
  '\u00a0': ' ',
};

/** Latin-1 Supplement, Latin Extended-A/B and Latin Extended Additional (Vietnamese). */
const FOLDED_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x00c0, 0x024f],
  [0x1e00, 0x1eff],
];

/**
 * Accented letter → plain lower-case ASCII. Single source of the folding used by
 * foldSearch() and by its SQL twin in packages/db (no unaccent extension: not in PGlite),
 * so both sides fold every letter the same way.
 */
export const FOLD_MAP: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [lo, hi] of FOLDED_RANGES) {
    for (let cp = lo; cp <= hi; cp++) {
      const c = String.fromCodePoint(cp);
      const plain = c.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
      if (/^[a-z]+$/.test(plain)) map.set(c, plain);
    }
  }
  for (const [c, plain] of Object.entries(FOLD_EXTRA)) map.set(c, plain);
  return map;
})();

/** Lower case, no accents, single spaces: "Stade Français" and "stade francais" compare equal. */
export function foldSearch(text: string): string {
  let out = '';
  for (const c of text.normalize('NFC')) out += FOLD_MAP.get(c) ?? c;
  return out.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** A query of one character (or blank) is never sent to the server. */
export function isSearchable(q: string): boolean {
  return foldSearch(q).length >= MIN_SEARCH_LENGTH;
}

/**
 * Relevance of a name for a folded query: 0 exact, 1 prefix, 2 start of a word,
 * 3 anywhere, null no match. Mirrored in SQL by `searchCatalog` (packages/db).
 */
export function searchRank(name: string, foldedQuery: string): 0 | 1 | 2 | 3 | null {
  const n = foldSearch(name);
  if (!foldedQuery || !n.includes(foldedQuery)) return null;
  if (n === foldedQuery) return 0;
  if (n.startsWith(foldedQuery)) return 1;
  if (n.includes(` ${foldedQuery}`)) return 2;
  return 3;
}

/* ------------------------------------------------------------------ */
/* Curated suggestions                                                */
/* ------------------------------------------------------------------ */

export interface PopularSection {
  /** Series slugs, in display order. */
  series: readonly string[];
  /** Participant refs "<source>:<externalId>", in display order. */
  participants: readonly string[];
}

/**
 * Hand-picked suggestions (no audience measurement). Stable references only;
 * items absent from the database are simply not shown.
 * Checked 2026-12-08: football-data /v4/competitions/{FL1,CL}/teams, ESPN rugby
 * fixtures, PandaScore /leagues?search[name]= and the organization seed.
 */
export const POPULAR: {
  featured: ReadonlyArray<{ type: CatalogItemType; ref: string }>;
  organizations: readonly string[];
  byDiscipline: Partial<Record<DisciplineSlug, PopularSection>>;
} = {
  featured: [
    { type: 'series', ref: 'football-fl1' },
    { type: 'series', ref: 'football-cl' },
    { type: 'discipline', ref: 'f1' },
    { type: 'series', ref: 'rugby-top14' },
    { type: 'participant', ref: 'football-data:524' },
    { type: 'organization', ref: 'karmine-corp' },
    { type: 'organization', ref: 'gentle-mates' },
    { type: 'series', ref: 'biathlon-world-cup' },
  ],
  organizations: ['karmine-corp', 'gentle-mates', 'team-vitality'],
  byDiscipline: {
    football: {
      series: ['football-fl1', 'football-cl', 'football-pl', 'football-pd', 'football-sa', 'football-bl1'],
      participants: [
        'football-data:524', // PSG
        'football-data:516', // Olympique de Marseille
        'football-data:523', // Olympique Lyonnais
        'football-data:546', // RC Lens
        'football-data:548', // AS Monaco
        'football-data:521', // Lille OSC
        'football-data:86', // Real Madrid
        'football-data:81', // FC Barcelona
        'football-data:57', // Arsenal
        'football-data:64', // Liverpool
        'football-data:65', // Manchester City
        'football-data:5', // Bayern Munich
      ],
    },
    rugby: {
      series: ['rugby-top14', 'rugby-champions-cup', 'rugby-six-nations', 'rugby-premiership'],
      participants: [
        'espn-rugby:25922', // Stade Toulousain
        'espn-rugby:25921', // Stade Français Paris
        'espn-rugby:25986', // Toulon
        'espn-rugby:99855', // Racing 92
        'espn-rugby:25912', // Bayonne
        'espn-rugby:143736', // Lyon
      ],
    },
    f1: { series: ['f1'], participants: [] },
    biathlon: { series: ['biathlon-world-cup', 'biathlon-world-championships', 'biathlon-olympics'], participants: [] },
    lol: {
      series: ['league-of-legends-lec', 'league-of-legends-lfl', 'league-of-legends-world-championship', 'league-of-legends-mid-invitational'],
      participants: ['pandascore:134078', 'pandascore:115', 'pandascore:134213'],
    },
    valorant: { series: [], participants: ['pandascore:130922', 'pandascore:128796', 'pandascore:133115'] },
    cs2: { series: ['cs-go-iem', 'cs-go-blast-tv-major'], participants: ['pandascore:3455', 'pandascore:137296'] },
    rl: { series: ['rl-rlcs-major', 'rl-rlcs-world-championship', 'rl-eu-rlcs'], participants: ['pandascore:129570', 'pandascore:134452', 'pandascore:129919'] },
    cod: { series: ['cod-mw-call-of-duty-league'], participants: ['pandascore:137632'] },
  },
};

/* ------------------------------------------------------------------ */
/* Tags: include or exclude                                           */
/* ------------------------------------------------------------------ */

export type TagFilter = Pick<FilterRule, 'includeTags' | 'excludeTags'>;

/** Esport "big tournaments only" level of a club. */
export const MAJOR_TIER_TAGS = ['tier_s', 'tier_a'] as const;

/**
 * Turns the tags kept by the user into a rule criterion:
 * all kept ⇒ none; few kept ⇒ includeTags; few unchecked (or a tie) ⇒ excludeTags,
 * so a tag added to the discipline later stays included. Nothing kept ⇒ null (invalid).
 */
export function tagFilter(allTags: readonly string[], kept: readonly string[]): TagFilter | null {
  const keep = new Set(kept);
  const included = allTags.filter((t) => keep.has(t));
  const dropped = allTags.filter((t) => !keep.has(t));
  if (included.length === 0) return null;
  if (dropped.length === 0) return {};
  return included.length < dropped.length ? { includeTags: included } : { excludeTags: dropped };
}

/** Inverse of tagFilter: the tags of the list a rule keeps. */
export function keptTags(allTags: readonly string[], filter: TagFilter): string[] {
  if (filter.includeTags?.length) return allTags.filter((t) => filter.includeTags!.includes(t));
  if (filter.excludeTags?.length) return allTags.filter((t) => !filter.excludeTags!.includes(t));
  return [...allTags];
}

/* ------------------------------------------------------------------ */
/* Selection ⇄ rule                                                   */
/* ------------------------------------------------------------------ */

/** One item of « Ta sélection », with the refinements of its panel. */
export interface ExplorerSelection {
  type: CatalogItemType;
  /** Slug (discipline, series, organization) or "<source>:<externalId>" (participant). */
  ref: string;
  name: string;
  /** Sport of the item; null for an organization (several games) or when not known yet. */
  discipline: DisciplineSlug | null;
  /** Team: competitions kept (undefined = all). */
  series?: string[];
  /** Esport club: games kept (undefined = all). */
  disciplines?: DisciplineSlug[];
  /** Esport club: only some of its teams (KC Blue…). */
  participants?: string[];
  /** Esport club: big tournaments only (tier S and A). */
  majorOnly?: boolean;
  /** Competition / sport: tags of the discipline kept (undefined = all). */
  keptTags?: string[];
  /** Competition: matches with at least one French participant. */
  frenchOnly?: boolean;
  includeTbd: boolean;
  color?: string;
  /** Custom legend name; defaults to `name`. */
  label?: string;
}

const LABEL_MAX = 80;

function tagsOf(discipline: DisciplineSlug | null): readonly string[] {
  return discipline ? (getDiscipline(discipline)?.tags ?? []) : [];
}

function nonEmpty<T>(list: readonly T[] | undefined): T[] | undefined {
  return list?.length ? [...list] : undefined;
}

/** Tag criterion of a selection; null when it keeps no tag at all (invalid, FLT-20). */
function tagCriterion(sel: ExplorerSelection): TagFilter | null {
  if (!sel.keptTags) return {};
  // Discipline not known yet: keep exactly the chosen tags.
  if (!sel.discipline) return sel.keptTags.length ? { includeTags: [...sel.keptTags] } : null;
  return tagFilter(tagsOf(sel.discipline), sel.keptTags);
}

/**
 * FLT-20: why a selection cannot become a rule, or null. Keeping no tag of the
 * discipline must not silently become a rule with no tag criterion (every match).
 */
export function selectionError(sel: ExplorerSelection): string | null {
  return tagCriterion(sel) ? null : noTagError(sel);
}

const noTagError = (sel: ExplorerSelection) => `Garde au moins un type de match pour « ${sel.label?.trim() || sel.name} ».`;

/** Builds the rule of one selected item. Tags come from the item's discipline. Throws on an invalid selection (see selectionError). */
export function ruleFromSelection(sel: ExplorerSelection, id: string): FilterRuleInput {
  const tags = tagCriterion(sel);
  if (!tags) throw new Error(noTagError(sel));
  const base: FilterRuleInput = {
    id,
    label: (sel.label?.trim() || sel.name).slice(0, LABEL_MAX),
    ...(sel.color ? { color: sel.color } : {}),
    includeTbd: sel.includeTbd,
  };
  switch (sel.type) {
    case 'participant':
      return { ...base, participants: [sel.ref], ...(nonEmpty(sel.series) ? { series: nonEmpty(sel.series) } : {}) };
    case 'organization':
      return {
        ...base,
        organizations: [sel.ref],
        ...(nonEmpty(sel.disciplines) ? { disciplines: nonEmpty(sel.disciplines) } : {}),
        ...(nonEmpty(sel.participants) ? { participants: nonEmpty(sel.participants) } : {}),
        ...(sel.majorOnly ? { includeTags: [...MAJOR_TIER_TAGS] } : {}),
      };
    case 'series':
      return { ...base, series: [sel.ref], ...(sel.frenchOnly ? { countries: ['FR'] } : {}), ...tags };
    case 'discipline':
      if (!isDisciplineSlug(sel.ref)) throw new Error(`unknown discipline "${sel.ref}"`);
      return { ...base, disciplines: [sel.ref], ...tags };
  }
}

function sameSet(a: readonly string[] | undefined, b: readonly string[]): boolean {
  return (a?.length ?? 0) === b.length && b.every((x) => a!.includes(x));
}

/**
 * Edit mode: the explorer item a rule was made from, already refined.
 * `discipline` is the sport of the series or team (from the catalogue): needed to read the
 * excluded tags of a series, and kept on a team for overlapWarnings.
 * Null when the rule does not have the shape of one explorer item (legacy rules with
 * several series, countries only…): the UI then keeps the rule as it is.
 */
export function selectionFromRule(rule: FilterRule, discipline: DisciplineSlug | null = null): ExplorerSelection | null {
  const common = { name: rule.label ?? '', includeTbd: rule.includeTbd, ...(rule.color ? { color: rule.color } : {}), ...(rule.label ? { label: rule.label } : {}) };
  const has = (k: keyof FilterRule) => {
    const v = rule[k];
    return Array.isArray(v) && v.length > 0;
  };
  const only = (...keys: Array<keyof FilterRule>) =>
    (['disciplines', 'series', 'competitions', 'participants', 'organizations', 'countries', 'includeTags', 'excludeTags'] as const).every((k) => keys.includes(k) || !has(k));
  const named = (ref: string) => ({ ...common, ref, name: common.name || ref });

  if (rule.organizations?.length === 1 && only('organizations', 'disciplines', 'participants', 'includeTags')) {
    if (has('includeTags') && !sameSet(rule.includeTags, MAJOR_TIER_TAGS)) return null;
    return {
      ...named(rule.organizations[0]!),
      type: 'organization',
      discipline: null,
      ...(has('disciplines') ? { disciplines: [...rule.disciplines!] } : {}),
      ...(has('participants') ? { participants: [...rule.participants!] } : {}),
      ...(has('includeTags') ? { majorOnly: true } : {}),
    };
  }
  if (rule.participants?.length === 1 && only('participants', 'series')) {
    return { ...named(rule.participants[0]!), type: 'participant', discipline, ...(has('series') ? { series: [...rule.series!] } : {}) };
  }
  const tagged = (d: DisciplineSlug | null) => {
    if (!has('includeTags') && !has('excludeTags')) return {};
    if (has('excludeTags') && !d) return null;
    return { keptTags: has('includeTags') ? [...rule.includeTags!] : keptTags(tagsOf(d), rule) };
  };
  if (rule.series?.length === 1 && only('series', 'countries', 'includeTags', 'excludeTags')) {
    if (has('countries') && !sameSet(rule.countries, ['FR'])) return null;
    const t = tagged(discipline);
    if (!t) return null;
    return { ...named(rule.series[0]!), type: 'series', discipline, ...t, ...(has('countries') ? { frenchOnly: true } : {}) };
  }
  if (rule.disciplines?.length === 1 && only('disciplines', 'includeTags', 'excludeTags')) {
    const d = rule.disciplines[0]!;
    const t = tagged(d);
    if (!t) return null;
    return { ...named(d), name: common.name || (getDiscipline(d)?.name ?? d), type: 'discipline', discipline: d, ...t };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Checks before adding                                               */
/* ------------------------------------------------------------------ */

export type LimitCheck = { ok: true } | { ok: false; reason: string };

/**
 * FLT-17: the "add" button is disabled with an explanation instead of a 400
 * from the server when the programme would exceed its limits.
 */
export function checkSelectionLimits(existingRules: number, newRules: readonly FilterRuleInput[]): LimitCheck {
  if (newRules.length === 0) return { ok: false, reason: 'Choisis au moins un élément.' };
  const total = existingRules + newRules.length;
  if (total > MAX_VIEW_RULES) {
    return { ok: false, reason: `Un programme compte au plus ${MAX_VIEW_RULES} règles : retire ${total - MAX_VIEW_RULES} élément(s) de ta sélection.` };
  }
  const big = newRules.find((r) => (r.participants?.length ?? 0) > MAX_RULE_PARTICIPANTS);
  if (big) return { ok: false, reason: `Une règle suit au plus ${MAX_RULE_PARTICIPANTS} équipes : « ${big.label ?? big.id} » en compte trop.` };
  return { ok: true };
}

/**
 * « PSG et Ligue des champions se recoupent… »: pairs of items whose matches overlap.
 * `selection` are the items about to be added; `existing` the explorer items of the rules
 * already in the programme (they come first, so they win the common matches). Two existing
 * rules are never compared: that is not what the user is choosing now.
 * `teamSeries` maps a participant ref to the series it plays in.
 */
export function overlapWarnings(
  selection: readonly ExplorerSelection[],
  teamSeries: Readonly<Record<string, readonly string[]>>,
  existing: readonly ExplorerSelection[] = [],
): string[] {
  const overlaps = (a: ExplorerSelection, b: ExplorerSelection): boolean => {
    if (a.type === 'participant' && b.type === 'series') return (a.series ?? teamSeries[a.ref] ?? []).includes(b.ref);
    if (b.type === 'discipline' && a.type !== 'discipline') {
      if (a.type === 'organization') return (a.disciplines ?? []).includes(b.ref as DisciplineSlug);
      return a.discipline === b.ref;
    }
    return false;
  };
  const message = (a: ExplorerSelection, b: ExplorerSelection) =>
    `${a.name} et ${b.name} se recoupent : les matchs communs iront dans la règle placée en premier.`;
  const out: string[] = [];
  for (let i = 0; i < selection.length; i++) {
    const a = selection[i]!;
    for (const b of existing) if (overlaps(a, b) || overlaps(b, a)) out.push(message(a, b));
    for (let j = i + 1; j < selection.length; j++) {
      const b = selection[j]!;
      if (overlaps(a, b) || overlaps(b, a)) out.push(message(a, b));
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Catalogue item: selection, labels, preview                         */
/* ------------------------------------------------------------------ */

/** A catalogue item just checked in the explorer: not refined yet. */
export function selectionFromItem(item: CatalogItem): ExplorerSelection {
  return { type: item.type, ref: item.ref, name: item.name, discipline: item.type === 'organization' ? null : item.discipline, includeTbd: true };
}

const KIND_LABELS: Record<CatalogItemType, string> = {
  participant: 'Équipe',
  series: 'Compétition',
  organization: 'Club esport',
  discipline: 'Sport',
};

/** « Équipe · Football », « Club esport · LoL · RL »: the sport is always shown (FLT-15). */
export function itemKindLabel(item: Pick<CatalogItem, 'type' | 'discipline' | 'disciplines'>): string {
  if (item.type === 'discipline') return KIND_LABELS.discipline;
  if (item.type === 'organization') {
    return [KIND_LABELS.organization, ...item.disciplines.map((d) => getDiscipline(d)?.shortName ?? d)].join(' · ');
  }
  const sport = item.discipline ? (getDiscipline(item.discipline)?.name ?? item.discipline) : null;
  return sport ? `${KIND_LABELS[item.type]} · ${sport}` : KIND_LABELS[item.type];
}

/**
 * Activity of an item (FLT-16): matches in the next 30 days, else the restart date,
 * else nothing planned. `timeZone` defaults to the device's.
 */
export function availabilityLabel(item: Pick<CatalogItem, 'upcoming' | 'nextAt'>, timeZone?: string): string {
  if (item.upcoming > 0) return `${item.upcoming} match${item.upcoming > 1 ? 's' : ''} / 30 j`;
  if (item.nextAt) {
    return `Reprise prévue le ${new Date(item.nextAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone })}`;
  }
  return 'Pas de match prévu';
}

/** Rule id of the preview query (never saved). */
const PREVIEW_RULE_ID = 'preview';

/**
 * Config of /api/events?c= for the preview of one selection: its rule without colour or
 * label (display only, FLT-14), scores hidden. Null for an invalid selection (FLT-20).
 */
export function previewConfig(sel: ExplorerSelection): CalendarViewConfigInput | null {
  if (selectionError(sel)) return null;
  const { color: _color, label: _label, ...rule } = ruleFromSelection(sel, PREVIEW_RULE_ID);
  return { version: 1, antiSpoiler: true, rules: [rule] };
}

export const PREVIEW_WINDOW_DAYS = 30;
const PREVIEW_NEXT = 3;

/**
 * « N matchs dans les 30 prochains jours » and the first ones: in progress or to come, never cancelled.
 * `capped`: /api/events returned its maximum (EVENTS_API_LIMIT), so `count` is only a minimum.
 */
export function previewSummary(events: readonly EventView[], now: Date): { count: number; capped: boolean; next: EventView[] } {
  const from = now.getTime();
  const to = from + PREVIEW_WINDOW_DAYS * 86_400_000;
  const kept = events
    .filter((e) => {
      if (e.status === 'cancelled') return false;
      const t = Date.parse(e.startAt);
      return t < to && (t >= from || e.status === 'live');
    })
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  return { count: kept.length, capped: events.length >= EVENTS_API_LIMIT, next: kept.slice(0, PREVIEW_NEXT) };
}

/** Headline of the preview; « Au moins N » when the answer was cut at the API limit. */
export function previewCountLabel({ count, capped }: { count: number; capped: boolean }): string {
  const tail = `dans les ${PREVIEW_WINDOW_DAYS} prochains jours`;
  if (!count) return `Aucun match ${tail}`;
  const n = `${count} match${count > 1 ? 's' : ''} ${tail}`;
  return capped ? `Au moins ${n}` : n;
}

/** Line of the preview: « mar. 8 · 21:00 », « dim. 13 · à conf. » (time unknown: its UTC date, like the list). */
export function previewWhen(event: Pick<EventView, 'startAt' | 'timeTbd'>): string {
  const start = new Date(event.startAt);
  const timeZone = event.timeTbd ? 'UTC' : undefined;
  const day = start.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone });
  const time = event.timeTbd ? 'à conf.' : start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${day} · ${time}`;
}
