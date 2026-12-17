<script setup lang="ts">
import {
  EVENTS_API_LIMIT,
  dayStart,
  eventDayKey,
  fetchWindow,
  filterOnlyConfig,
  localDayKey,
  monthGrid,
  planningKeyAction,
  rollingDays,
  splitAtMidnight,
  swipeStep,
  liveAndNext,
  OFFLINE_HEADER,
  dataTimeFromHeaders,
  offlineLabel,
  updatedAgoLabel,
  visibleMatches,
  type CalendarViewConfig,
  type EventView,
} from '@sc/shared';

/**
 * `slug`: the calendar shown, keys the rules unchecked in the legend on this device.
 * `editable`: the user's own programme, whose rules the match detail can open in the editor.
 * `sidebarFilters`: the left column (computer) already checks and unchecks the rules: the legend is
 * then shown on a phone only, one way to hide a rule per screen size (#30, PRE-18).
 * Slot `toolbar-start`: placed before the navigation (the programme's name on the home page, #30).
 */
const props = defineProps<{ config: CalendarViewConfig; slug: string; editable?: boolean; sidebarFilters?: boolean }>();

const { openEdit } = usePanels();
provideEventDetail({
  antiSpoiler: computed(() => props.config.antiSpoiler),
  viewRule: props.editable ? (ruleId) => openEdit({ focusRule: ruleId }) : null,
});

const { mode, anchor, restore, setMode, shift, goToday, showWeekOf, hiddenRules, toggleRule } = usePlanningView();
// rendered in the browser only (ClientOnly): the stored view is known before the first fetch
restore();
const displays = useRuleDisplays(() => props.config.rules);

// List view: rolling window from now (unchanged), extended with « Voir plus loin ».
const days = ref(21);
const showPast = ref(false);
// colours and labels do not change the result: kept out of ?c= so the cache key survives them
const c = computed(() => encodeConfig(filterOnlyConfig(props.config)));

const anchorDate = computed(() => new Date(anchor.value));
/**
 * « Semaine »: today (or the day chosen in the month) and the next days, not Monday to Sunday (PRE-11).
 * As many days as the width allows: 7 on a computer, 5 on a tablet, 3 on a phone, never a sideways scroll.
 */
const root = useTemplateRef<HTMLElement>('root');
const width = useElementWidth(root);
const dayCount = computed(() => (width.value === 0 || width.value >= 860 ? 7 : width.value >= 540 ? 5 : 3));
const week = computed(() => rollingDays(localDayKey(anchorDate.value), dayCount.value));
const month = computed(() => ({ year: anchorDate.value.getFullYear(), month: anchorDate.value.getMonth() }));
const monthWeeks = computed(() => monthGrid(month.value.year, month.value.month));
/** Days shown by the week or month grid. */
const gridDays = computed(() => (mode.value === 'month' ? monthWeeks.value.flat() : week.value));

// rounded to the minute so the URL (and the CDN cache key) stays stable
function listWindow() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  return {
    from: new Date(now - (showPast.value ? 3 * 86_400_000 : 4 * 3_600_000)).toISOString(),
    to: new Date(now + days.value * 86_400_000).toISOString(),
  };
}

// week / month: local midnights, one extra day on each side (PRE-06)
const query = computed(() => ({
  c: c.value,
  ...(mode.value === 'list' ? listWindow() : fetchWindow(gridDays.value[0]!, gridDays.value[gridDays.value.length - 1]!)),
}));
/**
 * Offline (#35, PRE-19): the service worker answered from its cache (network down or too slow, it marks
 * the response) or the device says it is offline. `dataAt`: when the server produced the data shown.
 */
const servedFromCache = ref(false);
const dataAt = ref<number | null>(null);
const online = ref(navigator.onLine);
const { data, status, error, refresh } = useFetch<EventView[]>('/api/events', {
  query,
  default: () => [],
  server: false,
  onResponse({ response }) {
    servedFromCache.value = response.headers.get(OFFLINE_HEADER) === '1';
    dataAt.value = dataTimeFromHeaders(response.headers.get('date'), response.headers.get('age'));
  },
});

/** When the planning's data last arrived (#35, PRE-17): « Mis à jour il y a 3 min ». */
const loadedAt = ref<number | null>(null);
watch(status, (s) => {
  if (s === 'success') loadedAt.value = Date.now();
});

/**
 * « En direct / À suivre » (#32, PRE-16): its own window around now, whatever period is displayed.
 * The window moves only when asked (`highlightsAt`), not at every tick: one request a minute at most,
 * and only while a match is live (CDN cache of 60 s).
 */
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;
const highlightsAt = ref(minuteNow());
const { data: around } = useFetch<EventView[]>('/api/events', {
  query: computed(() => ({
    c: c.value,
    from: new Date(highlightsAt.value - 12 * 3_600_000).toISOString(),
    to: new Date(highlightsAt.value + 25 * 3_600_000).toISOString(),
  })),
  default: () => [],
  server: false,
});

// « now » line and « today », refreshed every minute
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;

const hidden = computed(() => hiddenRules(props.slug));
/** Clickable legend: unchecked rules hidden here only, never in the feeds. */
const shown = computed(() => data.value.flatMap((e) => visibleMatches(e, hidden.value) ?? []));
/** Hidden rules are left out of the banner too (PRE-07). */
const highlights = computed(() => liveAndNext(around.value.flatMap((e) => visibleMatches(e, hidden.value) ?? []), now.value));

/** Both requests again (a live match, the tab shown again after a while). */
function reloadAll() {
  highlightsAt.value = minuteNow();
  void refresh();
}
function tick() {
  now.value = Date.now();
  const next = highlights.value.next;
  // while a match is live its status moves: reload each minute; the next match starting: reload once
  if (highlights.value.live.length || (next && Date.parse(next.startAt) <= now.value)) reloadAll();
}
/** Back on the tab after more than a minute: the data may be old (PWA left open, #35). */
function onVisibility() {
  if (document.visibilityState !== 'visible') return;
  now.value = Date.now();
  if (loadedAt.value === null || now.value - loadedAt.value > 60_000) reloadAll();
}
function onOnline() {
  online.value = true;
  reloadAll(); // back online: replace the cached data
}
function onOffline() {
  online.value = false;
}
onMounted(() => {
  timer = setInterval(tick, 60_000);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  document.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
});
const offline = computed(() => !online.value || servedFromCache.value);
/** « Hors ligne — dernières données du 17 déc. à 14:32 »; nothing shown before any data arrived. */
const offlineBanner = computed(() => (offline.value && loadedAt.value !== null ? offlineLabel(dataAt.value, now.value) : ''));
/** « Mis à jour il y a 3 min », replaced by the offline banner (cached data are not « à l'instant »). */
const freshness = computed(() => (loadedAt.value === null || offline.value ? '' : updatedAgoLabel(loadedAt.value, now.value)));

const gridSet = computed(() => new Set(gridDays.value));
/** Events of the displayed week or month (the query asked one more day on each side). */
const gridEvents = computed(() =>
  shown.value.filter((e) => {
    if (mode.value === 'week') return e.timeTbd ? gridSet.value.has(eventDayKey(e)) : true; // timed: cut per day by WeekGrid (PRE-01)
    return gridSet.value.has(eventDayKey(e));
  }),
);
/**
 * Nothing shown in the displayed period (events of the extra days fetched around it do not count).
 * Week: the end of a match started the night before counts (PRE-01); month: events by start day.
 */
const periodEmpty = computed(() =>
  !gridEvents.value.some((e) =>
    mode.value === 'week' && !e.timeTbd ? splitAtMidnight(e).some((s) => gridSet.value.has(s.day)) : gridSet.value.has(eventDayKey(e)),
  ),
);
/** The API returned as many events as it can: the last ones of the period may be missing (PRE-09). */
const truncated = computed(() => data.value.length >= EVENTS_API_LIMIT);
const lastLoaded = computed(() => {
  const last = data.value[data.value.length - 1];
  return last ? new Date(last.startAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '';
});

const listEvents = computed(() =>
  showPast.value ? shown.value : shown.value.filter((e) => e.status !== 'finished' || now.value - new Date(e.startAt).getTime() < 3 * 3_600_000),
);

const title = computed(() => {
  if (mode.value === 'month') {
    const s = new Date(month.value.year, month.value.month, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const [first, last] = [dayStart(week.value[0]!), dayStart(week.value[week.value.length - 1]!)];
  const thisYear = first.getFullYear() === new Date(now.value).getFullYear() && last.getFullYear() === first.getFullYear();
  const sameYear = first.getFullYear() === last.getFullYear();
  // the year only when it is not the current one: « 17 – 23 décembre », « 30 déc. 2026 – 5 janv. 2027 »
  const year: Intl.DateTimeFormatOptions = thisYear ? {} : { year: 'numeric' };
  if (sameYear && first.getMonth() === last.getMonth()) {
    return `${first.getDate()} – ${last.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...year })}`;
  }
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) };
  return `${first.toLocaleDateString('fr-FR', opts)} – ${last.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...year })}`;
});

/** « Aujourd'hui » has nothing to do: the month of today, or the rolling view starting today. */
const isCurrent = computed(() => {
  const today = localDayKey(new Date(now.value));
  return mode.value === 'week' ? week.value[0] === today : gridSet.value.has(today);
});
const legend = computed(() => [...displays.value.values()]);
const isDesktop = useIsDesktop();

/**
 * Keyboard (PRE-15): ← / → period, T today, S / M / L view. Never while typing, in a control that uses
 * the arrows itself, or while a window (editor, detail, subscription) is open.
 */
const KEYS_OWNED = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="tablist"], [role="listbox"], [role="menu"], [role="slider"]';
function onKeydown(e: KeyboardEvent) {
  if (!mode.value || e.defaultPrevented || e.isComposing) return;
  if (e.target instanceof Element && e.target.closest(KEYS_OWNED)) return;
  if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
  const action = planningKeyAction(e, mode.value);
  if (!action) return;
  e.preventDefault();
  if ('shift' in action) shift(action.shift, dayCount.value);
  else if ('today' in action) goToday();
  else setMode(action.mode);
}
onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

/** Swipe on the week or month grid (PRE-15): judged when the finger lifts, the vertical scroll is never blocked. */
let touchStart: { x: number; y: number } | null = null;
function onTouchStart(e: TouchEvent) {
  const t = e.touches.length === 1 ? e.touches[0] : undefined;
  touchStart = t ? { x: t.clientX, y: t.clientY } : null;
}
function onTouchEnd(e: TouchEvent) {
  const t = e.changedTouches[0];
  const step = touchStart && t ? swipeStep(t.clientX - touchStart.x, t.clientY - touchStart.y) : null;
  touchStart = null;
  if (step) shift(step, dayCount.value);
}
function onTouchCancel() {
  touchStart = null;
}
const loading = computed(() => status.value === 'pending' || mode.value === null);
</script>

<template>
  <div ref="root" class="flex flex-col gap-3">
    <!-- Toolbar: navigation (week / month) or list actions -->
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <slot name="toolbar-start" />
      <!-- the title is never cut on a computer: the legend goes to the next line instead -->
      <div v-if="mode === 'week' || mode === 'month'" class="flex min-w-0 items-center gap-1.5 max-md:flex-1 md:shrink-0 md:gap-2">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="outline"
          square
          :aria-label="mode === 'week' ? `${dayCount} jours précédents` : 'Mois précédent'"
          :title="`${mode === 'week' ? `${dayCount} jours précédents` : 'Mois précédent'} (←)`"
          aria-keyshortcuts="ArrowLeft"
          @click="shift(-1, dayCount)"
        />
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="outline"
          square
          :aria-label="mode === 'week' ? `${dayCount} jours suivants` : 'Mois suivant'"
          :title="`${mode === 'week' ? `${dayCount} jours suivants` : 'Mois suivant'} (→)`"
          aria-keyshortcuts="ArrowRight"
          @click="shift(1, dayCount)"
        />
        <UButton label="Aujourd'hui" color="neutral" variant="outline" title="Aujourd'hui (T)" aria-keyshortcuts="T" :disabled="isCurrent" @click="goToday" />
        <h2 class="ml-1 min-w-0 truncate text-base font-bold md:overflow-visible md:whitespace-nowrap text-highlighted tabular-nums md:text-lg" aria-live="polite">{{ title }}</h2>
      </div>
      <span v-if="(mode === 'week' || mode === 'month') && freshness" class="text-meta text-dimmed max-md:hidden md:ml-auto">{{ freshness }}</span>
      <div v-else-if="mode === 'list'" class="flex flex-1 items-center justify-between gap-2 text-sm">
        <span class="min-w-0 text-muted">
          {{ listEvents.length }} événement{{ listEvents.length > 1 ? 's' : '' }} sur {{ days }} jours
          <span v-if="freshness" class="block text-meta text-dimmed md:inline md:before:content-['_·_']">{{ freshness }}</span>
        </span>
        <div class="flex items-center gap-1">
          <UButton size="xs" color="neutral" variant="ghost" :icon="showPast ? 'i-lucide-eye-off' : 'i-lucide-history'" :label="showPast ? 'Masquer les résultats' : 'Résultats récents'" @click="showPast = !showPast" />
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-refresh-cw" aria-label="Rafraîchir" :loading="status === 'pending'" @click="reloadAll()" />
        </div>
      </div>

      <!-- Clickable legend: one scrolling row of pills on a phone (docs/design/06), wrapped on a computer -->
      <ul
        v-if="legend.length"
        :class="{ 'md:hidden': sidebarFilters }"
        class="-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] md:mx-0 md:ml-auto md:w-auto md:flex-wrap md:gap-1 md:overflow-visible md:px-0"
        aria-label="Règles affichées"
      >
        <li v-for="r in legend" :key="r.id" class="shrink-0">
          <button
            type="button"
            class="flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-meta whitespace-nowrap transition-colors md:min-h-8 md:border-transparent md:px-2 md:hover:bg-elevated"
            :class="hidden.has(r.id) ? 'border-default text-dimmed line-through' : 'text-toned'"
            :style="hidden.has(r.id) ? undefined : { borderColor: `${r.tokens.base}40`, background: isDesktop ? undefined : r.tokens.tint, color: isDesktop ? undefined : r.tokens.ink }"
            :aria-pressed="!hidden.has(r.id)"
            :title="hidden.has(r.id) ? 'Afficher cette règle' : 'Masquer cette règle (ici seulement)'"
            @click="toggleRule(slug, r.id)"
          >
            <span class="size-2 rounded-full" :class="{ 'opacity-40': hidden.has(r.id) }" :style="{ background: r.tokens.base }" aria-hidden="true" />
            {{ r.label }}
          </button>
        </li>
      </ul>
    </div>

    <PlanningHighlights :live="highlights.live" :next="highlights.next" :now="now" :displays="displays" />

    <UAlert v-if="offlineBanner && !error" color="neutral" variant="subtle" icon="i-lucide-wifi-off" :title="offlineBanner" />
    <UAlert
      v-if="error && offline"
      color="neutral"
      variant="subtle"
      icon="i-lucide-wifi-off"
      title="Hors ligne"
      description="Cette période n’a pas été consultée avant la coupure : ses données ne sont pas sur l’appareil."
    />
    <UAlert v-else-if="error" color="error" variant="subtle" title="Chargement impossible" :description="error.message" />
    <UAlert
      v-else-if="truncated"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Trop d'événements pour cette période"
      :description="`Seuls les ${EVENTS_API_LIMIT} premiers sont affichés, jusqu'au ${lastLoaded}. Affine tes règles pour tout voir.`"
    />

    <!-- Week / month -->
    <template v-if="mode === 'week' || mode === 'month'">
      <div v-if="loading && !data.length" class="flex flex-col gap-2">
        <USkeleton class="h-10 w-full" />
        <USkeleton class="h-80 w-full" />
      </div>
      <template v-else>
        <p v-if="periodEmpty && !error" class="rounded-lg border border-dashed border-default p-3 text-center text-sm text-muted">
          {{ mode === 'week' ? `Rien de prévu sur ces ${dayCount} jours pour tes règles.` : 'Rien de prévu ce mois-ci pour tes règles.' }}
        </p>
        <!-- overflow-clip, not hidden: the day headers of the week stay sticky under the page header -->
        <div
          class="overflow-clip rounded-card border border-default bg-default"
          :class="{ 'opacity-60': status === 'pending' }"
          @touchstart.passive="onTouchStart"
          @touchend.passive="onTouchEnd"
          @touchcancel.passive="onTouchCancel"
        >
          <WeekGrid v-if="mode === 'week'" :days="week" :events="gridEvents" :displays="displays" :now="now" :anti-spoiler="config.antiSpoiler" />
          <MonthGrid v-else :weeks="monthWeeks" :month="month.month" :events="gridEvents" :displays="displays" :now="now" @week="(d) => showWeekOf(dayStart(d))" />
        </div>
      </template>
    </template>

    <!-- List (default below 768 px) -->
    <template v-else-if="mode === 'list'">
      <EventList :events="listEvents" :rules="config.rules" :loading="status === 'pending'" />

      <div v-if="status !== 'pending' && !listEvents.length && !error" class="rounded-lg border border-dashed border-default p-8 text-center text-muted">
        Rien de prévu sur cette période pour tes règles.
      </div>

      <UButton v-if="days < 120" class="self-center" color="neutral" variant="outline" icon="i-lucide-chevrons-down" label="Voir plus loin" @click="days = Math.min(120, days + 30)" />
    </template>

    <div v-else class="flex flex-col gap-2">
      <USkeleton v-for="i in 4" :key="i" class="h-16 w-full" />
    </div>
  </div>
</template>
