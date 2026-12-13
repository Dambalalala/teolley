# TROLLEY scoreboard

A Cloudflare Worker with one D1 database. The game (on GitHub Pages) asks it for the top hundred names (each name's
best), and sends it a run when the player presses POST on the receipt. A run goes up if it took 10 s to 10 min, and
scored at most 50 million and 250,000 a second.

- `worker.mjs` – the server. Its tables are made the first time it runs, so a new database needs nothing doing to it.
- `names.js` – the rules for a name (length, letters, rude words). The game uses the same file.
- `hidden.js` – names kept off the board by hand. Add one, push, and it's gone after the next deploy.
- `wrangler.jsonc` – the Cloudflare settings.

To start a fresh board, change `BOARD` in `worker.mjs`. The old scores stay in the database.

## Putting it on Cloudflare (once)

1. Sign up at dash.cloudflare.com (the free plan).
2. Workers & Pages → Create application → GitHub. Let Cloudflare see the `teolley` repository.
3. Pick `Dambalalala/teolley`. Project name: `trolley-scoreboard` (it has to match `wrangler.jsonc`).
   Under Advanced settings, set the path to `leaderboard`. Leave the commands as they are. Save and Deploy.

The first deploy makes the database (if it doesn't, make a D1 database called `trolley-scoreboard` in the dashboard
and deploy again). After that every push to `main` deploys it.

It lives at https://trolley-scoreboard.tide8edit.workers.dev (set up 13 Dec 2026), and `ENDPOINT` in
`game-v2/leaderboard.js` points there.

## Trying it locally

`npm install`, then `npx wrangler dev`. It runs on http://127.0.0.1:8787 with its own local database.
