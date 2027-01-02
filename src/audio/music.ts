// Six little tunes, one per arena. Each is a loop of four bars with layers that join in as the rally gets longer.
import type { ArenaName } from '../render/arenas.ts';
import { Voices } from './voices.ts';

/** 16 steps per bar. Drums: x hit, o soft. Bass, arp: digits pick chord notes (0 the root, 3 the root an octave up). Tune: 1-7 notes of the scale, a-g an octave higher, - holds. */
interface Style {
  bpm: number;
  swing: number;
  root: number;
  minor?: boolean;
  /** Semitones above the root, one chord per bar. */
  chords: number[][];
  kick: string;
  snare: string;
  hat: string;
  extra: string;
  extraIs: 'shaker' | 'clap' | 'tom' | 'cow';
  bass: string;
  arp: string;
  tune: string[];
  voice: { chord: Voice; arp: Voice; tune: Voice; bass: Voice };
  stab: string;
}
type Voice = 'pluck' | 'mallet' | 'whistle' | 'steel' | 'brass' | 'organ' | 'synth' | 'bass' | 'sub';
const MAJOR = [0, 2, 4, 5, 7, 9, 11],
  MINOR = [0, 2, 3, 5, 7, 8, 10];

const STYLES: Record<ArenaName, Style> = {
  hall: {
    bpm: 114,
    swing: 0.16,
    root: 48,
    chords: [
      [0, 4, 7],
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
    ],
    kick: 'x.......x.......',
    snare: '....o.......o...',
    hat: 'x.o.x.o.x.o.x.o.',
    extra: '..x...x...x...x.',
    extraIs: 'shaker',
    bass: '0...2...0...2...',
    stab: '....x..x....x..x',
    arp: '0.2.3.2.1.2.3.2.',
    tune: ['3.5.a-.5.6.53...', '1.3.6-.3.5.31...', '4.6.a-.a.g.6.5..', '5.7.b-.7.a.75...'],
    voice: { chord: 'pluck', arp: 'pluck', tune: 'whistle', bass: 'bass' },
  },
  forest: {
    bpm: 108,
    swing: 0.1,
    root: 43,
    chords: [
      [0, 4, 7],
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
    ],
    kick: 'x.....x...x.....',
    snare: '........o.......',
    hat: 'o..o..o.o..o..o.',
    extra: 'x..x..x...x.x...',
    extraIs: 'tom',
    bass: '0.....0...2.....',
    stab: 'x...............',
    arp: '0.2.4.2.3.2.4.1.',
    tune: ['5--.3.5.6--.5...', '6--.5.3.a--.6...', 'a--.g.6.5--.6...', '5--.6.5.2-----..'],
    voice: { chord: 'organ', arp: 'mallet', tune: 'whistle', bass: 'bass' },
  },
  disco: {
    bpm: 120,
    swing: 0,
    root: 45,
    minor: true,
    chords: [
      [0, 3, 7],
      [8, 12, 15],
      [10, 14, 17],
      [7, 10, 14],
    ],
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    extra: '....x..x....x.x.',
    extraIs: 'clap',
    bass: '0.3.0.3.0.3.0.32',
    stab: '..x..x....x..x..',
    arp: '0123432101234321',
    tune: ['a-..5.a.c-..b.a.', 'a-..6.a.c-..b.a.', 'b-..g.b.d-..c.b.', '5-..7.b.7-..5...'],
    voice: { chord: 'synth', arp: 'synth', tune: 'synth', bass: 'sub' },
  },
  beach: {
    bpm: 100,
    swing: 0.12,
    root: 41,
    chords: [
      [0, 4, 7],
      [5, 9, 12],
      [7, 11, 14],
      [5, 9, 12],
    ],
    kick: '........x.......',
    snare: '........o.....o.',
    hat: 'x.o.x.o.x.o.x.oo',
    extra: 'x.xxx.xxx.xxx.xx',
    extraIs: 'shaker',
    bass: '0..0..2...1.0...',
    stab: '....x.......x...',
    arp: '..2...3...2...4.',
    tune: ['5.5.3.5.a-.5....', '6.6.4.6.a-.6....', '7.7.5.7.b-.a.7..', '6-.5-.4.3---....'],
    voice: { chord: 'organ', arp: 'steel', tune: 'steel', bass: 'bass' },
  },
  champs: {
    bpm: 126,
    swing: 0,
    root: 38,
    minor: true,
    chords: [
      [0, 3, 7],
      [8, 12, 15],
      [3, 7, 10],
      [10, 14, 17],
    ],
    kick: 'x..x..x.x..x..x.',
    snare: '....x.......x..o',
    hat: 'x.x.x.x.x.x.x.xx',
    extra: '....x.......x...',
    extraIs: 'clap',
    bass: '0.00.0.00.00.0.2',
    stab: 'x..x..x.....x...',
    arp: '0.2.3.4.3.2.3.4.',
    tune: ['5-.5.a--c--b.a..', 'a-.a.6--a--g.6..', '3-.5.g--c--b.g..', '7-.b.d--b--a.7..'],
    voice: { chord: 'brass', arp: 'synth', tune: 'brass', bass: 'sub' },
  },
  orbit: {
    bpm: 122,
    swing: 0,
    root: 43,
    chords: [
      [0, 4, 7],
      [4, 7, 11],
      [5, 9, 12],
      [7, 11, 14],
    ],
    kick: 'x...x...x...x.x.',
    snare: '....x.......x...',
    hat: '..o.x.o...o.x.o.',
    extra: 'x..x..x...x..x..',
    extraIs: 'shaker',
    bass: '0..0..0.3..0..2.',
    stab: 'x.....x.........',
    arp: '0.3.2.4.3.5.4.2.',
    tune: ['5-..a-..g-..c-..', 'b-..g-..e-..5-..', 'a-..c-..f-..e-..', 'd---b---g---7-..'],
    voice: { chord: 'organ', arp: 'mallet', tune: 'synth', bass: 'sub' },
  },
};
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** From which level on each layer plays. */
const JOIN = { chord: 0, bass: 0.12, hat: 0.24, extra: 0.4, kick: 0.32, snare: 0.44, arp: 0.6, tune: 0.0 } as const;

export class Music {
  private c: AudioContext;
  private out: AudioNode;
  private noise: AudioBuffer;
  private voices: Voices;
  private style: Style | null = null;
  private name: ArenaName | null = null;
  private step = 0;
  private at = 0;
  private start = 0;
  /** 0..1: how much is going on. */
  level = 0.3;
  private now = 0.3;
  /** The tune itself only in menus and in long rallies, or it would get on your nerves. */
  tune = true;
  /** Music is off in the settings: time goes on, but no notes are made. */
  silent = false;

  constructor(c: AudioContext, out: AudioNode, noise: AudioBuffer, voices = new Voices()) {
    this.c = c;
    this.out = out;
    this.noise = noise;
    this.voices = voices;
  }
  play(name: ArenaName) {
    if (this.name === name) return;
    this.name = name;
    this.style = STYLES[name];
    this.step = 0;
    this.at = this.start = this.c.currentTime + 0.12;
  }
  stop() {
    this.style = null;
    this.name = null;
  }
  get bpm() {
    return this.style?.bpm ?? 114;
  }
  /** Where the music is, in beats; null when it does not play. */
  get beat(): number | null {
    return this.style ? Math.max(0, ((this.c.currentTime - this.start) * this.style.bpm) / 60) : null;
  }

  /** Call often: plans the notes of the next moments. */
  update(dt: number) {
    const s = this.style;
    if (!s) return;
    this.now += (this.level - this.now) * Math.min(1, dt * 1.6);
    const len = 15 / s.bpm;
    if (this.at < this.c.currentTime - 0.3) {
      const skip = Math.ceil((this.c.currentTime - this.at) / len);
      this.step += skip;
      this.at += skip * len;
    }
    while (this.at < this.c.currentTime + 0.16) {
      if (!this.silent) this.plan(s, this.step, this.at + (this.step % 2 ? s.swing * len : 0), len);
      this.step++;
      this.at += len;
    }
  }
  private vol(k: keyof typeof JOIN) {
    const j = JOIN[k];
    return Math.min(1, Math.max(0, (this.now - j) / 0.12 + (j === 0 ? 1 : 0)));
  }

  private plan(s: Style, n: number, t: number, len: number) {
    const i = n % 16,
      bar = Math.floor(n / 16) % 4,
      chord = s.chords[bar]!,
      at = (p: string) => p[i] ?? '.',
      note = (d: number) => chord[d % 3]! + 12 * Math.floor(d / 3);
    const d = (p: string, k: keyof typeof JOIN, f: (v: number) => void) => {
      const c = at(p),
        v = this.vol(k);
      if (c !== '.' && v > 0.02) f(v * (c === 'o' ? 0.5 : 1));
    };
    d(s.kick, 'kick', v => this.kick(t, v));
    d(s.snare, 'snare', v => this.snare(t, v));
    d(s.hat, 'hat', v => this.hiss(t, 0.04, 8000, v * 0.11));
    d(s.extra, 'extra', v =>
      s.extraIs === 'shaker'
        ? this.hiss(t, 0.05, 5500, v * 0.07)
        : s.extraIs === 'clap'
          ? this.clap(t, v * 0.5)
          : this.tom(t, v, i % 6 ? 150 : 110),
    );
    const b = at(s.bass),
      vb = this.vol('bass');
    if (b !== '.' && vb > 0.02) this.voice(s.voice.bass, s.root - 12 + note(Number(b)), t, len * 1.8, 0.34 * vb);
    if (at(s.stab) !== '.')
      for (const x of chord)
        this.voice(
          s.voice.chord,
          s.root + (s.voice.chord === 'organ' ? 24 : 12) + x,
          t,
          s.voice.chord === 'organ' ? len * (s.stab[0] === 'x' ? 14 : 1.4) : len * 2.2,
          s.voice.chord === 'organ' ? 0.035 : 0.06,
        );
    const a = at(s.arp),
      va = this.vol('arp');
    if (a !== '.' && va > 0.02) this.voice(s.voice.arp, s.root + 12 + note(Number(a)), t, len * 1.6, 0.075 * va);
    if (this.tune || this.now > 0.82) {
      const m = s.tune[bar]!,
        c = m[i]!;
      if (c === '.' || c === '-') return;
      let hold = 1;
      while (m[i + hold] === '-') hold++;
      const up = c >= 'a' && c <= 'g',
        k = up ? c.charCodeAt(0) - 97 : Number(c) - 1;
      this.voice(s.voice.tune, s.root + 24 + (s.minor ? MINOR : MAJOR)[k]! + (up ? 12 : 0), t, len * (hold + 0.7), 0.085);
    }
  }

  // ---- instruments -------------------------------------------------------------------------------------------------

  private env(t: number, a: number, d: number, v: number) {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    this.voices.add(this.c.currentTime, g, v, t + a + d, [this.out]);
    return g;
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, detune = 0) {
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(end);
    return o;
  }
  private low(f0: number, f1: number, t: number, d: number, to: AudioNode, q = 1) {
    const l = this.c.createBiquadFilter();
    l.type = 'lowpass';
    l.Q.value = q;
    l.frequency.setValueAtTime(f0, t);
    l.frequency.exponentialRampToValueAtTime(f1, t + d);
    l.connect(to);
    return l;
  }
  private voice(k: Voice, n: number, t: number, d: number, v: number) {
    const f = hz(n);
    switch (k) {
      case 'pluck': {
        const g = this.env(t, 0.003, 0.26, v * 1.5),
          l = this.low(3200, 500, t, 0.2, g);
        this.osc('triangle', f, t, t + 0.3, l);
        this.osc('sawtooth', f, t, t + 0.3, this.quiet(l, 0.18));
        break;
      }
      case 'mallet': {
        const g = this.env(t, 0.002, 0.34, v * 1.7);
        this.osc('sine', f, t, t + 0.4, g);
        this.osc('sine', f * 3.93, t, t + 0.07, this.quiet(g, 0.35));
        break;
      }
      case 'whistle': {
        const g = this.env(t, 0.03, d, v * 0.9),
          o = this.osc('sine', f * 2, t, t + d + 0.1, g),
          w = this.c.createOscillator(),
          wg = this.c.createGain();
        w.frequency.value = 5.5;
        wg.gain.value = f * 0.014;
        w.connect(wg).connect(o.frequency);
        w.start(t + 0.08);
        w.stop(t + d + 0.1);
        break;
      }
      case 'steel': {
        const g = this.env(t, 0.003, 0.42, v * 1.3);
        this.osc('sine', f * 2, t, t + 0.5, g);
        this.osc('sine', f * 4.02, t, t + 0.25, this.quiet(g, 0.42));
        this.osc('triangle', f * 2, t, t + 0.5, this.quiet(g, 0.3), 9);
        break;
      }
      case 'brass': {
        const g = this.env(t, 0.025, d, v * 0.85),
          l = this.low(700, 2600, t, 0.07, g, 2);
        this.osc('sawtooth', f, t, t + d + 0.1, l, -6);
        this.osc('sawtooth', f, t, t + d + 0.1, l, 7);
        break;
      }
      case 'organ': {
        const g = this.env(t, 0.02, d, v);
        this.osc('sine', f, t, t + d + 0.1, g);
        this.osc('sine', f * 2, t, t + d + 0.1, this.quiet(g, 0.5));
        this.osc('triangle', f, t, t + d + 0.1, this.quiet(g, 0.4), 5);
        break;
      }
      case 'synth': {
        const g = this.env(t, 0.004, Math.min(d, 0.3), v),
          l = this.low(3600, 700, t, 0.18, g, 4);
        this.osc('square', f, t, t + 0.4, l, -5);
        this.osc('sawtooth', f, t, t + 0.4, this.quiet(l, 0.6), 6);
        break;
      }
      case 'bass': {
        const g = this.env(t, 0.006, Math.min(0.4, d + 0.1), v);
        this.osc('triangle', f, t, t + 0.55, g);
        this.osc('sine', f, t, t + 0.55, this.quiet(g, 0.6));
        break;
      }
      case 'sub': {
        const g = this.env(t, 0.004, 0.22, v * 0.9),
          l = this.low(900, 220, t, 0.16, g, 5);
        this.osc('sawtooth', f, t, t + 0.3, l);
        this.osc('square', f, t, t + 0.3, this.quiet(l, 0.4));
        break;
      }
    }
  }
  private quiet(to: AudioNode, v: number) {
    const g = this.c.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  }
  private kick(t: number, v: number) {
    const o = this.osc('sine', 130, t, t + 0.2, this.env(t, 0.002, 0.17, v * 0.5));
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
  }
  private tom(t: number, v: number, f: number) {
    const o = this.osc('sine', f * 1.5, t, t + 0.25, this.env(t, 0.002, 0.2, v * 0.26));
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
  }
  private hiss(t: number, d: number, f: number, v: number, type: BiquadFilterType = 'highpass', q = 0.7) {
    const s = this.c.createBufferSource(),
      b = this.c.createBiquadFilter();
    s.buffer = this.noise;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    s.connect(b).connect(this.env(t, 0.001, d, v));
    s.start(t, Math.random());
    s.stop(t + d + 0.05);
  }
  private snare(t: number, v: number) {
    this.hiss(t, 0.13, 1800, v * 0.17, 'highpass');
    this.osc('triangle', 190, t, t + 0.09, this.env(t, 0.001, 0.07, v * 0.14));
  }
  private clap(t: number, v: number) {
    for (const d of [0, 0.011, 0.023]) this.hiss(t + d, d > 0.02 ? 0.11 : 0.015, 1500, v * 0.3, 'bandpass', 1.2);
  }
}
