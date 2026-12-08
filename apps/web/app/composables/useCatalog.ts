import type { DisciplineDef } from '@sc/shared';

export type { CatalogBrowse, CatalogItem } from '@sc/shared';

export interface DisciplineWithCount extends DisciplineDef {
  upcoming: number;
}

export interface SeriesItem {
  slug: string;
  name: string;
  discipline: string;
  upcoming: number;
  nextAt: string | null;
}

export interface ParticipantItem {
  ref: string;
  name: string;
  shortName: string | null;
  discipline: string;
  countryCode: string | null;
  logoUrl: string | null;
  organization: string | null;
  upcoming: number;
}

export interface OrganizationItem {
  slug: string;
  name: string;
  countryCode: string | null;
  disciplines: string[];
  upcoming: number;
  nextAt: string | null;
}

/** Competitions of a team (/api/catalog/team-series). */
export interface TeamSeriesItem {
  slug: string;
  name: string;
  upcoming: number;
  nextAt: string | null;
}

export function useDisciplines() {
  return useFetch<DisciplineWithCount[]>('/api/catalog/disciplines', { key: 'disciplines', default: () => [] });
}

export function disciplineName(list: DisciplineWithCount[], slug: string): string {
  return list.find((d) => d.slug === slug)?.name ?? slug;
}
