"""API REST pour les films et séries."""

from flask import Blueprint, request, jsonify
from ..models import Movie, Genre, Review, User, Watchlist, WatchHistory, Episode
from ..extensions import db
from ..middleware.decorators import session_or_jwt_required, admin_required, get_auth_user_id, get_auth_user
from ..profile_utils import filter_movies_for_profile, get_active_profile, is_kid_blocked
from ..utils.helpers import paginate_query, save_file, sanitize_text, get_object_or_404
from ..utils.dates import utcnow

movies_api = Blueprint('movies_api', __name__)

KID_BLOCKED_MESSAGE = "Ce contenu n'est pas accessible avec un profil enfant."


def _active_profile():
    """Profil actif de l'utilisateur courant (None pour un visiteur)."""
    user = get_auth_user()
    return get_active_profile(user) if user else None


@movies_api.route('/', methods=['GET'])
def get_movies():
    """Récupère la liste des films avec filtres et pagination."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    genre = request.args.get('genre', '')
    access = request.args.get('access', '')
    content_type = request.args.get('type', '')
    sort = request.args.get('sort', 'newest')
    year = request.args.get('year', 0, type=int)
    quality = request.args.get('quality', '')
    featured = request.args.get('featured', '', type=str)
    trending = request.args.get('trending', '', type=str)
    search = request.args.get('search', '')

    query = Movie.query.filter_by(is_published=True)

    # Filtres
    if search:
        query = query.filter(Movie.title.ilike(f'%{search}%'))
    if genre:
        query = query.filter(Movie.genres.any(Genre.slug == genre))
    if access:
        query = query.filter_by(access_type=access)
    if content_type:
        query = query.filter_by(content_type=content_type)
    if year:
        query = query.filter_by(year=year)
    if quality:
        query = query.filter_by(quality=quality)
    if featured == 'true':
        query = query.filter_by(is_featured=True)
    if trending == 'true':
        query = query.filter_by(is_trending=True)

    # Tri
    sort_map = {
        'newest': Movie.created_at.desc(),
        'oldest': Movie.created_at.asc(),
        'rating': Movie.rating.desc(),
        'views': Movie.views_count.desc(),
        'title_asc': Movie.title.asc(),
        'title_desc': Movie.title.desc(),
        'year_desc': Movie.year.desc(),
        'year_asc': Movie.year.asc(),
    }
    query = query.order_by(sort_map.get(sort, Movie.created_at.desc()))

    # Filtrage enfant côté serveur, avant pagination (totaux cohérents).
    profile = _active_profile()
    if profile is not None and profile.is_kid:
        allowed = filter_movies_for_profile(query.all(), profile)
        total = len(allowed)
        pages = (total + per_page - 1) // per_page if per_page else 1
        result = {
            'items': allowed[(page - 1) * per_page: page * per_page],
            'total': total,
            'pages': pages,
            'current_page': page,
            'per_page': per_page,
            'has_next': page < pages,
            'has_prev': page > 1,
        }
    else:
        # Pagination
        result = paginate_query(query, page, per_page)

    return jsonify({
        'status': 'success',
        'data': [m.to_dict() for m in result['items']],
        'pagination': {
            'total': result['total'],
            'pages': result['pages'],
            'current_page': result['current_page'],
            'per_page': result['per_page'],
            'has_next': result['has_next'],
            'has_prev': result['has_prev'],
        }
    }), 200


@movies_api.route('/trending', methods=['GET'])
def get_trending():
    """Récupère les films tendances."""
    limit = request.args.get('limit', 12, type=int)
    profile = _active_profile()
    query = Movie.query.filter_by(
        is_published=True, is_trending=True
    ).order_by(Movie.views_count.desc())
    if profile is not None and profile.is_kid:
        movies = filter_movies_for_profile(query.all(), profile)[:limit]
    else:
        movies = query.limit(limit).all()

    return jsonify({
        'status': 'success',
        'data': [m.to_dict() for m in movies]
    }), 200


@movies_api.route('/featured', methods=['GET'])
def get_featured():
    """Récupère les films mis en avant."""
    profile = _active_profile()
    query = Movie.query.filter_by(is_published=True, is_featured=True)
    if profile is not None and profile.is_kid:
        movies = filter_movies_for_profile(query.all(), profile)[:6]
    else:
        movies = query.limit(6).all()

    return jsonify({
        'status': 'success',
        'data': [m.to_dict() for m in movies]
    }), 200


def _similar_movies(movie, limit=8, profile=None):
    """Films similaires — même requête que ``main.movie_detail`` (page player)."""
    genre_ids = [g.id for g in movie.genres]

    fetch_limit = limit * 3 if (profile is not None and profile.is_kid) else limit
    similar = Movie.query.filter(
        Movie.id != movie.id,
        Movie.is_published == True,
        Movie.genres.any(Genre.id.in_(genre_ids))
    ).order_by(Movie.rating.desc()).limit(fetch_limit).all()
    return filter_movies_for_profile(similar, profile)[:limit]


def _movie_episodes(movie):
    """Épisodes d'une série — même requête que le détail existant."""
    if movie.content_type == 'series':
        return [e.to_dict() for e in movie.episodes.order_by(
            Episode.season, Episode.episode_number
        ).all()]
    return []


def _may_access_media(movie):
    """True si l'utilisateur courant peut lire les fichiers du titre.

    Les médias payants ne doivent exposer aucun chemin public aux
    visiteurs non abonnés : le détail masque alors `video_file`.
    """
    if movie.access_type != 'premium':
        return True
    user_id = get_auth_user_id()
    user = db.session.get(User, user_id) if user_id else None
    return bool(user and user.is_premium)


@movies_api.route('/by-slug/<slug>', methods=['GET'])
def get_movie_by_slug(slug):
    """Détail d'un film par slug — équivalent JSON de la page ``/movie/<slug>``.

    Même filtre que la page (publié uniquement), même incrément de vues
    que ``main.movie_detail``/``get_movie``, et mêmes données que le
    template player : détail, épisodes, films similaires et statut
    watchlist de l'utilisateur courant (``False`` pour un visiteur).
    """
    movie = Movie.query.filter_by(slug=slug, is_published=True).first_or_404()

    # Filtrage enfant côté serveur : classification d'âge du profil actif.
    profile = _active_profile()
    if is_kid_blocked(profile, movie):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    # Incrémenter les vues (comme la page et le détail par id)
    movie.views_count += 1
    db.session.commit()

    data = movie.to_dict(detail=True)
    # Champ utilisé par le template player pour choisir lecteur/démo,
    # absent de to_dict(detail=True) : ajouté en lecture seule ici.
    data['video_file'] = movie.video_file
    data['episodes'] = _movie_episodes(movie)
    data['similar_movies'] = [m.to_dict() for m in _similar_movies(movie, profile=profile)]

    data['in_watchlist'] = (
        Watchlist.query.filter_by(profile_id=profile.id, movie_id=movie.id).first() is not None
        if profile is not None else False
    )

    if not _may_access_media(movie):
        data['video_file'] = None
        for episode in data['episodes']:
            episode['video_file'] = None

    # Reprise de lecture de l'utilisateur courant (secondes + épisode).
    data['resume_position_seconds'] = 0
    data['resume_episode_id'] = None
    if profile is not None:
        history = WatchHistory.query.filter_by(profile_id=profile.id, movie_id=movie.id).first()
        if history and history.position_seconds:
            data['resume_position_seconds'] = float(history.position_seconds)
            data['resume_episode_id'] = history.episode_id

    return jsonify({'status': 'success', 'data': data}), 200


@movies_api.route('/<int:movie_id>', methods=['GET'])
def get_movie(movie_id):
    """Récupère les détails d'un film."""
    movie = get_object_or_404(Movie, movie_id)

    if is_kid_blocked(_active_profile(), movie):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    # Incrémenter les vues
    movie.views_count += 1
    db.session.commit()

    data = movie.to_dict(detail=True)
    data['episodes'] = _movie_episodes(movie)
    if not _may_access_media(movie):
        for episode in data['episodes']:
            episode['video_file'] = None

    return jsonify({'status': 'success', 'data': data}), 200


@movies_api.route('/<int:movie_id>/similar', methods=['GET'])
def get_similar_movies(movie_id):
    """Films similaires à un film — même requête que la page player."""
    movie = get_object_or_404(Movie, movie_id)
    limit = request.args.get('limit', 8, type=int)
    profile = _active_profile()

    if is_kid_blocked(profile, movie):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    similar = _similar_movies(movie, limit=limit, profile=profile)

    return jsonify({
        'status': 'success',
        'data': [m.to_dict() for m in similar]
    }), 200


@movies_api.route('/<int:movie_id>/reviews', methods=['GET'])
def get_movie_reviews(movie_id):
    """Récupère les avis d'un film."""
    movie = get_object_or_404(Movie, movie_id)
    page = request.args.get('page', 1, type=int)

    reviews = movie.reviews.filter_by(is_approved=True).order_by(
        Review.created_at.desc()
    )
    result = paginate_query(reviews, page, 10)

    return jsonify({
        'status': 'success',
        'data': [r.to_dict() for r in result['items']],
        'pagination': {
            'total': result['total'],
            'pages': result['pages'],
            'current_page': result['current_page'],
        }
    }), 200


@movies_api.route('/<int:movie_id>/reviews', methods=['POST'])
@session_or_jwt_required
def add_review(movie_id):
    """Ajoute un avis sur un film."""
    user_id = get_auth_user_id()
    movie = get_object_or_404(Movie, movie_id)
    data = request.get_json(silent=True) or {}

    rating = data.get('rating')
    comment = sanitize_text(data.get('comment', ''), max_length=2000)

    if not rating or not (1 <= float(rating) <= 10):
        return jsonify({'status': 'error', 'message': 'Note entre 1 et 10 requise'}), 400

    # Vérifier si l'utilisateur a déjà laissé un avis
    existing = Review.query.filter_by(user_id=user_id, movie_id=movie_id).first()
    if existing:
        existing.rating = float(rating)
        existing.comment = comment
    else:
        review = Review(
            user_id=user_id,
            movie_id=movie_id,
            rating=float(rating),
            comment=comment
        )
        db.session.add(review)

    # Recalculer la note du film
    all_reviews = Review.query.filter_by(movie_id=movie_id).all()
    movie.rating = sum(r.rating for r in all_reviews) / len(all_reviews)
    movie.votes_count = len(all_reviews)

    db.session.commit()

    return jsonify({
        'status': 'success',
        'message': 'Avis enregistré !'
    }), 201


@movies_api.route('/<int:movie_id>/watchlist', methods=['POST'])
@session_or_jwt_required
def toggle_watchlist(movie_id):
    """Ajoute ou retire un film de la watchlist du profil actif."""
    user_id = get_auth_user_id()
    movie = get_object_or_404(Movie, movie_id)
    profile = get_active_profile(get_auth_user())

    if is_kid_blocked(profile, movie):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    existing = Watchlist.query.filter_by(profile_id=profile.id, movie_id=movie_id).first()

    if existing:
        db.session.delete(existing)
        db.session.commit()
        return jsonify({'status': 'success', 'message': 'Retiré de la liste', 'in_watchlist': False}), 200

    watchlist_item = Watchlist(user_id=user_id, profile_id=profile.id, movie_id=movie_id)
    db.session.add(watchlist_item)
    db.session.commit()

    return jsonify({'status': 'success', 'message': 'Ajouté à la liste', 'in_watchlist': True}), 201


@movies_api.route('/<int:movie_id>/progress', methods=['POST'])
@session_or_jwt_required
def update_progress(movie_id):
    """Met à jour la progression du profil actif (pourcentage + secondes)."""
    user_id = get_auth_user_id()
    movie = get_object_or_404(Movie, movie_id)
    profile = get_active_profile(get_auth_user())

    if is_kid_blocked(profile, movie):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    data = request.get_json(silent=True) or {}
    progress = data.get('progress', 0)

    position_seconds = data.get('position_seconds')
    if position_seconds is not None:
        try:
            position_seconds = max(0.0, float(position_seconds))
        except (TypeError, ValueError):
            position_seconds = None

    episode_id = data.get('episode_id')
    valid_episode_id = None
    if episode_id:
        episode = Episode.query.filter_by(id=episode_id, series_id=movie_id).first()
        if episode is not None:
            valid_episode_id = episode.id

    history = WatchHistory.query.filter_by(
        profile_id=profile.id, movie_id=movie_id
    ).first()

    if history:
        history.progress = progress
        history.watched_at = utcnow()
        if position_seconds is not None:
            history.position_seconds = position_seconds
        if valid_episode_id is not None:
            history.episode_id = valid_episode_id
    else:
        history = WatchHistory(
            user_id=user_id,
            profile_id=profile.id,
            movie_id=movie_id,
            progress=progress,
            position_seconds=position_seconds or 0,
            episode_id=valid_episode_id,
        )
        db.session.add(history)

    db.session.commit()
    return jsonify({'status': 'success'}), 200


@movies_api.route('/genres', methods=['GET'])
def get_genres():
    """Récupère tous les genres."""
    genres = Genre.query.order_by(Genre.name).all()
    return jsonify({
        'status': 'success',
        'data': [g.to_dict() for g in genres]
    }), 200


# ===== ADMIN CRUD =====

@movies_api.route('/', methods=['POST'])
@admin_required
def create_movie():
    """Crée un nouveau film (Admin)."""
    data = request.form.to_dict()

    movie = Movie(
        title=data.get('title'),
        description=data.get('description', ''),
        year=int(data.get('year', 2024)),
        duration=int(data.get('duration', 0)),
        director=data.get('director', ''),
        quality=data.get('quality', 'HD'),
        access_type=data.get('access_type', 'free'),
        content_type=data.get('content_type', 'movie'),
        language=data.get('language', 'fr'),
        age_rating=data.get('age_rating', 'PG'),
    )

    # Upload poster
    if 'poster' in request.files:
        poster_path = save_file(request.files['poster'], 'posters', 'image', (400, 600))
        movie.poster = poster_path

    # Upload backdrop
    if 'backdrop' in request.files:
        backdrop_path = save_file(request.files['backdrop'], 'posters', 'image', (1920, 1080))
        movie.backdrop = backdrop_path

    # Visibilité : mêmes noms que le formulaire de la page admin.
    # Appliqués seulement si le champ est présent (les clients API qui
    # ne les envoient pas conservent les valeurs par défaut du modèle).
    if 'is_published' in request.form:
        movie.is_published = request.form.get('is_published') in ('on', 'true', '1')
    if 'is_featured' in request.form:
        movie.is_featured = request.form.get('is_featured') in ('on', 'true', '1')
    if 'is_trending' in request.form:
        movie.is_trending = request.form.get('is_trending') in ('on', 'true', '1')

    # Genres
    genre_ids = request.form.getlist('genres')
    for gid in genre_ids:
        genre = db.session.get(Genre, int(gid))
        if genre:
            movie.genres.append(genre)

    db.session.add(movie)
    db.session.commit()

    return jsonify({
        'status': 'success',
        'message': 'Film créé avec succès',
        'data': movie.to_dict(detail=True)
    }), 201


@movies_api.route('/<int:movie_id>', methods=['PUT'])
@admin_required
def update_movie(movie_id):
    """Met à jour un film (Admin)."""
    movie = get_object_or_404(Movie, movie_id)
    data = request.form.to_dict() if request.form else request.get_json()

    updatable = [
        'title', 'description', 'year', 'duration', 'director',
        'quality', 'access_type', 'content_type', 'language',
        'age_rating', 'trailer_url', 'is_published', 'is_featured', 'is_trending'
    ]

    for field in updatable:
        if field in data:
            value = data[field]
            if field in ('year', 'duration'):
                value = int(value)
            elif field in ('is_published', 'is_featured', 'is_trending'):
                value = value in ('true', 'True', True, '1')
            setattr(movie, field, value)

    if request.files and 'poster' in request.files:
        movie.poster = save_file(request.files['poster'], 'posters', 'image', (400, 600))

    db.session.commit()

    return jsonify({
        'status': 'success',
        'message': 'Film mis à jour',
        'data': movie.to_dict(detail=True)
    }), 200


@movies_api.route('/<int:movie_id>', methods=['DELETE'])
@admin_required
def delete_movie(movie_id):
    """Supprime un film (Admin)."""
    movie = get_object_or_404(Movie, movie_id)
    db.session.delete(movie)
    db.session.commit()

    return jsonify({'status': 'success', 'message': 'Film supprimé'}), 200
