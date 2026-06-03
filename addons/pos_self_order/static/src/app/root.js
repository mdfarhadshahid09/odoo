import { mount, proxy } from "@odoo/owl";
import { Loader } from "@point_of_sale/app/components/loader/loader";
import { getTemplate } from "@web/core/templates";
import { mountComponent } from "@web/env";
import { selfOrderIndex as Index } from "./self_order_index";

mountComponent(Index, () => document.body, {
    name: "Odoo Point of Sale: Self order",
}).catch((err) => {
    const loader = proxy({ isShown: true, error: err });
    mount(Loader, document.body, {
        getTemplate,
        props: { loader },
        translatableAttributes: ["data-tooltip"],
        translateFn: (s) => s,
    });
    console.log(err);
});
