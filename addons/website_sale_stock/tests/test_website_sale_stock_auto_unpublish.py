# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.tests import tagged

from odoo.addons.website_sale_stock.tests.common import WebsiteSaleStockCommon


@tagged("post_install", "-at_install")
class TestAutoUnpublishOutOfStock(WebsiteSaleStockCommon):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.website.warehouse_id = cls.warehouse
        cls.website.website_sale_unpublish_out_of_stock = True

    def _create_published_storable_product(self, stock_qty=0):
        """Return a published storable product.template with allow_out_of_stock_order=False."""
        product_variant = self._create_product(
            is_storable=True, allow_out_of_stock_order=False, website_published=True
        )
        template = product_variant.product_tmpl_id
        if stock_qty:
            self._add_product_qty_to_wh(
                product_variant.id, stock_qty, self.warehouse.lot_stock_id.id
            )
        return template

    def _add_stock(self, template, qty):
        self._add_product_qty_to_wh(
            template.product_variant_id.id, qty, self.warehouse.lot_stock_id.id
        )

    def test_auto_unpublish_when_all_variants_oos(self):
        template = self._create_published_storable_product(stock_qty=0)
        template._sync_website_published_state()
        self.assertFalse(template.is_published)
        self.assertTrue(template.website_sale_auto_unpublished)

    def test_auto_republish_when_stock_restored(self):
        template = self._create_published_storable_product(stock_qty=0)
        template._sync_website_published_state()
        self._add_stock(template, 5)
        template._sync_website_published_state()
        self.assertTrue(template.is_published)
        self.assertFalse(template.website_sale_auto_unpublished)

    def test_no_unpublish_when_merchant_manually_published(self):
        # Merchant explicitly published → must not be auto-unpublished even with zero stock.
        template = self._create_published_storable_product(stock_qty=0)
        template.write({"is_published": True})
        template._sync_website_published_state()
        self.assertTrue(template.is_published)
        self.assertFalse(template.website_sale_auto_unpublished)

    def test_no_republish_when_merchant_manually_unpublished(self):
        # Merchant unpublishes after auto-unpublish → stock restore must not republish.
        template = self._create_published_storable_product(stock_qty=0)
        template._sync_website_published_state()
        template.write({"is_published": False})
        self.assertFalse(template.website_sale_auto_unpublished)
        self._add_stock(template, 5)
        template._sync_website_published_state()
        self.assertFalse(template.is_published)

    def test_allow_out_of_stock_order_republishes_auto_unpublished(self):
        # allow_out_of_stock_order=True must republish a previously auto-unpublished product.
        template = self._create_published_storable_product(stock_qty=0)
        template._sync_website_published_state()
        self.assertTrue(template.website_sale_auto_unpublished)
        template.write({"allow_out_of_stock_order": True})
        self.assertTrue(template.is_published)
        self.assertFalse(template.website_sale_auto_unpublished)

    def test_retroactive_unpublish_when_setting_enabled(self):
        self.website.website_sale_unpublish_out_of_stock = False
        template = self._create_published_storable_product(stock_qty=0)
        self.assertTrue(template.is_published)
        self.website.website_sale_unpublish_out_of_stock = True
        self.assertFalse(template.is_published)
        self.assertTrue(template.website_sale_auto_unpublished)
