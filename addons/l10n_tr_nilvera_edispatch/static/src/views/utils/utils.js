/** @odoo-module */

import { user } from "@web/core/user";

/**
 * Whether the current view is an incoming stock.picking (receipt) view for a
 * Turkish company.
 */
export async function isReceiptTR({ searchModel }) {
    const { resModel, globalContext: { restricted_picking_type_code } = {}, orm } = searchModel;
    if (resModel !== "stock.picking" || restricted_picking_type_code !== "incoming") {
        return false;
    }
    const [company] = await orm.searchRead(
        "res.company",
        [["id", "=", user.activeCompany.id]],
        ["country_code"]
    );
    return company?.country_code === "TR";
}
