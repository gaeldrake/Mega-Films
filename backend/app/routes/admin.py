"""Actions admin JSON (le panel est servi par le frontend statique).

Les anciennes routes-pages (dashboard, listes, formulaires) ont été
retirées : le backend ne rend plus de HTML hors e-mails. Ne subsistent
que les actions déjà en JSON, utilisées par les pages admin du
frontend via fetch cookies + CSRF.
"""

from datetime import timedelta

from flask import Blueprint, jsonify, request

from ..extensions import db
from ..middleware.decorators import get_auth_user
from ..models import Movie, User
from ..utils.dates import utcnow
from ..utils.helpers import get_object_or_404

admin_bp = Blueprint('admin', __name__)


@admin_bp.before_request
def check_admin():
    """Réserve ce blueprint aux administrateurs (session OU JWT)."""
    user = get_auth_user()
    if user is None:
        return jsonify({'status': 'error', 'message': 'Connexion requise.'}), 401
    if not user.is_admin:
        return jsonify({'status': 'error', 'message': 'Accès refusé.'}), 403
    return None


@admin_bp.route('/movies/<int:movie_id>/toggle-featured', methods=['POST'])
def toggle_featured(movie_id):
    """Active/désactive le statut featured."""
    movie = get_object_or_404(Movie, movie_id)
    movie.is_featured = not movie.is_featured
    db.session.commit()
    return jsonify({'status': 'success', 'is_featured': movie.is_featured})


@admin_bp.route('/movies/<int:movie_id>/toggle-trending', methods=['POST'])
def toggle_trending(movie_id):
    """Active/désactive le statut trending."""
    movie = get_object_or_404(Movie, movie_id)
    movie.is_trending = not movie.is_trending
    db.session.commit()
    return jsonify({'status': 'success', 'is_trending': movie.is_trending})


@admin_bp.route('/users/<int:user_id>/toggle-active', methods=['POST'])
def toggle_user_active(user_id):
    """Active/désactive un utilisateur."""
    user = get_object_or_404(User, user_id)
    if user.is_admin:
        return jsonify({'status': 'error', 'message': 'Cannot disable admin'}), 400
    user.is_active = not user.is_active
    db.session.commit()
    return jsonify({'status': 'success', 'is_active': user.is_active})


@admin_bp.route('/users/<int:user_id>/change-plan', methods=['POST'])
def change_user_plan(user_id):
    """Change le plan d'un utilisateur."""
    user = get_object_or_404(User, user_id)
    data = request.get_json()
    new_plan = data.get('plan', 'free')
    if new_plan in ('free', 'premium', 'family'):
        user.plan = new_plan
        if new_plan != 'free':
            user.subscription_ends_at = utcnow() + timedelta(days=30)
        db.session.commit()
    return jsonify({'status': 'success', 'plan': user.plan})
