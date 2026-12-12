import { C } from './core.js?v=zoo';
import { TAU, clamp, rng, pick, Batch, GEO, M, FM, frame, bx, cy, seg, Baker } from './util.js?v=zoo';
import { addRamp, rampPower, signPost } from './course.js?v=zoo';
import { signTex, plainSign, limitSign, textFit, fascia } from './textures.js?v=zoo';
import { W, K, LEG, DX, DZ, RX, RZ, POOL, BRIDGE, AVENUE, groundY, roadAt, P, hillY, parkHalf, sidePath, inPark, zooPlane, qOf, poolHalf, poolFloor, poolAt, deckY, mats, sb, staticBox, staticCyl, staticMeshCol } from './park.js?v=zoo';
import { makeTrolley, makeCar } from './models.js?v=zoo';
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
function ribbon(pts, width, mat, key, lift = 0.03, uv = 4) {
  let run = 0, prev = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    const p = pts[i], L = [p[0] - nx * width / 2, 0, p[1] - nz * width / 2], R = [p[0] + nx * width / 2, 0, p[1] + nz * width / 2];
    L[1] = groundY(L[0], L[2]) + lift; R[1] = groundY(R[0], R[2]) + lift;
    if (prev) { const d = Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); sb(typeof key === 'function' ? key(p[0], p[1]) : key, mat).quad(prev.L, prev.R, R, L, 0xffffff, [0, run / uv, width / uv, (run + d) / uv]); run += d; }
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
  const y = groundY(x, z), F = frame(x, y, z, yaw), L = sb(key, 'lam');
  bx(L, F, 1.8, 0.06, 0.45, 0, 0.45, 0, 0x7a5a38); bx(L, F, 1.8, 0.42, 0.06, 0, 0.72, 0.22, 0x7a5a38);
  for (const sx of [-0.8, 0.8]) bx(L, F, 0.06, 0.72, 0.5, sx, 0.36, 0.02, 0x1e2422);
  staticBox(x, y + 0.45, z, 0.9, 0.45, 0.27, yaw, { kind: 'wall', name: 'BENCH' }); W.nearTargets.push({ x, z, r: 0.2, kind: 'BENCH', box: { hx: 0.9, hz: 0.27, yaw } });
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
function summit(scene) {
  const y = K.TOP, L = sb('h0', 'lam');
  { const g = new T.CircleGeometry(9, 28); g.rotateX(-Math.PI / 2); sb('h0', 'paveO').add(g, M(0, y + 0.02, 0), 0xe9e2d2, [10, 10]); }
  for (let k = 0; k < 30; k++) { const a = k * TAU / 30; bx(L, frame(Math.sin(a) * 9.15, y, Math.cos(a) * 9.15, a), 1.95, 0.14, 0.42, 0, 0.05, 0, k % 2 ? 0xcbc4b3 : 0xc2baa8); }
  // railings round the back of it, where the hill falls away to the north
  const R = 10.6, A0 = 138 * Math.PI / 180;
  for (let k = 0; k < 16; k++) { const a0 = -A0 + 2 * A0 * k / 16, a1 = -A0 + 2 * A0 * (k + 1) / 16; rails([Math.sin(a0) * R, Math.cos(a0) * R], [Math.sin(a1) * R, Math.cos(a1) * R], 'h0', 1.1); }
  bench(-3.6, 7.6, 0, 'h0'); bench(3.6, 7.6, 0, 'h0');
  lamp(-7.6, 5.2, 'h0'); lamp(7.6, 5.2, 'h0');
  // what you can see from here, on a slab for people who like to be told
  { const F = frame(-5.4, y, -6.3, 0.5); cy(L, F, 0.5, 0.85, 0, 0.42, 0, 0xbdb5a4, 8); cy(L, F, 0.62, 0.08, 0, 0.88, 0, 0x8c8474, 8);
    const m = board(scene, 0, 0, 0, 0, 1.0, 0.5, notice(['PRIMSBURY HILL', ['View: London, most of it', 26]], { w: 256, h: 128, bg: '#6f5a3a', fg: '#f1e4bd', border: '#4c3d26' }));
    const c = wp(F, 0, 0.94, 0); m.position.copy(c); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2 + 0.3, 0.71, 0);
    staticCyl(c.x, y + 0.45, c.z, 0.55, 0.45, { kind: 'pole', name: 'VIEWPOINT' }); }
  // and how the trolley comes to be up here
  signPost(scene, 5.6, y, -5.4, Math.PI - 0.7, notice(['FOUND', 'ONE ZOO TROLLEY', ['Lost: one chimp. Possibly related.', 24]], { h: 150 }), 1.5, 0.88, 1.0, { name: 'NOTICE', twin: true });
}

// ---------------- the hill ----------------
const MOUND = { v: 214, w: 5.4, len: 8.5, h: 1.5, lip: 24 };
function hill(scene) {
  const r = rng(23);
  // two side paths, bowing out from the summit and back in to the gate, and a walk across the middle
  for (const sd of [-1, 1]) { const pts = []; for (let v = 9; v <= AVENUE.v - 8; v += 3) pts.push([sd * sidePath(v), -v]); ribbon(pts, 3.2, 'tarmacO', (x, z) => hk(z)); }
  { const pts = []; for (let x = -parkHalf(176) + 1; x <= parkHalf(176) - 1; x += 4) pts.push([x, -176]); ribbon(pts, 3, 'tarmacO', 'h2'); }
  // lamps down the main path, on one side and then the other, and along the outside of each side path
  for (let v = 20, k = 0; v < 345; v += 25, k++) lamp((k % 2 ? 1 : -1) * (v < 280 ? 3.35 : 7.6), -v, hk(-v)); // (lower down they stand outside the side paths as well)
  for (const [x, v] of [[-5.4, 58], [5.4, 133], [5.4, 232]]) bench(x, -v, x < 0 ? -Math.PI / 2 : Math.PI / 2, hk(-v));
  for (const [x, v] of [[3.3, 70], [-3.3, 146], [3.4, 222], [-3.3, 272], [-3.4, 322]]) W.dyn.push({ type: 'bin', x, y: hillY(x, -v) + 0.53, z: -v, yaw: x > 0 ? -Math.PI / 2 : Math.PI / 2, lid: 0x1f4d36 });
  for (const sd of [-1, 1]) for (let v = 64; v < 250; v += 58) { if (sd < 0 && Math.abs(v - (MOUND.v + 14)) < 30) continue; lamp(sd * (sidePath(v) + 2.4), -v, hk(-v)); }
  for (const x of [-52, -18, 18, 52]) bench(x, -173.2, 0, 'h2');
  for (const [sd, v] of [[1, 96], [-1, 128], [1, 204]]) bench(sd * (sidePath(v) + 3.4), -v, sd * Math.PI / 2, hk(-v));
  // the hedge round the edge of it, from the summit railings down to the gate
  for (const sd of [-1, 1]) { let prev = [sd * 7.2, -7.8]; for (let v = 14; v <= 392; v += 7) { const p = [sd * (parkHalf(Math.min(v, K.GATE - 2)) + 0.6), -Math.min(v, K.GATE - 1)]; hedge(prev, p, 'bg-hedge'); prev = p; } }
  // trees: a scatter inside, kept off the paths and out of the way of anyone landing off the mound, and a belt outside
  const clear = (x, v) => Math.abs(x) > 7 && Math.abs(Math.abs(x) - sidePath(v)) > 6 && Math.abs(v - 176) > 7 && !(x < 0 && x > -36 && v > MOUND.v - 30 && v < MOUND.v + 70);
  for (let k = 0, n = 0; k < 600 && n < 42; k++) { const v = 34 + r() * 296, x = (r() * 2 - 1) * (parkHalf(v) - 6), s = 1.2 + r() * 0.9; if (clear(x, v)) { tree(r, x, -v, s); n++; } }
  for (const sd of [-1, 1]) for (let v = -6; v < 388; v += 15 + r() * 14) tree(r, sd * (parkHalf(Math.max(v, 12)) + 7 + r() * 16), -v, 1.4 + r() * 1.1, 'bg-trees', false);
  // the avenue: limes down both sides of the last of the path, and a line worn in the grass by people who do not hold with bridges
  for (const sd of [-1, 1]) for (let v = AVENUE.v + 4; v < K.GATE - 4; v += 9) tree(r, sd * (AVENUE.hw + 1.7), -v, 1.3, 'bg-trees', false);
  ribbon([[3.4, -(AVENUE.v + 2)], [4.2, -(AVENUE.v + 14)], [4.4, -(AVENUE.v + 26)], [4.4, -(K.GATE + 0.6)]], 1.5, 'dirtO', 'h4', 0.03, 2);
  // the mound: on the left-hand path, where sledges have worn the grass away
  { const v = MOUND.v, x = -sidePath(v), th = Math.atan2(sidePath(v - 1) - sidePath(v + 1), 2), fx = Math.sin(th), fz = -Math.cos(th);
    const grade = (hillY(x + fx, -v + fz) - hillY(x - fx, -v - fz)) / 2;
    addRamp(scene, { x, y: hillY(x, -v), z: -v }, th, MOUND.w, MOUND.len, MOUND.h, 'grass', 'THE MOUND', MOUND.lip, grade, sb('h2', 'grass'));
    const at = (u, h) => ({ x: x + fx * u, y: hillY(x + fx * u, -v + fz * u) + h, z: -v + fz * u });
    W.mound = { x, z: -v, th, lip: at(MOUND.len / 2, 0) };
    const hay = at(MOUND.len / 2 + 6.5, 3.75); W.pickups.push({ k: 'hay', x: hay.x, y: hay.y, z: hay.z, reach: 2.8, reachY: 1.7 }); // (anything that jumps the mound gets it)
    signPost(scene, x - 4.4, hillY(x - 4.4, -v + 9), -v + 9, facing(th), notice(['THIS MOUND', 'IS NOT A RAMP'], { h: 110 }), 1.2, 0.52, 1.1, { name: 'MOUND SIGN' }); }
  // signs
  signPost(scene, 4.3, hillY(4.3, -32), -32, facing(0), notice(['KEEP OFF', 'THE GRASS'], { w: 192, h: 110, bg: '#1f4d36', fg: '#f4f1e6', border: '#f4f1e6' }), 0.9, 0.52, 0.7, { name: 'KEEP OFF THE GRASS' });
  signPost(scene, -4.6, hillY(-4.6, -186), -186, facing(0), notice(['PRIMSBURY PARK', ['A list of things you may not do', 22], ['is available on request', 22]], { h: 150 }), 1.5, 0.88, 1.1, { name: 'PARK NOTICE', twin: true });
  signPost(scene, 9.6, hillY(9.6, -306), -306, facing(0), limitSign(5), 0.6, 0.6, 1.9, { name: 'SPEED LIMIT SIGN' });
  W.pickups.push({ k: 'cabbage', x: sidePath(140), y: hillY(sidePath(140), -140) + 0.95, z: -140 });
}

// ---------------- the gate, the road, the canal ----------------
function gateAndRoad(scene) {
  const y = K.STREET, L = sb('road', 'lam'), M2 = sb('road', 'mark');
  // gate piers with lanterns on, and the park's railings along the road
  for (const sd of [-1, 1]) {
    const x = sd * 8.4, z = -(K.GATE - 0.4);
    tbox(sb('road', 'render'), frame(x, y, z, 0), 0.95, 2.7, 0.95, 0, 1.35, 0, 0xd9d2c2, 1.2); bx(L, null, 1.15, 0.16, 1.15, x, y + 2.78, z, 0xc2baa8);
    L.add(GEO.cyl6, M(x, y + 3.12, z, 0, 0, 0, 0.17, 0.42, 0.17), 0xfff1bd); L.add(GEO.cone8, M(x, y + 3.43, z, 0, 0, 0, 0.26, 0.2, 0.26), 0x1e2422);
    staticBox(x, y + 1.4, z, 0.48, 1.4, 0.48, 0, { kind: 'wall', name: 'GATE PIER' }); W.nearTargets.push({ x, z, r: 0.55, kind: 'GATE PIER' });
    rails([sd * 8.9, z], [sd * 92, z], 'road', 1.35);
  }
  // the crossing: stripes, two beacons, yellow lines, a white line down the middle of the road
  for (let v = K.ROAD0 + 0.7; v < K.ROAD1 - 0.9; v += 1.3) M2.quad([-6.8, y + 0.012, -v], [6.8, y + 0.012, -v], [6.8, y + 0.012, -v - 0.65], [-6.8, y + 0.012, -v - 0.65], 0xf2f2ee);
  for (const sd of [-1, 1]) {
    for (const v of [K.ROAD0 + 0.25, K.ROAD0 + 0.5, K.ROAD1 - 0.5, K.ROAD1 - 0.25]) M2.quad([sd * 8.6, y + 0.012, -v + 0.05], [sd * 90, y + 0.012, -v + 0.05], [sd * 90, y + 0.012, -v - 0.05], [sd * 8.6, y + 0.012, -v - 0.05], 0xf2c81f);
    for (let x = 9; x < 90; x += 7) M2.quad([sd * x, y + 0.012, -403.05], [sd * (x + 3), y + 0.012, -403.05], [sd * (x + 3), y + 0.012, -402.95], [sd * x, y + 0.012, -402.95], 0xf2f2ee);
  }
  W.blink = [];
  for (const [x, v] of [[-7.6, K.ROAD0 - 0.7], [7.6, K.ROAD1 + 0.7]]) {
    for (let i = 0; i < 6; i++) cy(L, null, 0.06, 0.4, x, y + 0.2 + i * 0.4, -v, i % 2 ? 0xf2f2ee : 0x1c1c1e, 8);
    const globe = new T.Mesh(new T.SphereGeometry(0.17, 12, 8), new T.MeshBasicMaterial({ color: 0xffa21f })); globe.position.set(x, y + 2.55, -v); scene.add(globe); W.blink.push(globe);
    staticCyl(x, y + 1.25, -v, 0.07, 1.25, { kind: 'pole', name: 'BELISHA BEACON' }); W.nearTargets.push({ x, z: -v, r: 0.2, kind: 'BELISHA BEACON' });
  }
  // railings along both banks, with a gap for the bridge and another where nobody has mended them
  const zn = -(K.CANAL0 - 0.55), zs = -(K.CANAL1 + 0.55), hw = BRIDGE.hw + 0.25;
  rails([-92, zn], [-hw, zn], 'road', 1.15); rails([6.2, zn], [92, zn], 'road', 1.15);
  rails([-46, zs], [-hw, zs], 'road', 1.15); rails([12.5, zs], [18, zs], 'road', 1.15);
  signPost(scene, -5.4, y, -(K.CANAL0 - 1.2), facing(0), notice(['PLEASE DO NOT PUT', 'TROLLEYS IN THE CANAL', ['Again', 26]], { h: 150 }), 1.3, 0.76, 1.3, { name: 'CANAL SIGN', twin: true });
  { const tex = signTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#1d4f9c'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 62px "Barlow Condensed",Arial'; g.fillText('30', 64, 68); });
    signPost(scene, 7.4, hillY(7.4, -(AVENUE.v + 3)), -(AVENUE.v + 3), facing(0), tex, 0.6, 0.6, 1.9, { name: 'MINIMUM SPEED SIGN' }); }
  // an ice cream van at the kerb, shut
  { const car = makeCar('van', 0xf6e9ee, 7), x = -15.5, z = -(K.ROAD0 + 1.25), g = car.group; g.position.set(x, y, z); g.rotation.y = Math.PI / 2;
    const top = new Batch(); top.add(GEO.cone8, M(0, 2.75, 0.3, Math.PI, 0, 0, 0.3, 0.75, 0.3), 0xd9a85a); top.add(GEO.sph, M(0, 3.2, 0.3, 0, 0, 0, 0.36, 0.33, 0.36), 0xfff6e6); top.add(GEO.box, M(0.1, 3.5, 0.3, 0, 0, 0.5, 0.07, 0.4, 0.07), 0x5a3a22);
    top.add(GEO.box, M(0, 1.5, -0.2, 0, 0, 0, 1.97, 0.35, 3.0), 0xe890a8);
    g.add(new T.Mesh(top.geometry(), mats().lam)); DECOR.add(g, 'road');
    staticBox(x, y + 1.15, z, car.L / 2, 1.15, car.W / 2, 0, { kind: 'wall', name: 'ICE CREAM VAN' }); W.nearTargets.push({ x, z, r: 9, kind: 'WHITE VAN', box: { hx: car.L / 2, hz: car.W / 2, yaw: 0 } });
    board(scene, x + 0.5, y + 1.5, z + car.W / 2 + 0.02, 0, 2.6, 0.32, signTex(256, 32, (c, w, h) => { c.fillStyle = '#e890a8'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; textFit(c, 'MR DRIPPY · SHUT', w / 2, h / 2 + 1, w - 12, 24, '"Bungee","Arial Black",sans-serif', '400'); })); }
  // the way over for anyone who is not using the bridge: scaffold boards, propped up on the bank
  addRamp(scene, { x: 4.4, y, z: -(K.CANAL0 - 1.9) }, 0, 2.8, 5.6, 1.5, 'wood', 'CANAL KICKER', 29, 0, sb('road', 'wood'));
  W.pickups.push({ k: 'fish', x: 4.4, y: y + 4.05, z: -(K.CANAL0 + K.CANAL1) / 2, reach: 2.1, reachY: 1.7 }); // (at the top of the jump, fast or slow)
  // the footbridge: iron sides that are deepest at the banks, railings, and a post at each corner
  { const N = 20, iron = 0x23302a, I = sb('bg-bridge', 'lam'), soffit = v => y - 0.95 + 1.0 * (1 - ((v - 420.5) / 8.5) ** 2);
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
      staticBox(sd * (BRIDGE.hw + 0.07), y + 0.9, -420.5, 0.07, 0.85, 8.5, 0, { kind: 'wall', name: 'BRIDGE RAILINGS' });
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
  for (const sd of [-1, 1]) for (let v = 30; v < 372; v += 9.4) {
    // (each faces the park across its street, and the row follows the curve of the park's edge)
    const x = sd * (parkHalf(v) + 62), h = 9.5 + (Math.floor(v) % 3) * 0.8, F = frame(x, hillY(x, -v) - 0.5, -v, Math.atan2(sd * (parkHalf(v + 2) - parkHalf(v - 2)) / 4, -1));
    bx(H, F, 10, h, 9, 0, h / 2, 0, PASTEL[Math.floor(r() * PASTEL.length)]); RF.add(GEO.prism, FM(F, 0, h, 0, 0, 0, 0, 10.2, 2.6, 9.2), 0xffffff, [4, 2]);
    for (const wy of [2.2, 5.2, 8]) bx(H, F, 0.1, 1.5, 5.6, sd * 5.02, wy, 0, 0x4a545e);
  }
  // and trees along the canal, and the edge of the big park beyond the zoo
  const rt = rng(61);
  for (let x = 36; x < 330; x += 13 + rt() * 12) tree(rt, x, -(K.CANAL1 + 4 + rt() * 9), 1.3 + rt(), 'bg-trees', false);
  for (let k = 0; k < 26; k++) tree(rt, 44 + rt() * 280, -(446 + rt() * 300), 1.5 + rt() * 1.2, 'bg-trees', false);
}

// ---------------- the zoo ----------------
// a place on the route, s metres along and d to the right, as a frame whose -z looks along the route
const zf = (s, d = 0) => { const p = P(s, d); return { p, th: p.th, yaw: -p.th, F: frame(p.x, p.y, p.z, -p.th) }; };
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
const fenceBoard = (scene, s, d, w, h, tex) => { const p = P(s, d - Math.sign(d) * 0.3, 1.02), side = -Math.sign(d); return board(scene, p.x, p.y, p.z, -p.th + side * (Math.PI / 2 - 0.55), w, h, tex); };

function forecourt(scene) {
  const y = K.STREET, G = zf(500), post = d => { const p = P(500, d); return [p.x, p.z]; };
  poly(sb('fore', 'paveO'), [[-46, -(K.CANAL1 + 0.4)], [18, -(K.CANAL1 + 0.4)], [18, -474], post(7.3), post(-7.3)], y + 0.02, 1.8, 0xf0e9da);
  wall([18, -(K.CANAL1 + 0.4)], [18, -474], 'fore', 2.3); wall([18, -474], post(7.3), 'fore', 2.3); wall(post(-7.3), [-46, -(K.CANAL1 + 0.4)], 'fore', 2.6, 'brickY');
  // the way in: a ticket office either side, and the name of the place across the top
  const L = sb('bg-zoo', 'lam'), green = 0x1f4d36;
  for (const sd of [-1, 1]) {
    tbox(sb('bg-zoo', 'brickY'), G.F, 2.6, 3.4, 3.2, sd * 6, 1.5, 0, 0xffffff, 1.3); bx(L, G.F, 3.0, 0.22, 3.6, sd * 6, 3.3, 0, green);
    bx(L, G.F, 1.5, 1.0, 0.08, sd * 6, 1.75, 1.62, 0x8a9096); // (the hatch, shut)
    colBox(G.F, G.yaw, 2.6, 3.4, 3.2, sd * 6, 1.7, 0, { kind: 'house', name: 'TICKET OFFICE' });
  }
  bx(L, G.F, 9.6, 0.3, 0.3, 0, 3.75, 0, green); bx(L, G.F, 10.4, 1.5, 0.16, 0, 4.65, 0, green);
  { const c = wp(G.F, 0, 4.65, 0.1); board(scene, c.x, c.y, c.z, G.yaw, 10, 1.25, fascia('PRIMSBURY ZOO', { bg: '#1f4d36', fg: '#f1e4bd', w: 512, h: 64, size: 48 })); }
  { const c = wp(G.F, 6, 1.0, 1.63); board(scene, c.x, c.y, c.z, G.yaw, 1.5, 0.75, notice(['CLOSED', ['The animals are not', 22], ['morning people either', 22]], { h: 128, bg: '#b3202a', fg: '#fff', border: '#fff' })); }
  { const c = wp(G.F, -6, 1.02, 1.63); board(scene, c.x, c.y, c.z, G.yaw, 1.0, 1.25, signTex(128, 160, (g, w, h) => {
      g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#b3202a'; g.textAlign = 'center'; g.textBaseline = 'middle'; textFit(g, 'MISSING', w / 2, 20, w - 14, 30);
      g.fillStyle = '#2b2420'; g.beginPath(); g.arc(64, 74, 26, 0, 7); g.fill(); for (const sx of [-1, 1]) { g.fillStyle = '#c79f82'; g.beginPath(); g.arc(64 + sx * 28, 72, 9, 0, 7); g.fill(); }
      g.fillStyle = '#c79f82'; g.beginPath(); g.ellipse(64, 80, 17, 15, 0, 0, 7); g.fill(); g.fillStyle = '#1a1210'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(64 + sx * 8, 72, 2.6, 0, 7); g.fill(); } g.fillRect(55, 88, 18, 2);
      g.fillStyle = '#1c2a22'; textFit(g, 'CHIMP. Answers to Gary.', w / 2, 118, w - 12, 15); textFit(g, 'Last seen near the gift shop.', w / 2, 138, w - 12, 13, undefined, '600');
    })); }
  W.dyn.push({ type: 'bin', ...P(493.2, 6.2, 0.53), yaw: G.yaw + 1.6, lid: 0x2a6a3a }, { type: 'bin', ...P(494.1, 6.3, 0.53), yaw: G.yaw + 1.45, lid: 0x2a2a2c });
  // a stone lion either side of the way in, looking at whoever arrives; flags; lamps along the water
  for (const sd of [-1, 1]) {
    const c = wp(G.F, sd * 9.6, 0, 5.4), F = frame(c.x, y, c.z, G.yaw + Math.PI), St = sb('bg-zoo', 'lam'), st = 0xbcb6a6;
    bx(St, F, 1.2, 1.0, 2.3, 0, 0.5, 0, 0xa59f90); bx(St, F, 1.36, 0.12, 2.46, 0, 1.06, 0, st); bx(St, F, 0.62, 0.55, 1.45, 0, 1.4, 0.1, st); bx(St, F, 0.72, 0.72, 0.5, 0, 1.78, -0.62, st);
    bx(St, F, 0.46, 0.44, 0.4, 0, 1.85, -0.96, st); bx(St, F, 0.24, 0.2, 0.2, 0, 1.76, -1.2, st); for (const sx of [-0.26, 0.26]) bx(St, F, 0.2, 0.2, 0.7, sx, 1.22, -0.85, st); bx(St, F, 0.1, 0.1, 0.8, 0.3, 1.2, 0.95, st, 0, 0.5);
    staticBox(c.x, y + 0.9, c.z, 0.62, 0.9, 1.16, G.yaw, { kind: 'wall', name: 'STONE LION' }); W.nearTargets.push({ x: c.x, z: c.z, r: 1.0, kind: 'STONE LION' });
    const f = wp(G.F, sd * 8.2, 0, -0.4); cy(L, null, 0.06, 8, f.x, y + 4, f.z, 0xd8d8d8, 6); bx(L, frame(f.x, y + 7.3, f.z, G.yaw + 0.4), 1.7, 1.0, 0.04, -0.9, 0, 0, sd < 0 ? 0x1f4d36 : 0xf1e4bd); staticCyl(f.x, y + 2, f.z, 0.08, 2, { kind: 'pole', name: 'FLAGPOLE' });
  }
  for (const x of [-40, -27, -14]) lamp(x, -(K.CANAL1 + 3.2), 'fore');
  // somebody is up already
  { const p = P(508, -2.3, 0.36); W.pickups.push({ k: 'penguin', x: p.x, y: p.y, z: p.z, reach: 1.25, stand: true }); }
}

const FENCE = [[500, 7.3], [512, 5.6], [556, 5.6], [566, 16], [674, 16], [684, 7.5], [702, 7.5], [714, 16.5], [756, 16.5], [768, 7.5], [846, 7.5], [856, 10], [897.2, 10]];
function zoo(scene) {
  const r = rng(71), L = sb('bg-zoo', 'lam');
  // the path, and paving that widens to the mouth of the pool and narrows again after it
  { const pts = []; for (let s = 499; s <= 703; s += 3) { const R = roadAt(s, {}); pts.push([R.x, R.z]); } ribbon(pts, 7, 'tarmacO', zk, 0.03); }
  { const pts = []; for (let s = 765; s <= 855; s += 3) { const R = roadAt(s, {}); pts.push([R.x, R.z]); } ribbon(pts, 7, 'tarmacO', zk, 0.03); }
  for (const [s0, s1, w0, w1] of [[703, POOL.s - POOL.cut, 7, 14.4], [POOL.s + POOL.cut, 765, 14.4, 7]]) for (let k = 0; k < 4; k++) {
    const sa = s0 + (s1 - s0) * k / 4, sb2 = s0 + (s1 - s0) * (k + 1) / 4, wa = (w0 + (w1 - w0) * k / 4) / 2, wb = (w0 + (w1 - w0) * (k + 1) / 4) / 2, pt = (s, d) => { const p = P(s, d); return [p.x, p.z]; };
    const y = (P(sa, 0).y + P(sb2, 0).y) / 2 + 0.03, B = sb(zk(...pt(sa, 0)), 'paveO'), q = [pt(sa, -wa), pt(sa, wa), pt(sb2, wb), pt(sb2, -wb)], ya = P(sa, 0).y + 0.03, yb = P(sb2, 0).y + 0.03;
    B.quad([q[0][0], ya, q[0][1]], [q[1][0], ya, q[1][1]], [q[2][0], yb, q[2][1]], [q[3][0], yb, q[3][1]], 0xf0e9da, [0, sa / 1.8, 2 * wa / 1.8, sb2 / 1.8]);
  }
  // fences down both sides, out round the lawn and the pool, with a way through where the monkey house faces the gift shop
  for (const sd of [-1, 1]) { let prev = null; for (let i = 0; i < FENCE.length - 1; i++) { const [s0, d0] = FENCE[i], [s1, d1] = FENCE[i + 1], n = Math.max(1, Math.ceil((s1 - s0) / 8)); for (let k = i ? 1 : 0; k <= n; k++) { const s = s0 + (s1 - s0) * k / n, p = P(s, sd * (d0 + (d1 - d0) * k / n)), q = [p.x, p.z]; if (prev && !(s > 606 && s < 622)) fence(prev, q, zk(p.x, p.z)); prev = q; } } }
  // ---- the houses ----
  fenceBoard(scene, 528, -5.6, 1.9, 0.95, notice(['BIRDS OF PREY', ['Hold on to small dogs', 26]], { h: 128 }));
  fenceBoard(scene, 544, 5.6, 1.7, 0.85, notice(['LION', ['may contain lion', 30]], { h: 128 }));
  // the lion's paddock: rocks, and a den that may contain lion
  { const Z = zf(540, 20), Rk = sb('bg-zoo', 'lam'); for (const [x, yy, z, s2] of [[0, 1.2, 0, 3.4], [3.2, 0.7, 2.2, 2.2], [-3.4, 0.8, -1.6, 2.4], [1.2, 0.5, -4.4, 1.6], [-1.6, 0.4, 4.6, 1.5]]) Rk.add(GEO.ico, FM(Z.F, x, yy, z, 0.3 * s2, 0.7 * s2, 0, s2, s2 * 0.62, s2 * 0.9), 0x8f8a80); bx(Rk, Z.F, 0.2, 1.3, 1.5, -2.6, 0.65, 0.4, 0x16191a); }
  // giraffes, looking over their fence at whoever is coming
  for (const [s, d, turn] of [[690, 11.2, 0.5], [697, 15.5, -0.4]]) { const p = P(s, d), F = frame(p.x, p.y, p.z, -p.th + Math.PI / 2 + turn), Gf = sb('bg-zoo', 'lam'), tan = 0xdcae52, brown = 0x8a5a2a;
    bx(Gf, F, 0.62, 0.85, 1.7, 0, 2.25, 0, tan); for (const [x, z] of [[-0.22, -0.65], [0.22, -0.65], [-0.22, 0.65], [0.22, 0.65]]) bx(Gf, F, 0.15, 1.85, 0.15, x, 0.92, z, tan);
    bx(Gf, F, 0.3, 2.5, 0.34, 0, 3.75, -1.15, tan, -0.42); bx(Gf, F, 0.3, 0.32, 0.72, 0, 4.98, -1.95, tan); bx(Gf, F, 0.2, 0.2, 0.3, 0, 4.9, -2.38, 0xecd8a8);
    for (const sx of [-0.09, 0.09]) bx(Gf, F, 0.05, 0.24, 0.05, sx, 5.24, -1.78, brown); bx(Gf, F, 0.06, 0.9, 0.06, 0, 2.1, 0.93, brown, 0.3);
    for (const [x, yy, z] of [[0.315, 2.4, -0.4], [0.315, 2.1, 0.3], [-0.315, 2.35, 0.1], [-0.315, 2.15, -0.5], [0.155, 3.5, -1.02], [-0.155, 4.1, -1.3], [0.155, 4.4, -1.44]]) bx(Gf, F, 0.03, 0.3, 0.34, x, yy, z, brown, -0.2); }
  { const Z = hut(612, -21, 17, 5, 9, 'brickY', 0xffffff, 'MONKEY HOUSE'); bx(L, Z.F, 0.12, 2.5, 2.2, 4.52, 1.25, 0, 0x16191a);
    sideBoard(scene, Z, 1, 0, 3.6, 6.2, 0.9, fascia('MONKEY HOUSE', { bg: '#1f4d36', fg: '#f1e4bd', w: 512, h: 72, size: 46 }));
    sideBoard(scene, Z, 1, -2.1, 1.5, 0.9, 0.5, notice([['BACK IN', 40], ['5 MINS', 40]], { w: 128, h: 72, border: '#111', fg: '#111' })); }
  { const Z = hut(612, 21, 15, 4.2, 9, 'render', 0xf4efe2, 'GIFT SHOP', 'tile'); bx(L, Z.F, 0.12, 2.3, 2.0, -4.52, 1.15, 0, 0x16191a);
    for (let k = -3; k <= 3; k++) bx(L, Z.F, 1.2, 0.1, 2.0, -5.0, 3.0, k * 2.0, k % 2 ? 0xf4efe2 : 0xc8202a, 0, 0, 0.35);
    sideBoard(scene, Z, -1, 0, 3.75, 5.2, 0.8, fascia('GIFT SHOP', { bg: '#c8202a', fg: '#fff', w: 512, h: 78, size: 50 })); }
  { const Z = hut(694, -13.5, 15, 9, 10, 'brickB', 0xffffff, 'GIRAFFE HOUSE', 'tile'); for (const u of [-4.2, 0, 4.2]) bx(L, Z.F, 0.12, 7, 2.3, 5.02, 3.5, u, 0x16191a);
    sideBoard(scene, Z, 1, -6.2, 2.1, 1.9, 0.95, notice(['GIRAFFE HOUSE', ['Low ceiling', 30]], { h: 128 })); }
  // the big aviary by the canal: a tent of poles, the highest thing in the zoo
  { const Z = zf(536, -36), pk = [[0, 25, 0], [-7, 18, -16], [8, 20, 14]], base = [[-17, 0, -26], [-19, 0, -4], [-16, 0, 20], [2, 0, 28], [19, 0, 22], [20, 0, 0], [15, 0, -24], [-2, 0, -30]], A = sb('bg-zoo', 'lam');
    const tie = (a, b) => seg(A, Z.F, a, b, 0.22, 0x5c6a66);
    tie(pk[0], pk[1]); tie(pk[0], pk[2]); tie(pk[1], pk[2]);
    base.forEach((b, i) => { tie(b, base[(i + 1) % base.length]); const near = pk.map(p => Math.hypot(p[0] - b[0], p[2] - b[2])); const j = near.indexOf(Math.min(...near)); tie(b, pk[j]); tie(b, pk[0]); }); }
  // trees in the paddocks
  for (let s = 514; s < 850; s += 9 + r() * 9) for (const sd of [-1, 1]) {
    if (Math.abs(s - 612) < 14 || (sd < 0 && (Math.abs(s - 694) < 12 || s < 566))) continue; // (not through a house, nor the aviary)
    const p = P(s + r() * 5, sd * (22 + r() * 22)); tree(r, p.x, p.z, 1.2 + r() * 0.9, 'bg-trees', false);
  }
  // bushes along the outsides of the fences
  for (let s = 516; s < 892; s += 5 + r() * 7) for (const sd of [-1, 1]) {
    if (Math.abs(s - 612) < 12 || (sd < 0 && Math.abs(s - 694) < 10)) continue;
    const i = FENCE.findIndex((f, k) => FENCE[k + 1] && FENCE[k + 1][0] > s), [s0, d0] = FENCE[i], [s1, d1] = FENCE[i + 1], d = d0 + (d1 - d0) * (s - s0) / (s1 - s0);
    const p = P(s, sd * (d + 1.3 + r() * 1.2)), k = 0.7 + r() * 0.7, Bs = sb(zk(p.x, p.z), 'lam');
    Bs.add(GEO.ico, M(p.x, p.y + 0.55 * k, p.z, r(), r(), 0, 0.95 * k, 0.75 * k, 0.95 * k), pick(r, LEAF)); if (r() < 0.5) Bs.add(GEO.ico, M(p.x + 0.7 * k, p.y + 0.4 * k, p.z + 0.3, r(), r(), 0, 0.65 * k, 0.5 * k, 0.65 * k), pick(r, LEAF));
  }
  // ---- the lawn, and who is on it ----
  { const p = P(571, 11.5); signPost(scene, p.x, p.y, p.z, facing(p.th), notice(['PLEASE DO NOT FEED', 'THE INFLUENCERS'], { h: 110 }), 1.5, 0.64, 1.1, { name: 'LAWN SIGN', twin: true }); }
  // (one of them has left a light behind)
  { const p = P(580, 13.2), Lt = sb(zk(p.x, p.z), 'lam'); for (let k = 0; k < 3; k++) { const a = k * TAU / 3; seg(Lt, null, [p.x, p.y + 1.25, p.z], [p.x + Math.cos(a) * 0.5, p.y, p.z + Math.sin(a) * 0.5], 0.02, 0x1c1c1e); }
    cy(Lt, null, 0.02, 0.5, p.x, p.y + 1.5, p.z, 0x1c1c1e, 6); Lt.add(new T.TorusGeometry(0.26, 0.035, 5, 14), M(p.x, p.y + 1.95, p.z, 0, -p.th + 1.2, 0), 0xfff6dc); staticCyl(p.x, p.y + 0.9, p.z, 0.12, 0.9, { kind: 'pole', name: 'RING LIGHT' }); W.nearTargets.push({ x: p.x, z: p.z, r: 0.25, kind: 'RING LIGHT' }); }
  // a tortoise, out on the path, and a sign that explains
  { const p = P(644, 5.2); signPost(scene, p.x, p.y, p.z, facing(p.th), notice(['TORTOISE', ['Running late', 30]], { w: 192, h: 110 }), 0.95, 0.54, 0.9, { name: 'TORTOISE SIGN' });
    const q = P(650, 2.3), F = frame(q.x, q.y, q.z, -q.th + 1.1), Tt = sb(zk(q.x, q.z), 'lam');
    Tt.add(GEO.sph, FM(F, 0, 0.16, 0, 0, 0, 0, 0.3, 0.2, 0.38), 0x6a7a3a); Tt.add(GEO.sph, FM(F, 0, 0.14, -0.42, 0, 0, 0, 0.08, 0.07, 0.11), 0x8a9a5a); for (const [x, z] of [[-0.24, -0.22], [0.24, -0.22], [-0.24, 0.24], [0.24, 0.24]]) bx(Tt, F, 0.1, 0.1, 0.12, x, 0.05, z, 0x8a9a5a);
    staticBox(q.x, q.y + 0.1, q.z, 0.26, 0.12, 0.34, -q.th + 1.1, { kind: 'ground', name: 'TORTOISE' }); }
  W.peds.push({ kind: 'chimp', s: 612, walk: { d0: -14, d1: 14, v: 1.3 }, name: 'CHIMP MY RIDE', pts: 700, goal: 'chimp', big: true });
  { const p = P(612, 6, 0.95); W.pickups.push({ k: 'bananas', x: p.x, y: p.y, z: p.z }); }
  { const p = P(652, -9.5, 0.36); W.pickups.push({ k: 'penguin', x: p.x, y: p.y, z: p.z, reach: 1.25, stand: true }); }
  // ---- after the pool: what the zoo sells, and what it sells it out of ----
  fenceBoard(scene, 800, 7.5, 1.7, 1.1, notice(['ZOO POO', '£3 A BAG', ['Bring your own bag', 26]], { h: 166 }));
  { const Z = zf(804, 9.6); for (const [x, yy, z, s2] of [[0, 0.3, 0, 1.5], [0.9, 0.2, 1.1, 1.0], [-0.5, 0.2, -1.3, 1.1]]) L.add(GEO.ico, FM(Z.F, x, yy, z, 0.2, 0.4, 0, s2, s2 * 0.5, s2), 0x4a3524); }
  { const p = P(828, 4.2, 0.36); W.pickups.push({ k: 'penguin', x: p.x, y: p.y, z: p.z, reach: 1.25, stand: true }); }
}

// ---------------- the old penguin pool ----------------
// Two ramps, as there always were. Each leaves the rim at the top end, level with the path, and stays up there while
// the floor falls away beneath it, sweeping in towards the middle to end in the air with a kick, short of the way out.
// Straight on from either side of the path is a ramp; down the middle is the floor. (The dish is part of the ground.)
const RAMP = { a1: 15.5, b0: 5.7, b1: 2.2, w: 2.6, kick: 6.2, lip: 20, thick: 0.22 };
function pool(scene) {
  const white = 0xf6f4ee, B = sb('pool', 'lam'), N = 22;
  // the wall round it, waist high from outside
  for (let k = 0; k < N; k++) for (const sd of [-1, 1]) {
    const a0 = -POOL.cut + 2 * POOL.cut * k / N, a1 = -POOL.cut + 2 * POOL.cut * (k + 1) / N, p = poolAt(a0, sd * (poolHalf(a0) + 0.14)), q = poolAt(a1, sd * (poolHalf(a1) + 0.14));
    const g = zooPlane(POOL.q + (a0 + a1) / 2), len = Math.hypot(q.x - p.x, q.z - p.z), yaw = yawTo(q.x - p.x, q.z - p.z), cx = (p.x + q.x) / 2, cz = (p.z + q.z) / 2;
    bx(B, frame(cx, g, cz, yaw), 0.28, 1.1, len + 0.06, 0, 0.4, 0, white); staticBox(cx, g + 0.45, cz, 0.14, 0.5, len / 2, yaw, { kind: 'wall', name: 'POOL WALL' });
  }
  const R = RAMP, a0 = -POOL.cut, phi = 2 * Math.atan((R.b0 - R.b1) / (R.a1 - a0)), rad = (R.a1 - a0) / Math.sin(phi), len = rad * phi, c2 = Math.tan(R.lip * Math.PI / 180) / (2 * R.kick);
  const rise = u => POOL.drop + (u > len - R.kick ? c2 * (u - len + R.kick) ** 2 : 0);
  W.ramps = [];
  for (const sd of [-1, 1]) {
    const CB = new Batch(), M2 = 22, rows = [];
    for (let i = 0; i <= M2; i++) {
      const u = len * i / M2, t = u / rad, a = a0 + rad * Math.sin(t), b = R.b0 - rad * (1 - Math.cos(t)), na = Math.sin(t), nb = Math.cos(t), h = rise(u);
      const pt = (e, y) => { const o = poolAt(a + e * na * R.w / 2, sd * (b + e * nb * R.w / 2)); return [o.x, POOL.y + y, o.z]; };
      const lo = sd > 0 ? -1 : 1; // (the edge on the left of anyone riding along it)
      rows.push({ L: pt(lo, h), R: pt(-lo, h), Lu: pt(lo, h - R.thick), Ru: pt(-lo, h - R.thick), mid: pt(0, h), a, b: sd * b });
    }
    for (let i = 0; i < M2; i++) {
      const p = rows[i], q = rows[i + 1];
      for (const X of [B, CB]) { X.quad(p.L, p.R, q.R, q.L, white, [0, i, 1, i + 1]); X.quad(p.Lu, p.L, q.L, q.Lu, 0xdcd9cf); X.quad(p.R, p.Ru, q.Ru, q.R, 0xdcd9cf); }
      B.quad(p.Ru, p.Lu, q.Lu, q.Ru, 0xc6c3b9);
    }
    { const e = rows[M2]; for (const X of [B, CB]) X.quad(e.L, e.R, e.Ru, e.Lu, 0xdcd9cf); }
    staticMeshCol(CB.geometry(), { kind: 'ground', name: 'PENGUIN RAMP' }, { friction: 0.7, rest: 0.02 });
    const tip = rows[M2], dir = [tip.mid[0] - rows[M2 - 1].mid[0], tip.mid[2] - rows[M2 - 1].mid[2]], dl = Math.hypot(dir[0], dir[1]), on = [tip.mid[0] + dir[0] / dl * 2.6, tip.mid[2] + dir[1] / dl * 2.6];
    W.zones.push({ x: on[0], z: on[1], y: tip.mid[1] - 0.3, r: 4.2, name: 'PENGUIN RAMP', pts: 800, goal: 'pool' });
    W.ramps.push({ rows: rows.map(r => [r.a, r.b]), tip: tip.mid, dir: [dir[0] / dl, dir[1] / dl] });
    // (the bone hangs over the middle, out past the ends of both ramps, where anyone leaving either of them goes by)
    if (sd < 0) { const o = poolAt(R.a1 + 4.5, 0); W.pickups.push({ k: 'bone', x: o.x, y: tip.mid[1] + 1.3, z: o.z, reach: 3.9, reachY: 1.7 }); } // (anything that leaves the end of either ramp gets it, however wide it went; nothing on the ground does)
    else { const m = rows[Math.round(M2 * 0.45)].mid; W.pickups.push({ k: 'penguin', x: m[0], y: m[1] + 0.36, z: m[2], reach: 1.3, stand: true }); }
  }
  { const p = P(POOL.s - POOL.cut - 9, -9.2); signPost(scene, p.x, p.y, p.z, facing(p.th), notice(['PENGUIN POOL', ['Closed for penguins since 2004', 22]], { h: 110 }), 1.7, 0.72, 1.2, { name: 'POOL SIGN', twin: true }); }
  // the way round it is coned off, on both sides
  for (const sd of [-1, 1]) for (const d of [10.4, 11.8, 13.2, 14.6, 15.9]) { const p = P(POOL.s - POOL.cut + 3, sd * d, 0.36); W.dyn.push({ type: 'cone', x: p.x, y: p.y, z: p.z, yaw: 0 }); }
  for (const sd of [-1, 1]) for (const s of [768, 771]) { const p = P(s, sd * 4.6, 0.36); W.dyn.push({ type: 'cone', x: p.x, y: p.y, z: p.z, yaw: 0 }); }
}

// ---------------- the keepers' yard, where the trolleys live ----------------
function yard(scene) {
  const L = sb('yard', 'lam'), MK = sb('yard', 'mark'), E = zf(897.2), row = -2.6, gap = 1.12, n = 5, s0 = 896.1;
  { const pts = []; for (let s = 855; s <= 897.2; s += 3.01) { const R = roadAt(s, {}); pts.push([R.x, R.z]); } ribbon(pts, 19.6, 'tarmacO', 'yard', 0.032); }
  wall((() => { const p = P(897.4, -10.2); return [p.x, p.z]; })(), (() => { const p = P(897.4, 10.2); return [p.x, p.z]; })(), 'yard', 2.7, 'brickY', 0.4, 'YARD WALL');
  // a line of them, nose to tail, with room on the end for one more
  const tmpl = makeTrolley('zookeeper').root;
  for (let k = 0; k < n; k++) { const p = P(s0 - k * gap, row, 0.5), t = tmpl.clone(); t.position.set(p.x, p.y, p.z); t.rotation.y = -p.th; DECOR.add(t, 'yard'); }
  { const a = P(s0 + 0.55, row), b = P(s0 - (n - 1) * gap - 0.55, row); staticBox((a.x + b.x) / 2, a.y + 0.5, (a.z + b.z) / 2, 0.3, 0.5, (n * gap) / 2, -a.th, { kind: 'wall', name: 'PARKED TROLLEYS' }); }
  for (const d of [row - 0.75, row + 0.75]) { const a = P(s0 + 0.8, d, 0.045), b = P(s0 - 8.4, d, 0.045), a2 = P(s0 + 0.8, d + 0.1, 0.045), b2 = P(s0 - 8.4, d + 0.1, 0.045); MK.quad([a.x, a.y, a.z], [a2.x, a2.y, a2.z], [b2.x, b2.y, b2.z], [b.x, b.y, b.z], 0xf2c81f); }
  // (anywhere across the yard counts: it is wheeled over to the end of the line from wherever it comes in)
  const dock = P(s0 - n * gap, row), mid = P(886.5, 0);
  W.finishes.push({ x: mid.x, z: mid.z, y: mid.y, hx: 4.5, hz: 9.7, dock: { x: dock.x, y: dock.y, z: dock.z, yaw: -dock.th } });
  { const c = wp(E.F, row, 1.7, 0.05); board(scene, c.x, c.y, c.z, E.yaw, 3.0, 1.5, notice(['PLEASE RETURN', 'ZOO TROLLEYS HERE', ['Yes, even you', 26]], { h: 128 })); }
  { const c = wp(E.F, 5.2, 1.7, 0.05); board(scene, c.x, c.y, c.z, E.yaw, 2.8, 1.4, notice(['EXIT THROUGH', 'THE GIFT SHOP', ['280 m back that way, uphill', 22]], { h: 128, bg: '#1f4d36', fg: '#f4f1e6', border: '#f4f1e6' })); }
  { const Z = hut(874, 14.6, 7, 2.9, 5, 'wood', 0x7f9a78, 'KEEPERS HUT'); sideBoard(scene, Z, -1, 0, 2.2, 2.2, 0.5, notice([['KEEPERS ONLY', 40]], { w: 256, h: 58 })); }
  { const Z = zf(893.5, 6.8), Y = sb('yard', 'lam'); // hay for the morning, sacks of feed, a barrow
    for (const [x, yy, z] of [[0, 0.25, 0], [1.1, 0.25, 0.1], [0.55, 0.75, 0.05], [2.2, 0.25, -0.1], [0, 0.25, 1.0]]) { bx(Y, Z.F, 1.0, 0.5, 0.6, x, yy, z, 0xdcbf62); bx(Y, Z.F, 0.04, 0.52, 0.62, x - 0.25, yy, z, 0x8a6a2a); bx(Y, Z.F, 0.04, 0.52, 0.62, x + 0.25, yy, z, 0x8a6a2a); }
    for (const [x, z, r2] of [[-1.6, 0.2, 0.2], [-1.75, 0.9, -0.3], [-2.5, 0.4, 0.5]]) bx(Y, Z.F, 0.5, 0.22, 0.8, x, 0.12, z, 0xc9b99a, 0, r2);
    colBox(Z.F, Z.yaw, 3.4, 1.0, 1.7, 1.0, 0.5, 0.4, { kind: 'wall', name: 'HAY BALES' });
    const Bw = zf(884, 8.3); bx(Y, Bw.F, 0.6, 0.3, 0.9, 0, 0.5, 0, 0x2f6a4a); cy(Y, Bw.F, 0.2, 0.08, 0, 0.2, -0.55, 0x1c1c1e, 8, 0, 0, Math.PI / 2); for (const sx of [-0.25, 0.25]) { bx(Y, Bw.F, 0.04, 0.04, 0.9, sx, 0.5, 0.75, 0x7a5a38); bx(Y, Bw.F, 0.04, 0.42, 0.04, sx, 0.2, 0.35, 0x1c1c1e); }
    colBox(Bw.F, Bw.yaw, 0.7, 0.7, 1.6, 0, 0.35, 0.2, { kind: 'wall', name: 'WHEELBARROW' }); }
  for (const [s, d] of [[866, 8.4], [866.9, 8.5], [867.8, 8.3]]) W.dyn.push({ type: 'bin', ...P(s, d, 0.53), yaw: E.yaw + 1.57, lid: pick(rng(s * 10), [0x2a2a2c, 0x2a6a3a, 0x6a4a2a]) });
}

export function buildParkScenery(scene) {
  summit(scene);
  hill(scene);
  gateAndRoad(scene);
  forecourt(scene);
  zoo(scene);
  pool(scene);
  yard(scene);
  beyond(scene);
  DECOR.flush(scene);
}
