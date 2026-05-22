import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { StyleAction } from "@html_builder/core/core_builder_action_plugin";
import { BuilderAction } from "@html_builder/core/builder_action";

export class PortalOptionPlugin extends Plugin {
    static id = "portalOption";
    static dependencies = ["customizeWebsite"];
    /** @type {import("plugins").WebsiteResources} */
    resources = {
        builder_actions: {
            SetStylePortalCardAction,
            UpdatePortalCardListAction,
        },
        immutable_link_selectors: [".o_portal_index_card > *"],
    };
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

    setup() {
        this.reload = {};
    }
    async apply({ value }) {
        const entries = JSON.parse(value);
        await this.services.orm.webSaveMulti(
            "portal.entry",
            entries.map((entry) => parseInt(entry.id)),
            entries.map((entry, index) => ({
                sequence: (index + 1) * 10,
                show_in_portal: entry.show_in_portal,
            })),
            { specification: {} }
        );
    }
    getValue({ params: { mainParam: entries } }) {
        return JSON.stringify(entries);
    }
}

registry.category("website-plugins").add(PortalOptionPlugin.id, PortalOptionPlugin);
