<script setup lang="ts">
/**
 * Calendars merged into the programme (#10): their .ics feeds are still served,
 * so agendas already subscribed keep working. Read-only; deleting one is a choice.
 */
const { legacyCalendars, urls, remove } = useCalendars();
const toast = useToast();

async function copy(slug: string, name: string) {
  const link = urls(slug, name).ics;
  try {
    await navigator.clipboard.writeText(link);
    toast.add({ title: 'Lien copié', icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: 'Copie impossible', description: link, color: 'error' });
  }
}

async function destroy(slug: string, name: string) {
  if (!confirm(`Supprimer l'ancien flux « ${name} » ? Les agendas abonnés à ce flux ne recevront plus de mises à jour.`)) return;
  try {
    await remove(slug);
  } catch {
    toast.add({ title: 'Suppression impossible', color: 'error' });
  }
}
</script>

<template>
  <details v-if="legacyCalendars.length" class="rounded-lg border border-default">
    <summary class="cursor-pointer p-3 text-xs font-semibold uppercase tracking-wide text-muted">Anciens flux ({{ legacyCalendars.length }})</summary>
    <p class="px-3 text-xs text-muted">Tes anciens calendriers, regroupés dans ton programme. Leurs flux restent à jour pour les agendas déjà abonnés.</p>
    <ul class="divide-y divide-default">
      <li v-for="c in legacyCalendars" :key="c.slug" class="flex items-center gap-2 p-3">
        <span class="min-w-0 flex-1 truncate text-sm">{{ c.name }}</span>
        <UButton icon="i-lucide-copy" color="neutral" variant="ghost" size="sm" :aria-label="`Copier le lien de ${c.name}`" @click="copy(c.slug, c.name)" />
        <UButton icon="i-lucide-trash-2" color="neutral" variant="ghost" size="sm" :aria-label="`Supprimer ${c.name}`" @click="destroy(c.slug, c.name)" />
      </li>
    </ul>
  </details>
</template>
