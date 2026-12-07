<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ slug: string; name: string }>();

const { urls } = useCalendars();
const links = computed(() => urls(props.slug));
const toast = useToast();

async function copy(value: string, what: string) {
  await navigator.clipboard.writeText(value);
  toast.add({ title: `${what} copié`, icon: 'i-lucide-clipboard-check' });
}
</script>

<template>
  <UModal v-model:open="open" :title="`S'abonner à « ${name} »`" description="Ton agenda se met à jour tout seul quand les horaires changent.">
    <template #body>
      <div class="flex flex-col gap-4">
        <div class="grid gap-2 sm:grid-cols-2">
          <UButton :to="links.google" target="_blank" rel="noopener" icon="i-simple-icons-googlecalendar" color="neutral" variant="outline" block label="Google Agenda" />
          <UButton :to="links.webcal" icon="i-simple-icons-apple" color="neutral" variant="outline" block label="Apple / Outlook" />
        </div>

        <UFormField label="Lien d'abonnement (.ics)" help="À coller dans n'importe quel agenda : « Ajouter un calendrier par URL ».">
          <div class="flex gap-2">
            <UInput :model-value="links.ics" readonly class="flex-1" />
            <UButton icon="i-lucide-copy" color="neutral" variant="outline" aria-label="Copier" @click="copy(links.ics, 'Lien')" />
          </div>
        </UFormField>

        <UFormField label="Partager la vue" help="Les autres peuvent voir ce programme et le copier dans leurs calendriers.">
          <div class="flex gap-2">
            <UInput :model-value="links.share" readonly class="flex-1" />
            <UButton icon="i-lucide-copy" color="neutral" variant="outline" aria-label="Copier" @click="copy(links.share, 'Lien de partage')" />
          </div>
        </UFormField>

        <UAlert
          color="warning"
          variant="subtle"
          icon="i-lucide-clock"
          title="Google Agenda rafraîchit les abonnements toutes les 12 à 24 h"
          description="Pour un match dont l'horaire tombe au dernier moment, l'appli reste la référence."
        />
      </div>
    </template>
  </UModal>
</template>
