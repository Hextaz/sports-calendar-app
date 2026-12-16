<script setup lang="ts">
import { eventDayKey, matchedRuleDisplays, type EventView, type FilterRule, type RuleDisplay } from '@sc/shared';

const props = defineProps<{ events: EventView[]; rules: FilterRule[]; loading?: boolean }>();

const displays = useRuleDisplays(() => props.rules);

/** Rules matching an event, in rule order: the first gives the colour, the others are shown as dots. */
function matchedRules(e: EventView): RuleDisplay[] {
  return matchedRuleDisplays(e.matchedRuleIds, displays.value);
}

function dayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  if (diff === -1) return 'Hier';
  return date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

const groups = computed(() => {
  const map = new Map<string, EventView[]>();
  for (const e of props.events) {
    // all-day (time TBD) events are stored at 00:00Z: filed under their UTC date
    const k = eventDayKey(e);
    const list = map.get(k) ?? [];
    list.push(e);
    map.set(k, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, items]) => ({
      key,
      label: dayLabel(key),
      // timed events first (by time), then "time TBD" ones
      items: items.sort((a, b) => Number(a.timeTbd) - Number(b.timeTbd) || a.startAt.localeCompare(b.startAt)),
    }));
});
</script>

<template>
  <div class="flex flex-col gap-5">
    <div v-if="loading && !events.length" class="flex flex-col gap-2">
      <USkeleton v-for="i in 5" :key="i" class="h-16 w-full" />
    </div>
    <section v-for="g in groups" :key="g.key">
      <h2 class="sticky top-(--ui-header-height) z-10 -mx-1 mb-2 bg-muted/90 px-1 md:bg-default/90 py-1 text-sm font-semibold text-toned first-letter:uppercase backdrop-blur">
        {{ g.label }}
        <span class="ml-1 font-normal text-muted">({{ g.items.length }})</span>
      </h2>
      <div class="flex flex-col gap-1.5">
        <EventCard v-for="e in g.items" :key="e.id" :event="e" :rules="matchedRules(e)" />
      </div>
    </section>
  </div>
</template>
