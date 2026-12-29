"""API REST pour les abonnements."""

from flask import Blueprint, request, jsonify, current_app
from ..services.payment_service import PaymentService
from ..middleware.decorators import session_or_jwt_required, get_auth_user

subscriptions_api = Blueprint('subscriptions_api', __name__)


@subscriptions_api.route('/create-checkout', methods=['POST'])
@session_or_jwt_required
def create_checkout_session():
    """Crée une session de paiement Stripe."""
    user = get_auth_user()

    data = request.get_json(silent=True) or {}
    plan = data.get('plan', 'premium')

    if plan not in ('premium', 'family'):
        return jsonify({'status': 'error', 'message': 'Plan invalide'}), 400

    if user.is_premium:
        return jsonify({'status': 'error', 'message': 'Vous avez déjà un abonnement actif'}), 400

    # Mode développement : simulation (désactivé par défaut, voir ALLOW_DEMO_PAYMENTS)
    if ((current_app.debug or current_app.testing) and current_app.config.get('ALLOW_DEMO_PAYMENTS')
            and not current_app.config.get('STRIPE_SECRET_KEY')):
        PaymentService.simulate_payment(user, plan)
        return jsonify({
            'status': 'success',
            'message': f'Abonnement {plan} activé (mode démo)',
            'user': user.to_dict(include_private=True)
        }), 200

    session, error = PaymentService.create_checkout_session(user, plan)
    if error:
        return jsonify({'status': 'error', 'message': error}), 400

    return jsonify({
        'status': 'success',
        'checkout_url': session.url,
        'session_id': session.id
    }), 200


@subscriptions_api.route('/cancel', methods=['POST'])
@session_or_jwt_required
def cancel_subscription():
    """Annule l'abonnement."""
    user = get_auth_user()

    if not user.is_premium:
        return jsonify({'status': 'error', 'message': 'Aucun abonnement actif'}), 400

    PaymentService.cancel_subscription(user)
    return jsonify({
        'status': 'success',
        'message': "Abonnement annulé. Vous conservez l'accès jusqu'à la fin de la période.",
        'user': user.to_dict(include_private=True)
    }), 200


@subscriptions_api.route('/status', methods=['GET'])
@session_or_jwt_required
def subscription_status():
    """Récupère le statut de l'abonnement."""
    user = get_auth_user()

    return jsonify({
        'status': 'success',
        'data': {
            'plan': user.plan,
            'is_premium': user.is_premium,
            'subscription_ends_at': user.subscription_ends_at.isoformat() if user.subscription_ends_at else None,
            'max_screens': user.max_screens,
        }
    }), 200


@subscriptions_api.route('/webhook', methods=['POST'])
def stripe_webhook():
    """Webhook Stripe."""
    payload = request.get_data()
    sig_header = request.headers.get('Stripe-Signature')

    success, message = PaymentService.handle_webhook(payload, sig_header)
    if not success:
        return jsonify({'error': message}), 400

    return jsonify({'received': True}), 200