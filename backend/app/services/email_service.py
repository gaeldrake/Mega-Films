"""Service d'envoi d'emails."""

from flask import current_app, render_template
from flask_mail import Message
from ..extensions import mail


class EmailService:
    """Service pour l'envoi d'emails."""

    @staticmethod
    def send_email(to, subject, template, **kwargs):
        """Envoie un email avec un template HTML."""
        try:
            msg = Message(
                subject=f"{current_app.config.get('APP_NAME', 'StreamVault')} - {subject}",
                recipients=[to] if isinstance(to, str) else to,
            )
            msg.html = render_template(f'emails/{template}.html', **kwargs)
            mail.send(msg)
            return True
        except Exception as e:
            current_app.logger.error(f"Erreur envoi email: {e}")
            return False

    @staticmethod
    def send_welcome(user):
        """Envoie un email de bienvenue."""
        verify_url = f"{current_app.config['FRONTEND_URL']}/auth/verify/{user.verification_token}"
        return EmailService.send_email(
            to=user.email,
            subject="Bienvenue sur StreamVault !",
            template='welcome',
            user=user,
            verify_url=verify_url
        )

    @staticmethod
    def send_password_reset(user, token):
        """Envoie un email de réinitialisation de mot de passe."""
        reset_url = f"{current_app.config['FRONTEND_URL']}/auth/reset-password/{token}"
        return EmailService.send_email(
            to=user.email,
            subject="Réinitialisation de votre mot de passe",
            template='reset_password',
            user=user,
            reset_url=reset_url
        )

    @staticmethod
    def send_subscription_confirmation(user, plan):
        """Envoie un email de confirmation d'abonnement."""
        return EmailService.send_email(
            to=user.email,
            subject=f"Abonnement {plan.capitalize()} activé !",
            template='subscription',
            user=user,
            plan=plan
        )
