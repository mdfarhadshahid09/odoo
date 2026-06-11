import { BaseOptionComponent } from "@html_builder/core/base_option_component";
import { useDomState } from "@html_builder/core/utils";

// comment from LOCO: find an alternative to passing props to the hook
export function useBorderConfiguratorOption(props, dependencies) {
    const state = useDomState((editingElement) => ({
        hasBorder: hasBorder(editingElement),
    }));

    function getStyleActionParam(param) {
        const property = `border-${props.direction ? props.direction + "-" : ""}${param}`;
        if (props.withBSClass && (param === "width" || param === "radius")) {
            // grep: --box-border-width, --box-border-radius
            return `--box-${property}`;
        }
        return property;
    }

    function hasBorder(editingElement) {
        const { getAction } = dependencies.builderActions;
        const styleActionValue = getAction("styleAction").getValue({
            editingElement,
            params: {
                mainParam: getStyleActionParam("width"),
            },
        });
        const values = (styleActionValue || "0").match(/\d+/g);
        return values.some((value) => parseInt(value) > 0);
    }

    return { state, getStyleActionParam, hasBorder };
}
export class BorderConfigurator extends BaseOptionComponent {
    static template = "html_builder.BorderConfiguratorOption";
    static dependencies = ["builderActions"];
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
    }
}
