"""API Chat / Commentaires Live."""

from flask import Blueprint, request, jsonify, Response, stream_with_context
from ..middleware.decorators import get_auth_user, session_or_jwt_required
import re
from ..utils.dates import now_utc
from ..utils.helpers import sanitize_text
import json
import queue
import threading

chat_api = Blueprint('chat_api', __name__)

# Rooms SSE par contenu (movie_id ou "global")
_chat_rooms = {}
_chat_lock = threading.Lock()

# Historique des messages (en mémoire, remplacer par DB)
_chat_history = {}
MAX_HISTORY = 50


def get_room(room_id):
    with _chat_lock:
        if room_id not in _chat_rooms:
            _chat_rooms[room_id] = []
        return _chat_rooms[room_id]


def broadcast_to_room(room_id, message):
    """Diffuse un message à tous les abonnés d'une room."""
    with _chat_lock:
        if room_id in _chat_rooms:
            dead = []
            for q in _chat_rooms[room_id]:
                try:
                    q.put_nowait(message)
                except queue.Full:
                    dead.append(q)
            for q in dead:
                _chat_rooms[room_id].remove(q)


def add_to_history(room_id, message):
    """Ajoute un message à l'historique."""
    if room_id not in _chat_history:
        _chat_history[room_id] = []
    _chat_history[room_id].append(message)
    if len(_chat_history[room_id]) > MAX_HISTORY:
        _chat_history[room_id] = _chat_history[room_id][-MAX_HISTORY:]


@chat_api.route('/stream/<room_id>')
def chat_stream(room_id):
    """SSE endpoint pour le chat en temps réel."""
    room_id = room_id[:64]
    user_queue = queue.Queue(maxsize=100)

    with _chat_lock:
        if room_id not in _chat_rooms:
            _chat_rooms[room_id] = []
        _chat_rooms[room_id].append(user_queue)

    def generate():
        # Envoyer l'historique récent
        history = _chat_history.get(room_id, [])[-20:]
        if history:
            yield f"data: {json.dumps({'type': 'history', 'messages': history})}\n\n"

        # Envoyer le nombre de viewers
        viewers = len(_chat_rooms.get(room_id, []))
        yield f"data: {json.dumps({'type': 'viewers', 'count': viewers})}\n\n"

        try:
            while True:
                try:
                    data = user_queue.get(timeout=30)
                    yield f"data: {json.dumps(data)}\n\n"
                except queue.Empty:
                    yield "data: {\"type\": \"ping\"}\n\n"
        finally:
            with _chat_lock:
                if room_id in _chat_rooms:
                    try:
                        _chat_rooms[room_id].remove(user_queue)
                    except ValueError:
                        pass

    return Response(
        stream_with_context(generate()),
        mimetype='text/event-stream',
        headers={
            'Cache-Control': 'no-cache',
            'X-Accel-Buffering': 'no',
        }
    )


@chat_api.route('/send/<room_id>', methods=['POST'])
@session_or_jwt_required
def send_message(room_id):
    """Envoie un message dans une room."""
    user = get_auth_user()

    data = request.get_json(silent=True) or {}
    text = data.get('message', '').strip()

    if not text:
        return jsonify({'status': 'error', 'message': 'Message vide'}), 400

    if len(text) > 300:
        return jsonify({'status': 'error', 'message': 'Message trop long (max 300 chars)'}), 400

    # Filtrage basique
    text = _filter_message(text)

    _now = now_utc()
    message = {
        'type': 'message',
        'id': int(_now.timestamp() * 1000),
        'user': {
            'id': user.id,
            'username': user.username,
            'avatar': user.avatar,
            'plan': user.plan,
            'is_premium': user.is_premium,
        },
        'text': text,
        'timestamp': _now.isoformat(),
        'time_str': _now.strftime('%H:%M'),
    }

    add_to_history(room_id, message)
    broadcast_to_room(room_id, message)

    return jsonify({'status': 'success', 'message': message}), 201


@chat_api.route('/history/<room_id>', methods=['GET'])
def get_history(room_id):
    """Récupère l'historique d'une room."""
    limit = request.args.get('limit', 30, type=int)
    history = _chat_history.get(room_id, [])[-limit:]

    return jsonify({
        'status': 'success',
        'data': history,
        'viewers': len(_chat_rooms.get(room_id, []))
    }), 200


@chat_api.route('/viewers/<room_id>', methods=['GET'])
def get_viewers(room_id):
    """Nombre de viewers en direct."""
    count = len(_chat_rooms.get(room_id, []))
    return jsonify({'status': 'success', 'count': count}), 200


def _filter_message(text):
    """Nettoie un message : supprime tout HTML (XSS) et les URLs."""
    # bleach retire les balises ; les URLs sont ensuite neutralisées.
    text = sanitize_text(text, max_length=300)
    text = re.sub(r'https?://\S+', '[lien supprimé]', text)
    text = re.sub(r'www\.\S+', '[lien supprimé]', text)
    return text
