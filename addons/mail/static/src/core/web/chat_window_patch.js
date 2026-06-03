import { ChatWindow } from "@mail/core/common/chat_window";
import { AvatarCard } from "@mail/core/web/avatar_card/avatar_card";

import { usePopover } from "@web/core/popover/popover_hook";
import { markEventHandled } from "@web/core/utils/misc";
import { patch } from "@web/core/utils/patch";

patch(ChatWindow.prototype, {
    setup() {
        super.setup(...arguments);
        this.avatarCard = usePopover(AvatarCard);
    },
    get correspondentPartner() {
        if (this.channel?.channel_type !== "chat") {
            return undefined;
        }
        return this.channel.correspondent?.partner_id;
    },
    onClickThreadAvatar(ev) {
        if (!this.correspondentPartner) {
            return;
        }
        ev.stopPropagation();
        markEventHandled(ev, "ChatWindow.ClickThreadAvatar");
        this.avatarCard.open(ev.currentTarget, {
            id: this.correspondentPartner.id,
            model: "res.partner",
        });
    },
});

Object.assign(ChatWindow.components, { AvatarCard });
