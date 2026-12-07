<script setup lang="ts">
import type { LocalCalendar } from '~/composables/useCalendars';

/**
 * Calendars merged into the programme (#10): their .ics feeds are still served,
 * so agendas already subscribed keep working. Read-only; deleting one is a choice.
 * Their rules can join the programme again, e.g. those left out by the 30-rule
 * cap once there is room (SEC-14).
 */
const { active, legacyCalendars, urls, remove, addToProgramme } = useCalendars();
const toast = useToast();
const adding = ref<string | null>(null);

async function copy(slug: string, name: string) {
  const link = urls(slug, name).ics;
  try {
    await navigator.clipboard.writeText(link);
    toast.add({ title: 'Lien copié', icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: 'Copie impossible', description: link, color: 'error' });
  }
}

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

async function addRules(c: LocalCalendar) {
  adding.value = c.slug;
  try {
    const { added, overflow } = await addToProgramme(c);
    const left = overflow.reduce((n, o) => n + o.ruleIds.length, 0);
    if (left) {
      toast.add({
        title: `${plural(left, 'règle')} non ajoutée${left > 1 ? 's' : ''}`,
        description: `${added ? `${plural(added, 'règle')} ajoutée${added > 1 ? 's' : ''}. ` : ''}Ton programme a atteint la limite de 30 règles : retire-en pour ajouter les autres.`,
        color: 'warning',
        duration: 0,
      });
    } else if (added) {
      toast.add({ title: `${plural(added, 'règle')} ajoutée${added > 1 ? 's' : ''} à ton programme`, icon: 'i-lucide-check', color: 'success' });
    } else {
      toast.add({ title: 'Ces règles sont déjà dans ton programme', icon: 'i-lucide-check' });
    }
  } catch (err: unknown) {
    const message = (err as { data?: { statusMessage?: string } })?.data?.statusMessage ?? 'Erreur inconnue';
    toast.add({ title: "Impossible d'ajouter", description: message, color: 'error' });
  } finally {
    adding.value = null;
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
        <UButton
          icon="i-lucide-list-plus"
          color="neutral"
          variant="ghost"
          size="sm"
          :loading="adding === c.slug"
          :disabled="adding != null"
          :aria-label="active ? `Ajouter les règles de ${c.name} à mon programme` : `Reprendre ${c.name} comme programme`"
          @click="addRules(c)"
        />
        <UButton icon="i-lucide-copy" color="neutral" variant="ghost" size="sm" :aria-label="`Copier le lien de ${c.name}`" @click="copy(c.slug, c.name)" />
        <UButton icon="i-lucide-trash-2" color="neutral" variant="ghost" size="sm" :aria-label="`Supprimer ${c.name}`" @click="destroy(c.slug, c.name)" />
      </li>
    </ul>
  </details>
</template>
