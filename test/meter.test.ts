import assert from 'node:assert/strict';
import test from 'node:test';
import { Meter, Touch, heavy, weigh, write, type Report } from '../src/app/meter.ts';

test('the times between the pictures become numbers that say something', () => {
  const calm = weigh(Array.from({ length: 600 }, () => 1000 / 60));
  assert.equal(Math.round(calm.fps), 60);
  assert.equal(calm.hangs, 0);
  assert.ok(Math.abs(calm.usual - 16.67) < 0.01 && Math.abs(calm.slow - 16.67) < 0.01);
  // One picture in ten takes twice as long, and it stops twice for everybody to see.
  const rough = weigh([...Array.from({ length: 200 }, (_, i) => (i % 10 ? 16 : 33)), 180, 240]);
  assert.equal(rough.usual, 16);
  assert.equal(rough.slow, 33);
  assert.equal(rough.worst, 240);
  assert.equal(rough.hangs, 2);
  assert.deepEqual(weigh([]), { fps: 0, usual: 0, slow: 0, worst: 0, hangs: 0 });
});

test('the first moments in an arena do not count, and nothing is counted between two arenas', () => {
  const m = new Meter();
  m.add(500, 500, 900, 900);
  m.begin('hall', 1, 1);
  for (let i = 0; i < 10; i++) m.add(100, 90, 500, 500); // one second of building
  for (let i = 0; i < 60; i++) m.add(16, 4, 70, 200_000);
  const lap = m.end(0.8);
  m.add(999, 999, 999, 999);
  assert.equal(lap.gaps.worst, 16);
  assert.equal(lap.work.usual, 4);
  assert.equal(lap.calls, 70);
  assert.equal(lap.sharp, 0.8);
  m.begin('orbit', 2, 0);
  assert.equal(m.end(1).gaps.fps, 0);
  assert.deepEqual(
    m.laps.map(l => [l.place, l.round]),
    [
      ['hall', 1],
      ['orbit', 2],
    ],
  );
});

test('a finger waits for the next picture, and the first of several movements waits longest', () => {
  const t = new Touch();
  t.drawn(5);
  t.moved(10);
  t.moved(18);
  t.drawn(26);
  t.drawn(42);
  t.moved(50);
  t.drawn(58);
  assert.deepEqual(t.waits, [16, 8]);
});

test('the numbers to copy name every arena once, and in a long test the first and the last round', () => {
  const gaps = weigh([16, 17, 16]);
  const lap = (round: number) => ({ place: 'dome' as const, round, gaps, work: gaps, calls: 88, triangles: 249_000, sharp: 1 });
  const report: Report = {
    phone: { name: 'Test phone', system: 'Android 14', browser: '143', chip: 'Chip', memory: '4 GB, 8 cores', screen: '1080x2340 at 2.6' },
    laps: [lap(1), lap(2), lap(3)],
    touch: null,
    start: 1234,
    chore: 88,
    heap: [60, null],
    battery: [
      { level: 80, charging: false },
      { level: 76, charging: false },
    ],
    minutes: 9.04,
    version: '',
  };
  const text = write(report);
  assert.match(text, /^dome: 61\.2\/s/m);
  assert.match(text, /^dome \(round 3\)/m);
  assert.doesNotMatch(text, /round 2/);
  assert.match(text, /battery 80 to 76 %/);
  assert.match(text, /60 to \? MB/);
  assert.ok(!/NaN|undefined|null/.test(text), text);
});

test('the two players of the test wear different things', () => {
  const [a, b] = heavy();
  assert.notDeepEqual(a, b);
  assert.ok(Object.keys(a!.extras).length >= 3);
});
