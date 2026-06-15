import { Thread } from "@mail/core/common/thread";
import { AvatarCard } from "@mail/core/web/avatar_card/avatar_card";

import { usePopover } from "@web/core/popover/popover_hook";
import { markEventHandled } from "@web/core/utils/misc";
import { patch } from "@web/core/utils/patch";

patch(Thread.prototype, {
    setup() {
        super.setup(...arguments);
        this.avatarCard = usePopover(AvatarCard);
    },
    get startMessageAvatarPartner() {
        if (this.channel?.channel_type !== "chat") {
            return undefined;
        }
        return this.channel.correspondent?.partner_id;
    },
    onClickStartMessageAvatar(ev) {
        if (!this.startMessageAvatarPartner || this.avatarCard.isOpen) {
            return;
        }
        markEventHandled(ev, "Thread.ClickStartMessageAvatar");
        this.avatarCard.open(ev.currentTarget, {
            id: this.startMessageAvatarPartner.id,
            model: "res.partner",
        });
    },
});

Object.assign(Thread.components, { AvatarCard });
