from odoo import fields, models, api


class AccountMoveLine(models.Model):
    _inherit = 'account.move.line'

    repair_order_id = fields.Many2one('repair.order', string='Repair Order', index='btree_not_null', copy=False)
    repair_service_line_id = fields.Many2one('repair.service.line', check_company=True, copy=False)
    stock_move_id = fields.Many2one('stock.move', index='btree_not_null')

    @api.depends('repair_service_line_id.description')
    def _compute_name(self):
        super()._compute_name()
        for line in self:
            if line.repair_service_line_id and line.repair_service_line_id.description:
                line.name = line.translated_product_name + '\n' + line.repair_service_line_id.description
