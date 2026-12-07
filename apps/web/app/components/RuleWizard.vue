<script setup lang="ts">
import { getDiscipline, type DisciplineSlug, type FilterRule } from '@sc/shared';
import type { OrganizationItem, ParticipantItem, SeriesItem } from '~/composables/useCatalog';

const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{ add: [rule: FilterRule] }>();

const { data: disciplines } = useDisciplines();

type Mode = 'organization' | 'series' | 'team' | 'discipline';
const mode = ref<Mode>('organization');
const tabs = [
  { label: 'Club', value: 'organization', icon: 'i-lucide-shield' },
  { label: 'Compét.', value: 'series', icon: 'i-lucide-trophy' },
  { label: 'Équipe', value: 'team', icon: 'i-lucide-users' },
  { label: 'Sport', value: 'discipline', icon: 'i-lucide-layers' },
];

const disciplineItems = computed(() =>
  [...(disciplines.value ?? [])]
    .sort((a, b) => Number(b.upcoming > 0) - Number(a.upcoming > 0) || a.name.localeCompare(b.name))
    .map((d) => ({ label: d.upcoming ? `${d.name} (${d.upcoming})` : `${d.name} — pas encore de données`, value: d.slug, disabled: d.upcoming === 0 })),
);

/* --- organization --- */
const { data: orgs } = useFetch<OrganizationItem[]>('/api/catalog/organizations', { default: () => [], lazy: true });
const selectedOrgs = ref<string[]>([]);
const orgDisciplines = ref<string[]>([]);
const orgDisciplineChoices = computed(() => {
  const set = new Set((orgs.value ?? []).filter((o) => selectedOrgs.value.includes(o.slug)).flatMap((o) => o.disciplines));
  return [...set].map((s) => ({ label: getDiscipline(s)?.name ?? s, value: s }));
});

/* --- series --- */
const seriesDiscipline = ref<string>();
const { data: seriesList, status: seriesStatus } = useFetch<SeriesItem[]>('/api/catalog/series', {
  query: { discipline: seriesDiscipline },
  default: () => [],
  immediate: false,
  watch: [seriesDiscipline],
});
const selectedSeries = ref<string[]>([]);

/* --- team --- */
const teamDiscipline = ref<string>();
const teamQuery = ref('');
const debouncedQuery = useDebounced(teamQuery, 250);
const { data: teams, status: teamStatus } = useFetch<ParticipantItem[]>('/api/catalog/participants', {
  query: { q: debouncedQuery, discipline: teamDiscipline },
  default: () => [],
  immediate: false,
  watch: [debouncedQuery, teamDiscipline],
});
const selectedTeams = ref<ParticipantItem[]>([]);
function toggleTeam(t: ParticipantItem) {
  selectedTeams.value = selectedTeams.value.some((x) => x.ref === t.ref)
    ? selectedTeams.value.filter((x) => x.ref !== t.ref)
    : [...selectedTeams.value, t];
}

/* --- discipline --- */
const wholeDisciplines = ref<string[]>([]);

/* --- refinements --- */
const tagMode = ref<'all' | 'include' | 'exclude'>('all');
const tags = ref<string[]>([]);
const includeTbd = ref(true);

const scopeDisciplines = computed<string[]>(() => {
  switch (mode.value) {
    case 'organization':
      return orgDisciplines.value.length ? orgDisciplines.value : orgDisciplineChoices.value.map((c) => c.value);
    case 'series':
      return seriesDiscipline.value ? [seriesDiscipline.value] : [];
    case 'team':
      return [...new Set(selectedTeams.value.map((t) => t.discipline))];
    default:
      return wholeDisciplines.value;
  }
});
const tagChoices = computed(() => [...new Set(scopeDisciplines.value.flatMap((d) => getDiscipline(d)?.tags ?? []))]);

const canAdd = computed(() => {
  switch (mode.value) {
    case 'organization':
      return selectedOrgs.value.length > 0;
    case 'series':
      return selectedSeries.value.length > 0;
    case 'team':
      return selectedTeams.value.length > 0;
    default:
      return wholeDisciplines.value.length > 0;
  }
});

function reset() {
  selectedOrgs.value = [];
  orgDisciplines.value = [];
  selectedSeries.value = [];
  selectedTeams.value = [];
  wholeDisciplines.value = [];
  tags.value = [];
  tagMode.value = 'all';
  includeTbd.value = true;
  teamQuery.value = '';
}

function build(): FilterRule {
  const id = newRuleId();
  const tagFilter =
    tagMode.value !== 'all' && tags.value.length ? (tagMode.value === 'include' ? { includeTags: tags.value } : { excludeTags: tags.value }) : {};
  const dName = (s: string) => getDiscipline(s)?.shortName ?? s;
  switch (mode.value) {
    case 'organization': {
      const names = (orgs.value ?? []).filter((o) => selectedOrgs.value.includes(o.slug)).map((o) => o.name);
      return {
        id,
        label: `${names.join(', ')}${orgDisciplines.value.length ? ` (${orgDisciplines.value.map(dName).join(', ')})` : ''}`,
        organizations: selectedOrgs.value,
        disciplines: orgDisciplines.value.length ? (orgDisciplines.value as DisciplineSlug[]) : undefined,
        includeTbd: true,
        ...tagFilter,
      };
    }
    case 'series': {
      const names = (seriesList.value ?? []).filter((s) => selectedSeries.value.includes(s.slug)).map((s) => s.name);
      return { id, label: names.join(', '), series: selectedSeries.value, includeTbd: includeTbd.value, ...tagFilter };
    }
    case 'team':
      return {
        id,
        label: selectedTeams.value.map((t) => `${t.shortName || t.name} (${dName(t.discipline)})`).join(', '),
        participants: selectedTeams.value.map((t) => t.ref),
        includeTbd: true,
        ...tagFilter,
      };
    default:
      return {
        id,
        label: wholeDisciplines.value.map((d) => getDiscipline(d)?.name ?? d).join(', ') + (tags.value.length && tagMode.value !== 'all' ? ` (${tagMode.value === 'include' ? 'seulement' : 'sauf'} ${tags.value.map(tagLabel).join(', ')})` : ''),
        disciplines: wholeDisciplines.value as DisciplineSlug[],
        includeTbd: includeTbd.value,
        ...tagFilter,
      };
  }
}

function add() {
  emit('add', build());
  reset();
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Ajouter au calendrier" description="Choisis ce que tu veux suivre. Tu peux cumuler plusieurs règles." :ui="{ content: 'max-w-xl' }">
    <template #body>
      <UTabs v-model="mode" :items="tabs" :content="false" class="mb-4" size="xs" />

      <!-- Organisation -->
      <div v-if="mode === 'organization'" class="flex flex-col gap-3">
        <p class="text-sm text-muted">Suivre un club / une structure sur tous ses jeux (ou seulement certains).</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <UCheckbox
            v-for="o in orgs"
            :key="o.slug"
            :model-value="selectedOrgs.includes(o.slug)"
            :label="o.name"
            :description="o.disciplines.map((d) => getDiscipline(d)?.shortName ?? d).join(' · ') || 'aucun match à venir'"
            variant="card"
            @update:model-value="(v: boolean | 'indeterminate') => (selectedOrgs = v === true ? [...selectedOrgs, o.slug] : selectedOrgs.filter((s) => s !== o.slug))"
          />
        </div>
        <UFormField v-if="orgDisciplineChoices.length" label="Limiter à certains jeux (optionnel)">
          <USelect v-model="orgDisciplines" :items="orgDisciplineChoices" multiple placeholder="Tous les jeux" class="w-full" />
        </UFormField>
      </div>

      <!-- Series -->
      <div v-else-if="mode === 'series'" class="flex flex-col gap-3">
        <UFormField label="Discipline">
          <USelect v-model="seriesDiscipline" :items="disciplineItems" placeholder="Choisir…" class="w-full" />
        </UFormField>
        <div v-if="seriesStatus === 'pending'" class="text-sm text-muted">Chargement…</div>
        <div v-else-if="seriesDiscipline" class="flex max-h-72 flex-col gap-1 overflow-y-auto">
          <UCheckbox
            v-for="s in seriesList"
            :key="s.slug"
            :model-value="selectedSeries.includes(s.slug)"
            :label="s.name"
            :description="s.upcoming ? `${s.upcoming} à venir` : 'rien de prévu pour l\'instant'"
            @update:model-value="(v: boolean | 'indeterminate') => (selectedSeries = v === true ? [...selectedSeries, s.slug] : selectedSeries.filter((x) => x !== s.slug))"
          />
        </div>
      </div>

      <!-- Team -->
      <div v-else-if="mode === 'team'" class="flex flex-col gap-3">
        <div class="flex gap-2">
          <USelect v-model="teamDiscipline" :items="disciplineItems" placeholder="Toutes disciplines" class="w-44" />
          <UInput v-model="teamQuery" icon="i-lucide-search" placeholder="Rechercher une équipe…" class="flex-1" />
        </div>
        <div v-if="selectedTeams.length" class="flex flex-wrap gap-1">
          <UBadge v-for="t in selectedTeams" :key="t.ref" color="primary" variant="subtle" class="cursor-pointer" @click="toggleTeam(t)">
            {{ t.shortName || t.name }} · {{ getDiscipline(t.discipline)?.shortName }}
            <UIcon name="i-lucide-x" class="size-3" />
          </UBadge>
        </div>
        <div v-if="teamStatus === 'pending'" class="text-sm text-muted">Recherche…</div>
        <div v-else class="flex max-h-72 flex-col gap-1 overflow-y-auto">
          <button
            v-for="t in teams"
            :key="t.ref"
            type="button"
            class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-elevated"
            :class="{ 'bg-elevated': selectedTeams.some((x) => x.ref === t.ref) }"
            @click="toggleTeam(t)"
          >
            <img v-if="t.logoUrl" :src="t.logoUrl" alt="" class="size-5 object-contain" loading="lazy" />
            <span v-else class="size-5 rounded-sm bg-muted" />
            <span class="flex-1 truncate">{{ t.name }}</span>
            <span class="text-xs text-muted">{{ getDiscipline(t.discipline)?.shortName }} · {{ t.upcoming }} à venir</span>
            <UIcon v-if="selectedTeams.some((x) => x.ref === t.ref)" name="i-lucide-check" class="text-primary" />
          </button>
          <p v-if="!teams?.length && (teamQuery || teamDiscipline)" class="text-sm text-muted">Aucune équipe trouvée.</p>
        </div>
      </div>

      <!-- Discipline -->
      <div v-else class="flex flex-col gap-3">
        <UFormField label="Disciplines entières">
          <USelect v-model="wholeDisciplines" :items="disciplineItems" multiple placeholder="Choisir…" class="w-full" />
        </UFormField>
      </div>

      <!-- Refinements -->
      <div v-if="tagChoices.length" class="mt-5 flex flex-col gap-2 border-t border-default pt-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-sm font-medium">Affiner par type</span>
          <USelect
            v-model="tagMode"
            :items="[
              { label: 'Tout', value: 'all' },
              { label: 'Seulement…', value: 'include' },
              { label: 'Tout sauf…', value: 'exclude' },
            ]"
            size="sm"
            class="w-36"
          />
        </div>
        <div v-if="tagMode !== 'all'" class="flex flex-wrap gap-1.5">
          <UButton
            v-for="t in tagChoices"
            :key="t"
            size="xs"
            :color="tags.includes(t) ? 'primary' : 'neutral'"
            :variant="tags.includes(t) ? 'solid' : 'outline'"
            :label="tagLabel(t)"
            @click="tags = tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]"
          />
        </div>
      </div>
      <USwitch
        v-if="mode === 'series' || mode === 'discipline'"
        v-model="includeTbd"
        class="mt-4"
        label="Inclure les matchs dont les équipes ne sont pas encore connues"
      />
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="ghost" label="Annuler" @click="open = false" />
        <UButton :disabled="!canAdd" icon="i-lucide-plus" label="Ajouter" @click="add" />
      </div>
    </template>
  </UModal>
</template>
