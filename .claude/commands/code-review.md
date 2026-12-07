# Commande `/code-review` - Revue de Code Intransigeante (Staff Engineer)

Déclenche l'audit sur : `$ARGUMENTS`.

## Instructions pour Claude / Antigravity :

1. **Périmètre** :
   * `--full` : audit global du monorepo.
   * Un chemin (ex : `packages/db/src/upserter.ts`) : ce fichier et ses dépendances directes.
   * Vide ou `--diff` : modifications courantes (diff de la branche vs `main`).
2. **Charge la source unique** : lis `.agents/skills/code-reviewer/SKILL.md`, exécute son diagnostic préalable (`pnpm check`, scans `rg`) et évalue les 6 piliers.
3. **Restitution** : format exact du `SKILL.md` — scorecard /100, anomalies préfixées `AUD-`, matrice effort/impact, plan de remédiation par scope.
