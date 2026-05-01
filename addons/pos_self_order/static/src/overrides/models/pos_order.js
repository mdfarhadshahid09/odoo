import { PosOrder } from "@point_of_sale/app/models/pos_order";
import { patch } from "@web/core/utils/patch";

patch(PosOrder.prototype, {
    getTable() {
        return super.getTable(...arguments) || this.self_ordering_table_id;
    },
});
