"""Factory de l'application Flask StreamVault - v2.0."""

import os
import logging
from logging.handlers import RotatingFileHandler
from flask import Flask, jsonify, request
from config import config_map


def _validate_production_config(app):
    """Échoue rapidement si la production démarre sans secrets réels."""
    # DATABASE_URL doit venir de l'environnement (pas du défaut SQLite de dev)
    required_env = ['SECRET_KEY', 'JWT_SECRET_KEY', 'ADMIN_PASSWORD', 'DATABASE_URL']
    missing = []
    for name in required_env:
        value = os.getenv(name) or app.config.get(name)
        if name == 'DATABASE_URL':
            value = os.getenv('DATABASE_URL')
        if not value:
            missing.append(name)
    if missing:
        raise RuntimeError(
            "Configuration production incomplète, variables manquantes: "
            + ", ".join(missing)
            + " (définissez-les dans l'environnement, voir .env.example)"
        )
    if app.config.get('ALLOW_DEMO_PAYMENTS'):
        raise RuntimeError("ALLOW_DEMO_PAYMENTS doit être False en production.")


def create_app(config_name='development'):
    """Crée et configure l'application Flask."""
    app = Flask(
        __name__,
        template_folder='../templates',
        static_folder='../static'
    )

    app.config.from_object(config_map.get(config_name, config_map['development']))

    if config_name == 'production':
        _validate_production_config(app)

    _init_extensions(app)
    _register_blueprints(app)
    _register_csrf_cookie_enforcement(app)
    _setup_jwt(app)
    _setup_logging(app)
    _create_directories(app)
    _register_commands(app, config_name)
    _register_context_processors(app)
    _register_error_handlers(app)

    return app


def _init_extensions(app):
    from .extensions import db, migrate, jwt, cors, mail, limiter, login_manager, csrf

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors_origins = app.config.get('CORS_ORIGINS', [])
    cors.init_app(app, resources={
        r"/api/*": {
            "origins": cors_origins,
            "supports_credentials": True,
        },
        r"/auth/*": {
            "origins": cors_origins,
            "supports_credentials": True,
        },
        r"/admin/*": {
            "origins": cors_origins,
            "supports_credentials": True,
        },
    })
    mail.init_app(app)
    limiter.init_app(app)
    login_manager.init_app(app)
    csrf.init_app(app)


    @login_manager.user_loader
    def load_user(user_id):
        from .models import User
        from .extensions import db as _db
        try:
            return _db.session.get(User, int(user_id))
        except (TypeError, ValueError):
            return None


def _register_blueprints(app):
    from .routes.auth import auth_bp
    from .routes.api_movies import movies_api
    from .routes.api_music import music_api
    from .routes.api_users import users_api
    from .routes.api_subscriptions import subscriptions_api
    from .routes.api_search import search_api
    from .routes.api_streaming import streaming_api
    from .routes.admin import admin_bp
    from .routes.api_notifications import notifications_api
    from .routes.api_recommendations import recommendations_api
    from .routes.api_chat import chat_api
    from .routes.api_admin import admin_api
    from .routes.api_tmdb_admin import tmdb_admin_api
    from .routes.api_public import public_api

    app.register_blueprint(auth_bp, url_prefix='/auth')
    app.register_blueprint(movies_api, url_prefix='/api/movies')
    app.register_blueprint(music_api, url_prefix='/api/music')
    app.register_blueprint(users_api, url_prefix='/api/users')
    app.register_blueprint(subscriptions_api, url_prefix='/api/subscriptions')
    app.register_blueprint(search_api, url_prefix='/api/search')
    app.register_blueprint(streaming_api, url_prefix='/api/stream')
    app.register_blueprint(admin_bp, url_prefix='/admin')
    app.register_blueprint(notifications_api, url_prefix='/api/notifications')
    app.register_blueprint(recommendations_api, url_prefix='/api/recommendations')
    app.register_blueprint(chat_api, url_prefix='/api/chat')
    app.register_blueprint(admin_api, url_prefix='/api/admin')
    app.register_blueprint(tmdb_admin_api, url_prefix='/api/admin/tmdb')
    app.register_blueprint(public_api, url_prefix='/api')

    # La protection CSRF automatique de Flask-WTF est désactivée partout :
    # l'exigence est appliquée de façon conditionnelle par
    # _register_csrf_cookie_enforcement (jeton exigé uniquement pour les
    # écritures authentifiées par cookie, pas pour le Bearer seul).
    from .extensions import csrf
    for bp in [auth_bp, movies_api, music_api, users_api,
               subscriptions_api, search_api, streaming_api, admin_bp,
               notifications_api, recommendations_api, chat_api,
               admin_api, tmdb_admin_api, public_api]:
        csrf.exempt(bp)


def _register_csrf_cookie_enforcement(app):
    """Exige le jeton CSRF sur toute écriture faite avec un cookie.

    Règle (le webhook Stripe est la seule exception, il est signé) :
    - méthode sûre (GET/HEAD/OPTIONS) : jamais exigé ;
    - écriture sans cookie d'authentification (Bearer seul, ou aucun
      cookie) : jamais exigé — un jeton Bearer n'est pas ambiant, donc
      pas exposé au CSRF ;
    - écriture avec cookie de session ou cookie JWT (access/refresh) :
      jeton exigé, en en-tête ``X-CSRFToken`` (ou ``X-CSRF-Token``) ou
      en champ de formulaire ``csrf_token``. Le jeton s'obtient via
      ``GET /api/csrf`` (ou le rendu des pages actuelles).

    Désactivable via ``WTF_CSRF_ENABLED=False`` (utilisé par les tests
    existants, qui ne lisent pas de jeton).
    """
    from flask import request, jsonify
    from flask_wtf.csrf import validate_csrf, CSRFError
    from wtforms.validators import ValidationError

    safe_methods = {'GET', 'HEAD', 'OPTIONS'}

    @app.before_request
    def enforce_csrf_for_cookie_writes():
        if request.method in safe_methods:
            return None
        if not app.config.get('WTF_CSRF_ENABLED', True):
            return None
        # Seule exception : le webhook Stripe (authentifié par signature)
        if request.path.rstrip('/') == '/api/subscriptions/webhook':
            return None

        cookie_names = {
            app.config.get('SESSION_COOKIE_NAME', 'session'),
            app.config.get('JWT_ACCESS_COOKIE_NAME', 'access_token'),
            app.config.get('JWT_REFRESH_COOKIE_NAME', 'refresh_token'),
        }
        if cookie_names.isdisjoint(request.cookies):
            return None

        token = (
            request.headers.get('X-CSRFToken')
            or request.headers.get('X-CSRF-Token')
            or request.form.get('csrf_token')
        )
        try:
            validate_csrf(token)
        except (CSRFError, ValidationError):
            return jsonify({
                'status': 'error',
                'message': 'Jeton CSRF manquant ou invalide.',
            }), 400

        return None


def _setup_jwt(app):
    from .extensions import jwt
    from .models import TokenBlacklist

    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(jwt_header, jwt_payload):
        jti = jwt_payload['jti']
        return TokenBlacklist.query.filter_by(jti=jti).first() is not None

    @jwt.expired_token_loader
    def expired_token_callback(jwt_header, jwt_payload):
        from flask import jsonify
        return jsonify({'status': 'error', 'message': 'Token expiré.'}), 401

    @jwt.invalid_token_loader
    def invalid_token_callback(error):
        from flask import jsonify
        return jsonify({'status': 'error', 'message': 'Token invalide.'}), 401

    @jwt.unauthorized_loader
    def missing_token_callback(error):
        from flask import jsonify
        return jsonify({'status': 'error', 'message': 'Authentification requise.'}), 401


def _setup_logging(app):
    if not app.debug and not app.testing:
        os.makedirs('logs', exist_ok=True)
        file_handler = RotatingFileHandler(
            'logs/streamvault.log', maxBytes=10 * 1024 * 1024, backupCount=10
        )
        file_handler.setFormatter(logging.Formatter(
            '%(asctime)s %(levelname)s: %(message)s [in %(pathname)s:%(lineno)d]'
        ))
        file_handler.setLevel(logging.INFO)
        app.logger.addHandler(file_handler)
        app.logger.setLevel(logging.INFO)
        app.logger.info('StreamVault v2.0 startup')


def _create_directories(app):
    dirs = [
        app.config['UPLOAD_FOLDER'],
        os.path.join(app.config['UPLOAD_FOLDER'], 'posters'),
        os.path.join(app.config['UPLOAD_FOLDER'], 'covers'),
        os.path.join(app.config['UPLOAD_FOLDER'], 'avatars'),
        os.path.join(app.config['UPLOAD_FOLDER'], 'media'),
        'logs',
    ]
    for d in dirs:
        os.makedirs(d, exist_ok=True)


def _register_commands(app, config_name='development'):
    import click

    @app.cli.command('init-db')
    def init_db():
        from .extensions import db
        db.create_all()
        click.echo('✅ Base de données initialisée.')

    @app.cli.command('seed')
    def seed_db():
        if config_name == 'production' and not click.confirm(
            '⚠️ Le seed écrase la base (données de test). Continuer ?'
        ):
            return
        from seeds.seed_data import seed_all
        seed_all()
        click.echo('✅ Données de test insérées.')

    @app.cli.command('create-admin')
    def create_admin():
        from .models import User
        from .extensions import db
        admin = User.query.filter_by(email=app.config['ADMIN_EMAIL']).first()
        if not admin:
            admin = User(
                username='admin',
                email=app.config['ADMIN_EMAIL'],
                is_admin=True,
                is_verified=True,
                plan='family'
            )
            password = app.config.get('ADMIN_PASSWORD')
            if not password:
                raise click.ClickException(
                    "ADMIN_PASSWORD non défini : impossible de créer l'admin "
                    "(définissez la variable d'environnement, voir .env.example)."
                )
            admin.set_password(password)
            db.session.add(admin)
            db.session.commit()
            click.echo(f"✅ Admin créé: {app.config['ADMIN_EMAIL']}")
        else:
            click.echo('⚠️ Admin existe déjà.')

    @app.cli.command('reset-db')
    def reset_db():
        from .extensions import db
        if click.confirm('⚠️ Supprimer toutes les données?'):
            db.drop_all()
            db.create_all()
            click.echo('✅ Base de données réinitialisée.')


def _register_context_processors(app):
    @app.context_processor
    def inject_globals():
        return {
            'app_name': app.config.get('APP_NAME', 'Mega Films'),
            'current_year': __import__('datetime').datetime.now().year,
            'stripe_key': app.config.get('STRIPE_PUBLISHABLE_KEY', ''),
        }


def _register_error_handlers(app):
    from flask import render_template, jsonify, request

    @app.before_request
    def _block_direct_media_files():
        # Les fichiers média (audio/vidéo) ne sont jamais servis directement :
        # seul /api/stream/* (contrôle premium) y donne accès. Les affiches
        # et pochettes restent publiques sous /static/uploads/.
        if request.path.startswith('/static/uploads/media/'):
            return jsonify({'status': 'error', 'message': 'Contenu non disponible'}), 404
        return None

    @app.errorhandler(404)
    def not_found(error):
        return jsonify({'status': 'error', 'message': 'Ressource non trouvée'}), 404

    @app.errorhandler(500)
    def internal_error(error):
        from .extensions import db
        db.session.rollback()
        return jsonify({'status': 'error', 'message': 'Erreur serveur interne'}), 500

    @app.errorhandler(429)
    def rate_limit_error(error):
        return jsonify({'status': 'error', 'message': 'Trop de requêtes. Réessayez plus tard.'}), 429
