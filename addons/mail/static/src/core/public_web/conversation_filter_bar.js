import { Component } from "@odoo/owl";

export class ConversationFilterBar extends Component {
    static template = "mail.ConversationFilterBar";
    static props = {
        pills: { type: Array },
        activeId: { type: String },
        onSelect: { type: Function },
    };

    isActive(pill) {
        return pill.id === this.props.activeId;
    }
}
