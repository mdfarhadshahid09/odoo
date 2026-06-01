from uuid import uuid4

from odoo import api, fields, models


class WebRTCPeer(models.Model):
    _name = "webrtc.peer"
    _description = "WebRTC Peer"

    uuid = fields.Char(string='Uuid', readonly=True, default=lambda self: str(uuid4()), copy=False)
    bus_channel = fields.Char("Bus Channel", compute="_compute_bus_channel")

    @api.depends("uuid")
    def _compute_bus_channel(self):
        for peer in self:
            peer.bus_channel = f"webrtc.peer.{peer.uuid}"
