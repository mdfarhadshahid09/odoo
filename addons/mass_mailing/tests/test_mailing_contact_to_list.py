from datetime import datetime
from unittest.mock import patch

from odoo import Command, exceptions
from odoo.addons.mass_mailing.tests.common import ContactFromPartnerCommon, MassMailCommon
from odoo.tests import Form, RecordCapturer, tagged, users, warmup


@tagged('mailing_list')
class TestMailingContactToList(MassMailCommon):

    @users('user_marketing')
    def test_mailing_contact_to_list(self):
        contacts = self.env['mailing.contact'].create([{
            'name': 'Contact %02d',
            'email': 'contact_%02d@test.example.com',
        } for x in range(30)])

        self.assertEqual(len(contacts), 30)
        self.assertEqual(contacts.list_ids, self.env['mailing.list'])

        mailing = self.env['mailing.list'].create({
            'name': 'Contacts Agregator',
        })

        # create wizard with context values
        wizard_form = Form(self.env['mailing.contact.to.list'].with_context(default_contact_ids=contacts.ids))
        self.assertEqual(wizard_form.contact_ids.ids, contacts.ids)

        # set mailing list and add contacts
        wizard_form.mailing_list_id = mailing
        wizard = wizard_form.save()
        frozen_time = datetime(2025, 1, 1, 0, 0)
        with self.mock_datetime_and_now(frozen_time):
            action = wizard.action_add_contacts()
            self.assertEqual(contacts.list_ids, mailing)
            create_dates = contacts.subscription_ids.mapped('create_date')
            self.assertTrue(all(date == frozen_time for date in create_dates), "All create dates should be equal to frozen datetime")
        self.assertEqual(action["type"], "ir.actions.act_window")


@tagged('mailing_list')
class TestMailingContactToListAddPartners(MassMailCommon, ContactFromPartnerCommon):
    """Tests for mailing.contact._from_partners and related pairing/creation logic."""

    def _setup_too_many_partners(self):
        vals = [
            {'name': f'Name {idx}', 'email': f'email_{idx}@test.example.com'}
            for idx in range(self.MAX_FROM_PARTNERS * 2)
        ]
        partners = self.env['res.partner'].create(vals)
        contacts = self.env['mailing.contact'].create(vals[:self.MAX_FROM_PARTNERS])

        partners.invalidate_recordset()
        contacts.invalidate_recordset()
        return partners, contacts

    @users('user_marketing')
    @warmup
    def test_from_partners_and_compute_use_context_contact(self):
        self._create_mailing_list()
        mailing_list_context = {'default_list_ids': self.mailing_list_1.ids}

        partner = self.env['res.partner'].create({
            'name': 'Already Linked',
            'email': 'prelinked_context@test.example.com',
        })
        more_subs, many_subs_unsynced, current_list_opt_out = contacts = self.env['mailing.contact'].create([
            {
                'name': 'More Subs',
                'email': 'prelinked_context@test.example.com',
                'partner_id': partner.id,
                'subscription_ids': [
                    Command.create({'list_id': self.mailing_list_2.id}),
                    Command.create({'list_id': self.mailing_list_3.id}),
                ],
            },
            {
                'name': 'More Subs Unsynced',
                'email': 'prelinked_context_unsynced@test.example.com',
                'partner_id': partner.id,
                'subscription_ids': [
                    Command.create({'list_id': self.mailing_list_1.id}),
                    Command.create({'list_id': self.mailing_list_2.id}),
                    Command.create({'list_id': self.mailing_list_3.id}),
                ],
            },
            {
                'name': 'Subscribed',
                'email': 'prelinked_context@test.example.com',
                'partner_id': partner.id,
                'subscription_ids': [Command.create({'list_id': self.mailing_list_1.id, 'opt_out': True})],
            },
        ])

        self.assertEqual(more_subs._get_sort_key(
            self.mailing_list_1.id, partner=more_subs.partner_id),
            (False, False, 2, 1, more_subs.id))
        self.assertEqual(many_subs_unsynced._get_sort_key(
            self.mailing_list_1.id, partner=many_subs_unsynced.partner_id),
            (False, True, 3, 0, many_subs_unsynced.id))
        self.assertEqual(current_list_opt_out._get_sort_key(
            self.mailing_list_1.id, partner=current_list_opt_out.partner_id),
            (True, True, 0, 1, current_list_opt_out.id))

        self.assertEqual(partner.mailing_contact_ids, contacts)
        self.assertEqual(partner.mailing_contact_id, many_subs_unsynced,
                         'Contact with most subs should be preferred.')
        self.assertEqual(
            partner.with_context(mailing_list_context).mailing_contact_id, current_list_opt_out,
            'Contact opted out of context list should be preferred in _compute_mailing_contact_id.')

        with RecordCapturer(self.env['mailing.contact']) as capture:
            result = self.env['mailing.contact'].with_context(mailing_list_context)._from_partners(partner)

        self.assertFalse(capture.records)
        self.assertEqual(result, current_list_opt_out,
                         'Contact opted out of context list should be preferred in _from_partners.')

        (many_subs_unsynced | current_list_opt_out).unlink()
        self.assertEqual(partner.mailing_contact_ids, more_subs)
        self.assertFalse(partner.with_context(mailing_list_context).mailing_contact_id)

    @users('user_marketing')
    @warmup
    def test_from_partners_create_or_link_simple(self):
        partner_1, partner_2, partner_3 = self.env['res.partner'].create([
            {'name': 'Alice', 'email': 'alice@test.example.com'},
            {'name': 'Bob', 'email': 'bob@test.example.com'},
            {'name': 'Grace', 'email': 'grace@test.example.com'},
        ])
        contact_1, contact_2 = self.env['mailing.contact'].create([
            {'name': 'Alice', 'email': 'alice@test.example.com', 'partner_id': partner_1.id},
            {'name': 'Bob', 'email': 'bob@test.example.com'},
        ])

        self._assert_linked_contacts(partner_1, contact_1, query_count=2)  # Already linked
        self._assert_linked_contacts(partner_2, contact_2, query_count=7)
        contact = self._assert_new_contacts(partner_3, query_count=8)
        self.assertEqual(contact.email, partner_3.email)

    @users('user_marketing')
    @warmup
    def test_from_partners_duplicate_partners_to_one_contact(self):
        partner_one, partner_newer_duplicate = partners = self.env['res.partner'].create([
            {'name': 'Older', 'email': 'shared@test.example.com'},
            {'name': 'Newer', 'email': 'shared@test.example.com'},
        ])
        contact = self.env['mailing.contact'].create({
            'name': 'Shared',
            'email': 'shared@test.example.com',
        })

        new_contacts, result = self._capture_from_partners(partners, contact, query_count=7)
        self.assertFalse(new_contacts)
        self.assertEqual(contact.partner_id, partner_newer_duplicate, 'Newest partner should have been linked.')
        self.assertSequenceEqual(result.ids, [contact.id, contact.id])

        contact.partner_id = partner_one

        new_contacts, result = self._capture_from_partners(partner_newer_duplicate, contact, query_count=3)
        self.assertFalse(new_contacts)
        self.assertEqual(result, contact, 'Contact should  have been returned even if not linked to the partner.')
        self.assertEqual(contact.partner_id, partner_one, 'Existing partner_id should have persisted.')

    @users('user_marketing')
    @warmup
    def test_from_partners_mixed(self):
        """Pre-linked + email-matchable + brand-new -> all 3 handled, returned in partner order."""
        partner_1, partner_2, partner_3 = self.env['res.partner'].create([
            {'name': 'Henry', 'email': 'henry@test.example.com'},
            {'name': 'Iris', 'email': 'iris@test.example.com'},
            {'name': 'Jack', 'email': 'jack@test.example.com'},
        ])
        contact_1, contact_2 = self.env['mailing.contact'].create([
            {'name': 'Henry', 'email': 'henry@test.example.com', 'partner_id': partner_1.id},
            {'name': 'Iris', 'email': 'iris@test.example.com'}
        ])

        with RecordCapturer(self.env['mailing.contact']) as capture, self.assertQueryCount(8):
            result = self.env['mailing.contact']._from_partners(partner_1 | partner_3 | partner_2)

        new_contact = capture.records
        self.assertEqual(new_contact.partner_id, partner_3)
        self.assertSequenceEqual(result.ids, (contact_1 | new_contact | contact_2).ids)

    @users('user_marketing')
    @warmup
    def test_from_partners_mixed_many(self):
        """Check the performance of calling _from_partners on max number of partners with matchable contacts."""
        partners, contacts = self._setup_too_many_partners()
        self._assert_linked_contacts(partners[:self.MAX_FROM_PARTNERS], contacts, query_count=8)

        partners.invalidate_recordset()
        contacts.invalidate_recordset()
        with (
            RecordCapturer(self.env['mailing.contact']) as capture,
            self.assertQueryCount(11),
            patch('odoo.addons.mass_mailing.models.mailing_contact.MAX_FROM_PARTNERS', self.MAX_FROM_PARTNERS)
        ):
            result = self.env['mailing.contact']._from_partners(partners)  # only half to create now => no error

        self.assertEqual(len(result), len(partners))
        self.assertEqual(result.partner_id, partners)
        new_records = result - contacts
        self.assertEqual(capture.records, new_records)
        self.assertEqual(len(new_records), self.MAX_FROM_PARTNERS)

    @users('user_marketing')
    @warmup
    def test_from_partners_mixed_too_many(self):
        """Check the performance of calling _from_partners on max number of partners with matchable contacts."""
        # Done separately or messes with query counts in unpredictable way (observed when changing MAX_FROM_PARTNERS).
        partners, _contacts = self._setup_too_many_partners()
        with (
            self.assertRaises(exceptions.UserError),
            self.assertQueryCount(1),
            patch('odoo.addons.mass_mailing.models.mailing_contact.MAX_FROM_PARTNERS', self.MAX_FROM_PARTNERS)
        ):
            self.env['mailing.contact']._from_partners(partners[:self.MAX_FROM_PARTNERS + 1])

    @users('user_marketing')
    @warmup
    def test_from_partners_no_link_unmatchable(self):
        """Check that conflicts prevent matching, while duplicates are resolved."""
        (
            partner_frank, partner_charlie_1, partner_charlie_2, partner_charlie_3,
            partner_eve_1, _partner_eve_2, partner_dave
        ) = self.env['res.partner'].create([
            {'name': 'Frank'},
            {'name': 'Charlie 1', 'email': 'charlie_a@test.example.com'},
            {'name': 'Charlie 2', 'email': 'charlie_a@test.example.com'},
            {'name': 'Charlie 3', 'email': 'charlie_b@test.example.com'},
            {'name': 'Eve 1', 'email': 'eve@test.example.com'},
            {'name': 'Eve 2', 'email': 'eve@test.example.com'},
            {'name': 'Dave', 'email': 'dave@test.example.com'},
        ])
        (
            contact_frank, contact_charlie, contact_eve, _contact_dave_1, contact_dave_2
        ) = self.env['mailing.contact'].create([
            {'name': 'Frank'},
            {'name': 'Charlie 3', 'email': 'charlie_not_b@test.example.com'},
            {'name': 'Eve', 'email': 'eve@test.example.com'},
            {'name': 'Dave', 'email': 'dave@test.example.com'},
            {'name': 'Dave Duplicate', 'email': 'dave@test.example.com'},
         ])
        self._assert_new_contacts(partner_frank, contact_frank, query_count=7)  # Fewest count as no email to match on
        new_contacts, result = self._capture_from_partners(
            partner_charlie_1 | partner_charlie_2,
            self.env['mailing.contact'],
            query_count=8,
        )
        self.assertEqual(len(new_contacts), 1)
        self.assertEqual(new_contacts.partner_id, partner_charlie_2)
        self.assertSequenceEqual(result.ids, [new_contacts.id, new_contacts.id])
        self._assert_linked_contacts(partner_eve_1, contact_eve, query_count=6)
        self._assert_new_contacts(partner_charlie_3, contact_charlie, query_count=8)  # Extra query to know there is no contact yet
        self._assert_linked_contacts(partner_dave, contact_dave_2, msg='Most recent contact should have been linked')

    @users('user_marketing')
    @warmup
    def test_from_partners_prefer_contact_already_subscribed_to_context_list(self):
        self._create_mailing_list()
        mailing_list_context = {"default_list_ids": self.mailing_list_1.ids}

        partner = self.env['res.partner'].create({
            'name': 'List Context Partner',
            'email': 'list_context@test.example.com',
        })
        subscribed_contact, newer_contact = self.env['mailing.contact'].create([
            {
                'name': 'Subscribed',
                'email': 'list_context@test.example.com',
                'subscription_ids': [(0, 0, {
                    'list_id': self.mailing_list_1.id,
                    'opt_out': True,
                })],
            },
            {
                'name': 'Newer Duplicate',
                'email': 'list_context@test.example.com',
            },
        ])

        with RecordCapturer(self.env['mailing.contact']) as capture:
            result = self.env['mailing.contact'].with_context(mailing_list_context)._from_partners(partner)

        self.assertFalse(capture.records)
        self.assertEqual(result, subscribed_contact)
        self.assertEqual(subscribed_contact.partner_id, partner)
        self.assertEqual(newer_contact.partner_id, partner)
        self.assertTrue(
            subscribed_contact.subscription_ids.filtered(
                lambda subscription: subscription.list_id == self.mailing_list_1
            ).opt_out
        )
        self.assertEqual(subscribed_contact._get_sort_key(self.mailing_list_1.id), (1, 1, 0, 0, subscribed_contact.id))
        self.assertEqual(newer_contact._get_sort_key(self.mailing_list_1.id), (0, 0, 0, 0, newer_contact.id))
