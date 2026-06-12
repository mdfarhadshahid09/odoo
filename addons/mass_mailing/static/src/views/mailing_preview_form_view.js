import { useSubEnv } from "@web/owl2/utils";
import { registry } from "@web/core/registry";
import { formView } from "@web/views/form/form_view";
import { useBus, useService } from "@web/core/utils/hooks";
import { FormController } from "@web/views/form/form_controller";
import { onMounted, proxy, useEffect } from "@odoo/owl";
import { FormRenderer } from "@web/views/form/form_renderer";
import { StatusBarButtons } from "@web/views/form/status_bar_buttons/status_bar_buttons";

class MailingPreviewFormController extends FormController {
    setup() {
        super.setup();
        this.ui = useService("ui");
        const displayState = proxy({
            isMobileMode: this.ui.isSmall || this.props.context.is_default_mobile_mode,
            isSmall: this.ui.isSmall,
        });

        useSubEnv({ displayState });

        useBus(this.ui.bus, "resize", () => {
            displayState.isSmall = this.ui.isSmall;
            if (displayState.isSmall) {
                displayState.isMobileMode = true;
            }
        });

        const toggleTransparency = () => {
            const contentRoot = document.querySelector(".modal-content");
            if (!contentRoot) {
                displayState.isMobileMode;
                return;
            }
            if (displayState.isMobileMode) {
                contentRoot.classList.add("o_mass_mailing_preview_transparent_form");
            } else {
                contentRoot.classList.remove("o_mass_mailing_preview_transparent_form");
            }
        };

        onMounted(() => toggleTransparency());
        useEffect(() => toggleTransparency());
    }
}

class MailingPreviewStatusBar extends StatusBarButtons {
    static template = "mass_mailing.MailingPreviewStatusbar";
}

class MailingPreviewFormRenderer extends FormRenderer {
    static components = {
        ...FormRenderer.components,
        StatusBarButtons: MailingPreviewStatusBar,
    };
}

registry.category("views").add("mailing_preview_form_view", {
    ...formView,
    Controller: MailingPreviewFormController,
    Renderer: MailingPreviewFormRenderer,
});
