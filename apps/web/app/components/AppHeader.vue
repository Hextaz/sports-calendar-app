<script setup lang="ts">
const { loggedIn, user, clear } = useUserSession();
const config = useRuntimeConfig();
const providers = computed(() =>
  String(config.public.authProviders || '')
    .split(',')
    .map((p) => p.trim())
    .filter((p): p is 'discord' | 'google' => p === 'discord' || p === 'google'),
);

const loginItems = computed(() =>
  providers.value.map((p) => ({
    label: p === 'discord' ? 'Continuer avec Discord' : 'Continuer avec Google',
    icon: p === 'discord' ? 'i-simple-icons-discord' : 'i-simple-icons-google',
    onSelect: () => navigateTo(`/auth/${p}`, { external: true }),
  })),
);

async function logout() {
  await clear();
  // keep calendars that were created on this device, drop the mirrored account ones
  const { calendars, activeSlug } = useCalendars();
  calendars.value = calendars.value.filter((c) => c.editToken);
  activeSlug.value = calendars.value[0]?.slug ?? null;
  localStorage.setItem('sc:calendars:v1', JSON.stringify(calendars.value));
}

const userItems = computed(() => [
  [{ label: user.value?.displayName ?? '', type: 'label' as const }],
  [{ label: 'Se déconnecter', icon: 'i-lucide-log-out', onSelect: logout }],
]);
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-default bg-default/80 backdrop-blur">
    <div class="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
      <NuxtLink to="/" class="flex items-center gap-2 font-semibold">
        <img src="/icon.svg" alt="" class="size-7" />
        <span>{{ config.public.appName }}</span>
      </NuxtLink>

      <div class="flex items-center gap-2">
        <template v-if="loggedIn && user">
          <UDropdownMenu :items="userItems">
            <UButton color="neutral" variant="ghost" class="gap-2">
              <UAvatar :src="user.avatarUrl ?? undefined" :alt="user.displayName" size="xs" />
              <span class="hidden sm:inline">{{ user.displayName }}</span>
            </UButton>
          </UDropdownMenu>
        </template>
        <UDropdownMenu v-else-if="loginItems.length" :items="loginItems">
          <UButton color="neutral" variant="outline" icon="i-lucide-user" label="Se connecter" />
        </UDropdownMenu>
      </div>
    </div>
  </header>
</template>
