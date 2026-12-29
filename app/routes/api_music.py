"""API REST pour la musique."""

from flask import Blueprint, request, jsonify
from ..models import Track, Artist, Album, MusicGenre
from ..extensions import db
from ..middleware.decorators import session_or_jwt_required, premium_required, admin_required, get_auth_user_id
from ..utils.helpers import paginate_query, save_file, get_object_or_404

music_api = Blueprint('music_api', __name__)


@music_api.route('/tracks', methods=['GET'])
def get_tracks():
    """Récupère les pistes avec filtres."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 24, type=int)
    access = request.args.get('access', '')
    genre = request.args.get('genre', '')
    artist_id = request.args.get('artist_id', 0, type=int)
    trending = request.args.get('trending', '')
    sort = request.args.get('sort', 'popular')

    query = Track.query.filter_by(is_published=True)

    if access:
        query = query.filter_by(access_type=access)
    if genre:
        query = query.filter(Track.genres.any(MusicGenre.slug == genre))
    if artist_id:
        query = query.filter_by(artist_id=artist_id)
    if trending == 'true':
        query = query.filter_by(is_trending=True)

    sort_map = {
        'popular': Track.play_count.desc(),
        'newest': Track.created_at.desc(),
        'title': Track.title.asc(),
    }
    query = query.order_by(sort_map.get(sort, Track.play_count.desc()))

    result = paginate_query(query, page, per_page)

    return jsonify({
        'status': 'success',
        'data': [t.to_dict() for t in result['items']],
        'pagination': {
            'total': result['total'],
            'pages': result['pages'],
            'current_page': result['current_page'],
            'has_next': result['has_next'],
        }
    }), 200


@music_api.route('/tracks/trending', methods=['GET'])
def get_trending_tracks():
    """Récupère les pistes tendances."""
    limit = request.args.get('limit', 10, type=int)
    tracks = Track.query.filter_by(
        is_published=True, is_trending=True
    ).order_by(Track.play_count.desc()).limit(limit).all()

    return jsonify({
        'status': 'success',
        'data': [t.to_dict() for t in tracks]
    }), 200


@music_api.route('/tracks/<int:track_id>', methods=['GET'])
def get_track(track_id):
    """Récupère les détails d'une piste."""
    track = get_object_or_404(Track, track_id)
    return jsonify({
        'status': 'success',
        'data': track.to_dict(detail=True)
    }), 200


@music_api.route('/tracks/<int:track_id>/play', methods=['POST'])
def play_track(track_id):
    """Enregistre une écoute."""
    track = get_object_or_404(Track, track_id)
    track.play_count += 1

    if track.artist:
        track.artist.monthly_listeners += 1

    db.session.commit()

    return jsonify({'status': 'success', 'play_count': track.play_count}), 200


@music_api.route('/tracks/<int:track_id>/download', methods=['GET'])
@premium_required
def download_track(track_id):
    """Télécharge une piste (Premium)."""
    track = get_object_or_404(Track, track_id)

    if not track.audio_file:
        return jsonify({'status': 'error', 'message': 'Fichier non disponible'}), 404

    track.download_count += 1
    db.session.commit()

    return jsonify({
        'status': 'success',
        'download_url': f'/api/stream/audio/{track_id}',
        'filename': f"{track.artist.name} - {track.title}.mp3"
    }), 200


@music_api.route('/artists', methods=['GET'])
def get_artists():
    """Récupère la liste des artistes."""
    page = request.args.get('page', 1, type=int)
    query = Artist.query.order_by(Artist.monthly_listeners.desc())
    result = paginate_query(query, page, 20)

    return jsonify({
        'status': 'success',
        'data': [a.to_dict() for a in result['items']],
    }), 200


@music_api.route('/artists/<int:artist_id>', methods=['GET'])
def get_artist(artist_id):
    """Récupère les détails d'un artiste et ses pistes."""
    artist = get_object_or_404(Artist, artist_id)
    tracks = Track.query.filter_by(
        artist_id=artist_id, is_published=True
    ).order_by(Track.play_count.desc()).all()

    albums = Album.query.filter_by(artist_id=artist_id).all()

    return jsonify({
        'status': 'success',
        'data': {
            'artist': artist.to_dict(),
            'tracks': [t.to_dict() for t in tracks],
            'albums': [a.to_dict() for a in albums],
        }
    }), 200


# ===== PLAYLISTS =====

@music_api.route('/playlists', methods=['GET'])
@session_or_jwt_required
def get_playlists():
    """Récupère les playlists de l'utilisateur."""
    from ..models import Playlist
    user_id = get_auth_user_id()
    playlists = Playlist.query.filter_by(user_id=user_id).all()
    return jsonify({
        'status': 'success',
        'data': [p.to_dict() for p in playlists]
    }), 200


@music_api.route('/playlists', methods=['POST'])
@session_or_jwt_required
def create_playlist():
    """Crée une nouvelle playlist."""
    from ..models import Playlist
    user_id = get_auth_user_id()
    data = request.get_json(silent=True) or {}

    playlist = Playlist(
        user_id=user_id,
        name=data.get('name', 'Ma Playlist'),
        description=data.get('description', ''),
        is_public=data.get('is_public', False)
    )
    db.session.add(playlist)
    db.session.commit()

    return jsonify({
        'status': 'success',
        'data': playlist.to_dict()
    }), 201


@music_api.route('/playlists/<int:playlist_id>/tracks', methods=['POST'])
@session_or_jwt_required
def add_to_playlist(playlist_id):
    """Ajoute une piste à une playlist."""
    from ..models import Playlist
    user_id = get_auth_user_id()
    playlist = Playlist.query.filter_by(id=playlist_id, user_id=user_id).first_or_404()

    data = request.get_json(silent=True) or {}
    track_id = data.get('track_id')
    track = get_object_or_404(Track, track_id)

    if track not in playlist.tracks:
        playlist.tracks.append(track)
        db.session.commit()

    return jsonify({'status': 'success', 'message': 'Piste ajoutée'}), 200


# ===== ADMIN =====

@music_api.route('/tracks', methods=['POST'])
@admin_required
def create_track():
    """Crée une nouvelle piste (Admin)."""
    data = request.form.to_dict()

    # Créer/récupérer l'artiste
    artist_name = data.get('artist_name', '')
    artist = Artist.query.filter_by(name=artist_name).first()
    if not artist:
        artist = Artist(name=artist_name)
        db.session.add(artist)
        db.session.flush()

    track = Track(
        title=data.get('title'),
        artist_id=artist.id,
        duration=int(data.get('duration', 0)),
        access_type=data.get('access_type', 'free'),
        is_explicit=data.get('is_explicit', 'false') == 'true',
    )

    # Tendance : même nom que le formulaire de la page admin, appliqué
    # seulement si le champ est présent (compatibilité clients API).
    if 'is_trending' in request.form:
        track.is_trending = request.form.get('is_trending') in ('on', 'true', '1')

    if 'cover' in request.files:
        track.cover = save_file(request.files['cover'], 'covers', 'image', (400, 400))

    if 'audio' in request.files:
        track.audio_file = save_file(request.files['audio'], 'media', 'audio')

    db.session.add(track)
    db.session.commit()

    return jsonify({
        'status': 'success',
        'data': track.to_dict()
    }), 201


@music_api.route('/tracks/<int:track_id>', methods=['DELETE'])
@admin_required
def delete_track(track_id):
    """Supprime une piste (Admin).

    Équivalent JSON du formulaire de suppression de la page admin
    musique (qui pointait vers une route inexistante) : même
    suppression de la ligne en base que ``admin_delete_movie``.
    """
    track = get_object_or_404(Track, track_id)
    db.session.delete(track)
    db.session.commit()

    return jsonify({'status': 'success', 'message': 'Piste supprimée'}), 200
