<script setup lang="ts">
const { load, syncWithAccount } = useCalendars();
const { loggedIn } = useUserSession();
const toast = useToast();
const route = useRoute();

onMounted(async () => {
  load();
  if (loggedIn.value) {
    await syncWithAccount().catch(() => toast.add({ title: 'Synchronisation du compte impossible', color: 'error' }));
  }
  if (route.query.login === 'error') toast.add({ title: 'Connexion échouée', color: 'error' });
});

watch(loggedIn, async (now, before) => {
  if (now && !before) await syncWithAccount();
});
</script>

<template>
  <UApp>
    <NuxtPwaManifest />
    <AppHeader />
    <main class="mx-auto w-full max-w-3xl px-4 pb-24 pt-4">
      <NuxtPage />
    </main>
  </UApp>
</template>
