<script setup lang="ts">
import { detailScore, detailWhen, durationLabel, participantInitials, phaseTag, slotName, type EventView, type RuleDisplay } from '@sc/shared';

/** Content of the match detail (docs/design/11-detail-match.png), in a popover or a bottom sheet (EventDetail). */
const props = defineProps<{ event: EventView; rules: RuleDisplay[] }>();
const emit = defineEmits<{ close: [] }>();

const ctx = injectEventDetail();

const isMatch = computed(() => props.event.kind === 'match' && props.event.slots.length >= 2);
const sides = computed(() => [...props.event.slots].sort((a, b) => a.slot - b.slot).slice(0, 2));
const score = computed(() => detailScore(props.event, ctx.antiSpoiler.value));
const phase = computed(() => {
  const t = phaseTag(props.event.tags);
  return t ? tagLabel(t) : null;
});
const heading = computed(() => [props.event.competition.name, phase.value].filter(Boolean).join(' · '));
const when = computed(() => detailWhen(props.event, new Date()));
const duration = computed(() => durationLabel(props.event));

// same badge as the list cards: nothing for a plain scheduled event
const badge = computed(() => statusBadgeProps(props.event));

const brokenLogos = reactive(new Set<string>());

/** Only this match in the user's calendar (#33): useless once it is over or cancelled. Same UID as the feeds (ICS-14). */
const canAdd = computed(() => props.event.status !== 'finished' && props.event.status !== 'cancelled');
const icsHref = computed(() => `/ics/event/${props.event.id}.ics`);

function viewRule() {
  const first = props.rules[0];
  if (!first || !ctx.viewRule) return;
  emit('close');
  ctx.viewRule(first.id);
}
</script>

<template>
  <div class="flex flex-col text-sm">
    <!-- Rules and status -->
    <div class="flex items-start gap-2 border-b border-default p-4">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <span
          v-for="r in rules"
          :key="r.id"
          class="inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold"
          :style="{ background: r.tokens.tint, color: r.tokens.ink }"
        >
          <span class="size-1.5 shrink-0 rounded-full" :style="{ background: r.tokens.base }" aria-hidden="true" />
          <span class="truncate">{{ r.label }}</span>
        </span>
        <UBadge v-if="badge" :color="badge.color" variant="subtle" size="sm" :label="badge.label" />
      </div>
      <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" aria-label="Fermer" @click="emit('close')" />
    </div>

    <!-- Competition, teams, score -->
    <div class="flex flex-col items-center gap-3 border-b border-default p-4">
      <p class="text-center text-xs text-muted">{{ heading }}</p>

      <template v-if="isMatch">
        <h2 class="sr-only">{{ sides.map(slotName).join(' contre ') }}</h2>
        <div class="grid w-full grid-cols-[1fr_auto_1fr] items-start gap-2">
          <template v-for="(s, i) in sides" :key="s.slot">
            <div class="flex min-w-0 flex-col items-center gap-1.5 text-center" :class="i === 0 ? 'order-1' : 'order-3'">
              <div
                class="flex size-14 items-center justify-center overflow-hidden rounded-xl bg-elevated text-base font-bold text-highlighted"
                :class="{ 'border border-dashed border-default bg-transparent': !s.participant }"
              >
                <img
                  v-if="s.participant?.logoUrl && !brokenLogos.has(s.participant.logoUrl)"
                  :src="s.participant.logoUrl"
                  alt=""
                  class="size-10 object-contain"
                  @error="brokenLogos.add(s.participant.logoUrl)"
                />
                <span v-else-if="s.participant" aria-hidden="true">{{ participantInitials(s.participant) }}</span>
                <UIcon v-else name="i-lucide-help-circle" class="size-5 text-dimmed" aria-hidden="true" />
              </div>
              <span class="line-clamp-2 font-semibold text-highlighted" :class="{ 'font-normal text-muted italic': !s.participant }">
                {{ s.participant?.name ?? slotName(s) }}
              </span>
            </div>
          </template>

          <div class="order-2 flex flex-col items-center gap-1 pt-3">
            <span v-if="score?.kind === 'score'" class="text-2xl font-bold text-highlighted tabular-nums">{{ score.scores.join(' – ') }}</span>
            <template v-else-if="score?.kind === 'hidden'">
              <span class="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-default px-2.5 py-1 text-xs font-semibold text-toned">
                <UIcon name="i-lucide-eye-off" class="size-3.5" aria-hidden="true" />
                Score masqué
              </span>
              <span class="text-[11px] text-muted">Anti-spoiler actif</span>
            </template>
            <span v-else class="text-sm font-semibold text-muted">vs</span>
          </div>
        </div>
      </template>
      <h2 v-else class="text-center text-base font-bold text-highlighted">{{ event.title }}</h2>
    </div>

    <!-- Facts -->
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-4">
      <dt class="text-muted">Date</dt>
      <dd class="font-medium text-highlighted">{{ when }}</dd>
      <template v-if="duration">
        <dt class="text-muted">Durée</dt>
        <dd class="font-medium text-highlighted">{{ duration }}</dd>
      </template>
      <template v-if="event.venue">
        <dt class="text-muted">Lieu</dt>
        <dd class="font-medium text-highlighted">{{ event.venue }}</dd>
      </template>
      <template v-if="rules.length">
        <dt class="text-muted">Dans tes règles</dt>
        <dd class="font-medium text-highlighted">{{ rules.map((r) => r.label).join(', ') }}</dd>
      </template>
    </dl>

    <!-- Actions -->
    <div v-if="canAdd" class="px-4 pb-2">
      <UButton
        :to="icsHref"
        external
        download
        color="neutral"
        variant="ghost"
        size="lg"
        block
        icon="i-lucide-calendar-plus"
        label="Ajouter ce match à mon agenda"
      />
    </div>
    <div v-if="event.url || (ctx.viewRule && rules.length)" class="flex gap-2 px-4 pb-4">
      <UButton
        v-if="event.url"
        :to="event.url"
        target="_blank"
        rel="noopener noreferrer"
        color="neutral"
        variant="outline"
        size="lg"
        block
        trailing-icon="i-lucide-arrow-up-right"
        label="Page du match"
        class="flex-1"
      />
      <UButton v-if="ctx.viewRule && rules.length" color="primary" variant="soft" size="lg" label="Voir la règle" :block="!event.url" @click="viewRule" />
    </div>
  </div>
</template>
