from odoo import api, fields, models


class PosPriceInclusionWizard(models.TransientModel):
    _name = 'pos.price.inclusion.wizard'
    _description = 'Point of Sale Price Inclusion Wizard'

    config_id = fields.Many2one('pos.config', required=True, readonly=True)
    example_text = fields.Html(compute='_compute_example_text', readonly=True)

    @api.depends('config_id.company_id.currency_id')
    def _compute_example_text(self):
        for wizard in self:
            currency = wizard.config_id.company_id.currency_id
            price_incl = currency.format(10.00)
            price_excl = currency.format(8.26)
            price_recalc = currency.format(9.99)
            wizard.example_text = f"""
                <div class="d-flex flex-column gap-1">
                    <div>You want to sell a product at {price_incl}</div>
                    <div class="d-grid" style="grid-template-columns: max-content 1fr">
                        <span class="me-1">Tax included:</span>
                        <span>({price_incl}) ÷ 1.21 = {price_excl} excl.</span>
                        <span class="me-1">Tax excluded:</span>
                        <span>({price_excl}) × 1.21 = {price_recalc} incl.</span>
                    </div>
                </div>
            """

    def action_tax_included(self):
        self.ensure_one()
        self.config_id.company_id.sudo().account_price_include = 'tax_included'
        return self.config_id.open_ui()

    def action_tax_excluded(self):
        self.ensure_one()
        self.config_id.company_id.sudo().account_price_include = 'tax_excluded'
        return self.config_id.open_ui()

    def action_discard(self):
        return {"type": "ir.actions.act_window_close"}
