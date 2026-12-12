import { C } from './core.js?v=post1';
import { rng } from './util.js?v=post1';
const T = C.T;

// Small canvas textures: low resolution and bilinear filtered, the way a PS2 game would have done it.
export function ctex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
  t.anisotropy = o.aniso || 4;
  if (o.nearest) { t.magFilter = T.NearestFilter; t.minFilter = T.NearestMipMapLinearFilter; }
  t.userData = { canvas: c };
  return t;
}
function speckle(g, w, h, seed, n, cols, size = 1) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; const s = size * (0.5 + r()); g.fillRect(r() * w, r() * h, s, s); }
}
function fill(g, w, h, c) { g.fillStyle = c; g.fillRect(0, 0, w, h); }

function asphalt(seed, base, aggregate) {
  return ctex(128, 128, (g, w, h) => {
    fill(g, w, h, base);
    // Keep the aggregate low contrast so the road stays even under moving mipmaps.
    speckle(g, w, h, seed, 700, ['rgba(22,24,25,.10)', 'rgba(208,204,194,.08)'], 2.6);
    speckle(g, w, h, seed + 1, 3800, aggregate, 0.95);
  });
}

const TX = {};
export function buildTextures() {
  TX.asphalt = asphalt(1, '#595b5d', ['#444647', '#656664', '#797771', '#6c6c6a', '#4c4d4b']);
  TX.tarmac = asphalt(12, '#494b4d', ['#3e4041', '#575859', '#62615e', '#484949']);
  TX.gravel = asphalt(31, '#dccfa6', ['#c9ba8e', '#e9dfbd', '#cdbf96', '#bbad84', '#f0e8cc']); // (the buff gravel of a park's broad walk)
  TX.pavement = ctex(128, 128, (g, w, h) => {
    fill(g, w, h, '#8e8b82');
    const r = rng(9), colours = ['#b0aea6', '#a9a7a0', '#b3b0a7', '#a6a49d'];
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        g.fillStyle = colours[Math.floor(r() * colours.length)];
        g.fillRect(x + 1, y + 1, 31, 31);
        g.fillStyle = 'rgba(242,239,229,.27)';
        g.fillRect(x + 1, y + 1, 31, 1);
        g.fillRect(x + 1, y + 2, 1, 30);
      }
    }
    speckle(g, w, h, 3, 1600, ['rgba(93,89,81,.16)', 'rgba(240,236,225,.21)'], 1.1);
  });
  TX.kerb = ctex(64, 32, (g, w, h) => { fill(g, w, h, '#c6c2b7'); speckle(g, w, h, 4, 300, ['#b5b1a6', '#d2cec4'], 1); g.fillStyle = '#8f8b82'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 1, h); });
  const brick = (base, seed) => ctex(128, 128, (g, w, h) => {
    fill(g, w, h, '#b9b0a0'); const r = rng(seed);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 5; x++) {
      const ox = (y % 2) * 16, c = base[Math.floor(r() * base.length)]; g.fillStyle = c; g.fillRect(x * 32 + ox + 1, y * 8 + 1, 30, 6);
      g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.fillRect(x * 32 + ox + 1, y * 8 + 1, 30, 6);
    }
    speckle(g, w, h, seed + 1, 500, ['rgba(0,0,0,.15)', 'rgba(255,255,255,.12)'], 1);
  });
  TX.brick = brick(['#8f4632', '#9c5039', '#a65b41', '#83402e', '#94503a', '#7c3a2a'], 11);
  TX.brickY = brick(['#c7a26c', '#b99563', '#d2b07a', '#bf9a66', '#a8885a'], 12);
  TX.brickB = brick(['#6b3a2e', '#7a4433', '#5c3228', '#8a5038'], 13);
  TX.render = ctex(64, 64, (g, w, h) => { fill(g, w, h, '#efe9dc'); speckle(g, w, h, 5, 700, ['#e4ddcf', '#f6f1e6', '#ddd5c6'], 1.5); });
  TX.roof = ctex(128, 128, (g, w, h) => {
    fill(g, w, h, '#3c4048'); const r = rng(21);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 9; x++) { const v = 52 + Math.floor(r() * 22); g.fillStyle = `rgb(${v},${v + 4},${v + 12})`; g.fillRect(x * 16 + (y % 2) * 8 + 1, y * 8 + 1, 14, 7); }
  });
  TX.roofTile = ctex(128, 128, (g, w, h) => {
    fill(g, w, h, '#6b2e22'); const r = rng(22);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 9; x++) { const v = Math.floor(r() * 30); g.fillStyle = `rgb(${130 + v},${58 + v / 2},${40 + v / 3})`; g.fillRect(x * 16 + (y % 2) * 8 + 1, y * 8 + 1, 14, 7); }
  });
  TX.grass = ctex(128, 128, (g, w, h) => { fill(g, w, h, '#6f9b48'); speckle(g, w, h, 6, 3000, ['#628c3e', '#7aa853', '#5a8238', '#86b25d', '#6a9444'], 1.4); });
  TX.dirt = ctex(128, 128, (g, w, h) => { fill(g, w, h, '#8a6d4b'); speckle(g, w, h, 7, 2400, ['#7a5f40', '#9a7b56', '#6e5438', '#a3896a', '#8f8f86'], 1.6); });
  TX.wood = ctex(64, 64, (g, w, h) => { fill(g, w, h, '#9b7148'); for (let y = 0; y < h; y += 8) { g.fillStyle = y % 16 ? '#8c6540' : '#a57a4e'; g.fillRect(0, y, w, 7); } speckle(g, w, h, 8, 200, ['rgba(60,35,15,.3)'], 1); });
  TX.hedge = ctex(64, 64, (g, w, h) => { fill(g, w, h, '#3d6b2f'); speckle(g, w, h, 9, 1400, ['#335c27', '#4a7d38', '#2c5222', '#5a8c44'], 2.2); });
  TX.water = ctex(128, 128, (g, w, h) => {
    fill(g, w, h, '#4f7f86'); const r = rng(10);
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(220,240,240,${0.08 + r() * 0.15})`; g.lineWidth = 1; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 3, x + 16, y); g.stroke(); }
  });
  TX.wire = ctex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#e8e8ea'; for (let i = 0; i < 64; i += 8) { g.fillRect(i, 0, 2, h); g.fillRect(0, i, w, 2); } }, { nearest: false });
  TX.mesh = ctex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#d8dcd6'; for (let i = 0; i < 64; i += 16) { g.fillRect(i, 0, 2, h); g.fillRect(0, i, w, 2); } });
  // diamond mesh (a garden trolley's sides) and iron railings: both see-through, and tinted by whatever they are put on
  // netting, as on an aviary: fine, so that it thins to nothing with distance
  TX.net = ctex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); for (let i = -128; i < 256; i += 32) { g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i, 128); g.lineTo(i + 128, 0); } g.stroke(); });
  TX.diamond = ctex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#f0f0f0'; g.lineWidth = 2.6; g.beginPath(); for (let i = -64; i < 128; i += 16) { g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i, 64); g.lineTo(i + 64, 0); } g.stroke(); });
  TX.bars = ctex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f0f0f0'; for (let x = 6; x < w; x += 16) { g.fillRect(x, 6, 4, h - 6); g.beginPath(); g.moveTo(x - 2, 9); g.lineTo(x + 2, 0); g.lineTo(x + 6, 9); g.fill(); } g.fillRect(0, 12, w, 4); g.fillRect(0, h - 8, w, 5); });
  TX.glass = ctex(32, 32, (g, w, h) => { fill(g, w, h, '#9fb9c4'); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(4, 30); g.lineTo(14, 2); g.lineTo(20, 2); g.lineTo(10, 30); g.fill(); });
  return TX;
}
export { TX };

// ---------- signs & labels ----------
export function signTex(w, h, draw) { return ctex(w, h, draw, { clamp: true, aniso: 8 }); }
const FONT = '"Barlow Condensed","Arial Narrow",Arial,sans-serif';
const DISP = '"Bungee","Arial Black",Impact,sans-serif';
export function textFit(g, text, x, y, maxW, size, font = FONT, weight = '700') {
  let s = size; g.font = `${weight} ${s}px ${font}`; while (g.measureText(text).width > maxW && s > 6) { s -= 1; g.font = `${weight} ${s}px ${font}`; } g.fillText(text, x, y);
}
export function plainSign(lines, o = {}) {
  const w = o.w || 256, h = o.h || 128;
  return signTex(w, h, (g) => {
    g.fillStyle = o.border || '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = o.bg || '#ffffff'; g.fillRect(6, 6, w - 12, h - 12);
    g.fillStyle = o.fg || '#111111'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length, lh = (h - 20) / n;
    lines.forEach((ln, i) => { const big = Array.isArray(ln) ? ln[1] : (i === 0 ? (o.size || lh * 0.8) : lh * 0.62); const t = Array.isArray(ln) ? ln[0] : ln; textFit(g, t, w / 2, 10 + lh * (i + 0.55), w - 24, big, o.font || FONT); });
  });
}
export function limitSign(n) {
  return signTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#d0202a'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 47, 0, 7); g.fill(); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 58px ${FONT}`; g.fillText(String(n), 64, 68); });
}
export function warnSign(kind) {
  return signTex(128, 116, (g, w, h) => {
    g.clearRect(0, 0, w, h); const tri = (inset, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(64, 4 + inset * 1.6); g.lineTo(124 - inset * 1.4, 112 - inset * 0.8); g.lineTo(4 + inset * 1.4, 112 - inset * 0.8); g.closePath(); g.fill(); };
    tri(0, '#d0202a'); tri(12, '#ffffff'); g.fillStyle = '#111'; g.strokeStyle = '#111'; g.lineWidth = 5; g.lineCap = 'round';
    if (kind === 'works') { g.beginPath(); g.arc(56, 50, 5, 0, 7); g.fill(); g.beginPath(); g.moveTo(56, 56); g.lineTo(60, 76); g.lineTo(52, 92); g.moveTo(60, 76); g.lineTo(68, 92); g.moveTo(57, 62); g.lineTo(74, 70); g.stroke(); g.beginPath(); g.moveTo(74, 70); g.lineTo(82, 92); g.stroke(); g.fillRect(76, 90, 18, 4); g.beginPath(); g.moveTo(40, 92); g.lineTo(48, 82); g.lineTo(52, 92); g.fill(); }
    else if (kind === 'humps') { g.beginPath(); g.moveTo(34, 88); g.lineTo(46, 88); g.quadraticCurveTo(64, 54, 82, 88); g.lineTo(94, 88); g.stroke(); }
    else if (kind === 'children') { for (const [x, s] of [[52, 1], [76, 0.85]]) { g.beginPath(); g.arc(x, 52 + (1 - s) * 10, 6 * s, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 80); g.lineTo(x - 7 * s, 94); g.moveTo(x, 80); g.lineTo(x + 7 * s, 94); g.moveTo(x - 8 * s, 66); g.lineTo(x + 8 * s, 70); g.stroke(); } }
    else if (kind === 'roundabout') {
      g.lineWidth = 5.5; g.lineCap = 'butt';
      for (let i = 0; i < 3; i++) {
        const start = -Math.PI / 2 + i * Math.PI * 2 / 3, end = start + 1.35;
        g.beginPath(); g.arc(64, 74, 16, start, end); g.stroke();
        const nx = Math.cos(end), ny = Math.sin(end), x = 64 + 16 * nx, y = 74 + 16 * ny;
        g.beginPath(); g.moveTo(x + 7 * nx + 3 * ny, y + 7 * ny - 3 * nx);
        g.lineTo(x - 8 * ny, y + 8 * nx); g.lineTo(x - 7 * nx + 3 * ny, y - 7 * ny - 3 * nx);
        g.closePath(); g.fill();
      }
    }
    else if (kind === 'ducks') { g.beginPath(); g.ellipse(64, 78, 22, 11, 0, 0, 7); g.fill(); g.beginPath(); g.arc(82, 60, 8, 0, 7); g.fill(); g.fillRect(88, 58, 12, 4); }
  });
}
export function giveWay() {
  return signTex(128, 116, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#d0202a'; g.beginPath(); g.moveTo(4, 6); g.lineTo(124, 6); g.lineTo(64, 112); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(22, 16); g.lineTo(106, 16); g.lineTo(64, 90); g.closePath(); g.fill(); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = `700 17px ${FONT}`; g.fillText('GIVE', 64, 36); g.fillText('WAY', 64, 54); });
}
export function chevron() {
  return signTex(128, 64, (g, w, h) => { fill(g, w, h, '#111'); g.strokeStyle = '#fff'; g.lineWidth = 9; for (let x = 16; x < 120; x += 36) { g.beginPath(); g.moveTo(x + 18, 10); g.lineTo(x, 32); g.lineTo(x + 18, 54); g.stroke(); } });
}
export function cameraSign() {
  return signTex(128, 128, (g, w, h) => {
    fill(g, w, h, '#111'); g.fillStyle = '#fff'; g.fillRect(5, 5, 118, 118);
    g.fillStyle = '#111'; g.fillRect(30, 48, 61, 38); g.fillRect(40, 41, 20, 8); g.fillRect(90, 53, 11, 25);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 67, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(64, 67, 8.5, 0, Math.PI * 2); g.fill();
  });
}
export function fascia(text, o = {}) {
  const w = o.w || 512, h = o.h || 96;
  return signTex(w, h, (g) => {
    fill(g, w, h, o.bg || '#f26a1b');
    if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(0, h - 14, w, 14); }
    g.fillStyle = o.fg || '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    textFit(g, text, w / 2, h / 2 - (o.stripe ? 5 : 0) + 3, w - 30, o.size || h * 0.62, o.font || DISP, o.weight || '400');
    if (o.sub) { g.font = `700 ${h * 0.18}px ${FONT}`; g.fillText(o.sub, w / 2, h - 22); }
  });
}

// the mark of the Royal Snail: a snail in a crown, going about its business at its own pace
export function crownMark(g, x, y, s, col) {
  g.fillStyle = col; g.fillRect(x - 9 * s, y, 18 * s, 4 * s);
  g.beginPath(); g.moveTo(x - 9 * s, y); g.lineTo(x - 9 * s, y - 8 * s); g.lineTo(x - 4.5 * s, y - 3 * s); g.lineTo(x, y - 10 * s); g.lineTo(x + 4.5 * s, y - 3 * s); g.lineTo(x + 9 * s, y - 8 * s); g.lineTo(x + 9 * s, y); g.fill();
  for (const dx of [-9, 0, 9]) { g.beginPath(); g.arc(x + dx * s, y - (dx ? 9 : 11.5) * s, 1.8 * s, 0, 7); g.fill(); }
}
export function snailMark(g, x, y, s, col = '#f6c81e') {
  g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
  g.beginPath(); g.ellipse(x + 2 * s, y + 9 * s, 17 * s, 4.2 * s, 0, 0, 7); g.fill();                  // the foot
  g.beginPath(); g.ellipse(x + 15 * s, y + 3 * s, 4.4 * s, 7 * s, 0.5, 0, 7); g.fill();                // the neck and head
  g.lineWidth = 1.5 * s; for (const [dx, dy] of [[19, -9], [24, -6]]) { g.beginPath(); g.moveTo(x + 17 * s, y - 1 * s); g.lineTo(x + dx * s, y + dy * s); g.stroke(); g.beginPath(); g.arc(x + dx * s, y + dy * s, 1.5 * s, 0, 7); g.fill(); }
  g.beginPath(); g.arc(x - 2 * s, y, 10.5 * s, 0, 7); g.fill();                                        // the shell
  g.strokeStyle = '#c8102e'; g.lineWidth = 1.7 * s; g.beginPath(); for (let a = 0; a < 11; a += 0.2) { const r = 0.85 * a * s, px = x - 2 * s + Math.cos(a) * r, py = y + Math.sin(a) * r; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
  crownMark(g, x - 2 * s, y - 11 * s, 0.62 * s, col);
}
// shopping labels
export function labelTex(kind) {
  return signTex(128, 64, (g, w, h) => {
    if (kind === 'milk') { fill(g, w, h, '#f4f4f0'); g.fillStyle = '#2f9a4a'; g.fillRect(0, 22, w, 18); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 15px ${FONT}`; g.fillText('SEMI-SKIMMED  4 PINTS', 64, 36); }
    else if (kind === 'loo') { fill(g, w, h, '#ffffff'); g.fillStyle = '#7cc0e8'; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(8 + i * 16, 50, 5, 0, 7); g.fill(); } g.fillStyle = '#1b4f9c'; g.textAlign = 'center'; g.font = `700 16px ${FONT}`; g.fillText('9 ROLLS  SOFT', 64, 24); }
    else if (kind === 'reduced') { g.clearRect(0, 0, w, h); g.fillStyle = '#ffd21f'; g.beginPath(); g.ellipse(64, 32, 62, 30, 0, 0, 7); g.fill(); g.fillStyle = '#c4161c'; g.textAlign = 'center'; g.font = `700 22px ${FONT}`; g.fillText('REDUCED', 64, 30); g.font = `700 14px ${FONT}`; g.fillText('TO CLEAR', 64, 48); }
    else if (kind === 'plate') { fill(g, w, h, '#f26a1b'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'SPENDWELLS', 64, 34, 116, 28, DISP, '400'); }
    else if (kind === 'tampons') { fill(g, w, h, '#f4f6f8'); g.fillStyle = '#2aa3a0'; g.fillRect(0, 40, w, 24); g.fillStyle = '#1d3d6f'; g.textAlign = 'center'; g.font = `700 19px ${FONT}`; g.fillText('TAMPONS', 64, 28); g.fillStyle = '#fff'; g.font = `700 13px ${FONT}`; g.fillText('REGULAR · 20', 64, 56); }
    else if (kind === 'plateAu') { fill(g, w, h, '#111'); g.fillStyle = '#e6bb4e'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, '24 CARAT', 64, 34, 118, 26, DISP, '400'); }
    else if (kind === 'plateZ') { fill(g, w, h, '#1c4a33'); g.strokeStyle = '#efe6c8'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#efe6c8'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'PRIMSBURY ZOO', 64, 34, 108, 24, DISP, '400'); }
    else if (kind === 'plateRS') { fill(g, w, h, '#c8102e'); snailMark(g, 24, 30, 1.2); g.fillStyle = '#f6c81e'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'ROYAL', 86, 20, 70, 22, FONT, '700'); textFit(g, 'SNAIL', 86, 44, 70, 22, FONT, '700'); }
    // the post: fronts, then backs
    else if (kind === 'postcard') { // the seaside, as posted from it
      const sky = g.createLinearGradient(0, 0, 0, 40); sky.addColorStop(0, '#5fb4e6'); sky.addColorStop(1, '#bfe3f4'); g.fillStyle = sky; g.fillRect(0, 0, w, 40); g.fillStyle = '#2f86b8'; g.fillRect(0, 34, w, 12); g.fillStyle = '#edd9a0'; g.fillRect(0, 44, w, 20);
      g.fillStyle = '#ffe168'; g.beginPath(); g.arc(104, 14, 9, 0, 7); g.fill(); g.fillStyle = '#d93a3a'; g.beginPath(); g.moveTo(22, 50); g.lineTo(36, 26); g.lineTo(50, 50); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(31, 50); g.lineTo(36, 26); g.lineTo(41, 50); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'WISH YOU WERE HERE', 64, 57, 118, 12, DISP, '400'); }
    else if (kind === 'postcardB') { fill(g, w, h, '#f6f1e0'); g.fillStyle = '#9a9384'; g.fillRect(63, 6, 1, 52); for (let i = 0; i < 3; i++) g.fillRect(72, 30 + i * 9, 46, 1); g.fillStyle = '#5a6f9a'; for (let i = 0; i < 4; i++) g.fillRect(8, 14 + i * 9, 44 - (i % 2) * 12, 2); g.fillStyle = '#c8102e'; g.fillRect(104, 6, 16, 18); g.fillStyle = '#f6c81e'; g.fillRect(108, 10, 8, 10); }
    else if (kind === 'loveletter' || kind === 'loveletterB') { fill(g, w, h, '#f7c6d6'); g.strokeStyle = '#e59ab5'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 36); g.lineTo(128, 0); g.stroke();
      const hx = 64, hy = kind === 'loveletter' ? 34 : 30; g.fillStyle = '#d2203a'; g.beginPath(); g.moveTo(hx, hy + 12); g.bezierCurveTo(hx - 22, hy - 4, hx - 10, hy - 18, hx, hy - 6); g.bezierCurveTo(hx + 10, hy - 18, hx + 22, hy - 4, hx, hy + 12); g.fill();
      if (kind === 'loveletterB') { g.fillStyle = '#a04a68'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'S.W.A.L.K.', 64, 54, 100, 12, FONT, '700'); } }
    else if (kind === 'airmail' || kind === 'airmailB') { fill(g, w, h, '#fbfaf4'); for (let i = -8; i < 40; i++) { g.fillStyle = i % 2 ? '#c8102e' : '#1d4f9c'; for (const [x0, y0, hz] of [[i * 8, 0, 1], [i * 8, h - 6, 1]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 5, y0); g.lineTo(x0 + 9, y0 + 6); g.lineTo(x0 + 4, y0 + 6); g.fill(); }
        for (const x0 of [0, w - 6]) { g.beginPath(); g.moveTo(x0, i * 8); g.lineTo(x0 + 6, i * 8 + 4); g.lineTo(x0 + 6, i * 8 + 9); g.lineTo(x0, i * 8 + 5); g.fill(); } }
      if (kind === 'airmail') { g.fillStyle = '#1d4f9c'; g.fillRect(12, 12, 46, 14); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'PAR AVION', 35, 20, 40, 10, FONT, '700'); g.fillStyle = '#c8102e'; g.fillRect(98, 12, 16, 18); g.fillStyle = '#7d8798'; for (let i = 0; i < 3; i++) g.fillRect(40, 34 + i * 7, 56, 2); } }
    else if (kind === 'bill' || kind === 'billB') { fill(g, w, h, '#c4a273'); if (kind === 'bill') { g.fillStyle = '#f4f1e6'; g.fillRect(12, 28, 62, 24); g.fillStyle = '#5a5246'; for (let i = 0; i < 3; i++) g.fillRect(17, 33 + i * 6, 40 - i * 6, 2); g.save(); g.translate(92, 24); g.rotate(-0.2); g.strokeStyle = '#c4161c'; g.lineWidth = 2.5; g.strokeRect(-30, -11, 60, 22); g.fillStyle = '#c4161c'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'FINAL DEMAND', 0, 1, 54, 11, FONT, '700'); g.restore(); }
      else { g.strokeStyle = '#a78758'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 30); g.lineTo(128, 0); g.stroke(); } }
    else if (kind === 'sternletter' || kind === 'sternletterB') { fill(g, w, h, '#f1ead6'); if (kind === 'sternletter') { g.fillStyle = '#0f5a34'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `italic 700 13px Georgia,serif`; g.fillText('Dear Sir,', 12, 18); g.font = `italic 700 15px Georgia,serif`; g.fillText('REALLY.', 12, 38); g.fillRect(12, 46, 62, 2); g.fillRect(12, 50, 62, 2); g.fillStyle = '#c8102e'; g.fillRect(100, 8, 16, 18); }
      else { g.strokeStyle = '#cfc5a8'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 34); g.lineTo(128, 0); g.stroke(); g.fillStyle = '#8f1016'; g.beginPath(); g.arc(64, 34, 9, 0, 7); g.fill(); } }
    else if (kind === 'plateP') { fill(g, w, h, '#7a2f24'); g.fillStyle = '#efe2c2'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'EST. 1987', 64, 34, 118, 26, DISP, '400'); }
  });
}
