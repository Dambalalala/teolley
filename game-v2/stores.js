import { C } from './core.js?v=weather3';
import { Batch, GEO, FM, frame, bx, cy, rng, tbox } from './util.js?v=weather3';
import { FONT, textFit } from './textures.js?v=weather3';
import { W, sb, staticBox, staticCyl } from './world.js?v=weather3';

// The supermarkets: Harrisons at the top of the hill, where the trolley is found, and Spendwells at the bottom, where
// it goes back. Each is a big shed, built the way they are: a brick plinth with the walls above it, a canopy on thin
// posts over windows you can see the shop through, an entrance you can't miss (a glass portal at Spendwells, a clock
// tower at Harrisons, from when every supermarket had one), offers in the windows, bollards against ram-raiders, and
// the odd things that collect outside (a cash machine, flowers for sale, the gas bottle cage).
// Everything printed on a shop (its name, the view in through the glass, the posters) is one picture, so each shop's
// print is drawn at once.

const T = C.T;
const DISP = '"Bungee","Arial Black",Impact,sans-serif';
const FRAME = 0x3a3f45; // powder-coated aluminium: window frames, doors, bollards
const _v = new T.Vector3();
const tp = (F, x, y, z) => { _v.set(x, y, z).applyMatrix4(F); return [_v.x, _v.y, _v.z]; };
const wp = (F, x, y, z) => new T.Vector3(x, y, z).applyMatrix4(F);
const PYRAMID = new T.ConeGeometry(1, 1, 4);
let GLASS = null, STEEL = null; // (the doors' own materials: they move, so they aren't in the shop's batches)
const glassMat = () => GLASS ??= new T.MeshLambertMaterial({ color: 0xc4dbe3, transparent: true, opacity: 0.3, depthWrite: false });
// A glass door leaf in its frame, w across and h high, standing on its own middle: one is built for each leaf, to slide.
function leaf(w, h) {
  STEEL ??= new T.MeshLambertMaterial({ color: FRAME });
  const B = new Batch(), g = new T.Group();
  bx(B, null, 0.06, h, 0.05, -w / 2 + 0.03, h / 2, 0); bx(B, null, 0.06, h, 0.05, w / 2 - 0.03, h / 2, 0);
  bx(B, null, w, 0.12, 0.05, 0, 0.06, 0); bx(B, null, w, 0.07, 0.05, 0, h - 0.035, 0);
  const frame = new T.Mesh(B.geometry(), STEEL), pane = new T.Mesh(new T.PlaneGeometry(w - 0.1, h - 0.19), glassMat());
  pane.position.set(0, 0.12 + (h - 0.19) / 2, 0); frame.castShadow = true;
  g.add(frame, pane); g.userData.animated = true; return g;
}
// The doors part when the trolley comes up to them, or is put away through them, and close again after it.
export function stepDoors(dt) {
  if (!W?.doors.length) return;
  const tr = C.trolley, p = tr && tr.pos(), K = tr?.parking, cam = C.camera.position;
  for (const D of W.doors) {
    // (only drawn from near enough to see them: the leaves aren't in the batches that are left out from far away)
    const near = (cam.x - D.x) ** 2 + (cam.z - D.z) ** 2 < 150 ** 2;
    for (const L of D.leaves) L.obj.visible = near;
    let want = false;
    if (p && Math.abs(p.y - D.y) < 4) {
      const dx = p.x - D.x, dz = p.z - D.z, ahead = dx * D.nx + dz * D.nz, side = Math.abs(dx * D.nz - dz * D.nx);
      want = side < D.half + 1.2 && ((ahead > 0.2 && ahead < 6) || (!!K && !K.hit && ahead > -2.5));
    }
    if (want && !D.opening && D.open < 0.5) C.audio.sfx('doors');
    D.opening = want;
    D.open = Math.min(1, Math.max(0, D.open + (want ? dt / 0.45 : -dt / 1.1)));
    const e = D.open * D.open * (3 - 2 * D.open);
    for (const L of D.leaves) L.obj.position.copy(L.base).addScaledVector(L.axis, L.travel * e);
  }
}
function shutDoors() { for (const D of W.doors) { D.open = 0; D.opening = false; for (const L of D.leaves) L.obj.position.copy(L.base); } }

export const SPENDWELLS = {
  name: 'SPENDWELLS', split: ['SPEND', 'WELLS'], bg: '#f26a1b', fg: '#ffffff', ink: '#1d3d8f', wall: 'FRESH  ·  FOOD  ·  VALUE',
  aisles: ['BAKERY', 'FRUIT & VEG', 'TILLS'],
  posters: [
    { bg: '#f26a1b', burst: '#ffd21f', top: 50, lines: [['3 FOR', 28, '#1d3d8f', 1], ['£2', 46, '#1d3d8f', 1], ['MIX & MATCH', 15, '#ffffff']] },
    { bg: '#1d3d8f', top: 26, lines: [['MEAL', 32, '#ffffff', 1], ['DEAL', 32, '#ffffff', 1], ['£3.50', 36, '#ffd21f', 1], ['(was £3)', 16, '#ffffff']] },
    { bg: '#ffffff', top: 22, lines: [["WE'RE", 22, '#f26a1b', 1], ['HIRING', 26, '#f26a1b', 1], ['TROLLEY', 21, '#1d3d8f', 1], ['COLLECTORS', 17, '#1d3d8f', 1], ['Ask in store', 15, '#333333']] },
    { bg: '#ffd21f', top: 26, lines: [['PRICES', 26, '#c8102e', 1], ['DOWN', 36, '#c8102e', 1], ['on 100s of lines', 16, '#16161a'], ['(and up on', 14, '#16161a'], ['the rest)', 14, '#16161a']] },
    { bg: '#3a9a4a', top: 30, lines: [['BAG', 26, '#ffffff', 1], ['FOR', 20, '#ffffff', 1], ['LIFE', 26, '#ffffff', 1], ['10p', 34, '#ffd21f', 1]] },
  ],
  totem: ['OPEN 7AM – 10PM', 'CAFÉ', 'PHARMACY', 'CLICK & COLLECT', 'PETROL'],
};
export const HARRISONS = {
  name: 'HARRISONS', bg: '#0c5a37', fg: '#ffd21f', ink: '#0c5a37', wall: 'HARRISONS  ·  SINCE 1974',
  aisles: ['BAKERY', 'FRUIT & VEG', 'TILLS'],
  posters: [
    { bg: '#ffd21f', top: 34, lines: [['2 FOR', 28, '#0c5a37', 1], ['£5', 46, '#0c5a37', 1], ['SELECTED', 16, '#16161a'], ['PIZZAS', 16, '#16161a']] },
    { bg: '#0c5a37', top: 40, lines: [['FRESH', 26, '#ffd21f', 1], ['BREAD', 26, '#ffd21f', 1], ['baked in store', 16, '#ffffff'], ['every morning', 16, '#ffffff']] },
    { bg: '#ffffff', top: 22, lines: [['PLEASE', 18, '#0c5a37', 1], ['RETURN', 18, '#0c5a37', 1], ["OTHER SHOPS'", 16, '#16161a'], ['TROLLEYS TO', 16, '#16161a'], ['THEIR OWN SHOP', 16, '#16161a'], ['Thank you', 14, '#0c5a37']] },
    { bg: '#0c5a37', top: 40, lines: [['SINCE', 18, '#ffffff', 1], ['1974', 36, '#ffd21f', 1], ['proudly', 15, '#ffffff'], ['Grumbleton', 18, '#ffffff']] },
  ],
};

// ---------------- the print ----------------
// The parts are packed into one square picture in rows, tallest first. at[id]: where each part is, as [u0, v0, u1, v1].
function atlas(parts, size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), at = {}, PAD = 4; let x = 0, y = 0, row = 0;
  for (const p of [...parts].sort((a, b) => b.h - a.h)) {
    if (x + p.w > size) { x = 0; y += row + PAD; row = 0; }
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, p.w, p.h); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle'; p.draw(g, p.w, p.h); g.restore();
    at[p.id] = [(x + 0.5) / size, 1 - (y + p.h - 0.5) / size, (x + p.w - 0.5) / size, 1 - (y + 0.5) / size];
    x += p.w + PAD; row = Math.max(row, p.h);
  }
  const tex = new T.CanvasTexture(c); tex.anisotropy = 8; tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
  return { tex, at };
}
// a piece of a part: fractions across (x) and up (y) it
const sub = (uv, x0, y0, x1, y1) => [uv[0] + (uv[2] - uv[0]) * x0, uv[1] + (uv[3] - uv[1]) * y0, uv[0] + (uv[2] - uv[0]) * x1, uv[1] + (uv[3] - uv[1]) * y1];

const GOODS = ['#d8262c', '#f2c81f', '#2f6db5', '#f6f2e7', '#3a9a4a', '#f07f1f', '#7a3a8a', '#e85a8a', '#1d3d8f', '#9a6a3a', '#ffffff', '#5ab4d6', '#c8102e', '#2a2a2e'];
// a run of shelving seen from the front, n shelves high, stocked
function stock(g, r, x, y, w, h, n) {
  g.fillStyle = '#4c5156'; g.fillRect(x, y, w, h);
  const sh = h / n;
  for (let i = 0; i < n; i++) {
    const base = y + (i + 1) * sh - 1.2;
    for (let px = x + 0.8; px < x + w - 0.8;) {
      const pw = 1.5 + r() * 4.5, ph = sh * (0.4 + r() * 0.45);
      g.fillStyle = GOODS[Math.floor(r() * GOODS.length)]; g.fillRect(px, base - ph, Math.min(pw, x + w - 0.8 - px), ph);
      px += pw + 0.4;
    }
    g.fillStyle = '#e8eaec'; g.fillRect(x, base, w, 1.2);
  }
}
function lights(g, w, y, lw, lh, gap) { g.fillStyle = '#fffdf2'; for (let x = (gap - lw) / 2; x < w; x += gap) g.fillRect(x, y, lw, lh); }
function hangSign(g, B, text, cx, y, w, h) {
  g.strokeStyle = '#6b7075'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - w * 0.35, 0); g.lineTo(cx - w * 0.35, y); g.moveTo(cx + w * 0.35, 0); g.lineTo(cx + w * 0.35, y); g.stroke();
  g.fillStyle = B.bg; g.fillRect(cx - w / 2, y, w, h); g.fillStyle = B.fg; textFit(g, text, cx, y + h / 2 + 1, w - 6, h * 0.78, FONT, '700');
}
// the glass in front of it all: a little dark and blue-grey, darker under the ceiling, with the sky's streaks on it
function glazed(g, w, h, r) {
  g.fillStyle = 'rgba(112,142,158,.2)'; g.fillRect(0, 0, w, h);
  const top = g.createLinearGradient(0, 0, 0, h * 0.4); top.addColorStop(0, 'rgba(40,50,58,.22)'); top.addColorStop(1, 'rgba(40,50,58,0)'); g.fillStyle = top; g.fillRect(0, 0, w, h * 0.4);
  g.fillStyle = 'rgba(255,255,255,.13)';
  for (let k = 0; k < Math.max(2, w / 150); k++) { const x0 = r() * w * 1.1 - h * 0.3, s = 0.45 * h, bw = 10 + r() * 26; g.beginPath(); g.moveTo(x0, h); g.lineTo(x0 + s, 0); g.lineTo(x0 + s + bw, 0); g.lineTo(x0 + bw, h); g.fill(); }
}
// a till seen from the front, with its lane light and number
function till(g, B, x, y, w, h, n) {
  g.fillStyle = '#3a3d42'; g.fillRect(x, y, w, h); g.fillStyle = '#1c1d20'; g.fillRect(x, y, w, Math.max(2, h * 0.12)); g.fillStyle = B.bg; g.fillRect(x, y + h * 0.32, w, Math.max(2, h * 0.1));
  g.fillStyle = '#8c9196'; g.fillRect(x + w - 6, y - h * 1.3, 2, h * 1.3);
  const lw = Math.max(10, h * 0.6); g.fillStyle = B.bg; g.fillRect(x + w - 5 - lw / 2, y - h * 1.3 - lw * 0.8, lw, lw * 0.8);
  g.fillStyle = B.fg; textFit(g, String(n), x + w - 5, y - h * 1.3 - lw * 0.4 + 1, lw - 2, lw * 0.7, FONT, '700');
}
// Two storeys of shop, seen through the glass of the entrance: lights in the ceiling, signs hung over the parts of the
// shop, shelving at the back with the aisles between, and the tills across the front.
const lobbyArt = (B, seed) => (g, w, h) => {
  const r = rng(seed), wall = g.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#8f959a'); wall.addColorStop(0.22, '#cfd3d2'); wall.addColorStop(0.5, '#eceeea'); g.fillStyle = wall; g.fillRect(0, 0, w, h);
  lights(g, w, h * 0.04, w * 0.09, h * 0.02, w * 0.14); lights(g, w, h * 0.12, w * 0.066, h * 0.014, w * 0.1); lights(g, w, h * 0.19, w * 0.045, h * 0.01, w * 0.075);
  g.fillStyle = B.bg; g.fillRect(0, h * 0.44, w, h * 0.07); g.fillStyle = B.fg; textFit(g, B.wall, w / 2, h * 0.475 + 1, w * 0.7, h * 0.05, FONT, '700');
  B.aisles.forEach((t, k) => hangSign(g, B, t, w * (0.2 + 0.3 * k), h * 0.27, w * 0.18, h * 0.065));
  const bay = w / 7; for (let x = bay * 0.1; x < w; x += bay) stock(g, r, x, h * 0.53, bay * 0.8, h * 0.26, 5);
  g.fillStyle = '#d9d7cf'; g.fillRect(0, h * 0.79, w, h * 0.21);
  for (let k = 0; k < 6; k++) till(g, B, w * (0.03 + k * 0.165), h * 0.83, w * 0.11, h * 0.11, k + 1);
  glazed(g, w, h, r);
};
// one storey of shop through the windows: the fruit and veg, heaped in sloping crates, and the bakery's racks of bread
const freshArt = (B, seed) => (g, w, h) => {
  const r = rng(seed);
  g.fillStyle = '#e9ece8'; g.fillRect(0, 0, w, h); g.fillStyle = '#b9bec0'; g.fillRect(0, 0, w, h * 0.1); lights(g, w, h * 0.03, 26, 3, 44);
  hangSign(g, B, 'FRUIT & VEG', w * 0.3, h * 0.12, 90, 15); hangSign(g, B, 'BAKERY', w * 0.82, h * 0.12, 64, 15);
  for (let x = 4; x < w * 0.64; x += 66) stock(g, r, x, h * 0.34, 58, h * 0.3, 3);
  const heaps = ['#f08a1f', '#c8202a', '#4a8a2a', '#f2d21f', '#7fb03a', '#6a2a6a', '#c8a36a', '#e8502a', '#f6e04a'];
  for (let k = 0, x = 6; x < w * 0.64; k++, x += 34) {
    g.fillStyle = '#2f4a2a'; g.fillRect(x, h * 0.62, 30, h * 0.3); g.fillStyle = heaps[k % heaps.length];
    for (let j = 0; j < 26; j++) { g.beginPath(); g.arc(x + 3 + r() * 24, h * 0.6 + r() * h * 0.12, 2.2 + r() * 1.4, 0, 7); g.fill(); }
  }
  for (let x = w * 0.67; x < w - 6; x += 42) {
    g.fillStyle = '#8a6440'; g.fillRect(x, h * 0.3, 38, h * 0.6);
    for (let s = 0; s < 4; s++) {
      const y = h * (0.36 + s * 0.14); g.fillStyle = '#6a4a2e'; g.fillRect(x + 2, y + 7, 34, 1.5);
      for (let j = 0; j < 5; j++) { g.fillStyle = r() < 0.5 ? '#c98d4c' : '#e0b070'; g.beginPath(); g.ellipse(x + 6 + j * 6.5, y + 4.5, 3.2, 2.5, 0, 0, 7); g.fill(); }
    }
  }
  g.fillStyle = '#d6d4cc'; g.fillRect(0, h * 0.92, w, h * 0.08);
  glazed(g, w, h, r);
};
// and the tills, with the aisles behind them, and three self-service ones at the end
const tillsArt = (B, seed) => (g, w, h) => {
  const r = rng(seed);
  g.fillStyle = '#e9ece8'; g.fillRect(0, 0, w, h); g.fillStyle = '#b9bec0'; g.fillRect(0, 0, w, h * 0.1); lights(g, w, h * 0.03, 26, 3, 44);
  for (let k = 0; k * 60 + 30 < w; k++) { const cx = 30 + k * 60; g.fillStyle = B.ink; g.fillRect(cx - 14, h * 0.11, 28, 12); g.fillStyle = '#fff'; textFit(g, String(k + 1), cx, h * 0.11 + 7, 24, 10, FONT, '700'); }
  for (let x = 4; x < w - 4; x += 60) stock(g, r, x, h * 0.26, 50, h * 0.34, 4);
  g.fillStyle = '#d6d4cc'; g.fillRect(0, h * 0.86, w, h * 0.14);
  const n = Math.floor((w - 90) / 58);
  for (let k = 0; k < n; k++) till(g, B, 8 + k * 58, h * 0.66, 40, h * 0.22, k + 1);
  for (let k = 0; k < 3; k++) { const x = w - 80 + k * 26; g.fillStyle = '#e6e8ea'; g.fillRect(x, h * 0.6, 18, h * 0.3); g.fillStyle = '#1f5fa8'; g.fillRect(x + 3, h * 0.5, 12, 9); g.fillStyle = '#3a3d42'; g.fillRect(x + 8, h * 0.59, 2, 3); }
  glazed(g, w, h, r);
};
function star(g, x, y, R, r, n, col) {
  g.fillStyle = col; g.beginPath();
  for (let k = 0; k < 2 * n; k++) { const a = Math.PI * k / n - Math.PI / 2, d = k % 2 ? r : R; g.lineTo(x + d * Math.cos(a), y + d * Math.sin(a)); }
  g.closePath(); g.fill();
}
// a poster for the window: lines of [text, size, colour, display face?], stacked from `top` down
const posterArt = p => (g, w, h) => {
  g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
  if (p.burst) star(g, w / 2, h * 0.43, 60, 46, 14, p.burst);
  let y = p.top;
  for (const [text, size, colour, display] of p.lines) { g.fillStyle = colour; textFit(g, text, w / 2, y + size * 0.5, w - 14, size, display ? DISP : FONT, display ? '400' : '700'); y += size * 1.1; }
};
const logoArt = B => (g, w, h) => { g.fillStyle = B.bg; g.fillRect(0, 0, w, h); g.fillStyle = B.fg; textFit(g, B.name, w / 2, h / 2 + 3, w - 30, h * 0.64, DISP, '400'); };
const hoursArt = B => (g, w, h) => {
  g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, w, h); g.fillStyle = B.bg; g.fillRect(0, 0, w, 34);
  g.fillStyle = B.fg; textFit(g, B.name, w / 2, 19, w - 14, 19, DISP, '400');
  g.fillStyle = '#16161a'; textFit(g, 'OPENING HOURS', w / 2, 52, w - 16, 15, FONT, '700');
  [['Mon – Sat', 78, B.ink], ['7am – 10pm', 97, '#16161a'], ['Sunday', 122, B.ink], ['10am – 4pm', 141, '#16161a']].forEach(([t, y, colour]) => { g.fillStyle = colour; textFit(g, t, w / 2, y, w - 16, 17, FONT, '700'); });
};
const atmArt = B => (g, w, h) => {
  g.fillStyle = '#5b6066'; g.fillRect(0, 0, w, h);
  g.fillStyle = B.ink; g.fillRect(0, 0, w, 26); g.fillStyle = '#ffffff'; textFit(g, 'CASH MACHINE', w / 2, 14, w - 12, 15, FONT, '700');
  g.fillStyle = '#2a2d31'; g.fillRect(14, 34, w - 28, 54); g.fillStyle = '#1f5fa8'; g.fillRect(20, 40, w - 40, 42);
  g.fillStyle = '#ffffff'; textFit(g, 'Welcome', w / 2, 53, w - 50, 13, FONT, '700'); textFit(g, 'Please insert', w / 2, 66, w - 50, 9, FONT, '600'); textFit(g, 'your card', w / 2, 75, w - 50, 9, FONT, '600');
  g.fillStyle = '#16161a'; g.fillRect(w - 42, 98, 26, 4);
  g.fillStyle = '#c9ccce'; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.fillRect(22 + j * 14, 98 + i * 12, 11, 9);
  g.fillStyle = '#16161a'; g.fillRect(30, h - 28, w - 60, 6);
  g.fillStyle = '#c9ccce'; textFit(g, 'FREE CASH WITHDRAWALS', w / 2, h - 10, w - 16, 9, FONT, '600');
};
// the stickers on the doors (the corners are left clear, to be cut out)
const doorArt = (word, colour) => (g, w, h) => { g.fillStyle = colour; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, 7); g.fill(); g.fillStyle = '#ffffff'; textFit(g, word, w / 2, h / 2 + 2, w - 18, 24, FONT, '700'); };
// the clock on the tower, saying what supermarket clocks always say
const clockArt = () => (g, w) => {
  const c = w / 2; g.fillStyle = '#16161a'; g.beginPath(); g.arc(c, c, c - 1, 0, 7); g.fill();
  g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(c, c, c - 7, 0, 7); g.fill(); g.fillStyle = '#16161a';
  for (let k = 0; k < 12; k++) { g.save(); g.translate(c, c); g.rotate(k * Math.PI / 6); g.fillRect(-2, -(c - 12), 4, k % 3 ? 8 : 14); g.restore(); }
  const hand = (turns, len, wide) => { g.save(); g.translate(c, c); g.rotate(turns * Math.PI * 2); g.fillRect(-wide / 2, -len, wide, len + 6); g.restore(); };
  hand((10 + 8 / 60) / 12, c * 0.5, 6); hand(8 / 60, c * 0.76, 4); g.beginPath(); g.arc(c, c, 5, 0, 7); g.fill();
};
// the sign at the road, on its own tall slab: the name, then what else is there
const totemArt = B => (g, w, h) => {
  g.fillStyle = B.ink; g.fillRect(0, 0, w, h); g.fillStyle = B.bg; g.fillRect(6, 6, w - 12, 122);
  g.fillStyle = B.fg; textFit(g, B.split[0], w / 2, 48, w - 22, 34, DISP, '400'); textFit(g, B.split[1], w / 2, 88, w - 22, 34, DISP, '400');
  B.totem.forEach((t, k) => { const y = 140 + k * 48; g.fillStyle = '#ffffff'; g.fillRect(10, y, w - 20, 40); g.fillStyle = B.ink; textFit(g, t, w / 2, y + 21, w - 28, 20, FONT, '700'); });
};

// ---------------- the building kit ----------------
// Parts in the shop's front frame FF: it stands on the ground at the middle of the shop front, out (+z) is towards the
// car park and +x is to the right as you look at the shop.
function kit(scene, FF, yaw, area, B, print) {
  const L = sb(area, 'lam'), A = new Batch(), CL = new Batch(), at = print.at;
  const k = {
    at,
    box: (w, h, d, x, y, z, c) => bx(L, FF, w, h, d, x, y, z, c),
    rod: (r, h, x, y, z, c, n = 8) => cy(L, FF, r, h, x, y, z, c, n),
    blob: (r, x, y, z, c) => L.add(GEO.ico, FM(FF, x, y, z, 0, 0, 0, r, r, r), c),
    // a printed panel facing out, in the plane z (or in another frame F)
    print(x0, y0, x1, y1, z, uv, F = FF) { A.quad(tp(F, x0, y0, z), tp(F, x1, y0, z), tp(F, x1, y1, z), tp(F, x0, y1, z), 0xffffff, uv); },
    // a pane of clear glass, facing out
    clear(x0, y0, x1, y1, z) { CL.quad(tp(FF, x0, y0, z), tp(FF, x1, y0, z), tp(FF, x1, y1, z), tp(FF, x0, y1, z), 0xffffff); },
    // and one facing in, the right way round from behind
    printBack(x0, y0, x1, y1, z, uv, F = FF) { A.quad(tp(F, x1, y0, z), tp(F, x0, y0, z), tp(F, x0, y1, z), tp(F, x1, y1, z), 0xffffff, uv); },
    solid(w, h, d, x, y, z, name, kind = 'wall') { const c = wp(FF, x, y, z); staticBox(c.x, c.y, c.z, w / 2, h / 2, d / 2, yaw, { kind, name }); },
    post(r, h, x, z, name) { const c = wp(FF, x, h / 2, z); staticCyl(c.x, c.y, c.z, r, h / 2, { kind: 'pole', name }); },
    // A run of window from x0 to x1, y0 to y1, in bays of about 2 m, showing the part `art` through it, with the posters
    // listed stuck in the bays given (bay: poster).
    windows(x0, x1, y0, y1, z, art, posters = {}) {
      const n = Math.max(1, Math.round((x1 - x0) / 2)), bw = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const a = x0 + i * bw; k.print(a, y0, a + bw, y1, z, sub(at[art], i / n, 0, (i + 1) / n, 1));
        if (posters[i] != null) { const pw = Math.min(1.2, bw - 0.5), px = a + bw / 2; k.print(px - pw / 2, y0 + 0.4, px + pw / 2, y0 + 0.4 + pw * 1.5, z + 0.05, at['p' + posters[i]]); }
        k.box(0.1, y1 - y0, 0.16, a, (y0 + y1) / 2, z, FRAME);
      }
      k.box(0.1, y1 - y0, 0.16, x1, (y0 + y1) / 2, z, FRAME);
      k.box(x1 - x0 + 0.1, 0.12, 0.18, (x0 + x1) / 2, y1 + 0.06, z, FRAME); k.box(x1 - x0 + 0.1, 0.1, 0.26, (x0 + x1) / 2, y0 - 0.05, z + 0.03, FRAME);
      k.solid(x1 - x0, 1.2, 0.2, (x0 + x1) / 2, 0.6, z, 'SHOP WINDOW');
    },
    // A pair of automatic doors `width` across at xc, in the glass at z: two glass leaves that slide apart in front of
    // the panes either side (see stepDoors), under the box their motors are in, with IN or OUT on it, and a mat.
    // `travel`: how far each leaf goes.
    doors(xc, width, z, word, travel = width / 2 - 0.12) {
      const h = 2.5, half = width / 2, leaves = [];
      for (const s of [-1, 1]) {
        k.box(0.14, h, 0.22, xc + s * half, h / 2, z, FRAME);
        const obj = leaf(half - 0.01, h - 0.02); obj.position.copy(wp(FF, xc + s * half / 2, 0.01, z + 0.18)); obj.rotation.y = yaw; scene.add(obj);
        leaves.push({ obj, base: obj.position.clone(), axis: new T.Vector3(Math.cos(yaw) * s, 0, -Math.sin(yaw) * s), travel });
      }
      k.box(width + 0.14, 0.36, 0.4, xc, h + 0.18, z + 0.09, FRAME); k.box(0.2, 0.07, 0.08, xc, h - 0.04, z + 0.31, 0x16161a);
      k.print(xc - 0.17, h + 0.01, xc + 0.17, h + 0.35, z + 0.3, at[word]);
      k.box(width - 0.2, 0.02, 1.4, xc, 0.06, z + 0.85, 0x34373b);
      const c = wp(FF, xc, 0, z), out = wp(FF, xc, 0, z + 1).sub(c);
      W.doors.push({ x: c.x, y: c.y, z: c.z, nx: out.x, nz: out.z, half, leaves, open: 0, opening: false });
    },
    // Going in through the doors at x, z (in the frame) finishes a run as a trolley bay does: it is put away inside,
    // at `inside`, facing in. (shop: only Spendwells takes its trolleys back)
    // (floor: the height of the floor it stands on in there)
    finish(x, z, inside, shop, floor) {
      const e = wp(FF, x, 0, z + 1.4), d = wp(FF, x, floor, inside);
      W.finishes.push({ x: e.x, y: e.y, z: e.z, hx: Math.abs(Math.cos(yaw)) > 0.5 ? 1.5 : 1.1, hz: Math.abs(Math.cos(yaw)) > 0.5 ? 1.1 : 1.5, shop,
        dock: { x: d.x, y: d.y, z: d.z, yaw, door: true } });
    },
    // a canopy from x0 to x1 at height y, `depth` out from the wall, on posts at the xs given, with lights under it
    canopy(x0, x1, y, depth, posts, edge, line) {
      const w = x1 - x0, xm = (x0 + x1) / 2;
      k.box(w, 0.3, depth, xm, y + 0.15, depth / 2, 0xeef0f1);
      k.box(w + 0.02, 0.55, 0.12, xm, y + 0.22, depth - 0.06, edge); k.box(w + 0.02, 0.1, 0.14, xm, y - 0.0, depth - 0.06, line);
      for (let x = x0 + 1.5; x < x1 - 1; x += 3) k.box(0.45, 0.03, 0.45, x, y - 0.015, depth * 0.45, 0xfff6d6);
      for (const x of posts) { k.rod(0.09, y, x, y / 2, depth - 0.3, 0xe9ebed); k.post(0.1, y, x, depth - 0.3, 'CANOPY POST'); }
    },
    // steel bollards along z, from x0 to x1, missing out the places `skip` says
    bollards(x0, x1, z, step, skip = () => false) {
      for (let x = x0; x <= x1 + 1e-6; x += step) {
        if (skip(x)) continue;
        k.rod(0.1, 0.95, x, 0.475, z, FRAME, 6); k.rod(0.104, 0.08, x, 0.8, z, 0xffd21f, 6);
        k.post(0.11, 1.0, x, z, 'BOLLARD');
      }
    },
    // a cash machine in the wall at x, with a hood over it
    cashMachine(x) {
      k.box(1.3, 2.3, 0.3, x, 1.15, 0.15, 0x4a4f55); k.print(x - 0.5, 0.78, x + 0.5, 2.03, 0.31, at.atm);
      k.box(1.5, 0.12, 0.7, x, 2.36, 0.35, FRAME);
    },
    // buckets of flowers for sale on a stepped green stand, against the wall at x
    flowers(x, seed) {
      const r = rng(seed), GREEN = 0x2f5a3a, FLOWER = [0xd8262c, 0xf2c81f, 0xe85a8a, 0xf6f2e7, 0x7a3a8a, 0xf07f1f];
      [[0.45, 2.3], [0.75, 1.7], [1.05, 1.1]].forEach(([top, z]) => {
        k.box(3.0, top, 0.6, x, top / 2, z, GREEN);
        for (let b = -1.2; b <= 1.21; b += 0.6) {
          k.rod(0.14, 0.3, x + b, top + 0.15, z, 0x1c1c20, 6);
          const c = FLOWER[Math.floor(r() * FLOWER.length)];
          for (let f = 0; f < 3; f++) k.blob(0.09, x + b + (r() - 0.5) * 0.18, top + 0.38 + r() * 0.12, z + (r() - 0.5) * 0.18, c);
        }
      });
      k.solid(3.0, 1.1, 1.8, x, 0.55, 1.7, 'FLOWER STAND');
    },
    // the cage the gas bottles are kept in, against the wall at x
    gasCage(x, seed) {
      const r = rng(seed), CAGE = 0x2f5a3a;
      for (let i = 0; i < 6; i++) { const big = r() < 0.5; k.rod(big ? 0.17 : 0.13, big ? 1.1 : 0.8, x - 0.8 + (i % 3) * 0.8, (big ? 1.1 : 0.8) / 2, 0.45 + Math.floor(i / 3) * 0.5, r() < 0.6 ? 0x2f6db5 : 0xc8202a, 6); }
      for (const sx of [-1.15, 1.15]) for (const sz of [0.1, 1.2]) k.box(0.06, 1.8, 0.06, x + sx, 0.9, sz, CAGE);
      k.box(2.36, 0.06, 1.16, x, 1.8, 0.65, CAGE);
      for (let i = 0; i <= 10; i++) k.box(0.02, 1.7, 0.02, x - 1.1 + i * 0.22, 0.9, 1.2, CAGE);
      k.box(2.3, 0.04, 0.04, x, 0.95, 1.2, CAGE);
      k.solid(2.4, 1.8, 1.2, x, 0.9, 0.65, 'GAS CAGE');
    },
    done() {
      const m = new T.Mesh(A.geometry(), new T.MeshLambertMaterial({ map: print.tex, alphaTest: 0.5 }));
      m.name = B.name; m.receiveShadow = true; m.userData.lit = 0.8; scene.add(m); // (its signs, posters and the lit shop through the glass, after dark)
      if (!CL.empty) scene.add(new T.Mesh(CL.geometry(), glassMat()));
      if (!W.reset) W.reset = shutDoors;
    },
  };
  return k;
}

// ---------------- Spendwells ----------------
// The front's middle at (x, z) on the ground, looking along +z; the sign at the road at `totemAt`, looking the same way.
export function spendwells(scene, x, z, totemAt) {
  const B = SPENDWELLS, print = atlas([
    { id: 'logo', w: 512, h: 96, draw: logoArt(B) }, { id: 'lobby', w: 512, h: 320, draw: lobbyArt(B, 31) },
    { id: 'fresh', w: 640, h: 96, draw: freshArt(B, 32) }, { id: 'tills', w: 288, h: 96, draw: tillsArt(B, 33) },
    ...B.posters.map((p, i) => ({ id: 'p' + i, w: 128, h: 192, draw: posterArt(p) })),
    { id: 'hours', w: 128, h: 160, draw: hoursArt(B) }, { id: 'atm', w: 128, h: 160, draw: atmArt(B) },
    { id: 'in', w: 64, h: 64, draw: doorArt('IN', '#2f8a3a') }, { id: 'out', w: 64, h: 64, draw: doorArt('OUT', '#c8202a') },
    { id: 'totem', w: 128, h: 384, draw: totemArt(B) },
  ]);
  const FF = frame(x, 0, z, 0), k = kit(scene, FF, 0, 'bot', B, print), at = k.at, ORANGE = 0xf26a1b, NAVY = 0x1d3d8f;
  // the shed, 74 m across, 10 high and 24 deep, clad in steel on a brick plinth; its name along the top
  tbox(sb('bot', 'clad'), FF, 74, 10, 24, 0, 5, -12, 0xffffff, 1);
  tbox(sb('bot', 'brickB'), FF, 74.2, 0.95, 24.2, 0, 0.475, -12, 0xffffff, 1.2);
  k.box(74.3, 0.08, 0.22, 0, 0.99, 0.02, 0xc9c6bd);
  k.box(74.4, 1.5, 0.32, 0, 8.95, 0.16, ORANGE); k.box(74.4, 0.24, 0.34, 0, 8.05, 0.17, NAVY); k.box(74.4, 0.3, 0.44, 0, 10.05, 0.1, 0x8f969c);
  for (const sx of [-1, 1]) k.print(sx * 24 - 4, 8.21, sx * 24 + 4, 9.71, 0.33, at.logo);
  const c = wp(FF, 0, 5, -12); staticBox(c.x, c.y, c.z, 37, 5, 12, 0, { kind: 'house', name: 'SPENDWELLS' });
  // The entrance: a portal of the shop's colour standing proud of the front, with its name across the top, round a
  // wall of glass two storeys high. The doors are in its bottom row, with clear glass between them, and behind that
  // row is a lobby 2.2 m deep, lit, with the shop beyond.
  const PD = 3.2, GZ = 2.2, VX = 5.7;
  for (const sx of [-1, 1]) { k.box(1.4, 12.6, PD, sx * 8.3, 6.3, PD / 2, ORANGE); k.solid(1.4, 4, PD, sx * 8.3, 2, PD / 2, 'SPENDWELLS'); }
  k.box(15.2, 3.0, PD, 0, 11.1, PD / 2, ORANGE); k.box(15.2, 0.14, 0.16, 0, 9.67, PD - 0.08, NAVY);
  k.print(-6.67, 9.86, 6.67, 12.36, PD + 0.01, at.logo);
  const rows = [[0, 3.0], [3.0, 6.4], [6.4, 9.6]];
  for (let i = 0; i < 8; i++) for (const [y0, y1] of rows) if (y0 > 0 || i === 0 || i === 7) k.print(-7.6 + i * 1.9, y0, -5.7 + i * 1.9, y1, GZ, sub(at.lobby, i / 8, y0 / 9.6, (i + 1) / 8, y1 / 9.6));
  for (let i = 0; i <= 8; i++) { const mx = -7.6 + i * 1.9, low = Math.abs(Math.abs(mx) - 3.8) < 0.01 ? 3.0 : 0; k.box(0.12, 9.6 - low, 0.16, mx, (9.6 + low) / 2, GZ, FRAME); }
  k.box(15.2, 0.14, 0.18, 0, 3.0, GZ, FRAME); k.box(15.2, 0.1, 0.16, 0, 6.4, GZ, FRAME);
  const LF = 0.075; // the lobby floor's top
  k.box(2 * VX, 0.02, GZ - 0.05, 0, LF - 0.01, GZ / 2, 0xdcdad3); k.box(2 * VX, 0.1, GZ, 0, 3.05, GZ / 2, 0xf2f2ee);
  for (let x = -VX + 1.4; x < VX; x += 2.85) k.box(0.5, 0.02, 0.5, x, 2.995, GZ / 2, 0xfff6d6);
  for (const sx of [-1, 1]) { k.box(0.1, 3, GZ, sx * VX, 1.5, GZ / 2, 0xe8e6e0); k.solid(0.1, 3, GZ, sx * VX, 1.5, GZ / 2, 'SPENDWELLS'); }
  k.print(-VX, 0, VX, 3.0, 0.25, sub(at.lobby, (7.6 - VX) / 15.2, 0, (7.6 + VX) / 15.2, 3.0 / 9.6)); // (well in front of the plinth and the cladding behind it)
  k.clear(-1.9, 0.1, 1.9, 2.95, GZ);
  k.doors(-3.8, 3.8, GZ, 'in'); k.doors(3.8, 3.8, GZ, 'out');
  for (const sx of [-1, 1]) k.finish(sx * 3.8, PD, 1.0, 'spendwells', LF);
  k.solid(3.8, 3, 0.2, 0, 1.5, GZ, 'SHOP WINDOW'); for (const sx of [-1, 1]) k.solid(1.9, 3, 0.2, sx * 6.65, 1.5, GZ, 'SHOP WINDOW');
  k.print(-8.75, 1.3, -7.85, 2.425, PD + 0.01, at.hours);
  // the canopy along the windows either side, the windows, and what stands under it
  k.canopy(-27, -9, 3.9, PD, [-26.4, -20.2, -14], NAVY, ORANGE); k.canopy(9, 17, 3.9, PD, [16.4], NAVY, ORANGE);
  k.windows(-26.8, -9.2, 1.0, 3.5, 0.1, 'fresh', { 1: 0, 4: 1, 7: 3 });
  k.windows(9.2, 16.8, 1.0, 3.5, 0.1, 'tills', { 1: 2, 2: 4 });
  k.flowers(-12.4, 41);
  k.bollards(-25.6, -9.8, 1.2, 1.6, px => px > -14.2 && px < -10.6); k.bollards(10, 16.4, 1.2, 1.6);
  for (const px of [-6.6, -0.9, 0.9, 6.6]) k.bollards(px, px, PD + 0.7, 1);
  k.cashMachine(-30.5); k.gasCage(32.5, 43);
  // the sign at the road
  if (totemAt) {
    const TF = frame(totemAt.x, 0, totemAt.z, 0);
    bx(sb('bot', 'lam'), TF, 2.2, 0.5, 0.9, 0, 0.25, 0, 0xb9b6ad); bx(sb('bot', 'lam'), TF, 1.8, 5.4, 0.45, 0, 3.2, 0, NAVY);
    k.print(-0.8, 0.95, 0.8, 5.75, 0.235, at.totem, TF); k.printBack(-0.8, 0.95, 0.8, 5.75, -0.235, at.totem, TF);
    staticBox(totemAt.x, 2.9, totemAt.z, 0.95, 2.9, 0.3, 0, { kind: 'wall', name: 'SPENDWELLS SIGN' });
  }
  k.done();
}

// ---------------- Harrisons ----------------
// The front's middle at (x, y, z), looking along -z (back down the car park, towards the way out).
export function harrisons(scene, x, y, z) {
  const B = HARRISONS, print = atlas([
    { id: 'logo', w: 512, h: 96, draw: logoArt(B) }, { id: 'lobby', w: 256, h: 256, draw: lobbyArt(B, 21) },
    { id: 'fresh', w: 768, h: 96, draw: freshArt(B, 22) }, { id: 'tills', w: 560, h: 96, draw: tillsArt(B, 23) },
    ...B.posters.map((p, i) => ({ id: 'p' + i, w: 128, h: 192, draw: posterArt(p) })),
    { id: 'hours', w: 128, h: 160, draw: hoursArt(B) }, { id: 'atm', w: 128, h: 160, draw: atmArt(B) },
    { id: 'in', w: 64, h: 64, draw: doorArt('IN', '#2f8a3a') }, { id: 'out', w: 64, h: 64, draw: doorArt('OUT', '#c8202a') },
    { id: 'clock', w: 128, h: 128, draw: clockArt() },
  ]);
  const FF = frame(x, y, z, Math.PI), k = kit(scene, FF, Math.PI, 'top', B, print), at = k.at, GREEN = 0x0c5a37, YELLOW = 0xffd21f, STONE = 0xe9e2cf;
  // the shed, 64 m across, 9 high and 24 deep, in red brick on a darker plinth; the green band and its name along the top
  tbox(sb('top', 'brick'), FF, 64, 9, 24, 0, 4.5, -12, 0xffffff, 1.2);
  tbox(sb('top', 'brickB'), FF, 64.2, 0.7, 24.2, 0, 0.35, -12, 0xffffff, 1.2);
  k.box(64.3, 0.08, 0.22, 0, 0.74, 0.02, STONE);
  k.box(64.4, 1.8, 0.4, 0, 8.0, 0.2, GREEN); k.box(64.4, 0.5, 0.42, 0, 9.3, 0.21, YELLOW);
  for (const sx of [-1, 1]) k.print(sx * 20 - 4.3, 7.2, sx * 20 + 4.3, 8.81, 0.41, at.logo);
  const c = wp(FF, 0, 4.5, -12); staticBox(c.x, c.y, c.z, 32, 4.5, 12, 0, { kind: 'house', name: 'HARRISONS' });
  // The clock tower, with the way in at its foot: glass in a stone surround, with a lobby behind it and the shop
  // beyond; the name over it, the clock on three sides near the top, and a slate pyramid with a weathervane.
  const TZ = 0.2, TF = 3.4, VW = 2.2, VB = 0.5; // (the tower's middle and front, out from the shop front; the lobby's half width and its back)
  const BR = sb('top', 'brick'), TB = TZ - 3.2;
  tbox(BR, FF, 6.4, 10.9, 6.4, 0, 4.6 + 5.45, TZ, 0xffffff, 1.2);
  for (const sx of [-1, 1]) { tbox(BR, FF, 3.2 - VW, 4.6, 6.4, sx * (VW + (3.2 - VW) / 2), 2.3, TZ, 0xffffff, 1.2); k.solid(3.2 - VW, 6, 6.4, sx * (VW + (3.2 - VW) / 2), 3, TZ, 'CLOCK TOWER'); }
  tbox(BR, FF, 2 * VW, 4.6, VB - TB, 0, 2.3, (VB + TB) / 2, 0xffffff, 1.2); k.solid(2 * VW, 6, VB - TB, 0, 3, (VB + TB) / 2, 'CLOCK TOWER');
  const LF = 0.022; // the lobby floor's top
  k.box(2 * VW, 0.02, TF - VB, 0, LF - 0.01, (TF + VB) / 2, 0xdcdad3); k.box(2 * VW, 0.1, TF - VB, 0, 4.55, (TF + VB) / 2, 0xf2f2ee);
  for (const x of [-1.1, 1.1]) k.box(0.5, 0.02, 0.5, x, 4.495, (TF + VB) / 2, 0xfff6d6);
  for (const sx of [-1, 1]) k.box(0.04, 4.6, TF - VB, sx * (VW - 0.02), 2.3, (TF + VB) / 2, 0xefe9dc); // (plastered inside, not brick)
  k.print(-VW, 0, VW, 4.6, VB + 0.2, at.lobby);
  const GZ = TF + 0.02;
  k.clear(-2.2, 0.1, -1.2, 2.84, GZ); k.clear(1.2, 0.1, 2.2, 2.84, GZ); k.clear(-2.2, 2.97, 2.2, 4.55, GZ);
  for (const mx of [-2.2, 2.2]) k.box(0.12, 4.6, 0.16, mx, 2.3, GZ, FRAME);
  k.box(0.12, 1.7, 0.16, 0, 3.75, GZ, FRAME); k.box(4.4, 0.14, 0.18, 0, 2.9, GZ, FRAME);
  k.doors(0, 2.4, GZ, 'in', 1.0); k.finish(0, TF, 1.6, 'harrisons', LF);
  for (const sx of [-1, 1]) k.solid(1.0, 3, 0.2, sx * 1.7, 1.5, GZ, 'SHOP WINDOW');
  for (const sx of [-1, 1]) k.box(0.26, 4.6, 0.22, sx * 2.33, 2.3, TF + 0.06, STONE);
  k.box(5.0, 0.36, 0.24, 0, 4.78, TF + 0.07, STONE);
  k.box(6.0, 1.3, 0.16, 0, 5.85, TF + 0.08, GREEN); k.print(-2.7, 5.35, 2.7, 6.36, TF + 0.17, at.logo);
  k.box(6.6, 0.25, 6.6, 0, 9.0, TZ, STONE); k.box(6.8, 0.4, 6.8, 0, 15.6, TZ, STONE);
  k.print(-1.25, 10.7, 1.25, 13.2, TF + 0.02, at.clock);
  for (const sx of [-1, 1]) k.print(-1.25, 10.7, 1.25, 13.2, 3.22, at.clock, FF.clone().multiply(frame(0, 0, TZ, sx * Math.PI / 2)));
  sb('top', 'roof').add(PYRAMID, FM(FF, 0, 15.8 + 1.9, TZ, 0, Math.PI / 4, 0, 4.9, 3.8, 4.9), 0xffffff);
  k.rod(0.03, 1.3, 0, 20.1, TZ, 0x16161a); k.box(1.0, 0.05, 0.05, 0, 20.45, TZ, 0x16161a); k.box(0.05, 0.05, 0.7, 0, 20.3, TZ, 0x16161a); k.box(0.3, 0.2, 0.03, 0.42, 20.62, TZ, 0x16161a);
  // the canopy either side, the windows under it, and what stands outside
  k.canopy(-30, -3.2, 3.6, 3.2, [-29.4, -23, -16.6, -10.2], GREEN, YELLOW); k.canopy(3.2, 30, 3.6, 3.2, [10.2, 16.6, 23, 29.4], GREEN, YELLOW);
  k.windows(-25.4, -3.6, 0.8, 3.2, 0.1, 'fresh', { 2: 0, 5: 1, 8: 3 });
  k.windows(3.6, 18.8, 0.8, 3.2, 0.1, 'tills', { 1: 2 });
  k.print(-3.12, 1.4, -2.52, 2.15, TF + 0.01, at.hours);
  k.flowers(-6.4, 24);
  k.bollards(-24.4, -4, 1.2, 1.7, px => px > -8.2 && px < -4.6); k.bollards(4.6, 18.2, 1.2, 1.7);
  for (const sx of [-1, 1]) k.bollards(sx * 2.7, sx * 2.7, TF + 0.8, 1);
  k.cashMachine(22.5); k.gasCage(27.6, 26);
  k.done();
}
