import { BaseOptionComponent } from "@html_builder/core/base_option_component";
import { onWillStart } from "@odoo/owl";
import { registry } from "@web/core/registry";

export class PortalCardDisplayOption extends BaseOptionComponent {
    static id = "portal_card_display_option";
    static template = "website.PortalCardDisplayOption";

    setup() {
        super.setup();
        onWillStart(async () => {
            const entries = await this.services.orm.searchRead(
                "portal.entry",
                [["category", "!=", "alert"]],
                ["name", "id", "sequence", "show_in_portal"]
            );
            const editingElement = this.env.getEditingElement();
            this.entries = entries.filter((entry) => {
                const cardEl = editingElement.querySelector(
                    `.o_portal_index_card[data-id='${entry.id}']`
                );
                // Cards hidden by business logic, such as unavailable payment
                // methods, are omitted from the option.
                return !entry.show_in_portal || (cardEl && !cardEl.classList.contains("d-none"));
            });
        });
    }
}

registry.category("website-options").add(PortalCardDisplayOption.id, PortalCardDisplayOption);
