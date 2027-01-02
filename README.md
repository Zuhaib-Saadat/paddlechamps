# Paddle Champs

3D arcade table tennis for phones, held upright in one hand. Turn the phone and your player runs, swipe and they hit, hold and they smash. Runs in the browser: nothing to install, no accounts, no tracking.

## How to play

| Phone                                                                | What happens                                                            | Computer       |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------- |
| turn it like a steering wheel                                        | run left and right                                                      | A, D           |
| tip it forward or back                                               | step to the table and lean in over it for a short ball, or step away    | W, S           |
| swipe up as the ring closes                                          | drive (topspin); a faster flick is a faster ball                        | drag the mouse |
| swipe diagonally                                                     | aim                                                                     |                |
| swipe up in an arc                                                   | the ball bends the same way                                             |                |
| swipe down                                                           | chop (backspin); short and gentle is a drop shot                        |                |
| tap                                                                  | block, the safest answer to a smash; from far back a lob                | Space or click |
| hold, then swipe up                                                  | power shot, and a smash when the ring is gold. Mistime it and you miss  |                |
| at your serve: swipe up, or hold to throw the ball and then swipe    | simple serve; thrown: up is fast and deep, a curve bends, down is short |                |
| draw a circle, done as the ring closes                               | around the world: once around yourself and into the ball                |                |
| step back into the purple circle, let the ball drop, draw an S       | snake: from below the table, bends in the air and kicks away            |                |
| tap, press again at once and hold, swipe up at the top of the bounce | jump smash: no ring helps with this one                                 |                |

Timing is everything: on the beat the ball goes exactly where you aimed. Too late and it floats up, an invitation for the other side to smash. Too early and it dives.

Trail colours tell the spin: orange topspin, blue backspin, purple sidespin. A block fails against blue, a chop pops up against orange.

**Endless rally**: beat your opponent and the next one runs in and plays the same ball on, in another place. Three balls, a multiplier up to ×10, and your own record to chase. **The tour**: eight opponents, each with one idea to figure out. **Learn to play**: three minutes, inside real rallies.

**My player**: everything you play brings experience and coins, the shots for show bring style points (more of them against serves, fast balls and smashes), and both pay for what is in the locker: clothes, hats, rackets, trails, dances and title plates. Goals of the day grow with your level, and a pet comes along to cheer. It only changes how you look, never how you play, and it costs no money. Everything stays on your phone; a backup code in the settings takes it to another one.

One hand is enough: the hand turns the phone, its thumb swipes anywhere on the lower part of the screen. Without a motion sensor (or without permission for it) a stick under the other thumb moves the player. Phones share the sensor only with pages opened over https.

## Working on it

Needs Node 22.15 or newer.

```
npm install
npm run dev       # http://127.0.0.1:5195, reloads by itself
npm run check     # types, format and linter
npm run tidy      # puts the format right
npm test          # rules, physics, gestures, tilt, opponents, network
npm run e2e       # the finished game in a real browser; once before: npx playwright install chromium
npm run balance   # simulated people of different skill against all opponents
npm run balance:run -- normal 40   # the same people in the endless rally
npm run balance:career             # the same people, run after run: how often a record falls or is just missed
npm run balance:xp                 # how quickly they get levels, coins and style points with 20 minutes a day
npm run balance:style              # how many of the shots for show come back
npm run balance:repeat             # what the same shot is worth when somebody plays nothing else
npm run balance:chance             # which balls are a gift, and whether the game sees it the same way
npm run balance:serve              # what each kind of serve is worth between equal players
npm run build     # the finished game in dist/
npm start         # serves dist/ on http://127.0.0.1:8095
```

`dist/` is a plain folder of files (about 400 kB to download) and runs from any web server or sub-folder. After a change, `npm run build` is enough: the server hands out the new files at once, and open pages get them with the next reload. Add `?all` to the address to unlock every opponent (only in a copy you have built yourself, like `?ads`). `?size=0.8` draws the players smaller or larger during play (0.87 is normal, 1 the size in the menus). `?speed` measures for three minutes how fast a phone draws the game and shows the numbers to copy; nothing is sent. `?lab` shows the log of your endless rallies (what the difficulty did, and all numbers to copy), `?ads` does the same and also offers a pretend advert after every run; "See the ad" on the title shows it at once.

Online matches need a small meeting place at Cloudflare (free): [docs/ONLINE.md](docs/ONLINE.md) says how to set it up.

Every push to `main` runs the tests, builds the game and publishes it on GitHub Pages. If a test fails, the version online stays.

| Folder            | What is in it                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/core`        | the rules: ball, shots, timing, match, computer opponent. No screen, no browser, 120 steps a second, exactly repeatable |
| `src/input`       | sensor to lean, thumb to stroke, stick and keyboard as fallback                                                         |
| `src/render`      | the 3D world: arenas, characters, ball, effects, camera                                                                 |
| `src/audio`       | sounds and music, made in code                                                                                          |
| `src/app`         | menus, score, settings, tutorial, saved progress (React)                                                                |
| `src/net`         | what two phones tell each other, tested over a simulated bad line                                                       |
| `src/profile.ts`  | experience, levels, style points and the goals of the day                                                               |
| `src/wardrobe.ts` | everything in the locker, what it costs, and an outfit as a short code                                                  |
| `src/care.ts`     | looking after the pet                                                                                                   |
| `src/game.ts`     | the lead: what is going on right now, from screen to screen; its parts are in `src/app`                                 |
| `src/road.ts`     | the way through the endless rally: who comes when, where, and how good                                                  |
| `src/roster.ts`   | the eight opponents: how they play, look and talk                                                                       |
| `tools`           | simulated matches, simulated people, and `lab.html`, a page that shows single characters and arenas                     |

The design and the reasons behind it: [docs/SPEC.md](docs/SPEC.md). How the code is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Other people's work: [CREDITS.md](CREDITS.md).
