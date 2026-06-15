import { Store } from "@mail/core/common/store_service";

import { browser } from "@web/core/browser/browser";
import { patch } from "@web/core/utils/patch";

/** @type {import("models").Store} */
const StorePatch = {
    /**
     * Mirror the meeting URL in the guest's address bar. While the full-screen meeting view is
     * open, expose the channel's exact shareable invitation link (when it has one) so the guest can
     * copy it as-is to invite others
     * @returns {void}
     */
    _hasFullscreenUrlOnUpdate() {
        const channel = this.discuss?.thread?.channel;
        let base = browser.location.href;
        if (this._hasFullscreenUrl && channel?.invitationLink) {
            base = channel.invitationLink;
        } else if (channel) {
            base = `/discuss/channel/${channel.id}`;
        }
        const url = new URL(base, browser.location.origin);
        url.search = browser.location.search;
        url.searchParams.delete("fullscreen");
        browser.history.replaceState(browser.history.state, null, url);
    },
};
patch(Store.prototype, StorePatch);
