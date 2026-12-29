"""Tests cross-domaines frontend/backend (app.* ↔ api.*).

Vérifie : CORS limité à l'origine du frontend avec credentials,
préflight autorisant l'en-tête CSRF, cookies SameSite=Lax, et CSRF
toujours exigé sur les écritures authentifiées par cookie.
"""

import pytest

from app.extensions import db
from tests.conftest import make_user  # noqa: F401  (import explicite du helper)

FRONTEND = 'http://localhost:5173'


@pytest.fixture()
def auth_client(client, app):
    user = make_user('crossuser', 'cross@example.com')
    db.session.commit()
    with client.session_transaction() as sess:
        sess['_user_id'] = str(user.id)
        sess['_fresh'] = True
    return client


def test_cors_allows_frontend_origin_with_credentials(client):
    resp = client.get('/api/csrf', headers={'Origin': FRONTEND})
    assert resp.status_code == 200
    assert resp.headers.get('Access-Control-Allow-Origin') == FRONTEND
    assert resp.headers.get('Access-Control-Allow-Credentials') == 'true'


def test_cors_rejects_unknown_origin(client):
    resp = client.get('/api/csrf', headers={'Origin': 'https://evil.example.com'})
    assert 'Access-Control-Allow-Origin' not in resp.headers


def test_cors_preflight_allows_csrf_header(client):
    resp = client.open(
        '/api/movies/1/progress',
        method='OPTIONS',
        headers={
            'Origin': FRONTEND,
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type,x-csrftoken',
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get('Access-Control-Allow-Origin') == FRONTEND
    assert 'x-csrftoken' in resp.headers.get('Access-Control-Allow-Headers', '').lower()


def test_cookie_samesite_lax_on_login(client, app):
    user = make_user('cookieuser', 'cookie@example.com')
    db.session.commit()
    resp = client.post(
        '/auth/api/login',
        json={'email': 'cookie@example.com', 'password': 'Test1234!'},
        headers={'Origin': FRONTEND},
    )
    assert resp.status_code == 200
    set_cookie = '; '.join(resp.headers.getlist('Set-Cookie'))
    assert 'SameSite=Lax' in set_cookie


def test_csrf_required_for_cookie_write_cross_origin(auth_client, app):
    app.config['WTF_CSRF_ENABLED'] = True  # conftest désactive le hook par défaut
    # Écriture avec cookie de session, sans jeton CSRF ni Referer frontend :
    # refusée par le jeton (le Referer cross-domaines ne bloque rien d'autre).
    resp = auth_client.post(
        '/api/movies/1/progress',
        json={'progress': 10},
        headers={'Origin': FRONTEND, 'Referer': FRONTEND + '/movie/x'},
    )
    assert resp.status_code == 400
    assert 'CSRF' in resp.get_json()['message']
