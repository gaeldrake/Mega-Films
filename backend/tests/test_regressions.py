"""Tests de régression sur les points faibles corrigés.

Chaque test couvre un bug confirmé de l'audit :
- crash get_jwt_identity() en session (watchlist, avis, playlist, profil)
- /api/users/count manquant (dashboard admin)
- abort non importé dans l'admin
- stream audio premium non protégé
- logout qui ne révoquait pas le JWT
- secrets par défaut en production
- XSS stockée (avis, chat)
- paiement démo activable par défaut
"""

import os

import pytest

from app import create_app
from conftest import make_user, make_movie, make_track


def register(client, email='user@test.com', username='testuser', password='Test1234!'):
    return client.post('/auth/api/register', json={
        'username': username, 'email': email, 'password': password,
    })


def login(client, email, password='Test1234!'):
    return client.post('/auth/api/login', json={'email': email, 'password': password})


# ---------------------------------------------------------------- pages publiques

def test_backend_is_api_only(client):
    """Backend séparé : plus de pages HTML, les anciennes URLs répondent 404 JSON."""
    for url in ('/', '/movies', '/music', '/pricing', '/auth/login'):
        r = client.get(url)
        assert r.status_code == 404, url
        assert r.get_json()['status'] == 'error'


# ---------------------------------------------------------------- bug principal : session vs JWT

def test_register_opens_session_and_me_works(client):
    """Après inscription, la session navigateur doit fonctionner partout."""
    r = register(client)
    assert r.status_code == 201
    # /me accepte la session (avant : 401 'Token invalide')
    r = client.get('/auth/api/me')
    assert r.status_code == 200
    assert r.get_json()['user']['email'] == 'user@test.com'
    # profil idem (avant : @jwt_required pur → échec depuis le navigateur)
    r = client.get('/api/users/profile')
    assert r.status_code == 200
    assert r.get_json()['data']['username'] == 'testuser'


def test_watchlist_review_progress_with_session_cookie(client, app):
    """Scénario exact du crash RuntimeError get_jwt_identity (HTTP 500)."""
    with app.app_context():
        movie = make_movie()
        movie_id = movie.id

    assert register(client).status_code == 201

    r = client.post(f'/api/movies/{movie_id}/watchlist')
    assert r.status_code == 201
    assert r.get_json()['in_watchlist'] is True

    r = client.post(f'/api/movies/{movie_id}/reviews', json={
        'rating': 8, 'comment': 'Super <script>alert(1)</script> film !',
    })
    assert r.status_code == 201

    # Le commentaire est sanitisé côté serveur (bleach) : plus de HTML stocké
    r = client.get(f'/api/movies/{movie_id}/reviews')
    assert r.status_code == 200
    comments = [rev['comment'] for rev in r.get_json()['data']]
    assert comments and '<script>' not in comments[0]

    r = client.post(f'/api/movies/{movie_id}/progress', json={'progress': 42})
    assert r.status_code == 200


def test_playlists_with_session_cookie(client):
    assert register(client).status_code == 201
    r = client.post('/api/music/playlists', json={'name': 'Ma playlist'})
    assert r.status_code == 201
    r = client.get('/api/music/playlists')
    assert r.status_code == 200
    assert len(r.get_json()['data']) == 1


def test_jwt_header_still_works(client):
    """L'auth Bearer (API/mobile) reste fonctionnelle."""
    assert register(client).status_code == 201
    token = login(client, 'user@test.com').get_json()['access_token']
    # Nouveau client sans cookies : seul le header compte
    other = client.application.test_client()
    r = other.get('/api/users/profile', headers={'Authorization': f'Bearer {token}'})
    assert r.status_code == 200


def test_protected_endpoints_reject_anonymous(client, app):
    with app.app_context():
        movie_id = make_movie().id
    assert client.post(f'/api/movies/{movie_id}/watchlist').status_code == 401
    assert client.get('/api/users/profile').status_code == 401
    assert client.get('/api/users/count').status_code == 401
    assert client.get('/auth/api/me').status_code == 401


# ---------------------------------------------------------------- /api/users/count

def test_users_count_admin_only(client, app):
    with app.app_context():
        make_user('adminuser', 'admin@test.com', is_admin=True, plan='family')
        make_user('normaluser', 'normal@test.com', plan='premium')

    assert login(client, 'normal@test.com').status_code == 200
    assert client.get('/api/users/count').status_code == 403

    assert login(client, 'admin@test.com').status_code == 200
    r = client.get('/api/users/count')
    assert r.status_code == 200
    data = r.get_json()
    assert data['count'] == 2
    assert data['premium_count'] == 2


# ---------------------------------------------------------------- admin

def test_admin_actions_guard_json_not_500(client, app):
    """Le blueprint admin (actions JSON) refuse anon/non-admin en JSON, jamais 500.

    Les anciennes pages /admin/* ont été retirées (backend API uniquement) :
    la garde before_request répond 401/403 en JSON.
    """
    with app.app_context():
        make_user('normaluser', 'normal@test.com')
        make_user('adminuser', 'admin@test.com', is_admin=True, plan='family')
        movie_id = make_movie('Film Garde', is_published=True).id
        app.config['WTF_CSRF_ENABLED'] = False

    # Anonyme → 401 JSON
    r = client.post(f'/admin/movies/{movie_id}/toggle-featured')
    assert r.status_code == 401

    # Non-admin connecté → 403 JSON
    assert login(client, 'normal@test.com').status_code == 200
    r = client.post(f'/admin/movies/{movie_id}/toggle-featured')
    assert r.status_code == 403

    # Admin → 200, le featured bascule
    assert login(client, 'admin@test.com').status_code == 200
    r = client.post(f'/admin/movies/{movie_id}/toggle-featured')
    assert r.status_code == 200
    assert r.get_json()['status'] == 'success'


def test_admin_required_accepts_jwt(client, app):
    """admin_required ne vérifiait que la session : le JWT seul doit passer."""
    with app.app_context():
        make_user('adminuser', 'admin@test.com', is_admin=True, plan='family')
        make_user('normaluser', 'normal@test.com')

    # Non-admin (session) → 403
    assert login(client, 'normal@test.com').status_code == 200
    r = client.post('/api/movies/', data={'title': 'X', 'year': '2024'})
    assert r.status_code == 403

    # Admin via JWT header uniquement (client neuf, sans cookie de session)
    token = login(client, 'admin@test.com').get_json()['access_token']
    fresh = client.application.test_client()
    r = fresh.post(
        '/api/movies/',
        data={'title': 'Film Admin JWT', 'year': '2024'},
        headers={'Authorization': f'Bearer {token}'},
        content_type='multipart/form-data',
    )
    assert r.status_code == 201


# ---------------------------------------------------------------- logout / blacklist

def test_logout_revokes_jwt(client):
    assert register(client).status_code == 201
    token = login(client, 'user@test.com').get_json()['access_token']
    headers = {'Authorization': f'Bearer {token}'}

    assert client.get('/auth/api/me', headers=headers).status_code == 200

    r = client.post('/auth/api/logout', headers=headers)
    assert r.status_code == 200

    # Le même token ne doit plus être accepté (blacklist)
    fresh = client.application.test_client()
    assert fresh.get('/auth/api/me', headers=headers).status_code == 401


# ---------------------------------------------------------------- streaming premium

def test_stream_audio_premium_is_protected(client, app):
    media_dir = os.path.join(app.static_folder, 'uploads', 'media')
    os.makedirs(media_dir, exist_ok=True)
    media_path = os.path.join(media_dir, 'test-stream.mp3')
    with open(media_path, 'wb') as f:
        f.write(b'\x00' * 2048)
    try:
        with app.app_context():
            free_id = make_track('Gratuit', audio_file='uploads/media/test-stream.mp3').id
            premium_id = make_track('Premium', access_type='premium',
                                    audio_file='uploads/media/test-stream.mp3').id

        # Anonyme : gratuit OK, premium refusé (avant : premium accessible à tous)
        assert client.get(f'/api/stream/audio/{free_id}').status_code == 200
        assert client.get(f'/api/stream/audio/{premium_id}').status_code == 403

        # Utilisateur gratuit connecté : toujours refusé
        assert register(client).status_code == 201
        assert client.get(f'/api/stream/audio/{premium_id}').status_code == 403
    finally:
        if os.path.exists(media_path):
            os.remove(media_path)


# ---------------------------------------------------------------- chat

def test_chat_sanitizes_html_and_links(client):
    assert register(client).status_code == 201
    r = client.post('/api/chat/send/movie_1', json={
        'message': '<script>alert(1)</script> Bonjour https://spam.example',
    })
    assert r.status_code == 201
    text = r.get_json()['message']['text']
    assert '<script>' not in text
    assert 'spam.example' not in text


# ---------------------------------------------------------------- config production

def test_production_requires_secrets(monkeypatch):
    import config as config_module

    monkeypatch.setattr(config_module.ProductionConfig, 'SECRET_KEY', None)
    monkeypatch.setattr(config_module.ProductionConfig, 'JWT_SECRET_KEY', None)
    monkeypatch.setattr(config_module.ProductionConfig, 'ADMIN_PASSWORD', None)
    with pytest.raises(RuntimeError, match='Configuration production'):
        create_app('production')


def test_demo_payment_disabled_by_default(client, app):
    """Sans ALLOW_DEMO_PAYMENTS, aucun abonnement gratuit ne doit être activé."""
    assert register(client).status_code == 201

    app.config['ALLOW_DEMO_PAYMENTS'] = False
    r = client.post('/api/subscriptions/create-checkout', json={'plan': 'premium'})
    assert r.status_code == 400  # pas de Stripe configuré, pas de simulation

    r = client.get('/api/subscriptions/status')
    assert r.get_json()['data']['plan'] == 'free'

    app.config['ALLOW_DEMO_PAYMENTS'] = True
    r = client.post('/api/subscriptions/create-checkout', json={'plan': 'premium'})
    assert r.status_code == 200
    r = client.get('/api/subscriptions/status')
    assert r.get_json()['data']['plan'] == 'premium'
