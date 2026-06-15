# Part of Odoo. See LICENSE file for full copyright and licensing details.


from odoo.fields import Command
from odoo.tests import Form, tagged

from odoo.addons.sale.tests.common import SaleCommon


@tagged("at_install", "-post_install")  # LEGACY at_install
class TestSaleMargin(SaleCommon):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        tax_group = cls.env["account.tax.group"].create({"name": "Tax Group A"})
        cls.tax_included, cls.tax_excluded = cls.env["account.tax"].create([
            {
                "name": "Tax with price include",
                "amount": 10,
                "price_include_override": "tax_included",
                "tax_group_id": tax_group.id,
            },
            {
                "name": "Tax with price exclude",
                "amount": 10,
                "price_include_override": "tax_excluded",
                "tax_group_id": tax_group.id,
            },
        ])

    def test_sale_margin(self):
        """Test the sale_margin module in Odoo."""
        self.product.standard_price = 700.0
        order = self._create_so(
            order_line=[
                Command.create({
                    "price_unit": 1000.0,
                    "product_uom_qty": 10.0,
                    "product_id": self.product.id,
                })
            ]
        )
        # Confirm the sales order.
        order.action_confirm()
        # Verify that margin field gets bind with the value.
        self.assertEqual(order.margin, 3000.00, "Sales order profit should be 6000.00")
        self.assertEqual(order.margin_percent, 0.3, "Sales order margin should be 30%")

    def test_negative_margin(self):
        """Test the margin when sales price is less then cost."""
        self.service_product.standard_price = 40.0

        order = self._create_so(
            order_line=[
                Command.create({
                    "price_unit": 20.0,
                    "product_uom_qty": 1.0,
                    "state": "draft",
                    "product_id": self.service_product.id,
                }),
                Command.create({
                    "price_unit": -100.0,
                    "purchase_price": 0.0,
                    "product_uom_qty": 1.0,
                    "state": "draft",
                    "product_id": self.product.id,
                }),
            ]
        )
        # Confirm the sales order.
        order.action_confirm()
        # Verify that margin field of Sale Order Lines gets bind with the value.
        self.assertEqual(order.order_line[0].margin, -20.00, "Sales order profit should be -20.00")
        self.assertEqual(
            order.order_line[0].margin_percent, -1, "Sales order margin percentage should be -100%"
        )
        self.assertEqual(
            order.order_line[1].margin, -100.00, "Sales order profit should be -100.00"
        )
        self.assertEqual(
            order.order_line[1].margin_percent,
            1.00,
            "Sales order margin should be 100% when the cost is zero and price defined",
        )
        # Verify that margin field gets bind with the value.
        self.assertEqual(order.margin, -120.00, "Sales order margin should be -120.00")
        self.assertEqual(order.margin_percent, 1.5, "Sales order margin should be 150%")

    def test_margin_no_cost(self):
        """Test the margin when cost is 0 margin percentage should always be 100%."""
        order = self._create_so(
            order_line=[
                Command.create({
                    "product_id": self.product.id,
                    "price_unit": 70.0,
                    "product_uom_qty": 1.0,
                })
            ]
        )

        # Verify that margin field of Sale Order Lines gets bind with the value.
        self.assertEqual(order.order_line[0].margin, 70.00, "Sales order profit should be 70.00")
        self.assertEqual(
            order.order_line[0].margin_percent,
            1.0,
            "Sales order margin percentage should be 100.00",
        )
        # Verify that margin field gets bind with the value.
        self.assertEqual(order.margin, 70.00, "Sales order profit should be 70.00")
        self.assertEqual(
            order.margin_percent, 1.00, "Sales order margin percentage should be 100.00"
        )

    def test_margin_considering_product_qty(self):
        """Test the margin and margin percentage when product with multiple quantity."""
        self.service_product.standard_price = 50.0

        order = self._create_so(
            order_line=[
                Command.create({
                    "price_unit": 100.0,
                    "product_uom_qty": 3.0,
                    "product_id": self.service_product.id,
                }),
                Command.create({
                    "price_unit": -50.0,
                    "product_uom_qty": 1.0,
                    "product_id": self.product.id,
                }),
            ]
        )

        # Confirm the sales order.
        order.action_confirm()
        # Verify that margin field of Sale Order Lines gets bind with the value.
        self.assertEqual(order.order_line[0].margin, 150.00, "Sales order profit should be 150.00")
        self.assertEqual(
            order.order_line[0].margin_percent, 0.5, "Sales order margin should be 100%"
        )
        self.assertEqual(order.order_line[1].margin, -50.00, "Sales order profit should be -50.00")
        self.assertEqual(
            order.order_line[1].margin_percent, 1.0, "Sales order margin should be 100%"
        )
        # Verify that margin field gets bind with the value.
        self.assertEqual(order.margin, 100.00, "Sales order profit should be 100.00")
        self.assertEqual(order.margin_percent, 0.4, "Sales order margin should be 40%")

    def test_sale_margin_order_copy(self):
        """When we copy a sales order, its margins should be update to meet the current costs."""
        # We buy at a specific price today and our margins go according to that
        self.product.standard_price = 500.0
        order = self._create_so(
            order_line=[
                Command.create({
                    "price_unit": 1000.0,
                    "product_uom_qty": 10.0,
                    "product_id": self.product.id,
                })
            ]
        )
        self.assertAlmostEqual(500.0, order.order_line.purchase_price)
        self.assertAlmostEqual(5000.0, order.order_line.margin)
        self.assertAlmostEqual(0.5, order.order_line.margin_percent)
        # Later on, the cost of our product changes and so will the following sale
        # margins do.
        self.product.standard_price = 750.0
        following_sale = order.copy()
        self.assertAlmostEqual(750.0, following_sale.order_line.purchase_price)
        self.assertAlmostEqual(2500.0, following_sale.order_line.margin)
        self.assertAlmostEqual(0.25, following_sale.order_line.margin_percent)

    def test_margin_onchange(self):
        self.product.write({
            "standard_price": 50.0,
            "list_price": 100.0,
            "taxes_id": [Command.set(self.tax_excluded.ids)],
        })
        self._enable_discounts()

        with Form(self.sale_order) as order_form, order_form.order_line.new() as sol:
            sol.product_id = self.product
            self.assertEqual(sol.price_unit, 100)
            self.assertEqual(sol.margin, 50)
            self.assertEqual(sol.margin_percent, 0.5)

            sol.purchase_price = 45
            sol.product_uom_qty = 3
            sol.discount = 10
            sol.margin = 555
            self.assertEqual(sol.price_unit, 255.56, msg="Should be rounded")
            self.assertAlmostEqual(sol.margin, 555, places=1)
            self.assertAlmostEqual(sol.margin_percent, 0.80435, places=5)

    def test_margin_onchange_tax_incl(self):
        self.product.write({
            "standard_price": 50.0,
            "list_price": 110.0,
            "taxes_id": [Command.set(self.tax_included.ids)],
        })
        self._enable_discounts()

        with Form(self.sale_order) as order_form, order_form.order_line.new() as sol:
            sol.product_id = self.product
            self.assertEqual(sol.price_unit, 110)
            self.assertEqual(sol.margin, 50)
            self.assertEqual(sol.margin_percent, 0.5)

            sol.purchase_price = 45
            sol.product_uom_qty = 3
            sol.discount = 10
            sol.margin = 555
            self.assertEqual(sol.price_unit, 281.12, msg="Should be rounded")
            self.assertAlmostEqual(sol.margin, 555, places=1)
            self.assertAlmostEqual(sol.margin_percent, 0.80435, places=5)

    def test_margin_percentage_onchange(self):
        self.product.write({
            "standard_price": 50.0,
            "list_price": 100.0,
            "taxes_id": [Command.set(self.tax_excluded.ids)],
        })
        self._enable_discounts()

        with Form(self.sale_order) as order_form, order_form.order_line.new() as sol:
            sol.product_id = self.product
            self.assertEqual(sol.price_unit, 100)
            self.assertEqual(sol.margin, 50)

            sol.purchase_price = 45
            sol.product_uom_qty = 3
            sol.discount = 10
            sol.margin_percent = 0.66
            self.assertEqual(sol.price_unit, 147.06, msg="Should be rounded")
            self.assertAlmostEqual(sol.margin_percent, 0.66, places=4)
            self.assertEqual(sol.margin, 262.06)

    def test_margin_percentage_onchange_tax_incl(self):
        self.product.write({
            "standard_price": 50.0,
            "list_price": 110.0,
            "taxes_id": [Command.set(self.tax_included.ids)],
        })
        self._enable_discounts()

        with Form(self.sale_order) as order_form, order_form.order_line.new() as sol:
            sol.product_id = self.product
            self.assertEqual(sol.price_unit, 110)
            self.assertEqual(sol.margin, 50)

            sol.purchase_price = 45
            sol.product_uom_qty = 3
            sol.discount = 10
            sol.margin_percent = 0.66
            self.assertEqual(sol.price_unit, 161.77, msg="Should be rounded")
            self.assertAlmostEqual(sol.margin_percent, 0.66, places=4)
            self.assertEqual(sol.margin, 262.07)
