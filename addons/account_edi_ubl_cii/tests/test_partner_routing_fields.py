from contextlib import contextmanager
from unittest.mock import patch

from odoo.tests import tagged
from odoo.addons.account.tests.common import AccountTestInvoicingCommon


@tagged('post_install', '-at_install')
class TestPartnerRoutingFields(AccountTestInvoicingCommon):

    @contextmanager
    def check_vals(self, partner, expected, reset=True):
        if reset:
            partner.write({
                'country_id': False,
                'routing_scheme': False,
                'routing_endpoint': False,
            })
        yield
        partner.country_id = self.env.ref('base.ba')
        self.assertEqual((partner.routing_scheme, partner.routing_endpoint), expected)

    def test_routing_scheme_endpoint(self):
        partner = self.company_data['company'].partner_id

        partner.additional_identifiers = {'DK_CVR': "12345674"}
        partner.vat = "BA12345674"

        # Base case -> (0184, additional_identifiers)
        with self.check_vals(partner, expected=("0184", partner._get_additional_identifier('DK_CVR'))):
            pass

        # No EN -> (9924, vat)
        partner.additional_identifiers = False
        with self.check_vals(partner, expected=("9924", partner.vat)):
            pass

        # No EN nor vat -> (0184, False)
        with self.check_vals(partner, expected=(False, False)):
            partner.write({
                'additional_identifiers': False,
                'vat': False,
            })

        # Create a partner, fill the peppol fields, then set the country
        partner_1 = self.env['res.partner'].create({
            'name': "A new partner",
            'routing_scheme': '0184',
            'routing_endpoint': '12345674'
        })
        with self.check_vals(partner_1, expected=('0184', '12345674'), reset=False):
            pass

        # Create a partner, set the country, then fill the peppol fields
        partner_2 = self.env['res.partner'].create({
            'name': "A new partner",
            'country_id': self.env.ref('base.ba').id,
        })
        with self.check_vals(partner_2, expected=('0184', '12345674'), reset=False):
            partner_2.routing_scheme = '0184'
            partner_2.routing_endpoint = '12345674'

        # Change the country, the value is not changed since there is no better value so far
        partner_2.country_id = self.env.ref('base.be')
        self.assertEqual((partner_2.routing_scheme, partner_2.routing_endpoint), ('0184', '12345674'))
        # Change the country and add a new additional identifier, endpoint is recomputed
        partner_2.additional_identifiers = {'BE_EN': '0477.472.701'}
        self.assertEqual((partner_2.routing_scheme, partner_2.routing_endpoint), ('0208', '0477472701'))

    def test_partner_ubl_cii_formats(self):
        def _get_ubl_cii_formats_info(self):
            return {
                'ubl_no_country': {
                    'supported_networks': ['peppol'],
                    'countries': False,
                },
                'peppol': {
                    'supported_networks': ['peppol'],
                    'countries': ['NZ', 'AU'],
                },
                'cii': {
                    'sequence': 90,
                    'supported_networks': False,
                    'countries': ['AU'],
                },
            }

        Partner = self.env['res.partner']
        partner_nz = self.env['res.partner'].create({
            'name': "NZ partner",
            'country_id': self.env.ref('base.nz').id,
        })
        partner_be = self.env['res.partner'].create({
            'name': "BE partner",
            'country_id': self.env.ref('base.be').id,
        })
        partner_au = self.env['res.partner'].create({
            'name': "AU partner",
            'country_id': self.env.ref('base.au').id,
        })
        with patch.object(self.env.registry['res.partner'], '_get_ubl_cii_formats_info', _get_ubl_cii_formats_info):
            self.assertEqual(Partner._get_ubl_cii_formats(), ['ubl_no_country', 'peppol', 'cii'])
            self.assertEqual(Partner._get_ubl_cii_formats_by_country()['NZ'], ['peppol'])
            self.assertEqual(Partner._get_ubl_cii_formats_by_country()['AU'], ['peppol', 'cii'])
            self.assertEqual(Partner._get_peppol_formats(), ['ubl_no_country', 'peppol'])
            self.assertEqual(partner_au._get_suggested_ubl_cii_edi_format(), 'cii')  # AU matches 2 formats but 'cii' has a lower sequence
            self.assertEqual(partner_nz._get_suggested_ubl_cii_edi_format(), 'peppol')
            self.assertFalse(partner_be._get_suggested_ubl_cii_edi_format())

    def test_routing_endpoint_sanitized_be_additional_identifiers(self):
        partner = self.env['res.partner'].create({
            'name': "BE partner dots",
            'country_id': self.env.ref('base.be').id,
            'additional_identifiers': {'BE_EN': '0477.472.701'},
            'vat': False
        })
        self.assertEqual(partner.routing_scheme, '0208')
        self.assertEqual(partner.routing_endpoint, '0477472701')
