import { Component } from "@odoo/owl";
import { OdooLogo } from "@point_of_sale/app/components/odoo_logo/odoo_logo";
import { useTime } from "@point_of_sale/app/hooks/time_hook";
import { MainComponentsContainer } from "@web/core/main_components_container";
import { BadgeTag } from "@web/core/tags_list/badge_tag";
import { useService } from "@web/core/utils/hooks";
import { mountComponent } from "@web/env";
import { useLayoutEffect, useRef } from "@web/owl2/utils";
import { session } from "@web/session";

export class CustomerDisplay extends Component {
    static template = "point_of_sale.CustomerDisplay";
    static components = { OdooLogo, MainComponentsContainer, BadgeTag };
    static props = [];

    setup() {
        this.session = session;
        this.dialog = useService("dialog");
        this.order = useService("customer_display_data");
        this.time = useTime();

        this.scrollableRef = useRef("scrollable");
        useLayoutEffect(() => {
            this.scrollableRef.el
                ?.querySelector(".orderline.selected")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    }

    get qrPaymentData() {
        return {
            ...this.order.qrPaymentData,
            ...this.order.onlinePaymentData,
        };
    }

    getInternalNotes(line) {
        return JSON.parse(line.internalNote || "[]");
    }
}

mountComponent(CustomerDisplay, () => document.body, {
    name: "Odoo Point of Sale: Customer Display",
});
