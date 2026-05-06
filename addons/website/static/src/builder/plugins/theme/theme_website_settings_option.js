import { BaseOptionComponent } from "@html_builder/core/base_option_component";
import { useDomState } from "@html_builder/core/utils";
import { ImageSize } from "@html_builder/plugins/image/image_size";

export const BORDER_RADIUS_MULTIPLIERS = {
    "border-radius": 1,
    "border-radius-sm": 0.8,
    "border-radius-lg": 1.12,
};

const EPSILON = 0.0001;

export class ThemeWebsiteSettingsOption extends BaseOptionComponent {
    static template = "website.ThemeWebsiteSettingsOption";
    static components = { ImageSize };
    static dependencies = ["customizeWebsite"];

    setup() {
        super.setup();
        this.isBorderRadiusCustomized = useIsBorderRadiusCustomized(
            this.dependencies.customizeWebsite
        );
        this.state = useDomState(() => ({
            isCustomized: {
                "border-radius-sm": this.isBorderRadiusCustomized("border-radius-sm"),
                "border-radius-lg": this.isBorderRadiusCustomized("border-radius-lg"),
            },
        }));
    }
}

export function useIsBorderRadiusCustomized(customizeWebsite) {
    return function isBorderRadiusCustomized(variable) {
        const value =
            parseFloat(customizeWebsite.getWebsiteVariableValue(variable)) /
            BORDER_RADIUS_MULTIPLIERS[variable];
        const reference = parseFloat(customizeWebsite.getWebsiteVariableValue("border-radius"));
        return Math.abs(value - reference) >= EPSILON;
    };
}
