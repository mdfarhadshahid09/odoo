import { DiscussClientAction } from "@mail/core/public_web/discuss_app/client_action";
import { MainComponentsContainer } from "@web/core/main_components_container";
import { registry } from "@web/core/registry";
import { mountComponent } from "@web/env";

(async function boot() {
    const mainComponentsRegistry = registry.category("main_components");
    mainComponentsRegistry.add("DiscussClientAction", { Component: DiscussClientAction });

    const { env } = await mountComponent(MainComponentsContainer, () => document.body, {
        name: "Odoo Discuss",
    });
    env.services["mail.store"].insert(odoo.discuss_data);
})();
