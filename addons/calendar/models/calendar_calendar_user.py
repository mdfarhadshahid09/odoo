from odoo import api, fields, models, _
from odoo.exceptions import AccessError


class CalendarCalendarUser(models.Model):
    _name = 'calendar.calendar.user'
    _description = 'Calendar User Manager'

    _unique_user_per_calendar = models.UniqueIndex('(user_id, calendar_id)')
    _single_primary_calendar_per_user = models.UniqueIndex('(user_id) WHERE is_primary')

    calendar_id = fields.Many2one('calendar.calendar', string='Calendar')
    user_id = fields.Many2one('res.users', string='User')
    is_primary = fields.Boolean('Primary')

    # Access roles matching those of Google Calendar
    access_role = fields.Selection([
        ('owner', 'Owner'),
        ('reader', 'Read'),
        ('writer', 'Write'),
        ('freeBusyReader', 'Free/Busy Reader'),
    ])

    # Filter values
    # TODO: Figure out how to do this in a better way, a user should be able to change the calendar in their filters
    filter_color = fields.Integer(related='calendar_id.color')
    is_filter_active = fields.Boolean('Active', default=True)
    is_filter_checked = fields.Boolean('Checked', default=True)

    def write(self, vals):
        blacklisted_vals = {k: v for k, v in vals.items() if k not in self._get_writeable_fields()}
        if blacklisted_vals and not self.env.su:
            for record in self:
                raise AccessError(_("These fields cannot be modified: %s") % ", ".join(blacklisted_vals.keys()))

        return super().write(vals)

    @api.model
    def _get_writeable_fields(self):
        return {'is_filter_active', 'is_filter_checked', 'filter_color'}
