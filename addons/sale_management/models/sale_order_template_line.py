# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, fields, models
from odoo.exceptions import UserError
from odoo.tools import groupby


class SaleOrderTemplateLine(models.Model):
    _name = "sale.order.template.line"
    _description = "Quotation Template Line"
    _order = "sale_order_template_id, sequence, id"

    _accountable_product_id_required = models.Constraint(
        "CHECK(display_type IS NOT NULL OR (product_id IS NOT NULL AND product_uom_id IS NOT NULL))",  # noqa: E501
        "Missing required product and UoM on accountable sale quote line.",
    )
    _non_accountable_fields_null = models.Constraint(
        "CHECK(display_type IS NULL OR (product_id IS NULL AND product_uom_qty = 0 AND product_uom_id IS NULL))",  # noqa: E501
        "Forbidden product, quantity and UoM on non-accountable sale quote line",
    )

    sale_order_template_id = fields.Many2one(
        comodel_name="sale.order.template",
        string="Quotation Template Reference",
        index=True,
        required=True,
        ondelete="cascade",
    )
    sequence = fields.Integer(
        string="Sequence",
        help="Gives the sequence order when displaying a list of sale quote lines.",
        default=10,
    )

    company_id = fields.Many2one(
        related="sale_order_template_id.company_id", store=True, index=True
    )

    product_id = fields.Many2one(
        comodel_name="product.product",
        check_company=True,
        domain=lambda self: self._product_id_domain(),
    )
    product_template_id = fields.Many2one(
        string="Product Template",
        comodel_name="product.template",
        compute="_compute_product_template_id",
        readonly=False,
        search="_search_product_template_id",
        domain=lambda self: self._fields["product_id"]._description_domain(self.env),
    )

    product_template_attribute_value_ids = fields.Many2many(
        related="product_id.product_template_attribute_value_ids", depends=["product_id"]
    )
    product_custom_attribute_value_ids = fields.One2many(
        comodel_name="product.attribute.custom.value",
        inverse_name="sale_order_template_line_id",
        string="Custom Values",
        compute="_compute_custom_attribute_values",
        store=True,
        readonly=False,
        precompute=True,
        copy=True,
    )
    product_no_variant_attribute_value_ids = fields.Many2many(
        comodel_name="product.template.attribute.value",
        string="Extra Values",
        compute="_compute_no_variant_attribute_values",
        store=True,
        readonly=False,
        precompute=True,
        ondelete="restrict",
    )
    is_configurable_product = fields.Boolean(
        string="Is the product configurable?",
        related="product_template_id.has_configurable_attributes",
        depends=["product_template_id"],
    )
    currency_id = fields.Many2one(
        string="Currency", related="sale_order_template_id.company_id.currency_id"
    )
    translated_product_name = fields.Text(compute="_compute_translated_product_name")
    display_description = fields.Text(
        compute="_compute_display_description",
        inverse="_inverse_display_description",
        readonly=False,
    )

    name = fields.Text(
        string="Description",
        compute="_compute_name",
        store=True,
        readonly=False,
        precompute=True,
        translate=True,
    )

    allowed_uom_ids = fields.Many2many("uom.uom", compute="_compute_allowed_uom_ids")
    product_uom_id = fields.Many2one(
        comodel_name="uom.uom",
        string="Unit",
        domain="[('id', 'in', allowed_uom_ids)]",
        compute="_compute_product_uom_id",
        store=True,
        readonly=False,
        precompute=True,
    )
    product_uom_qty = fields.Float(
        string="Quantity", required=True, digits="Product Unit", default=1
    )

    display_type = fields.Selection(
        [("line_section", "Section"), ("line_subsection", "Subsection"), ("line_note", "Note")],
        default=False,
    )

    # Section-related fields
    parent_id = fields.Many2one(
        string="Parent Section Line",
        comodel_name="sale.order.template.line",
        compute="_compute_parent_id",
    )
    is_optional = fields.Boolean(string="Optional Line", copy=True, default=False)
    collapse_composition = fields.Boolean()
    collapse_prices = fields.Boolean()

    # === COMPUTE METHODS ===#

    @api.depends("product_id")
    def _compute_product_template_id(self):
        for line in self:
            line.product_template_id = line.product_id.product_tmpl_id

    def _search_product_template_id(self, operator, value):
        return [("product_id.product_tmpl_id", operator, value)]

    @api.depends("product_id")
    def _compute_translated_product_name(self):
        for line in self:
            line.translated_product_name = line.product_id.display_name

    @api.depends("name", "translated_product_name")
    def _compute_display_description(self):
        for line in self:
            name = line.name or ""
            product_name = line.translated_product_name or ""
            if product_name and name.startswith(product_name):
                name = name[len(product_name) :].lstrip("\n")
            line.display_description = name

    def _inverse_display_description(self):
        for line in self:
            product_name = line.translated_product_name or ""
            description = line.display_description or ""
            if product_name:
                line.name = product_name + ("\n" + description if description else "")
            else:
                line.name = description

    @api.depends(
        "product_id",
        "product_id.description_sale",
        "product_no_variant_attribute_value_ids",
        "product_custom_attribute_value_ids",
    )
    def _compute_name(self):
        for line in self:
            if not line.product_id:
                continue
            line.name = (
                line.product_id.get_product_multiline_description_sale()
                + line._get_sale_order_line_multiline_description_variants()
            )

    def _get_sale_order_line_multiline_description_variants(self):
        no_variant_ptavs = self.product_no_variant_attribute_value_ids._origin.filtered(
            lambda ptav: ptav.display_type == "multi" or ptav.attribute_line_id.value_count > 1
        )
        if not self.product_custom_attribute_value_ids and not no_variant_ptavs:
            return ""
        name = ""
        custom_ptavs = (
            self.product_custom_attribute_value_ids.custom_product_template_attribute_value_id
        )
        multi_ptavs = no_variant_ptavs.filtered(lambda ptav: ptav.display_type == "multi").sorted()
        for ptav in no_variant_ptavs - multi_ptavs - custom_ptavs:
            name += "\n" + ptav.display_name
        for pta, ptavs in groupby(multi_ptavs, lambda ptav: ptav.attribute_id):
            name += "\n" + self.env._(
                "%(attribute)s: %(values)s",
                attribute=pta.name,
                values=", ".join(ptav.name for ptav in ptavs),
            )
        sorted_custom_ptav = self.product_custom_attribute_value_ids.custom_product_template_attribute_value_id.sorted()  # noqa: E501
        for patv in sorted_custom_ptav:
            pacv = self.product_custom_attribute_value_ids.filtered(
                lambda pcav: pcav.custom_product_template_attribute_value_id == patv
            )
            name += "\n" + pacv.display_name
        return name

    @api.depends("product_id")
    def _compute_custom_attribute_values(self):
        for line in self:
            if not line.product_id:
                line.product_custom_attribute_value_ids = False
                continue
            if not line.product_custom_attribute_value_ids:
                continue
            valid_values = line.product_id.product_tmpl_id.valid_product_template_attribute_line_ids.product_template_value_ids  # noqa: E501
            for pacv in line.product_custom_attribute_value_ids:
                if pacv.custom_product_template_attribute_value_id not in valid_values:
                    line.product_custom_attribute_value_ids -= pacv

    @api.depends("product_id")
    def _compute_no_variant_attribute_values(self):
        for line in self:
            if not line.product_id:
                line.product_no_variant_attribute_value_ids = False
                continue
            if not line.product_no_variant_attribute_value_ids:
                continue
            valid_values = line.product_id.product_tmpl_id.valid_product_template_attribute_line_ids.product_template_value_ids  # noqa: E501
            for ptav in line.product_no_variant_attribute_value_ids:
                if ptav._origin not in valid_values:
                    line.product_no_variant_attribute_value_ids -= ptav

    @api.depends(
        "product_id", "product_id.uom_id", "product_id.uom_ids", "product_id.extra_uom_ids"
    )
    def _compute_allowed_uom_ids(self):
        for option in self:
            option.allowed_uom_ids = option.product_id._get_available_uoms()

    @api.depends("product_id")
    def _compute_product_uom_id(self):
        for option in self:
            option.product_uom_id = option.product_id.uom_id

    def _compute_parent_id(self):
        option_lines = set(self)
        for template, lines in self.grouped("sale_order_template_id").items():
            if not template:
                lines.parent_id = False
                continue
            last_section = False
            last_sub = False
            for line in template.sale_order_template_line_ids.sorted("sequence"):
                if line.display_type == "line_section":
                    last_section = line
                    if line in option_lines:
                        line.parent_id = False
                    last_sub = False
                elif line.display_type == "line_subsection":
                    if line in option_lines:
                        line.parent_id = last_section
                    last_sub = line
                elif line in option_lines:
                    line.parent_id = last_sub or last_section

    # === CRUD METHODS ===#

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get("display_type", self.default_get(["display_type"])["display_type"]):
                vals.update(product_id=False, product_uom_qty=0, product_uom_id=False)
        return super().create(vals_list)

    def write(self, vals):
        if "display_type" in vals and self.filtered(
            lambda line: line.display_type != vals.get("display_type")
        ):
            raise UserError(
                self.env._(
                    "You cannot change the type of a sale quote line. Instead you should delete the"
                    " current line and create a new line of the proper type."
                )
            )
        return super().write(vals)

    # === BUSINESS METHODS ===#

    @api.model
    def _product_id_domain(self):
        """Return the domain of the products that can be added to the template."""
        return [("sale_ok", "=", True), ("type", "!=", "combo")]

    def _prepare_order_line_values(self):
        """Give the values to create the corresponding order line.

        :return: `sale.order.line` create values
        :rtype: dict
        """
        self.ensure_one()
        vals = {
            "collapse_composition": self.collapse_composition,
            "collapse_prices": self.collapse_prices,
            "display_type": self.display_type,
            "is_optional": self.is_optional,
            "product_id": self.product_id.id,
            "product_uom_qty": self.product_uom_qty,
            "product_uom_id": self.product_uom_id.id,
            "sequence": self.sequence,
            "product_no_variant_attribute_value_ids": [
                fields.Command.set(self.product_no_variant_attribute_value_ids.ids)
            ],
            "product_custom_attribute_value_ids": [
                fields.Command.create({
                    "custom_product_template_attribute_value_id": (
                        pacv.custom_product_template_attribute_value_id.id
                    ),
                    "custom_value": pacv.custom_value,
                })
                for pacv in self.product_custom_attribute_value_ids
            ],
        }
        if self.name:
            vals["name"] = self.name
        return vals


class ProductAttributeCustomValue(models.Model):
    _inherit = "product.attribute.custom.value"

    sale_order_template_line_id = fields.Many2one(
        "sale.order.template.line",
        string="Quotation Template Line",
        index="btree_not_null",
        ondelete="cascade",
    )

    _sotl_custom_value_unique = models.Constraint(
        "unique(custom_product_template_attribute_value_id, sale_order_template_line_id)",
        "Only one Custom Value is allowed per Attribute Value per Quotation Template Line.",
    )
