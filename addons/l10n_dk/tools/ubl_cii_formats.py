from odoo.addons.account_edi_ubl_cii.tools.ubl_cii_formats import XML_FORMATS_METADATA


XML_FORMATS_METADATA.update({
    'oioubl_21': {
        'supported_networks': ['nemhandel'],
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['DK'],
        'module': 'l10n_dk',
        'builder_class': 'account.edi.xml.oioubl_21',
    },
})
