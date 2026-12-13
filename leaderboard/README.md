# TROLLEY scoreboard

A Cloudflare Worker with one D1 database. The game (on GitHub Pages) asks it for the top five and sends it returned runs.

- `worker.mjs` – the server. Its tables are made the first time it runs, so a new database needs nothing doing to it.
- `names.js` – the rules for a name (length, letters, rude words). The game uses the same file.
- `hidden.js` – names kept off the board by hand. Add one, push, and it's gone after the next deploy.
- `wrangler.jsonc` – the Cloudflare settings.

To start a fresh board, change `BOARD` in `worker.mjs`. The old scores stay in the database.

## Putting it on Cloudflare (once)

1. Sign up at dash.cloudflare.com (free).
2. Workers & Pages → Create → Import a repository → connect GitHub → pick `Dambalalala/teolley`.
3. Project name `trolley-scoreboard`. Under Advanced settings, set the path (root directory) to `leaderboard`. Deploy.

The first deploy makes the database. After that, every push to `main` deploys it again. Then set `ENDPOINT` in
`game-v2/leaderboard.js` to the new `https://trolley-scoreboard.<your-subdomain>.workers.dev/v1/scores` address.

## Trying it locally

`npm install`, then `npx wrangler dev`. It runs on http://127.0.0.1:8787 with its own local database.
