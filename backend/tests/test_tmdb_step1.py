"""Intégrations externes — phase 1 : TMDB.

Client TMDB (cache, quota, timeout, pannes gracieuses) et routes admin
(status/search/preview/import) avec import sans écrasement des
modifications locales. Aucun appel réseau réel : fausse session HTTP
pour le client, faux client injecté (``TMDB_CLIENT``) pour les routes.
"""

import copy
from datetime import date

import pytest
import requests

from app.extensions import db
from app.integrations.base import (
    IntegrationError,
    IntegrationNotConfigured,
    IntegrationUnavailable,
)
from app.integrations.tmdb import ATTRIBUTION_TEXT, TmdbClient
from app.models import Movie
from tests.conftest import make_movie, make_user
from tests.test_user_flows import login, register


# --------------------------------------------------------------- fausses API

class FakeResponse:
    def __init__(self, status_code=200, payload=None, headers=None, json_raises=False):
        self.status_code = status_code
        self._payload = payload or {}
        self.headers = headers or {}
        self._json_raises = json_raises

    def json(self):
        if self._json_raises:
            raise ValueError('not json')
        return self._payload


class FakeSession:
    def __init__(self, responder):
        self._responder = responder
        self.calls = []

    def get(self, url, params=None, headers=None, timeout=None):
        self.calls.append({
            'url': url,
            'params': dict(params or {}),
            'headers': dict(headers or {}),
            'timeout': timeout,
        })
        return self._responder(url, params or {}, headers or {})


SEARCH_PAYLOAD = {
    'page': 1,
    'total_pages': 1,
    'total_results': 1,
    'results': [{
        'id': 27205,
        'title': 'Inception',
        'original_title': 'Inception',
        'release_date': '2010-07-16',
        'overview': 'Un voleur s\'infiltre dans les rêves.',
        'poster_path': '/abc.jpg',
        'backdrop_path': '/xyz.jpg',
        'vote_average': 8.4,
        'genre_ids': [28],
    }],
}

DETAILS_PAYLOAD = {
    'id': 27205,
    'title': 'Inception',
    'original_title': 'Inception',
    'overview': 'Un voleur s\'infiltre dans les rêves.',
    'release_date': '2010-07-16',
    'runtime': 148,
    'poster_path': '/abc.jpg',
    'backdrop_path': '/xyz.jpg',
    'vote_average': 8.4,
    'vote_count': 37000,
    'original_language': 'en',
    'genres': [
        {'id': 28, 'name': 'Action'},
        {'id': 878, 'name': 'Science-Fiction'},
    ],
    'imdb_id': 'tt1375666',
}

DETAILS_NORMALIZED = {
    'tmdb_id': 27205,
    'media_type': 'movie',
    'content_type': 'movie',
    'title': 'Inception',
    'original_title': 'Inception',
    'description': 'Un voleur s\'infiltre dans les rêves.',
    'year': 2010,
    'release_date': date(2010, 7, 16),
    'duration': 148,
    'poster': 'https://image.tmdb.org/t/p/w500/abc.jpg',
    'backdrop': 'https://image.tmdb.org/t/p/w1280/xyz.jpg',
    'rating': 8.4,
    'votes_count': 37000,
    'language': 'en',
    'genres': ['Action', 'Science-Fiction'],
    'imdb_id': 'tt1375666',
    'number_of_seasons': None,
}


class FakeTmdbClient:
    def __init__(self, details_data=None, search_error=None, details_error=None):
        self.details_data = copy.deepcopy(details_data or DETAILS_NORMALIZED)
        self.search_error = search_error
        self.details_error = details_error
        self.search_calls = []
        self.details_calls = []

    def status(self):
        return {
            'service': 'tmdb',
            'enabled': True,
            'configured': True,
            'attribution': {'text': ATTRIBUTION_TEXT, 'url': 'https://www.themoviedb.org/'},
        }

    def search(self, query, media_type='movie', page=1, year=None):
        self.search_calls.append((query, media_type, page, year))
        if self.search_error:
            raise self.search_error
        return {'page': page, 'total_pages': 1, 'total_results': 1, 'results': []}

    def details(self, tmdb_id, media_type='movie'):
        self.details_calls.append((tmdb_id, media_type))
        if self.details_error:
            raise self.details_error
        return copy.deepcopy(self.details_data)


@pytest.fixture()
def admin_client(client, app):
    make_user('tmdbadmin', 'tmdbadmin@test.com', is_admin=True)
    assert login(client, 'tmdbadmin@test.com').status_code == 200
    return client


# ---------------------------------------------------------------- client TMDB

def test_client_disabled_without_key_no_http():
    session = FakeSession(lambda *a: FakeResponse(200, SEARCH_PAYLOAD))
    client = TmdbClient(session=session)
    assert client.enabled is False
    with pytest.raises(IntegrationNotConfigured) as excinfo:
        client.search('inception')
    assert excinfo.value.code == 'tmdb_not_configured'
    assert session.calls == []


def test_client_status_never_leaks_secret():
    client = TmdbClient(access_token='SECRET-TOKEN-XYZ')
    status = client.status()
    assert status['enabled'] is True
    assert 'SECRET-TOKEN-XYZ' not in str(status)
    assert status['attribution']['text'] == ATTRIBUTION_TEXT


def test_client_search_normalizes_caches_and_uses_bearer():
    session = FakeSession(lambda *a: FakeResponse(200, SEARCH_PAYLOAD))
    client = TmdbClient(access_token='tok', timeout=7, session=session)
    result = client.search('inception')
    item = result['results'][0]
    assert item['tmdb_id'] == 27205
    assert item['title'] == 'Inception'
    assert item['year'] == 2010
    assert item['poster_url'] == 'https://image.tmdb.org/t/p/w500/abc.jpg'
    assert session.calls[0]['headers']['Authorization'] == 'Bearer tok'
    assert session.calls[0]['timeout'] == 7
    client.search('inception')  # servi par le cache
    assert len(session.calls) == 1


def test_client_api_key_param_when_no_token():
    session = FakeSession(lambda *a: FakeResponse(200, SEARCH_PAYLOAD))
    client = TmdbClient(api_key='key123', session=session)
    client.search('inception')
    assert session.calls[0]['params']['api_key'] == 'key123'
    assert 'Authorization' not in session.calls[0]['headers']


def test_client_quota_blocks_without_http():
    session = FakeSession(lambda *a: FakeResponse(200, SEARCH_PAYLOAD))
    client = TmdbClient(api_key='k', max_requests_per_minute=1, session=session)
    client.search('inception')
    with pytest.raises(IntegrationUnavailable) as excinfo:
        client.search('autre chose')
    assert excinfo.value.code == 'quota_exceeded'
    assert excinfo.value.retry_after >= 1
    assert len(session.calls) == 1


@pytest.mark.parametrize('status_code,code', [
    (401, 'tmdb_invalid_credentials'),
    (500, 'tmdb_unavailable'),
])
def test_client_http_errors_are_graceful(status_code, code):
    session = FakeSession(lambda *a: FakeResponse(status_code, {}))
    client = TmdbClient(api_key='k', session=session)
    with pytest.raises(IntegrationUnavailable) as excinfo:
        client.search('inception')
    assert excinfo.value.code == code


def test_client_429_respects_retry_after():
    session = FakeSession(lambda *a: FakeResponse(429, {}, headers={'Retry-After': '30'}))
    client = TmdbClient(api_key='k', session=session)
    with pytest.raises(IntegrationUnavailable) as excinfo:
        client.search('inception')
    assert excinfo.value.code == 'tmdb_rate_limited'
    assert excinfo.value.retry_after == 30


def test_client_network_error_is_graceful():
    def boom(*a):
        raise requests.ConnectionError('down')
    client = TmdbClient(api_key='k', session=FakeSession(boom))
    with pytest.raises(IntegrationUnavailable) as excinfo:
        client.search('inception')
    assert excinfo.value.code == 'tmdb_unavailable'


def test_client_details_tv_mapping():
    payload = {
        'id': 1399,
        'name': 'Game of Thrones',
        'original_name': 'Game of Thrones',
        'overview': 'Neuf familles nobles...',
        'first_air_date': '2011-04-17',
        'episode_run_time': [57],
        'poster_path': '/got.jpg',
        'backdrop_path': '/gotb.jpg',
        'vote_average': 8.4,
        'vote_count': 22000,
        'original_language': 'en',
        'genres': [{'id': 18, 'name': 'Drame'}],
        'number_of_seasons': 8,
        'external_ids': {'imdb_id': 'tt0944947'},
    }
    session = FakeSession(lambda *a: FakeResponse(200, payload))
    client = TmdbClient(api_key='k', session=session)
    details = client.details(1399, media_type='tv')
    assert details['content_type'] == 'series'
    assert details['title'] == 'Game of Thrones'
    assert details['year'] == 2011
    assert details['duration'] == 57
    assert details['imdb_id'] == 'tt0944947'
    assert details['number_of_seasons'] == 8


def test_client_invalid_media_type_no_http():
    session = FakeSession(lambda *a: FakeResponse(200, {}))
    client = TmdbClient(api_key='k', session=session)
    with pytest.raises(IntegrationError) as excinfo:
        client.search('x', media_type='person')
    assert excinfo.value.code == 'invalid_media_type'
    assert session.calls == []


# ---------------------------------------------------------------- routes admin

def test_status_requires_admin_and_hides_key(client, app):
    app.config['TMDB_API_KEY'] = 'SUPERSECRETKEY'
    app.config['TMDB_CLIENT'] = None
    assert client.get('/api/admin/tmdb/status').status_code == 401
    make_user('tmdbadmin', 'tmdbadmin@test.com', is_admin=True)
    assert login(client, 'tmdbadmin@test.com').status_code == 200
    r = client.get('/api/admin/tmdb/status')
    assert r.status_code == 200
    assert 'SUPERSECRETKEY' not in r.get_data(as_text=True)
    data = r.get_json()
    assert data['data']['enabled'] is True
    assert data['attribution']['text'] == ATTRIBUTION_TEXT


def test_routes_forbidden_for_non_admin(client, app):
    assert register(client).status_code == 201
    assert client.get('/api/admin/tmdb/status').status_code == 403
    assert client.get('/api/admin/tmdb/search?q=x').status_code == 403


def test_search_not_configured_503_and_site_still_works(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient(
        search_error=IntegrationNotConfigured(
            'TMDB non configurée.', code='tmdb_not_configured'
        )
    )
    r = admin_client.get('/api/admin/tmdb/search?q=inception')
    assert r.status_code == 503
    assert r.get_json()['code'] == 'tmdb_not_configured'
    assert r.get_json()['attribution']['text'] == ATTRIBUTION_TEXT
    assert admin_client.get('/api/movies/').status_code == 200


def test_preview_distinguishes_fill_and_keep(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient()
    make_movie(
        title='Mon Titre Perso', year=1999, description='', poster=None,
        tmdb_id=27205, tmdb_media_type='movie',
    )
    r = admin_client.get('/api/admin/tmdb/preview/27205?type=movie')
    assert r.status_code == 200
    preview = r.get_json()['data']
    assert preview['existing_movie']['title'] == 'Mon Titre Perso'
    fields = {f['field']: f for f in preview['fields']}
    assert fields['title']['state'] == 'keep'
    assert fields['title']['can_overwrite'] is True
    assert fields['title']['default_apply'] is False
    assert fields['description']['state'] == 'fill'
    assert fields['description']['default_apply'] is True
    assert fields['poster']['state'] == 'fill'


def test_import_creates_movie_without_publishing(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient()
    r = admin_client.post('/api/admin/tmdb/import', json={
        'tmdb_id': 27205, 'media_type': 'movie', 'access_type': 'premium',
    })
    assert r.status_code == 201, r.get_json()
    data = r.get_json()['data']
    assert data['created'] is True
    movie = Movie.query.filter_by(tmdb_id=27205, tmdb_media_type='movie').one()
    assert movie.title == 'Inception'
    assert movie.year == 2010
    assert movie.duration == 148
    assert movie.poster == 'https://image.tmdb.org/t/p/w500/abc.jpg'
    assert {g.name for g in movie.genres} == {'Action', 'Science-Fiction'}
    assert movie.is_published is False
    assert movie.access_type == 'premium'
    assert movie.tmdb_last_synced_at is not None
    assert data['movie']['tmdb_id'] == 27205


def test_import_never_overwrites_local_edits_without_flag(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient()
    movie = make_movie(
        title='Titre Perso', year=2001, description='Ma description.',
        poster=None, tmdb_id=27205, tmdb_media_type='movie',
    )
    r = admin_client.post('/api/admin/tmdb/import', json={
        'tmdb_id': 27205, 'media_type': 'movie',
    })
    assert r.status_code == 200, r.get_json()
    db.session.refresh(movie)
    assert movie.title == 'Titre Perso'          # non écrasé
    assert movie.description == 'Ma description.'  # non écrasé
    assert movie.year == 2001                     # non écrasé
    assert movie.poster is not None               # champ vide rempli
    assert 'title' in r.get_json()['data']['skipped_fields']

    r = admin_client.post('/api/admin/tmdb/import', json={
        'tmdb_id': 27205, 'media_type': 'movie', 'overwrite_fields': ['title'],
    })
    assert r.status_code == 200
    db.session.refresh(movie)
    assert movie.title == 'Inception'             # seul le titre remplacé
    assert movie.description == 'Ma description.'  # toujours préservée


def test_import_links_existing_movie_by_id(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient()
    movie = make_movie(title='Ancien titre local', year=1990)
    r = admin_client.post('/api/admin/tmdb/import', json={
        'tmdb_id': 27205, 'media_type': 'movie', 'movie_id': movie.id,
    })
    assert r.status_code == 200, r.get_json()
    assert r.get_json()['data']['created'] is False
    db.session.refresh(movie)
    assert movie.tmdb_id == 27205
    assert movie.tmdb_media_type == 'movie'


def test_import_twice_reuses_same_movie(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient()
    payload = {'tmdb_id': 27205, 'media_type': 'movie'}
    first = admin_client.post('/api/admin/tmdb/import', json=payload)
    second = admin_client.post('/api/admin/tmdb/import', json=payload)
    assert first.status_code == 201
    assert second.status_code == 200
    assert second.get_json()['data']['created'] is False
    assert Movie.query.filter_by(tmdb_id=27205).count() == 1


def test_import_validation(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient()
    assert admin_client.post('/api/admin/tmdb/import', json={}).status_code == 400
    r = admin_client.post('/api/admin/tmdb/import', json={
        'tmdb_id': 27205, 'media_type': 'person',
    })
    assert r.status_code == 400
    assert r.get_json()['code'] == 'invalid_media_type'


def test_import_unavailable_503_no_movie_created(admin_client, app):
    app.config['TMDB_CLIENT'] = FakeTmdbClient(
        details_error=IntegrationUnavailable('down', code='tmdb_unavailable')
    )
    r = admin_client.post('/api/admin/tmdb/import', json={
        'tmdb_id': 27205, 'media_type': 'movie',
    })
    assert r.status_code == 503
    assert r.get_json()['code'] == 'tmdb_unavailable'
    assert Movie.query.filter_by(tmdb_id=27205).count() == 0


def test_import_incomplete_tmdb_record_422(admin_client, app):
    details = copy.deepcopy(DETAILS_NORMALIZED)
    details['title'] = None
    details['year'] = None
    app.config['TMDB_CLIENT'] = FakeTmdbClient(details_data=details)
    r = admin_client.post('/api/admin/tmdb/import', json={
        'tmdb_id': 27205, 'media_type': 'movie',
    })
    assert r.status_code == 422
    assert Movie.query.count() == 0
