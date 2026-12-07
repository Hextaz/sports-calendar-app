---
name: issue-ritual
version: "1.0.0"
description: Rituel d'exécution obligatoire pour Claude Code et Antigravity lors de la résolution de toute issue sur Sports Calendar. Cadrage Git initial, plan d'implémentation à valider avant de coder, TDD strict avec Verify RED, couverture des cas limites via docs/EDGE_CASES.md, garde-fous propres au projet (couverture/annulation, stabilité ICS, références de filtres stables, quotas des sources), loi d'airain anti-bandaids, porte « Evidence Before Claims » (pnpm check) et bilan final sans commit automatique.
allowed-tools: "Read Write Edit Grep Glob Bash(git status:*) Bash(git diff:*) Bash(git log:*) Bash(git branch:*) Bash(git checkout:*) Bash(gh issue view:*) Bash(gh issue list:*) Bash(gh pr view:*) Bash(pnpm test:*) Bash(pnpm typecheck:*) Bash(pnpm build:*) Bash(pnpm check:*) Bash(pnpm vitest:*) Bash(pnpm db\\:generate:*) Bash(pnpm --filter:*) Bash(rg:*)"
metadata:
  no-auto-commit: true
---

# 🥋 Rituel de Résolution d'Issue - Sports Calendar

Ce rituel structure le travail en **5 phases**. Il impose un **point d'arrêt obligatoire** après la collecte d'informations pour valider le plan avec l'utilisateur, applique une discipline d'ingénierie stricte (TDD, Anti-Band-Aids, Evidence Before Claims) et **interdit tout commit automatique**.

---

## 🧭 Vue d'ensemble

```
PHASE 1 : Cadrage & collecte      ➜ Git, gh issue view, schéma Drizzle, contrats @sc/shared, EDGE_CASES, sources.md
PHASE 2 : 🛑 RÉCAPITULATIF & PLAN ➜ présenter le plan et attendre le feu vert explicite
PHASE 3 : Implémentation TDD      ➜ Verify RED ➜ shared ➜ db ➜ connectors ➜ worker ➜ web ➜ docs
PHASE 4 : 🧪 Porte de vérification ➜ pnpm check + preuve des cas limites + auto-contrôle sécurité
PHASE 5 : Bilan (zéro auto-commit) ➜ diff propre, rapport 5 lignes, commande de commit prête
```

---

## 📍 PHASE 1 : Cadrage & Collecte d'Informations

### 1.1 Contexte Git
```bash
git branch --show-current
git log main..HEAD --oneline
git status --short
git diff
```
* Sur `main` : recommander `git checkout -b feature/issue-<NUMERO>` (ou `fix/…`).
* Commits déjà présents : en prendre connaissance pour ne pas refaire le travail.
* Fichiers modifiés non commités : distinguer ce qui relève du ticket des résidus d'une autre session.

### 1.2 Lire le ticket
```bash
gh issue view <NUMERO> --json number,title,body,labels,comments
```
Extraire spécifications, fichiers cibles, critères d'acceptation, priorité (P0/P1/P2).

### 1.3 Inspecter l'état réel du code
1. **Symboles existants** : `rg "<symbole>" packages/ apps/ --glob '!**/node_modules/**'`.
2. **Vérité base de données** : `packages/db/src/schema.ts` et `packages/db/migrations/*.sql`.
   * Statuts d'événement : `scheduled`, `tentative`, `live`, `finished`, `postponed`, `cancelled`.
   * Types : `match`, `race`, `session`, `container` (les `container` ne sont jamais affichés ni exportés).
3. **Vérité contrats** : `packages/shared/src/contracts/*.ts` (`NormalizedEventInputSchema`, `FilterRuleSchema`, `SportConnector`).
4. **Source concernée** : relire la section de `docs/sources.md` (pièges connus : `SCHEDULED` football-data = horaire fictif, score « 0 » ESPN, slugs PandaScore, IBU 401…).
5. **Registre des cas limites** : relever dans `docs/EDGE_CASES.md` les IDs du domaine (`UPS-*`, `ICS-*`, `FLT-*`, `CON-*`, `SCH-*`, `SEC-*`, `WEB-*`) et les lignes ⚠️ du périmètre.
6. **Surface de sécurité** : le ticket touche-t-il `apps/web/server/`, l'authentification, les vues (`packages/db/src/views.ts`), une variable d'environnement ou le client HTTP ? Si oui, relire `.agents/skills/security-auditor/SKILL.md` avant de planifier.
7. **Nouvelle source ou source cassée** : basculer sur `.agents/skills/connector-builder/SKILL.md` pour la partie connecteur.

---

## 🛑 PHASE 2 : Récapitulatif & Validation du Plan (POINT D'ARRÊT OBLIGATOIRE)

> [!IMPORTANT]
> **Ne modifier AUCUN fichier avant d'avoir présenté ce récapitulatif et obtenu la confirmation explicite de l'utilisateur.**

1. **🌿 Contexte Git** : branche, commits existants, modifications locales.
2. **🎯 Objectif & périmètre** : 2-3 phrases.
3. **📂 Fichiers impactés** : liste ordonnée.
4. **🗄️ Impact base de données** : nouvelle migration (`pnpm db:generate`) oui/non, schéma succinct, compatibilité des données existantes.
5. **📅 Impact sur les flux ICS existants** : les abonnés verront-ils un changement ? `contentHash` à étendre ? `UID` inchangé ? Tags/refs renommés (casse des vues) ?
6. **⚠️ Cas limites** : IDs `docs/EDGE_CASES.md` impactés, nouveaux cas, cas obsolètes. Penser systématiquement : horaire inconnu, match sans adversaire (TBD), report/annulation, échec partiel d'une source (couverture), quota/429, fuseau et changement d'heure, double synchro concurrente, vue sans règle, référence inexistante.
7. **🔒 Impact sécurité** : routes, validation Zod, jeton d'édition / session, secrets. Écrire *« Aucun impact sécurité »* si c'est le cas.
8. **🧪 Stratégie de tests** : tests Vitest prévus (fichier ciblé), **un test par cas limite** du point 6, tests de refus pour le point 7. Fixtures réelles tronquées pour un connecteur.
9. **❓ Questions / arbitrages**.
10. **Demande explicite** : *« Ce plan te convient-il ? Dois-je commencer l'implémentation ? »*

---

## 💻 PHASE 3 : Implémentation Rigoureuse

Ordre des dépendances du monorepo :

```
1. packages/shared/src/       ➜ contrats Zod, ICS, présentation
2. packages/db/src/schema.ts  ➜ puis pnpm db:generate (migration commitée, jamais éditée après fusion)
3. packages/db/src/           ➜ upserter, requêtes, vues
4. packages/connectors/src/   ➜ normalisation + fixtures + tests
5. apps/worker/src/           ➜ planification, exécution
6. apps/web/server/           ➜ API Nitro, routes ICS/auth
7. apps/web/app/              ➜ pages, composants, composables
8. docs/EDGE_CASES.md         ➜ ajout / promotion ✅ / purge
   docs/KNOWN_ISSUES.md       ➜ retrait des lignes corrigées, ajout des bugs découverts hors périmètre
   docs/sources.md            ➜ si un constat sur une source a changé
```

### 3.0 TDD strict
1. *RED* : test Vitest minimal décrivant le comportement attendu.
2. *VERIFY RED (obligatoire)* : `pnpm vitest run <fichier> -t "<nom>"` et constater l'échec **pour la raison attendue**.
3. *GREEN* : code minimal.
4. *VERIFY GREEN* puis *REFACTOR* en restant vert.

* Chaque cas limite devient un `it(...)` nommé d'après son ID (`it('UPS-04: never cancels past events', ...)`).
* Base de données : tester sur PGlite (`createTestDb()` de `@sc/db/testing`), pas sur des mocks de Drizzle.
* Connecteurs : `fixtureContext(routes, now, env)` avec des réponses réelles tronquées ; jamais d'appel réseau dans un test.
* Temps : injecter `now` (contexte du connecteur, `planRuns`) ; ne jamais dépendre de l'horloge réelle ni du fuseau de la machine.

### 3.1 Loi d'airain anti-symptôme
* Aucune modification sans cause racine identifiée et prouvée.
* Pas de `?.` sauvage, de `try/catch` vide, de fallback magique (`?? ''`) pour masquer un état corrompu.
* Zéro `any`, pas de `as unknown as` (sauf frontière de bibliothèque commentée).
* Données externes : parsées par Zod **une fois** dans le connecteur, pas de vérifications dispersées.

### 3.2 Garde-fous propres au projet (non négociables)
* **Couverture** : une tranche n'est déclarée que si elle a été récupérée entièrement. En cas de doute, ne pas déclarer (pire cas : un match fantôme reste ; l'inverse efface des matchs chez tous les abonnés).
* **ICS** : `UID` stable ; tout champ visible ajouté à l'événement est inclus dans `contentHash` ; échappement et pliage via `packages/shared/src/ics/generate.ts` uniquement.
* **Filtres** : références stables uniquement (slugs, `source:externalId`) ; un changement de `FilterRuleSchema` doit rester rétrocompatible avec les vues stockées (`version: 1`) ou fournir une migration de config.
* **Sources** : respecter `HOST_MIN_INTERVAL_MS` ; pas de boucle d'appels réels ; User-Agent sans URL (ESPN).
* **Web** : entrées validées par Zod ; mutation de vue = jeton d'édition ou session propriétaire ; aucun secret en `public`.
* **UI** : texte en français ; états chargement / erreur / vide.

---

## 🧪 PHASE 4 : Porte de Vérification (« Evidence Before Claims »)

> [!CAUTION]
> **Interdiction d'affirmer qu'une tâche est terminée sans preuve terminale fraîche.**

```bash
pnpm check     # = pnpm typecheck && pnpm test && pnpm build
```
Code de sortie 0 exigé. En cas d'échec, corriger à la racine.

4. **Preuve des cas limites** : pour chaque cas annoncé en Phase 2, citer le test et vérifier qu'il apparaît dans la sortie Vitest. Un cas sans test doit être justifié par un garde-fou explicite et marqué 🛡️ dans `docs/EDGE_CASES.md`.
5. **Auto-contrôle sécurité** : si le diff touche `apps/web/server/`, `packages/db/src/views.ts`, `packages/connectors/src/http.ts`, `nuxt.config.ts`, `.env.example` ou le `Dockerfile`, relire le diff avec la checklist `security-auditor` (ou `/security-audit <chemin>`). Toute faille 🔴 bloque la clôture.
6. **Migration** : si `schema.ts` a changé, vérifier que la migration générée est présente et que `createTestDb()` l'applique (tests DB verts).

---

## 📦 PHASE 5 : Bilan Final (PAS D'AUTO-COMMIT)

> [!CAUTION]
> **Interdiction d'exécuter `git commit` automatiquement.** L'agent prépare, audite le diff et fournit la commande prête à copier.

### 5.1 Propreté du diff
```bash
git status
git diff
```
Aucun log de debug, fichier temporaire, code mort, `any`, token ou fixture contenant un en-tête d'authentification ; `docs/EDGE_CASES.md` synchronisé.

### 5.2 Rapport de clôture (5 lignes max)
1. **Fichiers modifiés** (code, migration, docs).
2. **Preuves** : `pnpm check` (typecheck OK, X/X tests, build OK).
3. **Cas limites & sécurité** : IDs couverts (`UPS-04 ✅`…), résultat de l'auto-contrôle sécurité.
4. **Test local** : `pnpm dev` → `http://localhost:3000` (et `pnpm sync <connecteur>` si pertinent).
5. **Commande de commit** :
   ```bash
   git add <fichiers>
   git commit -m "<type>(<scope>): <description> (#<NUMERO>)"
   git push origin HEAD   # puis ouvrir une PR ; aucun déploiement implicite
   ```
