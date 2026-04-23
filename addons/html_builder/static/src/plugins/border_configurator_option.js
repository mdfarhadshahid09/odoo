import { BaseOptionComponent } from "@html_builder/core/base_option_component";
import { useDomState } from "@html_builder/core/utils";
import { onMounted } from "@odoo/owl";
import { useDropdownState } from "@web/core/dropdown/dropdown_hooks";
import { useRef } from "@web/owl2/utils";
import { getHtmlStyle } from "@html_editor/utils/formatting";
import { convertValueToUnit } from "@html_builder/utils/utils_css";

const ROUND_CORNER_LABELS = [
    { variable: "border-radius-sm", label: "Small" },
    { variable: "border-radius", label: "Normal" },
    { variable: "border-radius-lg", label: "Large" },
];

export class BorderConfigurator extends BaseOptionComponent {
    static template = "html_builder.BorderConfiguratorOption";
    static dependencies = ["builderActions", "customizeWebsite"];
    static props = {
        label: { type: String },
        direction: { type: String, optional: true },
        withRoundCorner: { type: Boolean, optional: true },
        withBSClass: { type: Boolean, optional: true },
        action: { type: String, optional: true },
        level: { type: Number, optional: true },
    };
    static defaultProps = {
        withRoundCorner: true,
        withBSClass: true, // TODO remove, and actually configure propertly in caller
        action: "styleAction",
    };

    setup() {
        super.setup();
        this.state = useDomState((editingElement) => ({
            hasBorder: this.hasBorder(editingElement),
        }));
        this.state = useDomState(() => {
            const suggestions = [];
            for (const suggestion of ROUND_CORNER_LABELS) {
                const variable = this.dependencies.customizeWebsite.getWebsiteVariableValue(
                    suggestion.variable
                );
                const valueInPx = convertValueToUnit(variable, "px", getHtmlStyle(document)) || "0";
                suggestions.push({ ...suggestion, value: valueInPx });
            }
            return { roundCornersSuggestions: suggestions };
        });
        this.dropdownState = useDropdownState();
        this.inputRef = useRef("inputRef");

        onMounted(() => {
            this.inputRef.el?.addEventListener("click", () => {
                if (!this.dropdownState.isOpen) {
                    this.dropdownState.open();
                }
            });
        });
    }
    getStyleActionParam(param) {
        const property = `border-${this.props.direction ? this.props.direction + "-" : ""}${param}`;
        if (this.props.withBSClass && (param === "width" || param === "radius")) {
            // grep: --box-border-width, --box-border-radius
            return `--box-${property}`;
        }
        return property;
    }
    hasBorder(editingElement) {
        const { getAction } = this.dependencies.builderActions;
        const styleActionValue = getAction("styleAction").getValue({
            editingElement,
            params: {
                mainParam: this.getStyleActionParam("width"),
            },
        });
        const values = (styleActionValue || "0").match(/\d+/g);
        return values.some((value) => parseInt(value) > 0);
    }
}
