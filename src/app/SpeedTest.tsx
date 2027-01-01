// The page of the speed test (address with ?speed): runs through all arenas and shows the numbers to copy. See meter.ts.
import { useEffect, useRef, useState } from 'react';
import type { Game } from '../game.ts';
import { PLACES } from '../render/places.ts';
import { ROUND, Touch, battery, heap, phone, startTime, weigh, write, type Report } from './meter.ts';
import { Btn, Panel } from './App.tsx';

/** Seconds for one arena, and how long a finger is waited for and watched at the end. */
const LAP = 30;
const FINGER = { wait: 20, watch: 6 } as const;
const sleep = (secs: number) => new Promise(done => setTimeout(done, secs * 1000));

interface Step {
  text: string;
  /** 0 to 1. */
  way: number;
}

/** Plays through the whole test. Ends early with null when `gone` says so. */
export async function measure(
  game: Game,
  o: { rounds: number; lap?: number; finger?: { wait: number; watch: number } },
  tell: (step: Step) => void,
  gone: () => boolean,
): Promise<Report | null> {
  const { rounds, lap = LAP, finger = FINGER } = o;
  const { meter } = game;
  const gl = game.world.stage.gl;
  const begun = performance.now();
  meter.laps.length = 0;
  tell({ text: 'Building all arenas', way: 0 });
  const chore = await game.buildAll();
  const from = await battery();
  let first: number | null = null;

  const all = rounds * ROUND.length;
  for (let n = 0; n < all; n++) {
    const place = ROUND[n % ROUND.length]!;
    tell({ text: PLACES[place].name, way: n / all });
    game.showpiece(place);
    meter.begin(place, 1 + Math.floor(n / ROUND.length));
    for (let s = 0; s < lap; s++) {
      await sleep(1);
      if (gone()) return stop(game);
    }
    meter.end(game.world.stage.quality);
    first ??= heap();
  }

  tell({ text: 'Now swipe up and down a few times', way: 1 });
  const touch = (meter.touch = new Touch());
  const moved = (e: PointerEvent) => touch.moved(e.timeStamp);
  addEventListener('pointermove', moved);
  for (let s = 0; s < finger.wait && !touch.waits.length; s += 0.2) await sleep(0.2);
  if (touch.waits.length) await sleep(finger.watch);
  removeEventListener('pointermove', moved);
  if (gone()) return stop(game);
  meter.touch = null;

  return {
    phone: await phone(gl.getContext()),
    laps: [...meter.laps],
    touch: touch.waits.length ? weigh(touch.waits) : null,
    start: startTime(),
    chore,
    heap: [first, heap()],
    battery: [from, await battery()],
    minutes: (performance.now() - begun) / 60000,
    version: import.meta.env.MODE === 'production' ? '' : import.meta.env.MODE,
  };
}
function stop(game: Game) {
  game.meter.on = false;
  game.meter.touch = null;
  return null;
}

export function SpeedTest({ game }: { game: Game }) {
  const [step, setStep] = useState<Step | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const left = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => void (left.current = true), []);

  const start = async (rounds: number) => {
    game.sound.click();
    game.sound.start();
    let away = false;
    const hidden = () => void (away ||= document.hidden);
    document.addEventListener('visibilitychange', hidden);
    const report = await measure(game, { rounds }, setStep, () => left.current || away);
    document.removeEventListener('visibilitychange', hidden);
    if (left.current) return;
    setStep(null);
    setText(report ? write(report) : 'The test stopped because you looked at something else. Please start it again.');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text!);
      setCopied(true);
    } catch {
      field.current?.select(); // the browser does not allow it: then by hand
    }
  };

  if (step) {
    return (
      <div className="speed">
        <b role="status">{step.text}</b>
        <i style={{ width: `${step.way * 100}%` }} />
        <Btn onClick={() => game.title()}>
          <b>Stop</b>
        </Btn>
      </div>
    );
  }
  return (
    <Panel title="Speed test" onClose={() => game.title()}>
      <div className="stack backup">
        {text === null ? (
          <p>
            Start it and put your phone down for three minutes. Two computer players play in all six arenas, and the game
            counts how smoothly your phone draws them. At the end you swipe a few times. Nothing is sent. You get the numbers
            to copy.
          </p>
        ) : (
          <textarea className="numbers" ref={field} rows={9} readOnly value={text} aria-label="The numbers" data-scroll />
        )}
        {text !== null && (
          <Btn kind="main" onClick={() => void copy()}>
            <b>{copied ? 'Copied' : 'Copy the numbers'}</b>
          </Btn>
        )}
        <Btn kind={text === null ? 'main' : ''} onClick={() => void start(1)}>
          <b>{text === null ? 'Start' : 'Once more'}</b>
        </Btn>
        <Btn onClick={() => void start(10)}>
          <b>Half an hour</b>
          <small>For battery and heat. Unplug the phone first</small>
        </Btn>
      </div>
    </Panel>
  );
}
