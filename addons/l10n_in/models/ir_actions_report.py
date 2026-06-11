from odoo import models


class IrActionsReport(models.Model):
    _inherit = 'ir.actions.report'

    def _render_qweb_pdf(self, report_ref, res_ids=None, data=None):
        report = self._get_report(report_ref)
        if report.report_name == 'l10n_in.report_self_invoice':
            moves = self.env['account.move'].browse(res_ids)

            for move in moves.filtered(
                lambda m: m.l10n_in_is_self_invoice
                and not m.l10n_in_self_invoice_number,
            ):
                move.l10n_in_self_invoice_number = (  # increment only if click on the Self invoice
                    self.env['ir.sequence'].next_by_code(
                        'l10n_in.self.invoice',
                    )
                )

        return super()._render_qweb_pdf(
            report_ref,
            res_ids=res_ids,
            data=data,
        )
