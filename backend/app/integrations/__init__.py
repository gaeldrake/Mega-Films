"""Intégrations de services externes (un module par service).

Chaque client est optionnel : sans clé configurée dans ``backend/.env``
ou si le service est en panne, il lève des exceptions typées
(``IntegrationNotConfigured`` / ``IntegrationUnavailable``) que les routes
traduisent en réponses 503 — le site continue de fonctionner.
"""

from .base import (
    IntegrationError,
    IntegrationNotConfigured,
    IntegrationNotFound,
    IntegrationUnavailable,
    QuotaLimiter,
    TtlCache,
)

__all__ = [
    'IntegrationError',
    'IntegrationNotConfigured',
    'IntegrationNotFound',
    'IntegrationUnavailable',
    'QuotaLimiter',
    'TtlCache',
]
