<script setup lang="ts">
import { describeRule, describeRuleKind, ruleColor } from '@sc/shared';

const { active, ready, save } = useCalendars();
const { openNew, openEdit, subscribeOpen } = usePanels();
const { hiddenRules, toggleRule } = usePlanningView();
const hidden = computed(() => (active.value ? hiddenRules(active.value.slug) : new Set<string>()));
const toast = useToast();

const { data: disciplines } = useDisciplines();
const names = computed(() => ({ disciplines: Object.fromEntries((disciplines.value ?? []).map((d) => [d.slug, d.name])) }));

const savingSpoiler = ref(false);
async function setAntiSpoiler(value: boolean) {
  const cal = active.value;
  if (!cal) return;
  savingSpoiler.value = true;
  try {
    await save({ slug: cal.slug, name: cal.name, color: cal.color, config: { ...cal.config, antiSpoiler: value } });
  } catch {
    toast.add({ title: "Impossible d'enregistrer", description: 'Le mode anti-spoiler est inchangé.', color: 'error' });
  } finally {
    savingSpoiler.value = false;
  }
}
</script>

<template>
  <aside class="flex flex-col gap-4" aria-label="Ce que je suis">
    <ClientOnly>
      <template v-if="ready && active">
        <section class="rounded-card border border-default bg-default p-4">
          <div class="mb-3 flex items-center justify-between gap-2">
            <h2 class="section-title">Ce que je suis</h2>
            <UButton size="sm" variant="ghost" icon="i-lucide-plus" label="Ajouter" class="-mr-2" @click="openEdit({ addRule: true })" />
          </div>

          <ul class="flex flex-col">
            <li v-for="(r, i) in active.config.rules" :key="r.id" class="flex items-center gap-2.5 py-2">
              <!-- unchecked: hidden in the app only, the feeds are unchanged -->
              <button
                type="button"
                role="checkbox"
                :aria-checked="!hidden.has(r.id)"
                :aria-label="`Afficher ${describeRule(r, names)}`"
                class="flex size-5 shrink-0 items-center justify-center rounded-md border-2 text-white"
                :style="hidden.has(r.id) ? { borderColor: ruleColor(r, i) } : { background: ruleColor(r, i), borderColor: ruleColor(r, i) }"
                @click="toggleRule(active.slug, r.id)"
              >
                <UIcon v-if="!hidden.has(r.id)" name="i-lucide-check" class="size-3.5" />
              </button>
              <div class="min-w-0 flex-1" :class="{ 'opacity-60': hidden.has(r.id) }">
                <div class="truncate text-sm font-semibold text-highlighted">{{ describeRule(r, names) }}</div>
                <div class="truncate text-xs text-muted">{{ describeRuleKind(r, names) }}</div>
              </div>
            </li>
          </ul>

          <p class="mt-1 text-meta text-muted">Décocher masque une règle ici, sans toucher à tes abonnements.</p>

          <div class="mt-3 flex flex-wrap gap-2 border-t border-muted pt-3">
            <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-sliders-horizontal" label="Modifier" @click="openEdit()" />
          </div>
        </section>

        <section class="rounded-card border border-default bg-default p-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="text-sm font-semibold text-highlighted">Anti-spoiler</h2>
              <p class="mt-0.5 text-meta text-muted">Masque les scores, ici et dans l'agenda.</p>
            </div>
            <USwitch :model-value="active.config.antiSpoiler" :loading="savingSpoiler" :disabled="savingSpoiler" aria-label="Mode anti-spoiler" @update:model-value="setAntiSpoiler" />
          </div>
          <div class="mt-3 border-t border-muted pt-3">
            <h2 class="text-sm font-semibold text-highlighted">Flux .ics</h2>
            <p class="mt-0.5 text-meta text-muted">Ton agenda se met à jour tout seul quand les horaires changent.</p>
            <UButton size="sm" variant="link" label="Gérer les abonnements" class="mt-1 px-0" @click="subscribeOpen = true" />
          </div>
        </section>
      </template>

      <section v-else-if="ready" class="rounded-card border border-default bg-default p-4">
        <h2 class="section-title mb-2">Ce que je suis</h2>
        <p class="text-meta text-muted">Rien pour l'instant. Ajoute une équipe, une compétition ou un sport pour composer ton programme.</p>
        <UButton size="sm" icon="i-lucide-plus" label="Ajouter" class="mt-3" @click="openNew()" />
      </section>

      <template #fallback>
        <div class="flex flex-col gap-3 rounded-card border border-default bg-default p-4">
          <USkeleton class="h-4 w-32" />
          <USkeleton v-for="i in 3" :key="i" class="h-9 w-full" />
        </div>
      </template>
    </ClientOnly>
  </aside>
</template>
