<script setup lang="ts">
import { filterOnlyConfig, type CalendarViewConfig, type EventView } from '@sc/shared';

const props = defineProps<{ config: CalendarViewConfig }>();

const days = ref(21);
const showPast = ref(false);
// colours and labels do not change the result: kept out of ?c= so the cache key survives them
const c = computed(() => encodeConfig(filterOnlyConfig(props.config)));

// rounded to the minute so the URL (and the CDN cache key) stays stable
function window() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  return {
    from: new Date(now - (showPast.value ? 3 * 86_400_000 : 4 * 3_600_000)).toISOString(),
    to: new Date(now + days.value * 86_400_000).toISOString(),
  };
}

const query = computed(() => ({ c: c.value, ...window() }));
const { data, status, error, refresh } = useFetch<EventView[]>('/api/events', { query, default: () => [], server: false });

const visible = computed(() => (showPast.value ? data.value : data.value.filter((e) => e.status !== 'finished' || Date.now() - new Date(e.startAt).getTime() < 3 * 3_600_000)));
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between gap-2 text-sm">
      <span class="text-muted">{{ visible.length }} événement{{ visible.length > 1 ? 's' : '' }} sur {{ days }} jours</span>
      <div class="flex items-center gap-1">
        <UButton size="xs" color="neutral" variant="ghost" :icon="showPast ? 'i-lucide-eye-off' : 'i-lucide-history'" :label="showPast ? 'Masquer les résultats' : 'Résultats récents'" @click="showPast = !showPast" />
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-refresh-cw" aria-label="Rafraîchir" :loading="status === 'pending'" @click="refresh()" />
      </div>
    </div>

    <UAlert v-if="error" color="error" variant="subtle" title="Chargement impossible" :description="error.message" />

    <EventList :events="visible" :rules="config.rules" :loading="status === 'pending'" />

    <div v-if="status !== 'pending' && !visible.length && !error" class="rounded-lg border border-dashed border-default p-8 text-center text-muted">
      Rien de prévu sur cette période pour ces règles.
    </div>

    <UButton v-if="days < 120" class="self-center" color="neutral" variant="outline" icon="i-lucide-chevrons-down" label="Voir plus loin" @click="days = Math.min(120, days + 30)" />
  </div>
</template>
