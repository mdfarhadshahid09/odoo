import { expect, test } from "@odoo/hoot";
import {
    contains,
    defineModels,
    models,
    onRpc,
    patchWithCleanup,
} from "@web/../tests/web_test_helpers";
import {
    defineWebsiteModels,
    setupWebsiteBuilder,
} from "@website/../tests/builder/website_helpers";
import { CustomizeWebsitePlugin } from "@website/builder/plugins/customize_website_plugin";

defineWebsiteModels();

test("change bootstrap border radius values in the theme tab of website builder", async () => {
    const variables = {};
    class WebsiteAssets extends models.Model {
        _name = "website.assets";
        make_scss_customization(location, changes) {
            for (const [variable, value] of Object.entries(changes)) {
                variables[variable] = value;
            }
        }
    }
    defineModels([WebsiteAssets]);
    onRpc("/website/theme_customize_bundle_reload", async (request) => {
        expect.step("asset reload");
        return "";
    });
    patchWithCleanup(CustomizeWebsitePlugin.prototype, {
        getWebsiteVariableValue(variable) {
            return variables[variable] || "";
        },
    });
    await setupWebsiteBuilder("");
    await contains("#theme-tab").click();

    // Change the border-radius variable and check that the dependent variables are updated
    // accordingly
    await contains("[data-action-id='customizeBorderRadiusVariable'] input[type='number']").edit(
        10
    );
    expect.waitForSteps(["asset reload"]);

    expect("[data-action-id='customizeBorderRadiusVariable'] input[type='number']").toHaveValue(10);
    await contains("div.hb-row-label:contains('Roundness')").click();
    expect("[data-action-param='border-radius-sm'] input").toHaveValue(8);

    // Change the border-radius-sm variable and check that the reset button is displayed
    await contains("[data-action-param='border-radius-sm'] input").edit(10);
    expect.waitForSteps(["asset reload"]);
    expect("button[data-action-id='resetBorderRadius']").not.toBeEmpty();

    // Change the border-radius variable again and check that border-radius-sm is not updated
    // (because it has been customized)
    await contains("[data-action-id='customizeBorderRadiusVariable'] input[type='number']").edit(
        20
    );
    expect.waitForSteps(["asset reload"]);
    expect("[data-action-param='border-radius-sm'] input").toHaveValue(10);
});
