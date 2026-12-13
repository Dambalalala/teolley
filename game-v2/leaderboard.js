// The game's side of the high scores. (The server is in /leaderboard, and so are the rules for names, shared by both.)
import { NAME_MAX, cleanName, nameProblem } from '../leaderboard/names.js?v=sound2';
export { NAME_MAX, cleanName, nameProblem };

// Where the high scores live: Dan's own Cloudflare account, deployed from /leaderboard in this repository.
const ENDPOINT = 'https://trolley-scoreboard.tide8edit.workers.dev/v1/scores';
const STORAGE = 'trolley-player-v1';
const KEY = /^[0-9a-f]{64}$/;
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

// The player, as kept in this browser: a name ('' for none) and a private key made up here the first time, which is
// how the high scores tell one player's runs from another's.
export function readPlayer() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE));
    if (saved && KEY.test(saved.key)) {
      const name = typeof saved.name === 'string' ? cleanName(saved.name) : '';
      return { name: name && !nameProblem(name) ? name : '', key: saved.key };
    }
  } catch (e) {}
  return null;
}
export function savePlayer(name, previous) {
  const player = { name, key: previous?.key ?? hex(crypto.getRandomValues(new Uint8Array(32))) };
  try { localStorage.setItem(STORAGE, JSON.stringify(player)); } catch (e) {}
  return player;
}
// (a run's own id, so the same run sent twice only counts once)
export function runId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = hex(b); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const SAYS = { invalid_name: 'Pick another name.', invalid_score: "This score can't go up.", slow_down: 'Too many at once. Try again in a minute.' };
// The high scores (the top few, and the player's own place if further down), after posting a run if one is given.
// If that fails the error's message is what to tell the player, and its code says which kind of failure it was.
export async function getBoard(player, run, top = 5) {
  const url = new URL(ENDPOINT), headers = {};
  if (player?.key) headers.Authorization = 'Bearer ' + player.key;
  if (player?.name && !run) url.searchParams.set('username', player.name);
  if (top !== 5) url.searchParams.set('top', top);
  if (run) headers['Content-Type'] = 'application/json';
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 8000);
  try {
    let response, data = {};
    try {
      response = await fetch(url, { method: run ? 'POST' : 'GET', headers, signal: controller.signal,
        body: run ? JSON.stringify({ username: player.name, ...run }) : undefined });
      data = await response.json().catch(() => ({}));
    } catch (e) { response = null; }
    if (response?.ok && Array.isArray(data.entries)) return data.entries;
    const code = response ? data.error || 'unavailable' : 'offline';
    throw Object.assign(new Error(SAYS[code] || "Couldn't reach the high scores."), { code });
  } finally {
    clearTimeout(timer);
  }
}
