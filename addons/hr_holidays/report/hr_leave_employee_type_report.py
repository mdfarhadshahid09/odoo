# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, fields, models, tools


class HrLeaveEmployeeTypeReport(models.Model):
    _name = 'hr.leave.employee.type.report'
    _description = 'Time Off Summary / Report'
    _auto = False
    _order = "employee_id"

    employee_id = fields.Many2one('hr.employee', string="Employee", readonly=True)
    active_employee = fields.Boolean(readonly=True)
    number_of_days = fields.Float('Number of Days', readonly=True, aggregator="sum")
    number_of_hours = fields.Float('Number of Hours', readonly=True, aggregator="sum")
    department_id = fields.Many2one('hr.department', string='Department', readonly=True)
    manager_id = fields.Many2one(related="employee_id.parent_id", string="Manager", readonly=True)
    job_id = fields.Many2one(related="employee_id.current_version_id.job_id", string="Job Position", readonly=True)
    working_schedule = fields.Many2one(
        related="employee_id.current_version_id.resource_calendar_id",
        string="Working Schedule", readonly=True)
    work_entry_type_id = fields.Many2one("hr.work.entry.type", string="Time Type", readonly=True)
    holiday_status = fields.Selection([
        ('allocated', 'Allocated'),
        ('left', 'Left'),
    ])
    company_id = fields.Many2one('res.company', string="Company", readonly=True)

    def init(self):
        tools.drop_view_if_exists(self.env.cr, 'hr_leave_employee_type_report')

        self.env.cr.execute("""
            CREATE OR REPLACE VIEW hr_leave_employee_type_report AS (
                WITH
                /*
                 * Step 1: Currently-valid allocations only.
                 *   - Must be approved
                 *   - Must have started (date_from <= today)
                 *   - Must not have expired (date_to is NULL or >= today)
                 *
                 */
                allocation_totals AS (
                    SELECT
                        allocation.employee_id AS employee_id,
                        employee.active AS active_employee,
                        v.department_id AS department_id,
                        allocation.work_entry_type_id AS work_entry_type_id,
                        allocation.employee_company_id AS company_id,
                        SUM(allocation.number_of_days) AS total_allocated_days,
                        SUM(allocation.number_of_hours_display) AS total_allocated_hours
                    FROM hr_leave_allocation allocation
                    JOIN hr_employee employee ON allocation.employee_id = employee.id
                    LEFT JOIN hr_version v ON v.id = employee.current_version_id
                    WHERE allocation.state = 'validate'
                      AND allocation.date_from <= CURRENT_DATE
                      AND (allocation.date_to IS NULL OR allocation.date_to >= CURRENT_DATE)
                    GROUP BY
                        allocation.employee_id,
                        employee.active,
                        v.department_id,
                        allocation.work_entry_type_id,
                        allocation.employee_company_id
                ),

                /*
                 * Step 2: Leaves that reduce the balance.
                 *
                 * Includes pending + approved leaves, EXCEPT:
                 *   1) The leave must overlap at least one currently-valid
                 *      allocation (same employee + type). This prevents leaves
                 *      consumed by an expired or future allocation from
                 *      incorrectly reducing today's balance.
                 *   2) Future leaves covered by an accrual allocation are
                 *      skipped. (The accrual will generate enough days later.)
                 */
                deductible_leaves AS (
                    SELECT
                        l.employee_id AS employee_id,
                        l.work_entry_type_id AS work_entry_type_id,
                        l.number_of_days AS number_of_days,
                        l.number_of_hours AS number_of_hours
                    FROM hr_leave l
                    WHERE l.state IN ('confirm', 'validate1', 'validate')
                      /* The leave must overlap at least one currently-valid allocation */
                      AND EXISTS (
                          SELECT 1
                          FROM hr_leave_allocation a
                          WHERE a.employee_id = l.employee_id
                            AND a.work_entry_type_id = l.work_entry_type_id
                            AND a.state = 'validate'
                            AND a.date_from <= CURRENT_DATE
                            AND (a.date_to IS NULL OR a.date_to >= CURRENT_DATE)
                            /* Overlap: allocation period intersects leave period */
                            AND a.date_from <= l.date_to::date
                            AND (a.date_to IS NULL OR a.date_to >= l.date_from::date)
                      )
                      /* Skip future leaves covered by an accrual allocation */
                      AND NOT (
                          l.date_from::date > CURRENT_DATE
                          AND EXISTS (
                              SELECT 1
                              FROM hr_leave_allocation a
                              WHERE a.employee_id = l.employee_id
                                AND a.work_entry_type_id = l.work_entry_type_id
                                AND a.state = 'validate'
                                AND a.accrual_plan_id IS NOT NULL
                                AND (a.date_to IS NULL OR a.date_to >= CURRENT_DATE)
                                AND a.date_from <= l.date_to::date
                          )
                      )
                ),

                /* Aggregate consumed leaves per employee per type */
                leave_totals AS (
                    SELECT
                        dl.employee_id AS employee_id,
                        dl.work_entry_type_id AS work_entry_type_id,
                        SUM(dl.number_of_days) AS total_taken_days,
                        SUM(dl.number_of_hours) AS total_taken_hours
                    FROM deductible_leaves dl
                    GROUP BY dl.employee_id, dl.work_entry_type_id
                )

                /*
                 * Step 3: Produce two rows per employee per type.
                 *   - 'allocated' row: total allocation
                 *   - 'left' row:      allocated minus consumed
                 *       (floored to 0 only when the leave type does NOT allow negatives)
                 */
                SELECT
                    row_number() OVER () AS id,
                    r.employee_id,
                    r.active_employee,
                    r.number_of_days,
                    r.number_of_hours,
                    r.department_id,
                    r.work_entry_type_id,
                    r.holiday_status,
                    r.company_id
                FROM (
                    SELECT
                        at.employee_id AS employee_id,
                        at.active_employee AS active_employee,
                        at.total_allocated_days AS number_of_days,
                        at.total_allocated_hours AS number_of_hours,
                        at.department_id AS department_id,
                        at.work_entry_type_id AS work_entry_type_id,
                        'allocated' AS holiday_status,
                        at.company_id AS company_id
                    FROM allocation_totals at

                    UNION ALL

                    SELECT
                        at.employee_id AS employee_id,
                        at.active_employee AS active_employee,
                        CASE WHEN wet.allows_negative
                            THEN at.total_allocated_days - COALESCE(lt.total_taken_days, 0)
                            ELSE GREATEST(at.total_allocated_days - COALESCE(lt.total_taken_days, 0), 0)
                        END AS number_of_days,
                        CASE WHEN wet.allows_negative
                            THEN at.total_allocated_hours - COALESCE(lt.total_taken_hours, 0)
                            ELSE GREATEST(at.total_allocated_hours - COALESCE(lt.total_taken_hours, 0), 0)
                        END AS number_of_hours,
                        at.department_id AS department_id,
                        at.work_entry_type_id AS work_entry_type_id,
                        'left' AS holiday_status,
                        at.company_id AS company_id
                    FROM allocation_totals at
                    LEFT JOIN leave_totals lt
                        ON lt.employee_id = at.employee_id
                        AND lt.work_entry_type_id = at.work_entry_type_id
                    JOIN hr_work_entry_type wet
                        ON wet.id = at.work_entry_type_id
                ) r
            );
        """)

    @api.model
    def action_time_off_analysis(self):
        domain = [('company_id', 'in', self.env.companies.ids)]
        if self.env.context.get('active_ids'):
            domain = [('employee_id', 'in', self.env.context.get('active_ids', []))]

        return {
            'name': self.env._('Balance'),
            'type': 'ir.actions.act_window',
            'res_model': 'hr.leave.employee.type.report',
            'view_mode': 'pivot',
            'search_view_id': [self.env.ref('hr_holidays.view_search_hr_holidays_employee_type_report').id],
            'domain': domain,
            'help': self.env._("""
                <p class="o_view_nocontent_empty_folder">
                    No Balance yet!
                </p>
                <p>
                    Why don't you start by <a type="action" class="text-link" name="%d">Allocating Time off</a> ?
                </p>
            """, self.env.ref("hr_holidays.hr_leave_allocation_action_form").id),
            'context': {
                'search_default_left_balance': True,
                'search_default_company': True,
                'search_default_employee': True,
                'group_expand': True,
            },
        }
