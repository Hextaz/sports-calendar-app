<script setup lang="ts">
import { isSearchable, type FilterRule } from '@sc/shared';

const { active, ready } = useCalendars();
const { loggedIn, providers } = useAccount();

const { openNew, openEdit, openExplorer, editorOpen, explorerQuery } = usePanels();

/** « Ou démarre avec » (docs/design/03): ready-made rules, each with its palette colour. */
const PRESETS: Array<{ label: string; kind: string; rules: FilterRule[] }> = [
  { label: 'F1 sans essais libres', kind: 'Qualifs, sprints, courses', rules: [{ id: 'f1', label: 'F1 hors essais', color: '#DC2626', disciplines: ['f1'], excludeTags: ['practice', 'testing'], includeTbd: true }] },
  { label: 'Ligue des champions', kind: 'Football', rules: [{ id: 'ucl', label: 'Ligue des champions', color: '#7C3AED', series: ['football-cl'], includeTbd: true }] },
  { label: 'Ligue 1', kind: 'Football', rules: [{ id: 'fl1', label: 'Ligue 1', color: '#2563EB', series: ['football-fl1'], includeTbd: true }] },
  { label: 'Top 14', kind: 'Rugby', rules: [{ id: 'top14', label: 'Top 14', color: '#059669', series: ['rugby-top14'], includeTbd: true }] },
  { label: 'Gentle Mates', kind: 'Club esport', rules: [{ id: 'm8', label: 'Gentle Mates', color: '#DB2777', organizations: ['gentle-mates'], includeTbd: true }] },
  { label: 'Karmine Corp', kind: 'Club esport', rules: [{ id: 'kc', label: 'Karmine Corp', color: '#D97706', organizations: ['karmine-corp'], includeTbd: true }] },
];

/**
 * Typing here opens the explorer on its results (from 2 characters), the typing goes on there.
 * Until the explorer's field takes the focus, the letters still typed here follow it (`handedOff`);
 * the field is emptied once it loses the focus.
 */
const search = ref('');
const typed = useDebounced(search, 300);
const handedOff = ref(false);
function searchCatalog(q: string) {
  if (handedOff.value || !isSearchable(q)) return;
  handedOff.value = true;
  openExplorer(q);
}
watch(typed, searchCatalog);
watch(search, (q) => {
  if (handedOff.value && editorOpen.value) explorerQuery.value = q;
});
function endHandOff() {
  if (!handedOff.value) return;
  handedOff.value = false;
  search.value = '';
}
watch(editorOpen, (isOpen) => {
  if (!isOpen) endHandOff();
});

function startFrom(p: (typeof PRESETS)[number]) {
  openNew({ name: p.label, rules: p.rules });
}
</script>

<template>
  <div>
    <ClientOnly>
      <!-- Onboarding (docs/design/03) -->
      <section v-if="ready && !active" class="mx-auto flex max-w-3xl flex-col gap-6 rounded-dialog border border-default bg-default p-5 shadow-float md:mt-6 md:p-8">
        <div>
          <h1 class="text-2xl font-bold text-highlighted">Ton programme sport & esport, au même endroit</h1>
          <p class="mt-2 text-toned">Choisis ce que tu suis, vois ce qui arrive, et abonne ton agenda. Pas besoin de compte.</p>
        </div>
        <UInput
          v-model="search"
          size="xl"
          icon="i-lucide-search"
          placeholder="Une équipe, un club, une compétition…"
          aria-label="Rechercher une équipe, un club, une compétition ou un sport"
          :maxlength="80"
          class="w-full"
          @keydown.enter.prevent="searchCatalog(search)"
          @blur="endHandOff"
        />
        <div>
          <p class="mb-2 text-meta font-semibold text-toned">Ou démarre avec</p>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            <button
              v-for="p in PRESETS"
              :key="p.label"
              type="button"
              class="flex min-h-14 items-start gap-3 rounded-card border border-default bg-default p-3 text-left hover:border-accented focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              @click="startFrom(p)"
            >
              <span class="mt-1 size-3 shrink-0 rounded-sm" :style="{ background: p.rules[0]?.color }" aria-hidden="true" />
              <span class="min-w-0">
                <span class="block truncate text-sm font-semibold text-highlighted">{{ p.label }}</span>
                <span class="block truncate text-xs text-muted">{{ p.kind }}</span>
              </span>
            </button>
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <UButton size="lg" label="Parcourir tout le catalogue" @click="openExplorer()" />
          <span class="text-meta text-muted">F1, foot, rugby, biathlon, LoL, Valorant, CS2, RL, CoD…</span>
        </div>
        <p v-if="!loggedIn && providers.length" class="text-sm text-muted">Connecte-toi pour retrouver ton programme sur tous tes appareils.</p>
        <!-- programme deleted but old feeds left: still reachable -->
        <LegacyFeeds />
      </section>

      <!-- Current programme: week, month or list (#11) -->
      <!-- a card on a computer; on a phone the page itself, no card inside the page (more room for the grid) -->
      <section v-else-if="ready && active" class="md:rounded-card md:border md:border-default md:bg-default md:p-5">
        <!-- phone: name and actions on their own line; computer: the name joins the toolbar (#30) -->
        <div class="mb-3 flex items-center gap-2 md:hidden">
          <h1 class="min-w-0 flex-1 truncate text-lg font-bold text-highlighted">{{ active.name }}</h1>
          <div class="flex gap-1">
            <UButton icon="i-lucide-sliders-horizontal" color="neutral" variant="outline" size="lg" square aria-label="Modifier mon programme" @click="openEdit()" />
            <UButton icon="i-lucide-plus" color="neutral" variant="ghost" size="lg" square aria-label="Ajouter une règle" @click="openEdit({ addRule: true })" />
          </div>
        </div>
        <Planning :key="active.slug" :config="active.config" :slug="active.slug" editable sidebar-filters>
          <template #toolbar-start>
            <h1 class="hidden max-w-60 truncate text-xl font-bold text-highlighted md:block" :title="active.name">{{ active.name }}</h1>
          </template>
        </Planning>
      </section>

      <template #fallback>
        <div class="flex flex-col gap-2 py-6">
          <USkeleton v-for="i in 4" :key="i" class="h-16 w-full" />
        </div>
      </template>
    </ClientOnly>
  </div>
</template>
