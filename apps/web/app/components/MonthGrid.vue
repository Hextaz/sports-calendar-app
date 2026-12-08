<script setup lang="ts">
import { dayStart, eventDayKey, localDayKey, matchedRuleDisplays, shortTitle, type EventView, type RuleDisplay } from '@sc/shared';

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
const dayLabel = (d: string) => dayStart(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
</script>

<template>
  <div class="overflow-x-auto">
    <div class="min-w-[640px]">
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
          <EventPopover v-for="e in (byDay.get(d) ?? []).slice(0, MAX_PER_DAY)" :key="e.id" :event="e" :rules="rulesOf(e)">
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
          </EventPopover>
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
</template>
