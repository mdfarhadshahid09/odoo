from odoo import fields, models


class AccountJournal(models.Model):
    _inherit = 'account.journal'

    l10n_vn_default_symbol_id = fields.Many2one(
        comodel_name='l10n_vn.sinvoice.symbol',
        string='Default E-invoice Symbol',
        help='Used only for this journal. Leave it blank to use the company default symbol.',
        domain=[('usage', '=', 'invoice')],
    )
