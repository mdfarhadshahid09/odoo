import { onWillStart } from "@odoo/owl";
import { Domain, InvalidDomainError } from "@web/core/domain";
import { EvaluationError } from "@web/core/py_js/py_builtin";
import { useService } from "@web/core/utils/hooks";
import { useRecordObserver } from "@web/model/relational_model/utils";
import { useState } from "@web/owl2/utils";
import {
    many2ManyTagsField,
    Many2ManyTagsField,
} from "@web/views/fields/many2many_tags/many2many_tags_field";

/**
 * This is a custom many2many widget that displays the total number
 * of recipients of the selected lists of which the models are based
 * on domains.
 *
 * This is an abstract widget and should be overridden to be used.
 */
export class Many2ManyTagsRecipientCountField extends Many2ManyTagsField {
    static template = "mass_mailing.Many2ManyTagsRecipientCountField";

    setup() {
        super.setup();
        this.orm = useService("orm");
        this.state = useState({
            ...super.state,
            recipientsCount: 0,
            showRecipientsCount: false,
        });
        onWillStart(async () => {
            this.state.showRecipientsCount = this.props.record.data.mailing_filter_ids.count > 0;
            await this.updateRecipientsCount();
        });
        useRecordObserver(async (record) => {
            this.state.showRecipientsCount = record.data.mailing_filter_ids.count > 0;
            await this.updateRecipientsCount();
        });
    }

    /**
     * Return the target/recipient's model.
     */
    getTargetModel() {
        // To be overridden
    }

    /**
     * Return the domain set for the target model.
     */
    getDomainForTarget() {
        // To be overridden
    }

    async updateRecipientsCount() {
        const targetModel = this.getTargetModel();
        if (targetModel && targetModel != "mailing.list") {
            const domain = this.getEvaluatedDomain();
            if (!domain.isInvalid) {
                this.state.recipientsCount = await this.orm.silent.searchCount(targetModel, domain);
            } else {
                this.state.recipientsCount = 0;
            }
        }
    }

    getEvaluatedDomain() {
        const domainStr = this.getDomainForTarget();
        try {
            const domain = new Domain(domainStr).toList();
            return domain;
        } catch (error) {
            if (error instanceof InvalidDomainError || error instanceof EvaluationError) {
                return { isInvalid: true };
            }
            throw error;
        }
    }
}

export const many2ManyTagsRecipientCountField = {
    ...many2ManyTagsField,
    component: Many2ManyTagsRecipientCountField,
};
