import logging
import requests

from odoo.addons.google_account.controllers.main import GoogleAuth
from odoo.addons.google_account.models.google_service import TIMEOUT

_logger = logging.getLogger(__name__)


class GoogleCalendarAuthController(GoogleAuth):

    def _post_google_auth_success_hook(self, token):
        if email := self._get_email_from_google(token):
            self.env.user.res_users_settings_id.sudo().google_account_email = email

    def _get_email_from_google(self, token, timeout=TIMEOUT):
        headers = {'Content-type': 'application/json'}
        params = {'access_token': token}
        url = '/oauth2/v2/userinfo'
        try:
            status, mail_info, _ = self.env['google.service']._do_request(url, params, headers, method='GET', timeout=timeout)
            if status == 200:
                return mail_info['email']
        except requests.exceptions.RequestException as e:
            _logger.error('Error getting google email: %s', e)
