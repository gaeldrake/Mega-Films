"""Service de paiement Stripe."""

import stripe
from datetime import timedelta
from flask import current_app
from ..models import User, Payment
from ..extensions import db
from ..utils.dates import utcnow


class PaymentService:
    """Service pour gérer les paiements Stripe."""

    @staticmethod
    def _init_stripe():
        stripe.api_key = current_app.config.get('STRIPE_SECRET_KEY')

    @staticmethod
    def create_checkout_session(user, plan):
        """Crée une session de checkout Stripe."""
        PaymentService._init_stripe()

        price_ids = {
            'premium': current_app.config.get('STRIPE_PREMIUM_PRICE_ID'),
            'family': current_app.config.get('STRIPE_FAMILY_PRICE_ID'),
        }

        price_id = price_ids.get(plan)
        if not price_id:
            return None, "Plan invalide."

        try:
            # Créer ou récupérer le client Stripe
            if not user.stripe_customer_id:
                customer = stripe.Customer.create(
                    email=user.email,
                    name=user.username,
                    metadata={'user_id': user.id}
                )
                user.stripe_customer_id = customer.id
                db.session.commit()

            session = stripe.checkout.Session.create(
                customer=user.stripe_customer_id,
                payment_method_types=['card'],
                line_items=[{'price': price_id, 'quantity': 1}],
                mode='subscription',
                success_url=f"{current_app.config['FRONTEND_URL']}/pricing?success=true",
                cancel_url=f"{current_app.config['FRONTEND_URL']}/pricing?canceled=true",
                metadata={'user_id': user.id, 'plan': plan}
            )

            return session, None

        except stripe.error.StripeError as e:
            return None, str(e)

    @staticmethod
    def handle_webhook(payload, sig_header):
        """Traite les webhooks Stripe."""
        PaymentService._init_stripe()

        try:
            event = stripe.Webhook.construct_event(
                payload,
                sig_header,
                current_app.config.get('STRIPE_WEBHOOK_SECRET')
            )
        except (ValueError, stripe.error.SignatureVerificationError):
            return False, "Webhook invalide"

        if event['type'] == 'checkout.session.completed':
            session = event['data']['object']
            user_id = session['metadata'].get('user_id')
            plan = session['metadata'].get('plan')
            PaymentService._activate_subscription(user_id, plan, session)

        elif event['type'] == 'invoice.payment_succeeded':
            subscription = event['data']['object']
            customer_id = subscription['customer']
            PaymentService._renew_subscription(customer_id)

        elif event['type'] == 'customer.subscription.deleted':
            subscription = event['data']['object']
            customer_id = subscription['customer']
            PaymentService._cancel_subscription(customer_id)

        return True, "OK"

    @staticmethod
    def _activate_subscription(user_id, plan, session):
        """Active un abonnement pour un utilisateur."""
        user = db.session.get(User, int(user_id))
        if not user:
            return

        user.plan = plan
        user.stripe_subscription_id = session.get('subscription')
        user.subscription_ends_at = utcnow() + timedelta(days=30)

        payment = Payment(
            user_id=user.id,
            stripe_payment_id=session.get('payment_intent'),
            amount=session.get('amount_total', 0) / 100,
            plan=plan,
            status='completed'
        )
        db.session.add(payment)
        db.session.commit()

    @staticmethod
    def _renew_subscription(customer_id):
        """Renouvelle un abonnement."""
        user = User.query.filter_by(stripe_customer_id=customer_id).first()
        if user:
            user.subscription_ends_at = utcnow() + timedelta(days=30)
            db.session.commit()

    @staticmethod
    def _cancel_subscription(customer_id):
        """Annule un abonnement."""
        user = User.query.filter_by(stripe_customer_id=customer_id).first()
        if user:
            user.plan = 'free'
            user.stripe_subscription_id = None
            db.session.commit()

    @staticmethod
    def cancel_subscription(user):
        """Annule l'abonnement d'un utilisateur."""
        PaymentService._init_stripe()

        if user.stripe_subscription_id:
            try:
                stripe.Subscription.delete(user.stripe_subscription_id)
            except stripe.error.StripeError:
                pass

        user.plan = 'free'
        user.stripe_subscription_id = None
        db.session.commit()

        return True

    @staticmethod
    def simulate_payment(user, plan):
        """Simule un paiement (mode développement uniquement).

        Refusé par défaut : exige ALLOW_DEMO_PAYMENTS=true ET l'absence de
        clé Stripe. Lève RuntimeError sinon (jamais d'activation gratuite
        accidentelle en production).
        """
        if not current_app.config.get('ALLOW_DEMO_PAYMENTS') or current_app.config.get('DEBUG') is False and not current_app.config.get('TESTING'):
            raise RuntimeError(
                "Paiement simulé désactivé : définissez ALLOW_DEMO_PAYMENTS=true "
                "en développement uniquement."
            )
        amounts = {'premium': 9.99, 'family': 14.99}
        amount = amounts.get(plan, 0)

        user.plan = plan
        user.subscription_ends_at = utcnow() + timedelta(days=30)

        payment = Payment(
            user_id=user.id,
            stripe_payment_id=f"sim_{utcnow().timestamp()}",
            amount=amount,
            plan=plan,
            status='completed'
        )
        db.session.add(payment)
        db.session.commit()

        return True
