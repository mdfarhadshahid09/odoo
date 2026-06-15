import { expect } from "@odoo/hoot";
import { mountWithCleanup, patchWithCleanup } from "@web/../tests/web_test_helpers";
import { CustomerDisplay } from "@point_of_sale/customer_display/customer_display";
import { CustomerDisplayService } from "@point_of_sale/customer_display/customer_display_service";
import { setupPosEnv } from "../utils";

export class CustomerDisplayAssertions {
    static hasOrderLine = ({
        productName,
        price,
        quantity,
        priceUnit,
        withClass = "",
        withoutClass,
    }) => {
        let trigger = `li.o_customer_display_orderline${withClass}`;
        if (withoutClass) {
            trigger += `:not(${withoutClass})`;
        }
        if (productName) {
            trigger += `:has(.product-name:contains(${productName}))`;
        }
        if (price) {
            trigger += `:has(.product-price:contains(${price}))`;
        }
        if (quantity) {
            trigger += `:has(.qty:contains("${quantity}"))`;
        }
        if (priceUnit) {
            trigger += `:has(.price-per-unit:contains("${priceUnit}"))`;
        }
        expect(trigger).toHaveCount(1);
    };
    static hasPaymentLine = (name, amount) =>
        expect(`div.row:has(div:contains('${name}')):has(div:contains('${amount}'))`).toHaveCount(
            1
        );

    static hasOrderlineCount = (count) => {
        expect("li.o_customer_display_orderline").toHaveCount(count);
    };

    static checkWelcome = () => expect("h1:contains('Welcome.')").toHaveCount(1);
    static checkThankyou = () => expect("h1:contains('Thank you.')").toHaveCount(1);
    static checkScreenSaver = () => expect("div.login-overlay").toHaveCount(1);
}

export const setupCustomerDisplay = async () => {
    patchWithCleanup(CustomerDisplayService.prototype, {
        send(payload) {
            const payloadStr = JSON.stringify(payload);
            this._onDataReceived(payloadStr);
        },
    });
    const store = await setupPosEnv();
    store.router.state.current = "ProductScreen";
    await mountWithCleanup(CustomerDisplay);

    const order = store.addNewOrder();
    store.setOrder(order);
    CustomerDisplayAssertions.checkWelcome();
    return [store, order];
};
