"""API de recherche globale."""

from flask import Blueprint, request, jsonify
from ..models import Movie, Track, Artist, Genre
from ..extensions import limiter

search_api = Blueprint('search_api', __name__)


@search_api.route('/', methods=['GET'])
@limiter.limit("30 per minute")
def global_search():
    """Recherche globale dans les films, musiques et artistes."""
    query = request.args.get('q', '').strip()
    category = request.args.get('category', 'all')
    limit = request.args.get('limit', 10, type=int)

    if not query or len(query) < 2:
        return jsonify({'status': 'error', 'message': 'Requête trop courte'}), 400

    search_term = f"%{query}%"
    results = {}

    if category in ('all', 'movies'):
        movies = Movie.query.filter(
            Movie.is_published == True,
            (Movie.title.ilike(search_term)) |
            (Movie.description.ilike(search_term)) |
            (Movie.director.ilike(search_term))
        ).order_by(Movie.views_count.desc()).limit(limit).all()
        results['movies'] = [m.to_dict() for m in movies]

    if category in ('all', 'music'):
        tracks = Track.query.filter(
            Track.is_published == True,
            Track.title.ilike(search_term)
        ).order_by(Track.play_count.desc()).limit(limit).all()
        results['tracks'] = [t.to_dict() for t in tracks]

    if category in ('all', 'artists'):
        artists = Artist.query.filter(
            Artist.name.ilike(search_term)
        ).order_by(Artist.monthly_listeners.desc()).limit(limit).all()
        results['artists'] = [a.to_dict() for a in artists]

    total = sum(len(v) for v in results.values())

    return jsonify({
        'status': 'success',
        'query': query,
        'total_results': total,
        'data': results
    }), 200


@search_api.route('/suggestions', methods=['GET'])
@limiter.limit("60 per minute")
def search_suggestions():
    """Suggestions de recherche en temps réel."""
    query = request.args.get('q', '').strip()

    if len(query) < 2:
        return jsonify({'status': 'success', 'data': []}), 200

    search_term = f"%{query}%"

    movies = Movie.query.filter(
        Movie.is_published == True,
        Movie.title.ilike(search_term)
    ).limit(5).all()

    tracks = Track.query.filter(
        Track.is_published == True,
        Track.title.ilike(search_term)
    ).limit(5).all()

    suggestions = []
    for m in movies:
        suggestions.append({
            'type': 'movie',
            'title': m.title,
            'subtitle': f"{m.year} • {m.content_type}",
            'image': m.poster,
            'url': f'/movie/{m.slug}'
        })
    for t in tracks:
        suggestions.append({
            'type': 'track',
            'title': t.title,
            'subtitle': t.artist.name if t.artist else '',
            'image': t.cover,
            'url': f'/music?track={t.id}'
        })

    return jsonify({'status': 'success', 'data': suggestions}), 200
