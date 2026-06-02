import { debounce } from "@web/core/utils/timing";
import { registry } from "@web/core/registry";

export class WebRtcService {
    static serviceDependencies = ["orm", "bus_service", "pos"];

    constructor(env, deps) {
        this.env = env;
        this.orm = deps.orm;
        this.bus = deps.bus_service;
        this.pos = deps.pos;
        this.config = this.pos.config;
        this.STUN = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
        this.id = null;
        this.connections = new Map(); // peerId -> { pc, channel, type }

        this._registry = new Map(); // actionName -> fn
        this._queue = []; // pending outgoing messages

        this.debounceSendMessages = debounce(this._flush.bind(this), 300);

        this.ready = this._init();
    }

    // ─── Public API ───────────────────────────────────────────────────────────

    /**
     * Register a named action callable from any peer.
     * Must be registered on all devices before any message is sent.
     * @param {string} name
     * @param {Function} fn - called as fn(from, ...args)
     */
    register(name, fn) {
        this._registry.set(name, fn);
        return this; // chainable
    }

    /**
     * Push a message to the outgoing queue.
     * Call debounceSendMessages() after to flush.
     * @param {string} action - registered action name
     * @param {Array} args - arguments passed to the action on the remote side
     * @param {Object} [options]
     * @param {boolean} [options.local=false] - also call the action locally on this device
     */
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

    /**
     * Send to all connected peers.
     * Bypasses the queue — sends immediately.
     */
    sendMessages(messages) {
        const payload = { type: "batch", messages };
        const raw = JSON.stringify(payload);

        for (const [, conn] of this.connections) {
            if (conn.channel?.readyState === "open") {
                conn.channel.send(raw);
            }
        }
    }

    /**
     * Leave the network: close all connections and notify the server.
     * Uses sendBeacon so it survives a beforeunload / page close.
     */
    leave() {
        for (const conn of this.connections.values()) {
            this._closeConnection(conn);
        }
        this.connections.clear();

        const data = JSON.stringify({
            jsonrpc: "2.0",
            method: "call",
            id: 1,
            params: {
                model: "pos.config",
                method: "webrtc_leave",
                args: [[this.config.id], this.id],
                kwargs: {},
            },
        });
        navigator.sendBeacon(
            "/web/dataset/call_kw",
            new Blob([data], { type: "application/json" })
        );
    }

    /**
     * Close all connections and clear peers on the server.
     */
    async debugClearAllPeers() {
        for (const conn of this.connections.values()) {
            this._closeConnection(conn);
        }

        this.connections.clear();
        await this.orm.call("pos.config", "webrtc_debug_clear_all_peers", [this.config.id]);
    }

    async debugGetPeers() {
        return await this.orm.call("pos.config", "webrtc_debug_get_peers", [this.config.id]);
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

    // ─── Incoming message handling ────────────────────────────────────────────────

    _onRemoteMessage(from, raw) {
        const payload = JSON.parse(raw);

        switch (payload.type) {
            case "batch":
                this._onRemoteBatch(from, payload.messages);
                break;
            default:
                console.error(`[WebRTC] Unknown message type "${payload.type}" from ${from}`);
        }
    }

    _onRemoteBatch(from, messages) {
        for (const { action, args } of messages) {
            const fn = this._registry.get(action);
            if (!fn) {
                console.error(`[WebRTC] Unknown action "${action}" from ${from}`);
                continue;
            }
            fn(from, ...args);
        }
    }

    // ─── Init ─────────────────────────────────────────────────────────────────

    async _init() {
        this.bus.subscribe("webrtc_signal", (payload) => this._handleSignal(payload));
        await this._announce();
        return this;
    }

    async _announce() {
        const storedId = localStorage.getItem("webrtc_peer_id");
        const result = await this.orm.call("pos.config", "webrtc_announce", [
            this.config.id,
            storedId,
        ]);

        this.id = result.uuid;
        localStorage.setItem("webrtc_peer_id", this.id);
        this.bus.addChannel(result.bus_channel);

        for (const peer_id of result.peers) {
            this.connections.set(peer_id, { pc: null, channel: null });
            await this._initiateConnection(peer_id);
        }
    }

    async _initiateConnection(peerId) {
        const pc = new RTCPeerConnection(this.STUN);
        const channel = pc.createDataChannel("main");
        this._setupChannel(channel, peerId);

        pc.onicecandidate = ({ candidate }) => {
            if (candidate) {
                this._signal({ type: "ice", to: peerId, candidate });
            }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this._signal({ type: "offer", to: peerId, sdp: pc.localDescription });
        this._setConnection(peerId, pc, channel);
    }

    // ─── Channel setup ────────────────────────────────────────────────────────

    _setupChannel(channel, peerId) {
        channel.onopen = () => {
            console.log(`P2P open with ${peerId}`);
        };

        channel.onclose = () => {
            this._closeConnectionByPeerId(peerId);
            console.log(`P2P closed with ${peerId}`);
        };

        channel.onmessage = ({ data }) => this._onRemoteMessage(peerId, data);
    }

    // ─── Signaling ────────────────────────────────────────────────────────────

    async _signal(msg) {
        await this.orm.call("pos.config", "webrtc_signal", [
            this.config.id,
            { ...msg, from: this.id },
        ]);
    }

    async _handleSignal(payload) {
        // TRIGGER 1 — existing peers are notified we joined, they wait for our offer
        if (payload.type === "peer-joined") {
            console.log(`[+] New peer incoming: ${payload.id}`);
        }

        // TRIGGER 2 — existing peer receives our offer
        else if (payload.type === "offer") {
            const pc = new RTCPeerConnection(this.STUN);
            this.connections.set(payload.from, { pc, channel: null });

            pc.ondatachannel = ({ channel }) => {
                const conn = this.connections.get(payload.from);
                conn.channel = channel;
                this._setupChannel(channel, payload.from);
            };

            pc.onicecandidate = ({ candidate }) => {
                if (candidate) {
                    this._signal({ type: "ice", to: payload.from, candidate });
                }
            };

            await pc.setRemoteDescription(payload.sdp);
            await this._flushPendingCandidates(payload.from);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            await this._signal({ type: "answer", to: payload.from, sdp: pc.localDescription });
        }

        // TRIGGER 3 — newcomer receives answer from existing peer
        else if (payload.type === "answer") {
            const conn = this.connections.get(payload.from);
            await conn.pc.setRemoteDescription(payload.sdp);
            await this._flushPendingCandidates(payload.from);
        }

        // TRIGGER 4 — ICE candidate from either side
        else if (payload.type === "ice") {
            const conn = this.connections.get(payload.from);
            if (conn) {
                await this._addIceCandidate(payload.from, payload.candidate);
            }
        }

        // TRIGGER 5 — a peer disconnected
        else if (payload.type === "peer-left") {
            this._closeConnectionByPeerId(payload.id);
            console.log(`[-] Peer left: ${payload.id}`);
        }

        // Fallback for unknown signal types
        else {
            console.error(`[WebRTC] Unknown signal type: ${payload.type}`);
        }
    }

    // ─── ICE candidate ───────────────────────────────────────────────────────

    async _addIceCandidate(peerId, candidate) {
        const conn = this.connections.get(peerId);

        if (!conn) {
            return;
        }

        if (!conn.pc.remoteDescription) {
            conn.pendingCandidates ??= [];
            conn.pendingCandidates.push(candidate);
            return;
        }

        await conn.pc.addIceCandidate(candidate);
    }

    async _flushPendingCandidates(peerId) {
        const conn = this.connections.get(peerId);

        if (!conn?.pendingCandidates?.length) {
            return;
        }

        for (const candidate of conn.pendingCandidates) {
            await conn.pc.addIceCandidate(candidate);
        }

        conn.pendingCandidates = [];
    }

    // ─── Connection ──────────────────────────────────────────────────────────

    _setConnection(peerId, pc, channel) {
        this.connections.set(peerId, { pc, channel, pendingCandidates: [] });
    }

    _closeConnection(conn) {
        if (!conn) {
            return;
        }

        if (conn.channel) {
            conn.channel.onclose = null; // prevent recursive close
            if (conn.channel.readyState !== "closed") {
                conn.channel.close();
            }
        }

        if (conn.pc && conn.pc.connectionState !== "closed") {
            conn.pc.close();
        }
    }

    _closeConnectionByPeerId(peerId) {
        const conn = this.connections.get(peerId);
        this._closeConnection(conn);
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
