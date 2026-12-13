const ORIGIN = 'https://trolley.dantarcti.ca';
const BOARD = 'grumbleton-v1';
const MAX_SCORE = 2000000;
const NAME = /^[a-z0-9][a-z0-9 _-]{1,19}$/i;
const RUN_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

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

async function rankings(db, id, submitted = null) {
  const { results } = await db.prepare(`
    WITH ranked AS (
      SELECT player_id, username, best_score,
        ROW_NUMBER() OVER (ORDER BY best_score DESC, reached_at, player_id) AS position
      FROM scores WHERE board = ?
    )
    SELECT position AS rank, username, best_score AS score, player_id = ? AS yours
    FROM ranked WHERE position <= 5 OR player_id = ? ORDER BY position
  `).bind(BOARD, id, id).all();
  if (!id) return json({ entries: results });
  const { results: recent } = await db.prepare(`
    SELECT score, finished_at, run_id = 'previous-best' AS previous_best, run_id = ? AS current
    FROM (
      SELECT score, finished_at, run_id FROM score_runs WHERE board = ? AND player_id = ?
      UNION ALL
      SELECT best_score, reached_at, 'previous-best' FROM scores
      WHERE board = ? AND player_id = ?
        AND NOT EXISTS (SELECT 1 FROM score_runs WHERE board = ? AND player_id = ?)
    )
    ORDER BY finished_at DESC, run_id DESC LIMIT 5
  `).bind(submitted, BOARD, id, BOARD, id, BOARD, id).all();
  return json({ entries: results, recent });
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
  username = typeof username === 'string' ? username.trim().replace(/ +/g, ' ') : '';
  if (!NAME.test(username)) return json({ error: 'invalid_name' }, 400);
  if (!Number.isSafeInteger(score) || score < 1 || score > MAX_SCORE ||
      !Number.isFinite(seconds) || seconds < 10 || seconds > 600) return json({ error: 'invalid_score' }, 400);
  if (runId !== undefined && (typeof runId !== 'string' || !RUN_ID.test(runId))) return json({ error: 'invalid_score' }, 400);
  // Accept runs from older pages that were already open when this version shipped.
  runId ??= crypto.randomUUID();

  const time = Date.now();
  try {
    await db.batch([
      db.prepare(`
        INSERT INTO score_runs (board, player_id, run_id, score, finished_at)
        SELECT s.board, s.player_id, 'previous-best', s.best_score, s.reached_at
        FROM scores AS s WHERE s.board = ? AND s.player_id = ?
          AND NOT EXISTS (SELECT 1 FROM score_runs WHERE board = s.board AND player_id = s.player_id)
      `).bind(BOARD, id),
      db.prepare(`
        INSERT INTO scores (board, player_id, username, name_key, best_score, reached_at)
        SELECT ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM score_runs WHERE board = ? AND player_id = ? AND run_id = ?)
        ON CONFLICT (board, player_id) DO UPDATE SET
          username = excluded.username, name_key = excluded.name_key,
          best_score = MAX(scores.best_score, excluded.best_score),
          reached_at = CASE WHEN excluded.best_score > scores.best_score THEN excluded.reached_at ELSE scores.reached_at END
      `).bind(BOARD, id, username, username.toLowerCase(), score, time, BOARD, id, runId),
      db.prepare(`
        INSERT INTO score_runs (board, player_id, run_id, score, finished_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (board, player_id, run_id) DO NOTHING
      `).bind(BOARD, id, runId, score, time),
    ]);
  } catch (error) {
    if (String(error).includes('scores.board, scores.name_key')) return json({ error: 'name_taken' }, 409);
    throw error;
  }
  return rankings(db, id, runId);
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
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
      if (request.method === 'GET') return await rankings(env.DB, id);
      if (request.method === 'POST') return await saveScore(request, env.DB, id);
      return json({ error: 'method' }, 405);
    } catch {
      return json({ error: 'unavailable' }, 503);
    }
  },
};
