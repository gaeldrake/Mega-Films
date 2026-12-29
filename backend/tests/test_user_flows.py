"""Flux utilisateur bout en bout via le client de test (base en mémoire).

Couvre : profil + avatar, changement de mot de passe, réinitialisation
par e-mail (jeton), notifications, statut d'abonnement, et la
protection des médias premium (stream authentifié + accès direct
aux fichiers bloqué).
"""

import io
import os

import pytest
from PIL import Image

from app.extensions import db
from app.models import Movie, User
from tests.conftest import make_movie, make_track, make_user


def login(client, email, password='Test1234!'):
    return client.post('/auth/api/login', json={'email': email, 'password': password})


def register(client, username='flowuser', email='flow@test.com', password='Test1234!'):
    return client.post('/auth/api/register', json={
        'username': username, 'email': email, 'password': password,
    })


# ---------------------------------------------------------------- profil

def test_profile_update_username_and_bio(client, app):
    assert register(client).status_code == 201
    r = client.put('/api/users/profile', json={'username': 'flowuser2', 'bio': 'Fan de cinéma'})
    assert r.status_code == 200, r.get_json()
    r = client.get('/api/users/profile')
    assert r.get_json()['data']['username'] == 'flowuser2'
    assert r.get_json()['data']['bio'] == 'Fan de cinéma'


def test_profile_update_rejects_short_username(client, app):
    assert register(client).status_code == 201
    r = client.put('/api/users/profile', json={'username': 'ab'})
    assert r.status_code == 400


def test_avatar_upload_changes_avatar(client, app):
    assert register(client).status_code == 201
    buffer = io.BytesIO()
    Image.new('RGB', (8, 8), color='red').save(buffer, format='PNG')
    buffer.seek(0)
    r = client.put(
        '/api/users/profile',
        data={'avatar': (buffer, 'avatar.png')},
        content_type='multipart/form-data',
    )
    assert r.status_code == 200, r.get_json()
    with app.app_context():
        user = User.query.filter_by(email='flow@test.com').first()
        avatar = user.avatar
        assert avatar and avatar.startswith('uploads/')
        path = os.path.join(app.config['UPLOAD_FOLDER'], avatar.replace('uploads/', '', 1)) \
            if avatar.startswith('uploads/') else None
        # Le fichier a bien été écrit côté backend (nettoyage ensuite).
        candidates = [
            os.path.join(os.getcwd(), 'static', avatar),
            os.path.join(app.static_folder, avatar),
        ]
        written = next((c for c in candidates if os.path.exists(c)), None)
        assert written is not None
        os.remove(written)


# ---------------------------------------------------------------- mot de passe

def test_change_password_wrong_then_correct(client, app):
    assert register(client).status_code == 201
    r = client.post('/api/users/change-password', json={
        'current_password': 'mauvais', 'new_password': 'Nouveau123!',
    })
    assert r.status_code == 400

    r = client.post('/api/users/change-password', json={
        'current_password': 'Test1234!', 'new_password': 'Nouveau123!',
    })
    assert r.status_code == 200, r.get_json()

    client.post('/auth/api/logout')
    assert login(client, 'flow@test.com', 'Test1234!').status_code == 401
    assert login(client, 'flow@test.com', 'Nouveau123!').status_code == 200


def test_forgot_and_reset_password_flow(client, app):
    with app.app_context():
        make_user('resetuser', 'reset@test.com')
        db.session.commit()

    r = client.post('/auth/api/forgot-password', json={'email': 'reset@test.com'})
    assert r.status_code == 200

    with app.app_context():
        token = User.query.filter_by(email='reset@test.com').first().reset_token
    assert token

    r = client.post('/auth/api/reset-password', json={'token': token, 'password': 'Réinitialisé1!'})
    assert r.status_code == 200, r.get_json()

    # Jeton à usage unique
    r = client.post('/auth/api/reset-password', json={'token': token, 'password': 'Autre123!'})
    assert r.status_code == 400

    assert login(client, 'reset@test.com', 'Réinitialisé1!').status_code == 200


# ---------------------------------------------------------------- notifications

def test_notifications_list_mark_read_and_anonymous(client, app):
    assert register(client).status_code == 201

    r = client.get('/api/notifications/')
    assert r.status_code == 200
    data = r.get_json()
    assert isinstance(data['data'], list)
    assert isinstance(data['unread_count'], int)

    r = client.post('/api/notifications/mark-read', json={})
    assert r.status_code == 200

    client.post('/auth/api/logout')
    assert client.get('/api/notifications/').status_code == 401


# ---------------------------------------------------------------- abonnement

def test_subscription_status_anonymous_free_premium(client, app):
    assert client.get('/api/subscriptions/status').status_code == 401

    with app.app_context():
        make_user('premiumuser', 'premium@test.com', plan='premium')
        db.session.commit()

    assert login(client, 'premium@test.com').status_code == 200
    r = client.get('/api/subscriptions/status')
    assert r.status_code == 200
    assert r.get_json()['data']['plan'] == 'premium'
    assert r.get_json()['data']['is_premium'] is True

    assert register(client, 'freeuser2', 'free2@test.com').status_code == 201
    r = client.get('/api/subscriptions/status')
    assert r.get_json()['data']['plan'] == 'free'
    assert r.get_json()['data']['is_premium'] is False


# ---------------------------------------------------------------- médias premium

@pytest.fixture()
def premium_media(app):
    """Crée un fichier média dans static/uploads/media/ + film premium lié."""
    media_dir = os.path.join(app.static_folder, 'uploads', 'media')
    os.makedirs(media_dir, exist_ok=True)
    path = os.path.join(media_dir, 'pytest-premium.mp4')
    with open(path, 'wb') as f:
        f.write(b'\x00\x00\x00\x18ftypmp42' + b'\x00' * 64)
    with app.app_context():
        movie = make_movie('Film Premium Test', access_type='premium',
                           video_file='uploads/media/pytest-premium.mp4')
        movie_id = movie.id
        make_user('premiumuser', 'premium@test.com', plan='premium')
        db.session.commit()
        yield movie_id
    if os.path.exists(path):
        os.remove(path)


def test_premium_video_stream_requires_premium(client, app, premium_media):
    assert client.get(f'/api/stream/video/{premium_media}').status_code == 403

    assert register(client, 'freeuser', 'free@test.com').status_code == 201
    assert client.get(f'/api/stream/video/{premium_media}').status_code == 403

    assert login(client, 'premium@test.com').status_code == 200
    r = client.get(f'/api/stream/video/{premium_media}')
    assert r.status_code == 200, r.status_code


def test_premium_audio_stream_requires_premium(client, app, premium_media):
    with app.app_context():
        track = make_track('Piste Premium Test', access_type='premium',
                           audio_file='uploads/media/pytest-premium.mp4')
        db.session.commit()
        track_id = track.id

    assert client.get(f'/api/stream/audio/{track_id}').status_code == 403

    assert login(client, 'premium@test.com').status_code == 200
    r = client.get(f'/api/stream/audio/{track_id}')
    assert r.status_code == 200, r.status_code


def test_direct_media_file_url_is_blocked(client, app, premium_media):
    # L'URL directe du fichier ne doit jamais servir le média,
    # même pour un utilisateur premium connecté.
    r = client.get('/static/uploads/media/pytest-premium.mp4')
    assert r.status_code == 404

    assert login(client, 'premium@test.com').status_code == 200
    r = client.get('/static/uploads/media/pytest-premium.mp4')
    assert r.status_code == 404
