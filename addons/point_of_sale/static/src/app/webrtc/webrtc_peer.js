export class WebRtcPeer {
    constructor(id, data) {
        this.id = id;
        this.pc = data.pc || null;
        this.channel = data.channel || null;
        this.group = data.group || null;
        this.pendingCandidates = [];
        this.lastPong = Date.now();
        this.wasConnected = false;
        this.retryCount = 0;
    }

    send(message) {
        if (this.channel?.readyState === "open") {
            this.channel.send(JSON.stringify(message));
            return true;
        }
        return false;
    }

    async addIceCandidate(candidate) {
        if (!this.pc.remoteDescription) {
            this.pendingCandidates.push(candidate);
            return;
        }
        if (this.pc.connectionState !== "closed") {
            await this.pc.addIceCandidate(candidate);
        }
    }

    async flushPendingCandidates() {
        if (!this.pendingCandidates.length) {
            return;
        }
        const pending = this.pendingCandidates;
        this.pendingCandidates = [];
        for (const candidate of pending) {
            await this.pc.addIceCandidate(candidate);
        }
    }

    close() {
        if (this.channel && this.channel.readyState !== "closed") {
            this.channel.onclose = null;
            this.channel.close();
        }
        if (this.pc && this.pc.connectionState !== "closed") {
            this.pc.onconnectionstatechange = null;
            this.pc.close();
        }
    }
}
