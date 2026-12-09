<script setup lang="ts">
import { availabilityLabel, getDiscipline, isSearchable, type CatalogItem, type CatalogSection } from '@sc/shared';

/**
 * Centre of the explorer (#13): search results when a query of 2 characters or more is typed
 * (FLT-18), otherwise the items of the chosen section. Arrow keys move between the cards,
 * `Entrée` / `Espace` check one (native button).
 */
const props = defineProps<{
  query: string;
  section: CatalogSection;
  /** Colour of each selected item, by `type:ref`. */
  selected: Readonly<Record<string, string | undefined>>;
  activeKey?: string | null;
  /** Fetch the section only while the explorer shows it. */
  active: boolean;
  /** grid (computer, columns follow the width of the centre), list (mobile), row (mobile « À la une », scrolls sideways). */
  layout?: 'grid' | 'list' | 'row';
}>();
const emit = defineEmits<{ toggle: [item: CatalogItem] }>();

const keyOf = (i: Pick<CatalogItem, 'type' | 'ref'>) => `${i.type}:${i.ref}`;

const query = toRef(props, 'query');
const { results, status: searchStatus, searching } = useCatalogSearch(query);
const searchMode = computed(() => isSearchable(props.query));

const section = toRef(props, 'section');
const browseActive = computed(() => props.active && !searchMode.value);
const { data: browse, status: browseStatus, refresh } = useCatalogBrowse(section, browseActive);

const sectionName = computed(() => {
  if (props.section === 'featured') return 'À la une';
  if (props.section === 'clubs') return 'Clubs esport';
  return getDiscipline(props.section)?.name ?? props.section;
});

const groups = computed(() => {
  const items = browse.value.items;
  if (props.section === 'featured' || props.section === 'clubs') return [{ title: null, items }];
  return [
    { title: 'Compétitions', items: items.filter((i) => i.type === 'series') },
    { title: 'Équipes populaires', items: items.filter((i) => i.type === 'participant') },
    { title: 'Clubs', items: items.filter((i) => i.type === 'organization') },
  ].filter((g) => g.items.length);
});

/** « Tout le football »: many matches, to refine afterwards. */
const BUSY_SPORT = 100;

const root = useTemplateRef<HTMLElement>('root');
function cards(): HTMLButtonElement[] {
  return [...(root.value?.querySelectorAll<HTMLButtonElement>('button[aria-pressed]') ?? [])];
}
function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const list = cards();
  const i = list.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  list[Math.min(list.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
}
/** From the search field: ↓ goes to the first card. */
function focusFirst() {
  cards()[0]?.focus();
}
defineExpose({ focusFirst });

const gridClass = computed(() => {
  if (props.layout === 'list') return 'grid grid-cols-1 gap-2';
  if (props.layout === 'row') return 'flex gap-2 overflow-x-auto pb-1 *:w-60 *:shrink-0';
  return 'grid grid-cols-1 gap-2.5 @xl:grid-cols-2 @4xl:grid-cols-3';
});
</script>

<template>
  <div ref="root" class="@container" @keydown="onKeydown">
    <!-- Search -->
    <template v-if="searchMode">
      <p class="mb-3 text-meta text-muted" aria-live="polite">
        <template v-if="searching">Recherche…</template>
        <template v-else-if="searchStatus === 'success'">{{ results.length ? `${results.length} résultat${results.length > 1 ? 's' : ''} pour « ${query.trim()} »` : '' }}</template>
      </p>
      <div v-if="searching && !results.length" :class="gridClass">
        <USkeleton v-for="i in 6" :key="i" class="h-16 rounded-card" />
      </div>
      <p v-else-if="searchStatus === 'error'" class="rounded-card border border-default p-4 text-sm text-muted">La recherche est indisponible pour l'instant. Réessaie dans un instant.</p>
      <div v-else-if="searchStatus === 'success' && !results.length" class="rounded-card border border-dashed border-default p-6 text-center text-sm text-muted">
        Aucun résultat pour « {{ query.trim() }} ». Essaie un autre nom, ou parcours les sports.
      </div>
      <div v-else :class="gridClass">
        <ExplorerItemCard
          v-for="item in results"
          :key="keyOf(item)"
          :item="item"
          :selected="keyOf(item) in selected"
          :color="selected[keyOf(item)]"
          :active="activeKey === keyOf(item)"
          @toggle="emit('toggle', item)"
        />
      </div>
    </template>

    <!-- Browse -->
    <template v-else>
      <p v-if="!layout || layout === 'grid'" class="mb-3 text-meta text-muted">
        Parcourir › <span class="font-semibold text-highlighted">{{ sectionName }}</span>
      </p>
      <div v-if="browseStatus === 'pending' || browseStatus === 'idle'" class="flex flex-col gap-3">
        <USkeleton class="h-16 rounded-card" />
        <div :class="gridClass"><USkeleton v-for="i in 6" :key="i" class="h-16 rounded-card" /></div>
      </div>
      <div v-else-if="browseStatus === 'error'" class="rounded-card border border-default p-4 text-sm text-muted">
        Impossible de charger le catalogue.
        <UButton size="xs" variant="link" label="Réessayer" @click="refresh()" />
      </div>
      <template v-else>
        <div
          v-if="browse.head && layout !== 'row'"
          class="mb-5 flex items-center gap-3 rounded-card border border-dashed border-accented bg-muted p-3"
        >
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold text-highlighted">{{ sectionName }} en entier</p>
            <p class="text-meta text-muted">
              Toutes les compétitions · {{ browse.head.upcoming ? '≈ ' : '' }}{{ availabilityLabel(browse.head) }}
              <template v-if="browse.head.upcoming > BUSY_SPORT"> — beaucoup de matchs, à affiner ensuite</template>
            </p>
          </div>
          <UButton
            size="sm"
            :color="keyOf(browse.head) in selected ? 'primary' : 'neutral'"
            :variant="keyOf(browse.head) in selected ? 'solid' : 'outline'"
            :icon="keyOf(browse.head) in selected ? 'i-lucide-check' : undefined"
            :label="keyOf(browse.head) in selected ? 'Suivi' : 'Tout suivre'"
            :aria-pressed="keyOf(browse.head) in selected"
            @click="emit('toggle', browse.head)"
          />
        </div>
        <div v-if="!groups.some((g) => g.items.length) && !browse.head" class="rounded-card border border-dashed border-default p-6 text-center text-sm text-muted">
          Rien à proposer ici pour l'instant.
        </div>
        <section v-for="g in groups" :key="g.title ?? 'all'" :class="layout === 'row' ? '' : 'mb-5'">
          <h3 v-if="g.title && layout !== 'row'" class="section-title mb-2">{{ g.title }}</h3>
          <div :class="gridClass">
            <ExplorerItemCard
              v-for="item in g.items"
              :key="keyOf(item)"
              :item="item"
              :selected="keyOf(item) in selected"
              :color="selected[keyOf(item)]"
              :active="activeKey === keyOf(item)"
              :compact="layout === 'row'"
              @toggle="emit('toggle', item)"
            />
          </div>
        </section>
      </template>
    </template>
  </div>
</template>
