import { debounce } from "@web/core/utils/timing";
import { registry } from "@web/core/registry";
import { WebRtcPeer } from "./webrtc_peer";

export class WebRtcService {
    static serviceDependencies = ["orm", "bus_service", "pos"];

    constructor(env, deps) {
        this.env = env;
        this.orm = deps.orm;
        this.bus = deps.bus_service;
        this.pos = deps.pos;
        this.config = this.pos.config;
        this.STUN = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
        this.id = this.storeId || crypto.randomUUID();

        this.connections = new Map();
        this._registry = new Map();
        this._queue = [];

        this.debounceSendMessages = debounce(this._flush.bind(this), 300);
        this.ready = this._init();
    }

    get storeId() {
        return localStorage.getItem("webrtc_peer_id");
    }

    set storeId(id) {
        if (id) {
            localStorage.setItem("webrtc_peer_id", id);
        } else {
            localStorage.removeItem("webrtc_peer_id");
        }
    }

    // ─── Public API ───────────────────────────────────────────────────────────

    register(name, fn) {
        this._registry.set(name, fn);
        return this; // chainable
    }

    pushMessage(action, args = [], options = {}) {
        const fn = this._registry.get(action);
        if (!fn) {
            throw new Error(`[WebRTC] Unknown action "${action}" — register it first`);
        }
        if (options.local) {
            fn(this.id, ...args);
        }
        this._queue.push({ action, args });
    }

    sendMessages(messages) {
        const payload = { type: "batch", messages };
        this.connections.forEach((peer) => peer.send(payload));
    }

    leave() {
        this._stopHeartbeat();
        this._closeAllConnections();
    }

    // ─── Queue & flush ────────────────────────────────────────────────────────

    _flush() {
        if (this._queue.length === 0) {
            return;
        }
        const batch = [...this._queue];
        this._queue = [];
        this.sendMessages(batch);
    }

    // ─── Init ─────────────────────────────────────────────────────────────────

    async _init() {
        await this._announce();
        return this;
    }

    async _announce() {
        const result = await this.orm.call("pos.config", "webrtc_announce", [
            this.config.id,
            this.id,
        ]);
        this.id = this.storeId = result.uuid;

        this.bus.addChannel(result.bus_channel);
        this.bus.subscribe(`${result.bus_channel}-WEBRTC_PEER_ANNOUNCE`, (payload) => {
            if (payload.peer_id !== this.id) {
                this._initiateConnection(payload.peer_id);
            }
        });
        this.bus.subscribe(`${result.bus_channel}-WEBRTC_SIGNAL`, (payload) => {
            this._handleSignal(payload);
        });

        this._startHeartbeat();
    }

    async _initiateConnection(peerId) {
        const pc = new RTCPeerConnection(this.STUN);
        const channel = pc.createDataChannel("webrtc");
        this._setupChannel(channel, peerId);
        this._setupPeerConnection(pc, peerId);

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this._signal(peerId, { type: "offer", sdp: pc.localDescription });
        this._addPeer(peerId, pc, channel);
    }

    // ─── Peer connection setup ────────────────────────────────────────────────

    _setupPeerConnection(pc, peerId) {
        pc.ondatachannel = ({ channel }) => this._onDataChannel(peerId, channel);
        pc.onicecandidate = ({ candidate }) => this._onIceCandidate(peerId, candidate);
        pc.onconnectionstatechange = () =>
            this._onConnectionStateChange(peerId, pc.connectionState);
    }

    _onDataChannel(peerId, channel) {
        const peer = this.connections.get(peerId);
        if (peer) {
            peer.channel = channel;
            this._setupChannel(channel, peerId);
        }
    }

    _onIceCandidate(peerId, candidate) {
        if (candidate) {
            this._signal(peerId, { type: "ice", candidate });
        }
    }

    _onConnectionStateChange(peerId, state) {
        if (["disconnected", "failed", "closed"].includes(state)) {
            this._closeConnection(peerId);
        }
    }

    // ─── Channel setup ────────────────────────────────────────────────────────

    _setupChannel(channel, peerId) {
        channel.onopen = () => this._onChannelOpen(peerId);
        channel.onclose = () => this._onChannelClose(peerId);
        channel.onmessage = ({ data }) => this._onChannelMessage(peerId, data);
    }

    _onChannelOpen(peerId) {
        console.log(`P2P open with ${peerId}`);
    }

    _onChannelClose(peerId) {
        if (this.connections.has(peerId)) {
            this._closeConnection(peerId);
        }
        console.log(`P2P closed with ${peerId}`);
    }

    _onChannelMessage(peerId, data) {
        this._onRemoteMessage(peerId, data);
    }

    // ─── Incoming message handling ────────────────────────────────────────────────

    _onRemoteMessage(from, raw) {
        const payload = JSON.parse(raw);

        switch (payload.type) {
            case "batch":
                this._onBatch(from, payload.messages);
                break;
            case "ping":
                this._onPing(from);
                break;
            case "pong":
                this._onPong(from);
                break;
            default:
                console.error(`[WebRTC] Unknown message type "${payload.type}" from ${from}`);
        }
    }

    _onBatch(from, messages) {
        for (const { action, args } of messages) {
            const fn = this._registry.get(action);
            if (!fn) {
                console.error(`[WebRTC] Unknown action "${action}" from ${from}`);
                continue;
            }
            fn(from, ...args);
        }
    }

    _onPing(from) {
        this.connections.get(from)?.send({ type: "pong" });
    }

    _onPong(from) {
        const peer = this.connections.get(from);
        if (peer) {
            peer.lastPong = Date.now();
        }
    }

    // ─── Signaling ────────────────────────────────────────────────────────────

    async _signal(target, msg) {
        await this.orm.call("pos.config", "webrtc_signal", [
            this.config.id,
            { ...msg, to: target, from: this.id },
        ]);
    }

    async _handleSignal(payload) {
        if (payload.from === this.id || payload.to !== this.id) {
            return;
        }

        switch (payload.type) {
            case "offer":
                return this._onOffer(payload);
            case "answer":
                return this._onAnswer(payload);
            case "ice":
                return this._onIce(payload);
            default:
                console.error(`[WebRTC] Unknown signal type: ${payload.type}`);
        }
    }

    async _onOffer(payload) {
        const pc = new RTCPeerConnection(this.STUN);
        const peer = this._addPeer(payload.from, pc, null);
        this._setupPeerConnection(pc, payload.from);

        await pc.setRemoteDescription(payload.sdp);
        await peer.flushPendingCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this._signal(payload.from, { type: "answer", sdp: pc.localDescription });
    }

    async _onAnswer(payload) {
        const peer = this.connections.get(payload.from);
        if (peer?.pc?.signalingState === "have-local-offer") {
            await peer.pc.setRemoteDescription(payload.sdp);
            await peer.flushPendingCandidates();
        }
    }

    async _onIce(payload) {
        await this.connections.get(payload.from)?.addIceCandidate(payload.candidate);
    }

    // ─── Heartbeat ────────────────────────────────────────────────────────────

    static HEARTBEAT_INTERVAL = 30_000;

    _startHeartbeat() {
        this._heartbeatTimer = setInterval(() => {
            this._cleanupZombies();
            this._sendPing();
        }, WebRtcService.HEARTBEAT_INTERVAL);
    }

    _stopHeartbeat() {
        clearInterval(this._heartbeatTimer);
        this._heartbeatTimer = null;
    }

    _sendPing() {
        this.connections.forEach((peer) => {
            peer.send({ type: "ping" });
        });
    }

    _cleanupZombies() {
        const threshold = Date.now() - WebRtcService.HEARTBEAT_INTERVAL;
        for (const [peerId, peer] of this.connections.entries()) {
            if (peer.lastPong < threshold) {
                this._closeConnection(peerId);
            }
        }
    }

    // ─── Connection ──────────────────────────────────────────────────────────

    _addPeer(peerId, pc, channel) {
        const peer = new WebRtcPeer(peerId, pc, channel);
        this.connections.set(peerId, peer);
        return peer;
    }

    _closeAllConnections() {
        this.connections.forEach((peer) => peer.close());
        this.connections.clear();
    }

    _closeConnection(peerId) {
        this.connections.get(peerId)?.close();
        this.connections.delete(peerId);
    }
}

// ─── Odoo service registration ────────────────────────────────────────────────

export const webRtcService = {
    dependencies: WebRtcService.serviceDependencies,
    async start(env, deps) {
        return new WebRtcService(env, deps).ready;
    },
};

registry.category("services").add("webrtc", webRtcService);
