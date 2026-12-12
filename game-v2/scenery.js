import { C } from './core.js?v=dave10';
import { TAU, clamp, sstep, rng, pick, Batch, GEO, M, FM, frame, bx, cy, seg, Baker } from './util.js?v=dave10';
const DECOR = new Baker();
import { addRamp, rampPower, signPost } from './course.js?v=dave10';
import { TX, ctex, signTex, plainSign, limitSign, warnSign, giveWay, chevron, cameraSign, fascia, textFit, crownMark } from './textures.js?v=dave10';
import { W, RA_S, RA_ENTRY, ZEBRA_S, S_END, roadAt, prof, P, hasHouse, sb, chunkOf, staticBox, staticCyl, staticHull, staticMeshCol, mats, yawTo, TOP, POND, botToWorld, botH, BOT } from './world.js?v=dave10';
import { makeTrolley, makeCar } from './models.js?v=dave10';
const T = C.T;
const _v = new T.Vector3();
const tp = (F, x, y, z) => { _v.set(x, y, z); if (F) _v.applyMatrix4(F); return [_v.x, _v.y, _v.z]; };
const wp = (F, x, y, z) => { const v = new T.Vector3(x, y, z); if (F) v.applyMatrix4(F); return v; };
// textured box with world-scaled UVs (tile metres per texture repeat)
export function tbox(B, F, w, h, d, cx, cy, cz, color = 0xffffff, tile = 1.2, noBottom = true) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2, t = tile;
  B.quad(tp(F, x0, y0, z1), tp(F, x1, y0, z1), tp(F, x1, y1, z1), tp(F, x0, y1, z1), color, [x0 / t, y0 / t, x1 / t, y1 / t]);
  B.quad(tp(F, x1, y0, z0), tp(F, x0, y0, z0), tp(F, x0, y1, z0), tp(F, x1, y1, z0), color, [x1 / t, y0 / t, x0 / t, y1 / t]);
  B.quad(tp(F, x0, y0, z0), tp(F, x0, y0, z1), tp(F, x0, y1, z1), tp(F, x0, y1, z0), color, [z0 / t, y0 / t, z1 / t, y1 / t]);
  B.quad(tp(F, x1, y0, z1), tp(F, x1, y0, z0), tp(F, x1, y1, z0), tp(F, x1, y1, z1), color, [z1 / t, y0 / t, z0 / t, y1 / t]);
  B.quad(tp(F, x0, y1, z1), tp(F, x1, y1, z1), tp(F, x1, y1, z0), tp(F, x0, y1, z0), color, [x0 / t, z1 / t, x1 / t, z0 / t]);
}
// box collider in a frame
function colBox(F, yaw, w, h, d, cx, cy, cz, info, opts) { const c = wp(F, cx, cy, cz); return staticBox(c.x, c.y, c.z, w / 2, h / 2, d / 2, yaw, info, 0, 0, opts); }
function lampPost(s, side, chunk) {
  const R = roadAt(s, {}), d = side * (R.w + 0.45), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d);
  const B = sb(chunk, 'lam'), yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw);
  cy(B, F, 0.09, 6.2, 0, 3.1, 0, 0x8c9096, 8); cy(B, F, 0.13, 0.5, 0, 0.25, 0, 0x6a6e74, 8);
  bx(B, F, 0.08, 0.08, 1.2, 0, 6.15, 0.55, 0x8c9096); bx(B, F, 0.32, 0.12, 0.55, 0, 6.12, 1.15, 0x6a6e74); bx(B, F, 0.26, 0.03, 0.45, 0, 6.05, 1.15, 0xfff6d8);
  staticCyl(x, y + 3, z, 0.1, 3, { kind: 'pole', name: 'LAMP POST' });
  W.nearTargets.push({ x, z, r: 0.25, kind: 'LAMP POST' });
}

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
  // bay window (a shop or a pub has its own front instead, with nothing sticking out over the sign)
  if (!front) {
    tbox(WB, F, 2.2, 2.9 - (low + 0.4), 0.75, -1.15, (2.9 + low + 0.4) / 2, 0.375, tint, 1.2); // (from below the ground up to its roof)
    bx(L, F, 2.24, 0.1, 0.79, -1.15, 2.55, 0.38, 0xf2f2ee); // (and a lintel over the window)
    bx(L, F, 2.24, 0.12, 0.79, -1.15, 0.85, 0.38, 0xf2f2ee);
    G.quad(tp(F, -2.1, 0.95, 0.755), tp(F, -0.2, 0.95, 0.755), tp(F, -0.2, 2.45, 0.755), tp(F, -2.1, 2.45, 0.755), 0xffffff, [0, 0, 2, 1]);
    bx(L, F, 0.08, 1.5, 0.05, -1.15, 1.7, 0.77, 0xf2f2ee); bx(L, F, 2.0, 0.07, 0.05, -1.15, 2.0, 0.77, 0xf2f2ee);
    RF.add(GEO.wedge, FM(F, -1.15, 2.9, 0.45, 0, Math.PI, 0, 2.3, 0.45, 0.9), 0xffffff);
  } else {
    // one wide window with a panelled riser under it, in the colour of the woodwork
    const c = front.wood;
    bx(L, F, 2.9, 0.85, 0.14, -0.95, 0.42, 0.05, c); bx(L, F, 2.9, 0.12, 0.2, -0.95, 0.9, 0.08, c); bx(L, F, 2.9, 0.12, 0.16, -0.95, 2.52, 0.06, c);
    for (const x of [-2.35, -0.95, 0.45]) bx(L, F, 0.1, 1.6, 0.12, x, 1.7, 0.05, c);
    G.quad(tp(F, -2.3, 0.96, 0.075), tp(F, 0.4, 0.96, 0.075), tp(F, 0.4, 2.46, 0.075), tp(F, -2.3, 2.46, 0.075), 0xffffff, [0, 0, 3, 1]);
  }
  // front door with fanlight
  const dc = front ? front.wood : pick(r, DOORS); bx(L, F, 0.98, 2.15, 0.08, 1.45, 1.08, 0.02, dc); bx(L, F, 1.16, 2.5, 0.06, 1.45, 1.25, 0.0, 0xf2f2ee);
  G.quad(tp(F, 1.02, 2.2, 0.065), tp(F, 1.88, 2.2, 0.065), tp(F, 1.88, 2.45, 0.065), tp(F, 1.02, 2.45, 0.065), 0xffffff);
  bx(L, F, 0.05, 0.05, 0.05, 1.75, 1.05, 0.09, 0xd8b84a); bx(L, F, 1.3, 0.16, 0.45, 1.45, 0.0, 0.22, 0xbdb9ae);
  // upstairs windows
  for (const x of [-1.15, 1.45]) {
    bx(L, F, 1.2, 1.4, 0.1, x, 4.2, 0.02, 0xf2f2ee); G.quad(tp(F, x - 0.5, 3.6, 0.075), tp(F, x + 0.5, 3.6, 0.075), tp(F, x + 0.5, 4.8, 0.075), tp(F, x - 0.5, 4.8, 0.075), 0xffffff);
    bx(L, F, 0.06, 1.2, 0.04, x, 4.2, 0.09, 0xf2f2ee); bx(L, F, 1.3, 0.1, 0.18, x, 3.47, 0.08, 0xd8d4c8);
  }
  // collider for the body and bay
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
function frontGarden(F, yaw, chunk, style) {
  const wd = 5.2, gz = 4.0, L = sb(chunk, 'lam');
  // path to the front door
  const PV = sb(chunk, 'pave'); PV.quad(tp(F, 0.95, 0.02, gz), tp(F, 1.95, 0.02, gz), tp(F, 1.95, 0.02, 0.45), tp(F, 0.95, 0.02, 0.45), 0xffffff, [0, 0, 0.6, 2]);
  const seg2 = (x0, x1) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    if (style === 'wall') { tbox(sb(chunk, 'brick'), F, w, 0.96, 0.24, cx, 0.08, gz - 0.12, 0xffffff, 1.2); bx(L, F, w + 0.02, 0.07, 0.3, cx, 0.6, gz - 0.12, 0xc8c4b8); colBox(F, yaw, w, 1.04, 0.24, cx, 0.115, gz - 0.12, { kind: 'wall', name: 'GARDEN WALL' }); }
    else if (style === 'hedge') { tbox(sb(chunk, 'hedge'), F, w, 1.36, 0.7, cx, 0.315, gz - 0.38, 0xffffff, 1.0); colBox(F, yaw, w, 1.36, 0.7, cx, 0.315, gz - 0.38, { kind: 'hedge', name: 'HEDGE' }); }
    else {
      const a = wp(F, x0, 0, gz - 0.12), b = wp(F, x1, 0, gz - 0.12);
      const ya = W.groundY(a.x, a.z), yb = W.groundY(b.x, b.z);
      W.dyn.push({ type: 'picket', x: (a.x + b.x) / 2, y: (ya + yb) / 2 + 0.45,
        z: (a.z + b.z) / 2, yaw, roll: Math.atan2(yb - ya, w), w });
    }
  };
  seg2(-wd / 2, 0.9); seg2(2.0, wd / 2);
}
function terraces(scene) {
  const r = rng(42);
  for (const side of [-1, 1]) for (const [a, b] of W.houses[side < 0 ? 'L' : 'R']) {
    for (let s = a + 2.6, n = side < 0 ? 0 : 3; s < b - 2.5; s += 5.2, n++) {
      if (side < 0 && s > 486 && s < 492) { shopFront(scene, s, side); continue; }
      if (side > 0 && s > 492 && s < 503) { pubFront(scene, s, side); continue; }
      const R = roadAt(s, {}), d = side * (R.w + 6.2), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d) - 0.01;
      const yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw), chunk = chunkOf(s);
      house(F, yaw, r, chunk); frontGarden(F, yaw, chunk, GARDEN_FRONT[n % GARDEN_FRONT.length]);
    }
  }
}
function shopFront(scene, s, side) {
  const R = roadAt(s, {}), d = side * (R.w + 6.2), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d) - 0.01, yaw = yawTo(-side * R.rx, -side * R.rz), F = frame(x, y, z, yaw), chunk = chunkOf(s), r = rng(5);
  house(F, yaw, r, chunk, 'brickY', { wood: 0x1d3d8f });
  paint(scene, F, '10 FOOT', 64, 16, 0.055, -2.525 - 0.03, 4.5, -2.15, -Math.PI / 2, tagArt, '#d3dae0', 1); // on the end wall that looks up the hill, by the front corner where the road can see it
  const L = sb(chunk, 'lam');
  bx(L, F, 5.2, 0.9, 0.3, 0, 3.0, 0.2, 0x1d3d8f);
  const fm = new T.Mesh(new T.PlaneGeometry(5.0, 0.8), new T.MeshLambertMaterial({ map: fascia('COST-A-LOT', { bg: '#1d3d8f', fg: '#ffd21f', sub: 'NEWSAGENT · OFF LICENCE · LOTTERY' }) }));
  const fp = wp(F, 0, 3.0, 0.36); fm.position.copy(fp); fm.rotation.y = yaw; scene.add(fm);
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
  house(F, yaw, r, chunk, 'render', { wood: 0x1f3a2a });
  const L = sb(chunk, 'lam'); bx(L, F, 5.2, 0.7, 0.2, 0, 3.0, 0.12, 0x1f3a2a);
  const board = first ? fascia('THE BAG FOR LIFE', { bg: '#1f3a2a', fg: '#e8d8a8', size: 52 }) : fascia('FREE HOUSE · HOT PIES · QUIZ THURS', { bg: '#1f3a2a', fg: '#e8d8a8', size: 34 });
  const fm = new T.Mesh(new T.PlaneGeometry(5.0, 0.62), new T.MeshLambertMaterial({ map: board }));
  fm.position.copy(wp(F, 0, 3.0, 0.23)); fm.rotation.y = yaw; scene.add(fm);
  if (!first) { // the hanging sign, at the far end so it never hangs in front of the name: a bag for life, in oils
    const hp = wp(F, -2.3, 3.4, 1.0);
    const tex = signTex(128, 160, (g, w, h) => {
      g.fillStyle = '#1f3a2a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8b84a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#e8762a'; g.beginPath(); g.moveTo(34, 62); g.lineTo(94, 62); g.lineTo(102, 118); g.lineTo(26, 118); g.closePath(); g.fill();
      g.strokeStyle = '#e8762a'; g.lineWidth = 5; g.beginPath(); g.moveTo(48, 62); g.quadraticCurveTo(50, 40, 64, 40); g.quadraticCurveTo(78, 40, 80, 62); g.stroke();
      g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(64, 90, 13, 0, 7); g.fill(); g.fillStyle = '#e8762a'; g.font = '700 20px "Barlow Condensed",Arial'; g.textAlign = 'center'; g.fillText('5p', 64, 97);
      g.fillStyle = '#e8d8a8'; g.font = '700 19px "Barlow Condensed",Arial'; g.fillText('THE BAG', 64, 31); g.fillText('FOR LIFE', 64, 144);
    });
    const hs = new T.Mesh(new T.PlaneGeometry(0.8, 1.0), new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide })); hs.position.copy(hp); hs.rotation.y = yaw + Math.PI / 2; scene.add(hs);
    bx(L, F, 0.06, 0.06, 1.1, -2.3, 4.0, 0.55, 0x1c1c1e);
  }
  for (const px of [-1.4, 0.6]) { const p = wp(F, px, 0.0, 2.4); const T2 = frame(p.x, p.y, p.z, yaw); bx(L, T2, 1.6, 0.06, 0.7, 0, 0.74, 0, 0x9b7148); bx(L, T2, 1.6, 0.05, 0.28, 0, 0.45, 0.55, 0x9b7148); bx(L, T2, 1.6, 0.05, 0.28, 0, 0.45, -0.55, 0x9b7148); for (const sx of [-0.7, 0.7]) bx(L, T2, 0.06, 0.74, 1.3, sx, 0.37, 0, 0x7a5a3a); staticBox(p.x, p.y + 0.4, p.z, 0.8, 0.4, 0.7, yaw, { kind: 'wall', name: 'PICNIC BENCH' }); }
}

// ---------------- street furniture ----------------
function street(scene) {
  for (let s = 18, k = 0; s < 770; s += 34, k++) { if (Math.abs(s - RA_S) < 22) continue; lampPost(s, k % 2 ? 1 : -1, chunkOf(s)); }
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
    W.nearTargets.push({ x, z, r: 0.2, kind: 'BELISHA BEACON' });
  }
  const S = (s, side, tex, w, h, postH, opts = {}) => { const R = roadAt(s, {}), d = side * (R.w + (opts.off || 0.5)), x = R.x + R.rx * d, z = R.z + R.rz * d, y = prof(s, d); const yaw = yawTo(-R.fx, -R.fz) + (opts.turn || 0); return signPost(scene, x, y, z, yaw + Math.PI, tex, w, h, postH, opts); };
  const L30 = limitSign(30);
  S(10, -1, L30, 0.75, 0.75, 2.2, { name: '30 SIGN' }); S(10, 1, L30, 0.75, 0.75, 2.2, { name: '30 SIGN' }); S(498, -1, L30, 0.75, 0.75, 2.2, { name: '30 SIGN' });
  S(52, -1, warnSign('humps'), 0.8, 0.72, 2.0, { name: 'HUMPS SIGN' }); S(146, -1, warnSign('children'), 0.85, 0.77, 2.0, { name: 'SCHOOL SIGN' });
  S(202, -1, warnSign('works'), 0.85, 0.77, 1.6, { name: 'ROADWORKS SIGN' });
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
  W.nearTargets.push({ x, z, r: car.L / 2, kind: name, box: { hx: car.W / 2, hz: car.L / 2, yaw } });
}
function parkedCars(scene) {
  const r = rng(23), kinds = ['hatch', 'hatch', 'estate', 'hatch', 'van'];
  // Left kerb, out of crossing controls and clear of each jump's run-up and landing
  // (nothing for 80 m after the car transporter, which launches you down this side).
  for (const s of [47, 58, 87, 101, 113, 124, 212, 306, 467, 489, 504, 533, 546, 575, 704, 718, 731]) {
    const kind = s === 467 ? 'hatch' : pick(r, kinds);
    const car = makeCar(kind, s === 467 ? 0xf2c81f : kind === 'van' ? 0xf2f2ee : null, Math.floor(r() * 1e6));
    const road = roadAt(s, {}), centre = P(s, -(road.w - car.W / 2 - 0.23));
    placeParkedCar(scene, car, centre.x, centre.z, -road.th, C.world.groundY, kind === 'van' ? 'WHITE VAN' : 'PARKED CAR');
  }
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
  // Two signal heads face their respective approaches on the nearside kerb.
  for (const [s, side] of [[220, -1], [292, 1]]) {
    const R = roadAt(s, {}), p = P(s, side * (R.w + 0.75));
    const yaw = -R.th + (side > 0 ? Math.PI : 0), L = sb(chunkOf(s), 'lam'), F = frame(p.x, p.y, p.z, yaw);
    cy(L, F, 0.05, 2.4, 0, 1.2, 0, 0x2a2a2a); bx(L, F, 0.3, 0.8, 0.25, 0, 2.6, 0, 0x2a2a2a);
    bx(L, F, 0.5, 0.15, 0.5, 0, 0.075, 0, 0xf2c81f);
    for (const [i, color] of [0xe82a27, 0xeebf26, 0x39ef65].entries()) {
      const lit = i === (side < 0 ? 2 : 0);
      cy(L, F, 0.092, 0.025, 0, 2.84 - i * 0.24, 0.133, lit ? color : 0x434343, 12, Math.PI / 2);
    }
    colBox(F, yaw, 0.5, 0.15, 0.5, 0, 0.075, 0, { kind: 'wall', name: 'SIGNAL BASE' });
    staticCyl(p.x, p.y + 1.2, p.z, 0.05, 1.2, { kind: 'pole', name: 'TRAFFIC LIGHTS' });
  }
}

// ---------------- the pillar box ----------------
// The ordinary round kind, the 1879 pattern that is on every other corner: 1.63 m to the top of the cap and 0.39 m
// through, on a black foot, with an overhanging cap and the slot under it, and a door with the cipher, POST OFFICE
// and a white plate of collection times. (yaw: the way its door faces, measured from north, which here is up the hill.)
const PB_RED = 0xcf1f25, PB_BLACK = 0x17181a;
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
  staticCyl(x, y + 0.82, z, 0.22, 0.82, { kind: 'pole', name: 'POST BOX' }); W.nearTargets.push({ x, z, r: 0.34, kind: 'POST BOX' });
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
  const pos = [], idx = [], heapG = new Batch();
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
const HILL_RAMP = { s: 690, d: 2.2, width: 2.4, length: 5.2, height: 1.15, lip: 24 };
function hillRamp(scene) {
  const c = P(HILL_RAMP.s, HILL_RAMP.d), grade = (prof(HILL_RAMP.s + 1, HILL_RAMP.d) - prof(HILL_RAMP.s - 1, HILL_RAMP.d)) / 2;
  addRamp(scene, c, c.th, HILL_RAMP.width, HILL_RAMP.length, HILL_RAMP.height, 'wood', 'PLANK RAMP', HILL_RAMP.lip, grade, sb(chunkOf(HILL_RAMP.s), 'wood'));
}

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
  W.roundabout = { x: c.x, z: c.z, r: R0, top: base + 0.16 + top };
  // pickups on the island
  W.pickups.push({ k: 'pineapple', x: c.x, y: base + KH + top + 0.97, z: c.z, list: 'bargain' });
}
// green spaces around the roundabout and the allotments
function greens(scene) {
  const r = rng(17);
  // (skip: one that would stand in the way is left out, but takes its share of the random numbers, so the others don't move)
  const tree = (x, z, s = 1, skip = false) => { if (skip) { for (let k = 0; k < 36; k++) r(); return; } const y = C.world.groundY(x, z), L = sb(chunkOf(locS(x, z)), 'lam'); cy(L, null, 0.18 * s, 3 * s, x, y + 1.5 * s, z, 0x6a5038, 6); for (let k = 0; k < 4; k++) L.add(GEO.ico, M(x + (r() - 0.5) * 1.6 * s, y + (3.2 + r() * 1.6) * s, z + (r() - 0.5) * 1.6 * s, r(), r(), 0, (1.4 + r() * 0.8) * s, (1.2 + r() * 0.6) * s, (1.4 + r() * 0.8) * s), pick(r, [0x4c7a35, 0x5a8a3e, 0x3f6a2e, 0x6a9a44])); staticCyl(x, y + 1.5 * s, z, 0.18 * s, 1.5 * s, { kind: 'pole', name: 'TREE' }); W.nearTargets.push({ x, z, r: 0.35, kind: 'TREE' }); };
  for (const side of [-1, 1]) for (let s = 378; s < 484; s += 9 + r() * 6) { const R = roadAt(s, {}); if (Math.abs(s - RA_S) < 8) continue; const d = side * (R.w + 6 + r() * 6); const p = P(s, d); tree(p.x, p.z, 0.9 + r() * 0.4, Math.abs(Math.abs(d) - BACK_D) < 2.9 && s < 440); }
  // boundary hedges on the green
  // (it begins a little way on from the ends of the terraces, leaving the runs behind the houses a way out onto the green)
  // (each one a single clipped hedge following the line of the road round the bend, not a row of blocks; what you
  // run into is still a row of boxes, which nobody can see)
  for (const side of [-1, 1]) { hedgeRun(side, 404, 488, 14.5, 1.2, 1.6, 41); for (let s = 406; s < 486; s += 4) { const R = roadAt(s, {}), d = side * (R.w + 14.5), p = P(s, d), yaw = -R.th; staticBox(p.x, p.y + 0.8, p.z, 0.6, 0.8, 2.1, yaw, { kind: 'hedge', name: 'HEDGE' }); } }
  hedgeRun(1, 296, 378, 6.2, 0.8, 1.3, 43); for (let s = 298; s < 376; s += 4) { const R = roadAt(s, {}), d = R.w + 6.2, p = P(s, d), yaw = -R.th; staticBox(p.x, p.y + 0.65, p.z, 0.4, 0.65, 2.1, yaw, { kind: 'hedge', name: 'HEDGE' }); }
  // Allotment sheds sit behind the hedge.
  for (let s = 306; s < 370; s += 16) {
    const p = P(s, 13), yaw = -p.th + (r() - 0.5) * 0.3, F = frame(p.x, p.y, p.z, yaw), L = sb(chunkOf(s), 'lam');
    bx(L, F, 2.2, 2, 1.8, 0, 1, 0, pick(r, [0x6a8a5a, 0x7a5a3a, 0x5a6a8a]));
    L.add(GEO.prism, FM(F, 0, 2, 0, 0, 0, 0, 2.4, 0.6, 2), 0x3a3a3e);
    colBox(F, yaw, 2.2, 2, 1.8, 0, 1, 0, { kind: 'wall', name: 'ALLOTMENT SHED' });
    for (let k = 0; k < 3; k++) bx(L, F, 0.5, 0.25, 5, 1.75 + k * 0.9, 0.12, 0, k % 2 ? 0x5a8a3e : 0x6a5038); // (beds: kept clear of the strip along the fence, which is a way through)
  }
  // bus shelter, phone box, post box and benches on the green
  { const R = roadAt(404, {}); busShelter(scene, P(404, R.w + 3.2), yawTo(R.rx, R.rz), 'mid'); }
  // the phone box, which is the village library now (nobody has rung anybody from it for years), and the pillar box
  { const R = roadAt(455, {}), p = P(455, -(R.w + 4.5)); libraryBox(scene, p.x, p.y, p.z, Math.atan2(R.rx, R.rz), 'ra'); }
  { const R = roadAt(440, {}), p = P(440, -(R.w + 2.0)); pillarBox(scene, p.x, p.y, p.z, Math.atan2(R.rx, R.rz), 'ra'); }
  for (const [s, d] of [[392, 9], [448, 9], [430, -10]]) { const R = roadAt(s, {}), p = P(s, Math.sign(d) * (R.w + Math.abs(d) - 3.6)), F = frame(p.x, p.y, p.z, yawTo(-Math.sign(d) * R.rx, -Math.sign(d) * R.rz)), L = sb('ra', 'lam'); bx(L, F, 1.8, 0.06, 0.45, 0, 0.45, 0, 0x9b7148); bx(L, F, 1.8, 0.45, 0.06, 0, 0.7, -0.22, 0x9b7148); for (const sx of [-0.8, 0.8]) bx(L, F, 0.06, 0.45, 0.45, sx, 0.22, 0, 0x2a2a2e); staticBox(p.x, p.y + 0.45, p.z, 0.9, 0.45, 0.25, yawTo(-Math.sign(d) * R.rx, -Math.sign(d) * R.rz), { kind: 'wall', name: 'BENCH' }); }
  { const R = roadAt(462, {}), p = P(462, R.w + 6); signPost(scene, p.x, p.y, p.z, yawTo(R.rx, R.rz) + Math.PI, plainSign(['NO BALL GAMES', ['By order of Grumbleton Council', 18]], { w: 256, h: 110, bg: '#f2f2ee', fg: '#111', border: '#2a6a3a' }), 1.2, 0.52, 1.4, { name: 'NO BALL GAMES SIGN' }); }
}
function locS(x, z) { const L = (C.world && C.world.locate) ? C.world.locate(x, z, {}) : { s: 0 }; return L.s; }
function busShelter(scene, at, yaw, chunk) {
  const F = frame(at.x, at.y, at.z, yaw), L = sb(chunk, 'lam'), G = sb(chunk, 'glass');
  for (const sx of [-1.6, 1.6]) for (const sz of [-0.6, 0.6]) bx(L, F, 0.08, 2.3, 0.08, sx, 1.15, sz, 0x2a2a2e);
  bx(L, F, 3.5, 0.1, 1.5, 0, 2.35, 0, 0x2a2a2e);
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
  const y = TOP.y, L = sb('top', 'lam'), G = sb('top', 'glass');
  // store
  const sF = frame(0, y, 74, 0);
  tbox(sb('top', 'render'), sF, 64, 9, 24, 0, 4.5, 0, 0xf2efe6, 1.5);
  bx(L, sF, 64.4, 1.8, 0.4, 0, 8.0, -12.2, 0x0c5a37); bx(L, sF, 64.4, 0.5, 0.42, 0, 9.3, -12.2, 0xffd21f);
  G.quad(tp(sF, 10, 0, -12.05), tp(sF, -10, 0, -12.05), tp(sF, -10, 4.2, -12.05), tp(sF, 10, 4.2, -12.05), 0xffffff, [0, 0, 8, 1.6]);
  bx(L, sF, 22, 0.3, 4, 0, 4.6, -14, 0xd8d4c8); for (const sx of [-10.5, 10.5]) cy(L, sF, 0.12, 4.5, sx, 2.25, -15.8, 0xf2f2ee, 8);
  const fm = new T.Mesh(new T.PlaneGeometry(26, 2.6), new T.MeshBasicMaterial({ map: fascia('HARRISONS', { bg: '#0c5a37', fg: '#ffd21f', w: 512, h: 64, size: 50 }) }));
  fm.position.set(0, y + 8.0, 74 - 12.45); fm.rotation.y = Math.PI; scene.add(fm);
  staticBox(0, y + 4.5, 74, 32, 4.5, 12, 0, { kind: 'house', name: 'HARRISONS' });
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
  signPost(scene, -5.4, y, 3.2, Math.PI, plainSign(['TROLLEYS MUST NOT', 'BE TAKEN BEYOND', 'THIS POINT'], { w: 256, h: 150, bg: '#ffffff', fg: '#c81e1e', border: '#c81e1e' }), 1.4, 0.82, 1.2, { name: 'TROLLEY WARNING SIGN', twin: true });
  signPost(scene, 6.0, y, 3.2, Math.PI, plainSign(['WHEEL LOCK', 'ZONE', ['(currently broken)', 22]], { w: 192, h: 150, bg: '#ffd21f', fg: '#111', border: '#111' }), 0.9, 0.7, 1.4, { name: 'WHEEL LOCK SIGN' });
  // car park furniture: lamps, recycling, a few cars, boundary wall
  for (const [x, z] of [[-24, 10], [24, 10], [-24, 40], [24, 40], [0, 44]]) { cy(L, null, 0.1, 7, x, y + 3.5, z, 0x8c9096); bx(L, null, 0.6, 0.15, 0.3, x, y + 7, z, 0x6a6e74); staticCyl(x, y + 3.5, z, 0.12, 3.5, { kind: 'pole', name: 'LAMP POST' }); }
  // a crow on the lamp nearest the start, watching
  { const cr = new Batch(); cr.add(GEO.sph, M(0, 0, 0, 0, 0, 0, 0.12, 0.1, 0.2), 0x111114); cr.add(GEO.sph, M(0, 0.1, -0.15, 0, 0, 0, 0.07, 0.07, 0.07), 0x111114); cr.add(GEO.cone8, M(0, 0.09, -0.24, -Math.PI / 2, 0, 0, 0.025, 0.08, 0.025), 0x2a2a2a); cr.add(GEO.box, M(0, 0.02, 0.2, 0.3, 0, 0, 0.1, 0.02, 0.16), 0x111114); const crow = new T.Mesh(cr.geometry(), mats().lam); crow.position.set(0, y + 7.25, 44); crow.rotation.y = Math.PI; scene.add(crow); W.crow = crow; }
  for (const [x, z, c] of [[16, 70, 0x2a6a3a], [18.5, 70, 0x2a4aa0], [21, 70, 0x8a8a8a]]) { L.add(GEO.sph, M(x, y + 1.1, z - 12, 0, 0, 0, 1.1, 1.2, 1.1), c); L.add(GEO.box, M(x, y + 0.4, z - 12, 0, 0, 0, 2.0, 0.8, 2.0), c); staticBox(x, y + 0.9, z - 12, 1.0, 0.9, 1.0, 0, { kind: 'wall', name: 'BOTTLE BANK' }); }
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
  const L = sb('bot', 'lam'), G = sb('bot', 'glass'), r = rng(55);
  const BW = (lx, lf) => botToWorld(lx, lf);
  const bf = (lx, lf, yaw = 0) => { const p = BW(lx, lf); return frame(p.x, botH(lx, lf), p.z, yaw); };
  // Spendwells, where the trolley lives
  { const F = bf(0, 118, 0); tbox(sb("bot", "brickY"), F, 74, 10, 24, 0, 5, 0, 0xffffff, 1.2);
    bx(L, F, 74.4, 2.2, 0.4, 0, 8.6, 12.2, 0xf26a1b); bx(L, F, 74.4, 0.4, 0.42, 0, 7.4, 12.2, 0x1d3d8f);
    G.quad(tp(F, -12, 0, 12.06), tp(F, 12, 0, 12.06), tp(F, 12, 4.4, 12.06), tp(F, -12, 4.4, 12.06), 0xffffff, [0, 0, 10, 1.6]);
    bx(L, F, 26, 0.35, 4.5, 0, 4.8, 14.2, 0xf26a1b); for (const sx of [-12.5, 12.5]) cy(L, F, 0.14, 4.8, sx, 2.4, 16.2, 0xf2f2ee, 8);
    const p = BW(0, 118); staticBox(p.x, 5, p.z, 37, 5, 12, 0, { kind: 'house', name: 'SPENDWELLS' });
    const fm = new T.Mesh(new T.PlaneGeometry(30, 2.4), new T.MeshBasicMaterial({ map: fascia('SPENDWELLS', { bg: '#f26a1b', fg: '#ffffff', w: 512, h: 64, size: 48 }) })); const fp = BW(0, 118 - 12.45); fm.position.set(fp.x, 8.6, fp.z); scene.add(fm); }
  const tmpl = makeTrolley('dave').root;
  const returnSign = plainSign(['RETURN', 'TROLLEYS', 'HERE'], { w: 128, h: 128, bg: '#f26a1b', fg: '#fff', border: '#f26a1b' });
  W.finishes = [];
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
  // car park lamps (none on the centre line: that is where the pond ramp lands you)
  for (const [lx, lf] of [[-14, 62], [14, 62], [-14, 88], [14, 88]]) { const p = BW(lx, lf); cy(L, null, 0.1, 7, p.x, 3.5, p.z, 0x8c9096); bx(L, null, 0.6, 0.15, 0.3, p.x, 7, p.z, 0x6a6e74); staticCyl(p.x, 3.5, p.z, 0.12, 3.5, { kind: 'pole', name: 'LAMP POST' }); W.nearTargets.push({ x: p.x, z: p.z, r: 0.25, kind: 'LAMP POST' }); }
  // bus stop on Station Road
  { const p = BW(-24, 16.3); busShelter(scene, { x: p.x, y: 0.05, z: p.z }, Math.PI, 'bot'); W.busStop = { lx: -24 }; }
  // the pond: ramp, railings, reeds, a sign about bread
  { const lf = 24.4, length = 6.5, height = 2.2, lipDeg = 30;
    const at = BW(0, lf); addRamp(scene, { x: at.x, y: 0, z: at.z }, 0, 5.2, length, height, 'wood', 'POND RAMP', lipDeg);
    const pickupProgress = 0.74;
    const milk = BW(0, lf + length * (pickupProgress - 0.5));
    const rampY = height * pickupProgress ** rampPower(length, height, lipDeg);
    W.pickups.push({ k: 'milk', x: milk.x, y: rampY + 0.85, z: milk.z, reach: 1.5, list: 'plain' });
    const pc = BW(POND.lx, POND.lf);
    for (let k = 0; k < 70; k++) { const a = r() * TAU, rr = 1.0 + r() * 0.12, lx = POND.lx + Math.cos(a) * POND.rx * rr, lf = POND.lf + Math.sin(a) * POND.rz * rr; if (Math.abs(lx) < 4 && lf < POND.lf) continue; const p = BW(lx, lf); for (let j = 0; j < 3; j++) L.add(GEO.cone8, M(p.x + (r() - 0.5) * 0.5, botH(lx, lf) + 0.5, p.z + (r() - 0.5) * 0.5, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3, 0.05, 1.1 + r() * 0.5, 0.05), pick(r, [0x5a7a35, 0x6a8a3e, 0x4c6a2e])); }
    for (let k = 0; k < 12; k++) { const a = r() * TAU, rr = 0.3 + r() * 0.5; const p = BW(POND.lx + Math.cos(a) * POND.rx * rr, POND.lf + Math.sin(a) * POND.rz * rr); L.add(GEO.cyl12, M(p.x, POND.water + 0.02, p.z, 0, 0, 0, 0.45, 0.02, 0.45), 0x4c8a3a); }
    const sp = BW(-12, 22); signPost(scene, sp.x, 0, sp.z, Math.PI, plainSign(['PLEASE DO NOT', 'FEED THE DUCKS', 'BREAD'], { w: 192, h: 150, bg: '#f2f2ee', fg: '#1f5a36', border: '#1f5a36' }), 0.9, 0.7, 1.2, { name: 'DUCK SIGN' });
    W.pond = { x: pc.x, z: pc.z, rx: POND.rx, rz: POND.rz, water: POND.water };
    W.ducks = []; for (let k = 0; k < 9; k++) { const a = r() * TAU, rr = r() * 0.7; W.ducks.push({ lx: POND.lx + Math.cos(a) * POND.rx * rr, lf: POND.lf + Math.sin(a) * POND.rz * rr, drake: k % 3 !== 0 }); }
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
  paint(scene, bf(19.5, 106 - 0.03), 'Mr Chad', 80, 60, 0.035, 0, 1.38, 0, 0, chadArt, '#ecebe2');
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
  // And something from the middle aisle, which is in the shop: by the doors at Harrisons, behind where you start.
  W.pickups.push({ k: 'gnome', x: 0, y: TOP.y + 0.95, z: 59.2, reach: 1.25 });
}

// ---------------- pedestrians ----------------
function placePeds() {
  W.peds.push({ kind: 'lollipop', s: 181, d: -1.8 });
}

function clearBinSites() {
  const posts = W.wobblers.map(w => w.obj.position);
  for (const target of W.nearTargets) if (target.kind === 'LAMP POST' || target.kind === 'BELISHA BEACON') posts.push(target);
  W.dyn = W.dyn.filter(prop => prop.type !== 'bin' ||
    posts.every(post => (post.x - prop.x) ** 2 + (post.z - prop.z) ** 2 > 0.58 ** 2));
}

// ============ Christmas billboards ============
// Two 48-sheet posters on the end walls of the first two houses, which look straight up at the car park, so they are
// the first thing seen on every run. Both are send-ups of the adverts that mean Christmas is on its way in Britain.
const SERIF = 'Georgia,"Times New Roman","Noto Serif",serif', SANS = '"Barlow Condensed","Arial Narrow",Arial,sans-serif', BLOCK = '"Bungee","Arial Black",Impact,sans-serif';
// a trolley side on, in outline: u is the length of its basket; (x, y) is the top of its nose, and it turns about there
function trolleySide(g, x, y, u, rot, col, lw) {
  g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = col; g.lineJoin = 'round'; g.lineCap = 'round';
  g.lineWidth = lw; g.beginPath(); g.moveTo(0, 0); g.lineTo(u, 0); g.lineTo(0.9 * u, 0.52 * u); g.lineTo(0.12 * u, 0.52 * u); g.closePath(); g.stroke();
  g.lineWidth = lw * 0.5;
  for (let i = 1; i < 10; i++) { const t = i / 10; g.beginPath(); g.moveTo(t * u, 0); g.lineTo(0.12 * u + t * 0.78 * u, 0.52 * u); g.stroke(); }
  g.beginPath(); g.moveTo(0.06 * u, 0.26 * u); g.lineTo(0.95 * u, 0.26 * u); g.stroke();
  g.lineWidth = lw; g.beginPath(); g.moveTo(u, 0); g.lineTo(1.15 * u, -0.16 * u); g.stroke();
  g.fillStyle = '#e8622a'; g.fillRect(1.11 * u, -0.23 * u, 0.1 * u, 0.09 * u); // (the handle, end on)
  g.beginPath(); g.moveTo(0.14 * u, 0.62 * u); g.lineTo(0.95 * u, 0.62 * u); g.moveTo(0.2 * u, 0.52 * u); g.lineTo(0.2 * u, 0.74 * u); g.moveTo(0.86 * u, 0.52 * u); g.lineTo(0.86 * u, 0.74 * u); g.stroke();
  for (const wx of [0.2, 0.86]) { g.beginPath(); g.arc(wx * u, 0.8 * u, 0.06 * u, 0, TAU); g.stroke(); }
  g.restore();
}
const snowfall = (g, w, h, n, seed) => { const r = rng(seed); g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(r() * w, r() * h, 1.5 + r() * 2.5, 0, TAU); g.fill(); } };
// John Lewis does a sad animal every year. Ours is Barry, who has been in the pond since August.
function barryPoster(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.64); sky.addColorStop(0, '#0d1a36'); sky.addColorStop(1, '#5a7899');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,248,225,.16)'; g.beginPath(); g.arc(w * 0.83, h * 0.22, 78, 0, TAU); g.fill();
  g.fillStyle = '#f6f1df'; g.beginPath(); g.arc(w * 0.83, h * 0.22, 46, 0, TAU); g.fill();
  // rooftops along the skyline, a few windows lit
  const r = rng(12); g.fillStyle = '#1f2e4a'; let x = 0;
  while (x < w) { const bw = 90 + r() * 70, top = h * 0.64 - 40 - r() * 26; g.beginPath(); g.moveTo(x, h * 0.65); g.lineTo(x, top + 18); g.lineTo(x + bw / 2, top); g.lineTo(x + bw, top + 18); g.lineTo(x + bw, h * 0.65); g.fill(); g.fillRect(x + bw * 0.7, top - 6, 12, 22); x += bw - 2; }
  for (let i = 0; i < 9; i++) { g.fillStyle = r() < 0.6 ? '#ffd27a' : '#e9a94a'; g.fillRect(r() * w, h * 0.64 - 22 + r() * 8, 10, 12); }
  const snow = g.createLinearGradient(0, h * 0.64, 0, h); snow.addColorStop(0, '#e3eaf2'); snow.addColorStop(1, '#b9c6d5');
  g.fillStyle = snow; g.fillRect(0, h * 0.64, w, h * 0.36);
  // the pond, frozen at the edges, and Barry: nose down in it, handle to the sky
  const px = w * 0.64, py = h * 0.8, rx = 236, ry = 60;
  g.fillStyle = '#a9bccf'; g.beginPath(); g.ellipse(px, py, rx + 22, ry + 10, 0, 0, TAU); g.fill();
  g.fillStyle = '#2c4563'; g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, TAU); g.fill();
  const tx = px - 175, ty = py - 14, tu = 230, tr = -0.33; // (where Barry is, how big, and how far over)
  g.save(); g.beginPath(); g.rect(0, 0, w, py - 6); g.ellipse(px, py, rx, ry, 0, 0, TAU); g.clip(); // (none of him shows through the snow)
  trolleySide(g, tx, ty, tu, tr, '#d6dde5', 9); g.restore();
  g.save(); g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, TAU); g.clip(); g.fillStyle = 'rgba(44,69,99,.9)'; g.fillRect(px - rx, py - 6, rx * 2, ry * 2); g.restore(); // (the water over the half of him that has gone under)
  g.strokeStyle = 'rgba(220,232,244,.7)'; g.lineWidth = 3; for (const k of [1, 1.7]) { g.beginPath(); g.ellipse(px - 70, py - 2, 70 * k, 12 * k, 0, 0, TAU); g.stroke(); }
  // a robin on his handle, keeping him company
  const bx2 = tx + Math.cos(tr) * tu * 1.17 + Math.sin(tr) * 0.2 * tu, by2 = ty + Math.sin(tr) * tu * 1.17 - Math.cos(tr) * 0.2 * tu - 30;
  g.fillStyle = '#6b4a2b'; g.beginPath(); g.ellipse(bx2, by2, 24, 18, 0, 0, TAU); g.fill();
  g.fillStyle = '#d9472b'; g.beginPath(); g.ellipse(bx2 - 9, by2 + 3, 13, 12, 0, 0, TAU); g.fill();
  g.fillStyle = '#6b4a2b'; g.beginPath(); g.arc(bx2 - 16, by2 - 14, 11, 0, TAU); g.fill();
  g.fillStyle = '#111'; g.beginPath(); g.arc(bx2 - 20, by2 - 16, 2.5, 0, TAU); g.fill();
  g.fillStyle = '#e0a030'; g.beginPath(); g.moveTo(bx2 - 27, by2 - 15); g.lineTo(bx2 - 36, by2 - 12); g.lineTo(bx2 - 27, by2 - 10); g.fill();
  g.fillStyle = '#4b3420'; g.beginPath(); g.moveTo(bx2 + 18, by2 - 4); g.lineTo(bx2 + 40, by2 - 14); g.lineTo(bx2 + 22, by2 + 6); g.fill();
  snowfall(g, w, h, 140, 7);
  // the words
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.font = `400 132px ${SERIF}`; g.fillText('Barry', 56, 156);
  g.font = `italic 400 44px ${SERIF}`; g.fillText('This Christmas,', 62, 222); g.fillText('bring someone home.', 62, 272);
  g.fillStyle = '#26364f'; g.font = `700 30px ${SANS}`; g.fillText('SPENDWELLS & PARTNERS', 40, h - 52);
  g.font = `600 26px ${SANS}`; g.fillText('#BringBarryHome', 40, h - 20);
}
// The lorries that mean the holidays are coming, but full of trolleys, for a cola that is nearly the real thing
function lorryPoster(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.7); sky.addColorStop(0, '#08102a'); sky.addColorStop(1, '#22386a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const snow = g.createLinearGradient(0, h * 0.7, 0, h); snow.addColorStop(0, '#d9e2ee'); snow.addColorStop(1, '#a9b9cd');
  g.fillStyle = snow; g.fillRect(0, h * 0.7, w, h * 0.3);
  g.fillStyle = 'rgba(40,52,74,.35)'; g.fillRect(0, h * 0.8, w, 44); // (the road under the snow)
  // headlight beams
  const beam = g.createLinearGradient(930, 0, w, 0); beam.addColorStop(0, 'rgba(255,236,170,.55)'); beam.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = beam; g.beginPath(); g.moveTo(925, 372); g.lineTo(w, 330); g.lineTo(w, 430); g.lineTo(925, 392); g.fill();
  // the lorry, side on: trailer, cab, wheels
  const rr = (x, y, bw, bh, rad, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x + rad, y); g.arcTo(x + bw, y, x + bw, y + bh, rad); g.arcTo(x + bw, y + bh, x, y + bh, rad); g.arcTo(x, y + bh, x, y, rad); g.arcTo(x, y, x + bw, y, rad); g.fill(); };
  rr(96, 196, 672, 196, 14, '#c8102e'); rr(780, 240, 150, 152, 18, '#c8102e');
  g.fillStyle = '#9fc4e8'; g.fillRect(842, 256, 70, 56); g.fillStyle = '#7a0a1c'; g.fillRect(770, 300, 14, 90);
  g.fillStyle = '#fff3c4'; g.fillRect(918, 370, 14, 24);
  g.fillStyle = '#2a2a2e'; g.fillRect(96, 392, 836, 12);
  for (const wx of [170, 252, 620, 700, 860]) { g.fillStyle = '#16161a'; g.beginPath(); g.arc(wx, 410, 30, 0, TAU); g.fill(); g.fillStyle = '#9a9ea6'; g.beginPath(); g.arc(wx, 410, 11, 0, TAU); g.fill(); }
  // on the side: a trolley and the name
  trolleySide(g, 130, 236, 150, 0, '#ffffff', 7);
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.font = `italic 700 74px ${SANS}`; textFit(g, 'HARRISONS COLA', 352, 300, 400, 74, SANS, 'italic 700');
  g.font = `italic 600 34px ${SANS}`; g.fillText('Almost the real thing.', 356, 352);
  // fairy lights all round it
  const bulb = (x, y) => { const gl = g.createRadialGradient(x, y, 0, x, y, 14); gl.addColorStop(0, 'rgba(255,226,140,.9)'); gl.addColorStop(1, 'rgba(255,226,140,0)'); g.fillStyle = gl; g.fillRect(x - 14, y - 14, 28, 28); g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); };
  for (let x = 106; x <= 758; x += 26) { bulb(x, 196); bulb(x, 392); }
  for (let y = 222; y <= 370; y += 26) { bulb(96, y); bulb(768, y); }
  for (let x = 790; x <= 922; x += 26) bulb(x, 240);
  snowfall(g, w, h, 120, 9);
  // the headline
  g.textAlign = 'center'; g.fillStyle = 'rgba(255,214,120,.35)'; g.font = `400 72px ${BLOCK}`; g.fillText('TROLLEYS ARE COMING', w / 2 + 3, 124);
  g.fillStyle = '#ffffff'; textFit(g, 'TROLLEYS ARE COMING', w / 2, 120, w - 80, 72, BLOCK, '400');
}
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
  }
  const tex = typeof draw === 'string' ? new T.TextureLoader().load(draw, t => { t.anisotropy = 8; t.needsUpdate = true; }) : signTex(1024, 512, draw);
  const m = new T.Mesh(new T.PlaneGeometry(bw, bh), new T.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
  m.name = name; m.applyMatrix4(FM(F, wall + sx * 0.15, cy0, cz, 0, sx * Math.PI / 2, 0)); scene.add(m);
}
function billboards(scene) {
  billboard(scene, 8 + 2.6, -1, barryPoster, 'BARRY BILLBOARD');
  billboard(scene, 8 + 2.6, 1, 'game-v2/buy.webp?v=dave10', 'BUY SOMETHING BILLBOARD'); // (Dan's own, from the eighties)
  // and the lorries on the end of the pub, the first thing seen coming out of the roundabout
  billboard(scene, 490 + 2.6, 1, lorryPoster, 'LORRY BILLBOARD');
}

export function buildScenery(scene) {
  W.dyn = []; W.peds = []; W.wobblers = []; W.cars = [];
  topScenery(scene);
  terraces(scene);
  billboards(scene);
  street(scene);
  parkedCars(scene);
  roadworks(scene);
  plankAndSkip(scene);
  hillRamp(scene);
  backKickers(scene);
  roundabout(scene);
  greens(scene);
  bottomScenery(scene);
  placePickups();
  placePeds();
  clearBinSites();
  DECOR.flush(scene);
}
