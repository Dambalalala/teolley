import { C } from './core.js?v=weather2';
import { TAU, clamp, sstep, rng, pick, Batch, GEO, M, FM, frame, bx, cy, seg, tbox, Baker } from './util.js?v=weather2';
const DECOR = new Baker();
import { addRamp, signPost } from './course.js?v=weather2';
import { TX, ctex, signTex, plainSign, limitSign, warnSign, giveWay, chevron, cameraSign, fascia, textFit, crownMark, humpBridgeSign } from './textures.js?v=weather2';
import { W, RA_S, RA_ENTRY, ZEBRA_S, S_END, PAVE, DRAINS, roadAt, prof, P, hasHouse, sb, chunkOf, staticBox, staticCyl, staticHull, staticMeshCol, mats, yawTo, TOP, POND, RIVER, botToWorld, botH, BOT } from './world.js?v=weather2';
import { makeTrolley, makeCar } from './models.js?v=weather2';
import { harrisons, spendwells } from './stores.js?v=weather2';
const T = C.T;
const _v = new T.Vector3();
const tp = (F, x, y, z) => { _v.set(x, y, z); if (F) _v.applyMatrix4(F); return [_v.x, _v.y, _v.z]; };
const wp = (F, x, y, z) => { const v = new T.Vector3(x, y, z); if (F) v.applyMatrix4(F); return v; };
// box collider in a frame
function colBox(F, yaw, w, h, d, cx, cy, cz, info, opts) { const c = wp(F, cx, cy, cz); return staticBox(c.x, c.y, c.z, w / 2, h / 2, d / 2, yaw, info, 0, 0, opts); }
// a patch of paint on the road, between two distances along it and two across it (its corners go round so that it faces up)
function roadQuad(MB, s0, s1, d0, d1, col) { const a = P(s0, d0), b = P(s0, d1), c = P(s1, d1), d = P(s1, d0); MB.quad([a.x, a.y + 0.012, a.z], [b.x, b.y + 0.012, b.z], [c.x, c.y + 0.012, c.z], [d.x, d.y + 0.012, d.z], col); }
function lampPost(s, side, chunk, notice = null) {
  const R = roadAt(s, {}), d = side * (R.w + 0.45), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d);
  const B = sb(chunk, 'lam'), yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw);
  cy(B, F, 0.09, 6.2, 0, 3.1, 0, 0x8c9096, 8); cy(B, F, 0.13, 0.5, 0, 0.25, 0, 0x6a6e74, 8);
  bx(B, F, 0.08, 0.08, 1.2, 0, 6.15, 0.55, 0x8c9096); bx(B, F, 0.32, 0.12, 0.55, 0, 6.12, 1.15, 0x6a6e74); bx(B, F, 0.26, 0.03, 0.45, 0, 6.05, 1.15, 0xfff6d8);
  staticCyl(x, y + 3, z, 0.1, 3, { kind: 'pole', name: 'LAMP POST' });
  W.posts.push({ x, z }); W.lamps.push({ at: wp(F, 0, 6.03, 1.15), yaw, w: 0.26, d: 0.45, pool: 5.6 });
  if (notice === 'watch') { const m = new T.Mesh(new T.PlaneGeometry(0.34, 0.42), new T.MeshLambertMaterial({ map: plainSign(['NEIGHBOURHOOD', 'WATCH', ['area', 20]], { w: 128, h: 160, bg: '#ffd21f', fg: '#111', border: '#111' }) })); m.position.copy(wp(F, 0, 2.4, 0.12)); m.rotation.y = yaw; C.scene.add(m); }
  if (notice === 'lost') { const m = new T.Mesh(new T.PlaneGeometry(0.21, 0.3), new T.MeshLambertMaterial({ map: lostCatPoster() })); m.position.copy(wp(F, 0, 1.7, 0.11)); m.rotation.y = yaw; C.scene.add(m); }
}
// a lost cat poster, printed at home and taped to a lamp post
const lostCatPoster = () => signTex(96, 136, (g, w, h) => {
  g.fillStyle = '#f6f2e7'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 24px ${SIGN_FONT}`; g.fillText('LOST CAT', w / 2, 16);
  g.fillStyle = '#5a5a5e'; g.beginPath(); g.ellipse(w / 2, 54, 22, 18, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(32, 42); g.lineTo(38, 26); g.lineTo(44, 40); g.fill(); g.beginPath(); g.moveTo(52, 40); g.lineTo(58, 26); g.lineTo(64, 42); g.fill();
  g.fillStyle = '#111'; g.font = `700 14px ${SIGN_FONT}`; g.fillText('MITTENS', w / 2, 86); g.font = `12px ${SIGN_FONT}`; g.fillText('grey, very fat', w / 2, 102); g.fillText('01632 960 777', w / 2, 118);
});
const SIGN_FONT = '"Barlow Condensed","Arial Narrow",Arial,sans-serif';

// ---------------- houses ----------------
const DOORS = [0xb3202a, 0x1f3f8a, 0x1f5a36, 0x1c1c20, 0xf2c81f, 0x6a2a6a, 0x2a8a8a, 0xf4f2ea];
const RENDERS = [0xf2ead8, 0xdfe8ee, 0xf0dcdc, 0xe8eedc, 0xf6e8c8];
function house(F, yaw, r, chunk, kind, front = null) {
  const wd = 5.05, ht = 6.0, dp = 8, low = -1.2;
  const wallKind = kind || pick(r, ['brick', 'brick', 'brick', 'brickY', 'render']);
  const tint = wallKind === 'render' ? pick(r, RENDERS) : 0xffffff;
  const WB = sb(chunk, wallKind), L = sb(chunk, 'lam'), G = sb(chunk, 'glass'), RF = sb(chunk, r() < 0.8 ? 'roof' : 'tile');
  tbox(WB, F, wd, ht - low, dp, 0, (ht + low) / 2, -dp / 2, tint, 1.2);
  RF.add(GEO.prism, FM(F, 0, ht, -dp / 2, 0, Math.PI / 2, 0, dp + 0.7, 2.4, wd + 0.03), 0xffffff, [3, 2]);
  bx(L, F, wd + 0.03, 0.12, 0.14, 0, ht - 0.02, 0.38, 0x2a2a2e); // gutter
  tbox(WB, F, 0.8, 1.6, 0.7, wd / 2 - 0.44, ht + 1.85, -dp / 2, tint, 1.2);
  for (const dx of [0.28, 0.6]) cy(L, F, 0.085, 0.32, wd / 2 - dx, ht + 2.76, -dp / 2, 0xb5603a, 6);
  if (r() < 0.3) { // a TV aerial strapped to the stack on some: a mast and its rungs (stout enough not to shimmer from down the road)
    const ax = wd / 2 - 0.44 + 0.42, ay = ht + 2.6, az = -dp / 2 + 0.1, G2 = 0x3e3e42;
    cy(L, F, 0.035, 1.5, ax, ay + 0.75, az, G2, 4); bx(L, F, 0.05, 0.05, 1.0, ax, ay + 1.45, az, G2);
    for (const dz of [-0.4, -0.15, 0.1, 0.35]) bx(L, F, 0.5 - Math.abs(dz) * 0.3, 0.045, 0.045, ax, ay + 1.45, az + dz, G2);
  }
  if (r() < 0.32) { // pigeons on the ridge, facing whichever way they please
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) { const px = -wd / 2 + 0.5 + r() * (wd - 1), py = ht + 2.4, pz = -dp / 2, flip = r() < 0.5 ? 1 : -1, PG = 0x8e9098, DG = 0x6a6c74;
      bx(L, F, 0.13, 0.12, 0.27, px, py + 0.07, pz, PG); bx(L, F, 0.08, 0.08, 0.08, px, py + 0.16, pz + flip * 0.15, DG); bx(L, F, 0.09, 0.025, 0.1, px, py + 0.08, pz - flip * 0.17, DG); }
  }
  const dish = r(); // a satellite dish under the eaves of a few
  if (dish < 0.3) {
    const sx2 = r() < 0.5 ? -wd / 2 + 0.55 : wd / 2 - 0.55; // (drawn or not, the same numbers are used, so the rest of the street stays as it is)
    if (dish < 0.15) { bx(L, F, 0.05, 0.05, 0.4, sx2, ht - 0.9, 0.2, 0x8a8d92); L.add(GEO.cyl12, FM(F, sx2, ht - 0.75, 0.42, -0.9, 0, 0, 0.6, 0.04, 0.6), 0xb8bcc2); }
  }
  // bay window (a shop or a pub has its own front instead, with nothing sticking out over the sign)
  if (!front) {
    tbox(WB, F, 2.2, 2.9 - (low + 0.4), 0.75, -1.15, (2.9 + low + 0.4) / 2, 0.375, tint, 1.2); // (from below the ground up to its roof)
    bx(L, F, 2.24, 0.1, 0.79, -1.15, 2.55, 0.38, 0xf2f2ee); // (and a lintel over the window)
    bx(L, F, 2.24, 0.12, 0.79, -1.15, 0.85, 0.38, 0xf2f2ee);
    G.quad(tp(F, -2.1, 0.95, 0.755), tp(F, -0.2, 0.95, 0.755), tp(F, -0.2, 2.45, 0.755), tp(F, -2.1, 2.45, 0.755), 0xffffff, [0, 0, 2, 1]);
    W.windows.push({ q: [tp(F, -2.1, 0.95, 0.755), tp(F, -0.2, 0.95, 0.755), tp(F, -0.2, 2.45, 0.755), tp(F, -2.1, 2.45, 0.755)], room: 'down', house: W.windows.houses | 0 });
    bx(L, F, 0.08, 1.5, 0.05, -1.15, 1.7, 0.77, 0xf2f2ee); bx(L, F, 2.0, 0.07, 0.05, -1.15, 2.0, 0.77, 0xf2f2ee);
    RF.add(GEO.wedge, FM(F, -1.15, 2.9, 0.45, 0, Math.PI, 0, 2.3, 0.45, 0.9), 0xffffff);
  } else {
    // one wide window with a panelled riser under it, in the colour of the woodwork
    const c = front.wood;
    bx(L, F, 2.9, 0.85, 0.14, -0.95, 0.42, 0.05, c); bx(L, F, 2.9, 0.12, 0.2, -0.95, 0.9, 0.08, c); bx(L, F, 2.9, 0.12, 0.16, -0.95, 2.52, 0.06, c);
    for (const x of [-2.35, -0.95, 0.45]) bx(L, F, 0.1, 1.6, 0.12, x, 1.7, 0.05, c);
    G.quad(tp(F, -2.3, 0.96, 0.075), tp(F, 0.4, 0.96, 0.075), tp(F, 0.4, 2.46, 0.075), tp(F, -2.3, 2.46, 0.075), 0xffffff, [0, 0, 3, 1]);
    W.windows.push({ q: [tp(F, -2.3, 0.96, 0.075), tp(F, 0.4, 0.96, 0.075), tp(F, 0.4, 2.46, 0.075), tp(F, -2.3, 2.46, 0.075)], room: front.lit || 'down', house: W.windows.houses | 0 });
  }
  // front door with fanlight
  const dc = front ? front.wood : pick(r, DOORS); bx(L, F, 0.98, 2.15, 0.08, 1.45, 1.08, 0.02, dc); bx(L, F, 1.16, 2.5, 0.06, 1.45, 1.25, 0.0, 0xf2f2ee);
  G.quad(tp(F, 1.02, 2.2, 0.065), tp(F, 1.88, 2.2, 0.065), tp(F, 1.88, 2.45, 0.065), tp(F, 1.02, 2.45, 0.065), 0xffffff);
  W.windows.push({ q: [tp(F, 1.02, 2.2, 0.065), tp(F, 1.88, 2.2, 0.065), tp(F, 1.88, 2.45, 0.065), tp(F, 1.02, 2.45, 0.065)], room: front ? front.lit || 'down' : 'hall', house: W.windows.houses | 0 });
  bx(L, F, 0.05, 0.05, 0.05, 1.75, 1.05, 0.09, 0xd8b84a); bx(L, F, 1.3, 0.16, 0.45, 1.45, 0.0, 0.22, 0xbdb9ae);
  // upstairs windows
  for (const x of [-1.15, 1.45]) {
    bx(L, F, 1.2, 1.4, 0.1, x, 4.2, 0.02, 0xf2f2ee); G.quad(tp(F, x - 0.5, 3.6, 0.075), tp(F, x + 0.5, 3.6, 0.075), tp(F, x + 0.5, 4.8, 0.075), tp(F, x - 0.5, 4.8, 0.075), 0xffffff);
    W.windows.push({ q: [tp(F, x - 0.5, 3.6, 0.075), tp(F, x + 0.5, 3.6, 0.075), tp(F, x + 0.5, 4.8, 0.075), tp(F, x - 0.5, 4.8, 0.075)], room: 'up', house: W.windows.houses | 0 });
    bx(L, F, 0.06, 1.2, 0.04, x, 4.2, 0.09, 0xf2f2ee); bx(L, F, 1.3, 0.1, 0.18, x, 3.47, 0.08, 0xd8d4c8);
  }
  // collider for the body and bay
  W.windows.houses = (W.windows.houses || 0) + 1;
  colBox(F, yaw, wd, ht - low, dp, 0, (ht + low) / 2, -dp / 2, { kind: 'house', name: 'HOUSE' });
  if (!front) colBox(F, yaw, 2.2, 3.15, 0.75, -1.15, 1.325, 0.375, { kind: 'house', name: 'BAY WINDOW' });
}
const GARDEN_FRONT = ['wall', 'hedge', 'wall', 'wall', 'hedge', 'picket'];
// ---------------- graffiti ----------------
// Painted the way the rest of the game is drawn: fat pixels, pale paint with a black edge. There are two pieces and
// neither is where you start. A name in silver block capitals high on the side of the shop, where nobody could have
// reached it, and Mr Chad looking over his wall beside the trolley park at Spendwells with the old complaint.
const PIX = { 0: '111101101101111', 1: '010110010010111', F: '111100110100100', O: '111101101101111', T: '111010010010010', W: '1000110001101011101110001', N: '10011101101110011001',
  R: '110101110101101', L: '100100100100111', E: '111100110100111', Y: '101101010010010', S: '011100010001110', '?': '110001010000010', ',': '0000000110', ' ': '0000000000' };
function pixText(on, text, x, y, k = 1, lean = 0) {
  for (const ch of text) { const g = PIX[ch], w = g.length / 5; for (let i = 0; i < g.length; i++) if (g[i] === '1') { const row = Math.floor(i / w); for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) on(x + (i % w) * k + a + Math.floor((5 * k - 1 - row * k - b) * lean), y + row * k + b); } x += (w + 1) * k; }
}
const pixWidth = (text, k = 1) => [...text].reduce((n, ch) => n + (PIX[ch].length / 5 + 1) * k, -k);
// w by h pixels of paint on a power-of-two canvas; `shadow` drops a hard shadow down and to the right
function paintTex(w, h, draw, colour, shadow = 0) {
  const W2 = 2 ** Math.ceil(Math.log2(w)), H2 = 2 ** Math.ceil(Math.log2(h));
  const map = ctex(W2, H2, g => {
    const px = new Set(), on = (x, y) => px.add(x + y * 1000), block = (x, y, bw, bh) => { for (let a = 0; a < bw; a++) for (let b = 0; b < bh; b++) on(x + a, y + b); };
    draw(on, block);
    g.fillStyle = '#18191e'; for (const p of px) { const x = p % 1000, y = Math.floor(p / 1000); g.fillRect(x - 1, y - 1, 3, 3); if (shadow) g.fillRect(x + 1, y + 1, 1 + shadow, 1 + shadow); }
    g.fillStyle = colour; for (const p of px) g.fillRect(p % 1000, Math.floor(p / 1000), 1, 1);
  }, { clamp: true, nearest: true });
  map.repeat.set(w / W2, h / H2); map.offset.set(0, 1 - h / H2);
  return new T.MeshLambertMaterial({ map, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
// a painted panel `m` metres to the pixel, standing at (x, y, z) in the frame F and facing the way ry turns it
function paint(scene, F, name, w, h, m, x, y, z, ry, draw, colour, shadow) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w * m, h * m), paintTex(w, h, draw, colour, shadow)); mesh.name = name; mesh.applyMatrix4(FM(F, x, y, z, 0, ry, 0)); scene.add(mesh);
}
function tagArt(on, block) {
  pixText(on, '10 FOOT', 3, 1, 2, 0.34);
  block(8, 11, 1, 3); block(29, 11, 1, 2); block(46, 11, 1, 3); block(55, 11, 1, 2); // drips
}
function chadArt(on, block) {
  const cx = 40, wy = 22;
  block(cx - 38, wy, 34, 2); block(cx + 4, wy, 34, 2); // the wall, broken where his nose hangs over it
  for (let i = 0; i <= 90; i++) { const a = Math.PI * i / 90; block(Math.round(cx - 1 - 17 * Math.cos(a)), Math.round(wy - 17 * Math.sin(a)), 2, 2); } // the top of his head
  block(cx - 8, wy - 8, 2, 4); block(cx + 6, wy - 8, 2, 4); // eyes
  block(cx - 3, wy - 6, 2, 16); block(cx + 1, wy - 6, 2, 16); block(cx - 2, wy + 10, 4, 2); // nose
  for (const x of [-34, -31, -28, -25, 23, 26, 29, 32]) block(cx + x, wy - 4, 2, 8); // fingers
  block(cx - 1, wy - 20, 1, 3); block(cx, wy - 21, 2, 1); block(cx + 2, wy - 20, 1, 2); // one hair
  const l1 = 'WOT, NO', l2 = 'TROLLEYS?';
  pixText(on, l1, Math.round(cx - pixWidth(l1, 2) / 2), wy + 15, 2); pixText(on, l2, Math.round(cx - pixWidth(l2, 2) / 2), wy + 27, 2);
}
// A terrace's front garden: a low wall, a hedge or a picket fence along the pavement, with a gate between two piers
// where the path meets it (about half the gates stand open, as they do), and a low brick wall between neighbours.
function frontGarden(F, yaw, chunk, style, r, first) {
  const wd = 5.2, gz = 4.0, L = sb(chunk, 'lam'), BR = sb(chunk, 'brick'), G0 = 0.9, G1 = 2.0, CAP = 0xc8c4b8;
  // path to the front door
  const pathPoint = (x, z) => {
    const p = wp(F, x, 0, z);
    return [p.x, W.groundY(p.x, p.z) + 0.018, p.z];
  };
  sb(chunk, 'pave').quad(pathPoint(0.95, gz), pathPoint(1.95, gz), pathPoint(1.95, 0.45), pathPoint(0.95, 0.45), 0xffffff, [0, 0, 0.6, 2]);
  const pier = (x, z, h = 1.2) => { tbox(BR, F, 0.34, h, 0.34, x, h / 2 - 0.4, z, 0xffffff, 1.2); bx(L, F, 0.42, 0.06, 0.42, x, h - 0.4, z, CAP); };
  const seg2 = (x0, x1) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    if (style === 'wall') { tbox(BR, F, w, 0.96, 0.24, cx, 0.08, gz - 0.12, 0xffffff, 1.2); bx(L, F, w + 0.02, 0.07, 0.3, cx, 0.6, gz - 0.12, CAP); colBox(F, yaw, w, 1.04, 0.24, cx, 0.115, gz - 0.12, { kind: 'wall', name: 'GARDEN WALL' }); }
    else if (style === 'hedge') { // (clipped: a lower, narrower block with a rounded top, kept off the pavement)
      tbox(sb(chunk, 'hedge'), F, w, 1.1, 0.5, cx, 0.2, gz - 0.38, 0xffffff, 1.0); tbox(sb(chunk, 'hedge'), F, w - 0.1, 0.16, 0.3, cx, 0.82, gz - 0.38, 0xffffff, 1.0);
      colBox(F, yaw, w, 1.3, 0.5, cx, 0.3, gz - 0.38, { kind: 'hedge', name: 'HEDGE' }); }
    else {
      const a = wp(F, x0, 0, gz - 0.12), b = wp(F, x1, 0, gz - 0.12);
      const ya = W.groundY(a.x, a.z), yb = W.groundY(b.x, b.z);
      W.dyn.push({ type: 'picket', x: (a.x + b.x) / 2, y: (ya + yb) / 2 + 0.45,
        z: (a.z + b.z) / 2, yaw, roll: Math.atan2(yb - ya, w), w });
    }
  };
  seg2(-wd / 2, G0); seg2(G1, wd / 2);
  // the gate: an iron one between brick piers in a wall, a wooden one between posts in a hedge, a white one in a
  // picket fence. Each is on the line of its own fence, and an open one stands open into the garden.
  const line = style === 'hedge' ? gz - 0.38 : gz - 0.12;
  if (style === 'wall') { pier(G0 - 0.1, line); pier(G1 + 0.1, line); }
  else for (const x of [G0 - 0.05, G1 + 0.05]) bx(L, F, 0.1, style === 'hedge' ? 1.42 : 1.36, 0.1, x, style === 'hedge' ? 0.31 : 0.28, line, style === 'hedge' ? 0x5a4634 : 0xf4f2ea); // (posts a little taller than the gate)
  {
    // (a picket gate's open or shut is taken from where it is, not from the street's random numbers, which would
    // otherwise all move along by one and give every house after it a different door, roof and so on)
    const metal = style === 'wall', picket = style === 'picket', col = metal ? 0x1c1c1e : picket ? 0xf4f2ea : 0x6a5238;
    const open = picket ? Math.abs(Math.sin(F.elements[12] * 12.9898 + F.elements[14] * 78.233) * 43758.5453) % 1 < 0.45 : r() < 0.45;
    const gw = G1 - G0 - (metal ? 0.24 : 0.12), gh = metal ? 0.82 : picket ? 0.8 : 0.9;
    // The pavement is along local +z, so the free end swings towards local -z.
    const z = line, y0 = 0.055;
    const hinge = wp(F, G1 - 0.045, 0, z), angle = yaw - (open ? Math.PI / 2 : 0);
    const tip = wp(F, G1 - 0.045 - (open ? 0 : gw), 0, z - (open ? gw : 0));
    const base = Math.max(W.groundY(hinge.x, hinge.z), W.groundY(tip.x, tip.z));
    const mount = base - hinge.y + y0;
    hinge.y = base;
    const gate = frame(hinge.x, hinge.y, hinge.z, angle), x = -gw / 2;
    if (metal) for (const h of [0.15, gh - 0.1]) bx(L, F, 0.13, 0.045, 0.06, G1 + 0.01, mount + h, z, col);
    // (bars and rails a good few centimetres thick: thinner ones shimmer from the road)
    bx(L, gate, gw, 0.06, 0.04, x, y0 + gh, 0, col);
    bx(L, gate, gw, 0.06, 0.04, x, y0 + 0.12, 0, col);
    if (metal) {
      for (let k = 0; k <= 4; k++) bx(L, gate, 0.045, gh, 0.045, -gw + 0.03 + k * (gw - 0.06) / 4, y0 + gh / 2, 0, col);
    } else {
      for (let k = 0; k < 5; k++) bx(L, gate, 0.11, gh - 0.06, 0.03, -gw + 0.07 + k * (gw - 0.14) / 4, y0 + gh / 2, 0, col);
      if (!picket) bx(L, gate, gw, 0.08, 0.02, x, y0 + gh / 2, 0.025, col);
    }
    colBox(gate, angle, gw + 0.025, gh + 0.04, 0.06, x, y0 + gh / 2, 0, { kind: 'wall', name: 'GARDEN GATE' });
  }
  // the wall between this garden and next door's (and at the open end of a row)
  // (from the house all the way to the fence along the front, so there is no slot to see through at the corner; its cap
  // sits a little lower than the front wall's, so the two never fight over the same spot)
  const z0 = 0.15, z1 = gz - 0.12, sd = z1 - z0, sz = (z0 + z1) / 2;
  const side = x => { tbox(BR, F, 0.2, 0.96, sd, x, 0.08, sz, 0xffffff, 1.2); bx(L, F, 0.26, 0.06, sd, x, 0.59, sz, CAP); colBox(F, yaw, 0.2, 1.04, sd, x, 0.115, sz, { kind: 'wall', name: 'GARDEN WALL' }); };
  side(wd / 2); if (first) side(-wd / 2);
}
function terraces(scene) {
  const r = rng(42);
  for (const side of [-1, 1]) for (const [a, b] of W.houses[side < 0 ? 'L' : 'R']) {
    for (let s = a + 2.6, n = side < 0 ? 0 : 3; s < b - 2.5; s += 5.2, n++) {
      if (side < 0 && s > 486 && s < 492) { shopFront(scene, s, side); continue; }
      if (side > 0 && s > 492 && s < 503) { pubFront(scene, s, side); continue; }
      const R = roadAt(s, {}), d = side * (R.w + 6.2), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d) - 0.01;
      const yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw), chunk = chunkOf(s);
      house(F, yaw, r, chunk); frontGarden(F, yaw, chunk, GARDEN_FRONT[n % GARDEN_FRONT.length], r, s === a + 2.6);
      if (side > 0 && Math.abs(s - 211.4) < 2.6) christmasHouse(F, chunk); // (it is December)
      if (side < 0 && Math.abs(s - 252.6) < 2.6) forSaleBoard(F, chunk);
      if (side < 0 && Math.abs(s - 322.6) < 2.6 && GARDEN_FRONT[n % GARDEN_FRONT.length] === 'wall') catOnWall(F, chunk);
      if (side > 0 && Math.abs(s - 55.8) < 2.6 && GARDEN_FRONT[n % GARDEN_FRONT.length] === 'wall') catOnWall(F, chunk);
    }
  }
}
function christmasHouse(F, chunk) {
  const L = sb(chunk, 'lam'), wd = 5.05, ht = 6.0, cols = [0xff2a2a, 0x2aff5a, 0x2a6aff, 0xffd21f, 0xff6ad5];
  // (the bulbs are three strings, each one mesh, that twinkle in turn: three draw calls, not thirty)
  const strings = [new Batch(), new Batch(), new Batch()], bulb = new T.SphereGeometry(0.06, 6, 4); let k = 0;
  const add = (x, y, z) => { const p = wp(F, x, y, z); strings[k % 3].add(bulb, M(p.x, p.y, p.z, 0, 0, 0, 1, 1, 1), cols[k % cols.length]); k++; };
  for (let x = -wd / 2 + 0.2; x < wd / 2; x += 0.35) add(x, ht - 0.14 + (k % 2) * 0.1, 0.5); // along the gutter
  for (let i = 0; i < 14; i++) add(-2.25 + i / 13 * 2.2, 2.95, 0.8); // and round the bay window
  W.fairyLights = W.fairyLights || [];
  strings.forEach((b, i) => { const m = new T.Mesh(b.geometry(), new T.MeshBasicMaterial({ vertexColors: true })); m.userData.phase = i; C.scene.add(m); W.fairyLights.push(m); });
  // the inflatable snowman in the front garden, swaying slightly
  const g = new T.Group(), white = new T.MeshLambertMaterial({ color: 0xf4f6f8 });
  for (const [y, rr] of [[0.55, 0.55], [1.35, 0.42], [1.95, 0.3]]) { const b = new T.Mesh(new T.SphereGeometry(rr, 10, 8), white); b.position.y = y; g.add(b); }
  const hat = new T.Mesh(GEO.cyl12, new T.MeshLambertMaterial({ color: 0x1c1c1e })); hat.scale.set(0.22, 0.28, 0.22); hat.position.y = 2.3; g.add(hat);
  const brim = new T.Mesh(GEO.cyl12, hat.material); brim.scale.set(0.34, 0.04, 0.34); brim.position.y = 2.18; g.add(brim);
  const nose = new T.Mesh(GEO.cone8, new T.MeshLambertMaterial({ color: 0xff7a1a })); nose.scale.set(0.05, 0.22, 0.05); nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.95, 0.38); g.add(nose);
  const scarf = new T.Mesh(GEO.cyl12, new T.MeshLambertMaterial({ color: 0xd0202a })); scarf.scale.set(0.34, 0.1, 0.34); scarf.position.y = 1.68; g.add(scarf);
  g.position.copy(wp(F, 1.6, 0, 2.4)); g.rotation.y = Math.atan2(F.elements[8], F.elements[10]); g.userData.animated = true; C.scene.add(g); W.snowman = g;
  const c = wp(F, 1.6, 0.9, 2.4); staticCyl(c.x, c.y, c.z, 0.5, 0.9, { kind: 'wall', name: 'INFLATABLE SNOWMAN' });
}
function forSaleBoard(F, chunk) {
  const L = sb(chunk, 'lam'), p = wp(F, -2.1, 0, 3.6), yaw = Math.atan2(F.elements[8], F.elements[10]);
  const BF = frame(p.x, p.y, p.z, yaw); cy(L, BF, 0.035, 2.4, 0, 1.2, 0, 0x6a5a48, 6);
  const m = new T.Mesh(new T.PlaneGeometry(0.8, 0.6), new T.MeshLambertMaterial({ map: plainSign(['FOR SALE', ['Grumbleton Homes', 24], ['01632 960 123', 22]], { w: 192, h: 144, bg: '#f2f2ee', fg: '#1d3d8f', border: '#1d3d8f' }), side: T.DoubleSide }));
  m.position.copy(wp(BF, 0.42, 2.0, 0)); m.rotation.y = yaw + Math.PI / 2; C.scene.add(m);
}
function catOnWall(F, chunk) { // sat on the garden wall, watching the road, as they do
  const L = sb(chunk, 'lam'), c = 0x3a3a3e, x = 1.3, y = 0.66, z = 3.88;
  bx(L, F, 0.18, 0.22, 0.36, x, y + 0.11, z, c); bx(L, F, 0.16, 0.16, 0.16, x, y + 0.3, z + 0.2, c);
  for (const dx of [-0.05, 0.05]) bx(L, F, 0.04, 0.06, 0.04, x + dx, y + 0.4, z + 0.2, c);
  bx(L, F, 0.04, 0.04, 0.3, x + 0.1, y + 0.08, z - 0.3, c); // the tail, hanging down the back
  for (const dx of [-0.035, 0.035]) bx(L, F, 0.025, 0.02, 0.01, x + dx, y + 0.32, z + 0.285, 0xffd21f); // eyes
}
const chalkBoard = () => signTex(96, 140, (g, w, h) => {
  g.fillStyle = '#1e1f22'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a5a3a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = '#f2f2ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 18px ${SIGN_FONT}`;
  g.fillText('QUIZ NIGHT', w / 2, 30); g.fillText('TUESDAYS 8PM', w / 2, 52); g.fillStyle = '#ffd21f'; g.font = `16px ${SIGN_FONT}`; g.fillText('£1 a go', w / 2, 76); g.fillStyle = '#f2f2ee'; g.font = `14px ${SIGN_FONT}`; g.fillText('Sunday roast', w / 2, 102); g.fillText('12 till it runs out', w / 2, 118);
});
function shopFront(scene, s, side) {
  const R = roadAt(s, {}), d = side * (R.w + 6.2), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d) - 0.01, yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw), chunk = chunkOf(s), r = rng(5);
  house(F, yaw, r, chunk, 'brickY', { wood: 0x1d3d8f, lit: 'shop' });
  paint(scene, F, '10 FOOT', 64, 16, 0.055, -2.525 - 0.03, 4.5, -2.15, -Math.PI / 2, tagArt, '#d3dae0', 1); // on the end wall that looks up the hill, by the front corner where the road can see it
  const L = sb(chunk, 'lam');
  bx(L, F, 5.2, 0.9, 0.3, 0, 3.0, 0.2, 0x1d3d8f);
  const fm = new T.Mesh(new T.PlaneGeometry(5.0, 0.8), new T.MeshLambertMaterial({ map: fascia('COST-A-LOT', { bg: '#1d3d8f', fg: '#ffd21f', sub: 'NEWSAGENT · OFF LICENCE · LOTTERY' }) }));
  const fp = wp(F, 0, 3.0, 0.36); fm.position.copy(fp); fm.rotation.y = yaw; fm.userData.lit = 0.85; scene.add(fm);
  // newspaper A-board on the pavement with a headline
  const bp = wp(F, -1.5, -0.12, 4.6);
  const hl = signTex(128, 160, (g, w, h) => { g.fillStyle = '#f6f2e7'; g.fillRect(0, 0, w, h); g.fillStyle = '#c81e1e'; g.fillRect(0, 0, w, 30); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 22px "Barlow Condensed",Arial'; g.fillText('GRUMBLETON GAZETTE', 64, 22); g.fillStyle = '#111'; g.font = '700 30px "Barlow Condensed",Arial'; ['LOCAL', 'MAN SEES', 'TROLLEY'].forEach((t, i) => g.fillText(t, 64, 66 + i * 32)); });
  const ab = new T.Group(); ab.position.copy(bp); ab.rotation.y = yaw; scene.add(ab);
  const pl = new T.Mesh(new T.PlaneGeometry(0.6, 0.75), new T.MeshLambertMaterial({ map: hl })); pl.position.set(0, 0.5, 0.12); pl.rotation.x = -0.18; ab.add(pl);
  const fr = new T.Mesh(new T.BoxGeometry(0.66, 0.85, 0.25), new T.MeshLambertMaterial({ color: 0x1c1c20 })); fr.position.set(0, 0.45, 0); fr.scale.set(1, 1, 0.3); ab.add(fr);
  staticBox(bp.x, bp.y + 0.45, bp.z, 0.33, 0.45, 0.1, yaw, { kind: 'sign', name: 'NEWSPAPER BOARD' });
}
function pubFront(scene, s, side) {
  const R = roadAt(s, {}), d = side * (R.w + 6.2), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d) - 0.01, yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw), chunk = chunkOf(s), r = rng(9);
  const first = s < 496; // two houses knocked into one: the name on the first, what it sells on the second
  house(F, yaw, r, chunk, 'render', { wood: 0x1f3a2a, lit: 'pub' });
  const L = sb(chunk, 'lam'); bx(L, F, 5.2, 0.7, 0.2, 0, 3.0, 0.12, 0x1f3a2a);
  const board = first ? fascia('THE BAG FOR LIFE', { bg: '#1f3a2a', fg: '#e8d8a8', size: 52 }) : fascia('FREE HOUSE · HOT PIES · QUIZ THURS', { bg: '#1f3a2a', fg: '#e8d8a8', size: 34 });
  const fm = new T.Mesh(new T.PlaneGeometry(5.0, 0.62), new T.MeshLambertMaterial({ map: board }));
  fm.position.copy(wp(F, 0, 3.0, 0.23)); fm.rotation.y = yaw; fm.userData.lit = 0.7; scene.add(fm);
  if (!first) { // the hanging sign, at the far end so it never hangs in front of the name: a bag for life, in oils
    const hp = wp(F, -2.3, 3.4, 1.0);
    const tex = signTex(128, 160, (g, w, h) => {
      g.fillStyle = '#1f3a2a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8b84a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#e8762a'; g.beginPath(); g.moveTo(34, 62); g.lineTo(94, 62); g.lineTo(102, 118); g.lineTo(26, 118); g.closePath(); g.fill();
      g.strokeStyle = '#e8762a'; g.lineWidth = 5; g.beginPath(); g.moveTo(48, 62); g.quadraticCurveTo(50, 40, 64, 40); g.quadraticCurveTo(78, 40, 80, 62); g.stroke();
      g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(64, 90, 13, 0, 7); g.fill(); g.fillStyle = '#e8762a'; g.font = '700 20px "Barlow Condensed",Arial'; g.textAlign = 'center'; g.fillText('5p', 64, 97);
      g.fillStyle = '#e8d8a8'; g.font = '700 19px "Barlow Condensed",Arial'; g.fillText('THE BAG', 64, 31); g.fillText('FOR LIFE', 64, 144);
    });
    const hs = new T.Mesh(new T.PlaneGeometry(0.8, 1.0), new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide })); hs.position.copy(hp); hs.rotation.y = yaw + Math.PI / 2; hs.userData.lit = 0.6; scene.add(hs);
    bx(L, F, 0.06, 0.06, 1.1, -2.3, 4.0, 0.55, 0x1c1c1e);
  }
  for (const px of [-1.4, 0.6]) { const p = wp(F, px, 0.0, 2.4); const T2 = frame(p.x, p.y, p.z, yaw);
    bx(L, T2, 1.6, 0.05, 0.7, 0, 0.74, 0, 0x9b7148); for (const sz of [-0.55, 0.55]) bx(L, T2, 1.6, 0.05, 0.28, 0, 0.45, sz, 0x9b7148); // the top and the two seats
    // at each end a pair of legs leaning out from under the top to the ground, crossing like an A, with a seat rail across them
    for (const sx of [-0.65, 0.65]) { for (const sz of [-1, 1]) { const c = wp(T2, sx, 0.36, sz * 0.42); bx(L, frame(c.x, c.y, c.z, yaw, -sz * 0.48), 0.07, 0.8, 0.045, 0, 0, 0, 0x7a5a3a); } bx(L, T2, 0.07, 0.045, 1.35, sx, 0.42, 0, 0x7a5a3a); }
    staticBox(p.x, p.y + 0.4, p.z, 0.8, 0.4, 0.7, yaw, { kind: 'wall', name: 'PICNIC BENCH' }); }
  { const bp = wp(F, 2.2, 0, 4.3), BF = frame(bp.x, bp.y, bp.z, yaw + 0.3), board = chalkBoard(); // the chalkboard, leaning in an A on the pavement
    for (const sgn of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(0.55, 0.8), new T.MeshLambertMaterial({ map: board })); m.position.copy(wp(BF, 0, 0.42, sgn * 0.19)); m.rotation.set(sgn * -0.42, yaw + 0.3 + (sgn < 0 ? Math.PI : 0), 0, 'YXZ'); scene.add(m); }
    staticBox(bp.x, bp.y + 0.4, bp.z, 0.3, 0.4, 0.25, yaw + 0.3, { kind: 'wall', name: 'A-BOARD' }); }
}

// ---------------- street furniture ----------------
function street(scene) {
  for (let s = 18, k = 0; s < 770; s += 34, k++) { if (Math.abs(s - RA_S) < 22) continue; lampPost(s, k % 2 ? 1 : -1, chunkOf(s), s === 154 ? 'watch' : s === 324 ? 'lost' : null); }
  // bin day: wheelie bins at the kerb
  const r = rng(7);
  for (let s = 30; s < 740; s += 9 + r() * 14) {
    if (Math.abs(s - RA_S) < 50 || (s > 168 && s < 194) || (s > 216 && s < 296) || (s > 326 && s < 342)) continue;
    const side = r() < 0.5 ? -1 : 1; if (!hasHouse(s, side)) continue;
    const n = 1 + Math.floor(r() * 2.4);
    for (let i = 0; i < n; i++) { const R = roadAt(s + i * 0.75, {}), d = side * (R.w + 0.6), x = R.x + R.rx * d, z = R.z + R.rz * d; W.dyn.push({ type: 'bin', x, y: prof(s + i * 0.75, d) + 0.53, z, yaw: yawTo(-side * R.rx, -side * R.rz) + (r() - 0.5) * 0.3, lid: pick(r, [0x2a2a2c, 0x2a2a2c, 0x2a6a3a, 0x2a4aa0, 0x6a4a2a]) }); }
  }
  // One Belisha beacon at each end of the crossing.
  W.blink = [];
  for (const side of [-1, 1]) {
    const s = ZEBRA_S + side * 1.75, R = roadAt(s, {}), d = side * (R.w + 0.35), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d), L = sb(chunkOf(s), 'lam');
    for (let i = 0; i < 6; i++) cy(L, null, 0.06, 0.4, x, y + 0.2 + i * 0.4, z, i % 2 ? 0xf2f2ee : 0x1c1c1e, 8);
    const globe = new T.Mesh(new T.SphereGeometry(0.17, 12, 8), new T.MeshBasicMaterial({ color: 0xffa21f })); globe.position.set(x, y + 2.55, z); scene.add(globe); W.blink.push(globe);
    staticCyl(x, y + 1.25, z, 0.07, 1.25, { kind: 'pole', name: 'BELISHA BEACON' });
    W.posts.push({ x, z });
  }
  const S = (s, side, tex, w, h, postH, opts = {}) => { const R = roadAt(s, {}), d = side * (R.w + (opts.off || 0.5)), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d); const yaw = yawTo(-R.fx, -R.fz) + (opts.turn || 0); return signPost(scene, x, y, z, yaw + Math.PI, tex, w, h, postH, opts); };
  const L30 = limitSign(30);
  S(10, -1, L30, 0.75, 0.75, 2.2, { name: '30 SIGN' }); S(10, 1, L30, 0.75, 0.75, 2.2, { name: '30 SIGN' }); S(498, -1, L30, 0.75, 0.75, 2.2, { name: '30 SIGN' });
  S(52, -1, warnSign('humps'), 0.8, 0.72, 2.0, { name: 'HUMPS SIGN' }); S(146, -1, warnSign('children'), 0.85, 0.77, 2.0, { name: 'SCHOOL SIGN' });
  S(202, -1, warnSign('works'), 0.85, 0.77, 1.6, { name: 'ROADWORKS SIGN' });
  // drain gullies at the kerb edge, every so often, both sides
  for (const s of DRAINS) for (const side of [-1, 1]) { const R = roadAt(s, {}), d = side * (R.w - 0.32); roadQuad(sb(chunkOf(s), 'mark'), s - 0.22, s + 0.22, d - 0.2, d + 0.2, 0x26272a); }
  // telegraph poles down the right-hand pavement, at its back edge, as a terraced street has
  for (let s = 40; s < 760; s += 46) { if (Math.abs(s - RA_S) < 50 || Math.abs(s - ZEBRA_S) < 10) continue; const R = roadAt(s, {}), d = R.w + PAVE - 0.3, p = P(s, d), L = sb(chunkOf(s), 'lam'), F = frame(p.x, p.y, p.z, yawTo(-R.rx, -R.rz));
    cy(L, F, 0.14, 7.5, 0, 3.75, 0, 0x5a4634, 8); for (const yy of [6.6, 7.1]) { bx(L, F, 1.1, 0.07, 0.07, 0, yy, 0, 0x4a3a2c); for (const xx of [-0.45, -0.15, 0.15, 0.45]) cy(L, F, 0.035, 0.1, xx, yy + 0.08, 0, 0xf2f2ee, 6); }
    staticCyl(p.x, p.y + 3.75, p.z, 0.15, 3.75, { kind: 'pole', name: 'TELEGRAPH POLE' }); }
  // the junction at the bottom: give way lines across the mouth of the hill road, the triangle before them
  { const sj = S_END - 1.6, R = roadAt(sj, {}), MB = sb(chunkOf(sj), 'mark');
    for (const ss of [sj, sj - 0.45]) for (let d = -(R.w - 0.25); d < -0.3; d += 0.9) roadQuad(MB, ss - 0.1, ss + 0.1, d, Math.min(d + 0.6, -0.3), 0xf2f2ee);
    const tri = (s0, s1, dMid, w0, w1) => { const a = P(s0, dMid - w0 / 2), b = P(s0, dMid + w0 / 2), c = P(s1, dMid + w1 / 2), e = P(s1, dMid - w1 / 2); MB.quad([a.x, a.y + 0.012, a.z], [b.x, b.y + 0.012, b.z], [c.x, c.y + 0.012, c.z], [e.x, e.y + 0.012, e.z], 0xf2f2ee); };
    const dm = -(R.w / 2); for (let k = 0; k < 6; k++) tri(sj - 8 + k * 0.6, sj - 8 + (k + 1) * 0.6, dm, 1.5 * k / 6, 1.5 * (k + 1) / 6); // (the give way triangle: its wide end by the lines, its point back at whoever is coming, as the sign's is)
    const np = P(S_END - 3.0, -(R.w + 1.2)); signPost(scene, np.x, np.y, np.z, yawTo(-R.fx, -R.fz) + Math.PI, plainSign(['STATION ROAD'], { w: 256, h: 64, bg: '#f2f2ee', fg: '#111', border: '#111', size: 40 }), 1.3, 0.32, 0.55, { name: 'STREET NAMEPLATE', twin: true }); }
  const roundWarn = warnSign('roundabout'), yieldSign = giveWay();
  for (const direction of [1, -1]) {
    const turn = direction < 0 ? Math.PI : 0;
    S(RA_S - direction * 54, -direction, roundWarn, 0.85, 0.77, 2, { name: 'ROUNDABOUT SIGN', turn });
    S(RA_S - direction * (RA_ENTRY + 1.5), -direction, yieldSign, 0.9, 0.82, 1.6, { name: 'GIVE WAY SIGN', turn, off: 0.55 });
  }
  S(388, -1, plainSign(['GRUMBLETON', ['Please drive carefully', 22], ['Twinned with nowhere in particular', 18]], { w: 256, h: 150, bg: '#ffffff', fg: '#111111', border: '#111111' }), 2.0, 1.15, 0.8, { name: 'TOWN SIGN', twin: true, off: 3 });
  S(537, -1, cameraSign(), 0.75, 0.75, 2.0, { name: 'CAMERA SIGN' });
  S(700, -1, warnSign('ducks'), 0.85, 0.77, 1.9, { name: 'DUCKS SIGN' });
  S(120, -1, plainSign(['NEIGHBOURHOOD', 'WATCH', ['You are being watched', 20]], { w: 192, h: 160, bg: '#f2f2ee', fg: '#1d3d8f', border: '#1d3d8f' }), 0.6, 0.5, 2.2, { name: 'NEIGHBOURHOOD WATCH SIGN' });
  // speed camera
  { const s = 560, R = roadAt(s, {}), d = -(R.w + 0.6), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d), L = sb(chunkOf(s), 'lam'), F = frame(x, y, z, yawTo(-R.fx, -R.fz));
    cy(L, F, 0.08, 3.0, 0, 1.5, 0, 0x8c9096); bx(L, F, 0.55, 0.65, 0.75, 0, 3.2, 0, 0xf2c81f); bx(L, F, 0.4, 0.3, 0.05, 0, 3.3, 0.4, 0x1c1c1e);
    for (let i = 0; i < 4; i++) bx(L, F, 0.56, 0.06, 0.76, 0, 2.95 + i * 0.17, 0, i % 2 ? 0x1c1c1e : 0xf2c81f);
    staticCyl(x, y + 1.5, z, 0.1, 1.5, { kind: 'pole', name: 'SPEED CAMERA' }); W.speedCam = { s, x, y: y + 3.3, z };
    const MB = sb(chunkOf(s), 'mark'); for (let k = 0; k < 6; k++) { const ss = s + 2 + k * 1.6; roadQuad(MB, ss - 0.06, ss + 0.06, -(R.w - 0.3), -0.35, 0xf2f2ee); }
  }
}

// ---------------- parked cars ----------------
function placeParkedCar(scene, car, x, z, yaw, surface, name = 'PARKED CAR') {
  const { wheelX, wheelZ } = car, cos = Math.cos(yaw), sin = Math.sin(yaw);
  const height = (dx, dz) => surface(x + cos * dx + sin * dz, z - sin * dx + cos * dz);
  const frontLeft = height(-wheelX, -wheelZ), frontRight = height(wheelX, -wheelZ);
  const backLeft = height(-wheelX, wheelZ), backRight = height(wheelX, wheelZ);
  const y = (frontLeft + frontRight + backLeft + backRight) / 4;
  const pitch = Math.atan2(frontLeft + frontRight - backLeft - backRight, 4 * wheelZ);
  const roll = Math.atan2(frontRight + backRight - frontLeft - backLeft, 4 * wheelX);
  car.group.position.set(x, y, z);
  car.group.rotation.set(pitch, yaw, roll, 'YXZ');
  car.group.updateMatrix();
  scene.add(car.group);
  const index = W.cars.length, info = { kind: 'car', name, car: index };
  W.cars.push({ car, x, y, z, yaw, alarm: 0 });
  // Each visible body panel supplies the shape of its own convex collider.
  for (const shell of car.shell) {
    const vertices = shell.attributes.position, points = new Float32Array(vertices.count * 3);
    for (let i = 0; i < vertices.count; i++) {
      _v.fromBufferAttribute(vertices, i).applyMatrix4(car.group.matrix).toArray(points, 3 * i);
    }
    staticHull(points, info, { rest: 0.04 });
  }
}
function parkedCars(scene) {
  // Both kerbs, as in any street of terraces, each car facing the way its side's traffic goes (down the hill on the
  // left, up it on the right). None where the yellow lines say not (the ends of the road, the crossing, the
  // roundabout), at the roadworks or the bus stop, in any jump's run-up or landing, or across the road from another
  // one, so there is always a way down the middle. On the left, nothing for 80 m after the car transporter, which
  // launches you down that side; on the right, nothing from it down past the glaziers, whose pane is in that lane
  // (anyone who goes through it keeps going down that side). One is old: a Bedford Rascal dropping off at the corner
  // shop. (GONE: spaces with nobody in them now. They still take their share of the random numbers, so every other car
  // stays the make and colour it was.)
  const kinds = ['hatch', 'hatch', 'estate', 'hatch', 'van'], OLD = { 489: ['rascal', 0xe9e7df] }, GONE = new Set([101, 124, 533, 718, -52, -108, -540]);
  const park = (r, side, list) => {
    for (const s of list) {
      const pickd = s === 467 && side < 0 ? 'hatch' : pick(r, kinds), seed = Math.floor(r() * 1e6), old = OLD[s];
      if (GONE.has(side < 0 ? s : -s)) continue;
      const kind = old ? old[0] : pickd, colour = old ? old[1] : s === 467 && side < 0 ? 0xf2c81f : kind === 'van' ? 0xf2f2ee : null;
      const car = makeCar(kind, colour, seed), road = roadAt(s, {}), centre = P(s, side * (road.w - car.W / 2 - 0.23));
      placeParkedCar(scene, car, centre.x, centre.z, -road.th + (side > 0 ? Math.PI : 0), C.world.groundY, kind === 'van' || kind === 'rascal' ? 'WHITE VAN' : 'PARKED CAR');
    }
  };
  park(rng(23), -1, [47, 58, 87, 101, 113, 124, 212, 306, 467, 489, 504, 533, 546, 575, 704, 718, 731]);
  park(rng(31), 1, [52, 94, 108, 118, 497, 525, 540, 555, 590]);
}

// ---------------- roadworks ----------------
// The sand: where it is, how big, and how high it stands `f` metres along from its middle and `u` across.
const SAND = { s: 268.4, d: 2.55, w: 2.1, len: 5.2, h: 0.95, crest: 0.72 };
function sandH(u, f) {
  const v = clamp((f + SAND.len / 2) / SAND.len, 0, 1), across = Math.pow(Math.max(0, 1 - (2 * u / SAND.w) ** 2), 0.75);
  const along = v < SAND.crest ? (1 - Math.cos(Math.PI * v / SAND.crest)) / 2 : (1 + Math.cos(Math.PI * (v - SAND.crest) / (1 - SAND.crest))) / 2;
  return SAND.h * along * across;
}
function roadworks(scene) {
  // barriered-off right lane with a hole and a sand pile, well up the hill from the plank
  // Taper from the right kerb to the inside edge of the work area.
  const cones = [[239, 2.95], [241.5, 1.8], [244, 0.75]];
  for (let s = 246.6; s < 271; s += 2.6) cones.push([s, 0.75]);
  cones.push([273, 1.6], [276, 2.8]);
  for (const [s, d] of cones) {
    const p = P(s, d, 0.36);
    W.dyn.push({ type: 'cone', x: p.x, y: p.y, z: p.z, yaw: 0 });
  }
  for (const [s, d] of [[244, 2.3], [247, 3]]) { // (none at the bottom end: that is where anyone who rides up the sand comes down)
    const p = P(s, d, 0.51);
    W.dyn.push({ type: 'barrier', x: p.x, y: p.y, z: p.z, yaw: -p.th });
  }
  const patch = sb(chunkOf(255), 'lam');
  const at = (station, offset) => { const { x, y, z } = P(station, offset, 0.018); return [x, y, z]; };
  for (let s = 246; s < 264; s++) for (let d = 1.1; d < 3.05; d += 0.5) {
    patch.quad(at(s, d), at(s, d + 0.5), at(s + 1, d + 0.5), at(s + 1, d), 0x3a322c);
  }
  // The sand: a long mound with its easy side up the hill, so that anyone who has got in among the works can ride up
  // it and off the end. (The mesh and the collider are the same shape.)
  { const c = P(SAND.s, SAND.d), g = new T.PlaneGeometry(SAND.w, SAND.len, 6, 12); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, lift = [];
    for (let i = 0; i < pos.count; i++) lift.push(sandH(pos.getX(i), -pos.getZ(i)));
    g.rotateY(-c.th); g.translate(c.x, 0, c.z);
    for (let i = 0; i < pos.count; i++) pos.setY(i, W.groundY(pos.getX(i), pos.getZ(i)) + lift[i] - 0.012);
    g.computeVertexNormals();
    // (every material here is tinted by its mesh's own colours, so it needs some: a sandy tint over the earth texture)
    const tint = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) tint.set([1.4, 1.28, 0.98], i * 3);
    g.setAttribute('color', new T.BufferAttribute(tint, 3));
    const m = new T.Mesh(g, mats().dirt); m.receiveShadow = true; m.castShadow = true; scene.add(m);
    staticMeshCol(g, { kind: 'ground', name: 'SAND PILE' }, { friction: 0.8, rest: 0 }); }
  // Portable lights at each end, on the nearside kerb facing their own traffic, letting one way through at a time;
  // by each, the sign that goes with them.
  const heads = [], waitHere = plainSign(['WHEN RED', 'LIGHT SHOWS', 'WAIT HERE'], { w: 160, h: 150, bg: '#ffffff', fg: '#111', border: '#111' });
  for (const [s, side] of [[220, -1], [292, 1]]) {
    const R = roadAt(s, {}), p = P(s, side * (R.w + 0.75));
    heads.push(trafficSignal(scene, chunkOf(s), p.x, p.y, p.z, -R.th + (side > 0 ? Math.PI : 0), true));
    const s2 = s - side * 1.2, R2 = roadAt(s2, {}), q = P(s2, side * (R2.w + 0.45));
    signPost(scene, q.x, q.y, q.z, yawTo(-R2.fx, -R2.fz) + (side > 0 ? 0 : Math.PI), waitHere, 0.6, 0.56, 1.1, { name: 'WAIT HERE SIGN' });
  }
  shuttle(heads[0], heads[1], 10, 0);
}

// the paving at a dropped kerb where there is no crossing: buff, with rows of round studs to feel underfoot
let BLISTER = null;
function blisters() {
  if (BLISTER) return BLISTER;
  BLISTER = ctex(32, 32, g => { g.fillStyle = '#cbb688'; g.fillRect(0, 0, 32, 32); for (const x of [4, 12, 20, 28]) for (const y of [4, 12, 20, 28]) { g.fillStyle = '#a8946a'; g.beginPath(); g.arc(x + 0.8, y + 0.8, 2.6, 0, 7); g.fill(); g.fillStyle = '#dccaa0'; g.beginPath(); g.arc(x, y, 2.3, 0, 7); g.fill(); } });
  BLISTER.repeat.set(3, 3); return BLISTER;
}

// ---------------- traffic lights ----------------
// A signal head of three lamps on a pole, the lamps facing local +z (towards the traffic it holds). The permanent kind
// stands on a grey pole with its head on brackets in front, on a black backing board edged in white, as signals in
// Britain have now; the portable kind roadworks use is black, on a yellow foot. The dark lenses are part of the street;
// the light in each is drawn on its own, and only while it is lit.
const LENS = [0x3c1814, 0x3c3012, 0x12341f];
let LITM = null;
function trafficSignal(scene, chunk, x, y, z, yaw, portable = false) {
  LITM ??= [0xff3a22, 0xffb01c, 0x35f0a0].map(c => new T.MeshBasicMaterial({ color: c }));
  const L = sb(chunk, 'lam'), F = frame(x, y, z, yaw), lamps = [];
  const hy = portable ? 2.6 : 2.75, step = portable ? 0.24 : 0.27, front = portable ? 0.126 : 0.112, r = portable ? 0.092 : 0.1, dark = portable ? 0x2a2a2a : 0x1c1d1f;
  if (portable) {
    cy(L, F, 0.05, 2.4, 0, 1.2, 0, dark); bx(L, F, 0.3, 0.8, 0.25, 0, hy, 0, dark);
    bx(L, F, 0.5, 0.15, 0.5, 0, 0.075, 0, 0xf2c81f); colBox(F, yaw, 0.5, 0.15, 0.5, 0, 0.075, 0, { kind: 'wall', name: 'SIGNAL BASE' });
  } else {
    cy(L, F, 0.065, 3.4, 0, 1.7, -0.22, 0x8d9298);
    for (const yy of [hy - 0.3, hy + 0.3]) bx(L, F, 0.08, 0.06, 0.12, 0, yy, -0.17, 0x8d9298);
    bx(L, F, 0.3, 0.86, 0.22, 0, hy, 0, dark);
    bx(L, F, 0.64, 1.2, 0.02, 0, hy, -0.122, 0xf2f2ee); bx(L, F, 0.56, 1.12, 0.026, 0, hy, -0.12, 0x141416);
  }
  for (let i = 0; i < 3; i++) {
    const ly = hy + step - i * step;
    cy(L, F, r, 0.02, 0, ly, front, LENS[i], 12, Math.PI / 2);
    bx(L, F, 2 * r + 0.05, 0.018, 0.14, 0, ly + r + 0.02, front + 0.07, dark); // (its hood)
    const m = new T.Mesh(GEO.cyl12, LITM[i]); FM(F, 0, ly, front + 0.012, Math.PI / 2, 0, 0, r, 0.012, r).decompose(m.position, m.quaternion, m.scale);
    m.visible = false; m.name = 'SIGNAL LAMP'; m.userData.animated = true; scene.add(m); lamps.push(m); // (animated: the frame loop's own culling leaves it alone)
  }
  const c = wp(F, 0, 0, portable ? 0 : -0.22); staticCyl(c.x, y + 1.5, c.z, 0.07, 1.5, { kind: 'pole', name: 'TRAFFIC LIGHTS' });
  return { lamps, x, z, on: -1 };
}
// Shuttle working: a head at each end of a stretch only wide enough for one way at a time, letting each through in
// turn, with all red between for long enough that the last one through is off it before the other way starts. Each
// goes green, amber, red, then red and amber together, and green again, as British lights do. (bits: 1 red, 2 amber,
// 4 green)
function shuttle(a, b, green, offset) {
  const AMBER = 3, CLEAR = 5, BOTH = 2, half = green + AMBER + CLEAR + BOTH, cycle = 2 * half;
  const lit = t => { t = ((t % cycle) + cycle) % cycle; return t < green ? 4 : t < green + AMBER ? 2 : t < cycle - BOTH ? 1 : 3; };
  W.signals.push({ step(t, cam) {
    for (const [h, k] of [[a, 0], [b, half]]) {
      const on = (cam.x - h.x) ** 2 + (cam.z - h.z) ** 2 < 260 ** 2 ? lit(t + offset + k) : 0; // (from far off, not drawn)
      if (on !== h.on) { h.on = on; h.lamps.forEach((m, i) => { m.visible = !!(on & (1 << i)); }); }
    }
  } });
}

// ---------------- the pillar box ----------------
// The ordinary round kind, the 1879 pattern that is on every other corner: 1.63 m to the top of the cap and 0.39 m
// through, on a black foot, with an overhanging cap and the slot under it, and a door with the cipher, POST OFFICE
// and a white plate of collection times. (yaw: the way its door faces, measured from north, which here is up the hill.)
const PB_RED = 0xcf1f25, PB_BLACK = 0x17181a;
// the sign supermarkets put at the edge of the car park, by the painted line
const wheelLockSign = () => plainSign(['TROLLEY WHEELS', 'LOCK BEYOND', 'THE YELLOW LINE', ['(currently broken)', 17]], { w: 200, h: 150, bg: '#ffd21f', fg: '#111', border: '#111' });
function pillarBox(scene, x, y, z, yaw, key) {
  const F = frame(x, y, z, yaw + Math.PI), L = sb(key, 'lam'), r = 0.195;
  cy(L, F, 0.215, 0.3, 0, 0.15, 0, PB_BLACK, 12); cy(L, F, 0.205, 0.03, 0, 0.315, 0, PB_BLACK, 12);                   // the foot
  cy(L, F, r, 1.07, 0, 0.865, 0, PB_RED, 12); cy(L, F, 0.2, 0.1, 0, 1.45, 0, PB_RED, 12);                             // the body, and the collar the slot is cut in
  bx(L, F, 0.23, 0.028, 0.03, 0, 1.455, -0.195, PB_BLACK); bx(L, F, 0.27, 0.02, 0.07, 0, 1.485, -0.185, PB_RED);       // the slot, and its hood
  cy(L, F, 0.252, 0.06, 0, 1.53, 0, PB_RED, 12); cy(L, F, 0.235, 0.02, 0, 1.495, 0, PB_RED, 12);                     // the cap, and the bead under it
  L.add(GEO.sph, FM(F, 0, 1.555, 0, 0, 0, 0, 0.245, 0.075, 0.245), PB_RED);
  const door = signTex(64, 224, (g, w, h) => {
    const hi = '#f0666c', lo = '#8f1016', SERIF = 'Georgia,"Times New Roman",serif', SANS = '"Barlow Condensed","Arial Narrow",Arial,sans-serif';
    g.fillStyle = '#cf1f25'; g.fillRect(0, 0, w, h); g.strokeStyle = lo; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6);
    for (const [dx, dy, col] of [[1, 1, lo], [0, 0, hi]]) { crownMark(g, w / 2 + dx, 46 + dy, 1.05, col); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'E II R', w / 2 + dx, 68 + dy, w - 14, 20, SERIF, '700'); }
    g.fillStyle = hi; textFit(g, 'POST OFFICE', w / 2, 92, w - 12, 9, SANS, '700');
    const py = h - 96; g.fillStyle = '#f4f1e6'; g.fillRect(12, py, w - 24, 50); g.fillStyle = '#17181a';
    textFit(g, 'COLLECTIONS', w / 2, py + 8, w - 30, 8, SANS, '700');
    for (let i = 0; i < 4; i++) g.fillRect(17, py + 16 + i * 7, w - 34 - (i % 2) * 8, 2);
    g.fillRect(17, py + 44, 14, 2);
    g.fillStyle = '#f4f1e6'; g.fillRect(w / 2 - 9, py + 56, 18, 15); g.fillStyle = '#17181a'; textFit(g, 'MON', w / 2, py + 64, 15, 9, SANS, '700');
    g.fillStyle = '#17181a'; g.beginPath(); g.arc(9, h / 2 + 8, 3, 0, 7); g.fill(); // (the keyhole)
  });
  const m = new T.Mesh(new T.PlaneGeometry(0.2, 0.86), new T.MeshLambertMaterial({ map: door })); m.applyMatrix4(FM(F, 0, 0.87, -(r + 0.006), 0, Math.PI, 0)); scene.add(m);
  staticCyl(x, y + 0.82, z, 0.22, 0.82, { kind: 'pole', name: 'POST BOX' });
}

// ---------------- the phone box ----------------
// A K6, Giles Gilbert Scott's: red, 0.91 m square and 2.5 m high, a domed roof, eight rows of three panes to each side,
// and TELEPHONE under a crown at the top of each. The phone has gone and the village has filled it with books.
// (yaw: the way its door faces, from north)
function libraryBox(scene, x, y, z, yaw, key) {
  const F = frame(x, y, z, yaw + Math.PI), L = sb(key, 'lam'), RED = 0xc8202a, DARK = 0x9e1820, WOOD = 0x8a6a46;
  const rot = (f, x0, z0) => { const a = f * Math.PI / 2, c = Math.cos(a), s2 = Math.sin(a); return [x0 * c + z0 * s2, -x0 * s2 + z0 * c]; };
  const fb = (f, w, h, d, x0, y0, z0, col) => { const [rx, rz] = rot(f, x0, z0); bx(L, F, w, h, d, rx, y0, rz, col, 0, f * Math.PI / 2, 0); };
  bx(L, F, 1.04, 0.08, 1.04, 0, 0.04, 0, 0x9a9890);                                                                    // the step it stands on
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(L, F, 0.1, 2.18, 0.1, sx * 0.41, 1.17, sz * 0.41, RED);       // the corner posts
  bx(L, F, 0.78, 0.02, 0.78, 0, 0.09, 0, 0x6a5a4a);                                                                   // its floor
  for (let f = 0; f < 4; f++) {
    fb(f, 0.74, 0.3, 0.05, 0, 0.23, -0.43, RED);                                                                     // the panel under the windows
    fb(f, 0.74, 0.05, 0.06, 0, 0.405, -0.43, RED); fb(f, 0.74, 0.07, 0.06, 0, 1.995, -0.43, RED);                       // the bottom and top of the window frame
    for (const mx of [-0.125, 0.125]) fb(f, 0.028, 1.56, 0.045, mx, 1.2, -0.43, RED);                                    // the two bars down it
    for (let k = 1; k < 8; k++) fb(f, 0.74, 0.022, 0.04, 0, 0.43 + k * 1.54 / 8, -0.43, RED);                          // and seven across
    fb(f, 0.84, 0.28, 0.07, 0, 2.17, -0.42, RED);                                                                     // the band TELEPHONE is in
    const [rx, rz] = rot(f, 0, -0.42); L.add(GEO.sph, FM(F, rx, 2.31, rz, 0, f * Math.PI / 2, 0, 0.42, 0.14, 0.028), RED); // the arch over it (kept behind the crown)
  }
  bx(L, F, 0.92, 0.07, 0.92, 0, 2.33, 0, RED); L.add(GEO.sph, FM(F, 0, 2.37, 0, 0, 0, 0, 0.46, 0.16, 0.46), RED);    // the roof, a shallow dome
  bx(L, F, 0.025, 0.26, 0.03, 0.3, 1.12, -0.465, 0xc9a23a);                                                          // the brass handle of the door
  // inside: shelves round the three walls that are not the door, and books on them, of every colour
  const r = rng(455), COV = [0x8c1d24, 0x1d3d6b, 0x2f5a35, 0xe8dfc8, 0x1c1c1e, 0xc8a03a, 0x5a2a5a, 0xd86a2a, 0x3a7a8a, 0xb8b0a0, 0x7a4a2a];
  for (const y0 of [0.48, 0.84, 1.2, 1.56, 1.92]) {
    bx(L, F, 0.74, 0.02, 0.17, 0, y0, 0.29, WOOD); for (const sx of [-1, 1]) bx(L, F, 0.17, 0.02, 0.56, sx * 0.29, y0, 0.02, WOOD);
    for (const [ax, x0, x1] of [['x', -0.35, 0.35], ['z-', -0.26, 0.36], ['z+', -0.26, 0.36]]) {
      let t = x0;
      while (t < x1 - 0.03) {
        const w = 0.022 + r() * 0.03, h = 0.15 + r() * 0.15, d = 0.11 + r() * 0.04, lean = r() < 0.12 ? (r() - 0.5) * 0.4 : 0, col = pick(r, COV);
        if (r() < 0.06) { t += 0.04; continue; } // (a gap where one has been borrowed)
        if (ax === 'x') bx(L, F, w, h, d, t + w / 2, y0 + 0.01 + h / 2, 0.3, col, 0, 0, lean);
        else bx(L, F, d, h, w, (ax === 'z-' ? -1 : 1) * 0.3, y0 + 0.01 + h / 2, t + w / 2, col, lean, 0, 0);
        t += w + 0.003;
      }
    }
  }
  // TELEPHONE, white on each side under a crown
  const tex = signTex(256, 128, (g, w, h) => {
    g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, 64); crownMark(g, w / 2 + 1, 44, 2.0, '#9e1820'); crownMark(g, w / 2, 42, 2.0, '#e0464c');
    g.fillStyle = '#f6f3e8'; g.fillRect(14, 70, w - 28, 50); g.fillStyle = '#16161a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    textFit(g, 'TELEPHONE', w / 2, 96, w - 44, 34, '"Barlow Condensed","Arial Narrow",Arial,sans-serif', '700');
  });
  const P4 = [], U4 = [], I4 = [];
  for (let f = 0; f < 4; f++) { const b = P4.length / 3;
    for (const [px, py] of [[-0.3, 2.06], [0.3, 2.06], [0.3, 2.36], [-0.3, 2.36]]) { const [rx, rz] = rot(f, px, -0.461); const v = wp(F, rx, py, rz); P4.push(v.x, v.y, v.z); }
    U4.push(1, 0, 0, 0, 0, 1, 1, 1); I4.push(b, b + 2, b + 1, b, b + 3, b + 2); } // (seen from outside, -x is on the right)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P4, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U4, 2)); g.setIndex(I4); g.computeVertexNormals();
  scene.add(new T.Mesh(g, new T.MeshLambertMaterial({ map: tex })));
  staticBox(x, y + 1.25, z, 0.5, 1.25, 0.5, yaw, { kind: 'wall', name: 'PHONE BOX' });
}

// ---------------- a long clipped hedge ----------------
// One continuous hedge along the road from s0 to s1, `off` metres beyond the edge of it on one side: square-sided
// with rounded shoulders, a touch uneven along its top, and the hedge texture running along it. (seed: its unevenness)
function hedgeRun(side, s0, s1, off, wid, ht, seed) {
  const pts = [], step = 1.5;
  for (let s = s0; s <= s1 + 1e-6; s += step) { const R = roadAt(s, {}), p = P(s, side * (R.w + off)); pts.push({ s, x: p.x, y: p.y - 0.05, z: p.z }); }
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, P0 = pts[i];
    P0.nx = tz / l; P0.nz = -tx / l; if (i) run += Math.hypot(P0.x - pts[i - 1].x, P0.z - pts[i - 1].z); P0.u = run;
    P0.h = ht * (1 + 0.035 * Math.sin(P0.u * 0.9 + seed) + 0.025 * Math.sin(P0.u * 2.3 + seed * 2)); P0.w = wid * (1 + 0.04 * Math.sin(P0.u * 1.3 + seed * 3));
  }
  // the cross-section, from the ground on one side over the top to the ground on the other: [across, up] in units of half-width and height
  const prof = [[-1, 0], [-1, 0.78], [-0.82, 0.95], [-0.45, 1], [0.45, 1], [0.82, 0.95], [1, 0.78], [1, 0]];
  const at = (P0, k) => { const [a, b] = prof[k], w = P0.w / 2; return [P0.x + P0.nx * a * w, P0.y + b * P0.h, P0.z + P0.nz * a * w]; };
  const vAt = k => { let v = 0; for (let j = 1; j <= k; j++) v += Math.hypot((prof[j][0] - prof[j - 1][0]) * wid / 2, (prof[j][1] - prof[j - 1][1]) * ht); return v; };
  const V = prof.map((_, k) => vAt(k) / 1.2);
  for (let i = 0; i + 1 < pts.length; i++) {
    const A = pts[i], Bp = pts[i + 1], B = sb(chunkOf((A.s + Bp.s) / 2), 'hedge'), u0 = A.u / 1.2, u1 = Bp.u / 1.2;
    for (let k = 0; k + 1 < prof.length; k++) {
      const a = at(A, k), b = at(Bp, k), c = at(Bp, k + 1), d = at(A, k + 1);
      // (wound so that it faces out; which way round that is depends on which side of the road it is)
      if (side > 0) B.quad(a, b, c, d, 0xffffff, [u0, V[k], u1, V[k + 1]]); else B.quad(b, a, d, c, 0xffffff, [u1, V[k], u0, V[k + 1]]);
    }
  }
  // its two ends
  for (const [P0, dir] of [[pts[0], -1], [pts[pts.length - 1], 1]]) {
    const B = sb(chunkOf(P0.s), 'hedge'), ring = prof.map((_, k) => at(P0, k)), mid = [P0.x, P0.y + P0.h * 0.5, P0.z];
    for (let k = 0; k + 1 < ring.length; k++) { const p0 = ring[k], p1 = ring[k + 1]; if ((dir > 0) === (side > 0)) B.quad(p0, p1, mid, mid, 0xffffff, [0, 0, 1, 1]); else B.quad(p1, p0, mid, mid, 0xffffff, [0, 0, 1, 1]); }
  }
}

// ---------------- the skip ----------------
// A builder's skip in the right-hand lane, full to the brim, with scaffold boards laid up its near end the way a
// barrow is run up into one. Up the boards and either clean over the top of it, or (slower) across the rubble and
// off the far end. The sizes are a six-yard skip's: 3.66 m long at the top, 2.6 m at the bottom, 1.22 m deep.
export const SKIP = { s: 336.1, d: 1.7, len: 3.66, base: 2.6, w: 1.7, wb: 1.5, h: 1.22 };  // s: where its near rim is
const BOARDS = { run: 3.7, n: 3, w: 0.225, gap: 0.014, mid: 0.24, t: 0.038, top: 0.06, over: 0.12 }; // two runs of three boards, `mid` apart, as a barrow is run up; top: how far over the rim they finish; over: how far in
function plankAndSkip(scene) {
  const S = SKIP, B = BOARDS, H = S.h, sc = S.s + S.len / 2, c = P(sc, S.d), grade = (prof(sc + 1, S.d) - prof(sc - 1, S.d)) / 2;
  // everything is drawn in a frame sat on the road: x across it (right), y up off it, z along it (+ back up the hill)
  const F = frame(c.x, c.y, c.z, -c.th, Math.atan(grade)), q = (x, y, z) => tp(F, x, y, z);
  const L = sb(chunkOf(sc), 'lam'), yellow = 0xf2c81f, rim = 0xd9ae17, inside = 0x9c8a4a;
  const zN = S.len / 2, zF = -S.len / 2, a = (S.len - S.base) / 2, hb = 0.1, W2 = S.w / 2, B2 = S.wb / 2;
  const sideX = y => B2 + (W2 - B2) * (y - hb) / (H - hb), endZ = y => zN - a + a * (y - hb) / (H - hb); // (how far out the sloping faces are at a height)
  // a four-sided face, turned to face the way it is meant to
  const face = (pts, col, want, uv) => {
    const [p0, p1, , p3] = pts, u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], v = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) pts = [pts[0], pts[3], pts[2], pts[1]];
    L.quad(...pts.map(p => q(...p)), col, uv);
  };
  // the body, outside
  const TNL = [-W2, H, zN], TNR = [W2, H, zN], TFL = [-W2, H, zF], TFR = [W2, H, zF];
  const BNL = [-B2, hb, zN - a], BNR = [B2, hb, zN - a], BFL = [-B2, hb, zF + a], BFR = [B2, hb, zF + a];
  face([BNR, BFR, TFR, TNR], yellow, [1, 0, 0]); face([BNL, BFL, TFL, TNL], yellow, [-1, 0, 0]);
  face([BNL, BNR, TNR, TNL], yellow, [0, -0.3, 1]); face([BFL, BFR, TFR, TFL], yellow, [0, -0.3, -1]);
  // the inside, above the rubble, and the rolled lip round the top
  const di = 0.04, yi = H - 0.32;
  const IN = (x, y, z) => [x - Math.sign(x) * di, y, z - Math.sign(z) * di];
  face([IN(...TNR), IN(...TFR), IN(sideX(yi), yi, endZ(yi) * -1 + 0), IN(sideX(yi), yi, endZ(yi))], inside, [-1, 0, 0]);
  face([IN(...TNL), IN(...TFL), IN(-sideX(yi), yi, -endZ(yi)), IN(-sideX(yi), yi, endZ(yi))], inside, [1, 0, 0]);
  face([IN(...TFL), IN(...TFR), IN(sideX(yi), yi, -endZ(yi)), IN(-sideX(yi), yi, -endZ(yi))], inside, [0, 0, 1]);
  for (const [p0, p1, want] of [[TNL, TNR, [0, 0, 1]], [TFL, TFR, [0, 0, -1]], [TNR, TFR, [1, 0, 0]], [TNL, TFL, [-1, 0, 0]]]) {
    const o = [want[0] * 0.03, 0, want[2] * 0.03];
    face([[p0[0] + o[0], H + 0.04, p0[2] + o[2]], [p1[0] + o[0], H + 0.04, p1[2] + o[2]], [p1[0] + o[0], H - 0.07, p1[2] + o[2]], [p0[0] + o[0], H - 0.07, p0[2] + o[2]]], rim, want);
    face([[p0[0] + o[0], H + 0.04, p0[2] + o[2]], [p1[0] + o[0], H + 0.04, p1[2] + o[2]], [p1[0] - o[0] * 2, H + 0.04, p1[2] - o[2] * 2], [p0[0] - o[0] * 2, H + 0.04, p0[2] - o[2] * 2]], rim, [0, 1, 0]);
  }
  // ribs down the sides, and the lugs it is lifted by, a pair at each end
  for (const sx of [-1, 1]) {
    for (const z of [-1.05, -0.35, 0.35, 1.05]) {
      const x0 = sx * (B2 + 0.035), x1 = sx * (W2 + 0.035);
      face([[x0, hb, z - 0.05], [x0, hb, z + 0.05], [x1, H - 0.08, z + 0.05], [x1, H - 0.08, z - 0.05]], rim, [sx, 0, 0]);
      for (const e of [-0.05, 0.05]) face([[x0 - sx * 0.035, hb, z + e], [x0, hb, z + e], [x1, H - 0.08, z + e], [x1 - sx * 0.035, H - 0.08, z + e]], rim, [0, 0, Math.sign(e)]);
    }
    for (const z of [zN - 0.32, zF + 0.32]) { const y = H - 0.26, x = sx * (sideX(y) + 0.07); cy(L, F, 0.05, 0.16, x, y, z, 0x6d6f72, 8, 0, 0, Math.PI / 2); cy(L, F, 0.085, 0.03, x + sx * 0.08, y, z, 0x6d6f72, 8, 0, 0, Math.PI / 2); }
  }
  for (const sx of [-1, 1]) for (const z of [zN - a - 0.15, zF + a + 0.15]) bx(L, F, 0.12, 0.1, 0.5, sx * (B2 - 0.25), hb / 2, z, 0x3a3a3c); // (the runners it sits on)
  // what is in it: heaped up a little above the rim, and rideable (rubble, mostly; somebody has put a loo in)
  const nx = 6, nz = 11, xs = [], heap = (x, z) => { const u = z / zN, w = x / W2; return H + 0.03 + 0.16 * Math.max(0, 1 - u * u) * Math.max(0, 1 - w * w) + 0.018 * Math.sin(x * 9.1 + z * 4.3) * Math.max(0, 1 - u * u); };
  const pos = [], idx = [];
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const x = -W2 + 0.03 + (S.w - 0.06) * i / nx, z = zF + 0.03 + (S.len - 0.06) * k / nz, p = q(x, heap(x, z), z); pos.push(...p); xs.push([x, z]);
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const v = k * (nx + 1) + i; idx.push(v, v + nx + 1, v + 1, v + 1, v + nx + 1, v + nx + 2); }
  const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); hg.setIndex(idx);
  { const r = rng(336); const cols = []; for (let v = 0; v < pos.length / 3; v++) { const k = pick(r, [0x8a7f72, 0x9b8c7a, 0x7d7368, 0xa0846a, 0x8f8f8a]); const cc = new T.Color(k); cols.push(cc.r, cc.g, cc.b); }
    hg.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); hg.setAttribute('uv', new T.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); hg.computeVertexNormals(); L.add(hg, null); }
  staticMeshCol(hg, { kind: 'ground', name: 'SKIP' }, { friction: 0.75, rest: 0 });
  { const r = rng(337);
    for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * (S.w - 0.5), z = (r() - 0.5) * (S.len - 0.8), y = heap(x, z); L.add(GEO.ico, FM(F, x, y + 0.02, z, r() * 3, r() * 3, 0, 0.12 + r() * 0.1, 0.08 + r() * 0.06, 0.12 + r() * 0.1), pick(r, [0x8a7a6a, 0xa4523a, 0x6a6a6a, 0x9b7148])); }
    bx(L, F, 0.9, 0.02, 0.5, -0.35, heap(-0.35, -0.6) + 0.06, -0.6, 0xe9e6dc, 0.25, 0.4, 0.1); // a broken bit of plasterboard
    bx(L, F, 0.08, 0.06, 1.3, 0.5, heap(0.5, 0.4) + 0.08, 0.4, 0x8a6a46, 0.2, 0.3, 0);         // a length of old timber
    // the loo, on its side, near the far end
    const lx = -0.3, lz = zF + 0.75, ly = heap(lx, lz) + 0.12;
    cy(L, F, 0.17, 0.3, lx, ly, lz, 0xf6f4ee, 12, Math.PI / 2 - 0.3, 0.6, 0); bx(L, F, 0.34, 0.32, 0.14, lx + 0.12, ly + 0.08, lz + 0.22, 0xf6f4ee, -0.3, 0.6, 0); }
  // the side of it says whose it is; the far end has the red and yellow stripes a skip on the road has to have
  { const tex = signTex(512, 256, (g, w, h) => {
      g.clearRect(0, 0, w, 128); g.fillStyle = '#16161a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      textFit(g, 'SKIP TO MY LOU', 256, 46, 470, 56, '"Bungee","Arial Black",Impact,sans-serif', '400'); textFit(g, 'SKIP HIRE · 01632 960 451', 256, 100, 430, 30, '"Barlow Condensed","Arial Narrow",Arial,sans-serif', '700');
      for (let k = -8; k < 16; k++) { g.fillStyle = k % 2 ? '#d7262b' : '#f6c81e'; g.beginPath(); g.moveTo(k * 48, 256); g.lineTo(k * 48 + 48, 256); g.lineTo(k * 48 + 176, 128); g.lineTo(k * 48 + 128, 128); g.fill(); } });
    const P4 = [], U4 = [], I4 = [], put = (pts, uv) => { const b = P4.length / 3; for (const p of pts) P4.push(...q(...p)); U4.push(...uv); I4.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const yb = 0.42, yt = 1.0, zl = 1.05;
    for (const sx of [-1, 1]) { const xb = sx * (sideX(yb) + 0.012), xt = sx * (sideX(yt) + 0.012), z0 = sx > 0 ? zl : -zl, z1 = -z0; put([[xb, yb, z0], [xb, yb, z1], [xt, yt, z1], [xt, yt, z0]], [0, 0.5, 1, 0.5, 1, 1, 0, 1]); }
    { const y0 = 0.3, y1 = 1.0, zb = -endZ(y0) - 0.012, zt = -endZ(y1) - 0.012, x0 = sideX(y0) * 0.72, x1 = sideX(y1) * 0.72; put([[x0, y0, zb], [-x0, y0, zb], [-x1, y1, zt], [x1, y1, zt]], [0, 0, 1, 0, 1, 0.5, 0, 0.5]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P4, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U4, 2)); g.setIndex(I4); g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.4 })); m.receiveShadow = true; scene.add(m); }
  // the skip itself, to run into: everything below the rubble
  const hull = []; for (const p of [BNL, BNR, BFL, BFR, [-W2, H - 0.08, zN], [W2, H - 0.08, zN], [-W2, H - 0.08, zF], [W2, H - 0.08, zF]]) hull.push(...q(...p));
  staticHull(hull, { kind: 'wall', name: 'SKIP' });
  for (const sx of [-W2 + 0.12, W2 - 0.12]) { cy(L, F, 0.025, 0.45, sx, H + 0.2, zN - 0.1, 0x3a3a3e, 6); bx(L, F, 0.14, 0.14, 0.14, sx, H + 0.5, zN - 0.1, 0xffb000); } // (the amber lamps on the corners facing traffic)
  // the boards: up from the road to just over the near rim. (They are drawn on top of one smooth slope, which is
  // what the wheels feel, so a trolley half on and half off them is not caught on the joins.)
  const zB = zN + B.run, yTop = H + B.top, zT = zN - B.over, runW = B.n * B.w + (B.n - 1) * B.gap, bw = 2 * runW + B.mid, sl = Math.hypot(yTop, zB - zT);
  const ny = (zB - zT) / sl, nzz = yTop / sl; // (the boards' top surface faces up and a little back down the hill)
  const r = rng(338);
  // (the wheels feel one smooth slope the whole width, gap and all: a trolley a little off the middle is not tipped into it)
  for (let i = 0; i < 2 * B.n; i++) {
    const sx = i < B.n ? -1 : 1, x = sx * (B.mid / 2 + B.w / 2 + (i % B.n) * (B.w + B.gap)), lo = (r() - 0.5) * 0.06, hi = (r() - 0.5) * 0.05, col = pick(r, [0xc4aa76, 0xb99f6a, 0xc9b27f, 0xb3976a]);
    const A = [x, 0 - lo * nzz, zB + lo * ny], Z = [x, yTop + hi * nzz, zT - hi * ny], down = [0, -ny * B.t, -nzz * B.t];
    const at = (p, dx, k) => [p[0] + dx, p[1] + down[1] * k, p[2] + down[2] * k], hw = B.w / 2;
    face([at(A, -hw, 0), at(A, hw, 0), at(Z, hw, 0), at(Z, -hw, 0)], col, [0, ny, nzz]);
    for (const sx of [-1, 1]) face([at(A, sx * hw, 0), at(Z, sx * hw, 0), at(Z, sx * hw, 1), at(A, sx * hw, 1)], col, [sx, 0, 0]);
    face([at(Z, -hw, 0), at(Z, hw, 0), at(Z, hw, 1), at(Z, -hw, 1)], col, [0, nzz, -ny]);
    // the steel bands round each end of a scaffold board
    for (const k of [0.04, 0.96]) { const e = [A[0], A[1] + (Z[1] - A[1]) * k, A[2] + (Z[2] - A[2]) * k], f = [A[0], A[1] + (Z[1] - A[1]) * (k + 0.012), A[2] + (Z[2] - A[2]) * (k + 0.012)];
      face([at(e, -hw - 0.004, -0.15), at(e, hw + 0.004, -0.15), at(f, hw + 0.004, -0.15), at(f, -hw - 0.004, -0.15)], 0x9aa0a6, [0, ny, nzz]); }
  }
  { const pts = [[-bw / 2, 0, zB], [bw / 2, 0, zB], [bw / 2, yTop, zT], [-bw / 2, yTop, zT], [-bw / 2, 0, zT], [bw / 2, 0, zT]].map(p => q(...p));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 1, 5, 2, 3, 2, 5, 3, 5, 4, 0, 4, 5, 0, 5, 1]);
    staticMeshCol(g, { kind: 'ground', name: 'SCAFFOLD BOARDS' }, { friction: 0.6, rest: 0.02 }); }
  // and a cone at each far corner, as there ought to be
  for (const sx of [-1, 1]) { const p = wp(F, sx * (W2 + 0.45), 0, zF - 0.35); W.dyn.push({ type: 'cone', x: p.x, y: p.y, z: p.z, yaw: 0 }); }
}

// ---------------- the hill ramp ----------------
// A plank kicker on the steepest part of the hill, where a trolley is going its fastest: the biggest jump on the road
// itself. It stands in the right-hand lane, so the left is clear for anyone who would sooner not.
// ---------------- kickers at the ends of the runs behind the houses ----------------
// Between the backs of the houses and the fence at the edge of everything there is a gap just wide enough for a
// trolley, and it runs the length of every terrace: a way down the hill that cannot be seen from the road. The two
// on the upper hill each come out at a plank kicker standing square in line with them (the right-hand one after its
// run has carried on behind the allotment sheds), and nothing says so. It throws a trolley out onto the green by the
// roundabout. The two lower runs just come out onto the verge above the junction.
export const BACK_D = 18.3; // the middle of a back run, out from the middle of the road
const KICKERS = [
  { side: -1, s: 375.6, w: 2.0, len: 5.2, h: 1.2, lip: 28 },
  { side: 1, s: 375.6, w: 2.0, len: 5.2, h: 1.2, lip: 28 },
];
function backKickers(scene) {
  for (const K of KICKERS) {
    const d = K.side * BACK_D, c = P(K.s, d), grade = (prof(K.s + 1, d) - prof(K.s - 1, d)) / 2;
    addRamp(scene, c, c.th, K.w, K.len, K.h, 'wood', 'KICKER', K.lip, grade, sb(chunkOf(K.s), 'wood'));
  }
}

// ---------------- roundabout ----------------
function roundabout(scene) {
  const c = P(RA_S, 0), R0 = 6.4, top = 1.7, base = c.y, KH = 0.07, inner = R0 - 0.35;
  // island: a low overrun kerb, then a smooth grassy mound that works as a kicker (mesh and collider share the shape)
  const domeH = r => KH + top * (1 - Math.min(1, r / inner) ** 2) ** 2;
  const followRoad = geometry => {
    geometry.translate(c.x, 0, c.z);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + W.groundY(pos.getX(i), pos.getZ(i)));
    geometry.computeVertexNormals();
    return geometry;
  };
  const white = g => { g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  { const ring = new T.CylinderGeometry(R0, R0, KH + 0.12, 40, 1, true); ring.translate(0, KH / 2 - 0.06, 0);
    scene.add(new T.Mesh(white(followRoad(ring)), mats().kerb));
    const cap = new T.RingGeometry(inner, R0, 40, 1); cap.rotateX(-Math.PI / 2); cap.translate(0, KH + 0.006, 0);
    scene.add(new T.Mesh(white(followRoad(cap)), mats().kerb)); }
  const prof2 = [new T.Vector2(R0, -0.1), new T.Vector2(R0, KH), new T.Vector2(inner, KH)];
  for (let k = 1; k <= 14; k++) { const r = inner * (1 - k / 14); prof2.push(new T.Vector2(r, domeH(r))); }
  const domeG = followRoad(new T.LatheGeometry(prof2, 40));
  const dcol = new Float32Array(domeG.attributes.position.count * 3).fill(1); domeG.setAttribute('color', new T.BufferAttribute(dcol, 3));
  const dome = new T.Mesh(domeG, mats().grass); dome.receiveShadow = true; scene.add(dome);
  staticMeshCol(domeG, { kind: 'ground', name: 'ROUNDABOUT' }, { friction: 0.7, rest: 0.05 });
  // flower bed and chevrons
  const L = sb('ra', 'lam'), r = rng(3);
  for (let k = 0; k < 40; k++) { const a = r() * TAU, rr = 1.2 + r() * 2.2, x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr, h = W.groundY(x, z) + domeH(rr) - 0.04; L.add(GEO.ico, M(x, h + 0.08, z, 0, 0, 0, 0.18, 0.14, 0.18), pick(r, [0xd2486a, 0xf2c94a, 0x8a5ad2, 0xf2f2f2, 0xe8602a])); }
  // chevrons stand either side of the straight-over line, so the mound works as a kicker
  const chev = chevron(), fx = Math.sin(c.th), fz = -Math.cos(c.th), rx = Math.cos(c.th), rz = Math.sin(c.th), rr2 = R0 - 1.1, ca = Math.cos(0.75), sa = Math.sin(0.75);
  for (const [side, back, yaw] of [[1, -1, Math.PI - c.th], [-1, 1, -c.th]]) {
    const x = c.x + (fx * back * ca + rx * side * sa) * rr2, z = c.z + (fz * back * ca + rz * side * sa) * rr2;
    signPost(scene, x, W.groundY(x, z) + domeH(rr2) - 0.05, z, yaw, chev, 1.6, 0.66, 0.45, { name: 'CHEVRON SIGN', twin: true });
  }
  // and the board saying who pays for the flowers, facing each way in, to the left of the straight-over line
  const sponsor = signTex(256, 112, (g, w, h) => {
    g.fillStyle = '#2a6a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(5, 5, w - 10, h - 10);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a6a3a'; textFit(g, 'THIS ROUNDABOUT IS SPONSORED BY', w / 2, 27, w - 26, 20, SIGN_FONT, '700');
    g.fillStyle = '#f26a1b'; textFit(g, 'SPENDWELLS', w / 2, 62, w - 30, 40, '"Bungee","Arial Black",Impact,sans-serif', '400');
    g.fillStyle = '#2a6a3a'; textFit(g, 'Proud to help Grumbleton bloom', w / 2, 92, w - 30, 16, SIGN_FONT, '600');
  });
  for (const [side, back, yaw] of [[-1, -1, Math.PI - c.th], [1, 1, -c.th]]) {
    const rr3 = 4.2, ang = 0.55, x = c.x + (fx * back * Math.cos(ang) + rx * side * Math.sin(ang)) * rr3, z = c.z + (fz * back * Math.cos(ang) + rz * side * Math.sin(ang)) * rr3;
    signPost(scene, x, W.groundY(x, z) + domeH(rr3) - 0.05, z, yaw, sponsor, 1.3, 0.57, 0.35, { name: 'SPONSOR SIGN', twin: true });
  }
  W.roundabout = { x: c.x, z: c.z, r: R0, top: base + 0.16 + top };
  // pickups on the island
  W.pickups.push({ k: 'pineapple', x: c.x, y: base + KH + top + 0.97, z: c.z, list: 'bargain' });
}
// ---------------- the allotments ----------------
// Behind the hedge on the right, between the last of the terrace and the green by the roundabout: eight plots in a
// row, each with its own idea of how an allotment should be kept. A gate in the hedge, a grass track along the front
// of the plots, and the strip along the fence at the back left clear (it is the back run's way through to its kicker).
const ALLOT = { gate: 300.5, s0: 304, len: 9, n: 8, d0: 11.2, d1: 16.8 };
function allotments(scene) {
  const r = rng(29), A = ALLOT, mid = (A.d0 + A.d1) / 2, deep = A.d1 - A.d0;
  const here = (s, d, yaw = 0) => { const p = P(s, d), g = prof(s + 0.5, d) - prof(s - 0.5, d); return frame(p.x, p.y, p.z, -p.th + yaw, Math.atan(g)); };
  const LB = s => sb(chunkOf(s), 'lam'), DB = s => sb(chunkOf(s), 'dirt');
  const solid = (s, d, w, h, dp, name, yaw = 0) => { const p = P(s, d); staticBox(p.x, p.y + h / 2, p.z, w / 2, h / 2, dp / 2, -p.th + yaw, { kind: 'wall', name }); };
  const GLASS = new Batch(); // (the greenhouse's panes: clear, so one mesh of their own)
  // the gate: a galvanised five-bar one between two posts, standing open into the allotments, and their sign
  { const R = roadAt(A.gate, {}), d = R.w + 6.2;
    for (const k of [-1, 1]) { const F = here(A.gate + k * 1.9, d); cy(LB(A.gate), F, 0.08, 1.4, 0, 0.7, 0, 0x8a8f94, 8); const p = P(A.gate + k * 1.9, d); staticCyl(p.x, p.y + 0.7, p.z, 0.09, 0.7, { kind: 'pole', name: 'GATEPOST' }); }
    const F = here(A.gate + 1.9, d, -1.35), L = LB(A.gate); // (hinged on the far post, swung back against the hedge)
    for (const y of [0.25, 0.5, 0.75, 1.0, 1.2]) bx(L, F, 0.04, 0.04, 3.4, 0.25, y, -1.75, 0xa9aeb3);
    for (const z of [-0.05, -3.45]) bx(L, F, 0.05, 1.05, 0.05, 0.25, 0.72, z, 0xa9aeb3);
    bx(L, F, 0.04, 0.04, 2.6, 0.25, 0.7, -1.75, 0xa9aeb3, 0.36);
    const sp = P(A.gate - 2.9, R.w + 5.6);
    signPost(scene, sp.x, sp.y, sp.z, yawTo(R.rx, R.rz), plainSign(['GRUMBLETON', 'ALLOTMENTS', ['Plot holders only. No dogs. No ball games.', 15]], { w: 256, h: 150, bg: '#2f5d3a', fg: '#f2f2ee', border: '#f2f2ee' }), 1.3, 0.76, 1.1, { name: 'ALLOTMENTS SIGN', twin: true });
  }
  // the track along the front of the plots, worn to bare earth down the middle
  for (let s = A.gate - 1; s < A.s0 + A.n * A.len; s += 3) { const e = Math.min(s + 3, A.s0 + A.n * A.len); tbox(DB(s), here((s + e) / 2, A.d0 - 0.65), 0.7, 0.04, e - s, 0, 0.02, 0, 0xc9b79a, 1.6); }
  // what grows: cabbages, leeks, spuds, beans, rhubarb, sunflowers, pumpkins (in rows along a bed, centred at s, d)
  const bed = (s, d, len, wide) => tbox(DB(s), here(s, d), wide, 0.1, len, 0, 0.03, 0, 0xffffff, 1.6);
  const rows = (s, d, len, wide, kind) => {
    bed(s, d, len, wide);
    const n = Math.max(1, Math.round(wide / 0.55)), L = LB(s);
    for (let i = 0; i < n; i++) for (let z = -len / 2 + 0.3; z <= len / 2 - 0.3; z += kind === 'leek' ? 0.25 : 0.5) {
      const x = -wide / 2 + (i + 0.5) * wide / n, F = here(s - z, d + x), j = (r() - 0.5) * 0.08;
      if (kind === 'cabbage') { L.add(GEO.ico, FM(F, j, 0.2, j, r(), r(), 0, 0.2, 0.16, 0.2), pick(r, [0x5e8a4e, 0x6f9a52, 0x4f7a5a])); }
      else if (kind === 'leek') { L.add(GEO.cone8, FM(F, j, 0.3, 0, 0, 0, 0, 0.035, 0.5, 0.035), 0xdfe8c8); L.add(GEO.cone8, FM(F, j, 0.55, 0, 0.2, r() * 3, 0, 0.06, 0.35, 0.02), 0x4f7a3a); }
      else if (kind === 'spud') { L.add(GEO.ico, FM(F, j, 0.28, j, r(), r(), 0, 0.27, 0.22, 0.27), pick(r, [0x3f6a2e, 0x4a7a35])); }
      else if (kind === 'rhubarb') { for (let k = 0; k < 3; k++) { const a = r() * 6.3; L.add(GEO.box, FM(F, Math.cos(a) * 0.12, 0.25, Math.sin(a) * 0.12, 0.5, a, 0, 0.03, 0.5, 0.03), 0xb0323c); L.add(GEO.ico, FM(F, Math.cos(a) * 0.3, 0.52, Math.sin(a) * 0.3, 0, a, 0, 0.32, 0.08, 0.3), 0x4a7a32); } }
    }
  };
  const wigwam = (s, d) => { const F = here(s, d), L = LB(s); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; bx(L, F, 0.03, 2.1, 0.03, Math.sin(a) * 0.24, 1.0, Math.cos(a) * 0.24, 0x8a6a3c, Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12); } for (let k = 0; k < 10; k++) L.add(GEO.ico, FM(F, (r() - 0.5) * 0.4, 0.3 + r() * 1.5, (r() - 0.5) * 0.4, r(), r(), 0, 0.14, 0.11, 0.14), r() < 0.2 ? 0xc8322a : 0x4f8a3a); };
  const sunflowers = (s, d, n) => { const L = LB(s); for (let k = 0; k < n; k++) { const F = here(s + k * 0.6 - n * 0.3, d), h = 1.7 + r() * 0.5; cy(L, F, 0.025, h, 0, h / 2, 0, 0x5a8a3a, 6); L.add(GEO.cyl12, FM(F, 0, h + 0.05, -0.06, 1.25, 0, 0, 0.22, 0.04, 0.22), 0xf2c21a); L.add(GEO.cyl12, FM(F, 0, h + 0.05, -0.085, 1.25, 0, 0, 0.11, 0.02, 0.11), 0x5a3a1a); } };
  const pumpkins = (s, d, n) => { const L = LB(s); for (let k = 0; k < n; k++) L.add(GEO.sph, FM(here(s + (r() - 0.5) * 2, d + (r() - 0.5) * 1.6), 0, 0.17, 0, 0, r() * 3, 0, 0.26, 0.18, 0.26), pick(r, [0xe8761c, 0xd8661a, 0x7a9a3a])); };
  // sheds: apex or lean-to, painted, felted, a door and a window to the track, a water butt by the corner
  const shed = (s, d, kind, colour) => {
    const F = here(s, d), L = LB(s), w = 2.4, dp = 1.9, h = 1.95;
    bx(L, F, dp, h, w, 0, h / 2, 0, colour);
    if (kind === 'apex') L.add(GEO.prism, FM(F, 0, h, 0, 0, Math.PI / 2, 0, 2.15, 0.55, 2.65), 0x2e2f33);
    else bx(L, F, dp + 0.25, 0.07, w + 0.25, 0, h + 0.12, 0, 0x2e2f33, 0, 0, 0.12);
    bx(L, F, 0.04, 1.65, 0.72, -dp / 2 - 0.01, 0.84, 0.55, 0x3a3a3e); bx(L, F, 0.04, 0.5, 0.62, -dp / 2 - 0.01, 1.3, -0.55, 0x9fb9c4); bx(L, F, 0.05, 0.05, 0.05, -dp / 2 - 0.03, 0.88, 0.28, 0xd9ae17);
    cy(L, here(s - w / 2 - 0.35, d - 0.5), 0.3, 0.9, 0, 0.45, 0, 0x2f5d3a, 10);
    solid(s, d, w + 0.2, h, dp, 'ALLOTMENT SHED', Math.PI / 2);
  };
  // the compost: a black plastic bin, or three bays of slats
  const dalek = (s, d) => { const F = here(s, d), L = LB(s); cy(L, F, 0.38, 0.85, 0, 0.42, 0, 0x1f2a22, 10); cy(L, F, 0.32, 0.07, 0, 0.88, 0, 0x26322a, 10); const p = P(s, d); staticCyl(p.x, p.y + 0.45, p.z, 0.38, 0.45, { kind: 'wall', name: 'COMPOST BIN' }); };
  const bays = (s, d) => { const F = here(s, d), L = LB(s); for (let k = 0; k < 3; k++) { for (const y of [0.15, 0.4, 0.65]) { bx(L, F, 1.0, 0.12, 0.03, 0, y, -0.5 + 1.05 * k - 1.05, 0x8a6a44); bx(L, F, 0.03, 0.12, 1.0, -0.5, y, 1.05 * k - 1.05, 0x8a6a44); } bx(L, F, 0.9, 0.5, 0.9, 0.05, 0.25, 1.05 * k - 1.05, 0x4a3a28); } bx(L, F, 0.03, 0.75, 3.2, 0.5, 0.37, 0, 0x7a5a3a); solid(s, d, 3.2, 0.8, 1.05, 'COMPOST BAYS'); };
  // the greenhouse: an aluminium frame, clear panes, tomato plants inside
  const greenhouse = (s, d) => {
    const F = here(s, d), L = LB(s), w = 2.6, dp = 1.9, h = 1.6, AL = 0x9aa0a6;
    for (const x of [-dp / 2, dp / 2]) for (const z of [-w / 2, 0, w / 2]) bx(L, F, 0.04, h, 0.04, x, h / 2, z, AL);
    for (const x of [-dp / 2, dp / 2]) bx(L, F, 0.05, 0.05, w, x, h, 0, AL);
    bx(L, F, 0.05, 0.05, w, 0, h + 0.6, 0, AL); for (const z of [-w / 2, w / 2]) for (const x of [-1, 1]) bx(L, F, Math.hypot(dp / 2, 0.6), 0.04, 0.04, x * dp / 4, h + 0.3, z, AL, 0, 0, -x * Math.atan2(0.6, dp / 2));
    const pt = (x, y, z) => { const v = new T.Vector3(x, y, z).applyMatrix4(F); return [v.x, v.y, v.z]; };
    for (const x of [-dp / 2, dp / 2]) GLASS.quad(pt(x, 0.05, x > 0 ? w / 2 : -w / 2), pt(x, 0.05, x > 0 ? -w / 2 : w / 2), pt(x, h, x > 0 ? -w / 2 : w / 2), pt(x, h, x > 0 ? w / 2 : -w / 2), 0xffffff);
    for (const z of [-w / 2, w / 2]) GLASS.quad(pt(z > 0 ? -dp / 2 : dp / 2, 0.05, z), pt(z > 0 ? dp / 2 : -dp / 2, 0.05, z), pt(z > 0 ? dp / 2 : -dp / 2, h, z), pt(z > 0 ? -dp / 2 : dp / 2, h, z), 0xffffff);
    for (const x of [-1, 1]) GLASS.quad(pt(x * dp / 2, h, x > 0 ? -w / 2 : w / 2), pt(x * dp / 2, h, x > 0 ? w / 2 : -w / 2), pt(0, h + 0.6, x > 0 ? w / 2 : -w / 2), pt(0, h + 0.6, x > 0 ? -w / 2 : w / 2), 0xffffff);
    for (let k = 0; k < 4; k++) { const z = -0.9 + k * 0.6; L.add(GEO.cone8, FM(F, 0.45, 0.55, z, 0, r() * 3, 0, 0.18, 1.1, 0.18), 0x3f7a35); for (let j = 0; j < 3; j++) L.add(GEO.sph, FM(F, 0.45 + (r() - 0.5) * 0.25, 0.4 + r() * 0.6, z + (r() - 0.5) * 0.25, 0, 0, 0, 0.05, 0.05, 0.05), 0xd8302a); }
    solid(s, d, w, h + 0.6, dp, 'GREENHOUSE', Math.PI / 2);
  };
  const scarecrow = (s, d) => { const F = here(s, d), L = LB(s); bx(L, F, 0.06, 1.9, 0.06, 0, 0.95, 0, 0x7a5a3a); bx(L, F, 0.06, 0.06, 1.3, 0, 1.45, 0, 0x7a5a3a); bx(L, F, 0.36, 0.6, 0.24, 0, 1.25, 0, 0x6a4a3a); bx(L, F, 0.12, 0.12, 1.25, 0, 1.45, 0, 0x5a4a30); L.add(GEO.ico, FM(F, 0, 1.72, 0, 0, 0, 0, 0.15, 0.17, 0.15), 0xd9c27a); cy(L, F, 0.21, 0.03, 0, 1.86, 0, 0x2a2a2e, 10); cy(L, F, 0.13, 0.16, 0, 1.95, 0, 0x2a2a2e, 10); const p = P(s, d); staticCyl(p.x, p.y + 0.95, p.z, 0.06, 0.95, { kind: 'pole', name: 'SCARECROW' }); };
  const bath = (s, d) => { const F = here(s, d), L = LB(s); bx(L, F, 0.75, 0.5, 1.6, 0, 0.3, 0, 0xf2f2ee); bx(L, F, 0.6, 0.02, 1.45, 0, 0.545, 0, 0x5a7a86); for (const x of [-0.3, 0.3]) for (const z of [-0.65, 0.65]) bx(L, F, 0.08, 0.1, 0.08, x, 0.05, z, 0xb08a3a); solid(s, d, 1.6, 0.6, 0.75, 'OLD BATH', Math.PI / 2); };
  const barrow = (s, d) => { const F = here(s, d, 0.4), L = LB(s); bx(L, F, 0.6, 0.25, 0.75, 0, 0.42, 0, 0x2f6a3a); cy(L, F, 0.17, 0.08, 0, 0.17, -0.5, 0x2a2a2e, 10, 0, 0, Math.PI / 2); for (const x of [-0.22, 0.22]) bx(L, F, 0.04, 0.04, 1.3, x, 0.42, 0.3, 0x7a5a3a); };
  const cage = (s, d, len) => { const F = here(s, d), L = LB(s); for (const x of [-0.7, 0.7]) for (let z = -len / 2; z <= len / 2 + 1e-6; z += len / 2) bx(L, F, 0.04, 1.2, 0.04, x, 0.6, z, 0x2f4a2f); for (const x of [-0.7, 0.7]) bx(L, F, 0.03, 0.03, len, x, 1.2, 0, 0x2f4a2f); for (let z = -len / 2; z <= len / 2 + 1e-6; z += len / 2) bx(L, F, 1.4, 0.03, 0.03, 0, 1.2, z, 0x2f4a2f); for (let k = 0; k < 4; k++) { const z = -len / 2 + (k + 0.5) * len / 4; bx(L, F, 0.005, 0.35, 0.005, 0.7, 1.02, z, 0xd8dde2); cy(L, F, 0.06, 0.005, 0.7, 0.84, z, 0xe8ecf0, 12, Math.PI / 2); } };
  const bench = (s, d) => { const F = here(s, d, -Math.PI / 2), L = LB(s); bx(L, F, 1.4, 0.05, 0.4, 0, 0.45, 0, 0x8a6a44); bx(L, F, 1.4, 0.3, 0.05, 0, 0.7, 0.18, 0x8a6a44); for (const x of [-0.6, 0.6]) bx(L, F, 0.06, 0.45, 0.4, x, 0.22, 0, 0x6a5038); };
  // the eight plots, each its own way
  for (let i = 0; i < A.n; i++) {
    const s = A.s0 + i * A.len + A.len / 2, half = A.len / 2 - 0.5; // (a metre of grass path between plots)
    if (i === 0) { shed(s - 2.4, A.d1 - 1.0, 'apex', 0x6a8a5a); rows(s + 1.2, mid - 0.4, 5.2, 2.2, 'cabbage'); dalek(s - 2.6, A.d0 + 0.6); }
    else if (i === 1) { greenhouse(s - 2.2, A.d1 - 1.1); wigwam(s + 2.2, mid + 0.6); wigwam(s + 2.2, mid - 1.2); rows(s + 0.2, A.d0 + 0.7, 3.4, 1.1, 'leek'); }
    else if (i === 2) { rows(s, mid, 2 * half, 1.4, 'spud'); rows(s, A.d1 - 0.6, 2 * half, 0.8, 'spud'); scarecrow(s + 0.5, A.d0 + 0.9); }
    else if (i === 3) { shed(s + 2.2, A.d1 - 1.0, 'lean', 0x4a6a8a); bath(s - 2.6, A.d0 + 0.8); rows(s - 1.2, mid + 0.6, 3.2, 1.6, 'rhubarb'); }
    else if (i === 4) { sunflowers(s - 1.2, A.d1 - 0.5, 6); bed(s, mid - 0.4, 6.5, 2.6); pumpkins(s, mid - 0.4, 6); bays(s + 2.6, A.d0 + 0.7); }
    else if (i === 5) { bed(s, mid, 6.5, 1.6); cage(s, mid, 6); rows(s, mid, 6, 1.4, 'cabbage'); barrow(s - 3.3, A.d0 + 0.7); }
    else if (i === 6) { shed(s - 2.4, A.d1 - 1.0, 'apex', 0x7a5236); bench(s - 2.4, A.d1 - 2.4); rows(s + 1.5, mid, 4.6, 2.2, 'leek'); wigwam(s + 1.5, A.d1 - 0.5); dalek(s - 0.4, A.d0 + 0.6); }
    else { // (the one nobody has worked for years: nettles and long grass, and a sign about the waiting list)
      const L = LB(s); for (let k = 0; k < 90; k++) { const h = 0.3 + r() * 0.45; L.add(GEO.cone8, FM(here(s + (r() - 0.5) * 2 * half, A.d0 + r() * deep), 0, h / 2, 0, (r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5, 0.045, h, 0.045), pick(r, [0x5f7d3f, 0x6e8c4a, 0x4f6a35, 0x7d8a4a, 0x8a8f55])); }
      for (let k = 0; k < 10; k++) L.add(GEO.ico, FM(here(s + (r() - 0.5) * 2 * half, A.d0 + r() * deep), 0, 0.25, 0, r(), r(), 0, 0.45, 0.3, 0.45), pick(r, [0x3f5a2e, 0x4a6a35]));
      const p = P(s, A.d0 + 0.5); signPost(scene, p.x, p.y, p.z, yawTo(-roadAt(s, {}).rx, -roadAt(s, {}).rz), plainSign(['PLOT 8', 'AVAILABLE', ['Waiting list: 12 years', 17]], { w: 192, h: 140, bg: '#f2f2ee', fg: '#2f5d3a', border: '#2f5d3a' }), 0.8, 0.58, 0.5, { name: 'PLOT SIGN' });
    }
  }
  if (!GLASS.empty) { const m = new T.Mesh(GLASS.geometry(), new T.MeshLambertMaterial({ color: 0xdff0f2, transparent: true, opacity: 0.32, depthWrite: false, side: T.DoubleSide })); m.name = 'GREENHOUSE GLASS'; scene.add(m); }
}

function treeAtlas() {
  const map = ctex(128, 64, g => {
    const r = rng(1708);
    g.fillStyle = '#a58b70'; g.fillRect(0, 0, 64, 64);
    g.save();
    g.beginPath(); g.rect(0, 0, 64, 64); g.clip();
    // Broken vertical grain, with the relief already painted into the bark.
    for (let i = 0; i < 77; i++) {
      const x = r() * 64, y = r() * 80 - 16, length = 8 + r() * 32;
      g.lineWidth = 0.8 + r() * 1.7;
      g.strokeStyle = i % 3 ? 'rgba(73,56,42,.24)' : 'rgba(231,211,176,.25)';
      g.beginPath(); g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 4, y + length * 0.45);
      g.lineTo(x + (r() - 0.5) * 5, y + length);
      g.stroke();
    }
    g.restore();
    g.fillStyle = '#c9d1b4'; g.fillRect(64, 0, 64, 64);
    g.save();
    g.beginPath(); g.rect(64, 0, 64, 64); g.clip();
    const leaves = ['#b3c0a1', '#bdc8a9', '#d6dbc0', '#e0e2cb'];
    // Low-contrast clusters keep the texture readable without a shimmer at a distance.
    for (let i = 0; i < 30; i++) {
      const x = 64 + r() * 64, y = r() * 64, size = 3 + r() * 5;
      for (let k = 0; k < 6; k++) {
        const a = x + (r() - 0.5) * size * 2, b = y + (r() - 0.5) * size * 2;
        const w = 1.8 + r() * 3.8, h = 1.4 + r() * 2.6, direction = r() < 0.5 ? -1 : 1;
        g.fillStyle = pick(r, leaves);
        g.beginPath();
        g.moveTo(a - w, b + direction * h * 0.5);
        g.lineTo(a - w * 0.2, b - h);
        g.lineTo(a + w, b - direction * h * 0.55);
        g.lineTo(a + w * 0.2, b + h);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
  }, { clamp: true });
  map.name = 'Grumbleton tree atlas';
  return map;
}

function treeUVs(geometry, offset) {
  const uv = geometry.attributes.uv;
  // Space around both halves keeps bark out of the foliage's filtered edges.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, offset + 0.06 + uv.getX(i) * 0.38, 0.06 + uv.getY(i) * 0.88);
  return geometry;
}

// green spaces around the roundabout and the allotments
function greens(scene) {
  const r = rng(17);
  const bark = treeUVs(new T.CylinderGeometry(0.105, 0.18, 1, 6, 1, true), 0);
  const crown = treeUVs(GEO.ico.clone(), 0.5), crownTop = treeUVs(GEO.ico1.clone(), 0.5);
  const material = new T.MeshLambertMaterial({ map: treeAtlas(), vertexColors: true });
  const treeBatches = new Map(), shades = [0x688450, 0x758e53, 0x587751, 0x80905c];
  const tree = (x, z, s, skip) => {
    // Keep the sequence that sets street positions, including omitted trees.
    if (skip) { for (let k = 0; k < 36; k++) r(); return; }
    const y = W.groundY(x, z), chunk = chunkOf(locS(x, z));
    if (!treeBatches.has(chunk)) treeBatches.set(chunk, new Batch());
    const B = treeBatches.get(chunk), turn = x * 0.33 + z * 0.16, F = frame(x, y, z, turn);
    B.add(bark, FM(F, 0, 1.72 * s, 0, 0, 0, 0, s, 3.48 * s, s), 0xc8b799);
    for (const [lean, join, length] of [[0.66, 1.95, 1.63], [-0.54, 2.18, 1.43]]) {
      B.add(bark, FM(F, -Math.sin(lean) * length * s / 2, (join + Math.cos(lean) * length / 2) * s, 0,
        0, 0, lean, s * 0.51, length * s, s * 0.51), 0xc8b799);
    }
    for (let k = 0; k < 4; k++) {
      const dx = (r() - 0.5) * 2.3, h = 3.28 + r() * 1.3, dz = (r() - 0.5) * 2.3;
      const pitch = r() * 0.62, yaw = r() * TAU;
      const rx = 1.32 + r() * 0.57, ry = 1.04 + r() * 0.56, rz = 1.3 + r() * 0.59;
      B.add(crown, FM(F, dx * s, h * s, dz * s, pitch, yaw, 0, rx * s, ry * s, rz * s), pick(r, shades));
    }
    B.add(crownTop, FM(F, 0.12 * s, 4.52 * s, -0.12 * s, 0.17, 0.25, 0.05, 1.36 * s, 1.4 * s, 1.45 * s), 0x758b55);
    staticCyl(x, y + 1.5 * s, z, 0.18 * s, 1.5 * s, { kind: 'pole', name: 'TREE' });
  };
  for (const side of [-1, 1]) for (let s = 378; s < 484; s += 9 + r() * 6) { const R = roadAt(s, {}); if (Math.abs(s - RA_S) < 8) continue; const d = side * (R.w + 6 + r() * 6); const p = P(s, d); tree(p.x, p.z, 0.9 + r() * 0.4, Math.abs(Math.abs(d) - BACK_D) < 2.9 && s < 440); }
  for (const [chunk, batch] of treeBatches) {
    const mesh = batch.mesh(material);
    mesh.name = `${chunk}|trees`;
    scene.add(mesh);
  }
  bark.dispose(); crown.dispose(); crownTop.dispose();
  // boundary hedges on the green
  // (it begins a little way on from the ends of the terraces, leaving the runs behind the houses a way out onto the green)
  // (each one a single clipped hedge following the line of the road round the bend, not a row of blocks; what you
  // run into is still a row of boxes, which nobody can see)
  for (const side of [-1, 1]) { hedgeRun(side, 404, 488, 14.5, 1.2, 1.6, 41); for (let s = 406; s < 486; s += 4) { const R = roadAt(s, {}), d = side * (R.w + 14.5), p = P(s, d), yaw = -R.th; staticBox(p.x, p.y + 0.8, p.z, 0.6, 0.8, 2.1, yaw, { kind: 'hedge', name: 'HEDGE' }); } }
  // (and along the allotments, with a gap for their gate)
  hedgeRun(1, 296, ALLOT.gate - 1.9, 6.2, 0.8, 1.3, 43); hedgeRun(1, ALLOT.gate + 1.9, 378, 6.2, 0.8, 1.3, 44);
  for (const [a, b] of [[296, ALLOT.gate - 1.9], [ALLOT.gate + 1.9, 378]]) for (let s = a; s < b - 0.2; s += 4) { const e = Math.min(b, s + 4), m = (s + e) / 2, R = roadAt(m, {}), p = P(m, R.w + 6.2); staticBox(p.x, p.y + 0.65, p.z, 0.4, 0.65, (e - s) / 2, -R.th, { kind: 'hedge', name: 'HEDGE' }); }
  allotments(scene);
  // bus shelter, phone box, post box and benches on the green
  { const R = roadAt(355, {}); busShelter(scene, P(355, R.w + 3.2), yawTo(R.rx, R.rz), 'mid'); const f = P(359.5, R.w + 0.7); busFlag(scene, f.x, f.y, f.z, yawTo(R.rx, R.rz), 'mid'); busCage(349, 362, 1); }
  // the phone box, which is the village library now (nobody has rung anybody from it for years), and the pillar box
  { const R = roadAt(455, {}), p = P(455, -(R.w + PAVE - 0.5)); libraryBox(scene, p.x, p.y, p.z, Math.atan2(R.rx, R.rz), 'ra'); } // (back edge of the pavement)
  { const R = roadAt(449, {}), p = P(449, -(R.w + PAVE - 0.4)); pillarBox(scene, p.x, p.y, p.z, Math.atan2(R.rx, R.rz), 'ra'); }
  for (const [s, d] of [[392, 9], [448, 9], [430, -10]]) { const R = roadAt(s, {}), p = P(s, Math.sign(d) * (R.w + Math.abs(d) - 3.6)), F = frame(p.x, p.y, p.z, yawTo(-Math.sign(d) * R.rx, -Math.sign(d) * R.rz)), L = sb('ra', 'lam'); bx(L, F, 1.8, 0.06, 0.45, 0, 0.45, 0, 0x9b7148); bx(L, F, 1.8, 0.45, 0.06, 0, 0.7, -0.22, 0x9b7148); for (const sx of [-0.8, 0.8]) bx(L, F, 0.06, 0.45, 0.45, sx, 0.22, 0, 0x2a2a2e); staticBox(p.x, p.y + 0.45, p.z, 0.9, 0.45, 0.25, yawTo(-Math.sign(d) * R.rx, -Math.sign(d) * R.rz), { kind: 'wall', name: 'BENCH' }); }
  { const R = roadAt(462, {}), p = P(462, R.w + 6); signPost(scene, p.x, p.y, p.z, yawTo(R.rx, R.rz), plainSign(['NO BALL GAMES', ['By order of Grumbleton Council', 18]], { w: 256, h: 110, bg: '#f2f2ee', fg: '#111', border: '#2a6a3a' }), 1.2, 0.52, 1.4, { name: 'NO BALL GAMES SIGN' }); }
}
function locS(x, z) { const L = (C.world && C.world.locate) ? C.world.locate(x, z, {}) : { s: 0 }; return L.s; }
// a bus stop's pole and flag
function busFlag(scene, x, y, z, yaw, chunk) {
  const L = sb(chunk, 'lam'), F = frame(x, y, z, yaw);
  cy(L, F, 0.04, 2.7, 0, 1.35, 0, 0x8c9096, 6); bx(L, F, 0.5, 0.36, 0.03, 0, 2.5, 0, 0xf2f2ee);
  const m = new T.Mesh(new T.PlaneGeometry(0.48, 0.34), new T.MeshLambertMaterial({ map: plainSign(['BUS STOP'], { w: 128, h: 90, bg: '#f2f2ee', fg: '#111', border: '#c81e1e' }), side: T.DoubleSide }));
  m.position.copy(wp(F, 0, 2.5, 0.02)); m.rotation.y = yaw; scene.add(m);
  staticCyl(x, y + 1.35, z, 0.06, 1.35, { kind: 'pole', name: 'BUS STOP' });
}
// the yellow box painted on the road at a bus stop
function busCage(s0, s1, side) {
  const MB = sb(chunkOf(s0), 'mark'), Y = 0xf2c81f, q = (sa, sb_, da, db) => roadQuad(MB, sa, sb_, da, db, Y);
  const R = roadAt((s0 + s1) / 2, {}), e = side * (R.w - 0.25), i = side * (R.w - 2.6);
  q(s0, s1, i - 0.06 * side, i + 0.06 * side); for (const s of [s0, s1]) q(s - 0.06, s + 0.06, i, e);
  for (let s = s0 + 0.8; s < s1 - 0.8; s += 1.6) q(s, s + 0.8, e - 0.12 * side, e); // (the dashed kerb edge)
}
function busShelter(scene, at, yaw, chunk) {
  const F = frame(at.x, at.y, at.z, yaw), L = sb(chunk, 'lam'), G = sb(chunk, 'glass');
  for (const sx of [-1.6, 1.6]) for (const sz of [-0.6, 0.6]) bx(L, F, 0.08, 2.3, 0.08, sx, 1.15, sz, 0x2a2a2e);
  bx(L, F, 3.5, 0.1, 1.5, 0, 2.35, 0, 0x2a2a2e);
  W.lamps.push({ at: wp(F, 0, 2.28, 0), yaw, w: 1.4, d: 0.1, pool: 2.6, cool: true });
  G.quad(tp(F, -1.6, 0.2, 0.6), tp(F, 1.6, 0.2, 0.6), tp(F, 1.6, 2.2, 0.6), tp(F, -1.6, 2.2, 0.6), 0xffffff, [0, 0, 3, 1]);
  G.quad(tp(F, -1.6, 0.2, -0.6), tp(F, -1.6, 0.2, 0.6), tp(F, -1.6, 2.2, 0.6), tp(F, -1.6, 2.2, -0.6), 0xffffff);
  bx(L, F, 2.4, 0.06, 0.35, 0, 0.55, 0.35, 0xc8202a);
  staticBox(...wp(F, 0, 1.2, 0.6).toArray(), 1.75, 1.2, 0.08, yaw, { kind: 'wall', name: 'BUS SHELTER' });
  staticBox(...wp(F, 0, 2.35, 0).toArray(), 1.75, 0.08, 0.75, yaw, { kind: 'wall', name: 'BUS SHELTER' });
  const sp = wp(F, 2.0, 0, -0.4); signPost(scene, sp.x, sp.y, sp.z, yaw, signTex(128, 128, (g, w, h) => { g.fillStyle = '#c8202a'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(14, 50, 100, 28); g.fillStyle = '#1d3d8f'; g.textAlign = 'center'; g.font = '700 24px "Barlow Condensed",Arial'; g.fillText('BUS STOP', 64, 72); }), 0.55, 0.55, 2.4, { name: 'BUS STOP SIGN' });
}

// ---------------- the top: Harrisons ----------------
// (a Spendwells trolley has been left in its car park, as they are: you take it home, down the hill)
function topScenery(scene) {
  const y = TOP.y, L = sb('top', 'lam');
  harrisons(scene, 0, y, 62); // (the shop: see stores.js)
  // trolley bay with a row of trolleys (one missing)
  const bayF = frame(-12, y, 30, Math.PI / 2);
  for (const sx of [-4, 4]) for (const sz of [-1.1, 1.1]) {
    bx(L, bayF, 0.1, 2.4, 0.1, sx, 1.2, sz, 0x9a9da2);
    colBox(bayF, Math.PI / 2, 0.1, 2.4, 0.1, sx, 1.2, sz, { kind: 'wall', name: 'TROLLEY BAY POST' });
  }
  bx(L, bayF, 8.4, 0.08, 2.6, 0, 2.45, 0, 0x2f6a9a); bx(L, bayF, 8.4, 0.5, 0.06, 0, 2.15, -1.2, 0x0c5a37);
  colBox(bayF, Math.PI / 2, 8.4, 0.08, 2.6, 0, 2.45, 0, { kind: 'wall', name: 'TROLLEY BAY ROOF' });
  const tmpl = makeTrolley('dave', { plastic: 0x0c5a37, plate: 'plateH' }).root; // (Harrisons' own, in its colours)
  for (const offset of [-3.15, -2.81, -2.47, 1.8, 2.14]) {
    const t = tmpl.clone(); t.position.copy(wp(bayF, offset, 0.5, 0)); t.rotation.y = Math.PI; DECOR.add(t);
  }
  for (const [offset, length] of [[-2.81, 1.7], [1.97, 1.36]]) {
    colBox(bayF, Math.PI / 2, length, 0.76, 0.57, offset, 0.59, 0, { kind: 'wall', name: 'PARKED TROLLEYS' });
  }
  const bs = wp(bayF, 4.6, 0, 1.8);
  signPost(scene, bs.x, bs.y, bs.z, Math.PI, plainSign(['RETURN', 'TROLLEYS', 'HERE'], { w: 128, h: 128, bg: '#0c5a37', fg: '#ffd21f', border: '#ffd21f' }), 0.6, 0.6, 1.8, { name: 'TROLLEY SIGN' });
  // the ominous exit sign
  signPost(scene, 6.0, y, 3.2, Math.PI, wheelLockSign(), 1.1, 0.82, 1.2, { name: 'WHEEL LOCK SIGN', twin: true });
  // car park furniture: lamps, recycling, a few cars, boundary wall
  for (const [x, z] of [[-24, 10], [24, 10], [-24, 40], [24, 40], [0, 44]]) { cy(L, null, 0.1, 7, x, y + 3.5, z, 0x8c9096); bx(L, null, 0.6, 0.15, 0.3, x, y + 7, z, 0x6a6e74); staticCyl(x, y + 3.5, z, 0.12, 3.5, { kind: 'pole', name: 'LAMP POST' }); W.lamps.push({ at: new T.Vector3(x, y + 6.92, z), yaw: 0, w: 0.6, d: 0.3, pool: 7 }); }
  // a crow on the lamp nearest the start, watching
  { const cr = new Batch(); cr.add(GEO.sph, M(0, 0, 0, 0, 0, 0, 0.12, 0.1, 0.2), 0x111114); cr.add(GEO.sph, M(0, 0.1, -0.15, 0, 0, 0, 0.07, 0.07, 0.07), 0x111114); cr.add(GEO.cone8, M(0, 0.09, -0.24, -Math.PI / 2, 0, 0, 0.025, 0.08, 0.025), 0x2a2a2a); cr.add(GEO.box, M(0, 0.02, 0.2, 0.3, 0, 0, 0.1, 0.02, 0.16), 0x111114); const crow = new T.Mesh(cr.geometry(), mats().lam); crow.position.set(0, y + 7.25, 44); crow.rotation.y = Math.PI; scene.add(crow); }
  for (const [x, z, c] of [[16, 54.5, 0x2a6a3a], [18.5, 54.5, 0x2a4aa0], [21, 54.5, 0x8a8a8a]]) { L.add(GEO.sph, M(x, y + 1.1, z, 0, 0, 0, 1.1, 1.2, 1.1), c); L.add(GEO.box, M(x, y + 0.4, z, 0, 0, 0, 2.0, 0.8, 2.0), c); staticBox(x, y + 0.9, z, 1.0, 0.9, 1.0, 0, { kind: 'wall', name: 'BOTTLE BANK' }); }
  const r = rng(77);
  for (const [x, z, yaw] of [[-30.55, 16.5, 0], [-25.15, 16.5, 0], [28.85, 32.5, Math.PI], [18.05, 16.5, 0], [-35.95, 32.5, Math.PI], [26.15, 16.5, 0]]) {
    const car = makeCar(pick(r, ['hatch', 'estate', 'hatch']), null, Math.floor(r() * 1e6));
    placeParkedCar(scene, car, x, z, yaw, () => y);
  }
  // The railings share one mesh collider rather than a solid invisible wall.
  const rails = new Batch();
  const wall = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    const F = frame((x0 + x1) / 2, y, (z0 + z1) / 2, yaw);
    tbox(sb('top', 'brick'), F, 0.3, 0.9, len, 0, 0.45, 0, 0xffffff);
    colBox(F, yaw, 0.3, 0.9, len, 0, 0.45, 0, { kind: 'wall', name: 'CAR PARK WALL' });
    for (let k = -len / 2 + 0.2; k < len / 2; k += 0.52) bx(rails, F, 0.027, 0.7, 0.027, 0, 1.25, k, 0x1c1c1e);
    bx(rails, F, 0.04, 0.04, len, 0, 1.6, 0, 0x1c1c1e);
  };
  wall(TOP.x0, 0.2, -5.95, 0.2); wall(5.95, 0.2, TOP.x1, 0.2);
  wall(TOP.x0, 0.2, TOP.x0, TOP.z1); wall(TOP.x1, 0.2, TOP.x1, TOP.z1);
  wall(TOP.x0, TOP.z1 - 0.1, -32, TOP.z1 - 0.1); wall(32, TOP.z1 - 0.1, TOP.x1, TOP.z1 - 0.1);
  const railingGeometry = rails.geometry();
  L.add(railingGeometry, null);
  staticMeshCol(railingGeometry, { kind: 'wall', name: 'RAILING' });
  railingGeometry.dispose();
}

// ---------------- the bottom ----------------
function bottomScenery(scene) {
  const L = sb('bot', 'lam'), r = rng(55);
  const BW = (lx, lf) => botToWorld(lx, lf);
  const bf = (lx, lf, yaw = 0) => { const p = BW(lx, lf); return frame(p.x, botH(lx, lf), p.z, yaw); };
  // Spendwells, where the trolley lives (see stores.js), and its sign at the road
  { const p = BW(0, 109); spendwells(scene, p.x, p.z, BW(-6.5, 20.5)); }
  const tmpl = makeTrolley('dave').root;
  const returnSign = plainSign(['RETURN', 'TROLLEYS', 'HERE'], { w: 128, h: 128, bg: '#f26a1b', fg: '#fff', border: '#f26a1b' });
  const shelter = (lx, lf, n) => {
    const centre = BW(lx, lf), F = frame(centre.x, 0.03, centre.z, 0);
    for (const sx of [-1.4, 1.4]) for (const sz of [-4, 4]) {
      bx(L, F, 0.1, 2.4, 0.1, sx, 1.2, sz, 0x9a9da2);
      colBox(F, 0, 0.1, 2.4, 0.1, sx, 1.2, sz, { kind: 'wall', name: 'TROLLEY SHELTER POST' });
    }
    bx(L, F, 3.0, 0.08, 8.4, 0, 2.45, 0, 0x0c5a37); bx(L, F, 0.06, 0.5, 8.4, -1.4, 2.15, 0, 0xffd21f);
    colBox(F, 0, 3, 0.08, 8.4, 0, 2.45, 0, { kind: 'wall', name: 'TROLLEY SHELTER ROOF' });
    const cartStart = 2.5 - (n - 1) * 0.34;
    for (let k = 0; k < n; k++) {
      const t = tmpl.clone(); t.position.copy(wp(F, 0, 0.5, -(cartStart + k * 0.34)));
      DECOR.add(t, 'bottom'); // (noses in, handles out: the next one goes onto the end nearest the way in)
    }
    colBox(F, 0, 0.57, 0.76, 1.02 + (n - 1) * 0.34, 0, 0.59, -(cartStart + 2.5) / 2, { kind: 'wall', name: 'PARKED TROLLEYS' });
    const entry = BW(lx, lf - 1.65);
    // (dock: where a returned trolley ends up, nested onto the end of the row, and which way it faces)
    const dock = wp(F, 0, 0, -(cartStart - 0.34));
    W.finishes.push({ x: entry.x, z: entry.z, hx: 1.35, hz: 2.45, dock: { x: dock.x, y: dock.y, z: dock.z, yaw: 0 } });
    const p = BW(lx - 2.1, lf - 3.8); // (on the side away from where a returned trolley is watched from)
    signPost(scene, p.x, 0.03, p.z, Math.PI, returnSign, 0.7, 0.7, 1.9, { name: 'TROLLEY SIGN' });
  };
  shelter(-22, 70, 6); shelter(22, 70, 3); shelter(12, 96, 2);
  // Cars centred in marked bays, with alternating rows facing their aisle.
  for (const [lx, lf, yaw] of [[-32.7, 60.75, 0], [-27.5, 60.75, 0], [27.1, 60.75, 0], [-22.3, 86.75, 0], [29.7, 86.75, 0], [-32.7, 86.75, 0], [24.5, 99.75, Math.PI]]) {
    const p = BW(lx, lf), car = makeCar(pick(r, ['hatch', 'estate', 'van']), null, Math.floor(r() * 1e6));
    placeParkedCar(scene, car, p.x, p.z, yaw, () => 0.03);
  }
  // car park lamps (none on the centre line: that is where the bridge lands you)
  for (const [lx, lf] of [[-14, 62], [14, 62], [-14, 88], [14, 88]]) { const p = BW(lx, lf); cy(L, null, 0.1, 7, p.x, 3.5, p.z, 0x8c9096); bx(L, null, 0.6, 0.15, 0.3, p.x, 7, p.z, 0x6a6e74); staticCyl(p.x, 3.5, p.z, 0.12, 3.5, { kind: 'pole', name: 'LAMP POST' }); W.lamps.push({ at: new T.Vector3(p.x, 6.92, p.z), yaw: 0, w: 0.6, d: 0.3, pool: 7 }); }
  // the wheel-lock line across the way into the car park, and its sign, as at Harrisons
  { const MB = sb('bot', 'mark'), a = BW(-7, 53.9), b = BW(7, 53.9), c = BW(7, 54.15), d = BW(-7, 54.15); MB.quad([a.x, 0.05, a.z], [b.x, 0.05, b.z], [c.x, 0.05, c.z], [d.x, 0.05, d.z], 0xf2c81f);
    const sp = BW(8.2, 56); signPost(scene, sp.x, 0, sp.z, 0, wheelLockSign(), 1.1, 0.82, 1.2, { name: 'WHEEL LOCK SIGN', twin: true }); }
  // bus stop on Station Road, with its pole and flag
  { const p = BW(-24, 16.3); busShelter(scene, { x: p.x, y: 0.05, z: p.z }, Math.PI, 'bot'); const f = BW(-20.5, 15.4); busFlag(scene, f.x, 0, f.z, Math.PI, 'bot'); }
  // the river: a humpback bridge over it on the way to the car park, a ford beside it, reeds, ducks, a sign about bread
  {
    const { lf: RL, half: RH, bank: RB, water: WATER } = RIVER;
    const stone = new T.MeshLambertMaterial({ color: 0x8e8779 }), coping = new T.MeshLambertMaterial({ color: 0xa39c8e });
    const toWorld = geo => { // (local x along the way to the car park, y up, z across, centred on the way)
      const a = geo.attributes.position; const v = new T.Vector3();
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const w = BW(v.z, v.x); a.setXYZ(i, w.x, v.y, w.z); }
      geo.computeVertexNormals(); return geo;
    };
    // the hump: a ridge over the middle of the river, 2.3 m up, with slopes that ease in at the bottom; a
    // trolley going fast leaves the ridge at that angle and flies to the car park, a slow one rolls over and down
    const F0 = RL - 7, F1 = RL + 7, RISE = 2.3, PW = 1.5, flank = d => d >= 7 ? 0 : RISE * Math.pow(1 - d / 7, PW); // (26 degrees near the top)
    // (the top is rounded off over the middle 4.4 m: a curve that meets the flanks at their slope. A trolley doing more
    // than about 14 mph still leaves the flank where the curve begins, at the full angle; slower, it rolls over)
    const RL2 = 2.2, slopeL = (flank(RL2 - 0.01) - flank(RL2 + 0.01)) / 0.02, BQ = slopeL / (2 * RL2), AQ = flank(RL2) + BQ * RL2 * RL2;
    const deck = lf => { const d = Math.abs(lf - RL); return d < RL2 ? AQ - BQ * d * d : flank(d); };
    const HW = 2.6, PT = 0.35; // half the width of the way over, and the parapets' thickness
    // the body of the bridge, seen from the side: deck on top, abutments at the banks, a segmental arch between
    const body = new T.Shape(); body.moveTo(F0, -1.75);
    for (let lf = F0; lf <= F1 + 1e-6; lf += 0.5) body.lineTo(lf, deck(lf));
    body.lineTo(F1, -1.75); body.lineTo(RL + 4.4, -1.75); body.lineTo(RL + 4.4, -0.9);
    for (let k = 1; k < 16; k++) { const a = Math.PI * k / 16; body.lineTo(RL + 4.4 * Math.cos(a), -0.9 + 1.8 * Math.sin(a)); } // (the arch, 1.8 m of rise)
    body.lineTo(RL - 4.4, -0.9); body.lineTo(RL - 4.4, -1.75); body.closePath();
    const bodyGeo = new T.ExtrudeGeometry(body, { depth: 2 * (HW + PT), bevelEnabled: false }); bodyGeo.translate(0, 0, -(HW + PT));
    const bodyMesh = new T.Mesh(toWorld(bodyGeo), stone); bodyMesh.castShadow = true; bodyMesh.receiveShadow = true; bodyMesh.name = 'HUMPBACK BRIDGE'; scene.add(bodyMesh);
    { // the ring of stones round the arch, standing a little proud of each face
      const ring = new T.Shape(); ring.moveTo(RL + 4.4, -0.9);
      for (let k = 1; k <= 16; k++) { const a = Math.PI * k / 16; ring.lineTo(RL + 4.4 * Math.cos(a), -0.9 + 1.8 * Math.sin(a)); }
      ring.lineTo(RL - 5.0, -0.9);
      for (let k = 15; k >= 0; k--) { const a = Math.PI * k / 16; ring.lineTo(RL + 5.0 * Math.cos(a), -0.9 + 2.3 * Math.sin(a)); }
      ring.closePath();
      for (const side of [-1, 1]) { const g = new T.ExtrudeGeometry(ring, { depth: 0.12, bevelEnabled: false }); g.translate(0, 0, side > 0 ? HW + PT - 0.02 : -(HW + PT) - 0.1); const m = new T.Mesh(toWorld(g), new T.MeshLambertMaterial({ color: 0x6f6a60 })); m.castShadow = true; scene.add(m); }
    }
    // the parapets: a band following the hump, each side
    const band = new T.Shape(); band.moveTo(F0 - 0.4, 0.95);
    for (let lf = F0; lf <= F1 + 1e-6; lf += 0.5) band.lineTo(lf, deck(lf) + 0.95);
    band.lineTo(F1 + 0.4, 0.95); band.lineTo(F1 + 0.4, -0.3);
    for (let lf = F1; lf >= F0 - 1e-6; lf -= 0.5) band.lineTo(lf, deck(lf) - 0.3);
    band.lineTo(F0 - 0.4, -0.3); band.closePath();
    for (const side of [-1, 1]) {
      const g = new T.ExtrudeGeometry(band, { depth: PT, bevelEnabled: false }); g.translate(0, 0, side > 0 ? HW : -HW - PT);
      const m = new T.Mesh(toWorld(g), coping); m.castShadow = true; m.name = 'BRIDGE PARAPET'; scene.add(m);
      // (solid, in pieces that follow the slope, so the trolley cannot go over the side)
      for (let lf = F0 - 0.4; lf < F1 + 0.4 - 1e-6; lf += 1.8) {
        const l1 = Math.min(lf + 1.8, F1 + 0.4), pts = [];
        for (const [f, y] of [[lf, deck(lf) - 0.3], [lf, deck(lf) + 0.95], [l1, deck(l1) - 0.3], [l1, deck(l1) + 0.95]]) for (const c of [side * HW, side * (HW + PT)]) { const w = BW(c, f); pts.push(w.x, y, w.z); }
        staticHull(pts, { kind: 'wall', name: 'BRIDGE PARAPET' }, { friction: 0.3, rest: 0.1 });
      }
    }
    // wing walls at the four corners, splayed out, so a trolley arriving a little off the lane is steered on to it
    for (const [f, dir] of [[F0 - 0.4, -1], [F1 + 0.4, 1]]) for (const side of [-1, 1]) {
      const c0 = side * (HW + PT / 2), c1 = side * (HW + PT / 2 + 1.5), f1 = f + dir * 2.5, mid = BW((c0 + c1) / 2, (f + f1) / 2);
      const yaw = Math.atan2(c1 - c0, -(f1 - f)), WF = frame(mid.x, 0, mid.z, yaw);
      bx(L, WF, PT, 1.3, Math.hypot(c1 - c0, f1 - f), 0, 0.3, 0, 0xa39c8e);
      staticBox(mid.x, 0.3, mid.z, PT / 2, 0.65, Math.hypot(c1 - c0, f1 - f) / 2, yaw, { kind: 'wall', name: 'BRIDGE PARAPET' }, 0, 0, { friction: 0.2, rest: 0.1 });
    }
    // the way over: tarmac, laid on the hump
    { const B = sb('bot', 'tarmac'); let last = null;
      for (let lf = F0; lf <= F1 + 1e-6; lf += 0.5) { const y = deck(lf) + 0.03, a = BW(-HW, lf), b = BW(HW, lf); if (last) B.quad([last[0].x, last[2], last[0].z], [last[1].x, last[2], last[1].z], [b.x, y, b.z], [a.x, y, a.z], 0xffffff, [-HW / 4, last[3] / 4, HW / 4, lf / 4]); last = [a, b, y, lf]; }
      // and a lane to it from Station Road, and on from it to the car park
      const lane = (f0, f1) => { const a = BW(-HW, f0), b = BW(HW, f0), c = BW(HW, f1), d = BW(-HW, f1); B.quad([a.x, 0.03, a.z], [b.x, 0.03, b.z], [c.x, 0.03, c.z], [d.x, 0.03, d.z], 0xffffff, [-HW / 4, f0 / 4, HW / 4, f1 / 4]); };
      lane(17.5, F0); lane(F1, 54.5);
    }
    // what the wheels ride on: the hump as one smooth strip
    { const pos = [], idx = []; let n = 0;
      for (let lf = F0 - 0.4; lf <= F1 + 0.4 + 1e-6; lf += 0.5) { const y = deck(lf), a = BW(-HW, lf), b = BW(HW, lf); pos.push(a.x, y, a.z, b.x, y, b.z); if (n) idx.push(2 * n - 2, 2 * n, 2 * n - 1, 2 * n - 1, 2 * n, 2 * n + 1); n++; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      staticMeshCol(g, { kind: 'ground', name: 'HUMPBACK BRIDGE' }, { friction: 0.8, rest: 0.05 });
      // and the abutments' outer faces, for anyone riding along the bank into them
      for (const f of [[F0, RL - 4.4], [RL + 4.4, F1]]) { const c = BW(0, (f[0] + f[1]) / 2); staticBox(c.x, -0.95, c.z, HW + PT, 0.8, (f[1] - f[0]) / 2, 0, { kind: 'wall', name: 'BRIDGE' }); } // (below the deck)
    }
    // The bridge is one lane wide and the hump hides whatever is coming the other way, so it has traffic lights, as
    // real ones like it do: a stop line and a light on the nearside of each way in, letting one way over at a time;
    // loops cut in the road short of each line, for the lights to see what is waiting; the box that runs them, on the
    // verge; a sign that there are lights ahead, and the hump bridge sign, before each end (on its nearside: on the
    // left). Either side, the lane is two-way, with a line down its middle, and give way lines where it meets Station
    // Road, across the pavement (which has a dropped kerb, with the bumps in it, either side).
    {
      const MB = sb('bot', 'mark'), WHITE = 0xf2f2ee, CUT = 0x27282b, NB = F0 - 4, SB = F1 + 4; // (the stop lines)
      const q = (lx0, lx1, lf0, lf1, c, y = 0.05) => { const a = BW(lx0, lf0), b = BW(lx1, lf0), cc = BW(lx1, lf1), d = BW(lx0, lf1); MB.quad([a.x, y, a.z], [b.x, y, b.z], [cc.x, y, cc.z], [d.x, y, d.z], c); };
      q(-HW + 0.1, -0.05, NB - 0.15, NB + 0.15, WHITE); q(0.05, HW - 0.1, SB - 0.15, SB + 0.15, WHITE);
      const loop = (lx0, lx1, lf0, lf1, kerb) => {
        const t = 0.035, m = (lf0 + lf1) / 2; q(lx0, lx1, lf0, lf0 + t, CUT, 0.045); q(lx0, lx1, lf1 - t, lf1, CUT, 0.045); q(lx0, lx0 + t, lf0, lf1, CUT, 0.045); q(lx1 - t, lx1, lf0, lf1, CUT, 0.045);
        if (kerb < 0) q(kerb, lx0, m - t / 2, m + t / 2, CUT, 0.045); else q(lx1, kerb, m - t / 2, m + t / 2, CUT, 0.045);
      };
      loop(-2.15, -0.45, NB - 2.4, NB - 0.4, -HW); loop(0.45, 2.15, SB + 0.4, SB + 2.4, HW);
      for (const [a, b] of [[16.6, 19.6], [21.1, 24.1], [25.6, NB - 0.15], [SB + 0.4, SB + 3.4]]) q(-0.05, 0.05, a, b, WHITE);
      // where it meets Station Road: the lane carried across the pavement, give way lines across the way out, and the
      // triangle before them (its wide end by the lines, its point back at whoever is coming, as the sign's is)
      { const B = sb('bot', 'tarmac'), a = BW(-HW, 15), b = BW(HW, 15), c = BW(HW, 17.5), d = BW(-HW, 17.5); B.quad([a.x, 0.055, a.z], [b.x, 0.055, b.z], [c.x, 0.055, c.z], [d.x, 0.055, d.z], 0xffffff, [-HW / 4, 15 / 4, HW / 4, 17.5 / 4]); }
      for (const lf of [15.35, 15.8]) for (let x = 0.15; x < HW - 0.2; x += 0.9) q(x, Math.min(x + 0.6, HW - 0.1), lf - 0.1, lf + 0.1, WHITE, 0.065);
      for (let k = 0; k < 6; k++) {
        const fa = 18.3 + k * 0.625, fb = fa + 0.625, wa = 0.625 * (1 - k / 6), wb = 0.625 * (1 - (k + 1) / 6), a = BW(1.3 - wa, fa), b = BW(1.3 + wa, fa), c = BW(1.3 + wb, fb), d = BW(1.3 - wb, fb);
        MB.quad([a.x, 0.05, a.z], [b.x, 0.05, b.z], [c.x, 0.05, c.z], [d.x, 0.05, d.z], WHITE);
      }
      const bumps = new T.MeshLambertMaterial({ map: blisters(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      for (const sx of [-1, 1]) { const g = new T.PlaneGeometry(1.2, 1.2); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, bumps), c = BW(sx * (HW + 0.75), 15.65); m.position.set(c.x, 0.056, c.z); m.receiveShadow = true; m.name = 'DROPPED KERB'; scene.add(m); }
      // the lights, and the box that runs them
      const n = BW(-(HW + 0.8), NB + 0.25), s2 = BW(HW + 0.8, SB - 0.25);
      shuttle(trafficSignal(scene, 'bot', n.x, botH(-(HW + 0.8), NB + 0.25), n.z, 0), trafficSignal(scene, 'bot', s2.x, botH(HW + 0.8, SB - 0.25), s2.z, Math.PI), 12, 4);
      { const F = bf(-(HW + 2.2), NB - 1.4), L2 = sb('bot', 'lam'); bx(L2, F, 0.55, 0.1, 1.0, 0, 0.05, 0, 0x9a9890); bx(L2, F, 0.45, 1.2, 0.9, 0, 0.7, 0, 0x55625a); bx(L2, F, 0.46, 0.05, 0.91, 0, 1.32, 0, 0x4a554e);
        colBox(F, 0, 0.55, 1.35, 1.0, 0, 0.67, 0, { kind: 'wall', name: 'SIGNAL CABINET' }); }
      // the signs, each on the nearside of its way in
      for (const [lx, lf, yaw, tex, h] of [[-(HW + PT + 1.0), 20.8, Math.PI, warnSign('signals'), 0.77], [-(HW + PT + 1.0), NB - 2.8, Math.PI, humpBridgeSign(), 1.42], [HW + PT + 1.0, SB + 3.4, 0, humpBridgeSign(), 1.42]]) {
        const sp = BW(lx, lf); signPost(scene, sp.x, botH(lx, lf), sp.z, yaw, tex, 0.85, h, h > 1 ? 1.5 : 1.6, { name: h > 1 ? 'HUMP BRIDGE SIGN' : 'SIGNALS SIGN' });
      }
    }
    // the river's name on the parapet
    {
      const np = BW(-(HW + PT + 0.02), RL - 3.2), plate = new T.Mesh(new T.PlaneGeometry(1.2, 0.3), new T.MeshLambertMaterial({ map: plainSign(['RIVER GRUMBLE'], { w: 256, h: 64, bg: '#f2f2ee', fg: '#111', border: '#111', size: 38 }) }));
      plate.position.set(np.x, deck(RL - 3.2) + 0.55, np.z); plate.rotation.y = Math.PI / 2; scene.add(plate); }
    // the milk, on the ridge
    { const m = BW(0, RL); W.pickups.push({ k: 'milk', x: m.x, y: RISE + 0.95, z: m.z, reach: 1.5, list: 'plain' }); }
    // the ford: a depth gauge in the water and a sign on the bank
    { const g = BW(RIVER.fordX + RIVER.fordHalf + 0.6, RL - 1.2);
      const post = new T.Mesh(GEO.box, new T.MeshLambertMaterial({ map: TX.gauge })); post.scale.set(0.16, 1.6, 0.16); post.position.set(g.x, WATER + 0.55, g.z); post.castShadow = true; scene.add(post);
      const sp = BW(RIVER.fordX - 3.6, RL - RH - RB - 1.2); signPost(scene, sp.x, 0, sp.z, Math.PI, plainSign(['FORD'], { w: 160, h: 90, bg: '#f2f2ee', fg: '#16161a', border: '#16161a' }), 0.8, 0.45, 1.3, { name: 'FORD SIGN' });
    }
    // reeds along both banks, at the water's edge, keeping clear of the bridge and the ford
    for (let k = 0; k < 90; k++) {
      const lx = BOT.lx0 + 4 + r() * (BOT.lx1 - BOT.lx0 - 8), lf = RL + (k % 2 ? 1 : -1) * (RH + 0.3 + r() * 1.2);
      if (Math.abs(lx) < HW + PT + 0.6 || Math.abs(lx - RIVER.fordX) < RIVER.fordHalf + RIVER.fordBank) continue;
      const p = BW(lx, lf), h = botH(lx, lf);
      for (let j = 0; j < 3; j++) L.add(GEO.cone8, M(p.x + (r() - 0.5) * 0.5, h + 0.5, p.z + (r() - 0.5) * 0.5, 0, 0, 0, 0.08, 1.0 + r() * 0.4, 0.08), 0x6f8a3a);
    }
    // 13, 14. (no lily pads: they are for still water.) A trolley somebody has dumped in the river, nose down, as there always is
    { const dumped = makeTrolley('dave').root, p = BW(-9.5, RL + 1.2); dumped.position.set(p.x, WATER - 0.55, p.z); dumped.rotation.set(0.55, 2.4, 0.35); DECOR.add(dumped, 'bottom'); }
    const sp = BW(-12, RL - RH - RB - 2.4); signPost(scene, sp.x, 0, sp.z, Math.PI, plainSign(['PLEASE DO NOT', 'FEED THE DUCKS', 'BREAD'], { w: 192, h: 150, bg: '#f2f2ee', fg: '#1f5a36', border: '#1f5a36' }), 0.9, 0.7, 1.2, { name: 'DUCK SIGN' });
    const pc = BW(POND.lx, POND.lf);
    W.pond = { x: pc.x, z: pc.z, rx: POND.rx, rz: POND.rz, water: WATER, band: true };
    W.ducks = []; for (let k = 0; k < 9; k++) { const lx = -40 + r() * 80, lf = RL + (r() - 0.5) * 4; if (Math.abs(lx) < HW + 2) continue; W.ducks.push({ lx, lf, drake: k % 3 !== 0 }); }
  }
  // Tuck Station Road behind brick bridges where the bus enters and leaves.
  const brick = sb('bot', 'brick');
  for (const side of [-1, 1]) {
    const dock = bf(side * 45, 10);
    for (const lf of [-5.7, 5.7]) {
      tbox(brick, dock, 6, 5, 1.6, 0, 2.5, lf, 0xffffff);
      colBox(dock, 0, 6, 5, 1.6, 0, 2.5, lf, { kind: 'wall', name: 'RAILWAY BRIDGE' });
    }
    tbox(brick, dock, 6, 0.65, 13, 0, 5.325, 0, 0xffffff);
    bx(L, dock, 0.3, 5, 10, side * 2.8, 2.5, 0, 0x323238);
    colBox(dock, 0, 0.3, 7, 10, side * 2.8, 3.3, 0, { kind: 'wall', name: 'RAILWAY BRIDGE' });
  }
  paint(scene, bf(20.5, 109 - 0.13), 'Mr Chad', 80, 60, 0.035, 0, 1.38, 0, 0, chadArt, '#ecebe2');
  const fence = (lx0, lf0, lx1, lf1) => { const a = BW(lx0, lf0), b = BW(lx1, lf1), len = Math.hypot(b.x - a.x, b.z - a.z), cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, yaw = Math.atan2(b.x - a.x, b.z - a.z), F = frame(cx, 0, cz, yaw); tbox(sb('bot', 'hedge'), F, 1.4, 4.35, len, 0, 2.17, 0, 0xffffff, 1.2); staticBox(cx, 2.17, cz, 0.7, 2.175, len / 2, yaw, { kind: 'hedge', name: 'HEDGE' }); };
  fence(BOT.lx0 + 1, 16, BOT.lx0 + 1, BOT.lf1 - 1); fence(BOT.lx1 - 1, 16, BOT.lx1 - 1, BOT.lf1 - 1); fence(BOT.lx0 + 1, BOT.lf1 - 1, BOT.lx1 - 1, BOT.lf1 - 1);
  const edge = (lx0, lx1) => { const a = BW(lx0, BOT.lf0 + 0.3), b = BW(lx1, BOT.lf0 + 0.3), len = Math.abs(b.x - a.x), cx = (a.x + b.x) / 2; tbox(brick, frame(cx, 0, a.z, Math.PI / 2), 0.3, 1.0, len, 0, 0.5, 0, 0xffffff); staticBox(cx, 0.5, a.z, len / 2, 0.5, 0.15, 0, { kind: 'wall', name: 'WALL' }); };
  edge(BOT.lx0 + 1, -10.5); edge(10.5, BOT.lx1 - 1);
}

// ---------------- shopping placement ----------------
function placePickups() {
  // The remaining shopping, placed on the hill.
  const add = (k, x, y, z) => W.pickups.push({ k, x, y, z, list: 'plain' }); // (list: a spot on the shopping list, what goes on it chosen afresh each run)
  { const p = P(136, -1.04, 1.17); add('loo', p.x, p.y, p.z); } // road hump on the hill
  { const S = SKIP, c = P(S.s + S.len / 2, S.d), g = (prof(S.s + S.len / 2 + 1, S.d) - prof(S.s + S.len / 2 - 1, S.d)) / 2, p = wp(frame(c.x, c.y, c.z, -c.th, Math.atan(g)), 0, S.h + 0.5, S.len / 2 - 0.3); add('tampons', p.x, p.y, p.z); } // over the top of the boards, at the rim of the skip
  // pineapple: on the roundabout island (placed with the island); sausage roll: off the car transporter (extras)
  // And something from the middle aisle, which is in the shop: outside Harrisons, by the way in, behind where you start.
  W.pickups.push({ k: 'gnome', x: 4.6, y: TOP.y + 0.95, z: 57.6, reach: 1.25 });
}

// ---------------- pedestrians ----------------
function placePeds() {
  W.peds.push({ kind: 'lollipop', s: 181, d: -1.8 });
  // Two glaziers carrying a pane of glass across the right-hand lane near the bottom, one either end of it.
  const G = W.glass = { s: 692, d: 1.9, y: 1.12, w: 2.0, h: 1.3 };
  W.peds.push({ kind: 'glazier', s: G.s, d: G.d - G.w / 2 - 0.6, face: 1, glass: true }, { kind: 'glazier2', s: G.s, d: G.d + G.w / 2 + 0.6, face: -1, glass: true });
}

function clearBinSites() {
  const posts = W.wobblers.map(w => w.obj.position);
  posts.push(...W.posts);
  W.dyn = W.dyn.filter(prop => prop.type !== 'bin' ||
    posts.every(post => (post.x - prop.x) ** 2 + (post.z - prop.z) ** 2 > 0.58 ** 2));
}

// ============ billboards ============
// 48-sheet posters on the end walls of the first two houses, which look straight up at the car park, so they are the
// first thing seen on every run, and on the end of the pub. All Dan's own.
// (draw: either a function that paints the poster on a canvas, or the address of a picture of one)
function billboard(scene, s, side, draw, name) {
  const R = roadAt(s, {}), d = side * (R.w + 6.2), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d) - 0.01;
  const yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw), L = sb(chunkOf(s), 'lam');
  // (the end wall that looks up the hill is the house's -x side on the left of the road and its +x side on the right)
  const sx = side < 0 ? -1 : 1, wall = sx * 5.05 / 2, bw = 6.0, bh = 3.0, cz = -4.2, cy0 = 3.55;
  bx(L, F, 0.14, bh + 0.32, bw + 0.32, wall + sx * 0.07, cy0, cz, 0x1d2621); // the frame
  for (const dz of [-1.9, 1.9]) { // and a lamp on an arm at each end of the top, as they have
    bx(L, F, 0.7, 0.06, 0.06, wall + sx * 0.4, cy0 + bh / 2 + 0.3, cz + dz, 0x2a2e33);
    bx(L, F, 0.26, 0.12, 0.4, wall + sx * 0.75, cy0 + bh / 2 + 0.27, cz + dz, 0x2a2e33);
    W.lamps.push({ at: wp(F, wall + sx * 0.75, cy0 + bh / 2 + 0.2, cz + dz), yaw: Math.atan2(F.elements[8], F.elements[10]), w: 0.26, d: 0.4, pool: 0 });
  }
  let tex;
  if (typeof draw === 'string') { // (a picture: fetched as part of loading the level, so it is up before the game starts)
    tex = new T.Texture(); tex.anisotropy = 8;
    W.loads.push(new T.ImageLoader().loadAsync(draw).then(img => { tex.image = img; tex.needsUpdate = true; }).catch(e => console.warn('Billboard picture missing', draw, e)));
  } else tex = signTex(1024, 512, draw);
  const m = new T.Mesh(new T.PlaneGeometry(bw, bh), new T.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
  m.name = name; m.applyMatrix4(FM(F, wall + sx * 0.15, cy0, cz, 0, sx * Math.PI / 2, 0)); m.userData.lit = 0.75; scene.add(m);
}
// A flock of pigeons going round and round over the terraces near the zebra crossing. One mesh for the lot: each
// bird is a few triangles whose corners are moved every frame, so the flapping costs one draw call.
function pigeons(scene) {
  const N = 6, R = roadAt(176, {}), base = { x: R.x, y: prof(176, 0) + 15, z: R.z };
  // (a bit bigger than life, so they read as birds from the road)
  const BODY = [[0, 0, 0.27], [0, 0.03, -0.3], [0, 0.1, 0], [0, -0.09, 0], [-0.1, 0, 0], [0.1, 0, 0]]; // nose, tail, top, bottom, left, right
  const BTRI = [[0, 2, 5], [0, 4, 2], [0, 3, 4], [0, 5, 3], [1, 5, 2], [1, 2, 4], [1, 4, 3], [1, 3, 5]];
  const V = 12, pos = new Float32Array(N * V * 3), col = [], idx = [];
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < 6; k++) col.push(0.48, 0.5, 0.56); for (let k = 0; k < 6; k++) col.push(0.6, 0.62, 0.68);
    for (const t of BTRI) idx.push(i * V + t[0], i * V + t[1], i * V + t[2]);
    idx.push(i * V + 6, i * V + 7, i * V + 8, i * V + 9, i * V + 11, i * V + 10); // the two wings
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.boundingSphere = new T.Sphere(new T.Vector3(base.x, base.y, base.z), 60);
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); m.frustumCulled = false; m.userData.animated = true; m.name = 'PIGEONS'; scene.add(m);
  W.pigeons = { mesh: m, n: N, base, body: BODY, phase: Array.from({ length: N }, (_, i) => i * 1.1 + 0.3 * Math.sin(i)) };
}
function billboards(scene) {
  billboard(scene, 8 + 2.6, -1, 'game-v2/unfinished.webp?v=weather2', 'UNFINISHED PROJECTS BILLBOARD');
  billboard(scene, 8 + 2.6, 1, 'game-v2/buy.webp?v=weather2', 'BUY SOMETHING BILLBOARD');
  // and a third on the end of the pub, the first thing seen coming out of the roundabout
  billboard(scene, 490 + 2.6, 1, 'game-v2/notcare.webp?v=weather2', 'DO NOT CARE BILLBOARD');
}

export function buildScenery(scene) {
  W.dyn = []; W.peds = []; W.wobblers = []; W.cars = []; W.loads = []; // (loads: pictures still on their way; the level waits for them)
  topScenery(scene);
  terraces(scene);
  billboards(scene);
  pigeons(scene);
  street(scene);
  parkedCars(scene);
  roadworks(scene);
  plankAndSkip(scene);
  backKickers(scene);
  roundabout(scene);
  greens(scene);
  bottomScenery(scene);
  placePickups();
  placePeds();
  clearBinSites();
  DECOR.flush(scene);
}
