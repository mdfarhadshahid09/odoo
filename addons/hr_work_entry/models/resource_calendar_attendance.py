# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import models, fields, api
from odoo.exceptions import ValidationError


class ResourceCalendarAttendance(models.Model):
    _inherit = 'resource.calendar.attendance'

    work_entry_type_id = fields.Many2one(
        'hr.work.entry.type', 'Time Type', groups="hr.group_hr_user", index='btree_not_null',
        domain="[('id', 'in', allowed_work_entry_type_ids)]")
    allowed_work_entry_type_ids = fields.Many2many(
        'hr.work.entry.type', compute='_compute_allowed_work_entry_type_ids')

    @api.depends('calendar_id.company_id')
    def _compute_allowed_work_entry_type_ids(self):
        for attendance in self:
            country = attendance.calendar_id.company_id.sudo().country_id
            if not country or not self.env['hr.work.entry.type'].search_count([('country_id', '=', country.id)], limit=1):
                domain = [('country_id', '=', False)]
            else:
                domain = [('country_id', '=', country.id)]
            attendance.allowed_work_entry_type_ids = self.env['hr.work.entry.type'].search(domain)

    @api.constrains('work_entry_type_id')
    def _check_work_entry_type_id(self):
        for attendance in self:
            if not attendance.calendar_id.company_id and attendance.work_entry_type_id.country_id:
                raise ValidationError(self.env._("A working schedule not linked to a company cannot have a country defined on one of its work entry types."))

            if attendance.calendar_id.company_id and any(country_id != attendance.calendar_id.company_id.country_id for country_id in attendance.work_entry_type_id.mapped('country_id')):
                raise ValidationError(self.env._("The country of the work entry types linked to the attendances must be the same as the company's country."))

    def _copy_attendance_vals(self):
        res = super()._copy_attendance_vals()
        res['work_entry_type_id'] = self.work_entry_type_id.id
        return res

    def _is_work_period(self):
        return self.work_entry_type_id.count_as == 'working_time' and super()._is_work_period()
