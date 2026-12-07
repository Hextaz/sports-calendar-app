## 📌 Contexte & Description
<!-- Ce que cette PR apporte ou corrige. -->
Fixes #(numéro de l'issue)

## 🏷️ Type de changement
- [ ] 🚀 `feat` : nouvelle fonctionnalité / nouvelle source
- [ ] 🐛 `fix` : correction de bug
- [ ] ⚡ `perf` : optimisation (requêtes, quotas, rendu)
- [ ] ♻️ `refactor` : sans changement de comportement
- [ ] 🧪 `test` : tests
- [ ] 📝 `docs` : documentation

---

## 🧪 Porte de vérification (« Evidence Before Claims »)
- [ ] `pnpm check` (typecheck, tests, build) au vert.
  ```
  Test Files  X passed | Tests  X passed
  ```
- [ ] **Migration** : si `packages/db/src/schema.ts` a changé, migration générée par `pnpm db:generate` et commitée (aucune migration existante modifiée).
- [ ] **Synchro réelle** (nouvelle source / connecteur modifié) : deux runs `pnpm sync <source> cold`, le second sans modification.

---

## 🛡️ Garde-fous
- [ ] **Secrets** : aucun token, webhook ou identifiant OAuth dans le diff ni dans les fixtures.
- [ ] **Couverture** : une tranche `coverage` n'est déclarée qu'après succès complet des requêtes de la discipline.
- [ ] **ICS** : `UID` inchangé ; tout nouveau champ visible est inclus dans `contentHash`.
- [ ] **Filtres** : références stables uniquement ; vues existantes toujours valides (`CalendarViewConfigSchema`).
- [ ] **Web** : entrées validées par Zod ; mutation de vue = jeton d'édition ou session propriétaire ; rien de secret dans `runtimeConfig.public`.
- [ ] **Anti-Band-Aids** : pas de `any`, de `try/catch` vide ni de `?.` masquant un état invalide.
- [ ] **Registre** : [docs/EDGE_CASES.md](docs/EDGE_CASES.md) synchronisé (et `docs/sources.md` / `docs/KNOWN_ISSUES.md` si concernés).
