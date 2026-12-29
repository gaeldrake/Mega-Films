"""API de recommandations personnalisées — Flask-Login (session cookie)."""

from flask import Blueprint, request, jsonify
from flask_login import current_user, login_required
from ..models import Movie, Track, WatchHistory, Genre
from ..extensions import db

recommendations_api = Blueprint('recommendations_api', __name__)


def _current_user_id():
    return current_user.id if current_user.is_authenticated else None


@recommendations_api.route('/movies', methods=['GET'])
def recommend_movies():
    limit = request.args.get('limit', 12, type=int)
    movie_id = request.args.get('movie_id', None, type=int)
    user_id = _current_user_id()

    if user_id:
        movies = _personalized_movie_recommendations(user_id, limit, exclude_id=movie_id)
    elif movie_id:
        movies = _similar_movies(movie_id, limit)
    else:
        movies = _trending_movies(limit)

    return jsonify({
        'status': 'success',
        'algorithm': 'personalized' if user_id else ('similar' if movie_id else 'trending'),
        'data': [m.to_dict() for m in movies],
    }), 200


@recommendations_api.route('/tracks', methods=['GET'])
def recommend_tracks():
    limit = request.args.get('limit', 10, type=int)
    user_id = _current_user_id()

    if user_id:
        tracks = _personalized_track_recommendations(user_id, limit)
    else:
        tracks = Track.query.filter_by(
            is_published=True, is_trending=True
        ).order_by(Track.play_count.desc()).limit(limit).all()

    return jsonify({'status': 'success', 'data': [t.to_dict() for t in tracks]}), 200


@recommendations_api.route('/for-you', methods=['GET'])
@login_required
def for_you():
    user_id = current_user.id
    limit = request.args.get('limit', 8, type=int)

    movies = _personalized_movie_recommendations(user_id, limit // 2)
    tracks = _personalized_track_recommendations(user_id, limit // 2)
    reasons = _generate_reasons()

    return jsonify({
        'status': 'success',
        'data': {
            'movies': [m.to_dict() for m in movies],
            'tracks': [t.to_dict() for t in tracks],
            'reasons': reasons,
        },
    }), 200


@recommendations_api.route('/trending', methods=['GET'])
def global_trending():
    movies = Movie.query.filter_by(is_published=True, is_trending=True).order_by(Movie.views_count.desc()).limit(6).all()
    tracks = Track.query.filter_by(is_published=True, is_trending=True).order_by(Track.play_count.desc()).limit(6).all()
    return jsonify({'status': 'success', 'data': {'movies': [m.to_dict() for m in movies], 'tracks': [t.to_dict() for t in tracks]}}), 200


@recommendations_api.route('/new-releases', methods=['GET'])
def new_releases():
    limit = request.args.get('limit', 12, type=int)
    movies = Movie.query.filter_by(is_published=True).order_by(Movie.created_at.desc()).limit(limit).all()
    tracks = Track.query.filter_by(is_published=True).order_by(Track.created_at.desc()).limit(limit).all()
    return jsonify({'status': 'success', 'data': {'movies': [m.to_dict() for m in movies], 'tracks': [t.to_dict() for t in tracks]}}), 200


# ===== ALGORITHMES =====

def _personalized_movie_recommendations(user_id, limit, exclude_id=None):
    watched = db.session.query(WatchHistory.movie_id).filter(
        WatchHistory.user_id == user_id,
        WatchHistory.movie_id.isnot(None),
        WatchHistory.progress > 30,
    ).all()

    watched_ids = [r[0] for r in watched]
    if exclude_id:
        watched_ids.append(exclude_id)

    if watched_ids:
        genre_ids = set()
        for m in Movie.query.filter(Movie.id.in_(watched_ids)).all():
            for g in m.genres:
                genre_ids.add(g.id)

        if genre_ids:
            q = Movie.query.filter(
                Movie.is_published == True,
                Movie.id.notin_(watched_ids),
                Movie.genres.any(Genre.id.in_(genre_ids)),
            ).order_by(Movie.rating.desc())
            results = q.limit(limit).all()
            if len(results) >= limit:
                return results

    return _trending_movies(limit, exclude_ids=watched_ids)


def _personalized_track_recommendations(user_id, limit):
    listened = db.session.query(WatchHistory.track_id).filter(
        WatchHistory.user_id == user_id,
        WatchHistory.track_id.isnot(None),
    ).all()
    listened_ids = [r[0] for r in listened if r[0]]

    if listened_ids:
        artist_ids = {t.artist_id for t in Track.query.filter(Track.id.in_(listened_ids)).all() if t.artist_id}
        if artist_ids:
            results = Track.query.filter(
                Track.is_published == True,
                Track.id.notin_(listened_ids),
                Track.artist_id.in_(artist_ids),
            ).order_by(Track.play_count.desc()).limit(limit).all()
            if len(results) >= limit:
                return results

    return Track.query.filter_by(is_published=True, is_trending=True).order_by(Track.play_count.desc()).limit(limit).all()


def _similar_movies(movie_id, limit):
    movie = db.session.get(Movie, movie_id)
    if not movie:
        return _trending_movies(limit)
    genre_ids = [g.id for g in movie.genres]
    return Movie.query.filter(
        Movie.id != movie_id,
        Movie.is_published == True,
        Movie.genres.any(Genre.id.in_(genre_ids)) if genre_ids else True,
    ).order_by(Movie.rating.desc()).limit(limit).all()


def _trending_movies(limit, exclude_ids=None):
    q = Movie.query.filter_by(is_published=True, is_trending=True)
    if exclude_ids:
        q = q.filter(Movie.id.notin_(exclude_ids))
    return q.order_by(Movie.views_count.desc()).limit(limit).all()


def _generate_reasons():
    return [
        {'icon': 'fa-history', 'text': 'Basé sur vos visionnages récents'},
        {'icon': 'fa-star', 'text': 'Les mieux notés dans vos genres favoris'},
        {'icon': 'fa-fire', 'text': 'Tendances cette semaine'},
        {'icon': 'fa-crown', 'text': 'Exclusivités Premium recommandées'},
    ]
