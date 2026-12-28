"""Routes principales (pages rendues côté serveur)."""

from flask import Blueprint, render_template, request, redirect, url_for
from flask_login import current_user, login_required
from ..models import Movie, Track, Artist, Genre, Watchlist, Review
from ..extensions import db

main_bp = Blueprint('main', __name__)


@main_bp.route('/')
def index():
    """Page d'accueil."""
    trending_movies = Movie.query.filter_by(
        is_published=True, is_trending=True
    ).order_by(Movie.views_count.desc()).limit(12).all()

    featured_movies = Movie.query.filter_by(
        is_published=True, is_featured=True
    ).limit(6).all()

    trending_tracks = Track.query.filter_by(
        is_published=True, is_trending=True
    ).order_by(Track.play_count.desc()).limit(10).all()

    stats = {
        'movies': Movie.query.filter_by(is_published=True).count(),
        'tracks': Track.query.filter_by(is_published=True).count(),
        'artists': Artist.query.count(),
    }

    return render_template('index.html',
        trending_movies=trending_movies,
        featured_movies=featured_movies,
        trending_tracks=trending_tracks,
        stats=stats
    )


@main_bp.route('/movies')
def movies_page():
    """Page catalogue films & séries."""
    page = request.args.get('page', 1, type=int)
    genre = request.args.get('genre', '')
    access = request.args.get('access', '')
    sort = request.args.get('sort', 'newest')
    content_type = request.args.get('type', '')

    query = Movie.query.filter_by(is_published=True)

    if genre:
        query = query.filter(Movie.genres.any(Genre.slug == genre))
    if access:
        query = query.filter_by(access_type=access)
    if content_type:
        query = query.filter_by(content_type=content_type)

    sort_map = {
        'newest': Movie.created_at.desc(),
        'oldest': Movie.created_at.asc(),
        'rating': Movie.rating.desc(),
        'views': Movie.views_count.desc(),
        'title': Movie.title.asc(),
    }
    query = query.order_by(sort_map.get(sort, Movie.created_at.desc()))

    pagination = query.paginate(page=page, per_page=20, error_out=False)
    genres = Genre.query.order_by(Genre.name).all()

    return render_template('movies.html',
        movies=pagination.items,
        pagination=pagination,
        genres=genres,
        current_genre=genre,
        current_access=access,
        current_sort=sort,
        current_type=content_type
    )


@main_bp.route('/movie/<slug>')
def movie_detail(slug):

    movie = Movie.query.filter_by(
        slug=slug,
        is_published=True
    ).first_or_404()

    # Incrémenter les vues
    movie.views_count += 1
    db.session.commit()

    # Films similaires
    genre_ids = [g.id for g in movie.genres]

    similar = Movie.query.filter(
        Movie.id != movie.id,
        Movie.is_published == True,
        Movie.genres.any(Genre.id.in_(genre_ids))
    ).order_by(Movie.rating.desc()).limit(8).all()

    # Avis
    reviews = movie.reviews.filter_by(
        is_approved=True
    ).order_by(
        Review.created_at.desc()
    ).limit(20).all()

    # Watchlist
    in_watchlist = False
    if current_user.is_authenticated:
        in_watchlist = Watchlist.query.filter_by(
            user_id=current_user.id,
            movie_id=movie.id
        ).first() is not None

    return render_template(
        'player.html',
        movie=movie,
        similar_movies=similar,
        reviews=reviews,
        in_watchlist=in_watchlist
    )


@main_bp.route('/music')
def music_page():
    """Page musique."""
    page = request.args.get('page', 1, type=int)
    tab = request.args.get('tab', 'all')

    query = Track.query.filter_by(is_published=True)

    if tab == 'free':
        query = query.filter_by(access_type='free')
    elif tab == 'premium':
        query = query.filter_by(access_type='premium')
    elif tab == 'trending':
        query = query.filter_by(is_trending=True)

    query = query.order_by(Track.play_count.desc())
    pagination = query.paginate(page=page, per_page=24, error_out=False)

    top_artists = Artist.query.order_by(Artist.monthly_listeners.desc()).limit(10).all()

    return render_template('music.html',
        tracks=pagination.items,
        pagination=pagination,
        top_artists=top_artists,
        current_tab=tab
    )


@main_bp.route('/pricing')
def pricing_page():
    """Page tarifs."""
    return render_template('pricing.html')


@main_bp.route('/profile')
@login_required
def profile_page():
    """Page profil utilisateur."""
    from ..models import Watchlist, WatchHistory, Payment
    watchlist = Watchlist.query.filter_by(user_id=current_user.id).all()
    history = WatchHistory.query.filter_by(
        user_id=current_user.id
    ).order_by(WatchHistory.watched_at.desc()).limit(20).all()
    payments = Payment.query.filter_by(
        user_id=current_user.id
    ).order_by(Payment.created_at.desc()).limit(10).all()

    return render_template('profile.html',
        watchlist=watchlist,
        history=history,
        payments=payments
    )
