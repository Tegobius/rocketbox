# Rocketbox

Party games for one big screen, played from everyone's phone.

1. On the big screen, open a box on the landing page. That creates a room with a 4-letter code.
2. On a phone, go to `/play` (or scan the QR code), then enter the code and a name.
3. Choose a stamp. It appears in the lobby on the big screen.
4. When everyone has a stamp, start the game from the big screen.

The games themselves are placeholders for now.

## Run it

```sh
npm install
npm run dev
```

To join from a real phone, open the big screen at your computer's network address, such as
`http://192.168.1.20:8787`, instead of `localhost`. The QR code uses whatever address the big screen is on.

`npm test` runs the room rules tests. `npm run deploy` publishes to your Cloudflare account.

## Where things are

| Path | What it does |
| --- | --- |
| `public/shared/games.js` | The list of boxes. Add or rename a game here. |
| `public/shared/stamps.js` | The stamps and how they are drawn. |
| `src/room.js` | Room rules: joining, names, stamps, starting. |
| `src/worker.js` | The Cloudflare Worker and the `Room` Durable Object that keeps screens in sync. |
| `public/host.js`, `public/play.js` | The big screen and the phone. |

A room closes when the host closes it, or after it has been empty for 30 to 60 minutes.
