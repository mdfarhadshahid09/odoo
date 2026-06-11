import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { convertCSSColorToRgba, rgbaToHex } from "@web/core/utils/colors";
import { loadImage } from "@html_editor/utils/image_processing";
import { BuilderAction } from "@html_builder/core/builder_action";

/**
 * @typedef { Object } WebsitePageConfigOptionShared
 * @property { WebsitePageConfigOptionPlugin['setDirty'] } setDirty
 * @property { WebsitePageConfigOptionPlugin['setFooterVisible'] } setFooterVisible
 * @property { WebsitePageConfigOptionPlugin['getVisibilityItem'] } getVisibilityItem
 * @property { WebsitePageConfigOptionPlugin['getFooterVisibility'] } getFooterVisibility
 * @property { WebsitePageConfigOptionPlugin['doesPageOptionExist'] } doesPageOptionExist
 */

export class WebsitePageConfigOptionPlugin extends Plugin {
    static id = "websitePageConfigOptionPlugin";
    static dependencies = ["history", "visibility", "builderActions"];
    static shared = [
        "setDirty",
        "setFooterVisible",
        "getVisibilityItem",
        "getFooterVisibility",
        "doesPageOptionExist",
        "getTarget",
    ];
    /** @type {import("plugins").WebsiteResources} */
    resources = {
        builder_actions: {
            SetWebsiteHeaderVisibilityAction,
            SetWebsiteFooterVisibleAction,
            SetPageWebsiteDirtyAction,
            SetWebsiteBreadcrumbVisibilityAction,
        },
        on_target_shown_handlers: this.onTargetVisibilityToggle.bind(this, true),
        on_target_hidden_handlers: this.onTargetVisibilityToggle.bind(this, false),
        on_ready_to_save_document_handlers: this.onSave.bind(this),
    };

    /**
     * Returns the HTML element corresponding to the given type.
     *
     * @param {'header' | 'breadcrumb'} type The element type to retrieve.
     * @returns {HTMLElement | null} The matching element or null if not found.
     */
    getTarget(type) {
        if (type === "header") {
            return this.document.querySelector("#wrapwrap > header");
        } else if (type === "breadcrumb") {
            return this.document.querySelector("#wrapwrap div.o_page_breadcrumb");
        }
        return null;
    }

    /**
     * Get the current visibility state of the target element.
     *
     * @param {'header' | 'breadcrumb'} type The target element type.
     * @returns {'regular' | 'overTheContent' | 'hidden'} The visibility state.
     */
    getVisibilityItem(type) {
        const el = this.getTarget(type);
        const isHidden = el.classList.contains("o_snippet_invisible");
        let isOverlay = null;
        if (type === "header") {
            isOverlay = this.document
                .getElementById("wrapwrap")
                .classList.contains("o_header_overlay");
        } else if (type === "breadcrumb") {
            isOverlay = this.document
                .querySelector("main")
                .classList.contains("o_breadcrumb_overlay");
        }
        return isOverlay ? "overTheContent" : isHidden ? "hidden" : "regular";
    }

    getFooterVisibility() {
        return this.document
            .querySelector("#wrapwrap > footer")
            .classList.contains("o_snippet_invisible");
    }

    /**
     * Get the color value (class or inline style) of the target element.
     *
     * @param {'header' | 'breadcrumb'} type The target element type.
     * @param {String} attribute CSS property to check.
     * @param {String | String[]} classPrefix Class prefix(es) to match (e.g.
     * "bg-" | "text-" | "o_cc")
     * @returns {String | null} Matching class name | hex color | null.
     */
    getColorValue(type, attribute, classPrefix) {
        const el = this.getTarget(type);
        const classPrefixes = Array.isArray(classPrefix) ? classPrefix : [classPrefix];
        const rawInlineValue = el.style.getPropertyValue(attribute).trim();
        const inlineValue = rawInlineValue ? rgbaToHex(rawInlineValue) : null;
        const colorCombinationClass = [...el.classList].find((cls) => /^o_cc\d+$/.test(cls));
        if (classPrefixes.includes("o_cc")) {
            const pageOptionName = type === "header" ? "header_color" : "breadcrumb_color";
            const pageOptionInput = this.document.querySelector(
                `input.o_page_option_data[name='${pageOptionName}']`
            );
            const savedColorCombination = pageOptionInput?.value?.match(/\bo_cc[1-5]\b/)?.[0];
            const effectiveColorCombination = colorCombinationClass || savedColorCombination;
            if (effectiveColorCombination?.match(/^o_cc\d+$/)) {
                // Keep the color combination and optionally store the custom
                // override color with it.
                return inlineValue && inlineValue !== "#"
                    ? `${effectiveColorCombination}|${inlineValue}`
                    : effectiveColorCombination;
            }
        }
        const matchingClass =
            (classPrefixes.includes("o_cc") && colorCombinationClass) ||
            [...el.classList].find((cls) =>
                classPrefixes.some((prefix) => prefix && cls.startsWith(prefix))
            );
        return matchingClass || inlineValue;
    }

    setDirty(isPreviewing) {
        if (isPreviewing) {
            return;
        }
        this.isDirty = true;
    }

    onSave() {
        if (!this.isDirty) {
            return;
        }

        const pageOptions = {
            footer_visible: () => !this.getFooterVisibility(),
        };

        const headerEl = this.document.querySelector("#wrapwrap > header");
        if (headerEl) {
            const headerItem = this.getVisibilityItem("header");
            Object.assign(pageOptions, {
                header_overlay: () => headerItem === "overTheContent",
                header_color: () =>
                    headerItem === "overTheContent"
                        ? this.getColorValue("header", "background-color", ["o_cc", "bg-"])
                        : null,
                header_text_color: () =>
                    headerItem === "overTheContent"
                        ? this.getColorValue("header", "color", "text-")
                        : null,
                header_visible: () => headerItem !== "hidden",
            });
        }

        const breadcrumbEl = this.document.querySelector("#wrapwrap div.o_page_breadcrumb");
        if (breadcrumbEl) {
            const breadcrumbItem = this.getVisibilityItem("breadcrumb");
            Object.assign(pageOptions, {
                breadcrumb_overlay: () => breadcrumbItem === "overTheContent",
                breadcrumb_color: () => this.getColorValue("breadcrumb", "background-color", "bg-"),
                breadcrumb_text_color: () => this.getColorValue("breadcrumb", "color", "text-"),
                breadcrumb_visible: () => breadcrumbItem !== "hidden",
            });
        }

        const args = {};
        for (const [pageOptionName, valueGetter] of Object.entries(pageOptions)) {
            if (this.doesPageOptionExist(pageOptionName)) {
                args[pageOptionName] = valueGetter();
            }
        }

        const mainObject = this.services.website.currentWebsite.metadata.mainObject;
        return Promise.all([this.services.orm.write(mainObject.model, [mainObject.id], args)]);
    }

    doesPageOptionExist(pageOptionName) {
        return this.document.querySelector(
            `[data-main-object]:has(input.o_page_option_data[name='${pageOptionName}'])`
        );
    }

    setFooterVisible(show) {
        const footerEl = this.document.querySelector("#wrapwrap > footer");
        footerEl.classList.toggle("d-none", !show);
        footerEl.classList.toggle("o_snippet_invisible", !show);
        this.dependencies.visibility.onOptionVisibilityUpdate(footerEl, show);
    }

    onTargetVisibilityToggle(show, target) {
        if (show && target.matches("#wrapwrap > header")) {
            this.dependencies.builderActions.applyAction("setWebsiteHeaderVisibility", {
                editingElement: target,
                value: "regular",
                isPreviewing: false,
            });
        }
        if (show && target.matches(".o_page_breadcrumb")) {
            this.dependencies.builderActions.applyAction("setWebsiteBreadcrumbVisibility", {
                editingElement: target,
                value: "regular",
                isPreviewing: false,
            });
        }
        if (show && target.matches("#wrapwrap > footer")) {
            this.dependencies.builderActions.applyAction("setWebsiteFooterVisible", {
                editingElement: target,
                isPreviewing: false,
            });
        }
    }
}
export class BaseWebsitePageConfigAction extends BuilderAction {
    static id = "baseWebsitePageConfig";
    static dependencies = ["websitePageConfigOptionPlugin", "domObserver", "visibility"];
    setup() {
        this.websitePageConfig = this.dependencies.websitePageConfigOptionPlugin;
        this.visibility = this.dependencies.visibility;
        this.domObserver = this.dependencies.domObserver;
        this.headerVisibilityHandlers = this.getVisibilityHandlers("header");
        this.breadcrumbVisibilityHandlers = this.getVisibilityHandlers("breadcrumb");
    }

    getVisibilityHandlers(type) {
        return {
            overTheContent: (colorPreset) => {
                this.setOverlay(type, true);
                this.setVisible(type, false);
                this.setColorCombination(type, colorPreset);
            },
            regular: () => {
                this.setOverlay(type, false);
                this.setVisible(type, false);
                this.resetColor(type);
                this.resetTextColor(type);
            },
            hidden: () => {
                this.setOverlay(type, false);
                this.setVisible(type, true);
                this.resetColor(type);
                this.resetTextColor(type);
            },
        };
    }

    /**
     * Apply or remove "Over the Content" mode for the target element.
     *
     * @param {'header' | 'breadcrumb'} type The element type to update.
     * @param {boolean} shouldApply true to enable, false to disable.
     */
    setOverlay(type, shouldApply) {
        const selector = type === "header" ? "#wrapwrap" : type === "breadcrumb" ? "main" : null;
        const el = this.document.querySelector(selector);
        el.classList.toggle(`o_${type}_overlay`, shouldApply);
    }

    /**
     * Toggle the visibility of a target element and update the plugin's
     * visibility state.
     *
     * @param {'header' | 'breadcrumb'} type The element type to toggle.
     * @param {boolean} shouldHide true to hide, false to show.
     */
    setVisible(type, shouldHide) {
        const el = this.websitePageConfig.getTarget(type);
        el.classList.toggle("d-none", shouldHide);
        el.classList.toggle("o_snippet_invisible", shouldHide);
        this.visibility.onOptionVisibilityUpdate(el, !shouldHide);
    }

    /**
     * Find the theme preset that best matches the first section background
     * behind the header. If the section has a background image, its header
     * overlap area is averaged as a single color. Otherwise, the section color
     * preset is used, with white as final fallback.
     *
     * @returns {Promise<string|null>} The closest color preset class.
     */
    async getBestContrastPreset() {
        const wrapEl = this.document.getElementById("wrap");
        const firstSnippetEl = wrapEl.querySelector("> section[data-snippet]");
        if (!firstSnippetEl) {
            return null;
        }

        const sectionRect = firstSnippetEl.getBoundingClientRect();
        const headerRect = this.websitePageConfig.getTarget("header")?.getBoundingClientRect();
        const sampleHeight = Math.min(sectionRect.height, headerRect.height);
        const getImageUrl = (backgroundImage = "") => {
            const match = backgroundImage.match(/url\((?:"([^"]+)"|'([^']+)'|([^)]*))\)/);
            return match && (match[1] || match[2] || match[3]?.trim());
        };
        const parseLength = (value, reference) => {
            if (!value || value === "auto") {
                return null;
            }
            if (value.endsWith("%")) {
                return (parseFloat(value) / 100) * reference;
            }
            return parseFloat(value);
        };
        const parsePosition = (value, reference, renderedSize, start, center, end) => {
            if (value === start) {
                return 0;
            }
            if (value === center) {
                return (reference - renderedSize) / 2;
            }
            if (value === end) {
                return reference - renderedSize;
            }
            if (value?.endsWith("%")) {
                return ((reference - renderedSize) * parseFloat(value)) / 100;
            }
            return parseFloat(value) || 0;
        };
        const getBackgroundImageColor = async () => {
            const style = getComputedStyle(firstSnippetEl);
            const src = getImageUrl(style.backgroundImage);
            if (!src) {
                return null;
            }
            const image = await loadImage(src).catch(() => null);
            if (!image?.naturalWidth || !image?.naturalHeight) {
                return null;
            }
            const [sizeX, sizeY] = style.backgroundSize.split(",")[0].trim().split(" ");
            let renderedWidth;
            let renderedHeight;
            if (sizeX === "cover" || sizeX === "contain") {
                const ratio =
                    sizeX === "cover"
                        ? Math.max(
                              sectionRect.width / image.naturalWidth,
                              sectionRect.height / image.naturalHeight
                          )
                        : Math.min(
                              sectionRect.width / image.naturalWidth,
                              sectionRect.height / image.naturalHeight
                          );
                renderedWidth = image.naturalWidth * ratio;
                renderedHeight = image.naturalHeight * ratio;
            } else {
                renderedWidth = parseLength(sizeX, sectionRect.width);
                renderedHeight = parseLength(sizeY, sectionRect.height);
                if (!renderedWidth && !renderedHeight) {
                    renderedWidth = image.naturalWidth;
                    renderedHeight = image.naturalHeight;
                } else if (!renderedWidth) {
                    renderedWidth = (renderedHeight * image.naturalWidth) / image.naturalHeight;
                } else if (!renderedHeight) {
                    renderedHeight = (renderedWidth * image.naturalHeight) / image.naturalWidth;
                }
            }
            const [positionX = "50%", positionY = "50%"] = style.backgroundPosition
                .split(",")[0]
                .trim()
                .split(" ");
            const offsetX = parsePosition(
                positionX,
                sectionRect.width,
                renderedWidth,
                "left",
                "center",
                "right"
            );
            const offsetY = parsePosition(
                positionY,
                sectionRect.height,
                renderedHeight,
                "top",
                "center",
                "bottom"
            );
            const imageLeft = Math.max(0, -offsetX);
            const imageTop = Math.max(0, -offsetY);
            const imageRight = Math.min(renderedWidth, sectionRect.width - offsetX);
            const imageBottom = Math.min(renderedHeight, sampleHeight - offsetY);
            if (imageLeft >= imageRight || imageTop >= imageBottom) {
                return null;
            }
            const sourceX = (imageLeft / renderedWidth) * image.naturalWidth;
            const sourceY = (imageTop / renderedHeight) * image.naturalHeight;
            const sourceWidth = ((imageRight - imageLeft) / renderedWidth) * image.naturalWidth;
            const sourceHeight = ((imageBottom - imageTop) / renderedHeight) * image.naturalHeight;
            const canvas = this.document.createElement("canvas");
            canvas.width = 1;
            canvas.height = 1;
            const context = canvas.getContext("2d", { willReadFrequently: true });
            try {
                context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, 1, 1);
                const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
                if (!alpha) {
                    return null;
                }
                const opacity = alpha / 255;
                return {
                    red: Math.round(red * opacity + 255 * (1 - opacity)),
                    green: Math.round(green * opacity + 255 * (1 - opacity)),
                    blue: Math.round(blue * opacity + 255 * (1 - opacity)),
                };
            } catch {
                return null;
            }
        };

        let backgroundColor = await getBackgroundImageColor();
        if (!backgroundColor) {
            const sectionPreset = this.getPresetFromClassName(firstSnippetEl.className);
            backgroundColor = this.getPresetBackgroundColor(
                this.getPresetNumber(sectionPreset)
            ) || {
                red: 255,
                green: 255,
                blue: 255,
            };
        }

        let bestPreset = null;
        let smallestDistance = Infinity;
        for (const preset of [1, 2, 3, 4, 5]) {
            const presetColor = this.getPresetBackgroundColor(preset);
            if (!presetColor) {
                continue;
            }
            const colorDistance =
                (presetColor.red - backgroundColor.red) ** 2 +
                (presetColor.green - backgroundColor.green) ** 2 +
                (presetColor.blue - backgroundColor.blue) ** 2;
            if (colorDistance < smallestDistance) {
                smallestDistance = colorDistance;
                bestPreset = `o_cc${preset}`;
            }
        }
        return bestPreset;
    }

    /**
     * @param { String } className
     */
    getPresetFromClassName(className = "") {
        if (typeof className !== "string") {
            return null;
        }
        const match = className.match(/\bo_cc([1-5])\b/);
        return match ? `o_cc${match[1]}` : null;
    }

    /**
     * @param { String } presetClass
     */
    getPresetNumber(presetClass = "") {
        if (typeof presetClass !== "string") {
            return null;
        }
        const match = presetClass.match(/^o_cc([1-5])$/);
        return match ? parseInt(match[1], 10) : null;
    }

    /**
     * @param { String } cssColor
     */
    getRgbColor(cssColor = "", { blendOnWhite = false } = {}) {
        const rgba = convertCSSColorToRgba(cssColor);
        if (!rgba || rgba.opacity <= 0) {
            return null;
        }
        if (!blendOnWhite || rgba.opacity >= 100) {
            return { red: rgba.red, green: rgba.green, blue: rgba.blue };
        }
        const alpha = rgba.opacity / 100;
        return {
            red: Math.round(rgba.red * alpha + 255 * (1 - alpha)),
            green: Math.round(rgba.green * alpha + 255 * (1 - alpha)),
            blue: Math.round(rgba.blue * alpha + 255 * (1 - alpha)),
        };
    }

    /**
     * @param { Number } presetNumber
     */
    getPresetBackgroundColor(presetNumber) {
        if (!presetNumber) {
            return null;
        }
        const style = getComputedStyle(this.document.documentElement);
        let value = style.getPropertyValue(`--o-cc${presetNumber}-bg`).trim();
        const seen = new Set();
        while (value.startsWith("var(")) {
            const varName = value.match(/var\((--[^),\s]+)/)?.[1];
            if (!varName || seen.has(varName)) {
                break;
            }
            seen.add(varName);
            value = style.getPropertyValue(varName).trim();
        }
        return this.getRgbColor(value);
    }

    /**
     * Set the color combination class and set the background of the element
     * to transfarent on the given target element.
     *
     * @param {'header' | 'breadcrumb'} type The element type to reset.
     * @param { String } colorPreset The color preset to apply.
     */
    setColorCombination(type, colorPreset) {
        if (!colorPreset) {
            return;
        }
        const el = this.websitePageConfig.getTarget(type);
        const classes = [...el.classList].filter(
            (cls) =>
                cls.startsWith("bg-") ||
                cls === "o_colored_level" ||
                cls === "o_cc" ||
                /^o_cc\d+$/.test(cls)
        );
        if (classes.length) {
            el.classList.remove(...classes);
        }
        el.classList.add("o_colored_level", "o_cc", colorPreset);
        el.style.setProperty("background-color", "rgba(0, 0, 0, 0)");
    }

    /**
     * Remove any background color class or inline style from the given
     * target element.
     *
     * @param {'header' | 'breadcrumb'} type The element type to reset.
     */
    resetColor(type) {
        const el = this.websitePageConfig.getTarget(type);
        el.style.removeProperty("background-color");
        const classes = [...el.classList].filter(
            (cls) =>
                cls.startsWith("bg-o-color-") ||
                cls === "o_colored_level" ||
                cls === "o_cc" ||
                /^o_cc\d+$/.test(cls)
        );
        if (classes.length) {
            el.classList.remove(...classes);
        }
    }

    /**
     * Remove any text color class or inline style from the given
     * target element.
     *
     * @param {'header' | 'breadcrumb'} type The element type to reset.
     */
    resetTextColor(type) {
        const el = this.websitePageConfig.getTarget(type);
        el.style.removeProperty("color");
        const classes = [...el.classList].filter((cls) => cls.startsWith("text-o-color-"));
        if (classes.length) {
            el.classList.remove(...classes);
        }
    }
}
export class SetWebsiteHeaderVisibilityAction extends BaseWebsitePageConfigAction {
    static id = "setWebsiteHeaderVisibility";
    async apply({ editingElement, value: headerPositionValue, isPreviewing }) {
        const lastValue = this.websitePageConfig.getVisibilityItem("header");
        const headerEl = this.websitePageConfig.getTarget("header");
        const colorPreset =
            headerPositionValue === "overTheContent" ? await this.getBestContrastPreset() : null;
        const lastColorPreset =
            lastValue === "overTheContent" ? this.getPresetFromClassName(headerEl.className) : null;
        this.domObserver.applyCustomMutation({
            apply: () => this.headerVisibilityHandlers[headerPositionValue](colorPreset),
            revert: () => this.headerVisibilityHandlers[lastValue](lastColorPreset),
        });

        this.websitePageConfig.setDirty(isPreviewing);
    }
    isApplied({ editingElement, value }) {
        return this.websitePageConfig.getVisibilityItem("header") === value;
    }
}
export class SetWebsiteBreadcrumbVisibilityAction extends BaseWebsitePageConfigAction {
    static id = "setWebsiteBreadcrumbVisibility";
    isApplied({ value }) {
        return this.websitePageConfig.getVisibilityItem("breadcrumb") === value;
    }
    apply({ value, isPreviewing }) {
        const lastValue = this.websitePageConfig.getVisibilityItem("breadcrumb");
        this.domObserver.applyCustomMutation({
            apply: () => this.breadcrumbVisibilityHandlers[value](),
            revert: () => this.breadcrumbVisibilityHandlers[lastValue](),
        });
        this.websitePageConfig.setDirty(isPreviewing);
    }
}
export class SetWebsiteFooterVisibleAction extends BaseWebsitePageConfigAction {
    static id = "setWebsiteFooterVisible";
    isApplied({ editingElement }) {
        return !this.websitePageConfig.getFooterVisibility();
    }
    apply({ editingElement, isPreviewing }) {
        this.websitePageConfig.setFooterVisible(true);
        this.websitePageConfig.setDirty(isPreviewing);
    }
    clean({ editingElement, isPreviewing }) {
        this.websitePageConfig.setFooterVisible(false);
        this.websitePageConfig.setDirty(isPreviewing);
    }
}

export class SetPageWebsiteDirtyAction extends BaseWebsitePageConfigAction {
    static id = "setPageWebsiteDirty";
    apply({ editingElement, isPreviewing }) {
        this.websitePageConfig.setDirty(isPreviewing);
    }
}

registry
    .category("website-plugins")
    .add(WebsitePageConfigOptionPlugin.id, WebsitePageConfigOptionPlugin);
