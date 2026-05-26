import { registry } from "@web/core/registry";
import { DomainField, domainField } from "@web/views/fields/domain/domain_field";
import { MassMailingDomainSelector } from "./mass_mailing_domain_selector";

/**
 * Domain field that doesn't use "active/archived" toggle,
 * instead option for an "Use Blacklisted Records" toggle located outside this widget.
 */
export class MassMailingDomainField extends DomainField {
    static props = {
        ...DomainField.props,
    };
    static components = {
        DomainSelector: MassMailingDomainSelector,
    };
}

export const massMailingDomainField = {
    ...domainField,
    component: MassMailingDomainField,
};

registry.category("fields").add("mass_mailing_domain", massMailingDomainField);
