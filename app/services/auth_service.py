"""Service d'authentification."""

from datetime import timedelta
from flask_jwt_extended import create_access_token, create_refresh_token
from ..utils.dates import utcnow
from ..models import User, TokenBlacklist
from ..extensions import db
from ..utils.helpers import generate_token, validate_email, validate_password


class AuthService:
    """Service pour gérer l'authentification."""

    @staticmethod
    def register(username, email, password):
        """Enregistre un nouvel utilisateur."""
        # Validations
        if not username or len(username) < 3:
            return None, "Le nom d'utilisateur doit contenir au moins 3 caractères."

        if not validate_email(email):
            return None, "Adresse email invalide."

        valid, msg = validate_password(password)
        if not valid:
            return None, msg

        if User.query.filter_by(email=email).first():
            return None, "Cette adresse email est déjà utilisée."

        if User.query.filter_by(username=username).first():
            return None, "Ce nom d'utilisateur est déjà pris."

        # Création
        user = User(
            username=username,
            email=email,
            verification_token=generate_token()
        )
        user.set_password(password)

        db.session.add(user)
        db.session.commit()

        return user, "Inscription réussie."

    @staticmethod
    def login(email, password):
        """Authentifie un utilisateur."""
        user = User.query.filter_by(email=email).first()

        if not user or not user.check_password(password):
            return None, None, "Email ou mot de passe incorrect."

        if not user.is_active:
            return None, None, "Votre compte a été désactivé."

        # Mise à jour du dernier login
        user.last_login = utcnow()
        db.session.commit()

        # Génération des tokens
        access_token = create_access_token(
            identity=str(user.id),
            additional_claims={
                'username': user.username,
                'plan': user.plan,
                'is_admin': user.is_admin,
            }
        )
        refresh_token = create_refresh_token(identity=str(user.id))

        return access_token, refresh_token, "Connexion réussie."

    @staticmethod
    def logout(jti, user_id, token_type='access'):
        """Révoque un token JWT."""
        # Eviter les doublons de blacklist (double logout, etc.)
        if TokenBlacklist.query.filter_by(jti=jti).first():
            return True
        token = TokenBlacklist(
            jti=jti,
            token_type=token_type,
            user_id=int(user_id),
            expires_at=utcnow() + timedelta(days=30)
        )
        db.session.add(token)
        db.session.commit()
        return True

    @staticmethod
    def request_password_reset(email):
        """Génère un token de réinitialisation de mot de passe."""
        user = User.query.filter_by(email=email).first()
        if not user:
            return False, "Aucun compte associé à cet email."

        user.reset_token = generate_token()
        user.reset_token_expires = utcnow() + timedelta(hours=1)
        db.session.commit()

        return True, user.reset_token

    @staticmethod
    def reset_password(token, new_password):
        """Réinitialise le mot de passe avec un token."""
        user = User.query.filter_by(reset_token=token).first()

        if not user:
            return False, "Token invalide."

        if not user.reset_token_expires or user.reset_token_expires < utcnow():
            return False, "Le token a expiré."

        valid, msg = validate_password(new_password)
        if not valid:
            return False, msg

        user.set_password(new_password)
        user.reset_token = None
        user.reset_token_expires = None
        db.session.commit()

        return True, "Mot de passe réinitialisé."

    @staticmethod
    def verify_email(token):
        """Vérifie l'email d'un utilisateur."""
        user = User.query.filter_by(verification_token=token).first()
        if not user:
            return False, "Token de vérification invalide."

        user.is_verified = True
        user.verification_token = None
        db.session.commit()

        return True, "Email vérifié avec succès."
