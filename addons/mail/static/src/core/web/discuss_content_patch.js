import { DiscussContent } from "@mail/core/public_web/discuss_content";
import { AvatarCard } from "@mail/core/web/avatar_card/avatar_card";

import { usePopover } from "@web/core/popover/popover_hook";
import { markEventHandled } from "@web/core/utils/misc";
import { patch } from "@web/core/utils/patch";

patch(DiscussContent.prototype, {
    setup() {
        super.setup(...arguments);
        this.avatarCard = usePopover(AvatarCard);
    },
    get correspondentPartner() {
        if (this.thread?.channel?.channel_type !== "chat") {
            return undefined;
        }
        return this.thread.channel.correspondent?.partner_id;
    },
    onClickThreadAvatar(ev) {
        if (!this.correspondentPartner) {
            return;
        }
        markEventHandled(ev, "DiscussContent.ClickThreadAvatar");
        this.avatarCard.open(ev.currentTarget, {
            id: this.correspondentPartner.id,
            model: "res.partner",
        });
    },
});

Object.assign(DiscussContent.components, { AvatarCard });
