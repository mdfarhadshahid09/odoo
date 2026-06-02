from uuid import uuid4

from odoo import api, fields, models


class WebRTCPeer(models.Model):
    _name = "webrtc.peer"
    _description = "WebRTC Peer"

    active = fields.Boolean("Active", default=True, index=True)
    uuid = fields.Char(string='Uuid', readonly=True, default=lambda self: str(uuid4()), copy=False)
    bus_channel = fields.Char("Bus Channel", compute="_compute_bus_channel")
    config_id = fields.Many2one("pos.config", required=True, ondelete="cascade")
    session_id = fields.Many2one("pos.session", required=True, ondelete="cascade")

    @api.depends("uuid")
    def _compute_bus_channel(self):
        for peer in self:
            peer.bus_channel = f"webrtc.peer.{peer.uuid}"

    @api.model
    def _unlink_inactive_peers(self):
        self.search([("active", "=", False)]).unlink()
