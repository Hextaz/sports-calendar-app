<script setup lang="ts">
const config = useRuntimeConfig();
const route = useRoute();
const { loggedIn, user, loginItems, userItems } = useAccount();
const { active, urls } = useCalendars();
const { subscribeOpen } = usePanels();
const { mode, setMode } = usePlanningView();
const toast = useToast();

/** Actions on "my" calendar only make sense on the home page (a shared /v/ page has its own). */
const calendar = computed(() => (route.path === '/' ? active.value : null));

const VIEWS = [
  { label: 'Semaine', value: 'week', key: 'S' },
  { label: 'Mois', value: 'month', key: 'M' },
  { label: 'Liste', value: 'list', key: 'L' },
] as const;

async function share() {
  if (!calendar.value) return;
  try {
    await navigator.clipboard.writeText(urls(calendar.value.slug, calendar.value.name).share);
    toast.add({ title: 'Lien de partage copié', description: 'Il ouvre une copie en lecture de ton calendrier.', icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: 'Copie impossible', description: urls(calendar.value.slug, calendar.value.name).share, color: 'error' });
  }
}
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-default bg-default">
    <div class="flex h-(--ui-header-height) items-center gap-4 px-4 md:px-6">
      <NuxtLink to="/" class="flex min-w-0 items-center gap-2.5 text-[17px] font-bold text-highlighted">
        <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-inverted">
          <UIcon name="i-lucide-calendar-days" class="size-[18px]" />
        </span>
        <span class="truncate">{{ config.public.appName }}</span>
      </NuxtLink>

      <div class="hidden flex-1 justify-center md:flex">
        <div role="group" aria-label="Affichage" class="flex rounded-control bg-elevated p-1">
          <button
            v-for="v in VIEWS"
            :key="v.value"
            type="button"
            :aria-pressed="mode === v.value"
            :title="`${v.label} (${v.key})`"
            :aria-keyshortcuts="v.key"
            class="rounded-lg px-4 py-1.5 text-sm font-medium transition-colors"
            :class="mode === v.value ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-highlighted'"
            @click="setMode(v.value)"
          >
            {{ v.label }}
          </button>
        </div>
      </div>

      <div class="ml-auto flex items-center gap-2">
        <template v-if="calendar">
          <UButton icon="i-lucide-calendar-plus" label="Ajouter à mon agenda" class="hidden md:inline-flex" @click="subscribeOpen = true" />
          <UButton icon="i-lucide-calendar-plus" aria-label="Ajouter à mon agenda" size="lg" square class="md:hidden" @click="subscribeOpen = true" />
          <UButton icon="i-lucide-share-2" label="Partager" color="neutral" variant="outline" class="hidden md:inline-flex" @click="share" />
        </template>

        <div class="hidden md:block">
          <UDropdownMenu v-if="loggedIn && user" :items="userItems">
            <UButton color="neutral" variant="ghost" class="gap-2">
              <UAvatar :src="user.avatarUrl ?? undefined" :alt="user.displayName" size="xs" />
              <span class="hidden lg:inline">{{ user.displayName }}</span>
            </UButton>
          </UDropdownMenu>
          <UDropdownMenu v-else-if="loginItems.length" :items="loginItems">
            <UButton color="neutral" variant="outline" label="Se connecter" />
          </UDropdownMenu>
        </div>
      </div>
    </div>
  </header>
</template>
