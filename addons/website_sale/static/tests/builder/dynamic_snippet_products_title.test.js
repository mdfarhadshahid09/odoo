import { expect, test } from "@odoo/hoot";
import { animationFrame, click, queryOne } from "@odoo/hoot-dom";
import { defineModels, fields, models, onRpc } from "@web/../tests/web_test_helpers";
import {
    defineWebsiteModels,
    setupWebsiteBuilderWithSnippet,
} from "@website/../tests/builder/website_helpers";
import {
    DEFAULT_NUMBER_OF_ELEMENTS,
    DEFAULT_NUMBER_OF_ELEMENTS_FOR_TITLE_LEFT,
} from "@website_sale/js/website_sale_utils";

class ProductPublicCategory extends models.Model {
    name = fields.Char({ string: "Category name" });
    _records = [{ id: 1, name: "All Products" }];
}

defineWebsiteModels();
defineModels([ProductPublicCategory]);

async function clickAndWait(selector) {
    await click(selector);
    await animationFrame();
}

async function checkNumberOfElements(actionParam, dataLabel, expectedValue, snippetEl) {
    await clickAndWait(
        `[data-container-title='Products'] [data-label='${dataLabel}'] button[data-action-param*='${actionParam}']`
    );
    expect(snippetEl.dataset.numberOfElements).toBe(String(expectedValue));
}

test("dynamic snippet products: adjusts numberOfElements based on title position and content width", async () => {
    onRpc("/website/snippet/options_filters", async () => [
        {
            id: 1,
            name: "Featured Products",
            limit: 10,
            model_name: "product.product",
            help: "Show featured products",
        },
    ]);

    onRpc("/website/snippet/filter_templates", async () => [
        {
            key: "website_sale.dynamic_filter_template_product_product_products_item",
            name: "Product Item Template",
            numOfEl: "4",
        },
    ]);

    const snippetSelector = ":iframe .s_dynamic_snippet_products";
    await setupWebsiteBuilderWithSnippet("s_dynamic_snippet_products");
    expect(snippetSelector).toHaveCount(1);
    await clickAndWait(snippetSelector);
    const snippetEl = queryOne(snippetSelector);
    expect("[data-action-param='d-flex justify-content-between']").toHaveClass("active");
    await checkNumberOfElements(
        "s_dynamic_snippet_title_aside",
        "Section Title",
        DEFAULT_NUMBER_OF_ELEMENTS_FOR_TITLE_LEFT,
        snippetEl
    );
    await checkNumberOfElements(
        "container-fluid",
        "Content Width",
        DEFAULT_NUMBER_OF_ELEMENTS,
        snippetEl
    );
    await checkNumberOfElements(
        "o_container_small",
        "Content Width",
        DEFAULT_NUMBER_OF_ELEMENTS_FOR_TITLE_LEFT,
        snippetEl
    );
});
