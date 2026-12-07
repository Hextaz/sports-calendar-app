<script setup lang="ts">
import type { MergeOutcome } from '~/composables/useCalendars';

/**
 * One programme per person (#10): shown once to someone with several calendars
 * (older version, or a second device after login). Not dismissible: the merge
 * loses nothing, the old calendars stay served under « Anciens flux ».
 */
const { calendars, active, needsMerge, ready, merge } = useCalendars();
const route = useRoute();
const toast = useToast();

const outcome = ref<MergeOutcome | null>(null);
const merging = ref(false);

const toMerge = computed(() => calendars.value.filter((c) => !c.legacy));
const open = computed({
  get: () => route.path === '/' && ready.value && (needsMerge.value || outcome.value != null),
  set: (value) => {
    if (!value) outcome.value = null;
  },
});

const leftOut = computed(() =>
  (outcome.value?.overflow ?? []).map((o) => ({
    name: calendars.value.find((c) => c.slug === o.slug)?.name ?? o.slug,
    count: o.ruleIds.length,
  })),
);

async function run() {
  merging.value = true;
  try {
    const res = await merge();
    // SEC-14: rules left out by the cap are listed before closing; otherwise nothing more to say
    if (res.overflow.length) outcome.value = res;
    else toast.add({ title: 'Ton programme est prêt', icon: 'i-lucide-check', color: 'success' });
  } catch (err: unknown) {
    const message = (err as { data?: { statusMessage?: string } })?.data?.statusMessage ?? 'Erreur inconnue';
    toast.add({ title: 'Regroupement impossible', description: `${message}. Rien n'a été modifié, tu peux réessayer.`, color: 'error' });
  } finally {
    merging.value = false;
  }
}

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :dismissible="outcome != null"
    :close="outcome != null"
    :title="outcome ? 'Ton programme est prêt' : `On regroupe tes ${toMerge.length} calendriers en un seul programme`"
    :description="outcome ? undefined : 'Toutes tes règles au même endroit, chacune avec sa couleur et son propre flux.'"
  >
    <template #body>
      <div v-if="!outcome" class="flex flex-col gap-4">
        <ul class="divide-y divide-default rounded-lg border border-default">
          <li v-for="c in toMerge" :key="c.slug" class="flex items-center gap-3 p-3">
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium">{{ c.name }}</div>
              <div class="text-xs text-muted">{{ plural(c.config.rules.length, 'règle') }}</div>
            </div>
            <UBadge v-if="c.slug === active?.slug" color="primary" variant="subtle" label="Gardé" />
          </li>
        </ul>
        <p class="text-sm text-muted">
          Les agendas déjà abonnés continuent de recevoir les mises à jour. Les anciens calendriers restent disponibles dans « Anciens flux », depuis
          « Ajouter à mon agenda » : tu pourras les supprimer quand tu veux.
        </p>
      </div>
      <UAlert
        v-else
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Limite de 30 règles atteinte"
        :description="`Ces règles n'ont pas été ajoutées et restent dans leur ancien calendrier : ${leftOut.map((l) => `${plural(l.count, 'règle')} de « ${l.name} »`).join(', ')}. Retire des règles de ton programme, puis ajoute-les depuis « Anciens flux » (dans « Ajouter à mon agenda »).`"
      />
    </template>
    <template #footer>
      <div class="flex w-full justify-end">
        <UButton v-if="!outcome" :loading="merging" icon="i-lucide-merge" label="Regrouper" @click="run" />
        <UButton v-else label="J'ai compris" @click="open = false" />
      </div>
    </template>
  </UModal>
</template>
