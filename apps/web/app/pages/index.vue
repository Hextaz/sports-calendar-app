<script setup lang="ts">
import type { FilterRule } from '@sc/shared';

const { calendars, active, ready, select } = useCalendars();
const { loggedIn } = useUserSession();
const providers = computed(() => String(useRuntimeConfig().public.authProviders || '').split(',').filter(Boolean));

const editorOpen = ref(false);
const editing = ref<'new' | 'active'>('new');
const preset = ref<{ name: string; rules: FilterRule[] } | null>(null);
const subscribeOpen = ref(false);

const PRESETS: Array<{ label: string; icon: string; rules: FilterRule[] }> = [
  { label: 'F1 sans essais libres', icon: 'i-lucide-flag', rules: [{ id: 'f1', label: 'F1 (qualifs, sprints, courses)', disciplines: ['f1'], excludeTags: ['practice', 'testing'], includeTbd: true }] },
  { label: 'Ligue des champions', icon: 'i-lucide-trophy', rules: [{ id: 'ucl', label: 'UEFA Champions League', series: ['football-cl'], includeTbd: true }] },
  { label: 'Ligue 1', icon: 'i-lucide-goal', rules: [{ id: 'fl1', label: 'Ligue 1', series: ['football-fl1'], includeTbd: true }] },
  { label: 'Top 14', icon: 'i-lucide-shield', rules: [{ id: 'top14', label: 'Top 14', series: ['rugby-top14'], includeTbd: true }] },
  { label: 'Gentle Mates', icon: 'i-lucide-gamepad-2', rules: [{ id: 'm8', label: 'Gentle Mates', organizations: ['gentle-mates'], includeTbd: true }] },
  { label: 'Karmine Corp', icon: 'i-lucide-gamepad-2', rules: [{ id: 'kc', label: 'Karmine Corp', organizations: ['karmine-corp'], includeTbd: true }] },
];

function openNew(p?: (typeof PRESETS)[number]) {
  editing.value = 'new';
  preset.value = p ? { name: p.label, rules: structuredClone(p.rules) } : null;
  editorOpen.value = true;
}

function openEdit() {
  editing.value = 'active';
  preset.value = null;
  editorOpen.value = true;
}

const tabs = computed(() => calendars.value.map((c) => ({ label: c.name, value: c.slug })));
const activeTab = computed({
  get: () => active.value?.slug,
  set: (v) => v && select(String(v)),
});
</script>

<template>
  <div>
    <ClientOnly>
      <!-- Onboarding -->
      <div v-if="ready && !calendars.length" class="flex flex-col gap-6 py-6">
        <div>
          <h1 class="text-2xl font-bold">Ton programme sport & esport, au même endroit</h1>
          <p class="mt-2 text-muted">
            F1, foot, rugby, biathlon, LoL, Rocket League, CoD… Choisis ce que tu suis, vois ce qui arrive, et abonne ton agenda. Pas besoin de compte.
          </p>
        </div>
        <div>
          <p class="mb-2 text-sm font-medium">Démarrer rapidement</p>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <UButton v-for="p in PRESETS" :key="p.label" :icon="p.icon" :label="p.label" color="neutral" variant="outline" block @click="openNew(p)" />
          </div>
        </div>
        <UButton size="lg" icon="i-lucide-plus" label="Créer mon calendrier sur mesure" class="self-start" @click="openNew()" />
        <p v-if="!loggedIn && providers.length" class="text-sm text-muted">Connecte-toi pour retrouver tes calendriers sur tous tes appareils.</p>
      </div>

      <!-- Calendars -->
      <div v-else-if="ready && active" class="flex flex-col gap-4">
        <div class="flex items-center gap-2">
          <UTabs v-if="tabs.length > 1" v-model="activeTab" :items="tabs" :content="false" size="sm" variant="link" class="min-w-0 flex-1 overflow-x-auto" />
          <h1 v-else class="flex-1 truncate text-xl font-bold">{{ active.name }}</h1>
          <UButton icon="i-lucide-plus" color="neutral" variant="ghost" aria-label="Nouveau calendrier" @click="openNew()" />
        </div>
        <div class="flex flex-wrap gap-2">
          <UButton icon="i-lucide-sliders-horizontal" color="neutral" variant="outline" size="sm" label="Modifier" @click="openEdit" />
          <UButton icon="i-lucide-calendar-plus" size="sm" label="Ajouter à mon agenda" @click="subscribeOpen = true" />
        </div>
        <Planning :key="active.slug" :config="active.config" />
        <SubscribeModal v-model:open="subscribeOpen" :slug="active.slug" :name="active.name" />
      </div>

      <template #fallback>
        <div class="flex flex-col gap-2 py-6">
          <USkeleton v-for="i in 4" :key="i" class="h-16 w-full" />
        </div>
      </template>
    </ClientOnly>

    <CalendarEditor v-model:open="editorOpen" :calendar="editing === 'active' ? active : null" :preset="preset" />
  </div>
</template>
