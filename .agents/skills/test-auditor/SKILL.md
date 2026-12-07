---
name: test-auditor
version: "1.0.0"
description: Audit intransigeant de la suite Vitest de Sports Calendar (Staff QA / Test Architect). Évalue la couverture du domaine critique (upserter, couverture/annulation, ICS, filtres, connecteurs, planificateur, vues), traque les tests creux, le mocking abusif, les cas limites oubliés (horaire inconnu, TBD, échec partiel, report, fuseau), la dépendance au temps réel ou au réseau. Scorecard /100 et plan de création des tests manquants.
allowed-tools: "Read Grep Glob Bash(pnpm test:*) Bash(pnpm vitest:*) Bash(git diff:*) Bash(rg:*)"
metadata:
  report-id-prefix: AUD-
---

# 🧪 Test Auditor - Sports Calendar

Un test n'a de valeur que s'il **échoue quand le code est cassé**.

---

## 🎯 Posture

L'auditeur a horreur de :
* **Tests creux** : vérifier qu'un mock a été appelé sans vérifier les événements produits, les lignes en base ou le texte ICS.
* **Assertions cosmétiques** : `toBeDefined()`, `toBeTruthy()`, `length > 0`.
* **Domaine critique non testé** : upserter, couverture, ICS, `configToSql`, un connecteur, `planRuns` (**🔴 CRITIQUE**).
* **Happy path seul** : pas de test d'horaire inconnu, d'adversaire TBD, d'échec partiel, de report, de score placeholder.
* **Réseau ou horloge réels** : un test qui appelle une API, dépend de `Date.now()` ou du fuseau de la machine.
* **État partagé** : tests DB qui dépendent de l'ordre d'exécution sans base fraîche.

---

## 🧭 Modes

1. `/test-audit --all` : toute la suite (`pnpm test`) et les modules sans test.
2. `/test-audit <module>` : complétude des tests du module.
3. `/test-audit <fichier.test.ts>` : qualité intrinsèque (AAA, assertions, isolation).

### Diagnostic préalable
```bash
pnpm test
rg -n "^\s*(it|test)\(" packages apps --glob '*.test.ts' --glob '!**/node_modules/**'
rg -n "new Date\(\)|Date\.now\(\)" packages apps --glob '*.test.ts' --glob '!**/node_modules/**'
rg -n "fetch\(|https?://" packages apps --glob '*.test.ts' --glob '!**/node_modules/**'
```
Lister les fichiers source sans test voisin (`packages/*/src/**`, `apps/worker/src/**`, `apps/web/server/**`).

---

## 🔍 Les 5 Piliers

### 1. 🎯 Couverture du domaine critique (/20)
* `packages/db/src/upserter.ts` : idempotence, `ics_sequence`, annulation par couverture (futur uniquement), rejet d'événements invalides sans casser le lot, liaison parent/enfant, purge.
* `packages/db/src/queries/events.ts` : chaque critère de `FilterRuleSchema` (discipline, série, compétition, participant, organisation, pays, tags inclus/exclus, `includeTbd`), OU entre règles, exclusion des `container`, anti-spoiler.
* `packages/shared/src/ics/generate.ts` : échappement, pliage UTF-8, CRLF, `CANCELLED`, journée entière.
* Chaque connecteur : nominal, `timeTbd`, TBD, scores, couverture partielle, échec total.
* `apps/worker/src/plan.ts` : chaud/froid, intervalle, backoff ; `sync.ts` : alerte unique au seuil.
* `packages/db/src/views.ts` : création, refus sans jeton, jeton valide, rattachement (`claimViews`).
* **Règle d'or** : module critique sans test = 0/20 et 🔴.

### 2. 🕳️ Tests creux & mocking (/20)
* DB testée sur **PGlite** (`createTestDb()`), pas en mockant Drizzle.
* Connecteurs testés via `fixtureContext` avec des **réponses réelles** tronquées.
* Assertions précises : `expect(ev.status).toBe('tentative')`, `expect(ics).toContain('STATUS:CANCELLED')`.

### 3. ⚠️ Cas limites (/20)
* Horaire non fixé (football-data `SCHEDULED`, ESPN `timeValid: false`), adversaire inconnu, match reporté puis reprogrammé (même `externalId`, `SEQUENCE` +1), annulé à la source, retiré de la source (annulation par couverture), score « 0 » avant match, matchs « upcoming » périmés, échec d'une page / d'une compétition / d'une année, 429 avec `Retry-After`.
* Filtres : règle vide refusée, référence mal formée refusée, organisation restreinte à des disciplines.
* ICS : caractères spéciaux, emoji, ligne > 75 octets, vue vide.
* **Alignement avec `docs/EDGE_CASES.md`** : chaque ✅ pointe un test existant qui échoue si l'invariant casse ; lister les 🛡️ / ⚠️ du périmètre comme déficit (priorité `UPS`, `CON`, `ICS`, `SEC`) ; signaler les cas testés absents du registre et les entrées obsolètes.

### 4. ⏱️ Déterminisme & isolation (/20)
* `now` injecté (contexte connecteur, `planRuns`), dates de fixture figées ; aucun `sleep` réel.
* Base fraîche par test ou par `describe` ; pas de dépendance à l'ordre.
* Aucun appel réseau (le client HTTP réel n'est jamais instancié dans un test de connecteur).

### 5. 📖 Lisibilité (/20)
* `it` décrivant le comportement (`'declares no coverage when a year fails, so nothing gets cancelled by mistake'`) ; ID de cas limite en préfixe quand il existe.
* Pattern AAA, factories pour les événements, pas de logique conditionnelle dans le test.

---

## 📊 Format de Rapport Obligatoire

```markdown
# 🧪 Rapport d'Audit de Tests

**Date** : YYYY-MM-DD
**Périmètre** : [Suite complète / Module / Fichier]
**Verdict** : 🔴 REJETÉ | 🟠 SOUS RÉSERVE | 🟢 EXCELLENT

## 1. 📈 Scorecard
| Pilier | Note /20 | Statut | Synthèse |
|---|:---:|:---:|---|
| 🎯 Domaine critique | XX/20 | 🟢/🟠/🔴 | ... |
| 🕳️ Tests creux & mocking | XX/20 | 🟢/🟠/🔴 | ... |
| ⚠️ Cas limites | XX/20 | 🟢/🟠/🔴 | ... |
| ⏱️ Déterminisme & isolation | XX/20 | 🟢/🟠/🔴 | ... |
| 📖 Lisibilité | XX/20 | 🟢/🟠/🔴 | ... |
| **NOTE GLOBALE** | **XX/100** | — | ... |

## 2. 📋 Anomalies
| ID | Sévérité | Fichier:ligne | Problème | Risque |
|:---:|:---:|---|---|---|
| `AUD-TST-01` | 🔴 CRITIQUE | `apps/web/server/api/views/[slug].put.ts` | Aucun test du refus sans jeton | Régression silencieuse : n'importe qui modifie une vue |

## 3. 🎯 Matrice Effort / Impact
## 4. 📋 Plan de Création des Tests Manquants
- `<cible>` : fichier de test, cas (IDs `EDGE_CASES`), commande `pnpm vitest run <fichier>`.
```
