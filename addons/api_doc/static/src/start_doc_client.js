import { DocClient } from "@api_doc/doc_client";
import { mountComponent } from "@web/env";

export function startDocClient() {
    return mountComponent(DocClient, () => document.body, {
        name: "Odoo API Documentation",
        env: {
            services: {}, // prevents starting services
        },
    });
}
