# StreamVault (Mega-Films)

Plateforme de streaming films + musique : pages rendues côté serveur
(Flask/Jinja2), API REST JSON sous `/api/*`, double authentification
(session + JWT), abonnements Stripe, chat en direct (SSE) et
notifications temps réel.

## Prérequis

- Python 3.11+
- Un environnement virtuel (recommandé)

## Installation

```bash
python -m venv .venv
source .venv/bin/activate        # Windows : .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # puis remplir les secrets
```

## Démarrage (développement)

Commandes pour l'invite de commandes Windows (cmd.exe), sans commentaire
en fin de ligne. L'environnement virtuel `.venv` est créé dans `backend/`.

```bat
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
set FLASK_ENV=development
flask init-db
flask create-admin
python run.py
```

Le backend démarre sur http://localhost:5000. Dans un second terminal :

```bat
cd frontend
npm install
npm run dev
```

Le frontend démarre sur http://localhost:5173.

Attention : ne jamais lancer `flask seed` ni `flask reset-db` sur une
base réelle — ces commandes écrasent les données.

## Commandes utiles

| Commande | Description |
|---|---|
| `flask init-db` | Crée les tables (schéma actuel) |
| `flask db migrate -m "..."` | Génère une migration Alembic |
| `flask db upgrade` | Applique les migrations |
| `flask seed` | Insère le jeu de données de test (demande confirmation en prod) |
| `flask create-admin` | Crée l'admin depuis `ADMIN_EMAIL` / `ADMIN_PASSWORD` |
| `flask reset-db` | Supprime et recrée toutes les tables |

## Tests

```bash
pip install -r requirements-dev.txt
pytest
```

## Production

1. `FLASK_ENV=production` — l'application **refuse de démarrer** si
   `SECRET_KEY`, `JWT_SECRET_KEY`, `ADMIN_PASSWORD` ou `DATABASE_URL`
   sont absents, ou si `ALLOW_DEMO_PAYMENTS=true`.
2. Utiliser PostgreSQL (`DATABASE_URL=postgresql://...`) plutôt que SQLite.
3. Définir `REDIS_URL` pour le rate limiting multi-workers
   (gunicorn : `gunicorn -w 4 run:app` — ne pas utiliser le mode debug).
4. Définir `FRONTEND_URL` sur le domaine réel du frontend : il sert
   d'origine CORS unique autorisée (avec credentials, jamais `*`) et
   de base des liens e-mails/Stripe. Surcharge possible via `CORS_ORIGINS`.
5. Configurer Stripe (`STRIPE_*`) et le webhook
   (`checkout.session.completed`, `invoice.payment_succeeded`,
   `customer.subscription.deleted`).
6. Servir le statique via un reverse-proxy / CDN en production.

### Paiement simulé (dev uniquement)

Sans clés Stripe, définissez `ALLOW_DEMO_PAYMENTS=true` **et**
`FLASK_ENV=development` pour activer un abonnement sans Stripe.
Ce mode est désactivé par défaut et interdit en production.

## Structure (front/back séparés, deux hébergeurs)

```
frontend/               Hébergeur A — app.mondomaine.com (Vite multi-pages)
  package.json          Scripts : dev (Vite :5173), check, build:vite, preview
  vite.config.mts       Proxy dev vers http://localhost:5000 (repli si VITE_API_URL vide)
  .env.example          VITE_API_URL=http://localhost:5000 (base du backend, jamais en dur)
  *.html, admin/*.html  Pages statiques (mêmes URLs visibles qu'avant)
  partials/             Navbar/footer/sidebar partagés
  public/css/styles.css CSS du site (copie identique de l'ancien static/css)
  src/                  TypeScript strict (sans React ni Vue)

backend/                Hébergeur B — api.mondomaine.com (Flask, API uniquement)
  requirements.txt
  run.py                python run.py → :5000
  config.py             FRONTEND_URL, CORS_ORIGINS, COOKIE_DOMAIN (env)
  app/                  Blueprints API JSON (+ actions admin /admin/*)
  templates/emails/     Seuls templates restants (e-mails, côté serveur)
  static/uploads/       Fichiers utilisateurs (médias premium uniquement via /api/stream/*)
  migrations/, seeds/, tests/
```

### Développement local (dossiers indépendants)

Terminal 1, pour le backend (invite de commandes Windows) :

```bat
cd backend
.venv\Scripts\activate
python run.py
```

Terminal 2, pour le frontend :

```bat
cd frontend
npm run dev
```

Le frontend appelle le backend via `VITE_API_URL` (voir
`frontend/.env.example`, défaut local `http://localhost:5000`) avec
`credentials: "include"` ; le backend n'autorise en CORS que l'origine
`FRONTEND_URL` (défaut local `http://localhost:5173`). En production,
définir `VITE_API_URL=https://api.mondomaine.com` côté frontend et
`FRONTEND_URL=https://app.mondomaine.com` + `COOKIE_DOMAIN=.mondomaine.com`
côté backend.

### Production (build frontend)

```bat
cd frontend
npm run build
```

Les fichiers statiques sont produits dans `frontend/dist/`.

Servir `frontend/dist/` sur app.mondomaine.com avec les réécritures
décrites dans `frontend/vite.config.mts` (fallback SPA par page :
`/movie/*` → `player.html`, `/admin/*`, etc.), et le backend sur
api.mondomaine.com.
