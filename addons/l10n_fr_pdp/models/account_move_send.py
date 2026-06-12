from odoo import api, models


class AccountMoveSend(models.AbstractModel):
    _inherit = 'account.move.send'

    @api.model
    def _get_default_sending_method(self, move) -> str:
        # EXTENDS 'account_peppol' to not select Peppol / PDP for B2C invoices
        partner = move.commercial_partner_id.with_company(move.company_id)
        if move.company_id._get_peppol_proxy_type() != 'pdp' or not partner._l10n_fr_pdp_is_b2c():
            return super()._get_default_sending_method(move)
        return 'email'

    # -------------------------------------------------------------------------
    # SENDING METHODS
    # -------------------------------------------------------------------------

    def _get_default_invoice_edi_format(self, move, **kwargs) -> str:
        # EXTENDS 'account'
        if (
            'peppol' in kwargs.get('sending_methods', [])
            and move.company_id._get_peppol_proxy_type() == 'pdp'
            and move.partner_id._get_pdp_receiver_identification_info()[0] == 'pdp'
        ):
            return 'ubl_21_fr'
        return super()._get_default_invoice_edi_format(move, **kwargs)

    def _is_applicable_to_company(self, method, company):
        # EXTENDS 'account'
        if method == 'peppol' and company._get_peppol_proxy_type() == 'pdp':
            return company.account_peppol_proxy_state == 'receiver'
        return super()._is_applicable_to_company(method, company)

    def _get_peppol_document_params(self, partner, invoice, invoice_data):
        edi_user, document = super()._get_peppol_document_params(partner, invoice, invoice_data)
        if edi_user.proxy_type == 'pdp':
            document.update({
                'flow_number': 2,
                'force_peppol_only': not invoice.company_id.l10n_fr_pdp_send_to_ppf,
            })
        return edi_user, document

    def _send_peppol_documents(self, invoices_data_peppol, edi_user, params):
        pdp_moves = self.env['account.move']
        if edi_user.proxy_type == 'pdp':
            for move in invoices_data_peppol:
                if move.partner_id._get_pdp_receiver_identification_info()[0] == 'pdp':
                    pdp_moves += move
        previous_messages = {move.id: move.message_ids for move in pdp_moves}
        res = super()._send_peppol_documents(invoices_data_peppol, edi_user, params)
        if pdp_moves:
            peppol_message = self.env._("The invoice has been sent to the Peppol Access Point. The following attachments were sent with the XML:")
            pdp_message = self.env._("The invoice has been sent to the Approved Platform. The following attachments were sent with the XML:")
            for move in pdp_moves:
                new_messages = move.message_ids - previous_messages[move.id]
                for message in new_messages.filtered(lambda m: peppol_message in m.body):
                    message.body = message.body.replace(peppol_message, pdp_message)
        return res
