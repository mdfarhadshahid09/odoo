# Part of Odoo. See LICENSE file for full copyright and licensing details.
from urllib.parse import urlencode

from odoo import fields, models
from odoo.addons.iap.tools import iap_tools
from odoo.exceptions import UserError

from .baiwang_client import BaiwangClient


class ResConfigSettings(models.TransientModel):
    _inherit = 'res.config.settings'

    # ------------------
    # Fields declaration
    # ------------------

    l10n_cn_edi_mode = fields.Selection(related="company_id.l10n_cn_edi_mode", readonly=False)
    l10n_cn_edi_company_vat = fields.Char(string="Company Tax ID", related="company_id.vat")
    l10n_cn_accept_processing = fields.Boolean()
    l10n_cn_baiwang_app_key = fields.Char(related="company_id.l10n_cn_baiwang_app_key", readonly=False)
    l10n_cn_baiwang_app_secret = fields.Char(related="company_id.l10n_cn_baiwang_app_secret", readonly=False)
    l10n_cn_baiwang_username = fields.Char(related="company_id.l10n_cn_baiwang_username", readonly=False)
    l10n_cn_baiwang_password = fields.Char(related="company_id.l10n_cn_baiwang_password", readonly=False)
    l10n_cn_baiwang_salt = fields.Char(related="company_id.l10n_cn_baiwang_salt", readonly=False)
    l10n_cn_baiwang_org_auth_code = fields.Char(related="company_id.l10n_cn_baiwang_org_auth_code", readonly=False)
    l10n_cn_baiwang_subscription_status = fields.Selection(
        related="company_id.l10n_cn_baiwang_subscription_status",
        readonly=True,
    )

    # ----------------
    # Action methods
    # ----------------

    def action_l10n_cn_baiwang_test_connection(self):
        """Test Baiwang API connection by attempting OAuth token retrieval."""
        self.ensure_one()
        # Save pending changes first
        self.execute()
        client = BaiwangClient(self.company_id)
        client._get_token()
        return {
            'type': 'ir.actions.client',
            'tag': 'display_notification',
            'params': {
                'title': "Connection Successful",
                'message': "Successfully authenticated with Baiwang API.",
                'type': 'success',
                'sticky': False,
            },
        }

    def action_open_company_form(self):
        """ This will be used to ease the configuration by allowing to quickly access the company. """
        self.ensure_one()
        return {
            'type': 'ir.actions.act_window',
            'res_id': self.env.company.id,
            'res_model': 'res.company',
            'target': 'new',
            'view_mode': 'form',
        }

    def _l10n_cn_baiwang_get_iap_callback_url(self, callback_path):
        base_url = self.env['ir.config_parameter'].sudo().get_param(
            'l10n_cn_baiwang.iap_callback_base_url',
            default='https://iap.odoo.com/l10n_cn_edi_baiwang/callback',
        ).rstrip('/')
        return f"{base_url}{callback_path}"

    def _l10n_cn_baiwang_build_external_url(self, base_url, company, callback_path):
        callback_url = self._l10n_cn_baiwang_get_iap_callback_url(callback_path)
        query_string = urlencode({
            'taxNo': company.vat or '',
            'companyName': company.name or '',
            'callbackUrl': callback_url,
        })
        separator = '&' if '?' in base_url else '?'
        return f"{base_url}{separator}{query_string}"

    def action_l10n_cn_baiwang_subscribe(self):
        self.ensure_one()
        company = self.company_id
        if not company.vat:
            raise UserError(self.env._("Please set the company Tax ID before subscribing to Baiwang."))
        subscribe_url = self.env['ir.config_parameter'].sudo().get_param(
            'l10n_cn_baiwang.subscription_url',
            default='https://www-pre.baiwang.com',
        )
        target_url = self._l10n_cn_baiwang_build_external_url(
            subscribe_url,
            company,
            '/l10n_cn_edi_baiwang/callback/order_complete',
        )
        return {
            'type': 'ir.actions.act_url',
            'url': target_url,
            'target': 'new',
        }

    def action_l10n_cn_baiwang_authorize(self):
        self.ensure_one()
        company = self.company_id
        if company.l10n_cn_baiwang_subscription_status == 'not_subscribed':
            raise UserError(self.env._("Please complete Baiwang subscription first."))
        authorize_url = self.env['ir.config_parameter'].sudo().get_param(
            'l10n_cn_baiwang.authorization_url',
            default='https://www-pre.baiwang.com',
        )
        target_url = self._l10n_cn_baiwang_build_external_url(
            authorize_url,
            company,
            '/l10n_cn_edi_baiwang/callback/org_auth_code',
        )
        return {
            'type': 'ir.actions.act_url',
            'url': target_url,
            'target': 'new',
        }

    def action_l10n_cn_baiwang_sync_registration_status(self):
        self.ensure_one()
        company = self.company_id
        if not company.vat:
            raise UserError(self.env._("Please set the company Tax ID before syncing registration status."))

        endpoint = self.env['ir.config_parameter'].sudo().get_param(
            'l10n_cn_baiwang.iap_registration_endpoint',
            default='https://iap.odoo.com/api/l10n_cn_edi_baiwang/1/get_registration_state',
        )
        response = iap_tools.iap_jsonrpc(endpoint, params={'tax_no': company.vat}, timeout=20)
        if not response or not response.get('success'):
            raise UserError(self.env._("Could not sync registration status from IAP."))

        values = {}
        if status := response.get('subscription_status'):
            values['l10n_cn_baiwang_subscription_status'] = status
        if org_auth_code := response.get('org_auth_code'):
            values['l10n_cn_baiwang_org_auth_code'] = org_auth_code
            values['l10n_cn_baiwang_subscription_status'] = 'authorized'

        if values:
            company.sudo().write(values)

        return {
            'type': 'ir.actions.client',
            'tag': 'display_notification',
            'params': {
                'title': self.env._("Sync complete"),
                'message': self.env._("Registration status has been synchronized from IAP."),
                'type': 'success',
                'sticky': False,
            },
        }
