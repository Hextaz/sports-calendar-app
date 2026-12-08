<script setup lang="ts">
import type { CalendarViewConfig } from '@sc/shared';

definePageMeta({ layout: 'plain' });

const route = useRoute();
const slug = computed(() => String(route.params.slug));
const { data: view, error } = await useFetch<{ slug: string; name: string; color: string | null; config: CalendarViewConfig; isOwner: boolean }>(
  () => `/api/views/${slug.value}`,
);

const { calendars, addToProgramme, load } = useCalendars();
const subscribeOpen = ref(false);
const toast = useToast();

onMounted(load);
const alreadyMine = computed(() => calendars.value.some((c) => c.slug === slug.value));

const adding = ref(false);

/** One programme per person (#10): the shared rules join mine instead of creating a second calendar. */
async function keep() {
  if (!view.value) return;
  adding.value = true;
  try {
    const { added, overflow } = await addToProgramme(view.value);
    const left = overflow.reduce((n, o) => n + o.ruleIds.length, 0);
    if (left) {
      // SEC-14: never a silent loss, the shared calendar itself is unchanged
      toast.add({
        title: `${left} règle${left > 1 ? 's' : ''} non ajoutée${left > 1 ? 's' : ''}`,
        description: 'Ton programme a atteint la limite de 30 règles. Retire-en pour ajouter les autres depuis ce lien.',
        color: 'warning',
        duration: 0,
      });
    } else if (added) {
      toast.add({ title: 'Ajouté à ton programme', color: 'success' });
    } else {
      toast.add({ title: 'Ces règles sont déjà dans ton programme' });
    }
    await navigateTo('/');
  } catch (err: unknown) {
    const message = (err as { data?: { statusMessage?: string } })?.data?.statusMessage ?? 'Erreur inconnue';
    toast.add({ title: "Impossible d'ajouter", description: message, color: 'error' });
  } finally {
    adding.value = false;
  }
}

useSeoMeta({ title: () => (view.value ? `${view.value.name} · Sports Calendar` : 'Calendrier') });
</script>

<template>
  <div class="flex flex-col gap-4">
    <UAlert v-if="error" color="error" variant="subtle" title="Calendrier introuvable" description="Le lien est peut-être incorrect, ou le calendrier a été supprimé." />
    <template v-else-if="view">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1 class="text-xl font-bold">{{ view.name }}</h1>
        <div class="flex gap-2">
          <UButton v-if="!alreadyMine" icon="i-lucide-copy-plus" color="neutral" variant="outline" size="sm" label="Ajouter à mon programme" :loading="adding" @click="keep" />
          <UButton icon="i-lucide-calendar-plus" size="sm" label="S'abonner" @click="subscribeOpen = true" />
        </div>
      </div>
      <ClientOnly>
        <Planning :config="view.config" :slug="view.slug" />
      </ClientOnly>
      <SubscribeModal v-model:open="subscribeOpen" :slug="view.slug" :name="view.name" :config="view.config" />
    </template>
  </div>
</template>
