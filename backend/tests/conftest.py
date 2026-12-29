"""Fixtures pytest : application isolée sur SQLite en mémoire."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app
from app.extensions import db
from app.models import User, Movie, Track, Artist


@pytest.fixture()
def app():
    app = create_app('testing')
    app.config['WTF_CSRF_ENABLED'] = False  # les tests API n'ont pas de token CSRF
    with app.app_context():
        db.create_all()
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def make_user(username, email, password='Test1234!', **kwargs):
    """Crée un utilisateur en base (à appeler dans un app_context)."""
    user = User(username=username, email=email, is_verified=True, **kwargs)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    return user


def make_movie(title='Film Test', year=2024, **kwargs):
    movie = Movie(title=title, year=year, **kwargs)
    db.session.add(movie)
    db.session.commit()
    return movie


def make_track(title='Titre Test', access_type='free', **kwargs):
    artist = Artist(name=f'Artiste {title}')
    db.session.add(artist)
    db.session.flush()
    track = Track(title=title, artist_id=artist.id, access_type=access_type, **kwargs)
    db.session.add(track)
    db.session.commit()
    return track
