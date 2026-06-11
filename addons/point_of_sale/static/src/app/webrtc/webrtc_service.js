import { debounce } from "@web/core/utils/timing";
import { registry } from "@web/core/registry";
import { session } from "@web/session";
import { WebRtcPeer } from "./webrtc_peer";
import { webrtcMessageHandlers } from "./webrtc_customer_display";
import { uuidv4 } from "@point_of_sale/utils";

export class WebRtcService {
    static serviceDependencies = ["orm", "bus_service"];

    constructor(env, deps) {
        this.env = env;
        this.orm = deps.orm;
        this.bus = deps.bus_service;
        this.configId = odoo.pos_config_id || session.config_id;
        this.group = odoo.screen_type || session.screen_type;
        this.STUN = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
        this.id = uuidv4();

        this.connections = new Map();
        this._registry = new Map();
        this._queue = [];

        this.debounceSendMessages = debounce(this._flush.bind(this), 300);
        this.ready = this._init();
    }

    getDebugId(peerId) {
        return peerId.split("-")[0];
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
        this._queue.push({ action, args, options });
    }

    sendToAll(messages) {
        const payload = { type: "batch", messages };
        this.connections.forEach((peer) => peer.send(payload));
    }

    sendToGroup(group, messages) {
        const payload = { type: "batch", messages };
        this.connections.forEach((peer) => {
            if (peer.group === group) {
                peer.send(payload);
            }
        });
    }

    sendToPeer(peerId, messages) {
        const payload = { type: "batch", messages };
        this.connections.get(peerId)?.send(payload);
    }

    onPeerConnected(fn) {
        this._onConnectedCallback = fn;
    }

    onSnapshot(fn) {
        this._onSnapshotCallback = fn;
    }

    sendSnapshot(peerId, payload) {
        this.connections.get(peerId)?.send({ type: "snapshot", payload });
    }

    async reAnnounce() {
        await this.orm.call("pos.config", "webrtc_announce", [this.configId, this.id, this.group]);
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

        const batches = this._queue.reduce((acc, msg) => {
            const options = msg.options || {};
            const group = options.group || "all";
            acc[group] = acc[group] || [];
            acc[group].push(msg);
            return acc;
        }, {});

        this._queue = [];

        Object.entries(batches).forEach(([group, messages]) => {
            const mergedMessages = this._mergeMessages(messages);

            if (group === "all") {
                this.sendToAll(mergedMessages);
            } else {
                this.sendToGroup(group, mergedMessages);
            }
        });
    }

    _mergeMessages(messages) {
        const syncMessages = [];
        const otherMessages = [];

        for (const msg of messages) {
            if (msg.action === "sync") {
                syncMessages.push(msg);
            } else {
                otherMessages.push({ action: msg.action, args: msg.args });
            }
        }

        if (!syncMessages.length) {
            return otherMessages;
        }

        const syncPayload = syncMessages.reduce((acc, msg) => {
            acc.push(msg.args[0]);
            return acc;
        }, []);
        return [{ action: "sync", args: [syncPayload] }, ...otherMessages];
    }

    // ─── Init ─────────────────────────────────────────────────────────────────

    async _init() {
        this._populateRegistry();
        await this._announce();
        return this;
    }

    _populateRegistry() {
        Object.entries(webrtcMessageHandlers).forEach(([name, fn]) => {
            this.register(name, fn);
        });
    }

    async _announce() {
        const result = await this.orm.call("pos.config", "webrtc_announce", [
            this.configId,
            this.id,
            this.group,
        ]);
        this.id = result.uuid;

        this.bus.addChannel(result.bus_channel);
        this.bus.subscribe(`${result.bus_channel}-WEBRTC_PEER_ANNOUNCE`, (payload) => {
            if (payload.peer_id !== this.id) {
                this._initiateConnection(payload.peer_id, payload.peer_group);
            }
        });
        this.bus.subscribe(`${result.bus_channel}-WEBRTC_SIGNAL`, (payload) => {
            this._handleSignal(payload);
        });

        this._startHeartbeat();
    }

    async _initiateConnection(peerId, peerGroup, retryCount = 0) {
        if (this.connections.has(peerId)) {
            this._closeConnection(peerId);
        }

        const pc = new RTCPeerConnection(this.STUN);
        const channel = pc.createDataChannel("webrtc");

        const peer = this._addPeer(peerId, { pc, channel, group: peerGroup });
        peer.retryCount = retryCount;
        if (retryCount > 0) {
            peer.wasConnected = true;
        }

        this._setupChannel(channel, peerId);
        this._setupPeerConnection(pc, peerId);

        try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await this._signal(peerId, {
                type: "offer",
                sdp: pc.localDescription,
                group: this.group,
            });
        } catch {
            // Signal failed (e.g. offline) — remove the half-open entry so
            // the heartbeat or a future re-announce can retry cleanly.
            this._closeConnection(peerId);
        }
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
        channel.onclose = (args) => this._onChannelClose(peerId, args);
        channel.onmessage = ({ data }) => this._onChannelMessage(peerId, data);
    }

    _onChannelOpen(peerId) {
        console.log(
            `WEBRTC channel open ${this.getDebugId(this.id)} <--> ${this.getDebugId(peerId)}`
        );
        const peer = this.connections.get(peerId);
        if (peer) {
            peer.wasConnected = true;
            peer.retryCount = 0;
            this._onConnectedCallback?.(peerId);
        }
    }

    _onChannelClose(peerId, args) {
        console.log(
            `WEBRTC channel closed ${this.getDebugId(this.id)} <--> ${this.getDebugId(peerId)}`,
            args
        );
        this._closeConnection(peerId);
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
            case "snapshot":
                this._onSnapshotCallback?.(from, payload.payload);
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
        console.log(`${this.getDebugId(this.id)} <-- PING from ${this.getDebugId(from)}`);
        this.connections.get(from)?.send({ type: "pong" });
    }

    _onPong(from) {
        console.log(`${this.getDebugId(this.id)} <-- PONG from ${this.getDebugId(from)}`);
        const peer = this.connections.get(from);
        if (peer) {
            peer.lastPong = Date.now();
        }
    }

    // ─── Signaling ────────────────────────────────────────────────────────────

    async _signal(target, msg) {
        await this.orm.call("pos.config", "webrtc_signal", [
            this.configId,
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
        this._closeConnection(payload.from);

        const pc = new RTCPeerConnection(this.STUN);
        const peer = this._addPeer(payload.from, { pc, group: payload.group });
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
            console.log(`PING ${this.getDebugId(this.id)} --> ${this.getDebugId(peer.id)}`);
            peer.send({ type: "ping" });
        });
    }

    _cleanupZombies() {
        const threshold = Date.now() - WebRtcService.HEARTBEAT_INTERVAL;
        for (const [peerId, peer] of this.connections.entries()) {
            if (peer.lastPong < threshold) {
                const { wasConnected, retryCount, group } = peer;
                this._closeConnection(peerId);
                if (wasConnected) {
                    const delay =
                        retryCount === 0
                            ? 0
                            : Math.min(5_000 * Math.pow(2, retryCount - 1), 60_000);
                    setTimeout(() => {
                        if (!this.connections.has(peerId)) {
                            this._initiateConnection(peerId, group, retryCount + 1);
                        }
                    }, delay);
                }
            }
        }
    }

    // ─── Connection ──────────────────────────────────────────────────────────

    _addPeer(peerId, data) {
        const peer = new WebRtcPeer(peerId, data);
        this.connections.set(peerId, peer);
        return peer;
    }

    _closeAllConnections() {
        console.log(`${this.getDebugId(this.id)} Closing all connections...`);
        this.connections.forEach((peer) => peer.close());
        this.connections.clear();
    }

    _closeConnection(peerId) {
        console.warn(
            `${this.getDebugId(this.id)} <--> ${this.getDebugId(peerId)} connection closed`
        );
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
