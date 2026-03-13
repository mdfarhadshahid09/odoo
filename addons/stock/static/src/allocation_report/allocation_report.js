import { computed, Component, onWillStart } from "@odoo/owl";
import { CheckBox } from "@web/core/checkbox/checkbox";
import { registry } from "@web/core/registry";
import { useBus, useService } from "@web/core/utils/hooks";
import { standardActionServiceProps } from "@web/webclient/actions/action_service";

import { ProductLine } from "./product_line/product_line";

export class AllocationReport extends Component {
    static template = "stock.AllocationReport";
    static components = {
        CheckBox,
        ProductLine,
    }
    static props = { ...standardActionServiceProps }

    canPrintLabel = computed(() => {
        for (const productLine of this.data.product_lines) {
            if (productLine.needs.some(
                (need) => need.state === "is_waiting" || need.is_reserved, productLine.needs)
            ) {
                return true;
            }
        }
        return false;
    })

    setup() {
        this.actionService = useService("action");
        this.ormService = useService("orm");
        this.context = this.props.action.context;

        useBus(this.env.bus, "print_labels", (ev) => this.onPrintLabel(ev.detail));
        useBus(this.env.bus, "open_record", (ev) => this.openRecord(ev.detail));

        onWillStart(async () => {
            this.data = await this.getReportData();
            this.doc = this.data.doc;
            this.hasContent = this.data.product_lines.length;
        });
    }

    getProductLineProps(line) {
        return { line };
    }

    async getReportData() {
        const context = { ...this.context };
        const args = [
            { context, report_type: "html" },
        ];
        if (!context.active_model || !context.active_id) {
            // Try to find active model and id from the URL if they are missing from the context.
            const { breadcrumbs } = this.env.config;
            const url = breadcrumbs.length > 1 ? breadcrumbs[breadcrumbs.length - 2].url : "";
            const data = url.split("/");
            if (data.length > 2) {
                const id = data[data.length - 1];
                const resModel = this._getResModelFromPath(data[data.length - 2]);
                if (!isNaN(id) && resModel) {
                    context.active_id = Number(id);
                    context.active_model = "stock.picking";
                }
            }
        }
        return this.ormService.call(
            "stock.allocation.report",
            "get_report_data",
            args,
            { context },
        );
    }

    _getResModelFromPath(str) {
        if (["receipts", "internal"].includes(str)) {
            return "stock.picking";
        } else if (str === "manufacturing") {
            // TODO: move in `mrp` module.
            return "mrp.production";
        }
        return false;
    }

    openRecord(record) {
        return this.actionService.doAction({
            type: "ir.actions.act_window",
            res_model: record.res_model,
            res_id: record.id,
            views: [[false, "form"]],
            target: "current",
        });
    }

    goBack(record) {
        if (record && this.env.config.breadcrumbs.length === 1) {
            this.openRecord(record);
        } else {
            this.env.config.historyBack();
        }
    }

    async printLabels(docids, movesQty) {
        const data = { docids, quantity: movesQty.join(",") };
        const context = { active_ids: docids };
        if (!this.reportAction) {
            // Fetch report data only once and only if needed.
            this.reportAction = (await this.ormService.searchRead("ir.actions.report", [
                ["report_name", "=", "stock.report_reception_report_label"],
            ]))[0];
        }
        return this.actionService.doAction({ ...this.reportAction, context, data });
    }

    async onClickPrint() {
        const {res_model, id} = this.doc;
        const printAction = await this.ormService.call(res_model, "do_print_picking", [id]);
        return this.actionService.doAction(printAction);
    }

    async onClickPrintLabels() {
        const docids = [];
        const movesQty = [];
        for (const productLine of this.data.product_lines) {
            for (const need of productLine.needs) {
                if (need.state === "is_waiting" || need.is_reserved) {
                    docids.push(need.id);
                    movesQty.push(need.reserved_quantity || need.quantity);
                }
            }
        }
        if (docids.length) {
            return this.printLabels(docids, movesQty);
        }
    }

    onPrintLabels({ docids, movesQty }) {
        return this.printLabels(docids, movesQty);
    }
}

registry.category("actions").add("allocation_report", AllocationReport);
