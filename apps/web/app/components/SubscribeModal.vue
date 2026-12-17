<script setup lang="ts">
import {
  describeRule,
  describeRuleKind,
  filterOnlyConfig,
  overlapCount,
  parseCalendarClient,
  ruleColor,
  ruleFeedEvents,
  ruleFeedName,
  subscribeAction,
  type CalendarClient,
  type CalendarViewConfig,
  type EventView,
} from '@sc/shared';

const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ slug: string; name: string; config: CalendarViewConfig }>();

type Mode = 'rules' | 'combined';

const { urls, ruleUrls } = useCalendars();
const toast = useToast();
const { data: disciplines } = useDisciplines();
const names = computed(() => ({ disciplines: Object.fromEntries((disciplines.value ?? []).map((d) => [d.slug, d.name])) }));

// one feed per rule is recommended: calendar apps apply a single colour per subscription
const mode = ref<Mode>('rules');

/**
 * Step 1 « Quel agenda utilises-tu ? », step 2 the feeds with one button each for that app (#31).
 * The choice stays on this device; unknown or unreadable storage asks again.
 */
const CLIENT_KEY = 'sc:calendar-client:v1';
const client = ref<CalendarClient | null>(null);
onMounted(() => {
  try {
    client.value = parseCalendarClient(localStorage.getItem(CLIENT_KEY));
  } catch {
    // storage blocked: asked at each visit
  }
});
function chooseClient(c: CalendarClient) {
  client.value = c;
  try {
    localStorage.setItem(CLIENT_KEY, c);
  } catch {
    // kept for this visit only
  }
}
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

async function copy(value: string, what: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.add({ title: `${what} copié`, icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: 'Copie impossible', description: value, color: 'error' });
  }
}

const clients: { value: CalendarClient; label: string; icon: string; help: string }[] = [
  { value: 'google', label: 'Google Agenda', icon: 'i-simple-icons-googlecalendar', help: 'Android, ordinateur' },
  { value: 'apple', label: 'Apple Calendrier', icon: 'i-simple-icons-apple', help: 'iPhone, iPad, Mac' },
  { value: 'outlook', label: 'Outlook', icon: 'i-lucide-mail', help: 'Outlook.com, Microsoft 365' },
  { value: 'other', label: 'Autre agenda', icon: 'i-lucide-link', help: 'Copier le lien' },
];
const clientLabel = computed(() => clients.find((c) => c.value === client.value)?.label ?? '');

/** What happens after the click, for the chosen app (Google: one subscription per feed, slow refresh). */
const CLIENT_HELP: Record<CalendarClient, string> = {
  google:
    "Chaque bouton ouvre Google Agenda dans le navigateur pour ajouter ce flux ; il apparaît ensuite aussi dans l'appli. Google rafraîchit un abonnement toutes les 8 à 24 h environ : un horaire changé peut mettre du temps à apparaître.",
  apple: "Chaque bouton ouvre Calendrier, qui propose de s'abonner à ce flux. Les changements d'horaire arrivent tout seuls.",
  outlook: 'Chaque bouton ouvre Outlook sur le web pour ajouter ce flux ; il apparaît ensuite dans toutes tes applis Outlook.',
  other: "Colle le lien dans ton agenda, à l'option « Ajouter un calendrier par URL » ou « S'abonner » : il se met à jour tout seul.",
};

/** Feeds offered with their single button: one per rule, or the whole programme. No rule: no feed. */
const feeds = computed(() => {
  if (!rules.value.length) return [];
  const list = mode.value === 'combined' ? [{ id: '', label: 'Tout mon programme', kind: '', color: null, links: combined.value }] : rules.value;
  return list.map((f) => ({ ...f, action: subscribeAction(client.value ?? 'other', f.links) }));
});

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}
</script>

<template>
  <UModal v-model:open="open" title="Ajouter à mon agenda" description="Le flux se met à jour tout seul : horaires, reports, annulations.">
    <template #body>
      <div class="flex flex-col gap-4">
        <!-- Step 1: which calendar app (#31) -->
        <fieldset v-if="!client" class="flex flex-col gap-2">
          <legend class="mb-2 text-sm font-semibold text-highlighted">Quel agenda utilises-tu ?</legend>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="c in clients"
              :key="c.value"
              type="button"
              class="flex items-center gap-3 rounded-lg border border-default p-3 text-left transition-colors hover:bg-elevated focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              @click="chooseClient(c.value)"
            >
              <UIcon :name="c.icon" class="size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0">
                <span class="block text-sm font-semibold">{{ c.label }}</span>
                <span class="block text-xs text-muted">{{ c.help }}</span>
              </span>
            </button>
          </div>
        </fieldset>

        <!-- Step 2: the feeds, one button each for that app -->
        <template v-else>
          <div class="flex items-center justify-between gap-2 text-sm">
            <span>Avec <strong class="text-highlighted">{{ clientLabel }}</strong></span>
            <UButton size="xs" color="neutral" variant="link" label="Changer d'agenda" @click="client = null" />
          </div>

          <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type d'abonnement">
            <button
              v-for="m in [
                { value: 'rules', title: 'Un flux par règle', help: 'Garde tes couleurs dans ton agenda' },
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

          <p class="text-xs text-muted">{{ CLIENT_HELP[client] }}</p>

          <div v-if="!feeds.length" class="rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted">
            Ce programme n'a pas encore de règle.
          </div>
          <ul v-else class="divide-y divide-default rounded-lg border border-default">
            <li v-for="f in feeds" :key="f.id" class="flex items-center gap-3 p-3">
              <span v-if="f.color" class="size-3 shrink-0 rounded-sm" :style="{ backgroundColor: f.color }" aria-hidden="true" />
              <UIcon v-else name="i-lucide-layers" class="size-4 shrink-0 text-muted" aria-hidden="true" />
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-medium">{{ f.label }}</div>
                <div class="truncate text-xs text-muted">
                  <template v-if="mode === 'combined'">Toutes tes règles, une seule couleur</template>
                  <template v-else>
                    {{ f.kind }} ·
                    <USkeleton v-if="status === 'pending' || status === 'idle'" class="inline-block h-3 w-20 align-middle" />
                    <template v-else-if="error">nombre indisponible</template>
                    <template v-else>{{ plural(counts.get(f.id) ?? 0, 'événement') }} sur 30 jours</template>
                  </template>
                </div>
              </div>
              <UButton
                v-if="f.action.kind === 'open'"
                :to="f.action.href"
                target="_blank"
                rel="noopener"
                color="primary"
                variant="soft"
                size="sm"
                :label="f.action.label"
                :aria-label="`${f.action.label} : ${f.label}`"
              />
              <UButton
                v-else
                icon="i-lucide-copy"
                color="primary"
                variant="soft"
                size="sm"
                :label="f.action.label"
                :aria-label="`${f.action.label} de ${f.label}`"
                @click="copy(f.action.value, 'Lien')"
              />
            </li>
          </ul>

          <UAlert
            v-if="mode === 'rules' && overlaps > 0"
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="`${plural(overlaps, 'événement')} ${overlaps > 1 ? 'sont' : 'est'} dans plusieurs de tes règles${overlapExample ? ` (ex. ${overlapExample})` : ''}`"
            :description="`${overlaps > 1 ? 'Ils n\'apparaîtront' : 'Il n\'apparaîtra'} qu'une fois : dans le flux de la règle placée en premier.`"
          />
        </template>

        <UFormField label="Partager le programme" help="Les autres peuvent le voir et le copier dans leurs calendriers.">
          <div class="flex gap-2">
            <UInput :model-value="combined.share" readonly size="sm" class="flex-1" />
            <UButton icon="i-lucide-copy" color="neutral" variant="outline" size="sm" aria-label="Copier le lien de partage" @click="copy(combined.share, 'Lien de partage')" />
          </div>
        </UFormField>

        <!-- extra content of the page that opens it (« Anciens flux » on the home page) -->
        <slot />
      </div>
    </template>
  </UModal>
</template>
