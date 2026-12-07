# Commande `/create-issue` - Atelier de Cadrage & Création d'Issue

Lance l'atelier pour : `$ARGUMENTS` (idée brute ou besoin, facultatif).

## Instructions pour Claude / Antigravity :

1. **Charge la source unique** : lis `.agents/skills/issue-crafter/SKILL.md` et suis ses 5 phases :
   interview & challenge (doublons via `gh issue list --state all`, faisabilité de la source) → grounding technique → rédaction « Agent-Ready » + triage → **validation explicite du brouillon** → `gh issue create`.
2. **Point d'arrêt obligatoire** : ne JAMAIS exécuter `gh issue create` sans validation explicite.
3. **Restitution** : lien de l'issue, synthèse du cadrage, commande suggérée `/resolve-issue <NUMERO>`.
