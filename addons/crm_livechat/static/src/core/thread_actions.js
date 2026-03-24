import { LivechatCommandDialog } from "@im_livechat/core/common/livechat_command_dialog";

import { registerThreadAction } from "@mail/core/common/thread_actions";
import "@mail/discuss/call/common/thread_actions";

import { _t } from "@web/core/l10n/translation";
import { usePopover } from "@web/core/popover/popover_hook";

registerThreadAction("create-lead", {
    actionPanelComponent: LivechatCommandDialog,
    actionPanelComponentProps: ({ thread }) => ({
        commandName: "lead",
        placeholderText: _t("e.g. Product pricing"),
        thread,
        title: _t("Create Lead"),
        icon: "fa fa-handshake-o",
    }),
    actionPanelOpen({ owner }) {
        this.popover?.open(
            owner.root.el.querySelector(`[name="${this.id}"]`),
            this.actionPanelComponentProps
        );
    },
    actionPanelOuterClass: "bg-100",
    /**
     * @param {Object} param0
     * @param {import("models").DiscussChannel} param0.channel
     */
    condition: ({ channel, owner }) => channel?.isAllowedToCreateLead && !owner.isDiscussSidebarChannelActions,
    icon: "fa fa-handshake-o",
    name: _t("Create Lead"),
    sequence: 10,
    sequenceGroup: 25,
    setup({ owner }) {
        if (!owner.env.inChatWindow) {
            this.popover = usePopover(LivechatCommandDialog, {
                onClose: () => this.actionPanelClose(),
                popoverClass: this.actionPanelOuterClass,
            });
        }
    },
});
