<script setup lang="ts">
import type { PlanningMode } from '~/composables/usePlanningView';
const route = useRoute();
const { loggedIn, user, loginItems, userItems } = useAccount();
const { active } = useCalendars();
const { openNew, openEdit } = usePanels();
const { mode, setMode } = usePlanningView();

/** Liste / Semaine / Mois (#11, #27), same names as the computer header; they lead back to the home page. */
const VIEWS = [
  { mode: 'list', label: 'Liste', icon: 'i-lucide-list' },
  { mode: 'week', label: 'Semaine', icon: 'i-lucide-calendar-range' },
  { mode: 'month', label: 'Mois', icon: 'i-lucide-calendar-days' },
] as const satisfies ReadonlyArray<{ mode: PlanningMode; label: string; icon: string }>;

function show(m: PlanningMode) {
  setMode(m);
  if (route.path !== '/') return navigateTo('/');
}
const current = (m: PlanningMode) => route.path === '/' && (mode.value ?? 'list') === m;

function openRules() {
  if (route.path !== '/') return navigateTo('/');
  if (active.value) openEdit();
  else openNew();
}

const item = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium';
</script>

<template>
  <nav aria-label="Navigation principale" class="fixed inset-x-0 bottom-0 z-30 flex border-t border-default bg-default pb-[env(safe-area-inset-bottom)] md:hidden">
    <button
      v-for="v in VIEWS"
      :key="v.mode"
      type="button"
      :class="[item, current(v.mode) ? 'text-primary' : 'text-muted']"
      :aria-current="current(v.mode) ? 'page' : undefined"
      @click="show(v.mode)"
    >
      <UIcon :name="v.icon" class="size-5" />
      {{ v.label }}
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
