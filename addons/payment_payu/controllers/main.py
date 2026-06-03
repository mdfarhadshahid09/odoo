# Part of Odoo. See LICENSE file for full copyright and licensing details.

import pprint

from werkzeug.exceptions import Forbidden

from odoo import http
from odoo.http import request
from odoo.tools import consteq

from odoo.addons.payment.logging import get_payment_logger
from odoo.addons.payment_payu import const

_logger = get_payment_logger(__name__)


class PayUController(http.Controller):

    @http.route(
        const.PAYMENT_RETURN_ROUTE, type="http", auth="public", methods=["POST"], csrf=False, save_session=False
    )
    def payu_return_from_checkout(self, **data):
        """Process the payment data sent by PayU after redirection from checkout.

        The route is flagged with `save_session=False` to prevent Odoo from assigning a new session
        to the user if they are redirected to this route with a POST request. Indeed, as the session
        cookie is created without a `SameSite` attribute, some browsers that don't implement the
        recommended default `SameSite=Lax` behavior will not include the cookie in the redirection
        request from the payment provider to Odoo. As the redirection to the '/payment/status' page
        will satisfy any specification of the `SameSite` attribute, the session of the user will be
        retrieved and with it the transaction which will be immediately post-processed.

        :param dict data: The payment data.
        """
        _logger.info("Handling redirection from PayU with data:\n%s", pprint.pformat(data))
        return request.redirect("/payment/status")

    @http.route(const.WEBHOOK_ROUTE, type="http", auth="public", methods=["POST"], csrf=False)
    def payu_webhook(self, **payload):
        """Process the payment data sent by PayU through the webhook.

        :param dict payload: The payment data.
        :return: The 'OK' string to acknowledge the notification.
        :rtype: str
        """
        _logger.info("Handling webhook from PayU with payload:\n%s", pprint.pformat(payload))

        tx_sudo = request.env['payment.transaction'].sudo()._search_by_reference('payu', payload)

        if tx_sudo:
            self._verify_signature(payload, tx_sudo)
            tx_sudo._process('payu', payload)

        return 'OK'  # Acknowledge the notification.

    @staticmethod
    def _verify_signature(payment_data, tx_sudo):
        """Check that the received signature matches the expected one.

        :param dict payment_data: The payment data to verify.
        :param payment.transaction tx_sudo: The transaction referenced by the payment data.
        :return: None
        :raise Forbidden: If the signatures don't match.
        """
        received_signature = payment_data.get('hash')
        if not received_signature:
            _logger.warning("Received payment data with missing signature.")
            raise Forbidden

        # Compare the received signature with the expected signature computed from the data.
        expected_signature = tx_sudo.provider_id._payu_generate_signature(payment_data, "webhook")
        if not consteq(received_signature, expected_signature):
            _logger.warning("Received payment data with invalid signature.")
            raise Forbidden
