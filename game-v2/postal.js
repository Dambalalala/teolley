import { C } from './core.js?v=post1';
import { TAU, GEO, FM, frame, bx, cy } from './util.js?v=post1';
import { signTex, textFit, crownMark as crown, snailMark as snail } from './textures.js?v=post1';
import { W, groundY, sb, staticBox, staticCyl } from './park.js?v=post1';
const T = C.T;

// The post. Letter boxes of the kinds that really stand about London, each to its proper shape and size, and the
// livery of the people who empty them (who in this town are the Royal Snail).
//   A pillar box of the ordinary sort is the 1879 pattern: a round body 64 inches high and 48 round, a black foot,
//   a cap that overhangs the slot, and a door with the sovereign's cipher on it and a white plate of collection times.
//   The six-sided one with the leafy cap is a Penfold (1866 to 1879, Queen Victoria's cipher). The broad oval one with
//   two slots is the kind London has had since 1899, to keep town letters from country ones. The small one strapped
//   to a lamp post is a lamp box (1896: made for London squares). A wall box is the same front let into brickwork.
//   The grey box with no slot at all is a pouch box: the postman's second bag waits in it.
export const RED = 0xcf1f25, BLACK = 0x17181a, GOLD = 0xd9a52b;
const TEX = new Map();
const tex = (key, w, h, draw) => { if (!TEX.has(key)) TEX.set(key, signTex(w, h, draw)); return TEX.get(key); };
const hex = c => '#' + c.toString(16).padStart(6, '0');
const SERIF = 'Georgia,"Times New Roman",serif', SANS = '"Barlow Condensed","Arial Narrow",Arial,sans-serif';
// the front of a door: cipher, plate of times, and the little tablet that says when the next collection is
function doorTex(kind, cipher, body = RED, opts = {}) {
  return tex('door' + kind + cipher + body + (opts.slot || ''), 64, 224, (g, w, h) => {
    const base = hex(body), hi = opts.hi || '#f0666c', lo = opts.lo || '#8f1016';
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (opts.stripes) { g.fillStyle = '#1c1c1e'; for (let k = -2; k < 9; k++) { g.beginPath(); g.moveTo(0, k * 34 + 30); g.lineTo(w, k * 34); g.lineTo(w, k * 34 + 16); g.lineTo(0, k * 34 + 46); g.fill(); } }
    else { g.strokeStyle = lo; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6); }
    if (opts.slot) { g.fillStyle = '#f4f1e6'; g.fillRect(8, 8, w - 16, 16); g.fillStyle = '#17181a'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, opts.slot, w / 2, 17, w - 22, 13, SANS, '700'); }
    const cy0 = opts.slot ? 62 : 46;
    if (!opts.stripes) for (const [dx, dy, col] of [[1, 1, lo], [0, 0, hi]]) { crown(g, w / 2 + dx, cy0 + dy, 1.05, col); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, cipher, w / 2 + dx, cy0 + 22 + dy, w - 14, 20, SERIF, '700'); }
    if (opts.words !== false) { g.fillStyle = hi; textFit(g, 'POST OFFICE', w / 2, cy0 + 46, w - 12, 9, SANS, '700'); }
    // the plate
    const py = h - 96; g.fillStyle = '#f4f1e6'; g.fillRect(12, py, w - 24, 50); g.fillStyle = '#17181a';
    textFit(g, opts.plate || 'COLLECTIONS', w / 2, py + 8, w - 30, 8, SANS, '700');
    for (let i = 0; i < 4; i++) g.fillRect(17, py + 16 + i * 7, w - 34 - (i % 2) * 8, 2);
    g.fillRect(17, py + 44, 14, 2);
    g.fillStyle = '#f4f1e6'; g.fillRect(w / 2 - 9, py + 56, 18, 15); g.fillStyle = '#17181a'; textFit(g, opts.day || 'MON', w / 2, py + 64, 15, 9, SANS, '700');
    g.fillStyle = '#17181a'; g.beginPath(); g.arc(9, h / 2 + 8, 3, 0, 7); g.fill();
  });
}
const panel = (scene, F, x, y, z, w, h, t, ry = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: t })); m.applyMatrix4(FM(F, x, y, z, 0, Math.PI + ry, 0)); scene.add(m); return m; };
const SPEC = {
  pillar: { cipher: 'E II R' }, pillarG: { cipher: 'G R' }, pillarC: { cipher: 'C III R', day: 'TUE' },
  gold: { cipher: 'E II R', body: GOLD, foot: 0x8a6a1a, hi: '#f6dc8a', lo: '#8a6a1a' },
  zebra: { cipher: 'E II R', stripes: true, slot: 'DONATIONS', plate: 'THANK YOU', words: false, hi: '#555', lo: '#999', body: 0xf4f1e6 },
};
// Put one up. x, z: where; yaw: the way its door faces (0 is north, up the hill); key: which mesh its ironwork joins.
export function postbox(scene, kind, x, z, yaw = 0, key = 'road', o = {}) {
  const y = o.y ?? groundY(x, z), F = frame(x, y, z, yaw + Math.PI), L = sb(key, 'lam'), near = name => W.nearTargets.push({ x, z, r: 0.34, kind: name });
  if (SPEC[kind]) { // the round ones: 1.63 m to the top of the cap, 0.39 m through the body
    const S = SPEC[kind], body = S.body ?? RED, foot = S.foot ?? BLACK, r = 0.195;
    cy(L, F, 0.215, 0.3, 0, 0.15, 0, foot, 12); cy(L, F, 0.205, 0.03, 0, 0.315, 0, foot, 12);
    if (S.stripes) { // (the zoo's own: painted like a zebra, and it takes donations)
      const n = 16, rows = 4, h0 = 0.33, h1 = 1.4, p = (a, yy) => { const v = new T.Vector3(Math.sin(a) * r, yy, Math.cos(a) * r); v.applyMatrix4(F); return [v.x, v.y, v.z]; };
      for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { // (they slant: each row is a step round from the one below)
        const ya = h0 + (h1 - h0) * j / rows, yb = h0 + (h1 - h0) * (j + 1) / rows, a0 = (k + j * 0.5) * TAU / n, a1 = (k + 1 + j * 0.5) * TAU / n, tw = 0.5 * TAU / n;
        L.quad(p(a0, ya), p(a1, ya), p(a1 + tw, yb), p(a0 + tw, yb), k % 2 ? 0x1c1c1e : 0xf4f1e6); }
    } else cy(L, F, r, 1.07, 0, 0.865, 0, body, 12);
    cy(L, F, 0.2, 0.1, 0, 1.45, 0, S.stripes ? BLACK : body, 12);                                   // the collar the slot is cut in
    bx(L, F, 0.23, 0.028, 0.03, 0, 1.455, -0.195, BLACK); bx(L, F, 0.27, 0.02, 0.07, 0, 1.485, -0.185, S.stripes ? BLACK : body);   // the slot, and its hood
    cy(L, F, 0.252, 0.06, 0, 1.53, 0, S.stripes ? BLACK : body, 12); cy(L, F, 0.235, 0.02, 0, 1.495, 0, S.stripes ? BLACK : body, 12);    // the cap, and the bead under it
    L.add(GEO.sph, FM(F, 0, 1.555, 0, 0, 0, 0, 0.245, 0.075, 0.245), S.stripes ? BLACK : body);
    panel(scene, F, 0, 0.87, -(r + 0.006), 0.2, 0.86, doorTex(kind, S.cipher, body, S));
    staticCyl(x, y + 0.82, z, 0.22, 0.82, { kind: 'pole', name: o.name || 'PILLAR BOX' }); near(o.name || 'PILLAR BOX');
  } else if (kind === 'penfold') { // six-sided, 1.70 m, with the cap that makes it one: leaves, a ball at each corner, a bud on top
    const r = 0.235, six = (rad, h, yy, c) => L.add(GEO.cyl6, FM(F, 0, yy, 0, 0, TAU / 12, 0, rad, h, rad), c);
    six(0.3, 0.16, 0.08, BLACK); six(0.27, 0.12, 0.22, BLACK); six(r, 1.05, 0.8, RED); six(0.255, 0.05, 1.345, RED);
    bx(L, F, 0.2, 0.028, 0.03, 0, 1.24, -(r * 0.866 + 0.004), BLACK);
    six(0.3, 0.05, 1.395, RED); L.add(GEO.cyl6, FM(F, 0, 1.52, 0, 0, TAU / 12, 0, 0.27, 0.2, 0.27), RED); // (the cap, as a low six-sided dome)
    L.add(GEO.cone8, FM(F, 0, 1.56, 0, 0, 0, 0, 0.3, 0.24, 0.3), RED);
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; L.add(GEO.sph, FM(F, Math.sin(a) * 0.3, 1.435, Math.cos(a) * 0.3, 0, 0, 0, 0.035, 0.035, 0.035), RED); }
    L.add(GEO.sph, FM(F, 0, 1.69, 0, 0, 0, 0, 0.04, 0.055, 0.04), RED);
    panel(scene, F, 0, 0.83, -(r * 0.866 + 0.006), 0.2, 0.78, doorTex('pen', 'V R', RED));
    staticCyl(x, y + 0.85, z, 0.27, 0.85, { kind: 'pole', name: 'PENFOLD BOX' }); near('PENFOLD BOX');
  } else if (kind === 'double') { // the London oval: 0.91 m wide, 0.57 through, 1.60 high, a slot at each end of the front
    const rx = 0.455, rz = 0.283, ov = (kx, h, yy, c, kz = kx) => L.add(GEO.cyl16, FM(F, 0, yy, 0, 0, 0, 0, rx * kx, h, rz * kz), c);
    ov(1.08, 0.3, 0.15, BLACK); ov(1, 1.06, 0.83, RED); ov(1.02, 0.1, 1.41, RED); ov(1.2, 0.06, 1.49, RED, 1.28);
    L.add(GEO.sph, FM(F, 0, 1.515, 0, 0, 0, 0, rx * 1.17, 0.08, rz * 1.24), RED);
    for (const sx of [-1, 1]) {
      bx(L, F, 0.2, 0.026, 0.03, sx * 0.2, 1.415, -(rz * 0.94), BLACK);
      panel(scene, F, sx * 0.2, 0.86, -(rz * 0.955), 0.2, 0.84, doorTex('dbl', 'E II R', RED, { slot: sx < 0 ? 'LONDON' : 'COUNTRY', words: false }), sx * -0.3);
    }
    staticBox(x, y + 0.8, z, 0.46, 0.8, 0.29, yaw, { kind: 'wall', name: 'DOUBLE PILLAR BOX' }); W.nearTargets.push({ x, z, r: 0.5, kind: 'PILLAR BOX' });
  } else if (kind === 'pouch') { // nothing to post into: a locked grey box for the postman's next bagful
    const c = 0x7c8479; bx(L, F, 0.5, 0.95, 0.4, 0, 0.6, 0, c); bx(L, F, 0.54, 0.05, 0.44, 0, 1.1, 0, 0x6a7268); bx(L, F, 0.4, 0.12, 0.3, 0, 0.06, 0, BLACK);
    bx(L, F, 0.03, 0.06, 0.02, 0.16, 0.7, -0.205, BLACK);
    staticBox(x, y + 0.56, z, 0.26, 0.56, 0.21, yaw, { kind: 'wall', name: 'POUCH BOX' }); near('POUCH BOX');
  }
}
// A lamp box: on the post of a street lamp, a metre and a bit up, its face turned towards yaw.
export function lampBox(scene, x, z, yaw, key) {
  const y = groundY(x, z), F = frame(x, y, z, yaw + Math.PI), L = sb(key, 'lam');
  bx(L, F, 0.3, 0.46, 0.2, 0, 1.3, -0.17, RED); L.add(GEO.cyl8, FM(F, 0, 1.53, -0.17, 0, 0, Math.PI / 2, 0.035, 0.3, 0.1), RED); // (its top is a little rounded)
  for (const yy of [1.16, 1.44]) bx(L, F, 0.34, 0.03, 0.26, 0, yy, -0.12, BLACK);
  panel(scene, F, 0, 1.3, -0.273, 0.26, 0.44, tex('lampbox', 64, 108, (g, w, h) => {
    g.fillStyle = hex(RED); g.fillRect(0, 0, w, h); g.strokeStyle = '#8f1016'; g.lineWidth = 2; g.strokeRect(2, 2, w - 4, h - 4);
    crown(g, w / 2, 17, 0.8, '#f0666c'); g.fillStyle = '#f0666c'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'E II R', w / 2, 30, w - 16, 13, SERIF, '700');
    g.fillStyle = '#17181a'; g.fillRect(9, 39, w - 18, 6); g.fillStyle = '#f0666c'; textFit(g, 'LETTERS ONLY', w / 2, 53, w - 14, 9, SANS, '700');
    g.fillStyle = '#f4f1e6'; g.fillRect(12, 62, w - 24, 36); g.fillStyle = '#17181a'; for (let i = 0; i < 4; i++) g.fillRect(16, 68 + i * 7, w - 32 - (i % 2) * 8, 2);
  }));
  W.nearTargets.push({ x, z, r: 0.3, kind: 'LAMP BOX' });
}
// A wall box: the front only, on whatever wall F is the face of (x along it, y up it).
export function wallBox(scene, F, x, y) {
  panel(scene, F, x, y, -0.03, 0.34, 0.78, tex('wallbox', 64, 148, (g, w, h) => {
    g.fillStyle = hex(RED); g.fillRect(0, 0, w, h); g.strokeStyle = '#8f1016'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#f0666c'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'POST OFFICE', w / 2, 14, w - 14, 10, SANS, '700');
    g.fillStyle = '#17181a'; g.fillRect(9, 24, w - 18, 7);
    crown(g, w / 2, 52, 0.95, '#f0666c'); g.fillStyle = '#f0666c'; textFit(g, 'G R', w / 2, 70, w - 20, 18, SERIF, '700');
    g.fillStyle = '#f4f1e6'; g.fillRect(12, 88, w - 24, 44); g.fillStyle = '#17181a'; for (let i = 0; i < 5; i++) g.fillRect(16, 95 + i * 7, w - 32 - (i % 2) * 8, 2);
  }));
}
// ---- the Royal Snail: who you work for ----
export const snailLivery = () => tex('snaillivery', 512, 128, (g, w, h) => { g.fillStyle = '#c8102e'; g.fillRect(0, 0, w, h); snail(g, 74, 56, 2.9);
  g.fillStyle = '#f6c81e'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'ROYAL SNAIL', 318, 50, 330, 64, SANS, '700'); g.fillStyle = '#fff'; textFit(g, 'Delivering, eventually.', 318, 100, 300, 26, SANS, '400'); });
