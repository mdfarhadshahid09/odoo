import { cookie } from "@web/core/browser/cookie";

import lazyloader from "@web/public/lazyloader";

import { Component } from "@odoo/owl";
import { browser } from "@web/core/browser/browser";
import { jsToPyLocale, pyToJsLocale } from "@web/core/l10n/utils";
import { MainComponentsContainer } from "@web/core/main_components_container";
import { mountComponent } from "@web/env";

const { Settings } = luxon;

// Load localizations outside the PublicRoot to not wait for DOM ready (but
// wait for them in PublicRoot)
function getLang() {
    const html = document.documentElement;
    return jsToPyLocale(html.getAttribute("lang")) || "en_US";
}
const lang = cookie.get("frontend_lang") || getLang(); // FIXME the cookie value should maybe be in the ctx?

/**
 * This widget is important, because the tour manager needs a root widget in
 * order to work. The root widget must be a service provider with the ajax
 * service, so that the tour manager can let the server know when tours have
 * been consumed.
 */
export async function createPublicRoot() {
    await lazyloader.allScriptsLoaded;

    const locale = pyToJsLocale(lang) || browser.navigator.language;
    Settings.defaultLocale = locale;

    const app = await mountComponent(MainComponentsContainer, () => document.body, {
        name: "Odoo Website",
    });
    Component.env = app.env;
    app.env.services["public.interactions"].isReady.then(() => {
        document.body.setAttribute("is-ready", "true");
    });
    return app;
}
