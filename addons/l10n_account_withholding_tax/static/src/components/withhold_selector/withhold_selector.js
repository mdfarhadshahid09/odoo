import { registry } from "@web/core/registry";
import { radioField, RadioField } from "@web/views/fields/radio/radio_field";
import { deepCopy } from "@web/core/utils/objects";

export class WithholdSelector extends RadioField {
    static template = "l10n_account_withholding_tax.WithholdSelector";
    
    get items() {
        const original_items = super.items;
        if (this.type !== "selection") {
            return original_items;
        }

        let items = deepCopy(original_items);
        // Hide "withhold" for advance payments.
        // Show it if the current record already has that value (created from bill).
        if (this.value !== "withhold") {
            items = items.filter(
                (item) => item[0] !== "withhold"
            );
        }
        return items;
    }
}

export const withholdSelector = {
    ...radioField,
    additionalClasses: ["o_field_radio"],
    component: WithholdSelector,
    extractProps() {
        return radioField.extractProps(...arguments);
    },
};

registry.category("fields").add("withhold_selector", withholdSelector);
