import { C } from './core.js?v=post1';
import { TAU, clamp, rng, pick, Batch, GEO, M, FM, frame, bx, cy, seg, Baker } from './util.js?v=post1';
import { signPost } from './course.js?v=post1';
import { signTex, plainSign, limitSign, textFit, fascia } from './textures.js?v=post1';
import { W, K, ZOO, SEC, POOL, BRIDGE, BED, AVENUE, groundY, roadAt, P, hillY, parkHalf, MOUNDS, moundP, qOf, poolAt, deckY, mats, sb, staticBox, staticCyl } from './park.js?v=post1';
import { makeCar } from './models.js?v=post1';
import { postbox, lampBox, wallBox, snailLivery, RED } from './postal.js?v=post1';
const T = C.T, DECOR = new Baker();

// Primsbury Park: everything that stands on the ground. It is dawn and nobody is about.
// (Big things that can be seen from the top of the hill go into meshes that are always drawn, the ones whose names
// begin 'bg'; small things go in with their neighbours and are only drawn from near by.)
const _v = new T.Vector3();
const tp = (F, x, y, z) => { _v.set(x, y, z); if (F) _v.applyMatrix4(F); return [_v.x, _v.y, _v.z]; };
const wp = (F, x, y, z) => { const v = new T.Vector3(x, y, z); if (F) v.applyMatrix4(F); return v; };
// which mesh a small thing joins: by how far down the hill it is, or how far into the zoo
const hk = z => 'h' + Math.floor(clamp(-z, 0, 399) / 80), zk = (x, z) => 'z' + Math.floor((qOf(x, z) + 90) / 90);
const yawTo = (dx, dz) => Math.atan2(dx, dz), facing = th => Math.PI - th; // (a sign that faces whoever is coming along the route)
// a textured box whose texture keeps its size whatever the size of the box
function tbox(B, F, w, h, d, cx, cy2, cz, color = 0xffffff, tile = 1.2) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy2 - h / 2, y1 = cy2 + h / 2, z0 = cz - d / 2, z1 = cz + d / 2, t = tile;
  B.quad(tp(F, x0, y0, z1), tp(F, x1, y0, z1), tp(F, x1, y1, z1), tp(F, x0, y1, z1), color, [x0 / t, y0 / t, x1 / t, y1 / t]);
  B.quad(tp(F, x1, y0, z0), tp(F, x0, y0, z0), tp(F, x0, y1, z0), tp(F, x1, y1, z0), color, [x1 / t, y0 / t, x0 / t, y1 / t]);
  B.quad(tp(F, x0, y0, z0), tp(F, x0, y0, z1), tp(F, x0, y1, z1), tp(F, x0, y1, z0), color, [z0 / t, y0 / t, z1 / t, y1 / t]);
  B.quad(tp(F, x1, y0, z1), tp(F, x1, y0, z0), tp(F, x1, y1, z0), tp(F, x1, y1, z1), color, [z1 / t, y0 / t, z0 / t, y1 / t]);
  B.quad(tp(F, x0, y1, z1), tp(F, x1, y1, z1), tp(F, x1, y1, z0), tp(F, x0, y1, z0), color, [x0 / t, z1 / t, x1 / t, z0 / t]);
}
const colBox = (F, yaw, w, h, d, cx, cy2, cz, info) => { const c = wp(F, cx, cy2, cz); return staticBox(c.x, c.y, c.z, w / 2, h / 2, d / 2, yaw, info); };
// ---- things laid on the ground ----
// a strip along a line of points ([x, z]), draped over whatever is there
function ribbon(pts, width, mat, key, lift = 0.03, uv = 4, colour = 0xffffff) {
  let run = 0, prev = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    const p = pts[i], L = [p[0] - nx * width / 2, 0, p[1] - nz * width / 2], R = [p[0] + nx * width / 2, 0, p[1] + nz * width / 2];
    L[1] = groundY(L[0], L[2]) + lift; R[1] = groundY(R[0], R[2]) + lift;
    if (prev) { const d = Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); sb(typeof key === 'function' ? key(p[0], p[1]) : key, mat).quad(prev.L, prev.R, R, L, colour, [0, run / uv, width / uv, (run + d) / uv]); run += d; }
    prev = { L, R };
  }
}
// a flat many-sided piece ([x, z] corners, in either order), its texture laid by the compass
function poly(B, pts, y, uv = 1.8, col = 0xffffff) {
  const c = new T.Color(col), base = B.vc, [a, b, d] = pts, up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0;
  for (const [x, z] of pts) { B.p.push(x, y, z); B.n.push(0, 1, 0); B.c.push(c.r, c.g, c.b); B.u.push(x / uv, z / uv); }
  for (let i = 1; i < pts.length - 1; i++) up ? B.i.push(base, base + i, base + i + 1) : B.i.push(base, base + i + 1, base + i);
  B.vc += pts.length;
}
// ---- things that stand on it ----
function lamp(x, z, key) {
  const y = groundY(x, z), B = sb(key, 'lam'), c = 0x1e2422;
  cy(B, null, 0.11, 0.5, x, y + 0.25, z, c, 8); cy(B, null, 0.055, 3.1, x, y + 2.05, z, c, 6); cy(B, null, 0.1, 0.07, x, y + 3.62, z, c, 8);
  bx(B, null, 0.5, 0.035, 0.035, x, y + 3.42, z, c);
  B.add(GEO.cyl6, M(x, y + 3.87, z, 0, 0, 0, 0.16, 0.44, 0.16), 0xfff1bd); B.add(GEO.cone8, M(x, y + 4.2, z, 0, 0, 0, 0.25, 0.22, 0.25), c);
  staticCyl(x, y + 1.8, z, 0.09, 1.8, { kind: 'pole', name: 'LAMP POST' }); W.nearTargets.push({ x, z, r: 0.22, kind: 'LAMP POST' });
}
const LEAF = [0x4c7a35, 0x5a8a3e, 0x3f6a2e, 0x6a9a44, 0x557f38];
function tree(r, x, z, s = 1, key = 'bg-trees', solid = true) {
  const y = groundY(x, z), L = sb(key, 'lam');
  cy(L, null, 0.2 * s, 3.2 * s, x, y + 1.6 * s, z, 0x6a5038, 6);
  for (let k = 0; k < 4; k++) L.add(GEO.ico, M(x + (r() - 0.5) * 1.7 * s, y + (3.3 + r() * 1.7) * s, z + (r() - 0.5) * 1.7 * s, r(), r(), 0, (1.5 + r() * 0.8) * s, (1.25 + r() * 0.6) * s, (1.5 + r() * 0.8) * s), pick(r, LEAF));
  if (solid) { staticCyl(x, y + 1.6 * s, z, 0.24 * s, 1.6 * s, { kind: 'pole', name: 'TREE' }); W.nearTargets.push({ x, z, r: 0.3 * s, kind: 'TREE' }); }
}
function bench(x, z, yaw, key) {
  const y = groundY(x, z), F = frame(x, y, z, yaw), L = sb(key, 'lam'), oak = 0x7a5a38, iron = 0x1e2422;
  for (const dz of [-0.16, 0, 0.16]) bx(L, F, 1.8, 0.035, 0.13, 0, 0.45, dz, oak);
  for (const dy of [0.6, 0.76, 0.92]) bx(L, F, 1.8, 0.11, 0.035, 0, dy, 0.25 + (dy - 0.6) * 0.18, oak);
  for (const sx of [-0.86, 0, 0.86]) { bx(L, F, 0.05, 0.45, 0.5, sx, 0.225, 0.02, iron); bx(L, F, 0.05, 0.56, 0.05, sx, 0.72, 0.27, iron, -0.18); }
  for (const sx of [-0.86, 0.86]) bx(L, F, 0.06, 0.04, 0.5, sx, 0.68, 0.0, iron);
  bx(L, F, 0.22, 0.05, 0.01, 0, 0.92, 0.283, 0xd9b866);
  staticBox(x, y + 0.5, z, 0.9, 0.5, 0.3, yaw, { kind: 'wall', name: 'BENCH' }); W.nearTargets.push({ x, z, r: 0.2, kind: 'BENCH', box: { hx: 0.9, hz: 0.3, yaw } });
}
// an ornamental bowl of flowers on a stone foot, of the kind the big park is full of
function tazza(x, z, key, r) {
  const y = groundY(x, z), L = sb(key, 'lam'), st = 0xcfc8b8;
  cy(L, null, 0.5, 0.22, x, y + 0.11, z, 0xb9b2a2, 8); cy(L, null, 0.2, 0.55, x, y + 0.5, z, st, 8); cy(L, null, 0.72, 0.16, x, y + 0.86, z, st, 12, 0, 0, 0, 0.3); cy(L, null, 0.76, 0.07, x, y + 0.97, z, 0xbfb8a8, 12);
  for (let k = 0; k < 9; k++) { const a = k * TAU / 9 + r() * 0.5, d = k ? 0.42 : 0, c = [0xd93a3a, 0xf2c81f, 0x8a4fb3, 0xe88aa6][k % 4]; L.add(GEO.ico, M(x + Math.cos(a) * d, y + 1.1 + (k ? 0 : 0.1), z + Math.sin(a) * d, r() * 3, r() * 3, 0, 0.2, 0.17, 0.2), c); }
  staticCyl(x, y + 0.5, z, 0.55, 0.5, { kind: 'pole', name: 'FLOWER URN' }); W.nearTargets.push({ x, z, r: 0.6, kind: 'FLOWER URN' });
}
// a run of something along the ground from a to b ([x, z]), in lengths short enough to follow the slope
function run(a, b, step, each) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / step));
  for (let i = 0; i < n; i++) {
    const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n], q = [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n];
    const yp = groundY(p[0], p[1]), yq = groundY(q[0], q[1]), l = len / n, yaw = yawTo(p[0] - q[0], p[1] - q[1]), pitch = Math.atan2(yq - yp, l);
    each({ p, q, yp, yq, l, yaw, pitch, F: frame((p[0] + q[0]) / 2, (yp + yq) / 2, (p[1] + q[1]) / 2, yaw, pitch), x: (p[0] + q[0]) / 2, y: (yp + yq) / 2, z: (p[1] + q[1]) / 2 });
  }
}
function hedge(a, b, key, h = 1.5, w = 1.2) {
  run(a, b, 7, S => { tbox(sb(key, 'hedge'), S.F, w, h + 0.3, S.l + 0.05, 0, h / 2 - 0.15, 0); const c = wp(S.F, 0, h / 2, 0); staticBox(c.x, c.y, c.z, w / 2, h / 2, S.l / 2, S.yaw, { kind: 'hedge', name: 'HEDGE' }, S.pitch); });
}
// iron railings: a see-through pattern on one flat piece, with a rail along the top to catch the light
function rails(a, b, key, h = 1.25, colour = 0x1c1f1e, base = 0) {
  run(a, b, 12, S => {
    sb(key, 'bars').quad([S.p[0], S.yp + base, S.p[1]], [S.q[0], S.yq + base, S.q[1]], [S.q[0], S.yq + base + h, S.q[1]], [S.p[0], S.yp + base + h, S.p[1]], colour, [0, 0, S.l / 0.56, 1]);
    const c = wp(S.F, 0, (base + h) / 2, 0); staticBox(c.x, c.y, c.z, 0.06, (base + h) / 2, S.l / 2, S.yaw, { kind: 'wall', name: 'RAILINGS' }, S.pitch);
  });
}
function wall(a, b, key, h, mat = 'brick', w = 0.35, name = 'WALL', cap = 0xd8d2c4) {
  run(a, b, 14, S => {
    tbox(sb(key, mat), S.F, w, h + 0.3, S.l + 0.02, 0, h / 2 - 0.15, 0); if (cap != null) bx(sb(key, 'lam'), S.F, w + 0.12, 0.1, S.l + 0.04, 0, h + 0.05, 0, cap);
    const c = wp(S.F, 0, h / 2, 0); staticBox(c.x, c.y, c.z, w / 2, h / 2 + 0.05, S.l / 2, S.yaw, { kind: 'wall', name }, S.pitch);
  });
}
// a board with something written on it, flat against whatever is behind it (it faces the way it is turned: yaw)
function board(scene, x, y, z, yaw, w, h, tex) {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: tex })); m.position.set(x, y, z); m.rotation.y = yaw; scene.add(m); return m;
}
const notice = (lines, o = {}) => plainSign(lines, Object.assign({ w: 256, h: 128, bg: '#f4f1e6', fg: '#1c2a22', border: '#1f4d36' }, o));

// ---------------- the summit ----------------
// A round of paving with a stone edge, as bare as the real one: the trees are kept away so as not to spoil the view.
function summit(scene) {
  const y = K.TOP, L = sb('h0', 'lam');
  { const g = new T.CircleGeometry(9, 28); g.rotateX(-Math.PI / 2); sb('h0', 'paveO').add(g, M(0, y + 0.02, 0), 0xe9e2d2, [10, 10]); }
  for (let k = 0; k < 30; k++) { const a = k * TAU / 30; bx(L, frame(Math.sin(a) * 9.15, y, Math.cos(a) * 9.15, a), 1.95, 0.14, 0.42, 0, 0.05, 0, k % 2 ? 0xcbc4b3 : 0xc2baa8); }
  // (the real one has a line of Blake cut into its edge, about meeting the sun up here. This one met somebody else.)
  { const m = board(scene, 0, y + 0.035, -7.6, 0, 6.4, 0.5, signTex(512, 40, (g, w, h) => { g.fillStyle = '#cfc8b6'; g.fillRect(0, 0, w, h); g.fillStyle = '#5c564a'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'I HAVE CONVERSED WITH THE POSTMAN.  HE SAID BETWEEN NINE AND FIVE.', w / 2, h / 2 + 1, w - 16, 22, 'Georgia,"Times New Roman",serif', '700'); })); m.rotation.set(-Math.PI / 2, 0, 0); Object.assign(m.material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); }
  bench(-3.6, 7.3, 0, 'h0'); bench(3.6, 7.3, 0, 'h0');
  // the park's hedge comes round behind it: there is nothing that way but the back of the hill
  { let prev = [-9.6, -1]; for (let k = 1; k <= 8; k++) { const a = Math.PI * k / 8, p = k === 8 ? [9.6, -1] : [-Math.cos(a) * 11.4, 1.2 + Math.sin(a) * 10.6]; hedge(prev, p, 'bg-hedge'); prev = p; } }
  lamp(-7.6, 5.2, 'h0'); lamp(7.6, 5.2, 'h0');
  // what you can see from here, on a slab for people who like to be told
  { const F = frame(-5.4, y, -6.3, 0.5); cy(L, F, 0.5, 0.85, 0, 0.42, 0, 0xbdb5a4, 8); cy(L, F, 0.62, 0.08, 0, 0.88, 0, 0x8c8474, 8);
    const m = board(scene, 0, 0, 0, 0, 1.0, 0.5, notice(['PRIMSBURY HILL', ['View: London, most of it', 26]], { w: 256, h: 128, bg: '#6f5a3a', fg: '#f1e4bd', border: '#4c3d26' }));
    const c = wp(F, 0, 0.94, 0); m.position.copy(c); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2 + 0.3, 0.71, 0);
    staticCyl(c.x, y + 0.45, c.z, 0.55, 0.45, { kind: 'pole', name: 'VIEWPOINT' }); }
  // where the round begins: a pillar box, and a word about the trolley beside it
  postbox(scene, 'pillar', -1.55, -3.1, 0.25, 'h0');
  signPost(scene, 5.6, y, -5.4, Math.PI - 0.7, notice(['DO NOT REMOVE', 'POSTMAN’S TROLLEY', ['He is only having his tea', 24]], { h: 150 }), 1.5, 0.88, 1.0, { name: 'NOTICE', twin: true });
}

// ---------------- the hill ----------------
// One made path, straight down the middle, with the old lamps along it and benches that look at the view. The rest is
// open grass, as it is on the real hill: the trees are down the sides and round the bottom. The mounds are part of
// the ground (see park.js); this plants them, and wears the lines in the grass that lead to them.
const FLOWERS = [[0xf2c81f, 0xf7e27a, 0xf4f1e6], [0x8a4fb3, 0xb58ad6, 0xf4f1e6], [0xd93a3a, 0xf2c81f, 0x8a4fb3]]; // daffodils; crocuses; whatever came up
function hill(scene) {
  const r = rng(23), GV = K.GATE;
  // lamps: each stands on the side away from the next mound, so that nobody turning off the path for one has a lamp
  // post in the way; below the last mound they take it in turns
  const lamps = [];
  for (let v = 20, k = 0; v < AVENUE.v - 6; v += 25, k++) { const next = MOUNDS.find(m => m.v >= v - 5), x = (next ? -Math.sign(next.x) : k % 2 ? -1 : 1) * 3.35; lamp(x, -v, hk(-v)); lamps.push([x, v]); }
  lampBox(scene, lamps[1][0], -lamps[1][1], 0, hk(-lamps[1][1])); // (a lamp box, on the kind of post they were made for)
  // benches: each just below a lamp, so that the two are one thing to steer round, and turned to the view
  for (const v of [20, 95, 120, 220]) { const [x] = lamps.find(l => l[1] === v); bench(Math.sign(x) * 4.3, -(v + 2.2), 0, hk(-v)); }
  for (const x of [-6.6, 6.6]) W.dyn.push({ type: 'bin', x, y: hillY(x, -22.2) + 0.53, z: -22.2, yaw: 0, lid: 0x1f4d36 });
  // the mounds: flowers up them, and a line worn in the grass from the path to the foot of each
  MOUNDS.forEach((Mo, i) => {
    const F = FLOWERS[i % FLOWERS.length], B = sb(hk(-(Mo.v + Mo.L / 2)), 'lam');
    for (let k = 0; k < 54; k++) {
      const u = 0.8 + r() * (Mo.a + Mo.b + Mo.c * 0.6), w = (r() * 2 - 1) * (Mo.hw - 0.9); if (Math.abs(w) < 0.75 && r() < 0.8) continue; // (thin along the line people ride)
      const p = moundP(Mo, u, w), s2 = 0.1 + r() * 0.07; B.add(GEO.ico, M(p.x, p.y + s2 * 0.9, p.z, r() * 3, r() * 3, 0, s2, s2 * 1.25, s2), F[Math.floor(r() * F.length)]);
    }
    const sd = Math.sign(Mo.x), foot = moundP(Mo, 0.5, 0), pts = [];
    for (let t = 0; t <= 1.001; t += 0.125) { const e = t * t * (3 - 2 * t); pts.push([sd * 2.7 + (foot.x - sd * 2.7) * e, -(Mo.v - 26 + 26.5 * t)]); }
    ribbon(pts, 0.95, 'gravelO', (x, z) => hk(z), 0.03, 2, 0xb4bd74);
  });
  // what is to be had off them, and a word from the council about the biggest
  { const M1 = MOUNDS[1], p = moundP(M1, M1.a + M1.b + PICK.b[0], 0, PICK.b[1]); W.pickups.push({ k: LIST[0], x: p.x, y: p.y, z: p.z, reach: 2.8, reachY: 1.7 }); }
  { const M2 = MOUNDS[2], p = moundP(M2, M2.a + M2.b + PICK.c[0], 0, PICK.c[1]); W.pickups.push({ k: LIST[1], x: p.x, y: p.y, z: p.z, reach: 2.8, reachY: 1.7 }); // (anything that jumps it gets it)
    const q = moundP(M2, 1.5, 3.7 - M2.x); signPost(scene, q.x, q.y, q.z, facing(0), notice(['THIS MOUND', 'IS NOT A RAMP'], { h: 110 }), 1.2, 0.52, 1.1, { name: 'MOUND SIGN' }); }
  // the hedge round the edge of it, from the top down to the gate
  for (const sd of [-1, 1]) { let prev = [sd * 9.6, -1]; for (let v = 8; v <= GV; v += 7) { const p = [sd * (parkHalf(Math.min(v, GV - 2)) + 0.6), -Math.min(v, GV - 1)]; hedge(prev, p, 'bg-hedge'); prev = p; } }
  // trees: none near the top (they would spoil the view), a few clumps lower down towards the sides, a belt outside
  const clumps = [[-34, 96], [38, 118], [-44, 168], [31, 206], [-30, 226], [44, 160]];
  for (const [cx, cv] of clumps) for (let k = 0; k < 4; k++) { const x = cx + (r() - 0.5) * 13, v = cv + (r() - 0.5) * 16; if (Math.abs(x) > 24 && Math.abs(x) < parkHalf(v) - 4) tree(r, x, -v, 1.25 + r() * 0.9); }
  for (const sd of [-1, 1]) for (let v = 26; v < GV - 4; v += 15 + r() * 14) tree(r, sd * (parkHalf(Math.max(v, 12)) + 7 + r() * 16), -v, 1.4 + r() * 1.1, 'bg-trees', false);
  // one tree by itself, with a railing round it and a plaque, as the real hill has
  { const x = -27, v = 62; tree(r, x, -v, 1.5); const Rl = 2.2; for (let k = 0; k < 8; k++) { const a0 = k * TAU / 8, a1 = (k + 1) * TAU / 8; rails([x + Math.sin(a0) * Rl, -v + Math.cos(a0) * Rl], [x + Math.sin(a1) * Rl, -v + Math.cos(a1) * Rl], hk(-v), 0.9); }
    signPost(scene, x + 3.4, hillY(x + 3.4, -v + 1), -v + 1, facing(0) - 0.5, notice(['SHAKESPEARE’S TREE', ['Planted for him in 1864.', 22], ['He has yet to visit.', 22]], { h: 128 }), 1.4, 0.7, 0.9, { name: 'TREE PLAQUE' }); }
  // signs beside the path
  signPost(scene, 3.5, hillY(3.5, -45), -45, facing(0), notice(['KEEP OFF', 'THE GRASS'], { w: 192, h: 110, bg: '#1f4d36', fg: '#f4f1e6', border: '#f4f1e6' }), 0.9, 0.52, 0.7, { name: 'KEEP OFF THE GRASS' });
  signPost(scene, -4.6, hillY(-4.6, -128), -128, facing(0), notice(['PRIMSBURY PARK', ['A list of things you may not do', 22], ['is available on request', 22]], { h: 150 }), 1.5, 0.88, 1.1, { name: 'PARK NOTICE', twin: true });
  signPost(scene, -3.6, hillY(-3.6, -208), -208, facing(0), limitSign(5), 0.6, 0.6, 1.9, { name: 'SPEED LIMIT SIGN' });
  // ---- the avenue: the last of the way to the gate, done as the big park does its Broad Walk ----
  // a wide gravel walk between clipped hedges and limes, bowls of flowers on stone feet, and bedding either side
  // of the gate (the right-hand bed is the tall one: see gateAndRoad)
  { const pts = []; for (let v = AVENUE.v - 4; v <= GV - 0.4; v += 3.2) pts.push([0, -v]); ribbon(pts, 9, 'gravelO', (x, z) => hk(z), 0.035, 2.2, 0xfff6e2); }
  for (const sd of [-1, 1]) for (let v = AVENUE.v + 4; v < GV - 4; v += 9) tree(r, sd * (AVENUE.hw + 1.7), -v, 1.3, 'bg-trees', false);
  for (const [x, v] of [[-5.4, AVENUE.v + 6], [-5.4, AVENUE.v + 20], [-5.4, AVENUE.v + 34]]) tazza(x, -v, hk(-v), r); // (down the left only: the right is the way to the flowerbed)
  { // the left-hand bed: the one the council is proud of, flat on the ground
    const B = sb('road', 'lam'), M2 = sb('road', 'mark'), x0 = -(BED.x + BED.hw), x1 = -(BED.x - BED.hw), v0 = BED.v + 1.2, v1 = GV - 0.6, y = K.STREET + 0.03, COL = [0xd93a3a, 0xf2c81f, 0xf4f1e6, 0x8a4fb3, 0xe88aa6, 0xf0872e];
    M2.quad([x0, y, -v0], [x1, y, -v0], [x1, y, -v1], [x0, y, -v1], 0x5a4030);
    for (let v = v0 + 0.5; v < v1 - 0.3; v += 0.62) for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.62) { const k = 0.13 + r() * 0.07; B.add(GEO.ico, M(x + (r() - 0.5) * 0.2, y + k * 0.8, -v + (r() - 0.5) * 0.2, r() * 3, r() * 3, 0, k, k * 0.8, k), COL[Math.floor((v - v0 + Math.abs(x - (x0 + x1) / 2) * 0.7) / 0.95) % COL.length]); }
    for (const [a, b] of [[[x0, -v0], [x1, -v0]], [[x0, -v0], [x0, -v1]], [[x1, -v0], [x1, -v1]]]) run(a, b, 4, S => bx(B, S.F, 0.14, 0.2, S.l, 0, 0.1, 0, 0x3f6a2e)); }
  // a Penfold, where a Victorian park would have one: just inside the gate
  postbox(scene, 'penfold', -(PIER + 0.2), -(GV - 5.5), 0, 'road');
}
// (where each of those hangs: how far past the top of its mound, and how high above the ground there)
const PICK = { b: [4.2, 2.6], c: [4.5, 2.9] };
// what is to be collected, in the order it is met
const LIST = ['postcard', 'loveletter', 'airmail', 'bill', 'sternletter'];

// ---------------- the gate, the flowerbed, the road, the canal ----------------
const PIER = 3.6;
function gateAndRoad(scene) {
  const y = K.STREET, L = sb('road', 'lam'), M2 = sb('road', 'mark'), zg = -(K.GATE - 0.4);
  // gate piers with lanterns on, close either side of the path, and the park's railings along the road
  for (const sd of [-1, 1]) {
    const x = sd * PIER;
    tbox(sb('road', 'render'), frame(x, y, zg, 0), 0.95, 2.7, 0.95, 0, 1.35, 0, 0xd9d2c2, 1.2); bx(L, null, 1.15, 0.16, 1.15, x, y + 2.78, zg, 0xc2baa8);
    L.add(GEO.cyl6, M(x, y + 3.12, zg, 0, 0, 0, 0.17, 0.42, 0.17), 0xfff1bd); L.add(GEO.cone8, M(x, y + 3.43, zg, 0, 0, 0, 0.26, 0.2, 0.26), 0x1e2422);
    staticBox(x, y + 1.4, zg, 0.48, 1.4, 0.48, 0, { kind: 'wall', name: 'GATE PIER' }); W.nearTargets.push({ x, z: zg, r: 0.55, kind: 'GATE PIER' });
  }
  rails([-(PIER + 0.5), zg], [-92, zg], 'road', 1.35); rails([BED.x + BED.hw + 0.1, zg], [92, zg], 'road', 1.35);
  // the flowerbed (the ground and the wall are made in park.js): what grows in it, what the council says about it,
  // and what flying off the top of it is called
  { const r = rng(88), B = sb('road', 'lam'), COL = [0xd93a3a, 0xf2c81f, 0xf4f1e6, 0x8a4fb3, 0xe88aa6, 0xf0872e];
    for (let u = 0.9; u < BED.end - 0.2; u += 0.62) for (let w = -BED.hw + 0.75; w <= BED.hw - 0.7; w += 0.62) {
      if (Math.abs(w) < 0.5) continue; // (the bare stripe down the middle)
      const x = BED.x + w + (r() - 0.5) * 0.25, z = -(BED.v + u + (r() - 0.5) * 0.25), k = 0.13 + r() * 0.07;
      B.add(GEO.ico, M(x, hillY(x, z) + k * 0.8, z, r() * 3, r() * 3, 0, k, k * 0.8, k), COL[Math.floor((u + Math.abs(w) * 0.7) / 0.95) % COL.length]);
    }
    const lip = { x: BED.x, z: -(BED.v + BED.a + 0.4) };
    W.zones.push({ x: lip.x, z: lip.z - 2, y: hillY(lip.x, lip.z) - 0.9, r: 6.5, name: 'FLOWERBED', pts: 500 });
    W.pickups.push({ k: LIST[2], x: BED.x, y: K.STREET + 6.2, z: -(BED.wall + 6.7), reach: 2.6, reachY: 1.7 }); // (on the way up, over the road: fast or slow, it is in the way)
    W.bed = { x: BED.x, z: lip.z, y: hillY(lip.x, lip.z) };
    signPost(scene, PIER + 0.2, hillY(PIER + 0.2, -(BED.v - 1.5)), -(BED.v - 1.5), facing(0), notice(['PRIMSBURY IN BLOOM', ['Runner-up, 1987', 26], ['Please do not ride on the display', 20]], { h: 150 }), 1.5, 0.88, 1.0, { name: 'FLOWERBED SIGN', twin: true });
    const tex = signTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#1d4f9c'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 62px "Barlow Condensed",Arial'; g.fillText('35', 64, 68); });
    signPost(scene, BED.x + BED.hw + 0.7, hillY(BED.x + BED.hw + 0.7, -(BED.v - 16)), -(BED.v - 16), facing(0), tex, 0.6, 0.6, 1.9, { name: 'MINIMUM SPEED SIGN' }); }
  // the crossing: stripes, two beacons, yellow lines, a white line down the middle of the road
  for (let v = K.ROAD0 + 0.5; v < K.ROAD1 - 0.9; v += 1.3) M2.quad([-3.4, y + 0.012, -v], [3.4, y + 0.012, -v], [3.4, y + 0.012, -v - 0.65], [-3.4, y + 0.012, -v - 0.65], 0xf2f2ee);
  const mid = (K.ROAD0 + K.ROAD1) / 2;
  for (const sd of [-1, 1]) {
    for (const v of [K.ROAD0 + 0.25, K.ROAD0 + 0.5, K.ROAD1 - 0.5, K.ROAD1 - 0.25]) M2.quad([sd * 5, y + 0.012, -v + 0.05], [sd * 90, y + 0.012, -v + 0.05], [sd * 90, y + 0.012, -v - 0.05], [sd * 5, y + 0.012, -v - 0.05], 0xf2c81f);
    for (let x = 6; x < 90; x += 7) M2.quad([sd * x, y + 0.012, -mid - 0.05], [sd * (x + 3), y + 0.012, -mid - 0.05], [sd * (x + 3), y + 0.012, -mid + 0.05], [sd * x, y + 0.012, -mid + 0.05], 0xf2f2ee);
  }
  W.blink = [];
  for (const [x, v] of [[-4.2, K.ROAD0 - 0.6], [-4.2, K.ROAD1 + 0.6]]) {
    for (let i = 0; i < 6; i++) cy(L, null, 0.06, 0.4, x, y + 0.2 + i * 0.4, -v, i % 2 ? 0xf2f2ee : 0x1c1c1e, 8);
    const globe = new T.Mesh(new T.SphereGeometry(0.17, 12, 8), new T.MeshBasicMaterial({ color: 0xffa21f })); globe.position.set(x, y + 2.55, -v); scene.add(globe); W.blink.push(globe);
    staticCyl(x, y + 1.25, -v, 0.07, 1.25, { kind: 'pole', name: 'BELISHA BEACON' }); W.nearTargets.push({ x, z: -v, r: 0.2, kind: 'BELISHA BEACON' });
  }
  // railings along both banks, with a gap for the bridge; and on the far bank none at all on the right of it, under
  // the hole in the aviary's netting, which is where anything that has jumped the lot comes in to land
  const zn = -(K.CANAL0 - 0.55), zs = -(K.CANAL1 + 0.55), hw = BRIDGE.hw + 0.25;
  rails([-92, zn], [-hw, zn], 'road', 1.15); rails([hw, zn], [92, zn], 'road', 1.15);
  rails([-92, zs], [-hw, zs], 'road', 1.15); rails([AV.hw + 0.4, zs], [92, zs], 'road', 1.15);
  signPost(scene, -5.4, y, -(K.CANAL0 - 0.9), facing(0), notice(['PLEASE DO NOT PUT', 'TROLLEYS IN THE CANAL', ['Again', 26]], { h: 150 }), 1.3, 0.76, 1.3, { name: 'CANAL SIGN', twin: true });
  // on the pavement by the crossing, the big oval kind with two slots that London was given in 1899
  postbox(scene, 'double', -(PIER + 3.4), -(K.GATE + 0.75), Math.PI, 'road');
  // the road is shut a little way along in both directions, as roads are
  for (const [sd, why] of [[-1, 'Somebody will be along'], [1, 'No diversion. Sorry.']]) {
    const x = sd * 52, z0 = -(K.GATE - 0.3), z1 = -(K.CANAL0 - 0.6), zm = (z0 + z1) / 2, n = 6, Bq = sb('road', 'lam');
    for (let k = 0; k < n; k++) { const z = z0 + (z1 - z0) * (k + 0.5) / n, l = (z1 - z0) / n; for (let j = 0; j < 4; j++) bx(Bq, null, 0.09, 0.26, Math.abs(l) / 4 + 0.005, x, y + 0.88, z + l * (j - 1.5) / 4, (j + k * 4) % 2 ? 0xf2f2ee : 0xd9412b);
      for (const e of [-0.42, 0.42]) { bx(Bq, null, 0.5, 0.06, 0.07, x, y + 0.03, z + l * e, 0x2a2a2c); bx(Bq, null, 0.06, 0.78, 0.06, x, y + 0.42, z + l * e, 0x8d9399); } }
    staticBox(x, y + 0.55, zm, 0.2, 0.55, Math.abs(z1 - z0) / 2, 0, { kind: 'wall', name: 'ROAD CLOSED' });
    board(scene, x - sd * 0.08, y + 1.45, -(mid), -sd * Math.PI / 2, 2.4, 0.95, notice(['ROAD CLOSED', [why, 26]], { h: 110, bg: '#b3202a', fg: '#fff', border: '#fff' }));
    for (const z of [-(mid - 1.25), -(mid + 1.25)]) bx(Bq, null, 0.06, 1.0, 0.06, x, y + 1.4, z, 0x8d9399);
  }
  // an ice cream van at the kerb, shut
  { const car = makeCar('van', 0xf6e9ee, 7), x = -15.5, z = -(K.ROAD0 + 1.25), g = car.group; g.position.set(x, y, z); g.rotation.y = Math.PI / 2;
    const top = new Batch(); top.add(GEO.cone8, M(0, 2.75, 0.3, Math.PI, 0, 0, 0.3, 0.75, 0.3), 0xd9a85a); top.add(GEO.sph, M(0, 3.2, 0.3, 0, 0, 0, 0.36, 0.33, 0.36), 0xfff6e6); top.add(GEO.box, M(0.1, 3.5, 0.3, 0, 0, 0.5, 0.07, 0.4, 0.07), 0x5a3a22);
    top.add(GEO.box, M(0, 1.5, -0.2, 0, 0, 0, 1.97, 0.35, 3.0), 0xe890a8);
    g.add(new T.Mesh(top.geometry(), mats().lam)); DECOR.add(g, 'road');
    staticBox(x, y + 1.15, z, car.L / 2, 1.15, car.W / 2, 0, { kind: 'wall', name: 'ICE CREAM VAN' }); W.nearTargets.push({ x, z, r: 9, kind: 'WHITE VAN', box: { hx: car.L / 2, hz: car.W / 2, yaw: 0 } });
    board(scene, x + 0.5, y + 1.5, z + car.W / 2 + 0.02, 0, 2.6, 0.32, signTex(256, 32, (c, w, h) => { c.fillStyle = '#e890a8'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; textFit(c, 'MR DRIPPY · SHUT', w / 2, h / 2 + 1, w - 12, 24, '"Bungee","Arial Black",sans-serif', '400'); })); }
  // the footbridge: iron sides that are deepest at the banks, railings, and a post at each corner
  { const N = 16, iron = 0x23302a, I = sb('bg-bridge', 'lam'), soffit = v => y - 0.95 + 1.0 * (1 - ((v - BRIDGE.mid) / BRIDGE.half) ** 2);
    for (let k = 0; k < N; k++) {
      const v0 = BRIDGE.v0 + (BRIDGE.v1 - BRIDGE.v0) * k / N, v1 = BRIDGE.v0 + (BRIDGE.v1 - BRIDGE.v0) * (k + 1) / N, d0 = deckY(v0), d1 = deckY(v1);
      for (const sd of [-1, 1]) {
        const x = sd * (BRIDGE.hw + 0.06), a = [x, soffit(v0), -v0], b = [x, soffit(v1), -v1], c = [x, d1 + 0.12, -v1], d = [x, d0 + 0.12, -v0];
        sd < 0 ? I.quad(b, a, d, c, iron) : I.quad(a, b, c, d, iron);
        sb('road', 'bars').quad([x, d0 + 0.1, -v0], [x, d1 + 0.1, -v1], [x, d1 + 1.25, -v1], [x, d0 + 1.25, -v0], iron, [v0 / 0.56, 0, v1 / 0.56, 1]);
        seg(I, null, [x, d0 + 1.27, -v0], [x, d1 + 1.27, -v1], 0.035, iron);
      }
      I.quad([-BRIDGE.hw, soffit(v0), -v0], [-BRIDGE.hw, soffit(v1), -v1], [BRIDGE.hw, soffit(v1), -v1], [BRIDGE.hw, soffit(v0), -v0], 0x1a2420);
    }
    for (const sd of [-1, 1]) {
      staticBox(sd * (BRIDGE.hw + 0.07), y + 0.9, -BRIDGE.mid, 0.07, 0.85, BRIDGE.half, 0, { kind: 'wall', name: 'BRIDGE RAILINGS' });
      for (const v of [BRIDGE.v0 + 0.2, BRIDGE.v1 - 0.2]) { const x = sd * (BRIDGE.hw + 0.1); bx(I, null, 0.24, 1.5, 0.24, x, y + 0.75, -v, iron); I.add(GEO.sph, M(x, y + 1.62, -v, 0, 0, 0, 0.17, 0.17, 0.17), iron); staticBox(x, y + 0.75, -v, 0.13, 0.75, 0.13, 0, { kind: 'wall', name: 'BRIDGE POST' }); }
    } }
  // a narrowboat, tied up below where nobody can get at it
  { const F = frame(-25, K.WATER, -(K.CANAL0 + 1.35), Math.PI / 2), Bt = sb('bg-bridge', 'lam');
    bx(Bt, F, 2.05, 0.75, 17, 0, 0.2, 0, 0x1d2b3a); bx(Bt, F, 1.75, 0.95, 11.5, 0, 0.95, -0.6, 0x7a1f24); bx(Bt, F, 1.85, 0.07, 11.7, 0, 1.45, -0.6, 0x1d2b3a);
    for (const z of [-4.6, -2.6, -0.6, 1.4, 3.4]) bx(Bt, F, 1.77, 0.3, 0.75, 0, 1.03, z, 0xe8d9a8);
    cy(Bt, F, 0.09, 0.5, 0.45, 1.72, 2.6, 0x1c1c1e, 6); bx(Bt, F, 0.5, 0.3, 0.9, 0, 0.72, 7.2, 0x1d2b3a);
    const name = board(scene, 0, 0, 0, 0, 3.6, 0.42, signTex(256, 32, (g, w, h) => { g.fillStyle = '#7a1f24'; g.fillRect(0, 0, w, h); g.fillStyle = '#f1e4bd'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'UNSINKABLE II', w / 2, h / 2 + 1, w - 16, 26, '"Bungee","Arial Black",sans-serif', '400'); }));
    name.position.copy(wp(F, 0.885, 1.02, 4.9)); name.rotation.y = Math.PI; }
}

// ---------------- what is beyond: the skyline, the sun coming up, streets round the park ----------------
function beyond(scene) {
  const B = new Batch(), far = 0x97a3b8, near = 0xb9bcc6, Z = -1750, Y = 6;
  // (each is a pale lower part and a darker upper part, so that it comes up out of the haze)
  const tower = (x, w, h, d = w, c = far) => { B.add(GEO.box, M(x, Y + h * 0.2, Z, 0, 0, 0, w, h * 0.4, d), 0xd9cfcd); B.add(GEO.box, M(x, Y + h * 0.7, Z, 0, 0, 0, w, h * 0.6, d), c); };
  const r = rng(5);
  for (let x = -1500; x < 1500; x += 34 + r() * 40) tower(x, 30 + r() * 46, 46 + r() * 70, 30, near);                 // roofs along the bottom of the sky
  for (const [x, w, h] of [[-1180, 46, 250], [-1120, 40, 215], [-1245, 40, 200]]) { tower(x, w, h); B.add(GEO.cone8, M(x, Y + h + 14, Z, 0, Math.PI / 4, 0, w * 0.62, 28, w * 0.62), far); } // the far towers, east
  for (const [x, w, h] of [[-640, 50, 205], [-575, 44, 265], [-520, 40, 175], [-470, 56, 150], [-705, 40, 160]]) tower(x, w, h);   // the City
  B.add(GEO.cone8, M(-520, Y + 195, Z, 0, 0, 0, 22, 44, 22), far);
  B.add(GEO.cyl12, M(-250, Y + 62, Z, 0, 0, 0, 30, 30, 30), near); B.add(GEO.sph, M(-250, Y + 82, Z, 0, 0, 0, 30, 34, 30), far); B.add(GEO.cyl6, M(-250, Y + 124, Z, 0, 0, 0, 5, 22, 5), far); // the cathedral
  B.add(GEO.cone8, M(-60, Y + 160, Z, 0, Math.PI / 4, 0, 34, 320, 34), far);                                         // the tall pointed one
  { const x = 330, z = Z + 420; B.add(GEO.cyl12, M(x, Y + 65, z, 0, 0, 0, 9, 130, 9), near); B.add(GEO.cyl12, M(x, Y + 150, z, 0, 0, 0, 15, 46, 15), far); B.add(GEO.cyl12, M(x, Y + 187, z, 0, 0, 0, 5, 30, 5), far); } // the telecom tower, which is nearer
  { const x = 640, ring = new T.TorusGeometry(64, 2.6, 5, 30); B.add(ring, M(x, Y + 90, Z, 0, 0.5, 0), far); B.add(GEO.box, M(x - 16, Y + 45, Z, 0, 0, 0.35, 4, 96, 4), far); B.add(GEO.box, M(x + 16, Y + 45, Z, 0, 0, -0.35, 4, 96, 4), far); } // the wheel
  const sky = new T.Mesh(B.geometry(), new T.MeshBasicMaterial({ vertexColors: true, fog: false })); sky.userData.background = true; scene.add(sky);
  const sun = new T.Mesh(new T.CircleGeometry(70, 24), new T.MeshBasicMaterial({ color: 0xfff0cf, fog: false })); sun.position.set(-1500, 235, -1320); sun.lookAt(0, 60, 0); sun.userData.background = true; scene.add(sun);
  // streets either side of the park: the pale terraces this part of town is known for
  const H = sb('bg-town', 'lam'), RF = sb('bg-town', 'roof'), PASTEL = [0xf2d9d2, 0xdfe8ee, 0xf3ecc9, 0xdcead8, 0xe9dcef, 0xf4f1e6, 0xf2ddc0];
  for (const sd of [-1, 1]) for (let v = 30; v < K.GATE - 20; v += 9.4) {
    // (each faces the park across its street, and the row follows the curve of the park's edge)
    const x = sd * (parkHalf(v) + 62), h = 9.5 + (Math.floor(v) % 3) * 0.8, F = frame(x, hillY(x, -v) - 0.5, -v, Math.atan2(sd * (parkHalf(v + 2) - parkHalf(v - 2)) / 4, -1));
    bx(H, F, 10, h, 9, 0, h / 2, 0, PASTEL[Math.floor(r() * PASTEL.length)]); RF.add(GEO.prism, FM(F, 0, h, 0, 0, 0, 0, 10.2, 2.6, 9.2), 0xffffff, [4, 2]);
    for (const wy of [2.2, 5.2, 8]) bx(H, F, 0.1, 1.5, 5.6, sd * 5.02, wy, 0, 0x4a545e);
  }
  // and trees along the canal either side of the zoo, and the edge of the big park beyond it
  const rt = rng(61);
  for (const sd of [-1, 1]) for (let x = 62; x < 330; x += 13 + rt() * 12) tree(rt, sd * x, -(K.CANAL1 + 4 + rt() * 9), 1.3 + rt(), 'bg-trees', false);
  for (let k = 0; k < 44; k++) { const sd = k % 2 ? 1 : -1; tree(rt, sd > 0 ? 104 + rt() * 230 : -(78 + rt() * 250), -(432 + rt() * 450), 1.5 + rt() * 1.2, 'bg-trees', false); }
}

// ---------------- the zoo ----------------
// In the order it is met: the aviary, the giraffes, the penguin pool, and the shops.
// a place on the route, s metres along and d to the right, as a frame whose -z looks along the route
const zf = (s, d = 0) => { const p = P(s, d); return { p, th: p.th, yaw: -p.th, F: frame(p.x, p.y, p.z, -p.th) }; };
const xz = (s, d) => { const p = P(s, d); return [p.x, p.z]; };
// a low wall with green railings on it
function fence(a, b, key) {
  run(a, b, 9, S => tbox(sb(key, 'render'), S.F, 0.3, 0.75, S.l + 0.02, 0, 0.18, 0, 0xe6e0d2, 1.2));
  rails(a, b, key, 0.85, 0x2c5f3f, 0.5);
}
// a building beside the route: len along it, dep back from it
function hut(s, d, len, h, dep, mat, tint, name, roof = 'roof') {
  const Z = zf(s, d);
  tbox(sb('bg-zoo', mat), Z.F, dep, h + 0.6, len, 0, h / 2 - 0.3, 0, tint, 1.4);
  sb('bg-zoo', roof).add(GEO.prism, FM(Z.F, 0, h, 0, 0, 0, 0, dep + 0.9, 1.9, len + 0.9), 0xffffff, [3, 3]);
  staticBox(Z.p.x, Z.p.y + h / 2, Z.p.z, dep / 2, h / 2 + 0.3, len / 2, Z.yaw, { kind: 'house', name });
  Z.dep = dep; return Z;
}
// a board on the side of a building that looks at the route (side: 1 if the building is on the left), u metres back along it
const sideBoard = (scene, Z, side, u, y, w, h, tex) => { const c = wp(Z.F, side * (Z.dep / 2 + 0.04), y, u); return board(scene, c.x, c.y, c.z, Z.yaw + side * Math.PI / 2, w, h, tex); };
// a board on a fence, turned a little towards whoever is coming
const fenceBoard = (scene, s, d, w, h, tex) => {
  const side = -Math.sign(d), turn = 0.42, out = w / 2 * Math.sin(turn) + 0.1, p = P(s, d + side * out, 1.02), m = board(scene, p.x, p.y, p.z, -p.th + side * (Math.PI / 2 - turn), w, h, tex);
  // (its near end is on the fence; a post holds up the end that stands out from it)
  const q = P(s + w / 2 * Math.cos(turn), d + side * (2 * out - 0.1)); bx(sb(zk(q.x, q.z), 'lam'), null, 0.07, 1.5, 0.07, q.x, q.y + 0.75, q.z, 0x2c5f3f); staticCyl(q.x, q.y + 0.75, q.z, 0.06, 0.75, { kind: 'pole', name: 'SIGN' });
  return m;
};
// a striped awning along the front of a building (side: 1 if the building is on the left)
function awning(Z, side, len, y, a, b) { const L = sb('bg-zoo', 'lam'), n = Math.round(len / 1.0); for (let k = 0; k < n; k++) bx(L, Z.F, 1.5, 0.08, len / n, side * (Z.dep / 2 + 0.7), y, -len / 2 + (k + 0.5) * len / n, k % 2 ? a : b, 0, 0, side * -0.32); }

// The fences down both sides of the route, from the aviary to the shops: close in past the giraffes, wide round the pool.
const FENCE = [[SEC.AV1, 5.6], [POOL.s - 36, 5.6], [POOL.s - 24, 20.5], [POOL.s + 38, 20.5], [POOL.s + 52, 7.5], [SEC.PLAZA - 2, 7.5], [SEC.PLAZA + 12, 17.6], [SEC.PLAZA + 19.4, 17.6]];
const fenceAt = s => { const i = Math.max(0, FENCE.findIndex((f, k) => FENCE[k + 1] && FENCE[k + 1][0] > s)), [s0, d0] = FENCE[i], [s1, d1] = FENCE[i + 1]; return d0 + (d1 - d0) * clamp((s - s0) / (s1 - s0), 0, 1); };
function zooGround(scene) {
  const r = rng(71);
  // the path, from the bridge to the pool and from the pool to the shops (the pool has its own paving round it)
  { const pts = []; for (let s = BRIDGE.v1 - 0.3; s <= POOL.s + POOL.A0 - 5.9; s += 3) pts.push(xz(s, 0)); ribbon(pts, 7, 'tarmacO', (x, z) => -z < ZOO + 6 ? 'road' : zk(x, z), 0.03); }
  { const pts = []; for (let s = POOL.s + POOL.A1 + 5; s <= SEC.PLAZA + 19; s += 3) pts.push(xz(s, 0)); ribbon(pts, 7, 'tarmacO', zk, 0.03); }
  for (const sd of [-1, 1]) { let prev = null; for (let i = 0; i < FENCE.length - 1; i++) { const [s0, d0] = FENCE[i], [s1, d1] = FENCE[i + 1], n = Math.max(1, Math.ceil((s1 - s0) / 8)); for (let k = i ? 1 : 0; k <= n; k++) { const q = xz(s0 + (s1 - s0) * k / n, sd * (d0 + (d1 - d0) * k / n)); if (prev) fence(prev, q, zk(q[0], q[1])); prev = q; } } }
  // trees and bushes behind the fences
  for (let s = SEC.AV1 + 6; s < SEC.END - 4; s += 8 + r() * 9) for (const sd of [-1, 1]) {
    if (HOUSES.some(([hs, hd, hl]) => Math.sign(hd) === sd && Math.abs(s - hs) < hl / 2 + 6)) continue; // (not through a house)
    const p = P(s + r() * 5, sd * (fenceAt(s) + 7 + r() * 20)); tree(r, p.x, p.z, 1.2 + r() * 0.9, 'bg-trees', false);
  }
  for (let s = SEC.AV1 + 3; s < SEC.PLAZA; s += 5 + r() * 7) for (const sd of [-1, 1]) {
    const p = P(s, sd * (fenceAt(s) + 1.3 + r() * 1.2)), k = 0.7 + r() * 0.7, Bs = sb(zk(p.x, p.z), 'lam');
    Bs.add(GEO.ico, M(p.x, p.y + 0.55 * k, p.z, r(), r(), 0, 0.95 * k, 0.75 * k, 0.95 * k), pick(r, LEAF)); if (r() < 0.5) Bs.add(GEO.ico, M(p.x + 0.7 * k, p.y + 0.4 * k, p.z + 0.3, r(), r(), 0, 0.65 * k, 0.5 * k, 0.65 * k), pick(r, LEAF));
  }
}
// (the houses beside the route, for keeping trees out of them: where along it, how far to the side, how long)
const HOUSES = [[SEC.AV1 + 30, -17, 16], [SEC.AV1 + 79, 13.5, 15], [SEC.PLAZA + 30, -22, 22], [SEC.PLAZA + 30, 22, 22]];

// a doorway across the path with chains hanging in it, as the aviary has at each end to keep the birds in
function chainDoor(scene, s, hw, texts) {
  const G = zf(s), L = sb('bg-zoo', 'lam'), grey = 0x9aa3a8;
  for (const sd of [-1, 1]) { bx(L, G.F, 0.36, 4.1, 0.36, sd * hw, 2.05, 0, grey); colBox(G.F, G.yaw, 0.36, 4.1, 0.36, sd * hw, 2.05, 0, { kind: 'wall', name: 'DOOR POST' }); W.nearTargets.push({ x: P(s, sd * hw).x, z: P(s, sd * hw).z, r: 0.3, kind: 'DOOR POST' }); }
  bx(L, G.F, 2 * hw + 0.36, 0.3, 0.3, 0, 4.0, 0, grey);
  for (let x = -hw + 0.35; x < hw - 0.2; x += 0.42) bx(L, G.F, 0.035, 1.75 + 0.18 * Math.sin(x * 5), 0.035, x, 3.0, 0, 0xc9ced2); // (they stop short of anything on wheels)
  texts.forEach(([side, t, w, h, yy]) => { const c = wp(G.F, 0, yy, side * 0.2); board(scene, c.x, c.y, c.z, G.yaw + (side > 0 ? 0 : Math.PI), w, h, t); });
  return G;
}
// a bird, standing: what it stands on is up to whoever asks
function bird(B, F, x, y, z, col, o = {}) {
  const k = o.k || 1, leg = (o.leg || 0.35) * k, beak = o.beak || 0xe8962a;
  for (const sx of [-0.05, 0.05]) bx(B, F, 0.02 * k, leg, 0.02 * k, x + sx * k, y + leg / 2, z, o.legCol || 0x4a4038);
  B.add(GEO.sph, FM(F, x, y + leg + 0.14 * k, z, 0.25, 0, 0, 0.13 * k, 0.15 * k, 0.24 * k), col);
  bx(B, F, 0.045 * k, (o.neck || 0.3) * k, 0.045 * k, x, y + leg + 0.24 * k + (o.neck || 0.3) * k / 2, z - 0.17 * k, col, 0.25);
  B.add(GEO.sph, FM(F, x, y + leg + 0.28 * k + (o.neck || 0.3) * k, z - 0.24 * k, 0, 0, 0, 0.065 * k, 0.065 * k, 0.08 * k), col);
  B.add(GEO.cone8, FM(F, x, y + leg + 0.26 * k + (o.neck || 0.3) * k, z - 0.38 * k, -Math.PI / 2 - (o.droop || 0), 0, 0, 0.022 * k, (o.bill || 0.18) * k, 0.022 * k), beak);
}

// ---- the aviary ----
// The real one stands on the bank of the canal just here: four frames of aluminium tube, each a pyramid on its
// point, a pair at either end, with a pair of heavier tubes leaning out between them and the whole lot held
// together by cables and wrapped in black netting. You walk through it; it was the first in the country you could.
// Here you ride through it, and on the right the netting has a hole in it of roughly the size of a trolley.
const AV = { hw: 17, pk: 21, mid: 25 };
function aviary(scene) {
  const s0 = K.CANAL1 + 1.0, s1 = SEC.AV1, sm = (s0 + s1) / 2, A = sb('bg-zoo', 'lam'), N = sb('bg-zoo', 'net'), alu = 0xb8c0c4, y = K.STREET;
  const pt = (s, d, h) => { const p = P(s, d); return [p.x, p.y + h, p.z]; }, tube = (a, b, r = 0.2) => seg(A, null, a, b, r, alu);
  const PK = [[s0 + 10, -9], [s0 + 10, 9], [s1 - 10, -9], [s1 - 10, 9]].map(([s, d]) => pt(s, d, AV.pk)), MID = [-1, 1].map(sd => pt(sm, sd * 13, AV.mid));
  // the four pyramids: three legs each, and the ties between their feet
  [[s0, -1, 1], [s0, 1, 1], [s1, -1, -1], [s1, 1, -1]].forEach(([s, sd, dir], i) => {
    const feet = [pt(s, sd * AV.hw, 0), pt(s, sd * 12, 0), pt(s + dir * 23, sd * AV.hw, 0)];
    for (const f of feet) tube(f, PK[i]); tube(feet[0], feet[2], 0.12); tube(feet[0], feet[1], 0.12);
    for (const f of feet) staticCyl(f[0], f[1] + 1.2, f[2], 0.3, 1.2, { kind: 'pole', name: 'AVIARY' });
  });
  // the leaning pair on each side, and the cables: along each side over the tops, and across
  for (const sd of [-1, 1]) { const m = MID[sd < 0 ? 0 : 1]; for (const ds of [-9, 9]) { const f = pt(sm + ds, sd * AV.hw, 0); tube(f, m, 0.3); staticCyl(f[0], f[1] + 1.2, f[2], 0.36, 1.2, { kind: 'pole', name: 'AVIARY' }); }
    const a = PK[sd < 0 ? 0 : 1], b = PK[sd < 0 ? 2 : 3]; seg(A, null, a, m, 0.05, 0x3a4044); seg(A, null, m, b, 0.05, 0x3a4044); }
  seg(A, null, PK[0], PK[1], 0.05, 0x3a4044); seg(A, null, PK[2], PK[3], 0.05, 0x3a4044); seg(A, null, MID[0], MID[1], 0.05, 0x3a4044);
  // the netting: roof, sides and ends, each a see-through pattern on a few flat pieces. (None over the doors, and
  // none at the canal end on the right, where it has been flown through.)
  const Hz = sb('bg-zoo', 'haze'), net = (a, b, c, d) => { const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]); N.quad(a, b, c, d, 0x23282b, [0, 0, w / 2.2, h / 2.2]); Hz.quad(a, b, c, d, 0xffffff); };
  net(PK[0], PK[1], MID[1], MID[0]); net(MID[0], MID[1], PK[3], PK[2]);
  for (const sd of [-1, 1]) { const i = sd < 0 ? 0 : 1, m = MID[i]; net(pt(s0, sd * AV.hw, 0), pt(sm, sd * AV.hw, 0), m, PK[i]); net(pt(sm, sd * AV.hw, 0), pt(s1, sd * AV.hw, 0), PK[i + 2], m); }
  net(pt(s0, -AV.hw, 0), pt(s0, -3.5, 0), pt(s0, -3.5, 4.1), PK[0]); net(pt(s0, -3.5, 4.1), pt(s0, 3.5, 4.1), PK[1], PK[0]);
  net(pt(s1, -AV.hw, 0), pt(s1, -3.6, 0), pt(s1, -3.6, 4.1), PK[2]); net(pt(s1, -3.6, 4.1), pt(s1, 3.6, 4.1), PK[3], PK[2]); net(pt(s1, 3.6, 0), pt(s1, AV.hw, 0), PK[3], pt(s1, 3.6, 4.1));
  // a kerb round the foot of it, which is all that is solid
  for (const sd of [-1, 1]) { wall(xz(s0 + 0.3, sd * AV.hw), xz(s1, sd * AV.hw), 'bg-zoo', 0.7, 'render', 0.3, 'AVIARY WALL', 0xc9ced2); wall(xz(s1, sd * 3.8), xz(s1, sd * AV.hw), 'bg-zoo', 0.7, 'render', 0.3, 'AVIARY WALL', 0xc9ced2); }
  wall(xz(s0 + 0.3, -AV.hw), xz(s0 + 0.3, -3.7), 'bg-zoo', 0.7, 'render', 0.3, 'AVIARY WALL', 0xc9ced2);
  // (the netting itself stops anything that would otherwise go over the kerb)
  { const netCol = (a, b) => run(a, b, 20, S => { const c = wp(S.F, 0, 2.6, 0); staticBox(c.x, c.y, c.z, 0.05, 1.9, S.l / 2, S.yaw, { kind: 'wall', name: 'NETTING' }, S.pitch); });
    for (const sd of [-1, 1]) { netCol(xz(s0 + 0.3, sd * AV.hw), xz(s1, sd * AV.hw)); netCol(xz(s1, sd * 3.9), xz(s1, sd * AV.hw)); } netCol(xz(s0 + 0.3, -AV.hw), xz(s0 + 0.3, -3.8)); }
  // the doors: in off the bridge under the name of the place, and out at the far end
  chainDoor(scene, s0 + 0.3, 3.5, [[1, fascia('PRIMSBURY ZOO', { bg: '#1f4d36', fg: '#f1e4bd', w: 512, h: 64, size: 48 }), 7.2, 0.9, 4.75]]);
  chainDoor(scene, s1, 3.6, [[1, notice(['YOU ARE NOW LEAVING THE AVIARY', ['Please check your trolley for birds', 26]], { w: 512, h: 96 }), 6.4, 1.2, 4.9]]);
  { const p = P(s0 + 7, -5.3); signPost(scene, p.x, p.y, p.z, facing(p.th), notice(['THE LORD SLOWDOWN', 'AVIARY', ['Do not overtake the birds', 24]], { h: 150 }), 1.6, 0.94, 1.2, { name: 'AVIARY SIGN', twin: true }); }
  { const p = P(s0 + 26, -5.3); signPost(scene, p.x, p.y, p.z, facing(p.th), notice(['CLOSED', ['The animals are not', 22], ['morning people either', 22]], { h: 128, bg: '#b3202a', fg: '#fff', border: '#fff' }), 1.5, 0.75, 1.2, { name: 'CLOSED SIGN', twin: true }); }
  // the zoo's own pillar box, which takes donations and is painted accordingly
  { const p = P(s0 + 3.2, -4.9); postbox(scene, 'zebra', p.x, p.z, 0, 'road', { name: 'ZEBRA BOX' }); }
  // who lives here: flamingos at their pool, and the ones with the long beaks up on the perches, out of the way
  // of the path and of anything coming in through the hole
  const Bd = sb(zk(...xz(sm, 0)), 'lam'), r = rng(9);
  { const c = P(sm - 8, -10.5), M2 = sb('road', 'mark'); const g = new T.CircleGeometry(4.2, 14); g.rotateX(-Math.PI / 2); M2.add(g, M(c.x, c.y + 0.03, c.z, 0, 0, 0, 1.25, 1, 0.85), 0x7fb6c4);
    for (let k = 0; k < 5; k++) { const a = k * 1.3 + 0.4, rr = 1.2 + r() * 2.2; bird(Bd, frame(c.x + Math.cos(a) * rr * 1.2, c.y, c.z + Math.sin(a) * rr * 0.8, r() * 6), 0, 0, 0, pick(r, [0xf2a0b4, 0xf7b8c6, 0xef8fa8]), { leg: 0.62, neck: 0.5, k: 1.15, beak: 0x2a2224, legCol: 0xe58aa0, droop: 0.5, bill: 0.12 }); } }
  for (const [s, d, h] of [[s0 + 30, -12.5, 2.6], [s0 + 44, 11.5, 3.1], [s0 + 56, -9.5, 2.2], [s0 + 62, 12.5, 2.7], [s0 + 16, -12, 3.2]]) {
    const p = P(s, d), F = frame(p.x, p.y, p.z, r() * 6); cy(Bd, F, 0.07, h, 0, h / 2, 0, 0x6a5038, 6); bx(Bd, F, 1.7, 0.07, 0.07, 0, h - 0.1, 0, 0x6a5038); bx(Bd, F, 0.07, 0.07, 1.1, 0, h - 0.6, 0, 0x6a5038);
    bird(Bd, F, -0.5, h - 0.07, 0, 0xf4f1e6, { beak: 0x2a2224, droop: 0.6, bill: 0.26 }); if (r() < 0.7) bird(Bd, F, 0.45, h - 0.07, 0, 0xf4f1e6, { beak: 0x2a2224, droop: 0.6, bill: 0.26, k: 0.9 });
    staticCyl(p.x, p.y + h / 2, p.z, 0.1, h / 2, { kind: 'pole', name: 'PERCH' }); W.nearTargets.push({ x: p.x, z: p.z, r: 0.2, kind: 'PERCH' });
  }
  for (const [s, d] of [[s0 + 38, -13.5], [s0 + 52, 13.8], [s0 + 66, -13]]) { const p = P(s, d); tree(r, p.x, p.z, 1.15, zk(p.x, p.z), true); }
}

// ---- past the giraffes ----
// A giraffe, as it is seen from the path: on the far side of the fence, with its neck over it. (F: where it stands,
// -z towards the path; lean: how far over)
function giraffe(F, lean = 0.62) {
  const Gf = sb('bg-zoo', 'lam'), tan = 0xdcae52, brown = 0x8a5a2a, c = Math.cos(lean), sn = Math.sin(lean), nl = 3.3, bz = -0.75, by = 2.55;
  bx(Gf, F, 0.62, 0.85, 1.7, 0, 2.25, 0, tan); for (const [x, z] of [[-0.22, -0.65], [0.22, -0.65], [-0.22, 0.65], [0.22, 0.65]]) bx(Gf, F, 0.15, 1.85, 0.15, x, 0.92, z, tan);
  const hy = by + nl * c, hz = bz - nl * sn; // (the top of its neck)
  bx(Gf, F, 0.3, nl, 0.34, 0, by + nl * c / 2, bz - nl * sn / 2, tan, -lean);
  bx(Gf, F, 0.3, 0.34, 0.74, 0, hy + 0.05, hz - 0.36, tan, 0.25); bx(Gf, F, 0.2, 0.2, 0.3, 0, hy - 0.08, hz - 0.78, 0xecd8a8, 0.25);
  for (const sx of [-0.09, 0.09]) { bx(Gf, F, 0.05, 0.24, 0.05, sx, hy + 0.32, hz - 0.14, brown); bx(Gf, F, 0.03, 0.05, 0.03, sx * 1.8, hy + 0.12, hz - 0.52, 0x1a1210); }
  bx(Gf, F, 0.06, 0.9, 0.06, 0, 2.1, 0.93, brown, 0.3);
  for (const [x, yy, z] of [[0.315, 2.4, -0.4], [0.315, 2.1, 0.3], [-0.315, 2.35, 0.1], [-0.315, 2.15, -0.5]]) bx(Gf, F, 0.03, 0.3, 0.34, x, yy, z, brown, -0.2);
  for (const t of [0.3, 0.55, 0.8]) bx(Gf, F, 0.31, 0.28, 0.2, 0, by + nl * c * t, bz - nl * sn * t + 0.09, brown, -lean);
}
function walk(scene) {
  const L = sb('bg-zoo', 'lam'), a = SEC.AV1;
  // four of them, two a side, looking down at whoever is coming
  for (const [s, sd, lean, turn] of [[a + 16, -1, 0.95, 0.15], [a + 29, 1, 0.85, -0.1], [a + 43, -1, 0.9, -0.2], [a + 56, 1, 1.0, 0.12]]) { const p = P(s, sd * (fenceAt(s) + 1.5)); giraffe(frame(p.x, p.y, p.z, -p.th + sd * Math.PI / 2 + turn), lean); }
  { const Z = hut(HOUSES[0][0], HOUSES[0][1], HOUSES[0][2], 9, 10, 'brickB', 0xffffff, 'GIRAFFE HOUSE', 'tile'); for (const u of [-4.6, 0, 4.6]) bx(L, Z.F, 0.12, 7, 2.3, 5.02, 3.5, u, 0x16191a);
    sideBoard(scene, Z, 1, 0, 8.1, 9, 1.1, fascia('THE UPPER CRUST', { bg: '#6f5a3a', fg: '#f1e4bd', w: 512, h: 64, size: 44 })); }
  fenceBoard(scene, a + 8, -5.6, 1.9, 0.95, notice(['GIRAFFES', ['They can see your house from here', 20]], { h: 128 }));
  fenceBoard(scene, a + 36, 5.6, 2.0, 0.9, notice(['PLEASE DO NOT FEED', 'THE INFLUENCERS'], { h: 110 }));
  // the monkeys' place, and its one tenant, who comes to meet callers
  { const Z = hut(HOUSES[1][0], HOUSES[1][1], HOUSES[1][2], 4.8, 8, 'brickY', 0xffffff, 'MONKEY HOUSE'); bx(L, Z.F, 0.12, 2.5, 2.2, -4.02, 1.25, 0, 0x16191a);
    sideBoard(scene, Z, -1, 0, 3.6, 8.4, 0.9, fascia('MONKEY BUSINESS PARK', { bg: '#1f4d36', fg: '#f1e4bd', w: 512, h: 56, size: 40 }));
    sideBoard(scene, Z, -1, 3.4, 1.5, 1.2, 0.6, notice([['UNITS TO LET', 34], ['Enquire within. Bring fruit.', 20]], { w: 256, h: 128 }));
    sideBoard(scene, Z, -1, -2.4, 1.5, 0.9, 0.5, notice([['BACK IN', 40], ['5 MINS', 40]], { w: 128, h: 72, border: '#111', fg: '#111' })); }
  W.peds.push({ kind: 'chimp', s: a + 71, walk: { d0: -4.2, d1: 4.2, v: 1.3 }, runs: { see: 72, stop: 25, off: 3, v: 7.5, back: 34 }, name: 'CHIMP MY RIDE', pts: 700, goal: 'chimp', big: true });
  { const p = P(a + 6, 4.7); signPost(scene, p.x, p.y, p.z, facing(p.th), signTex(128, 160, (g, w, h) => {
      g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#b3202a'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'MISSING', w / 2, 20, w - 14, 30);
      g.fillStyle = '#2b2420'; g.beginPath(); g.arc(64, 74, 26, 0, 7); g.fill(); for (const sx of [-1, 1]) { g.fillStyle = '#c79f82'; g.beginPath(); g.arc(64 + sx * 28, 72, 9, 0, 7); g.fill(); }
      g.fillStyle = '#c79f82'; g.beginPath(); g.ellipse(64, 80, 17, 15, 0, 0, 7); g.fill(); g.fillStyle = '#1a1210'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(64 + sx * 8, 72, 2.6, 0, 7); g.fill(); } g.fillRect(55, 88, 18, 2);
      g.fillStyle = '#1c2a22'; textFit(g, 'CHIMP. Answers to Gary.', w / 2, 118, w - 12, 15); textFit(g, 'Last seen near the gift shop.', w / 2, 138, w - 12, 13, undefined, '600');
    }), 1.0, 1.25, 1.0, { name: 'MISSING POSTER' }); }
  // (he has a pillar box of his own: they painted some gold for the champions of 2012, and the zoo felt left out)
  { const p = P(a + 84, -4.9); postbox(scene, 'gold', p.x, p.z, -p.th, zk(p.x, p.z), { name: 'GOLD PILLAR BOX' });
    fenceBoard(scene, a + 86.6, -5.6, 1.5, 0.75, notice(['PAINTED GOLD FOR GARY', ['Gold medal, the hammer (thrown)', 22]], { h: 128, bg: '#f6e7b0', fg: '#3a2e10', border: '#a8862a' })); }
  { const p = P(a + 92, -2.4, 0.95); W.pickups.push({ k: LIST[3], x: p.x, y: p.y, z: p.z }); }
  // a tortoise, out on the path, and a sign that explains
  { const p = P(a + 100, 5.0); signPost(scene, p.x, p.y, p.z, facing(p.th), notice(['TORTOISE', ['Running late', 30]], { w: 192, h: 110 }), 0.95, 0.54, 0.9, { name: 'TORTOISE SIGN' });
    const q = P(a + 106, 2.3), F = frame(q.x, q.y, q.z, -q.th + 1.1), Tt = sb(zk(q.x, q.z), 'lam');
    Tt.add(GEO.sph, FM(F, 0, 0.16, 0, 0, 0, 0, 0.3, 0.2, 0.38), 0x6a7a3a); Tt.add(GEO.sph, FM(F, 0, 0.14, -0.42, 0, 0, 0, 0.08, 0.07, 0.11), 0x8a9a5a); for (const [x, z] of [[-0.24, -0.22], [0.24, -0.22], [-0.24, 0.24], [0.24, 0.24]]) bx(Tt, F, 0.1, 0.1, 0.12, x, 0.05, z, 0x8a9a5a);
    staticBox(q.x, q.y + 0.1, q.z, 0.26, 0.12, 0.34, -q.th + 1.1, { kind: 'ground', name: 'TORTOISE' }); W.namedBumps = [{ x: q.x, z: q.z, r: 1.3, name: 'TORTOISE', pts: 150 }]; }
  fenceBoard(scene, a + 116, 5.6, 1.7, 0.85, notice(['LION', ['may contain lion', 30]], { h: 128 }));
  // a pig of distinction (there was one like her at Blandings), and the snakes, who are not on view
  { const p = P(a + 110.5, -7.9), F = frame(p.x, p.y, p.z, -p.th + Math.PI + 0.5), Pg = sb('bg-zoo', 'lam'), pink = 0xf0aeb0, dk = 0xdb8e94;
    bx(Pg, F, 1.25, 1.05, 2.0, 0, 0.95, 0, pink); bx(Pg, F, 0.74, 0.7, 0.5, 0, 0.9, -1.22, pink); bx(Pg, F, 0.34, 0.28, 0.16, 0, 0.8, -1.54, dk);
    for (const [x, z] of [[-0.42, -0.7], [0.42, -0.7], [-0.42, 0.72], [0.42, 0.72]]) bx(Pg, F, 0.22, 0.46, 0.22, x, 0.23, z, dk);
    for (const sx of [-0.27, 0.27]) bx(Pg, F, 0.22, 0.26, 0.07, sx, 1.33, -1.08, dk, 0.5);
    for (const sx of [-0.2, 0.2]) bx(Pg, F, 0.06, 0.06, 0.03, sx, 1.02, -1.48, 0x2a2224);
    bx(Pg, F, 0.07, 0.07, 0.26, 0, 1.25, 1.06, dk, 0.7); bx(Pg, F, 1.2, 0.24, 0.55, 0.1, 0.12, -2.2, 0x6a5038); } // (her tail, and her trough)
  fenceBoard(scene, a + 105, -5.6, 2.0, 0.95, notice(['THE EMPRESS OF PRIMSBURY', ['Fat Pigs class: winner, three years running', 18]], { h: 122 }));
  fenceBoard(scene, a + 127, 5.6, 1.6, 0.85, notice(['SNAKES', ['Mostly armless', 30]], { h: 128 }));
  { const Z = zf(a + 114, 20), Rk = sb('bg-zoo', 'lam'); for (const [x, yy, z, s2] of [[0, 1.2, 0, 3.4], [3.2, 0.7, 2.2, 2.2], [-3.4, 0.8, -1.6, 2.4], [1.2, 0.5, -4.4, 1.6], [-1.6, 0.4, 4.6, 1.5]]) Rk.add(GEO.ico, FM(Z.F, x, yy, z, 0.3 * s2, 0.7 * s2, 0, s2, s2 * 0.62, s2 * 0.9), 0x8f8a80); bx(Rk, Z.F, 0.2, 1.3, 1.5, -2.6, 0.65, 0.4, 0x16191a); }
}

// ---------------- the old penguin pool ----------------
// A bowl (the shape of it is part of the ground: see park.js). In at the top end, down, and the far wall throws you
// out over the path beyond. There is a way round it on either side for anyone who would rather not.
const PENGUIN_D = 2.5, PICKS = { lip: [4.2, 3.0] }; // (how far past the lip the last of the post hangs, and how high above it)
function pool(scene) {
  const B = POOL, slab = 0xd3cfc4, pt = (s, d) => { const p = P(s, d); return [p.x, p.y + 0.03, p.z]; };
  // paving from the path out to the mouth of it, and in again from the lip
  for (const [s0, s1, w0, w1] of [[B.s + B.A0 - 6, B.s + B.A0, 3.5, 9], [B.s + B.A1, B.s + B.A1 + 5.2, 9, 3.5]]) for (let k = 0; k < 3; k++) {
    const sa = s0 + (s1 - s0) * k / 3, sb2 = s0 + (s1 - s0) * (k + 1) / 3, wa = w0 + (w1 - w0) * k / 3, wb = w0 + (w1 - w0) * (k + 1) / 3;
    sb('pool', 'lam').quad(pt(sa, -wa), pt(sa, wa), pt(sb2, wb), pt(sb2, -wb), slab);
  }
  // leaving the ground off the far wall is a thing with a name
  { const o = poolAt(B.aL, 0); W.zones.push({ x: o.x, z: o.z, y: B.lipY - 1.4, r: B.bf + 3, name: 'PENGUIN POOL', pts: 800, goal: 'pool' }); }
  W.bowl = { lip: poolAt(B.aL, 0), in: poolAt(B.a0, 0) };
  // what hangs in the air beyond the lip: anything that comes out of the bowl goes through it, wherever along the lip it left
  { const o = poolAt(B.aL + PICKS.lip[0], 0); W.pickups.push({ k: LIST[4], x: o.x, y: B.lipY + PICKS.lip[1], z: o.z, reach: B.bf + 1.5, reachY: 1.8 }); }
  // the residents, who never got the letter. All three are on the same line, a little right of the middle: one on
  // the edge, thinking about it; one in the bottom; and one beyond, waiting for a lift
  { const o = poolAt(B.a0 - 1.3, PENGUIN_D, 0.36); W.pickups.push({ k: 'penguin', x: o.x, y: o.y, z: o.z, reach: 1.3, stand: true }); }
  { const o = poolAt(-1, PENGUIN_D, 0.36); W.pickups.push({ k: 'penguin', x: o.x, y: o.y, z: o.z, reach: 1.5, reachY: 2.2, stand: true }); } // (anything coming in fast lands about here: it is picked up on the way down)
  { const p = P(B.s + B.A1 + 37, PENGUIN_D, 0.36); W.pickups.push({ k: 'penguin', x: p.x, y: p.y, z: p.z, reach: 1.3, stand: true }); }
  { const p = P(B.s + B.A0 - 9, -6.2); signPost(scene, p.x, p.y, p.z, facing(p.th), notice(['THE BLACK TIE LIDO', ['Closed for penguins since 2004', 22]], { h: 110 }), 1.8, 0.76, 1.2, { name: 'POOL SIGN', twin: true }); }
  { const o = poolAt(B.aL - 2.5, -(B.hw - 1.3)); signPost(scene, o.x, o.y, o.z, facing(roadAt(B.s, {}).th), notice(['NO RUNNING', 'NO BOMBING', ['NO PENGUINS', 30]], { w: 192, h: 150, bg: '#1d4f9c', fg: '#fff', border: '#fff' }), 1.0, 0.78, 1.2, { name: 'POOL RULES' }); }
  // a lifebelt, in case
  { const o = poolAt(B.a0 + 4, B.hw - 1.2), Lb = sb('pool', 'lam'); cy(Lb, null, 0.05, 1.3, o.x, o.y + 0.65, o.z, 0xf2f0e8, 6);
    Lb.add(new T.TorusGeometry(0.3, 0.08, 6, 14), M(o.x, o.y + 1.25, o.z, 0, Math.PI / 2 - roadAt(B.s, {}).th, 0), 0xd9412b); staticCyl(o.x, o.y + 0.65, o.z, 0.07, 0.65, { kind: 'pole', name: 'LIFEBELT' }); W.nearTargets.push({ x: o.x, z: o.z, r: 0.3, kind: 'LIFEBELT' }); }
  // the way round it is coned off, on both sides; and a couple more where the path begins again
  for (const sd of [-1, 1]) for (const d of [8.6, 10.2, 11.8, 13.4]) { const o = poolAt(B.a0 + 1.5, sd * d, 0.36); W.dyn.push({ type: 'cone', x: o.x, y: o.y, z: o.z, yaw: 0 }); }
  for (const sd of [-1, 1]) for (const s of [B.s + B.A1 + 30, B.s + B.A1 + 33]) { const p = P(s, sd * 4.6, 0.36); W.dyn.push({ type: 'cone', x: p.x, y: p.y, z: p.z, yaw: 0 }); }
}

// ---------------- the shops, and the last collection ----------------
// A square at the bottom of the zoo: the gift shop on the left, the tea room on the right, and at the far end the
// way out, shut. In front of it stand a pillar box and the van that has come to empty it. That is where the round ends.
function plaza(scene) {
  const L = sb('bg-zoo', 'lam'), E = zf(SEC.END), th = E.th, y = P(SEC.END, 0).y, s0 = SEC.PLAZA + 18, hw = 17.3;
  poly(sb('plaza', 'paveO'), [xz(s0, -hw), xz(s0, hw), xz(SEC.END + 0.2, hw), xz(SEC.END + 0.2, -hw)], y + 0.025, 1.8, 0xf0e9da);
  // the far end: a wall, the gates in it, and what the gates have to say
  wall(xz(SEC.END + 0.4, -hw - 0.4), xz(SEC.END + 0.4, -3.2), 'plaza', 2.9, 'brickY', 0.4, 'ZOO WALL'); wall(xz(SEC.END + 0.4, 3.2), xz(SEC.END + 0.4, hw + 0.4), 'plaza', 2.9, 'brickY', 0.4, 'ZOO WALL');
  rails(xz(SEC.END + 0.4, -3.2), xz(SEC.END + 0.4, 3.2), 'plaza', 2.6, 0x1c1f1e);
  for (const sd of [-1, 1]) wall(xz(HOUSES[2][0] + HOUSES[2][2] / 2 - 0.3, sd * 17.6), xz(SEC.END + 0.4, sd * 17.6), 'plaza', 2.9, 'brickY', 0.4, 'ZOO WALL');
  for (const sd of [-1, 1]) { bx(L, E.F, 0.7, 3.4, 0.7, sd * 3.3, 1.7, -0.4, 0xd9d2c2); bx(L, E.F, 0.9, 0.16, 0.9, sd * 3.3, 3.48, -0.4, 0xc2baa8); }
  { const c = wp(E.F, 0, 3.75, -0.12); board(scene, c.x, c.y, c.z, E.yaw, 5.4, 0.9, notice(['WAY OUT', ['Shut. Please exit through the gift shop.', 22]], { w: 512, h: 86, bg: '#1f4d36', fg: '#f4f1e6', border: '#f4f1e6' })); }
  // the gift shop
  { const Z = hut(HOUSES[2][0], HOUSES[2][1], HOUSES[2][2], 4.3, 9, 'render', 0xf6e4e8, 'GIFT SHOP', 'tile'); bx(L, Z.F, 0.12, 2.4, 2.2, 4.52, 1.2, 3, 0x16191a); for (const u of [-6.5, -2.5]) bx(L, Z.F, 0.1, 1.5, 2.6, 4.52, 1.75, u, 0x9fc4d8);
    awning(Z, 1, HOUSES[2][2] - 1, 3.05, 0xf4efe2, 0xc8202a);
    sideBoard(scene, Z, 1, 0, 4.05, 8.6, 1.0, fascia('ZOOVENIRS', { bg: '#c8202a', fg: '#fff', w: 512, h: 64, size: 50 }));
    sideBoard(scene, Z, 1, 7.4, 1.6, 1.5, 0.75, notice([['SOUVENIR', 36], ['OR LATER', 36]], { w: 256, h: 128, bg: '#fff7d6', fg: '#b3202a', border: '#b3202a' }));
    sideBoard(scene, Z, 1, 5.35, 1.6, 1.5, 0.75, notice([['GIFTS FOR PEOPLE', 26], ['YOU HAVE NOT FORGIVEN', 22]], { w: 256, h: 128 }));
    wallBox(scene, frame(...Object.values(wp(Z.F, 4.5, 0, -8.6)), Z.yaw - Math.PI / 2), 0, 1.25);
    // a rack of postcards outside, and what the zoo has most of, bagged
    const q = P(HOUSES[2][0] + 6.5, -14.2), F = frame(q.x, q.y, q.z, 0.4); cy(L, F, 0.04, 1.7, 0, 0.85, 0, 0x1c1c1e, 6); cy(L, F, 0.3, 0.06, 0, 0.03, 0, 0x1c1c1e, 8);
    for (let t = 0; t < 4; t++) for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + t * 0.4; bx(L, F, 0.3, 0.2, 0.02, Math.sin(a) * 0.22, 0.6 + t * 0.3, Math.cos(a) * 0.22, [0x5fb4e6, 0xf2c81f, 0xe88aa6, 0x8fd08a][(k + t) % 4], 0, a); }
    staticCyl(q.x, q.y + 0.85, q.z, 0.3, 0.85, { kind: 'pole', name: 'POSTCARD RACK' }); W.nearTargets.push({ x: q.x, z: q.z, r: 0.35, kind: 'POSTCARD RACK' });
    const zp = zf(HOUSES[2][0] - 7, -15.4); for (const [x, yy, z, s2] of [[0, 0.3, 0, 1.3], [0.9, 0.2, 1.0, 0.9]]) L.add(GEO.ico, FM(zp.F, x, yy, z, 0.2, 0.4, 0, s2, s2 * 0.5, s2), 0x4a3524);
    { const b = wp(zp.F, -0.2, 1.3, -1.3); board(scene, b.x, b.y, b.z, Z.yaw + Math.PI / 2, 1.5, 0.95, notice(['ZOO POO', '£3 A BAG', ['Bring your own bag', 26]], { h: 166 })); } }
  // the tea room, with its tables out
  { const Z = hut(HOUSES[3][0], HOUSES[3][1], HOUSES[3][2], 4.1, 9, 'brickY', 0xffffff, 'TEA ROOM'); bx(L, Z.F, 0.12, 2.4, 2.0, -4.52, 1.2, -3, 0x16191a); for (const u of [2.5, 6.5]) bx(L, Z.F, 0.1, 1.5, 2.6, -4.52, 1.75, u, 0x9fc4d8);
    awning(Z, -1, HOUSES[3][2] - 1, 3.0, 0xf4efe2, 0x1f4d36);
    sideBoard(scene, Z, -1, 0, 3.95, 9, 1.0, fascia('THE TAPIR ROOM', { bg: '#1f4d36', fg: '#f1e4bd', w: 512, h: 60, size: 44 }));
    sideBoard(scene, Z, -1, -7.4, 1.6, 1.7, 0.85, notice([['TEAS · COFFEES', 30], ['LIGHT BEWILDERMENT', 26]], { w: 256, h: 128 }));
    for (const [s, d] of [[HOUSES[3][0] - 6, 14.4], [HOUSES[3][0], 13.6], [HOUSES[3][0] + 6, 14.6]]) { const q = P(s, d), F = frame(q.x, q.y, q.z, 0);
      cy(L, F, 0.55, 0.05, 0, 0.74, 0, 0xf4efe2, 8); cy(L, F, 0.05, 0.74, 0, 0.37, 0, 0x8d9399, 6); cy(L, F, 0.03, 1.5, 0, 1.5, 0, 0x8d9399, 6); L.add(GEO.cone8, FM(F, 0, 2.3, 0, 0, 0, 0, 1.25, 0.5, 1.25), s % 2 ? 0xc8202a : 0xf4efe2);
      for (const a of [0.6, 2.7, 4.6]) bx(L, F, 0.4, 0.45, 0.4, Math.sin(a) * 0.9, 0.225, Math.cos(a) * 0.9, 0x2c5f3f);
      staticCyl(q.x, q.y + 0.4, q.z, 0.6, 0.4, { kind: 'pole', name: 'CAFE TABLE' }); W.nearTargets.push({ x: q.x, z: q.z, r: 0.65, kind: 'CAFE TABLE' }); } }
  // the van: red, side on, with the name of the firm down it
  { const car = makeCar('van', RED, 5), c = P(SEC.END - 3.4, 4.4), g = car.group; g.position.set(c.x, y, c.z); g.rotation.y = -th + Math.PI / 2; DECOR.add(g, 'plaza');
    staticBox(c.x, y + 1.15, c.z, car.L / 2, 1.15, car.W / 2, -th, { kind: 'wall', name: 'POST VAN' }); W.nearTargets.push({ x: c.x, z: c.z, r: 9, kind: 'POST VAN', box: { hx: car.L / 2, hz: car.W / 2, yaw: -th } });
    const f = wp(E.F, 4.4 + 0.25, 1.42, 3.4 + car.W / 2 + 0.02); board(scene, f.x, f.y, f.z, E.yaw, 2.9, 0.72, snailLivery()); }
  // the pillar box it has come for (the newest kind, with the King on it), and the grey box beside that, which holds
  // the postman's next bagful and has no slot at all
  { const p = P(SEC.END - 3.0, -2.2); postbox(scene, 'pillarC', p.x, p.z, -th, 'plaza');
    const q = P(SEC.END - 2.4, -3.3); postbox(scene, 'pouch', q.x, q.z, -th, 'plaza');
    const n = wp(E.F, -6.2, 1.5, -0.12); board(scene, n.x, n.y, n.z, E.yaw, 2.0, 1.0, notice(['LAST COLLECTION', ['Any minute now. Has been since Tuesday.', 20]], { h: 128, bg: '#c8102e', fg: '#fff', border: '#f6c81e' })); }
  // (anywhere in the square counts: it is wheeled over to stand between the box and the van from wherever it comes in)
  const dock = P(SEC.END - 4.6, 0.25), mid = P(SEC.END - 14, 0);
  W.finishes.push({ x: mid.x, z: mid.z, y: mid.y, hx: 9, hz: 11.5, dock: { x: dock.x, y: dock.y, z: dock.z, yaw: -dock.th } });
  for (const [s, d] of [[SEC.PLAZA + 22, 9.5], [SEC.PLAZA + 22.9, 9.7]]) W.dyn.push({ type: 'bin', ...P(s, d, 0.53), yaw: E.yaw + 1.57, lid: pick(rng(s * 10), [0x2a2a2c, 0x2a6a3a]) });
  for (const sd of [-1, 1]) { const p = P(SEC.PLAZA + 26, sd * 10.5); lamp(p.x, p.z, 'plaza'); }
}

export function buildParkScenery(scene) {
  summit(scene);
  hill(scene);
  gateAndRoad(scene);
  zooGround(scene);
  aviary(scene);
  walk(scene);
  pool(scene);
  plaza(scene);
  beyond(scene);
  DECOR.flush(scene);
}
