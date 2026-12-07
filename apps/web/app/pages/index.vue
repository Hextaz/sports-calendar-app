<script setup lang="ts">
import type { FilterRule } from '@sc/shared';

const { calendars, active, ready, select } = useCalendars();
const { loggedIn } = useUserSession();
const providers = computed(() => String(useRuntimeConfig().public.authProviders || '').split(',').filter(Boolean));

const { openNew, openEdit } = usePanels();

// On mobile the left column is hidden: the calendar switch lives in the page header.
const calendarItems = computed(() => calendars.value.map((c) => ({ label: c.name, value: c.slug })));
const activeSlug = computed({
  get: () => active.value?.slug,
  set: (v) => v && select(String(v)),
});

const PRESETS: Array<{ label: string; icon: string; rules: FilterRule[] }> = [
  { label: 'F1 sans essais libres', icon: 'i-lucide-flag', rules: [{ id: 'f1', label: 'F1 (qualifs, sprints, courses)', disciplines: ['f1'], excludeTags: ['practice', 'testing'], includeTbd: true }] },
  { label: 'Ligue des champions', icon: 'i-lucide-trophy', rules: [{ id: 'ucl', label: 'UEFA Champions League', series: ['football-cl'], includeTbd: true }] },
  { label: 'Ligue 1', icon: 'i-lucide-goal', rules: [{ id: 'fl1', label: 'Ligue 1', series: ['football-fl1'], includeTbd: true }] },
  { label: 'Top 14', icon: 'i-lucide-shield', rules: [{ id: 'top14', label: 'Top 14', series: ['rugby-top14'], includeTbd: true }] },
  { label: 'Gentle Mates', icon: 'i-lucide-gamepad-2', rules: [{ id: 'm8', label: 'Gentle Mates', organizations: ['gentle-mates'], includeTbd: true }] },
  { label: 'Karmine Corp', icon: 'i-lucide-gamepad-2', rules: [{ id: 'kc', label: 'Karmine Corp', organizations: ['karmine-corp'], includeTbd: true }] },
];

function startFrom(p: (typeof PRESETS)[number]) {
  openNew({ name: p.label, rules: p.rules });
}
</script>

<template>
  <div>
    <ClientOnly>
      <!-- Onboarding -->
      <section v-if="ready && !calendars.length" class="flex flex-col gap-6 rounded-card border border-default bg-default p-5 md:p-8">
        <div>
          <h1 class="text-2xl font-bold">Ton programme sport & esport, au même endroit</h1>
          <p class="mt-2 text-muted">
            F1, foot, rugby, biathlon, LoL, Rocket League, CoD… Choisis ce que tu suis, vois ce qui arrive, et abonne ton agenda. Pas besoin de compte.
          </p>
        </div>
        <div>
          <p class="mb-2 text-sm font-medium">Démarrer rapidement</p>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <UButton v-for="p in PRESETS" :key="p.label" :icon="p.icon" :label="p.label" color="neutral" variant="outline" block @click="startFrom(p)" />
          </div>
        </div>
        <UButton size="lg" icon="i-lucide-plus" label="Créer mon calendrier sur mesure" class="self-start" @click="openNew()" />
        <p v-if="!loggedIn && providers.length" class="text-sm text-muted">Connecte-toi pour retrouver tes calendriers sur tous tes appareils.</p>
      </section>

      <!-- Current programme (Semaine / Mois arrive with #11) -->
      <section v-else-if="ready && active" class="rounded-card border border-default bg-default p-4 md:p-5">
        <div class="mb-4 flex items-center gap-2">
          <h1 class="min-w-0 flex-1 truncate text-xl font-bold text-highlighted" :class="{ 'max-md:hidden': calendars.length > 1 }">{{ active.name }}</h1>
          <USelect v-if="calendars.length > 1" v-model="activeSlug" :items="calendarItems" size="lg" class="min-w-0 flex-1 md:hidden" aria-label="Calendrier affiché" />
          <div class="flex gap-1 md:hidden">
            <UButton icon="i-lucide-sliders-horizontal" color="neutral" variant="outline" size="lg" square aria-label="Modifier le calendrier" @click="openEdit" />
            <UButton icon="i-lucide-plus" color="neutral" variant="ghost" size="lg" square aria-label="Nouveau calendrier" @click="openNew()" />
          </div>
        </div>
        <Planning :key="active.slug" :config="active.config" />
      </section>

      <template #fallback>
        <div class="flex flex-col gap-2 py-6">
          <USkeleton v-for="i in 4" :key="i" class="h-16 w-full" />
        </div>
      </template>
    </ClientOnly>
  </div>
</template>
