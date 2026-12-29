"""Endpoints publics : jeton CSRF/config et compteurs de la page d'accueil.

Ces routes exposent en JSON les mêmes valeurs que le context processor
Jinja (``app_name``, ``current_year``, ``stripe_key``) et les comptages
effectués par ``main.index`` — aucune logique métier nouvelle.
"""

import datetime

from flask import Blueprint, current_app, jsonify
from flask_wtf.csrf import generate_csrf

from ..models import Movie, Track, Artist

public_api = Blueprint('public_api', __name__)


@public_api.route('/csrf', methods=['GET'])
def get_csrf_token():
    """Jeton CSRF + configuration publique de l'application.

    Le frontend séparé appelle cette route avant toute écriture : la
    réponse pose le cookie de session lié au jeton, puis chaque écriture
    faite avec un cookie doit renvoyer le jeton en ``X-CSRFToken``.
    ``stripe_key`` est la clé *publiable* (celle rendue dans les pages).
    """
    return jsonify({
        'status': 'success',
        'csrf_token': generate_csrf(),
        'app_name': current_app.config.get('APP_NAME', 'StreamVault'),
        'current_year': datetime.datetime.now().year,
        'stripe_key': current_app.config.get('STRIPE_PUBLISHABLE_KEY', '') or '',
    }), 200


@public_api.route('/home/stats', methods=['GET'])
def get_home_stats():
    """Compteurs de la page d'accueil — mêmes requêtes que ``main.index``."""
    return jsonify({
        'status': 'success',
        'data': {
            'movies': Movie.query.filter_by(is_published=True).count(),
            'tracks': Track.query.filter_by(is_published=True).count(),
            'artists': Artist.query.count(),
        },
    }), 200
