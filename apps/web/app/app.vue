<script setup lang="ts">
const { load, syncWithAccount, active } = useCalendars();
const { loggedIn } = useUserSession();
const { editorOpen, editing, preset, addRule, focusRule, explorerQuery, subscribeOpen } = usePanels();
const toast = useToast();
const route = useRoute();
const { restore: restorePlanningView } = usePlanningView();

onMounted(async () => {
  load();
  restorePlanningView();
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
    <!-- Room for the bottom bar (h-14) and the iPhone home indicator. -->
    <div class="pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </div>
    <AppBottomNav />

    <ClientOnly>
      <CalendarEditor v-model:open="editorOpen" :calendar="editing === 'active' ? active : null" :preset="preset" :add-rule="addRule" :focus-rule="focusRule" :explorer-query="explorerQuery" />
      <SubscribeModal v-if="active" v-model:open="subscribeOpen" :slug="active.slug" :name="active.name" :config="active.config">
        <LegacyFeeds />
      </SubscribeModal>
      <MergeModal />
    </ClientOnly>
  </UApp>
</template>
