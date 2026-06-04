from odoo.addons.account.models.company import PEPPOL_DEFAULT_COUNTRIES


XML_FORMATS_METADATA = {
    'facturx': {
        'supported_networks': None,
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['FR'],
        'module': 'account_edi_ubl_cii',
        'builder_class': 'account.edi.xml.cii',
    },
    'zugferd': {
        'supported_networks': None,
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['DE'],
        'module': 'account_edi_ubl_cii',
        'builder_class': 'account.edi.xml.cii',
    },
    'xrechnung': {
        # Used to invoice German government/public entities.
        'sequence': 200,
        'supported_networks': ['peppol'],
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['DE'],
        'module': 'account_edi_ubl_cii',
        'builder_class': 'account.edi.xml.ubl_de',
    },
    'ubl_bis3': {
        'sequence': 200,  # other local formats take precedence if any
        'supported_networks': ['peppol'],
        'process_types': ['billing', 'selfbilling'],
        'document_types': ['invoice', 'credit_note'],
        'countries': list(PEPPOL_DEFAULT_COUNTRIES),
        'module': 'account_edi_ubl_cii',
        'builder_class': 'account.edi.xml.ubl_bis3',
        'embed_attachments': True,
    },
    'nlcius': {
        'supported_networks': ['peppol'],
        'process_types': ['billing', 'selfbilling'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['NL'],
        'module': 'account_edi_ubl_cii',
        'builder_class': 'account.edi.xml.ubl_nl',
    },
    'ubl_a_nz': {
        # Peppol-valid format but not yet possible to send to Odoo's Access Point.
        'supported_networks': None,
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['NZ', 'AU'],
        'module': 'account_edi_ubl_cii',
        'builder_class': 'account.edi.xml.ubl_a_nz',
    },
    'ubl_sg': {
        # Peppol-valid format but not yet possible to send to Odoo's Access Point.
        'supported_networks': None,
        'process_types': ['billing'],
        'document_types': ['invoice', 'credit_note'],
        'countries': ['SG'],
        'module': 'account_edi_ubl_cii',
        'builder_class': 'account.edi.xml.ubl_sg',
    },
}
