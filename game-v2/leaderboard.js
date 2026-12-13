const ENDPOINT = 'https://trolley-scoreboard.melodicebony6.chatgpt.site/v1/scores';
const STORAGE = 'trolley-player-v1';
const NAME = /^[a-z0-9][a-z0-9 _-]{1,19}$/i;

export const cleanName = value => value.trim().replace(/ +/g, ' ');
export const validName = name => NAME.test(name);

export function readPlayer() {
  try {
    const player = JSON.parse(localStorage.getItem(STORAGE));
    if (validName(player?.name ?? '') && /^[0-9a-f]{64}$/.test(player.key)) return player;
  } catch {}
  return null;
}

export function savePlayer(name, previous) {
  const key = previous?.key ?? Array.from(crypto.getRandomValues(new Uint8Array(32)),
    value => value.toString(16).padStart(2, '0')).join('');
  const player = { name, key };
  try { localStorage.setItem(STORAGE, JSON.stringify(player)); } catch {}
  return player;
}

export async function getLeaderboard(player, run) {
  const url = new URL(ENDPOINT);
  const headers = {};
  if (player) headers.Authorization = 'Bearer ' + player.key;
  if (player && !run) url.searchParams.set('username', player.name);
  if (run) headers['Content-Type'] = 'application/json';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, {
      method: run ? 'POST' : 'GET',
      headers,
      signal: controller.signal,
      body: run ? JSON.stringify({ username: player.name, ...run }) : undefined,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'unavailable');
    if (!Array.isArray(data.entries)) throw new Error('unavailable');
    return { entries: data.entries, recent: Array.isArray(data.recent) ? data.recent : [] };
  } finally {
    clearTimeout(timeout);
  }
}
