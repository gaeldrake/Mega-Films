"""API de streaming média."""

import os
import re
from flask import Blueprint, request, Response, send_file, jsonify, current_app
from ..models import Episode, Movie, Track
from ..middleware.decorators import get_auth_user
from ..profile_utils import get_active_profile, is_kid_blocked
from ..utils.helpers import get_object_or_404

streaming_api = Blueprint('streaming_api', __name__)

KID_BLOCKED_MESSAGE = "Ce contenu n'est pas accessible avec un profil enfant."


def _kid_blocked(movie):
    """True si le profil actif est un profil enfant et que le titre est trop âgé."""
    user = get_auth_user()
    if user is None:
        return False
    return is_kid_blocked(get_active_profile(user), movie)


@streaming_api.route('/video/<int:movie_id>', methods=['GET'])
def stream_video(movie_id):
    """Stream un fichier vidéo avec support des range requests."""
    movie = get_object_or_404(Movie, movie_id)

    if not movie.is_published:
        return jsonify({'status': 'error', 'message': 'Contenu non disponible'}), 404

    # Vérifier l'accès premium
    if movie.access_type == 'premium':
        user = get_auth_user()
        if not user or not user.is_premium:
            return jsonify({'status': 'error', 'message': 'Contenu Premium'}), 403

    if _kid_blocked(movie):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    if not movie.video_file:
        return jsonify({'status': 'error', 'message': 'Vidéo non disponible'}), 404

    file_path = _safe_static_path(movie.video_file)
    if not file_path:
        return jsonify({'status': 'error', 'message': 'Fichier non trouvé'}), 404

    return _stream_file(file_path, 'video/mp4')


@streaming_api.route('/episode/<int:episode_id>', methods=['GET'])
def stream_episode(episode_id):
    """Stream un épisode de série (mêmes contrôles que le film parent)."""
    episode = get_object_or_404(Episode, episode_id)
    series = episode.series

    if not series or not series.is_published:
        return jsonify({'status': 'error', 'message': 'Contenu non disponible'}), 404

    if series.access_type == 'premium':
        user = get_auth_user()
        if not user or not user.is_premium:
            return jsonify({'status': 'error', 'message': 'Contenu Premium'}), 403

    if _kid_blocked(series):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    if not episode.video_file:
        return jsonify({'status': 'error', 'message': 'Vidéo non disponible'}), 404

    file_path = _safe_static_path(episode.video_file)
    if not file_path:
        return jsonify({'status': 'error', 'message': 'Fichier non trouvé'}), 404

    return _stream_file(file_path, 'video/mp4')


@streaming_api.route('/subtitle/<int:movie_id>/<lang>', methods=['GET'])
def stream_subtitle(movie_id, lang):
    """Fichier de sous-titres WebVTT d'un titre, s'il existe sur le serveur.

    Convention : ``static/subtitles/<movie_id>/<langue>.vtt``. La langue
    doit figurer dans les sous-titres déclarés du titre.
    """
    movie = get_object_or_404(Movie, movie_id)

    if not movie.is_published:
        return jsonify({'status': 'error', 'message': 'Contenu non disponible'}), 404

    if movie.access_type == 'premium':
        user = get_auth_user()
        if not user or not user.is_premium:
            return jsonify({'status': 'error', 'message': 'Contenu Premium'}), 403

    if _kid_blocked(movie):
        return jsonify({'status': 'error', 'message': KID_BLOCKED_MESSAGE}), 403

    declared = [code.strip().lower() for code in (movie.subtitles or '').split(',') if code.strip()]
    if lang.lower() not in declared:
        return jsonify({'status': 'error', 'message': 'Sous-titre non disponible'}), 404

    file_path = _safe_static_path(f'subtitles/{movie_id}/{lang.lower()}.vtt')
    if not file_path:
        return jsonify({'status': 'error', 'message': 'Sous-titre non disponible'}), 404

    return send_file(file_path, mimetype='text/vtt')


@streaming_api.route('/audio/<int:track_id>', methods=['GET'])
def stream_audio(track_id):
    """Stream un fichier audio."""
    track = get_object_or_404(Track, track_id)

    if not track.is_published:
        return jsonify({'status': 'error', 'message': 'Contenu non disponible'}), 404

    # Même contrôle premium que la vidéo (contournement impossible)
    if track.access_type == 'premium':
        user = get_auth_user()
        if not user or not user.is_premium:
            return jsonify({'status': 'error', 'message': 'Contenu Premium'}), 403

    if not track.audio_file:
        return jsonify({'status': 'error', 'message': 'Audio non disponible'}), 404

    file_path = _safe_static_path(track.audio_file)
    if not file_path:
        return jsonify({'status': 'error', 'message': 'Fichier non trouvé'}), 404

    # Incrémenter le compteur
    track.play_count += 1
    from ..extensions import db
    db.session.commit()

    return _stream_file(file_path, 'audio/mpeg')




def _safe_static_path(relative_path):
    """Résout un chemin média en restant strictement dans static/ (anti-traversal)."""
    if not relative_path:
        return None
    static_root = os.path.realpath(current_app.static_folder)
    full_path = os.path.realpath(os.path.join(static_root, relative_path))
    if os.path.commonpath([static_root, full_path]) != static_root:
        return None
    return full_path if os.path.exists(full_path) else None


def _stream_file(file_path, content_type):
    """Gère le streaming avec range requests (HTTP 206)."""
    file_size = os.path.getsize(file_path)
    range_header = request.headers.get('Range')

    if range_header:
        # Parser le header Range
        match = re.search(r'bytes=(\d+)-(\d*)', range_header)
        if match:
            start = int(match.group(1))
            end = int(match.group(2)) if match.group(2) else file_size - 1

            if start >= file_size:
                return Response(status=416)

            end = min(end, file_size - 1)
            length = end - start + 1

            def generate():
                with open(file_path, 'rb') as f:
                    f.seek(start)
                    remaining = length
                    chunk_size = 8192
                    while remaining > 0:
                        chunk = f.read(min(chunk_size, remaining))
                        if not chunk:
                            break
                        remaining -= len(chunk)
                        yield chunk

            response = Response(
                generate(),
                status=206,
                content_type=content_type,
            )
            response.headers['Content-Range'] = f'bytes {start}-{end}/{file_size}'
            response.headers['Content-Length'] = length
            response.headers['Accept-Ranges'] = 'bytes'
            response.headers['Cache-Control'] = 'no-cache'
            return response

    # Pas de Range request — envoyer le fichier complet
    return send_file(
        file_path,
        mimetype=content_type,
        conditional=True
    )
