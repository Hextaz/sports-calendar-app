import { RULE_PALETTE, type CalendarViewConfig } from '@sc/shared';

/** base64url(JSON) — the format expected by GET /api/events?c= */
export function encodeConfig(config: CalendarViewConfig): string {
  const json = JSON.stringify(config);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function newRuleId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export const DISCIPLINE_COLORS: Record<string, string> = {
  f1: '#e10600',
  football: '#16a34a',
  rugby: '#0ea5e9',
  biathlon: '#a855f7',
  lol: '#c89b3c',
  valorant: '#ff4655',
  cs2: '#f59e0b',
  rl: '#3b82f6',
  cod: '#84cc16',
  dota2: '#dc2626',
  r6: '#64748b',
  ow: '#f97316',
};

/** Colours offered for a calendar: the rule palette of @sc/shared (docs/design/README.md). */
export const CALENDAR_COLORS: readonly string[] = RULE_PALETTE.map((c) => c.base);

export const TAG_LABELS: Record<string, string> = {
  testing: 'Essais hivernaux',
  practice: 'Essais libres',
  sprint_qualifying: 'Qualifs sprint',
  sprint: 'Sprint',
  qualifying: 'Qualifications',
  race: 'Course',
  league: 'Championnat',
  cup: 'Coupe',
  group_stage: 'Phase de groupes',
  league_stage: 'Phase de ligue',
  knockout: 'Phase finale',
  final: 'Finale',
  pursuit: 'Poursuite',
  mass_start: 'Mass start',
  individual: 'Individuel',
  short_individual: 'Individuel court',
  relay: 'Relais',
  mixed_relay: 'Relais mixte',
  single_mixed_relay: 'Relais mixte simple',
  men: 'Hommes',
  women: 'Femmes',
  mixed: 'Mixte',
  playoffs: 'Playoffs',
  tier_s: 'Tier S',
  tier_a: 'Tier A',
  tier_b: 'Tier B',
  bo1: 'BO1',
  bo2: 'BO2',
  bo3: 'BO3',
  bo5: 'BO5',
  bo7: 'BO7',
};

export function tagLabel(tag: string): string {
  return TAG_LABELS[tag] ?? tag;
}
