from stdnum import get_cc_module
from stdnum.util import clean


def split_vat(vat, default_country_code=''):
    """
    Return Country Code and VAT number without country prefix.

    This method is a generic utility that:
    - Accepts a VAT number as input
    - Optionally accepts a country code that will be used,
      if it can't be find in the VAT,
      to find the appropriate normalized method compact the VAT.
    - Uses stdnum when possible for normalization
    - Falls back to simple prefix stripping

    :param vat: VAT number (string)
    :param country_code: ISO country code (string, optional)
    :return: VAT without country prefix (string) and Country Code (String)
    """
    country_code = vat and vat[:2].isalpha() and vat[:2] or default_country_code

    # Ensure country_code is a string before calling .upper().
    if not country_code:
        country_code = ''
    country_code = country_code.upper()

    if not vat or vat in {'/', 'na', 'NA'}:
        return country_code, ''

    excluded_country_codes = ['CH', 'RO', 'RS', 'SM', 'US']

    # Try stdnum normalization
    if country_code and country_code not in excluded_country_codes:
        # Some countries (e.g., 'SM') are not fully supported by stdnum VAT modules and
        # may fail normalization, so we skip compact and use simple prefix stripping.
        try:
            return country_code, get_cc_module(country_code, 'vat').compact(vat)
        except Exception:  # noqa: BLE001
            pass

    # Normalize VAT (Remove spaces, dots, and hyphens from the VAT number and convert it to uppercase)
    vat = clean(vat, ' .-').upper()

    # Fallback: strip prefix
    if country_code and vat.startswith(country_code):
        return country_code, vat[len(country_code):]

    return country_code, vat
