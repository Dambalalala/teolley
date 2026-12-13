// The rules for a name on the scoreboard. One copy, used by the game (to say so straight away) and by the scoreboard
// server (which has the final say).

// 2 to 16 letters, numbers, spaces, hyphens or underscores, starting with a letter or number.
// (The server still takes names of up to 20, which is what the first version allowed.)
export const NAME_MAX = 16;
const SHAPE = /^[a-z0-9][a-z0-9 _-]{1,19}$/i;

export const cleanName = value => String(value ?? '').trim().replace(/\s+/g, ' ');
export const nameKey = name => cleanName(name).toLowerCase();

// Words a name may not have in it. They are written in ROT13 so this file isn't a wall of slurs to read.
// ANY: blocked wherever they appear. WORD: blocked only as a whole word ("rape" but not "grape").
const rot13 = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
const ANY = 'shpx phag avtt sntt ergneq ovgpu juber fyhg uvgyre cnrqb fcnfgvp'.split(' ').map(rot13);
const WORD = new Set('snt sntf anmv encr encvfg crqb pbba fcvp xvxr jbt cnxv tbbx puvax genaal qlxr abapr fcnm zbat avt wnc'.split(' ').map(rot13));
const SAFE = ['scunthorpe']; // (real words that happen to have one of the ANY words inside them)
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };
// (a letter may be repeated: "fuuuck")
const ANY_RE = ANY.map(w => new RegExp(w.split('').map(c => c + '+').join('')));

export function rude(name) {
  const split = cleanName(name).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[0-9@$!]/g, c => LEET[c] ?? c);
  let joined = split.replace(/[^a-z]/g, '');
  for (const word of SAFE) joined = joined.split(word).join('');
  if (ANY_RE.some(re => re.test(joined))) return true;
  return split.split(/[^a-z]+/).some(word => WORD.has(word));
}

// What is wrong with a name, in a few words, or '' if it will do.
export function nameProblem(name) {
  const clean = cleanName(name);
  if (clean.length < 2) return 'Use at least 2 letters or numbers.';
  if (!SHAPE.test(clean)) return 'Letters, numbers, spaces, - and _ only.';
  if (rude(clean)) return 'Pick another name.';
  return '';
}
