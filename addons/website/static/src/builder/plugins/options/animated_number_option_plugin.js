import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { closestElement, descendants } from "@html_editor/utils/dom_traversal";
import { formatsSpecs } from "@html_editor/utils/formatting";
import { ClassAction } from "@html_builder/core/core_builder_action_plugin";
import { BG_CLASSES_REGEX, TEXT_CLASSES_REGEX } from "@html_editor/utils/color";

class AnimatedNumberOptionPlugin extends Plugin {
    static id = "animatedNumberOption";
    static dependencies = ["selection"];

    /** @type {import("plugins").WebsiteResources} */
    resources = {
        so_content_addition_selectors: [".s_animated_number"],
        builder_actions: {
            ToggleTitleAnimatedNumberAction,
        },
        is_unremovable_selectors: ".s_animated_number_display, .s_animated_number_value",
        format_selection_overrides: this.formatAnimatedNumber.bind(this),
        is_node_format_only_predicates: this.isNonEditableFormatNode.bind(this),
        normalize_processors: this.normalize.bind(this),
        can_have_scroll_effect_predicates: (el) => !el.matches(".s_animated_number"),
    };

    isNonEditableFormatNode(node) {
        return !!closestElement(node, ".s_animated_number_value");
    }

    normalize(root) {
        const displayEl = closestElement(root, ".s_animated_number_display");
        if (!displayEl) {
            return;
        }
        const valueEl = displayEl.querySelector(".s_animated_number_value");
        if (!valueEl) {
            return;
        }
        const fontEl =
            valueEl.parentElement?.tagName === "FONT" ? valueEl.parentElement : undefined;
        let afterValueReferenceNode = valueEl;
        for (const textNode of this.getAffixTextNodes(displayEl, fontEl)) {
            const wrapper = this.createAffixStyleWrapper(valueEl, { includeColor: !fontEl });
            if (fontEl) {
                const isBeforeValue = this.isBefore(textNode, valueEl);
                const referenceNode = isBeforeValue ? valueEl : afterValueReferenceNode;
                referenceNode[isBeforeValue ? "before" : "after"](wrapper);
                this.moveTextNodeInWrapper(textNode, wrapper);
                if (!isBeforeValue) {
                    afterValueReferenceNode = wrapper;
                }
            } else {
                textNode.replaceWith(wrapper);
                this.moveTextNodeInWrapper(textNode, wrapper);
            }
        }
    }

    getAffixTextNodes(displayEl, fontEl) {
        return [...displayEl.childNodes].flatMap((node) => {
            if (node === fontEl) {
                return [...fontEl.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
            }
            return node.nodeType === Node.TEXT_NODE ? [node] : [];
        });
    }

    isBefore(node, referenceNode) {
        return !!(node.compareDocumentPosition(referenceNode) & Node.DOCUMENT_POSITION_FOLLOWING);
    }

    moveTextNodeInWrapper(textNode, wrapper) {
        let innermostWrapper = wrapper;
        while (innermostWrapper.firstElementChild) {
            innermostWrapper = innermostWrapper.firstElementChild;
        }
        innermostWrapper.append(textNode);
    }

    createAffixStyleWrapper(valueEl, { includeColor = true } = {}) {
        let wrapper;
        let innermostWrapper;
        const addWrapper = (tagName) => {
            const el = this.document.createElement(tagName);
            if (innermostWrapper) {
                innermostWrapper.append(el);
            } else {
                wrapper = el;
            }
            innermostWrapper = el;
            return el;
        };

        const fontSizeClassName = formatsSpecs.setFontSizeClassName.hasStyle(valueEl);
        if (fontSizeClassName || valueEl.style.fontSize) {
            const span = addWrapper("span");
            if (fontSizeClassName) {
                span.classList.add(fontSizeClassName);
            }
            if (valueEl.style.fontSize) {
                span.style.fontSize = valueEl.style.fontSize;
            }
            if (valueEl.classList.contains("o_rfs")) {
                span.classList.add("o_rfs");
            }
        }

        if (includeColor) {
            const colorClasses = [...valueEl.classList].filter(
                (className) =>
                    TEXT_CLASSES_REGEX.test(className) || BG_CLASSES_REGEX.test(className)
            );
            const colorStyles = [
                "color",
                "background-color",
                "background-image",
                "-webkit-text-fill-color",
            ].filter((styleName) => valueEl.style.getPropertyValue(styleName));
            if (colorClasses.length || colorStyles.length) {
                const font = addWrapper("font");
                font.classList.add(...colorClasses);
                for (const styleName of colorStyles) {
                    font.style.setProperty(styleName, valueEl.style.getPropertyValue(styleName));
                }
            }
        }

        for (const [tagName, hasStyle] of [
            ["strong", valueEl.style.fontWeight === "bolder"],
            ["em", valueEl.style.fontStyle === "italic"],
            ["u", this.hasTextDecoration(valueEl, "underline")],
            ["s", this.hasTextDecoration(valueEl, "line-through")],
        ]) {
            if (hasStyle) {
                addWrapper(tagName);
            }
        }

        return wrapper || this.document.createElement("span");
    }

    hasTextDecoration(valueEl, decoration) {
        return [valueEl.style.textDecoration, valueEl.style.textDecorationLine].some((style) =>
            style.split(/\s+/).includes(decoration)
        );
    }

    formatAnimatedNumber(formatName, formattedNodes, { applyStyle, formatProps }) {
        const formatSpec = formatsSpecs[formatName];
        if (!formatSpec) {
            return;
        }
        const fieldNodes = new Set(
            this.dependencies.selection
                .getTargetedNodes()
                .map((n) => closestElement(n, ".s_animated_number_value"))
                .filter(Boolean)
        );
        for (const fieldNode of fieldNodes) {
            if (applyStyle) {
                if (formatName === "setFontSizeClassName") {
                    // Remove previous font size classes because otherwise
                    // there could be multiple at the same time.
                    formatSpec.removeStyle(fieldNode);
                }
                formatSpec.addStyle(fieldNode, formatProps);
            } else {
                formatSpec.removeStyle(fieldNode);
            }
            [fieldNode, ...descendants(fieldNode)].forEach((node) => formattedNodes.add(node));
        }
    }
}

export class ToggleTitleAnimatedNumberAction extends ClassAction {
    static id = "toggleTitleAnimatedNumber";

    isApplied({ editingElement, value }) {
        if (!value) {
            return !editingElement.querySelector(".s_animated_number_label");
        } else {
            return true;
        }
    }
    apply({ editingElement, value }) {
        editingElement.querySelector(".s_animated_number_label").classList.toggle("d-none", !value);
    }
}

registry.category("website-plugins").add(AnimatedNumberOptionPlugin.id, AnimatedNumberOptionPlugin);
