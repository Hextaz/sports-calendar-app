<script setup lang="ts">
import { describeRule, type CalendarViewConfig, type FilterRule } from '@sc/shared';
import type { LocalCalendar } from '~/composables/useCalendars';

const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ calendar?: LocalCalendar | null; preset?: { name: string; rules: FilterRule[] } | null; addRule?: boolean }>();
const emit = defineEmits<{ saved: [calendar: LocalCalendar] }>();

const { save, remove } = useCalendars();
const toast = useToast();

const name = ref('');
const color = ref<string | null>(CALENDAR_COLORS[0]!);
const antiSpoiler = ref(false);
const rules = ref<FilterRule[]>([]);
const wizardOpen = ref(false);
const saving = ref(false);

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    const c = props.calendar;
    name.value = c?.name ?? props.preset?.name ?? 'Mon programme';
    color.value = c?.color ?? CALENDAR_COLORS[0]!;
    antiSpoiler.value = c?.config.antiSpoiler ?? false;
    rules.value = structuredClone(toRaw(c?.config.rules ?? props.preset?.rules ?? []));
    wizardOpen.value = props.addRule ?? false;
  },
  { immediate: true },
);

function addRule(rule: FilterRule) {
  rules.value = [...rules.value, rule];
}

async function submit() {
  if (!rules.value.length) return;
  saving.value = true;
  try {
    const config: CalendarViewConfig = { version: 1, antiSpoiler: antiSpoiler.value, rules: rules.value };
    const saved = await save({ slug: props.calendar?.slug, name: name.value.trim() || 'Mon programme', color: color.value, config });
    emit('saved', saved);
    open.value = false;
    toast.add({ title: 'Calendrier enregistré', icon: 'i-lucide-check', color: 'success' });
  } catch (err: unknown) {
    const message = (err as { data?: { statusMessage?: string } })?.data?.statusMessage ?? 'Erreur inconnue';
    toast.add({ title: "Impossible d'enregistrer", description: message, color: 'error' });
  } finally {
    saving.value = false;
  }
}

async function destroy() {
  if (!props.calendar) return;
  if (!confirm(`Supprimer « ${props.calendar.name} » ? Les agendas abonnés ne recevront plus de mises à jour.`)) return;
  await remove(props.calendar.slug);
  open.value = false;
}

const { data: disciplines } = useDisciplines();
const names = computed(() => ({ disciplines: Object.fromEntries((disciplines.value ?? []).map((d) => [d.slug, d.name])) }));
</script>

<template>
  <USlideover v-model:open="open" :title="calendar ? 'Modifier le calendrier' : 'Nouveau calendrier'" :ui="{ content: 'max-w-lg' }">
    <template #body>
      <div class="flex flex-col gap-5">
        <UFormField label="Nom">
          <UInput v-model="name" maxlength="80" class="w-full" />
        </UFormField>

        <UFormField label="Couleur">
          <div class="flex gap-2">
            <button
              v-for="c in CALENDAR_COLORS"
              :key="c"
              type="button"
              class="size-7 rounded-full ring-offset-2 ring-offset-(--ui-bg)"
              :class="{ 'ring-2 ring-(--ui-text)': color === c }"
              :style="{ background: c }"
              :aria-label="`Couleur ${c}`"
              @click="color = c"
            />
          </div>
        </UFormField>

        <div>
          <div class="mb-2 flex items-center justify-between">
            <span class="text-sm font-medium">Ce que je suis</span>
            <UButton size="sm" icon="i-lucide-plus" label="Ajouter" @click="wizardOpen = true" />
          </div>
          <div v-if="!rules.length" class="rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted">
            Ajoute une organisation, une compétition, une équipe ou une discipline.
          </div>
          <ul class="flex flex-col gap-2">
            <li v-for="r in rules" :key="r.id" class="flex items-start gap-2 rounded-lg border border-default p-2.5">
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-medium">{{ describeRule(r, names) }}</div>
                <div v-if="r.includeTags?.length || r.excludeTags?.length || !r.includeTbd" class="mt-0.5 text-xs text-muted">
                  <span v-if="r.includeTags?.length">Seulement : {{ r.includeTags.map(tagLabel).join(', ') }}</span>
                  <span v-if="r.excludeTags?.length">Sauf : {{ r.excludeTags.map(tagLabel).join(', ') }}</span>
                  <span v-if="!r.includeTbd"> · sans matchs « TBD »</span>
                </div>
              </div>
              <UButton icon="i-lucide-trash-2" size="xs" color="neutral" variant="ghost" aria-label="Retirer" @click="rules = rules.filter((x) => x.id !== r.id)" />
            </li>
          </ul>
        </div>

        <USwitch v-model="antiSpoiler" label="Mode anti-spoiler" description="Masque les scores dans l'appli et dans l'agenda." />
      </div>

      <RuleWizard v-model:open="wizardOpen" @add="addRule" />
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-between gap-2">
        <UButton v-if="calendar" color="error" variant="ghost" icon="i-lucide-trash" label="Supprimer" @click="destroy" />
        <span v-else />
        <div class="flex gap-2">
          <UButton color="neutral" variant="ghost" label="Annuler" @click="open = false" />
          <UButton :loading="saving" :disabled="!rules.length" icon="i-lucide-save" label="Enregistrer" @click="submit" />
        </div>
      </div>
    </template>
  </USlideover>
</template>
