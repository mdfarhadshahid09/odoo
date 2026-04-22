# Part of Odoo. See LICENSE file for full copyright and licensing details.

from . import controllers
from . import models
from . import wizard


def post_init_hook(env):
    # Create primary calendars for active users
    env.cr.execute("""
                   INSERT INTO calendar_calendar (name, is_primary, user_id, calendar_default_privacy, color, create_uid,
                                                  create_date, write_uid, write_date)
                   SELECT 'Primary Calendar', TRUE, u.id, COALESCE(s.calendar_default_privacy, 'public'), 1, 1, NOW(), 1, NOW()
                     FROM res_users u
                LEFT JOIN res_users_settings s ON s.user_id = u.id
                    WHERE u.active IS TRUE
                       ON CONFLICT DO NOTHING
    """)

    # Link existing events to the user's primary calendar
    env.cr.execute("""
                   UPDATE calendar_event event
                      SET calendar_id = calendar.id
                     FROM calendar_calendar calendar
                    WHERE event.user_id = calendar.user_id
                      AND calendar.is_primary = TRUE
                      AND event.calendar_id IS NULL
    """)

    # Link existing recurrences via their base event
    env.cr.execute("""
                   UPDATE calendar_recurrence recurrence
                      SET calendar_id = calendar.id
                     FROM calendar_event event
                            JOIN calendar_calendar calendar
                                 ON calendar.user_id = event.user_id
                                     AND calendar.is_primary = TRUE
                    WHERE recurrence.base_event_id = event.id
                      AND recurrence.calendar_id IS NULL
    """)

    # Create a default filter for the primary calendar for each user
    env.cr.execute("""
                   INSERT INTO calendar_calendar_filter (user_id, calendar_id, active, is_checked, create_uid,
                                                         create_date, write_uid, write_date)
                   SELECT calendar.user_id, calendar.id, TRUE, TRUE, 1, NOW(), 1, NOW()
                     FROM calendar_calendar calendar
                    WHERE calendar.is_primary = TRUE
                       ON CONFLICT DO NOTHING
    """)
