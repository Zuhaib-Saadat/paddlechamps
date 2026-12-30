# Playing online

**Play online** on the title page offers two things:

- **Lobby with friends.** One link for everybody, up to eight. The first two of the line play to 7, the winner stays, the loser goes to the end. Whoever waits can sit in the stands: they watch the match live, throw emojis, and what they write appears in a bubble above their head, on everybody's phone. With two people it is a plain match with rematches.
  **The lobby is home.** After every match everybody is back there: it says who won and how, shows the wins of all, who plays next, and "Play next" for those two. Whoever sat in the stands is taken along to the next match by itself, unless they got up or are writing. Whoever opened the lobby is its host and chooses its name and its arena (or "Surprise arena", another one every match). If the host is away, the first one who is there can choose; if they leave for good, that person is the host. Behind the lobby everybody sees that arena, and on its court the two who play next, with their names; the winner of the last match is cheered there first.
- **Random opponent.** The first two who look for a match get each other. Nothing that somebody has typed is ever shown to a stranger: names come from a list in the game and there is no chat, only the faces, phrases and moves that every game knows. After a match there is a result card with "Rematch" or "Find another".

## Who does what

| | |
|---|---|
| `src/net/online.ts` | One rally: what the two phones tell each other. Each phone judges its own racket and every ball that flies towards its own player |
| `src/net/duel.ts` | One match: ready, pause, broken line, reload, rematch. After every interruption the point is played again, from a score both agree on |
| `src/net/wire.ts` | Two ways to the other phone at once: the first copy of everything counts |
| `src/net/direct.ts` | The direct way from phone to phone (WebRTC) |
| `src/net/watch.ts` | The stands: plays the match of two others again from what they tell each other |
| `src/net/meeting.ts` | The line to the meeting place. Repairs itself |
| `src/app/club.ts` | The lobby or the stranger as this phone sees it |
| `meet/room.ts` | The line of a lobby, without any network, so that it can be tested |
| `meet/worker.ts` | The meeting place itself: a Cloudflare Worker with one Durable Object per lobby. It passes messages on and keeps the line; an hour after the last one has left it forgets the lobby |

**Two ways at once.** Through the meeting place a message travels phone, server, phone, and one lost packet holds up everything behind it. On mobile data that was 450 ms and stutters (first real report, 2026-12-30). So in a lobby the two phones also open a direct way. Everything goes both ways and the first copy counts; hits and points are numbered, come out in order and only once, and are repeated on the direct way every 50 ms until they are confirmed. Nobody has to notice when the direct way closes, and it is opened again, four tries in all. Some mobile networks do not let phones reach each other; then the meeting place does it alone. After a match the lobby says which one it was: "90 ms direct" or "450 ms by server".

On the direct way both phones learn each other's internet address. That is fine among people who have sent each other a link, but **never between strangers**: a random match always goes through the meeting place. The address of a phone as seen from outside comes from Cloudflare's free STUN server. A relay that is close to both players (TURN, for example Cloudflare's) would help where the direct way does not open, and strangers too, without showing any address. It needs a key of its own and is not built.

**When an answer is late** the ball lingers at the opponent's racket instead of flying on and jumping back. When a throw and a serve arrive together after a hiccup, the serve waits until there was as much warning as there was over there.

**Watching costs the players nothing.** Those who watch send nothing to the players. The meeting place passes every message of a match on to the other player first and to the stands after that. In the stands the ball flies a little slower on its way to each player, by as much as that player's answers usually need, so that it is just there when the answer comes. Whoever comes in late, loses the line or puts the phone away begins again with the next serve, from the score of the meeting place.

Bubbles and emojis belong above the opponent and beside the table, never over it. One bubble at a time; the meeting place limits how often somebody may write or throw. Strangers have no stands and no chat. The last 100 messages stay, to scroll back to; a message written while the line is away for a moment is sent as soon as it is back.

**Stickers, emojis, phrases and moves** (`src/emotes.ts`) go to the meeting place as a number and from there to everybody in the room, not along the match's own two ways: they are never urgent, and the last "Good game!" has to arrive although the next pair is already set. The numbers must never change, only new ones may be added; a game drops numbers it does not know. The other phone shows them only while the ball rests. At most one every 0.4 seconds, and they can be switched off in the settings.

Both players get the same help (`even()` in `game.ts`): same timing windows, same footwork. Only how late their swipes arrive stays each player's own.

A phone could lie about its own hits. Among friends that does not matter; before there is ever a ranking it has to be solved.

`VERSION` in `online.ts` goes up whenever two versions of the game could no longer play each other.

## Setting it up, once

1. Make a free account at Cloudflare and open **Workers & Pages** there once, so that it gives the account its address.
2. **My Profile, API Tokens, Create Token**, template **Edit Cloudflare Workers**. Choose your account, and for the zones "All zones".
3. In this repository on GitHub: **Settings, Secrets and variables, Actions, New repository secret**. Name `CLOUDFLARE_API_TOKEN`, value: the token. It belongs nowhere else.
4. Run the workflow again (**Actions, Publish the game, Run workflow**).

The workflow publishes the meeting place first and builds the game with its address. Without the secret the game is built without the online mode, and the button is not there.

## Trying it on one computer

```
npx wrangler@4.177.0 dev --config meet/wrangler.jsonc --port 5197
VITE_MEET=http://127.0.0.1:5197 npm run dev
```

Open the game in two different browsers (or one of them in a private window): two tabs of the same browser count as the same phone.

## What it costs

Nothing up to 100,000 requests a day; 20 messages count as one request. A match of five minutes needs about 650, so about 150 matches a day. After that new matches fail until midnight UTC. Nothing is ever charged on the free plan.
