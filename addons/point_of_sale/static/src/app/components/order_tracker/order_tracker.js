import { Component } from "@odoo/owl";
import { Dropdown } from "@web/core/dropdown/dropdown";
import { DropdownItem } from "@web/core/dropdown/dropdown_item";
import { usePos } from "@point_of_sale/app/hooks/pos_hook";

export class OrderTracker extends Component {
    static template = "point_of_sale.OrderTracker";
    static components = { Dropdown, DropdownItem };

    setup() {
        this.pos = usePos();
    }

    // Shared methods used by both Self Order and Urban Piper
    goToOrders(serviceName, filter = "ONGOING", searchTerm = "", opts = {}) {
        const props = this.getTicketScreenProps(serviceName, filter, searchTerm, opts);
        this.pos.navigate("TicketScreen", props);
    }
    getTicketScreenProps(serviceName, filter = "ONGOING", searchTerm = "", opts = {}) {
        return {
            stateOverride: {
                search: {
                    fieldName: serviceName,
                    searchTerm: searchTerm,
                },
                filter: filter,
            },
        };
    }
}
