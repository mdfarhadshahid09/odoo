import {
    clickOnSnippet,
    insertSnippet,
    registerWebsitePreviewTour,
} from "@website/js/tours/tour_utils";

registerWebsitePreviewTour(
    "custom_popup_snippet",
    {
        edition: true,
    },
    () => [
        ...insertSnippet({ id: "s_popup", name: "Popup", groupName: "Content" }),
        ...clickOnSnippet({ id: "s_banner", name: "Banner", groupName: "Into" }),
        {
            content: "save this snippet to save later",
            trigger: ".options-container[data-container-title='Popup'] .oe_snippet_save",
            run: "click",
        },
        {
            content: "Wait for saved",
            trigger: ".o_notification .o_notification_content:contains('Saved')",
        },
        {
            content: "Hide the popup",
            trigger: ".o_we_invisible_entry i.fa-eye",
            run: "click",
        },
        {
            content: "Wait for the popup to be hidden",
            trigger: ":iframe .s_popup .modal:not(.show)",
        },
        ...insertSnippet({ customID: "s_popup", name: "Custom Popup", groupName: "Custom" }),
        {
            content: "check whether new custom popup is visible or not.",
            trigger: ":iframe section[data-snippet='s_banner']",
        },
    ]
);
