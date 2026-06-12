from odoo.http import request
from odoo.addons.l10n_es.controllers.portal import L10nESPortalAccount


class L10nESEcommerceL10nES(L10nESPortalAccount):

    def _get_mandatory_billing_address_fields(self, country_sudo):
        field_names = super()._get_mandatory_billing_address_fields(country_sudo)

        # get_float ya devuelve un float, con 400.0 como valor por defecto
        threshold_amount = request.env['ir.config_parameter'].sudo().get_float(
            'l10n_es_ecommerce.simplified_invoice_limit', 400.0
        )

        order_id = request.session.get('sale_order_id')
        order = request.env['sale.order'].sudo().browse(order_id)

        # El super ya añade 'vat' para compañías españolas; solo lo quitamos
        # si el total del pedido está por debajo del umbral
        if order.amount_total <= threshold_amount and 'vat' in field_names:
            field_names.remove('vat')

        return field_names
