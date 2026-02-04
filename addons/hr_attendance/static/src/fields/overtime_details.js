import { Component, onWillStart, onWillUpdateProps, proxy } from "@odoo/owl";
import { formatFloatTime } from "@web/views/fields/formatters";
import { ListArchParser } from "@web/views/list/list_arch_parser";
import { ListRenderer } from "@web/views/list/list_renderer";
import { extractFieldsFromArchInfo } from "@web/model/relational_model/utils";
import { parseXML } from "@web/core/utils/xml";
import { registry } from "@web/core/registry";
import { RelationalModel } from "@web/model/relational_model/relational_model";
import { serializeDateTime } from "@web/core/l10n/dates";
import { standardFieldProps } from "@web/views/fields/standard_field_props";
import { usePopover } from "@web/core/popover/popover_hook";
import { useService } from "@web/core/utils/hooks";
import { useSubEnv, useRef } from "@web/owl2/utils";

const RES_MODEL = "hr.attendance.overtime.line";
const OVERTIME_DETAILS_LIST_VIEW_REF = "hr_attendance.hr_attendance_overtime_line_popover_view_list";

export class OvertimeDetailsPopover extends Component {
    static template = "hr_attendance.OvertimeDetailsPopover";
    static components = { ListRenderer };
    static props = { close: Function, domain: Array };

    setup() {
        this.action = useService("action");
        this.dialog = useService("dialog");
        this.notification = useService("notification");
        this.offline = useService("offline");
        this.orm = useService("orm");
        this.viewService = useService("view");
        this.config = {
            ...(this.env.config || {}),
            viewId: false,
        };
        useSubEnv({ config: this.config });
        onWillStart(async () => {
            await this.loadListView();
        });
    }

    async loadListView() {
        const { fields, relatedModels, views } = await this.viewService.loadViews({
            resModel: RES_MODEL,
            context: {
                list_view_ref: OVERTIME_DETAILS_LIST_VIEW_REF,
            },
            views: [[false, "list"]],
        });
        const archInfo = new ListArchParser().parse(
            parseXML(views.list.arch),
            relatedModels,
            RES_MODEL
        );
        this.config.viewId = views.list.id;
        const { activeFields, fields: listFields } = extractFieldsFromArchInfo(
            archInfo,
            fields
        );
        this.archInfo = archInfo;
        this.model = new RelationalModel(
            this.env,
            {
                config: {
                    resModel: RES_MODEL,
                    fields: listFields,
                    activeFields,
                    context: {},
                    domain: [],
                    groupBy: [],
                    orderBy: [],
                },
                limit: archInfo.limit,
                countLimit: archInfo.countLimit,
                defaultOrderBy: archInfo.defaultOrder,
                groupsLimit: archInfo.groupsLimit,
            },
            {
                action: this.action,
                dialog: this.dialog,
                notification: this.notification,
                offline: this.offline,
                orm: this.orm,
            }
        );
        await this.model.load({
            context: {},
            domain: this.props.domain,
            groupBy: [],
            orderBy: [],
        });
        this.model.whenReady.resolve();
    }

    get rendererProps() {
        return {
            activeActions: this.archInfo.activeActions,
            allowSelectors: false,
            archInfo: this.archInfo,
            cycleOnTab: false,
            list: this.model.root,
            openRecord: () => {},
            readonly: true,
        };
    }
}

export class OvertimeDetails extends Component {
    static template = "hr_attendance.OvertimeDetails";
    static props = { ...standardFieldProps };

    setup() {
        this.orm = useService("orm");
        this.popover = usePopover(OvertimeDetailsPopover);

        this.state = proxy({
            totalDuration: 0,
        });

        this.widgetRef = useRef("overtimeDetails");
        this.loadRequestId = 0;

        onWillStart(() => this.loadDataFromServer(this.props));

        onWillUpdateProps((nextProps) => {
            const prev = this.props.record.data;
            const next = nextProps.record.data;

            const employeeChanged = prev.employee_id?.id !== next.employee_id?.id;
            const checkInChanged = prev.check_in !== next.check_in;

            if (employeeChanged || checkInChanged) {
                this.loadDataFromServer(nextProps);
            }
        });
    }

    _buildDomain(props) {
        const { employee_id, check_in } = props.record.data;
        if (!employee_id || !check_in) {
            return false;
        }
        return [
            ["employee_id", "=", employee_id.id],
            ["time_start", "=", serializeDateTime(check_in)],
        ];
    }

    get overtimeLineDomain() {
        return this._buildDomain(this.props);
    }

    async loadDataFromServer(props = this.props) {
        const requestId = ++this.loadRequestId;
        const domain = this._buildDomain(props);

        if (!domain) {
            this.state.totalDuration = 0;
            return;
        }

        const lines = await this.orm.searchRead(
            RES_MODEL,
            domain,
            ["manual_duration"]
        );

        if (requestId !== this.loadRequestId) {
            return;
        }

        this.state.resIds = lines.map((l) => l.id);

        this.state.totalDuration = lines.reduce(
            (sum, line) => sum + (line.manual_duration || 0),
            0
        );
    }

    get formattedTotal() {
        return formatFloatTime(this.state.totalDuration);
    }

    onKeyDown(ev) {
        if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            this.onClickDetails();
        }
    }

    async onClickDetails() {
        await this.loadDataFromServer(this.props);
        this.popover.open(this.widgetRef.el, {
            domain: this.overtimeLineDomain || [["id", "=", false]],
        });
    }
}

export const overtimeDetails = {
    component: OvertimeDetails,
    supportedTypes: ["float"],
};

registry.category("fields").add("overtime_details", overtimeDetails);
