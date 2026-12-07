<script setup lang="ts">
import { getDiscipline, type EventView, type RuleDisplay } from '@sc/shared';

/** `rules`: the programme's rules matching this event, in priority order (first = colour). */
const props = defineProps<{ event: EventView; rules: RuleDisplay[] }>();

const d = computed(() => getDiscipline(props.event.discipline));
const primary = computed(() => props.rules[0]);
const others = computed(() => props.rules.slice(1));
// docs/design/README.md: tint background, ink text, base border at 25 % opacity
const cardStyle = computed(() => {
  const t = primary.value?.tokens;
  return t ? { background: t.tint, color: t.ink, borderColor: `${t.base}40` } : undefined;
});
const sortedSlots = computed(() => [...props.event.slots].sort((a, b) => a.slot - b.slot));
const time = computed(() =>
  props.event.timeTbd
    ? 'À définir'
    : new Date(props.event.startAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
);
const stream = computed(() => props.event.streams.find((s) => s.main) ?? props.event.streams[0]);
const isMatch = computed(() => props.event.kind === 'match' && sortedSlots.value.length >= 2);

const statusBadge = computed(() => {
  switch (props.event.status) {
    case 'live':
      return { label: 'En direct', color: 'error' as const };
    case 'tentative':
      return { label: 'À confirmer', color: 'warning' as const };
    case 'postponed':
      return { label: 'Reporté', color: 'warning' as const };
    case 'finished':
      return { label: 'Terminé', color: 'neutral' as const };
    default:
      return props.event.timeTbd ? { label: 'Horaire à confirmer', color: 'warning' as const } : null;
  }
});

const brokenLogos = reactive(new Set<string>());

function slotName(s: EventView['slots'][number]) {
  return s.participant?.shortName || s.participant?.name || s.label || 'TBD';
}
</script>

<template>
  <div
    class="flex gap-3 rounded-lg border p-3"
    :class="[{ 'opacity-60': event.status === 'finished' }, cardStyle ? '' : 'border-default bg-default']"
    :style="cardStyle"
  >
    <!-- unknown time: dimmed, the card colour no longer tells it apart from a real time -->
    <div class="w-14 shrink-0 text-sm font-semibold tabular-nums" :class="{ 'opacity-70': event.timeTbd }">
      {{ time }}
    </div>

    <div class="min-w-0 flex-1">
      <div class="mb-1 flex flex-wrap items-center gap-1.5 text-xs">
        <span v-if="primary" class="font-semibold">{{ primary.label }}</span>
        <span v-if="primary" aria-hidden="true">·</span>
        <span class="font-medium">{{ d?.shortName ?? event.discipline }}</span>
        <span aria-hidden="true">·</span>
        <span class="truncate">{{ event.series.name }}</span>
        <span v-if="others.length" class="flex items-center gap-1">
          <span
            v-for="r in others"
            :key="r.id"
            aria-hidden="true"
            class="size-2 rounded-full ring-1 ring-white"
            :style="{ background: r.tokens.base }"
            :title="r.label"
          />
          <span class="sr-only">Aussi dans : {{ others.map((r) => r.label).join(', ') }}</span>
        </span>
        <UBadge v-if="statusBadge" :color="statusBadge.color" variant="subtle" size="sm" :label="statusBadge.label" />
      </div>

      <div v-if="isMatch" class="flex flex-col gap-1">
        <div v-for="s in sortedSlots" :key="s.slot" class="flex items-center gap-2">
          <img
            v-if="s.participant?.logoUrl && !brokenLogos.has(s.participant.logoUrl)"
            :src="s.participant.logoUrl"
            alt=""
            loading="lazy"
            class="size-5 rounded-sm object-contain"
            @error="brokenLogos.add(s.participant.logoUrl)"
          />
          <span v-else class="size-5 rounded-sm bg-current/10" />
          <span class="truncate" :class="{ italic: !s.participant }" :title="s.participant?.name ?? s.label ?? ''">
            {{ slotName(s) }}
          </span>
          <span v-if="s.score != null" class="ml-auto font-semibold tabular-nums">{{ s.score }}</span>
        </div>
      </div>
      <div v-else class="font-medium">{{ event.title }}</div>

      <div v-if="event.kind === 'match' && event.title" class="mt-1 truncate text-xs">{{ event.competition.name }}</div>
    </div>

    <div v-if="stream" class="shrink-0 self-center">
      <UButton :to="stream.url" target="_blank" rel="noopener" icon="i-lucide-tv" color="neutral" variant="ghost" size="sm" aria-label="Regarder" />
    </div>
  </div>
</template>
