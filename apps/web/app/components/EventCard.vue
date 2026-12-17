<script setup lang="ts">
import { getDiscipline, ruleLabelIsRedundant, shortTitle, slotName, type EventView, type RuleDisplay } from '@sc/shared';

/**
 * One event of the List (#29): one line on a computer (time · teams · where), two on a phone.
 * `rules`: the programme's rules matching this event, in priority order (first = colour).
 */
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
const time = computed(() => new Date(props.event.startAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
const stream = computed(() => props.event.streams.find((s) => s.main) ?? props.event.streams[0]);
const isMatch = computed(() => props.event.kind === 'match' && sortedSlots.value.length >= 2);
/** No empty logo boxes when the source gives none (football-data, PandaScore without image…). */
const hasLogos = computed(() => sortedSlots.value.some((s) => s.participant?.logoUrl));
/** The competition line only when it says more than the series already shown (« LEC Winter » twice otherwise). */
const competition = computed(() => (props.event.competition.name !== props.event.series.name ? props.event.competition.name : null));

/** Score between the teams when the server sent one (never with anti-spoiler, applied server side). */
const score = computed(() => {
  const scores = sortedSlots.value.slice(0, 2).map((s) => s.score);
  return scores.length === 2 && scores.every((x) => x != null) ? scores.join(' – ') : null;
});
/** The rule's name only when the title does not already say it (« Karmine Corp » above « Karmine Corp – Fnatic »), */
const ruleLabel = computed(() => {
  const label = primary.value?.label;
  // nor when the series or competition says it (« Ligue des champions · Foot · Ligue des champions »)
  const said = [shortTitle(props.event), props.event.series.name, props.event.competition.name].join(' | ');
  return label && !ruleLabelIsRedundant(label, said) ? label : null;
});
const meta = computed(() => [ruleLabel.value, d.value?.shortName ?? props.event.discipline, props.event.series.name, competition.value].filter(Boolean).join(' · '));

const badge = computed(() => statusBadgeProps(props.event));

const brokenLogos = reactive(new Set<string>());
</script>

<template>
  <div
    class="flex items-center rounded-lg border"
    :class="[{ 'opacity-60': event.status === 'finished' }, cardStyle ? '' : 'border-default bg-default']"
    :style="cardStyle"
  >
    <!-- the whole card opens the match detail (#12); the stream link stays a separate control -->
    <EventDetail :event="event" :rules="rules">
      <button
        type="button"
        class="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-primary md:min-h-12"
      >
        <span class="flex w-11 shrink-0 text-sm font-semibold tabular-nums">
          <template v-if="!event.timeTbd">{{ time }}</template>
          <template v-else>
            <!-- unknown time: an icon, the « Horaire à confirmer » badge says it in words -->
            <UIcon name="i-lucide-clock-alert" class="size-4 opacity-70" aria-hidden="true" />
            <span class="sr-only">Heure à confirmer</span>
          </template>
        </span>

        <span class="flex min-w-0 flex-1 flex-col gap-0.5 md:flex-row md:items-center md:gap-4">
          <!-- teams, or the title of a session / race -->
          <span v-if="isMatch" class="flex min-w-0 items-center gap-1.5 text-sm font-semibold md:flex-1">
            <template v-for="(s, i) in sortedSlots.slice(0, 2)" :key="s.slot">
              <span v-if="i === 1" class="shrink-0 px-0.5 font-normal tabular-nums opacity-70">{{ score ?? 'vs' }}</span>
              <img
                v-if="s.participant?.logoUrl && !brokenLogos.has(s.participant.logoUrl)"
                :src="s.participant.logoUrl"
                alt=""
                loading="lazy"
                class="size-5 shrink-0 rounded-sm object-contain"
                @error="brokenLogos.add(s.participant.logoUrl)"
              />
              <span v-else-if="hasLogos" class="size-5 shrink-0 rounded-sm bg-current/10" />
              <span class="truncate" :class="{ 'font-normal italic': !s.participant }" :title="s.participant?.name ?? s.label ?? ''">{{ slotName(s) }}</span>
            </template>
          </span>
          <span v-else class="truncate text-sm font-semibold md:flex-1">{{ event.title }}</span>

          <span class="flex min-w-0 items-center gap-1.5 text-xs md:max-w-[45%] md:shrink-0 md:justify-end">
            <span class="truncate opacity-80">{{ meta }}</span>
            <span v-if="others.length" class="flex shrink-0 items-center gap-1">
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
            <UBadge v-if="badge" :color="badge.color" variant="subtle" size="sm" :label="badge.label" class="shrink-0" />
          </span>
          <span class="sr-only">, voir le détail</span>
        </span>
      </button>
    </EventDetail>

    <div v-if="stream" class="shrink-0 pr-2">
      <UButton :to="stream.url" target="_blank" rel="noopener" icon="i-lucide-tv" color="neutral" variant="ghost" size="sm" aria-label="Regarder" />
    </div>
  </div>
</template>
