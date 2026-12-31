"""API admin TMDB : recherche, aperçu comparatif et import sans écrasement.

Toutes les routes exigent un compte administrateur (session ou JWT).
TMDB n'est appelé que depuis le backend (clés dans ``backend/.env``) ;
si le service est absent ou en panne, les routes répondent 503 avec un
code stable — le reste du site n'est jamais bloqué.

Import sans écrasement des modifications locales :
- un champ local vide est rempli par défaut ;
- un champ local déjà rempli n'est remplacé que si l'administrateur le
  coche explicitement (``overwrite_fields`` dans ``POST /import``).
"""

from flask import Blueprint, current_app, jsonify, request
from slugify import slugify
from sqlalchemy.exc import IntegrityError

from ..extensions import db
from ..integrations.base import (
    IntegrationError,
    IntegrationNotConfigured,
    IntegrationNotFound,
    IntegrationUnavailable,
)
from ..integrations.tmdb import ATTRIBUTION, TmdbClient
from ..middleware.decorators import admin_required
from ..models import Genre, Movie
from ..utils.dates import utcnow

tmdb_admin_api = Blueprint('tmdb_admin_api', __name__)

FIELD_LABELS = {
    'title': 'Titre',
    'original_title': 'Titre original',
    'description': 'Synopsis',
    'year': 'Année',
    'duration': 'Durée (minutes)',
    'poster': 'Affiche',
    'backdrop': 'Image de fond',
    'rating': 'Note TMDB',
    'votes_count': 'Nombre de votes',
    'release_date': 'Date de sortie',
    'language': 'Langue originale',
    'genres': 'Genres',
}
MAPPABLE_FIELDS = [f for f in FIELD_LABELS if f != 'genres']


def get_tmdb_client():
    """Client TMDB configuré depuis l'environnement Flask.

    ``TMDB_CLIENT`` (config) permet aux tests d'injecter un faux client ;
    en production cette clé n'est jamais définie.
    """
    override = current_app.config.get('TMDB_CLIENT')
    if override is not None:
        return override
    config = current_app.config
    return TmdbClient(
        api_key=config.get('TMDB_API_KEY'),
        access_token=config.get('TMDB_ACCESS_TOKEN'),
        base_url=config.get('TMDB_BASE_URL'),
        image_base_url=config.get('TMDB_IMAGE_BASE_URL'),
        language=config.get('TMDB_LANGUAGE'),
        timeout=config.get('TMDB_TIMEOUT_SECONDS', 5),
        cache_ttl=config.get('TMDB_CACHE_TTL_SECONDS', 3600),
        max_requests_per_minute=config.get('TMDB_MAX_REQUESTS_PER_MINUTE', 60),
    )


# --------------------------------------------------------------------- utils

def _success(data, status_code=200, **extra):
    payload = {'status': 'success', 'data': data, 'attribution': ATTRIBUTION}
    payload.update(extra)
    return jsonify(payload), status_code


def _integration_error(exc):
    if isinstance(exc, IntegrationNotFound):
        status_code = 404
    elif isinstance(exc, (IntegrationNotConfigured, IntegrationUnavailable)):
        status_code = 503
    else:
        status_code = 400
    payload = {
        'status': 'error',
        'code': getattr(exc, 'code', 'integration_error'),
        'message': str(exc),
        'attribution': ATTRIBUTION,
    }
    if getattr(exc, 'retry_after', None):
        payload['retry_after'] = exc.retry_after
    return jsonify(payload), status_code


def _bad_request(message, code='invalid_request'):
    return jsonify({
        'status': 'error',
        'code': code,
        'message': message,
        'attribution': ATTRIBUTION,
    }), 400


def _unprocessable(message, code='tmdb_incomplete'):
    return jsonify({
        'status': 'error',
        'code': code,
        'message': message,
        'attribution': ATTRIBUTION,
    }), 422


def _serialize(value):
    if hasattr(value, 'isoformat'):
        return value.isoformat()
    return value


def _is_empty(value):
    return value is None or value == '' or value == [] or value == 0


def _values_equal(left, right):
    if isinstance(left, float) or isinstance(right, float):
        try:
            return float(left or 0) == float(right or 0)
        except (TypeError, ValueError):
            return False
    return left == right


def _find_existing(tmdb_id, media_type, movie_id=None):
    movie = Movie.query.filter_by(
        tmdb_id=tmdb_id, tmdb_media_type=media_type
    ).first()
    if movie is None and movie_id:
        movie = db.session.get(Movie, movie_id)
    return movie


def _build_preview(details, existing):
    fields = []
    for field in FIELD_LABELS:
        incoming = details.get(field)
        if existing is None:
            current = [] if field == 'genres' else None
            state = 'create'
            default_apply = not _is_empty(incoming)
        else:
            current = (
                [genre.name for genre in existing.genres]
                if field == 'genres'
                else getattr(existing, field)
            )
            if _values_equal(current, incoming):
                state = 'same'
                default_apply = False
            elif _is_empty(current):
                state = 'fill'
                default_apply = True
            else:
                state = 'keep'
                default_apply = False
        fields.append({
            'field': field,
            'label': FIELD_LABELS[field],
            'current': _serialize(current),
            'incoming': _serialize(incoming),
            'state': state,
            'default_apply': default_apply,
            'can_overwrite': existing is not None and state == 'keep',
        })
    return {
        'tmdb_id': details.get('tmdb_id'),
        'media_type': details.get('media_type'),
        'content_type': details.get('content_type'),
        'imdb_id': details.get('imdb_id'),
        'number_of_seasons': details.get('number_of_seasons'),
        'existing_movie': (
            {
                'id': existing.id,
                'title': existing.title,
                'slug': existing.slug,
            }
            if existing is not None
            else None
        ),
        'fields': fields,
    }


def _get_or_create_genre(name):
    name = (name or '').strip()[:50]
    if not name:
        return None
    genre = Genre.query.filter_by(name=name).first()
    if genre is None:
        slug = slugify(name)[:60] or 'genre'
        genre = Genre.query.filter_by(slug=slug).first()
    if genre is None:
        genre = Genre(name=name, slug=slugify(name)[:60] or 'genre')
        db.session.add(genre)
        db.session.flush()
    return genre


def _apply_genres(movie, names, replace=False):
    if replace:
        movie.genres = []
    for name in names or []:
        genre = _get_or_create_genre(name)
        if genre is not None and genre not in movie.genres:
            movie.genres.append(genre)


# -------------------------------------------------------------------- routes

@tmdb_admin_api.route('/status', methods=['GET'])
@admin_required
def tmdb_status():
    """État de l'intégration (jamais la clé)."""
    return _success(get_tmdb_client().status())


@tmdb_admin_api.route('/search', methods=['GET'])
@admin_required
def tmdb_search():
    query = (request.args.get('q') or '').strip()
    if not query:
        return _bad_request('Paramètre q requis.', code='invalid_query')
    media_type = request.args.get('type', 'movie')
    page = request.args.get('page', 1, type=int) or 1
    year = request.args.get('year', type=int)
    try:
        data = get_tmdb_client().search(
            query, media_type=media_type, page=max(1, page), year=year
        )
    except IntegrationError as exc:
        return _integration_error(exc)
    return _success(data)


@tmdb_admin_api.route('/preview/<int:tmdb_id>', methods=['GET'])
@admin_required
def tmdb_preview(tmdb_id):
    media_type = request.args.get('type', 'movie')
    movie_id = request.args.get('movie_id', type=int)
    try:
        details = get_tmdb_client().details(tmdb_id, media_type=media_type)
    except IntegrationError as exc:
        return _integration_error(exc)
    existing = _find_existing(details.get('tmdb_id'), details.get('media_type'), movie_id)
    return _success(_build_preview(details, existing))


@tmdb_admin_api.route('/import', methods=['POST'])
@admin_required
def tmdb_import():
    data = request.get_json(silent=True) or {}
    try:
        tmdb_id = int(data.get('tmdb_id'))
    except (TypeError, ValueError):
        return _bad_request('tmdb_id entier requis.')
    media_type = data.get('media_type') or data.get('type') or 'movie'
    if media_type not in ('movie', 'tv'):
        return _bad_request('media_type invalide (movie ou tv attendu).',
                            code='invalid_media_type')
    overwrite = data.get('overwrite_fields') or []
    if not isinstance(overwrite, list):
        return _bad_request('overwrite_fields doit être une liste.')
    overwrite = {str(field) for field in overwrite}
    movie_id = data.get('movie_id')

    try:
        details = get_tmdb_client().details(tmdb_id, media_type=media_type)
    except IntegrationError as exc:
        return _integration_error(exc)

    existing = _find_existing(
        details.get('tmdb_id'), details.get('media_type'), movie_id
    )
    applied_fields = []
    skipped_fields = []
    created = existing is None

    if created:
        if not details.get('title') or not details.get('year'):
            return _unprocessable(
                'TMDB ne fournit ni titre ni année pour ce contenu : import refusé.'
            )
        movie_kwargs = {
            field: details.get(field)
            for field in MAPPABLE_FIELDS
            if details.get(field) is not None
        }
        movie_kwargs['description'] = details.get('description') or ''
        movie_kwargs['content_type'] = details.get('content_type') or 'movie'
        movie_kwargs['access_type'] = (
            data.get('access_type')
            if data.get('access_type') in ('free', 'premium')
            else 'free'
        )
        movie_kwargs['is_published'] = data.get('is_published') is True
        if not movie_kwargs.get('language'):
            movie_kwargs['language'] = 'fr'
        movie = Movie(**movie_kwargs)
        candidate_slug = slugify(movie.title) + f'-{movie.year}'
        if Movie.query.filter_by(slug=candidate_slug).first():
            movie.slug = f'{candidate_slug}-tmdb{tmdb_id}'
        db.session.add(movie)
        db.session.flush()
        _apply_genres(movie, details.get('genres'), replace=False)
        applied_fields = [
            field for field in FIELD_LABELS
            if not _is_empty(details.get(field))
        ]
    else:
        movie = existing
        for field in MAPPABLE_FIELDS:
            incoming = details.get(field)
            if _is_empty(incoming):
                continue
            current = getattr(movie, field)
            if _values_equal(current, incoming):
                continue
            if _is_empty(current) or field in overwrite:
                setattr(movie, field, incoming)
                applied_fields.append(field)
            else:
                skipped_fields.append(field)
        incoming_genres = details.get('genres') or []
        current_genres = [genre.name for genre in movie.genres]
        if incoming_genres and not _values_equal(current_genres, incoming_genres):
            if 'genres' in overwrite:
                _apply_genres(movie, incoming_genres, replace=True)
                applied_fields.append('genres')
            elif not current_genres:
                _apply_genres(movie, incoming_genres, replace=False)
                applied_fields.append('genres')
            else:
                skipped_fields.append('genres')

    movie.tmdb_id = details.get('tmdb_id')
    movie.tmdb_media_type = details.get('media_type')
    movie.tmdb_last_synced_at = utcnow()
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({
            'status': 'error',
            'code': 'tmdb_conflict',
            'message': 'Un film lié à ce contenu TMDB existe déjà.',
            'attribution': ATTRIBUTION,
        }), 409

    return _success(
        {
            'movie': movie.to_dict(detail=True),
            'created': created,
            'applied_fields': applied_fields,
            'skipped_fields': skipped_fields,
            'tmdb': {
                'tmdb_id': movie.tmdb_id,
                'media_type': movie.tmdb_media_type,
                'imdb_id': details.get('imdb_id'),
            },
        },
        status_code=201 if created else 200,
    )
