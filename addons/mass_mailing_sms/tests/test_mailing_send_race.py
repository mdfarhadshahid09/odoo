import psycopg2

from odoo import api, SUPERUSER_ID
from odoo.addons.sms.tools.sms_api import SmsApi
from odoo.tests import common, tagged
from odoo.tools import mute_logger


@tagged('mass_mailing_sms', 'sms_race')
class TestMailingSMSSendRace(common.TransactionCase):

    @mute_logger('odoo.sql_db')
    def test_trace_locked_during_send(self):
        """ Sending a mass-mailing SMS must hold a write lock on its
        mailing.trace row for the entire provider call, so a concurrent
        delivery webhook cannot update the row first and make the post-call
        write fail with a serialization error.
        """
        # A real second connection is needed to observe the row lock; the
        # default TransactionCase savepoint would never let probe_cr see
        # rows from self.cr. Hence a dedicated cursor, manual commits, and
        # registered cleanups (otherwise rows leak on assertion failure).
        cr = self.registry.cursor()
        self.addCleanup(cr.close)
        env = api.Environment(cr, SUPERUSER_ID, {})

        partner = env['res.partner'].create({
            'name': 'Race Recipient',
            'phone': '+32456998877',
        })
        mailing = env['mailing.mailing'].create({
            'body_plaintext': 'race body',
            'mailing_domain': [('id', '=', partner.id)],
            'mailing_model_id': env['ir.model']._get_id('res.partner'),
            'mailing_type': 'sms',
            'name': 'TestRaceMailing',
            'subject': 'Race',
        })
        mailing.action_send_sms()
        sms = env['sms.sms'].search([('number', '=', partner.phone)])
        trace = mailing.mailing_trace_ids.filtered(lambda t: t.res_id == partner.id)
        self.assertEqual(len(sms), 1)
        self.assertEqual(len(trace), 1)

        def _cleanup():
            for rec in (sms, trace, mailing, partner):
                rec.exists().unlink()
            cr.commit()
        self.addCleanup(_cleanup)
        cr.commit()  # so probe_cr (different connection) can see them

        race_observed = []

        def _send_sms_batch(api_self, messages, delivery_reports_url=False):
            with self.registry.cursor() as probe_cr, mute_logger('odoo.sql_db'):
                try:
                    probe_cr.execute(
                        "SELECT id FROM mailing_trace WHERE id = %s FOR UPDATE NOWAIT",
                        [trace.id],
                    )
                except psycopg2.OperationalError:
                    race_observed.append('mailing_trace')
            return [
                {'uuid': number['uuid'], 'state': 'sent'}
                for message in messages
                for number in message['numbers']
            ]

        self.patch(SmsApi, '_send_sms_batch', _send_sms_batch)

        sms.send()

        self.assertIn(
            'mailing_trace', race_observed,
            "mailing.trace must be row-locked during the provider call "
            "(see _send_with_api pre-flush)",
        )
        self.assertEqual(sms.state, 'pending')
        self.assertEqual(trace.trace_status, 'pending')
