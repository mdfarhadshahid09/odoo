import { Component, props, types } from "@odoo/owl";
import { ProductTemplate } from "@point_of_sale/app/models/product_template";
import { useSelfOrder } from "@pos_self_order/app/services/self_order_service";
import { ProductNameWidget } from "@pos_self_order/app/components/product_name_widget/product_name_widget";
import { flyToCart } from "@pos_self_order/app/utils/ui_animations";

export class ProductCard extends Component {
    static template = "pos_self_order.ProductCard";
    static components = { ProductNameWidget };

    props = props({
        product: types.instanceOf(ProductTemplate),
        "onClickCallback?": types.function(),
        "qty?": types.number(),
    });

    setup() {
        this.selfOrder = useSelfOrder();
    }

    get isProductAvailable() {
        return this.selfOrder.isProductAvailable(this.props.product);
    }

    get isProductSnoozed() {
        return this.selfOrder.isProductSnoozed(this.props.product);
    }

    showComboSelectionPage() {
        const product = this.props.product;
        const selectedCombos = [];
        for (const combo of product.combo_ids) {
            const { combo_item_ids } = combo;
            if (
                combo_item_ids.length > 1 ||
                combo.qty_max > 1 ||
                this.selfOrder.isProductConfigurable(combo_item_ids[0]?.product_id)
            ) {
                return { show: true, selectedCombos: [] };
            }
            const item = this.selfOrder.models["product.combo.item"].get(combo_item_ids[0].id);
            selectedCombos.push({
                combo_item_id: item,
                configuration: {
                    attribute_custom_values: [],
                    attribute_value_ids: [],
                    price_extra: 0,
                },
            });
        }
        return { show: false, selectedCombos };
    }

    selectProduct(target) {
        const historyState = history.state || {};
        const product = this.props.product;
        if (!product.self_order_available || !this.isProductAvailable || this.isProductSnoozed) {
            return;
        }

        this.props.onClickCallback && this.props.onClickCallback(product);
        const router = this.selfOrder.router;
        if (product.isCombo()) {
            const { show, selectedCombos } = this.showComboSelectionPage();
            if (show) {
                router.navigate("combo_selection", { id: product.id }, historyState);
                return;
            }

            flyToCart(target);
            this.selfOrder.addToCart(
                product,
                1,
                "",
                {},
                {},
                selectedCombos.map((combo) => ({
                    ...combo,
                    qty: 1,
                }))
            );
            return;
        }

        const isConfigurable = this.selfOrder.isProductConfigurable(product);
        if (this.selfOrder.ordering && !isConfigurable) {
            flyToCart(target);
            this.selfOrder.addToCart(product, 1);
        }

        if (isConfigurable) {
            router.navigate("product", { id: product.id }, historyState);
        } else if (product.pos_optional_product_ids.length && !historyState.redirectPage) {
            router.navigate("optional_product", { id: product.id }, historyState);
        }
    }
}
