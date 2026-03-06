# Part of Odoo. See LICENSE file for full copyright and licensing details.

from . import models


def _post_init_hook(env):
    env['stock.picking.type'].search([('code', '=', 'mrp_operation')]).analytic_costs = True
