// The TROLLEY scoreboard: a Cloudflare Worker with one D1 database (the DB binding).
//
//   GET  /v1/scores          the top five (or ?top=10: up to ten). The same for everyone, so it costs next to nothing.
//   POST /v1/scores          one returned run: { username, score, seconds, runId }, with the player's own key as
//                            "Authorization: Bearer <64 hex>" (made up by the game, kept in the browser). The answer is
//                            the top few again (?top= as for GET), and the name's place if it is further down.
//
// Names are shared, like the initials on an arcade machine: the board shows the best score for each name, whoever
// played it. A run is only taken from the game's own page, at most every few seconds from one player or one
// connection, and only if the score is one the game could have given. None of that stops a determined cheat (a
// browser game can't), so a name can also be taken off the board by hand: see hidden.js.
import { cleanName, nameKey, nameProblem } from './names.js';
import { HIDDEN } from './hidden.js';

const ORIGIN = 'https://trolley.dantarcti.ca';
const BOARD = 'grumbleton'; // (a new value starts a fresh board; the old scores stay in the database)
const TOP = 5, MOST = 100; // (the receipt shows the top hundred names, so everyone playing can find themselves)
const MAX_SCORE = 50_000_000, MAX_PER_SECOND = 250_000; // (far past anything done yet: the best, 1.35 million in 65 s, is about 21,000 a second)
const MIN_SECONDS = 10, MAX_SECONDS = 600;
const GAP = 8_000, HOUR = 3_600_000, PER_HOUR_PLAYER = 40, PER_HOUR_IP = 80;
const KEY = /^[0-9a-f]{64}$/, RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hiddenKeys = HIDDEN.map(nameKey);

// The tables are made the first time they are needed, so a new database needs nothing doing to it.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS runs (board TEXT NOT NULL, run_id TEXT NOT NULL, player TEXT NOT NULL, ip TEXT NOT NULL,
     name TEXT NOT NULL, name_key TEXT NOT NULL, score INTEGER NOT NULL, seconds REAL NOT NULL, at INTEGER NOT NULL,
     PRIMARY KEY (board, run_id))`,
  'CREATE INDEX IF NOT EXISTS runs_player ON runs (player, at)',
  'CREATE INDEX IF NOT EXISTS runs_ip ON runs (ip, at)',
  `CREATE TABLE IF NOT EXISTS bests (board TEXT NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL,
     score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (board, name_key))`,
  'CREATE INDEX IF NOT EXISTS bests_rank ON bests (board, score DESC, at)',
  // (a random salt for the connection addresses, which are only ever kept scrambled with it, for a day)
  'CREATE TABLE IF NOT EXISTS salt (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL)',
];
let ready = null;
function setup(db) {
  ready ??= (async () => {
    await db.batch(SCHEMA.map(sql => db.prepare(sql)));
    await db.prepare('INSERT OR IGNORE INTO salt (id, value) VALUES (1, ?)').bind(hex(crypto.getRandomValues(new Uint8Array(32)))).run();
    return (await db.prepare('SELECT value FROM salt WHERE id = 1').first()).value;
  })().catch(error => { ready = null; throw error; });
  return ready;
}

const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

const CORS = { 'Access-Control-Allow-Origin': ORIGIN, Vary: 'Origin' };
function json(data, status = 200) {
  return Response.json(data, { status, headers: { ...CORS, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

// The top few, and the given name's place if it isn't among them. (Hidden names are left out of both.) Counting the
// names ahead stops at ten thousand: past that a place is "10,000", and the database is never asked to read more.
async function rankings(db, key, top = TOP) {
  const skip = hiddenKeys.length ? ` AND name_key NOT IN (${hiddenKeys.map(() => '?').join(', ')})` : '';
  const { results } = await db.prepare(`SELECT name, name_key, score FROM bests WHERE board = ?${skip} ORDER BY score DESC, at LIMIT ${top}`)
    .bind(BOARD, ...hiddenKeys).all();
  const entries = results.map((row, i) => ({ rank: i + 1, username: row.name, score: row.score, yours: row.name_key === key }));
  if (key && !hiddenKeys.includes(key) && !entries.some(row => row.yours)) {
    const mine = await db.prepare('SELECT name, score, at FROM bests WHERE board = ? AND name_key = ?').bind(BOARD, key).first();
    if (mine) {
      const ahead = await db.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM bests WHERE board = ? AND (score > ? OR (score = ? AND at < ?))${skip} LIMIT 9999)`)
        .bind(BOARD, mine.score, mine.score, mine.at, ...hiddenKeys).first();
      entries.push({ rank: ahead.n + 1, username: mine.name, score: mine.score, yours: true });
    }
  }
  return entries;
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const text = await request.text();
  if (text.length > 1024) return null;
  try { return JSON.parse(text); } catch { return null; }
}

async function post(request, env, salt, top) {
  if (request.headers.get('Origin') !== ORIGIN) return json({ error: 'origin' }, 403);
  const key = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!key || !KEY.test(key)) return json({ error: 'profile_required' }, 401);
  const body = await readBody(request);
  if (!body || typeof body !== 'object') return json({ error: 'invalid_score' }, 400);
  const name = cleanName(body.username), { score, seconds, runId } = body;
  if (nameProblem(name) || hiddenKeys.includes(nameKey(name))) return json({ error: 'invalid_name' }, 400);
  if (!Number.isSafeInteger(score) || score < 1 || score > MAX_SCORE || !Number.isFinite(seconds) ||
      seconds < MIN_SECONDS || seconds > MAX_SECONDS || score > MAX_PER_SECOND * seconds ||
      typeof runId !== 'string' || !RUN_ID.test(runId)) return json({ error: 'invalid_score' }, 400);

  const db = env.DB, now = Date.now(), day = Math.floor(now / 86_400_000);
  const player = await sha256(key), ip = await sha256(`${salt}|${day}|${request.headers.get('CF-Connecting-IP') ?? ''}`);
  // (the same run sent twice is fine: the first one stands)
  const seen = await db.prepare('SELECT 1 FROM runs WHERE board = ? AND run_id = ?').bind(BOARD, runId).first();
  if (!seen) {
    const mine = await db.prepare('SELECT COUNT(*) AS n, MAX(at) AS last FROM runs WHERE player = ? AND at > ?').bind(player, now - HOUR).first();
    const theirs = await db.prepare('SELECT COUNT(*) AS n FROM runs WHERE ip = ? AND at > ?').bind(ip, now - HOUR).first();
    if (now - (mine.last ?? 0) < GAP || mine.n >= PER_HOUR_PLAYER || theirs.n >= PER_HOUR_IP) return json({ error: 'slow_down' }, 429);
    await db.batch([
      db.prepare(`INSERT INTO runs (board, run_id, player, ip, name, name_key, score, seconds, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (board, run_id) DO NOTHING`).bind(BOARD, runId, player, ip, name, nameKey(name), score, seconds, now),
      // (the best for the name comes from the stored run, so a run sent again with a bigger score changes nothing)
      db.prepare(`INSERT INTO bests (board, name_key, name, score, at)
        SELECT board, name_key, name, score, at FROM runs WHERE board = ? AND run_id = ? AND player = ?
        ON CONFLICT (board, name_key) DO UPDATE SET name = excluded.name, score = excluded.score, at = excluded.at
        WHERE excluded.score > bests.score`).bind(BOARD, runId, player),
    ]);
    // (now and then, forget runs more than a month old: they are only kept to stop repeats and floods)
    if (Math.random() < 0.02) await db.prepare('DELETE FROM runs WHERE at < ?').bind(now - 30 * 86_400_000).run();
  }
  return json({ entries: await rankings(db, nameKey(name), top) });
}

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/' && request.method === 'GET') return json({ name: 'TROLLEY scoreboard', board: BOARD });
    if (pathname !== '/v1/scores') return json({ error: 'not_found' }, 404);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
    }
    try {
      const salt = await setup(env.DB);
      const top = Math.min(MOST, Math.max(1, parseInt(searchParams.get('top'), 10) || TOP));
      if (request.method === 'GET') return json({ entries: await rankings(env.DB, null, top) });
      if (request.method === 'POST') return await post(request, env, salt, top);
      return json({ error: 'method' }, 405);
    } catch (error) {
      console.error(error);
      return json({ error: 'unavailable' }, 503);
    }
  },
};
