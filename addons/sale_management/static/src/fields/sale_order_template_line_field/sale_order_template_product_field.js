import { registry } from '@web/core/registry';
import { serializeDateTime, today } from '@web/core/l10n/dates';
import { applyProduct, SaleOrderLineProductField, saleOrderLineProductField } from '@sale/js/sale_product_field';
import { ProductConfiguratorDialog } from '@sale/js/product_configurator_dialog/product_configurator_dialog';

export class SaleOrderTemplateLineProductField extends SaleOrderLineProductField {
    get isProductClickable() {
        return false;
    }

    async _openProductConfigurator(edit = false, selectedComboItems = []) {
        const templateRecord = this.props.record.model.root;
        const templateLine = this.props.record.data;
        const ptavIds = this._getVariantPtavIds(templateLine);
        let customPtavs = [];

        if (edit) {
            ptavIds.push(...this._getNoVariantPtavIds(templateLine));
            customPtavs = await this._getCustomPtavs(templateLine);
        }

        this.dialog.add(ProductConfiguratorDialog, {
            productTemplateId: templateLine.product_template_id.id,
            ptavIds: ptavIds,
            customPtavs: customPtavs,
            quantity: templateLine.product_uom_qty,
            productUOMId: templateLine.product_uom_id?.id,
            companyId: templateRecord.data.company_id?.id,
            currencyId: templateLine.currency_id?.id,
            soDate: serializeDateTime(today()),
            selectedComboItems: selectedComboItems,
            edit: edit,
            save: async (mainProduct, optionalProducts) => {
                const linesList = templateRecord.data.sale_order_template_line_ids;
                const proms = !selectedComboItems.length
                    ? [applyProduct(this.props.record, mainProduct)]
                    : [];

                for (const [i, product] of optionalProducts.entries()) {
                    const index =
                        linesList.records.indexOf(this.props.record)
                        + selectedComboItems.length
                        + i;
                    const line = await linesList.addNewRecordAtIndex(index, { mode: 'readonly' });
                    const productData = this._prepareNewLineData(line, product);
                    proms.push(applyProduct(line, productData));
                }

                await Promise.all(proms);
                this._onProductUpdate();
            },
            discard: () => {
                if (!selectedComboItems.length) {
                    templateRecord.data.sale_order_template_line_ids.delete(this.props.record);
                }
            },
            ...this._getAdditionalDialogProps(),
        });
    }
}

export const saleOrderTemplateProductField = {
    ...saleOrderLineProductField,
    component: SaleOrderTemplateLineProductField,
    fieldDependencies: [
        { name: 'is_configurable_product', type: 'boolean' },
        { name: 'product_template_attribute_value_ids', type: 'many2many' },
        { name: 'currency_id', type: 'many2one' },
        { name: 'translated_product_name', type: 'char' },
    ],
};

registry.category('fields').add('so_template_product_many2one', saleOrderTemplateProductField);
