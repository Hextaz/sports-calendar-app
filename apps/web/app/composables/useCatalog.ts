import type { CatalogItemType, DisciplineDef, DisciplineSlug } from '@sc/shared';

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

/** Mirror of `CatalogItem` (@sc/db): one result of /api/catalog/search and /browse. */
export interface CatalogItem {
  type: CatalogItemType;
  ref: string;
  name: string;
  discipline: DisciplineSlug | null;
  disciplines: string[];
  meta: string | null;
  logoUrl: string | null;
  countryCode: string | null;
  /** Upcoming events in the next 30 days. */
  upcoming: number;
  /** Next event, even beyond 30 days; null when nothing is planned. */
  nextAt: string | null;
}

export interface CatalogBrowse {
  head: CatalogItem | null;
  items: CatalogItem[];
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
