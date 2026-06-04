from odoo.exceptions import ValidationError
from odoo.tests import tagged, TransactionCase


@tagged('post_install', '-at_install')
class TestPartnerIdentifiers(TransactionCase):

    def test_identifier_proxy_gln(self):
        """ Test the "proxy" field (compute/inverse on the JSON) behavior. """
        partner = self.env['res.partner'].create({
            'name': 'Test Partner GLN',
            'country_id': self.env.ref('base.fr').id,
        })

        partner.global_location_number = '9780471117094'
        self.assertEqual(partner.additional_identifiers, {'EAN_GLN': '9780471117094'})
        partner.global_location_number = False
        self.assertFalse(partner.additional_identifiers)

        partner._set_additional_identifier('EAN_GLN', '9780471117094')
        self.assertEqual(partner.additional_identifiers, {'EAN_GLN': '9780471117094'})
        partner.global_location_number = ''
        self.assertFalse(partner.additional_identifiers)

        with self.assertRaisesRegex(ValidationError, "Invalid identifier: EAN/GLN."):
            partner.global_location_number = 'wrong_gln'
