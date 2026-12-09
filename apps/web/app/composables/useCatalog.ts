import {
  CalendarViewConfigSchema,
  isSearchable,
  latestGuard,
  MAX_SEARCH_LENGTH,
  PREVIEW_WINDOW_DAYS,
  previewConfig,
  previewSummary,
  shareInFlight,
  type CatalogBrowse,
  type CatalogItem,
  type CatalogSection,
  type DisciplineDef,
  type EventView,
  type ExplorerSelection,
} from '@sc/shared';

export type { CatalogBrowse, CatalogItem } from '@sc/shared';

export interface DisciplineWithCount extends DisciplineDef {
  upcoming: number;
}

export interface SeriesItem {
  slug: string;
  name: string;
  discipline: string;
  upcoming: number;
  nextAt: string | null;
}

export interface ParticipantItem {
  ref: string;
  name: string;
  shortName: string | null;
  discipline: string;
  countryCode: string | null;
  logoUrl: string | null;
  organization: string | null;
  upcoming: number;
}

export interface OrganizationItem {
  slug: string;
  name: string;
  countryCode: string | null;
  disciplines: string[];
  upcoming: number;
  nextAt: string | null;
}

/** Competitions of a team (/api/catalog/team-series). */
export interface TeamSeriesItem {
  slug: string;
  name: string;
  upcoming: number;
  nextAt: string | null;
}

export function useDisciplines() {
  return useFetch<DisciplineWithCount[]>('/api/catalog/disciplines', { key: 'disciplines', default: () => [] });
}

export function disciplineName(list: DisciplineWithCount[], slug: string): string {
  return list.find((d) => d.slug === slug)?.name ?? slug;
}

export function useOrganizations() {
  return useFetch<OrganizationItem[]>('/api/catalog/organizations', { key: 'organizations', default: () => [], server: false, lazy: true });
}

type LoadStatus = 'idle' | 'pending' | 'success' | 'error';

/**
 * Catalogue search of the explorer: 250 ms debounce, no request under 2 characters (FLT-18),
 * only the answer to the latest query is kept.
 */
export function useCatalogSearch(query: Ref<string>) {
  const debounced = useDebounced(query, 250);
  const results = ref<CatalogItem[]>([]);
  const status = ref<LoadStatus>('idle');
  const begin = latestGuard();
  watch(
    debounced,
    async (q) => {
      const current = begin();
      if (!isSearchable(q)) {
        results.value = [];
        status.value = 'idle';
        return;
      }
      status.value = 'pending';
      try {
        const found = await $fetch<CatalogItem[]>('/api/catalog/search', { query: { q: q.trim().slice(0, MAX_SEARCH_LENGTH) } });
        if (!current()) return;
        results.value = found;
        status.value = 'success';
      } catch {
        if (!current()) return;
        results.value = [];
        status.value = 'error';
      }
    },
    { immediate: true },
  );
  /** True from the first keystroke until the answer arrives. */
  const searching = computed(() => isSearchable(query.value) && (query.value !== debounced.value || status.value === 'pending'));
  return { results, status, searching };
}

/** Navigation of the explorer: « À la une », « Clubs esport » or one sport. Fetched only while `active`. */
export function useCatalogBrowse(section: Ref<CatalogSection>, active: Ref<boolean>) {
  const res = useFetch<CatalogBrowse>('/api/catalog/browse', {
    query: { section },
    default: () => ({ head: null, items: [] }),
    server: false,
    immediate: false,
    watch: false,
  });
  watch(
    [section, active],
    ([, isActive]) => {
      if (isActive) void res.execute();
    },
    { immediate: true },
  );
  return res;
}

/**
 * Team-series requests (client only): a second caller while one is in flight (the « Équipe » panel
 * mounting right after the prefetch of a checked team) waits for the same answer or failure.
 */
const fetchTeamSeries = shareInFlight((ref: string) => $fetch<TeamSeriesItem[]>('/api/catalog/team-series', { query: { ref } }));

/** Competitions of the teams met in the explorer, by participant ref (« Équipe » panel, overlap warnings). */
export function useTeamSeries() {
  const cache = useState<Record<string, TeamSeriesItem[]>>('teamSeries', () => ({}));
  async function load(ref: string): Promise<TeamSeriesItem[]> {
    const known = cache.value[ref];
    if (known) return known;
    const list = await fetchTeamSeries(ref);
    cache.value = { ...cache.value, [ref]: list };
    return list;
  }
  return { teamSeries: cache, load };
}

/**
 * « N matchs dans les 30 prochains jours » and the next 3 for one selection, through
 * /api/events with a config of that rule only. Debounced while the user refines.
 */
export function useRulePreview(selection: () => ExplorerSelection | null) {
  const encoded = computed(() => {
    const sel = selection();
    const parsed = sel ? CalendarViewConfigSchema.safeParse(previewConfig(sel)) : null;
    return parsed?.success ? encodeConfig(parsed.data) : null;
  });
  const c = useDebounced(encoded, 250);
  const events = ref<EventView[]>([]);
  const status = ref<LoadStatus>('idle');
  const begin = latestGuard();
  watch(
    c,
    async (value) => {
      const current = begin();
      if (!value) {
        events.value = [];
        status.value = 'idle';
        return;
      }
      status.value = 'pending';
      // rounded to the minute: the same query for everyone during a minute (CDN cache of /api/events)
      const now = Math.floor(Date.now() / 60_000) * 60_000;
      try {
        const found = await $fetch<EventView[]>('/api/events', {
          query: { c: value, from: new Date(now - 6 * 3_600_000).toISOString(), to: new Date(now + PREVIEW_WINDOW_DAYS * 86_400_000).toISOString() },
        });
        if (!current()) return;
        events.value = found;
        status.value = 'success';
      } catch {
        if (!current()) return;
        events.value = [];
        status.value = 'error';
      }
    },
    { immediate: true },
  );
  const summary = computed(() => previewSummary(events.value, new Date()));
  const loading = computed(() => encoded.value !== c.value || status.value === 'pending');
  return { summary, status, loading };
}
