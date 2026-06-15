# Part of Odoo. See LICENSE file for full copyright and licensing details.

# Routes for ECPay redirection and webhook.
PAYMENT_RETURN_ROUTE = "/payment/payu/return"
WEBHOOK_ROUTE = "/payment/payu/webhook"

# The currencies supported by PayU, in ISO 4217 format.
SUPPORTED_CURRENCIES = ["INR"]

# The codes of the payment methods to activate when PayU is activated.
DEFAULT_PAYMENT_METHOD_CODES = {
    # Primary payment methods
    "card",
    "netbanking",
    "upi",
    # Brand payment methods
    "amex",
    "mastercard",
    "rupay",
    "visa",
}

# Mapping of payment method codes to PayU codes.
PAYMENT_METHODS_MAPPING = {
    "card": "creditcard | debitcard",
    "emi_india": "emi",
    "netbanking": "netbanking",
    "paylater_india": "bnpl",
    "upi": "upi",
    "wallets_india": "cashcard",
}

PAYU_HASH_SEQUENCE = {
    'payment': 'key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5|udf6|udf7|udf8|udf9|udf10|salt',
    'webhook': 'salt|status|udf10|udf9|udf8|udf7|udf6|udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key',
}

# Mapping of transaction states to PayU payment statuses.
PAYMENT_STATUS_MAPPING = {
    'pending': ('pending',),
    'done': ('success',),
    'error': ('failure',),
}
