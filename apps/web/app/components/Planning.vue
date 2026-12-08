<script setup lang="ts">
import {
  EVENTS_API_LIMIT,
  dayStart,
  eventDayKey,
  fetchWindow,
  filterOnlyConfig,
  localDayKey,
  monthGrid,
  splitAtMidnight,
  visibleMatches,
  weekDays,
  type CalendarViewConfig,
  type EventView,
} from '@sc/shared';

/**
 * `slug`: the calendar shown, keys the rules unchecked in the legend on this device.
 * `editable`: the user's own programme, whose rules the match detail can open in the editor.
 */
const props = defineProps<{ config: CalendarViewConfig; slug: string; editable?: boolean }>();

const { openEdit } = usePanels();
provideEventDetail({
  antiSpoiler: computed(() => props.config.antiSpoiler),
  viewRule: props.editable ? (ruleId) => openEdit({ focusRule: ruleId }) : null,
});

const { mode, anchor, restore, shift, goToday, showWeekOf, hiddenRules, toggleRule } = usePlanningView();
// rendered in the browser only (ClientOnly): the stored view is known before the first fetch
restore();
const displays = useRuleDisplays(() => props.config.rules);

// List view: rolling window from now (unchanged), extended with « Voir plus loin ».
const days = ref(21);
const showPast = ref(false);
// colours and labels do not change the result: kept out of ?c= so the cache key survives them
const c = computed(() => encodeConfig(filterOnlyConfig(props.config)));

const anchorDate = computed(() => new Date(anchor.value));
const week = computed(() => weekDays(anchorDate.value));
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
const { data, status, error, refresh } = useFetch<EventView[]>('/api/events', {
  query,
  default: () => [],
  server: false,
});

// « now » line and « today », refreshed every minute
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => (timer = setInterval(() => (now.value = Date.now()), 60_000)));
onBeforeUnmount(() => clearInterval(timer));

const hidden = computed(() => hiddenRules(props.slug));
/** Clickable legend: unchecked rules hidden here only, never in the feeds. */
const shown = computed(() => data.value.flatMap((e) => visibleMatches(e, hidden.value) ?? []));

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
  const [first, last] = [dayStart(week.value[0]!), dayStart(week.value[6]!)];
  const sameYear = first.getFullYear() === last.getFullYear();
  if (sameYear && first.getMonth() === last.getMonth()) {
    return `${first.getDate()} – ${last.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  }
  const opts: Intl.DateTimeFormatOptions = sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' };
  return `${first.toLocaleDateString('fr-FR', opts)} – ${last.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
});

const isCurrent = computed(() => gridSet.value.has(localDayKey(new Date(now.value))));
const legend = computed(() => [...displays.value.values()]);
const loading = computed(() => status.value === 'pending' || mode.value === null);
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- Toolbar: navigation (week / month) and legend -->
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div v-if="mode === 'week' || mode === 'month'" class="flex items-center gap-2">
        <UButton icon="i-lucide-chevron-left" color="neutral" variant="outline" square :aria-label="mode === 'week' ? 'Semaine précédente' : 'Mois précédent'" @click="shift(-1)" />
        <UButton icon="i-lucide-chevron-right" color="neutral" variant="outline" square :aria-label="mode === 'week' ? 'Semaine suivante' : 'Mois suivant'" @click="shift(1)" />
        <UButton label="Aujourd'hui" color="neutral" variant="outline" :disabled="isCurrent" @click="goToday" />
        <h2 class="ml-1 text-base font-bold text-highlighted tabular-nums md:text-lg">{{ title }}</h2>
      </div>
      <div v-else-if="mode === 'list'" class="flex flex-1 items-center justify-between gap-2 text-sm">
        <span class="text-muted">{{ listEvents.length }} événement{{ listEvents.length > 1 ? 's' : '' }} sur {{ days }} jours</span>
        <div class="flex items-center gap-1">
          <UButton size="xs" color="neutral" variant="ghost" :icon="showPast ? 'i-lucide-eye-off' : 'i-lucide-history'" :label="showPast ? 'Masquer les résultats' : 'Résultats récents'" @click="showPast = !showPast" />
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-refresh-cw" aria-label="Rafraîchir" :loading="status === 'pending'" @click="refresh()" />
        </div>
      </div>

      <ul v-if="legend.length" class="ml-auto flex flex-wrap items-center gap-1" aria-label="Règles affichées">
        <li v-for="r in legend" :key="r.id">
          <button
            type="button"
            class="flex min-h-8 items-center gap-1.5 rounded-full px-2 text-meta transition-opacity hover:bg-elevated"
            :class="hidden.has(r.id) ? 'text-dimmed line-through' : 'text-toned'"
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

    <UAlert v-if="error" color="error" variant="subtle" title="Chargement impossible" :description="error.message" />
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
        <p v-if="periodEmpty && !error" class="rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted">
          {{ mode === 'week' ? 'Rien de prévu cette semaine pour tes règles.' : 'Rien de prévu ce mois-ci pour tes règles.' }}
        </p>
        <div class="overflow-hidden rounded-card border border-default" :class="{ 'opacity-60': status === 'pending' }">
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
