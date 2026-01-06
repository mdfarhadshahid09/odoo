# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.tests import HttpCase, tagged
from odoo.tools import mute_logger

from odoo.addons.website_sale_collect.tests.common import ClickAndCollectCommon


@tagged("post_install", "-at_install")
class TestOnSitePaymentTransaction(HttpCase, ClickAndCollectCommon):
    def setUp(self):
        # enable_post_process_patcher=True prevents the call to _post_process() in payment_custom
        self.enable_post_process_patcher = False
        super().setUp()

    def test_choosing_on_site_payment_confirms_order(self):
        order = self._create_so(carrier_id=self.carrier.id, state="draft")
        tx = self._create_transaction(
            flow="direct",
            sale_order_ids=[order.id],
            state="pending",
            payment_method_id=self.provider.payment_method_ids.id,
        )
        with mute_logger("odoo.addons.sale.models.payment_transaction"):
            self._run_post_processing(tx)

        self.assertEqual(order.state, "sale")
