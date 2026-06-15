import { rpc } from "@web/core/network/rpc";
import { registry } from "@web/core/registry";
import { services } from "@web/core/services";
import { Plugin, plugin } from "@odoo/owl";

export class DemoDataPlugin extends Plugin {
    /**
     * @private
     * @type {Promise<boolean>}
     */
    isDemoDataActiveProm;

    isDemoDataActive() {
        if (!this.isDemoDataActiveProm) {
            this.isDemoDataActiveProm = rpc("/base_setup/demo_active");
        }
        return this.isDemoDataActiveProm;
    }
}

services.add(DemoDataPlugin);

/**
 * -----------------------------------------------------------------------------
 * @todo owl3 migration
 * temporary - to remove when all use of the demo_data service are removed
 * -----------------------------------------------------------------------------
 */
registry.category("services").add("demo_data", {
    start: () => {
        return plugin(DemoDataPlugin);
    }
});
