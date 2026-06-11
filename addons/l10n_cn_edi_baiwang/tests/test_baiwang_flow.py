# Part of Odoo. See LICENSE file for full copyright and licensing details.
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from odoo.exceptions import UserError
from odoo.tests import tagged

from odoo.addons.account.tests.test_account_move_send import TestAccountMoveSendCommon
from odoo.addons.l10n_cn_edi_baiwang.models.baiwang_client import BaiwangClient


@tagged('post_install_l10n', 'post_install', '-at_install')
class TestL10nCnBaiwangFlow(TestAccountMoveSendCommon):

    @classmethod
    @TestAccountMoveSendCommon.setup_country('cn')
    def setUpClass(cls):
        super().setUpClass()
        cls.company_data['company'].write({
            'vat': '91310000TEST12345X',
            'l10n_cn_baiwang_app_key': 'app-key',
            'l10n_cn_baiwang_app_secret': 'app-secret',
            'l10n_cn_baiwang_username': 'demo-user',
            'l10n_cn_baiwang_password': 'demo-password',
            'l10n_cn_baiwang_salt': 'demo-salt',
            'l10n_cn_baiwang_org_auth_code': 'demo-org',
        })
        cls.partner_a.country_id = cls.env.ref('base.cn')

    def _create_posted_invoice(self):
        invoice = self.init_invoice(
            'out_invoice',
            partner=self.partner_a,
            products=self.product_a,
            taxes=self.tax_sale_a,
        )
        invoice.action_post()
        return invoice

    def test_01_offline_issue_does_not_mark_failed(self):
        invoice = self._create_posted_invoice()

        with patch(
            'odoo.addons.l10n_cn_edi_baiwang.models.account_move.BaiwangClient.ensure_connection',
            side_effect=UserError('Offline: DNS failure'),
        ), patch(
            'odoo.addons.l10n_cn_edi_baiwang.models.account_move.BaiwangClient.issue_invoice',
            side_effect=AssertionError('issue_invoice should not be called when connectivity precheck fails'),
        ):
            error_message = invoice._l10n_cn_baiwang_issue_invoice()

        self.assertEqual(error_message, 'Offline: DNS failure')
        self.assertNotEqual(invoice.l10n_cn_baiwang_state, 'failed')
        self.assertFalse(invoice.l10n_cn_baiwang_error_message)
        self.assertFalse(invoice.l10n_cn_baiwang_serial_no)

    def test_02_reversal_wizard_propagates_red_form_reason(self):
        invoice = self._create_posted_invoice()

        wizard = self.env['account.move.reversal'].with_context(
            active_ids=invoice.ids,
            active_model='account.move',
        ).create({
            'journal_id': invoice.journal_id.id,
            'reason': 'placeholder',
            'l10n_cn_baiwang_red_form_type': '02',
        })
        wizard.reverse_moves()

        self.assertEqual(wizard.new_move_ids.move_type, 'out_refund')
        self.assertEqual(wizard.new_move_ids.l10n_cn_baiwang_red_form_type, '02')

    def test_03_call_api_blocks_when_connectivity_check_fails(self):
        client = BaiwangClient(self.company_data['company'])

        with patch.object(client, 'ensure_connection', side_effect=UserError('No network')), patch.object(
            client,
            '_get_token',
            side_effect=AssertionError('_get_token should not be called when offline'),
        ):
            with self.assertRaisesRegex(UserError, 'No network'):
                client.call_api('baiwang.output.invoice.query', body={}, version='6.0')

    def test_04_subscribe_action_uses_iap_callback_url(self):
        company = self.company_data['company']
        settings = self.env['res.config.settings'].create({'company_id': company.id})

        action = settings.action_l10n_cn_baiwang_subscribe()

        self.assertEqual(action['type'], 'ir.actions.act_url')
        parsed = urlparse(action['url'])
        query = parse_qs(parsed.query)
        self.assertEqual(query.get('taxNo'), [company.vat])
        self.assertTrue(query.get('requestId'))
        self.assertTrue(query.get('callbackUrl'))
        self.assertIn('/l10n_cn_edi_baiwang/callback/order_complete', query['callbackUrl'][0])
        self.assertIn('requestId=', query['callbackUrl'][0])

    def test_05_sync_registration_status_updates_company(self):
        company = self.company_data['company']
        settings = self.env['res.config.settings'].create({'company_id': company.id})

        with patch(
            'odoo.addons.l10n_cn_edi_baiwang.models.res_config_settings.iap_tools.iap_jsonrpc',
            return_value={
                'success': True,
                'subscription_status': 'authorized',
                'org_auth_code': 'org-from-iap',
            },
        ):
            settings.action_l10n_cn_baiwang_sync_registration_status()

        self.assertEqual(company.l10n_cn_baiwang_subscription_status, 'authorized')
        self.assertEqual(company.l10n_cn_baiwang_org_auth_code, 'org-from-iap')

    def test_06_sync_registration_status_uses_proxy_user_when_available(self):
        company = self.company_data['company']
        private_key = self.env['certificate.key']._generate_rsa_private_key(company, name='baiwang_test_proxy_key')
        self.env['account_edi_proxy_client.user'].create({
            'id_client': 'baiwang-test-client',
            'company_id': company.id,
            'edi_identification': company.vat,
            'private_key_id': private_key.id,
            'proxy_type': 'l10n_cn_edi_baiwang',
            'edi_mode': company.l10n_cn_edi_mode,
            'refresh_token': 'ZGVtbw==',
        })
        settings = self.env['res.config.settings'].create({'company_id': company.id})

        with patch(
            'odoo.addons.l10n_cn_edi_baiwang.models.account_edi_proxy_user.AccountEdiProxyClientUser._l10n_cn_baiwang_contact_proxy',
            return_value={
                'success': True,
                'subscription_status': 'authorized',
                'org_auth_code': 'org-from-proxy',
            },
        ) as proxy_call, patch(
            'odoo.addons.l10n_cn_edi_baiwang.models.res_config_settings.iap_tools.iap_jsonrpc',
        ) as iap_jsonrpc:
            settings.action_l10n_cn_baiwang_sync_registration_status()

        self.assertTrue(proxy_call.called)
        self.assertFalse(iap_jsonrpc.called)
        self.assertEqual(company.l10n_cn_baiwang_subscription_status, 'authorized')
        self.assertEqual(company.l10n_cn_baiwang_org_auth_code, 'org-from-proxy')

    def test_07_red_form_required_only_for_draft_refund_of_issued_invoice(self):
        invoice = self._create_posted_invoice()
        invoice.l10n_cn_baiwang_invoice_no = '24442000000071309399'

        wizard = self.env['account.move.reversal'].with_context(
            active_ids=invoice.ids,
            active_model='account.move',
        ).create({
            'journal_id': invoice.journal_id.id,
            'reason': 'placeholder',
            'l10n_cn_baiwang_red_form_type': '01',
        })
        wizard.reverse_moves()
        credit_note = wizard.new_move_ids

        self.assertEqual(credit_note.state, 'draft')
        self.assertTrue(credit_note.l10n_cn_baiwang_red_form_required)

