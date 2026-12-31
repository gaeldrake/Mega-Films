import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()

# Valeurs de DEV uniquement : jamais utilisées en production
# (create_app() refuse de démarrer en production sans les variables réelles).
_DEV_SECRET_KEY = 'dev-only-secret-change-in-production-32c'
_DEV_JWT_SECRET_KEY = 'dev-only-jwt-secret-change-in-production-32c'
_DEV_ADMIN_PASSWORD = 'Admin123@'


def _env_bool(name, default=False):
    return os.getenv(name, str(default)).lower() in ('true', '1', 'yes', 'on')


def _env_list(name, default):
    raw = os.getenv(name)
    if not raw:
        return list(default)
    return [item.strip() for item in raw.split(',') if item.strip()]


class Config:
    """Configuration de base (surchargeable selon l'environnement)."""
    # Aucun secret en dur ici : soit la variable d'env., soit rien.
    # DevelopmentConfig/TestingConfig fournissent des valeurs de dev explicites.
    SECRET_KEY = os.getenv('SECRET_KEY')
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY')
    ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD')

    SQLALCHEMY_DATABASE_URI = os.getenv('DATABASE_URL', 'sqlite:///gasapefilms.db')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_recycle': 300,
        'pool_pre_ping': True,
    }

    # JWT
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(
        seconds=int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES', 3600))
    )
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(
        seconds=int(os.getenv('JWT_REFRESH_TOKEN_EXPIRES', 2592000))
    )
    JWT_TOKEN_LOCATION = ['headers', 'cookies']
    JWT_COOKIE_SECURE = False
    JWT_COOKIE_CSRF_PROTECT = False
    JWT_ACCESS_COOKIE_NAME = 'access_token'
    JWT_REFRESH_COOKIE_NAME = 'refresh_token'

    # Cookies de session durcis en production (ProductionConfig)
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    # Domaine des cookies (None = host-only ; en production cross-domaines
    # app./api. : .mondomaine.com via COOKIE_DOMAIN)
    SESSION_COOKIE_DOMAIN = os.getenv('COOKIE_DOMAIN') or None
    JWT_COOKIE_DOMAIN = os.getenv('COOKIE_DOMAIN') or None
    JWT_COOKIE_SAMESITE = 'Lax'
    JWT_COOKIE_SECURE = _env_bool('JWT_COOKIE_SECURE', False)

    # Mail
    MAIL_SERVER = os.getenv('MAIL_SERVER', 'smtp.gmail.com')
    MAIL_PORT = int(os.getenv('MAIL_PORT', 587))
    MAIL_USE_TLS = _env_bool('MAIL_USE_TLS', True)
    MAIL_USERNAME = os.getenv('MAIL_USERNAME')
    MAIL_PASSWORD = os.getenv('MAIL_PASSWORD')
    MAIL_DEFAULT_SENDER = os.getenv('MAIL_DEFAULT_SENDER', 'noreply@localhost')
    # Adresse de contact publique (page Paramètres admin) : définie via
    # l'environnement (votre vrai domaine), jamais codée en dur ici.
    CONTACT_EMAIL = os.getenv('CONTACT_EMAIL', '')

    # Stripe
    STRIPE_SECRET_KEY = os.getenv('STRIPE_SECRET_KEY')
    STRIPE_PUBLISHABLE_KEY = os.getenv('STRIPE_PUBLISHABLE_KEY')
    STRIPE_WEBHOOK_SECRET = os.getenv('STRIPE_WEBHOOK_SECRET')
    STRIPE_PREMIUM_PRICE_ID = os.getenv('STRIPE_PREMIUM_PRICE_ID')
    STRIPE_FAMILY_PRICE_ID = os.getenv('STRIPE_FAMILY_PRICE_ID')
    # Active le paiement simulé (dev uniquement, jamais par défaut)
    ALLOW_DEMO_PAYMENTS = _env_bool('ALLOW_DEMO_PAYMENTS', False)

    # TMDB (intégrations externes, phase 1) : clés UNIQUEMENT côté backend
    # (backend/.env), jamais exposées au frontend. Sans clé, l'intégration
    # est désactivée et le site fonctionne normalement (503 côté admin).
    TMDB_API_KEY = os.getenv('TMDB_API_KEY')
    TMDB_ACCESS_TOKEN = os.getenv('TMDB_ACCESS_TOKEN')
    TMDB_BASE_URL = os.getenv('TMDB_BASE_URL', 'https://api.themoviedb.org/3')
    TMDB_IMAGE_BASE_URL = os.getenv('TMDB_IMAGE_BASE_URL', 'https://image.tmdb.org/t/p')
    TMDB_LANGUAGE = os.getenv('TMDB_LANGUAGE', 'fr-FR')
    TMDB_TIMEOUT_SECONDS = int(os.getenv('TMDB_TIMEOUT_SECONDS', 5))
    TMDB_CACHE_TTL_SECONDS = int(os.getenv('TMDB_CACHE_TTL_SECONDS', 3600))
    TMDB_MAX_REQUESTS_PER_MINUTE = int(os.getenv('TMDB_MAX_REQUESTS_PER_MINUTE', 60))

    # Uploads (100 Mo max par défaut, ajustable via MAX_CONTENT_LENGTH)
    UPLOAD_FOLDER = os.getenv('UPLOAD_FOLDER', 'static/uploads')
    MAX_CONTENT_LENGTH = int(os.getenv('MAX_CONTENT_LENGTH', 100 * 1024 * 1024))
    ALLOWED_IMAGE_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp', 'gif'}
    ALLOWED_VIDEO_EXTENSIONS = {'mp4', 'mkv', 'avi', 'webm', 'mov'}
    ALLOWED_AUDIO_EXTENSIONS = {'mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a'}

    # Rate Limiting (définir REDIS_URL en production multi-workers)
    RATELIMIT_DEFAULT = "200 per hour"
    RATELIMIT_STORAGE_URI = os.getenv('REDIS_URL', 'memory://')

    # URL publique du frontend (hébergeur séparé : app.mondomaine.com).
    # Utilisée pour les liens des e-mails et les redirections Stripe.
    FRONTEND_URL = os.getenv(
        'FRONTEND_URL', os.getenv('APP_URL', 'http://localhost:5173')
    )

    # CORS : seule l'origine du frontend est autorisée, avec credentials.
    # Liste blanche explicite, jamais "*" avec des cookies d'auth.
    CORS_ORIGINS = _env_list('CORS_ORIGINS', [FRONTEND_URL])

    # App
    APP_NAME = os.getenv('APP_NAME', 'Mega Films')
    APP_URL = FRONTEND_URL
    ITEMS_PER_PAGE = 20
    ADMIN_EMAIL = os.getenv('ADMIN_EMAIL', 'admin@gmail.com')


class DevelopmentConfig(Config):
    DEBUG = True
    SQLALCHEMY_ECHO = False
    # Valeurs de développement explicites (à ne jamais utiliser en prod)
    SECRET_KEY = os.getenv('SECRET_KEY', _DEV_SECRET_KEY)
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY', _DEV_JWT_SECRET_KEY)
    ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD', _DEV_ADMIN_PASSWORD)


class ProductionConfig(Config):
    DEBUG = False
    # Pas de valeurs par défaut : create_app() échoue si une variable manque.
    JWT_COOKIE_SECURE = True
    JWT_COOKIE_CSRF_PROTECT = True
    SESSION_COOKIE_SECURE = True
    REMEMBER_COOKIE_SECURE = True
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_size': 20,
        'pool_recycle': 300,
        'pool_pre_ping': True,
        'max_overflow': 10,
    }


class TestingConfig(Config):
    TESTING = True
    DEBUG = False
    SECRET_KEY = 'test-secret-key-at-least-32-chars'
    JWT_SECRET_KEY = 'test-jwt-secret-key-at-least-32-chars'
    ADMIN_PASSWORD = 'TestAdmin123@'
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    RATELIMIT_ENABLED = False
    ALLOW_DEMO_PAYMENTS = True


config_map = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'testing': TestingConfig,
}
