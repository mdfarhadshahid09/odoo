import { addBuilderPlugin, setupHTMLBuilder } from "@html_builder/../tests/helpers";
import { expect, test, describe } from "@odoo/hoot";
import { contains } from "@web/../tests/web_test_helpers";
import { TextEffectPlugin } from "@html_builder/plugins/font/text_effect_plugin";
import { advanceTime, animationFrame, press, queryOne, waitFor, waitForNone } from "@odoo/hoot-dom";
import { getContent, setSelection } from "@html_editor/../tests/_helpers/selection";

describe.current.tags("desktop");

test("apply preset", async () => {
    addBuilderPlugin(TextEffectPlugin);
    await setupHTMLBuilder(`<p>Text</p>`);
    const p = await waitFor(":iframe p");
    expect(":iframe p").toHaveCount(1);
    setSelection({
        anchorNode: p,
        anchorOffset: 0,
        focusNode: p,
        focusOffset: 1,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Sharp')").click();
    await waitForNone(".o_text_effect_popover");
    expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");
});

test("switch preset", async () => {
    addBuilderPlugin(TextEffectPlugin);
    await setupHTMLBuilder(`<p>Text</p>`);
    const p = await waitFor(":iframe p");
    expect(":iframe p").toHaveCount(1);
    setSelection({
        anchorNode: p,
        anchorOffset: 0,
        focusNode: p,
        focusOffset: 1,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Sharp')").click();
    await waitForNone(".o_text_effect_popover");
    expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");

    // Change text effect
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Outline')").click();
    await waitForNone(".o_text_effect_popover");
    expect(`:iframe [data-text-effect*="outline"]`).toHaveStyle("-webkit-text-stroke");
});

test("remove", async () => {
    addBuilderPlugin(TextEffectPlugin);
    const { contentEl } = await setupHTMLBuilder(`<p>Text</p>`);
    const p = await waitFor(":iframe p");
    expect(":iframe p").toHaveCount(1);
    setSelection({
        anchorNode: p,
        anchorOffset: 0,
        focusNode: p,
        focusOffset: 1,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Sharp')").click();
    await waitForNone(".o_text_effect_popover");
    expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");

    // Remove text effect
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('No Shadow')").click();
    await waitForNone(".o_text_effect_popover");
    expect(":iframe [data-text-effect]").toHaveCount(0);
    expect(getContent(contentEl)).toBe("<p>[Text]</p>");
    expect(".o-select-text-effect").not.toHaveClass("active");
});

test("remove if empty", async () => {
    addBuilderPlugin(TextEffectPlugin);
    const { getEditor } = await setupHTMLBuilder(`<p><span data-text-effect="{}">Text</span></p>`);
    const cleanedEl = getEditor().getElContent();
    expect(cleanedEl.querySelector("[data-text-effect]")).toBe(null);
});

test("custom opens the option", async () => {
    addBuilderPlugin(TextEffectPlugin);
    await setupHTMLBuilder(`<p>Text</p>`);
    const p = await waitFor(":iframe p");
    expect(":iframe p").toHaveCount(1);
    setSelection({
        anchorNode: p,
        anchorOffset: 0,
        focusNode: p,
        focusOffset: 1,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Custom')").click();
    expect(".o_text_effect_popover:contains('Text Shadow')").toHaveCount(1);
    expect(".o_text_effect_popover .dropdown-item").toHaveCount(0);
});

test("custom preset opens the option", async () => {
    addBuilderPlugin(TextEffectPlugin);
    const { getEditor } = await setupHTMLBuilder(
        `<p><span data-text-effect='{"preset":"custom","shadows":[{"shadowBlur":"4px"}]}'>Preset</span> Text</p>`
    );
    const p = await waitFor(":iframe p");
    const textNode = getEditor().editable.querySelector("p").childNodes[1];
    expect(":iframe p").toHaveCount(1);
    setSelection({
        anchorNode: textNode,
        anchorOffset: 1,
        focusNode: textNode,
        focusOffset: 5,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Custom Preset 1')").click();
    expect(".o_text_effect_popover:contains('Text Shadow')").toHaveCount(1);
    expect(".o_text_effect_popover .dropdown-item").toHaveCount(0);
    expect(p.querySelectorAll("[data-text-effect]")).toHaveLength(2);
    expect(JSON.parse(p.querySelectorAll("[data-text-effect]")[1].dataset.textEffect)).toEqual({
        preset: "custom",
        shadows: [
            {
                shadowBlur: "4px",
            },
        ],
    });
});

test("open option by default if custom", async () => {
    addBuilderPlugin(TextEffectPlugin);
    await setupHTMLBuilder(
        `<p><span data-text-effect='{"preset":"custom","shadows":[{"shadowBlur":"4px"}]}'>Text</span></p>`
    );
    const textEffectEl = await waitFor(":iframe [data-text-effect]");
    setSelection({
        anchorNode: textEffectEl.firstChild,
        anchorOffset: 0,
        focusNode: textEffectEl.firstChild,
        focusOffset: 4,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    expect(".o_text_effect_popover:contains('Text Shadow')").toHaveCount(1);
    expect(".o_text_effect_popover .dropdown-item").toHaveCount(0);
});

test("add shadow allows multiple shadows", async () => {
    addBuilderPlugin(TextEffectPlugin);
    await setupHTMLBuilder(`<p>Text</p>`);
    const p = await waitFor(":iframe p");
    expect(":iframe p").toHaveCount(1);
    setSelection({
        anchorNode: p,
        anchorOffset: 0,
        focusNode: p,
        focusOffset: 1,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Custom')").click();
    await contains(".o_text_effect_popover .fa-plus").click();
    await animationFrame();
    expect(".o_text_effect_popover [data-label='Color']").toHaveCount(2);
    expect(
        JSON.parse(queryOne(":iframe [data-text-effect]").dataset.textEffect).shadows
    ).toHaveLength(2);
});

test("delete shadow unless last", async () => {
    addBuilderPlugin(TextEffectPlugin);
    await setupHTMLBuilder(`<p>Text</p>`);
    const p = await waitFor(":iframe p");
    expect(":iframe p").toHaveCount(1);
    setSelection({
        anchorNode: p,
        anchorOffset: 0,
        focusNode: p,
        focusOffset: 1,
    });
    await contains(".oi-ellipsis-v").click();
    await contains(".o-select-text-effect").click();
    await contains(".o_text_effect_popover .dropdown-item:contains('Custom')").click();
    await contains(".o_text_effect_popover .fa-plus").click();
    await animationFrame();
    await contains(".o_text_effect_popover .fa-trash").click();
    await animationFrame();
    expect(".o_text_effect_popover [data-label='Color']").toHaveCount(1);
    expect(
        JSON.parse(queryOne(":iframe [data-text-effect]").dataset.textEffect).shadows
    ).toHaveLength(1);
    expect(queryOne(".o_text_effect_popover .fa-trash")).toHaveAttribute("disabled");
});

describe("nesting", () => {
    test("apply font size on text effect, then remove text effect should keep font size", async () => {
        addBuilderPlugin(TextEffectPlugin);
        const { contentEl } = await setupHTMLBuilder(`<p>Text</p>`);
        const p = await waitFor(":iframe p");
        expect(":iframe p").toHaveCount(1);
        setSelection({
            anchorNode: p,
            anchorOffset: 0,
            focusNode: p,
            focusOffset: 1,
        });
        await contains(".oi-ellipsis-v").click();
        await contains(".o-select-text-effect").click();
        await contains(".o_text_effect_popover .dropdown-item:contains('Sharp')").click();
        await waitForNone(".o_text_effect_popover");
        expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");

        // Apply font size
        await contains(":iframe input").click();
        await press("5");
        await press("0");
        await advanceTime(200);
        await animationFrame();
        await waitFor(":iframe span[style] span[data-text-effect]");
        const fontSizeEl = queryOne(`:iframe span[style*="font-size"]`);
        const fontSizeProperty = fontSizeEl.style.fontSize; // Current representation of 50px

        // Remove text effect
        await contains(".o-select-text-effect").click();
        await contains(".o_text_effect_popover .dropdown-item:contains('No Shadow')").click();
        await waitForNone(".o_text_effect_popover");
        expect(getContent(contentEl)).toBe(
            `<p><span class="o_rfs" style="font-size: ${fontSizeProperty};">[Text]</span></p>`
        );
    });

    test("apply text effect on font size, then remove text effect should keep font size", async () => {
        addBuilderPlugin(TextEffectPlugin);
        const { contentEl } = await setupHTMLBuilder(`<p>Text</p>`);
        const p = await waitFor(":iframe p");
        expect(":iframe p").toHaveCount(1);
        setSelection({
            anchorNode: p,
            anchorOffset: 0,
            focusNode: p,
            focusOffset: 1,
        });
        await contains(".oi-ellipsis-v").click();

        // Apply font size
        await contains(":iframe input").click();
        await press("5");
        await press("0");
        await advanceTime(200);
        await animationFrame();
        await waitFor(":iframe span[style]");
        const fontSizeEl = queryOne(":iframe span[style]");
        const fontSizeProperty = fontSizeEl.style.fontSize; // Current representation of 50px

        // Apply text effect
        await contains(".o-select-text-effect").click();
        await contains(".o_text_effect_popover .dropdown-item:contains('Sharp')").click();
        await waitForNone(".o_text_effect_popover");
        expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");
        await waitFor(":iframe span[style] span[data-text-effect]");

        // Remove text effect
        await contains(".o-select-text-effect").click();
        await contains(".o_text_effect_popover .dropdown-item:contains('No Shadow')").click();
        await waitForNone(".o_text_effect_popover");
        expect(getContent(contentEl)).toBe(
            `<p><span class="o_rfs" style="font-size: ${fontSizeProperty};">[Text]</span></p>`
        );
    });

    test("apply bold on text effect, then remove bold should keep text effect", async () => {
        addBuilderPlugin(TextEffectPlugin);
        await setupHTMLBuilder(`<p>Text</p>`);
        const p = await waitFor(":iframe p");
        expect(":iframe p").toHaveCount(1);
        setSelection({
            anchorNode: p,
            anchorOffset: 0,
            focusNode: p,
            focusOffset: 1,
        });
        await contains(".oi-ellipsis-v").click();
        await contains(".o-select-text-effect").click();
        await contains(".o_text_effect_popover .dropdown-item:contains('Sharp')").click();
        await waitForNone(".o_text_effect_popover");
        expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");

        // Apply bold
        await contains(".fa-bold").click();
        await waitFor(":iframe strong");

        // Remove bold
        await contains(".fa-bold").click();
        await waitForNone(":iframe strong");
        expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");
    });

    test("apply text effect on bold, then remove bold should keep text effect", async () => {
        addBuilderPlugin(TextEffectPlugin);
        await setupHTMLBuilder(`<p>Text</p>`);
        const p = await waitFor(":iframe p");
        expect(":iframe p").toHaveCount(1);
        setSelection({
            anchorNode: p,
            anchorOffset: 0,
            focusNode: p,
            focusOffset: 1,
        });

        // Apply bold
        await contains(".fa-bold").click();
        await waitFor(":iframe strong");

        // Apply text effect
        await contains(".oi-ellipsis-v").click();
        await contains(".o-select-text-effect").click();
        await contains(".o_text_effect_popover .dropdown-item:contains('Sharp')").click();
        await waitForNone(".o_text_effect_popover");
        expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");
        await waitFor(":iframe strong span[data-text-effect]");

        // Remove bold
        await contains(".fa-bold").click();
        await waitForNone(":iframe strong");
        expect(`:iframe [data-text-effect*="sharp"]`).toHaveStyle("text-shadow");
    });
});
