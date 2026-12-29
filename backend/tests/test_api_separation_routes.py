"""Tests des routes JSON créées pour la séparation frontend/backend.

Couvre, pour chaque nouvelle route :
- GET /api/csrf (jeton + config publique)
- GET /api/home/stats
- GET /api/movies/by-slug/<slug> et GET /api/movies/<id>/similar
- GET /api/admin/dashboard | stats | settings | movies | tracks | users
- DELETE /api/music/tracks/<id>
- POST /auth/api/verify
- exigence CSRF sur les écritures avec cookie (Bearer exempté,
  webhook Stripe exempté)
"""

import pytest

from app.extensions import db
from app.models import Genre, Episode, Movie, Payment, Review, Track
from conftest import make_user, make_movie, make_track


def login(client, email, password='Test1234!', headers=None):
    return client.post('/auth/api/login', json={'email': email, 'password': password},
                       headers=headers)


def register(client, email='user@test.com', username='testuser', password='Test1234!',
             headers=None):
    return client.post('/auth/api/register', json={
        'username': username, 'email': email, 'password': password,
    }, headers=headers)


def make_admin_and_user(client, app):
    with app.app_context():
        make_user('adminuser', 'admin@test.com', is_admin=True, plan='family')
        make_user('normaluser', 'normal@test.com', plan='premium')
    assert login(client, 'admin@test.com').status_code == 200


# ------------------------------------------------------------------ /api/csrf

def test_get_csrf_returns_token_and_public_config(client, app):
    app.config['WTF_CSRF_ENABLED'] = True
    r = client.get('/api/csrf')
    assert r.status_code == 200
    data = r.get_json()
    assert data['status'] == 'success'
    assert data['csrf_token']
    assert data['app_name'] == app.config['APP_NAME']
    assert isinstance(data['current_year'], int)
    assert 'stripe_key' in data


# --------------------------------------------------------------- /api/home/stats

def test_home_stats_counts_published_only(client, app):
    with app.app_context():
        make_movie('Publié', is_published=True)
        make_movie('Brouillon', is_published=False)
        make_track('Publiée', is_published=True)
        make_track('Non publiée', is_published=False)

    r = client.get('/api/home/stats')
    assert r.status_code == 200
    data = r.get_json()['data']
    assert data['movies'] == 1
    assert data['tracks'] == 1
    assert data['artists'] == 2  # un artiste créé par make_track


# ------------------------------------------------- /api/movies/by-slug + similar

def test_movie_by_slug_detail_similar_and_watchlist(client, app):
    with app.app_context():
        genre = Genre(name='Drame', slug='drame')
        other = Genre(name='Comédie', slug='comedie')
        db.session.add_all([genre, other])
        db.session.commit()

        base = make_movie('Film Base', is_published=True, rating=7.0, views_count=5, video_file='uploads/media/base.mp4')
        base.genres.append(genre)
        sim1 = make_movie('Similaire Un', is_published=True, rating=9.0)
        sim1.genres.append(genre)
        sim2 = make_movie('Similaire Deux', is_published=True, rating=5.0)
        sim2.genres.append(genre)
        excluded_other_genre = make_movie('Autre Genre', is_published=True, rating=10.0)
        excluded_other_genre.genres.append(other)
        excluded_unpublished = make_movie('Non Publié Similaire', is_published=False, rating=10.0)
        excluded_unpublished.genres.append(genre)
        db.session.commit()
        slug, base_id = base.slug, base.id

    # Visiteur : détail + similaires, in_watchlist False, vues +1
    r = client.get(f'/api/movies/by-slug/{slug}')
    assert r.status_code == 200
    data = r.get_json()['data']
    assert data['title'] == 'Film Base'
    assert data['views_count'] == 6
    assert data['in_watchlist'] is False
    assert data['video_file'] == 'uploads/media/base.mp4'
    assert data['episodes'] == []
    assert [m['title'] for m in data['similar_movies']] == ['Similaire Un', 'Similaire Deux']

    # Endpoint similar dédié : mêmes résultats, sans incrément de vues
    r = client.get(f'/api/movies/{base_id}/similar')
    assert r.status_code == 200
    assert [m['title'] for m in r.get_json()['data']] == ['Similaire Un', 'Similaire Deux']

    # Connecté avec le film en watchlist : in_watchlist True
    assert register(client).status_code == 201
    assert client.post(f'/api/movies/{base_id}/watchlist').status_code == 201
    r = client.get(f'/api/movies/by-slug/{slug}')
    assert r.get_json()['data']['in_watchlist'] is True


def test_movie_by_slug_series_episodes_and_404(client, app):
    with app.app_context():
        series = make_movie('Ma Série', is_published=True, content_type='series')
        db.session.add(Episode(series_id=series.id, season=1, episode_number=2, title='Épisode 2'))
        db.session.add(Episode(series_id=series.id, season=1, episode_number=1, title='Épisode 1'))
        make_movie('Brouillon Slug', is_published=False)
        db.session.commit()
        slug = series.slug

    r = client.get(f'/api/movies/by-slug/{slug}')
    assert r.status_code == 200
    episodes = r.get_json()['data']['episodes']
    assert [e['episode_number'] for e in episodes] == [1, 2]

    assert client.get('/api/movies/by-slug/brouillon-slug').status_code == 404
    assert client.get('/api/movies/by-slug/introuvable').status_code == 404
    assert client.get('/api/movies/9999/similar').status_code == 404


# ------------------------------------------------------------------ admin : accès

def test_admin_routes_require_admin(client, app):
    with app.app_context():
        make_user('normaluser', 'normal@test.com')

    for url in ('/api/admin/dashboard', '/api/admin/stats', '/api/admin/settings',
                '/api/admin/movies', '/api/admin/tracks', '/api/admin/users'):
        assert client.get(url).status_code == 401, url  # anonyme

    assert login(client, 'normal@test.com').status_code == 200
    for url in ('/api/admin/dashboard', '/api/admin/stats', '/api/admin/settings',
                '/api/admin/movies', '/api/admin/tracks', '/api/admin/users'):
        assert client.get(url).status_code == 403, url  # connecté non-admin


# ------------------------------------------------------------------ admin : dashboard

def test_admin_dashboard(client, app):
    with app.app_context():
        premium = make_user('premiumuser', 'premium@test.com', plan='premium')
        make_user('freeuser', 'free@test.com', plan='free')
        make_movie('Populaire', views_count=100)
        make_movie('Modeste', views_count=1)
        make_track('Écoutée', play_count=42)
        db.session.add(Payment(user_id=premium.id, amount=9.99, plan='premium',
                               status='completed'))
        db.session.commit()

    make_admin_and_user(client, app)  # ajoute admin (family) + normaluser (premium)
    r = client.get('/api/admin/dashboard')
    assert r.status_code == 200
    data = r.get_json()['data']
    # users: premiumuser + freeuser + admin + normaluser = 4
    # premium_users (premium/family): premiumuser + admin + normaluser = 3
    assert data['stats']['total_users'] == 4
    assert data['stats']['premium_users'] == 3
    assert data['stats']['total_movies'] == 2
    assert data['stats']['total_tracks'] == 1
    assert data['stats']['total_artists'] == 1
    assert data['stats']['monthly_revenue'] == 9.99
    assert data['popular_movies'][0]['title'] == 'Populaire'
    assert data['popular_tracks'][0]['title'] == 'Écoutée'
    usernames = {u['username'] for u in data['recent_users']}
    assert usernames == {'adminuser', 'premiumuser', 'freeuser', 'normaluser'}
    for user in data['recent_users']:
        assert 'email' in user and 'is_active' in user


# ------------------------------------------------------------------ admin : stats

def test_admin_stats(client, app):
    with app.app_context():
        premium = make_user('premiumuser', 'premium@test.com', plan='premium')
        make_movie('Vu', is_published=True, views_count=10)
        make_movie('Non publié vu', is_published=False, views_count=999)
        make_track('Écoutée', is_published=True, play_count=7)
        movie_id = Movie.query.first().id
        db.session.add(Review(user_id=premium.id, movie_id=movie_id, rating=8, comment='Bien'))
        db.session.commit()

    make_admin_and_user(client, app)
    r = client.get('/api/admin/stats')
    assert r.status_code == 200
    data = r.get_json()['data']
    stats = data['stats']
    # users: admin(family) + premiumuser + normaluser(premium) = 3, tous plan != free
    assert stats['users'] == 3
    assert stats['premium_users'] == 3
    assert stats['revenue'] == pytest.approx(3 * 9.99)
    assert stats['new_users'] == 3
    assert stats['total_views'] == 1009  # somme de toutes les vues (non publiée incluse : 999 + 10)
    assert stats['total_plays'] == 7
    # top listes : publiés uniquement
    assert [m['title'] for m in data['top_movies']] == ['Vu']
    assert [t['title'] for t in data['top_tracks']] == ['Écoutée']


# ------------------------------------------------------------------ admin : settings

def test_admin_settings_counts(client, app):
    with app.app_context():
        user = make_user('premiumuser', 'premium@test.com', plan='premium')
        movie = make_movie('Film')
        db.session.add(Review(user_id=user.id, movie_id=movie.id, rating=9, comment='Top'))
        db.session.commit()

    make_admin_and_user(client, app)
    r = client.get('/api/admin/settings')
    assert r.status_code == 200
    assert r.get_json()['data'] == {
        'users': 3,
        'movies': 1,
        'tracks': 0,
        'reviews': 1,
        'contact_email': '',
        'mail_default_sender': 'noreply@localhost',
    }


# ------------------------------------------------------------------ admin : movies

def test_admin_movies_list_search_type_pagination(client, app):
    with app.app_context():
        make_movie('Alpha Film', is_published=True, content_type='movie')
        make_movie('Beta Série', is_published=False, content_type='series')
        make_movie('Gamma Film', is_published=True, content_type='movie')

    make_admin_and_user(client, app)

    # Tous statuts confondus par défaut
    r = client.get('/api/admin/movies')
    assert r.status_code == 200
    titles = {m['title'] for m in r.get_json()['data']}
    assert titles == {'Alpha Film', 'Beta Série', 'Gamma Film'}
    beta = [m for m in r.get_json()['data'] if m['title'] == 'Beta Série'][0]
    assert beta['is_published'] is False

    # Recherche par titre (ilike)
    r = client.get('/api/admin/movies?search=alpha')
    assert [m['title'] for m in r.get_json()['data']] == ['Alpha Film']

    # Filtre type
    r = client.get('/api/admin/movies?type=series')
    assert [m['title'] for m in r.get_json()['data']] == ['Beta Série']

    # Pagination : prev_num / next_num présents comme dans les templates
    r = client.get('/api/admin/movies?per_page=2&page=1')
    page1 = r.get_json()['pagination']
    assert page1['total'] == 3 and page1['next_num'] == 2 and page1['prev_num'] is None
    r = client.get('/api/admin/movies?per_page=2&page=2')
    page2 = r.get_json()['pagination']
    assert page2['prev_num'] == 1 and page2['next_num'] is None


# ------------------------------------------------------------------ admin : tracks + DELETE

def test_admin_tracks_list_and_delete(client, app):
    with app.app_context():
        keep_id = make_track('À Garder', is_published=True).id
        drop_id = make_track('À Supprimer', is_published=False).id

    # Anonyme : DELETE refusé
    assert client.delete(f'/api/music/tracks/{drop_id}').status_code == 401

    make_admin_and_user(client, app)

    r = client.get('/api/admin/tracks')
    assert r.status_code == 200
    titles = {t['title'] for t in r.get_json()['data']}
    assert titles == {'À Garder', 'À Supprimer'}  # non publié inclus
    assert r.get_json()['artists']

    r = client.delete(f'/api/music/tracks/{drop_id}')
    assert r.status_code == 200
    assert r.get_json()['status'] == 'success'
    with app.app_context():
        assert db.session.get(Track, drop_id) is None
        assert db.session.get(Track, keep_id) is not None

    # Suppression d'un id inexistant (admin) → 404
    assert client.delete('/api/music/tracks/9999').status_code == 404


def test_delete_track_non_admin_forbidden(client, app):
    with app.app_context():
        make_user('normaluser', 'normal@test.com')
        track_id = make_track('Protégée').id
    assert login(client, 'normal@test.com').status_code == 200
    assert client.delete(f'/api/music/tracks/{track_id}').status_code == 403
    with app.app_context():
        assert db.session.get(Track, track_id) is not None


# ------------------------------------------------------------------ admin : users

def test_admin_users_search_plan_pagination(client, app):
    with app.app_context():
        make_user('alice', 'alice@test.com', plan='premium')
        make_user('bob', 'bob@test.com', plan='free', is_active=False)
        make_user('alina', 'alina@autre.com', plan='free')

    make_admin_and_user(client, app)

    # Recherche sur username OU email
    r = client.get('/api/admin/users?search=ali')
    assert r.status_code == 200
    assert {u['username'] for u in r.get_json()['data']} == {'alice', 'alina'}

    # Filtre plan (normaluser du helper est aussi en premium)
    r = client.get('/api/admin/users?plan=premium')
    assert {u['username'] for u in r.get_json()['data']} == {'alice', 'normaluser'}

    # is_active exposé (utilisé par le template)
    r = client.get('/api/admin/users?search=bob')
    assert r.get_json()['data'][0]['is_active'] is False

    # Pagination (alice, bob, alina + admin + normaluser du helper = 5)
    r = client.get('/api/admin/users?per_page=2&page=2')
    pagination = r.get_json()['pagination']
    assert pagination['total'] == 5
    assert pagination['prev_num'] == 1


# ------------------------------------------------------------------ POST /auth/api/verify

def test_api_verify_email(client, app):
    with app.app_context():
        user = make_user('verifyme', 'verify@test.com')
        user.is_verified = False
        user.verification_token = 'tok-abc-123'
        db.session.commit()
        user_id = user.id

    r = client.post('/auth/api/verify', json={'token': 'mauvais'})
    assert r.status_code == 400

    r = client.post('/auth/api/verify', json={'token': 'tok-abc-123'})
    assert r.status_code == 200
    assert r.get_json()['status'] == 'success'

    with app.app_context():
        db.session.expire_all()
        from app.models import User
        refreshed = db.session.get(User, user_id)
        assert refreshed.is_verified is True
        assert refreshed.verification_token is None


# ------------------------------------------------------------------ CSRF conditionnel

def test_csrf_required_for_cookie_writes_bearer_and_webhook_exempt(client, app):
    """Écritures avec cookie : jeton exigé. Bearer seul et webhook : exemptés."""
    app.config['WTF_CSRF_ENABLED'] = True
    with app.app_context():
        movie_id = make_movie('Film CSRF').id

    def fresh_token(c):
        r = c.get('/api/csrf')
        assert r.status_code == 200
        return r.get_json()['csrf_token']

    # Le jeton s'obtient d'abord ; l'inscription avec cookie de session
    # (posé par GET /api/csrf) doit présenter le jeton.
    token = fresh_token(client)
    r = register(client, headers={'X-CSRFToken': token})
    assert r.status_code == 201

    url = f'/api/movies/{movie_id}/watchlist'

    # Cookie (session + JWT) sans jeton → 400 CSRF
    r = client.post(url)
    assert r.status_code == 400
    assert 'CSRF' in r.get_json()['message']

    # Cookie avec jeton invalide → 400 CSRF
    r = client.post(url, headers={'X-CSRFToken': 'mauvais-jeton'})
    assert r.status_code == 400
    assert 'CSRF' in r.get_json()['message']

    # Cookie avec jeton valide → OK
    token = fresh_token(client)
    r = client.post(url, headers={'X-CSRFToken': token})
    assert r.status_code == 201

    # Bearer seul (client neuf, aucun cookie) sans jeton → exempté
    jwt_token = login(client, 'user@test.com',
                      headers={'X-CSRFToken': fresh_token(client)}).get_json()['access_token']
    fresh = client.application.test_client()
    r = fresh.post(url, headers={'Authorization': f'Bearer {jwt_token}'})
    assert r.status_code == 200  # bascule watchlist : retiré

    # Webhook Stripe : exempté même avec cookies (rejeté ensuite pour
    # signature/configuration, mais pas par le CSRF)
    r = client.post('/api/subscriptions/webhook', json={'type': 'ping'})
    assert r.status_code == 400
    body = str(r.get_json())
    assert 'CSRF' not in body


def test_csrf_form_field_accepted_on_admin_delete(client, app):
    """Le champ de formulaire csrf_token reste accepté (hook CSRF) sur les actions admin."""
    app.config['WTF_CSRF_ENABLED'] = True
    with app.app_context():
        make_user('adminuser', 'admin@test.com', is_admin=True, plan='family')
        movie_id = make_movie('À Basculer Admin').id

    def fresh_token(c):
        return c.get('/api/csrf').get_json()['csrf_token']

    assert login(client, 'admin@test.com',
                 headers={'X-CSRFToken': fresh_token(client)}).status_code == 200

    # Sans jeton : bloqué, le featured n'a pas bougé
    r = client.post(f'/admin/movies/{movie_id}/toggle-featured')
    assert r.status_code == 400
    with app.app_context():
        assert db.session.get(Movie, movie_id).is_featured is False

    # Avec le champ de formulaire csrf_token : l'action passe
    r = client.post(f'/admin/movies/{movie_id}/toggle-featured',
                    data={'csrf_token': fresh_token(client)})
    assert r.status_code == 200
    with app.app_context():
        assert db.session.get(Movie, movie_id).is_featured is True
