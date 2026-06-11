# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, fields, models


class PosPaymentMethod(models.Model):
    _inherit = 'pos.payment.method'

    # TODO-PARP: After accounting REF make use of type field
    use_sale_order_payment = fields.Boolean(
        string='Sale Order Payment',
        help="When enabled, this payment method represents an online payment already "
         "collected on a Sale Order. No actual payment is collected at the Point of Sale."
    )

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            self._sanitize_sale_order_payment_vals(vals)
        return super().create(vals_list)

    def write(self, vals):
        self._sanitize_sale_order_payment_vals(vals)
        return super().write(vals)

    def _sanitize_sale_order_payment_vals(self, vals):
        if vals.get('use_sale_order_payment'):
            vals.update({
                'is_online_payment': False,
                'split_transactions': False,
                'receivable_account_id': False,
                'outstanding_account_id': False,
                'journal_id': False,
                'is_cash_count': False,
                'payment_provider': False,
                'qr_code_method': False,
                'payment_method_type': 'none',
            })

    @api.model
    def _load_pos_data_fields(self, config):
        return super()._load_pos_data_fields(config) + ['use_sale_order_payment']
