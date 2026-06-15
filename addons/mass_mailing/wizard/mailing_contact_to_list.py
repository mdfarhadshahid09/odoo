# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import fields, models
from odoo.exceptions import UserError


class MailingContactToList(models.TransientModel):
    _name = 'mailing.contact.to.list'
    _description = "Add (Mailing) Contacts to Mailing List"

    contact_ids = fields.Many2many('mailing.contact', string='Mailing Contacts')
    partner_ids = fields.Many2many('res.partner', string='Contacts')
    mailing_list_ids = fields.Many2many('mailing.list', string='Mailing Lists', required=True)

    def action_add_contacts(self):
        if self.partner_ids:
            if self.contact_ids:
                raise UserError(self.env._('This action should be used with a single kind of Contacts as input.'))
            return self._action_add_res_partners()

        return self._action_add_mailing_contacts()

    def _action_add_mailing_contacts(self):
        """Add Mailing Contacts to the mailing lists and go to the list(s) view."""
        for mailing_list in self.mailing_list_ids:
            self._add_contacts_to_mailing_list(mailing_list)

        action = self.env['ir.actions.actions']._for_xml_id('mass_mailing.action_view_mass_mailing_lists')
        action['target'] = 'current'
        if len(self.mailing_list_ids) == 1:
            action.update({
                'res_id': self.mailing_list_ids.id,
                'views': [[False, 'form']],
            })
        return action

    def _action_add_res_partners(self):
        """Add Partners to the mailing lists and display a per-contact recap notification."""
        contacts = self.env['mailing.contact']
        contacts_added_to_any = set()
        total_opt_out = 0

        for mailing_list in self.mailing_list_ids:
            context = {"default_list_ids": mailing_list.ids}
            list_contacts = self.env['mailing.contact'].with_context(context)._from_partners(self.partner_ids)
            contacts |= list_contacts
            newly_added_ids, nb_opt_out = self._add_contacts_to_mailing_list(mailing_list, list_contacts)
            contacts_added_to_any |= newly_added_ids
            total_opt_out += nb_opt_out

        nb_added = len(contacts_added_to_any)
        nb_already_in_all = len(contacts) - nb_added

        message_parts = []
        if nb_added:
            notification_type = 'success'
            message_parts.append(
                self.env._("%(count)s added!", count=nb_added)
                if nb_added > 1 else self.env._("Contact added!")
            )
        else:
            notification_type = 'info'
            message_parts.append(self.env._("None added."))
        if nb_already_in_all:
            message_parts.append(
                self.env._("%(count)s already subscribed.", count=nb_already_in_all)
                if nb_already_in_all > 1 else self.env._("1 already subscribed.")
            )
        if total_opt_out:
            message_parts.append(
                self.env._("%(count)s opted out.", count=total_opt_out)
                if total_opt_out > 1 else self.env._("1 opted out.")
            )
        message_parts.append(' %s.')
        self.contact_ids = contacts
        return {
            'type': 'ir.actions.client',
            'tag': 'display_notification',
            'params': {
                'className': 'o_line_clamp_3',
                'links': [{
                    'label': self.env._('View results'),
                    'url': f"/odoo/mailing/add_to_lists/{self.id}/results",
                }],
                'message': " ".join(message_parts),
                'next': {'type': 'ir.actions.act_window_close'},
                'type': notification_type,
            },
        }

    def _add_contacts_to_mailing_list(self, mailing_list, contacts=None):
        if contacts is None:
            contacts = self.contact_ids
        mailing_list.invalidate_recordset(["contact_ids"])
        contacts_with_subscriptions = contacts.filtered(lambda c: c in mailing_list.contact_ids)
        contacts_opted_out = contacts_with_subscriptions.filtered('opt_out')
        contacts_to_add = contacts - contacts_with_subscriptions
        mailing_list.write({
            'subscription_ids': [
                (0, 0, {
                    'contact_id': contact.id,
                    'list_id': mailing_list.id,
                }) for contact in contacts_to_add
            ]
        })
        return set(contacts_to_add.ids), len(contacts_opted_out)
