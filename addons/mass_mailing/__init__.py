# -*- coding: utf-8 -*-
# Part of Odoo. See LICENSE file for full copyright and licensing details.

from . import controllers
from . import models
from . import report
from . import wizard


def _update_demo_data(env):
    """
        Some demo data has misnamed T tags to prevent them from being processed by QWeb.
        This method updates that data.
    """
    module_mass_mailing = env['ir.module.module']._get('mass_mailing')
    if module_mass_mailing.demo:
        demo_mailing = env.ref('mass_mailing.mass_mail_sale_order_0')
        demo_mailing.body_arch = demo_mailing.body_arch.replace('tttt-noprocess', 't')
