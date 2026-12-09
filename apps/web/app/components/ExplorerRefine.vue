<script setup lang="ts">
import { getDiscipline, isDisciplineSlug, previewWhen, selectionError, shortTitle, type DisciplineSlug, type ExplorerSelection } from '@sc/shared';
import type { ParticipantItem } from '~/composables/useCatalog';

/**
 * Refinements of one explorer item (#13), by type: a team's competitions, a club's games, level
 * and teams, a competition's phases and French clubs, a sport's kinds of events. Then « adversaire
 * à confirmer », colour (and legend name in edit mode) and a preview of the next matches.
 * Mounted with a `key` per item: the type and ref of `sel` never change during its life.
 */
const sel = defineModel<ExplorerSelection>({ required: true });
defineProps<{ editMode?: boolean }>();

function patch(p: Partial<ExplorerSelection>) {
  sel.value = { ...sel.value, ...p };
}

/** Toggle `value` in a list where undefined means « all of `all` »; back to undefined when all are kept. */
function toggleIn(list: readonly string[] | undefined, all: readonly string[], value: string): string[] | undefined {
  const current = list ?? all;
  const next = current.includes(value) ? current.filter((x) => x !== value) : [...current, value];
  return all.length > 0 && next.length === all.length && all.every((x) => next.includes(x)) ? undefined : next;
}

/* --- team: its competitions --- */
const { teamSeries, load: loadTeamSeries } = useTeamSeries();
const teamSeriesStatus = ref<'idle' | 'pending' | 'error'>('idle');
onMounted(async () => {
  if (sel.value.type !== 'participant' || teamSeries.value[sel.value.ref]) return;
  teamSeriesStatus.value = 'pending';
  try {
    await loadTeamSeries(sel.value.ref);
    teamSeriesStatus.value = 'idle';
  } catch {
    teamSeriesStatus.value = 'error';
  }
});
const teamChips = computed(() => {
  if (sel.value.type !== 'participant') return [];
  const known = (teamSeries.value[sel.value.ref] ?? []).map((s) => ({ value: s.slug, label: s.name }));
  // edit mode: a competition kept by the rule but without recent match stays visible
  const extra = (sel.value.series ?? []).filter((s) => !known.some((k) => k.value === s)).map((s) => ({ value: s, label: s }));
  return [...known, ...extra];
});
const teamAll = computed(() => teamChips.value.map((c) => c.value));
function toggleTeamSeries(slug: string) {
  const next = toggleIn(sel.value.series, teamAll.value, slug);
  if (next?.length === 0) return; // at least one competition
  patch({ series: next });
}

/* --- esport club: games, level, teams --- */
const { data: organizations } = useOrganizations();
const clubGames = computed<DisciplineSlug[]>(() => {
  if (sel.value.type !== 'organization') return [];
  const org = organizations.value.find((o) => o.slug === sel.value.ref);
  const games = [...(org?.disciplines ?? []), ...(sel.value.disciplines ?? [])];
  return [...new Set(games)].filter(isDisciplineSlug);
});
function toggleGame(game: DisciplineSlug) {
  const next = toggleIn(sel.value.disciplines, clubGames.value, game);
  if (next?.length === 0) return; // at least one game
  patch({ disciplines: next?.filter(isDisciplineSlug) });
}
const { data: clubTeams } = useFetch<ParticipantItem[]>('/api/catalog/participants', {
  query: { organization: sel.value.ref },
  default: () => [],
  server: false,
  immediate: sel.value.type === 'organization',
  watch: false,
});
const shownClubTeams = computed(() => {
  const games = sel.value.disciplines;
  return clubTeams.value.filter((t) => !games || games.includes(t.discipline as DisciplineSlug) || sel.value.participants?.includes(t.ref));
});
function toggleClubTeam(ref: string) {
  const current = sel.value.participants ?? [];
  const next = current.includes(ref) ? current.filter((x) => x !== ref) : [...current, ref];
  patch({ participants: next.length ? next : undefined });
}

/* --- competition / sport: kinds of matches (tags) --- */
const allTags = computed<readonly string[]>(() => (sel.value.discipline ? (getDiscipline(sel.value.discipline)?.tags ?? []) : []));
const keptTags = computed(() => sel.value.keptTags ?? allTags.value);
function toggleTag(tag: string) {
  patch({ keptTags: toggleIn(sel.value.keptTags, allTags.value, tag) });
}
const tagsTitle = computed(() => (sel.value.type === 'discipline' ? "Types d'épreuves" : 'Phases et formats'));

const error = computed(() => selectionError(sel.value));

/* --- colour --- */
const color = computed(() => sel.value.color?.toUpperCase());

/* --- preview --- */
const { summary, loading, status } = useRulePreview(() => sel.value);
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- Team -->
    <div v-if="sel.type === 'participant'">
      <p class="mb-2 text-sm font-medium text-toned">Dans ces compétitions</p>
      <div v-if="teamSeriesStatus === 'pending'" class="flex gap-2"><USkeleton v-for="i in 3" :key="i" class="h-8 w-24 rounded-full" /></div>
      <p v-else-if="teamSeriesStatus === 'error' && !teamChips.length" class="text-meta text-muted">
        Compétitions indisponibles pour l'instant : tous ses matchs seront suivis.
      </p>
      <p v-else-if="!teamChips.length" class="text-meta text-muted">Aucune compétition récente connue : tous ses matchs seront suivis.</p>
      <div v-else class="flex flex-wrap gap-2">
        <button
          v-for="c in teamChips"
          :key="c.value"
          type="button"
          class="chip"
          :aria-pressed="!sel.series || sel.series.includes(c.value)"
          @click="toggleTeamSeries(c.value)"
        >
          {{ c.label }}
        </button>
      </div>
    </div>

    <!-- Esport club -->
    <template v-else-if="sel.type === 'organization'">
      <div v-if="clubGames.length">
        <p class="mb-2 text-sm font-medium text-toned">Jeux</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="g in clubGames"
            :key="g"
            type="button"
            class="chip"
            :aria-pressed="!sel.disciplines || sel.disciplines.includes(g)"
            @click="toggleGame(g)"
          >
            {{ getDiscipline(g)?.name ?? g }}
          </button>
        </div>
      </div>
      <div>
        <p class="mb-2 text-sm font-medium text-toned">Niveau</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="chip" :aria-pressed="!sel.majorOnly" @click="patch({ majorOnly: false })">Tous les tournois</button>
          <button type="button" class="chip" :aria-pressed="!!sel.majorOnly" @click="patch({ majorOnly: true })">Grands tournois (tier S et A)</button>
        </div>
      </div>
      <div v-if="shownClubTeams.length > 1">
        <p class="mb-2 text-sm font-medium text-toned">Équipes du club</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="chip" :aria-pressed="!sel.participants" @click="patch({ participants: undefined })">Toutes</button>
          <button
            v-for="t in shownClubTeams"
            :key="t.ref"
            type="button"
            class="chip"
            :aria-pressed="!!sel.participants?.includes(t.ref)"
            @click="toggleClubTeam(t.ref)"
          >
            {{ t.name }} · {{ getDiscipline(t.discipline)?.shortName ?? t.discipline }}
          </button>
        </div>
      </div>
    </template>

    <!-- Competition / sport -->
    <div v-if="(sel.type === 'series' || sel.type === 'discipline') && allTags.length">
      <p class="mb-2 text-sm font-medium text-toned">{{ tagsTitle }}</p>
      <div class="flex flex-wrap gap-2">
        <button v-for="t in allTags" :key="t" type="button" class="chip" :aria-pressed="keptTags.includes(t)" @click="toggleTag(t)">
          {{ tagLabel(t) }}
        </button>
      </div>
    </div>
    <UCheckbox
      v-if="sel.type === 'series'"
      :model-value="!!sel.frenchOnly"
      label="Seulement les matchs des clubs français"
      @update:model-value="(v: boolean | 'indeterminate') => patch({ frenchOnly: v === true })"
    />

    <UCheckbox
      :model-value="sel.includeTbd"
      label="Inclure les matchs dont l'adversaire est à confirmer"
      @update:model-value="(v: boolean | 'indeterminate') => patch({ includeTbd: v === true })"
    />

    <p v-if="error" role="alert" class="rounded-control border border-[#FECACA] px-3 py-2 text-meta text-[#B91C1C]">{{ error }}</p>

    <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
      <UFormField v-if="editMode" label="Nom dans la légende" class="flex-1">
        <UInput :model-value="sel.label ?? sel.name" maxlength="80" class="w-full" @update:model-value="(v: string) => patch({ label: v })" />
      </UFormField>
      <div>
        <p class="mb-2 text-sm font-medium text-toned">Couleur</p>
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Couleur de la règle">
          <button
            v-for="c in RULE_COLORS"
            :key="c"
            type="button"
            class="size-7 rounded-full ring-offset-2 ring-offset-(--ui-bg)"
            :class="{ 'ring-2 ring-(--ui-text)': color === c }"
            :style="{ background: c }"
            :aria-label="`Couleur ${c}`"
            :aria-pressed="color === c"
            @click="patch({ color: c })"
          />
          <label
            class="relative flex size-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-accented text-toned"
            :class="{ 'ring-2 ring-(--ui-text) ring-offset-2': color && !RULE_COLORS.includes(color) }"
            :style="color && !RULE_COLORS.includes(color) ? { background: color, borderStyle: 'solid' } : undefined"
            title="Couleur libre"
          >
            <UIcon v-if="!color || RULE_COLORS.includes(color)" name="i-lucide-plus" class="size-4" />
            <input
              type="color"
              class="absolute inset-0 cursor-pointer opacity-0"
              aria-label="Couleur libre"
              :value="color?.toLowerCase() ?? '#475569'"
              @input="patch({ color: ($event.target as HTMLInputElement).value.toUpperCase() })"
            />
          </label>
        </div>
      </div>
    </div>

    <!-- Preview -->
    <div v-if="!error" class="rounded-card border border-dashed border-default p-3" aria-live="polite">
      <div v-if="loading" class="flex flex-col gap-2">
        <USkeleton class="h-4 w-56" />
        <USkeleton v-for="i in 3" :key="i" class="h-4 w-full" />
      </div>
      <p v-else-if="status === 'error'" class="text-meta text-muted">Aperçu indisponible pour l'instant.</p>
      <template v-else>
        <p class="text-sm font-semibold text-toned">
          <template v-if="editMode">Avec ces réglages : </template>
          {{ summary.count ? `${summary.count} match${summary.count > 1 ? 's' : ''} dans les 30 prochains jours` : 'Aucun match dans les 30 prochains jours' }}
        </p>
        <ul v-if="summary.next.length" class="mt-2 flex flex-col gap-1.5">
          <li v-for="e in summary.next" :key="e.id" class="grid grid-cols-[7.5rem_1fr] gap-2 text-meta">
            <span class="text-muted tabular-nums">{{ previewWhen(e) }}</span>
            <span class="truncate font-medium text-highlighted">{{ shortTitle(e) }}</span>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>

<style scoped>
.chip {
  min-height: 2rem;
  border-radius: 999px;
  border: 1px solid var(--color-slate-200);
  background: #fff;
  padding: 0.25rem 0.75rem;
  font-size: 13px;
  color: var(--color-slate-700);
}
.chip:hover {
  border-color: var(--color-slate-300);
}
.chip[aria-pressed='true'] {
  border-color: var(--color-indigo-300);
  background: var(--color-indigo-50);
  color: var(--color-indigo-800);
}
.chip:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
</style>
