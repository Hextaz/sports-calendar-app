<script setup lang="ts">
import { dayStart, defaultMonthDay, eventDayKey, localDayKey, matchedRuleDisplays, shortTitle, type EventView, type RuleDisplay } from '@sc/shared';

/** `weeks`: rows of seven day keys covering `month` (0-based); `events` already filtered (legend). */
const props = defineProps<{ weeks: string[][]; month: number; events: EventView[]; displays: Map<string, RuleDisplay>; now: number }>();
const emit = defineEmits<{ week: [day: string] }>();

const MAX_PER_DAY = 3;
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const byDay = computed(() => {
  const map = new Map<string, EventView[]>();
  for (const e of props.events) {
    const k = eventDayKey(e);
    const list = map.get(k);
    if (list) list.push(e);
    else map.set(k, [e]);
  }
  // all-day (time TBD) first, then by time
  for (const list of map.values()) list.sort((a, b) => Number(b.timeTbd) - Number(a.timeTbd) || a.startAt.localeCompare(b.startAt));
  return map;
});

const today = computed(() => localDayKey(new Date(props.now)));
const inMonth = (d: string) => dayStart(d).getMonth() === props.month;

function rulesOf(e: EventView): RuleDisplay[] {
  return matchedRuleDisplays(e.matchedRuleIds, props.displays);
}

/** Events beyond the three shown in a day (« +N autres »). */
const extra = (d: string) => Math.max(0, (byDay.value.get(d)?.length ?? 0) - MAX_PER_DAY);
const fmtTime = (e: EventView) => (e.timeTbd ? '—' : new Date(e.startAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
/** Phone (#27): compact cells with dots, the selected day's events listed below the grid. */
const desktop = useIsDesktop();
const MAX_DOTS = 4;
const picked = ref<string | null>(null);
watch(() => props.weeks[0]?.[0], () => (picked.value = null));
const selected = computed(() => picked.value ?? defaultMonthDay(props.weeks, props.month, today.value, new Set(byDay.value.keys())));
const selectedEvents = computed(() => byDay.value.get(selected.value) ?? []);
const count = (d: string) => byDay.value.get(d)?.length ?? 0;
const dayTitle = (d: string) => dayStart(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

const dayLabel = (d: string) => dayStart(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
</script>

<template>
  <!-- Computer: three events per day, « +N autres » opens the rolling week from that day -->
  <div v-if="desktop">
    <div>
      <div class="grid grid-cols-7 border-b border-default">
        <div v-for="w in WEEKDAYS" :key="w" class="px-2.5 py-2 text-meta font-medium text-muted">{{ w }}</div>
      </div>
      <div v-for="(week, i) in weeks" :key="i" class="grid grid-cols-7 border-b border-muted last:border-b-0">
        <div
          v-for="d in week"
          :key="d"
          class="flex min-h-28 min-w-0 flex-col gap-0.5 border-l border-muted p-1.5 first:border-l-0"
          :class="{ 'bg-muted/60': !inMonth(d) }"
        >
          <button
            type="button"
            class="mb-0.5 flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums hover:bg-elevated"
            :class="d === today ? 'bg-primary text-inverted hover:bg-primary' : inMonth(d) ? 'text-highlighted' : 'text-dimmed'"
            :aria-label="`Semaine du ${dayLabel(d)}`"
            :aria-current="d === today ? 'date' : undefined"
            @click="emit('week', d)"
          >
            {{ dayStart(d).getDate() }}
          </button>
          <EventDetail v-for="e in (byDay.get(d) ?? []).slice(0, MAX_PER_DAY)" :key="e.id" :event="e" :rules="rulesOf(e)">
            <button
              type="button"
              class="flex min-w-0 items-center gap-1.5 rounded px-1 text-left text-xs hover:bg-elevated"
              :class="{ 'opacity-50': e.status === 'finished' }"
              :title="shortTitle(e)"
            >
              <span class="size-2 shrink-0 rounded-full" :style="{ background: rulesOf(e)[0]?.tokens.base ?? '#94A3B8' }" aria-hidden="true" />
              <span class="shrink-0 text-muted tabular-nums">{{ fmtTime(e) }}</span>
              <span class="truncate text-default">{{ shortTitle(e) }}</span>
            </button>
          </EventDetail>
          <button
            v-if="extra(d)"
            type="button"
            class="self-start px-1 text-xs font-semibold text-primary hover:underline"
            @click="emit('week', d)"
          >
            +{{ extra(d) }} autre{{ extra(d) > 1 ? 's' : '' }}
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- Phone (#27): no sideways scroll, a dot per event, tap a day to list it below -->
  <div v-else>
    <div class="grid grid-cols-7 border-b border-default">
      <div v-for="w in WEEKDAYS" :key="w" class="py-2 text-center text-xs font-medium text-muted">{{ w.charAt(0) }}<span class="sr-only">{{ w.slice(1) }}</span></div>
    </div>
    <div v-for="(week, i) in weeks" :key="i" class="grid grid-cols-7">
      <button
        v-for="d in week"
        :key="d"
        type="button"
        class="flex min-h-14 flex-col items-center gap-1 pt-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        :class="{ 'bg-muted/60': !inMonth(d) }"
        :aria-pressed="d === selected"
        :aria-current="d === today ? 'date' : undefined"
        :aria-label="`${dayTitle(d)}, ${count(d) ? `${count(d)} événement${count(d) > 1 ? 's' : ''}` : 'rien de prévu'}`"
        @click="picked = d"
      >
        <span
          class="flex size-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums"
          :class="[
            d === today ? 'bg-primary text-inverted' : d === selected ? 'bg-primary/10 text-primary ring-1 ring-primary/40' : inMonth(d) ? 'text-highlighted' : 'text-dimmed',
          ]"
        >
          {{ dayStart(d).getDate() }}
        </span>
        <span class="flex h-2 items-center gap-0.5" aria-hidden="true">
          <span
            v-for="e in (byDay.get(d) ?? []).slice(0, MAX_DOTS)"
            :key="e.id"
            class="size-1.5 rounded-full"
            :class="{ 'opacity-40': e.status === 'finished' }"
            :style="{ background: rulesOf(e)[0]?.tokens.base ?? '#94A3B8' }"
          />
          <span v-if="count(d) > MAX_DOTS" class="text-[9px] leading-none font-bold text-muted">+</span>
        </span>
      </button>
    </div>

    <section class="flex flex-col gap-1.5 border-t border-default p-3" aria-live="polite">
      <h3 class="text-sm font-semibold text-toned first-letter:uppercase">
        {{ dayTitle(selected) }}
        <span class="ml-1 font-normal text-muted">({{ selectedEvents.length }})</span>
      </h3>
      <EventCard v-for="e in selectedEvents" :key="e.id" :event="e" :rules="rulesOf(e)" />
      <p v-if="!selectedEvents.length" class="py-3 text-center text-sm text-muted">Rien de prévu ce jour-là.</p>
    </section>
  </div>
</template>
