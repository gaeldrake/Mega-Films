"""
Décorateurs middleware StreamVault — v2.0
Supporte authentification par session Flask-Login ET token JWT Bearer.
"""

from functools import wraps
from flask import jsonify, request, current_app
from flask_login import current_user
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity


# =============================================
# DÉCORATEUR UNIVERSEL : Session OU JWT
# =============================================

def session_or_jwt_required(fn):
    """
    Accepte SOIT une session Flask-Login (navigateur),
    SOIT un token JWT Bearer (API/mobile).

    Injecte request.current_user_id pour récupérer l'user_id
    indépendamment du mécanisme d'auth.
    """
    @wraps(fn)
    def wrapper(*args, **kwargs):
        # 1. Essayer JWT Bearer d'abord
        try:
            verify_jwt_in_request()
            request._auth_user_id = get_jwt_identity()
            request._auth_method = 'jwt'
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
    Fonctionne avec ou sans @session_or_jwt_required.
    """
    from ..models import User

    # 1. Déjà résolu par le décorateur → utiliser ce qui a été stocké
    method = getattr(request, '_auth_method', None)
    if method == 'session':
        return current_user if current_user.is_authenticated else None
    if method == 'jwt':
        uid = getattr(request, '_auth_user_id', None)
        return User.query.get(uid) if uid else None

    # 2. Session Flask-Login active (cas le plus courant depuis le navigateur)
    if current_user.is_authenticated:
        return current_user

    # 3. Token JWT dans les headers (cas API / mobile)
    try:
        verify_jwt_in_request()
        uid = get_jwt_identity()
        return User.query.get(uid) if uid else None
    except Exception:
        return None


def get_auth_user_id():
    """Retourne l'ID de l'utilisateur authentifié, sans lever d'exception."""
    user = get_auth_user()
    return user.id if user else None


# =============================================
# DÉCORATEURS ADMIN
# =============================================

def admin_required(fn):
    """Vérifie que l'utilisateur est admin (session Flask-Login)."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not current_user.is_authenticated:
            return jsonify({'status': 'error', 'message': 'Connexion requise.'}), 401
        if not current_user.is_admin:
            return jsonify({'status': 'error', 'message': 'Accès refusé.'}), 403
        return fn(*args, **kwargs)
    return wrapper


def premium_required(fn):
    """Vérifie que l'utilisateur a un abonnement premium."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = None

        # Essayer JWT
        try:
            verify_jwt_in_request()
            from ..models import User
            user = User.query.get(get_jwt_identity())
        except Exception:
            pass

        # Fallback session
        if user is None and current_user.is_authenticated:
            user = current_user

        if not user:
            return jsonify({'status': 'error', 'message': 'Connexion requise.'}), 401

        if not user.is_premium:
            return jsonify({
                'status': 'error',
                'message': 'Abonnement Premium requis.',
                'upgrade_url': '/pricing'
            }), 403

        return fn(*args, **kwargs)
    return wrapper


# =============================================
# EXEMPLE D'UTILISATION
# =============================================
# Dans api_subscriptions.py :
#
# from ..middleware.decorators import session_or_jwt_required, get_auth_user
#
# @subscriptions_api.route('/create-checkout', methods=['POST'])
# @session_or_jwt_required
# def create_checkout_session():
#     user = get_auth_user()
#     ...
#
# Dans auth.py (route logout) :
#
# @auth_bp.route('/api/logout', methods=['POST'])
# @session_or_jwt_required
# def api_logout():
#     from flask_login import logout_user
#     from ..models import TokenBlacklist
#     from ..extensions import db
#     # Blacklist JWT si présent
#     if getattr(request, '_auth_method', None) == 'jwt':
#         try:
#             from flask_jwt_extended import get_jwt
#             jti = get_jwt()['jti']
#             db.session.add(TokenBlacklist(jti=jti))
#             db.session.commit()
#         except Exception:
#             pass
#     # Logout session Flask-Login
#     logout_user()
#     return jsonify({'status': 'success', 'message': 'Déconnecté avec succès.'}), 200
