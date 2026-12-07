# Commande `/add-connector` - Ajout ou Réparation d'une Source de Données

Lance la procédure pour : `$ARGUMENTS` (nom de source, discipline ou connecteur cassé).

## Instructions pour Claude / Antigravity :

1. **Charge la source unique** : lis `.agents/skills/connector-builder/SKILL.md` et suis ses 4 phases :
   enquête réelle sur la source → **rapport d'enquête validé par l'utilisateur** → fixture réelle tronquée + TDD → enregistrement, docs (`docs/sources.md`, `docs/EDGE_CASES.md`) et `pnpm check`.
2. **Quota** : minimiser les appels réels ; ne jamais committer de token ni d'en-tête dans une fixture.
3. **Restitution** : bilan sans commit (format de la Phase 5 de `issue-ritual`).
