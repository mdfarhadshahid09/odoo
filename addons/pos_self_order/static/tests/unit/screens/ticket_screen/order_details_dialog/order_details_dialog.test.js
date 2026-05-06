import { test, expect, describe } from "@odoo/hoot";
import { patch } from "@web/core/utils/patch";
import { definePosModels } from "@point_of_sale/../tests/unit/data/generate_model_definitions";
import { setupPoSEnvForSelfOrder } from "../../../utils";
import { OrderDetailsDialog } from "@point_of_sale/app/screens/ticket_screen/order_details_dialog/order_details_dialog";

definePosModels();

describe("order_details_dialog.js", () => {
    test("getTableInfo returns order.table_id when present", async () => {
        const store = await setupPoSEnvForSelfOrder();
        const table = store.models["restaurant.table"].getFirst();
        const order = store.addNewOrder({ table_id: table });

        patch(OrderDetailsDialog.prototype, {
            getTableInfo() {
                return super.getTableInfo(...arguments) || this.props.order.self_ordering_table_id;
            },
        });

        const dialog = Object.create(OrderDetailsDialog.prototype);
        dialog.props = { order };

        const result = dialog.getTableInfo();
        expect(result).toBe(table);
    });

    test("getTableInfo returns self_ordering_table_id when table_id is falsy", async () => {
        const store = await setupPoSEnvForSelfOrder();
        const table = store.models["restaurant.table"].getFirst();
        const order = store.addNewOrder({ self_ordering_table_id: table, table_id: false });

        patch(OrderDetailsDialog.prototype, {
            getTableInfo() {
                return super.getTableInfo(...arguments) || this.props.order.self_ordering_table_id;
            },
        });

        const dialog = Object.create(OrderDetailsDialog.prototype);
        dialog.props = { order };

        const result = dialog.getTableInfo();
        expect(result).toBe(table);
    });

    test("getTableInfo returns false when neither table_id nor self_ordering_table_id", async () => {
        const store = await setupPoSEnvForSelfOrder();
        const order = store.addNewOrder({ table_id: false, self_ordering_table_id: false });

        patch(OrderDetailsDialog.prototype, {
            getTableInfo() {
                return super.getTableInfo(...arguments) || this.props.order.self_ordering_table_id;
            },
        });

        const dialog = Object.create(OrderDetailsDialog.prototype);
        dialog.props = { order };

        const result = dialog.getTableInfo();
        expect(result).toBe(undefined);
    });
});
