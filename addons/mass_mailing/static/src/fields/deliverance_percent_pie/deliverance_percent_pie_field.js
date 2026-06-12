import { registry } from "@web/core/registry";
import { percentPieField, PercentPieField } from "@web/views/fields/percent_pie/percent_pie_field";

export class DeliverancePercentPieField extends PercentPieField {
    static template = "mass_mailing.DeliverancePercentPieField";
}

registry.category("fields").add("deliverance_percentpie", {
    ...percentPieField,
    component: DeliverancePercentPieField,
});
