# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, fields, models
from odoo.exceptions import UserError, ValidationError
from odoo.fields import Domain

from odoo.addons.payment import utils as payment_utils
from odoo.addons.payment.const import REPORT_REASONS_MAPPING


class PaymentMethod(models.Model):
    _name = "payment.method"
    _description = "Payment Method"
    _order = "active desc, sequence, name"

    name = fields.Char(string="Name", required=True, translate=True)
    code = fields.Char(
        string="Code", help="The technical code of this payment method.", required=True
    )
    sequence = fields.Integer(string="Sequence", default=1)
    primary_payment_method_id = fields.Many2one(
        string="Primary Payment Method",
        help="The primary payment method of the current payment method, if the latter is a brand."
        '\nFor example, "Card" is the primary payment method of the card brand "VISA".',
        comodel_name="payment.method",
        index="btree_not_null",
    )
    brand_ids = fields.One2many(
        string="Brands",
        help="The brands of the payment methods that will be displayed on the payment form.",
        comodel_name="payment.method",
        inverse_name="primary_payment_method_id",
    )
    is_primary = fields.Boolean(
        string="Is Primary Payment Method",
        compute="_compute_is_primary",
        search="_search_is_primary",
    )
    provider_id = fields.Many2one(
        string="Provider",
        help="The provider supporting this payment method.",
        comodel_name="payment.provider",
        ondelete="cascade",
        required=True,
        index=True,
    )
    active = fields.Boolean(string="Active", default=True)
    image = fields.Image(
        string="Image",
        help="The base image used for this payment method; in a 64x64 px format.",
        max_width=64,
        max_height=64,
        required=True,
    )
    image_payment_form = fields.Image(
        string="The resized image displayed on the payment form.",
        related="image",
        max_width=45,
        max_height=30,
        store=True,
    )

    # Feature support fields.
    support_tokenization = fields.Boolean(
        string="Tokenization",
        help="Tokenization is the process of saving the payment details as a token that can later"
        " be reused without having to enter the payment details again.",
    )
    support_express_checkout = fields.Boolean(
        string="Express Checkout",
        help="Express checkout allows customers to pay faster by using a payment method that"
        " provides all required billing and shipping information, thus allowing to skip the"
        " checkout process.",
    )
    support_manual_capture = fields.Selection(
        string="Manual Capture",
        help="The payment is authorized and captured in two steps instead of one.",
        selection=[
            ("none", "Unsupported"),
            ("full_only", "Full Only"),
            ("partial", "Full & Partial"),
        ],
        default="none",
        required=True,
    )
    support_refund = fields.Selection(
        string="Refund",
        help="Refund is a feature allowing to refund customers directly from the payment in Odoo.",
        selection=[
            ("none", "Unsupported"),
            ("full_only", "Full Only"),
            ("partial", "Full & Partial"),
        ],
        default="none",
        required=True,
    )
    supported_country_ids = fields.Many2many(
        string="Countries",
        help="The list of countries in which this payment method can be used (if the provider"
        " allows it). In other countries, this payment method is not available to customers.",
        comodel_name="res.country",
    )
    supported_currency_ids = fields.Many2many(
        string="Currencies",
        help="The list of currencies for that are supported by this payment method (if the provider"
        " allows it). When paying with another currency, this payment method is not available to"
        " customers.",
        comodel_name="res.currency",
        context={"active_test": False},
    )

    # Constraints
    _provider_id_code_uniq = models.Constraint(
        "UNIQUE(provider_id, code)",
        "A payment method with this code already exists for this provider.",
    )
    # === COMPUTE METHODS === #

    def _compute_is_primary(self):
        for payment_method in self:
            payment_method.is_primary = not payment_method.primary_payment_method_id

    def _search_is_primary(self, operator, value):  # noqa: ARG002
        if operator not in ("in", "not in"):
            return NotImplemented
        return [("primary_payment_method_id", operator, [False])]

    # === ONCHANGE METHODS === #

    @api.onchange("active", "support_tokenization")
    def _onchange_warn_before_disabling_tokens(self):
        """Display a warning about the consequences of archiving the payment method or removing its
        support for tokenization.

        Let the user know that the related tokens will be archived.

        :return: A client action with the warning message, if any.
        :rtype: dict
        """
        if not self.active or not self.support_tokenization:
            related_tokens = (
                self
                .env["payment.token"]
                .with_context(active_test=True)  # Fix the context forwarded by the view.
                .search(Domain("payment_method_id", "in", (self + self.brand_ids).ids))
            )
            if related_tokens:
                return {
                    "warning": {
                        "title": self.env._("Warning"),
                        "message": self.env._(
                            "This action will also archive %s tokens that are registered with this"
                            " payment method.",
                            len(related_tokens),
                        ),
                    }
                }

    # === CONSTRAINT METHODS === #

    @api.constrains("active", "support_manual_capture")
    def _check_manual_capture_supported_by_providers(self):
        incompatible_pms = self.filtered(
            lambda pm: (
                pm.active
                and (pm.primary_payment_method_id or pm).support_manual_capture == "none"
                and pm.provider_id.capture_manually
            )
        )
        if incompatible_pms:
            raise ValidationError(
                self.env._(
                    "The following payment methods cannot be enabled because their payment provider"
                    " has manual capture activated: %s",
                    ", ".join(incompatible_pms.mapped("name")),
                )
            )

    # === CRUD METHODS === #

    def write(self, vals):
        # Archive tokens when the payment method is archived or tokenization support is removed.
        if vals.get("active") is False or vals.get("support_tokenization") is False:
            linked_tokens = (
                self
                .env["payment.token"]
                .with_context(active_test=True)  # Fix the context forwarded by the view.
                .search(Domain("payment_method_id", "in", (self + self.brand_ids).ids))
            )
            linked_tokens.active = False
        return super().write(vals)

    @api.ondelete(at_uninstall=False)
    def _unlink_if_not_default_payment_method(self):
        if any(pm.code == "unknown" for pm in self):
            raise UserError(self.env._("You cannot delete the default payment method."))

    # === BUSINESS METHODS === #

    def _get_compatible_payment_methods(
        self,
        provider_ids,
        partner_id,
        currency_id=None,
        force_tokenization=False,
        is_express_checkout=False,
        report=None,
        **_kwargs,
    ):
        """Search and return the payment methods matching the compatibility criteria.

        The compatibility criteria are that payment methods must: be supported by at least one of
        the providers; support the country of the partner if it exists; be primary payment methods
        (not a brand). If provided, the optional keyword arguments further refine the criteria.

        :param list provider_ids: The list of providers by which the payment methods must be at
                                  least partially supported to be considered compatible, as a list
                                  of `payment.provider` ids.
        :param int partner_id: The partner making the payment, as a `res.partner` id.
        :param int currency_id: The payment currency, if known beforehand, as a `res.currency` id.
        :param bool force_tokenization: Whether only payment methods supporting tokenization can be
                                        matched.
        :param bool is_express_checkout: Whether the payment is made through express checkout.
        :param dict report: The report in which each provider's availability status and reason must
                            be logged.
        :param dict _kwargs: Optional data. This parameter is not used here.
        :return: The compatible payment methods.
        :rtype: payment.method
        """
        # Search compatible primary payment methods of the given providers.
        payment_methods = self.env["payment.method"].search([
            ("is_primary", "=", True),
            ("provider_id", "in", provider_ids),
        ])
        payment_utils.add_to_report(report, payment_methods)

        # Handle the partner country; allow all countries if the list is empty.
        partner = self.env["res.partner"].browse(partner_id)
        if partner.country_id:  # The partner country must either not be set or be supported.
            unfiltered_pms = payment_methods
            payment_methods = payment_methods.filtered(
                lambda pm: (
                    not pm.supported_country_ids
                    or partner.country_id.id in pm.supported_country_ids.ids
                )
            )
            payment_utils.add_to_report(
                report,
                unfiltered_pms - payment_methods,
                available=False,
                reason=REPORT_REASONS_MAPPING["incompatible_country"],
            )

        # Handle the supported currencies; allow all currencies if the list is empty.
        if currency_id:
            unfiltered_pms = payment_methods
            payment_methods = payment_methods.filtered(
                lambda pm: (
                    not pm.supported_currency_ids or currency_id in pm.supported_currency_ids.ids
                )
            )
            payment_utils.add_to_report(
                report,
                unfiltered_pms - payment_methods,
                available=False,
                reason=REPORT_REASONS_MAPPING["incompatible_currency"],
            )

        # Handle tokenization support requirements.
        if force_tokenization:
            unfiltered_pms = payment_methods
            payment_methods = payment_methods.filtered("support_tokenization")
            payment_utils.add_to_report(
                report,
                unfiltered_pms - payment_methods,
                available=False,
                reason=REPORT_REASONS_MAPPING["tokenization_not_supported"],
            )

        # Handle express checkout.
        if is_express_checkout:
            unfiltered_pms = payment_methods
            payment_methods = payment_methods.filtered("support_express_checkout")
            payment_utils.add_to_report(
                report,
                unfiltered_pms - payment_methods,
                available=False,
                reason=REPORT_REASONS_MAPPING["express_checkout_not_supported"],
            )

        return payment_methods

    def _sort_key(self):
        """Return a sort key ordering by provider sequence > provider name > PM sequence.

        A sequence of 0 is treated as unset and sorted last.
        """
        return (
            self.provider_id.sequence == 0,
            self.provider_id.sequence,
            self.provider_id.name,
            self.sequence == 0,
            self.sequence,
        )
