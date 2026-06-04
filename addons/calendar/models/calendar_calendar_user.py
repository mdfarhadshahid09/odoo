from odoo import api, fields, models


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
