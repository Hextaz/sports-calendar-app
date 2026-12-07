/**
 * Static catalogue of disciplines. The slug is the stable identifier used
 * everywhere (DB, filter rules, connectors). Adding a discipline = adding an
 * entry here, then a connector that emits events for it.
 */
export type DisciplineCategory = 'sport' | 'esport';

export interface DisciplineDef {
  slug: string;
  name: string;
  shortName: string;
  category: DisciplineCategory;
  /** Default event duration in minutes when the source gives no end time. */
  defaultDurationMin: number;
  /** Tags the UI can offer as include/exclude filters for this discipline. */
  tags: readonly string[];
}

export const DISCIPLINES = [
  {
    slug: 'f1',
    name: 'Formule 1',
    shortName: 'F1',
    category: 'sport',
    defaultDurationMin: 60,
    tags: ['testing', 'practice', 'sprint_qualifying', 'sprint', 'qualifying', 'race'],
  },
  {
    slug: 'football',
    name: 'Football',
    shortName: 'Foot',
    category: 'sport',
    defaultDurationMin: 115,
    tags: ['league', 'cup', 'group_stage', 'league_stage', 'knockout', 'final'],
  },
  {
    slug: 'rugby',
    name: 'Rugby à XV',
    shortName: 'Rugby',
    category: 'sport',
    defaultDurationMin: 110,
    tags: ['league', 'cup'],
  },
  {
    slug: 'biathlon',
    name: 'Biathlon',
    shortName: 'Biathlon',
    category: 'sport',
    defaultDurationMin: 75,
    tags: [
      'sprint',
      'pursuit',
      'mass_start',
      'individual',
      'short_individual',
      'relay',
      'mixed_relay',
      'single_mixed_relay',
      'men',
      'women',
      'mixed',
    ],
  },
  { slug: 'lol', name: 'League of Legends', shortName: 'LoL', category: 'esport', defaultDurationMin: 60, tags: ['bo1', 'bo3', 'bo5', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
  { slug: 'valorant', name: 'Valorant', shortName: 'Valo', category: 'esport', defaultDurationMin: 60, tags: ['bo1', 'bo3', 'bo5', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
  { slug: 'cs2', name: 'Counter-Strike 2', shortName: 'CS2', category: 'esport', defaultDurationMin: 60, tags: ['bo1', 'bo3', 'bo5', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
  { slug: 'rl', name: 'Rocket League', shortName: 'RL', category: 'esport', defaultDurationMin: 25, tags: ['bo3', 'bo5', 'bo7', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
  { slug: 'cod', name: 'Call of Duty', shortName: 'CoD', category: 'esport', defaultDurationMin: 30, tags: ['bo5', 'bo7', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
  { slug: 'dota2', name: 'Dota 2', shortName: 'Dota', category: 'esport', defaultDurationMin: 50, tags: ['bo1', 'bo2', 'bo3', 'bo5', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
  { slug: 'r6', name: 'Rainbow Six Siege', shortName: 'R6', category: 'esport', defaultDurationMin: 45, tags: ['bo1', 'bo3', 'bo5', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
  { slug: 'ow', name: 'Overwatch', shortName: 'OW', category: 'esport', defaultDurationMin: 20, tags: ['bo3', 'bo5', 'playoffs', 'tier_s', 'tier_a', 'tier_b'] },
] as const satisfies readonly DisciplineDef[];

export type DisciplineSlug = (typeof DISCIPLINES)[number]['slug'];

export const DISCIPLINE_SLUGS = DISCIPLINES.map((d) => d.slug) as [DisciplineSlug, ...DisciplineSlug[]];

const bySlug = new Map<string, DisciplineDef>(DISCIPLINES.map((d) => [d.slug, d]));

export function getDiscipline(slug: string): DisciplineDef | undefined {
  return bySlug.get(slug);
}

export function isDisciplineSlug(slug: string): slug is DisciplineSlug {
  return bySlug.has(slug);
}
