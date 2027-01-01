import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bucket, CHANGES, TALK } from '../meet/limit.ts';
import { patience } from '../src/net/meeting.ts';
import { VERSION } from '../src/net/online.ts';
import type { Link } from '../src/net/link.ts';
import { Wire, type FastHost } from '../src/net/wire.ts';

test('a match never reaches the limit, a flood does', () => {
  const b = new Bucket(TALK.most, TALK.perSecond);
  let t = 0;
  for (let i = 0; i < 25 * 600; i++) assert.ok(b.take((t += 1 / 25)));
  for (let i = 0; i < 150; i++) assert.ok(b.take(t), 'everything that waited while the line was broken');
  let n = 0;
  for (let i = 0; i < 1000; i++) if (b.take((t += 0.001))) n++;
  assert.ok(n < 300, String(n));
  assert.ok(b.take(t + 1), 'and then it goes on');
});
test('a flood of names changes the lobby twice a second at most', () => {
  const b = new Bucket(CHANGES.most, CHANGES.perSecond);
  let n = 0;
  for (let t = 0; t < 60; t += 0.01) if (b.take(t)) n++;
  assert.ok(n <= 30 + 121, String(n));
});
test('a clock that jumps back gives nobody anything', () => {
  const b = new Bucket(2, 1);
  assert.ok(b.take(100));
  assert.ok(b.take(50));
  assert.equal(b.take(50), false);
  assert.ok(b.take(51.1));
});
test('the first tries to get back are quick, and a place that is down is not overrun', () => {
  for (let i = 0; i < 8; i++)
    assert.ok(patience(i) <= 900, 'three seconds are bridged without stopping the match, so nobody may wait longer than one');
  for (const luck of [0, 0.5, 1]) {
    let hour = 0,
      n = 0;
    while (hour < 3600e3) hour += patience(n++, () => luck);
    assert.ok(n < 190, `${n} tries an hour`);
  }
});

/** One end with a direct way that says whatever `heard` says. */
function end() {
  let t = 0,
    host!: FastHost;
  const long: { k: string }[] = [],
    short: string[] = [],
    relay: Link = {
      send(m) {
        long.push(m as { k: string });
      },
      close() {},
      onMessage() {},
    };
  const w = new Wire(
    relay,
    () => t,
    (_l, h) => {
      host = h;
      return {
        open: true,
        relay: false,
        send(x) {
          short.push(x);
        },
        signal() {},
        tick() {},
        again() {},
        close() {},
      };
    },
  );
  w.meet(1, true);
  relay.onMessage({ k: 'hi', v: VERSION, id: 'them', you: '', next: 1, g: 1 });
  return {
    w,
    long,
    short,
    run(secs: number, heard: boolean) {
      const a = long.length,
        b = short.length;
      for (let i = 0; i < secs * 20; i++) {
        t += 0.05;
        if (heard) host.text('[1]');
        w.send({ k: 'pose', x: i });
      }
      return [(long.length - a) / secs, (short.length - b) / secs];
    },
  };
}
test('positions go over the meeting place only where somebody needs them', () => {
  const e = end();
  assert.deepEqual(e.run(10, true), [20, 20], 'as long as nobody has said that no one watches');
  e.w.watched = false;
  assert.deepEqual(e.run(10, true), [4, 20]);
  const [long] = e.run(10, false);
  assert.ok(long! >= 19, `the direct way has gone quiet: ${long}`);
  e.w.watched = true;
  assert.deepEqual(e.run(5, true), [20, 20], 'somebody has sat down');
});
test('what matters always goes both ways', () => {
  const e = end();
  e.w.watched = false;
  e.run(1, true);
  const n = e.long.length;
  e.w.send({ k: 'point' });
  assert.equal(e.long.length, n + 1);
});
