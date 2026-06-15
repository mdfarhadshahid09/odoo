import { ResPartner } from "@mail/core/common/res_partner_model";
import { _t } from "@web/core/l10n/translation";
import { patch } from "@web/core/utils/patch";

/** @type {import("models").ResPartner} */
const resPartnerPatch = {
    /** @returns {string} */
    get outOfOfficeDateEndText() {
        if (this.main_user_id?.on_public_leave && !this.isBot) {
            return _t("On Public Holiday");
        }
        const employee = this.employee_id || this.main_user_id?.employee_id;
        return employee?.outOfOfficeDateEndText ?? "";
    },
};
patch(ResPartner.prototype, resPartnerPatch);
