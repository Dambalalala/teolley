// The game's side of the high scores. (The server is in /leaderboard, and so are the rules for names, shared by both.)
import { NAME_MAX, cleanName, nameKey, nameProblem } from '../leaderboard/names.js?v=weather1';
export { NAME_MAX, cleanName, nameKey, nameProblem };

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
async function requestBoard(url, options, timeout) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeout);
  try {
    let response, data = {};
    try {
      response = await fetch(url, { ...options, signal: controller.signal });
      data = await response.json().catch(() => ({}));
    } catch (e) { response = null; }
    if (response?.ok && Array.isArray(data.entries)) return data.entries;
    const code = response ? data.error || 'unavailable' : 'offline';
    throw Object.assign(new Error(SAYS[code] || "Couldn't reach the high scores."), { code });
  } finally {
    clearTimeout(timer);
  }
}

// Read the public rankings, or post a run and get the player's place as well.
export async function getBoard(player, run, top = 5) {
  const url = new URL(ENDPOINT);
  if (top !== 5) url.searchParams.set('top', top);
  if (run) {
    return requestBoard(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + player.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: player.name, ...run }),
    }, 8000);
  }

  // A plain GET lets the browser fetch the public scores without a CORS preflight.
  try {
    return await requestBoard(url, {}, 4000);
  } catch (error) {
    if (error.code !== 'offline' && error.code !== 'unavailable') throw error;
    await new Promise(resolve => setTimeout(resolve, 300));
    return requestBoard(url, {}, 8000);
  }
}
