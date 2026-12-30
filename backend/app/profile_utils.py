"""Profils de visionnage : limites par plan, profil actif, filtrage enfant.

Le profil actif est résolu dans cet ordre :
1. en-tête ``X-Profile-Id`` (clients JWT/API) ;
2. session Flask (``profile_id`` + ``profile_user_id``, posés à la sélection) ;
3. profil par défaut de l'utilisateur (créé paresseusement si absent).

Le filtrage enfant est appliqué côté serveur : un profil ``is_kid`` ne voit
que les titres dont la classification d'âge (``Movie.age_rating``) a un rang
<= ``KID_MAX_RANK`` (équivalent PG inclus).
"""

import re

from flask import request, session

from .extensions import db
from .models import Profile

# Nombre de profils autorisé par offre (page tarifs : family = 6 profils).
PROFILE_LIMITS = {'free': 1, 'premium': 1, 'family': 6}

DEFAULT_AVATAR = '🙂'

# Rang maximal accessible à un profil enfant (PG et en dessous).
KID_MAX_RANK = 1

_AGE_RANKS = {
    'G': 0, 'TP': 0, 'TOUS PUBLICS': 0, 'TOUT PUBLIC': 0, 'U': 0,
    'TV-Y': 0, 'TV-Y7': 0, 'TV-G': 0, '0+': 0, '3+': 0, '6+': 0, '7+': 0,
    'PG': 1, 'TV-PG': 1, '9+': 1, '10+': 1,
    'PG-13': 2, '12+': 2, '13+': 2, '12 ANS': 2, '13 ANS': 2,
    'R': 3, '14+': 3, '15+': 3, '16+': 3, '17+': 3, 'TV-14': 3,
    'NC-17': 4, 'TV-MA': 4, '18+': 4, 'X': 4,
}


def profile_limit_for_plan(plan):
    """Nombre maximal de profils pour un plan (1 si inconnu)."""
    return PROFILE_LIMITS.get(plan or 'free', 1)


def age_rank(age_rating):
    """Rang d'une classification d'âge (0 = tout public … 4 = adulte).

    Valeur vide/absente : rang 1 (PG, la valeur par défaut des titres).
    Valeur numérique (« 12+ », « 16 ans »…) : convertie par paliers.
    Valeur inconnue : rang 4 (fail-closed pour les profils enfants).
    """
    if not age_rating:
        return 1
    normalized = ' '.join(str(age_rating).strip().upper().split())
    if normalized in _AGE_RANKS:
        return _AGE_RANKS[normalized]
    match = re.search(r'\d+', normalized)
    if match:
        years = int(match.group())
        if years <= 10:
            return 1
        if years <= 13:
            return 2
        if years <= 17:
            return 3
        return 4
    return 4


def ensure_default_profile(user):
    """Retourne le profil par défaut de l'utilisateur (créé si absent)."""
    if user is None:
        return None
    profiles = Profile.query.filter_by(user_id=user.id).order_by(Profile.id).all()
    if not profiles:
        profile = Profile(
            user_id=user.id,
            name=user.username,
            avatar=DEFAULT_AVATAR,
            is_kid=False,
            is_default=True,
        )
        db.session.add(profile)
        db.session.commit()
        return profile
    for profile in profiles:
        if profile.is_default:
            return profile
    return profiles[0]


def _profile_from_session(user):
    profile_id = session.get('profile_id')
    if not profile_id or session.get('profile_user_id') != user.id:
        return None
    try:
        profile_id = int(profile_id)
    except (TypeError, ValueError):
        return None
    return Profile.query.filter_by(id=profile_id, user_id=user.id).first()


def _profile_from_header(user):
    raw = request.headers.get('X-Profile-Id', '')
    if not raw:
        return None
    try:
        profile_id = int(raw)
    except (TypeError, ValueError):
        return None
    return Profile.query.filter_by(id=profile_id, user_id=user.id).first()


def get_active_profile(user):
    """Profil actif pour l'utilisateur donné (None si visiteur)."""
    if user is None:
        return None
    return (
        _profile_from_header(user)
        or _profile_from_session(user)
        or ensure_default_profile(user)
    )


def set_active_profile(user, profile):
    """Mémorise le profil choisi dans la session du navigateur."""
    session['profile_id'] = profile.id
    session['profile_user_id'] = user.id
    session.modified = True


def clear_active_profile():
    session.pop('profile_id', None)
    session.pop('profile_user_id', None)
    session.modified = True


def is_kid_blocked(profile, movie):
    """True si le profil enfant ne doit pas voir ce titre."""
    return bool(
        profile is not None
        and profile.is_kid
        and age_rank(movie.age_rating) > KID_MAX_RANK
    )


def filter_movies_for_profile(movies, profile):
    """Filtre une liste de titres pour un profil enfant (sinon inchangée)."""
    if profile is None or not profile.is_kid:
        return movies
    return [m for m in movies if age_rank(m.age_rating) <= KID_MAX_RANK]
