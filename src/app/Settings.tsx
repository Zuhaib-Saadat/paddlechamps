// The settings and the page with all controls.
import { BUILD } from './errors.ts';
import { useState, type ReactNode } from 'react';
import { BOW, DISCO, TRICK, TWIST } from '../emotes.ts';
import { Level, Move, Smile } from './icons.tsx';
import type { Settings } from './save.ts';
import { useUi, type Gesture, type Ui } from './store.ts';
import { Btn, type P, Panel, Pic, Pick, Row } from './parts.tsx';

/** Everything about playing in a few words, to look something up in the middle of a match. */
type Line = [Gesture | ReactNode, string, string, string?];

const TURNING: Record<Ui['moves'], Line[]> = {
  tilt: [
    ['turn', 'Run', 'Turn the phone like a steering wheel'],
    ['tip', 'Step', 'Tip it forward to step up to the table, back to step away'],
    ['tip', 'Lean in', 'When the ball is short, tip forward to lean over the table'],
    [<Level key="l" />, 'Recentre', 'Holding the phone differently now? Tap this at the top'],
  ],
  stick: [
    ['turn', 'Run', 'Put your left thumb anywhere on the left, then move it'],
    ['tip', 'Step', 'Push up to step to the table, down to step away'],
    ['tip', 'Lean in', 'When the ball is short, push up to lean over the table'],
  ],
  keys: [
    ['turn', 'Run', 'A and D, or the arrow keys'],
    ['tip', 'Step', 'W takes you up to the table, S takes you away from it'],
    ['tip', 'Lean in', 'When the ball is short, hold W to lean over the table'],
  ],
};

const SHOT_LIST: Line[] = [
  ['up', 'Drive', 'Swipe up when the ring closes. A faster swipe makes a faster ball', '#ff9a2e'],
  ['aim', 'Aim', 'The ball goes where you swipe', '#7dffa8'],
  ['up', 'Simple serve', 'Just swipe up', '#ffffff'],
  ['serve', 'Fast serve', 'Hold to throw the ball, then swipe straight up when the ring closes. It lands deep and comes fast', '#ff9a2e'],
  ['curve', 'Swing serve', 'Hold to throw the ball, then swipe in a curve. The rounder your swipe, the more the ball bends', '#c77dff'],
  ['down', 'Chop serve', "Hold to throw the ball, then swipe down. It stays short, and they can't just tap it back", '#36c5ff'],
  ['down', 'Chop', 'Swipe down for a low, slow ball with backspin', '#36c5ff'],
  ['curve', 'Curve', 'Swipe up in a curve and the ball bends the same way', '#c77dff'],
  ['hold', 'Power and smash', "Hold, then swipe up. When the ring is gold, it's a smash", '#ffe14d'],
  ['tap', 'Block', "Just tap. It's the safest answer to a smash", '#ffffff'],
  ['short', 'Drop shot', 'A short, gentle swipe down', '#36c5ff'],
  ['tap', 'Lob', 'Stand back, then tap', '#ffffff'],
  ['up', 'High ball', 'Stand in the circle on the floor and wait for the ring', '#ffe14d'],
  [
    'circle',
    'Around the world',
    'Draw a circle, either way round. Start when the ring appears and finish when it closes. If you finish far too early, the ball bonks you on the head',
    '#c77dff',
  ],
  ['snake', 'Snake', 'For a slow or high ball. Step back into the purple circle, let it drop, then draw an S', '#c77dff'],
  [
    'jump',
    'Jump smash',
    "For a ball that bounces high. Tap, press again straight away and hold, then swipe up when the ball is at the very top. There's no ring for this one, and far too early makes you dizzy",
    '#c77dff',
  ],
];

let lastGuide: 'move' | 'hit' | 'say' = 'move';

export function GuidePanel({ game }: P) {
  const [page, go] = useState(lastGuide),
    moves = useUi(game.ui, u => u.moves),
    keys = moves === 'keys',
    pic = (n: number) => <Pic key={n} game={game} n={n} />,
    list: Line[] =
      page === 'move'
        ? TURNING[moves]
        : page === 'hit'
          ? SHOT_LIST
          : [
              [pic(TRICK), 'Racket flip', 'Swipe up'],
              [pic(DISCO), 'Disco', 'Swipe right'],
              [pic(TWIST), 'Twist', 'Swipe left'],
              [pic(BOW), 'Bow', 'Swipe down'],
              [
                <i key="s" className="more">
                  <Smile />
                </i>,
                'Say something',
                'Stickers, emojis, phrases and more moves',
              ],
            ];
  return (
    <Panel title="Controls" wide onClose={() => game.closePanel()}>
      <div className="guide">
        <Pick
          value={page}
          options={[
            ['move', 'Moving'],
            ['hit', 'Shots'],
            ['say', 'Emotes'],
          ]}
          onPick={v => {
            game.sound.click('soft');
            lastGuide = v;
            go(v);
          }}
        />
      </div>
      {page === 'say' && <p>Use these between points. They stop on their own when the ball is back in play.</p>}
      <div className="shots" data-scroll key={page}>
        {list.map(([g, name, text, c]) => (
          <div key={name}>
            {typeof g === 'string' ? <Move g={g as Gesture} keys={keys} /> : <span className="sign">{g}</span>}
            <span>
              <b style={{ color: c }}>{name}</b>
              {text}
            </span>
          </div>
        ))}
      </div>
      {page === 'hit' && (
        <p className="foot">
          The trail shows the spin. <b style={{ color: '#ff9a2e' }}>Orange is topspin</b>,{' '}
          <b style={{ color: '#36c5ff' }}>blue is backspin</b>, <b style={{ color: '#c77dff' }}>purple is sidespin</b>. Don't block a blue
          one, and don't chop an orange one. If a ball wiggles, it was the wrong shot, so hit it hard.
        </p>
      )}
      {page === 'hit' && <p className="foot">Mix your shots. Lobs and spin shots get weaker when you repeat them in a rally.</p>}
    </Panel>
  );
}

export function SettingsPanel({ game }: P) {
  const [s, set] = useState<Settings>({ ...game.saved.settings }),
    moves = useUi(game.ui, u => u.moves);
  const put = (o: Partial<Settings>) => {
      game.set(o);
      set({ ...game.saved.settings });
      game.sound.click('soft');
    },
    near = (v: number) => [0, 0.3, 0.5, 0.8].reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  return (
    <Panel title="Settings" wide onClose={() => game.closePanel()}>
      <div className="sets" data-scroll>
        <Btn kind="wide" onClick={() => game.panel('guide')}>
          <b>Controls</b>
          <small>How to move, hit and use emotes</small>
        </Btn>
        <Btn kind="wide" onClick={() => game.panel('backup')}>
          <b>Backup</b>
          <small>Save your progress as a code</small>
        </Btn>
        <Row name="Difficulty" note="Relaxed gives you more time to hit the ball. In the endless rally, opponents also adjust to you">
          <Pick
            value={s.level}
            options={[
              ['easy', 'Relaxed'],
              ['normal', 'Normal'],
              ['pro', 'Pro'],
            ]}
            onPick={level => put({ level })}
          />
        </Row>
        <Row name="Footwork help" note="How far your feet run to the ball on their own">
          <Pick
            value={s.feet}
            options={[
              ['full', 'Full'],
              ['some', 'Some'],
              ['none', 'None'],
            ]}
            onPick={feet => put({ feet })}
          />
        </Row>
        {moves !== 'keys' && (
          <>
            <Row name="Tilt" note="On High, a small turn is enough">
              <Pick
                value={s.tilt}
                options={[
                  ['low', 'Low'],
                  ['mid', 'Medium'],
                  ['high', 'High'],
                ]}
                onPick={tilt => put({ tilt })}
              />
            </Row>
            <Row
              name="Turn the phone to"
              note={s.style === 'lean' ? "Hold it straight and you're in the middle" : 'Hold it straight to stand still'}
            >
              <Pick
                value={s.style}
                options={[
                  ['lean', 'Pick a spot'],
                  ['steer', 'Steer'],
                ]}
                onPick={style => put({ style })}
              />
            </Row>
          </>
        )}
        <Row name="Swipe length">
          <Pick
            value={s.swipe}
            options={[
              ['short', 'Short'],
              ['normal', 'Normal'],
              ['long', 'Long'],
            ]}
            onPick={swipe => put({ swipe })}
          />
        </Row>
        <Row name="Timing ring" note="Fading makes it fainter in long rallies">
          <Pick
            value={s.ring}
            options={[
              ['on', 'On'],
              ['fade', 'Fading'],
              ['off', 'Off'],
            ]}
            onPick={ring => put({ ring })}
          />
        </Row>
        <Row name="Racket hand">
          <Pick
            value={s.hand}
            options={[
              ['left', 'Left'],
              ['right', 'Right'],
            ]}
            onPick={hand => put({ hand })}
          />
        </Row>
        <Row name="Sounds">
          <Pick
            value={near(s.sound)}
            options={[
              [0, 'Off'],
              [0.3, 'Low'],
              [0.5, 'Mid'],
              [0.8, 'Loud'],
            ]}
            onPick={sound => put({ sound })}
          />
        </Row>
        <Row name="Music">
          <Pick
            value={near(s.music)}
            options={[
              [0, 'Off'],
              [0.3, 'Low'],
              [0.5, 'Mid'],
              [0.8, 'Loud'],
            ]}
            onPick={music => put({ music })}
          />
        </Row>
        <Row name="Vibration">
          <Pick
            value={s.buzz}
            options={[
              [true, 'On'],
              [false, 'Off'],
            ]}
            onPick={buzz => put({ buzz })}
          />
        </Row>
        <Row name="Emotes" note="Stickers, phrases and dances between points">
          <Pick
            value={s.chat}
            options={[
              [true, 'On'],
              [false, 'Off'],
            ]}
            onPick={chat => put({ chat })}
          />
        </Row>
        <Row name="Calm picture" note="The picture doesn't shake and there are fewer effects">
          <Pick
            value={s.calm}
            options={[
              [false, 'Off'],
              [true, 'On'],
            ]}
            onPick={calm => put({ calm })}
          />
        </Row>
        <Row name="Picture" note="Auto lowers the quality if the game stutters">
          <Pick
            value={s.picture}
            options={[
              ['auto', 'Auto'],
              ['sharp', 'Sharp'],
              ['fast', 'Fast'],
            ]}
            onPick={picture => put({ picture })}
          />
        </Row>
        <Btn kind="wide" onClick={() => game.panel('data')}>
          <b>Your data</b>
          <small>See what's saved and how to delete it</small>
        </Btn>
        <p className="foot">
          Version {BUILD}.{' '}
          <a href="licences.txt" target="_blank" rel="noreferrer">
            Fonts and libraries
          </a>
        </p>
      </div>
    </Panel>
  );
}
