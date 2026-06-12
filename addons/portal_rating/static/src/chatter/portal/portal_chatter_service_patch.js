import { PortalChatterService } from "@portal/chatter/portal/portal_chatter_service";

import { patch } from "@web/core/utils/patch";

patch(PortalChatterService.prototype, {
    setup() {
        super.setup(...arguments);
        const chatterEl = document.querySelector(".o_portal_chatter");
        if (chatterEl?.getAttribute("data-display_rating") === "True") {
            this.store.isRatingChatter = true;
            if (parseInt(chatterEl.getAttribute("data-allow_composer"))) {
                this.store.FETCH_LIMIT = 3;
                this.store.isReviewChatter = true;
            }
        }
    },
});
