/**
 * Curated grouping of source teams into organizations.
 *
 * Why this exists: PandaScore exposes one team per game, sometimes several per
 * game over time (e.g. Gentle Mates CoD = "Paris Gentle Mates" 137632 since the
 * CDL franchise, plus an older "Gentle Mates" 135374). Without this map,
 * "follow Gentle Mates on RL and CoD" would require picking raw team ids.
 *
 * All ids below were checked against GET https://api.pandascore.co/teams?search[name]=...
 * on 2026-12-07. To add an organization: search the team on PandaScore,
 * add every relevant team id as "pandascore:<id>", open a PR.
 */
export interface OrganizationSeed {
  slug: string;
  name: string;
  countryCode?: string;
  members: string[];
}

export const ORGANIZATIONS: OrganizationSeed[] = [
  {
    slug: 'gentle-mates',
    name: 'Gentle Mates',
    countryCode: 'FR',
    members: [
      'pandascore:134452', // RL
      'pandascore:137632', // CoD — Paris Gentle Mates (CDL)
      'pandascore:135374', // CoD — previous roster entry
      'pandascore:133115', // Valorant
      'pandascore:137995', // Valorant Game Changers
      'pandascore:134213', // LoL
      'pandascore:137296', // CS2
    ],
  },
  {
    slug: 'karmine-corp',
    name: 'Karmine Corp',
    countryCode: 'FR',
    members: [
      'pandascore:134078', // LoL — KC (LEC)
      'pandascore:128268', // LoL — KC Blue
      'pandascore:136080', // LoL — KC Blue Stars
      'pandascore:130922', // Valorant
      'pandascore:136165', // Valorant — KC Blue Stars
      'pandascore:132777', // Valorant Game Changers
      'pandascore:129570', // RL
    ],
  },
  {
    slug: 'team-vitality',
    name: 'Team Vitality',
    countryCode: 'FR',
    members: [
      'pandascore:3455', // CS2
      'pandascore:115', // LoL
      'pandascore:128796', // Valorant
      'pandascore:129919', // RL
      'pandascore:126309', // RL — Renault Vitality (historic)
      'pandascore:126963', // R6
    ],
  },
];
