import { Component, props, proxy, types } from "@odoo/owl";

import { useService } from "@web/core/utils/hooks";
import { registry } from "@web/core/registry";

const DEFAULT_ID = Symbol("default");

export class MailFullscreen extends Component {
    static template = "mail.Fullscreen";

    setup() {
        super.setup();
        this.props = props({
            component: types.component(),
            "props?": types.object(),
        });
        this.fullscreen = useService("mail.fullscreen");
    }
}

export const fullscreenService = {
    start(env) {
        const state = proxy({
            enter,
            exit,
            id: undefined,
            closeOverlay: undefined,
            keepBrowserHeader: false,
            onNativeExit: undefined,
        });
        /**
         * Leave the browser's native fullscreen mode, if currently active.
         *
         * @returns {Promise<void>}
         */
        async function leaveBrowserFullscreen() {
            const fullscreenElement =
                document.webkitFullscreenElement || document.fullscreenElement;
            if (!fullscreenElement) {
                return;
            }
            if (document.exitFullscreen) {
                await document.exitFullscreen();
            } else if (document.mozCancelFullScreen) {
                await document.mozCancelFullScreen();
            } else if (document.webkitCancelFullScreen) {
                await document.webkitCancelFullScreen();
            }
        }
        async function exit(id = state.id) {
            if (!id || id !== state.id) {
                return;
            }
            state.closeOverlay?.();
            state.id = undefined;
            state.closeOverlay = undefined;
            state.keepBrowserHeader = false;
            state.onNativeExit = undefined;
            await leaveBrowserFullscreen();
        }
        /**
         * @param component
         * @param {object} [options]
         * @param [options.props]
         * @param {any} [options.id]
         * @param {boolean} [options.keepBrowserHeader] - Optional flag to specify whether to keep
         * the browser's header (address bar, tabs, etc.) visible.
         * @param {() => void} [options.onNativeExit] - Optional callback invoked instead of
         * `exit()` when the browser's native fullscreen mode is left (e.g. with ESC) while this
         * overlay is active, letting the owner decide whether to close or keep the overlay.
         * @param {string} [options.rootId] - Optional root id to pass to the overlay.
         * @returns {Promise<void>}
         */
        async function enter(
            component,
            { keepBrowserHeader = false, onNativeExit, props, rootId, id = DEFAULT_ID } = {}
        ) {
            state.closeOverlay?.();
            state.id = id;
            state.keepBrowserHeader = keepBrowserHeader;
            state.onNativeExit = onNativeExit;
            state.closeOverlay = env.services.overlay.add(
                MailFullscreen,
                { component, props },
                { rootId }
            );
            const el = document.body;
            if (keepBrowserHeader) {
                await leaveBrowserFullscreen();
                return;
            }
            try {
                if (el.requestFullscreen) {
                    await el.requestFullscreen();
                } else if (el.mozRequestFullScreen) {
                    await el.mozRequestFullScreen();
                } else if (el.webkitRequestFullscreen) {
                    await el.webkitRequestFullscreen();
                }
            } catch {
                // doing nothing, we're just in non-native fullscreen.
            }
        }
        window.addEventListener("fullscreenchange", () => {
            const isFullscreen = Boolean(
                document.webkitFullscreenElement || document.fullscreenElement
            );
            // An overlay keeping the browser header is not tied to the browser fullscreen mode,
            // so leaving that mode should not close it.
            if (isFullscreen || state.keepBrowserHeader) {
                return;
            }
            if (state.onNativeExit) {
                state.onNativeExit();
            } else {
                state.exit();
            }
        });
        return state;
    },
};

registry.category("services").add("mail.fullscreen", fullscreenService);
