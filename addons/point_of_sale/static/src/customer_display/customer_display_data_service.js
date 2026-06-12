import { proxy } from "@odoo/owl";
import { registry } from "@web/core/registry";

export const CustomerDisplayDataService = {
    dependencies: ["webrtc"],
    async start(env, services) {
        return this.setup(...arguments);
    },
    async setup(env, { webrtc }) {
        const data = proxy({});

        webrtc.register("customerDisplay", (from, payload) => {
            Object.assign(data, payload);
        });

        return data;
    },
};

registry.category("services").add("customer_display_data", CustomerDisplayDataService);
