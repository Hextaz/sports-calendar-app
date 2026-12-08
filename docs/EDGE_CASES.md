# 🛡️ Registre des Cas Limites & Invariants — Sports Calendar

Ce document consigne les **cas limites**, **invariants d'intégrité des données** et **règles de sécurité** de Sports Calendar (`@sc/shared`, `@sc/db`, `@sc/connectors`, `@sc/worker`, `@sc/web`). Tout cas limite découvert ou corrigé est ajouté ici et couvert par un test Vitest.

---

## 🧭 Règle d'Or
> **Un cas limite n'est maîtrisé que s'il est validé par un test automatisé (`pnpm test`) ou par un garde-fou défensif explicite (contrainte SQL, schéma Zod, contrôle d'accès).**

### Légende « Couverture »
| Statut | Signification |
| :--- | :--- |
| ✅ **Testé** | Couvert par un test Vitest qui échoue si l'invariant est cassé. |
| 🛡️ **Garde-fou** | Protégé par du code défensif ou une contrainte, **sans test automatisé**. Candidat prioritaire au TDD. |
| ⚠️ **Non couvert** | Comportement fragile ou absent. Doit faire l'objet d'une issue (`/create-issue`). |

### Convention de maintenance
* **Identifiants stables** : `DOMAINE-NN`. Ne jamais réutiliser l'ID d'une entrée purgée.
* **Ajouter** : tout cas introduit ou corrigé ➜ nouvelle ligne + test référencé.
* **Promouvoir** : test écrit pour une ligne 🛡️/⚠️ ➜ passer en ✅ et pointer le test.
* **Purger** : règle disparue ou refondue ➜ supprimer ou réécrire l'entrée dans le même diff.
* Les tests sont référencés par `fichier › nom du test`.

---

## 1. 🗃️ Upserter & intégrité des données (`packages/db/src/upserter.ts`)

| ID | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- |
| **UPS-01** | Même lot d'événements synchronisé deux fois. | Aucune écriture inutile : `unchanged` = total, `ics_sequence` inchangé. | ✅ `db.test.ts › is idempotent and keeps ics_sequence when nothing changed` |
| **UPS-02** | Horaire d'un match déplacé à la source (même `externalId`). | Mise à jour + `ics_sequence` +1 pour que les agendas remplacent l'événement. | ✅ `db.test.ts › bumps ics_sequence when the start time moves` |
| **UPS-03** | Un événement du lot est invalide (Zod). | Événement rejeté avec un avertissement, le reste du lot est écrit. | ✅ `db.test.ts › rejects invalid events without failing the batch` |
| **UPS-04** | Événement futur absent d'une tranche **entièrement** couverte. | Passe en `cancelled` (jamais supprimé) ; les événements **passés** ne sont jamais annulés. | ✅ `db.test.ts › cancels future events missing from a fully covered slice, never past ones` |
| **UPS-05** | Événement annulé depuis plus de 7 jours. | Purgé par `purgeCancelled` ; avant, il reste servi en `STATUS:CANCELLED`. Un événement que la source renvoie encore (annulé à la source, `last_seen_at` récent) n'est **pas** purgé : sinon il serait réinséré avec un nouvel id, donc un nouvel UID ICS. | ✅ `db.test.ts › cancels future events missing from a fully covered slice, never past ones`, `› does not purge cancelled events the source still returns` |
| **UPS-06** | Participant d'une organisation curatée (Gentle Mates, Karmine Corp, Vitality). | `organization_id` renseigné après chaque synchro (`applyOrganizationMap`). | ✅ `db.test.ts › links curated organizations to participants` |
| **UPS-07** | Événement enfant (séance F1) reçu avant ou avec son parent (week-end). | Lien `parent_event_id` résolu via `parentExternalId` dans le même run. | 🛡️ résolution dans `upsertEvents`, sans test dédié |
| **UPS-08** | Événement annulé par la couverture puis réapparu à la source, même inchangé. | Repasse au statut de la source, `cancelled_at` effacé, `ics_sequence` +1 (l'annulation par couverture vide `content_hash`). | ✅ `db.test.ts › restores an event cancelled by coverage when it comes back unchanged` |
| **UPS-10** | Changement d'un champ visible dans l'agenda autre que l'horaire (`shortName` d'un participant, nom de série ou de compétition, `kind`). | `contentHash` change, `ics_sequence` +1. | ✅ `db.test.ts › bumps ics_sequence when a participant short name changes` |
| **UPS-11** | Couverture limitée à certaines séries (`Coverage.seriesSlugs`). | Seuls les événements de ces séries peuvent être annulés ; les autres séries de la discipline ne sont pas touchées. | ✅ `db.test.ts › only cancels events of the series listed in a scoped coverage` |
| **UPS-09** | Deux synchros concurrentes de la même source. | Le worker exécute les runs séquentiellement (une seule boucle `tick`). Un second worker n'est pas supporté. | 🛡️ boucle unique dans `apps/worker/src/main.ts` |

## 2. 🔌 Connecteurs (`packages/connectors/src/*`)

| ID | Source | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- | :--- |
| **CON-01** | OpenF1 | Week-end + séances. | Week-end = `container`, séances = enfants taggés (`practice`, `qualifying`, `sprint`, `race`…). | ✅ `openf1.test.ts › normalizes meetings as containers and sessions as children` |
| **CON-02** | OpenF1 | Séance `is_cancelled`. | `status: cancelled` ; couverture déclarée si les deux années ont réussi. | ✅ `openf1.test.ts › marks cancelled sessions and declares full coverage` |
| **CON-03** | OpenF1 | Une des deux années en échec. | **Aucune** couverture (rien n'est annulé par erreur). | ✅ `openf1.test.ts › declares no coverage when a year fails, so nothing gets cancelled by mistake` |
| **CON-04** | PandaScore | Match de bracket sans adversaire connu. | Slot `label: 'TBD'`, statut `tentative`. | ✅ `pandascore.test.ts › keeps TBD bracket matches as tentative with placeholder slots` |
| **CON-05** | PandaScore | Match « upcoming » resté dans le passé. | Ignoré au-delà de 12 h. | ✅ `pandascore.test.ts › ignores stale "upcoming" matches that are weeks old` |
| **CON-06** | PandaScore | Un jeu en échec. | Couverture seulement pour les jeux récupérés entièrement. | ✅ `pandascore.test.ts › declares coverage only for games fetched completely` |
| **CON-07** | PandaScore | Tous les jeux en échec. | Le run échoue (backoff + alerte). | ✅ `pandascore.test.ts › fails the run when every game fails` |
| **CON-08** | football-data | `SCHEDULED` (minuit UTC fictif) vs `TIMED`. | `SCHEDULED` ⇒ `timeTbd: true` ; `TIMED` ⇒ heure confirmée. | ✅ `football-data.test.ts › maps TIMED to a confirmed time and SCHEDULED to "time TBD"` |
| **CON-09** | football-data | Une compétition en échec (fenêtre froide). | Aucune couverture `football` pour ce run. Sinon, la couverture est limitée aux compétitions voulues (`FOOTBALL_DATA_COMPETITIONS`). | ✅ `football-data.test.ts › declares no coverage if one competition fails` |
| **CON-10** | football-data | Fenêtre chaude. | Une seule requête `/v4/matches`, filtrée sur les compétitions voulues ; couverture limitée à leurs séries. | ✅ `football-data.test.ts › hot window uses one multi-competition request and filters wanted competitions` |
| **CON-11** | ESPN rugby | Score « 0 » envoyé pour un match à venir. | Score ignoré tant que le match n'est pas `live`/`finished`. | ✅ `espn-rugby.test.ts › ignores the "0" placeholder score ESPN sends for scheduled matches` |
| **CON-12** | ESPN rugby | Couverture mensuelle. | Couvre exactement les mois récupérés, limitée aux ligues de `ESPN_RUGBY_LEAGUES`. | ✅ `espn-rugby.test.ts › covers exactly the fetched months, scoped to the configured leagues` |
| **CON-13** | ESPN rugby | `timeValid: false`. | `timeTbd: true`. | 🛡️ mappé dans le connecteur, sans test dédié |
| **CON-14** | IBU | `IBU_ENABLED` absent. | Connecteur inactif, avertissement explicite. | ✅ `ibu.test.ts › is disabled unless IBU_ENABLED=true` |
| **CON-16** | IBU, OpenF1 | Événement commencé sans heure de fin (`date_end` absent). | Fin estimée (durée par défaut de la discipline, 4 jours pour un week-end F1) : passe en `finished` au lieu de rester `live`. | ✅ `util.test.ts › falls back to an estimated end, so a started event does not stay live forever` |
| **CON-15** | Tous | 429 / 5xx avec `Retry-After`. | Retry borné par `createFetchJson`, intervalle minimal par hôte. | 🛡️ `packages/connectors/src/http.ts`, sans test |

## 3. 📅 Flux ICS (`packages/shared/src/ics/generate.ts`, `apps/web/server/routes/ics/`)

| ID | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- |
| **ICS-01** | Texte contenant `,` `;` `\` ou retour ligne (nom d'équipe, compétition). | Échappé selon RFC 5545 (aucune injection de propriété). | ✅ `generate.test.ts › escapes RFC 5545 special characters` |
| **ICS-02** | Ligne > 75 octets avec caractères multi-octets. | Pliée sans couper un caractère UTF-8. | ✅ `generate.test.ts › folds at 75 octets without breaking multi-byte characters` |
| **ICS-03** | Horaire inconnu (`timeTbd`). | Événement journée entière, transparent. | ✅ `generate.test.ts › renders time-unknown events as all-day transparent events` |
| **ICS-04** | Événement annulé. | `STATUS:CANCELLED` émis pour que l'agenda le retire. | ✅ `generate.test.ts › emits cancelled events so subscribed calendars remove them` |
| **ICS-05** | UID d'un événement. | `${event.id}@${domaine}`, stable dans le temps. | ✅ `present.test.ts › maps status, uid and stream url` |
| **ICS-06** | Vue inconnue. | `404`, pas de calendrier vide. | 🛡️ `server/utils/ics-feed.ts › feedView` (flux combiné et flux par règle), testé manuellement (pas de tests de routes web) |
| **ICS-07** | Règle retirée du programme alors que des agendas sont abonnés à son flux (`/ics/<slug>/<règle>.ics`, #9). | Calendrier vide **valide** (`200`, sans `VEVENT`) pour que les agendas retirent ses événements, nommé « `<programme>` · règle supprimée » pour ne pas se confondre avec le flux combiné ; une vue inconnue reste en `404` (ICS-06). | ✅ `feeds.test.ts › ICS-07: a rule missing from the programme is an empty feed named as removed…`, `› ICS-07: … stays a valid empty calendar` ; 🛡️ branchement `200`/`404` dans `server/routes/ics/[slug]/[rule].get.ts`, testé manuellement (pas de tests de routes web) |
| **ICS-08** | Événement correspondant à plusieurs règles, flux par règle. | Présent uniquement dans le flux de la **première** règle (`matchedRuleIds[0]`, FLT-10) ; si l'ordre des règles change, il passe d'un flux à l'autre avec le même UID, sans doublon. Le flux combiné le contient une fois. | ✅ `feeds.test.ts › ICS-08: an event in two rules appears in one feed only…` |
| **ICS-09** | Id de règle avec caractères spéciaux (`/`, espace, accent, `.ics`, `%`) — `FilterRuleSchema.id` volontairement non durci. | Encodé (`encodeURIComponent`) dans l'URL, décodé une fois côté serveur, longueur 1-64 validée par Zod, comparé exactement ; encodage invalide ou id hors bornes → `400`. | ✅ `feeds.test.ts › ICS-09: special characters round-trip…`, `› ICS-09: rejects…` |
| **ICS-10** | Flux d'une règle étroite dans un programme dont une autre règle est large (tout le football) et dépasserait la limite de `findEvents`. | Le flux d'une règle est filtré **en SQL** (`findEvents({ firstRuleId })` : conditions de la règle + première règle correspondante) : la limite de 5000 s'applique à cette règle seule, et chaque flux ne lit que ses propres lignes. | ✅ `db.test.ts › ICS-10: firstRuleId keeps only the events whose first matching rule is that rule, before the limit` |

## 4. 🎛️ Filtres & présentation (`packages/db/src/queries/events.ts`, `packages/shared`)

| ID | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- |
| **FLT-01** | Règle sans aucun sélecteur. | Refusée par `FilterRuleSchema`. | ✅ `present.test.ts › rejects a rule without any selector` |
| **FLT-02** | Référence mal formée (`source:externalId`). | Refusée. | ✅ `present.test.ts › rejects malformed refs` |
| **FLT-03** | Organisation sur plusieurs jeux / restreinte à certaines disciplines. | Tous les jeux, ou seulement ceux demandés. | ✅ `db.test.ts › follows an organization across disciplines`, `› restricts an organization to some disciplines` |
| **FLT-04** | Série entière avec matchs TBD ; option `includeTbd: false`. | TBD inclus par défaut, exclus sur demande. | ✅ `db.test.ts › takes a whole series including TBD matches`, `› can drop TBD matches` |
| **FLT-05** | Tags exclus (F1 sans essais libres). | Séances `practice` absentes. | ✅ `db.test.ts › filters by tags (F1 without practice)` |
| **FLT-06** | Plusieurs règles. | Combinées en OU. | ✅ `db.test.ts › combines rules with OR` |
| **FLT-07** | Anti-spoiler. | Aucun score dans l'API ni dans l'ICS. | ✅ `db.test.ts › strips scores in anti-spoiler mode`, `present.test.ts › hides scores in anti-spoiler mode` |
| **FLT-08** | Événements `container` (week-ends F1). | Jamais renvoyés par `findEvents`. | 🛡️ condition SQL dans `findEvents` |
| **FLT-09** | Durée d'un match esport. | Estimée selon le format (`bo1`…`bo7`). | ✅ `present.test.ts › scales esport duration with best-of format` |
| **FLT-10** | Un événement correspond à plusieurs règles (match de KC dans « KC » et « RLCS »). | `findEvents` renvoie `matchedRuleIds` dans l'ordre des règles de la config (calculé dans la même requête) ; la couleur est celle de la première ; conservé en anti-spoiler. | ✅ `db.test.ts › FLT-10: lists the matching rules of each event in config order`, `› strips scores in anti-spoiler mode`, `present.test.ts › FLT-10: keeps the order of matchedRuleIds (first = colour) and ignores unknown ids` |
| **FLT-11** | Règle sans `color` (vue enregistrée avant #8). | Vue toujours valide ; couleur de la palette selon la position (`RULE_PALETTE[index % 8]`), identique à chaque chargement ; rendue explicite à l'ouverture de l'éditeur pour qu'un réordonnancement ne la change pas. | ✅ `palette.test.ts › FLT-11: a rule without colour takes the palette colour of its position, deterministically`, `› FLT-11: makes positional colours explicit, so reordering keeps each rule its colour`, `› FLT-11: a stored view without colours shows the same colours before and after the editor opens` |
| **FLT-12** | Couleur de règle invalide (`red`, `#fff`, injection CSS `#D97706;background:url(x)`). | Refusée par `FilterRuleSchema` (`^#[0-9a-fA-F]{6}$`), donc par `?c=` et par les routes des vues. | ✅ `present.test.ts › FLT-12: accepts a #RRGGBB rule colour and rejects anything else` |
| **FLT-13** | Deux règles avec le même `id` (jamais généré par l'appli, unicité non imposée pour ne pas invalider de vue stockée). | `matchedRuleIds` peut contenir l'id deux fois ; l'appli dédoublonne et affiche le libellé et la couleur de la première règle de cet id, **même si seule une autre règle du même id correspond** (limite assumée : les règles sont désignées par leur id). | ✅ `present.test.ts › FLT-13: duplicate rule ids are shown once, with the first rule of that id` |
| **FLT-14** | Changement de couleur ou de libellé d'une règle. | Sans effet sur la requête d'événements : `filterOnlyConfig` retire `color` et `label` du `?c=` envoyé à `/api/events`, la clé de cache reste la même. | ✅ `present.test.ts › filterOnlyConfig › drops display fields (colour, label)…` |

## 5. ⏱️ Planification du worker (`apps/worker/src/plan.ts`, `sync.ts`)

| ID | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- |
| **SCH-01** | Démarrage. | Run froid pour chaque connecteur actif. | ✅ `worker.test.ts › starts with a cold run for everything` |
| **SCH-02** | Événements dans les 48 h. | Run chaud limité aux disciplines chaudes. | ✅ `worker.test.ts › runs hot only for connectors with hot disciplines, restricted to them` |
| **SCH-03** | Échecs répétés. | Backoff exponentiel plafonné à 1 h. | ✅ `worker.test.ts › backs off exponentially up to an hour`, `› respects the hot interval and failure backoff` |
| **SCH-04** | N échecs consécutifs. | Une seule alerte Discord au seuil. | ✅ `worker.test.ts › upserts, logs, and alerts once after N consecutive failures` |
| **SCH-05** | Variable requise absente (token). | Connecteur désactivé et signalé au démarrage. | 🛡️ `missingEnv` dans `apps/worker/src/sync.ts` |
| **SCH-06** | Écriture de `sync_logs` en échec après un upsert réussi. | Le run reste un succès (pas de backoff ni d'alerte), l'erreur est journalisée. | 🛡️ `writeSyncLog` hors du `try` dans `apps/worker/src/sync.ts` |

## 6. 🔒 Vues, comptes & sécurité (`packages/db/src/views.ts`, `apps/web/server/`)

| ID | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- |
| **SEC-01** | Slug d'une vue. | 14 caractères aléatoires (`randomBytes`), non séquentiels. | ✅ `db.test.ts › creates, protects and claims a view` |
| **SEC-02** | Modification d'une vue avec un mauvais jeton. | `ViewForbiddenError` (403). | ✅ `db.test.ts › creates, protects and claims a view` |
| **SEC-03** | Jeton d'édition. | Stocké hashé (SHA-256), comparé en temps constant, renvoyé uniquement à la création. | 🛡️ `hashToken` / `tokenMatches`, sans test du stockage |
| **SEC-04** | Rattachement à un compte (`claimViews`). | Seulement avec le bon jeton, jamais une vue d'un autre compte. | ✅ partiel `db.test.ts › creates, protects and claims a view` (le refus « vue d'un autre compte » n'est pas testé) |
| **SEC-05** | Même identité OAuth reconnectée. | Même utilisateur (lien `provider + provider_user_id`). | ✅ `db.test.ts › creates, protects and claims a view` |
| **SEC-06** | Paramètre `?c=` invalide ou trop long, ou autre paramètre de requête / en-tête `x-edit-token` invalide. | `400`, rien n'est exécuté. | 🛡️ schémas Zod (`getValidatedQuery`, `decodeConfigParam`, `editTokenFrom`) |
| **SEC-07** | Fenêtre `/api/events` trop large. | Bornée à 120 jours, `limit` 1500. | 🛡️ `server/api/events.get.ts` |
| **SEC-08** | Routes HTTP `PUT`/`DELETE /api/views/:slug`, `GET /api/me/*`. | `403` sans jeton ni session propriétaire ; `401` sans session. | ⚠️ aucun test HTTP automatisé (vérifié manuellement) |
| **SEC-09** | Création massive de vues anonymes. | Limite de débit. | ⚠️ aucune limite (à placer au reverse proxy ou dans l'app) |
| **SEC-10** | Réponse de `POST /api/views` ou `PUT /api/views/:slug`. | `userId` du propriétaire jamais renvoyé (comme le `GET`). | 🛡️ `server/api/views/*.ts`, sans test HTTP |
| **SEC-11** | Connexion alors que le rattachement (`/api/me/claim`) échoue ou est refusé. | Les calendriers anonymes non rattachés restent sur l'appareil avec leur jeton d'édition. | 🛡️ `syncWithAccount` dans `useCalendars.ts`, sans test |
| **SEC-12** | Déconnexion sur un appareil partagé. | Les calendriers du compte (`owned`) sont retirés de l'appareil ; aucun jeton d'édition n'est stocké pour un calendrier créé connecté. | 🛡️ `forgetAccountCalendars` dans `useCalendars.ts` (appelé par `useAccount.ts`), sans test |
| **SEC-13** | Fusion de calendriers en un programme (`POST /api/views/merge`, #10). | Chaque calendrier est prouvé par son jeton d'édition ou appartient à la session ; jamais la vue d'un autre compte. Un seul refus ⇒ `403` et **rien** n'est modifié (transaction). | ✅ `db.test.ts › SEC-13: refuses a calendar without its edit token, and changes nothing`, `› SEC-13: never merges another account's calendar, even for a logged-in user` |
| **SEC-14** | Fusion (ou « Ajouter à mon programme » depuis `/v/:slug`) dépassant 30 règles. | Les 30 premières sont gardées (programme d'abord) ; les autres sont renvoyées par calendrier et affichées dans un message ; elles restent dans leur ancien calendrier, jamais modifié. Aucune perte silencieuse. Une fois de la place libérée, « Anciens flux » permet d'ajouter les règles d'un ancien calendrier au programme (les règles déjà présentes sont ignorées, WEB-08). | ✅ `programme.test.ts › SEC-14: keeps the first 30 rules…`, `db.test.ts › SEC-14: reports the rules beyond 30…` ; message 🛡️ `MergeModal.vue`, `pages/v/[slug].vue`, reprise 🛡️ `LegacyFeeds.vue` (`addToProgramme`) |

## 7. 🎨 Interface web & fondations visuelles (`apps/web/app/`, `packages/shared/src/palette.ts`)

| ID | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- |
| **WEB-01** | Texte d'un créneau (`ink`) sur son fond (`tint`), pour chaque couleur de la palette des règles **et pour une couleur libre** (jaune pâle, blanc, noir…). | Contraste ≥ 4,5:1 ; 8 couleurs au format `#RRGGBB`, dans l'ordre de `docs/design/README.md` ; pour une couleur libre, `ruleColorTokens` calcule un fond clair et assombrit le texte (même teinte) jusqu'à passer. | ✅ `palette.test.ts › WEB-01: slot text (ink) on its tint keeps a contrast of at least 4.5:1`, `› WEB-01: free colours keep ink on tint at 4.5:1 or more…`, `› has the 8 colours…` |
| **WEB-02** | Chargement de la police Inter (PWA hors ligne, vie privée). | Fichiers `.woff2` servis par l'appli (`@fontsource/inter`, mis en cache par Workbox), aucune requête vers un hôte tiers ; `ui.fonts: false` empêche Nuxt UI de télécharger une police. | 🛡️ `main.css` + `nuxt.config.ts`, vérifié par capture Playwright (0 requête externe), sans test automatisé |
| **WEB-03** | Calendrier enregistré avec une couleur (`saved_views.color`, antérieure à la couleur par règle #8). | Plus affichée (la couleur appartient aux règles) ; conservée en base et renvoyée telle quelle à l'enregistrement, sans migration. | 🛡️ `CalendarEditor.vue` (`color` repris de la vue), `color: string \| null` dans `useCalendars.ts` |
| **WEB-04** | Mobile (< 768 px) : colonne « Ce que je suis » masquée. | Modification du programme et ajout d'une règle restent accessibles (boutons dans la page, « Règles » dans la barre du bas, cibles ≥ 44 px) ; « Anciens flux » est dans « Ajouter à mon agenda ». | 🛡️ `pages/index.vue`, `AppBottomNav.vue`, `SubscribeModal.vue` + `LegacyFeeds.vue`, sans test automatisé (pas de tests Vitest dans `apps/web`) |
| **WEB-05** | Description d'une règle (pastille, colonne « Ce que je suis »). | Libellé de la règle sinon ses critères ; ligne secondaire = critère le plus précis (Équipe > Club esport > Compétition > Pays > Discipline) puis les sports, slug si la discipline manque au catalogue. | ✅ `present.test.ts › describeRuleKind / describeRule` |
| **WEB-06** | Fusion de calendriers dont des règles ont le même `id` (#10). | Ids rendus uniques par suffixe (`kc` → `kc-2`, ≤ 64 caractères) **avant** la publication des flux par règle du programme ; les flux par règle des anciens calendriers restent servis sous leur ancien slug. | ✅ `programme.test.ts › WEB-06: makes duplicate rule ids unique…`, `db.test.ts › merges anonymous calendars…` |
| **WEB-07** | Plusieurs calendriers actifs : version antérieure à #10, ou connexion sur un 2ᵉ appareil qui a son propre programme anonyme (rattaché, cf. SEC-11). | Écran de fusion unique (non fermable, rien n'est perdu) ; le programme gardé est celui affiché, son URL `/ics/<slug>.ics` ne change pas ; les autres deviennent des « Anciens flux » (`saved_views.legacy`, partagé entre appareils), toujours servis, supprimables volontairement. Chaque règle garde la couleur affichée avant la fusion. Les clés `localStorage` v1 restent écrites à côté de v2 (retour arrière, ancien onglet, bundle PWA en cache : les jetons d'édition anonymes n'existent nulle part ailleurs). | ✅ `programme.test.ts › gives every rule the colour it is displayed with today…`, `db.test.ts › merges account calendars with the session and lists the legacy ones` ; écran 🛡️ `MergeModal.vue`, migration `localStorage` v1 → v2 🛡️ `useCalendars.ts › readStored` / `writeStored` |
| **WEB-08** | Fusion relancée, ou règle partagée déjà présente dans le programme. | Une règle identique à une règle du programme (hors `id` et couleur) n'est pas ajoutée une 2ᵉ fois ; les calendriers déjà `legacy` sont ignorés par la fusion. | ✅ `programme.test.ts › WEB-08: skips a rule identical…`, `› WEB-08: merging the same calendars again adds nothing` |
| **WEB-09** | Fusion lancée depuis une liste locale périmée (synchro du compte en échec ou pas terminée, calendrier supprimé ou fusionné sur un autre appareil). | Connecté, l'écran de fusion attend la synchro du compte. Garder un calendrier déjà `legacy` est refusé (`409`, rien n'est modifié : l'URL du programme ne bascule pas) ; les autres calendriers absents ou déjà `legacy` sont ignorés et renvoyés (`skipped`). L'appareil rattrape le serveur (absent ⇒ retiré, `legacy` ⇒ marqué) : l'écran non fermable ne revient pas en boucle. Verrous pris dans l'ordre des slugs (pas d'interblocage entre deux fusions). | ✅ `db.test.ts › refuses to keep a calendar that is already legacy…`, `› reports the calendars it skipped…` ; rattrapage 🛡️ `useCalendars.ts › merge`, attente 🛡️ `needsMerge` (`accountSynced`) |
| **WEB-10** | Clic sur un événement (Semaine, Mois, Liste), au clavier compris (#12). | Fenêtre de détail : `UPopover` près du créneau à partir de 768 px, feuille du bas (`UDrawer`) en dessous ; focus piégé, `Échap` ferme, fenêtre nommée par son déclencheur (popover) ou son titre (feuille). Date et heure locales, année seulement si ce n'est pas l'année en cours ; horaire inconnu ⇒ « Horaire à confirmer » à sa date UTC (comme PRE-04), sans durée. | ✅ `present.test.ts › WEB-10: date and local time…`, `› WEB-10: unknown time shows « Horaire à confirmer »…` ; ouverture, clavier et mobile 🛡️ `EventDetail.vue`, vérifiés par capture Playwright (pas de tests Vitest dans `apps/web`) |
| **WEB-11** | Durée affichée dans la fenêtre de détail. | « ≈ 1 h 55 » estimée par `estimatedEnd` (discipline, format `boN`), sans « ≈ » si la fin est connue (`endAt`). | ✅ `present.test.ts › WEB-11: estimated duration…` |
| **WEB-12** | Score dans la fenêtre de détail ; anti-spoiler actif. | Score dans l'ordre des slots seulement s'il est complet ; anti-spoiler ⇒ « Score masqué » pour un match terminé ou en cours, **jamais** de score même s'il en restait un (en plus de FLT-07) ; rien pour un match à venir ou annulé. Pas de bouton « Afficher le score » (révélation = endpoint dédié, hors MVP). | ✅ `present.test.ts › WEB-12: score of a match…`, `› WEB-12: anti-spoiler shows « Score masqué »…`, `› WEB-12: nothing for a match not played yet…` |
| **WEB-13** | Logo absent ou cassé ; adversaire inconnu (TBD, « Vainqueur DF2 »). | Initiales (nom court ≤ 4 caractères, sinon initiales du nom complet sans les particules : « Olympique de Marseille » ⇒ OM) ; logo cassé ⇒ initiales (`brokenLogos`). Slot sans participant ⇒ son libellé en italique, pastille vide en pointillés, aucun logo ni initiales inventés. | ✅ `present.test.ts › WEB-13: initials when the logo is missing or broken` ; slot TBD 🛡️ `EventDetailBody.vue` (`slotName`) |
| **WEB-14** | Phase du match à côté de la compétition. | Tag de phase le plus précis (`final` > `knockout` > `playoffs` > `group_stage` > `league_stage`), libellé de `tagLabel`. Le numéro de journée n'est pas affiché : absent d'`EventView` (seulement dans `metadata.matchday` de football-data). | ✅ `present.test.ts › WEB-14: phase from the most specific stage tag` |
| **WEB-15** | Boutons de la fenêtre de détail : `event.url` absent ; calendrier partagé (`/v/<slug>`) ; règle supprimée entre-temps ; statut annulé. | « Page du match » masqué sans `url` (lien `noopener noreferrer`) ; « Voir la règle » seulement sur son propre programme (`Planning editable`), ouvre l'éditeur sur la première règle correspondante, mise en évidence et amenée à l'écran, rien de mis en évidence si elle n'existe plus ; « Lieu » et « Dans tes règles » masqués si vides. Statut « Annulé » affiché si un événement annulé est montré (l'API de l'appli ne les renvoie pas, seul l'ICS les garde). Aucun lien de visionnage dans la fenêtre (CLAUDE.md §8). | 🛡️ `EventDetailBody.vue`, `useEventDetail.ts` (`viewRule: null` hors programme), `CalendarEditor.vue › highlighted`, vérifiés par capture Playwright |

## 8. 🗓️ Vues Semaine, Mois & Liste (`packages/shared/src/calendar.ts`, `apps/web/app/components/Planning.vue`, `WeekGrid.vue`, `MonthGrid.vue`)

Calculs en **heure locale du navigateur** ; tests épinglés sur `Europe/Paris` (`process.env.TZ`) pour ne dépendre ni de la machine ni de l'horloge.

| ID | Scénario | Comportement attendu | Couverture |
| :--- | :--- | :--- | :--- |
| **PRE-01** | Match qui passe minuit (23:00 → 01:00), ou qui finit pile à minuit. | Coupé à minuit (`splitAtMidnight`) et affiché sur les deux jours, sans segment vide le lendemain s'il finit à 00:00. La suite n'étire pas la plage horaire (`computeHourRange` l'ignore) : si elle tombe avant le début de la grille, elle est épinglée en haut avec « jusqu'à HH:MM » (`clampToRange`), coupée en bas si elle dépasse la fin de la grille : jamais hors de la grille. Une semaine dont seule la suite d'un tel match est visible n'affiche pas « Rien de prévu ». | ✅ `calendar.test.ts › PRE-01: an event from 23:00 to 01:00 is cut at midnight…`, `› PRE-01: an event ending exactly at midnight…`, `› PRE-01: the end of a match started the day before does not stretch the grid…`, `› PRE-01: puts the end of a match started the day before at the top of the grid…`, `› PRE-01: cuts at the bottom of the grid…` ; message vide 🛡️ `Planning.vue › periodEmpty` |
| **PRE-02** | Événement le matin (LCK à 10:00, heure de Paris). | La plage horaire va de la première à la dernière heure de la semaine affichée, marge d'1 h, bornée à 0–24 ; 12 h–23 h pour une semaine vide. | ✅ `calendar.test.ts › PRE-02: a morning event…`, `› spans the first to the last hour…`, `› falls back to 12:00–23:00…` |
| **PRE-03** | 4 matchs simultanés ; matchs très courts. | 4 couloirs côte à côte (`layoutDay`), un couloir libéré est réutilisé, nombre de couloirs par groupe de chevauchement ; durée minimale de 30 min pour le calcul comme à l'écran. Texte tronqué, détail au clic (fenêtre de détail `EventDetail`, WEB-10). | ✅ `calendar.test.ts › PRE-03: four simultaneous events take four lanes`, `› reuses a freed lane…`, `› treats very short events as lasting a minimum time…` |
| **PRE-04** | Horaire inconnu (`timeTbd`, stocké à 00:00Z). | Ligne « Heure à confirmer » à sa date UTC (comme la Liste), « — » dans le Mois ; jamais placé à 00:00 ni compté dans la plage horaire. | ✅ `calendar.test.ts › PRE-04: a time-TBD event stays on its UTC date…`, `› PRE-04: a time-TBD event has no segment…` |
| **PRE-05** | Changement d'heure (25 octobre / 29 mars). | Positions en minutes d'horloge locale (journée de 25 h ou 23 h toujours alignée sur les libellés), jours ajoutés en jours calendaires. | ✅ `calendar.test.ts › PRE-05: on the day clocks go back…`, `› adds days across a DST change without drifting` |
| **PRE-06** | Fenêtre demandée à `/api/events` pour une semaine ou un mois. | Minuits locaux, un jour de plus de chaque côté (`fetchWindow`) : un `timeTbd` à 00:00Z hors des jours locaux à l'ouest de l'UTC, ou un match commencé la veille au soir, n'est pas perdu ; le tri par jour se fait côté client. Mois ≤ 42 jours (borne de 120 j, SEC-07). | ✅ `calendar.test.ts › PRE-06: asks one extra day on each side…`, `› builds the month grid…` |
| **PRE-07** | Légende cliquable : règle décochée. | Masquée dans l'appli seulement (`localStorage`, par slug de calendrier, rien n'est envoyé au serveur ni au `?c=`, flux inchangés). Un match d'une autre règle cochée reste visible avec la couleur de la première règle cochée ; un événement sans règle connue n'est jamais masqué. | ✅ `calendar.test.ts › hides an event only when all its rules are unchecked…`, `› keeps an event without known rule…` ; stockage 🛡️ `usePlanningView.ts › readHidden` (valeur corrompue ⇒ tout visible ; `localStorage` indisponible ou plein ⇒ préférence gardée pour la visite seulement, `readStorage` / `writeStorage`) |
| **PRE-08** | Vue choisie (Semaine / Mois / Liste). | Mémorisée en `localStorage` ; à défaut Semaine sur ordinateur, Liste sous 768 px. Lue côté navigateur seulement (pas d'écart d'hydratation dans l'en-tête). `localStorage` indisponible ⇒ défaut selon la largeur, sans erreur. | 🛡️ `usePlanningView.ts › restore`, sans test automatisé (pas de tests Vitest dans `apps/web`) |
| **PRE-09** | Période très chargée (Mois de disciplines entières) : `/api/events` renvoie `EVENTS_API_LIMIT` (1 500) événements, triés par début. | Alerte « Trop d'événements pour cette période » avec le dernier jour chargé, au lieu de jours vides en fin de période sans explication. Même alerte en Liste. | 🛡️ `Planning.vue › truncated` ; limite partagée par l'API et l'appli (`calendar.ts › EVENTS_API_LIMIT`) |
| **PRE-10** | Statut d'un match dans la grille Semaine : `tentative`, `live`, `postponed`. | Même libellé que la Liste (« À confirmer », « En direct », « Reporté ») via `statusBadge`, jamais affiché comme un match confirmé. | ✅ `present.test.ts › statusBadge › labels the statuses shown in the app…` |
