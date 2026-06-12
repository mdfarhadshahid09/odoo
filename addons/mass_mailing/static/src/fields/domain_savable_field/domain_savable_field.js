import { domainField, DomainField } from "@web/views/fields/domain/domain_field";
import { proxy } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { useRecordObserver } from "@web/model/relational_model/utils";
import { FormViewDialog } from "@web/views/view_dialogs/form_view_dialog";
import { registry } from "@web/core/registry";

/**
 * Domain field that provides a save button which allows
 * to save a crafted domain by the user as a dynamic list
 * (mailing.filter).
 *
 * The model_id field name must be passed in the options.
 * That field defines how the model_id is stored in
 * the record.
 */
export class DomainSavableField extends DomainField {
    static template = "mass_mailing.DomainSavableField";
    static props = {
        ...DomainField.props,
        savingDisabled: { type: Boolean, optional: true },
        model_id: { type: String, optional: false },
    };

    setup() {
        super.setup();
        this.actionService = useService("action");
        this.dialogService = useService("dialog");
        this.state = proxy({
            ...super.state,
            showSaveButton: !this.props.savingDisabled && this.getDomain() !== "[]",
        });
        useRecordObserver(async () => {
            this.state.showSaveButton = this.getDomain() !== "[]";
        });
        this.saveBtnLabel = _t("Save as a Dynamic List");
    }

    /**
     * Return the context of the action that will save the domain.
     */
    getActionContext() {
        return {
            ...this.props.context,
            form_view_ref: "mass_mailing.mailing_filter_view_form_simplified_edit",
            default_mailing_model_id: this.props.record.data[this.props.model_id]?.id,
            default_mailing_domain: this.getDomain(),
        };
    }

    async openSaveDynamicListDialog() {
        const record = this.props.record;
        if (!record.resId || record.isDirty) {
            await record.save();
        }
        this.dialogService.add(FormViewDialog, {
            title: "Save As a Dynamic List",
            resModel: "mailing.filter",
            context: this.getActionContext(),
            onRecordSaved: (record) => {
                this.props.record.update({ mailing_filter_ids: [[4, record.resId]] });
            },
        });
    }
}

export const domainSavableField = {
    ...domainField,
    component: DomainSavableField,
    supportedOptions: [
        ...domainField.supportedOptions,
        {
            label: _t("Do not show the `Save as a Dynamic List` button"),
            name: "saving_disabled",
            type: "boolean",
        },
        {
            label: _t("Model id"),
            name: "model_id",
            type: "field",
            availableTypes: ["many2one"],
        },
    ],
    extractProps: (fieldInfo, dynamicInfo) => ({
        ...domainField.extractProps(fieldInfo, dynamicInfo),
        savingEnabled: fieldInfo.options.saving_disabled || false,
        model_id: fieldInfo.options.model_id,
    }),
};

registry.category("fields").add("domain_savable", domainSavableField);
