# Part of Odoo. See LICENSE file for full copyright and licensing details.
from unittest.mock import patch

from odoo.addons.mass_mailing.tests.common import ContactFromPartnerCommon
from odoo.addons.mass_mailing_sms.tests.common import MassSMSCommon
from odoo.tests import RecordCapturer, users, warmup


class TestMailingContactToListAddPartnersSms(MassSMSCommon, ContactFromPartnerCommon):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.PHONE_NUMBERS = ['+32456998877', '+32456000000', '+32456999999', '+32495123456']

    @users('user_marketing')
    @warmup
    def test_from_partners_sms_create_or_link_simple(self):
        partner_1, partner_2, partner_3, partner_4, partner_5 = self.env['res.partner'].create([
            {'name': 'Kate', 'phone': self.PHONE_NUMBERS[0]},
            {'name': 'Noah', 'email': 'noah@example.com', 'phone': self.PHONE_NUMBERS[1]},
            {'name': 'Lea', 'email': 'lea@example.com'},
            {'name': 'Bob the Third', 'phone': self.PHONE_NUMBERS[2]},
            {'name': 'Geraldine', 'email': 'geraldine@example.com', 'phone': self.PHONE_NUMBERS[3]},
        ])
        contact = self.env['mailing.contact'].create([
            {'name': 'Kate', 'mobile': self.PHONE_NUMBERS[0]},
        ])

        self._assert_linked_contacts(partner_1, contact, query_count=7)
        self._assert_linked_contacts(partner_1, contact, query_count=2)  # Fewer as already linked now

        new_contact = self._assert_new_contacts(partner_2, query_count=9)
        self.assertEqual(new_contact.mobile, partner_2.phone)
        self._assert_new_contacts(partner_3 | partner_4 | partner_5, query_count=9)  # Same count as one with one field

    @users('user_marketing')
    @warmup
    def test_from_partners_sms_link_partial_overlap(self):
        """Check that partner and mailing.contact can be matched on non-conflicting partial matches."""
        partners = self.env['res.partner'].create([
            {'name': 'Kate', 'phone': self.PHONE_NUMBERS[0]},
            {'name': 'Noah', 'email': 'noah@example.com', 'phone': self.PHONE_NUMBERS[1]},
            {'name': 'Lea', 'email': 'lea@example.com'},
        ])
        contacts = self.env['mailing.contact'].create([
            {'name': 'Kate', 'mobile': self.PHONE_NUMBERS[0]},
            {'name': 'Noah', 'email': 'noah@example.com'},
            {'name': 'Lea', 'email': 'lea@example.com', 'mobile': self.PHONE_NUMBERS[2]},
        ])
        for case, partner, contact, query_count in zip(
                ('mobile only', 'email + phone on partner', 'email + phone on contact'),
                partners,
                contacts,
                (7, 6, 6)
        ):
            with self.subTest(case=case):
                self._assert_linked_contacts(partner, contact, query_count=query_count)

    @users('user_marketing')
    @warmup
    def test_from_partners_sms_mixed_many(self):
        """Test performance, see `TestMailingContactToListAddPartners.test_from_partners_mixed_many`."""
        self.assertFalse(self.MAX_FROM_PARTNERS % 2, "test written for even number")
        email_vals = [
            {'name': f'Email {i}', 'email': f'sms_perf_{i}@example.com'}
            for i in range(self.MAX_FROM_PARTNERS)
        ]
        phone_vals = [
            {'name': f'Phone {i}', 'phone': f'+3249{i:07d}'}
            for i in range(self.MAX_FROM_PARTNERS)
        ]
        all_partners = self.env['res.partner'].create(email_vals + phone_vals)
        email_partners_half = all_partners[:self.MAX_FROM_PARTNERS // 2]
        phone_partners_half = all_partners[
            self.MAX_FROM_PARTNERS:self.MAX_FROM_PARTNERS + self.MAX_FROM_PARTNERS // 2]
        contacts = self.env['mailing.contact'].create(
            email_vals[:self.MAX_FROM_PARTNERS // 2]
            + [{'name': vals['name'], 'mobile': vals['phone']}
               for vals in phone_vals[:self.MAX_FROM_PARTNERS // 2]]
        )
        with patch('odoo.addons.mass_mailing.models.mailing_contact.MAX_FROM_PARTNERS', self.MAX_FROM_PARTNERS):
            # All MAX_FROM_PARTNERS matchable: half via email_normalized, half via phone_sanitized
            self._assert_linked_contacts(email_partners_half | phone_partners_half, contacts, query_count=8)

        # After linking, new_partners are the only unmatched ones (= MAX_FROM_PARTNERS, no error)
        all_partners.invalidate_recordset()
        contacts.invalidate_recordset()
        with (
            RecordCapturer(self.env['mailing.contact']) as capture,
            self.assertQueryCount(12),
            patch('odoo.addons.mass_mailing.models.mailing_contact.MAX_FROM_PARTNERS', self.MAX_FROM_PARTNERS)
        ):
            result = self.env['mailing.contact']._from_partners(all_partners)

        self.assertEqual(len(result), len(all_partners))
        self.assertEqual(result.partner_id, all_partners)
        self.assertEqual(capture.records, result - contacts)
        self.assertEqual(len(capture.records), self.MAX_FROM_PARTNERS)

    @users('user_marketing')
    @warmup
    def test_from_partners_sms_incompatible_and_best_of_duplicates(self):
        """Check that _from_partners supports email+phone match conflicts and find best match on duplicates."""
        partner_1, partner_2 = self.env['res.partner'].create([
            {'name': 'Liam', 'email': 'liam@example.com', 'phone': self.PHONE_NUMBERS[0]},
            {'name': 'Dave', 'phone': self.PHONE_NUMBERS[1]},
        ])
        contact_1, _contact_2, contact_3 = self.env['mailing.contact'].create([
            {'name': 'Liam', 'email': 'liam@example.com', 'mobile': self.PHONE_NUMBERS[2]},
            {'name': 'Dave', 'mobile': self.PHONE_NUMBERS[1]},
            {'name': 'Dave Duplicate', 'mobile': self.PHONE_NUMBERS[1]},
        ])
        self._assert_new_contacts(partner_1, contact_1, query_count=9)
        self._assert_linked_contacts(partner_2, contact_3)
