from odoo.addons.account_edi_ubl_cii.tools.ubl_cii_formats import XML_FORMATS_METADATA


XML_FORMATS_METADATA.update({
    'ubl_gr': {
        'supported_networks': ['peppol'],
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['GR'],
        'module': 'l10n_gr_edi',
        'builder_class': 'account.edi.xml.ubl_gr',
    },
})
