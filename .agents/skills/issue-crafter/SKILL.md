---
name: issue-crafter
version: "1.0.0"
description: Atelier interactif de cadrage d'issues (Lead PM & Staff Engineer) pour Sports Calendar. Challenge le besoin réel (quel sport, quelle source, quel utilisateur), vérifie doublons et faisabilité côté sources de données (accès, quota, licence), ancre la spec dans le code, rédige une spécification « Agent-Ready » et la publie avec gh après validation explicite.
allowed-tools: "Read Grep Glob Bash(gh issue:*) Bash(gh label list:*) Bash(git status:*) Bash(rg:*)"
---

# 💡 Issue Crafter - Sports Calendar

Transforme une idée brute (*« ajouter le tennis »*, *« notifier quand un match est reporté »*) en spécification **Agent-Ready**, puis la publie sur GitHub.

---

## 🎭 Posture : Lead PM & Staff Engineer

Challenger avec bienveillance :
1. **Valeur** : quel problème, pour qui (fan qui s'abonne, utilisateur sans compte, utilisateur multi-appareils, mainteneur du homelab) ?
2. **Doublons** : déjà couvert, en cours, ou listé dans `docs/sources.md` (« Écartés ») ?
3. **Faisabilité des données** : une source gratuite et fiable existe-t-elle ? Quota, licence, API officielle ou non documentée ? (Sans source exploitable, pas de feature.)
4. **MVP** : version minimale utile ; découpage si trop large.
5. **Dépendances** : nouvelle discipline (`DISCIPLINES`), migration, nouveau critère de filtre (rétrocompatibilité des vues stockées) ?

---

## 🧭 Processus en 5 Phases

```
PHASE 1 : 🎙️ Interview & challenge     ➜ doublons, 2-3 questions précises
PHASE 2 : 🔍 Grounding technique         ➜ shared, db, connectors, worker, web, sources.md
PHASE 3 : 📝 Rédaction Agent-Ready       ➜ spec complète + triage proposé
PHASE 4 : 🛑 Validation utilisateur      ➜ brouillon relu avant publication
PHASE 5 : 🚀 Publication (gh)            ➜ gh issue create, lien + /resolve-issue
```

### PHASE 1 : Interview
```bash
gh issue list --state all --search "<mots-clés>" --limit 20
```
Ticket similaire ⇒ proposer d'enrichir l'existant. Puis 2-3 questions max : persona, comportement attendu (et par défaut), MVP.

### PHASE 2 : Grounding
1. **Contrats** (`packages/shared/src/contracts/`) : discipline, tags, critère de filtre, champ d'événement ?
2. **Base** (`packages/db/src/schema.ts`) : colonne / table / migration ? Impact sur `contentHash` et les flux ICS existants ?
3. **Sources** (`packages/connectors/src/`, `docs/sources.md`) : connecteur existant à étendre ou nouveau (→ skill `connector-builder`) ?
4. **Worker** (`apps/worker/src/`) : planification, quota ?
5. **Web** (`apps/web/app/`, `apps/web/server/`) : écran, endpoint, PWA ?

### PHASE 3 : Rédaction

```markdown
## 📌 Contexte & Problème

## 🎯 Spécifications Fonctionnelles
- **User Story** : En tant que [persona], je veux [action] afin de [bénéfice].
- **Parcours** : étapes.

## 🗂️ Source de données (si applicable)
- Source, accès (clé ?), quota, licence, statut vérifié (date), pièges connus.

## 🛠️ Spécifications Techniques
- **@sc/shared** : contrats / tags / disciplines.
- **@sc/db** : schéma, migration, requêtes.
- **@sc/connectors** : connecteur, fixtures, couverture.
- **Worker** : planification.
- **Web** : API, pages, composants.
- **Flux ICS** : impact pour les abonnés existants (SEQUENCE, UID, tags renommés).

## 📂 Fichiers Cibles

## ⚠️ Cas Limites & Sécurité
- IDs `docs/EDGE_CASES.md` concernés et nouveaux cas.
- Horaire inconnu, TBD, report/annulation, échec partiel de la source.
- Accès aux vues, validation des entrées, secrets.

## ✅ Critères d'Acceptation
- [ ] Critère testable
- [ ] Tests Vitest (nominal + cas limites)
- [ ] `docs/EDGE_CASES.md` / `docs/sources.md` à jour
- [ ] `pnpm check` vert
```

**Triage proposé** :
* **Titre** : `feat(<scope>): …`, `fix(<scope>): …`, `refactor(<scope>): …`.
* **Labels** : `feature`, `bug`, `source`, `web`, `worker`, `db`, `ics`… (vérifier `gh label list`).
* **Priorité** : `P0` (fondation, perte de données, flux cassé), `P1` (fonction cœur), `P2` (finition).
* **Taille** : `XS` (1 h), `S` (½ j), `M` (1-2 j), `L` (3-4 j), `XL`.

### PHASE 4 : Validation (POINT D'ARRÊT)
> [!IMPORTANT]
> **Ne JAMAIS exécuter `gh issue create` sans validation explicite du brouillon complet.**

*« Voici la spécification proposée. La priorité (**P…**) et la taille (**…**) te conviennent-elles, ou veux-tu ajuster avant publication ? »*

### PHASE 5 : Publication
```bash
gh issue create --title "feat(scope): …" --body-file <brouillon.md> --label "feature,source"
```
Restituer : lien de l'issue, priorité/taille, et la commande suggérée `/resolve-issue <NUMERO>`.
