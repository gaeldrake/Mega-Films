"""API REST pour la gestion des utilisateurs.

Toutes les routes acceptent la session Flask-Login (navigateur) OU un
token JWT Bearer — cohérent avec le reste de l'API et le frontend.
"""

from flask import Blueprint, request, jsonify, session
from ..models import User, Watchlist, WatchHistory, Payment, Profile
from ..profile_utils import (
    DEFAULT_AVATAR,
    age_rank,
    KID_MAX_RANK,
    clear_active_profile,
    ensure_default_profile,
    get_active_profile,
    profile_limit_for_plan,
    set_active_profile,
)
from ..extensions import db
from ..middleware.decorators import session_or_jwt_required, get_auth_user, get_auth_user_id
from ..utils.helpers import save_file, validate_password, paginate_query, sanitize_text

users_api = Blueprint('users_api', __name__)


@users_api.route('/count', methods=['GET'])
@session_or_jwt_required
def get_users_count():
    """Compteurs utilisateurs (admin) — utilisé par le dashboard admin."""
    user = get_auth_user()
    if not user or not user.is_admin:
        return jsonify({'status': 'error', 'message': 'Accès refusé.'}), 403

    total = User.query.count()
    premium = User.query.filter(User.plan.in_(['premium', 'family'])).count()
    return jsonify({
        'status': 'success',
        'count': total,
        'total_count': total,
        'premium_count': premium,
    }), 200


@users_api.route('/profile', methods=['GET'])
@session_or_jwt_required
def get_profile():
    """Récupère le profil complet de l'utilisateur."""
    user_id = get_auth_user_id()
    user = db.session.get(User, user_id)

    watchlist_count = Watchlist.query.filter_by(user_id=user_id).count()
    history_count = WatchHistory.query.filter_by(user_id=user_id).count()

    data = user.to_dict(include_private=True)
    data['stats'] = {
        'watchlist_count': watchlist_count,
        'history_count': history_count,
    }

    return jsonify({'status': 'success', 'data': data}), 200


@users_api.route('/profile', methods=['PUT'])
@session_or_jwt_required
def update_profile():
    """Met à jour le profil."""
    user_id = get_auth_user_id()
    user = db.session.get(User, user_id)

    if request.is_json:
        data = request.get_json(silent=True) or {}
    else:
        data = request.form.to_dict()

    if 'username' in data:
        new_username = sanitize_text(data['username'].strip(), max_length=80)
        if len(new_username) < 3:
            return jsonify({'status': 'error', 'message': "Nom d'utilisateur trop court (3 caractères minimum)"}), 400
        existing = User.query.filter(User.username == new_username, User.id != user_id).first()
        if existing:
            return jsonify({'status': 'error', 'message': "Nom d'utilisateur déjà pris"}), 400
        user.username = new_username

    if 'bio' in data:
        user.bio = sanitize_text(data['bio'], max_length=500)

    if 'email' in data:
        new_email = data['email'].strip().lower()
        existing = User.query.filter(User.email == new_email, User.id != user_id).first()
        if existing:
            return jsonify({'status': 'error', 'message': "Email déjà utilisé"}), 400
        user.email = new_email
        user.is_verified = False

    if request.files and 'avatar' in request.files:
        avatar_path = save_file(request.files['avatar'], 'avatars', 'image', (200, 200))
        if avatar_path:
            user.avatar = avatar_path

    db.session.commit()

    return jsonify({
        'status': 'success',
        'message': 'Profil mis à jour',
        'data': user.to_dict(include_private=True)
    }), 200


@users_api.route('/change-password', methods=['POST'])
@session_or_jwt_required
def change_password():
    """Change le mot de passe."""
    user_id = get_auth_user_id()
    user = db.session.get(User, user_id)
    data = request.get_json(silent=True) or {}

    current_password = data.get('current_password', '')
    new_password = data.get('new_password', '')

    if not user.check_password(current_password):
        return jsonify({'status': 'error', 'message': 'Mot de passe actuel incorrect'}), 400

    valid, msg = validate_password(new_password)
    if not valid:
        return jsonify({'status': 'error', 'message': msg}), 400

    user.set_password(new_password)
    db.session.commit()

    return jsonify({'status': 'success', 'message': 'Mot de passe modifié'}), 200


# ===== PROFILS DE VISIONNAGE (« Qui regarde ? ») =====

@users_api.route('/profiles', methods=['GET'])
@session_or_jwt_required
def list_viewing_profiles():
    """Liste des profils de l'utilisateur + profil actif + limite de son offre."""
    user = get_auth_user()
    ensure_default_profile(user)
    profiles = Profile.query.filter_by(user_id=user.id).order_by(Profile.id).all()
    active = get_active_profile(user)
    return jsonify({
        'status': 'success',
        'data': {
            'profiles': [p.to_dict() for p in profiles],
            'active_profile_id': active.id if active else None,
            'limit': profile_limit_for_plan(user.plan),
            'plan': user.plan,
        },
    }), 200


def _validated_profile_name(data):
    name = (data.get('name') or '').strip() if isinstance(data, dict) else ''
    if not name:
        return None, "Le nom du profil est requis."
    if len(name) > 60:
        return None, "Le nom du profil est trop long (60 caractères maximum)."
    return name, None


@users_api.route('/profiles', methods=['POST'])
@session_or_jwt_required
def create_viewing_profile():
    """Crée un profil, dans la limite du plan (free/premium : 1, family : 6)."""
    user = get_auth_user()
    data = request.get_json(silent=True) or {}
    name, error = _validated_profile_name(data)
    if error:
        return jsonify({'status': 'error', 'message': error}), 400

    limit = profile_limit_for_plan(user.plan)
    count = Profile.query.filter_by(user_id=user.id).count()
    if count >= limit:
        return jsonify({
            'status': 'error',
            'message': f"Limite de {limit} profil(s) atteinte pour votre offre.",
        }), 403

    avatar = data.get('avatar') or DEFAULT_AVATAR
    profile = Profile(
        user_id=user.id,
        name=name,
        avatar=str(avatar)[:255],
        is_kid=bool(data.get('is_kid')),
        is_default=False,
    )
    db.session.add(profile)
    db.session.commit()
    return jsonify({'status': 'success', 'data': profile.to_dict()}), 201


@users_api.route('/profiles/<int:profile_id>', methods=['PUT'])
@session_or_jwt_required
def update_viewing_profile(profile_id):
    """Renomme un profil, change son avatar ou bascule le mode enfant."""
    user = get_auth_user()
    profile = Profile.query.filter_by(id=profile_id, user_id=user.id).first()
    if not profile:
        return jsonify({'status': 'error', 'message': 'Profil introuvable.'}), 404

    data = request.get_json(silent=True) or {}
    if 'name' in data:
        name, error = _validated_profile_name(data)
        if error:
            return jsonify({'status': 'error', 'message': error}), 400
        profile.name = name
    if 'avatar' in data:
        profile.avatar = str(data.get('avatar') or DEFAULT_AVATAR)[:255]
    if 'is_kid' in data:
        profile.is_kid = bool(data.get('is_kid'))

    db.session.commit()
    return jsonify({'status': 'success', 'data': profile.to_dict()}), 200


@users_api.route('/profiles/<int:profile_id>', methods=['DELETE'])
@session_or_jwt_required
def delete_viewing_profile(profile_id):
    """Supprime un profil et ses données (liste, historique, progression)."""
    user = get_auth_user()
    profile = Profile.query.filter_by(id=profile_id, user_id=user.id).first()
    if not profile:
        return jsonify({'status': 'error', 'message': 'Profil introuvable.'}), 404

    count = Profile.query.filter_by(user_id=user.id).count()
    if count <= 1:
        return jsonify({
            'status': 'error',
            'message': "Vous ne pouvez pas supprimer votre dernier profil.",
        }), 400

    was_active = session.get('profile_id') == profile.id
    db.session.delete(profile)  # cascade : watchlist + historique du profil
    db.session.commit()
    if was_active:
        clear_active_profile()
    return jsonify({'status': 'success', 'message': 'Profil supprimé.'}), 200


@users_api.route('/profiles/<int:profile_id>/select', methods=['POST'])
@session_or_jwt_required
def select_viewing_profile(profile_id):
    """Définit le profil actif (« Qui regarde ? ») pour la session courante."""
    user = get_auth_user()
    profile = Profile.query.filter_by(id=profile_id, user_id=user.id).first()
    if not profile:
        return jsonify({'status': 'error', 'message': 'Profil introuvable.'}), 404

    set_active_profile(user, profile)
    return jsonify({'status': 'success', 'data': {'active_profile': profile.to_dict()}}), 200


@users_api.route('/watchlist', methods=['GET'])
@session_or_jwt_required
def get_watchlist():
    """Récupère la watchlist du profil actif (filtrée enfant si besoin)."""
    user = get_auth_user()
    profile = get_active_profile(user)
    items = Watchlist.query.filter_by(profile_id=profile.id).order_by(
        Watchlist.created_at.desc()
    ).all()

    data = []
    for item in items:
        if item.movie:
            if profile.is_kid and age_rank(item.movie.age_rating) > KID_MAX_RANK:
                continue
            data.append({
                'type': 'movie',
                'item': item.movie.to_dict(),
                'added_at': item.created_at.isoformat() if item.created_at else None
            })
        elif item.track:
            data.append({
                'type': 'track',
                'item': item.track.to_dict(),
                'added_at': item.created_at.isoformat() if item.created_at else None
            })

    return jsonify({'status': 'success', 'data': data}), 200


@users_api.route('/history', methods=['GET'])
@session_or_jwt_required
def get_history():
    """Récupère l'historique du profil actif (filtré enfant si besoin)."""
    user = get_auth_user()
    profile = get_active_profile(user)
    page = request.args.get('page', 1, type=int)

    query = WatchHistory.query.filter_by(profile_id=profile.id).order_by(
        WatchHistory.watched_at.desc()
    )
    result = paginate_query(query, page, 20)

    data = []
    for item in result['items']:
        entry = {
            'progress': item.progress,
            'position_seconds': item.position_seconds or 0,
            'episode_id': item.episode_id,
            'watched_at': item.watched_at.isoformat() if item.watched_at else None,
        }
        if item.movie:
            if profile.is_kid and age_rank(item.movie.age_rating) > KID_MAX_RANK:
                continue
            entry['type'] = 'movie'
            entry['item'] = item.movie.to_dict()
        elif item.track:
            entry['type'] = 'track'
            entry['item'] = item.track.to_dict()
        data.append(entry)

    return jsonify({
        'status': 'success',
        'data': data,
        'pagination': {
            'total': result['total'],
            'current_page': result['current_page'],
        }
    }), 200


@users_api.route('/payments', methods=['GET'])
@session_or_jwt_required
def get_payments():
    """Récupère l'historique des paiements."""
    user_id = get_auth_user_id()
    payments = Payment.query.filter_by(user_id=user_id).order_by(
        Payment.created_at.desc()
    ).all()

    return jsonify({
        'status': 'success',
        'data': [p.to_dict() for p in payments]
    }), 200
