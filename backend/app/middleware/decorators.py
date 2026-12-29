"""
Décorateurs middleware StreamVault.
Supporte l'authentification par session Flask-Login ET par token JWT Bearer.

Règle unique à respecter dans les routes protégées par
``@session_or_jwt_required`` : NE JAMAIS appeler ``get_jwt_identity()``
directement (il lève une exception quand l'utilisateur est authentifié
par session). Utiliser ``get_auth_user()`` ou ``get_auth_user_id()``.
"""

from functools import wraps
from flask import jsonify, request
from flask_login import current_user
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity


def _coerce_user_id(value):
    """Les identités JWT sont stockées en str (exigence Flask-JWT-Extended)."""
    try:
        return int(value)
    except (TypeError, ValueError):
        return value


# =============================================
# DÉCORATEUR UNIVERSEL : Session OU JWT
# =============================================

def session_or_jwt_required(fn):
    """
    Accepte SOIT une session Flask-Login (navigateur),
    SOIT un token JWT Bearer (API/mobile).

    Injecte ``request._auth_user_id`` / ``request._auth_method``.
    """
    @wraps(fn)
    def wrapper(*args, **kwargs):
        # 1. Essayer JWT (header Bearer ou cookie access_token)
        try:
            verify_jwt_in_request()
            request._auth_user_id = _coerce_user_id(get_jwt_identity())
            request._auth_method = 'jwt'
            if request._auth_user_id is not None:
                return fn(*args, **kwargs)
        except Exception:
            pass

        # 2. Fallback sur session Flask-Login
        if current_user.is_authenticated:
            request._auth_user_id = current_user.id
            request._auth_method = 'session'
            return fn(*args, **kwargs)

        return jsonify({
            'status': 'error',
            'message': 'Authentification requise.'
        }), 401

    return wrapper


def get_auth_user():
    """
    Retourne l'utilisateur authentifié (session OU JWT).
    Fonctionne avec ou sans @session_or_jwt_required, ne lève jamais.
    """
    from ..models import User
    from ..extensions import db

    # 1. Déjà résolu par le décorateur
    method = getattr(request, '_auth_method', None)
    if method == 'session':
        return current_user if current_user.is_authenticated else None
    if method == 'jwt':
        uid = getattr(request, '_auth_user_id', None)
        return db.session.get(User, uid) if uid is not None else None

    # 2. Session Flask-Login active (cas le plus courant depuis le navigateur)
    if current_user.is_authenticated:
        return current_user

    # 3. Token JWT dans les headers (cas API / mobile)
    try:
        verify_jwt_in_request()
        uid = _coerce_user_id(get_jwt_identity())
        return db.session.get(User, uid) if uid is not None else None
    except Exception:
        return None


def get_auth_user_id():
    """Retourne l'ID de l'utilisateur authentifié, sans lever d'exception."""
    user = get_auth_user()
    return user.id if user else None


# =============================================
# DÉCORATEURS ADMIN / PREMIUM (session OU JWT)
# =============================================

def admin_required(fn):
    """Vérifie que l'utilisateur est admin (session Flask-Login ou JWT)."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_auth_user()
        if not user:
            return jsonify({'status': 'error', 'message': 'Connexion requise.'}), 401
        if not user.is_admin:
            return jsonify({'status': 'error', 'message': 'Accès refusé.'}), 403
        # Mémoriser pour les routes qui enchaînent avec d'autres décorateurs
        request._auth_user_id = user.id
        return fn(*args, **kwargs)
    return wrapper


def premium_required(fn):
    """Vérifie que l'utilisateur a un abonnement premium (session ou JWT)."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_auth_user()

        if not user:
            return jsonify({'status': 'error', 'message': 'Connexion requise.'}), 401

        if not user.is_premium:
            return jsonify({
                'status': 'error',
                'message': 'Abonnement Premium requis.',
                'upgrade_url': '/pricing'
            }), 403

        request._auth_user_id = user.id
        return fn(*args, **kwargs)
    return wrapper
