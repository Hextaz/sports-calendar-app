<script setup lang="ts">
import {
  checkSelectionLimits,
  DISCIPLINES,
  FilterRuleSchema,
  isDisciplineSlug,
  itemKindLabel,
  nextRuleColor,
  overlapWarnings,
  ruleColorTokens,
  ruleFromSelection,
  selectionError,
  selectionFromItem,
  selectionFromRule,
  type CatalogItem,
  type CatalogSection,
  type DisciplineSlug,
  type ExplorerSelection,
  type FilterRule,
} from '@sc/shared';
import type { SeriesItem } from '~/composables/useCatalog';

/**
 * « Ajouter à mon programme » (#13): one search over the whole catalogue, browsing by sport,
 * several items checked at once (one rule each, colour given in palette order), a panel to refine
 * the chosen item with a preview, then « Ajouter N règles ». Computer: a large window in three
 * columns (docs/design/08). Mobile: full screen, list then « Affiner » page (09, 10).
 * With `editRule`: « Modifier la règle » (12, 13), the rule keeps its id, so its .ics link.
 */
const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ rules: readonly FilterRule[]; initialQuery?: string; editRule?: FilterRule | null }>();
const emit = defineEmits<{ add: [rules: FilterRule[]]; update: [rule: FilterRule]; remove: [id: string] }>();

const desktop = useIsDesktop();
const { data: disciplines } = useDisciplines();
const { data: organizations } = useOrganizations();
const { teamSeries, load: loadTeamSeries } = useTeamSeries();

const keyOf = (x: { type: string; ref: string }) => `${x.type}:${x.ref}`;

/** Edit mode: the item the rule follows, already refined (null while loading or when not representable). */
const editing = ref<ExplorerSelection | null>(null);
const editState = ref<'idle' | 'loading' | 'unsupported' | 'error'>('idle');
/** « Changer »: browse the catalogue to replace the item, same rule (id, colour). */
const changing = ref(false);

/** Competitions of a team, for the overlap warnings only: when they cannot be loaded, the warning is just missing. */
function prefetchTeamSeries(ref: string) {
  loadTeamSeries(ref).catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* Navigation & search                                                */
/* ------------------------------------------------------------------ */

const query = ref('');
const section = ref<CatalogSection>('featured');
/** Mobile: grid of the sports until one is chosen. */
const mobileHome = ref(true);
const catalog = useTemplateRef<{ focusFirst: () => void }>('catalog');
const searchInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>('searchInput');

/** Opened from the first-launch search: focus the field, caret after the typed text. */
async function focusSearch() {
  for (let i = 0; i < 10 && !searchInput.value?.inputRef; i++) await new Promise((r) => requestAnimationFrame(r));
  const el = searchInput.value?.inputRef;
  if (!el) return;
  el.focus();
  el.setSelectionRange(el.value.length, el.value.length);
}

const countOf = (slug: string) => disciplines.value.find((d) => d.slug === slug)?.upcoming ?? 0;
const sportSections = DISCIPLINES.filter((d) => d.category === 'sport');
const esportSections = DISCIPLINES.filter((d) => d.category === 'esport');

function goTo(s: CatalogSection) {
  section.value = s;
  query.value = '';
  mobileHome.value = false;
}

/* ------------------------------------------------------------------ */
/* Selection                                                          */
/* ------------------------------------------------------------------ */

const selection = ref<ExplorerSelection[]>([]);
const activeKey = ref<string | null>(null);
/** Catalogue items met so far, for the kind line of « Ta sélection ». */
const seen = ref<Record<string, CatalogItem>>({});

const selectedColors = computed(() => Object.fromEntries(selection.value.map((s) => [keyOf(s), s.color])));
const activeIndex = computed(() => selection.value.findIndex((s) => keyOf(s) === activeKey.value));

function kindOf(sel: ExplorerSelection): string {
  const item = seen.value[keyOf(sel)];
  const games = organizations.value.find((o) => o.slug === sel.ref)?.disciplines ?? [];
  return itemKindLabel(item ?? { type: sel.type, discipline: sel.discipline, disciplines: games });
}

function fresh(item: CatalogItem): ExplorerSelection {
  return { ...selectionFromItem(item), color: nextRuleColor([...props.rules, ...selection.value]) };
}

function upsert(sel: ExplorerSelection) {
  const i = selection.value.findIndex((s) => keyOf(s) === keyOf(sel));
  selection.value = i < 0 ? [...selection.value, sel] : selection.value.map((s, j) => (j === i ? sel : s));
  if (sel.type === 'participant') prefetchTeamSeries(sel.ref);
}

function unselect(key: string) {
  selection.value = selection.value.filter((s) => keyOf(s) !== key);
  if (activeKey.value === key) activeKey.value = selection.value.length ? keyOf(selection.value[selection.value.length - 1]!) : null;
}

function onToggle(item: CatalogItem) {
  seen.value = { ...seen.value, [keyOf(item)]: item };
  if (editing.value && changing.value) return pickReplacement(item);
  if (!desktop.value) return openRefine(selection.value.find((s) => keyOf(s) === keyOf(item)) ?? fresh(item));
  if (keyOf(item) in selectedColors.value) return unselect(keyOf(item));
  upsert(fresh(item));
  activeKey.value = keyOf(item);
}

function updateActive(sel: ExplorerSelection) {
  selection.value = selection.value.map((s, i) => (i === activeIndex.value ? sel : s));
}

/* --- mobile « Affiner » page --- */
const draft = ref<ExplorerSelection | null>(null);
function openRefine(sel: ExplorerSelection) {
  draft.value = { ...sel };
  if (sel.type === 'participant') prefetchTeamSeries(sel.ref);
}
const draftSelected = computed(() => !!draft.value && keyOf(draft.value) in selectedColors.value);
function confirmDraft() {
  if (!draft.value) return;
  upsert(draft.value);
  draft.value = null;
}
function removeDraft() {
  if (!draft.value) return;
  unselect(keyOf(draft.value));
  draft.value = null;
}

/* ------------------------------------------------------------------ */
/* Checks                                                             */
/* ------------------------------------------------------------------ */

/** Rules already in the programme, as explorer items (they come first: they keep the common matches). */
const existing = computed(() => props.rules.filter((r) => r.id !== props.editRule?.id).flatMap((r) => selectionFromRule(r) ?? []));

// a competition is chosen: the competitions of the followed teams tell whether they overlap
watch(
  () => [...selection.value, ...(editing.value ? [editing.value] : [])].some((s) => s.type === 'series'),
  (hasSeries) => {
    if (!hasSeries) return;
    for (const s of existing.value) if (s.type === 'participant') prefetchTeamSeries(s.ref);
  },
);

const teamSeriesSlugs = computed(() => Object.fromEntries(Object.entries(teamSeries.value).map(([ref, list]) => [ref, list.map((s) => s.slug)])));
function warningsFor(list: readonly ExplorerSelection[]): string[] {
  return overlapWarnings(list, teamSeriesSlugs.value, existing.value);
}
const warnings = computed(() => warningsFor(selection.value));

/** Why « Ajouter » is disabled: invalid refinement (FLT-20) or limits of the programme (FLT-17). */
const blocking = computed<string | null>(() => {
  const invalid = selection.value.map(selectionError).find((e) => e !== null);
  if (invalid) return invalid;
  const check = checkSelectionLimits(
    props.rules.length,
    selection.value.map((s, i) => ruleFromSelection(s, `new-${i}`)),
  );
  return check.ok ? null : check.reason;
});

function add() {
  if (blocking.value) return;
  emit('add', selection.value.map((s) => FilterRuleSchema.parse(ruleFromSelection(s, newRuleId()))));
  open.value = false;
}

const addLabel = computed(() => {
  const n = selection.value.length;
  if (!n) return 'Ajouter au programme';
  return desktop.value ? `Ajouter ${n} règle${n > 1 ? 's' : ''} au programme` : `Ajouter ${n} règle${n > 1 ? 's' : ''}`;
});

/* ------------------------------------------------------------------ */
/* Edit mode                                                          */
/* ------------------------------------------------------------------ */


let allSeries: Promise<SeriesItem[]> | null = null;
async function seriesDiscipline(slug: string): Promise<DisciplineSlug | null> {
  allSeries ??= $fetch<SeriesItem[]>('/api/catalog/series').catch((err: unknown) => {
    allSeries = null;
    throw err;
  });
  const d = (await allSeries).find((s) => s.slug === slug)?.discipline;
  return d && isDisciplineSlug(d) ? d : null;
}

/** Sport of the series or team of a rule, from the catalogue: needed to read excluded tags (FLT-19). */
async function ruleDiscipline(rule: FilterRule): Promise<DisciplineSlug | null> {
  if (rule.series?.length === 1 && !rule.participants?.length && !rule.organizations?.length) return seriesDiscipline(rule.series[0]!);
  if (rule.participants?.length === 1 && !rule.organizations?.length) {
    const first = (await loadTeamSeries(rule.participants[0]!))[0];
    return first ? seriesDiscipline(first.slug) : null;
  }
  return null;
}

async function startEdit(rule: FilterRule) {
  editState.value = 'loading';
  try {
    const sel = selectionFromRule(rule, await ruleDiscipline(rule));
    editing.value = sel;
    editState.value = sel ? 'idle' : 'unsupported';
  } catch {
    editState.value = 'error';
  }
}

function pickReplacement(item: CatalogItem) {
  editing.value = { ...selectionFromItem(item), ...(props.editRule?.color ? { color: props.editRule.color } : {}) };
  editState.value = 'idle';
  changing.value = false;
  query.value = '';
}

const editError = computed(() => (editing.value ? selectionError(editing.value) : null));
const editWarnings = computed(() => (editing.value ? warningsFor([editing.value]) : []));

function saveEdit() {
  if (!props.editRule || !editing.value || editError.value) return;
  emit('update', FilterRuleSchema.parse(ruleFromSelection(editing.value, props.editRule.id)));
  open.value = false;
}

function removeRule() {
  if (!props.editRule) return;
  emit('remove', props.editRule.id);
  open.value = false;
}

/* ------------------------------------------------------------------ */
/* Opening                                                            */
/* ------------------------------------------------------------------ */

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    selection.value = [];
    activeKey.value = null;
    draft.value = null;
    changing.value = false;
    editing.value = null;
    editState.value = 'idle';
    section.value = 'featured';
    mobileHome.value = true;
    query.value = props.initialQuery ?? '';
    if (props.editRule) void startEdit(props.editRule);
    else if (query.value) void focusSearch();
  },
  { immediate: true },
);

// opened from the first-launch search: the letters typed there until this field takes the focus
// still arrive (as long as nothing was typed here)
watch(
  () => props.initialQuery,
  (q, before) => {
    if (open.value && !props.editRule && q && query.value === (before ?? '')) query.value = q;
  },
);

const browsing = computed(() => !props.editRule || changing.value);
const title = computed(() => (browsing.value ? (props.editRule ? 'Changer ce que suit la règle' : 'Ajouter à mon programme') : 'Modifier la règle'));

function back() {
  if (draft.value) draft.value = null;
  else if (props.editRule && changing.value) changing.value = false;
  else if (!mobileHome.value || query.value) {
    mobileHome.value = true;
    query.value = '';
  } else open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="Choisis ce que tu suis : une équipe, un club, une compétition ou un sport."
    :fullscreen="!desktop"
    :ui="{
      content: desktop
        ? browsing
          ? 'max-w-[1200px] w-[calc(100vw-2rem)] h-[min(820px,calc(100dvh-2rem))] rounded-dialog'
          : 'max-w-[640px] rounded-dialog'
        : '',
    }"
  >
    <template #content>
      <!-- ============ Computer: explorer ============ -->
      <div v-if="desktop && browsing" class="flex h-full min-h-0 flex-col">
        <header class="flex items-center gap-4 border-b border-default px-5 py-3.5">
          <h2 class="shrink-0 text-lg font-bold text-highlighted">{{ title }}</h2>
          <UInput
            ref="searchInput"
            v-model="query"
            icon="i-lucide-search"
            placeholder="Une équipe, un club, une compétition, un sport…"
            aria-label="Rechercher dans le catalogue"
            autofocus
            class="max-w-md flex-1"
            :maxlength="80"
            @keydown.down.prevent="catalog?.focusFirst()"
          />
          <span class="flex-1" />
          <UButton v-if="editRule" color="neutral" variant="ghost" label="Retour" icon="i-lucide-arrow-left" @click="changing = false" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Fermer" @click="open = false" />
        </header>

        <div class="grid min-h-0 flex-1" :class="editRule ? 'grid-cols-[220px_1fr]' : 'grid-cols-[220px_1fr_360px]'">
          <!-- Sports -->
          <nav class="overflow-y-auto border-r border-default p-3" aria-label="Parcourir par sport">
            <button type="button" class="nav-item" :aria-current="section === 'featured' && !query ? 'true' : undefined" @click="goTo('featured')">À la une</button>
            <button v-for="d in sportSections" :key="d.slug" type="button" class="nav-item" :aria-current="section === d.slug && !query ? 'true' : undefined" @click="goTo(d.slug)">
              <span class="flex-1 truncate">{{ d.name }}</span><span class="text-xs text-muted tabular-nums">{{ countOf(d.slug) || '—' }}</span>
            </button>
            <p class="section-title mt-4 mb-1 px-2.5">Esport</p>
            <button type="button" class="nav-item" :aria-current="section === 'clubs' && !query ? 'true' : undefined" @click="goTo('clubs')">Clubs esport</button>
            <button v-for="d in esportSections" :key="d.slug" type="button" class="nav-item" :aria-current="section === d.slug && !query ? 'true' : undefined" @click="goTo(d.slug)">
              <span class="flex-1 truncate">{{ d.name }}</span><span class="text-xs text-muted tabular-nums">{{ countOf(d.slug) || '—' }}</span>
            </button>
          </nav>

          <!-- Catalogue -->
          <div class="overflow-y-auto p-5">
            <ExplorerCatalog ref="catalog" :query="query" :section="section" :selected="selectedColors" :active-key="activeKey" :active="open" @toggle="onToggle" />
          </div>

          <!-- Refine & selection -->
          <aside v-if="!editRule" class="flex min-h-0 flex-col border-l border-default bg-muted">
            <div class="flex-1 overflow-y-auto p-4">
              <div v-if="activeIndex >= 0" class="rounded-card border border-default bg-default p-4">
                <p class="text-base font-bold text-highlighted">{{ selection[activeIndex]!.name }}</p>
                <p class="mb-3 text-xs text-muted">{{ kindOf(selection[activeIndex]!) }}</p>
                <ExplorerRefine :key="activeKey!" :model-value="selection[activeIndex]!" @update:model-value="updateActive" />
              </div>
              <p v-else class="rounded-card border border-dashed border-default p-4 text-center text-meta text-muted">
                Coche une équipe, un club, une compétition ou un sport. Tu pourras l'affiner ici avant de l'ajouter.
              </p>

              <p v-for="w in warnings" :key="w" class="callout-warning mt-3 rounded-card p-3 text-meta">{{ w }}</p>

              <template v-if="selection.length">
                <h3 class="section-title mt-5 mb-2">Ta sélection · {{ selection.length }}</h3>
                <ul class="flex flex-col gap-2">
                  <li v-for="s in selection" :key="keyOf(s)">
                    <div
                      class="flex items-center gap-2.5 rounded-control border bg-default px-3 py-2"
                      :class="keyOf(s) === activeKey ? 'border-(--ui-border-accented)' : 'border-default'"
                    >
                      <button type="button" class="flex min-w-0 flex-1 items-center gap-2.5 text-left" :aria-current="keyOf(s) === activeKey ? 'true' : undefined" @click="activeKey = keyOf(s)">
                        <span class="size-3 shrink-0 rounded-sm" :style="{ background: s.color }" aria-hidden="true" />
                        <span class="min-w-0">
                          <span class="block truncate text-sm font-semibold text-highlighted">{{ s.name }}</span>
                          <span class="block truncate text-xs text-muted">{{ kindOf(s) }}</span>
                        </span>
                      </button>
                      <UButton icon="i-lucide-x" size="xs" color="neutral" variant="ghost" :aria-label="`Retirer ${s.name}`" @click="unselect(keyOf(s))" />
                    </div>
                  </li>
                </ul>
              </template>
            </div>
            <footer class="border-t border-default bg-default p-4">
              <p v-if="blocking && selection.length" class="mb-2 text-meta text-danger" role="status">{{ blocking }}</p>
              <div class="flex gap-2">
                <UButton color="neutral" variant="outline" label="Annuler" @click="open = false" />
                <UButton class="flex-1 justify-center" :disabled="!!blocking" :label="addLabel" @click="add" />
              </div>
            </footer>
          </aside>
        </div>
      </div>

      <!-- ============ Mobile: « Affiner » page ============ -->
      <div v-else-if="!desktop && browsing && draft" class="flex h-full min-h-0 flex-col bg-muted">
        <header class="border-b border-default bg-default px-4 pt-3 pb-4">
          <UButton color="neutral" variant="link" icon="i-lucide-chevron-left" label="Retour" class="-ml-2 px-2" @click="draft = null" />
          <h2 class="mt-1 text-xl font-bold text-highlighted">{{ draft.name }}</h2>
          <p class="text-meta text-muted">{{ kindOf(draft) }}</p>
        </header>
        <div class="flex-1 overflow-y-auto p-4">
          <div class="rounded-card border border-default bg-default p-4">
            <ExplorerRefine :key="keyOf(draft)" v-model="draft" />
          </div>
          <p v-for="w in warningsFor([draft])" :key="w" class="callout-warning mt-3 rounded-card p-3 text-meta">{{ w }}</p>
        </div>
        <footer class="flex flex-col gap-2 border-t border-default bg-default p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <UButton size="xl" block :disabled="!!selectionError(draft)" :label="draftSelected ? 'Mettre à jour ma sélection' : 'Ajouter à ma sélection'" @click="confirmDraft" />
          <UButton v-if="draftSelected" size="lg" block color="neutral" variant="ghost" label="Retirer de ma sélection" @click="removeDraft" />
        </footer>
      </div>

      <!-- ============ Mobile: explorer ============ -->
      <div v-else-if="!desktop && browsing" class="flex h-full min-h-0 flex-col bg-muted">
        <header class="border-b border-default bg-default px-4 pt-3 pb-3">
          <div class="mb-3 flex items-center">
            <UButton color="neutral" variant="ghost" icon="i-lucide-chevron-left" size="lg" square :aria-label="mobileHome && !query ? 'Fermer' : 'Retour'" @click="back" />
            <h2 class="flex-1 pr-10 text-center text-lg font-bold text-highlighted">{{ editRule ? 'Changer' : 'Ajouter' }}</h2>
          </div>
          <UInput
            ref="searchInput"
            v-model="query"
            size="xl"
            icon="i-lucide-search"
            placeholder="Équipe, club, compétition…"
            aria-label="Rechercher dans le catalogue"
            class="w-full"
            :maxlength="80"
          />
        </header>
        <div class="flex-1 overflow-y-auto p-4">
          <template v-if="mobileHome && !query.trim()">
            <h3 class="mb-2 text-sm font-semibold text-toned">À la une</h3>
            <ExplorerCatalog :query="''" section="featured" :selected="selectedColors" :active="open" layout="row" class="mb-5" @toggle="onToggle" />
            <h3 class="mb-2 text-sm font-semibold text-toned">Sports</h3>
            <div class="mb-5 grid grid-cols-2 gap-2">
              <button v-for="d in sportSections" :key="d.slug" type="button" class="sport-tile" @click="goTo(d.slug)">
                <span class="truncate">{{ d.name }}</span><span class="text-xs text-muted tabular-nums">{{ countOf(d.slug) || '—' }}</span>
              </button>
            </div>
            <h3 class="mb-2 text-sm font-semibold text-toned">Esport</h3>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" class="sport-tile" @click="goTo('clubs')"><span class="truncate">Clubs esport</span></button>
              <button v-for="d in esportSections" :key="d.slug" type="button" class="sport-tile" @click="goTo(d.slug)">
                <span class="truncate">{{ d.name }}</span><span class="text-xs text-muted tabular-nums">{{ countOf(d.slug) || '—' }}</span>
              </button>
            </div>
          </template>
          <ExplorerCatalog v-else :query="query" :section="section" :selected="selectedColors" :active="open" layout="list" @toggle="onToggle" />
        </div>
        <footer v-if="!editRule" class="border-t border-default bg-default p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div v-if="selection.length" class="mb-3 flex items-center gap-2 overflow-x-auto">
            <span class="shrink-0 text-meta text-muted">Sélection</span>
            <button
              v-for="s in selection"
              :key="keyOf(s)"
              type="button"
              class="flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-meta font-semibold"
              :style="{ background: ruleColorTokens(s.color ?? '#475569').tint, color: ruleColorTokens(s.color ?? '#475569').ink }"
              @click="openRefine(s)"
            >
              <span class="size-2 rounded-full" :style="{ background: s.color }" aria-hidden="true" />{{ s.name }}
            </button>
          </div>
          <p v-if="blocking && selection.length" class="mb-2 text-meta text-danger" role="status">{{ blocking }}</p>
          <UButton size="xl" block :disabled="!!blocking" :label="addLabel" @click="add" />
        </footer>
      </div>

      <!-- ============ Edit a rule (computer and mobile) ============ -->
      <div v-else class="flex h-full min-h-0 flex-col" :class="{ 'max-h-[calc(100dvh-2rem)]': desktop }">
        <header class="flex items-center gap-2 border-b border-default px-5 py-4">
          <UButton v-if="!desktop" color="neutral" variant="ghost" icon="i-lucide-chevron-left" size="lg" square aria-label="Fermer" class="-ml-2" @click="open = false" />
          <h2 class="flex-1 text-lg font-bold text-highlighted">Modifier la règle</h2>
          <UButton v-if="desktop" color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Fermer" @click="open = false" />
        </header>
        <div class="flex-1 overflow-y-auto p-5">
          <div v-if="editState === 'loading'" class="flex flex-col gap-3">
            <USkeleton class="h-16 rounded-card" />
            <USkeleton v-for="i in 3" :key="i" class="h-8 w-full" />
          </div>
          <div v-else-if="editState === 'error'" class="rounded-card border border-default p-4 text-sm text-muted">
            Impossible de charger cette règle.
            <UButton size="xs" variant="link" label="Réessayer" @click="editRule && startEdit(editRule)" />
          </div>
          <template v-else>
            <div class="mb-4 flex items-center gap-3 rounded-card border border-default p-3">
              <div class="min-w-0 flex-1">
                <p class="truncate text-base font-bold text-highlighted">{{ editing?.name ?? editRule?.label ?? 'Règle' }}</p>
                <p class="truncate text-xs text-muted">{{ editing ? kindOf(editing) : 'Critères personnalisés' }}</p>
              </div>
              <UButton variant="ghost" label="Changer" @click="changing = true" />
            </div>
            <p v-if="editState === 'unsupported'" class="rounded-card border border-default bg-muted p-3 text-meta text-toned">
              Cette règle combine des critères que l'explorateur ne sait pas afficher (plusieurs compétitions, pays…).
              Tu peux la garder telle quelle, ou la remplacer avec « Changer ».
            </p>
            <ExplorerRefine v-else-if="editing" :key="keyOf(editing)" v-model="editing" edit-mode />
            <p v-for="w in editWarnings" :key="w" class="callout-warning mt-3 rounded-card p-3 text-meta">{{ w }}</p>
            <p class="callout-info mt-4 flex items-start gap-2 rounded-card p-3 text-meta">
              <UIcon name="i-lucide-link" class="mt-0.5 size-4 shrink-0" />
              Le lien .ics de cette règle ne change pas : les agendas abonnés suivront tes modifications à leur prochaine synchro.
            </p>
          </template>
        </div>
        <footer class="flex items-center gap-2 border-t border-default px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <UButton color="error" variant="ghost" icon="i-lucide-trash-2" :label="desktop ? 'Supprimer la règle' : 'Supprimer'" @click="removeRule" />
          <span class="flex-1" />
          <UButton color="neutral" variant="ghost" label="Annuler" @click="open = false" />
          <UButton :disabled="!editing || !!editError || editState !== 'idle'" label="Enregistrer" @click="saveEdit" />
        </footer>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.nav-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.5rem;
  border-radius: 8px;
  padding: 0.5rem 0.625rem;
  text-align: left;
  font-size: 14px;
  color: var(--color-slate-700);
}
.nav-item:hover {
  background: var(--color-slate-100);
}
.nav-item[aria-current='true'] {
  background: var(--color-indigo-50);
  color: var(--color-indigo-800);
  font-weight: 600;
}
.sport-tile {
  display: flex;
  min-height: 3.25rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  border-radius: 12px;
  border: 1px solid var(--color-slate-200);
  background: #fff;
  padding: 0 0.875rem;
  text-align: left;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-slate-900);
}
.nav-item:focus-visible,
.sport-tile:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
</style>
