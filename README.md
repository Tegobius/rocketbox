# Rocketbox

Party games for one big screen, played from everyone's phone.

1. On the big screen, open a box on the landing page. That creates a room with a 4-letter code.
2. On a phone, go to `/play` (or scan the QR code), then enter the code and a name.
3. Choose a stamp. It appears in the lobby on the big screen.
4. When everyone has a stamp, the first player to have joined presses "Imos aló" on their phone.

The site is in Spanish. The first game is **Ni parecido**, for 4 to 20 players: write a title, draw the one you
receive, guess the drawing you receive, then watch each thread unravel on the big screen. The other boxes are closed.

## Run it

```sh
npm install
npm run dev
```

To join from a real phone, open the big screen at your computer's network address, such as
`http://192.168.1.20:8787`, instead of `localhost`. The QR code uses whatever address the big screen is on.

`npm test` runs the rules tests. To play through a game quickly, `npx wrangler dev --var TIME_SCALE:4` runs every
timer four times as fast. `npm run deploy` publishes to your Cloudflare account.

## Where things are

| Path | What it does |
| --- | --- |
| `public/shared/games.js` | The list of boxes. Add or rename a game here. Boxes without `minPlayers` stay closed. |
| `public/shared/stamps.js` | The stamps and how they are drawn. |
| `src/room.js` | Room rules: joining, names, stamps, starting. |
| `src/ni-parecido/game.js` | The game's rules: phases, timers, passing, scoring, votes, awards. Timers are in `MS`. |
| `src/ni-parecido/match.js` | Decides whether a guess is close enough to a title. |
| `src/ni-parecido/titles.js` | Categories, and the titles used when someone leaves theirs blank. |
| `public/ni-parecido/` | The game on the big screen (`screen.js`) and on phones (`phone.js`), and the drawings. |
| `src/worker.js` | The Cloudflare Worker and the `Room` Durable Object that keeps screens in sync. |
| `public/host.js`, `public/play.js` | The big screen and the phone. |

A room closes when the host closes it, or after it has been empty for 30 to 60 minutes.
