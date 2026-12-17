<script setup lang="ts">
import { countdownLabel, matchedRuleDisplays, shortTitle, type EventView, type RuleDisplay } from '@sc/shared';

/**
 * « En direct » then « À suivre » above the planning (#32, PRE-16). No score (anti-spoiler): the
 * detail opened from here applies the view's setting. Hidden when there is nothing within 24 h.
 */
const props = defineProps<{ live: EventView[]; next: EventView | null; now: number; displays: ReadonlyMap<string, RuleDisplay> }>();

/** At most 3 live matches named, the others counted (a big evening of esport). */
const LIVE_SHOWN = 3;
const liveShown = computed(() => props.live.slice(0, LIVE_SHOWN));
const liveMore = computed(() => props.live.length - liveShown.value.length);

function rulesOf(e: EventView): RuleDisplay[] {
  return matchedRuleDisplays(e.matchedRuleIds, props.displays);
}
function colorOf(e: EventView): string | undefined {
  return rulesOf(e)[0]?.tokens.base;
}
function timeOf(e: EventView): string {
  return new Date(e.startAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
</script>

<template>
  <section v-if="live.length || next" class="flex flex-wrap items-center gap-2" aria-label="En direct et à suivre">
    <EventDetail v-for="e in liveShown" :key="e.id" :event="e" :rules="rulesOf(e)">
      <button
        type="button"
        class="flex min-h-9 max-w-full items-center gap-2 rounded-full border border-default bg-default px-3 text-sm hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span class="size-2 shrink-0 animate-pulse rounded-full bg-error" aria-hidden="true" />
        <span class="font-semibold text-error">En direct</span>
        <span class="size-2 shrink-0 rounded-full" :style="{ background: colorOf(e) }" aria-hidden="true" />
        <span class="truncate font-medium text-highlighted">{{ shortTitle(e) }}</span>
      </button>
    </EventDetail>
    <span v-if="liveMore > 0" class="text-meta text-muted">+ {{ liveMore }} en direct</span>

    <EventDetail v-if="next" :event="next" :rules="rulesOf(next)">
      <button
        type="button"
        class="flex min-h-9 max-w-full items-center gap-2 rounded-full border border-default bg-default px-3 text-sm hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span class="font-semibold text-toned">À suivre</span>
        <span class="size-2 shrink-0 rounded-full" :style="{ background: colorOf(next) }" aria-hidden="true" />
        <span class="truncate font-medium text-highlighted">{{ shortTitle(next) }}</span>
        <span class="shrink-0 text-muted tabular-nums">{{ timeOf(next) }} · {{ countdownLabel(Date.parse(next.startAt), now) }}</span>
      </button>
    </EventDetail>
  </section>
</template>
