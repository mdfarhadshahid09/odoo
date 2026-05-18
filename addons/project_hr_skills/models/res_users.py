from odoo import api, fields, models


class ResUsers(models.Model):
    _inherit = 'res.users'

    employee_skill_ids = fields.One2many(related='employee_id.employee_skill_ids')
    job_id = fields.Many2one(
        'hr.job',
        compute='_compute_job_id',
        store=True,
    )
    skill_ids = fields.Many2many(
        'hr.skill',
        compute='_compute_skill_ids',
        store=True,
    )

    @api.depends('employee_id', 'employee_id.skill_ids')
    def _compute_skill_ids(self):
        for user in self:
            user.skill_ids = user.employee_id.skill_ids

    @api.depends('employee_id', 'employee_id.job_id')
    def _compute_job_id(self):
        for user in self:
            user.job_id = user.employee_id.job_id
