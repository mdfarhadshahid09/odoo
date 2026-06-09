import { TicketScreen } from "@point_of_sale/app/screens/ticket_screen/ticket_screen";
import { patch } from "@web/core/utils/patch";

patch(TicketScreen.prototype, {
    getTableTag(order) {
        return order.table_id?.table_number;
    },
    getTable(order) {
        const table = order.getTable();
        if (table) {
            let floorAndTable = "";

            if (this.pos.models["restaurant.floor"].length > 0) {
                floorAndTable = `${table.floor_id.name}/`;
            }

            floorAndTable += table.getName();
            return floorAndTable;
        }
    },
    //@override
    _getSearchFields() {
        const res = super._getSearchFields(...arguments);
        if (this.pos.config.module_pos_restaurant) {
            res.REFERENCE.modelFields.push("table_id.table_number");
        }
        return res;
    },
    async setOrder(order) {
        const shouldBeOverridden = this.pos.config.module_pos_restaurant && order.table_id;
        if (shouldBeOverridden) {
            const orderTable = order.getTable();
            await this.pos.setTable(orderTable, order.uuid);
        }
        return await super.setOrder(order);
    },
    isDefaultOrderEmpty(order) {
        if (this.pos.config.module_pos_restaurant) {
            return false;
        }
        return super.isDefaultOrderEmpty(...arguments);
    },
    //@override
    _getEmptyOrder(partner) {
        if (this.pos.config.module_pos_restaurant) {
            let emptyOrderForPartner = null;
            let emptyOrder = null;
            for (const order of this.pos.models["pos.order"].filter((order) => !order.finalized)) {
                if (order.table_id) {
                    continue;
                }
                if (order.getOrderlines().length === 0 && order.payment_ids.length === 0) {
                    if (order.getPartner() === partner) {
                        emptyOrderForPartner = order;
                        break;
                    } else if (!order.getPartner() && emptyOrder === null) {
                        emptyOrder = order;
                    }
                }
            }
            return (
                emptyOrderForPartner || emptyOrder || this.pos.addNewOrder({ partner_id: partner })
            );
        }
        return super._getEmptyOrder(...arguments);
    },
});
