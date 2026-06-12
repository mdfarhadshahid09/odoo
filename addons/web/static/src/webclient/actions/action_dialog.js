import { props, t } from "@odoo/owl";
import { Dialog, dialogProps } from "@web/core/dialog/dialog";
import { DebugMenu } from "@web/core/debug/debug_menu";
import { useOwnDebugContext } from "@web/core/debug/debug_context";

export class ActionDialog extends Dialog {
    static components = { ...Dialog.components, DebugMenu };
    static template = "web.ActionDialog";
    props = props({
        ...dialogProps,
        close: t.function(),
        slots: t.any().optional(),
        ActionComponent: t.any().optional(),
        actionProps: t.any().optional(),
        actionType: t.any().optional(),
        title: t.any().optional("Odoo"),
        withBodyPadding: t.boolean().optional(false),
    });

    setup() {
        super.setup();
        useOwnDebugContext();
    }
}
