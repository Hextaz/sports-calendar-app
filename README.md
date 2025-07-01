# Sports Calendar Application

## Vue d'ensemble
L'application Sports Calendar est une plateforme web qui permet aux utilisateurs de créer un agenda personnalisé pour les événements sportifs. Les utilisateurs peuvent filtrer les événements par sport, championnat et équipe, et visualiser leur calendrier avec des sports codés par couleur. L'application offre également des options d'exportation d'événements au format .ics ou de synchronisation avec Google Calendar et Apple Calendar.

## Fonctionnalités
- **Authentification utilisateur** : Connexion et inscription sécurisées
- **Filtrage des sports** : Filtrer les événements par sport, championnat et équipe
- **Visualisation du calendrier** : Afficher les événements dans un format calendrier avec des couleurs assignées pour chaque sport
- **Détails des événements** : Cliquer sur les événements pour voir les informations détaillées
- **Options d'exportation** : Exporter les événements du calendrier au format .ics
- **Synchronisation du calendrier** : Synchroniser les événements avec Google Calendar et Apple Calendar

## Technologies utilisées
- **Frontend** : React 18, React Router DOM v5, Axios
- **Backend** : Node.js, Express.js, Sequelize ORM
- **Base de données** : PostgreSQL
- **Authentification** : JWT, bcrypt
- **Conteneurisation** : Docker & Docker Compose
- **API externe** : SportsDB API pour les données sportives

## Architecture du projet
```
sports-calendar-app/
├── frontend/                 # Application React
│   ├── public/              # Assets publics
│   ├── src/
│   │   ├── components/      # Composants React
│   │   │   ├── Calendar/    # Composants de calendrier
│   │   │   ├── Filters/     # Composants de filtrage
│   │   │   ├── Layout/      # Composants de mise en page
│   │   │   └── Sync/        # Composants de synchronisation
│   │   ├── context/         # Contextes React
│   │   ├── hooks/           # Hooks personnalisés
│   │   ├── services/        # Services API
│   │   └── utils/           # Utilitaires
│   └── package.json
├── backend/                  # API Node.js/Express
│   ├── src/
│   │   ├── config/          # Configuration (DB, Passport)
│   │   ├── controllers/     # Contrôleurs de routes
│   │   ├── middleware/      # Middlewares personnalisés
│   │   ├── models/          # Modèles Sequelize
│   │   ├── routes/          # Définitions de routes
│   │   ├── services/        # Services métier
│   │   └── utils/           # Utilitaires backend
│   └── package.json
├── database/                 # Configuration PostgreSQL
│   ├── init/
│   │   └── schema.sql       # Schéma de base de données
│   └── Dockerfile
├── docker-compose.yml        # Configuration Docker
└── README.md
```

## Prérequis
- **Docker** (version 20.10+)
- **Docker Compose** (version 1.29+)
- **Git** (pour le clonage du dépôt)

## Installation et démarrage

### 1. Cloner le dépôt
```bash
git clone <url-du-depot>
cd sports-calendar-app
```

### 2. Configuration des variables d'environnement

**Backend (.env)**
```bash
# Base de données
DB_NAME=sports_calendar
DB_USER=user
DB_PASSWORD=password
DB_HOST=db
DB_PORT=5432

# Authentification
JWT_SECRET=your_super_secret_jwt_key_here

# APIs externes
SPORTS_DB_API_KEY=your_sports_db_api_key
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
```

**Frontend (.env)**
```bash
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_GOOGLE_CLIENT_ID=your_google_client_id
```

### 3. Démarrage avec Docker Compose
```bash
# Construction et démarrage des services
docker-compose up --build

# En arrière-plan
docker-compose up -d --build
```

### 4. Accès à l'application
- **Frontend** : http://localhost:3000
- **Backend API** : http://localhost:5000
- **Base de données** : localhost:5432

## Développement

### Démarrage en mode développement
```bash
# Backend uniquement
cd backend && npm run dev

# Frontend uniquement  
cd frontend && npm start
```

### Tests
```bash
# Backend
cd backend && npm test

# Frontend
cd frontend && npm test
```

## API Endpoints

### Authentification
- `POST /api/auth/register` - Inscription
- `POST /api/auth/login` - Connexion
- `GET /api/auth/current` - Utilisateur actuel

### Sports
- `GET /api/sports` - Liste des sports
- `GET /api/sports/:id` - Détails d'un sport

### Calendrier
- `GET /api/calendar/events` - Événements du calendrier
- `POST /api/calendar/events` - Créer un événement
- `PUT /api/calendar/events/:id` - Modifier un événement
- `DELETE /api/calendar/events/:id` - Supprimer un événement
- `GET /api/calendar/events/export` - Exporter en .ics

## Déploiement

### Production avec Docker
```bash
# Variables d'environnement pour la production
export NODE_ENV=production
export JWT_SECRET="your-production-jwt-secret"

# Démarrage
docker-compose -f docker-compose.prod.yml up -d
```

## Dépannage

### Problèmes courants

**1. Erreur de connexion à la base de données**
```bash
# Vérifier les logs
docker-compose logs db

# Réinitialiser la base
docker-compose down -v
docker-compose up --build
```

**2. Erreur de build frontend**
```bash
# Nettoyer le cache npm
docker-compose exec frontend npm clean-install
```

**3. Port déjà utilisé**
```bash
# Modifier les ports dans docker-compose.yml
# ou arrêter les services conflictuels
```

## Contribution

1. **Fork** le projet
2. Créer une **branche** pour votre fonctionnalité (`git checkout -b feature/nouvelle-fonctionnalite`)
3. **Commit** vos changements (`git commit -m 'Ajout nouvelle fonctionnalité'`)
4. **Push** vers la branche (`git push origin feature/nouvelle-fonctionnalite`)
5. Ouvrir une **Pull Request**

### Standards de codage
- **ESLint** pour JavaScript/React
- **Prettier** pour le formatage
- Tests unitaires requis pour les nouvelles fonctionnalités

## Sécurité
- Les tokens JWT expirent après 1 heure
- Les mots de passe sont hachés avec bcrypt
- Validation des entrées avec express-validator
- Protection CORS configurée

## Licence
Ce projet est sous licence MIT - voir le fichier [LICENSE](LICENSE) pour plus de détails.

## Support
Pour toute question ou problème :
- Ouvrir une **issue** sur GitHub
- Consulter la documentation des APIs
- Vérifier les logs Docker : `docker-compose logs`

---

**Version** : 1.0.0  
**Dernière mise à jour** : $(date +%Y-%m-%d)