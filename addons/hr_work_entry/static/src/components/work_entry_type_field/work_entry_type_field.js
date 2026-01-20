import { registry } from "@web/core/registry";
import { buildM2OFieldDescription, Many2OneField } from "@web/views/fields/many2one/many2one_field";
import { Many2One } from "@web/views/fields/many2one/many2one";

export class WorkEntryTypeMany2One extends Many2One {
    /**
     * @override
     */
    get many2XAutocompleteProps() {
        const props = super.many2XAutocompleteProps;
        return {
            ...props,
            update: async (records) => {
                let record = records?.[0];
                if (
                    record?.id &&
                    (record.display_name === undefined ||
                        record.display_code === undefined ||
                        record.color === undefined)
                ) {
                    [record] = await this.orm.read(
                        this.props.relation,
                        [record.id],
                        ["display_name", "display_code", "color"]
                    );
                }
                return this.update(record || false);
            },
        };
    }
}

export class Many2OneWorkEntryTypeField extends Many2OneField {
    static template = "hr_work_entry.Many2OneWorkEntryTypeField";
    static components = {
        ...Many2OneField.components,
        Many2One: WorkEntryTypeMany2One,
    };

    get data() {
        const recordData = this.props.record.data;
        return recordData.work_entry_type_id.color != null
            ? recordData.work_entry_type_id
            : recordData;
    }

    get m2oProps() {
        const props = super.m2oProps;
        return {
            ...props,
            specification: { display_code: 1, color: 1 },
        };
    }
}

export const many2OneWorkEntryTypeField = {
    ...buildM2OFieldDescription(Many2OneWorkEntryTypeField),
    fieldDependencies: [
        { name: "display_code", type: "char" },
        { name: "color", type: "char" },
    ],
};

registry.category("fields").add("many2one_work_entry_type", many2OneWorkEntryTypeField);
