from odoo import models

from odoo.addons.account.models.chart_template import template


class AccountChartTemplate(models.AbstractModel):
    _inherit = 'account.chart.template'

    @template(model='account.journal')
    def _get_simplified_journal(self, template_code):
        """Add a journal for the tax returns."""
        return {
            'simplified_journal': {
                'name': self.env._("Simplified Invoice"),
                'type': 'sale',
                'code': 'SINV',
                'show_on_dashboard': False,
            },
        }

    @template(model='res.company')
    def _get_simplified_res_company(self, chart_template):
        """Make sure the tax return journal is set on the company.

        This is necessary when the CoA was already installed before this module.
        The method is called in the post-init hook of this module.
        """
        company = self.env.company
        return {
            company.id: {
                'simplified_invoice_journal_id': company.simplified_invoice_journal_id.id or 'simplified_journal',
            },
        }
