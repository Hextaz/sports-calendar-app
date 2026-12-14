<script setup lang="ts">
import {
  clampToRange,
  computeHourRange,
  dayStart,
  estimatedEnd,
  eventDayKey,
  layoutDay,
  localDayKey,
  matchedRuleDisplays,
  shortTitle,
  splitAtMidnight,
  statusBadge,
  type ClampedSegment,
  type EventView,
  type LaidOutSegment,
  type RuleDisplay,
} from '@sc/shared';

/** `days`: 3 to 7 consecutive days. `events`: already filtered (legend), any day; only those of `days` are shown. */
const props = defineProps<{ days: string[]; events: EventView[]; displays: Map<string, RuleDisplay>; now: number; antiSpoiler: boolean }>();

const MIN_SLOT_MIN = 30;
/** Height of an hour: the grid fills the screen below it, between these bounds (then the page scrolls). */
const MIN_HOUR_PX = 56;
const MAX_HOUR_PX = 140;
/**
 * What a slot shows depends on its height (px), never a line cut in half:
 * one line « 18:00 Lens – PSG », then time + title, then + detail, then a title on two lines.
 */
const FITS = { timeAndTitle: 46, detail: 60, twoLineTitle: 78 } as const;
/** Finished events are greyed out: neutral background, text and border of docs/design/README.md. */
const FINISHED = { background: '#F1F5F9', color: '#64748B', borderColor: '#E2E8F0' } as const;

const daySet = computed(() => new Set(props.days));

/** PRE-04: time-TBD events in the « Heure à confirmer » row, never at 00:00. */
const tbdByDay = computed(() => {
  const map = new Map<string, EventView[]>();
  for (const e of props.events) {
    const k = eventDayKey(e);
    if (!e.timeTbd || !daySet.value.has(k)) continue;
    const list = map.get(k);
    if (list) list.push(e);
    else map.set(k, [e]);
  }
  return map;
});

/** PRE-01: events cut at midnight, only the parts falling in the displayed week. */
const segments = computed(() => props.events.flatMap(splitAtMidnight).filter((s) => daySet.value.has(s.day)));
const range = computed(() => computeHourRange(segments.value));
const hours = computed(() => Array.from({ length: range.value.endHour - range.value.startHour }, (_, i) => range.value.startHour + i));

const byDay = computed(() => {
  const clamped = clampToRange(segments.value, range.value);
  const map = new Map<string, Array<ClampedSegment & LaidOutSegment>>();
  for (const d of props.days) map.set(d, layoutDay(clamped.filter((s) => s.day === d), MIN_SLOT_MIN));
  return map;
});

const columns = computed(() => ({ gridTemplateColumns: `56px repeat(${props.days.length}, minmax(0, 1fr))` }));

const desktop = useIsDesktop();
const grid = useTemplateRef<HTMLElement>('grid');
const hourPx = ref(MIN_HOUR_PX);
/** Spread the hours over the height left on screen (page padding, or the bottom bar on a phone, below). */
function fit() {
  const el = grid.value;
  if (!el || !hours.value.length) return;
  const top = el.getBoundingClientRect().top + window.scrollY;
  const below = desktop.value ? 40 : 96;
  const fitted = Math.floor((window.innerHeight - top - below) / hours.value.length);
  hourPx.value = Math.min(MAX_HOUR_PX, Math.max(MIN_HOUR_PX, fitted));
}
let observer: ResizeObserver | undefined;
onMounted(() => {
  fit();
  // the content above the grid (alerts, « Heure à confirmer » row, wrapped legend) moves it down
  observer = new ResizeObserver(() => fit());
  observer.observe(document.body);
  window.addEventListener('resize', fit);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener('resize', fit);
});
watch(() => hours.value.length, () => nextTick(fit));

const today = computed(() => localDayKey(new Date(props.now)));
const nowTop = computed(() => {
  const d = new Date(props.now);
  const min = d.getHours() * 60 + d.getMinutes() - range.value.startHour * 60;
  return min >= 0 && min <= hours.value.length * 60 ? (min / 60) * hourPx.value : null;
});

function rulesOf(e: EventView): RuleDisplay[] {
  return matchedRuleDisplays(e.matchedRuleIds, props.displays);
}

function slotHeight(s: LaidOutSegment): number {
  return (Math.max(s.endMin - s.startMin, MIN_SLOT_MIN) / 60) * hourPx.value - 2;
}

function slotStyle(s: LaidOutSegment) {
  const top = ((s.startMin - range.value.startHour * 60) / 60) * hourPx.value;
  const height = slotHeight(s) + 2;
  const t = rulesOf(s.event)[0]?.tokens;
  const colours = s.event.status === 'finished' || !t ? FINISHED : { background: t.tint, color: t.ink, borderColor: `${t.base}40` };
  return {
    top: `${top}px`,
    height: `${height - 2}px`,
    left: `calc(${(s.lane / s.lanes) * 100}% + 2px)`,
    width: `calc(${100 / s.lanes}% - 4px)`,
    ...colours,
  };
}

function chipStyle(e: EventView) {
  const t = rulesOf(e)[0]?.tokens;
  return e.status === 'finished' || !t ? FINISHED : { background: t.tint, color: t.ink, borderColor: t.base };
}

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

function detail(e: EventView): string {
  if (e.status === 'finished') {
    const scores = e.slots.map((s) => s.score);
    if (scores.length >= 2 && scores.every((s) => s != null)) return `Terminé · ${scores.join(' – ')}`;
    return props.antiSpoiler ? 'Terminé · score masqué' : 'Terminé';
  }
  // live, tentative (« À confirmer », like the list) or postponed; otherwise where it is played
  return statusBadge(e)?.label ?? (e.kind === 'match' ? e.competition.name : e.series.name);
}

/** Time line of a slot: start, or « suite » / « jusqu'à 00:30 » for the end of a match started the day before. */
function when(s: ClampedSegment): string {
  if (!s.continuesBefore) return fmtTime(s.event.startAt);
  return s.clipped ? `jusqu'à ${fmtTime(estimatedEnd(s.event).toISOString())}` : 'suite';
}

function label(s: ClampedSegment): string {
  return [when(s), shortTitle(s.event), detail(s.event)].join(', ');
}

const headerFmt = (d: string, opts: Intl.DateTimeFormatOptions) => dayStart(d).toLocaleDateString('fr-FR', opts);
</script>

<template>
  <div>
    <!-- Day headers, kept under the page header while the grid scrolls with the page -->
    <div class="sticky top-(--ui-header-height) z-20 border-b border-default bg-default">
      <div class="grid" :style="columns">
        <div />
        <div v-for="d in days" :key="d" class="flex items-center justify-center gap-1.5 py-2 text-sm">
          <span class="text-muted first-letter:uppercase">{{ headerFmt(d, { weekday: 'short' }).replace('.', '') }}</span>
          <span
            class="flex size-7 items-center justify-center rounded-full font-semibold tabular-nums"
            :class="d === today ? 'bg-primary text-inverted' : 'text-highlighted'"
            :aria-current="d === today ? 'date' : undefined"
          >
            {{ headerFmt(d, { day: 'numeric' }) }}
          </span>
        </div>
      </div>

      <!-- « Heure à confirmer » row (PRE-04) -->
      <div v-if="tbdByDay.size" class="grid border-t border-muted" :style="columns">
        <div class="flex items-center justify-end px-1.5 text-right text-[11px] leading-tight text-muted">Heure à confirmer</div>
        <div v-for="d in days" :key="d" class="flex min-w-0 flex-col gap-1 border-l border-muted p-1">
          <EventDetail v-for="e in tbdByDay.get(d) ?? []" :key="e.id" :event="e" :rules="rulesOf(e)">
            <button
              type="button"
              class="truncate rounded-md border border-dashed px-1.5 py-1 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary"
              :style="chipStyle(e)"
              :title="shortTitle(e)"
            >
              {{ shortTitle(e) }}
            </button>
          </EventDetail>
        </div>
      </div>
    </div>

    <!-- Hour grid -->
    <div ref="grid" class="relative grid" :style="{ ...columns, height: `${hours.length * hourPx}px` }">
      <div class="relative">
        <span
          v-for="(h, i) in hours"
          :key="h"
          class="absolute right-2 -translate-y-1/2 text-xs text-muted tabular-nums"
          :style="{ top: `${i * hourPx}px` }"
          :class="{ 'translate-y-0.5': i === 0 }"
        >
          {{ String(h).padStart(2, '0') }}:00
        </span>
      </div>
      <div
        v-for="d in days"
        :key="d"
        class="relative border-l border-muted"
        :class="{ 'bg-primary/[0.03]': d === today }"
        :style="{ backgroundImage: `repeating-linear-gradient(to bottom, var(--ui-border-muted) 0 1px, transparent 1px ${hourPx}px)` }"
      >
        <EventDetail v-for="s in byDay.get(d) ?? []" :key="`${s.event.id}-${s.day}`" :event="s.event" :rules="rulesOf(s.event)">
          <button
            type="button"
            class="absolute flex flex-col overflow-hidden rounded-slot border px-2 py-1 text-left text-xs leading-snug transition-shadow hover:z-10 hover:shadow-float focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-primary"
            :class="{ 'rounded-t-none border-t-dashed': s.continuesBefore, 'rounded-b-none border-b-dashed': s.continuesAfter }"
            :style="slotStyle(s)"
            :aria-label="label(s)"
          >
            <!-- short slot: « 18:00 Lens – PSG » on one line -->
            <span v-if="slotHeight(s) < FITS.timeAndTitle" class="flex min-w-0 items-baseline gap-1.5">
              <span class="shrink-0 tabular-nums opacity-80">{{ when(s) }}</span>
              <span class="truncate text-[13px] font-semibold">{{ shortTitle(s.event) }}</span>
            </span>
            <template v-else>
              <span class="flex min-w-0 items-center gap-1 tabular-nums opacity-80">
                <UIcon v-if="s.continuesBefore" name="i-lucide-corner-left-down" class="size-3 shrink-0" />
                <span class="truncate">{{ when(s) }}</span>
                <span
                  v-for="r in rulesOf(s.event).slice(1)"
                  :key="r.id"
                  aria-hidden="true"
                  class="size-1.5 shrink-0 rounded-full"
                  :style="{ background: r.tokens.base }"
                />
              </span>
              <span class="text-[13px] font-semibold" :class="slotHeight(s) >= FITS.twoLineTitle ? 'line-clamp-2 break-words' : 'truncate'">
                {{ shortTitle(s.event) }}
              </span>
              <span v-if="slotHeight(s) >= FITS.detail" class="truncate opacity-80">{{ detail(s.event) }}</span>
            </template>
            <UIcon v-if="s.continuesAfter" name="i-lucide-corner-right-down" class="absolute right-1 bottom-0.5 size-3 opacity-70" aria-hidden="true" />
          </button>
        </EventDetail>

        <!-- « now » line -->
        <div v-if="d === today && nowTop !== null" class="pointer-events-none absolute inset-x-0 z-10" :style="{ top: `${nowTop}px` }" aria-hidden="true">
          <div class="relative h-0.5 bg-primary"><span class="absolute -top-1 -left-1 size-2.5 rounded-full bg-primary" /></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.border-t-dashed {
  border-top-style: dashed;
}
.border-b-dashed {
  border-bottom-style: dashed;
}
</style>
