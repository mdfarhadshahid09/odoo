# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.addons.mass_mailing.tests.common import MassMailCommon


class TestMailingContact(MassMailCommon):

    @classmethod
    def setUpClass(self):
        super().setUpClass()
        # Pepare
        self.env['mailing.contact'].search([('email', '=', False)]).unlink()
        self.contacts = self.env['mailing.contact'].create([
            {'name': 'Contact One', 'email': 'contact.one@company.com'},
            {'name': 'Contact Two', 'email': 'contact.two@company.com'},
            {'name': 'Contact Three', 'email': 'contact.three@company.com'},
            {'name': 'Contact Four', 'email': 'contact.four@company.com'}
        ])
        self.traces = self.env['mailing.trace'].create([
            {
                'trace_type': 'mail',
                'model': 'mailing.contact',
                'res_id': self.contacts[0].id,
            },
            {
                'trace_type': 'mail',
                'model': 'mailing.contact',
                'res_id': self.contacts[0].id,
            },
            {
                'trace_type': 'mail',
                'model': 'mailing.contact',
                'res_id': self.contacts[1].id,
            },
            {
                'trace_type': 'mail',
                'model': 'mailing.contact',
                'res_id': self.contacts[1].id,
            },
            {
                'trace_type': 'mail',
                'model': 'mailing.contact',
                'res_id': self.contacts[2].id,
            },
        ])
        for trace in self.traces:
            trace.set_sent()

    def test_compute_mailing_count(self):
        # Prepare
        test_params = [
            # (contact, expected)
            (self.contacts[0], 2),
            (self.contacts[1], 2),
            (self.contacts[2], 1),
            (self.contacts[3], 0)
        ]
        # Execute & assert
        for contact, expected in test_params:
            self.assertEqual(expected, contact.mailing_count)

    def test_action_view_mailings(self):
        # Prepare
        mailing_1, mailing_2, mailing_3 = self.env['mailing.mailing'].create([
            {
                'subject': 'Mailing One',
                'mailing_trace_ids': [self.traces[0].id, self.traces[2].id]
            },
            {
                'subject': 'Mailing Two',
                'mailing_trace_ids': [self.traces[0].id]
            },
            {
                'subject': 'Mailing Three',
                'mailing_trace_ids': [self.traces[2].id]
            }
        ])
        self.traces[0].mass_mailing_id = mailing_1.id
        self.traces[1].mass_mailing_id = mailing_2.id
        self.traces[2].mass_mailing_id = mailing_3.id

        # Execute
        res_action = self.contacts[0].action_view_mailings()

        # Assert
        self.assertEqual('mailing.mailing', res_action['res_model'])
        self.assertEqual([('id', 'in', [mailing_1.id, mailing_2.id])], res_action['domain'])
