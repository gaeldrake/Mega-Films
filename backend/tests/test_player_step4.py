"""Étape 4 : reprise de lecture en secondes, protection des médias
payants dans le détail, streaming d'épisodes et sous-titres WebVTT.
"""

import os

import pytest

from app.extensions import db
from app.models import Episode, WatchHistory
from tests.conftest import make_movie, make_user
from tests.test_user_flows import login, register


def _series_with_episode(access_type='free', title='Série Step4'):
    series = make_movie(
        title, year=2024, content_type='series',
        access_type=access_type, subtitles='fr,en',
    )
    episode = Episode(
        series_id=series.id, season=1, episode_number=1,
        title='Pilote', duration=45, video_file='uploads/media/ep1.mp4',
    )
    db.session.add(episode)
    db.session.commit()
    return series, episode


# ---------------------------------------------------------------- reprise

def test_progress_stores_position_seconds_and_episode(client, app):
    register(client)
    assert login(client, 'flow@test.com').status_code == 200
    series, episode = _series_with_episode()
    movie = make_movie('Film Step4', year=2024)

    r = client.post(
        f'/api/movies/{movie.id}/progress',
        json={'progress': 40, 'position_seconds': 123.5},
    )
    assert r.status_code == 200

    r = client.post(
        f'/api/movies/{series.id}/progress',
        json={'progress': 10, 'position_seconds': 42, 'episode_id': episode.id},
    )
    assert r.status_code == 200

    with app.app_context():
        hist = WatchHistory.query.filter_by(movie_id=movie.id).first()
        assert hist.position_seconds == 123.5
        hist_ep = WatchHistory.query.filter_by(movie_id=series.id).first()
        assert hist_ep.position_seconds == 42
        assert hist_ep.episode_id == episode.id

    r = client.get(f'/api/movies/by-slug/{series.slug}')
    data = r.get_json()['data']
    assert data['resume_position_seconds'] == 42
    assert data['resume_episode_id'] == episode.id


def test_progress_ignores_episode_from_another_series(client, app):
    register(client)
    assert login(client, 'flow@test.com').status_code == 200
    series, _ = _series_with_episode()
    other, other_episode = _series_with_episode(title='Autre Série Step4')
    # Renomme la seconde série via un nouvel épisode d'une autre série :
    r = client.post(
        f'/api/movies/{series.id}/progress',
        json={'progress': 5, 'position_seconds': 10, 'episode_id': other_episode.id},
    )
    assert r.status_code == 200
    with app.app_context():
        hist = WatchHistory.query.filter_by(movie_id=series.id).first()
        assert hist.episode_id is None


def test_resume_absent_for_anonymous(client, app):
    movie = make_movie('Film Step4 Anon', year=2024)
    r = client.get(f'/api/movies/by-slug/{movie.slug}')
    data = r.get_json()['data']
    assert data['resume_position_seconds'] == 0
    assert data['resume_episode_id'] is None


# ------------------------------------------------------- médias payants

def test_premium_by_slug_hides_video_file(client, app):
    movie = make_movie(
        'Film Premium Step4', year=2024, access_type='premium',
        video_file='uploads/media/secret.mp4',
    )
    r = client.get(f'/api/movies/by-slug/{movie.slug}')
    assert r.get_json()['data']['video_file'] is None

    make_user('premiumuser', 'premium@test.com', plan='premium')
    assert login(client, 'premium@test.com').status_code == 200
    r = client.get(f'/api/movies/by-slug/{movie.slug}')
    assert r.get_json()['data']['video_file'] == 'uploads/media/secret.mp4'


def test_premium_episodes_hide_video_file(client, app):
    series, episode = _series_with_episode(access_type='premium')
    r = client.get(f'/api/movies/by-slug/{series.slug}')
    data = r.get_json()['data']
    assert data['episodes'][0]['video_file'] is None
    # Le détail par id masque aussi les fichiers d'épisodes payants.
    r = client.get(f'/api/movies/{series.id}')
    assert r.get_json()['data']['episodes'][0]['video_file'] is None


def test_episode_stream_premium_gating(client, app):
    series, episode = _series_with_episode(access_type='premium')
    r = client.get(f'/api/stream/episode/{episode.id}')
    assert r.status_code == 403

    # Série gratuite sans fichier sur le disque -> 404 explicite.
    free_series, free_episode = _series_with_episode(access_type='free', title='Série Libre Step4')
    r = client.get(f'/api/stream/episode/{free_episode.id}')
    assert r.status_code == 404


# ---------------------------------------------------------------- sous-titres

@pytest.fixture()
def subtitle_file(app):
    """Crée un .vtt de test dans static/subtitles/<id>/fr.vtt."""
    movie = make_movie('Film Sous-titres', year=2024, subtitles='fr,en')
    subs_dir = os.path.join(app.static_folder, 'subtitles', str(movie.id))
    os.makedirs(subs_dir, exist_ok=True)
    path = os.path.join(subs_dir, 'fr.vtt')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('WEBVTT\n\n00:00.000 --> 00:02.000\nBonjour\n')
    yield movie
    os.remove(path)


def test_subtitle_served_when_file_exists(client, app, subtitle_file):
    r = client.get(f'/api/stream/subtitle/{subtitle_file.id}/fr')
    assert r.status_code == 200
    assert 'Bonjour' in r.get_data(as_text=True)
    # Langue non déclarée / fichier absent -> 404 propre.
    assert client.get(f'/api/stream/subtitle/{subtitle_file.id}/de').status_code == 404
    assert client.get(f'/api/stream/subtitle/{subtitle_file.id}/en').status_code == 404


def test_subtitle_premium_gated(client, app):
    movie = make_movie(
        'Film Premium Sous-titres', year=2024, access_type='premium', subtitles='fr',
    )
    r = client.get(f'/api/stream/subtitle/{movie.id}/fr')
    assert r.status_code == 403
