import { proxy } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { serializeDateTime } from "@web/core/l10n/dates";
import { useOwnedDialogs } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";
import { AttendanceCalendarOverview } from "@hr_attendance/components/attendance_calendar/attendance_calendar_overview";
import { TimeOffFormViewDialog } from "@hr_holidays/views/view_dialog/form_view_dialog";

const { DateTime } = luxon;

patch(AttendanceCalendarOverview.prototype, {
    setup() {
        super.setup();
        this.displayDialog = useOwnedDialogs();
        this.state = proxy({
            ...this.state,
            remainingExtraHours: 0,
            weeklyHours: 0,
            today: 0,
            isCurrentMonth: true,
        });
    },

    _getDateRanges() {
        const { start, end } = this.props.dateRange;
        const now = DateTime.now();
        const startDate = DateTime.fromSQL(start);
        this.state.isCurrentMonth = startDate.month === (now.month-1) && startDate.year === now.year;
        const todayStart = DateTime.local().startOf("day");
        const todayEnd = DateTime.local().endOf("day");
        const weekStart = DateTime.local().startOf("week");
        const weekEnd = weekStart.plus({ days: 6 }).endOf("day");
        return {
            todayStart: serializeDateTime(todayStart),
            todayEnd: serializeDateTime(todayEnd),
            weekStart: serializeDateTime(weekStart),
            weekEnd: serializeDateTime(weekEnd),
            monthStart: start,
            monthEnd: end,
        };
    },

    async loadData() {
        const { todayStart, todayEnd, weekStart, weekEnd, monthStart, monthEnd } = this._getDateRanges();
        const employeeId = this.env.searchModel.context.active_id;
        const [todayData, weekData, monthData] = await Promise.all([
            this.orm.call("hr.employee", "get_attendace_data_by_employee", [employeeId, todayStart, todayEnd]),
            this.orm.call("hr.employee", "get_attendace_data_by_employee", [employeeId, weekStart, weekEnd]),
            this.orm.call("hr.employee", "get_attendace_data_by_employee", [employeeId, monthStart, monthEnd]),
        ]);
        this.state.today = todayData[employeeId].worked_hours;
        this.state.weeklyHours = weekData[employeeId].worked_hours;
        this.state.workedHours = monthData[employeeId].worked_hours;
        this.state.extraHours = monthData[employeeId].overtime_hours;
        this.state.remainingExtraHours = monthData[employeeId].unspent_compensable_overtime;
    },

    newTimeOffRequest() {
        const context = {};
        if (this.env.searchModel.context.active_id && this.env.searchModel.context.active_model === "hr.employee") {
            context["default_employee_id"] = this.env.searchModel.context.active_id;
        }
        context['form_view_ref'] = "hr_holidays.hr_leave_view_form_dashboard_new_time_off";
        this.displayDialog(TimeOffFormViewDialog, {
            resModel: "hr.leave",
            title: _t("New Time Off"),
            size: "md",
            onRecordSaved: () => { this.loadData(); },
            onRecordDeleted: (record) => {},
            onLeaveCancelled: (record) => {},
            context: context,
        });
    }
})
