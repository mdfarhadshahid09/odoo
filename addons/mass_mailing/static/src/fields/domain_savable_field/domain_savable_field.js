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
 *
 * NOTE: the used record must have a field `mailing_filter_ids`
 * (e.g. `mailing.mailing` or `marketing.campaign`),
 * as the newly created domain will be set to that field.
 */
export class DomainSavableField extends DomainField {
    static template = "mass_mailing.DomainSavableField";
    static props = {
        ...DomainField.props,
        model_id: { type: String, optional: false },
    };

    setup() {
        super.setup();
        this.actionService = useService("action");
        this.dialogService = useService("dialog");
        this.state = proxy({
            ...super.state,
            showSaveButton: this.getDomain() !== "[]",
        });
        useRecordObserver(async () => {
            this.state.showSaveButton = this.getDomain() !== "[]";
        });
        this.saveBtnLabel = _t("Save as a Dynamic List");
    }

    /**
     * Return the context of the action that will save the domain.
     */
    _getActionContext() {
        return {
            ...this.props.context,
            form_view_ref: "mass_mailing.mailing_filter_view_form_simplified_edit",
            default_mailing_model_id: this.props.record.data[this.props.model_id]?.id,
            default_mailing_domain: this.getDomain(),
        };
    }

    /**
     * Open a simplified form view to save the crafted domain
     * as a new dynamic list (mailing.filter), and set that list
     * as a recipient (in mailing_filter_ids) in the given record.
     */
    async openSaveDynamicListDialog() {
        const record = this.props.record;
        if (!record.resId || record.isDirty) {
            await record.save();
        }
        this.dialogService.add(FormViewDialog, {
            title: "Save As a Dynamic List",
            resModel: "mailing.filter",
            context: this._getActionContext(),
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
            label: _t("Model id"),
            name: "model_id",
            type: "field",
            availableTypes: ["many2one"],
        },
    ],
    extractProps: (fieldInfo, dynamicInfo) => ({
        ...domainField.extractProps(fieldInfo, dynamicInfo),
        model_id: fieldInfo.options.model_id,
    }),
};

registry.category("fields").add("domain_savable", domainSavableField);
