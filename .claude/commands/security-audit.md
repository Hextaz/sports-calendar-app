# Commande `/security-audit` - Audit de Sécurité

Déclenche l'audit sur : `$ARGUMENTS` (`--full`, ou un chemin comme `apps/web/server/`, `packages/db/src/views.ts`).

## Instructions pour Claude / Antigravity :

1. **Périmètre** :
   * Vide ou `--full` : tout le dépôt (API Nitro, vues & comptes, OAuth, ICS, connecteurs, secrets, Docker).
   * Un chemin ciblé : contrôle d'accès, validation et secrets sur ce module.
2. **Charge la source unique** : lis `.agents/skills/security-auditor/SKILL.md` et évalue ses 5 piliers en regard de la section `SEC-*` de `docs/EDGE_CASES.md`.
3. **Restitution** : format du `SKILL.md` — scorecard /100, vulnérabilités `AUD-`, plan de remédiation P0/P1.
