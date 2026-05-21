from odoo import Command
from odoo.tests import Form

from odoo.addons.stock.tests.test_report import TestReportsCommon


class TestReportsPickingBatch(TestReportsCommon):
    def test_report_reception_2_two_receipts(self):
        """ Create 1 delivery and 2 receipts where the products being received
        can be reserved for the delivery. Check that the reception report correctly
        shows corresponding potential allocations when receipts have differing states.
        """
        # Creates delivery for reception report to match against
        outgoing_qty = 100
        delivery_form = Form(self.env['stock.picking'], view='stock.view_picking_form')
        delivery_form.partner_id = self.partner
        delivery_form.picking_type_id = self.picking_type_out
        with delivery_form.move_ids.new() as move_line:
            move_line.product_id = self.product
            move_line.product_uom_qty = outgoing_qty
        delivery = delivery_form.save()
        delivery.action_confirm()

        # Create 2 receipts and check its reception report values
        receipt1_qty = 5
        receipt2_qty = 3
        incoming_qty = receipt1_qty + receipt2_qty
        receipt_form = Form(self.env['stock.picking'], view='stock.view_picking_form')
        receipt_form.partner_id = self.partner
        receipt_form.picking_type_id = self.picking_type_in
        with receipt_form.move_ids.new() as move_line:
            move_line.product_id = self.product
            move_line.product_uom_qty = receipt1_qty
        receipt1 = receipt_form.save()

        receipt_form = Form(self.env['stock.picking'], view='stock.view_picking_form')
        receipt_form.partner_id = self.partner
        receipt_form.picking_type_id = self.picking_type_in
        with receipt_form.move_ids.new() as move_line:
            move_line.product_id = self.product
            move_line.product_uom_qty = receipt2_qty
        receipt2 = receipt_form.save()

        batch_receipt = self.env['stock.picking.batch'].create({
            'picking_ids': [Command.link(receipt1.id), Command.link(receipt2.id)],
        })

        # check that report correctly merges draft incoming quantities
        report_values = self.allocation_report._get_report_values('stock.picking.batch', batch_receipt.id)
        product_lines = report_values['product_lines']
        self.assertEqual(len(product_lines), 1, "The report has wrong number of outgoing pickings.")
        self.assertFalse(product_lines[0]['free_qty'], "The receipt IS NOT done => its move quantities ARE NOT available to reserve (i.e. done).")
        out_lines = product_lines[0]['needs']
        self.assertEqual(len(out_lines), 1, "The report has wrong number of outgoing move lines.")

        # import pudb;pudb.set_trace()
        # check that report splits assignable and non-assignable quantities when 1 receipt is draft and other is confirmed
        receipt1.action_confirm()
        # for move in receipt1.move_ids:
        #     move.quantity = move.product_uom_qty
        #     move.picked = True
        report_values = self.allocation_report._get_report_values('stock.picking.batch', batch_receipt.id)

        product_lines = report_values['product_lines']
        out_lines = product_lines[0]['needs']
        self.assertEqual(len(out_lines), 1, "The report has wrong number of lines (1 assignable + 1 not).")
        self.assertEqual(product_lines[0]['free_qty'], receipt1_qty, "Quantity from confirmed receipt should be available")

        # check that we can assign incoming quantities from 2 different CONFIRMED receipts and then unassign just 1 of them afterwards
        receipt2.action_confirm()
        report_values = self.allocation_report._get_report_values('stock.picking.batch', batch_receipt.id)
        product_lines = report_values['product_lines']
        out_lines = product_lines[0]['needs']
        self.assertEqual(len(out_lines), 1, "The report has wrong number of lines (1 outgoing move they are assignable to).")
        self.assertEqual(product_lines[0]['free_qty'], incoming_qty, "The total amount of incoming qty to assign should be receipt1 + receipt2's qties.")
        self.allocation_report.action_assign(batch_receipt.move_ids.ids, delivery.move_ids.ids, incoming_qty)
        mto_move = delivery.move_ids.filtered(lambda m: m.procure_method == 'make_to_order')
        non_mto_move = delivery.move_ids - mto_move
        # check that assigned (MTO) move is correctly created
        self.assertEqual(len(mto_move), 1, "Only 1 delivery move should be MTO")
        self.assertEqual(len(non_mto_move), 1, "Remaining not-assigned outgoing qty should have split into separate move")
        self.assertEqual(mto_move.product_uom_qty, incoming_qty, "Incorrect quantity split for MTO move")
        self.assertEqual(mto_move.state, 'waiting', "MTO move state not correctly set")
        # unassign only 1 of the incoming moves
        self.allocation_report.action_unassign(receipt2.move_ids.ids, mto_move.ids, receipt2_qty)
        mto_move = delivery.move_ids.filtered(lambda m: m.procure_method == 'make_to_order')
        non_mto_moves = delivery.move_ids - mto_move
        self.assertEqual(len(mto_move), 1, "Only 1 delivery move should be MTO")
        self.assertEqual(len(non_mto_moves), 1, "Original split not-assigned outgoing and unassigned moves should be merged")
        self.assertEqual(non_mto_moves.product_uom_qty, outgoing_qty - receipt1_qty, "Incorrect quantity for non-MTO move qty")
        self.assertEqual(mto_move.product_uom_qty, receipt1_qty, "Incorrect quantity split for remaining MTO move qty")
        self.assertEqual(mto_move.state, 'waiting', "MTO move state shouldn't have changed")

        # Once a picking is validated, if the batch itself isn't, this picking will be removed from the batch.
        # So, we validate the batch directly to keep batched receipts.
        batch_receipt.action_done()

        # create clean delivery since moves are split in original delivery + new delivery will auto merge the moves
        delivery.action_cancel()
        delivery2 = delivery.copy()
        self.env['stock.quant'].with_context(inventory_mode=True).create({
            'product_id': self.product.id,
            'location_id': self.stock_location.id,
            'inventory_quantity': outgoing_qty
        }).action_apply_inventory()
        delivery2.action_confirm()
        self.assertEqual(delivery2.move_ids.quantity, outgoing_qty, "Delivery move should already be reserved")
        self.allocation_report.action_assign(batch_receipt.move_ids.ids, delivery2.move_ids.ids, incoming_qty)
        mto_move = delivery2.move_ids.filtered(lambda m: m.procure_method == 'make_to_order')
        non_mto_move = delivery2.move_ids - mto_move
        # check that assigned (MTO) move is correctly created
        self.assertEqual(len(mto_move), 1, "Only 1 delivery move should be MTO")
        self.assertEqual(len(non_mto_move), 1, "Remaining not-assigned outgoing qty should have split into separate move")
        self.assertEqual(mto_move.product_uom_qty, incoming_qty, "Incorrect quantity split for MTO move")
        self.assertEqual(mto_move.state, 'assigned', "MTO move should still be reserved")
        # unassign only 1 of the incoming moves
        self.allocation_report.action_unassign(receipt2.move_ids.ids, mto_move.id, receipt2_qty)
        mto_move = delivery2.move_ids.filtered(lambda m: m.procure_method == 'make_to_order')
        non_mto_moves = delivery2.move_ids - mto_move
        self.assertEqual(len(mto_move), 1, "Only 1 delivery move should be MTO")
        self.assertEqual(len(non_mto_moves), 1, "Original split not-assigned outgoing qty should still exist + new move of unassigned qty")
        self.assertEqual(non_mto_move.product_uom_qty, outgoing_qty - receipt1_qty, "Incorrect quantity split for remaining MTO move qty")
        self.assertEqual(mto_move.product_uom_qty, receipt1_qty, "Incorrect quantity split for remaining MTO move qty")
        self.assertEqual(mto_move.quantity, receipt1_qty, "Incorrect reserved amount split for remaining MTO move qty")
        self.assertEqual(mto_move.state, 'assigned', "MTO move state shouldn't have changed")
