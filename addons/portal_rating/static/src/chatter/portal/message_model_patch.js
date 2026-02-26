import { Message } from "@mail/core/common/message_model";

import { patch } from "@web/core/utils/patch";

patch(Message.prototype, {
    async remove() {
        if (!this.store.isRatingChatter || !this.thread || !this.rating_value) {
            return super.remove(...arguments);
        }
        const thread = this.thread;
        const data = await super.remove(...arguments);
        const limit = thread.store.FETCH_LIMIT;
        const fetched = await thread.fetchMessages();
        thread.loadOlder = fetched.length > limit;
        thread.messages = fetched.slice(-limit);
        thread.rating_stats = fetched.at(-1)?.rating_stats ?? null;
        return data;
    },
});
