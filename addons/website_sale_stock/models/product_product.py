# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import models


class ProductProduct(models.Model):
    _inherit = "product.product"

    def _is_out_of_stock_for_website(self, warehouse):
        """Return whether this variant is out of stock for the given warehouse.

        :param stock.warehouse warehouse: warehouse linked to the website
        :return: True if the variant is out of stock
        :rtype: bool
        """
        self.ensure_one()
        if not self.is_storable or self.allow_out_of_stock_order:
            return False
        product_sudo = self.sudo()
        ctx = {"warehouse_id": warehouse.id} if warehouse else {}
        qty = product_sudo.with_context(**ctx).free_qty
        if product_sudo.extra_uom_ids:
            threshold = min(
                uom._compute_quantity(1.0, product_sudo.uom_id)
                for uom in product_sudo.extra_uom_ids
            )
        else:
            threshold = 1.0
        return qty < threshold
