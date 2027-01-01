// Keeps count of everything that sounds, and takes it apart when it has ended. A browser goes on computing whatever is still connected,
// also long after it has fallen silent: notes that pile up that way are more than a phone can manage within minutes. It crackles, then it is silent.

/** So many may sound at once. An ordinary rally needs about half of that. */
export const MOST = 64;
/** Seconds after its end until something is taken apart. */
const REST = 0.05;
interface One {
  g: GainNode;
  end: AudioNode;
  v: number;
  till: number;
  going: boolean;
}

export class Voices {
  private all: One[] = [];
  get count() {
    return this.all.length;
  }
  /** Connects something that is over at `till`. end: what leads out of it, when that is not the gain itself. Where there is no room left,
   *  the quietest makes way; if that is the new one, it is not heard at all. */
  add(now: number, g: GainNode, v: number, till: number, to: readonly AudioNode[], end: AudioNode = g) {
    const live = this.all.filter(o => !o.going);
    if (live.length >= MOST) {
      const q = live.reduce((a, b) => (b.v < a.v ? b : a));
      if (q.v >= v) return;
      q.going = true;
      q.till = now + 0.07;
      q.g.gain.cancelScheduledValues(now);
      q.g.gain.setTargetAtTime(0, now, 0.012);
    }
    for (const x of to) end.connect(x);
    this.all.push({ g, end, v, till, going: false });
  }
  /** Call often. */
  sweep(now: number) {
    let n = 0;
    for (const o of this.all)
      if (o.till + REST > now) this.all[n++] = o;
      else o.end.disconnect();
    this.all.length = n;
  }
}
