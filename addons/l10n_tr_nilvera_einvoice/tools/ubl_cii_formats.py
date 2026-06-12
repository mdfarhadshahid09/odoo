from odoo.addons.account_edi_ubl_cii.tools.ubl_cii_formats import XML_FORMATS_METADATA


XML_FORMATS_METADATA.update({
    'ubl_tr': {
        'supported_networks': None,
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['TR'],
        'module': 'l10n_tr_nilvera_einvoice',
        'builder_class': 'account.edi.xml.ubl.tr',
    },
})
