from odoo.addons.account_edi_ubl_cii.tools.ubl_cii_formats import XML_FORMATS_METADATA


XML_FORMATS_METADATA.update({
    'ciusro': {
        'supported_networks': None,
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['RO'],
        'module': 'l10n_ro_edi',
        'builder_class': 'account.edi.xml.ubl_ro',
    },
})
