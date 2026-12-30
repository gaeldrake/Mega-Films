"""API REST pour la gestion des utilisateurs.

Toutes les routes acceptent la session Flask-Login (navigateur) OU un
token JWT Bearer — cohérent avec le reste de l'API et le frontend.
"""

from flask import Blueprint, request, jsonify
from ..models import User, Watchlist, WatchHistory, Payment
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


@users_api.route('/watchlist', methods=['GET'])
@session_or_jwt_required
def get_watchlist():
    """Récupère la watchlist de l'utilisateur."""
    user_id = get_auth_user_id()
    items = Watchlist.query.filter_by(user_id=user_id).order_by(
        Watchlist.created_at.desc()
    ).all()

    data = []
    for item in items:
        if item.movie:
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
    """Récupère l'historique de l'utilisateur."""
    user_id = get_auth_user_id()
    page = request.args.get('page', 1, type=int)

    query = WatchHistory.query.filter_by(user_id=user_id).order_by(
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
