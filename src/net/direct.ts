// The short way from phone to phone: a WebRTC data channel. The meeting place only introduces the two. Many mobile networks do not let
// phones reach each other. For those there is a relay (TURN), which stands much nearer to both than the meeting place, if it hands out
// passes for one. And if that does not open either, the match goes on through the meeting place.
//
// Both phones learn each other's internet address this way. So it is only used in a lobby, among people who have sent each other a link.
import type { Fast, FastHost } from './wire.ts';

/** Tells a phone what its address looks like from outside. Same company as the meeting place, and nothing of the match goes there. */
const HELP: RTCIceServer = { urls: 'stun:stun.cloudflare.com:3478' };
/** Seconds for one try. After the first few there is only one now and then: the phone may have moved to a better network. */
const PATIENCE = 12,
  FEW = 4,
  SELDOM = 30;
/** Seconds between two looks at which way was chosen. */
const LOOK = 5;

export const canDirect = () => typeof RTCPeerConnection === 'function';

export class Direct implements Fast {
  private pc: RTCPeerConnection | null = null;
  private ch: RTCDataChannel | null = null;
  private lead: boolean;
  private host: FastHost;
  private ice: () => Promise<RTCIceServer[]>;
  /** The number of the try. Whatever belongs to another one is dropped. */
  private n = 0;
  private known = false;
  private later: RTCIceCandidateInit[] = [];
  private shut = false;
  private since = -99;
  private tries = 0;
  private hurry = true;
  private was = false;
  private lookAt = 0;
  relay = false;

  /** `ice` gets the passes for the relay, or nothing. It never takes long. */
  constructor(lead: boolean, host: FastHost, ice: () => Promise<RTCIceServer[]>) {
    this.lead = lead;
    this.host = host;
    this.ice = ice;
    void ice();
  }
  get open() {
    return this.ch?.readyState === 'open';
  }

  /** Whoever leads begins, and begins again when nothing has come of it. */
  tick(t: number) {
    if (this.shut) return;
    const pc = this.pc,
      dead = pc?.connectionState === 'failed' || pc?.connectionState === 'closed';
    if (this.open && !dead && !this.hurry) {
      this.was = true;
      this.tries = 0;
      this.since = t;
      if (t > this.lookAt) {
        this.lookAt = t + LOOK;
        void this.look(pc!);
      }
      return;
    }
    if (!this.lead) return;
    if (this.was) {
      this.was = false;
      this.hurry = true;
    }
    if (t - this.since < (this.hurry ? 1.5 : this.tries < FEW ? PATIENCE : SELDOM)) return;
    this.since = t;
    this.hurry = false;
    this.tries++;
    void this.go(this.n + 1, null);
  }
  /** Nothing is heard any more, or the network has changed. */
  again() {
    if (!this.lead) return;
    this.hurry = true;
    this.tries = 0;
  }

  private async go(n: number, offer: string | null) {
    this.end();
    this.n = n;
    this.known = false;
    this.later = [];
    this.relay = false;
    this.lookAt = 0;
    const more = await this.ice();
    if (this.shut || this.n !== n) return;
    const pc = (this.pc = new RTCPeerConnection({ iceServers: [HELP, ...more] }));
    // Never waits for a lost packet: wire.ts repeats what matters, and an old position is worth nothing.
    const ch = (this.ch = pc.createDataChannel('match', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }));
    ch.onmessage = e => {
      if (this.ch === ch && typeof e.data === 'string' && e.data.length < 20000) this.host.text(e.data);
    };
    ch.onopen = ch.onclose = () => {
      if (this.ch === ch) this.host.changed();
    };
    pc.onicecandidate = e => {
      if (this.pc === pc && e.candidate?.candidate) this.host.signal({ n, ice: e.candidate.candidate, mid: e.candidate.sdpMid });
    };
    try {
      if (offer !== null) {
        await pc.setRemoteDescription({ type: 'offer', sdp: offer });
        this.ready(pc);
      }
      await pc.setLocalDescription(offer === null ? await pc.createOffer() : await pc.createAnswer());
      if (this.pc === pc) this.host.signal({ n, [offer === null ? 'offer' : 'answer']: pc.localDescription!.sdp });
    } catch {
      /* the long way does it */
    }
  }

  signal(m: Record<string, unknown>) {
    const n = m.n;
    if (this.shut || !Number.isInteger(n)) return;
    if (typeof m.offer === 'string') {
      if (!this.lead && (n as number) > this.n) void this.go(n as number, m.offer);
      return;
    }
    if (n !== this.n) return;
    const pc = this.pc;
    if (typeof m.answer === 'string') {
      if (this.lead && pc)
        pc.setRemoteDescription({ type: 'answer', sdp: m.answer }).then(
          () => this.ready(pc),
          () => {},
        );
      return;
    }
    if (typeof m.ice !== 'string' || m.ice.length > 400) return;
    const c = { candidate: m.ice, sdpMid: typeof m.mid === 'string' ? m.mid : '0' };
    if (pc && this.known) void pc.addIceCandidate(c).catch(() => {});
    else if (this.later.length < 40) this.later.push(c);
  }
  /** Addresses that came before the introduction. */
  private ready(pc: RTCPeerConnection) {
    if (this.pc !== pc) return;
    this.known = true;
    for (const c of this.later.splice(0)) void pc.addIceCandidate(c).catch(() => {});
  }

  /** Which of the ways that were found is in use: straight to the other phone, or over the relay. */
  private async look(pc: RTCPeerConnection) {
    try {
      const all = new Map<string, Record<string, unknown>>();
      (await pc.getStats()).forEach((r: Record<string, unknown>) => all.set(r.id as string, r));
      if (this.pc !== pc) return;
      const list = [...all.values()],
        chosen = list.find(r => r.type === 'transport')?.selectedCandidatePairId,
        pair =
          all.get(chosen as string) ??
          list.find(r => r.type === 'candidate-pair' && (r.selected === true || (r.nominated === true && r.state === 'succeeded')));
      if (!pair) return;
      const is = [pair.localCandidateId, pair.remoteCandidateId].some(id => all.get(id as string)?.candidateType === 'relay');
      if (is !== this.relay) {
        this.relay = is;
        this.host.changed();
      }
    } catch {
      /* only for the display */
    }
  }

  send(text: string) {
    const ch = this.ch;
    if (ch?.readyState !== 'open' || ch.bufferedAmount > 30000) return;
    try {
      ch.send(text);
    } catch {
      /* just closing */
    }
  }
  private end() {
    const { pc, ch } = this;
    this.pc = this.ch = null;
    if (ch) ch.onmessage = ch.onopen = ch.onclose = null;
    if (pc) {
      pc.onicecandidate = null;
      pc.close();
    }
  }
  close() {
    this.shut = true;
    this.end();
  }
}
