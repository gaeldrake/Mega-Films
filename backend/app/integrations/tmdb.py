"""Client TMDB (The Movie Database) — import admin uniquement.

Les clés (``TMDB_ACCESS_TOKEN`` v4 Bearer ou ``TMDB_API_KEY`` v3) ne
vivent que dans ``backend/.env`` : elles ne sont jamais renvoyées au
frontend (voir ``status()``), jamais mises dans les réponses d'API.

Conditions TMDB actuelles (vérifiées dans developer.themoviedb.org) :
attribution obligatoire avec la mention « not endorsed or certified »,
pas de quota strict mais une limite haute par IP (HTTP 429 à respecter :
notre ``QuotaLimiter`` interne reste très en dessous), et accord commercial
séparé requis pour tout usage commercial.
"""

import re
from datetime import datetime

import requests

from .base import (
    IntegrationError,
    IntegrationNotConfigured,
    IntegrationNotFound,
    IntegrationUnavailable,
    QuotaLimiter,
    TtlCache,
)

ATTRIBUTION_TEXT = (
    'This product uses the TMDB API but is not endorsed or certified by TMDB.'
)
ATTRIBUTION_URL = 'https://www.themoviedb.org/'
ATTRIBUTION = {'text': ATTRIBUTION_TEXT, 'url': ATTRIBUTION_URL}

_YEAR_RE = re.compile(r'^(\d{4})')


def _parse_year(date_str):
    match = _YEAR_RE.match(date_str or '')
    return int(match.group(1)) if match else None


def _parse_date(date_str):
    try:
        return datetime.strptime(date_str or '', '%Y-%m-%d').date()
    except (TypeError, ValueError):
        return None


class TmdbClient:
    """Client lecture seule de l'API TMDB v3, avec cache et quota."""

    def __init__(
        self,
        api_key=None,
        access_token=None,
        base_url='https://api.themoviedb.org/3',
        image_base_url='https://image.tmdb.org/t/p',
        language='fr-FR',
        timeout=5,
        cache_ttl=3600,
        max_requests_per_minute=60,
        session=None,
    ):
        self._api_key = (api_key or '').strip()
        self._access_token = (access_token or '').strip()
        self._base_url = (base_url or 'https://api.themoviedb.org/3').rstrip('/')
        self._image_base_url = (image_base_url or 'https://image.tmdb.org/t/p').rstrip('/')
        self._language = language or 'fr-FR'
        self._timeout = float(timeout) if timeout else 5.0
        self._session = session if session is not None else requests.Session()
        self._cache = TtlCache(cache_ttl)
        self._quota = QuotaLimiter(max_requests_per_minute)

    @property
    def enabled(self):
        return bool(self._api_key or self._access_token)

    def status(self):
        """État de configuration — ne contient jamais la clé."""
        return {
            'service': 'tmdb',
            'enabled': self.enabled,
            'configured': self.enabled,
            'attribution': dict(ATTRIBUTION),
        }

    def image_url(self, path, size='w500'):
        if not path:
            return None
        return f'{self._image_base_url}/{size}{path}'

    # ------------------------------------------------------------------ API

    def search(self, query, media_type='movie', page=1, year=None):
        """Recherche TMDB normalisée (films ou séries)."""
        media_type = self._validate_media_type(media_type)
        params = {
            'query': query,
            'language': self._language,
            'page': page,
            'include_adult': 'false',
        }
        if year:
            params['year' if media_type == 'movie' else 'first_air_date_year'] = year
        data = self._get(f'/search/{media_type}', params)
        results = data.get('results') or []
        return {
            'page': data.get('page', page),
            'total_pages': data.get('total_pages'),
            'total_results': data.get('total_results'),
            'results': [self._normalize_search_item(item, media_type) for item in results],
        }

    def details(self, tmdb_id, media_type='movie'):
        """Détail TMDB mappé sur les champs locaux du modèle ``Movie``."""
        media_type = self._validate_media_type(media_type)
        data = self._get(
            f'/{media_type}/{int(tmdb_id)}',
            {'language': self._language, 'append_to_response': 'external_ids'},
        )
        return self._normalize_details(data, media_type)

    # -------------------------------------------------------------- interne

    @staticmethod
    def _validate_media_type(media_type):
        if media_type not in ('movie', 'tv'):
            raise IntegrationError(
                'Type TMDB invalide (movie ou tv attendu).',
                code='invalid_media_type',
            )
        return media_type

    def _get(self, path, params):
        if not self.enabled:
            raise IntegrationNotConfigured(
                'TMDB non configurée : renseignez TMDB_ACCESS_TOKEN ou '
                'TMDB_API_KEY dans backend/.env.',
                code='tmdb_not_configured',
            )
        params = dict(params)
        headers = {'Accept': 'application/json'}
        if self._access_token:
            headers['Authorization'] = f'Bearer {self._access_token}'
        cache_key = (path, tuple(sorted((k, str(v)) for k, v in params.items())))
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached
        if not self._access_token:
            params['api_key'] = self._api_key

        self._quota.acquire()
        try:
            response = self._session.get(
                f'{self._base_url}{path}',
                params=params,
                headers=headers,
                timeout=self._timeout,
            )
        except requests.RequestException as exc:
            raise IntegrationUnavailable(
                'TMDB injoignable (réseau ou délai dépassé).',
                code='tmdb_unavailable',
            ) from exc

        status = response.status_code
        if status == 200:
            try:
                payload = response.json()
            except ValueError as exc:
                raise IntegrationUnavailable(
                    'Réponse TMDB illisible.',
                    code='tmdb_unavailable',
                ) from exc
            self._cache.set(cache_key, payload)
            return payload
        if status in (401, 403):
            raise IntegrationUnavailable(
                'Clé TMDB invalide ou refusée (vérifiez backend/.env).',
                code='tmdb_invalid_credentials',
            )
        if status == 404:
            raise IntegrationNotFound('Contenu introuvable sur TMDB.')
        if status == 429:
            retry_after = None
            try:
                retry_after = int((response.headers or {}).get('Retry-After'))
            except (TypeError, ValueError):
                retry_after = 60
            raise IntegrationUnavailable(
                'TMDB : limite de débit atteinte (429), réessayez plus tard.',
                code='tmdb_rate_limited',
                retry_after=retry_after,
            )
        raise IntegrationUnavailable(
            f'TMDB a renvoyé une erreur (HTTP {status}).',
            code='tmdb_unavailable',
        )

    def _normalize_search_item(self, item, media_type):
        date_str = item.get('release_date') or item.get('first_air_date') or ''
        return {
            'tmdb_id': item.get('id'),
            'media_type': media_type,
            'title': item.get('title') or item.get('name') or '',
            'original_title': item.get('original_title') or item.get('original_name') or '',
            'year': _parse_year(date_str),
            'overview': item.get('overview') or '',
            'poster_url': self.image_url(item.get('poster_path'), 'w500'),
            'backdrop_url': self.image_url(item.get('backdrop_path'), 'w1280'),
            'vote_average': item.get('vote_average'),
        }

    def _normalize_details(self, data, media_type):
        is_tv = media_type == 'tv'
        date_str = data.get('first_air_date') if is_tv else data.get('release_date')
        duration = None
        if is_tv:
            runtimes = data.get('episode_run_time') or []
            duration = runtimes[0] if runtimes else None
        else:
            duration = data.get('runtime')
        external_ids = data.get('external_ids') or {}
        return {
            'tmdb_id': data.get('id'),
            'media_type': media_type,
            'content_type': 'series' if is_tv else 'movie',
            'title': data.get('name') if is_tv else data.get('title'),
            'original_title': (
                data.get('original_name') if is_tv else data.get('original_title')
            ),
            'description': data.get('overview') or '',
            'year': _parse_year(date_str),
            'release_date': _parse_date(date_str),
            'duration': duration,
            'poster': self.image_url(data.get('poster_path'), 'w500'),
            'backdrop': self.image_url(data.get('backdrop_path'), 'w1280'),
            'rating': data.get('vote_average'),
            'votes_count': data.get('vote_count'),
            'language': ((data.get('original_language') or '')[:10] or None),
            'genres': [
                genre.get('name')
                for genre in (data.get('genres') or [])
                if genre and genre.get('name')
            ],
            'imdb_id': data.get('imdb_id') or external_ids.get('imdb_id'),
            'number_of_seasons': data.get('number_of_seasons') if is_tv else None,
        }
