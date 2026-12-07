# Notes pour les agents

Voir README.md pour l'architecture et docs/sources.md pour les sources de données.

## Commandes

- `pnpm test` : tous les tests (Vitest, projets `packages/*` et `apps/worker`).
- `pnpm typecheck` : `tsc` par paquet, `nuxt typecheck` pour `apps/web`.
- `pnpm db:generate` après toute modification de `packages/db/src/schema.ts` ; commiter la migration.
- `pnpm sync <connecteur> [hot|cold]` : synchro ponctuelle (`DATABASE_URL` requis).

## Règles

- Toute donnée entrante passe par `NormalizedEventInputSchema` (`packages/shared`). Les connecteurs
  ne touchent jamais la base : ils renvoient `{ events, coverage, warnings }`.
- `coverage` ne doit déclarer qu'une tranche récupérée **entièrement** : l'upserter annule les
  événements futurs de cette tranche qu'il n'a pas revus. En cas d'échec partiel, ne pas la déclarer.
- Dates en UTC ISO terminées par `Z`. Horaire inconnu → `timeTbd: true` (événement « journée entière »).
- Les filtres sauvegardés utilisent des références stables (slug de discipline/série/organisation,
  `source:externalId`), jamais d'UUID de base.
- Nouveau connecteur : l'ajouter à `CONNECTORS` et à `HOST_MIN_INTERVAL_MS` (`packages/connectors/src/index.ts`),
  avec une fixture réelle tronquée dans `__fixtures__/` et un test.
- Pas de « liens de visionnage » / overrides manuels : hors périmètre voulu.
- UI en français.
