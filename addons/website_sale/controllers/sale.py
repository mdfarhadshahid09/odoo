# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.exceptions import AccessError, MissingError
from odoo.http import request, route

from odoo.addons.sale.controllers import portal as sale_portal


class CustomerPortal(sale_portal.CustomerPortal):
    @route()
    def portal_order_page(self, order_id, *args, access_token=None, **kw):
        try:
            order_sudo = self._document_check_access(
                "sale.order", order_id, access_token=access_token,
            )
        except (AccessError, MissingError):
            order_sudo = False

        if order_sudo and (website_id := order_sudo.website_id):
            request.update_context(website_id=website_id.id)
            website_id._force()

        return super().portal_order_page(order_id, *args, access_token=access_token, **kw)

    def _get_payment_values(self, order_sudo, website_id=None, **kwargs):
        """Override of `sale` to inject the `website_id` into the kwargs.

        :param sale.order order_sudo: The sales order being paid.
        :param int website_id: The website on which the order was made, if any, as a `website` id.
        :param dict kwargs: Locally unused keywords arguments.
        :return: The payment-specific values.
        :rtype: dict
        """
        if not website_id:
            if order_sudo.website_id:
                website_id = order_sudo.website_id.id
            elif website := self.env["website"].get_current_website():
                website_id = website.id

        return super()._get_payment_values(order_sudo, website_id=website_id, **kwargs)
