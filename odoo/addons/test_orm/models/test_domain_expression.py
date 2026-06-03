from odoo import api, fields, models


class TestOrmDomainExpressionPartner(models.Model):
    _name = 'test_orm.domain_expression.partner'
    _description = 'Test ORM Domain Expression Partner'
    _inherit = ['test_orm.partner']

    def _default_category(self):
        return self.env['test_orm.partner.category'].browse(self.env.context.get('category_id'))

    commercial_partner_id = fields.Many2one('test_orm.domain_expression.partner', compute='_compute_commercial_partner', store=True, recursive=True)
    category_id = fields.Many2many('test_orm.partner.category', relation='test_orm_domain_expression_partner_category_rel', column1='partner_id', column2='category_id', default=_default_category)
    parent_id = fields.Many2one('test_orm.domain_expression.partner')
    child_ids = fields.One2many('test_orm.domain_expression.partner', 'parent_id')


    @api.depends('parent_id.commercial_partner_id', 'parent_id')
    def _compute_commercial_partner(self):
        for partner in self:
            if not partner.parent_id:
                partner.commercial_partner_id = partner
            else:
                partner.commercial_partner_id = partner.parent_id.commercial_partner_id


class TestOrmDomainExpressionCountry(models.Model):
    _name = 'test_orm.domain_expression.country'
    _description = 'Test ORM Domain Expression Country'
    _inherit = ['test_orm.country']

    name = fields.Char(required=True, translate=True)
    state_ids = fields.One2many('test_orm.domain_expression.country.state', 'country_id')


class TestOrmDomainExpressionCountryState(models.Model):
    _name = 'test_orm.domain_expression.country.state'
    _description = 'Test ORM Domain Expression Country State'
    _inherit = ['test_orm.country.state']

    country_id = fields.Many2one('test_orm.domain_expression.country', required=True)
