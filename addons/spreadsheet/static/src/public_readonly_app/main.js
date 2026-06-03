import { mountComponent } from "@web/env";
import { session } from "@web/session";
import { PublicReadonlySpreadsheet } from "./public_readonly";

(async function boot() {
    odoo.info = {
        db: session.db,
        server_version: session.server_version,
        server_version_info: session.server_version_info,
        isEnterprise: session.server_version_info.slice(-1)[0] === "e",
    };
    odoo.isReady = false;

    await mountComponent(
        PublicReadonlySpreadsheet,
        () => document.getElementById("spreadsheet-mount-anchor"),
        {
            name: "Odoo Public Spreadsheet",
            env: { isFrozenSpreadsheet: () => true },
            props: session.spreadsheet_public_props,
        }
    );
})();
