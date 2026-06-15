import { Component } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { user } from "@web/core/user";
import { imageUrl } from "@web/core/utils/urls";
import { standardWidgetProps } from "@web/views/widgets/standard_widget_props";

export class ImLivechatWidgetPreview extends Component {
    static template = "im_livechat.ImLivechatWidgetPreview";
    static props = {
        ...standardWidgetProps,
    };

    setup() {
        this.agentName = user.name;
        this.agentAvatarUrl = imageUrl("res.users", user.userId, "avatar_128");
    }
}

registry.category("view_widgets").add("im_livechat_widget_preview", {
    component: ImLivechatWidgetPreview,
});
