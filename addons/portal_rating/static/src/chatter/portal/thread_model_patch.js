import { Thread } from "@mail/core/common/thread_model";

import { patch } from "@web/core/utils/patch";

patch(Thread.prototype, {
    setup() {
        super.setup();
        this.selectedRating = false;
    },

    getFetchParams() {
        const params = super.getFetchParams(...arguments);
        if (this.store.isRatingChatter) {
            params["rating_include"] = true;
            if (this.store.isReviewChatter && this.selectedRating) {
                params["rating_value"] = this.selectedRating;
            }
        }
        return params;
    },

    async fetchMoreMessages() {
        if (this.store.isReviewChatter) {
            return;
        }
        return super.fetchMoreMessages(...arguments);
    },

    async loadAround({ messageId, routeParams = {} } = {}) {
        if (!this.store.isReviewChatter) {
            return super.loadAround(...arguments);
        }
        if (
            this.status === "loading" ||
            (this.isLoaded && this.messages.some(({ id }) => id === messageId))
        ) {
            return;
        }
        this.isLoaded = false;
        this.scrollTop = undefined;
        try {
            this.phantomMessages = this.messages;
            this.messages = await super.fetchMessages({
                fetchParams: { around: messageId },
                routeParams,
            });
            this.phantomMessages = [];
        } catch {
            this.isLoaded = true;
            return;
        }
        this.isLoaded = true;
        this.loadNewer = false;
        this.loadOlder = true;
        const limit = this.store.FETCH_LIMIT * 2;
        if (this.messages.length < limit) {
            const olderCount = this.messages.filter(({ id }) => id < messageId).length;
            if (olderCount < limit / 2 - 1) {
                this.loadOlder = false;
            }
        }
        this._enrichMessagesWithTransient();
    },

    async _loadOlderReviews() {
        const limit = this.store.FETCH_LIMIT;
        const before = this.messages.find((m) => Number.isInteger(m.id))?.id;
        const fetched = await this._withBumpedFetchLimit(() =>
            this.fetchMessages({ fetchParams: { before } })
        );
        const hasMore = fetched.length > limit;
        this.loadOlder = hasMore;
        this.messages = [...(hasMore ? fetched.slice(1) : fetched), ...this.messages];
    },

    async fetchNewMessages(options = {}) {
        if (!this.store.isReviewChatter) {
            return super.fetchNewMessages(...arguments);
        }
        await this._withBumpedFetchLimit(() => super.fetchNewMessages(options));
        if (this.messages.length > this.store.FETCH_LIMIT) {
            this.loadOlder = true;
            this.messages = this.messages.slice(-this.store.FETCH_LIMIT);
        }
    },

    async fetchMessages(options = {}) {
        if (!this.store.isReviewChatter || this._reviewFetchBumped) {
            return super.fetchMessages(...arguments);
        }
        return this._withBumpedFetchLimit(() => super.fetchMessages(options));
    },

    async _withBumpedFetchLimit(fn) {
        const origLimit = this.store.FETCH_LIMIT;
        this._reviewFetchBumped = true;
        this.store.FETCH_LIMIT = origLimit + 1;
        try {
            return await fn();
        } finally {
            this._reviewFetchBumped = false;
            this.store.FETCH_LIMIT = origLimit;
        }
    },
});
