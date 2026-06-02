import { Component, onWillStart } from "@odoo/owl";
import { Dialog } from "@web/core/dialog/dialog";
import { useService } from "@web/core/utils/hooks";
import { useState } from "@web/owl2/utils";

export class DynamicListTemplatePickerDialog extends Component {
    static template = "mass_mailing.DynamicListTemplatePickerDialog";
    static components = {
        Dialog,
    };
    static props = {
        close: { type: Function, optional: true },
    };
    setup() {
        super.setup();
        this.orm = useService("orm");
        this.actionService = useService("action");
        this.templates = useState({});
        onWillStart(async () => {
            const templates = await this.orm.call(
                "mailing.filter",
                "get_dynamic_list_templates_info",
                []
            );

            Object.assign(this.templates, templates);
        });
    }

    _get_template_title(templateName) {
        if (templateName != "start_from_scratch") {
            return this.templates[templateName].title;
        }
        return "";
    }

    /**
     * Opens a dialog with a pre-defined dynamic list templates.
     *
     * @param {string} templateName the template identifier. Eg: 'recent_sign_ups'.
     */
    async onChooseListTemplate(templateName) {
        const functionName = this.templates[templateName].function;
        const domain = this.templates[templateName].domain;
        const title = this._get_template_title(templateName);
        if (functionName) {
            const action = await this.orm.call("mailing.filter", functionName, [
                templateName,
                domain,
                title,
            ]);
            if (action) {
                this.actionService.doAction(action);
                this.props.close();
            }
        }
    }
}
