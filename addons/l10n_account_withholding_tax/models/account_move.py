from odoo import api, fields, models


class AccountMove(models.Model):
    _inherit = "account.move"

    withholding_total_amount = fields.Monetary(
        string="Withhold To Be",
        compute="_compute_withholding_total_amounts",
        store=True,
        currency_field='company_currency_id',
    )
    withholding_total_amount_currency = fields.Monetary(
        compute="_compute_withholding_total_amounts",
        store=True,
        currency_field='currency_id',
    )
    withholding_deducted_amount = fields.Monetary(
        string="Withhold Deducted",
        compute="_compute_withholding_amounts",
        store=True,
        currency_field="company_currency_id",
    )
    withholding_deducted_amount_currency = fields.Monetary(
        compute="_compute_withholding_amounts",
        store=True,
        currency_field='currency_id',
    )
    withholding_residual_amount = fields.Monetary(
        string="Withhold Due",
        compute="_compute_withholding_amounts",
        store=True,
        currency_field="company_currency_id",
    )
    withholding_residual_amount_currency = fields.Monetary(
        compute="_compute_withholding_amounts",
        store=True,
        currency_field='currency_id',
    )
    withholding_net_residual_amount = fields.Monetary(
        string="Net Due Amount",
        compute="_compute_withholding_net_residual_amount",
        store=True,
        currency_field="currency_id",
    )

    @api.depends("invoice_line_ids.tax_ids", "invoice_line_ids.price_unit", "invoice_line_ids.quantity", "invoice_line_ids.discount")
    def _compute_withholding_total_amounts(self):
        AccountTax = self.env["account.tax"]

        for move in self:
            withholding_total_amount = 0.0
            withholding_total_amount_currency = 0.0

            if move.is_invoice(include_receipts=True):
                for line in move.invoice_line_ids.filtered(lambda l: l.tax_ids):
                    withholding_taxes = line.tax_ids.filtered(lambda t: t.is_withholding_tax_on_payment)
                    if not withholding_taxes:
                        continue
                    base_line = AccountTax._prepare_base_line_for_taxes_computation(
                        line,
                        tax_ids=withholding_taxes,
                        price_unit=line.price_unit * (1 - (line.discount or 0.0) / 100.0),
                        quantity=line.quantity,
                        currency_id=move.currency_id,
                        calculate_withholding_taxes=True,
                    )

                    AccountTax._add_tax_details_in_base_line(base_line, move.company_id)
                    AccountTax._round_base_lines_tax_details([base_line], move.company_id)
                    tax_details = base_line.get("tax_details", {})
                    taxes_data = tax_details.get("taxes_data", [])

                    for tax_data in taxes_data:
                        tax = tax_data.get("tax")
                        if tax and tax.is_withholding_tax_on_payment:
                            withholding_total_amount += abs(tax_data.get("tax_amount", 0.0))
                            withholding_total_amount_currency += abs(tax_data.get("tax_amount_currency", 0.0))

            move.withholding_total_amount = move.company_currency_id.round(withholding_total_amount)
            move.withholding_total_amount_currency = move.currency_id.round(withholding_total_amount_currency)

    @api.depends("withholding_total_amount_currency", "line_ids.matched_debit_ids", "line_ids.matched_credit_ids")
    def _compute_withholding_amounts(self):
        for move in self:
            withholding_deducted = 0.0
            withholding_deducted_currency = 0.0
            if move.is_invoice(include_receipts=True):
                reconcilable_lines = move.line_ids.filtered(
                    lambda line: line.account_id.reconcile
                )
                for line in reconcilable_lines:
                    partials = line.matched_debit_ids | line.matched_credit_ids

                    for partial in partials:
                        counterpart_line = partial.credit_move_id if partial.debit_move_id == line else partial.debit_move_id
                        counterpart_move = counterpart_line.move_id
                        # payment move contains withholding journal items
                        wth_lines = counterpart_move.line_ids.filtered(
                                        lambda line: (line.tax_line_id and line.tax_line_id.is_withholding_tax_on_payment)
                                    )
                        if wth_lines:
                            withholding_deducted += abs(sum(wth_lines.mapped("balance")))
                if withholding_deducted:
                    withholding_deducted_currency = move.company_currency_id._convert(
                        withholding_deducted,
                        move.currency_id,
                        move.company_id,
                        move.date,
                    )
            move.withholding_deducted_amount = move.company_currency_id.round(withholding_deducted)
            move.withholding_deducted_amount_currency = move.currency_id.round(withholding_deducted_currency)
            move.withholding_residual_amount = move.withholding_total_amount - move.withholding_deducted_amount
            move.withholding_residual_amount_currency = move.withholding_total_amount_currency - move.withholding_deducted_amount_currency

    @api.depends("amount_residual", "withholding_residual_amount_currency")
    def _compute_withholding_net_residual_amount(self):
        for move in self:
            if move.amount_residual:
                move.withholding_net_residual_amount = move.amount_residual - move.withholding_residual_amount_currency
            else:
                move.withholding_net_residual_amount = 0.0

    def is_withhold_entry(self):
        self.ensure_one()
        return (
            self.move_type == 'entry'
            and self.origin_payment_id
            and self.origin_payment_id.withhold == 'withhold'
        )

    def _prepare_payments_widget_reconciled_info(self, partial_info):
        res = super()._prepare_payments_widget_reconciled_info(partial_info)
        res['is_withhold'] = bool(partial_info['aml'].move_id.is_withhold_entry())
        return res

    def _get_name_invoice_report(self):
        self.ensure_one()
        if self.withholding_total_amount or self.withholding_deducted_amount:
            return 'l10n_account_withholding_tax.report_invoice_document'
        return super()._get_name_invoice_report()

    def _get_total_withholding_in_payment_currency(self, payment):
        """
        Returns the total withholding amount of the moves, converted to the
        currency of the payment or payment register.
        This information can be used to compute withholding payment amounts
        and withholding ratios in the payment flow.
        """
        pay_curr = payment.currency_id
        comp_curr = payment.company_currency_id
        payment_date = payment['date'] if payment._name == 'account.payment' else payment['payment_date']

        total = 0.0
        for move in self:
            move_curr = move.currency_id
            if move_curr == pay_curr:
                total += move.withholding_total_amount_currency
            elif move_curr != comp_curr and pay_curr == comp_curr:
                total += move_curr._convert(
                    move.withholding_total_amount_currency,
                    comp_curr,
                    payment.company_id,
                    payment_date,
                )
            else:
                total += comp_curr._convert(
                    move.withholding_total_amount,
                    pay_curr,
                    payment.company_id,
                    payment_date,
                )
        return total
