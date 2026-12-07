<script setup lang="ts">
const { load, syncWithAccount, active } = useCalendars();
const { loggedIn } = useUserSession();
const { editorOpen, editing, preset, subscribeOpen } = usePanels();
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
    <div class="pb-20 md:pb-0">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </div>
    <AppBottomNav />

    <ClientOnly>
      <CalendarEditor v-model:open="editorOpen" :calendar="editing === 'active' ? active : null" :preset="preset" />
      <SubscribeModal v-if="active" v-model:open="subscribeOpen" :slug="active.slug" :name="active.name" />
    </ClientOnly>
  </UApp>
</template>
