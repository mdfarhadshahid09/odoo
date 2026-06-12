import { useService } from "@web/core/utils/hooks";
import { ListController } from "@web/views/list/list_controller";
import { _t } from "@web/core/l10n/translation";

export class DynamicListListController extends ListController {
    setup() {
        super.setup();
        this.actionService = useService("action");
        this.orm = useService("orm");
    }

    _getAction() {
        return {
            type: "ir.actions.act_window",
            name: _t("Create a Dynamic List"),
            res_model: "mailing.filter",
            views: [[false, "form"]],
            target: "new",
        };
    }

    /**
     * Load a simplified form dialog and reload after save.
     *
     * `mailing.contact` is the default mailing model.
     */
    async createRecord() {
        const result = await this.orm.searchRead(
            "ir.model",
            [["model", "=", "mailing.contact"]],
            ["id"],
            { limit: 1 }
        );
        const model_id = result[0]?.id;
        this.actionService.doAction(this._getAction(), {
            additionalContext: {
                ...this.props.context,
                form_view_ref: "mass_mailing.mailing_filter_view_form_simplified",
                default_mailing_domain: "[]",
                default_mailing_model_id: model_id,
            },
            props: {
                onSave: () =>
                    this.actionService.doAction({ type: "ir.actions.client", tag: "reload" }),
            },
        });
    }
}
