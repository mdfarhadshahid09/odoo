# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.exceptions import ValidationError
from odoo.tests import tagged

from odoo.addons.payment_mercado_pago.tests.common import MercadoPagoCommon


@tagged('post_install', '-at_install')
class TestPaymentProvider(MercadoPagoCommon):

    def test_changing_state_resets_credentials(self):
        """ Test that changing the connection mode clears the stored OAuth credentials. """
        self.assertTrue(self.provider.mercado_pago_access_token)
        self.provider.state = 'enabled'  # The provider starts in 'test' with a token.
        self.assertFalse(self.provider.mercado_pago_access_token)

    def test_prevent_connecting_while_disabled(self):
        """ Test that starting the onboarding while disabled raises a ValidationError. """
        self.provider.company_id.country_id = self.env.ref('base.mx')
        self.provider.state = 'disabled'
        with self.assertRaises(ValidationError):
            self.provider.action_start_onboarding()

    def test_incompatible_with_unsupported_currencies(self):
        """ Test that Mercado Pago providers are filtered out from compatible providers when the
        currency is not supported. """
        compatible_providers = self.env['payment.provider']._get_compatible_providers(
            self.company_id, self.partner.id, self.amount, currency_id=self.env.ref('base.AFN').id
        )
        self.assertNotIn(self.provider, compatible_providers)
