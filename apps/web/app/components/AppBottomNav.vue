<script setup lang="ts">
const route = useRoute();
const { loggedIn, user, loginItems, userItems } = useAccount();
const { active } = useCalendars();
const { openNew, openEdit } = usePanels();

function openRules() {
  if (route.path !== '/') return navigateTo('/');
  if (active.value) openEdit();
  else openNew();
}

const item = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium';
</script>

<template>
  <nav aria-label="Navigation principale" class="fixed inset-x-0 bottom-0 z-30 flex border-t border-default bg-default pb-[env(safe-area-inset-bottom)] md:hidden">
    <NuxtLink to="/" :class="[item, route.path === '/' ? 'text-primary' : 'text-muted']" :aria-current="route.path === '/' ? 'page' : undefined">
      <UIcon name="i-lucide-list" class="size-5" />
      Agenda
    </NuxtLink>
    <button type="button" disabled title="Bientôt disponible" :class="[item, 'cursor-not-allowed text-muted opacity-50']">
      <UIcon name="i-lucide-calendar-range" class="size-5" />
      Semaine
    </button>
    <button type="button" :class="[item, 'text-muted']" @click="openRules">
      <UIcon name="i-lucide-sliders-horizontal" class="size-5" />
      Règles
    </button>
    <UDropdownMenu v-if="loggedIn && user" :items="userItems" :content="{ side: 'top' }">
      <button type="button" :class="[item, 'text-muted']">
        <UAvatar :src="user.avatarUrl ?? undefined" :alt="user.displayName" size="2xs" />
        Compte
      </button>
    </UDropdownMenu>
    <UDropdownMenu v-else-if="loginItems.length" :items="loginItems" :content="{ side: 'top' }">
      <button type="button" :class="[item, 'text-muted']">
        <UIcon name="i-lucide-user" class="size-5" />
        Compte
      </button>
    </UDropdownMenu>
    <button v-else type="button" disabled title="Connexion indisponible" :class="[item, 'cursor-not-allowed text-muted opacity-50']">
      <UIcon name="i-lucide-user" class="size-5" />
      Compte
    </button>
  </nav>
</template>
