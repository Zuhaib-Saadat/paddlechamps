// The direct way from phone to phone: a WebRTC data channel. The meeting place only introduces the two. Some mobile networks do not let
// phones reach each other; then it never opens and the match goes on through the meeting place.
//
// Both phones learn each other's internet address this way. So it is only used in a lobby, among people who have sent each other a link.
import type { Fast, FastHost } from './wire.ts';

/** Tells a phone what its address looks like from outside. Same company as the meeting place, and nothing of the match goes there. */
const HELP: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];
/** Seconds for one try, and how many there are. */
const PATIENCE = 12, TRIES = 4;

export const canDirect = () => typeof RTCPeerConnection === 'function';

export class Direct implements Fast {
  private pc: RTCPeerConnection | null = null; private ch: RTCDataChannel | null = null; private lead: boolean; private host: FastHost;
  /** The number of the try. Whatever belongs to another one is dropped. */
  private n = 0; private since = -1; private known = false; private later: RTCIceCandidateInit[] = []; private shut = false;

  constructor(lead: boolean, host: FastHost) { this.lead = lead; this.host = host; }
  get open() { return this.ch?.readyState === 'open'; }

  /** Whoever leads begins, and begins again when nothing has come of it. */
  tick(t: number) {
    if (this.shut || !this.lead) return; const dead = this.pc?.connectionState === 'failed' || this.pc?.connectionState === 'closed' || (this.pc && this.ch?.readyState === 'closed');
    if (this.open && !dead) { this.since = t; return; } if (this.pc && !dead && t - this.since < PATIENCE) return; if (this.n >= TRIES) return;
    this.since = t; this.begin(this.n + 1); const pc = this.pc!, n = this.n;
    void (async () => { try { await pc.setLocalDescription(await pc.createOffer()); if (this.pc === pc) this.host.signal({ n, offer: pc.localDescription!.sdp }); } catch { /* the long way does it */ } })();
  }

  private begin(n: number) {
    this.end(); this.n = n; this.known = false; this.later = []; const pc = this.pc = new RTCPeerConnection({ iceServers: HELP });
    // Never waits for a lost packet: wire.ts repeats what matters, and an old position is worth nothing.
    const ch = this.ch = pc.createDataChannel('match', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    ch.onmessage = e => { if (this.ch === ch && typeof e.data === 'string' && e.data.length < 20000) this.host.text(e.data); }; ch.onopen = ch.onclose = () => { if (this.ch === ch) this.host.changed(); };
    pc.onicecandidate = e => { if (this.pc === pc && e.candidate?.candidate) this.host.signal({ n, ice: e.candidate.candidate, mid: e.candidate.sdpMid }); };
  }

  signal(m: Record<string, unknown>) {
    const n = m.n; if (this.shut || !Number.isInteger(n)) return;
    if (typeof m.offer === 'string') { if (this.lead || (n as number) <= this.n || (n as number) > TRIES) return; this.begin(n as number); const pc = this.pc!, sdp = m.offer; void (async () => { try { await pc.setRemoteDescription({ type: 'offer', sdp }); this.ready(pc); await pc.setLocalDescription(await pc.createAnswer()); if (this.pc === pc) this.host.signal({ n, answer: pc.localDescription!.sdp }); } catch { /* the long way does it */ } })(); return; }
    const pc = this.pc; if (!pc || n !== this.n) return;
    if (typeof m.answer === 'string') { if (this.lead) pc.setRemoteDescription({ type: 'answer', sdp: m.answer }).then(() => this.ready(pc), () => {}); return; }
    if (typeof m.ice !== 'string' || m.ice.length > 400) return; const c = { candidate: m.ice, sdpMid: typeof m.mid === 'string' ? m.mid : '0' };
    if (this.known) void pc.addIceCandidate(c).catch(() => {}); else if (this.later.length < 40) this.later.push(c);
  }
  /** Addresses that came before the introduction. */
  private ready(pc: RTCPeerConnection) { if (this.pc !== pc) return; this.known = true; for (const c of this.later.splice(0)) void pc.addIceCandidate(c).catch(() => {}); }

  send(text: string) { const ch = this.ch; if (ch?.readyState !== 'open' || ch.bufferedAmount > 30000) return; try { ch.send(text); } catch { /* just closing */ } }
  private end() { const { pc, ch } = this; this.pc = this.ch = null; if (ch) ch.onmessage = ch.onopen = ch.onclose = null; if (pc) { pc.onicecandidate = null; pc.close(); } }
  close() { this.shut = true; this.end(); }
}
