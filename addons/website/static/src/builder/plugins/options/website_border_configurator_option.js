import { BaseOptionComponent } from "@html_builder/core/base_option_component";
import { useDomState } from "@html_builder/core/utils";
import { onMounted } from "@odoo/owl";
import { useDropdownState } from "@web/core/dropdown/dropdown_hooks";
import { useRef } from "@web/owl2/utils";
import { getHtmlStyle } from "@html_editor/utils/formatting";
import { convertValueToUnit } from "@html_builder/utils/utils_css";
import { useBorderConfiguratorOption } from "@html_builder/plugins/border_configurator_option";
import { registry } from "@web/core/registry";

const ROUND_CORNER_LABELS = [
    { variable: "border-radius-sm", label: "Small" },
    { variable: "border-radius", label: "Normal" },
    { variable: "border-radius-lg", label: "Large" },
];

export class WebsiteBorderConfigurator extends BaseOptionComponent {
    static id = "website_border_configurator";
    static template = "website.WebsiteBorderConfiguratorOption";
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
        const { state, getStyleActionParam, hasBorder } = useBorderConfiguratorOption(
            this.props,
            this.dependencies
        );
        this.state = state;
        this.getStyleActionParam = getStyleActionParam;
        this.hasBorder = hasBorder;
        this.roundCorners = useDomState(() => {
            const suggestions = [];
            for (const suggestion of ROUND_CORNER_LABELS) {
                const variable = this.dependencies.customizeWebsite.getWebsiteVariableValue(
                    suggestion.variable
                );
                const valueInPx = convertValueToUnit(variable, "px", getHtmlStyle(document)) || "0";
                suggestions.push({ ...suggestion, value: valueInPx });
            }
            return { suggestions };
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
}
registry.category("website-options").add(WebsiteBorderConfigurator.id, WebsiteBorderConfigurator);
