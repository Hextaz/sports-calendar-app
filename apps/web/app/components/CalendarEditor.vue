<script setup lang="ts">
import { describeRule, nextRuleColor, withExplicitColors, type CalendarViewConfig, type FilterRule } from '@sc/shared';
import type { LocalCalendar } from '~/composables/useCalendars';

const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{
  calendar?: LocalCalendar | null;
  preset?: { name: string; rules: FilterRule[] } | null;
  addRule?: boolean;
  focusRule?: string | null;
  /** Text typed on the first-launch screen: the explorer opens on its results. */
  explorerQuery?: string;
}>();
const emit = defineEmits<{ saved: [calendar: LocalCalendar] }>();

const { save, remove } = useCalendars();
const toast = useToast();

const name = ref('');
// saved_views.color: no longer shown (colours belong to rules), kept as stored
const color = ref<string | null>(null);
const antiSpoiler = ref(false);
/** Rule name at the start of the combined feed titles (#14): on for new programmes, opt-in for older ones (ICS-12). */
const prefixSummary = ref(true);
const rules = ref<FilterRule[]>([]);
const explorerOpen = ref(false);
/** Rule reopened in the explorer (« Modifier »); null: adding rules. */
const editedRule = ref<FilterRule | null>(null);
/** The first-launch search is for the first opening of the explorer only, not for a later « Ajouter ». */
const explorerQueryUsed = ref(false);
watch(explorerOpen, (isOpen) => {
  if (!isOpen) explorerQueryUsed.value = true;
});
const saving = ref(false);
/** Rule opened from the match detail (« Voir la règle »): highlighted and scrolled into view. */
const highlighted = ref<string | null>(null);
const ruleItems = useTemplateRef<HTMLElement[]>('ruleItems');

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    const c = props.calendar;
    name.value = c?.name ?? props.preset?.name ?? 'Mon programme';
    color.value = c?.color ?? null;
    antiSpoiler.value = c?.config.antiSpoiler ?? false;
    prefixSummary.value = c ? (c.config.prefixSummary ?? false) : true;
    // positional colours become explicit, so that reordering the rules keeps each one's colour
    rules.value = withExplicitColors(structuredClone(toRaw(c?.config.rules ?? props.preset?.rules ?? [])));
    editedRule.value = null;
    explorerQueryUsed.value = false;
    explorerOpen.value = props.addRule ?? false;
    // a rule removed since the planning was loaded: nothing to highlight
    highlighted.value = rules.value.some((r) => r.id === props.focusRule) ? (props.focusRule ?? null) : null;
    if (highlighted.value) void scrollToRule(highlighted.value);
  },
  { immediate: true },
);

/** Waits for the slideover to render its body, then brings the rule into view. */
async function scrollToRule(id: string) {
  for (let i = 0; i < 10; i++) {
    await nextTick();
    const el = ruleItems.value?.find((li) => li.dataset.ruleId === id);
    if (el) return el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await new Promise((r) => requestAnimationFrame(r));
  }
}

function openExplorer(rule: FilterRule | null = null) {
  editedRule.value = rule;
  explorerOpen.value = true;
}

/** Rules of the explorer, each with its colour (given in palette order when missing). */
function addRules(added: FilterRule[]) {
  let next = rules.value;
  for (const rule of added) next = [...next, { ...rule, color: rule.color ?? nextRuleColor(next) }];
  rules.value = next;
}

/** Same id, so the rule's .ics link does not change; same place in the list (colour priority). */
function updateRule(rule: FilterRule) {
  rules.value = rules.value.map((r) => (r.id === rule.id ? { ...rule, color: rule.color ?? r.color } : r));
}

function setColor(index: number, color: string) {
  rules.value = rules.value.map((r, i) => (i === index ? { ...r, color: color.toUpperCase() } : r));
}

/** Order of the rules = colour priority of an event matching several of them. */
function move(index: number, delta: -1 | 1) {
  const target = index + delta;
  const a = rules.value[index];
  const b = rules.value[target];
  if (!a || !b) return;
  const next = [...rules.value];
  next[index] = b;
  next[target] = a;
  rules.value = next;
}

async function submit() {
  if (!rules.value.length) return;
  saving.value = true;
  try {
    const config: CalendarViewConfig = { version: 1, antiSpoiler: antiSpoiler.value, prefixSummary: prefixSummary.value, rules: rules.value };
    const saved = await save({ slug: props.calendar?.slug, name: name.value.trim() || 'Mon programme', color: color.value, config });
    emit('saved', saved);
    open.value = false;
    toast.add({ title: 'Programme enregistré', icon: 'i-lucide-check', color: 'success' });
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
  <USlideover v-model:open="open" :title="calendar ? 'Modifier mon programme' : 'Mon programme'" :ui="{ content: 'max-w-lg' }">
    <template #body>
      <div class="flex flex-col gap-5">
        <UFormField label="Nom">
          <UInput v-model="name" maxlength="80" class="w-full" />
        </UFormField>

        <div>
          <div class="mb-2 flex items-center justify-between">
            <span class="text-sm font-medium">Ce que je suis</span>
            <UButton size="sm" icon="i-lucide-plus" label="Ajouter" @click="openExplorer()" />
          </div>
          <div v-if="!rules.length" class="rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted">
            Ajoute une organisation, une compétition, une équipe ou une discipline.
          </div>
          <p v-if="rules.length > 1" class="mb-2 text-xs text-muted">
            Un match présent dans plusieurs règles prend la couleur de la première de la liste.
          </p>
          <ul class="flex flex-col gap-2">
            <li
              v-for="(r, i) in rules"
              ref="ruleItems"
              :key="r.id"
              :data-rule-id="r.id"
              class="flex items-start gap-2 rounded-lg border p-2.5"
              :class="r.id === highlighted ? 'border-primary ring-2 ring-primary/30' : 'border-default'"
              :aria-current="r.id === highlighted ? 'true' : undefined"
            >
              <UPopover>
                <button
                  type="button"
                  class="mt-0.5 size-5 shrink-0 rounded-full ring-1 ring-black/10"
                  :style="{ background: r.color }"
                  :aria-label="`Couleur de « ${describeRule(r, names)} »`"
                />
                <template #content>
                  <div class="flex flex-col gap-3 p-3">
                    <div class="grid grid-cols-4 gap-2">
                      <button
                        v-for="c in RULE_COLORS"
                        :key="c"
                        type="button"
                        class="size-7 rounded-full ring-offset-2 ring-offset-(--ui-bg)"
                        :class="{ 'ring-2 ring-(--ui-text)': r.color?.toUpperCase() === c }"
                        :style="{ background: c }"
                        :aria-label="`Couleur ${c}`"
                        :aria-pressed="r.color?.toUpperCase() === c"
                        @click="setColor(i, c)"
                      />
                    </div>
                    <label class="flex items-center gap-2 text-sm">
                      <input
                        type="color"
                        class="size-7 cursor-pointer rounded border border-default bg-transparent"
                        :value="r.color?.toLowerCase()"
                        @input="setColor(i, ($event.target as HTMLInputElement).value)"
                      />
                      Couleur libre
                    </label>
                  </div>
                </template>
              </UPopover>
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-medium">{{ describeRule(r, names) }}</div>
                <div v-if="r.includeTags?.length || r.excludeTags?.length || !r.includeTbd" class="mt-0.5 text-xs text-muted">
                  <span v-if="r.includeTags?.length">Seulement : {{ r.includeTags.map(tagLabel).join(', ') }}</span>
                  <span v-if="r.excludeTags?.length">Sauf : {{ r.excludeTags.map(tagLabel).join(', ') }}</span>
                  <span v-if="!r.includeTbd"> · sans matchs « TBD »</span>
                </div>
              </div>
              <UButton icon="i-lucide-pencil" size="xs" color="neutral" variant="ghost" :aria-label="`Modifier « ${describeRule(r, names)} »`" @click="openExplorer(r)" />
              <UButton icon="i-lucide-arrow-up" size="xs" color="neutral" variant="ghost" aria-label="Monter" :disabled="i === 0" @click="move(i, -1)" />
              <UButton icon="i-lucide-arrow-down" size="xs" color="neutral" variant="ghost" aria-label="Descendre" :disabled="i === rules.length - 1" @click="move(i, 1)" />
              <UButton icon="i-lucide-trash-2" size="xs" color="neutral" variant="ghost" aria-label="Retirer" @click="rules = rules.filter((x) => x.id !== r.id)" />
            </li>
          </ul>
        </div>

        <USwitch v-model="antiSpoiler" label="Mode anti-spoiler" description="Masque les scores dans l'appli et dans l'agenda." />
        <USwitch
          v-model="prefixSummary"
          label="Préfixer les titres de l'agenda"
          description="Dans l'abonnement « Tout en un seul flux », chaque titre commence par sa règle : « [PSG] Lens vs PSG »."
        />
      </div>

      <RuleExplorer
        v-model:open="explorerOpen"
        :rules="rules"
        :edit-rule="editedRule"
        :initial-query="editedRule || explorerQueryUsed ? undefined : explorerQuery"
        @add="addRules"
        @update="updateRule"
        @remove="(id: string) => (rules = rules.filter((x) => x.id !== id))"
      />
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
