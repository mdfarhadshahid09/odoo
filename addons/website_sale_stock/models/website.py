# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import fields, models


class Website(models.Model):
    _inherit = "website"

    warehouse_id = fields.Many2one("stock.warehouse", string="Warehouse")

    # === CRUD METHODS ===#

    def write(self, vals):
        """Unpublish out-of-stock products immediately when the setting is first enabled."""
        newly_enabled = (
            self.filtered(lambda w: not w.website_sale_unpublish_out_of_stock)
            if vals.get("website_sale_unpublish_out_of_stock")
            else self.env["website"]
        )

        res = super().write(vals)

        for website in newly_enabled:
            templates = (
                self
                .env["product.template"]
                .sudo()
                .search([
                    ("is_published", "=", True),
                    "|",
                    ("website_id", "=", website.id),
                    ("website_id", "=", False),
                ])
            )
            templates._sync_website_published_state()

        return res

    def _get_product_available_qty(self, product, **_kwargs):
        """Override of _get_product_available_qty in website_sale module
        Give the available quantity of a given product.

        :param product: product.product record
        :param dict kwargs: unused parameters, available for overrides
        :return: available quantity
        :rtype: float
        """
        return product.with_context(warehouse_id=self.warehouse_id.id).free_qty
