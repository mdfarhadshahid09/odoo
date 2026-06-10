# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import models


class Website(models.Model):
    _inherit = "website"

    def get_cta_candidates(self, website_type):
        candidates = super().get_cta_candidates(website_type)
        candidates.append((999, {
            'cta_btn_text': self.env._("Test CTA"),
            'cta_btn_href': '/test_cta',
        }))
        return candidates
