# Design — Sports Calendar

Référence visuelle de l'interface web (`apps/web`). Les maquettes sont des **références à adapter** aux composants Nuxt UI, pas du code à recopier : les données affichées sont des exemples fictifs.

- **Canevas source** (maquettes interactives, privé au mainteneur) : <https://claude.ai/artifact/LpyQeYW31FSmwhm3ajdGzR>
- **Captures** : ce dossier, une image par écran (régénérées depuis le canevas quand il change).

> Avant toute issue d'interface, lire ce fichier en entier, ouvrir les captures citées par l'issue, et respecter les fondations ci-dessous. Une divergence volontaire avec la maquette se justifie dans la PR.

---

## 1. Écrans

| Capture | Écran | Issue |
|---|---|---|
| [`01-semaine.png`](01-semaine.png) | Bureau — vue Semaine (vue principale), menu d'une règle ouvert | #15, #11, #8 |
| [`02-mois.png`](02-mois.png) | Bureau — vue Mois | #11 |
| [`03-premier-lancement.png`](03-premier-lancement.png) | Premier lancement : préréglages par-dessus un calendrier vide | #13 |
| [`04-abonnement.png`](04-abonnement.png) | « Ajouter à mon agenda » : un flux par règle / un seul flux | #9 |
| [`05-regle-v1-simple.png`](05-regle-v1-simple.png) | Ancienne proposition de sélecteur (**remplacée** par l'explorateur, gardée pour comparaison) | — |
| [`06-mobile-agenda.png`](06-mobile-agenda.png) | Mobile — Liste (vue par défaut), filtres par règle | #11, #15 |
| [`07-mobile-regles.png`](07-mobile-regles.png) | Mobile — Règles, ordre (priorité de couleur), abonnements | #8, #10 |
| [`08-explorateur.png`](08-explorateur.png) | Bureau — explorateur « Ajouter à mon programme » | #13 |
| [`09-mobile-explorer.png`](09-mobile-explorer.png) | Mobile — explorer | #13 |
| [`10-mobile-affiner.png`](10-mobile-affiner.png) | Mobile — affiner un élément avant de l'ajouter | #13 |
| [`11-detail-match.png`](11-detail-match.png) | Fenêtre de détail d'un match (ici terminé, anti-spoiler actif) | #12 |
| [`12-modifier-regle.png`](12-modifier-regle.png) | Bureau — modifier une règle | #13, #8 |
| [`13-mobile-modifier-regle.png`](13-mobile-modifier-regle.png) | Mobile — modifier une règle | #13, #8 |

Issues liées : #8 couleur par règle · #9 flux .ics par règle · #10 programme unique · #11 vues Semaine/Mois · #12 détail d'un match · #13 explorateur · #14 préfixe du flux combiné · #15 fondations visuelles.

---

## 2. Fondations

### Couleurs de l'interface

| Rôle | Valeur |
|---|---|
| Fond de page | `#F8FAFC` |
| Surface (cartes, en-tête, fenêtres) | `#FFFFFF` |
| Bordure | `#E2E8F0` (séparateurs internes `#F1F5F9`) |
| Texte principal | `#0F172A` |
| Texte secondaire | `#64748B` (≥ 4,5:1 sur blanc) ; intermédiaire `#475569` / `#334155` |
| Accent (boutons principaux, sélection, « aujourd'hui ») | `#4F46E5`, survol `#3730A3`, fond léger `#EEF2FF`, bordure légère `#A5B4FC` |
| Avertissement (recoupement de règles, horaire à venir) | fond `#FFFBEB`, bordure `#FDE68A`, texte `#78350F` |
| Information (lien .ics stable) | fond `#EFF6FF`, bordure `#BFDBFE`, texte `#1E3A8A` |
| Danger (supprimer) | texte `#B91C1C`, bordure `#FECACA` |

Pas de mode sombre dans la première version.

### Palette des règles

Chaque règle a une couleur (`base`). Les créneaux utilisent un fond clair (`tint`) et un texte foncé (`ink`) avec une bordure `base` à 25 % d'opacité. Attribution automatique dans cet ordre ; l'utilisateur peut choisir une autre couleur de la palette ou une couleur libre (dans ce cas `tint` et `ink` sont calculés, contraste texte ≥ 4,5:1, voir #8).

| # | Nom | base | tint | ink |
|---|---|---|---|---|
| 1 | Ambre | `#D97706` | `#FEF3C7` | `#78350F` |
| 2 | Violet | `#7C3AED` | `#EDE9FE` | `#4C1D95` |
| 3 | Bleu | `#2563EB` | `#DBEAFE` | `#1E3A8A` |
| 4 | Rouge | `#DC2626` | `#FEE2E2` | `#7F1D1D` |
| 5 | Émeraude | `#059669` | `#D1FAE5` | `#064E3B` |
| 6 | Rose | `#DB2777` | `#FCE7F3` | `#831843` |
| 7 | Cyan | `#0891B2` | `#CFFAFE` | `#164E63` |
| 8 | Ardoise | `#475569` | `#E2E8F0` | `#0F172A` |

### Typographie

- **Inter** 400 / 500 / 600 / 700, chargée localement (pas de Google Fonts : PWA hors ligne, vie privée).
- Titre de page 18–24 px / 700 · titre de section 13 px / 600, majuscules, interlettrage 0,04 em, `#475569` · texte 14 px · secondaire 12–13 px · heures en chiffres tabulaires (`font-variant-numeric: tabular-nums`).

### Formes & espacements

- Arrondis : 6–8 px (petits boutons, créneaux), 9–10 px (boutons, champs), 12 px (cartes), 16 px (fenêtres), pastilles en `999px`.
- Grille de 4 px ; espacement courant 8 / 12 / 16 / 20 / 24 px.
- Ombres réservées aux éléments flottants (fenêtres, menus) : `0 12px 24px rgba(15,23,42,.12)` à `0 20px 40px rgba(15,23,42,.16)`.
- Icônes Lucide, trait 2 px. Pas d'emoji, pas de dégradés, pas de cartes à bordure gauche colorée.
- Cibles tactiles ≥ 44 px sur mobile.

### Structure de page

- Bureau : en-tête 60 px (logo, Semaine / Mois / Liste, « Ajouter à mon agenda », « Partager », « Se connecter ») ; colonne gauche « Ce que je suis » (~280–300 px) ; calendrier au centre.
- Bureau : la grille Semaine remplit la hauteur de l'écran (PRE-12), la colonne gauche reste visible en défilant.
- Mobile (< 768 px) : pas de carte autour du planning (la page fait office de fond), Liste par défaut, filtres par règle en pastilles défilantes, barre du bas Liste / Semaine / Mois / Règles / Compte (mêmes noms que l'en-tête bureau ; Mois compact avec la liste du jour choisi, #27).

---

## 3. Décisions de conception

- **Un seul programme par personne** (#10), composé de règles. La couleur appartient à la **règle** (#8).
- **Priorité de couleur** : un match présent dans plusieurs règles prend la couleur de la **première** règle de la liste ; les autres apparaissent en petites pastilles. L'ordre se change par glisser-déposer (mobile) ou « Monter » (menu ⋮).
- **Flux .ics** (#9) : un flux par règle (recommandé : Google, Apple et Outlook n'appliquent qu'une couleur par abonnement) **et** un flux combiné. Dans les flux par règle, un match n'apparaît que dans celui de la première règle correspondante. Une règle supprimée sert un calendrier vide. Modifier une règle ne change jamais son lien.
- **Flux combiné** (#14) : titres préfixés par la règle (« [PSG] Lens – PSG ») pour les nouveaux programmes ; option pour les existants.
- **Vue Semaine** (#11) : **glissante**, elle commence aujourd'hui (7 jours sur ordinateur, 5 sur tablette, 3 sur téléphone, PRE-11) — la maquette 01 montrait lundi–dimanche, ce qui affichait surtout des matchs passés en fin de semaine ; plage horaire **automatique** (première à dernière heure de match de la semaine, marge d'1 h) ; ligne « Heure à confirmer » pour les horaires inconnus ; matchs simultanés côte à côte ; ligne « maintenant » ; matchs terminés grisés.
- **Liste compacte** (#29) : une ligne par match sur ordinateur (heure · équipes · discipline et série à droite), deux sur mobile ; le nom de la règle n'est affiché que s'il n'est pas déjà dans le titre, la série ou la compétition.
- **Matchs simultanés** (#28) : au-delà de ce que la colonne peut montrer côte à côte, un seul bloc liste les matchs (PRE-14).
- **Parcours « Ajouter à mon agenda »** (#31, diverge de `04-abonnement.png`) : on choisit d'abord son agenda (Google, Apple, Outlook, Autre = copier le lien), mémorisé sur l'appareil ; ensuite chaque flux (par règle ou combiné) n'a **qu'un** bouton qui nomme l'agenda (« Ajouter à Google Agenda »), avec l'explication propre à cet agenda. La maquette séparait les boutons d'agenda des lignes : on ne savait pas quel flux ils abonnaient.
- **Un seul match** (#33) : « Ajouter ce match à mon agenda » dans la fenêtre de détail télécharge un `.ics` d'un seul événement, même `UID` que les flux (l'agenda fusionne au lieu de dupliquer) ; absent pour un match terminé ou annulé.
- **Légende cliquable** : décocher une règle la masque dans l'appli, sans toucher aux abonnements. Une seule commande par taille d'écran (#30, diverge de la maquette 01) : sur ordinateur les cases de la colonne « Ce que je suis » (la légende au-dessus du planning disparaît), sur téléphone les pastilles ; la page partagée garde la légende. Sur ordinateur, le nom du programme est dans la barre d'outils du planning, plus sur une ligne à part.
- **En direct / À suivre** (#32) : bandeau de pastilles au-dessus du planning, toutes vues ; masqué s'il n'y a rien dans les 24 h. **Fraîcheur** (#35) : « Mis à jour il y a 3 min » discret dans la barre d'outils. **Hors ligne** : bandeau neutre « Hors ligne — dernières données du … » (icône `wifi-off`) au-dessus du planning, à la place de la fraîcheur.
- **Anti-spoiler** : scores absents partout ; la fenêtre de détail affiche « Score masqué » (le bouton « afficher » de la maquette n'est pas dans le MVP, voir #12).
- **Logos d'équipes** : dans la fenêtre de détail, l'explorateur et la liste ; pas dans les créneaux de la grille (trop petits).
- **Explorateur** (#13) : recherche unique sur tout le catalogue + navigation par sport ; sélection multiple ; panneau d'affinage selon le type (équipe, club esport, compétition, sport) ; éléments en intersaison sélectionnables ; mode modification d'une règle existante.
- **Hors périmètre** : liens de visionnage, mode sombre (v1).
