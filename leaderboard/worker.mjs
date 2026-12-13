const ORIGIN = 'https://trolley.dantarcti.ca';
const BOARD = 'grumbleton-v1';
const MAX_SCORE = 2000000;
const NAME = /^[a-z0-9][a-z0-9 _-]{1,19}$/i;
const RUN_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const normalize = name => typeof name === 'string' ? name.trim().replace(/ +/g, ' ') : '';

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Access-Control-Allow-Origin': ORIGIN,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function playerId(request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!token) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}

async function rankings(db, id, nameKey = null, submitted = null) {
  let recent = [];
  if (id) {
    const { results } = await db.prepare(`
      SELECT score, finished_at, run_id, name_key
      FROM (
        SELECT score, finished_at, run_id, name_key FROM named_runs WHERE board = ? AND player_id = ?
        UNION ALL
        SELECT r.score, r.finished_at, r.run_id, s.name_key FROM score_runs AS r
        JOIN scores AS s USING (board, player_id) WHERE r.board = ? AND r.player_id = ?
        UNION ALL
        SELECT best_score, reached_at, 'previous-best', name_key FROM scores
        WHERE board = ? AND player_id = ?
          AND NOT EXISTS (SELECT 1 FROM score_runs WHERE board = ? AND player_id = ?)
      )
      WHERE ? IS NULL OR name_key = ?
      ORDER BY finished_at DESC, run_id DESC LIMIT 5
    `).bind(BOARD, id, BOARD, id, BOARD, id, BOARD, id, nameKey, nameKey).all();
    // Older clients omit the selected name on a read.
    nameKey ??= results[0]?.name_key ?? null;
    recent = results.map(({ score, finished_at, run_id }) => ({
      score, finished_at, previous_best: run_id === 'previous-best', current: run_id === submitted,
    }));
  }
  // Rank by reusable display name. Read old bests alongside shared-name submissions.
  const { results } = await db.prepare(`
    WITH candidates AS (
      SELECT name_key, username, best_score, reached_at FROM scores WHERE board = ?
      UNION ALL
      SELECT name_key, username, best_score, reached_at FROM named_scores WHERE board = ?
    ), best_for_name AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY name_key ORDER BY best_score DESC, reached_at, username) AS slot
      FROM candidates
    ), ranked AS (
      SELECT name_key, username, best_score,
        ROW_NUMBER() OVER (ORDER BY best_score DESC, reached_at, name_key) AS position
      FROM best_for_name WHERE slot = 1
    )
    SELECT position AS rank, username, best_score AS score, name_key = ? AS yours
    FROM ranked WHERE position <= 5 OR name_key = ? ORDER BY position
  `).bind(BOARD, BOARD, nameKey, nameKey).all();
  return json(id ? { entries: results, recent } : { entries: results });
}

async function saveScore(request, db, id) {
  if (!id) return json({ error: 'profile_required' }, 401);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'invalid_score' }, 415);
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'invalid_score' }, 400);
  const decoder = new TextDecoder();
  let size = 0, raw = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1024) {
      await reader.cancel();
      return json({ error: 'invalid_score' }, 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  let score, seconds, username, runId;
  try {
    ({ score, seconds, username, runId } = JSON.parse(raw + decoder.decode()));
  } catch {
    return json({ error: 'invalid_score' }, 400);
  }
  username = normalize(username);
  if (!NAME.test(username)) return json({ error: 'invalid_name' }, 400);
  if (!Number.isSafeInteger(score) || score < 1 || score > MAX_SCORE ||
      !Number.isFinite(seconds) || seconds < 10 || seconds > 600) return json({ error: 'invalid_score' }, 400);
  if (runId !== undefined && (typeof runId !== 'string' || !RUN_ID.test(runId))) return json({ error: 'invalid_score' }, 400);
  // Accept runs from older pages that were already open when this version shipped.
  runId ??= crypto.randomUUID();

  const nameKey = username.toLowerCase();
  // Insert the run first and take its stored score for the public best. Retried
  // requests cannot replace a run, including runs already posted by v2 clients.
  await db.batch([
    db.prepare(`
      INSERT INTO named_runs (board, player_id, run_id, name_key, username, score, finished_at)
      SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM score_runs WHERE board = ? AND player_id = ? AND run_id = ?)
      ON CONFLICT (board, player_id, run_id) DO NOTHING
    `).bind(BOARD, id, runId, nameKey, username, score, Date.now(), BOARD, id, runId),
    db.prepare(`
      INSERT INTO named_scores (board, name_key, username, best_score, reached_at)
      SELECT r.board, r.name_key, COALESCE(s.username, r.username), r.score, r.finished_at
      FROM named_runs AS r LEFT JOIN scores AS s USING (board, name_key)
      WHERE r.board = ? AND r.player_id = ? AND r.run_id = ?
      ON CONFLICT (board, name_key) DO UPDATE SET
        best_score = excluded.best_score, reached_at = excluded.reached_at
      WHERE excluded.best_score > named_scores.best_score
    `).bind(BOARD, id, runId),
  ]);
  return rankings(db, id, nameKey, runId);
}

export default {
  async fetch(request, env) {
    const { pathname: path, searchParams } = new URL(request.url);
    if (path === '/' && request.method === 'GET') return json({ name: 'Trolley Scoreboard', board: BOARD });
    if (path !== '/v1/scores') return json({ error: 'not_found' }, 404);
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': ORIGIN,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Max-Age': '3600',
        },
      });
    }
    if (request.method === 'POST' && request.headers.get('Origin') !== ORIGIN) return json({ error: 'origin' }, 403);
    try {
      const id = await playerId(request);
      if (request.method === 'GET') {
        const name = normalize(searchParams.get('username'));
        return await rankings(env.DB, id, id && NAME.test(name) ? name.toLowerCase() : null);
      }
      if (request.method === 'POST') return await saveScore(request, env.DB, id);
      return json({ error: 'method' }, 405);
    } catch {
      return json({ error: 'unavailable' }, 503);
    }
  },
};
