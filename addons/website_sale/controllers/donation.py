from odoo import http
from odoo.http import request


class WebsiteSaleDonation(http.Controller):
    @http.route("/shop/donation/info", type="jsonrpc", auth="public", website=True, readonly=True)
    def donation_info(self):
        """Return the donation product info needed by the donation snippet.

        :return: A dict with the donation product id and (optionally) the
            recurring donation product id and its available subscription plans.
        :rtype: dict
        """
        donation_product = request.env.ref(
            "website_sale.product_donation", raise_if_not_found=False
        )
        if donation_product:
            # The donation product is unpublished,sudo is required to read it for public users.
            donation_product = donation_product.sudo()
        return {
            "product_template_id": (donation_product and donation_product.id) or False,
            "product_id": (donation_product and donation_product.product_variant_id.id) or False,
            **self._get_extra_donation_info(),
        }

    def _get_extra_donation_info(self):
        """Allow other modules (e.g. ``website_sale_subscription``) to add fields
        to the donation info payload.
        """
        return {}
