# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, fields, models


class ProductTemplate(models.Model):
    _inherit = "product.template"

    def _sync_website_published_state(self):
        """Auto-unpublish or republish products based on current stock availability.

        For each website with the setting enabled:
        - Unpublish if all active variants are out of stock and the merchant has not
          republished after the last auto-unpublish.
        - Republish if stock is restored and the system was the one that unpublished it.
        """
        if not self:
            return

        websites = (
            self.env["website"].sudo().search([("website_sale_unpublish_out_of_stock", "=", True)])
        )
        if not websites:
            return

        for website in websites:
            warehouse = website.warehouse_id
            templates = self.filtered(lambda t, w=website: not t.website_id or t.website_id == w)
            if not templates:
                continue

            for template in templates:
                if not template.is_storable:
                    continue

                variants = template.product_variant_ids.filtered("active")
                if not variants:
                    continue

                is_all_out_of_stock = all(
                    variant._is_out_of_stock_for_website(warehouse) for variant in variants
                )

                if is_all_out_of_stock:
                    # Only auto-unpublish if merchant hasn't manually republished.
                    # auto_unpublished_date stays set when merchant publishes, so a
                    # non-zero value means "merchant override the auto-unpublish".
                    if template.is_published and not template.auto_unpublished_date:
                        template.sudo().write({
                            "is_published": False,
                            "auto_unpublished_date": fields.Datetime.now(),
                        })
                elif not template.is_published and template.auto_unpublished_date:
                    template.sudo().write({"is_published": True, "auto_unpublished_date": False})

    @api.model
    def _cron_sync_website_published_state(self):
        """Cron entry point: sync publish state for all storable products."""
        templates = self.sudo().search([("is_storable", "=", True)])
        templates._sync_website_published_state()
