import { registry } from "@web/core/registry";
import { _t } from "@web/core/l10n/translation";
import { onChange } from "@mail/utils/common/misc";

/**
 * Configuration for the "speak while muted" suggestion.
 * - armingDelay: Time (ms) user must be speaking while muted before suggestion appears
 * - activeDuration: Time (ms) the suggestion stays visible before auto-hiding
 * - cooldownDuration: Time (ms) before the suggestion can appear again after hiding
 */
export const MUTE_SUGGESTION_CONFIG = {
    armingDelay: 1200,
    activeDuration: 4000,
    cooldownDuration: 60000,
};

/** Unique identifier for the "speak while muted" suggestion. */
export const MUTE_SUGGESTION_ID = "discuss_call_speak_while_muted";

export const callSuggestionsRegistry = registry.category("discuss.call/suggestions");

export function registerCallSuggestion(id, definition) {
    callSuggestionsRegistry.add(id, definition);
}

registerCallSuggestion("discuss_mic_permission_denied", {
    actionId: "mute",
    iconClass: "fa fa-microphone-slash text-warning",
    headerText: _t("Microphone Permission is denied"),
    bodyText: _t("Your microphone permission is denied, allow it from your browser settings."),
    priority: 30,
    setup: ({ rtc, suggestion, onSuggestionDismiss }) => {
        if (rtc.showMicrophonePermissionWarning) {
            suggestion.isVisible = true;
        }

        onChange(rtc, "showMicrophonePermissionWarning", () => {
            if (rtc.showMicrophonePermissionWarning) {
                suggestion.isVisible = true;
            } else {
                suggestion.isVisible = false;
            }
        });

        onSuggestionDismiss(() => {
            rtc.isMicrophonePermissionWarningDismissed = true;
        });
    },
});

registerCallSuggestion("discuss_muted_from_system", {
    actionId: "mute",
    iconClass: "fa fa-microphone-slash text-warning",
    headerText: _t("microphone is muted from system"),
    bodyText: _t("Your microphone is muted from system, turn it on."),
    priority: 20,
    setup: ({ rtc, suggestion }) => {
        onChange(rtc, "showMicrophoneSilentWarning", () => {
            if (rtc.showMicrophoneSilentWarning) {
                suggestion.isVisible = true;
            } else {
                suggestion.isVisible = false;
            }
        });
    },
});

registerCallSuggestion(MUTE_SUGGESTION_ID, {
    actionId: "mute",
    iconClass: "fa fa-microphone-slash text-warning",
    headerText: _t("Your microphone is muted"),
    bodyText: _t("You appear to be speaking. Unmute your microphone to be heard."),
    priority: 10,
    setup: ({ store, rtc, suggestion, onSuggestionDismiss }) => {
        const session = rtc.selfSession;

        if (!session) {
            return () => {};
        }

        let timers = {};
        let dismissed;

        onSuggestionDismiss(() => {
            dismissed = true;
            cleanup();
        });

        onChange(session, ["isTalking", "is_muted"], () => {
            if (!session.is_muted) {
                cleanup();
                dismissed = undefined;
                return;
            }
            if (timers.cooldown || dismissed || suggestion.isVisible) {
                return;
            }
            if (rtc.microphonePermission === "granted" && session.is_muted && session.isTalking) {
                if (!timers.arming) {
                    timers.arming = setTimeout(showSuggestion, MUTE_SUGGESTION_CONFIG.armingDelay);
                }
            } else {
                if (timers.arming) {
                    clearTimeout(timers.arming);
                    timers.arming = null;
                }
            }
        });

        function startCooldown() {
            timers.display = setTimeout(() => {
                suggestion.isVisible = false;
                timers.display = null;
                timers.cooldown = setTimeout(() => {
                    timers.cooldown = null;
                }, MUTE_SUGGESTION_CONFIG.cooldownDuration);
            }, MUTE_SUGGESTION_CONFIG.activeDuration);
        }

        function showSuggestion() {
            timers.arming = null;
            if (!store.rtc.isPipMode) {
                suggestion.isVisible = true;
                startCooldown();
            } else {
                rtc.addCallNotification({
                    id: MUTE_SUGGESTION_ID,
                    text: _t("Are you talking? Your mic is off. Unmute to speak."),
                    delay: MUTE_SUGGESTION_CONFIG.activeDuration,
                });
            }
        }

        function cleanup() {
            Object.values(timers).forEach(clearTimeout);
            timers = {};
            suggestion.isVisible = false;
            rtc.removeCallNotification(MUTE_SUGGESTION_ID);
        }

        return cleanup;
    },
});

export function setupCallSuggestions(store) {
    const rtc = store.env.services["discuss.rtc"];
    const suggestions = callSuggestionsRegistry.getEntries();
    const cleanupFns = [];

    for (const [id, definition] of suggestions) {
        let dismissFn = () => {};
        const suggestion = rtc.addCallSuggestion(definition.actionId, id, definition.priority, {
            iconClass: definition.iconClass,
            headerText: definition.headerText,
            bodyText: definition.bodyText,
            onDismiss: () => dismissFn(),
        });

        const fn = definition.setup({
            store,
            rtc,
            id,
            suggestion,
            onSuggestionDismiss: (fn) => {
                dismissFn = () => {
                    fn?.();
                    suggestion.isVisible = false;
                };
            },
        });
        if (fn instanceof Function) {
            cleanupFns.push(fn);
        } else {
            cleanupFns.push(() => (suggestion.isVisible = false));
        }
    }

    function cleanup() {
        for (const fn of cleanupFns) {
            fn();
        }
    }

    return cleanup;
}
