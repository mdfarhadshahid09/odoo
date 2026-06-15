from collections import OrderedDict

from odoo import api, models
from odoo.tools.float_utils import float_compare


class StockAllocationReport(models.AbstractModel):
    _name = 'stock.allocation.report'
    _description = "Stock Allocation Report"

    @api.model
    def get_report_data(self, data):
        context = data['context']
        active_model, active_ids = False, []
        if 'default_picking_ids' in context:
            active_model = 'stock.picking'
            active_ids = data['context']['default_picking_ids']
        elif 'active_model' in context:
            active_model = context.get('active_model')
            active_ids = [context['active_id']]
        return self._get_report_values(active_model, active_ids)

    @api.model
    def _get_report_values(self, res_model, res_ids):
        report_values = {
            'product_lines': [],
            'doc': False,
            'reason': self.env._("Operation not found"),
        }
        if not res_model or not res_ids:
            return report_values
        docs = self._get_docs(res_model, res_ids)
        if docs:
            if any(doc.state != docs[0].state for doc in docs):
                doc_type = self._get_docs_type(docs)
                report_values['reason'] = self.env._(
                    "This report cannot be used for done and not done %(doc_type)s at the same time",
                    doc_type=doc_type
                )
                return report_values

            product_lines = self._get_product_lines(docs)
            report_values['product_lines'] = list(product_lines.values())
            doc = docs if len(docs) == 1 else docs[0]
            source = self._get_record_source(doc)
            partner_info = self._get_doc_partner(res_model, doc)
            report_values['doc'] = {
                'id': doc.id,
                'res_model': doc._name,
                'name': doc.name,
                'partner': partner_info,
                'source': source,
            }
        return report_values

    def _get_doc_partner(self, res_model, doc):
        if res_model == 'stock.picking':
            return doc.partner_id
        return False

    def _get_record_source(self, record):
        return False

    @api.model
    def _get_docs(self, res_model, ids):
        if res_model == 'stock.picking':
            return self.env['stock.picking'].search([
                ('id', 'in', ids),
                ('picking_type_code', '!=', 'outgoing'),
                ('state', '!=', 'cancel'),
            ])
        return False

    @api.model
    def _get_docs_type(self, docs):
        return self.env._("transfers")

    def _get_product_lines(self, records):
        moves = self._get_moves(records)
        products = moves.product_id
        product_lines = {
            product.id: {
                'assigned_qty': 0,
                'code': product.code,
                'free_qty': 0,
                'id': product.id,
                'move_ids': [],
                'name': product.name,
                'display_name': product.display_name,
                'needs': [],
                'total_qty': 0,
                'uom': product.uom_id.read(['display_name', 'factor'])[0],
            } for product in products
        }

        for move in moves:
            if move.state in ['cancel', 'draft']:
                continue
            product = move.product_id

            product_line = product_lines.get(product.id)
            product_line['move_ids'].append(move.id)
            quantity = move.product_qty
            product_line['free_qty'] += quantity
            if move.move_dest_ids:
                # Move is already assigned.
                product_line['assigned_qty'] += quantity
                product_line['free_qty'] -= sum(move.product_uom_qty for move in move.move_dest_ids)
            product_line['total_qty'] += quantity

            for move_out in move.move_dest_ids:
                product_line['needs'].append(self._get_out_move_values(move_out))

        # Find needs.
        warehouse = records.picking_type_id.warehouse_id
        wh_location_ids = self.env['stock.location']._search([
            ('id', 'child_of', warehouse.view_location_id.id),
            ('usage', '!=', 'supplier'),
        ])

        allowed_states = ['confirmed', 'partially_available', 'waiting']
        if records[0].state == 'done':
            # Only done moves are allowed to be assigned to already reserved moves.
            allowed_states += ['assigned']

        domain = [
            ('state', 'in', allowed_states),
            ('product_qty', '>', 0),
            ('location_id', 'in', wh_location_ids),
            ('move_orig_ids', '=', False),
            ('product_id', 'in', products.ids),
            *self._get_extra_domain(records)
        ]
        out_moves = self.env['stock.move'].search(
            domain,
            order='priority desc, date, id',
            limit=80  # Set an arbitrary limit of 80 moves to keep thing simple.
        )

        # Records out moves' need on corresponding product line.
        for out_move in out_moves:
            source = (out_move._get_source_document(),)
            if not source:
                continue
            out_values = self._get_out_move_values(out_move)
            product_line = product_lines[out_move.product_id.id]
            product_line['needs'].append(out_values)

        return product_lines

    def _get_moves(self, records):
        if records._name == 'stock.picking':
            return records.move_ids.filtered(
                lambda m: m.product_id.is_storable and m.state != 'cancel'
            )
        return self.env['stock.move']

    def _get_extra_domain(self, records):
        return [('picking_id', 'not in', records.ids)] if records._name == 'stock.picking' else []

    def _get_out_move_values(self, out_move):
        picking = out_move.picking_id
        source = out_move._get_source_document()
        partner_info, picking_info, source_info = False, False, False
        if source and source != picking:
            source_info = {
                'id': source.id,
                'res_model': source._name,
                'display_name': source.display_name,
            }
        if picking:
            picking_info = {
                'id': picking.id,
                'res_model': 'stock.picking',
                'display_name': picking.display_name,
            }
            partner_info = {
                'id': picking.partner_id.id,
                'res_model': 'res.partner',
                'display_name': picking.partner_id.display_name,
            } if picking.partner_id else False
        # To handle different UoM quantities, all qties will be expressed in product's UoM.
        reserved_quantity = out_move.quantity
        if out_move.uom_id != out_move.product_id.uom_id:
            reserved_quantity = out_move.product_id.uom_id._compute_quantity(reserved_quantity, out_move.uom_id)
        return {
            **out_move.read(['date', 'priority', 'state'])[0],
            'favorite': out_move.priority == '1',
            'id': out_move.id,
            'is_reserved': bool(out_move.move_orig_ids),
            'move_orig_ids': out_move.move_orig_ids.ids,
            'partner': partner_info,
            'picking': picking_info,
            'reserved_quantity': reserved_quantity,
            'quantity': out_move.product_qty,
            'source': source_info,
            'uom': out_move.product_id.uom_id.read(['display_name', 'factor'])[0],
        }

    # ACTIONS
    def action_assign(self, src_move_ids, out_move_ids, quantity):
        """TODO"""
        precision = self.env['decimal.precision'].precision_get('Product Unit')
        src_moves = self.env['stock.move'].browse(src_move_ids)
        new_src_moves = self.env['stock.move']
        out_moves = self.env['stock.move'].browse(out_move_ids)
        new_moves_vals = []
        out_to_new_out = OrderedDict()
        outs_to_process = out_moves
        qty_assigned_by_out_move = {}

        for out_move in out_moves:
            if quantity <= 0:
                break  # No more available quantity.
            qty_to_assign = min(quantity, out_move.product_qty)
            qty_assigned_by_out_move[out_move] = qty_to_assign
            quantity -= qty_to_assign
            # Split the out move if not enough quantity to fullfil its demand.
            if out_move.product_id.uom_id.compare(out_move.product_qty, qty_to_assign) == 1:
                original_out_move_uom = self._convert_move_quantity(out_move)
                new_move_vals = out_move._split(out_move.product_qty - qty_to_assign)
                out_move.quantity = min(out_move.quantity, out_move.product_uom_qty)
                outs_to_process -= out_move
                if new_move_vals:
                    new_move_vals[0]['reservation_date'] = out_move.reservation_date
                    if original_out_move_uom:
                        new_move_vals[0]['packaging_uom_id'] = original_out_move_uom.id
                new_moves_vals += new_move_vals
                out_to_new_out[out_move.id] = self.env['stock.move']
        new_outs = self.env['stock.move'].create(new_moves_vals)
        outs_to_process = qty_assigned_by_out_move.keys()
        # Don't do action confirm to avoid creating additional unintentional reservations.
        new_outs.write({'state': 'confirmed'})
        for i, k in enumerate(out_to_new_out.keys()):
            out_to_new_out[k] = new_outs[i]

        for src_move in src_moves:
            move_quantity = src_move.product_qty or src_move.uom_id._compute_quantity(
                src_move.quantity,
                src_move.product_id.uom_id,
                rounding_method='HALF-UP'
            )
            already_assigned_qty = sum(src_move.move_dest_ids.mapped('product_qty'))
            available_quantity = move_quantity - already_assigned_qty
            if src_move.product_id.uom_id.compare(0, available_quantity) >= 0:
                # In move is already completely linked => don't count it again.
                continue

            outs_fully_processed = self.env['stock.move']
            for out_move in outs_to_process:
                linked_qty = min(available_quantity, qty_assigned_by_out_move[out_move])
                available_quantity -= linked_qty
                if src_move.state == 'done' and linked_qty:
                    if out_move.uom_id != src_move.product_id.uom_id:
                        linked_qty = out_move.uom_id._compute_quantity(linked_qty, src_move.product_id.uom_id)
                    out_move.quantity += linked_qty
                    qty_assigned_by_out_move[out_move] -= linked_qty
                elif src_move.state != 'done' and\
                     float_compare(linked_qty, src_move.product_qty, precision_digits=precision) != 0:
                    # Split source move to allocate only needed quantity.
                    new_move_vals = src_move._split(src_move.product_qty - linked_qty)
                    new_move = self.env['stock.move'].create(new_move_vals)
                    new_move._action_confirm(merge=False)
                    new_src_moves |= new_move
                    # Update source move quantity.
                    src_move.quantity = src_move.product_uom_qty
                self._allocate_moves(src_move, out_move)
                if qty_assigned_by_out_move[out_move] == 0:
                    outs_fully_processed += out_move
                if src_move.product_id.uom_id.compare(0, available_quantity) >= 0:
                    # No more qty to assign from this source: stop looping on out moves.
                    break
            outs_to_process -= outs_fully_processed

        (out_moves | new_outs)._recompute_state()
        return {
            'in_moves': [move.id for move in (src_moves | new_src_moves)],
            'out_moves': [self._get_out_move_values(out_move) for out_move in out_moves | new_outs],
        }

    def action_unassign(self, src_move_ids, out_move_ids, quantity):
        """TODO"""
        src_moves = self.env['stock.move'].browse(src_move_ids)
        out_moves = self.env['stock.move'].browse(out_move_ids)
        freed_src_moves = self.env['stock.move']
        out_moves_to_merge = self.env['stock.move']
        out_moves_to_return = self.env['stock.move']
        outs_to_process = out_moves
        freed_quantity = 0
        for src_move in src_moves:
            for out_move in outs_to_process:
                if src_move not in out_move.move_orig_ids:
                    continue
                freed_qty = out_move.product_uom_qty
                freed_quantity += freed_qty
                self._unallocate_moves(src_move, out_move)
                out_moves_to_merge |= out_move
                freed_src_moves += src_move

        # Try to merge only free source moves.
        moves_to_merge = src_moves.filtered(lambda mv: not mv.move_dest_ids)
        src_moves -= moves_to_merge
        src_moves += freed_src_moves._merge_moves(merge_into=moves_to_merge)

        # Handle annoying use cases where we need to split the out move:
        # 1. batch reserved + individual picking unreserved
        # 2. moves linked from backorder generation
        for out_move in out_moves:
            qty_still_linked = sum(out_move.move_orig_ids.mapped('product_qty'))
            split_vals = out_move._split(qty_still_linked)
            new_move_vals = len(split_vals) >= 1 and split_vals[0]
            if new_move_vals:
                new_move_vals['procure_method'] = 'make_to_order'
                new_move_vals['reservation_date'] = out_move.reservation_date
                new_out = self.env['stock.move'].create(new_move_vals)
                # Don't do action confirm to avoid creating additional unintentional reservations.
                new_out.write({'state': 'confirmed'})
                out_moves_to_return |= new_out
                out_move.move_line_ids.move_id = new_out
                (out_move | new_out)._compute_quantity()
                if new_out.quantity > new_out.product_qty:
                    # Extra reserved amount goes to no longer linked out.
                    reserved_amount_to_remain = new_out.quantity - new_out.product_qty
                    for move_line_id in new_out.move_line_ids:
                        if reserved_amount_to_remain <= 0:
                            break
                        if move_line_id.quantity_product_uom > reserved_amount_to_remain:
                            new_move_line = move_line_id.copy({'quantity': 0})
                            new_move_line.quantity = out_move.product_id.uom_id._compute_quantity(move_line_id.quantity_product_uom - reserved_amount_to_remain, move_line_id.uom_id, rounding_method='HALF-UP')
                            move_line_id.quantity -= new_move_line.quantity
                            move_line_id.move_id = out_move
                            break
                        else:
                            move_line_id.move_id = out_move
                            reserved_amount_to_remain -= move_line_id.quantity_product_uom
                    (out_move | new_out)._compute_quantity()
                out_move.move_orig_ids = False
                new_out._recompute_state()

        # Check if out moves can be merged (they can have be split by previous allocation.)
        out_moves_to_return |= out_moves_to_merge._merge_moves()

        return {
            'freed_quantity': freed_quantity,
            'in_moves': [move.id for move in src_moves],
            # TODO: to check, normally we have to return `out_moves_to_return` values, calling `exists` shouldn't be needed.
            'out_moves': [self._get_out_move_values(out_move) for out_move in out_moves if out_move.exists()],
        }

    # MOVES METHODS
    def _allocate_moves(self, in_move, out_move):
        """ Assign out move as the in move's destination, and share reference
        across source documents."""
        allocated_location = in_move.picking_type_id.allocated_location_id
        in_move.move_dest_ids |= out_move
        out_move.procure_method = 'make_to_order'
        if (out_ref := out_move.reference_ids) and (in_source := in_move._get_source_document()):
            in_source._add_reference(out_ref)
        if (in_ref := in_move.reference_ids) and (out_source := out_move._get_source_document()):
            out_source._add_reference(in_ref)

        # If in move is not done yet and an allocated location is defined, update its destination
        # to use the allocated location. Out move's source location will be updated only when the
        # operation is done (see `_apply_allocation`).
        if allocated_location and in_move.state != 'done':
            in_move.location_dest_id = allocated_location
            in_move.move_line_ids.location_dest_id = allocated_location

    def _unallocate_moves(self, in_move, out_move):
        """ Unassign out move as the in move's destination, and remove shared
        reference across source documents if any."""
        allocated_location = in_move.picking_type_id.allocated_location_id
        if out_ref := out_move.reference_ids:
            in_move._get_source_document()._remove_reference(out_ref)
        if in_ref := in_move.reference_ids:
            out_move._get_source_document()._remove_reference(in_ref)
        out_move._break_mto_link(in_move)
        if allocated_location and in_move.state != 'done':
            # Reset in move's destination location to the default one.
            default_dest_location = in_move.picking_id.location_dest_id or in_move.picking_type_id.default_location_dest_id
            in_move.location_dest_id = default_dest_location

    def _convert_move_quantity(self, move):
        """ Converts the move's UoM into its product's UoM if needed and returns
        the original move's UoM in case a conversion happened.
        This conversion is important because if we need to split the move and it
        uses different UoM than the product's one, we could end up with decimal value.
        Eg.: Imagine 2 units are allocated to a demand of 1 pack of 6, if we
        keep pack of 6 UoM, will we end with two moves:
            - Allocated 0.33 pack of six (2 units);
            - Remaining demand of 4 units (once split, new move uses product's UoM).
        In the report, the 0.33 pack of six will be converted into units, so 1.98 units instead
        of a clean 2 units...
        This missing 0.02 units will completely destroy the allocable quantity compute.
        TODO: it would be better to have a test than an explanation here.
        """
        original_uom = False
        product_uom = move.product_id.uom_id
        # If we need to split the move and it uses different UoM than the product's one,
        # we convert its quantity into the product's UoM to avoid messy quantity decimal.
        if move.uom_id != product_uom:
            original_uom = move.uom_id
            move.uom_id = product_uom
            move.product_uom_qty *= original_uom.factor / product_uom.factor
            move.packaging_uom_id = original_uom
        return original_uom
