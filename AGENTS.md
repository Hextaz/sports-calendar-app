# Sports Calendar - Directives pour Claude Code & Antigravity

## 📌 Vue d'ensemble du Projet

**Sports Calendar** agrège les calendriers sportifs et esport (F1, football, rugby, biathlon, LoL, Valorant, CS2, Rocket League, CoD…) : une PWA pour composer des calendriers via des filtres modulaires, et des flux `.ics` dynamiques auxquels on s'abonne depuis Google Agenda, Apple Calendrier ou Outlook. Compte facultatif (Discord / Google) : il sert uniquement à synchroniser ses calendriers entre appareils.

### Architecture du Monorepo (pnpm, TypeScript strict)
* **`packages/shared`** (`@sc/shared`) : contrats Zod (`NormalizedEventInputSchema`, `SportConnector`, `FilterRuleSchema`, `CalendarViewConfigSchema`), catalogue `DISCIPLINES`, générateur ICS RFC 5545 (`src/ics/generate.ts`), modèle de lecture `EventView` et présentation (`src/present.ts` : anti-spoiler, résumé, durée estimée). **Aucune dépendance** vers `db`, `connectors` ou les apps.
* **`packages/db`** (`@sc/db`) : schéma Drizzle (`src/schema.ts`), migrations SQL générées (`migrations/`), seed du catalogue et des organisations (`src/seed/`), **upserter** (`src/upserter.ts`), requêtes de filtres (`src/queries/events.ts`), vues sauvegardées et comptes (`src/views.ts`), journaux de synchro (`src/sync-logs.ts`), base de test PGlite (`src/testing.ts`).
* **`packages/connectors`** (`@sc/connectors`) : un dossier par source (`openf1/`, `pandascore/`, `football-data/`, `espn-rugby/`, `ibu/`) avec `index.ts`, test et `__fixtures__/` (réponses réelles tronquées). Client HTTP partagé (`src/http.ts` : User-Agent, intervalle min. par hôte, retries 429/5xx, timeout). Registre `CONNECTORS` + `HOST_MIN_INTERVAL_MS` dans `src/index.ts`.
* **`apps/worker`** (`@sc/worker`) : boucle de synchro (`src/main.ts`), planification pure chaud/froid (`src/plan.ts`), exécution + logs + alerte Discord (`src/sync.ts`), CLI ponctuelle (`src/cli.ts`).
* **`apps/web`** (`@sc/web`) : Nuxt 4 + Nuxt UI 4 + PWA. API Nitro (`server/api/`), flux `server/routes/ics/[file].get.ts`, OAuth (`server/routes/auth/`, nuxt-auth-utils), UI (`app/pages`, `app/components`, `app/composables/useCalendars.ts`).
* **`docs/`** : `sources.md` (constats vérifiés sur chaque API), **`EDGE_CASES.md`** (registre vivant des cas limites, IDs stables), **`KNOWN_ISSUES.md`** (bugs constatés non corrigés). **`design/`** : maquettes de l'interface (captures PNG) et fondations visuelles (`design/README.md`).

### Flux de données
```
API externes ─▶ connecteur (fetch + normalisation Zod) ─▶ { events, coverage, warnings }
            ─▶ upserter (hash de contenu, SEQUENCE ICS, annulation par couverture) ─▶ PostgreSQL
            ─▶ findEvents(config de filtres) ─▶ API web / flux .ics
```

---

## 🌐 Configuration propre à chaque instance

Les consignes publiques décrivent l'architecture et les commandes du projet. Les adresses d'administration, inventaires de services, chemins d'hébergement du homelab et procédures d'exploitation propres au mainteneur restent hors du dépôt Git.

- Utiliser uniquement les environnements et services explicitement autorisés pour la tâche. Une URL citée dans une documentation ne donne pas l'autorisation de contacter le service.
- Fournir les paramètres et secrets par l'environnement de l'instance (`.env`, jamais commité). Ne jamais placer de token dans une URL, un exemple versionné, un log, une fixture ou un message GitHub.
- **Quotas des sources** : PandaScore (1000 req/h) et football-data.org (10 req/min) sont partagés avec la production. Pas de boucle d'appels réels en développement ; préférer les fixtures. Une nouvelle fixture se capture **une fois**, se tronque, et ne contient aucun en-tête ni token.
- Analyser les diagnostics localement par défaut. Avant tout partage de logs, dumps ou données d'utilisateurs (vues, identités OAuth), retirer secrets et données personnelles.
- Ne pas déployer ni contacter la production pour une simple tâche de développement.

---

## 🛠️ Maintenance de cette Doc & des Skills (Source Unique)

* **`.agents/skills/*/SKILL.md` est la source unique** de chaque processus. Ce fichier (`AGENTS.md`, et ses alias symlinks `CLAUDE.md` / `GEMINI.md`), les symlinks `.claude/skills/*` et les commandes `.claude/commands/*.md` ne font que **pointer** vers les skills : ne jamais y recopier le contenu d'un skill.
* Toute évolution d'un processus se fait dans le `SKILL.md` concerné, avec un **bump de `version`** dans son frontmatter.
* Les rapports d'audit préfixent leurs IDs d'anomalies par **`AUD-`** (`AUD-SEC-01`, `AUD-UPS-01`…) pour éviter toute collision avec les IDs du registre `docs/EDGE_CASES.md` (`UPS-NN`, `ICS-NN`, `SEC-NN`…).
* Pas de sections « prompts prêts à copier » dans les skills : les correctifs se décrivent directement dans le rapport.
* `allowed-tools` dans le frontmatter d'un skill restreint les outils utilisables (ex : `issue-ritual` n'autorise aucun `git add` / `git commit` / `git push`).

---

## 🥋 Rituel Obligatoire pour Résoudre une Issue

> [!IMPORTANT]
> **Avant de toucher au code pour résoudre une issue, appliquer OBLIGATOIREMENT le Skill de rituel :**
> * **Skill complet (source unique)** : `.agents/skills/issue-ritual/SKILL.md` (accessible aussi via `.claude/skills/issue-ritual`)
> * **Commande rapide Claude Code** : `/resolve-issue <NUMERO>`

Le rituel en 5 phases — cadrage Git & issue → récapitulatif & plan avec **validation utilisateur obligatoire** → implémentation TDD strict → porte de vérification « Evidence Before Claims » (`pnpm check`) → bilan final **sans auto-commit** — est défini **uniquement** dans le `SKILL.md`.

---

## 🔌 Connector Builder (ajout ou réparation d'une source)

* **Skill complet** : `.agents/skills/connector-builder/SKILL.md`
* **Commande rapide** : `/add-connector <source ou discipline>`

## 🧐 Code Reviewer Intransigeant

* **Skill complet** : `.agents/skills/code-reviewer/SKILL.md`
* **Commandes rapides** : `/code-review` (diff courant), `/code-review --full` (global), `/code-review <chemin>`.

## 🧪 Test Auditor

* **Skill complet** : `.agents/skills/test-auditor/SKILL.md`
* **Commande rapide** : `/test-audit [--all | <module> | <fichier_test>]`.

## 🔒 Security Auditor

* **Skill complet** : `.agents/skills/security-auditor/SKILL.md`
* **Commande rapide** : `/security-audit [--full | <chemin>]`.

## 💡 Issue Crafter

* **Skill complet** : `.agents/skills/issue-crafter/SKILL.md`
* **Commande rapide** : `/create-issue [description ou idée]`.

---

## 🛠️ Commandes & Scripts Essentiels (sans mode watch)

### 1. Vérification
```bash
pnpm test            # Vitest run (packages/* + apps/worker ; DB via PGlite, connecteurs via fixtures)
pnpm typecheck       # tsc par paquet + nuxt typecheck pour apps/web
pnpm build           # build de production Nuxt
pnpm check           # les trois, comme la CI
pnpm vitest run packages/db/src/db.test.ts -t "ics_sequence"   # un fichier / un test
```

### 2. Base de données
```bash
pnpm db:generate     # après toute modification de packages/db/src/schema.ts ; commiter la migration
pnpm db:migrate      # migrations + seed (DATABASE_URL requis)
```
Ne jamais éditer une migration déjà fusionnée : en générer une nouvelle.

### 3. Synchro & développement
```bash
pnpm sync <connecteur> [hot|cold]   # synchro ponctuelle (DATABASE_URL + tokens requis)
pnpm dev:worker                     # worker en continu
pnpm dev                            # Nuxt (NUXT_DATABASE_URL, NUXT_APP_SECRET ≥ 32 caractères)
docker compose up -d --build        # stack complète (voir README.md)
```

---

## 📐 Conventions de Code & Règles Non Négociables

### 1. Contrat de normalisation
* Toute donnée entrante passe par `NormalizedEventInputSchema`. **Les connecteurs ne touchent jamais la base** et ne lèvent pas d'exception pour un échec partiel : ils renvoient `warnings`.
* Dates en **UTC ISO terminées par `Z`**. Horaire inconnu → `timeTbd: true` (événement « journée entière » dans l'ICS), jamais une heure inventée.
* Les `tags` respectent `[a-z0-9_]` et sont des critères de filtre stables (`practice`, `playoffs`, `bo5`…) : renommer un tag casse les vues existantes.

### 2. Couverture & annulation (le point le plus dangereux)
* `coverage` ne déclare **que** des tranches récupérées **entièrement**. L'upserter annule (`status='cancelled'`) les événements **futurs** de ces tranches qu'il n'a pas revus. Une couverture déclarée à tort efface des matchs de milliers d'agendas. Si le connecteur ne récupère qu'une partie de la discipline (liste de compétitions ou de ligues fixée par variable d'environnement), la couverture DOIT être limitée à ces séries via `seriesSlugs`.
* En cas d'échec partiel (une compétition, une année, une page) : ne pas déclarer la tranche concernée.
* Jamais de `DELETE` d'événement hors `purgeCancelled` (7 jours après annulation) : les clients ICS doivent voir le `STATUS:CANCELLED`.

### 3. Stabilité des flux ICS
* `UID` = `${event.id}@${domaine}` : ne jamais changer la façon de le construire.
* Tout changement d'un champ visible dans l'agenda doit être inclus dans `contentHash` (sinon `SEQUENCE` n'augmente pas et les clients gardent l'ancienne version).
* Les filtres sauvegardés n'utilisent que des **références stables** (slugs de discipline/série/organisation, `source:externalId`), jamais d'UUID de base.

### 4. Typage
* `strict` + `noUncheckedIndexedAccess` partout. Zéro `any` ; pas de `as unknown as` sauf frontière de bibliothèque documentée par un commentaire (cas actuels : `H3Event` de nuxt-auth-utils, transaction Drizzle typée en `Db`).
* Les réponses d'API externes sont parsées par Zod dans le connecteur, une seule fois.

### 5. Web (Nuxt 4 / Vue 3 / Nuxt UI)
* Toute entrée HTTP (query, body, header) est validée par Zod côté serveur (`server/utils/view-config.ts`).
* Mutations d'une vue : en-tête `x-edit-token` **ou** session propriétaire ; comparaison en temps constant.
* Aucun secret dans `runtimeConfig.public` / `NUXT_PUBLIC_*`.
* Écrans de données : états chargement (`USkeleton`), erreur, vide. UI **en français**.
* **Design** : toute issue d'interface suit `docs/design/README.md` (couleurs, palette des règles, typographie, structure de page, décisions) et les captures qu'elle cite. Une divergence volontaire avec la maquette se justifie dans la PR.

### 6. Journalisation
* Worker : JSON une ligne par événement (`{"t", "msg", ...}`) sur stdout ; erreurs avec l'objet `Error`. Ne jamais logger de token, de payload API complet ni de `edit_token`.

### 7. Registre Vivant des Cas Limites (`docs/EDGE_CASES.md`)
* Toute modification touchant l'upserter, la couverture, l'ICS, les filtres, la planification, les vues/authentification ou la normalisation d'une source DOIT maintenir `docs/EDGE_CASES.md` synchronisé (nouveau cas + test, promotion ✅, purge des cas obsolètes).

### 8. Hors périmètre volontaire
* Pas de « liens de visionnage » ni d'overrides manuels d'événements.

---

## 🐙 Conventions de Commits & PR

* **Conventional Commits** : `feat(scope)`, `fix(scope)`, `perf(scope)`, `refactor(scope)`, `test(scope)`, `docs(scope)`, `chore(scope)`.
* Scopes recommandés : `shared`, `ics`, `db`, `upserter`, `filters`, `connectors`, `openf1`, `pandascore`, `football-data`, `espn-rugby`, `ibu`, `worker`, `web`, `auth`, `pwa`, `docker`.
* Mentionner l'issue liée (`#12`). Remplir le template de PR (`.github/PULL_REQUEST_TEMPLATE.md`).
* **Interdiction d'exécuter `git commit` automatiquement** dans le cadre d'un skill : l'agent prépare les changements et propose la commande de commit, sauf demande explicite de l'utilisateur.
