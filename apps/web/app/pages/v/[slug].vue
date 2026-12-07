<script setup lang="ts">
import type { CalendarViewConfig } from '@sc/shared';

definePageMeta({ layout: 'plain' });

const route = useRoute();
const slug = computed(() => String(route.params.slug));
const { data: view, error } = await useFetch<{ slug: string; name: string; color: string | null; config: CalendarViewConfig; isOwner: boolean }>(
  () => `/api/views/${slug.value}`,
);

const { calendars, duplicate, select, load } = useCalendars();
const subscribeOpen = ref(false);
const toast = useToast();

onMounted(load);
const alreadyMine = computed(() => calendars.value.some((c) => c.slug === slug.value));

async function keep() {
  if (!view.value) return;
  const copy = await duplicate({ name: view.value.name, color: view.value.color, config: view.value.config });
  select(copy.slug);
  toast.add({ title: 'Ajouté à tes calendriers', color: 'success' });
  await navigateTo('/');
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
          <UButton v-if="!alreadyMine" icon="i-lucide-copy-plus" color="neutral" variant="outline" size="sm" label="Copier dans mes calendriers" @click="keep" />
          <UButton icon="i-lucide-calendar-plus" size="sm" label="S'abonner" @click="subscribeOpen = true" />
        </div>
      </div>
      <ClientOnly>
        <Planning :config="view.config" />
      </ClientOnly>
      <SubscribeModal v-model:open="subscribeOpen" :slug="view.slug" :name="view.name" :config="view.config" />
    </template>
  </div>
</template>
