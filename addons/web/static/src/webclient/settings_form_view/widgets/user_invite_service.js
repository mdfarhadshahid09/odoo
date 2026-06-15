import { rpc } from "@web/core/network/rpc";
import { registry } from "@web/core/registry";
import { plugin, Plugin } from "@odoo/owl";
import { services } from "@web/core/services";

export class UserInvitePlugin extends Plugin {
    /**
     * @type {Promise<Object>}
     * @private
     */
    dataProm;

    fetchData(reload = false) {
        if (!this.dataProm || reload) {
            this.dataProm = rpc("/base_setup/data");
        }
        return this.dataProm;
    }
}

services.add(UserInvitePlugin);

/**
 * -----------------------------------------------------------------------------
 * @todo owl3 migration
 * temporary - to remove when all use of the user_invite service are removed
 * -----------------------------------------------------------------------------
 */
registry.category("services").add("user_invite", {
    start: () => {
        return plugin(UserInvitePlugin);
    }
});
