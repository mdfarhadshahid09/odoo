import { registry } from "@web/core/registry";
import {
    Many2ManyTagsRecipientCountField,
    many2ManyTagsRecipientCountField,
} from "../many2many_tags_recipient_count_field/many2many_tags_recipient_count_field";

export class MassMailingMany2ManyTagsField extends Many2ManyTagsRecipientCountField {
    getTargetModel() {
        return this.props.record.data.mailing_model_name;
    }

    getDomainForTarget() {
        return this.props.record.data.mailing_domain || "[]";
    }
}

export const massMailingMany2ManyTagsField = {
    ...many2ManyTagsRecipientCountField,
    component: MassMailingMany2ManyTagsField,
};

registry.category("fields").add("mass_mailing_many2many_tags", massMailingMany2ManyTagsField);
