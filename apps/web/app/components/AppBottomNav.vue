<script setup lang="ts">
const route = useRoute();
const { loggedIn, user, loginItems, userItems } = useAccount();
const { active } = useCalendars();
const { openNew, openEdit } = usePanels();
const { mode, setMode } = usePlanningView();

/** Agenda = list, Semaine = week grid (#11); both lead back to the home page. */
function show(m: 'list' | 'week') {
  setMode(m);
  if (route.path !== '/') return navigateTo('/');
}
const current = (m: 'list' | 'week') => route.path === '/' && (m === 'list' ? mode.value !== 'week' : mode.value === 'week');

function openRules() {
  if (route.path !== '/') return navigateTo('/');
  if (active.value) openEdit();
  else openNew();
}

const item = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium';
</script>

<template>
  <nav aria-label="Navigation principale" class="fixed inset-x-0 bottom-0 z-30 flex border-t border-default bg-default pb-[env(safe-area-inset-bottom)] md:hidden">
    <button type="button" :class="[item, current('list') ? 'text-primary' : 'text-muted']" :aria-current="current('list') ? 'page' : undefined" @click="show('list')">
      <UIcon name="i-lucide-list" class="size-5" />
      Agenda
    </button>
    <button type="button" :class="[item, current('week') ? 'text-primary' : 'text-muted']" :aria-current="current('week') ? 'page' : undefined" @click="show('week')">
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
