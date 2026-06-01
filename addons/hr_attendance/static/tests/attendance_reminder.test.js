import { beforeEach, expect, test } from "@odoo/hoot";
import { registry } from "@web/core/registry";
import { getService, mountWithCleanup } from "@web/../tests/web_test_helpers";
import { WebClient } from "@web/webclient/webclient";

import { advanceReminderTimers, clearReminderStorage } from "@hr/../tests/reminder_test_helpers";
import { defineHrModels } from "@hr/../tests/hr_test_helpers";

import "@hr_attendance/components/attendance_menu/attendance_menu";

defineHrModels();

const sessionData = {};

beforeEach(() => {
    clearReminderStorage();
    sessionData.attendance_user_data = {
        id: 1,
        name: "Test",
        display_systray: true,
        attendance_based: true,
        attendance_state: "checked_out",
        today_attendance_ids: [],
        hours_today: 0,
        working_now: true,
    };
    registry.category("services").add(
        "lazy_session",
        { start: () => ({ getValue: (key, cb) => cb(sessionData[key]) }) },
        { force: true }
    );
});

test("attendance reminder shows when eligible", async () => {
    await mountWithCleanup(WebClient);
    await advanceReminderTimers(getService("presence"));
    expect(".o_attendance_reminder_popover").toHaveCount(1);
    expect(".o_attendance_reminder_popover").toHaveText(/check in/i);
});

test("attendance reminder hidden when checked in", async () => {
    sessionData.attendance_user_data.attendance_state = "checked_in";
    sessionData.attendance_user_data.today_attendance_ids = [
        { check_in: "2026-06-01 08:00:00", check_out: false, worked_hours: 0 },
    ];
    await mountWithCleanup(WebClient);
    await advanceReminderTimers(getService("presence"));
    expect(".o_attendance_reminder_popover").toHaveCount(0);
});
