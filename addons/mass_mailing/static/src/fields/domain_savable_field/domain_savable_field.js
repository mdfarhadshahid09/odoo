import { domainField, DomainField } from "@web/views/fields/domain/domain_field";
import { proxy } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { useRecordObserver } from "@web/model/relational_model/utils";

/**
 * Domain field that provides a save button which allows
 * to save a crafted domain by the user as a dynamic list
 * (mailing.filter).
 *
 * This is an abstract widget and should be overridden to be used.
 */
export class DomainSavableField extends DomainField {
    static template = "mass_mailing.DomainSavableField";
    static props = {
        ...DomainField.props,
        savingEnabled: { type: Boolean, optional: true },
    };

    setup() {
        super.setup();
        this.actionService = useService("action");
        this.state = proxy({
            ...super.state,
            showSaveButton: this.props.savingEnabled && this.getDomain() !== "[]",
        });
        useRecordObserver(async () => {
            this.state.showSaveButton = this.getDomain() !== "[]";
        });
        this.saveBtnLabel = _t("Save as a Dynamic List");
    }

    /**
     * Return the context of the action that
     * will save the domain.
     */
    getActionContext() {
        // To be overridden
    }

    async onSaveDynamicListButtonClick() {
        const record = this.props.record;
        if (!record.resId || record.isDirty) {
            await record.save();
        }
        this.actionService.doAction({
            name: "Save As a Dynamic List",
            type: "ir.actions.act_window",
            res_model: "mailing.filter",
            views: [[false, "form"]],
            target: "new",
            context: this.getActionContext(),
        });
    }
}

export const domainSavableField = {
    ...domainField,
    component: DomainSavableField,
    supportedOptions: [
        ...domainField.supportedOptions,
        {
            label: _t("Display the `Save as a Dynamic List` button"),
            name: "saving_enabled",
            type: "boolean",
        },
    ],
    extractProps: (fieldInfo, dynamicInfo) => ({
        ...domainField.extractProps(fieldInfo, dynamicInfo),
        savingEnabled: fieldInfo.options.saving_enabled || true,
    }),
};
