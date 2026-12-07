<script setup lang="ts">
import { describeRule, describeRuleKind, filterOnlyConfig, overlapCount, ruleColor, ruleFeedEvents, ruleFeedName, type CalendarViewConfig, type EventView } from '@sc/shared';

const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ slug: string; name: string; config: CalendarViewConfig }>();

type Mode = 'rules' | 'combined';
type Client = 'google' | 'apple' | 'outlook';

const { urls, ruleUrls } = useCalendars();
const toast = useToast();
const { data: disciplines } = useDisciplines();
const names = computed(() => ({ disciplines: Object.fromEntries((disciplines.value ?? []).map((d) => [d.slug, d.name])) }));

// one feed per rule is recommended: calendar apps apply a single colour per subscription
const mode = ref<Mode>('rules');
const client = ref<Client>('google');
const combined = computed(() => urls(props.slug, props.name));

// first occurrence of a duplicated id wins, as in the feed itself (FLT-13)
const rules = computed(() =>
  props.config.rules
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }, i, all) => all.findIndex((x) => x.rule.id === rule.id) === i)
    .map(({ rule, index }) => {
      const label = describeRule(rule, names.value);
      return {
        id: rule.id,
        label,
        kind: describeRuleKind(rule, names.value),
        color: ruleColor(rule, index),
        links: ruleUrls(props.slug, rule.id, ruleFeedName(props.name, rule, names.value)),
      };
    }),
);

// Events of the next 30 days: per-rule counts and overlap warning. Fetched when the window opens.
const query = computed(() => {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  return { c: encodeConfig(filterOnlyConfig(props.config)), from: new Date(now).toISOString(), to: new Date(now + 30 * 86_400_000).toISOString() };
});
const { data: events, status, error, execute } = useFetch<EventView[]>('/api/events', { query, default: () => [], server: false, immediate: false, watch: false });
watch(
  [open, query],
  ([isOpen]) => {
    if (isOpen && props.config.rules.length) execute();
  },
  { immediate: true },
);

const counts = computed(() => new Map(rules.value.map((r) => [r.id, ruleFeedEvents(events.value, r.id).length])));
const overlaps = computed(() => overlapCount(events.value));
const overlapExample = computed(() => {
  const e = events.value.find((x) => new Set(x.matchedRuleIds).size > 1);
  if (!e) return null;
  const labels = [...new Set(e.matchedRuleIds)].flatMap((id) => rules.value.find((r) => r.id === id)?.label ?? []);
  return labels.length > 1 ? labels.join(' et ') : null;
});

function linkFor(links: { google: string; webcal: string; outlook: string }, target: Client): string {
  return target === 'google' ? links.google : target === 'outlook' ? links.outlook : links.webcal;
}

async function copy(value: string, what: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.add({ title: `${what} copié`, icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: 'Copie impossible', description: value, color: 'error' });
  }
}

const clients: { value: Client; label: string; icon: string }[] = [
  { value: 'google', label: 'Google Agenda', icon: 'i-simple-icons-googlecalendar' },
  { value: 'apple', label: 'Apple Calendrier', icon: 'i-simple-icons-apple' },
  { value: 'outlook', label: 'Outlook', icon: 'i-lucide-mail' },
];

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}
</script>

<template>
  <UModal v-model:open="open" title="Ajouter à mon agenda" description="Le flux se met à jour tout seul : horaires, reports, annulations.">
    <template #body>
      <div class="flex flex-col gap-4">
        <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type d'abonnement">
          <button
            v-for="m in [
              { value: 'rules', title: 'Un flux par règle', help: 'Garde tes couleurs dans Google, Apple, Outlook' },
              { value: 'combined', title: 'Tout en un seul flux', help: 'Un abonnement, une seule couleur' },
            ] as const"
            :key="m.value"
            type="button"
            role="radio"
            :aria-checked="mode === m.value"
            class="rounded-lg border p-3 text-left transition-colors"
            :class="mode === m.value ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-default hover:bg-elevated'"
            @click="mode = m.value"
          >
            <div class="text-sm font-semibold">{{ m.title }}</div>
            <div class="text-xs text-muted">{{ m.help }}</div>
          </button>
        </div>

        <template v-if="mode === 'rules'">
          <div v-if="!rules.length" class="rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted">
            Ce programme n'a pas encore de règle.
          </div>
          <ul v-else class="divide-y divide-default rounded-lg border border-default">
            <li v-for="r in rules" :key="r.id" class="flex items-center gap-3 p-3">
              <span class="size-3 shrink-0 rounded-sm" :style="{ backgroundColor: r.color }" aria-hidden="true" />
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-medium">{{ r.label }}</div>
                <div class="truncate text-xs text-muted">
                  {{ r.kind }} ·
                  <USkeleton v-if="status === 'pending' || status === 'idle'" class="inline-block h-3 w-20 align-middle" />
                  <template v-else-if="error">nombre indisponible</template>
                  <template v-else>{{ plural(counts.get(r.id) ?? 0, 'événement') }} sur 30 jours</template>
                </div>
              </div>
              <UButton icon="i-lucide-copy" color="neutral" variant="outline" size="sm" label="Copier" :aria-label="`Copier le lien de ${r.label}`" @click="copy(r.links.ics, 'Lien')" />
              <UButton :to="linkFor(r.links, client)" target="_blank" rel="noopener" color="primary" variant="soft" size="sm" label="S'abonner" :aria-label="`S'abonner à ${r.label}`" />
            </li>
          </ul>

          <UAlert
            v-if="overlaps > 0"
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="`${plural(overlaps, 'événement')} ${overlaps > 1 ? 'sont' : 'est'} dans plusieurs de tes règles${overlapExample ? ` (ex. ${overlapExample})` : ''}`"
            :description="`${overlaps > 1 ? 'Ils n\'apparaîtront' : 'Il n\'apparaîtra'} qu'une fois : dans le flux de la règle placée en premier.`"
          />
        </template>

        <UFormField v-else label="Lien d'abonnement (.ics)" help="À coller dans n'importe quel agenda : « Ajouter un calendrier par URL ».">
          <div class="flex gap-2">
            <UInput :model-value="combined.ics" readonly class="flex-1" />
            <UButton icon="i-lucide-copy" color="neutral" variant="outline" aria-label="Copier" @click="copy(combined.ics, 'Lien')" />
          </div>
        </UFormField>

        <div>
          <div class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            {{ mode === 'rules' ? "S'abonner avec" : 'Ouvrir directement dans' }}
          </div>
          <div class="grid gap-2 sm:grid-cols-3">
            <template v-if="mode === 'rules'">
              <UButton
                v-for="c in clients"
                :key="c.value"
                :icon="c.icon"
                color="neutral"
                :variant="client === c.value ? 'soft' : 'outline'"
                :aria-pressed="client === c.value"
                block
                :label="c.label"
                @click="client = c.value"
              />
            </template>
            <template v-else>
              <UButton
                v-for="c in clients"
                :key="c.value"
                :to="linkFor(combined, c.value)"
                target="_blank"
                rel="noopener"
                :icon="c.icon"
                color="neutral"
                variant="outline"
                block
                :label="c.label"
              />
            </template>
          </div>
        </div>

        <UFormField label="Partager le programme" help="Les autres peuvent le voir et le copier dans leurs calendriers.">
          <div class="flex gap-2">
            <UInput :model-value="combined.share" readonly size="sm" class="flex-1" />
            <UButton icon="i-lucide-copy" color="neutral" variant="outline" size="sm" aria-label="Copier le lien de partage" @click="copy(combined.share, 'Lien de partage')" />
          </div>
        </UFormField>

        <p class="text-xs text-muted">
          Google Agenda rafraîchit un abonnement toutes les 8 à 24 h environ : un horaire changé peut mettre du temps à apparaître. L'appli reste la référence.
        </p>

        <!-- extra content of the page that opens it (« Anciens flux » on the home page) -->
        <slot />
      </div>
    </template>
  </UModal>
</template>
