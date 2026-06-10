import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { StyleAction } from "@html_builder/core/core_builder_action_plugin";
import { BuilderAction } from "@html_builder/core/builder_action";

export class PortalOptionPlugin extends Plugin {
    static id = "portalOption";
    static dependencies = ["customizeWebsite", "domObserver", "savePlugin"];
    static shared = ["getPortalCards", "updatePortalCards"];
    /** @type {import("plugins").WebsiteResources} */
    resources = {
        builder_actions: {
            SetStylePortalCardAction,
            UpdatePortalCardListAction,
        },
        immutable_link_selectors: [".o_portal_index_card > *"],
        on_will_save_handlers: this.savePortalCards.bind(this),
    };

    getPortalCards(entries) {
        return this.pendingPortalCards ?? entries;
    }

    async updatePortalCards(entries) {
        const portalCardsEl = this.document.querySelector(".o_portal_cards");
        const previousEntries = this.pendingPortalCards;
        this.pendingPortalCards = entries;
        this.dependencies.domObserver.stageCustomMutation({
            apply: () => (this.pendingPortalCards = entries),
            revert: () => (this.pendingPortalCards = previousEntries),
        });
        let shouldReload = false;
        for (const entry of entries) {
            const cardEl = portalCardsEl?.querySelector(
                `.o_portal_index_card[data-id='${entry.id}']`
            );
            if (!cardEl) {
                shouldReload ||= entry.show_in_portal;
                continue;
            }
            cardEl.dataset.showInPortal = entry.show_in_portal;
            cardEl.classList.toggle("d-none", !entry.show_in_portal);
            portalCardsEl.append(cardEl);
        }
        if (shouldReload) {
            await this.dependencies.savePlugin.save();
            await this.config.reloadEditor();
        }
    }

    async savePortalCards() {
        const entries = this.pendingPortalCards;
        if (!entries) {
            return;
        }
        await this.services.orm.webSaveMulti(
            "portal.entry",
            entries.map((entry) => entry.id),
            entries.map((entry, index) => ({
                sequence: (index + 1) * 10,
                show_in_portal: entry.show_in_portal,
            })),
            { specification: {} }
        );
    }
}

export class SetStylePortalCardAction extends StyleAction {
    static id = "setStylePortalCard";
    static dependencies = ["customizeWebsite", "color"];

    setup() {
        this.preview = false;
        this.dependencies.customizeWebsite.withCustomHistory(this);
    }
    /**
     * Applies the specified style to portal cards.
     *
     * @param {Object} params - Contains mainParam with the CSS property name
     * @param {string} value - The value to apply for the style property
     *
     */
    async apply({ params, value }) {
        const styleName = params.mainParam;
        const variableMap = {
            "border-style": "portal-card-border-style",
            "border-radius": "portal-card-border-radius",
            "border-width": "portal-card-border-width",
            "border-color": "portal-card-border-color",
        };

        if (styleName in variableMap) {
            if (styleName === "border-color") {
                return this.dependencies.customizeWebsite.customizeWebsiteColors({
                    [variableMap[styleName]]: value,
                });
            }
            return this.dependencies.customizeWebsite.customizeWebsiteVariables({
                [variableMap[styleName]]: value,
            });
        }
    }
}

export class UpdatePortalCardListAction extends BuilderAction {
    static id = "updatePortalCardList";
    static dependencies = ["portalOption"];

    setup() {
        this.preview = false;
    }
    apply({ value }) {
        return this.dependencies.portalOption.updatePortalCards(JSON.parse(value));
    }
    getValue({ params: { mainParam: entries } }) {
        return JSON.stringify(this.dependencies.portalOption.getPortalCards(entries));
    }
}

registry.category("website-plugins").add(PortalOptionPlugin.id, PortalOptionPlugin);
