"""API JSON d'administration (séparation frontend/backend).

Chaque route reprend à l'identique la requête de la route de page
``admin.py`` correspondante (mêmes filtres, tris et limites) et la
sérialise en JSON. Droits vérifiés côté serveur par ``@admin_required``
(session ou JWT) : 401 si non connecté, 403 si non admin.
Aucune logique métier n'est modifiée.
"""

from datetime import timedelta

from flask import Blueprint, current_app, request, jsonify
from sqlalchemy import func

from ..extensions import db
from ..models import User, Movie, Track, Artist, Genre, Payment, Review
from ..middleware.decorators import admin_required
from ..utils.helpers import paginate_query
from ..utils.dates import utcnow

admin_api = Blueprint('admin_api', __name__)


def _admin_user_dict(user):
    """Sérialisation admin : champs affichés par les templates admin.

    ``User.to_dict(include_private=True)`` ne contient pas ``is_active``,
    indispensable à la page utilisateurs ; on compose donc le dict à
    partir des champs réellement utilisés, sans exposer de secret.
    """
    return {
        'id': user.id,
        'username': user.username,
        'email': user.email,
        'avatar': user.avatar,
        'plan': user.plan,
        'is_premium': user.is_premium,
        'is_admin': user.is_admin,
        'is_active': user.is_active,
        'is_verified': user.is_verified,
        'created_at': user.created_at.isoformat() if user.created_at else None,
        'subscription_ends_at': (
            user.subscription_ends_at.isoformat() if user.subscription_ends_at else None
        ),
    }


def _pagination_dict(result):
    """Forme de pagination des pages admin (Jinja) à partir de paginate_query.

    ``paginate_query`` ne renvoie pas ``prev_num``/``next_num`` utilisés par
    les templates ; on les déduit de ``current_page``/``has_prev``/``has_next``.
    """
    return {
        'total': result['total'],
        'pages': result['pages'],
        'page': result['current_page'],
        'current_page': result['current_page'],
        'per_page': result['per_page'],
        'has_next': result['has_next'],
        'has_prev': result['has_prev'],
        'next_num': result['current_page'] + 1 if result['has_next'] else None,
        'prev_num': result['current_page'] - 1 if result['has_prev'] else None,
    }


@admin_api.route('/dashboard', methods=['GET'])
@admin_required
def get_admin_dashboard():
    """Mêmes données que ``admin.dashboard`` (page), en JSON."""
    stats = {
        'total_users': User.query.count(),
        'premium_users': User.query.filter(User.plan.in_(['premium', 'family'])).count(),
        'total_movies': Movie.query.count(),
        'total_tracks': Track.query.count(),
        'total_artists': Artist.query.count(),
        'total_reviews': Review.query.count(),
    }

    recent_users = User.query.order_by(User.created_at.desc()).limit(10).all()

    month_start = utcnow().replace(day=1, hour=0, minute=0, second=0)
    monthly_revenue = db.session.query(
        func.sum(Payment.amount)
    ).filter(
        Payment.status == 'completed',
        Payment.created_at >= month_start
    ).scalar() or 0

    stats['monthly_revenue'] = round(monthly_revenue, 2)

    popular_movies = Movie.query.order_by(Movie.views_count.desc()).limit(5).all()
    popular_tracks = Track.query.order_by(Track.play_count.desc()).limit(5).all()

    return jsonify({
        'status': 'success',
        'data': {
            'stats': stats,
            'recent_users': [_admin_user_dict(u) for u in recent_users],
            'popular_movies': [m.to_dict() for m in popular_movies],
            'popular_tracks': [t.to_dict() for t in popular_tracks],
        },
    }), 200


@admin_api.route('/stats', methods=['GET'])
@admin_required
def get_admin_stats():
    """Mêmes données que ``admin.admin_stats`` (page), en JSON."""
    top_movies = Movie.query.filter_by(
        is_published=True
    ).order_by(Movie.views_count.desc()).limit(10).all()

    top_tracks = Track.query.filter_by(
        is_published=True
    ).order_by(Track.play_count.desc()).limit(10).all()

    total_users = User.query.count()
    premium_users = User.query.filter(User.plan != 'free').count()
    basic_users = User.query.filter_by(plan='basic').count()
    family_users = User.query.filter_by(plan='family').count()
    total_views = db.session.query(db.func.sum(Movie.views_count)).scalar() or 0
    total_plays = db.session.query(db.func.sum(Track.play_count)).scalar() or 0

    month_ago = utcnow() - timedelta(days=30)
    new_users = User.query.filter(User.created_at >= month_ago).count()

    stats = {
        'users': total_users,
        'premium_users': premium_users,
        'basic_users': basic_users,
        'family_users': family_users,
        'total_views': total_views,
        'total_plays': total_plays,
        'new_users': new_users,
        'revenue': premium_users * 9.99,
        'movies': Movie.query.count(),
        'tracks': Track.query.count(),
    }

    return jsonify({
        'status': 'success',
        'data': {
            'stats': stats,
            'top_movies': [m.to_dict() for m in top_movies],
            'top_tracks': [t.to_dict() for t in top_tracks],
        },
    }), 200


@admin_api.route('/settings', methods=['GET'])
@admin_required
def get_admin_settings():
    """Compteurs de la page réglages — mêmes données que ``admin.admin_settings``.

    Il n'existe aucune persistance des réglages dans le code actuel (les
    champs de la page sont inertes) : aucun PUT n'est donc créé ici, ce
    serait une logique métier nouvelle.
    """
    return jsonify({
        'status': 'success',
        'data': {
            'users': User.query.count(),
            'movies': Movie.query.count(),
            'tracks': Track.query.count(),
            'reviews': Review.query.count(),
            'contact_email': current_app.config.get('CONTACT_EMAIL', ''),
            'mail_default_sender': current_app.config.get('MAIL_DEFAULT_SENDER', ''),
        },
    }), 200


@admin_api.route('/movies', methods=['GET'])
@admin_required
def get_admin_movies():
    """Liste admin des films — mêmes filtres que ``admin.admin_movies``.

    Tous les films (publiés ou non), triés par date de création
    décroissante. ``search`` filtre le titre (``ilike``) comme la page ;
    ``type`` (envoyé par le sélecteur de la page, ignoré par la route de
    page actuelle) filtre ``content_type`` lorsqu'il est fourni.
    """
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    search = request.args.get('search', '')
    content_type = request.args.get('type', '')

    query = Movie.query
    if search:
        query = query.filter(Movie.title.ilike(f'%{search}%'))
    if content_type:
        query = query.filter_by(content_type=content_type)

    result = paginate_query(query.order_by(Movie.created_at.desc()), page, per_page)
    genres = Genre.query.order_by(Genre.name).all()

    data = []
    for movie in result['items']:
        item = movie.to_dict()
        item['is_published'] = movie.is_published
        data.append(item)

    return jsonify({
        'status': 'success',
        'data': data,
        'pagination': _pagination_dict(result),
        'genres': [g.to_dict() for g in genres],
        'search': search,
        'type': content_type,
    }), 200


@admin_api.route('/tracks', methods=['GET'])
@admin_required
def get_admin_tracks():
    """Liste admin des pistes — mêmes données que ``admin.admin_music``."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)

    result = paginate_query(
        Track.query.order_by(Track.created_at.desc()), page, per_page
    )
    artists = Artist.query.order_by(Artist.name).all()

    data = []
    for track in result['items']:
        item = track.to_dict()
        item['is_published'] = track.is_published
        data.append(item)

    return jsonify({
        'status': 'success',
        'data': data,
        'pagination': _pagination_dict(result),
        'artists': [a.to_dict() for a in artists],
    }), 200


@admin_api.route('/users', methods=['GET'])
@admin_required
def get_admin_users():
    """Liste admin des utilisateurs — mêmes filtres que ``admin.admin_users``."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    search = request.args.get('search', '')
    plan_filter = request.args.get('plan', '')

    query = User.query
    if search:
        query = query.filter(
            (User.username.ilike(f'%{search}%')) |
            (User.email.ilike(f'%{search}%'))
        )
    if plan_filter:
        query = query.filter_by(plan=plan_filter)

    result = paginate_query(query.order_by(User.created_at.desc()), page, per_page)

    return jsonify({
        'status': 'success',
        'data': [_admin_user_dict(u) for u in result['items']],
        'pagination': _pagination_dict(result),
        'search': search,
        'plan': plan_filter,
    }), 200
