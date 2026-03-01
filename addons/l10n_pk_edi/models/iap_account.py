from requests.exceptions import HTTPError

from odoo import _, api, models
from odoo.tools import LazyTranslate
from odoo.exceptions import AccessError

from odoo.addons.iap import jsonrpc

_lt = LazyTranslate(__name__)

IAP_ERROR_MESSAGE = {
    'error_subscription': _lt("An error has occurred when trying to verify your subscription."),
    'dbuuid_not_exist': _lt("Your database UUID does not exist."),
    'not_enterprise': _lt("You do not have an Odoo Enterprise subscription."),
    'not_prod_env': _lt("Your database is not used for a production environment."),
    'not_active_db': _lt("Your database is not yet activated."),
    'limit_call_reached': _lt("You reached the call limit. Please try again in a moment."),
}

class IapAccount(models.Model):
    _inherit = 'iap.account'

    @api.model
    def _l10n_pk_connect_to_server(self, is_production, params, url_path, timeout=30):
        """Connect to Pakistan E-Invoice IAP service.

        Args:
            is_production (bool): Whether to use the production endpoint.
            params (dict): Parameters to send in the request.
            url_path (str): Endpoint path to append to the base URL.
            timeout (int, optional): Timeout in seconds. Defaults to 30.

        Returns:
            dict: Response payload from the IAP service, or an error dict.
        """

        # Ensure params is always a dict
        params = dict(params or {})
        params['is_production'] = is_production
        params['dbuuid'] = self.env['ir.config_parameter'].sudo().get_str('database.uuid')
        iap_endpoint = self.env.ref('l10n_pk_edi.l10n_pk_edi_iap_endpoint').value
        if iap_endpoint:
            request_url = "%s%s" % (iap_endpoint, url_path)
        try:
            result = jsonrpc(request_url, params=params, timeout=timeout)
            if isinstance(result, dict) and result.get('error') in IAP_ERROR_MESSAGE:
                error = result['error']
                return self.env['account.move']._l10n_pk_edi_compose_error_response(
                    error.upper(),
                    self.env._(IAP_ERROR_MESSAGE[error]),
                )
            return result
        except HTTPError as e:
            if e.response is not None and e.response.status_code == 404:
                raise AccessError(_("Could not connect to the FBR service. Try Again Later")) from e
            raise AccessError(_("Could not connect to the FBR service: %s", e)) from e
        except AccessError:
            return self.env['account.move']._l10n_pk_edi_compose_error_response(
                'CONNECTION_ERROR',
                (self.env._('Access denied while connecting to the E-invoice service. Please check your credentials or try again in a moment.')),
            )
