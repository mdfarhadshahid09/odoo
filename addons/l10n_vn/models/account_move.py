# Part of Odoo. See LICENSE file for full copyright and licensing details.
from odoo import fields, models


class AccountMove(models.Model):
    _inherit = 'account.move'

    l10n_vn_invoice_symbol = fields.Many2one(
        string='E-invoice Symbol',
        comodel_name='l10n_vn.sinvoice.symbol',
        domain=[('usage', '=', 'invoice')],
        store=True,
        copy=False,
    )
    l10n_vn_invoice_template_code = fields.Char(
        related='l10n_vn_invoice_symbol.invoice_template_code',
        string='Invoice Template Code',
    )
    l10n_vn_bill_symbol_id = fields.Many2one(
        string='Vendor Bill Symbol',
        comodel_name='l10n_vn.sinvoice.symbol',
        domain=[('usage', '=', 'vendor_bill')],
        copy=False,
    )
    l10n_vn_bill_template_code = fields.Char(
        related='l10n_vn_bill_symbol_id.invoice_template_code',
        string='Vendor Bill Template Code',
    )
    l10n_vn_invoice_number = fields.Char(
        string='E-invoice Number',
        help='Invoice Number as appearing on e-invoice system.',
        copy=False,
    )
