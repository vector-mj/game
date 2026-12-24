// For players whose network or VPN blocks direct connections. Looks like an RTCPeerConnection with one data channel,
// but its bytes go, encrypted, through the public relays that introduce players to each other. No server of our own.
import { signEvent, newKeys, eventKind } from '../vendor/net.js';

// Checked 2026-12-24: these pass on short-lived messages of 24 KB. The first five are the ones older versions of the page use.
export const RELAYS = ['nostr-01.yakihonne.com', 'relay.mostro.network', 'relay.guggero.org', 'no.str.cr', 'relay.snort.social', 'relay.primal.net', 'nostr.hifish.org', 'relay.dwadziesciajeden.pl'].map(h => 'wss://' + h);
const MOST = 20000, RESEND = 2500, IDLE = 20000, DEAD = 65000, BYE = 0xffffffff;

// ---------- the relays: every message goes to all of them, and the first copy to arrive counts ----------
const sockets = new Map(), inboxes = new Map(), seen = new Set();
const ask = (ws, topic) => ws.send(JSON.stringify(['REQ', topic, { kinds: [eventKind(topic)], '#x': [topic], since: Math.floor(Date.now() / 1000) - 60 }]));
function dial(url) {
  if (sockets.has(url) || !inboxes.size) return;
  const ws = new WebSocket(url);
  sockets.set(url, ws);
  ws.onopen = () => { for (const topic of inboxes.keys()) ask(ws, topic); };
  ws.onclose = () => { if (sockets.get(url) === ws) { sockets.delete(url); setTimeout(dial, 5000, url); } };
  ws.onmessage = ({ data }) => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    const e = m?.[0] === 'EVENT' && m[2];
    if (!e || typeof e.content !== 'string' || !inboxes.has(m[1]) || seen.has(e.id)) return;
    seen.add(e.id);
    if (seen.size > 2000) seen.delete(seen.values().next().value);
    inboxes.get(m[1])(e.content);
  };
}
const everywhere = fn => { for (const ws of sockets.values()) if (ws.readyState === 1) fn(ws); };
function listen(topic, fn) {
  inboxes.set(topic, fn);
  everywhere(ws => ask(ws, topic));
  RELAYS.forEach(dial);
}
function unlisten(topic) {
  if (!inboxes.delete(topic)) return;
  everywhere(ws => ws.send(JSON.stringify(['CLOSE', topic])));
  if (!inboxes.size) { for (const ws of sockets.values()) ws.close(); sockets.clear(); }
}

// ---------- one connection ----------
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g), h => parseInt(h, 16));
const text = s => new TextEncoder().encode(s);
const topicOf = key => 'play-' + key.slice(2, 42);
const EC = { name: 'ECDH', namedCurve: 'P-256' };

class Channel extends EventTarget {
  readyState = 'connecting'; bufferedAmount = 0; bufferedAmountLowThreshold = 0; binaryType = 'arraybuffer';
  onopen = null; onclose = null; onmessage = null; onerror = null;
  constructor(pc) { super(); this.pc = pc; }
  send(data) {
    if (this.readyState !== 'open') throw new Error('channel is not open');
    const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice() : new Uint8Array(data).slice();
    this.bufferedAmount += bytes.length;
    this.pc.queue.push(bytes);
    this.pc.push();
  }
  close() { this.pc.close(); }
}
const tell = (target, type, more) => { const e = Object.assign(new Event(type), more); target['on' + type]?.(e); target.dispatchEvent(e); };

export class RelayConnection extends EventTarget {
  localDescription = null; remoteDescription = null; signalingState = 'stable'; iceGatheringState = 'complete';
  connectionState = 'new'; iceConnectionState = 'new';
  ondatachannel = null; onnegotiationneeded = null; onicecandidate = null; onconnectionstatechange = null; ontrack = null;
  queue = []; sent = 0; got = 0; waiting = null; heard = 0; spoke = 0;

  createDataChannel() { return this.channel = new Channel(this); }
  getSenders() { return []; }
  async addIceCandidate() {}

  async setLocalDescription(d) {
    if (d?.type === 'rollback') { this.localDescription = null; this.signalingState = 'stable'; return; }
    this.pair ??= crypto.subtle.generateKey(EC, false, ['deriveKey']);
    this.mine ??= hex(new Uint8Array(await crypto.subtle.exportKey('raw', (await this.pair).publicKey)));
    const type = this.signalingState === 'have-remote-offer' ? 'answer' : 'offer';
    // the library ties each player's proof of identity to the fingerprint line, so nobody in between can swap the key
    this.localDescription = { type, sdp: `v=0\r\na=fingerprint:${this.mine}\r\n` };
    this.signalingState = type === 'offer' ? 'have-local-offer' : 'stable';
    if (type === 'answer') await this.start();
  }
  async setRemoteDescription({ type, sdp }) {
    const key = /^a=fingerprint:(04[0-9a-f]{128})\r?$/m.exec(sdp)?.[1];
    if (!key) throw new Error('not a relay description');
    this.theirs = key;
    this.remoteDescription = { type, sdp };
    this.signalingState = type === 'offer' ? 'have-remote-offer' : 'stable';
    if (type === 'answer') await this.start();
  }

  async start() {
    if (this.key || this.connectionState === 'closed') return;
    const theirs = await crypto.subtle.importKey('raw', unhex(this.theirs), EC, false, []);
    this.key = await crypto.subtle.deriveKey({ name: 'ECDH', public: theirs }, (await this.pair).privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    if (this.connectionState === 'closed') return;
    this.signer = newKeys();
    this.heard = Date.now();
    this.become('connecting');
    listen(topicOf(this.mine), content => this.receive(content).catch(() => {})); // not from them, or damaged
    this.clock = setInterval(() => this.tick(), 500);
    this.push(true);
  }
  become(state) {
    this.connectionState = this.iceConnectionState = state;
    tell(this, 'connectionstatechange');
  }

  // One packet at a time: the next goes out when this one is confirmed, with everything queued since.
  push(empty = false) {
    if (!this.key || this.waiting || this.connectionState === 'closed' || !(empty || this.queue.length)) return;
    const frames = [];
    let size = 0;
    while (this.queue.length && (!size || size + this.queue[0].length + 4 <= MOST)) { const f = this.queue.shift(); frames.push(f); size += f.length + 4; }
    this.waiting = { n: ++this.sent, frames, size };
    this.post(this.waiting);
  }
  // packet: its number (0: only a confirmation), the last number received, then frames, each after its length
  async post({ n, frames = [], size = 0 }) {
    this.spoke = Date.now();
    const plain = new Uint8Array(8 + size), at = new DataView(plain.buffer), iv = crypto.getRandomValues(new Uint8Array(12));
    at.setUint32(0, n); at.setUint32(4, this.got);
    let i = 8;
    for (const f of frames) { at.setUint32(i, f.length); plain.set(f, i + 4); i += 4 + f.length; }
    const topic = topicOf(this.theirs), sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text(topic) }, this.key, plain));
    let s = '';
    for (const b of iv) s += String.fromCharCode(b);
    for (const b of sealed) s += String.fromCharCode(b);
    const event = await signEvent(topic, btoa(s), this.signer);
    everywhere(ws => ws.send(event));
  }
  async receive(content) {
    const all = Uint8Array.from(atob(content), c => c.charCodeAt(0));
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: text(topicOf(this.mine)) }, this.key, all.subarray(12)));
    if (this.connectionState === 'closed') return;
    const at = new DataView(plain.buffer), n = at.getUint32(0), upTo = at.getUint32(4);
    if (n === BYE) return this.close(false);
    this.heard = Date.now();
    this.open();
    if (this.waiting && upTo >= this.waiting.n) {
      this.channel.bufferedAmount -= this.waiting.frames.reduce((sum, f) => sum + f.length, 0);
      this.waiting = null;
      if (this.channel.bufferedAmount <= this.channel.bufferedAmountLowThreshold) tell(this.channel, 'bufferedamountlow');
    }
    if (n === this.got + 1) {
      this.got = n;
      for (let i = 8; i < plain.length;) { const size = at.getUint32(i); tell(this.channel, 'message', { data: plain.slice(i + 4, i + 4 + size).buffer }); i += 4 + size; }
    }
    const before = this.sent;
    this.push();
    if (n && this.sent === before) this.post({ n: 0 }); // a new packet already confirms it
  }
  open() {
    if (this.connectionState !== 'connecting') return;
    this.become('connected');
    if (!this.channel) { this.createDataChannel(); tell(this, 'datachannel', { channel: this.channel }); }
    this.channel.readyState = 'open';
    tell(this.channel, 'open');
  }
  tick() {
    const now = Date.now();
    if (now - this.heard > DEAD) return this.close();
    if (this.waiting) { if (now - this.spoke > RESEND) this.post(this.waiting); } else if (now - this.spoke > IDLE) this.push(true); // has to be answered, so it shows they're there
  }
  close(bye = true) {
    if (this.connectionState === 'closed') return;
    clearInterval(this.clock);
    if (bye && this.key) this.post({ n: BYE }).catch(() => {}).then(() => unlisten(topicOf(this.mine)));
    else if (this.key) unlisten(topicOf(this.mine));
    this.become('closed');
    if (this.channel) { this.channel.readyState = 'closed'; tell(this.channel, 'close'); }
  }
}
