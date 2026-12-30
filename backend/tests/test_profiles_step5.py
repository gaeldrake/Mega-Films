"""Étape 5 : profils de visionnage (« Qui regarde ? »).

Limites par plan (free/premium : 1, family : 6), sélection du profil actif,
watchlist/historique/progression propres à chaque profil, filtrage enfant
par classification d'âge côté serveur, suppression en cascade.
"""

import pytest

from app.extensions import db
from app.models import Profile, WatchHistory, Watchlist
from app.profile_utils import age_rank
from tests.conftest import make_movie, make_user
from tests.test_user_flows import login, register


def _profiles(client):
    r = client.get('/api/users/profiles')
    assert r.status_code == 200
    return r.get_json()['data']


def _create_profile(client, name, **kwargs):
    return client.post('/api/users/profiles', json={'name': name, **kwargs})


def _select(client, profile_id):
    assert client.post(f'/api/users/profiles/{profile_id}/select').status_code == 200


# ------------------------------------------------------------------- limites

def test_default_profile_created_at_registration(client, app):
    assert register(client).status_code == 201
    data = _profiles(client)
    assert len(data['profiles']) == 1
    assert data['profiles'][0]['is_default'] is True
    assert data['profiles'][0]['name'] == 'flowuser'
    assert data['limit'] == 1
    assert data['active_profile_id'] == data['profiles'][0]['id']


def test_free_plan_cannot_create_second_profile(client, app):
    assert register(client).status_code == 201
    assert _create_profile(client, 'Deuxième').status_code == 403


def test_family_plan_up_to_six_profiles(client, app):
    make_user('famille', 'famille@test.com', plan='family')
    assert login(client, 'famille@test.com').status_code == 200
    data = _profiles(client)
    assert data['limit'] == 6
    assert len(data['profiles']) == 1  # profil par défaut créé à la connexion

    for i in range(5):
        assert _create_profile(client, f'Profil {i + 2}').status_code == 201
    assert len(_profiles(client)['profiles']) == 6
    assert _create_profile(client, 'Septième').status_code == 403


def test_create_profile_validation(client, app):
    assert register(client).status_code == 201
    assert _create_profile(client, '   ').status_code == 400
    assert _create_profile(client, 'x' * 61).status_code == 400


# ------------------------------------------------------------------ isolation

@pytest.fixture()
def family_with_two_profiles(client, app):
    make_user('famille', 'famille@test.com', plan='family')
    assert login(client, 'famille@test.com').status_code == 200
    default = _profiles(client)['profiles'][0]
    assert _create_profile(client, 'Second', avatar='🦁').status_code == 201
    second = [p for p in _profiles(client)['profiles'] if p['id'] != default['id']][0]
    return default, second


def test_watchlist_isolated_per_profile(client, app, family_with_two_profiles):
    default, second = family_with_two_profiles
    movie = make_movie('Film Liste', year=2024)

    _select(client, second['id'])
    assert client.post(f'/api/movies/{movie.id}/watchlist').status_code == 201
    items = client.get('/api/users/watchlist').get_json()['data']
    assert [i['item']['id'] for i in items] == [movie.id]

    _select(client, default['id'])
    assert client.get('/api/users/watchlist').get_json()['data'] == []

    _select(client, second['id'])
    items = client.get('/api/users/watchlist').get_json()['data']
    assert [i['item']['id'] for i in items] == [movie.id]


def test_history_and_resume_isolated_per_profile(client, app, family_with_two_profiles):
    default, second = family_with_two_profiles
    movie = make_movie('Film Reprise', year=2024)

    _select(client, second['id'])
    r = client.post(f'/api/movies/{movie.id}/progress',
                    json={'progress': 40, 'position_seconds': 120})
    assert r.status_code == 200

    data = client.get(f'/api/movies/by-slug/{movie.slug}').get_json()['data']
    assert data['resume_position_seconds'] == 120

    _select(client, default['id'])
    data = client.get(f'/api/movies/by-slug/{movie.slug}').get_json()['data']
    assert data['resume_position_seconds'] == 0
    assert client.get('/api/users/history').get_json()['data'] == []

    with app.app_context():
        rows = WatchHistory.query.filter_by(movie_id=movie.id).all()
        assert len(rows) == 1
        assert rows[0].profile_id == second['id']


def test_update_profile(client, app, family_with_two_profiles):
    _, second = family_with_two_profiles
    r = client.put(f'/api/users/profiles/{second["id"]}',
                   json={'name': 'Renommé', 'avatar': '🐼', 'is_kid': True})
    assert r.status_code == 200
    data = r.get_json()['data']
    assert data['name'] == 'Renommé'
    assert data['avatar'] == '🐼'
    assert data['is_kid'] is True


def test_delete_profile_cascades_and_protects_last(client, app, family_with_two_profiles):
    default, second = family_with_two_profiles
    movie = make_movie('Film Suppression', year=2024)
    _select(client, second['id'])
    client.post(f'/api/movies/{movie.id}/watchlist')
    client.post(f'/api/movies/{movie.id}/progress', json={'progress': 10})

    assert client.delete(f'/api/users/profiles/{second["id"]}').status_code == 200
    with app.app_context():
        assert Watchlist.query.filter_by(profile_id=second['id']).count() == 0
        assert WatchHistory.query.filter_by(profile_id=second['id']).count() == 0
        assert Profile.query.filter_by(user_id=default['user_id']).count() == 1

    # Le dernier profil ne peut pas être supprimé.
    assert client.delete(f'/api/users/profiles/{default["id"]}').status_code == 400


def test_profile_ownership(client, app, family_with_two_profiles):
    _, second = family_with_two_profiles
    client.get('/auth/api/logout') if False else None  # (logout POST testé ailleurs)
    # Autre utilisatrice : aucun accès au profil d'autrui.
    make_user('autre', 'autre@test.com', plan='family')
    assert login(client, 'autre@test.com').status_code == 200
    assert client.post(f'/api/users/profiles/{second["id"]}/select').status_code == 404
    assert client.put(f'/api/users/profiles/{second["id"]}', json={'name': 'Hack'}).status_code == 404
    assert client.delete(f'/api/users/profiles/{second["id"]}').status_code == 404


# ---------------------------------------------------------------- filtrage enfant

@pytest.mark.parametrize('value,expected', [
    ('G', 0), ('TP', 0), ('7+', 0),
    ('PG', 1), ('', 1), (None, 1), ('10+', 1),
    ('PG-13', 2), ('12+', 2),
    ('R', 3), ('16+', 3),
    ('NC-17', 4), ('18+', 4), ('???', 4),
])
def test_age_rank(value, expected):
    assert age_rank(value) == expected


@pytest.fixture()
def kid_setup(client, app):
    make_user('famille', 'famille@test.com', plan='family')
    assert login(client, 'famille@test.com').status_code == 200
    pg = make_movie('Film Tout Public', year=2024, age_rating='PG', is_trending=True, views_count=50)
    pg13 = make_movie('Film Ado', year=2024, age_rating='PG-13', is_trending=True, views_count=40)
    adult = make_movie('Film Adulte', year=2024, age_rating='R', is_trending=True, views_count=30)
    default = _profiles(client)['profiles'][0]
    assert _create_profile(client, 'Enfant', is_kid=True).status_code == 201
    kid = [p for p in _profiles(client)['profiles'] if p['is_kid']][0]
    return default, kid, pg, pg13, adult


def test_kid_catalog_filtered_server_side(client, app, kid_setup):
    default, kid, pg, pg13, adult = kid_setup
    _select(client, kid['id'])

    r = client.get('/api/movies/?per_page=50')
    titles = {m['title'] for m in r.get_json()['data']}
    assert titles == {'Film Tout Public'}

    r = client.get('/api/movies/?search=Adulte')
    assert r.get_json()['data'] == []

    r = client.get('/api/movies/trending?limit=12')
    assert [m['title'] for m in r.get_json()['data']] == ['Film Tout Public']

    # L'adulte non enfant voit tout.
    _select(client, default['id'])
    r = client.get('/api/movies/?per_page=50')
    assert len(r.get_json()['data']) == 3


def test_kid_blocked_from_adult_title_everywhere(client, app, kid_setup):
    default, kid, pg, pg13, adult = kid_setup
    _select(client, kid['id'])

    assert client.get(f'/api/movies/by-slug/{adult.slug}').status_code == 403
    assert client.get(f'/api/movies/{adult.id}').status_code == 403
    assert client.get(f'/api/stream/video/{adult.id}').status_code == 403
    assert client.post(f'/api/movies/{adult.id}/watchlist').status_code == 403
    r = client.post(f'/api/movies/{adult.id}/progress',
                    json={'progress': 10, 'position_seconds': 30})
    assert r.status_code == 403

    # Le titre tout public reste accessible.
    assert client.get(f'/api/movies/by-slug/{pg.slug}').status_code == 200

    # Recommandations filtrées également.
    r = client.get('/api/recommendations/movies?limit=12')
    assert {m['title'] for m in r.get_json()['data']} == {'Film Tout Public'}


def test_kid_watchlist_and_history_filtered_after_toggle(client, app, kid_setup):
    default, kid, pg, pg13, adult = kid_setup
    # Le profil enfant est créé non-enfant d'abord via bascule : on ajoute
    # le film adulte AVANT de passer le profil en mode enfant.
    assert client.put(f'/api/users/profiles/{kid["id"]}', json={'is_kid': False}).status_code == 200
    _select(client, kid['id'])
    client.post(f'/api/movies/{adult.id}/watchlist')
    client.post(f'/api/movies/{adult.id}/progress', json={'progress': 20})

    assert client.put(f'/api/users/profiles/{kid["id"]}', json={'is_kid': True}).status_code == 200
    data = client.get('/api/users/watchlist').get_json()['data']
    assert all(i['item']['id'] != adult.id for i in data)
    hist = client.get('/api/users/history').get_json()['data']
    assert all(not (i.get('item') or {}).get('id') == adult.id for i in hist)


def test_anonymous_catalog_unaffected(client, app, kid_setup):
    r = client.get('/api/movies/?per_page=50')
    assert len(r.get_json()['data']) == 3
