# Part of Odoo. See LICENSE file for full copyright and licensing details.

import hashlib

from odoo import fields, models

from odoo.addons.payment_payu import const


class PaymentProvider(models.Model):
    _inherit = "payment.provider"

    code = fields.Selection(selection_add=[("payu", "PayU")], ondelete={"payu": "set default"})
    payu_key_id = fields.Char(string="PayU Key Id", required_if_provider="payu")
    payu_merchant_salt = fields.Char(
        string="PayU Merchant Salt", required_if_provider="payu", groups="base.group_system"
    )

    # === COMPUTE METHODS === #

    def _get_supported_currencies(self):
        """Override of `payment` to return the supported currencies."""
        supported_currencies = super()._get_supported_currencies()
        if self.code == "payu":
            supported_currencies = supported_currencies.filtered(
                lambda c: c.name in const.SUPPORTED_CURRENCIES
            )
        return supported_currencies

    # === CRUD METHODS === #

    def _get_default_payment_method_codes(self):
        """Override of `payment` to return the default payment method codes."""
        self.ensure_one()
        if self.code != "payu":
            return super()._get_default_payment_method_codes()
        return const.DEFAULT_PAYMENT_METHOD_CODES

    # === ACTION METHODS === #

    def _get_reset_values(self):
        """Override of `payment` to supply the provider-specific credential values to reset."""
        if self.code != 'payu':
            return super()._get_reset_values()

        return {
            "payu_key_id": None,
            "payu_merchant_salt": None,
        }

    # === BUSINESS METHODS === #

    def _payu_get_api_url(self):
        if self.state == "enabled":
            return "https://secure.payu.in/_payment"
        # "test"
        return "https://test.payu.in/_payment"

    def _payu_generate_signature(self, payment_data, signature_type):
        """Generate the signature for the provided payment data.

        :param dict payment_data: The payment data.
        :param str signature_type: The type of signature to generate.
        :return: The generated signature.
        :rtype: str
        """
        payment_data["salt"] = self.payu_merchant_salt
        hash_string = "|".join(
            str(payment_data.get(field, ""))
            for field in const.PAYU_HASH_SEQUENCE[signature_type].split("|")
        )
        return hashlib.sha512(hash_string.encode("utf-8")).hexdigest().lower()
