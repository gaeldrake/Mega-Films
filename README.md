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

```bash
export FLASK_ENV=development     # valeurs dev par défaut autorisées
flask init-db                    # ou : flask db upgrade (migrations)
flask seed                       # données de test (écrase la base !)
flask create-admin               # compte admin (ADMIN_EMAIL / ADMIN_PASSWORD)
python run.py                    # http://localhost:5000
```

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
4. Restreindre `CORS_ORIGINS` à vos domaines réels (jamais `*`).
5. Configurer Stripe (`STRIPE_*`) et le webhook
   (`checkout.session.completed`, `invoice.payment_succeeded`,
   `customer.subscription.deleted`).
6. Servir le statique via un reverse-proxy / CDN en production.

### Paiement simulé (dev uniquement)

Sans clés Stripe, définissez `ALLOW_DEMO_PAYMENTS=true` **et**
`FLASK_ENV=development` pour activer un abonnement sans Stripe.
Ce mode est désactivé par défaut et interdit en production.

## Structure

```
run.py                  Point d'entrée
config.py               Configurations (dev / prod / test)
app/
  __init__.py           Factory create_app(), blueprints, commandes CLI
  models.py             Modèles SQLAlchemy
  extensions.py         Extensions partagées
  middleware/           Décorateurs d'auth (session OU JWT)
  routes/               Blueprints : main, auth, admin, api_* 
  services/             auth_service, email_service, payment_service
  utils/                helpers (upload, sanitation), dates (UTC)
seeds/seed_data.py      Données de test
templates/              Jinja2 (site public + admin)
frontend/src/           Sources TypeScript du frontend
static/                 CSS / bundles JS générés (dist/) / uploads
migrations/             Migrations Alembic
tests/                  Tests pytest
```
