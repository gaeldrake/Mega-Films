"""Routes d'authentification."""

from flask import Blueprint, request, jsonify, render_template, redirect, url_for, flash
from flask_jwt_extended import (
    create_access_token,
    jwt_required, get_jwt_identity, get_jwt,
    set_access_cookies, set_refresh_cookies, unset_jwt_cookies
)
from flask_login import login_user, logout_user, current_user
from ..services.auth_service import AuthService
from ..services.email_service import EmailService
from ..models import User
from ..extensions import db, limiter
from ..middleware.decorators import session_or_jwt_required, get_auth_user

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/login', methods=['GET'])
def login_page():
    """Affiche la page de connexion."""
    if current_user.is_authenticated:
        return redirect(url_for('main.index'))
    return render_template('login.html')


@auth_bp.route('/api/register', methods=['POST'])
@limiter.limit("5 per minute")
def api_register():
    """API: Inscription d'un nouvel utilisateur."""
    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Données manquantes'}), 400

    username = data.get('username', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    user, message = AuthService.register(username, email, password)

    if not user:
        return jsonify({'status': 'error', 'message': message}), 400

    # Envoyer email de bienvenue
    try:
        EmailService.send_welcome(user)
    except Exception:
        pass

    # Générer les tokens + ouvrir la session navigateur (cohérence login/register)
    access_token, refresh_token, _ = AuthService.login(email, password)
    login_user(user)

    response = jsonify({
        'status': 'success',
        'message': 'Inscription réussie !',
        'user': user.to_dict(include_private=True),
        'access_token': access_token,
        'refresh_token': refresh_token,
    })

    set_access_cookies(response, access_token)
    set_refresh_cookies(response, refresh_token)

    return response, 201


@auth_bp.route('/api/login', methods=['POST'])
@limiter.limit("10 per minute")
def api_login():
    """API: Connexion d'un utilisateur."""
    data = request.get_json()
    if not data:
        return jsonify({'status': 'error', 'message': 'Données manquantes'}), 400

    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    remember = data.get('remember', False)

    access_token, refresh_token, message = AuthService.login(email, password)

    if not access_token:
        return jsonify({'status': 'error', 'message': message}), 401

    user = User.query.filter_by(email=email).first()

    # Login Flask-Login pour les sessions de pages
    login_user(user, remember=remember)

    response = jsonify({
        'status': 'success',
        'message': message,
        'user': user.to_dict(include_private=True),
        'access_token': access_token,
        'refresh_token': refresh_token,
    })

    set_access_cookies(response, access_token)
    set_refresh_cookies(response, refresh_token)

    return response, 200


@auth_bp.route('/api/logout', methods=['POST'])
@session_or_jwt_required
def api_logout():
    # Révoquer le JWT access s'il est présent (header Bearer ou cookie)
    try:
        from flask_jwt_extended import verify_jwt_in_request
        verify_jwt_in_request(optional=True)
        payload = get_jwt()
        if payload and payload.get('jti'):
            AuthService.logout(payload['jti'], payload['sub'], payload.get('type', 'access'))
    except Exception:
        pass  # session seule : rien à révoquer côté JWT

    logout_user()
    response = jsonify({'status': 'success', 'message': 'Déconnecté'})
    unset_jwt_cookies(response)
    return response, 200


@auth_bp.route('/api/refresh', methods=['POST'])
@jwt_required(refresh=True)
def api_refresh():
    """API: Rafraîchir le token d'accès."""
    user_id = get_jwt_identity()
    user = db.session.get(User, int(user_id)) if user_id is not None else None

    if not user:
        return jsonify({'status': 'error', 'message': 'Utilisateur non trouvé'}), 404

    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={
            'username': user.username,
            'plan': user.plan,
            'is_admin': user.is_admin,
        }
    )

    response = jsonify({
        'status': 'success',
        'access_token': access_token
    })
    set_access_cookies(response, access_token)

    return response, 200


@auth_bp.route('/api/me', methods=['GET'])
@session_or_jwt_required
def api_me():
    """API: Récupérer le profil de l'utilisateur connecté."""
    user = get_auth_user()

    if not user:
        return jsonify({'status': 'error', 'message': 'Utilisateur non trouvé'}), 404

    return jsonify({
        'status': 'success',
        'user': user.to_dict(include_private=True)
    }), 200


@auth_bp.route('/api/forgot-password', methods=['POST'])
@limiter.limit("3 per hour")
def api_forgot_password():
    """API: Demande de réinitialisation du mot de passe."""
    data = request.get_json()
    email = data.get('email', '').strip().lower()

    success, token = AuthService.request_password_reset(email)
    if success:
        user = User.query.filter_by(email=email).first()
        EmailService.send_password_reset(user, token)

    # Toujours retourner succès pour ne pas révéler si l'email existe
    return jsonify({
        'status': 'success',
        'message': 'Si un compte existe, un email de réinitialisation a été envoyé.'
    }), 200


@auth_bp.route('/api/reset-password', methods=['POST'])
def api_reset_password():
    """API: Réinitialisation du mot de passe."""
    data = request.get_json()
    token = data.get('token', '')
    new_password = data.get('password', '')

    success, message = AuthService.reset_password(token, new_password)

    if not success:
        return jsonify({'status': 'error', 'message': message}), 400

    return jsonify({'status': 'success', 'message': message}), 200


@auth_bp.route('/api/verify', methods=['POST'])
def api_verify_email():
    """API: Vérification de l'email via jeton (JSON).

    Même logique que la route lien ``/auth/verify/<token>`` ci-dessous
    (``AuthService.verify_email``), sans flash ni redirection — pour la
    future page frontend qui consommera le lien de l'e-mail de bienvenue.
    """
    data = request.get_json(silent=True) or {}
    token = data.get('token', '')

    success, message = AuthService.verify_email(token)

    if not success:
        return jsonify({'status': 'error', 'message': message}), 400

    return jsonify({'status': 'success', 'message': message}), 200


@auth_bp.route('/verify/<token>')
def verify_email(token):
    """Vérification de l'email via lien."""
    success, message = AuthService.verify_email(token)
    if success:
        flash('Email vérifié avec succès ! Vous pouvez maintenant vous connecter.', 'success')
    else:
        flash(message, 'danger')
    return redirect(url_for('auth.login_page'))
