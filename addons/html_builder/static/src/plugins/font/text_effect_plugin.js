import { proxy } from "@odoo/owl";
import { Plugin } from "@html_editor/plugin";
import { withSequence } from "@html_editor/utils/resource";
import { _t } from "@web/core/l10n/translation";
import { TextEffectSelector } from "./text_effect_selector";
import { BuilderAction } from "@html_builder/core/builder_action";
import { closestElement, selectElements } from "@html_editor/utils/dom_traversal";
import { isHtmlContentSupported } from "@html_editor/core/selection_plugin";
import { TextEffectUtil } from "./text_effect_util";

export class TextEffectPlugin extends Plugin {
    static id = "textEffect";
    static dependencies = ["selection", "split", "history", "format"];
    /** @type {import("plugins").EditorResources} */
    resources = {
        builder_actions: {
            SetTextEffectAction,
            UpdateTextEffectAction,
        },
        toolbar_items: [
            withSequence(15, {
                id: "textEffect",
                groupId: "decoration",
                namespaces: ["expanded"],
                description: _t("Apply Text Effects"),
                Component: TextEffectSelector,
                props: {
                    config: this.config.getAnimateTextConfig(), // TODO obtain a more neutral method name
                    getTextEffectOrCreateDefault: this.getTextEffectOrCreateDefault.bind(this),
                    getState: () => this.toolbarIconState,
                    updateState: () => {
                        this.toolbarIconState.isActive = this.isTextEffectActive();
                        this.toolbarIconState.isDisabled = this.isTextEffectDisabled();
                    },
                },
                isAvailable: (selection) =>
                    isHtmlContentSupported(selection) && !selection.isCollapsed,
            }),
        ],
        format_specs: [
            {
                id: "textEffect",
                isFormatted: (node) => !!closestElement(node, "[data-text-effect]"),
                hasStyle: (node) => !!node.dataset?.textEffect,
                addStyle: (node, props) => {
                    node.dataset.textEffect = props?.textEffect ?? JSON.stringify({});
                    TextEffectUtil.applyConfiguredEffects(node);
                },
                removeStyle: (node) => {
                    delete node.dataset.textEffect;
                    TextEffectUtil.applyConfiguredEffects(node);
                },
            },
        ],
        has_format_predicates: (node) => {
            const effectEl = closestElement(node, "[data-text-effect]");
            if (effectEl && !!JSON.parse(effectEl.dataset.textEffect).preset) {
                return true;
            }
        },
        is_node_splittable_predicates: (node) => {
            if (node.matches?.("[data-text-effect]")) {
                return false;
            }
        },
        clean_for_save_processors: this.removeEmptyTextEffects.bind(this),
        on_all_formats_removed_handlers: () => {
            this.toolbarIconState.isActive = this.isTextEffectActive();
            this.toolbarIconState.isDisabled = this.isTextEffectDisabled();
        },
    };
    setup() {
        this.toolbarIconState = proxy({
            isActive: undefined,
            isDisabled: undefined,
        });
    }
    /**
     * Returns the element that is a text with an effect that corresponds to the
     * current selection (if there is any)
     *
     * @returns {HTMLElement?}
     */
    getTextEffect() {
        const selection = this.dependencies.selection.getSelectionData().editableSelection;
        const ancestor = closestElement(selection.commonAncestorContainer, "[data-text-effect]");
        if (ancestor) {
            const selectionText = selection.toString().replace(/\s+/g, " ").trim();
            const ancestorText = ancestor.innerText.replace(/\s+/g, " ").trim();
            if (selection.isCollapsed || selectionText === ancestorText) {
                return ancestor;
            }
        } else if (selection.commonAncestorContainer.nodeType === Node.ELEMENT_NODE) {
            // Find first nested text effect
            return selectElements(selection.commonAncestorContainer, "[data-text-effect]")[0];
        }
    }
    /**
     * Create a span with the default text effect, on the selection.
     *
     * The wrapper is created through the format pipeline
     * (`format.requestFormat`), using the "textEffect" format_spec: it splits
     * the inline ancestors as needed, wraps the selected text in a span and
     * strips any overlapping text effect (the spec's removeStyle is invoked on
     * the parts split off).
     *
     * @returns {{element: HTMLElement, didRemoveOtherTextEffect: boolean}|{}}
     */
    createDefaultTextEffect() {
        let selection = this.dependencies.selection.getEditableSelection();
        // Inherit the configuration of a neighbouring text effect if there is
        // one, otherwise start from the defaults.
        const recycleFromElement =
            closestElement(
                selection.startContainer.previousSibling || selection.startContainer,
                "[data-text-effect]"
            ) ||
            closestElement(
                selection.endContainer.nextSibling || selection.endContainer,
                "[data-text-effect]"
            );
        const textEffect = recycleFromElement?.dataset.textEffect ?? JSON.stringify({});

        const previousWrappers = new Set(this.editable.querySelectorAll("[data-text-effect]"));
        this.dependencies.format.requestFormat("textEffect", {
            applyStyle: true,
            formatProps: { textEffect },
            shouldAddStep: false,
        });

        selection = this.dependencies.selection.getEditableSelection();
        const element =
            closestElement(selection.commonAncestorContainer, "[data-text-effect]") ||
            selectElements(
                closestElement(selection.commonAncestorContainer),
                "[data-text-effect]"
            )[0];
        if (!element) {
            return {};
        }
        // Applying the effect may have split off (and thus removed) an
        // overlapping text effect: such nodes are now disconnected.
        const didRemoveOtherTextEffect = [...previousWrappers].some(
            (wrapper) => !wrapper.isConnected || !wrapper.dataset.textEffect
        );
        return { element, didRemoveOtherTextEffect };
    }
    /**
     *
     * @returns {{element: HTMLElement, onReset: Function}|{}}
     */
    getTextEffectOrCreateDefault() {
        const resetTextEffect = () => {
            this.dependencies.format.requestFormat("textEffect", { applyStyle: false });
        };

        const existingTextEffectEl = this.getTextEffect();
        if (existingTextEffectEl) {
            return { element: existingTextEffectEl, onReset: resetTextEffect };
        }
        const savePoint = this.dependencies.history.makeSavePoint();
        const { element: createdTextEffectEl, didRemoveOtherTextEffect } =
            this.createDefaultTextEffect();
        if (createdTextEffectEl) {
            return {
                element: createdTextEffectEl,
                onReset: didRemoveOtherTextEffect ? resetTextEffect : savePoint,
            };
        }
        savePoint();
        this.services.notification.add(
            _t(
                "Cannot apply this option on current text selection. Try clearing the format and try again."
            ),
            { type: "danger", sticky: true }
        );
        return {};
    }
    isTextEffectActive() {
        return !!this.getTextEffect();
    }
    isTextEffectDisabled() {
        return 2 <= this.dependencies.selection.getTargetedNodes().size;
    }
    removeEmptyTextEffects(root) {
        for (const el of selectElements(root, "[data-text-effect='{}']")) {
            delete el.dataset.textEffect;
        }
    }
}

export class SetTextEffectAction extends BuilderAction {
    static id = "setTextEffect";

    apply({ editingElement, value }) {
        editingElement.dataset.textEffect = value;
        TextEffectUtil.applyConfiguredEffects(editingElement);
    }
}

export class UpdateTextEffectAction extends BuilderAction {
    static id = "updateTextEffect";

    getValue({ editingElement, params: { mainParam: variable } }) {
        const jsonText = editingElement.dataset.textEffect;
        if (jsonText) {
            const json = JSON.parse(jsonText);
            let value = json[variable] || TextEffectUtil.defaults[variable];
            if (variable.toLowerCase().endsWith("color")) {
                value = TextEffectUtil.getActualColor(value, this.document);
            }
            if (variable === "toggleShadow") {
                return Object.keys(json).some((key) => key.startsWith("shadow")) ? "toggle" : false;
            }
            return value;
        }
    }
    isApplied({ editingElement, params: { mainParam: variable }, value }) {
        return this.getValue({ editingElement, params: { mainParam: variable } }) === value;
    }
    apply({ editingElement, params: { mainParam: variable }, value }) {
        const jsonText = editingElement.dataset.textEffect;
        let json = {};
        if (jsonText) {
            json = JSON.parse(jsonText);
        }
        if (value && value !== TextEffectUtil.defaults[variable]) {
            if (variable === "toggleShadow") {
                if (this.getValue({ editingElement, params: { mainParam: "toggleShadow" } })) {
                    delete json.shadowColor;
                    delete json.shadowBlur;
                    delete json.shadowOffsetX;
                    delete json.shadowOffsetY;
                } else {
                    json.shadowBlur = "2px";
                }
            } else {
                json[variable] = value;
            }
        } else {
            delete json[variable];
        }
        editingElement.dataset.textEffect = JSON.stringify(json);
        TextEffectUtil.applyConfiguredEffects(editingElement);
    }
}
