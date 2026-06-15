    import { expect, test } from "@odoo/hoot";
    import { animationFrame } from "@odoo/hoot-mock";

    import { defineMailModels } from "@mail/../tests/mail_test_helpers";

    import {
        contains,
        defineModels,
        fields,
        models,
        mountView,
    } from "@web/../tests/web_test_helpers";

    defineMailModels();

    class HrEmployee extends models.Model {
        _name = "hr.employee";

        name = fields.Char();

        _records = [{ id: 1, name: "Mitchell Admin" }];
    }

    class HrAttendance extends models.Model {
        _name = "hr.attendance";

        employee_id = fields.Many2one({ relation: "hr.employee" });
        check_in = fields.Datetime();
        check_out = fields.Datetime();
        overtime_status = fields.Selection({
            selection: [
                ["to_approve", "To Approve"],
                ["approved",   "Approved"],
                ["refused",    "Refused"],
            ],
        });
        overtime_hours = fields.Float();

        _records = [
            {
                id: 1,
                employee_id: 1,
                check_in: "2026-03-24 08:00:00",
                check_out: "2026-03-24 18:00:00",
                overtime_status: "to_approve",
                overtime_hours: 1,
            },
            {
                id: 2,
                employee_id: 1,
                check_in: "2026-03-25 08:00:00",
                check_out: "2026-03-25 18:00:00",
                overtime_status: "approved",
                overtime_hours: 1,
            },
            // Record with no check_in — used to verify zero-state rendering
            {
                id: 3,
                employee_id: 1,
                check_in: false,
                check_out: false,
                overtime_status: false,
                overtime_hours: 0,
            },
        ];
    }

    class HrAttendanceOvertimeRule extends models.Model {
        _name = "hr.attendance.overtime.rule";

        name = fields.Char();

        _records = [{ id: 1, name: "Weekday Rule" }];
    }

    class HrAttendanceOvertimeLine extends models.Model {
        _name = "hr.attendance.overtime.line";

        employee_id = fields.Many2one({ relation: "hr.employee" });
        time_start = fields.Datetime();
        duration = fields.Float();
        manual_duration = fields.Float();
        amount_rate = fields.Float();
        rule_ids = fields.Many2many({ relation: "hr.attendance.overtime.rule" });

        _records = [
            {
                id: 11,
                employee_id: 1,
                time_start: "2026-03-24 08:00:00",
                duration: 1,
                manual_duration: 1,
                amount_rate: 1.5,
                rule_ids: [1],
            },
            {
                id: 12,
                employee_id: 1,
                time_start: "2026-03-25 08:00:00",
                duration: 1,
                manual_duration: 1,
                amount_rate: 1,
                rule_ids: [1],
            },
        ];

        _views = {
            "list,hr_attendance.hr_attendance_overtime_line_popover_view_list": `
                <list create="0" edit="0" delete="0">
                    <field name="rule_ids" widget="many2many_tags" string="Applied Rules"/>
                    <field name="manual_duration" widget="float_time" string="Overtime"/>
                    <field name="amount_rate" widget="percentage" string="Overtime Pay Rate"/>
                </list>
            `,
        };
    }

    defineModels([HrEmployee, HrAttendance, HrAttendanceOvertimeLine, HrAttendanceOvertimeRule]);

    // ---------------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------------

    /**
     * Mounts the hr.attendance form for a given resId (defaults to 1).
     * The overtime_hours field uses the "overtime_details" custom widget.
     */
    async function mountAttendanceForm(resId = 1) {
        await mountView({
            type: "form",
            resModel: "hr.attendance",
            resId,
            arch: `
                <form>
                    <sheet>
                        <group>
                            <field name="employee_id"/>
                            <field name="check_in"/>
                            <field name="check_out"/>
                            <field name="overtime_hours" widget="overtime_details"/>
                        </group>
                    </sheet>
                </form>
            `,
        });
    }

    /**
     * Clicks the focusable element inside the overtime_details widget to open the
     * popover, then waits one animation frame for it to render.
     */
    async function openPopover() {
        await contains(
            ".o_field_widget[name='overtime_hours'] [tabindex='0']"
        ).click();
        await animationFrame();
    }

    // ---------------------------------------------------------------------------
    // Tests
    // ---------------------------------------------------------------------------

    test.tags("desktop");

    test("form: clicking the widget opens the overtime-details popover", async () => {
        await mountAttendanceForm(1);
        expect(".overtime-popover").toHaveCount(0);

        await openPopover();

        expect(".overtime-popover").toHaveCount(1);
    });

    test.tags("desktop");

    test("form: popover close button dismisses the popover", async () => {
        await mountAttendanceForm(1);
        await openPopover();
        expect(".overtime-popover").toHaveCount(1);

        await contains(".overtime-popover .popover-header button").click();
        await animationFrame();

        expect(".overtime-popover").toHaveCount(0);
    });

    test.tags("desktop");

    test("form: overtime details popover renders the list renderer", async () => {
        await mountAttendanceForm(1);
        await openPopover();

        expect(".overtime-popover .o_list_renderer").toHaveCount(1);
    });
