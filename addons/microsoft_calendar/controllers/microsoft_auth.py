import logging
import requests

from odoo.addons.microsoft_account.controllers.main import MicrosoftAuth
from odoo.addons.microsoft_account.models.microsoft_service import TIMEOUT

_logger = logging.getLogger(__name__)


class MicrosoftCalendarAuth(MicrosoftAuth):

    def _post_microsoft_auth_success_hook(self, token):
        if email := self._get_email_from_outlook(token):
            self.env.user.res_users_settings_id.sudo().microsoft_account_email = email

    def _get_email_from_outlook(self, token, timeout=TIMEOUT):
        url = '/v1.0/me'
        headers = {'Content-type': 'application/json', 'Authorization': 'Bearer %s' % token}
        try:
            status, user_info, _ = self.env["microsoft.service"]._do_request(url, {}, headers, method='GET', timeout=timeout)
            if status == 200:
                # 'mail' can be None for some accounts, fall back to userPrincipalName
                email = user_info.get('mail') or user_info.get('userPrincipalName')
                return email
        except requests.exceptions.RequestException as e:
            _logger.error('Error getting outlook email: %s', e)
