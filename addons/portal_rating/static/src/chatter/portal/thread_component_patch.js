import { Thread as ThreadComponent } from "@mail/core/common/thread";

import { patch } from "@web/core/utils/patch";

patch(ThreadComponent.prototype, {
    onClickLoadOlder() {
        if (!this.props.thread.store.isReviewChatter) {
            return super.onClickLoadOlder(...arguments);
        }
        return this.props.thread._loadOlderReviews();
    },
});
