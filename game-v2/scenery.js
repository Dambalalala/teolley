import { C } from './core.js?v=kicker';
import { TAU, clamp, sstep, rng, pick, Batch, GEO, M, FM, frame, bx, cy, seg, Baker } from './util.js?v=kicker';
const DECOR = new Baker();
import { addRamp, rampPower, signPost } from './course.js?v=kicker';
import { TX, ctex, signTex, plainSign, limitSign, warnSign, giveWay, chevron, cameraSign, fascia, textFit } from './textures.js?v=kicker';
import { W, RA_S, RA_ENTRY, ZEBRA_S, S_END, roadAt, prof, P, hasHouse, sb, chunkOf, staticBox, staticCyl, staticHull, staticMeshCol, mats, yawTo, TOP, POND, botToWorld, botH, BOT } from './world.js?v=kicker';
import { makeTrolley, makeCar } from './models.js?v=kicker';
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
    tbox(WB, F, 2.2, 3.0, 0.75, -1.15, 1.5 + low / 2 - 0.2, 0.375, tint, 1.2);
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
  if (!front) colBox(F, yaw, 2.2, 2.9, 0.75, -1.15, 1.2, 0.375, { kind: 'house', name: 'BAY WINDOW' });
}
const GARDEN_FRONT = ['wall', 'hedge', 'wall', 'wall', 'hedge', 'picket'];
// ---------------- graffiti ----------------
// Painted the way the rest of the game is drawn: fat pixels, pale paint with a black edge. There are two pieces and
// neither is where you start. A name in silver block capitals high on the side of the shop, where nobody could have
// reached it, and Mr Chad looking over his wall beside the trolley park at Harrisons with the old complaint.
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
  S(468, -1, plainSign(['GRUMBLETON', ['Please drive carefully', 22], ['Twinned with nowhere in particular', 18]], { w: 256, h: 150, bg: '#ffffff', fg: '#111111', border: '#111111' }), 2.0, 1.15, 0.8, { name: 'TOWN SIGN', twin: true, off: 3 });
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

const PLANK = { s: 334, d: 1.7, width: 2.2, length: 4.8, height: 0.9 }; // three scaffold boards wide: room to be half a metre out

function plankAndSkip(scene) {
  const centre = P(PLANK.s, PLANK.d);
  const grade = (prof(PLANK.s + 1, PLANK.d) - prof(PLANK.s - 1, PLANK.d)) / 2;
  addRamp(scene, centre, centre.th, PLANK.width, PLANK.length, PLANK.height, 'wood', 'PLANK RAMP', 28, grade, sb(chunkOf(PLANK.s), 'wood'));

  const skipWidth = 1.8, skipHeight = 1, skipLength = 3.1;
  const lip = PLANK.s + PLANK.length / 2;
  const gap = 1.7; // From the lip to the near edge of the skip.
  const skipS = lip + gap + skipLength / 2;
  const c = P(skipS, PLANK.d), F = frame(c.x, c.y, c.z, -c.th);
  const metal = sb(chunkOf(skipS), 'lam');
  bx(metal, F, skipWidth, skipHeight, skipLength, 0, skipHeight / 2, 0, 0xf2c81f);
  for (let i = 0; i < 6; i++) {
    const rubble = FM(F, (i % 3 - 1) * 0.5, skipHeight + 0.02, (Math.floor(i / 3) - 0.5) * 0.95, i, i, 0, 0.35, 0.24, 0.4);
    metal.add(GEO.ico, rubble, pick(rng(i), [0x8a7a6a, 0xa4523a, 0x6a6a6a, 0x9b7148]));
  }
  colBox(F, -c.th, skipWidth, skipHeight, skipLength, 0, skipHeight / 2, 0, { kind: 'wall', name: 'SKIP' });
}

// ---------------- the hill ramp ----------------
// A plank kicker on the steepest part of the hill, where a trolley is going its fastest: the biggest jump on the road
// itself. It stands in the right-hand lane, so the left is clear for anyone who would sooner not.
const HILL_RAMP = { s: 690, d: 2.2, width: 2.4, length: 5.2, height: 1.15, lip: 24 };
function hillRamp(scene) {
  const c = P(HILL_RAMP.s, HILL_RAMP.d), grade = (prof(HILL_RAMP.s + 1, HILL_RAMP.d) - prof(HILL_RAMP.s - 1, HILL_RAMP.d)) / 2;
  addRamp(scene, c, c.th, HILL_RAMP.width, HILL_RAMP.length, HILL_RAMP.height, 'wood', 'PLANK RAMP', HILL_RAMP.lip, grade, sb(chunkOf(HILL_RAMP.s), 'wood'));
}

// ---------------- kickers at the ends of the garden runs ----------------
// Behind the garden walls and hedges there is room to ride the whole length of each terrace, out of sight of the road.
// Where each of those runs comes out, a trodden path leads across the verge to a plank kicker. The two on the upper
// hill throw a trolley on towards the roundabout, and along beside the allotments. The two at the bottom are big ones:
// they throw it over Station Road, and over the bus if the bus is passing, and set it down beside the pond in line
// with a trolley bay.
//   from: where the garden run ends (s)   s, d: the middle of the kicker   turn: which way it points, off the road's own line (rad, + right)
const RUN_D = 7.8; // the middle of a garden run, from the middle of the road
const KICKERS = [
  { side: -1, from: 373, s: 386.6, d: 7.8, turn: 0, w: 2.2, len: 4.8, h: 1.0, lip: 26 },
  { side: 1, from: 295, s: 300.4, d: 7.6, turn: 0, w: 2.2, len: 4.8, h: 1.0, lip: 26 },
  { side: -1, from: 739.5, s: 775.0, d: 12.7, turn: -0.131, w: 2.8, len: 7.0, h: 2.2, lip: 34 },
  { side: 1, from: 739.5, s: 775.0, d: 12.7, turn: 0.131, w: 2.8, len: 7.0, h: 2.2, lip: 34 },
];
function gardenKickers(scene) {
  for (const K of KICKERS) {
    const d = K.side * K.d, c = P(K.s, d), th = c.th + K.turn, grade = (prof(K.s + 1, d) - prof(K.s - 1, d)) / 2;
    addRamp(scene, c, th, K.w, K.len, K.h, 'wood', 'KICKER', K.lip, grade, sb(chunkOf(K.s), 'wood'));
    // the path: bare earth worn across the grass, from the end of the gardens to the foot of the kicker
    const s1 = K.s - Math.cos(K.turn) * K.len / 2, d1 = d - Math.sin(K.turn) * K.len / 2, d0 = K.side * RUN_D, n = Math.max(2, Math.ceil((s1 - K.from) / 2));
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const s2 = K.from + (s1 - K.from) * i / n, d2 = d0 + (d1 - d0) * i / n, a = P(s2, d2 - 0.6, 0.035), b = P(s2, d2 + 0.6, 0.035);
      if (prev) sb(chunkOf(s2), 'dirt').quad([prev.a.x, prev.a.y, prev.a.z], [prev.b.x, prev.b.y, prev.b.z], [b.x, b.y, b.z], [a.x, a.y, a.z], 0xffffff, [0, prev.s / 2, 0.6, s2 / 2]);
      prev = { a, b, s: s2 };
    }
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
  W.pickups.push({ k: 'pineapple', x: c.x, y: base + KH + top + 0.97, z: c.z });
}
// green spaces around the roundabout and the allotments
function greens(scene) {
  const r = rng(17);
  const tree = (x, z, s = 1) => { const y = C.world.groundY(x, z), L = sb(chunkOf(locS(x, z)), 'lam'); cy(L, null, 0.18 * s, 3 * s, x, y + 1.5 * s, z, 0x6a5038, 6); for (let k = 0; k < 4; k++) L.add(GEO.ico, M(x + (r() - 0.5) * 1.6 * s, y + (3.2 + r() * 1.6) * s, z + (r() - 0.5) * 1.6 * s, r(), r(), 0, (1.4 + r() * 0.8) * s, (1.2 + r() * 0.6) * s, (1.4 + r() * 0.8) * s), pick(r, [0x4c7a35, 0x5a8a3e, 0x3f6a2e, 0x6a9a44])); staticCyl(x, y + 1.5 * s, z, 0.18 * s, 1.5 * s, { kind: 'pole', name: 'TREE' }); W.nearTargets.push({ x, z, r: 0.35, kind: 'TREE' }); };
  for (const side of [-1, 1]) for (let s = 378; s < 484; s += 9 + r() * 6) { const R = roadAt(s, {}); if (Math.abs(s - RA_S) < 8) continue; const d = side * (R.w + 6 + r() * 6); const p = P(s, d); tree(p.x, p.z, 0.9 + r() * 0.4); }
  // boundary hedges on the green
  for (const side of [-1, 1]) for (let s = 374; s < 486; s += 4) { const R = roadAt(s, {}), d = side * (R.w + 14.5), p = P(s, d), yaw = -R.th; tbox(sb(chunkOf(s), 'hedge'), frame(p.x, p.y, p.z, yaw), 1.2, 1.6, 4.2, 0, 0.8, 0, 0xffffff, 1.2); staticBox(p.x, p.y + 0.8, p.z, 0.6, 0.8, 2.1, yaw, { kind: 'hedge', name: 'HEDGE' }); }
  for (const side of [-1, 1]) for (let s = 298; s < 376; s += 4) { if (side < 0) continue; const R = roadAt(s, {}), d = side * (R.w + 6.2), p = P(s, d), yaw = -R.th; tbox(sb(chunkOf(s), 'hedge'), frame(p.x, p.y, p.z, yaw), 0.8, 1.3, 4.2, 0, 0.65, 0, 0xffffff, 1.2); staticBox(p.x, p.y + 0.65, p.z, 0.4, 0.65, 2.1, yaw, { kind: 'hedge', name: 'HEDGE' }); }
  // Allotment sheds sit behind the hedge.
  for (let s = 306; s < 370; s += 16) {
    const p = P(s, 13), yaw = -p.th + (r() - 0.5) * 0.3, F = frame(p.x, p.y, p.z, yaw), L = sb(chunkOf(s), 'lam');
    bx(L, F, 2.2, 2, 1.8, 0, 1, 0, pick(r, [0x6a8a5a, 0x7a5a3a, 0x5a6a8a]));
    L.add(GEO.prism, FM(F, 0, 2, 0, 0, 0, 0, 2.4, 0.6, 2), 0x3a3a3e);
    colBox(F, yaw, 2.2, 2, 1.8, 0, 1, 0, { kind: 'wall', name: 'ALLOTMENT SHED' });
    for (let k = 0; k < 4; k++) bx(L, F, 0.5, 0.25, 5, 3 + k * 1.1, 0.12, 0, k % 2 ? 0x5a8a3e : 0x6a5038);
  }
  // bus shelter, phone box, post box and benches on the green
  { const R = roadAt(404, {}); busShelter(scene, P(404, R.w + 3.2), yawTo(R.rx, R.rz), 'mid'); }
  { const p = P(455, -(roadAt(455, {}).w + 4.5)), F = frame(p.x, p.y, p.z, -roadAt(455, {}).th - Math.PI / 2), L = sb('ra', 'lam'); bx(L, F, 1.0, 2.5, 1.0, 0, 1.25, 0, 0xc8202a); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) bx(L, F, 0.22, 0.32, 1.02, -0.25 + i * 0.25, 0.7 + j * 0.38, 0, 0x2a3440); bx(L, F, 0.8, 0.15, 1.04, 0, 2.3, 0, 0xf2f2ee); bx(L, F, 1.1, 0.15, 1.1, 0, 2.6, 0, 0xc8202a); staticBox(p.x, p.y + 1.25, p.z, 0.5, 1.25, 0.5, -roadAt(455, {}).th, { kind: 'wall', name: 'PHONE BOX' }); }
  { const p = P(440, -(roadAt(440, {}).w + 2.0)), L = sb('ra', 'lam'); cy(L, null, 0.28, 1.3, p.x, p.y + 0.65, p.z, 0xc8202a, 12); L.add(GEO.sph, M(p.x, p.y + 1.3, p.z, 0, 0, 0, 0.3, 0.16, 0.3), 0xc8202a); bx(L, null, 0.62, 0.12, 0.62, p.x, p.y + 0.06, p.z, 0x1c1c1e); staticCyl(p.x, p.y + 0.7, p.z, 0.3, 0.7, { kind: 'pole', name: 'POST BOX' }); W.nearTargets.push({ x: p.x, z: p.z, r: 0.35, kind: 'POST BOX' }); }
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

// ---------------- the top: Spendwells ----------------
function topScenery(scene) {
  const y = TOP.y, L = sb('top', 'lam'), G = sb('top', 'glass');
  // store
  const sF = frame(0, y, 74, 0);
  tbox(sb('top', 'render'), sF, 64, 9, 24, 0, 4.5, 0, 0xf2efe6, 1.5);
  bx(L, sF, 64.4, 1.8, 0.4, 0, 8.0, -12.2, 0xf26a1b); bx(L, sF, 64.4, 0.5, 0.42, 0, 9.3, -12.2, 0x1d3d8f);
  G.quad(tp(sF, 10, 0, -12.05), tp(sF, -10, 0, -12.05), tp(sF, -10, 4.2, -12.05), tp(sF, 10, 4.2, -12.05), 0xffffff, [0, 0, 8, 1.6]);
  bx(L, sF, 22, 0.3, 4, 0, 4.6, -14, 0xd8d4c8); for (const sx of [-10.5, 10.5]) cy(L, sF, 0.12, 4.5, sx, 2.25, -15.8, 0xf2f2ee, 8);
  const fm = new T.Mesh(new T.PlaneGeometry(26, 2.6), new T.MeshBasicMaterial({ map: fascia('SPENDWELLS', { bg: '#f26a1b', fg: '#ffffff', w: 512, h: 64, size: 48 }) }));
  fm.position.set(0, y + 8.0, 74 - 12.45); fm.rotation.y = Math.PI; scene.add(fm);
  staticBox(0, y + 4.5, 74, 32, 4.5, 12, 0, { kind: 'house', name: 'SPENDWELLS' });
  // trolley bay with a row of trolleys (one missing)
  const bayF = frame(-12, y, 30, Math.PI / 2);
  for (const sx of [-4, 4]) for (const sz of [-1.1, 1.1]) {
    bx(L, bayF, 0.1, 2.4, 0.1, sx, 1.2, sz, 0x9a9da2);
    colBox(bayF, Math.PI / 2, 0.1, 2.4, 0.1, sx, 1.2, sz, { kind: 'wall', name: 'TROLLEY BAY POST' });
  }
  bx(L, bayF, 8.4, 0.08, 2.6, 0, 2.45, 0, 0x2f6a9a); bx(L, bayF, 8.4, 0.5, 0.06, 0, 2.15, -1.2, 0xf26a1b);
  colBox(bayF, Math.PI / 2, 8.4, 0.08, 2.6, 0, 2.45, 0, { kind: 'wall', name: 'TROLLEY BAY ROOF' });
  const tmpl = makeTrolley('dave').root;
  for (const offset of [-3.15, -2.81, -2.47, 1.8, 2.14]) {
    const t = tmpl.clone(); t.position.copy(wp(bayF, offset, 0.5, 0)); t.rotation.y = Math.PI; DECOR.add(t);
  }
  for (const [offset, length] of [[-2.81, 1.7], [1.97, 1.36]]) {
    colBox(bayF, Math.PI / 2, length, 0.76, 0.57, offset, 0.59, 0, { kind: 'wall', name: 'PARKED TROLLEYS' });
  }
  const bs = wp(bayF, 4.6, 0, 1.8);
  signPost(scene, bs.x, bs.y, bs.z, Math.PI, plainSign(['RETURN', 'TROLLEYS', 'HERE'], { w: 128, h: 128, bg: '#f26a1b', fg: '#fff', border: '#f26a1b' }), 0.6, 0.6, 1.8, { name: 'TROLLEY SIGN' });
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
  // Harrisons store
  { const F = bf(0, 118, 0); tbox(sb("bot", "brickY"), F, 74, 10, 24, 0, 5, 0, 0xffffff, 1.2);
    bx(L, F, 74.4, 2.2, 0.4, 0, 8.6, 12.2, 0x0c5a37); bx(L, F, 74.4, 0.4, 0.42, 0, 7.4, 12.2, 0xffd21f);
    G.quad(tp(F, -12, 0, 12.06), tp(F, 12, 0, 12.06), tp(F, 12, 4.4, 12.06), tp(F, -12, 4.4, 12.06), 0xffffff, [0, 0, 10, 1.6]);
    bx(L, F, 26, 0.35, 4.5, 0, 4.8, 14.2, 0x0c5a37); for (const sx of [-12.5, 12.5]) cy(L, F, 0.14, 4.8, sx, 2.4, 16.2, 0xffd21f, 8);
    const p = BW(0, 118); staticBox(p.x, 5, p.z, 37, 5, 12, 0, { kind: 'house', name: 'HARRISONS' });
    const fm = new T.Mesh(new T.PlaneGeometry(30, 2.4), new T.MeshBasicMaterial({ map: fascia('HARRISONS', { bg: '#0c5a37', fg: '#ffd21f', w: 512, h: 64, size: 50 }) })); const fp = BW(0, 118 - 12.45); fm.position.set(fp.x, 8.6, fp.z); scene.add(fm); }
  const tmpl = makeTrolley('dave').root;
  const returnSign = plainSign(['RETURN', 'TROLLEYS', 'HERE'], { w: 128, h: 128, bg: '#0c5a37', fg: '#ffd21f', border: '#ffd21f' });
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
      t.rotation.y = Math.PI; DECOR.add(t, 'bottom');
    }
    colBox(F, 0, 0.57, 0.76, 1.02 + (n - 1) * 0.34, 0, 0.59, -(cartStart + 2.5) / 2, { kind: 'wall', name: 'PARKED TROLLEYS' });
    const entry = BW(lx, lf - 1.65);
    W.finishes.push({ x: entry.x, z: entry.z, hx: 1.35, hz: 2.45 });
    const p = BW(lx + 2.1, lf - 3.8);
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
    W.pickups.push({ k: 'milk', x: milk.x, y: rampY + 0.85, z: milk.z, reach: 1.5 });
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
  const add = (k, x, y, z) => W.pickups.push({ k, x, y, z });
  { const p = P(136, -1.04, 1.17); add('loo', p.x, p.y, p.z); } // road hump on the hill
  { const p = P(PLANK.s + PLANK.length / 2 - 0.4, PLANK.d, PLANK.height + 0.45); add('tampons', p.x, p.y, p.z); } // on the plank ramp itself
  // pineapple: on the roundabout island (placed with the island); sausage roll: off the car transporter (extras)
  // And something from the middle aisle, which is in the shop: by the doors at Spendwells, behind where you start.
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

export function buildScenery(scene) {
  W.dyn = []; W.peds = []; W.wobblers = []; W.cars = [];
  topScenery(scene);
  terraces(scene);
  street(scene);
  parkedCars(scene);
  roadworks(scene);
  plankAndSkip(scene);
  hillRamp(scene);
  gardenKickers(scene);
  roundabout(scene);
  greens(scene);
  bottomScenery(scene);
  placePickups();
  placePeds();
  clearBinSites();
  DECOR.flush(scene);
}
