# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import models


class MailComposeMessage(models.TransientModel):
    _inherit = 'mail.compose.message'

    def _compute_body(self):
        for composer in self:
            if composer.model == 'sale.order' and composer.template_id:
                res_ids = composer._evaluate_res_ids()
                if res_ids:
                    self.env['sale.order'].browse(res_ids)._portal_ensure_token()
        super()._compute_body()
