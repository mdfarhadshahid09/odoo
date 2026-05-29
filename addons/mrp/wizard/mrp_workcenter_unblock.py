from odoo import fields, models


class MrpWorkcenterUnblock(models.TransientModel):
    _name = 'mrp.workcenter.unblock'
    _description = 'Unblock work centers'

    workcenter_ids = fields.Many2many('mrp.workcenter', required=True)
    message = fields.Char(required=True)

    def action_unblock(self):
        blocked = self.workcenter_ids.filtered(lambda wc: wc.working_state == 'blocked')
        for wc in blocked:
            wc.unblock()
