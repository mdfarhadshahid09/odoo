from odoo.addons.mass_mailing.tests.common import MassMailCommon
from odoo.fields import Command
from odoo.tests.common import tagged, users


@tagged("mass_mailing")
class TestWebsiteMassMailing(MassMailCommon):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.company_2 = cls.env['res.company'].create({'name': 'Recipient Company'})
        cls.user_marketing.write({'company_ids': [Command.link(cls.company_2.id)]})
        cls.env['website'].create({
            'name': 'Website A',
            'company_id': cls.env.user.company_id.id,
            'domain': 'http://website-a.test',
        })
        cls.env['website'].create({
            'name': 'Website B',
            'company_id': cls.company_2.id,
            'domain': 'http://website-b.test',
        })
        cls.env['ir.config_parameter'].sudo().set_param('web.base.url', 'http://website-a.test')
        cls.test_contact = cls.env['res.partner'].create({
            'name': 'Test Recipient',
            'email': 'test.recipient@example.com',
            'company_id': cls.company_2.id,
        })

    @users('user_marketing')
    def test_mailing_unsubscribe_url_multi_company_partner(self):
        """ When a recipient's company resolves to a website different from
        web.base.url, the outgoing email's unsubscribe, view and tracking URLs
        must all use the recipient's website host. """
        test_mailing = self.env['mailing.mailing'].create({
            'body_html': """
<p>Hello <t t-out="object.name"/>
    <a href="/unsubscribe_from_list">UNSUBSCRIBE</a>
    <a href="/view">VIEW</a>
</p>""",
            'mailing_model_id': self.env['ir.model']._get('res.partner').id,
            'mailing_domain': [('id', '=', self.test_contact.id)],
            'mailing_type': 'mail',
            'name': 'TestMailing',
            'subject': 'Test for {{ object.name }}',
        })

        with self.mock_mail_gateway(mail_unlink_sent=False):
            test_mailing.action_send_mail()

        new_mail = self._find_mail_mail_wrecord(self.test_contact)
        self.assertIn('http://website-b.test/unsubscribe_from_list', new_mail.body)
        self.assertIn('http://website-b.test/view', new_mail.body)

        email = self._find_sent_mail_wemail(self.test_contact.email_formatted)
        self.assertNotIn('/unsubscribe_from_list', email['body'])
        self.assertIn('/confirm_unsubscribe', email['body'])
        self.assertIn('http://website-b.test/mailing/', email['body'])
        self.assertNotIn('http://website-a.test', email['body'])
        self.assertNotIn('http://website-b.test/view', email['body'])
        self.assertIn('/view?', email['body'])
        self.assertIn('http://website-b.test/mailing/', email['headers']['List-Unsubscribe'])
        self.assertIn('http://website-b.test/mail/track/', email['body'])
