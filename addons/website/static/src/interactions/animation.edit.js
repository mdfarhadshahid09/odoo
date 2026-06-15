import { Animation } from "./animation";
import { registry } from "@web/core/registry";

const AnimationEdit = (I) =>
    class extends I {
        dynamicContent = {
            ".ptpu-icon": { "t-on-click": this.ptpu },
        };

        start() {
            super.start();
            if (!this.el.classList.contains("o_animate_on_scroll")) {
                const inlineDelay = this.el.style["animation-delay"];
                if (inlineDelay && inlineDelay !== "0s") {
                    this.el.dataset.animationDelay = inlineDelay;
                    this.el.style.animationDelay = "0s";
                }
            }
            const svgNS = "http://www.w3.org/2000/svg";
            const svgElement = document.createElementNS(svgNS, "svg");
            svgElement.setAttribute("xmlns", svgNS);
            svgElement.setAttribute("height", "16px");
            svgElement.setAttribute("viewBox", "0 -960 960 960");
            svgElement.setAttribute("width", "16px");
            svgElement.classList.add("ptpu-icon");

            // Create the path element for the replay/restart icon
            const pathElement = document.createElementNS(svgNS, "path");
            pathElement.setAttribute(
                "d",
                "M360-80q-58 0-109-22t-89-60q-38-38-60-89T80-360q0-81 42-148t110-102q20-39 49.5-68.5T350-728q33-68 101-110t149-42q58 0 109 22t89 60q38 38 60 89t22 109q0 85-42 150T728-350q-20 39-49.5 68.5T610-232q-35 68-102 110T360-80Zm0-80q33 0 63.5-10t56.5-30q-58 0-109-22t-89-60q-38-38-60-89t-22-109q-20 26-30 56.5T160-360q0 42 16 78t43 63q27 27 63 43t78 16Zm120-120q33 0 64.5-10t57.5-30q-59 0-110-22.5T403-403q-38-38-60.5-89T320-602q-20 26-30 57.5T280-480q0 42 15.5 78t43.5 63q27 28 63 43.5t78 15.5Zm120-120q18 0 34.5-3t33.5-9q22-60 6.5-115.5T621-621q-38-38-93.5-53.5T412-668q-6 17-9 33.5t-3 34.5q0 42 15.5 78t43.5 63q27 28 63 43.5t78 15.5Zm160-78q20-26 30-57.5t10-64.5q0-42-15.5-78T741-741q-27-28-63-43.5T600-800q-35 0-65.5 10T478-760q59 0 110 22.5t89 60.5q38 38 60.5 89T760-478ZM600-600Z"
            );

            svgElement.appendChild(pathElement);
            this.el.appendChild(svgElement);
        }

        ptpu() {
            if (this.el.dataset.animationDelay) {
                this.el.style.animationDelay = this.el.dataset.animationDelay;
            }
            this.services.website_edit.callShared("animateOption", "forceAnimation", this.el);
        }

        destroy() {
            // We remove the "o_animate_preview" class here because it is added
            // when an animation is selected in the options, and the "Animation"
            // interaction considers it as part of the initial state. We remove
            // it here because otherwise it is added back when exiting edit
            // mode.
            this.el.classList.remove("o_animate_preview");
        }
    };

registry.category("public.interactions.edit").add("website.animation", {
    Interaction: Animation,
    mixin: AnimationEdit,
});
