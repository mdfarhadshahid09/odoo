# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import _, api, fields, models


class StockPutInPack(models.TransientModel):
    _name = 'stock.put.in.pack'
    _description = 'Put In Pack Wizard'

    location_dest_id = fields.Many2one('stock.location', 'Destination')
    move_line_ids = fields.Many2many('stock.move.line', string='Move lines')
    package_ids = fields.Many2many('stock.package', string='Packages')
    package_type_id = fields.Many2one('stock.package.type', 'Package Type')
    package_type_sequence_id = fields.Many2one(related="package_type_id.sequence_id")
    result_package_id = fields.Many2one('stock.package', 'Package')
    origin_package_ids = fields.Many2many('stock.package', compute='_compute_origin_package_ids')
    package_size = fields.Float('Package Size', required=False)

    def _compute_origin_package_ids(self):
        for wizard in self:
            packages = wizard.package_ids
            if wizard.move_line_ids:
                packages |= wizard.move_line_ids.result_package_id
            wizard.origin_package_ids = packages.parent_package_id

    @api.onchange('package_type_id')
    def _onchange_package_type_id(self):
        if self.package_type_id and self.result_package_id and self.result_package_id.package_type_id != self.package_type_id:
            self.result_package_id = False
        # recalculate package size to match the relative factor
        for wizard in self:
            wizard.package_size = None
            if self.env.context.get('limit_size', False) and wizard.package_type_id:
                # get uom from package type
                package_uom = None
                uom_ids = self.env["uom.uom"].search([('package_type_id', '=', wizard.package_type_id)], limit=1)
                if len(uom_ids):
                    package_uom = uom_ids[0]
                move_id = self.env.context.get('move_id', False)
                move_uom = self.env['stock.move'].browse(move_id).uom_id if move_id else None
                if package_uom and move_uom:
                    # put size as relative factor
                    wizard.package_size = package_uom._compute_quantity(1, move_uom, round=False)

    def action_put_in_pack(self):
        context = self._get_put_in_pack_context()
        if self.package_ids:
            return self.package_ids.with_context(**context).action_put_in_pack(package_id=self.result_package_id.id, package_type_id=self.package_type_id.id)
        package_size = self.package_size if self.package_size else None
        result = self.move_line_ids.with_context(**context).action_put_in_pack(package_id=self.result_package_id.id, package_type_id=self.package_type_id.id, package_size=package_size)
        move_id = self.env.context.get('move_id', False)
        # go back to Detailed Operations window, if this wizard
        # was opened from there
        if move_id:
            view = self.env.ref('stock.view_stock_move_operations')
            return {
                'name': _('Detailed Operations'),
                'type': 'ir.actions.act_window',
                'view_mode': 'form',
                'res_model': 'stock.move',
                'views': [(view.id, 'form')],
                'view_id': view.id,
                'target': 'new',
                'res_id': move_id,
            }
        else:
            return result

    def _get_put_in_pack_context(self):
        return {
            **self.env.context,
            'from_package_wizard': True,
        }
