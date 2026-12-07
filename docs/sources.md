# Sources de données

Constats vérifiés le 2026-12-07 par des appels réels (pas seulement la documentation).

| Discipline | Source | Clé | Limite | Statut |
|---|---|---|---|---|
| F1 | OpenF1 `api.openf1.org/v1` | non | raisonnable | ✅ utilisé |
| Esport | PandaScore `api.pandascore.co` | oui (gratuit) | 1000 req/h | ✅ utilisé |
| Football | football-data.org `api.football-data.org/v4` | oui (gratuit) | 10 req/min | ✅ utilisé |
| Rugby | ESPN `site.api.espn.com` (non documenté) | non | inconnue | ✅ utilisé |
| Biathlon | IBU `biathlonresults.com` | non | — | ⚠️ désactivé par défaut |

## F1 : OpenF1

- `meetings?year=` et `sessions?year=` ; on récupère l'année courante et la suivante.
- Les week-ends deviennent des événements « conteneurs » (non affichés), les séances des événements
  enfants taggés `practice`, `qualifying`, `sprint_qualifying`, `sprint`, `race`, `testing`.
- `is_cancelled` est respecté.
- **Jolpica/Ergast** (proposé par Gemini) n'avait pas encore le calendrier 2027 ; OpenF1 l'avait, essais compris.

## Esport : PandaScore

- Les routes utilisent des slugs différents de `/videogames` : `lol`, `valorant`, `csgo` (CS2),
  `rl`, `codmw` (CoD), `dota2`, `r6siege`, `ow`.
- Plan gratuit : `upcoming`, `running` et `past` (avec scores) fonctionnent. Pas de streams ni de
  détails joueurs.
- Couverture inégale : au moment du test, LoL ne montrait que la LEC à venir et Rocket League que
  « RLCS Club Championship Kick-Off 2027 ». C'est la source qui limite, pas le code.
- Adversaire inconnu → slot `TBD`, statut `tentative`.
- Des matchs « upcoming » peuvent rester bloqués dans le passé : ignorés au-delà de 12 h.
- Organisations multi-jeux : table curatée dans `packages/db/src/seed/organizations.ts`
  (PandaScore n'a pas de notion d'organisation). Gentle Mates a 7 équipes, dont « Paris Gentle Mates »
  (137632) pour la CDL. À compléter quand une structure ouvre une nouvelle section.

## Football : football-data.org

- 13 compétitions gratuites (TIER_ONE) : CL, PL, ELC, FL1, BL1, SA, PD, DED, PPL, BSA, EC, WC, CLI.
  Pas d'Europa League, de coupes nationales ni de Ligue 2.
- 10 requêtes/min : le client espace les appels de 6,5 s sur cet hôte.
- Statut `SCHEDULED` = horaire pas encore fixé, avec une heure fictive à minuit UTC → `timeTbd`.
  `TIMED` = horaire confirmé.
- Fenêtre chaude : une seule requête `/v4/matches?dateFrom&dateTo` ; froide : une par compétition.

## Rugby : ESPN (non documenté)

- `.../apis/site/v2/sports/rugby/<leagueId>/scoreboard?dates=YYYYMM` : les plages `YYYYMMDD-YYYYMMDD`
  renvoient 400.
- Ligues : Top 14 270559, Champions Cup 271937, Challenge Cup 272073, Six Nations 180659,
  Nations Championship 17567, Rugby Championship 244293, Coupe du monde 164205, tests 289234,
  Premiership 267979, URC 270557.
- `timeValid: false` → `timeTbd`. Les matchs à venir ont un score « 0 » : on ne garde le score que
  pour les matchs en cours ou terminés.
- L'Akamai d'ESPN renvoie 403 si le User-Agent contient une URL : garder `sports-calendar/0.1`.
- API non officielle : peut changer sans préavis. Les tests reposent sur une fixture réelle.

## Biathlon : IBU

- `Seasons` répond 200, mais `Events`, `Competitions` et `Cups` répondaient **401** depuis le réseau
  de test (probablement un filtrage par IP de datacenter). Le connecteur est écrit et testé sur des
  fixtures reconstituées à partir du format public, mais désactivé tant que `IBU_ENABLED` ≠ `true`.
- À vérifier depuis le homelab :

  ```bash
  curl -s -o /dev/null -w '%{http_code}\n' 'https://biathlonresults.com/modules/sportapi/api/Events?SeasonId=2627&Level=1'
  ```

  `200` → mettre `IBU_ENABLED=true`.

## Écartés (V2 éventuelle)

- **Tennis de table (WTT)** : API interne sur des hôtes Azure Front Door hachés, trop fragile.
- **Liquipedia** : exige gzip et limite immédiatement ; réservé à un complément ponctuel.
- **lolesports.com** : 403 hors navigateur.
- **TheSportsDB** : la clé de test publique « 3 » est désactivée (la « 123 » fonctionne), données moins
  fiables que les sources dédiées.
- Logos : servis directement par les sources ; un proxy/cache d'images serait utile en V2.

## Planification (worker)

- Fenêtre **chaude** toutes les 20 min pour les disciplines ayant un événement dans les 48 h
  (pages limitées), fenêtre **froide** toutes les 12 h (tout l'horizon).
- Échec → backoff exponentiel ; alerte Discord après 3 échecs consécutifs (`DISCORD_ALERT_WEBHOOK_URL`).
- État visible sur `/api/health`.
