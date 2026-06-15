# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.tools import LazyTranslate

_lt = LazyTranslate(__name__)

# The codes of the payment methods to activate when Redsys is activated.
DEFAULT_PAYMENT_METHOD_CODES = {
    # Primary payment methods
    'card',
    'bizum',
    # Brand payment methods
    'visa',
    'mastercard',
    'amex',
    'diners',
    'jcb',
}

# Mapping of payment method codes to Redsys codes.
PAYMENT_METHODS_MAPPING = {
    'bizum': 'z',
    'card': 'C',
    'visa': '1',
    'mastercard': '2',
    'amex': '8',
    'diners': '6',
    'jcb': '9',
}

# Mapping of transaction states to Redsys payment statuses.
# See https://pagosonline.redsys.es/desarrolladores-inicio/integrate-con-nosotros/parametros-de-entrada-y-salida/.
PAYMENT_STATUS_MAPPING = {
    'done': tuple(f'{i:04}' for i in range(100)) + ('400', '900'),  # From 0000 to 0099, 400 and 900
    'cancel': (
        '9915',
    ),
    'error': (
        '101',
        '102',
        '106',
        '125',
        '129',
        '172',
        '173',
        '174',
        '180',
        '184',
        '190',
        '191',
        '195',
        '202',
        '904',
        '909',
        '913',
        '944',
        '950',
        '9912',
        '912',
        '9064',
        '9078',
        '9093',
        '9094',
        '9104',
        '9218',
        '9253',
        '9256',
        '9257',
        '9261',
        '9997',
        '9998',
        '9999',
    ),
}

# Mapping of Redsys response codes to human-readable error messages.
# Only covers canceled and error states; successful codes (0000-0099, 400, 900) are excluded.
# See https://pagosonline.redsys.es/desarrolladores-inicio/integrate-con-nosotros/parametros-de-entrada-y-salida/#tablepress-11_wrapper
ERROR_MESSAGE_MAPPING = {
    # Cancel
    "9915": "Payment cancelled by user request",

    # Errors
    "101": _lt("Expired card, do not retry"),
    "102": _lt("Invalid card, do not retry"),
    "104": _lt("Operation not allowed for this card, contact the card issuer"),
    "106": _lt("PIN attempts exceeded"),
    "107": _lt("Contact the card issuer"),
    "110": _lt("Amount not allowed for this operation, contact the card issuer"),
    "112": _lt("Mandatory PIN required"),
    "114": _lt("Card cannot be used for this operation, contact the card issuer"),
    "115": _lt("Invalid card, do not retry"),
    "116": _lt("Insufficient funds"),
    "117": _lt("Incorrect PIN"),
    "118": _lt("Card not registered, do not retry"),
    "121": _lt("Transaction limit exceeded, contact the card issuer"),
    "123": _lt("Cardholder authentication error, contact the card issuer"),
    "125": _lt("Card not effective, do not retry"),
    "126": _lt("Authentication format error, contact the card issuer"),
    "129": _lt("Invalid security code (CVV2/CVC2)"),
    "130": _lt("Currency not supported by the issuer"),
    "162": _lt("Unauthenticated transaction limit exceeded"),
    "163": _lt("Inactive card"),
    "171": _lt("Inactive card"),
    "172": _lt("Denied, do not retry"),
    "173": _lt("Denied, do not retry without updating card data"),
    "174": _lt("Denied, do not retry for 72 hours"),
    "180": _lt("Card outside the service"),
    "181": _lt("Card with debit restrictions"),
    "182": _lt("Card with credit restrictions"),
    "184": _lt("Cardholder authentication error"),
    "187": _lt("Authentication format error, contact the card issuer"),
    "190": _lt("Issuer denial without specified reason"),
    "191": _lt("Incorrect expiry date"),
    "193": _lt("Amount exceeded"),
    "195": _lt("SCA authentication required"),
    "201": _lt("Invalid card, do not retry"),
    "202": _lt("Card under transient exception or fraud suspicion, card withdrawal required"),
    "204": _lt("Operation not allowed for this card/terminal"),
    "206": _lt("PIN attempts exceeded, do not retry"),
    "290": _lt("Denial without specified reason"),
    "904": _lt("Merchant not registered in FUC"),
    "909": _lt("System error"),
    "912": _lt("Issuer unavailable"),
    "913": _lt("Duplicate order"),
    "940": _lt("Transaction previously cancelled"),
    "941": _lt("Original authorization transaction denied"),
    "944": _lt("Incorrect session"),
    "945": _lt("Duplicate system transaction reference"),
    "950": _lt("Refund operation not allowed"),
    "965": _lt("Violation of existing rules"),
    "9064": _lt("Incorrect number of card digits"),
    "9078": _lt("Operation type not allowed for this card"),
    "9093": _lt("Card does not exist"),
    "9094": _lt("International server rejection"),
    "9104": _lt("Merchant with secure cardholder and cardholder without secure purchase key"),
    "9218": _lt("Merchant does not allow secure operations via entry/operations"),
    "9253": _lt("Card fails check-digit validation"),
    "9256": _lt("Merchant cannot perform pre-authorizations"),
    "9257": _lt("This card does not support pre-authorization operations"),
    "9261": _lt("Operation stopped due to restriction control exceeded at SIS entry"),
    "9997": _lt("Another transaction is being processed in SIS with the same card"),
    "9998": _lt("Operation in process of requesting card data"),
    "9999": _lt("Operation redirected to issuer for authentication"),
}
