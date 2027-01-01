// The sound must not pile up: whatever has ended is taken apart. Plays on a made-up sound card that only counts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Music } from '../src/audio/music.ts';
import { MOST, Voices } from '../src/audio/voices.ts';

let on = 0;
class Param {
  value = 0;
  setValueAtTime() {
    return this;
  }
  linearRampToValueAtTime() {
    return this;
  }
  exponentialRampToValueAtTime() {
    return this;
  }
  setTargetAtTime() {
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}
class Node {
  gain = new Param();
  frequency = new Param();
  detune = new Param();
  Q = new Param();
  type = '';
  buffer = null;
  out = 0;
  speaker = false;
  connect(to: Node) {
    if (to.speaker) {
      on++;
      this.out++;
    }
    return to;
  }
  disconnect() {
    on -= this.out;
    this.out = 0;
  }
  start() {}
  stop() {}
}
const card = () => ({
  currentTime: 0,
  createGain: () => new Node(),
  createOscillator: () => new Node(),
  createBiquadFilter: () => new Node(),
  createBufferSource: () => new Node(),
});

test('ten minutes of music leave no more connected than one', () => {
  for (const arena of ['hall', 'forest', 'disco', 'beach', 'champs', 'orbit'] as const) {
    on = 0;
    const c = card(),
      out = new Node();
    out.speaker = true;
    const v = new Voices(),
      m = new Music(c as never, out as never, null as never, v);
    m.level = 1;
    m.play(arena);
    const run = (secs: number) => {
      let most = 0;
      for (let t = 0; t < secs; t += 1 / 30) {
        c.currentTime += 1 / 30;
        v.sweep(c.currentTime);
        m.update(1 / 30);
        most = Math.max(most, on);
      }
      return most;
    };
    const early = run(60),
      late = run(540);
    assert.ok(early > 3, `${arena} plays`);
    assert.ok(late <= early * 1.2 + 1, `${arena}: ${early} at first, ${late} later`);
    assert.ok(late < MOST, `${arena}: ${late} at once`);
  }
});
test('when too much sounds at once the quietest makes way, and never anything louder', () => {
  on = 0;
  const v = new Voices(),
    out = new Node();
  out.speaker = true;
  const add = (loud: number) => v.add(0, new Node() as never, loud, 1, [out as never]);
  for (let i = 0; i < MOST; i++) add(0.5);
  assert.equal(on, MOST);
  add(0.1);
  assert.equal(on, MOST, 'too quiet to be let in');
  add(0.9);
  assert.equal(on, MOST + 1);
  v.sweep(0.2);
  assert.equal(on, MOST, 'one of the quiet ones has faded out');
  v.sweep(2);
  assert.equal(on, 0);
  assert.equal(v.count, 0);
});
