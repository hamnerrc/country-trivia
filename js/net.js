// Peer-to-peer networking over WebRTC (PeerJS). No server of our own: PeerJS's free public
// broker only introduces the browsers, then the host's browser runs the game.
//
// Host:   new HostLink(code, handlers)   -> clients connect to peer id `terra-<code>`
// Client: new ClientLink(code, handlers)
// Messages are plain JSON objects.

const PREFIX = 'terra-v1-';
const PEER_OPTS = {
    debug: 1,
    config: {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' },
        ],
    },
};

export function makeRoomCode() {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: easy to read aloud
    let s = '';
    for (let i = 0; i < 5; i++) s += letters[Math.floor(Math.random() * letters.length)];
    return s;
}

function describe(err) {
    const t = err?.type || '';
    if (t === 'unavailable-id') return 'That room code is already in use.';
    if (t === 'peer-unavailable') return 'No room with that code. Check the code and that the host is still online.';
    if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed')
        return 'Could not reach the matchmaking server. Check your connection and try again.';
    if (t === 'browser-incompatible') return 'This browser does not support WebRTC.';
    return err?.message || String(err);
}

export class HostLink {
    constructor(code, { onOpen, onMessage, onLeave, onError }) {
        this.code = code;
        this.conns = new Map(); // peerId -> DataConnection
        this.peer = new Peer(PREFIX + code, PEER_OPTS);
        this.peer.on('open', () => onOpen?.());
        this.peer.on('error', e => onError?.(describe(e), e));
        this.peer.on('disconnected', () => {
            // lost the broker (not the players): try to stay reachable for new joiners
            if (!this.closed) setTimeout(() => !this.closed && this.peer.reconnect(), 1500);
        });
        this.peer.on('connection', conn => {
            conn.on('open', () => this.conns.set(conn.peer, conn));
            conn.on('data', msg => onMessage?.(conn.peer, msg));
            const gone = () => {
                if (this.conns.get(conn.peer) === conn) {
                    this.conns.delete(conn.peer);
                    onLeave?.(conn.peer);
                }
            };
            conn.on('close', gone);
            conn.on('error', gone);
        });
    }

    send(peerId, msg) {
        const c = this.conns.get(peerId);
        if (c && c.open) c.send(msg);
    }

    close() {
        this.closed = true;
        this.peer.destroy();
    }
}

export class ClientLink {
    constructor(code, { onOpen, onMessage, onClose, onError }) {
        this.code = code;
        this.peer = new Peer(PEER_OPTS);
        this.peer.on('error', e => onError?.(describe(e), e));
        this.peer.on('open', () => {
            const conn = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
            this.conn = conn;
            const timer = setTimeout(() => {
                if (!conn.open) onError?.('Timed out connecting to the host. Their network may block peer-to-peer connections.');
            }, 15000);
            conn.on('open', () => { clearTimeout(timer); onOpen?.(); });
            conn.on('data', msg => onMessage?.(msg));
            conn.on('close', () => !this.closed && onClose?.());
            conn.on('error', e => onError?.(describe(e), e));
        });
    }

    send(msg) {
        if (this.conn?.open) this.conn.send(msg);
    }

    close() {
        this.closed = true;
        this.peer.destroy();
    }
}
