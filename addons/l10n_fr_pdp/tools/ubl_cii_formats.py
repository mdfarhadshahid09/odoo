from odoo.addons.account_edi_ubl_cii.tools.ubl_cii_formats import XML_FORMATS_METADATA


XML_FORMATS_METADATA.update({
    'ubl_21_fr': {
        'supported_networks': ['pdp'],
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['FR'],
        'module': 'l10n_fr_pdp',
        'builder_class': 'account.edi.xml.ubl_21_fr',
    },
})
