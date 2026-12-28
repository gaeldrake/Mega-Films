"""Factory de l'application Flask StreamVault - v2.0."""

import os
import logging
from logging.handlers import RotatingFileHandler
from flask import Flask
from config import config_map


def create_app(config_name='development'):
    """Crée et configure l'application Flask."""
    app = Flask(
        __name__,
        template_folder='../templates',
        static_folder='../static'
    )

    app.config.from_object(config_map.get(config_name, config_map['development']))

    _init_extensions(app)
    _register_blueprints(app)
    _setup_jwt(app)
    _setup_logging(app)
    _create_directories(app)
    _register_commands(app)
    _register_context_processors(app)
    _register_error_handlers(app)

    return app


def _init_extensions(app):
    from .extensions import db, migrate, jwt, cors, mail, limiter, login_manager, csrf

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": "*"}})
    mail.init_app(app)
    limiter.init_app(app)
    login_manager.init_app(app)
    csrf.init_app(app)

    login_manager.login_view = 'auth.login_page'
    login_manager.login_message = 'Veuillez vous connecter.'
    login_manager.login_message_category = 'warning'

    @login_manager.user_loader
    def load_user(user_id):
        from .models import User
        return User.query.get(int(user_id))


def _register_blueprints(app):
    from .routes.main import main_bp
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

    app.register_blueprint(main_bp)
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

    from .extensions import csrf
    for bp in [movies_api, music_api, users_api, subscriptions_api,
               search_api, streaming_api, notifications_api,
               recommendations_api, chat_api]:
        csrf.exempt(bp)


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


def _register_commands(app):
    import click

    @app.cli.command('init-db')
    def init_db():
        from .extensions import db
        db.create_all()
        click.echo('✅ Base de données initialisée.')

    @app.cli.command('seed')
    def seed_db():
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
            admin.set_password(app.config['ADMIN_PASSWORD'])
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
        from flask_login import current_user
        return {
            'app_name': 'StreamVault',
            'current_year': __import__('datetime').datetime.now().year,
            'stripe_key': app.config.get('STRIPE_PUBLISHABLE_KEY', ''),
        }


def _register_error_handlers(app):
    from flask import render_template, jsonify, request

    @app.errorhandler(404)
    def not_found(error):
        if request.path.startswith('/api/'):
            return jsonify({'status': 'error', 'message': 'Ressource non trouvée'}), 404
        return render_template('errors/404.html'), 404

    @app.errorhandler(500)
    def internal_error(error):
        from .extensions import db
        db.session.rollback()
        if request.path.startswith('/api/'):
            return jsonify({'status': 'error', 'message': 'Erreur serveur interne'}), 500
        return render_template('errors/500.html'), 500

    @app.errorhandler(429)
    def rate_limit_error(error):
        return jsonify({'status': 'error', 'message': 'Trop de requêtes. Réessayez plus tard.'}), 429
