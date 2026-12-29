"""API des notifications en temps réel — Flask-Login (session cookie)."""

from flask import Blueprint, jsonify, Response, stream_with_context
from ..middleware.decorators import get_auth_user_id, session_or_jwt_required
import json
import queue
import threading

notifications_api = Blueprint('notifications_api', __name__)

_sse_queues = {}
_sse_lock = threading.Lock()


def push_notification(user_id, notification_data):
    """Envoie une notification SSE à un utilisateur connecté."""
    with _sse_lock:
        for q in _sse_queues.get(user_id, []):
            try:
                q.put_nowait(notification_data)
            except queue.Full:
                pass


@notifications_api.route('/stream')
@session_or_jwt_required
def notification_stream():
    user_id = get_auth_user_id()
    user_queue = queue.Queue(maxsize=50)

    with _sse_lock:
        _sse_queues.setdefault(user_id, []).append(user_queue)

    def generate():
        yield f"data: {json.dumps({'type': 'connected'})}\n\n"
        try:
            while True:
                try:
                    data = user_queue.get(timeout=25)
                    yield f"data: {json.dumps(data)}\n\n"
                except queue.Empty:
                    yield 'data: {"type":"ping"}\n\n'
        finally:
            with _sse_lock:
                lst = _sse_queues.get(user_id, [])
                if user_queue in lst:
                    lst.remove(user_queue)

    return Response(
        stream_with_context(generate()),
        mimetype='text/event-stream',
        headers={'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no'},
    )


@notifications_api.route('/', methods=['GET'])
@session_or_jwt_required
def get_notifications():
    notifications = _get_user_notifications(get_auth_user_id())
    unread_count = sum(1 for n in notifications if not n.get('is_read'))
    return jsonify({'status': 'success', 'data': notifications, 'unread_count': unread_count}), 200


@notifications_api.route('/mark-read', methods=['POST'])
@session_or_jwt_required
def mark_notifications_read():
    return jsonify({'status': 'success', 'message': 'Notifications marquées comme lues'}), 200


@notifications_api.route('/<int:notif_id>/read', methods=['POST'])
@session_or_jwt_required
def mark_one_read(notif_id):
    return jsonify({'status': 'success'}), 200


def _get_user_notifications(user_id):
    return [
        {'id': 1, 'type': 'movie', 'icon': 'fa-film',
         'title': 'Nouveau film disponible',
         'message': "Gladiator III vient d'être ajouté au catalogue !",
         'link': '/movies', 'is_read': False, 'time_ago': 'Il y a 5 min'},
        {'id': 2, 'type': 'music', 'icon': 'fa-music',
         'title': 'Nouvelle piste tendance',
         'message': 'The Weeknd — Nouvelle sortie exclusive Premium',
         'link': '/music', 'is_read': False, 'time_ago': 'Il y a 1h'},
        {'id': 3, 'type': 'premium', 'icon': 'fa-crown',
         'title': 'Offre spéciale',
         'message': '50% de réduction sur Premium ce week-end !',
         'link': '/pricing', 'is_read': True, 'time_ago': 'Il y a 2h'},
        {'id': 4, 'type': 'system', 'icon': 'fa-shield-alt',
         'title': 'Sécurité',
         'message': 'Nouvelle connexion détectée sur votre compte.',
         'link': '/profile', 'is_read': True, 'time_ago': 'Hier'},
    ]
