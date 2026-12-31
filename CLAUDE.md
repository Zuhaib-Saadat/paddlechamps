# Pongerchamps: how to work on it

Read [docs/SPEC.md](docs/SPEC.md) first (what the game is and why) and the README for the folders and commands.

## House rules

- **Core stays pure.** `src/core` knows no browser, no three.js and no randomness except the seeded `Rng`. It reports events; graphics, sound, vibration, tutorial and network listen to the same ones. New rules go there, with a test.
- **Both sides are equal.** Everything a player can do goes through the commands of `Match` (`move`, `wind`, `toss`, `swing`, `refine`, `twirl`), whether it comes from a thumb, the computer or a friend's phone. Each side thinks in its own frame: +z is my half, +x is my right. `facing(side)` turns it into world coordinates.
- **No dice in shots.** The same swipe at the same moment gives the same ball. Difficulty comes from windows, speed and the opponent, never from luck.
- **The ring must stay honest.** Its moment is fixed `LOCK` seconds before contact. Nothing may move it after that. A slow ball has two moments, the usual one and the low one for the snake; which of them counts is fixed together with the earlier one.
- **Shots for show** (circle and S: `src/input/shape.ts`, `src/app/flourish.ts`, `flourish` in `src/core/shots.ts`): only a swipe that would have come too early may be watched to see what else becomes of it. A swipe that comes in time is a shot at once and is never delayed. For whoever draws nothing the game has to stay exactly the same (`test/style.test.ts`). Changed the recogniser? `test/shape.test.ts` draws thousands of crooked circles, S shapes and ordinary swipes.
- **Changed a number that shapes difficulty?** Run `npm run balance` before and after and look at the whole table. The tour should get harder step by step. For the endless rally: `npm run balance:run -- normal 40` (also `easy`, `pro`), and `npm run balance:career -- 6 22 on 0,1,2` for how records fall over many runs.
- React never touches the 3D scene and the scene never touches React: `game.ts` puts what the menus show into the store.
- Fast on phones: create nothing per frame, share the one `vinyl` material, stay under 100 draw calls and 250,000 triangles (shadows included). Respect the calm setting.
- **Phones are upright and played with one hand.** Look at every change at 414x900 first. The lower third of the picture belongs to the thumb: nothing to look at there while the ball is in play. The wide picture is for computers.
- Nothing big over the table while the ball is in play.
- **Anything new at the top of the screen** has to be looked at in all three: a lesson (its card fills the left), a tour match and the endless rally (also the very first run and a message near the record), at 320x568 to 414x900, and with a camera cutout (set `--st` to 46px on the root and send a resize).
- **Online** (docs/ONLINE.md): nothing may stop the match on one phone only. Whatever halts it goes through `duel.hold`, so that both stop and the point is played again. Whatever comes over the line goes through `read()` or `hear()`. Strangers never see anything that somebody has typed. Changed a message between the two who play so that an older game would misunderstand it? Raise `VERSION`. A broken line is no interruption: whether the other phone is still there decides `duel.ts` by its silence, never the state of a socket. The direct way (`direct.ts`) shows both players each other's internet address: lobbies only, never strangers. Whoever watches must never be able to slow the players down, and what friends say or throw stays off the table.
- **Between the points** the thumb is free: a swipe is a trick or a dance, and stickers and phrases are on offer at the bottom, with a tray for all the rest (`resting`, `talking`, `aside`, `tray` in `game.ts`, the list in `src/emotes.ts`, the pictures in `src/render/studio.ts`, all of them at `tools/lab.html?view=stickers&who=0`). A swipe meant for the ball must never end as a trick and a trick never as a shot (`src/app/idle.ts` alone decides, on the clock of the match), and it ends the moment there is something to do. With the ball in the hand a swipe up serves, every other one is a dance, and a resting thumb throws the ball. The computer waits a little with its serve while the tray is open, a person never does. Buttons in the thumb's area need `data-through` instead of a click, so that a swipe may begin on them. Emote numbers go over the line: add new ones, never change one.
- **Areas that scroll** need `data-scroll`: everywhere else a touch belongs to the game, and the browser does not scroll. A tap that opens something still sends its click to whatever lies under the finger then (see `Tray`).
- **Writing**: the keyboard lies over the page (`src/app/keyboard.ts`). While somebody writes, `data-typing` is on the root, `#ui` is only as high as what can be seen (`--seen`), and whatever is not needed steps aside. Fields are one-line textareas (`Field` in `Online.tsx`), because Chrome puts a bar with passwords and cards above every other kind.
- **No settings in a match against people**: `game.panel()` refuses them there. The title, the lobby and the pause of all other modes have them.
- **In a lobby everything returns to the lobby** (`home()` in `game.ts`): no result card there. Every field the meeting place sends needs a default in `hear()` and in `Room`, because lobbies and games from before an update meet new ones.
- **The endless rally never stops** for a message, a record or a new place. Whatever it needs later is built ahead of time (`chores` in `game.ts`).
- **The director** (`src/director.ts`) may change how well opponents play: by form, mood, flow, and around the record (the owner's decision, 2026-12-30). It may never touch the ball, the table, the ring's moment or the player's own shots, never make a ball unplayable, and never know anything about adverts, prices or money. `test/director.test.ts` holds it to that. When opponents fight for a record, the screen says so.
- New difficulty numbers go into `RULES` with a new `id`, and are tried with `npm run balance:career` first. The journal notes the `id` with every run.
- The journal (`src/app/journal.ts`) stays on the phone. Sending it anywhere needs the player's consent first.
- Styles: 1 `--u` is a hundredth of the wide picture's height, upright about a hundredth of its width. Use it for every size; the page may be turned by CSS, so never use `vw` or `vh`.
- Old saves must keep loading: give new values in `save.ts` a default and never rename keys.
- Jokes come from jobs and hobbies, never from where somebody is from. No real money, no pressure tricks, no tracking.
- Anything not made here needs a licence that allows it, a line in `CREDITS.md` and its text in `public/licences.txt`.
- No secrets, names, mail addresses or paths of a computer in files or commit messages.

## Sound

Phone speakers play almost nothing below 400 Hz. Everything that matters (hits, bounces, the smash) needs a voice between 500 and 2500 Hz; deep notes only add weight on headphones.

## Checking

`npm run check && npm test`, then play it. Headless browsers draw in software and are slow: set `window.game.blind = true` to switch drawing off, use `game.advance(dt, now)` to run ahead, and `game.paint(dt, now)` for a single picture. `tools/lab.html?view=cast|faces|acts|back|table|arena` shows parts of the 3D world on their own, `?view=style&shot=snake&way=-1` the shots for show in nine moments. Thumbs in the tests of the rules: `test/play.ts`; simulated people who show off: `showing()` in `tools/human.ts`.
