from odoo import models


class ReportCmrBatch(models.AbstractModel):
    _name = 'report.stock_fleet.report_cmr_batch'
    _description = 'CMR Batch Report'

    def _get_report_values(self, docids, data=None):
        outgoing_batches = self.env['stock.picking.batch'].browse(docids).filtered(lambda b: b.picking_type_id.code == 'outgoing')
        values = self.env['report.stock_fleet.report_cmr']._get_report_values(outgoing_batches.picking_ids.ids)
        values['docs'] = outgoing_batches
        return values


class ReportCmr(models.AbstractModel):
    _name = 'report.stock_fleet.report_cmr'
    _description = 'CMR Report'

    def _get_report_values(self, docids, data=None):
        pickings = self.env['stock.picking'].browse(docids)

        weight_uom = self.env['product.template']._get_weight_uom_id_from_ir_config_parameter()
        kg_uom = self.env.ref('uom.product_uom_kgm')
        weight_factor = 1 if weight_uom == kg_uom else 0.454

        volume_uom = self.env['product.template']._get_volume_uom_id_from_ir_config_parameter()
        m3_uom = self.env.ref('uom.product_uom_cubic_meter')
        volume_factor = 1 if volume_uom == m3_uom else 0.028

        pickings_data = {
            picking.id: self._get_picking_data(picking, kg_uom, weight_factor, volume_uom, volume_factor)
            for picking in pickings
        }

        return {
            'docs': pickings,
            'pickings_data': pickings_data,
            'kg_uom_id': kg_uom,
            'weight_uom_id': weight_uom,
            'volume_uom_id': volume_uom,
            'cubic_meter_uom_id': m3_uom,
            'weight_factor': weight_factor,
            'volume_factor': volume_factor,
        }

    def _get_picking_data(self, picking, kg_uom, weight_factor, volume_uom, volume_factor):
        if picking.state == 'done':
            outermost = picking.package_history_ids.outermost_dest_id
        else:
            outermost = picking.move_line_ids.result_package_id.outermost_package_id

        packageless_moves = picking.move_ids.filtered(lambda m: not m.package_ids)
        packageless_mls = picking.move_line_ids.filtered(
            lambda ml: not ml.result_package_id and ml.move_id not in packageless_moves
        )

        packages_weight = outermost._get_weight() if picking.state == 'done' else outermost._get_weight(picking.id)

        goods_rows = []

        for package in outermost:
            if picking.state == 'done':
                pkg_mls = picking.move_line_ids.filtered(
                    lambda ml, p=package: ml.package_history_id.outermost_dest_id == p
                )
            else:
                pkg_mls = package.move_line_ids.filtered(
                    lambda ml, pid=picking.id: ml.picking_id.id == pid
                )

            products = []
            hs_codes = []
            for prod, mls in pkg_mls.grouped('product_id').items():
                products.append((sum(mls.mapped('quantity')), prod.name))
                hs_codes.append(prod.hs_code if 'hs_code' in prod._fields else False)

            if 'shipping_weight' in package._fields and package.shipping_weight:
                raw_weight = package.shipping_weight * weight_factor
            else:
                raw_weight = packages_weight.get(package, 0) * weight_factor

            goods_rows.append({
                'package_name': package.name or False,
                'packing_method': package.package_type_id.name if package.package_type_id else False,
                'products': products,
                'hs_codes': hs_codes,
                'weight': kg_uom.round(raw_weight),
                'volume': volume_uom.round(volume_factor * sum(ml.quantity * ml.product_id.volume for ml in pkg_mls)),
            })

        for move in packageless_moves:
            hs = move.product_id.hs_code if 'hs_code' in move.product_id._fields else False
            goods_rows.append({
                'package_name': False,
                'packing_method': False,
                'products': [(move.quantity, move.product_id.name)],
                'hs_codes': [hs],
                'weight': kg_uom.round(move.quantity * move.product_id.weight * weight_factor),
                'volume': volume_uom.round(move.quantity * move.product_id.volume * volume_factor),
            })

        for prod, mls in packageless_mls.grouped('product_id').items():
            qty = sum(mls.mapped('quantity'))
            hs = prod.hs_code if 'hs_code' in prod._fields else False
            goods_rows.append({
                'package_name': False,
                'packing_method': False,
                'products': [(qty, prod.name)],
                'hs_codes': [hs],
                'weight': kg_uom.round(qty * prod.weight * weight_factor),
                'volume': volume_uom.round(qty * prod.volume * volume_factor),
            })

        return {
            'should_compress_goods_rows': len(picking.move_ids) > 10,
            'outermost_count': len(outermost),
            'goods_rows': goods_rows,
        }
