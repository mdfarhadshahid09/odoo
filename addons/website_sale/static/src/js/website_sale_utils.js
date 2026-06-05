import { createElementWithContent } from "@web/core/utils/html";

/**
 * Return the selected attribute values from the given container.
 *
 * @param {Element} container the container to look into
 */
function getSelectedAttributeValues(container) {
    return Array.from(container.querySelectorAll(
        'input.js_variant_change:checked, select.js_variant_change'
    )).map(el => parseInt(el.value));
}

/**
 * Return a record ID from a slug.
 *
 * @param {string} slug - The slug to parse.
 * @return {undefined|number} - The record ID extracted from the slug, if any.
 */
function unslug(slug) {
    if (!slug) return undefined;
    return parseInt(slug.split('-').at(-1)) || undefined;
}

/**
 * Convert the provided attribute value slugs into search params.
 *
 * @param {string[]} attributeValueSlugs - The attribute value slugs to convert.
 * @return {URLSearchParams} - The search params representing the attribute values.
 */
function getAttributeValueParams(attributeValueSlugs) {
    const attributeValues = new Map();
    for (const slug of attributeValueSlugs) {
        // Group attribute values by attribute.
        const [attribute, attributeValue] = slug.split('/');
        const values = attributeValues.get(attribute) ?? new Set();
        values.add(attributeValue);
        attributeValues.set(attribute, values);
    }
    // Aggregate all attribute values belonging to the same attribute into a single search param.
    return new URLSearchParams(Array.from(attributeValues.entries()).map(
        ([attribute, values]) => [attribute, [...values].join(',')]
    ));
}

/**
 * Filter out any attribute value params from the provided search params.
 *
 * @param {URLSearchParams} searchParams - The search params to filter.
 * @return {URLSearchParams} - The filtered search params.
 */
function clearAttributeValueParams(searchParams) {
    return new URLSearchParams(Array.from(searchParams.entries()).filter(
        ([attribute, _]) => !unslug(attribute)
    ));
}

/**
 * Update the cart summary.
 *
 * @param {Object} data
 * @return {void}
 */
function updateCartSummary(data) {
    if (data["website_sale.shorter_cart_summary"]) {
        const shorterCartSummaryEl = document.querySelector(".o_wsale_shorter_cart_summary");
        const newShorterCartSummaryEl = createElementWithContent(
            "div",
            data["website_sale.shorter_cart_summary"]
        );
        shorterCartSummaryEl.replaceWith(...newShorterCartSummaryEl.childNodes);
    }
}

/**
 * Extract text content from edit-mode DOM nodes (mostly labels) to feed OWL cart
 * components (cart lines, totals, quick reorder etc).
 *
 * Values come from server-rendered edit-mode templates and are passed as props
 * to preserve partial editability (e.g. customizable labels).
 *
 * @param {HTMLElement} root - Parent element containing edit-mode DOM
 * @param {Object<string, string>} selectors - Mapping of prop keys to CSS selectors
 * @returns {Object<string, string>} Extracted text values
 */
function extractEditModeText(root, selectors) {
    const data = {};

    for (const key in selectors) {
        const node = root.querySelector(selectors[key]);
        if (node) {
            data[key] = node.textContent;
        }
    }

    return data;
}

export default {
    getSelectedAttributeValues: getSelectedAttributeValues,
    unslug: unslug,
    getAttributeValueParams: getAttributeValueParams,
    clearAttributeValueParams: clearAttributeValueParams,
    extractEditModeText: extractEditModeText,
    updateCartSummary: updateCartSummary,
};
