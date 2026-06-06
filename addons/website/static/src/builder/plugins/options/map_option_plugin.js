import { BuilderAction } from "@html_builder/core/builder_action";
import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { generateGMapLink } from "@website/js/utils";

export class MapTranslationPlugin extends Plugin {
    static id = "mapTranslation";
    /** @type {import("plugins").WebsiteResources} */
    resources = {
        // Prevent copying the `span.rich_description_content` on copy/paste
        content_not_editable_selectors:
            "[data-oe-translation-state]:has(> .rich_description_content)",
        content_editable_selectors: "[data-oe-translation-state] > .rich_description_content",
    };
}

export class MapOptionPlugin extends Plugin {
    static id = "mapOption";
    /** @type {import("plugins").WebsiteResources} */
    resources = {
        so_content_addition_selectors: [".s_map"],
        builder_actions: {
            MapUpdateSrcAction,
            MapDescriptionAction,
            MapDescriptionTextAction,
        },
        // TODO remove when the snippet will have a "Height" option.
        should_keep_overlay_options_predicates: (el) => {
            if (el.matches(".s_map")) {
                return true;
            }
        },
        content_not_editable_selectors: ".s_map",
        content_editable_selectors: ".s_map .rich_description_content",
        // Prevent the overlay of `s_map` when clicking on the description
        // (which prevents future clicks in the description)
        has_overlay_options: { hasOption: (el) => el.matches(".s_map .rich_description") },
    };
}

export class MapUpdateSrcAction extends BuilderAction {
    static id = "mapUpdateSrc";
    apply({ editingElement }) {
        const embedded = editingElement.querySelector(".s_map_embedded");

        if (editingElement.dataset.mapAddress) {
            const url = generateGMapLink(editingElement.dataset);
            if (url !== embedded.getAttribute("src")) {
                embedded.setAttribute("src", url);
            }
        } else {
            embedded.setAttribute("src", "about:blank");
        }
        embedded.classList.toggle("d-none", !editingElement.dataset.mapAddress);
        editingElement
            .querySelector(".missing_option_warning")
            .classList.toggle("d-none", !!editingElement.dataset.mapAddress);
    }
}
export class MapDescriptionAction extends BuilderAction {
    static id = "mapDescription";
    static dependencies = ["builderOptions", "websiteBridge"];
    isApplied({ editingElement }) {
        // `.rich_description` replaced `.description` (kept for compatibility)
        return !!editingElement.querySelector(".description, .rich_description");
    }
    apply({ editingElement }) {
        const newEl = this.dependencies.websiteBridge.renderToElement("website.MapsDescription");
        editingElement.append(newEl);
        this.dependencies.builderOptions.setNextTarget(newEl);
        // The snippet used to have `o_not_editable`, remove it for compatibility
        editingElement.classList.remove("o_not_editable");
    }
    clean({ editingElement }) {
        editingElement.querySelector(".description, .rich_description").remove();
    }
}
export class MapDescriptionTextAction extends BuilderAction {
    static id = "mapDescriptionTextValue";
    getValue({ editingElement }) {
        return editingElement.textContent.trim().replace(/\s+/g, " ");
    }
    apply({ editingElement, value }) {
        return (editingElement.textContent = value);
    }
}

registry.category("website-plugins").add(MapOptionPlugin.id, MapOptionPlugin);
registry.category("translation-plugins").add(MapTranslationPlugin.id, MapTranslationPlugin);
