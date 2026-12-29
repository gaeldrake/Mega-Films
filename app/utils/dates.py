"""Utilitaires de dates.

Remplace ``datetime.utcnow()`` (déprécié en Python 3.12+) tout en
conservant des datetimes *naïfs* en UTC, compatibles avec les colonnes
``db.DateTime`` existantes (SQLite/PostgreSQL sans timezone).
"""

from datetime import datetime, timezone


def utcnow():
    """Retourne la date/heure UTC actuelle (naïve, sans tzinfo)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def now_utc():
    """Retourne la date/heure UTC actuelle (aware, avec tzinfo)."""
    return datetime.now(timezone.utc)
