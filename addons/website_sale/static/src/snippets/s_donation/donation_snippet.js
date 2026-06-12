import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";

import { formatCurrency } from "@web/core/currency";
import { _t } from "@web/core/l10n/translation";
import { rpc } from "@web/core/network/rpc";

const CUSTOM_BUTTON_EXTRA_WIDTH = 10;

export class DonationSnippet extends Interaction {
    static selector = ".s_donation";
    dynamicContent = {
        ".s_donation_btn": {
            "t-on-click.withTarget": this.onPrefilledClick,
            "t-att-class": (el) => ({ "active": el === this.activeButtonEl }),
        },
        ".s_donation_donate_btn": {
            "t-on-click.withTarget": this.locked(this.onDonateClick, true),
            "t-att-class": () => ({ "o_ready_to_donate": true }), // See TEST_01_DONATION_FIX
        },
        "#s_donation_range_slider": { "t-on-input": this.onRangeSliderInput },
        "#s_donation_amount_input": {
            "t-on-input": () => {
                this.el.querySelector(".o_donation_custom_btn_warning")?.classList.add("d-none");
            },
        },
    };

    setup() {
        this.currency = null;
        this.donationInfo = null;
        this.activeButtonEl = null;
        this.rangeSliderEl = this.el.querySelector("#s_donation_range_slider");
        this.defaultAmount = this.el.dataset.defaultAmount;
        if (!!this.rangeSliderEl) {
            this.rangeSliderEl.value = this.defaultAmount;
            this.setBubble();
        }
    }

    async willStart() {
        // TODO this is not perfect compared to 18.0: there can be a delay where
        // the donation button does nothing because the currency is being
        // loaded (while before it waited for the currency inside the handler).
        // See TEST_01_DONATION_FIX which was adapted to this new behavior, as
        // it cannot be restored at the moment: if willStart don't await this,
        // there needs to be an asynchronous update of the DOM in start... which
        // edit mode warns about, as start is not awaited anywhere.
        // TODO the "cached" parameters has no effect: the actual cache is not
        // initialized on the frontend side at the moment.
        // TODO Also it should be the third param of rpc, not the second one...
        [this.currency, this.donationInfo] = await Promise.all([
            rpc("/website/get_current_currency", { cache: true }),
            rpc("/shop/donation/info"),
        ]);
    }

    start() {
        const prefilledButtonEls = this.el.querySelectorAll(".s_donation_btn, .s_range_bubble");
        for (const prefilledButtonEl of prefilledButtonEls) {
            // Remove existing currency
            prefilledButtonEl.querySelector(".s_donation_currency")?.remove();
            const insertBefore = this.currency.position === "before";
            const currencyEl = document.createElement("span");
            currencyEl.innerText = this.currency.symbol;
            currencyEl.classList.add("s_donation_currency", insertBefore ? "pe-1" : "ps-1");
            this.insert(currencyEl, prefilledButtonEl, insertBefore ? "afterbegin" : "beforeend");
        }

        const customButtonEl = this.el.querySelector("#s_donation_amount_input");
        if (customButtonEl) {
            this.registerCleanup(() => { customButtonEl.style.maxWidth = "" });
            const canvasEl = document.createElement("canvas");
            const context = canvasEl.getContext("2d");
            context.font = window.getComputedStyle(customButtonEl).font;
            const width = context.measureText(customButtonEl.placeholder).width;
            customButtonEl.style.maxWidth = `${Math.ceil(width) + CUSTOM_BUTTON_EXTRA_WIDTH}px`;
        }
    }

    setBubble() {
        const bubbleEl = this.el.querySelector(".s_range_bubble");
        const val = this.rangeSliderEl.value;
        const min = this.rangeSliderEl.min || 0;
        const max = this.rangeSliderEl.max || 100;
        const newVal = Number(((val - min) * 100) / (max - min));
        const tipOffsetLow = 8 - (newVal * 0.16); // the range thumb size is 16px*16px. The '8' and the '0.16' are related to that 16px (50% and 1% of 16px)

        for (const child of bubbleEl.childNodes) {
            if (child.nodeType === 3) {
                child.nodeValue = val;
            }
        }
        // Sorta magic numbers based on size of the native UI thumb (source: https://css-tricks.com/value-bubbles-for-range-inputs/)
        bubbleEl.style.insetInlineStart = `calc(${newVal}% + (${tipOffsetLow}px))`;
    }

    /**
     * @param {Event} ev
     * @param {HTMLElement} currentTargetEl
     */
    onPrefilledClick(ev, currentTargetEl) {
        this.activeButtonEl = currentTargetEl;
        const amountInputEl = this.el.querySelector("#s_donation_amount_input");
        if (!currentTargetEl.classList.contains("s_donation_custom_btn") && amountInputEl) {
            this.el.querySelector(".o_donation_custom_btn_warning")?.classList.add("d-none");
            amountInputEl.value = "";
        }
        if (this.rangeSliderEl) {
            this.rangeSliderEl.value = this.activeButtonEl.dataset.donationValue;
            this.setBubble();
        }
    }

    /**
     * @param {Event} ev
     * @param {HTMLElement} currentTargetEl
     */
    async onDonateClick(ev, currentTargetEl) {
        this.el.querySelector(".alert-danger")?.remove();
        const donationButtonEls = this.el.querySelectorAll(".s_donation_btn");
        let amount = this.activeButtonEl ? parseFloat(this.activeButtonEl.dataset.donationValue) : 0;
        if (this.el.dataset.displayOptions && !amount) {
            if (this.rangeSliderEl) {
                amount = parseFloat(this.rangeSliderEl.value);
            } else if (donationButtonEls.length) {
                amount = parseFloat(this.el.querySelector("#s_donation_amount_input")?.value);
                let errorMessage = "";
                const minAmount = parseFloat(this.el.dataset.minimumAmount || "1");
                if (!amount) {
                    errorMessage = _t("Please select or enter an amount");
                } else if (amount < minAmount) {
                    errorMessage = _t(
                        "The minimum donation amount is %(amount)s",
                        {
                            amount: formatCurrency(minAmount, this.currency.id),
                        }
                    );
                }
                if (errorMessage) {
                    const pEl = document.createElement("p");
                    pEl.classList.add("alert", "alert-danger", "o_donation_custom_btn_warning");
                    pEl.innerText = errorMessage;
                    this.insert(pEl, currentTargetEl, "beforebegin");
                    return;
                }
            }
        }
        if (!amount) {
            amount = parseFloat(this.defaultAmount);
        }

        const { productId, productTemplateId, planId } = this._getDonationProduct();

        if (!productId) {
            const pEl = document.createElement("p");
            pEl.classList.add("alert", "alert-danger");
            pEl.innerText = _t("Donation product not found.");
            this.insert(pEl, currentTargetEl, "beforebegin");
            return;
        }

        const isOnCartPage = window.location.pathname.endsWith("/shop/cart");
        if (isOnCartPage) {
            await rpc("/shop/cart/add", {
                product_template_id: productTemplateId,
                product_id: productId,
                quantity: 1,
                donation_amount: amount,
                ...(planId ? { plan_id: planId } : {}),
            });
            window.location.reload();
            return;
        }
        await this.services.cart.add(
            {
                productTemplateId: productTemplateId,
                productId: productId,
                quantity: 1,
                donation_amount: amount,
                ...(planId ? { plan_id: planId } : {}),
            },
            { isBuyNow: false, isConfigured: true },
        );
    }

    _getDonationProduct() {
        return {
            productId: this.donationInfo?.product_id,
            productTemplateId: this.donationInfo?.product_template_id,
        };
    }

    onRangeSliderInput() {
        this.activeButtonEl = null;
        this.setBubble();
    }
}

registry
    .category("public.interactions")
    .add("website_sale.donation_snippet", DonationSnippet);
