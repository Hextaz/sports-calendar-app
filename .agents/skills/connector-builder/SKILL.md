---
name: connector-builder
version: "1.0.0"
description: Procédure pour ajouter, étendre ou réparer une source de données (connecteur) de Sports Calendar. Vérification réelle de l'API avant d'écrire du code (accès, quota, format, pièges), capture d'une fixture réelle tronquée, normalisation vers NormalizedEventInputSchema, déclaration prudente de la couverture, tests sur fixtures, enregistrement dans CONNECTORS et HOST_MIN_INTERVAL_MS, documentation dans docs/sources.md. Point d'arrêt obligatoire après l'enquête sur la source.
allowed-tools: "Read Write Edit Grep Glob Bash(curl:*) Bash(git status:*) Bash(git diff:*) Bash(pnpm test:*) Bash(pnpm vitest:*) Bash(pnpm typecheck:*) Bash(pnpm check:*) Bash(pnpm sync:*) Bash(rg:*) Bash(jq:*)"
metadata:
  no-auto-commit: true
---

# 🔌 Connector Builder - Sports Calendar

Un connecteur transforme une API externe en `NormalizedEventInput[]`. Il ne touche jamais la base. Sa responsabilité la plus délicate est la **couverture** : elle autorise l'upserter à annuler les événements non revus. Une erreur ici supprime des matchs dans les agendas de tous les abonnés.

---

## 🧭 Déroulement

```
PHASE 1 : Enquête sur la source (appels réels, minimum de requêtes)
PHASE 2 : 🛑 Rapport d'enquête & plan → validation utilisateur
PHASE 3 : Fixture réelle tronquée → tests RED → normalisation → GREEN
PHASE 4 : Enregistrement, docs, pnpm check, synchro réelle ponctuelle (si autorisée)
```

---

## 🔍 PHASE 1 : Enquête (ne jamais faire confiance à la doc ou à une IA)

Vérifier par des appels réels, en économisant le quota :
1. **Accès** : sans clé ? clé gratuite ? Code HTTP réel depuis l'environnement d'exécution (un datacenter peut être bloqué : cf. IBU 401, lolesports 403). Un `403` lié au User-Agent se règle par un UA neutre, **jamais** en usurpant un navigateur.
2. **Quota & limites** : requêtes/minute ou /heure, pagination, taille max de page, `Retry-After`.
3. **Format des dates** : UTC ou local ? Comment est représenté un horaire **non encore fixé** (minuit fictif, `timeValid: false`, `null`) ?
4. **Identifiants stables** : l'ID d'un match change-t-il quand il est reporté ? L'ID d'une équipe est-il stable entre saisons ?
5. **Statuts** : liste complète et correspondance vers `scheduled | tentative | live | finished | postponed | cancelled`.
6. **Scores** : présents avant le match (placeholder « 0 ») ? Seulement quand `live`/`finished` ?
7. **Fenêtre disponible** : jusqu'où dans le futur ? Le passé récent (scores) ?
8. **Licence / conditions d'utilisation** : usage non commercial autorisé ? API officielle ou non documentée ?

---

## 🛑 PHASE 2 : Rapport d'enquête (POINT D'ARRÊT)

Présenter : accès, quota, volumes attendus, pièges, découpage des tranches de couverture, disciplines/séries/tags proposés, risques (API non documentée…), puis demander : *« On part sur ce connecteur avec ce découpage ? »*

---

## 💻 PHASE 3 : Implémentation

### 3.1 Fichiers
```
packages/connectors/src/<source>/index.ts
packages/connectors/src/<source>/<source>.test.ts
packages/connectors/src/<source>/__fixtures__/*.json
```
Une nouvelle discipline ⇒ l'ajouter à `DISCIPLINES` (`packages/shared/src/contracts/disciplines.ts`) ; le seed `seedCatalog` l'insère.

### 3.2 Fixture
* Capturer **une** réponse réelle, la tronquer (quelques événements représentatifs : à venir, en cours, terminé, horaire inconnu, adversaire TBD, annulé/reporté).
* Ne garder aucun en-tête, token ni donnée personnelle. Si une fixture doit être reconstituée faute d'accès, le dire dans un `README` à côté (cf. `ibu/__fixtures__`).

### 3.3 Règles de normalisation
* Parser la réponse avec un schéma Zod local au connecteur ; entrée invalide ⇒ `warnings`, pas d'exception globale.
* `startAt` en UTC ISO `Z` (`toUtc` de `src/util.ts`) ; horaire inconnu ⇒ `timeTbd: true`.
* `externalId` stable et unique par source ; `series.slug` indépendant de la saison ; `competition` = l'édition/saison (`source:externalId`).
* Participants : `source:externalId` stables ; adversaire inconnu ⇒ slot sans participant avec `label: 'TBD'` et statut `tentative`.
* Tags : `[a-z0-9_]`, réutiliser les existants (`practice`, `qualifying`, `race`, `playoffs`, `bo3`, `final`…) avant d'en créer.
* Scores : uniquement pour `live` / `finished`.
* Événements parents (week-end, tournoi) : `kind: 'container'` + `parentExternalId` sur les enfants.
* Requêtes via `ctx.fetchJson` uniquement (rate-limit, retries, UA) ; secrets via `ctx.env` et `requiredEnv`.
* Fenêtre `hot` : minimiser les requêtes (horizon court, respecter `ctx.only` = disciplines chaudes passées par le planificateur).

### 3.4 Couverture
* Une tranche = `{ discipline, from, to }` (`Coverage`, `packages/shared/src/contracts/connector.ts`) : elle porte sur **toute la discipline** pour cette source. La déclarer **seulement** si toutes les pages/requêtes qui alimentent cette discipline sur `[from, to]` ont réussi.
* Une requête échouée (une compétition, une année, une page) ⇒ la discipline concernée n'est pas déclarée pour ce run, un `warning` est ajouté (cf. football-data : une compétition en échec ⇒ aucune couverture `football`).
* Toutes les requêtes échouées ⇒ lever une erreur (le worker compte un échec et applique le backoff).

### 3.5 Tests obligatoires (sur fixtures)
1. Normalisation nominale (statut, slots, tags, série, compétition).
2. Horaire inconnu ⇒ `timeTbd`.
3. Adversaire TBD ⇒ `tentative` + slot `label`.
4. Score placeholder ignoré avant le match.
5. **Échec partiel ⇒ pas de couverture pour la tranche concernée** (`CON-*` dans `docs/EDGE_CASES.md`).
6. Échec total ⇒ erreur.

---

## ✅ PHASE 4 : Intégration & Vérification

1. Ajouter le connecteur à `CONNECTORS` et son hôte à `HOST_MIN_INTERVAL_MS` (`packages/connectors/src/index.ts`).
2. Variables : `.env.example` (commentées, sans valeur réelle) et section « Clés et comptes » du `README.md`.
3. `docs/sources.md` : tableau + section dédiée avec les constats datés.
4. `docs/EDGE_CASES.md` : lignes `CON-*` de la source avec les tests associés.
5. `pnpm check` (sortie 0).
6. Si l'utilisateur l'autorise : une synchro réelle ponctuelle `pnpm sync <source> cold`, puis une seconde pour vérifier l'idempotence (`unchanged` = total).
7. Bilan sans commit (cf. Phase 5 de `issue-ritual`).
