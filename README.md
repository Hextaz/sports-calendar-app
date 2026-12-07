# Sports Calendar

Agrégateur de calendriers sportifs et esport (F1, foot, rugby, biathlon, LoL, Valorant, CS2, Rocket League, CoD…) :
une PWA pour composer ses calendriers avec des filtres modulaires, et des flux `.ics` dynamiques
à ajouter dans Google Agenda, Apple Calendrier, Outlook, etc.

- **Sans compte** : les calendriers sont gardés sur l'appareil (et sur le serveur via un lien secret).
- **Avec un compte** (Discord ou Google) : ils sont sauvegardés et synchronisés entre tes appareils.

## Filtres

Un calendrier = une liste de **règles** combinées en OU. Dans une règle, les critères sont combinés en ET :

| Exemple | Règle |
|---|---|
| Toute la Ligue des champions | compétition `football-cl` |
| F1 sans essais libres | discipline `f1` + exclure le tag `practice` |
| Gentle Mates sur tous les jeux | organisation `gentle-mates` |
| PSG et OM en Ligue 1 | compétition `football-fl1` + 2 équipes |
| Finales RLCS uniquement | compétition RLCS + tag `playoffs` |

Les règles stockent des références stables (slugs, `source:id`), jamais d'identifiants internes :
un flux `.ics` reste valide d'une saison à l'autre. Option **anti-spoiler** : pas de scores dans le flux.

## Architecture

Monorepo pnpm, 100 % TypeScript :

```
packages/shared      contrats Zod (événement normalisé, filtres), générateur ICS, présentation
packages/db          schéma Drizzle + migrations, upserter, requêtes de filtres, vues
packages/connectors  OpenF1, PandaScore, football-data.org, ESPN rugby, IBU
apps/worker          planificateur adaptatif (chaud 20 min / froid 12 h), logs, alertes Discord
apps/web             Nuxt 4 + Nuxt UI : PWA, API, /ics/<slug>.ics, connexion OAuth
```

Le worker récupère les sources, valide, puis fait un upsert idempotent : un changement d'horaire
incrémente la `SEQUENCE` ICS, un match disparu de la source passe en `CANCELLED` (jamais supprimé
brutalement, purgé après 7 jours). Détails des sources et de leurs limites : [docs/sources.md](docs/sources.md).

## Déploiement (homelab)

```bash
cp .env.example .env   # remplir POSTGRES_PASSWORD, NUXT_APP_SECRET, NUXT_PUBLIC_APP_URL, les tokens
docker compose up -d --build
```

L'app écoute sur le port 3000 ; mettre un tunnel Cloudflare ou un reverse proxy devant pour le HTTPS
(les applis d'agenda exigent une URL publique pour s'abonner).

### Clés et comptes

- **PandaScore** (esport) : compte gratuit sur app.pandascore.co → `PANDASCORE_TOKEN`.
- **football-data.org** : inscription gratuite → `FOOTBALL_DATA_TOKEN`.
- **OpenF1**, **ESPN rugby** : sans clé.
- **Discord OAuth** : discord.com/developers/applications → New Application → OAuth2 → ajouter
  le redirect `https://<ton-domaine>/auth/discord` → copier Client ID / Client Secret.
- **Google OAuth** : console.cloud.google.com → API et services → Écran de consentement (externe) →
  Identifiants → ID client OAuth « Application Web » → URI de redirection `https://<ton-domaine>/auth/google`.
- `NUXT_PUBLIC_AUTH_PROVIDERS` liste les boutons affichés (`discord,google`, ou vide pour aucun).

## Développement

Node 22+, pnpm 10, un PostgreSQL 16 local.

```bash
pnpm install
export DATABASE_URL=postgres://sc:sc@localhost:5432/sports_calendar
pnpm db:migrate                 # migrations + catalogue (disciplines, organisations)
pnpm sync openf1                # une synchro ponctuelle : pnpm sync [connecteur] [hot|cold]
pnpm dev:worker                 # worker en continu
NUXT_DATABASE_URL=$DATABASE_URL NUXT_APP_SECRET=$(openssl rand -base64 32) pnpm dev
```

```bash
pnpm test        # Vitest (DB testée avec PGlite, connecteurs avec des réponses réelles enregistrées)
pnpm typecheck
```

Après une modification de `packages/db/src/schema.ts` : `pnpm db:generate`.

## Contribuer (humains et agents IA)

Les consignes du projet sont dans [AGENTS.md](AGENTS.md) (alias `CLAUDE.md` / `GEMINI.md`). Les processus
sont des skills dans `.agents/skills/`, utilisables avec Claude Code via des commandes :

| Commande | Rôle |
|---|---|
| `/resolve-issue <n°>` | Rituel de résolution d'issue (plan validé, TDD, `pnpm check`, sans commit auto) |
| `/add-connector <source>` | Ajouter ou réparer une source de données |
| `/create-issue [idée]` | Cadrer une idée et la publier en issue « Agent-Ready » |
| `/code-review [--full \| chemin]` | Revue de code |
| `/test-audit [--all \| chemin]` | Audit des tests |
| `/security-audit [--full \| chemin]` | Audit de sécurité |

Registres vivants : [docs/EDGE_CASES.md](docs/EDGE_CASES.md) (cas limites et tests associés) et
[docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) (problèmes connus).
