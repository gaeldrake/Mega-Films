"""Modèles de base de données StreamVault."""

from slugify import slugify
from .utils.dates import utcnow
import bcrypt
from flask_login import UserMixin
from .extensions import db


# ===== ASSOCIATION TABLES =====

movie_genres = db.Table('movie_genres',
    db.Column('movie_id', db.Integer, db.ForeignKey('movies.id'), primary_key=True),
    db.Column('genre_id', db.Integer, db.ForeignKey('genres.id'), primary_key=True)
)

movie_actors = db.Table('movie_actors',
    db.Column('movie_id', db.Integer, db.ForeignKey('movies.id'), primary_key=True),
    db.Column('actor_id', db.Integer, db.ForeignKey('actors.id'), primary_key=True)
)

music_genres = db.Table('music_genres',
    db.Column('track_id', db.Integer, db.ForeignKey('tracks.id'), primary_key=True),
    db.Column('genre_id', db.Integer, db.ForeignKey('music_genre.id'), primary_key=True)
)

playlist_tracks = db.Table('playlist_tracks',
    db.Column('playlist_id', db.Integer, db.ForeignKey('playlists.id'), primary_key=True),
    db.Column('track_id', db.Integer, db.ForeignKey('tracks.id'), primary_key=True),
    db.Column('position', db.Integer, default=0)
)


# ===== USER =====

class User(UserMixin, db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    avatar = db.Column(db.String(255), default='default_avatar.png')
    bio = db.Column(db.Text, default='')

    # Plan & Status
    plan = db.Column(db.String(20), default='free')  # free, premium, family
    is_admin = db.Column(db.Boolean, default=False)
    is_verified = db.Column(db.Boolean, default=False)
    is_active = db.Column(db.Boolean, default=True)
    verification_token = db.Column(db.String(255), nullable=True)
    reset_token = db.Column(db.String(255), nullable=True)
    reset_token_expires = db.Column(db.DateTime, nullable=True)

    # Stripe
    stripe_customer_id = db.Column(db.String(255), nullable=True)
    stripe_subscription_id = db.Column(db.String(255), nullable=True)
    subscription_ends_at = db.Column(db.DateTime, nullable=True)

    # Timestamps
    created_at = db.Column(db.DateTime, default=utcnow)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)
    last_login = db.Column(db.DateTime, nullable=True)

    # Relations
    watchlist = db.relationship('Watchlist', backref='user', lazy='dynamic', cascade='all, delete-orphan')
    reviews = db.relationship('Review', backref='user', lazy='dynamic', cascade='all, delete-orphan')
    watch_history = db.relationship('WatchHistory', backref='user', lazy='dynamic', cascade='all, delete-orphan')
    playlists = db.relationship('Playlist', backref='user', lazy='dynamic', cascade='all, delete-orphan')
    payments = db.relationship('Payment', backref='user', lazy='dynamic', cascade='all, delete-orphan')
    profiles = db.relationship('Profile', backref='user', cascade='all, delete-orphan', order_by='Profile.id')

    def set_password(self, password):
        self.password_hash = bcrypt.hashpw(
            password.encode('utf-8'),
            bcrypt.gensalt()
        ).decode('utf-8')

    def check_password(self, password):
        return bcrypt.checkpw(
            password.encode('utf-8'),
            self.password_hash.encode('utf-8')
        )

    @property
    def is_premium(self):
        if self.plan in ('premium', 'family'):
            if self.subscription_ends_at:
                return self.subscription_ends_at > utcnow()
            return True
        return False

    @property
    def max_screens(self):
        screens = {'free': 1, 'premium': 4, 'family': 6}
        return screens.get(self.plan, 1)

    def to_dict(self, include_private=False):
        data = {
            'id': self.id,
            'username': self.username,
            'avatar': self.avatar,
            'plan': self.plan,
            'is_premium': self.is_premium,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }
        if include_private:
            data.update({
                'email': self.email,
                'bio': self.bio,
                'is_verified': self.is_verified,
                'is_admin': self.is_admin,
                'last_login': self.last_login.isoformat() if self.last_login else None,
                'subscription_ends_at': self.subscription_ends_at.isoformat() if self.subscription_ends_at else None,
                'stripe_customer_id': self.stripe_customer_id,
            })
        return data

    def __repr__(self):
        return f'<User {self.username}>'


# ===== PROFILS DE VISIONNAGE =====

class Profile(db.Model):
    """Profil d'un utilisateur (écran « Qui regarde ? »).

    Chaque profil possède sa liste, son historique et sa progression.
    ``is_kid`` restreint le catalogue aux classifications d'âge <= PG,
    appliqué côté serveur (voir ``app.profile_utils``).
    """
    __tablename__ = 'profiles'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, index=True)
    name = db.Column(db.String(60), nullable=False)
    avatar = db.Column(db.String(255), default='🙂')
    is_kid = db.Column(db.Boolean, default=False, nullable=False)
    is_default = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow)

    watchlist_items = db.relationship('Watchlist', backref='profile', cascade='all, delete-orphan', lazy='dynamic')
    history_items = db.relationship('WatchHistory', backref='profile', cascade='all, delete-orphan', lazy='dynamic')

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'name': self.name,
            'avatar': self.avatar,
            'is_kid': bool(self.is_kid),
            'is_default': bool(self.is_default),
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }

    def __repr__(self):
        return f'<Profile {self.name} (user {self.user_id})>'


# ===== MOVIES =====

class Genre(db.Model):
    __tablename__ = 'genres'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), unique=True, nullable=False)
    slug = db.Column(db.String(60), unique=True, nullable=False)
    icon = db.Column(db.String(50), default='fa-film')

    def to_dict(self):
        return {'id': self.id, 'name': self.name, 'slug': self.slug, 'icon': self.icon}


class Actor(db.Model):
    __tablename__ = 'actors'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    photo = db.Column(db.String(255), nullable=True)
    bio = db.Column(db.Text, nullable=True)

    def to_dict(self):
        return {'id': self.id, 'name': self.name, 'photo': self.photo}


class Movie(db.Model):
    __tablename__ = 'movies'
    __table_args__ = (
        db.UniqueConstraint('tmdb_id', 'tmdb_media_type', name='uq_movies_tmdb'),
    )

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(255), nullable=False, index=True)
    slug = db.Column(db.String(300), unique=True, nullable=False, index=True)
    original_title = db.Column(db.String(255), nullable=True)
    description = db.Column(db.Text, nullable=True)
    year = db.Column(db.Integer, nullable=False)
    duration = db.Column(db.Integer, nullable=True)  # en minutes
    director = db.Column(db.String(120), nullable=True)
    poster = db.Column(db.String(255), nullable=True)
    backdrop = db.Column(db.String(255), nullable=True)
    trailer_url = db.Column(db.String(255), nullable=True)
    video_file = db.Column(db.String(255), nullable=True)

    # Metadata
    rating = db.Column(db.Float, default=0.0)
    votes_count = db.Column(db.Integer, default=0)
    views_count = db.Column(db.Integer, default=0)
    quality = db.Column(db.String(10), default='HD')  # HD, FHD, 4K
    content_type = db.Column(db.String(20), default='movie')  # movie, series, documentary
    access_type = db.Column(db.String(20), default='free')  # free, premium
    language = db.Column(db.String(10), default='fr')
    subtitles = db.Column(db.String(255), default='fr,en')
    age_rating = db.Column(db.String(10), default='PG')

    # Status
    is_published = db.Column(db.Boolean, default=True)
    is_featured = db.Column(db.Boolean, default=False)
    is_trending = db.Column(db.Boolean, default=False)
    release_date = db.Column(db.Date, nullable=True)

    # Lien TMDB (import admin) : couple (tmdb_id, tmdb_media_type) unique.
    tmdb_id = db.Column(db.Integer, nullable=True, index=True)
    tmdb_media_type = db.Column(db.String(10), nullable=True)  # movie, tv
    tmdb_last_synced_at = db.Column(db.DateTime, nullable=True)

    # Timestamps
    created_at = db.Column(db.DateTime, default=utcnow)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)

    # Relations
    genres = db.relationship('Genre', secondary=movie_genres, backref='movies', lazy='subquery')
    actors = db.relationship('Actor', secondary=movie_actors, backref='movies', lazy='subquery')
    reviews = db.relationship('Review', backref='movie', lazy='dynamic', cascade='all, delete-orphan')
    episodes = db.relationship('Episode', backref='series', lazy='dynamic', cascade='all, delete-orphan')

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.title and not self.slug:
            self.slug = slugify(self.title) + f'-{self.year}' if self.year else slugify(self.title)

    @property
    def duration_formatted(self):
        if not self.duration:
            return 'N/A'
        hours = self.duration // 60
        minutes = self.duration % 60
        if hours:
            return f'{hours}h {minutes:02d}min'
        return f'{minutes}min'

    @property
    def average_rating(self):
        # `rating` stocke la moyenne (cf. seed et add_review) : ne pas re-diviser.
        return round(self.rating or 0, 1)

    def to_dict(self, detail=False):
        data = {
            'id': self.id,
            'title': self.title,
            'slug': self.slug,
            'year': self.year,
            'rating': self.rating,
            'quality': self.quality,
            'access_type': self.access_type,
            'poster': self.poster,
            'content_type': self.content_type,
            'genres': [g.to_dict() for g in self.genres],
            'duration': self.duration_formatted,
            'is_trending': self.is_trending,
            'is_featured': self.is_featured,
            'views_count': self.views_count,
        }
        if detail:
            data.update({
                'original_title': self.original_title,
                'description': self.description,
                'director': self.director,
                'backdrop': self.backdrop,
                'trailer_url': self.trailer_url,
                'actors': [a.to_dict() for a in self.actors],
                'language': self.language,
                'subtitles': self.subtitles.split(',') if self.subtitles else [],
                'age_rating': self.age_rating,
                'release_date': self.release_date.isoformat() if self.release_date else None,
                'votes_count': self.votes_count,
                'created_at': self.created_at.isoformat(),
                'tmdb_id': self.tmdb_id,
                'tmdb_media_type': self.tmdb_media_type,
                'tmdb_last_synced_at': (
                    self.tmdb_last_synced_at.isoformat()
                    if self.tmdb_last_synced_at else None
                ),
            })
        return data

    def __repr__(self):
        return f'<Movie {self.title}>'


class Episode(db.Model):
    __tablename__ = 'episodes'

    id = db.Column(db.Integer, primary_key=True)
    series_id = db.Column(db.Integer, db.ForeignKey('movies.id'), nullable=False)
    season = db.Column(db.Integer, nullable=False)
    episode_number = db.Column(db.Integer, nullable=False)
    title = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text, nullable=True)
    duration = db.Column(db.Integer, nullable=True)
    video_file = db.Column(db.String(255), nullable=True)
    thumbnail = db.Column(db.String(255), nullable=True)
    air_date = db.Column(db.Date, nullable=True)

    def to_dict(self):
        return {
            'id': self.id,
            'season': self.season,
            'episode_number': self.episode_number,
            'title': self.title,
            'description': self.description,
            'duration': self.duration,
            'video_file': self.video_file,
            'thumbnail': self.thumbnail,
        }


# ===== MUSIC =====

class MusicGenre(db.Model):
    __tablename__ = 'music_genre'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), unique=True, nullable=False)
    slug = db.Column(db.String(60), unique=True, nullable=False)

    def to_dict(self):
        return {'id': self.id, 'name': self.name, 'slug': self.slug}


class Artist(db.Model):
    __tablename__ = 'artists'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    slug = db.Column(db.String(150), unique=True, nullable=False)
    bio = db.Column(db.Text, nullable=True)
    photo = db.Column(db.String(255), nullable=True)
    verified = db.Column(db.Boolean, default=False)
    monthly_listeners = db.Column(db.Integer, default=0)

    # Relations
    albums = db.relationship('Album', backref='artist', lazy='dynamic')
    tracks = db.relationship('Track', backref='artist', lazy='dynamic')

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.name and not self.slug:
            self.slug = slugify(self.name)

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'slug': self.slug,
            'photo': self.photo,
            'verified': self.verified,
            'monthly_listeners': self.monthly_listeners,
        }


class Album(db.Model):
    __tablename__ = 'albums'

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(255), nullable=False)
    slug = db.Column(db.String(300), unique=True, nullable=False)
    artist_id = db.Column(db.Integer, db.ForeignKey('artists.id'), nullable=False)
    cover = db.Column(db.String(255), nullable=True)
    release_date = db.Column(db.Date, nullable=True)
    album_type = db.Column(db.String(20), default='album')  # album, single, ep

    tracks = db.relationship('Track', backref='album', lazy='dynamic')

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.title and not self.slug:
            self.slug = slugify(self.title)

    def to_dict(self):
        return {
            'id': self.id,
            'title': self.title,
            'slug': self.slug,
            'cover': self.cover,
            'artist': self.artist.to_dict() if self.artist else None,
            'release_date': self.release_date.isoformat() if self.release_date else None,
            'album_type': self.album_type,
        }


class Track(db.Model):
    __tablename__ = 'tracks'

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(255), nullable=False, index=True)
    slug = db.Column(db.String(300), nullable=False)
    artist_id = db.Column(db.Integer, db.ForeignKey('artists.id'), nullable=False)
    album_id = db.Column(db.Integer, db.ForeignKey('albums.id'), nullable=True)
    cover = db.Column(db.String(255), nullable=True)
    audio_file = db.Column(db.String(255), nullable=True)
    duration = db.Column(db.Integer, default=0)  # en secondes
    track_number = db.Column(db.Integer, default=1)

    # Metadata
    access_type = db.Column(db.String(20), default='free')
    play_count = db.Column(db.Integer, default=0)
    download_count = db.Column(db.Integer, default=0)
    lyrics = db.Column(db.Text, nullable=True)
    is_explicit = db.Column(db.Boolean, default=False)
    is_trending = db.Column(db.Boolean, default=False)
    is_published = db.Column(db.Boolean, default=True)

    # Timestamps
    created_at = db.Column(db.DateTime, default=utcnow)
    release_date = db.Column(db.Date, nullable=True)

    # Relations
    genres = db.relationship('MusicGenre', secondary=music_genres, backref='tracks', lazy='subquery')

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.title and not self.slug:
            self.slug = slugify(self.title)

    @property
    def duration_formatted(self):
        if not self.duration:
            return '0:00'
        minutes = self.duration // 60
        seconds = self.duration % 60
        return f'{minutes}:{seconds:02d}'

    def to_dict(self, detail=False):
        data = {
            'id': self.id,
            'title': self.title,
            'slug': self.slug,
            'artist': self.artist.to_dict() if self.artist else None,
            'cover': self.cover or (self.album.cover if self.album else None),
            'duration': self.duration,
            'duration_formatted': self.duration_formatted,
            'access_type': self.access_type,
            'play_count': self.play_count,
            'is_trending': self.is_trending,
            'is_explicit': self.is_explicit,
            'genres': [g.to_dict() for g in self.genres],
        }
        if detail:
            data.update({
                'album': self.album.to_dict() if self.album else None,
                'lyrics': self.lyrics,
                'download_count': self.download_count,
                'release_date': self.release_date.isoformat() if self.release_date else None,
            })
        return data


# ===== USER INTERACTIONS =====

class Watchlist(db.Model):
    __tablename__ = 'watchlist'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    profile_id = db.Column(db.Integer, db.ForeignKey('profiles.id'), nullable=False, index=True)
    movie_id = db.Column(db.Integer, db.ForeignKey('movies.id'), nullable=True)
    track_id = db.Column(db.Integer, db.ForeignKey('tracks.id'), nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow)

    movie = db.relationship('Movie', backref='in_watchlists')
    track = db.relationship('Track', backref='in_watchlists')

    __table_args__ = (
        db.UniqueConstraint('profile_id', 'movie_id', name='unique_profile_movie'),
        db.UniqueConstraint('profile_id', 'track_id', name='unique_profile_track'),
    )


class Review(db.Model):
    __tablename__ = 'reviews'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    movie_id = db.Column(db.Integer, db.ForeignKey('movies.id'), nullable=False)
    rating = db.Column(db.Float, nullable=False)
    comment = db.Column(db.Text, nullable=True)
    is_approved = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=utcnow)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)

    __table_args__ = (
        db.UniqueConstraint('user_id', 'movie_id', name='unique_user_review'),
    )

    def to_dict(self):
        return {
            'id': self.id,
            'user': {'id': self.user.id, 'username': self.user.username, 'avatar': self.user.avatar} if self.user else None,
            'rating': self.rating,
            'comment': self.comment,
            'created_at': self.created_at.isoformat(),
        }


class WatchHistory(db.Model):
    __tablename__ = 'watch_history'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    movie_id = db.Column(db.Integer, db.ForeignKey('movies.id'), nullable=True)
    track_id = db.Column(db.Integer, db.ForeignKey('tracks.id'), nullable=True)
    progress = db.Column(db.Float, default=0)  # pourcentage 0-100
    position_seconds = db.Column(db.Float, default=0)  # dernière position lue, en secondes
    episode_id = db.Column(db.Integer, db.ForeignKey('episodes.id'), nullable=True)
    profile_id = db.Column(db.Integer, db.ForeignKey('profiles.id'), nullable=False, index=True)
    watched_at = db.Column(db.DateTime, default=utcnow)

    movie = db.relationship('Movie')
    track = db.relationship('Track')
    episode = db.relationship('Episode')


class Playlist(db.Model):
    __tablename__ = 'playlists'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text, nullable=True)
    cover = db.Column(db.String(255), nullable=True)
    is_public = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=utcnow)

    tracks = db.relationship('Track', secondary=playlist_tracks, backref='playlists', lazy='subquery')

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'description': self.description,
            'cover': self.cover,
            'is_public': self.is_public,
            'track_count': len(self.tracks),
            'created_at': self.created_at.isoformat(),
        }


# ===== PAYMENTS =====

class Payment(db.Model):
    __tablename__ = 'payments'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    stripe_payment_id = db.Column(db.String(255), nullable=True)
    amount = db.Column(db.Float, nullable=False)
    currency = db.Column(db.String(10), default='eur')
    plan = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(20), default='pending')  # pending, completed, failed, refunded
    created_at = db.Column(db.DateTime, default=utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'amount': self.amount,
            'currency': self.currency,
            'plan': self.plan,
            'status': self.status,
            'created_at': self.created_at.isoformat(),
        }


# ===== TOKEN BLACKLIST =====

class TokenBlacklist(db.Model):
    __tablename__ = 'token_blacklist'

    id = db.Column(db.Integer, primary_key=True)
    jti = db.Column(db.String(36), nullable=False, index=True)
    token_type = db.Column(db.String(10), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow)
    expires_at = db.Column(db.DateTime, nullable=False)


# ===== ANALYTICS =====

class SiteStats(db.Model):
    __tablename__ = 'site_stats'

    id = db.Column(db.Integer, primary_key=True)
    date = db.Column(db.Date, unique=True, nullable=False)
    total_views = db.Column(db.Integer, default=0)
    unique_visitors = db.Column(db.Integer, default=0)
    new_users = db.Column(db.Integer, default=0)
    new_subscriptions = db.Column(db.Integer, default=0)
    revenue = db.Column(db.Float, default=0.0)
