# Rapport complet du site — StreamVault (Mega-Films)

**Date du rapport :** 28 décembre 2026
**Branche :** `arena/efdba103-mega-films` (base : `b8afa892` sur `main`)
**Périmètre :** analyse exhaustive du code source, de la base de données, des routes réellement enregistrées au démarrage et des mécanismes de sécurité, après la campagne de correction des points faibles (voir §17).

> **Note d'actualité (migration TypeScript, postérieure à ce rapport) :** tout le JavaScript a été migré en TypeScript. Les sources vivent dans `frontend/src/` (modules `api`, `theme`, `search`, `notifications`, `chat`, `music`, `admin`, `player`, `account`, `login`, `profile`, `recommendations`, `ui`, `dom`, `navbar`, `types/api`), compilées par esbuild vers `static/dist/*.js`. Il n'y a plus aucun script inline ni attribut `onclick=` dans les templates ; les valeurs Jinja passent par des attributs `data-*`. Les sections décrivant `static/js/app.js` et `static/js/navbar.js` ci-dessous relatent donc l'état **avant** migration. Voir le README, section « Frontend TypeScript ».

| Indicateur | Valeur |
|---|---|
| Lignes de code (Python + JS + CSS + HTML) | **12 461** |
| Routes enregistrées au démarrage | **80** (79 pages/API + `/static/<path>`) |
| Blueprints | 12 |
| Modèles de données | 16 modèles + 4 tables d'association = 20 tables |
| Templates Jinja2 | 22 |
| Tests automatisés | 14 tests pytest, tous verts |
| Build frontend | Aucun (JS/CSS vanilla servis tels quels) |

---

## 1. Résumé exécutif

StreamVault (dossier du projet : *Mega-Films*) est une **plateforme de streaming films + musique** construite en **monolithe Flask** : les pages sont rendues côté serveur avec Jinja2, et toutes les interactions dynamiques passent par une **API REST JSON** sous `/api/*`.

Le site propose :

- un **catalogue de films et séries** (filtrage par genre/année/qualité/type, tendances, mis en avant, fiches détaillées avec épisodes, avis notés, watchlist, progression de visionnage) ;
- un **catalogue musical** (pistes, artistes, albums, genres, playlists personnelles, compteur d'écoutes et de téléchargements) ;
- des **comptes utilisateurs** avec plans **free / premium / family**, double authentification (session navigateur + JWT) et **abonnements payants via Stripe** (Checkout + webhooks) ;
- la **recherche globale** avec suggestions en direct ;
- un moteur de **recommandations personnalisées** ;
- un **chat en direct** par salle (Server-Sent Events) et des **notifications temps réel** (SSE) ;
- un **panneau d'administration** complet (statistiques, CRUD films/musique, gestion des utilisateurs et des plans, paramètres) ;
- un **streaming média avec requêtes de plage (HTTP 206)** pour la vidéo et l'audio, avec contrôle d'accès premium.

L'application démarre proprement (`create_app('development')` comme `'production'` avec secrets), sert toutes ses pages publiques en 200, et est couverte par une suite de tests de régression.

---

## 2. Architecture technique

```
┌─────────────────────────────────────────────────────────────────┐
│  Navigateur (Jinja2 SSR + static/js/app.js)                     │
│  pages : /, /movies, /movie/<slug>, /music, /pricing, /profile  │
└───────────────┬───────────────────────────────┬─────────────────┘
                │ requêtes HTML                  │ fetch JSON (+ X-CSRFToken)
                ▼                                ▼
┌─────────────────────────────────────────────────────────────────┐
│  Flask — app/__init__.py : create_app()                         │
│  ┌──────────┐ ┌───────────┐ ┌─────────────┐ ┌────────────────┐  │
│  │  main_bp │ │  auth_bp  │ │  admin_bp   │ │  9 API JSON    │  │
│  │  (pages) │ │  /auth    │ │  /admin     │ │  /api/*        │  │
│  └────┬─────┘ └─────┬─────┘ └──────┬──────┘ └───────┬────────┘  │
│       │             │              │                │           │
│  ┌────▼─────────────▼──────────────▼────────────────▼────────┐  │
│  │  middleware/decorators.py : session OU JWT, admin, premium│  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │  services/ : auth_service · email_service · payment_service│  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │  models.py (SQLAlchemy) · extensions.py (db, jwt, ...)    │  │
│  └──────────────────────────┬────────────────────────────────┘  │
└─────────────────────────────┼───────────────────────────────────┘
                              ▼
        SQLite (dev) / PostgreSQL (prod)      Stripe · SMTP
```

Principes structurants :

- **Factory pattern** : `create_app(config_name)` dans `app/__init__.py` configure les extensions, enregistre les blueprints, les callbacks JWT, le logging, les commandes CLI, le context processor et les gestionnaires d'erreurs. Point d'entrée : `run.py` (`0.0.0.0:$PORT`, 5000 par défaut).
- **Extensions partagées** (`app/extensions.py`, pattern classique anti-imports-circulaires) : `db` (SQLAlchemy), `migrate` (Flask-Migrate/Alembic), `jwt` (Flask-JWT-Extended), `cors`, `mail`, `limiter` (Flask-Limiter, clé = adresse IP), `login_manager` (Flask-Login), `csrf` (Flask-WTF).
- **Séparation routes / services / modèles** : les routes HTTP délèguent la logique métier aux services (`AuthService`, `PaymentService`, `EmailService`).

---

## 3. Arborescence du projet

```
Mega-Films/
├── run.py                      Point d'entrée (create_app + app.run)
├── config.py                   Configurations dev / prod / test
├── requirements.txt            Dépendances de production
├── requirements-dev.txt        Dépendances de test (pytest)
├── RAPPORT.md                  Ce rapport
├── .env.example                Variables d'environnement (modèle, sans secret)
├── .gitignore                  DB, .env, logs, __pycache__, uploads…
├── migrations/                 Migrations Alembic (env.py + versions/)
├── instance/                   Base SQLite locale (NON versionnée)
├── seeds/seed_data.py          Jeu de données de test (286 lignes)
├── tests/
│   ├── conftest.py             Fixtures (app SQLite mémoire, factories)
│   └── test_regressions.py     14 tests de régression
├── app/
│   ├── __init__.py             Factory create_app() (256 lignes)
│   ├── extensions.py           Instances d'extensions partagées (19 lignes)
│   ├── models.py               16 modèles SQLAlchemy (550 lignes)
│   ├── middleware/decorators.py Décorateurs d'auth session/JWT/admin/premium
│   ├── routes/                 12 blueprints (voir §10)
│   ├── services/               auth_service, email_service, payment_service
│   └── utils/                  helpers.py (upload, sanitation, pagination), dates.py (UTC)
├── templates/                  22 templates Jinja2 (site + admin + emails + erreurs)
└── static/
    ├── css/styles.css          Feuille de style principale (2 936 lignes)
    ├── css/all.min.css         FontAwesome (servi en local)
    ├── js/app.js               JS du site public (881 lignes)
    ├── js/navbar.js            Navigation (129 lignes)
    ├── webfonts/               FontAwesome (woff2/ttf)
    └── uploads/                Média utilisateur (posters, covers, avatars, audio…)
```

---

## 4. Stack technique et dépendances

| Couche | Technologie |
|---|---|
| Langage / framework | Python 3.11+, Flask 3.0.0 |
| ORM / migrations | SQLAlchemy 2.0.59, Flask-SQLAlchemy 3.1.1, Flask-Migrate 4.0.5 (Alembic) |
| Base de données | SQLite en développement (`instance/gasapefilms.db`), PostgreSQL via `psycopg2-binary` en production |
| Auth | Flask-Login 0.6.3 (session) + Flask-JWT-Extended 4.6.0 (Bearer + cookies), `bcrypt` pour les mots de passe |
| Sécurité web | Flask-WTF 1.2.1 (CSRF), Flask-CORS 4.0.0, Flask-Limiter 3.5.0, `bleach` 6.1.0 (sanitation) |
| Email | Flask-Mail 0.9.1 (SMTP) |
| Paiement | `stripe` 11.5.0 (Checkout, webhooks) |
| Média | Pillow ≥ 11 (redimensionnement/vérification d'images), `python-slugify` |
| Serveur prod | gunicorn 21.2.0, Redis 5.0.1 (optionnel, rate limiting partagé) |
| Frontend | Jinja2, JS vanilla (`fetch`, EventSource/SSE), CSS maison + FontAwesome local, **aucun bundler** |

> Historique : `celery`, `boto3` et `marshmallow` étaient déclarés mais jamais utilisés — retirés. `stripe==7.8.0` était une version retirée (yanked) sur PyPI — remplacée par `11.5.0`, compatibilité vérifiée.

---

## 5. Installation et démarrage

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # remplir les secrets
flask init-db                   # ou : flask db upgrade (migrations)
flask seed                      # données de test (écrase la base, confirmation en prod)
flask create-admin              # admin depuis ADMIN_EMAIL / ADMIN_PASSWORD
python run.py                   # http://localhost:5000
```

### Commandes CLI (`app/__init__.py`)

| Commande | Effet |
|---|---|
| `flask init-db` | `db.create_all()` (tables du schéma actuel) |
| `flask db migrate -m "…"` / `flask db upgrade` | Migrations Alembic (`migrations/`) |
| `flask seed` | Appelle `seeds.seed_data.seed_all()` — **destructif** (`drop_all` + recréation), confirmation demandée en production |
| `flask create-admin` | Crée l'admin (`ADMIN_EMAIL`, mot de passe `ADMIN_PASSWORD` — échoue proprement si la variable est absente) |
| `flask reset-db` | Confirmation, `drop_all()` + `create_all()` |

---

## 6. Configuration (`config.py`)

Trois classes héritent de `Config` :

| Classe | Usage | Particularités |
|---|---|---|
| `DevelopmentConfig` | `FLASK_ENV=development` (défaut) | Valeurs dev explicites pour les secrets, `DEBUG=True` |
| `ProductionConfig` | `FLASK_ENV=production` | `DEBUG=False`, cookies `Secure` + CSRF JWT activés, pool SQLAlchemy |
| `TestingConfig` | `FLASK_ENV=testing` | SQLite **en mémoire**, rate limiting désactivé, `ALLOW_DEMO_PAYMENTS=True` |

**Garde-fou production** : `create_app('production')` lève une `RuntimeError` et refuse de démarrer si `SECRET_KEY`, `JWT_SECRET_KEY`, `ADMIN_PASSWORD` ou `DATABASE_URL` (variable d'environnement) sont absents, ou si `ALLOW_DEMO_PAYMENTS=true`. Il n'y a **aucun secret en dur** dans la configuration de base.

Principaux réglages : durée des tokens JWT (access 1 h, refresh 30 j par défaut), taille max d'upload (100 Mo par défaut), liste blanche CORS (`CORS_ORIGINS`, jamais `*`), `RATELIMIT_STORAGE_URI` (`REDIS_URL` si défini, sinon mémoire), paramètres SMTP, clés/prix Stripe, `APP_NAME`/`APP_URL`. Le détail des variables est dans `.env.example` et en annexe B.

---

## 7. Modèle de données (`app/models.py`, 550 lignes)

### 7.1 Utilisateur et accès — `User` (`users`)

Champs : `id`, `username` (unique, indexé), `email` (unique, indexé), `password_hash` (bcrypt), `avatar`, `bio`, `plan` (`free`/`premium`/`family`), `is_admin`, `is_verified`, `is_active`, `verification_token`, `reset_token` + `reset_token_expires`, `stripe_customer_id`, `stripe_subscription_id`, `subscription_ends_at`, `created_at`, `updated_at`, `last_login`.

- `set_password()` / `check_password()` via **bcrypt** ; `is_premium` tient compte de `subscription_ends_at` (comparaison à l'heure UTC courante) ; `max_screens` : free 1, premium 4, family 6.
- Relations : `watchlist`, `reviews`, `watch_history`, `playlists`, `payments` (cascade `delete-orphan`).
- `to_dict(include_private=False)` : la vue publique ne divulgue ni email, ni statut, ni données Stripe.

### 7.2 Films et séries

| Modèle | Table | Contenu |
|---|---|---|
| `Movie` | `movies` | Titre, **slug auto-généré** (`slugify(titre)-année`), description, année, durée, réalisateur, poster, backdrop, trailer, `video_file`, note moyenne `rating`, `votes_count`, `views_count`, `quality` (HD/FHD/4K), `content_type` (movie/series/documentary), `access_type` (free/premium), langue, sous-titres, `age_rating`, flags `is_published` / `is_featured` / `is_trending`, dates |
| `Episode` | `episodes` | Saison/numéro, titre, `video_file`, miniature, date d'air — rattaché à une série (`Movie`) |
| `Genre` | `genres` | Nom unique, slug unique, icône FontAwesome |
| `Actor` | `actors` | Nom, photo, bio |

Associations : `movie_genres` (Movie↔Genre), `movie_actors` (Movie↔Actor). La note stockée `Movie.rating` est la **moyenne** des avis (recalculée à chaque avis, cf. §10.2) ; `average_rating` la retourne arrondie.

### 7.3 Musique

| Modèle | Table | Contenu |
|---|---|---|
| `Track` | `tracks` | Titre, slug auto-généré, artiste, album, cover, `audio_file`, durée (secondes), `access_type`, `play_count`, `download_count`, paroles, `is_explicit`, `is_trending`, `is_published` |
| `Artist` | `artists` | Nom, slug auto-généré, bio, photo, `verified`, `monthly_listeners` |
| `Album` | `albums` | Titre, slug, artiste, cover, date, type (album/single/ep) |
| `MusicGenre` | `music_genre` | Nom unique, slug unique |

Association : `music_genres` (Track↔MusicGenre), `playlist_tracks` (Playlist↔Track avec `position`).

### 7.4 Interactions utilisateurs

| Modèle | Table | Contenu |
|---|---|---|
| `Watchlist` | `watchlist` | `user_id` + `movie_id` **ou** `track_id`, contrainte unique par couple, `created_at` |
| `Review` | `reviews` | `user_id`, `movie_id`, `rating` (1–10), `comment` sanitisé, `is_approved`, unicité `(user, movie)` |
| `WatchHistory` | `watch_history` | Film ou piste, `progress` (0–100), `watched_at` |
| `Playlist` | `playlists` | Nom, description, cover, `is_public`, pistes via `playlist_tracks` |

### 7.5 Business et système

| Modèle | Table | Contenu |
|---|---|---|
| `Payment` | `payments` | `user_id`, `stripe_payment_id`, `amount`, `currency`, `plan`, `status` (pending/completed/failed/refunded), `created_at` |
| `TokenBlacklist` | `token_blacklist` | `jti` (indexé), `token_type`, `user_id`, `expires_at` — révocation des JWT au logout |
| `SiteStats` | `site_stats` | Statistiques journalières (vues, visiteurs uniques, inscriptions, revenus) |

Toutes les dates utilisent `app/utils/dates.utcnow()` (UTC conscient de fuseau, stocké naïf — `datetime.utcnow()` est déprécié en Python 3.12).

### 7.6 État de la base locale de développement

Base SQLite `instance/gasapefilms.db` (**non versionnée** depuis la correction — le schéma se rejoue via migrations) :

| Table | Lignes | | Table | Lignes |
|---|---:|---|---|---:|
| users | 7 | | artists | 10 |
| movies | 12 | | tracks | 11 |
| genres | 12 | | music_genre | 9 |
| actors | 12 | | movie_genres | 29 |
| movie_actors | 14 | | albums, episodes, payments, playlists, reviews, watch_history, watchlist, playlist_tracks, music_genres, token_blacklist, site_stats | 0 |

Le seed (`seeds/seed_data.py`) crée : 1 admin (`admin@gmail.com`), 5 utilisateurs de test (free/premium/family), 12 genres de films, 9 genres musicaux, 12 acteurs, 12 films (posters externes picsum.photos) et les pistes de 10 artistes.

---

## 8. Authentification et autorisation

### 8.1 Double mécanisme (session **ou** JWT)

Le site accepte **deux canaux d'authentification**, unifiés par `app/middleware/decorators.py` :

1. **Session Flask-Login** (cookie) — utilisée par le navigateur et les pages serveur ;
2. **JWT Flask-JWT-Extended** — header `Authorization: Bearer …` et/ou cookie `access_token` — utilisé par les clients API/mobile.

Le décorateur `@session_or_jwt_required` essaie d'abord le JWT, puis la session, et stocke l'identité dans `request._auth_user_id` / `request._auth_method`. **Règle d'or** (corrigée lors de l'audit) : dans une route protégée, ne jamais appeler `get_jwt_identity()` directement — il lève une exception pour les utilisateurs en session. On utilise `get_auth_user()` / `get_auth_user_id()`, qui ne lèvent jamais.

Les identités JWT sont stockées en **chaîne** (`str(user.id)`, exigence de Flask-JWT-Extended/PyJWT) et reconverties en entier à la lecture.

### 8.2 Parcours

| Étape | Route | Mécanisme |
|---|---|---|
| Inscription | `POST /auth/api/register` (5/min) | Validation (username ≥ 3, email, mot de passe fort : 8+ caractères, majuscule, minuscule, chiffre), unicité email/username, email de bienvenue, émission access+refresh, cookies JWT **et session ouverte** |
| Connexion | `POST /auth/api/login` (10/min) | Vérification bcrypt, `is_active`, `last_login`, session Flask-Login + cookies JWT |
| Session courante | `GET /auth/api/me` | Session **ou** JWT |
| Rafraîchissement | `POST /auth/api/refresh` | JWT refresh → nouvel access (claims username/plan/is_admin) |
| Déconnexion | `POST /auth/api/logout` | **Blacklist du `jti`** du JWT présent, fin de session, suppression des cookies JWT |
| Mot de passe oublié | `POST /auth/api/forgot-password` (3/h) | Token aléatoire (`secrets.token_urlsafe`), expiration 1 h, réponse toujours « succès » (anti-énumération), email de réinitialisation |
| Réinitialisation | `POST /auth/api/reset-password` | Validation du token + force du nouveau mot de passe |
| Vérification email | `GET /auth/verify/<token>` | Marque `is_verified`, consomme le token |

Durées de vie par défaut : access **1 h**, refresh **30 jours**. Le callbacks JWT vérifient la blacklist (`TokenBlacklist`) à chaque requête et renvoient des erreurs JSON en français (401 « Token expiré / invalide / Authentification requise »).

### 8.3 Décorateurs d'autorisation

| Décorateur | Comportement |
|---|---|
| `session_or_jwt_required` | 401 JSON si ni session ni JWT valide |
| `admin_required` | Utilisateur résolu (session ou JWT) puis contrôle `is_admin` → 401 / 403 |
| `premium_required` | Utilisateur résolu puis contrôle `is_premium` (plan + date d'expiration) → 401 / 403 avec `upgrade_url: /pricing` |
| `@login_required` (Flask-Login) | Pages et endpoints « navigateur » : chat (envoi), notifications, page profil, tout le `/admin` (via `before_request` du blueprint + contrôle `is_admin`) |

### 8.4 CSRF et CORS

- **CSRF (Flask-WTF)** : actif sur toutes les routes web (formulaires + `fetch` avec en-tête `X-CSRFToken`, token injecté dans les templates). Les blueprints API JSON (`/api/*`) en sont **exemptés** — ils reposent sur l'authentification (session/JWT) plutôt que sur des formulaires. Vérifié : un POST web sans token reçoit 400.
- **CORS** : liste blanche explicite (`CORS_ORIGINS`, défaut `http://localhost:5000` et `http://127.0.0.1:5000`) avec `supports_credentials` — jamais `*` en présence de cookies d'authentification.

---

## 9. Plans et abonnements

| Plan | Prix indicatif (démo) | Écrans | Accès |
|---|---:|---:|---|
| `free` | — | 1 | Contenus `access_type=free` |
| `premium` | 9,99 €/mois | 4 | + contenus premium, téléchargements |
| `family` | 14,99 €/mois | 6 | Idem premium |

`User.is_premium` est vrai si le plan est premium/family **et** que `subscription_ends_at` n'est pas dépassée.

---

## 10. Détail des routes par domaine

80 règles au total. Convention : les réponses JSON ont la forme `{status: "success"|"error", message?, data?}` ; les erreurs utilisent les codes 400 (validation), 401 (non authentifié), 403 (interdit), 404, 429.

### 10.1 Pages publiques (`main_bp`, `app/routes/main.py`)

| Route | Page | Contenu |
|---|---|---|
| `GET /` | Accueil | Films en avant/tendances, pistes tendances, sections dynamiques (recommandations si connecté) |
| `GET /movies` | Catalogue films | Liste filtrable |
| `GET /movie/<slug>` | Fiche film/série | Détail, épisodes si série, avis, actions (watchlist, avis), chat de la salle `movie_<id>` |
| `GET /music` | Catalogue musique | Pistes, artistes, lecteur |
| `GET /pricing` | Tarifs | Plans + bouton d'abonnement (Stripe ou démo) |
| `GET /profile` | Profil | Protégé (`login_required`) : édition profil/avatar, mot de passe, watchlist, historique |

### 10.2 Films (`movies_api`, préfixe `/api/movies`)

| Méthode / route | Auth | Description |
|---|---|---|
| `GET /` | Public | Liste paginée des films publiés ; filtres `genre` (slug), `access`, `type`, `year`, `quality`, `featured`, `trending` ; tris `newest/oldest/rating/views/title/year` ; `page`, `per_page` (borné ≤ 100) |
| `GET /trending` | Public | Films `is_trending`, triés par vues (`limit`) |
| `GET /featured` | Public | Films `is_featured` (6) |
| `GET /genres` | Public | Tous les genres |
| `GET /<id>` | Public | Détail complet (+ épisodes si série) ; incrémente `views_count` |
| `GET /<id>/reviews` | Public | Avis approuvés, paginés (10/page) |
| `POST /<id>/reviews` | Session/JWT | Note 1–10 obligatoire ; un avis par utilisateur (mise à jour sinon) ; commentaire **sanitisé par bleach** ; recalcule `Movie.rating` (moyenne) et `votes_count` |
| `POST /<id>/watchlist` | Session/JWT | Bascule d'inscription (201 ajouté / 200 retiré, champ `in_watchlist`) |
| `POST /<id>/progress` | Session/JWT | Progression de visionnage (`WatchHistory`, horodatée en UTC) |
| `POST /` | Admin | Création (formulaire multipart : poster/backdrop redimensionnés, genres) |
| `PUT /<id>` | Admin | Mise à jour des champs autorisés (+ poster) |
| `DELETE /<id>` | Admin | Suppression |

### 10.3 Musique (`music_api`, préfixe `/api/music`)

| Méthode / route | Auth | Description |
|---|---|---|
| `GET /tracks` | Public | Pistes publiées paginées ; filtres `access`, `genre` (slug), `artist_id`, `trending` ; tris `popular/newest/title` |
| `GET /tracks/trending` | Public | Pistes tendances par écoutes |
| `GET /tracks/<id>` | Public | Détail piste |
| `POST /tracks/<id>/play` | Public | Incrémente `play_count` (et `monthly_listeners` de l'artiste) |
| `GET /tracks/<id>/download` | **Premium** | Incrémente `download_count`, renvoie l'URL de streaming du fichier |
| `GET /artists` | Public | Artistes paginés par audience |
| `GET /artists/<id>` | Public | Artiste + ses pistes publiées + albums |
| `GET /playlists` | Session/JWT | Playlists de l'utilisateur |
| `POST /playlists` | Session/JWT | Création (`name`, `description`, `is_public`) |
| `POST /playlists/<id>/tracks` | Session/JWT | Ajoute une piste (propriété de la playlist vérifiée) |
| `POST /tracks` | Admin | Création d'une piste (artiste créé/récupéré par nom, cover/audio uploadés) |

### 10.4 Utilisateurs (`users_api`, préfixe `/api/users`)

Toutes en session **ou** JWT :

| Route | Description |
|---|---|
| `GET /profile` | Profil complet (`include_private`) + stats (nb watchlist, nb historique) |
| `PUT /profile` | Mise à jour username (≥ 3, unicité, sanitisé), bio (≤ 500, sanitisée), email (unicité, repasse `is_verified=False`), avatar (image vérifiée puis redimensionnée 200×200) |
| `POST /change-password` | Mot de passe actuel vérifié + nouveau mot de passe fort |
| `GET /watchlist` | Watchlist complète (films et pistes) |
| `GET /history` | Historique paginé (progression + horodatage) |
| `GET /payments` | Historique des paiements de l'utilisateur |
| `GET /count` | **Admin uniquement** : `{count, total_count, premium_count}` — alimente le compteur de la sidebar admin |

### 10.5 Abonnements (`subscriptions_api`, préfixe `/api/subscriptions`)

| Route | Auth | Description |
|---|---|---|
| `POST /create-checkout` | Session/JWT | Plan `premium`/`family` ; refus si déjà premium. **Stripe** : création/récupération du client, session Checkout (`success_url`/`cancel_url` vers `/pricing`), renvoie `checkout_url`. **Mode démo** si `ALLOW_DEMO_PAYMENTS=true` (dev uniquement, jamais en prod) : activation immédiate |
| `POST /cancel` | Session/JWT | Annule chez Stripe (`Subscription.delete`) et repasse le plan en `free` |
| `GET /status` | Session/JWT | Plan, `is_premium`, fin d'abonnement, `max_screens` |
| `POST /webhook` | Signature Stripe | Voir §12 |

### 10.6 Recherche (`search_api`, préfixe `/api/search`)

| Route | Description |
|---|---|
| `GET /?q=…` | Recherche globale (GET, limitée à 30/min) : films, pistes et artistes correspondants |
| `GET /suggestions?q=…` | Suggestions pour la barre de recherche (titre, sous-titre, image, type, URL) — consommées par `fetchSuggestions()` |

### 10.7 Streaming (`streaming_api`, préfixe `/api/stream`)

| Route | Description |
|---|---|
| `GET /video/<movie_id>` | Fichier vidéo avec **support des requêtes Range (HTTP 206)** ; refus si non publié ; **403 si contenu premium sans abonnement** |
| `GET /audio/<track_id>` | Idem audio (**contrôle premium aligné sur la vidéo**) ; incrémente `play_count` |

Les chemins médias sont résolus avec un confinement strict dans `static/` (protection anti-traversal : `realpath` + `commonpath`).

### 10.8 Notifications (`notifications_api`, préfixe `/api/notifications`)

Basé sur la **session** (`@login_required`) :

| Route | Description |
|---|---|
| `GET /` | Liste des notifications + compteur non-lues |
| `POST /mark-read` | Tout marquer lu |
| `POST /<id>/read` | Marquer une notification lue |
| `GET /stream` | **SSE** : connexion persistante, ping toutes les 25 s, messages poussés via files internes par utilisateur (`push_notification()`) |

> Limite actuelle : les notifications retournées sont un **jeu d'exemple codé en dur** dans `_get_user_notifications()` (le modèle de persistance n'existe pas encore).

### 10.9 Recommandations (`recommendations_api`, préfixe `/api/recommendations`)

| Route | Algorithme |
|---|---|
| `GET /movies` | Personnalisé si connecté (basé sur l'historique/genres), sinon similaires au `movie_id` fourni, sinon tendances |
| `GET /tracks` | Personnalisé (artistes écoutés) ou tendances |
| `GET /for-you` | Films + pistes recommandés + « raisons » affichées sur l'accueil |
| `GET /trending` | Tendances globales |
| `GET /new-releases` | Nouveautés |

### 10.10 Chat en direct (`chat_api`, préfixe `/api/chat`)

| Route | Description |
|---|---|
| `GET /stream/<room_id>` | **SSE** public : historique récent (20), nombre de spectateurs, messages en direct, ping 30 s |
| `POST /send/<room_id>` | Session requise ; message ≤ 300 caractères, **sanitisé (bleach + suppression des URLs)** ; diffusé à la salle |
| `GET /history/<room_id>` | Historique (50 messages max conservés en mémoire) |
| `GET /viewers/<room_id>` | Nombre de spectateurs connectés |

Salles identifiées par `room_id` (ex. `movie_<id>` sur les fiches films). État **en mémoire** (files + historique par salle) : adapté à un seul processus, non partagé entre workers (voir §19).

### 10.11 Administration (`admin_bp`, préfixe `/admin`)

Garde globale : `before_request` → `login_required` + `is_admin` (sinon redirection vers l'accueil avec message flash). Pages rendues en Jinja2 avec templates dédiés (`templates/admin/`, base en 876 lignes).

| Route | Page / action |
|---|---|
| `GET /admin/` | Dashboard : utilisateurs totaux/premium, films, pistes, artistes, avis, revenu du mois (somme des paiements `completed`), listes récentes/populaire |
| `GET /admin/movies` (+ `?search=`) | Liste paginée des films + genres |
| `GET/POST /admin/movies/add` | Formulaire d'ajout (poster uploadé, genres multi-sélection) |
| `POST /admin/movies/<id>/delete` | Suppression |
| `POST /admin/movies/<id>/toggle-featured`, `…/toggle-trending` | Bascule des flags (JSON) |
| `GET /admin/music`, `GET/POST /admin/music/add` | Pistes paginées ; ajout (artiste par nom, cover/audio) |
| `GET /admin/users` (`?search=&plan=`) | Utilisateurs paginés filtrables |
| `POST /admin/users/<id>/toggle-active` | Active/désactive un compte (admin intouchable) |
| `POST /admin/users/<id>/change-plan` | Change le plan (abonnement +30 j si payant) |
| `GET /admin/stats` | Statistiques : top films/pistes, utilisateurs par plan, vues/écoutes totales, nouveaux inscrits (30 j), revenu estimé |
| `GET /admin/settings` | Vue d'ensemble (compteurs) |

Les endpoints **API** d'écriture (création/modification/suppression de films et pistes, §10.2/10.3) sont protégés par `admin_required` (session **ou** JWT).

---

## 11. Services métier

### `AuthService` (`app/services/auth_service.py`)

`register` (validations + création), `login` (vérification + émission des tokens, identité `str`), `logout(jti, user_id)` (blacklist idempotente), `request_password_reset` / `reset_password` (token 1 h), `verify_email`.

### `PaymentService` (`app/services/payment_service.py`)

- `create_checkout_session(user, plan)` : client Stripe créé/récupéré (`stripe_customer_id` persisté), session Checkout mode `subscription`, métadonnées `user_id`/`plan`.
- `handle_webhook(payload, signature)` : vérifie la signature (`STRIPE_WEBHOOK_SECRET`) puis traite :
  - `checkout.session.completed` → `_activate_subscription()` (plan, `stripe_subscription_id`, fin +30 j, ligne `Payment` `completed`) ;
  - `invoice.payment_succeeded` → `_renew_subscription()` (+30 j par `stripe_customer_id`) ;
  - `customer.subscription.deleted` → `_cancel_subscription()` (retour au plan `free`).
- `cancel_subscription(user)` : suppression chez Stripe + plan `free`.
- `simulate_payment(user, plan)` : activation sans Stripe, **uniquement** si `ALLOW_DEMO_PAYMENTS` est actif hors production — sinon `RuntimeError`.

### `EmailService` (`app/services/email_service.py`)

Envoi SMTP via Flask-Mail avec templates HTML `templates/emails/` (`welcome`, `reset_password`, `subscription`) ; expéditeur `${APP_NAME} - …` ; les échecs d'envoi sont journalisés en `ERROR` sans faire échouer l'inscription.

### Utilitaires (`app/utils/`)

- `helpers.py` : `allowed_file` (extensions par type), `save_file` (UUID, vérification Pillow des images, redimensionnement optionnel), `delete_file` (confiné à `static/`), `generate_token` (`secrets.token_urlsafe`), `validate_email`, `validate_password`, `paginate_query` (bornes : page ≥ 1, `per_page` ≤ 100), `format_number` (1K/1M), **`sanitize_text` (bleach)**, `get_object_or_404` (`session.get` + 404).
- `dates.py` : `utcnow()` (naïf UTC, compatible avec les colonnes existantes) et `now_utc()` (aware, pour horodatages SSE/chat).

---

## 12. Flux d'abonnement Stripe (de bout en bout)

1. Depuis `/pricing`, l'utilisateur clique un plan → `subscribe(plan)` (JS) → `POST /api/subscriptions/create-checkout`.
2. Le serveur crée la session Stripe Checkout et renvoie `checkout_url` ; le navigateur y est redirigé.
3. Après paiement, Stripe appelle `POST /api/subscriptions/webhook` (`checkout.session.completed`) → le compte passe au plan choisi pour 30 jours, un `Payment` est enregistré.
4. Chaque paiement de facture (`invoice.payment_succeeded`) prolonge de 30 jours ; la suppression de l'abonnement côté Stripe (`customer.subscription.deleted`) repasse l'utilisateur en `free`.
5. L'annulation manuelle passe par `POST /api/subscriptions/cancel`.
6. En développement sans clés Stripe, définir `ALLOW_DEMO_PAYMENTS=true` (et `FLASK_ENV=development`) active le plan immédiatement (montants démo 9,99 € / 14,99 €).

---

## 13. Frontend

### 13.1 Templates (22)

**Site public** (héritent de `templates/base.html`, 230 lignes) :

| Template | Rôle |
|---|---|
| `index.html` | Accueil (sections tendances, mis en avant, recommandations) |
| `movies.html` | Catalogue films filtrable |
| `player.html` | Fiche/lecteur film ou série (357 lignes) : vidéo, épisodes, avis, watchlist, chat live |
| `music.html` | Catalogue musique + mini-lecteur |
| `pricing.html` | Plans premium/family |
| `profile.html` | Profil : infos, avatar, mot de passe, watchlist, historique |
| `login.html` | Connexion/inscription (jauge de force du mot de passe) |

**Administration** (`templates/admin/`) : `base.html` (876 lignes : sidebar, toasts, compteur premium via `/api/users/count`, logout), `dashboard.html`, `movies.html`, `add_movie.html`, `music.html`, `add_track.html`, `users.html`, `stats.html`, `settings.html`.

**Système** : `templates/emails/{welcome,reset_password,subscription}.html`, `templates/errors/{404,500}.html`.

### 13.2 JavaScript (`static/js/app.js`, 881 lignes + `navbar.js`)

Client API centralisé (`API.get/post/put/delete` avec `X-CSRFToken` et credentials), puis modules par fonction :

- **Thème** clair/sombre persistant (`localStorage`, attribut `data-theme`) ;
- **Recherche** : suggestions débouncées (`fetchSuggestions`) ;
- **Notifications** : cloche, liste, compteur, SSE (`connectNotificationSSE`) avec reconnexion prudente (arrêt si 401/403) ;
- **Recommandations** : chargement et rendu cartes films/pistes ;
- **Chat live** : connexion SSE à la salle du film, affichage bulle par bulle, compteur de spectateurs ;
- **Musique** : cartes cliquables, mini-lecteur (play/pause, volume, progression), téléchargements gardés par `isPremium` côté client (le serveur revérifie) ;
- **Watchlist / avis / abonnement** : actions JSON avec toasts ;
- **Divers** : animations au scroll (IntersectionObserver), lazy-loading d'images, raccourcis clavier (Ctrl+K recherche, Alt+D thème, Espace play/pause, Échap ferme les overlays) ;
- **Sécurité d'affichage** : `escapeHtml()` (texte **et** attributs) et `safeUrl()` (http/https/relatif uniquement) appliqués à toutes les données serveur injectées en `innerHTML` ; les toasts utilisent `textContent`.

### 13.3 CSS

`static/css/styles.css` (2 936 lignes, feuille unique : variables de thème clair/sombre, navigation, cartes films/musique, lecteur, chat, notifications, admin, responsive) + FontAwesome 6 servi en local (`all.min.css` + `webfonts/`), aucune dépendance CDN.

---

## 14. Temps réel (SSE)

Deux canaux **Server-Sent Events** (connexions HTTP persistantes, `text/event-stream`, `X-Accel-Buffering: no`) :

- **Notifications** (`/api/notifications/stream`) : file par utilisateur, ping 25 s ; le client React-like vanilla met à jour le badge et affiche un toast.
- **Chat** (`/api/chat/stream/<room>`) : diffusion par salle avec compteur de spectateurs, ping 30 s, historique récent envoyé à la connexion.

L'état (files, historique ≤ 50 messages/salle) vit **en mémoire du processus** : correct en mono-worker, à externaliser (Redis pub/sub) pour un déploiement multi-workers.

---

## 15. Sécurité — état des lieux

### Contrôles en place

| Domaine | Mesure |
|---|---|
| Secrets | Aucun secret par défaut en production ; démarrage refusé si variables manquantes ; `.env` ignoré par Git |
| Mots de passe | Hachage **bcrypt**, politique de force vérifiée à l'inscription/changement |
| Sessions/JWT | Access 1 h, refresh 30 j, **révocation par blacklist au logout**, identité JWT en chaîne, claims minimaux |
| CSRF | Flask-WTF sur le web (token dans les formulaires et le JS) ; API JSON authentifiées par session/JWT |
| CORS | Liste blanche `CORS_ORIGINS`, jamais `*` avec cookies |
| XSS | **bleach** côté serveur (avis, bio, chat) ; `escapeHtml`/`safeUrl` côté client ; toasts en `textContent` |
| Uploads | Extensions par type, taille max 100 Mo, **vérification réelle des images** (Pillow), renommage UUID, suppression confinée à `static/` |
| Streaming | Chemins confinés à `static/` (anti-traversal), contrôle premium vidéo **et** audio, contenus non publiés inaccessibles |
| Autorisation | Décorateurs centralisés session/JWT, admin (pages + API), premium ; propriété des playlists vérifiée |
| Rate limiting | Limiteur par IP (défaut 200/h) + limites dédiées auth (register 5/min, login 10/min, reset 3/h) et recherche (30/min) |
| Cookies prod | `Secure`, `HttpOnly`, `SameSite=Lax`, CSRF JWT activés en `ProductionConfig` |
| Divers | `create-admin` refuse un mot de passe absent ; seed destructif confirmé en prod ; pagination bornée ; réponses d'erreur JSON sans fuite interne (404/500 rendus en page ou JSON) |

### Risques résiduels connus

- **Chat et notifications en mémoire** : état perdu au redémarrage, non partagé en multi-workers ; notifications encore factices (données d'exemple).
- **SQLite par défaut** : verrouillage en écriture incompatible avec un trafic réel — PostgreSQL requis en production.
- **Rate limiting mémoire** par défaut : ne compte que par processus tant que `REDIS_URL` n'est pas défini.
- **Seed de développement** : comptes de test avec mots de passe connus (`Admin123@`, `Test1234!`) — réservé au développement, jamais en production.
- **Mode démo paiement** : neutralisé par défaut et en production, mais à garder désactivé hors dev.
- `styles.css`/`app.js` monolithiques : maintenabilité, sans impact sécurité.

---

## 16. Erreurs et journalisation

- Gestionnaires globaux : 404 et 500 rendent du JSON pour les chemins `/api/*`, sinon les templates `errors/404.html` / `errors/500.html` ; 429 → JSON « Trop de requêtes ».
- Logging applicatif dans `logs/streamvault.log` (rotation 10 Mo × 10) hors debug/tests ; erreurs d'email journalisées en `ERROR` dans `email_service`.

---

## 17. Campagne de correction et tests

Suite à l'audit approfondi, les points faibles suivants ont été corrigés et sont **verrouillés par des tests** (`tests/test_regressions.py`, 14 tests, SQLite mémoire, CSRF désactivé en test) :

1. Crash 500 `get_jwt_identity()` en session (watchlist/avis/playlist/progression) → `get_auth_user_id()` partout ;
2. `/api/users/profile` et `/auth/api/me` JWT-only → session **ou** JWT ; inscription ouvrant aussi la session ;
3. Identité JWT entière → chaîne (cause des « Token invalide ») ;
4. Logout sans révocation → blacklist du `jti` ;
5. `abort` non importé dans l'admin (500) → importé ;
6. `/api/users/count` manquant (404 du dashboard) → endpoint admin créé ;
7. Audio premium accessible à tous → contrôle aligné sur la vidéo ;
8. Secrets en dur → refus de démarrage en production sans variables ;
9. Paiement démo libre → `ALLOW_DEMO_PAYMENTS` explicite, interdit en prod ;
10. XSS via `innerHTML`/stockée → bleach + échappement/`safeUrl` ;
11. CORS `*`, upload 500 Mo, `datetime.utcnow`, `Query.get()` legacy, doublon `routes/__init__.py`, dépendances mortes (dont `stripe` yankée) → nettoyés ;
12. `Movie.average_rating` qui re-divisait la moyenne ; bug `config_name` dans la commande `seed` (trouvé par pyflakes) ;
13. Base de données retirée de Git + `.gitignore`, migrations Alembic initialisées, `README.md` et `.env.example` ajoutés.

Résultats de vérification au 28/12/2026 : `pytest` → **14 passed** ; `pyflakes` → propre ; `node --check` → OK ; démarrage dev (pages et API publiques en 200) et prod (refus sans secrets, démarrage avec) vérifiés ; `flask seed` et `flask db upgrade` exécutés sur bases temporaires avec succès.

---

## 18. Déploiement en production (checklist)

1. `FLASK_ENV=production` + secrets forts dans l'environnement (`SECRET_KEY`, `JWT_SECRET_KEY`, `ADMIN_PASSWORD` ≥ 32 caractères conseillés, `DATABASE_URL=postgresql://…`).
2. `flask db upgrade` puis `flask create-admin` (compte admin réel).
3. `REDIS_URL=redis://…` pour un rate limiting partagé ; `CORS_ORIGINS` limité aux domaines réels.
4. Clés Stripe + webhook configuré (`checkout.session.completed`, `invoice.payment_succeeded`, `customer.subscription.deleted`) ; `ALLOW_DEMO_PAYMENTS=false`.
5. Lancement : `gunicorn -w 4 run:app` derrière un reverse-proxy (statique + TLS) ; attention : chat/notifications actuels supposent un processus unique (§14) — sinon externaliser l'état temps réel.

---

## 19. Limites fonctionnelles connues et pistes d'évolution

- **Notifications non persistées** : liste d'exemple dans `api_notifications._get_user_notifications()` ; modèle `Notification` + branchement des événements (nouveau film, réponses…) à créer.
- **Chat éphémère** : historique en mémoire (50/salle), perdu au redémarrage, non multi-workers.
- **Modèles sans API dédiée** : `Episode` (lecture seule via la fiche série), `Album` (lecture via l'artiste), `Actor` (affichage dans le détail film), `SiteStats` (non alimenté).
- **Recherche** par `ILIKE` simple (pas de full-text ni de classement de pertinence).
- **Recommandations** basées sur l'historique/genres/artistes écoutés et les tendances — pas de modèle d'apprentissage.
- **Frontend monolithique** : `styles.css` (2 936 lignes) et `app.js` (881 lignes) à découper par composants ; images placeholder `picsum.photos` utilisées quand aucun visuel n'est uploadé.
- **Marques** : nom configurable via `APP_NAME` (défaut `StreamVault`) ; le fichier SQLite historique `gasapefilms.db` subsiste en dev par compatibilité.
- **Paiements** : pas d'espace de gestion d'abonnement côté client au-delà de `/pricing` et `/profile` ; pas de remboursement automatisé.

---

## Annexe A — Inventaire complet des routes (80)

| Méthode | Route | Endpoint |
|---|---|---|
| GET | `/` | `main.index` |
| GET | `/movies` | `main.movies_page` |
| GET | `/movie/<slug>` | `main.movie_detail` |
| GET | `/music` | `main.music_page` |
| GET | `/pricing` | `main.pricing_page` |
| GET | `/profile` | `main.profile_page` |
| GET | `/auth/login` | `auth.login_page` |
| POST | `/auth/api/register` | `auth.api_register` |
| POST | `/auth/api/login` | `auth.api_login` |
| POST | `/auth/api/logout` | `auth.api_logout` |
| POST | `/auth/api/refresh` | `auth.api_refresh` |
| GET | `/auth/api/me` | `auth.api_me` |
| POST | `/auth/api/forgot-password` | `auth.api_forgot_password` |
| POST | `/auth/api/reset-password` | `auth.api_reset_password` |
| GET | `/auth/verify/<token>` | `auth.verify_email` |
| GET | `/admin/` | `admin.dashboard` |
| GET | `/admin/movies` | `admin.admin_movies` |
| GET, POST | `/admin/movies/add` | `admin.admin_add_movie` |
| POST | `/admin/movies/<id>/delete` | `admin.admin_delete_movie` |
| POST | `/admin/movies/<id>/toggle-featured` | `admin.toggle_featured` |
| POST | `/admin/movies/<id>/toggle-trending` | `admin.toggle_trending` |
| GET | `/admin/music` | `admin.admin_music` |
| GET, POST | `/admin/music/add` | `admin.admin_add_track` |
| GET | `/admin/users` | `admin.admin_users` |
| POST | `/admin/users/<id>/toggle-active` | `admin.toggle_user_active` |
| POST | `/admin/users/<id>/change-plan` | `admin.change_user_plan` |
| GET | `/admin/stats` | `admin.admin_stats` |
| GET | `/admin/settings` | `admin.admin_settings` |
| GET | `/api/movies/` | `movies_api.get_movies` |
| POST | `/api/movies/` | `movies_api.create_movie` (admin) |
| GET | `/api/movies/trending` | `movies_api.get_trending` |
| GET | `/api/movies/featured` | `movies_api.get_featured` |
| GET | `/api/movies/genres` | `movies_api.get_genres` |
| GET | `/api/movies/<id>` | `movies_api.get_movie` |
| PUT | `/api/movies/<id>` | `movies_api.update_movie` (admin) |
| DELETE | `/api/movies/<id>` | `movies_api.delete_movie` (admin) |
| GET | `/api/movies/<id>/reviews` | `movies_api.get_movie_reviews` |
| POST | `/api/movies/<id>/reviews` | `movies_api.add_review` |
| POST | `/api/movies/<id>/watchlist` | `movies_api.toggle_watchlist` |
| POST | `/api/movies/<id>/progress` | `movies_api.update_progress` |
| GET | `/api/music/tracks` | `music_api.get_tracks` |
| POST | `/api/music/tracks` | `music_api.create_track` (admin) |
| GET | `/api/music/tracks/trending` | `music_api.get_trending_tracks` |
| GET | `/api/music/tracks/<id>` | `music_api.get_track` |
| POST | `/api/music/tracks/<id>/play` | `music_api.play_track` |
| GET | `/api/music/tracks/<id>/download` | `music_api.download_track` (premium) |
| GET | `/api/music/artists` | `music_api.get_artists` |
| GET | `/api/music/artists/<id>` | `music_api.get_artist` |
| GET | `/api/music/playlists` | `music_api.get_playlists` |
| POST | `/api/music/playlists` | `music_api.create_playlist` |
| POST | `/api/music/playlists/<id>/tracks` | `music_api.add_to_playlist` |
| GET | `/api/users/profile` | `users_api.get_profile` |
| PUT | `/api/users/profile` | `users_api.update_profile` |
| POST | `/api/users/change-password` | `users_api.change_password` |
| GET | `/api/users/watchlist` | `users_api.get_watchlist` |
| GET | `/api/users/history` | `users_api.get_history` |
| GET | `/api/users/payments` | `users_api.get_payments` |
| GET | `/api/users/count` | `users_api.get_users_count` (admin) |
| POST | `/api/subscriptions/create-checkout` | `subscriptions_api.create_checkout_session` |
| POST | `/api/subscriptions/cancel` | `subscriptions_api.cancel_subscription` |
| GET | `/api/subscriptions/status` | `subscriptions_api.subscription_status` |
| POST | `/api/subscriptions/webhook` | `subscriptions_api.stripe_webhook` |
| GET | `/api/search/` | `search_api.global_search` |
| GET | `/api/search/suggestions` | `search_api.search_suggestions` |
| GET | `/api/stream/video/<id>` | `streaming_api.stream_video` |
| GET | `/api/stream/audio/<id>` | `streaming_api.stream_audio` |
| GET | `/api/notifications/` | `notifications_api.get_notifications` |
| POST | `/api/notifications/mark-read` | `notifications_api.mark_notifications_read` |
| POST | `/api/notifications/<id>/read` | `notifications_api.mark_one_read` |
| GET | `/api/notifications/stream` | `notifications_api.notification_stream` (SSE) |
| GET | `/api/recommendations/movies` | `recommendations_api.recommend_movies` |
| GET | `/api/recommendations/tracks` | `recommendations_api.recommend_tracks` |
| GET | `/api/recommendations/for-you` | `recommendations_api.for_you` |
| GET | `/api/recommendations/trending` | `recommendations_api.global_trending` |
| GET | `/api/recommendations/new-releases` | `recommendations_api.new_releases` |
| GET | `/api/chat/stream/<room_id>` | `chat_api.chat_stream` (SSE) |
| POST | `/api/chat/send/<room_id>` | `chat_api.send_message` |
| GET | `/api/chat/history/<room_id>` | `chat_api.get_history` |
| GET | `/api/chat/viewers/<room_id>` | `chat_api.get_viewers` |
| GET | `/static/<path:filename>` | `static` |

## Annexe B — Variables d'environnement

| Variable | Rôle | Défaut |
|---|---|---|
| `FLASK_ENV` | `development` / `production` / `testing` | `development` |
| `SECRET_KEY`, `JWT_SECRET_KEY`, `ADMIN_PASSWORD` | Secrets (obligatoires en prod) | Valeurs dev en `DevelopmentConfig` uniquement |
| `DATABASE_URL` | URI SQLAlchemy | `sqlite:///gasapefilms.db` |
| `APP_URL`, `APP_NAME`, `PORT` | URL publique, marque, port | `http://localhost:5000`, `StreamVault`, `5000` |
| `CORS_ORIGINS` | Origines API autorisées (virgules) | localhost:5000 |
| `MAX_CONTENT_LENGTH` | Taille max d'upload (octets) | 100 Mo |
| `JWT_ACCESS_TOKEN_EXPIRES`, `JWT_REFRESH_TOKEN_EXPIRES` | Durées des tokens (s) | 3600 / 2592000 |
| `MAIL_SERVER/PORT/USE_TLS/USERNAME/PASSWORD`, `MAIL_DEFAULT_SENDER` | SMTP | `smtp.gmail.com:587` |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PREMIUM_PRICE_ID`, `STRIPE_FAMILY_PRICE_ID` | Stripe | — |
| `ALLOW_DEMO_PAYMENTS` | Paiement simulé (dev uniquement) | `false` |
| `REDIS_URL` | Stockage rate limiting partagé | `memory://` |
| `UPLOAD_FOLDER` | Dossier des uploads | `static/uploads` |
| `ADMIN_EMAIL` | Email du compte admin créé par CLI | `admin@gmail.com` |

## Annexe C — Fichiers principaux (lignes)

| Fichier | Lignes |
|---|---:|
| `static/css/styles.css` | 2 936 |
| `static/js/app.js` | 881 |
| `templates/admin/base.html` | 876 |
| `app/models.py` | 550 |
| `templates/player.html` | 357 |
| `app/routes/api_movies.py` | 335 |
| `app/routes/admin.py` | 320 |
| `seeds/seed_data.py` | 286 |
| `app/__init__.py` | 256 |
| `templates/profile.html` | 255 |
| `tests/test_regressions.py` | 250 |
| `app/routes/api_music.py` | 238 |
| `templates/base.html` | 230 |
| `app/routes/auth.py` | 208 |
| `app/routes/api_users.py` | 198 |
| `app/routes/main.py` | 177 |
| `app/services/payment_service.py` | 174 |
| `app/routes/api_chat.py` | 165 |
| `app/routes/api_recommendations.py` | 163 |

*Total du dépôt analysé (Python, JS, CSS, HTML) : 12 461 lignes.*
