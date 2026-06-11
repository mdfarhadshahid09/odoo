from odoo.upgrade import util


def migrate(cr, version):
    util.remove_view(cr, "l10n_fr_pdp.l10n_fr_pdp_account_peppol_response_view_move_form")
