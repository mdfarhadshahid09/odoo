import { makeRoot, makeShadow } from "@im_livechat/embed/common/boot_helpers";
import { canLoadLivechat } from "@im_livechat/embed/common/misc";
import { whenReady } from "@odoo/owl";

import { loadBundle } from "@web/core/assets";
import { MainComponentsContainer } from "@web/core/main_components_container";
import { mountComponent } from "@web/env";
import { session } from "@web/session";

(async function boot() {
    if (!canLoadLivechat()) {
        return;
    }

    session.origin = session.livechatData.serverUrl;
    if (session.test_mode) {
        await loadBundle("im_livechat.assets_livechat_support_tours");
    }

    await whenReady();
    const rootEl = makeRoot(document.body);
    const shadow = await makeShadow(rootEl);
    const { env } = await mountComponent(MainComponentsContainer, () => shadow, {
        name: "Odoo Live Chat",
    });
    env.rootId = shadow.getAttribute("id");
    env.services["discuss.rtc"].rootEl = shadow;
})();
