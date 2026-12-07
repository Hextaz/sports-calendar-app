# Commande `/test-audit` - Audit Approfondi des Tests

Déclenche l'audit sur : `$ARGUMENTS` (`--all`, un module, ou un fichier `*.test.ts`).

## Instructions pour Claude / Antigravity :

1. **Périmètre** :
   * Vide ou `--all` : toute la suite Vitest (`pnpm test`) et les modules sans test.
   * Un module (ex : `packages/connectors/src/pandascore/index.ts`) : complétude des tests associés.
   * Un fichier de test : qualité des assertions, isolation (PGlite, fixtures, `now` injecté), pattern AAA.
2. **Charge la source unique** : lis `.agents/skills/test-auditor/SKILL.md` et évalue ses 5 piliers en regard de `docs/EDGE_CASES.md`.
3. **Restitution** : format du `SKILL.md` — scorecard /100, anomalies `AUD-`, plan de création des tests.
