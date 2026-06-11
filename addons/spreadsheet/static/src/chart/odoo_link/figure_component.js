import { patch } from "@web/core/utils/patch";
import * as spreadsheet from "@odoo/o-spreadsheet";
import { _t } from "@web/core/l10n/translation";
import { navigateToOdoolinkFromChart } from "../odoo_chart/odoo_chart_helpers";
import { SEE_RECORD_LIST, SEE_RECORD_LIST_VISIBLE } from "../../list/list_actions";
import { SEE_RECORDS_PIVOT, SEE_RECORDS_PIVOT_VISIBLE } from "../../pivot/pivot_actions";

patch(spreadsheet.components.FigureComponent.prototype, {
    get chartId() {
        if (this.props.figureUI.tag !== "chart" && this.props.figureUI.tag !== "carousel") {
            return undefined;
        }
        return this.env.model.getters.getChartIdFromFigureId(this.props.figureUI.id);
    },
    async navigateToOdooLink(newWindow) {
        await navigateToOdoolinkFromChart(this.env, this.chartId, newWindow);
    },
    get hasOdooLink() {
        return this.env.model.getters.getChartOdooLink(this.chartId) !== undefined;
    },
});

patch(spreadsheet.components.ScorecardChart.prototype, {
    async navigateToOdooLink(newWindow) {
        await navigateToOdoolinkFromChart(this.env, this.props.chartId, newWindow);
    },
    get hasOdooLink() {
        return this.env.model.getters.getChartOdooLink(this.props.chartId) !== undefined;
    },
    getEventTargetSection(ev) {
        const canvasRect = this.canvas().getBoundingClientRect();
        const zoom = this.env.model.getters.getViewportZoomLevel();
        const config = this.config(canvasRect, zoom);

        const y = (ev.clientY - canvasRect.top) / zoom;
        const PADDING = 5;

        if (config.title && y < config.title.position.y + PADDING) {
            return "TITLE";
        } else if (config.key && y < config.key.position.y + PADDING) {
            return "KEY";
        } else if (config.baseline) {
            return "BASELINE";
        } else if (config.key) {
            return "KEY";
        } else {
            return "NONE";
        }
    },
    async onClick(ev, isMiddleClick) {
        if (!this.env.model.getters.isDashboard()) {
            return;
        }
        const section = this.getEventTargetSection(ev);
        if (section === "KEY" || section === "BASELINE") {
            const def = this.env.model.getters.getChartDefinition(this.props.chartId);
            const positionString = section === "KEY" ? def.keyValue : def.baseline;
            const range = this.env.model.getters.getRangeFromSheetXC(
                this.env.model.getters.getActiveSheetId(),
                positionString
            );
            let position = undefined;
            if (!range.invalidSheetName && range.sheetId) {
                position = { col: range.zone.left, row: range.zone.top, sheetId: range.sheetId };
            }
            if (position && SEE_RECORD_LIST_VISIBLE(position, this.env.model.getters)) {
                await SEE_RECORD_LIST(position, this.env, isMiddleClick);
                return;
            } else if (position && SEE_RECORDS_PIVOT_VISIBLE(position, this.env.model.getters)) {
                await SEE_RECORDS_PIVOT(position, this.env, isMiddleClick);
                return;
            }
        }
        if (this.hasOdooLink) {
            await this.navigateToOdooLink(isMiddleClick);
        }
    },
    onMouseMove(ev) {
        if (!this.env.model.getters.isDashboard()) {
            return;
        }
        const section = this.getEventTargetSection(ev);
        if (this.currentSection === section) {
            return;
        }
        let tooltip = "";
        this.currentSection = section;
        if (section === "KEY" || section === "BASELINE") {
            const def = this.env.model.getters.getChartDefinition(this.props.chartId);
            const positionString = section === "KEY" ? def.keyValue : def.baseline;
            const range = this.env.model.getters.getRangeFromSheetXC(
                this.env.model.getters.getActiveSheetId(),
                positionString
            );
            let position = undefined;
            if (!range.invalidSheetName && range.sheetId) {
                position = { col: range.zone.left, row: range.zone.top, sheetId: range.sheetId };
            }
            if (position && SEE_RECORD_LIST_VISIBLE(position, this.env.model.getters)) {
                tooltip = section === "KEY" ? _t("Go to Key record") : _t("Go to Baseline record");
            } else if (position && SEE_RECORDS_PIVOT_VISIBLE(position, this.env.model.getters)) {
                tooltip =
                    section === "KEY" ? _t("Go to Key records") : _t("Go to Baseline records");
            }
        }
        if (!tooltip && this.hasOdooLink) {
            tooltip = _t("Go to link");
        }
        const canvas = this.canvas();
        if (tooltip) {
            canvas.title = tooltip;
            canvas.style = "cursor:pointer;";
        } else {
            canvas.title = "";
            canvas.style = "cursor:default;";
        }
    },
});

patch(spreadsheet.components.GaugeChartComponent.prototype, {
    async navigateToOdooLink(newWindow) {
        await navigateToOdoolinkFromChart(this.env, this.props.chartId, newWindow);
    },
    get hasOdooLink() {
        return this.env.model.getters.getChartOdooLink(this.props.chartId) !== undefined;
    },
    async onClick() {
        if (this.env.model.getters.isDashboard() && this.hasOdooLink) {
            await this.navigateToOdooLink();
        }
    },
});
