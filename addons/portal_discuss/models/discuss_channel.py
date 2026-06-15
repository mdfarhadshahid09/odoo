# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import models


class DiscussChannel(models.Model):
    _inherit = "discuss.channel"

    def _get_invite_urls_by_emails(self, emails):
        urls = super()._get_invite_urls_by_emails(emails)
        portal_emails = self.env["res.users"].search([
                ("partner_id.email_normalized", "in", list(emails)),
                ("share", "=", True),
                ("active", "=", True),
            ]).mapped("partner_id.email_normalized")
        for email in emails:
            if email in portal_emails:
                urls[email] = f"/my/conversations/{self.id}"
        return urls
