"""Panel d'administration."""

from flask import Blueprint, render_template, request, redirect, url_for, flash, jsonify
from flask_login import login_required, current_user
from ..models import User, Movie, Track, Artist, Genre, Payment, Review, SiteStats
from ..extensions import db
from ..middleware.decorators import admin_required
from ..utils.helpers import save_file
from ..models import Movie, Track, User, SiteStats
from datetime import datetime, timedelta
from sqlalchemy import func

admin_bp = Blueprint('admin', __name__)


@admin_bp.before_request
@login_required
def check_admin():
    """Vérifie que l'utilisateur est admin avant chaque requête."""
    if not current_user.is_admin:
        flash('Accès réservé aux administrateurs.', 'danger')
        return redirect(url_for('main.index'))


@admin_bp.route('/')
def dashboard():
    """Dashboard administrateur."""
    stats = {
        'total_users': User.query.count(),
        'premium_users': User.query.filter(User.plan.in_(['premium', 'family'])).count(),
        'total_movies': Movie.query.count(),
        'total_tracks': Track.query.count(),
        'total_artists': Artist.query.count(),
        'total_reviews': Review.query.count(),
    }

    # Utilisateurs récents
    recent_users = User.query.order_by(User.created_at.desc()).limit(10).all()

    # Revenus
    month_start = datetime.utcnow().replace(day=1, hour=0, minute=0, second=0)
    monthly_revenue = db.session.query(
        func.sum(Payment.amount)
    ).filter(
        Payment.status == 'completed',
        Payment.created_at >= month_start
    ).scalar() or 0

    stats['monthly_revenue'] = round(monthly_revenue, 2)

    # Films populaires
    popular_movies = Movie.query.order_by(Movie.views_count.desc()).limit(5).all()

    # Pistes populaires
    popular_tracks = Track.query.order_by(Track.play_count.desc()).limit(5).all()

    return render_template('admin/dashboard.html',
        stats=stats,
        recent_users=recent_users,
        popular_movies=popular_movies,
        popular_tracks=popular_tracks
    )


@admin_bp.route('/movies')
def admin_movies():
    """Gestion des films."""
    page = request.args.get('page', 1, type=int)
    search = request.args.get('search', '')

    query = Movie.query
    if search:
        query = query.filter(Movie.title.ilike(f'%{search}%'))

    pagination = query.order_by(Movie.created_at.desc()).paginate(
        page=page, per_page=20, error_out=False
    )
    genres = Genre.query.order_by(Genre.name).all()

    return render_template('admin/movies.html',
        movies=pagination.items,
        pagination=pagination,
        genres=genres,
        search=search
    )


@admin_bp.route('/movies/add', methods=['GET', 'POST'])
def admin_add_movie():
    if request.method == 'GET':
        genres = Genre.query.order_by(Genre.name).all()
        return render_template('admin/add_movie.html', genres=genres)
    movie = Movie(
        title=request.form.get('title'),
        description=request.form.get('description', ''),
        year=int(request.form.get('year', 2024)),
        duration=int(request.form.get('duration', 0)),
        director=request.form.get('director', ''),
        quality=request.form.get('quality', 'HD'),
        access_type=request.form.get('access_type', 'free'),
        content_type=request.form.get('content_type', 'movie'),
        is_published=request.form.get('is_published') == 'on',
        is_featured=request.form.get('is_featured') == 'on',
        is_trending=request.form.get('is_trending') == 'on',
    )

    if 'poster' in request.files and request.files['poster'].filename:
        movie.poster = save_file(request.files['poster'], 'posters', 'image', (400, 600))

    genre_ids = request.form.getlist('genres')
    for gid in genre_ids:
        genre = Genre.query.get(int(gid))
        if genre:
            movie.genres.append(genre)

    db.session.add(movie)
    db.session.commit()

    flash(f'Film "{movie.title}" ajouté avec succès !', 'success')
    return redirect(url_for('admin.admin_movies'))


@admin_bp.route('/movies/<int:movie_id>/delete', methods=['POST'])
def admin_delete_movie(movie_id):
    """Supprime un film."""
    movie = Movie.query.get_or_404(movie_id)
    title = movie.title
    db.session.delete(movie)
    db.session.commit()
    flash(f'Film "{title}" supprimé.', 'success')
    return redirect(url_for('admin.admin_movies'))


@admin_bp.route('/movies/<int:movie_id>/toggle-featured', methods=['POST'])
def toggle_featured(movie_id):
    """Active/désactive le statut featured."""
    movie = Movie.query.get_or_404(movie_id)
    movie.is_featured = not movie.is_featured
    db.session.commit()
    return jsonify({'status': 'success', 'is_featured': movie.is_featured})


@admin_bp.route('/movies/<int:movie_id>/toggle-trending', methods=['POST'])
def toggle_trending(movie_id):
    """Active/désactive le statut trending."""
    movie = Movie.query.get_or_404(movie_id)
    movie.is_trending = not movie.is_trending
    db.session.commit()
    return jsonify({'status': 'success', 'is_trending': movie.is_trending})


@admin_bp.route('/music')
def admin_music():
    """Gestion de la musique."""
    page = request.args.get('page', 1, type=int)
    tracks = Track.query.order_by(Track.created_at.desc()).paginate(
        page=page, per_page=20, error_out=False
    )
    artists = Artist.query.order_by(Artist.name).all()

    return render_template('admin/music.html',
        tracks=tracks.items,
        pagination=tracks,
        artists=artists
    )


@admin_bp.route('/music/add', methods=['GET', 'POST'])
def admin_add_track():
    if request.method == 'GET':
        artists = Artist.query.order_by(Artist.name).all()
        return render_template('admin/add_track.html', artists=artists)
    """Ajoute une piste depuis l'admin."""
    artist_name = request.form.get('artist_name', '').strip()
    artist = Artist.query.filter_by(name=artist_name).first()
    if not artist:
        artist = Artist(name=artist_name)
        db.session.add(artist)
        db.session.flush()

    track = Track(
        title=request.form.get('title'),
        artist_id=artist.id,
        duration=int(request.form.get('duration', 0)),
        access_type=request.form.get('access_type', 'free'),
        is_trending=request.form.get('is_trending') == 'on',
    )

    if 'cover' in request.files and request.files['cover'].filename:
        track.cover = save_file(request.files['cover'], 'covers', 'image', (400, 400))

    if 'audio' in request.files and request.files['audio'].filename:
        track.audio_file = save_file(request.files['audio'], 'media', 'audio')

    db.session.add(track)
    db.session.commit()

    flash(f'Piste "{track.title}" ajoutée !', 'success')
    return redirect(url_for('admin.admin_music'))


@admin_bp.route('/users')
def admin_users():
    """Gestion des utilisateurs."""
    page = request.args.get('page', 1, type=int)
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

    pagination = query.order_by(User.created_at.desc()).paginate(
        page=page, per_page=20, error_out=False
    )

    return render_template('admin/users.html',
        users=pagination.items,
        pagination=pagination,
        search=search,
        plan_filter=plan_filter
    )


@admin_bp.route('/users/<int:user_id>/toggle-active', methods=['POST'])
def toggle_user_active(user_id):
    """Active/désactive un utilisateur."""
    user = User.query.get_or_404(user_id)
    if user.is_admin:
        return jsonify({'status': 'error', 'message': 'Cannot disable admin'}), 400
    user.is_active = not user.is_active
    db.session.commit()
    return jsonify({'status': 'success', 'is_active': user.is_active})


@admin_bp.route('/users/<int:user_id>/change-plan', methods=['POST'])
def change_user_plan(user_id):
    """Change le plan d'un utilisateur."""
    user = User.query.get_or_404(user_id)
    data = request.get_json()
    new_plan = data.get('plan', 'free')
    if new_plan in ('free', 'premium', 'family'):
        user.plan = new_plan
        if new_plan != 'free':
            user.subscription_ends_at = datetime.utcnow() + timedelta(days=30)
        db.session.commit()
    return jsonify({'status': 'success', 'plan': user.plan})




@admin_bp.route('/stats')
@login_required
def admin_stats():
    """Page statistiques admin."""
    if not current_user.is_admin:
        abort(403)

    # Top films par vues
    top_movies = Movie.query.filter_by(
        is_published=True
    ).order_by(Movie.views_count.desc()).limit(10).all()

    # Top pistes par écoutes
    top_tracks = Track.query.filter_by(
        is_published=True
    ).order_by(Track.play_count.desc()).limit(10).all()

    # Stats globales
    total_users = User.query.count()
    premium_users = User.query.filter(User.plan != 'free').count()
    basic_users = User.query.filter_by(plan='basic').count()
    family_users = User.query.filter_by(plan='family').count()
    total_views = db.session.query(db.func.sum(Movie.views_count)).scalar() or 0
    total_plays = db.session.query(db.func.sum(Track.play_count)).scalar() or 0

    # Nouveaux utilisateurs ce mois
    from datetime import datetime, timedelta
    month_ago = datetime.utcnow() - timedelta(days=30)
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

    return render_template(
        'admin/stats.html',
        stats=stats,
        top_movies=top_movies,
        top_tracks=top_tracks,
    )


@admin_bp.route('/settings')
@login_required
def admin_settings():
    """Page paramètres admin."""
    if not current_user.is_admin:
        abort(403)

    stats = {
        'users': User.query.count(),
        'movies': Movie.query.count(),
        'tracks': Track.query.count(),
        'reviews': 0,  # Review.query.count() si le modèle existe
    }

    return render_template('admin/settings.html', stats=stats)
