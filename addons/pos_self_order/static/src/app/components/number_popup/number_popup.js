import { Component, proxy, props, types as t } from "@odoo/owl";
import { Dialog } from "@web/core/dialog/dialog";
import { _t } from "@web/core/l10n/translation";

export class NumberPopup extends Component {
    static template = "pos_self_order.NumberPopup";
    static components = { Dialog };

    props = props(
        {
            "title?": t.string(),
            "startingValue?": t.or([t.string(), t.number()]),
            "startingType?": t.string(),
            "types?": t.array(t.object()),
            getPayload: t.function(),
            close: t.function(),
        },
        {
            title: _t("Enter Amount"),
            startingValue: "",
            startingType: "fixed",
            types: [],
        }
    );

    getPayload = props.static("getPayload", t.function());
    close = props.static("close", t.function());

    setup() {
        this.state = proxy({
            buffer: String(this.props.startingValue || ""),
            type: this.props.startingType,
            isInitial: true,
        });
    }

    input(value) {
        if (this.state.isInitial) {
            this.state.buffer = "";
            this.state.isInitial = false;
        }

        if (value === "Backspace") {
            this.state.buffer = this.state.buffer.slice(0, -1);
            return;
        }
        if (value === "." && this.state.buffer.includes(".")) {
            return;
        }
        this.state.buffer += value;
    }

    get currentType() {
        return this.props.types?.find((type) => type.name === this.state.type);
    }

    get currentSymbol() {
        return this.currentType?.symbol || "";
    }

    selectType(name) {
        this.state.type = name;
    }

    confirm() {
        this.getPayload({
            value: this.state.buffer,
            type: this.state.type,
        });
        this.close();
    }

    cancel() {
        this.close();
    }
}
