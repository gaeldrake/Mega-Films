"""Base commune aux clients d'API externes.

Cache mémoire à TTL, limitation de débit (quota auto-imposé, fenêtre
glissante d'une minute) et exceptions typées. Aucun de ces mécanismes ne
dépend d'un service précis : TMDB (ici), TheIntroDB, OpenSubtitles et
Trakt (phases suivantes) partagent la même base.
"""

import threading
import time
from collections import deque


class IntegrationError(Exception):
    """Erreur d'intégration générique (code stable exposé à l'API)."""

    code = 'integration_error'

    def __init__(self, message=None, code=None, retry_after=None):
        super().__init__(message or self.__class__.__name__)
        if code:
            self.code = code
        self.retry_after = retry_after


class IntegrationNotConfigured(IntegrationError):
    """Service non configuré (aucune clé dans backend/.env)."""

    code = 'not_configured'


class IntegrationUnavailable(IntegrationError):
    """Service injoignable, en erreur, ou quota auto-imposé atteint."""

    code = 'unavailable'


class IntegrationNotFound(IntegrationError):
    """Ressource introuvable côté service externe."""

    code = 'not_found'


class TtlCache:
    """Cache mémoire simple avec expiration par entrée."""

    def __init__(self, ttl_seconds=3600, clock=None):
        self._ttl = max(0, int(ttl_seconds))
        self._clock = clock or time.monotonic
        self._lock = threading.Lock()
        self._store = {}

    def get(self, key):
        if self._ttl <= 0:
            return None
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            value, expires_at = entry
            if self._clock() >= expires_at:
                del self._store[key]
                return None
            return value

    def set(self, key, value):
        if self._ttl <= 0:
            return
        with self._lock:
            self._store[key] = (value, self._clock() + self._ttl)

    def clear(self):
        with self._lock:
            self._store.clear()


class QuotaLimiter:
    """Limiteur de débit auto-imposé (fenêtre glissante de 60 secondes).

    Évite de marteler un service externe : au-delà du quota configuré,
    ``acquire()`` lève ``IntegrationUnavailable`` (code ``quota_exceeded``)
    sans émettre d'appel réseau.
    """

    WINDOW_SECONDS = 60

    def __init__(self, max_per_minute=60, clock=None):
        self._max = max(1, int(max_per_minute))
        self._clock = clock or time.monotonic
        self._lock = threading.Lock()
        self._timestamps = deque()

    def acquire(self):
        now = self._clock()
        with self._lock:
            cutoff = now - self.WINDOW_SECONDS
            while self._timestamps and self._timestamps[0] <= cutoff:
                self._timestamps.popleft()
            if len(self._timestamps) >= self._max:
                retry_after = int(self.WINDOW_SECONDS - (now - self._timestamps[0])) + 1
                raise IntegrationUnavailable(
                    'Quota d\'appels au service externe atteint, réessayez plus tard.',
                    code='quota_exceeded',
                    retry_after=max(1, retry_after),
                )
            self._timestamps.append(now)
