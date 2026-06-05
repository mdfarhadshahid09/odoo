import { useChildSubEnv } from "@web/owl2/utils";
import { Component, onWillDestroy, proxy } from "@odoo/owl";
import { Dropdown } from "@web/core/dropdown/dropdown";
import { DropdownItem } from "@web/core/dropdown/dropdown_item";
import { useDropdownCloser, useDropdownState } from "@web/core/dropdown/dropdown_hooks";
import { _t } from "@web/core/l10n/translation";
import { toolbarButtonProps } from "@html_editor/main/toolbar/toolbar";
import { unwrapContents } from "@html_editor/utils/dom";
import { BaseOptionComponent } from "@html_builder/core/base_option_component";
import { DependencyManager } from "@html_builder/core/dependency_manager";
import { useDomState } from "@html_builder/core/utils";
import { TextEffectUtil } from "./text_effect_util";

const DEFAULT_TEXT_EFFECT = {
    preset: "blurred_black",
    shadows: [
        {
            shadowBlur: "10px",
        },
    ],
};

export class TextEffectOption extends BaseOptionComponent {
    static template = "html_builder.TextEffectOption";
    static components = { DropdownItem };
    static props = {};
    setup() {
        super.setup();
        const editingElement = this.env.getEditingElement();
        this.state = proxy({
            presets: this.getPresets(),
            showPresetDropdown: !editingElement || !this.isCustom(editingElement),
        });
        this.dropdownControl = useDropdownCloser();
        onWillDestroy(() => this.restoreTextEffectPreview());
        this.domState = useDomState(async (editingElement) => ({
            hasOutline: this.hasOutline(editingElement),
            shadowIndexes: this.getShadowIndexes(editingElement),
            canRemoveShadow: 1 < this.getShadowCount(editingElement),
        }));
    }
    isCustom(editingElement) {
        return this.getTextEffect(editingElement).preset === "custom";
    }
    getTextEffect(editingElement) {
        return JSON.parse(editingElement.dataset.textEffect || "{}");
    }
    getShadowCount(editingElement) {
        return Math.max(TextEffectUtil.getShadowCount(this.getTextEffect(editingElement)), 1);
    }
    getShadowIndexes(editingElement) {
        return Array.from({ length: this.getShadowCount(editingElement) }, (_, index) => index);
    }
    hasOutline(editingElement) {
        const values = (this.getTextEffect(editingElement).outline || "0").match(/\d+/g);
        return values.some((value) => parseInt(value) > 0);
    }
    getPresets() {
        let presetCount = 0;
        const customPresetJson = new Set();
        const customPresets = [...this.document.querySelectorAll("#wrap span[data-text-effect]")]
            .map((el) => JSON.parse(el.dataset.textEffect))
            .filter((textEffect) => textEffect.preset === "custom")
            .reduce((presets, textEffect) => {
                const textEffectJson = JSON.stringify(textEffect);
                if (customPresetJson.has(textEffectJson)) {
                    return presets;
                }
                customPresetJson.add(textEffectJson);
                presetCount++;
                presets.push({
                    id: "Preset" + presetCount,
                    name: _t("Custom Preset") + " " + presetCount,
                    isCustom: true,
                    effect: textEffect,
                });
                return presets;
            }, []);
        const presets = [
            {
                id: "no_shadow",
                name: _t("No Shadow"),
                effect: {},
            },
            {
                id: "blurred_black",
                name: _t("Blurred (Black)"),
                effect: {
                    shadows: [
                        {
                            shadowBlur: "10px",
                        },
                    ],
                },
            },
            {
                id: "blurred_white",
                name: _t("Blurred (White)"),
                previewBackground: "dark",
                effect: {
                    shadows: [
                        {
                            shadowColor: "rgba(255, 255, 255, 0.5)",
                            shadowBlur: "10px",
                        },
                    ],
                },
            },
            {
                id: "outline",
                name: _t("Outline"),
                effect: {
                    outline: "2px",
                    outlineColor: "var(--o-color-1)",
                },
            },
            {
                id: "sharp",
                name: _t("Sharp"),
                effect: {
                    shadows: [
                        {
                            shadowBlur: "1px",
                        },
                    ],
                },
            },
            {
                id: "glow",
                name: _t("Glow"),
                effect: {
                    shadows: [
                        {
                            shadowBlur: "1px",
                            shadowColor: "#FFFFFF",
                            shadowOffsetX: "0px",
                            shadowOffsetY: "0px",
                        },
                        {
                            shadowBlur: "10px",
                            shadowColor: "var(--o-color-1)",
                            shadowOffsetX: "0px",
                            shadowOffsetY: "0px",
                        },
                    ],
                },
            },
            {
                id: "glow_alternative",
                name: _t("Glow Alternative"),
                effect: {
                    shadows: [
                        {
                            shadowBlur: "1px",
                            shadowColor: "#FFFFFF",
                            shadowOffsetX: "0px",
                            shadowOffsetY: "0px",
                        },
                        {
                            shadowBlur: "3px",
                            shadowColor: "var(--o-color-1)",
                            shadowOffsetX: "0px",
                            shadowOffsetY: "0px",
                        },
                        {
                            shadowBlur: "10px",
                            shadowColor: "var(--o-color-1)",
                            shadowOffsetX: "0px",
                            shadowOffsetY: "0px",
                        },
                    ],
                },
            },
            ...customPresets,
            {
                id: "custom",
                name: _t("Custom"),
                effect: {
                    preset: "custom",
                },
            },
        ];
        for (const preset of presets) {
            if (!preset.isCustom && preset.id !== "no_shadow" && preset.id !== "custom") {
                preset.effect.preset = preset.id;
            }
            preset.effectJson = JSON.stringify(preset.effect);
            Object.assign(preset, this.getEffectPreview(preset.effectJson));
        }
        return presets;
    }
    getEffectPreview(effectJson) {
        const el = this.document.createElement("span");
        el.dataset.textEffect = effectJson;
        TextEffectUtil.applyConfiguredEffects(el);
        const effectStyle = el
            .getAttribute("style")
            ?.replaceAll(/var\(--(o-color-\d+)\)/g, "var(--hb-cp-$1)");
        return {
            effectStyle,
        };
    }
    onClickBack() {
        this.state.showPresetDropdown = true;
    }
    async updateTextEffect(mutator) {
        const editingElement = this.env.getEditingElement();
        if (!editingElement) {
            return;
        }
        const textEffect = this.getTextEffect(editingElement);
        const didUpdate = mutator(textEffect);
        if (didUpdate === false) {
            return;
        }
        editingElement.dataset.textEffect = JSON.stringify(textEffect);
        TextEffectUtil.applyConfiguredEffects(editingElement);
        this.domState.shadowIndexes = this.getShadowIndexes(editingElement);
        this.domState.canRemoveShadow = 1 < this.getShadowCount(editingElement);
        this.domState.hasOutline = this.hasOutline(editingElement);
        this.env.editor.shared.history.commit();
        await this.env.triggerDomUpdated?.();
    }
    onClickAddShadow() {
        this.updateTextEffect((textEffect) => TextEffectUtil.addShadow(textEffect));
    }
    onClickRemoveShadow() {
        this.updateTextEffect((textEffect) => TextEffectUtil.removeLastShadow(textEffect));
    }
    applyTextEffect(editingElement, effectJson, previousTextEffect = {}) {
        if (Object.keys(JSON.parse(effectJson)).length) {
            editingElement.dataset.textEffect = effectJson;
        } else {
            delete editingElement.dataset.textEffect;
        }
        TextEffectUtil.applyConfiguredEffects(editingElement, previousTextEffect);
    }
    onPreviewTextEffect(effectJson) {
        const editingElement = this.env.getEditingElement();
        if (!editingElement) {
            return;
        }
        if (this.previewedEditingElement !== editingElement) {
            this.restoreTextEffectPreview();
            this.previewedEditingElement = editingElement;
            this.previewedTextEffect = editingElement.dataset.textEffect || "{}";
        }
        this.previewedEffectJson = effectJson;
        this.applyTextEffect(editingElement, effectJson, JSON.parse(this.previewedTextEffect));
    }
    restoreTextEffectPreview(effectJson = this.previewedEffectJson) {
        if (!this.previewedEditingElement || effectJson !== this.previewedEffectJson) {
            return;
        }
        this.previewedEditingElement.dataset.textEffect = this.previewedTextEffect;
        TextEffectUtil.applyConfiguredEffects(this.previewedEditingElement);
        this.clearTextEffectPreview();
    }
    clearTextEffectPreview() {
        this.previewedEditingElement = undefined;
        this.previewedTextEffect = undefined;
        this.previewedEffectJson = undefined;
    }
    onSelectedTextEffect(effectJson) {
        const editingElement = this.env.getEditingElement();
        if (!editingElement) {
            return;
        }
        const effect = JSON.parse(effectJson);
        const isCustom = effect.preset === "custom";
        const previousTextEffect = JSON.parse(editingElement.dataset.textEffect || "{}");
        this.clearTextEffectPreview();
        if (Object.keys(effect).length) {
            this.applyTextEffect(editingElement, effectJson, previousTextEffect);
        } else {
            const cursors = this.env.editor.shared.selection.preserveSelection();
            unwrapContents(editingElement);
            cursors.restore();
        }
        this.env.editor.shared.history.commit();
        this.env.triggerDomUpdated?.();
        this.state.showPresetDropdown = !isCustom;
        if (!isCustom) {
            this.dropdownControl.close();
        }
    }
}

export class TextEffectSelector extends Component {
    static template = "html_builder.TextEffectSelector";
    static components = { Dropdown, TextEffectOption };
    static props = {
        ...toolbarButtonProps,
        config: {
            type: Object,
            shape: { editor: Object, editorBus: Object },
        },
        getTextEffectOrCreateDefault: Function,
        getState: Function,
        updateState: Function,
    };

    setup() {
        this.props.updateState();
        this.state = this.props.getState();
        this.dropdown = useDropdownState({
            onClose: () => this.onCloseDropdown(),
        });
        useChildSubEnv({
            dependencyManager: new DependencyManager(),
            getEditingElement: () => this.activeElement,
            getEditingElements: () => (this.activeElement ? [this.activeElement] : []),
            weContext: {},
            editor: this.props.config.editor,
            editorBus: this.props.config.editorBus,
            services: this.props.config.editor.services,
        });
    }

    beforeOpenDropdown() {
        const { element, onReset } = this.props.getTextEffectOrCreateDefault();
        if (!element) {
            this.dropdown.close();
            return;
        }
        this.activeElement = element;
        this.onReset = onReset;
        this.applyDefaultTextEffectIfEmpty(element);

        this.props.updateState();
    }

    applyDefaultTextEffectIfEmpty(element) {
        if (Object.keys(JSON.parse(element.dataset.textEffect || "{}")).length) {
            return;
        }
        element.dataset.textEffect = JSON.stringify(DEFAULT_TEXT_EFFECT);
        TextEffectUtil.applyConfiguredEffects(element);
        this.props.config.editor.shared.history.commit();
    }

    onCloseDropdown() {
        if (this.activeElement && this.activeElement.dataset.textEffect) {
            const json = JSON.parse(this.activeElement.dataset.textEffect);
            if (!json.preset && Object.keys(json).length) {
                this.onReset?.(this.activeElement);
            }
        }
        delete this.onReset;
        this.activeElement = undefined;
        if (!this.props.config.editor.isDestroyed) {
            this.props.updateState();
        }
    }
}
