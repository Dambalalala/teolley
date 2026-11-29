import { C } from './core.js?v=powerslide';
import { Batch, GEO, M, FM, frame, bx, cy, seg, clamp, lerp, sstep, rng, pick, vnoise, TAU } from './util.js?v=powerslide';
import { mats, sb, staticBox, staticCyl, staticHull, staticMeshCol } from './terrain.js?v=powerslide';
import { ctex } from './textures.js?v=powerslide';
import { makeCar } from './models.js?v=powerslide';

const T = C.T;
const LEAF = [0x4c7a35, 0x5a8a3e, 0x3f6a2e, 0x6a9a48, 0x557f38];

// Open-terrain kit. A level is a route (a centre line in plan) with a wide ribbon of real ground either
// side of it. Heights are a function of route coordinates (s along, d across), so paths, lawns, banks,
// jumps and bowls are all one continuous surface that the trolley, the camera and the props agree on.

// monotone cubic interpolation (a hill profile that never overshoots its knots)
export function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return x => {
    if (x <= xs[0]) return ys[0] + (x - xs[0]) * m[0]; if (x >= xs[n - 1]) return ys[n - 1] + (x - xs[n - 1]) * m[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
// a smooth bump: 1 in the middle of [a, b], easing to 0 over `ease` at each end
export const bump = (x, a, b, ease) => sstep(a, a + ease, x) * (1 - sstep(b - ease, b, x));

// ---------------- the route ----------------
// A centre line drawn as pieces: [length, turn in degrees (right is positive)]. Turns ease in and out and
// straights are dead straight, so stunts can be lined up exactly. Returns stations for makeRoute.
export function tracePath(x, z, pieces, { heading = 0, every = 5 } = {}) {
  const pts = [[x, z]]; let th = heading * Math.PI / 180, since = 0;
  for (const [len, turn = 0] of pieces) {
    const T = turn * Math.PI / 180, n = Math.max(1, Math.round(len / 0.25)), h = len / n;
    for (let i = 0; i < n; i++) {
      const k = T / len * (1 - Math.cos(TAU * (i + 0.5) / n));
      th += k * h / 2; x += Math.sin(th) * h; z -= Math.cos(th) * h; th += k * h / 2; since += h;
      if (since >= every - 1e-6) { pts.push([x, z]); since = 0; }
    }
  }
  if (since > 1) pts.push([x, z]);
  return pts;
}
// stations: [[x, z], ...] in plan. Heading th: forward = (sin th, -cos th), right = (cos th, sin th).
export function makeRoute(stations, { step = 1, lead = 60, tail = 60, half = 2.85 } = {}) {
  const curve = new T.CatmullRomCurve3(stations.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = stations.length * 48;
  const total = curve.getLength(), n = Math.ceil(total / step), ds = total / n;
  const nl = Math.ceil(lead / step), nt = Math.ceil(tail / step), rows = [];
  const mk = (x, z, t, s) => ({ x, z, th: Math.atan2(t.x, -t.z), s, k: 0 });
  const p0 = curve.getPointAt(0), t0 = curve.getTangentAt(0), p1 = curve.getPointAt(1), t1 = curve.getTangentAt(1);
  for (let i = -nl; i < 0; i++) rows.push(mk(p0.x + t0.x * i * step, p0.z + t0.z * i * step, t0, i * step));
  for (let i = 0; i <= n; i++) { const u = i / n; const p = curve.getPointAt(u); rows.push(mk(p.x, p.z, curve.getTangentAt(u), u * total)); }
  for (let i = 1; i <= nt; i++) rows.push(mk(p1.x + t1.x * i * step, p1.z + t1.z * i * step, t1, total + i * step));
  // signed curvature (positive = bending right), smoothed a little
  for (let i = 1; i < rows.length - 1; i++) rows[i].k = Math.atan2(Math.sin(rows[i + 1].th - rows[i - 1].th), Math.cos(rows[i + 1].th - rows[i - 1].th)) / (rows[i + 1].s - rows[i - 1].s);
  const cell = 12, grid = new Map(), key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
  rows.forEach((r, i) => { const k = key(r.x, r.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const index = s => s <= 0 ? nl + s / step : s >= total ? nl + n + (s - total) / step : nl + s / ds;
  const halfAt = typeof half === 'function' ? half : () => half;
  function roadAt(s, out = {}) {
    const u = clamp(index(s), 0, rows.length - 1.001), i = Math.floor(u), f = u - i, a = rows[i], b = rows[i + 1];
    const th = a.th + Math.atan2(Math.sin(b.th - a.th), Math.cos(b.th - a.th)) * f;
    out.x = lerp(a.x, b.x, f); out.z = lerp(a.z, b.z, f); out.th = th; out.s = s;
    out.fx = Math.sin(th); out.fz = -Math.cos(th); out.rx = Math.cos(th); out.rz = Math.sin(th); out.w = halfAt(s);
    return out;
  }
  function locate(x, z, out = {}) {
    const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    let best = Infinity, bi = -1;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const list = grid.get((gx + dx) * 4096 + gz + dz); if (!list) continue;
      for (const i of list) { const r = rows[i], q = (r.x - x) * (r.x - x) + (r.z - z) * (r.z - z); if (q < best) { best = q; bi = i; } }
    }
    if (bi < 0) for (let i = 0; i < rows.length; i += 2) { const r = rows[i], q = (r.x - x) * (r.x - x) + (r.z - z) * (r.z - z); if (q < best) { best = q; bi = i; } }
    const r = rows[bi], sn = Math.sin(r.th), cs = Math.cos(r.th), dx = x - r.x, dz = z - r.z;
    out.s = r.s + dx * sn - dz * cs; out.d = dx * cs + dz * sn; out.dist = Math.sqrt(best);
    return out;
  }
  return { rows, total, lead, tail, sMin: -lead, sMax: total + tail, roadAt, locate, index };
}

// ---------------- the world object every level hands to the game ----------------
export function makeLand(route, height) {
  const W = { ...route, h: height, dyn: [], peds: [], cars: [], wobblers: [], turbines: [], pickups: [], potholes: [], nearTargets: [], blink: [] };
  const flat = route.roadAt, tmp = {}, loc = {};
  W.roadAt = (s, out = {}) => { flat(s, out); out.y = height(s, 0); return out; };
  W.P = (s, d, y = 0) => { const r = flat(s, tmp); return { x: r.x + r.rx * d, y: height(s, d) + y, z: r.z + r.rz * d, th: r.th }; };
  W.groundY = (x, z) => { const L = route.locate(x, z, loc); return height(L.s, L.d); };
  // a local frame standing on the ground at (s, d), facing down the route (local -z = forward)
  W.site = (s, d = 0, yaw = 0, y = 0) => { const p = W.P(s, d, y); p.yaw = -p.th + yaw; p.F = frame(p.x, p.y, p.z, p.yaw); return p; };
  // the same, but lying on the slope: for things that sit on the ground rather than being dug into it
  W.lie = (s, d = 0, yaw = 0, y = 0, e = 0.8) => {
    const p = W.site(s, d, yaw, y), c = Math.cos(p.yaw), sn = Math.sin(p.yaw), g = (lx, lz) => W.groundY(p.x + c * lx + sn * lz, p.z - sn * lx + c * lz);
    p.pitch = Math.atan2(g(0, -e) - g(0, e), 2 * e); p.roll = Math.atan2(g(e, 0) - g(-e, 0), 2 * e);
    p.F = frame(p.x, p.y, p.z, p.yaw, p.pitch, p.roll);
    return p;
  };
  return W;
}

// ---------------- the ribbon of ground ----------------
// ds: lateral node positions, left to right. surface(s, d, i, j) -> { m: material key, c: tint, u: metres per texture repeat } or null for a hole.
// detail(s): true where the ground does something and needs every row; elsewhere every other row is plenty.
// Colliders are one per rowsPerChunk rows; the drawn meshes cover `group` of those each.
export function buildRibbon(W, { ds, surface, name = 'land', rowsPerChunk = 32, group = 2, detail, friction = 0.8, skirt = 3.5, skirtColor = 0x6f8f50 }) {
  const rows = W.rows.filter((r, i, a) => !detail || i % 2 === 0 || i === a.length - 1 || detail(r.s)), nR = rows.length, nD = ds.length, V = new Float32Array(nR * nD * 3);
  for (let i = 0; i < nR; i++) {
    const r = rows[i], cs = Math.cos(r.th), sn = Math.sin(r.th);
    for (let j = 0; j < nD; j++) {
      let d = ds[j]; if (r.k * d > 0.82) d = 0.82 / r.k; // don't fold the ground over itself inside a tight bend
      const o = (i * nD + j) * 3; V[o] = r.x + cs * d; V[o + 1] = W.h(r.s, ds[j]); V[o + 2] = r.z + sn * d;
    }
  }
  const v = (i, j) => { const o = (i * nD + j) * 3; return [V[o], V[o + 1], V[o + 2]]; };
  for (let c0 = 0; c0 < nR - 1; c0 += rowsPerChunk) {
    const chunk = name + Math.floor(c0 / (rowsPerChunk * group)), body = new Batch(), c1 = Math.min(nR - 1, c0 + rowsPerChunk);
    for (let i = c0; i < c1; i++) {
      const s0 = rows[i].s, s1 = rows[i + 1].s, sm = (s0 + s1) / 2;
      for (let j = 0; j < nD - 1; j++) {
        const a = v(i, j), b = v(i, j + 1), c = v(i + 1, j + 1), d = v(i + 1, j);
        if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 0.02 && Math.hypot(c[0] - d[0], c[2] - d[2]) < 0.02) continue;
        const S = surface(sm, (ds[j] + ds[j + 1]) / 2, i, j); if (!S) continue;
        const u = S.u || 1.8;
        sb(chunk, S.m).quad(a, b, c, d, S.c, [ds[j] / u, s0 / u, ds[j + 1] / u, s1 / u]);
        body.quad(a, b, c, d);
      }
      if (skirt) for (const j of [0, nD - 1]) {
        const a = v(i, j), b = v(i + 1, j), a2 = [a[0], a[1] - skirt, a[2]], b2 = [b[0], b[1] - skirt, b[2]];
        sb(chunk, 'grass').quad(...(j ? [a, a2, b2, b] : [b, b2, a2, a]), skirtColor, [0, 0, 1, 2]);
      }
    }
    const g = body.geometry(); staticMeshCol(g, { kind: 'ground', name: 'GROUND' }, { friction, rest: 0.03 }); g.dispose();
  }
}

// ---------------- distant countryside (visual only) ----------------
// scape(x, z) -> height of the wider landscape. The mesh passes just under the ribbon's outer edge and eases
// into the landscape beyond it. Fields are a brick pattern of rectangles, painted (hedges and all) into one
// repeating texture, so the mesh itself can be coarse; real hedgerows stand along the same lines nearby.
export const FIELD = { w: 150, d: 105 };
const FPX = 8, FPZ = 8, wrap = (v, n) => ((v % n) + n) % n; // the pattern repeats every 8 fields by 8 rows
export function fieldCell(x, z) { const fz = Math.floor(z / FIELD.d), fx = Math.floor((x + (fz & 1) * FIELD.w / 2) / FIELD.w); return [fx, fz]; }
const fieldPick = (fx, fz, n) => { const a = wrap(fx, FPX), b = wrap(fz, FPZ); return (a * 5 + b * 3 + a * b * 7 + ((a ^ b) & 3)) % n; };
const FIELD_COLS = [[0.47, 0.62, 0.3], [0.56, 0.66, 0.34], [0.72, 0.68, 0.4], [0.42, 0.55, 0.27], [0.62, 0.6, 0.36], [0.5, 0.6, 0.32], [0.66, 0.7, 0.42]];
const FIELD_TEX = new Map();
function fieldTexture(cols) {
  if (FIELD_TEX.has(cols)) return FIELD_TEX.get(cols);
  const tex = ctex(1024, 512, (g, w, h) => {
    const fw = w / FPX, fh = h / FPZ;
    for (let fz = 0; fz < FPZ; fz++) for (let fx = -1; fx <= FPX; fx++) {
      const c = cols[fieldPick(fx, fz, cols.length)], x0 = fx * fw - (fz & 1) * fw / 2, y0 = fz * fh, css = k => `rgb(${Math.round(c[0] * 255 * k)},${Math.round(c[1] * 255 * k)},${Math.round(c[2] * 255 * k)})`;
      g.fillStyle = css(1); g.fillRect(x0, y0, fw + 1, fh + 1);
      g.fillStyle = css(0.93); // tramlines, one way or the other
      if (fieldPick(fx + 3, fz + 1, 2)) for (let x = 3; x < fw; x += 6) g.fillRect(x0 + x, y0, 1.6, fh); else for (let y = 3; y < fh; y += 6) g.fillRect(x0, y0 + y, fw, 1.6);
    }
    g.fillStyle = '#3f6a2f'; // hedges
    for (let fz = 0; fz < FPZ; fz++) { g.fillRect(0, fz * fh - 1.2, w, 2.4); for (let fx = -1; fx <= FPX; fx++) g.fillRect(fx * fw - (fz & 1) * fw / 2 - 1.1, fz * fh, 2.2, fh); }
    g.fillRect(0, h - 1.2, w, 1.2);
  }, { aniso: 8 });
  tex.flipY = false; FIELD_TEX.set(cols, tex); return tex;
}
// grid lines: `step` apart within `fine` of the centre, stretching out to `half`
const farAxis = (c, fine, half, step) => { const o = []; let x = 0, st = step; while (x < half - 1) { x = Math.min(half, x + st); o.push(x); if (x > fine) st *= 1.42; } return [...o.slice().reverse().map(v => c - v), c, ...o.map(v => c + v)]; };
export function buildFar(scene, W, { scape, edge, size = 2600, cx = 0, cz = 0, fineX = 140, fineZ = 380, step = 23, tint = 1, fields = FIELD_COLS }) {
  const n1 = vnoise(77), loc = {}, pos = [], col = [], uv = [];
  const farH = (x, z) => {
    W.locate(x, z, loc);
    const s = clamp(loc.s, W.sMin, W.sMax), over = Math.max(0, W.sMin - loc.s, loc.s - W.sMax), d = clamp(loc.d, -edge, edge);
    const out = Math.max(0, Math.abs(loc.d) - edge) + over, under = W.h(s, d) - 1.6 - 5 * sstep(0, 26, edge - Math.abs(loc.d)) * (over ? 0 : 1);
    return lerp(under, scape(x, z), sstep(0, 240, out));
  };
  const xs = farAxis(cx, fineX, size / 2, step), zs = farAxis(cz, fineZ, size / 2, step), U = FPX * FIELD.w, Vv = FPZ * FIELD.d;
  const put = (x, z) => { pos.push(x, farH(x, z), z); uv.push(x / U, z / Vv); const sh = (0.94 + 0.12 * n1(x * 0.05, z * 0.05)) * tint; col.push(sh, sh, sh); };
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < xs.length - 1; j++) { put(xs[j], zs[i]); put(xs[j], zs[i + 1]); put(xs[j + 1], zs[i]); put(xs[j + 1], zs[i]); put(xs[j], zs[i + 1]); put(xs[j + 1], zs[i + 1]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ map: fieldTexture(fields), vertexColors: true })); m.userData.background = true; m.name = 'far'; scene.add(m);
  W.farH = farH;
  return farH;
}
// real hedgerows along the field boundaries near the route, trees dotted along them
export function hedgerows(W, { reach = 300, reachZ = reach, cx = 0, cz = 0, skip, seed = 5 }) {
  const r = rng(seed), H = W.farH, part = (x, z) => sb('bg-hedge' + (x > cx ? 1 : 0) + (z > cz ? 1 : 0), 'lam');
  const box = (x, z, yaw, len) => { part(x, z).add(GEO.box, M(x, H(x, z) + 0.8, z, 0, yaw, 0, 1.7, 2.6, len), pick(r, [0x3d6b2f, 0x44752f, 0x375f2a])); };
  const far = (x, z) => { const y = H(x, z), k = 1.6 + r() * 1.5, B = part(x, z); for (let i = 0; i < 2; i++) B.add(GEO.ico, M(x + (r() - 0.5) * 2 * k, y + (2.4 + i * 1.3) * k, z + (r() - 0.5) * 2 * k, r(), r() * 3, 0, 1.6 * k, 1.5 * k, 1.6 * k), pick(r, LEAF)); };
  const z0 = Math.floor((cz - reachZ) / FIELD.d), z1 = Math.ceil((cz + reachZ) / FIELD.d), x0 = Math.floor((cx - reach) / FIELD.w) - 1, x1 = Math.ceil((cx + reach) / FIELD.w) + 1;
  for (let fz = z0; fz <= z1; fz++) {
    const z = fz * FIELD.d;
    for (let x = cx - reach; x < cx + reach; x += 21) { if (skip?.(x + 10.5, z)) continue; box(x + 10.5, z, Math.PI / 2, 21.5); if (r() < 0.22) far(x + 10.5, z); }
    for (let fx = x0; fx <= x1; fx++) {
      const x = fx * FIELD.w - (fz & 1) * FIELD.w / 2; if (Math.abs(x - cx) > reach) continue;
      for (let q = 0; q < FIELD.d; q += 21) { if (skip?.(x, z + q + 10.5)) continue; box(x, z + q + 10.5, 0, 21.5); if (r() < 0.18) far(x, z + q + 10.5); }
    }
  }
}

// ---------------- things that stand on the land ----------------
export function tree(B, x, y, z, k = 1, r = Math.random, leaf = LEAF) {
  cy(B, null, 0.16 * k, 2.6 * k, x, y + 1.3 * k, z, 0x6a5038, 6);
  for (let i = 0; i < 3; i++) B.add(GEO.ico, M(x + (r() - 0.5) * 1.5 * k, y + (2.9 + r() * 1.5) * k, z + (r() - 0.5) * 1.5 * k, r(), r() * 3, 0, (1.3 + r() * 0.8) * k, (1.1 + r() * 0.6) * k, (1.3 + r() * 0.8) * k), pick(r, leaf));
}
export function conifer(B, x, y, z, k = 1, color = 0x2f5a34) {
  cy(B, null, 0.1 * k, 0.8 * k, x, y + 0.4 * k, z, 0x5a4530, 6);
  for (let i = 0; i < 3; i++) B.add(GEO.cone8, M(x, y + (1.2 + i * 0.9) * k, z, 0, i, 0, (1.15 - i * 0.28) * k, 1.5 * k, (1.15 - i * 0.28) * k), color);
}
export function sheep(B, x, y, z, yaw, k = 1) {
  const F = frame(x, y, z, yaw);
  B.add(GEO.ico, FM(F, 0, 0.62 * k, 0, 0.5, 0, 0, 0.4 * k, 0.36 * k, 0.6 * k), 0xf2efe6);
  B.add(GEO.box, FM(F, 0, 0.74 * k, -0.6 * k, 0.3, 0, 0, 0.2 * k, 0.24 * k, 0.3 * k), 0x2a2a2c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(GEO.box, FM(F, sx * 0.17 * k, 0.17 * k, sz * 0.3 * k, 0, 0, 0, 0.07 * k, 0.34 * k, 0.07 * k), 0x2a2a2c);
}
export function pylon(B, x, y, z, yaw, h = 34) {
  const F = frame(x, y, z, yaw), c = 0x8a9096, w = h * 0.13;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) seg(B, F, [sx * w, 0, sz * w], [sx * w * 0.16, h, sz * w * 0.16], 0.16, c, 3);
  for (const [yy, arm] of [[h * 0.62, h * 0.3], [h * 0.78, h * 0.24], [h * 0.93, h * 0.17]]) { seg(B, F, [-arm, yy, 0], [arm, yy, 0], 0.14, c, 3); for (const sx of [-1, 1]) seg(B, F, [sx * arm, yy, 0], [sx * w * 0.3, yy + h * 0.07, 0], 0.1, c, 3); }
  for (let k = 1; k < 5; k++) { const yy = h * k / 5, ww = w * (1 - 0.84 * k / 5); seg(B, F, [-ww, yy, -ww], [ww, yy, ww], 0.07, c, 3); seg(B, F, [ww, yy, -ww], [-ww, yy, ww], 0.07, c, 3); }
}
// a low-detail cluster of houses for the middle distance
export function hamlet(W, x, z, n, seed = 3, spread = 60) {
  const r = rng(seed), BB = sb('bg-town', 'lam'), BR = sb('bg-town', 'roof');
  for (let i = 0; i < n; i++) {
    const hx = x + (r() - 0.5) * spread * 2, hz = z + (r() - 0.5) * spread, len = 9 + r() * 16, F = frame(hx, W.farH(hx, hz) - 0.5, hz, (r() < 0.6 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.3);
    const c = pick(r, [0x8f4a35, 0x9a5a3e, 0xc19a68, 0xe8e0d0, 0x7a4030]);
    bx(BB, F, 7.5, 6, len, 0, 3, 0, c); BR.add(GEO.prism, FM(F, 0, 6, 0, 0, 0, 0, 8, 2.2, len + 0.3), 0xffffff, [4, 2]); bx(BB, F, 0.6, 1.2, 0.7, 0, 7.6, -len / 4, c);
  }
}
export function church(W, x, z, yaw = 0.4) {
  const BB = sb('bg-town', 'lam'), BR = sb('bg-town', 'roof'), F = frame(x, W.farH(x, z) - 0.5, z, yaw);
  bx(BB, F, 9, 9, 22, 0, 4.5, 0, 0x9a9488); BR.add(GEO.prism, FM(F, 0, 9, 0, 0, 0, 0, 10, 4, 22.4), 0xffffff, [4, 2]);
  bx(BB, F, 6, 18, 6, 0, 9, 12, 0x9a9488); BB.add(GEO.cone8, FM(F, 0, 26, 12, 0, Math.PI / 8, 0, 4.2, 16, 4.2), 0x6a6e76);
}
export function turbines(scene, W, list) {
  const BB = sb('bg-town', 'lam');
  for (const [x, z, spin] of list) {
    const y0 = W.farH(x, z); bx(BB, null, 1.6, 60, 1.6, x, y0 + 30, z, 0xe8eaee);
    const hub = new T.Group(); hub.position.set(x, y0 + 60, z + 1.2); scene.add(hub);
    const bb = new Batch(); for (let b = 0; b < 3; b++) bb.add(GEO.box, M(0, 0, 0, 0, 0, b * TAU / 3, 1.2, 0.5, 0.3), 0xf2f2f2).add(GEO.box, FM(new T.Matrix4().makeRotationZ(b * TAU / 3), 0, 12, 0, 0, 0, 0, 1.4, 24, 0.3), 0xf2f2f2);
    hub.add(new T.Mesh(bb.geometry(), mats().lam)); hub.rotation.z = spin; W.turbines.push(hub);
  }
}

// a run of something (hedge, fence, wall) along a line of points on the ground; each piece gets a collider
export function alongLine(W, pts, piece, each) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(len / piece));
    for (let k = 0; k < n; k++) {
      const x0 = lerp(a.x, b.x, k / n), z0 = lerp(a.z, b.z, k / n), x1 = lerp(a.x, b.x, (k + 1) / n), z1 = lerp(a.z, b.z, (k + 1) / n);
      const y0 = W.groundY(x0, z0), y1 = W.groundY(x1, z1), l = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x0 - x1, z0 - z1), pitch = Math.atan2(y1 - y0, l);
      each({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, len: Math.hypot(l, y1 - y0), yaw, pitch, F: frame((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, yaw, pitch) });
    }
  }
}
export const lineSD = (W, list) => list.map(([s, d]) => W.P(s, d));
export function hedgeLine(W, chunk, pts, { h = 1.5, w = 0.9, color = 0xffffff, solid = true, mat = 'hedge', name = 'HEDGE' } = {}) {
  alongLine(W, pts, 3.2, q => {
    sb(chunk, mat).add(GEO.box, FM(q.F, 0, h / 2 - 0.12, 0, 0, 0, 0, w, h + 0.24, q.len + 0.12), color, [q.len / 1.6, h / 1.6]);
    if (solid) staticBox(q.x, q.y + h / 2, q.z, w / 2, h / 2 + 0.1, q.len / 2, q.yaw, { kind: 'hedge', name }, q.pitch);
  });
}
// green weldmesh panels between posts
export function fenceLine(W, chunk, pts, { h = 1.9, color = 0x2f6b45, solid = true, name = 'FENCE', piece = 3.9 } = {}) {
  alongLine(W, pts, piece, q => {
    const L = sb(chunk, 'lam'), l = q.len / 2, p = (x, y, z) => local(q.F, x, y, z).toArray();
    bx(L, q.F, 0.07, h + 0.1, 0.07, 0, h / 2, l, color);
    sb(chunk, 'meshFence').quad(p(0, 0.06, l), p(0, 0.06, -l), p(0, h, -l), p(0, h, l), color, [0, 0, q.len / 0.8, h / 0.8]);
    const a = p(0, h - 0.04, l), b = p(0, h - 0.04, -l), c = p(0, h + 0.03, -l), d = p(0, h + 0.03, l); L.quad(a, b, c, d, color); L.quad(b, a, d, c, color); // top rail, both faces
    if (solid) staticBox(q.x, q.y + h / 2, q.z, 0.05, h / 2, l, q.yaw, { kind: 'wall', name }, q.pitch);
  });
}
// timber post-and-rail, the kind round a field or a paddock
export function railLine(W, chunk, pts, { h = 1.1, color = 0x8a6a48, solid = true, name = 'FENCE' } = {}) {
  alongLine(W, pts, 2.4, q => {
    const L = sb(chunk, 'lam');
    bx(L, q.F, 0.11, h + 0.15, 0.11, 0, h / 2, q.len / 2, color);
    for (const y of [h * 0.45, h * 0.88]) bx(L, q.F, 0.05, 0.1, q.len, 0, y, 0, color);
    if (solid) staticBox(q.x, q.y + h / 2, q.z, 0.06, h / 2, q.len / 2, q.yaw, { kind: 'wall', name }, q.pitch);
  });
}

// a parked car sitting properly on whatever is under its wheels; it has an alarm and counts for near misses
export function parkCar(scene, W, kind, color, seed, x, z, yaw, name = 'PARKED CAR') {
  const car = makeCar(kind, color, seed), { wheelX, wheelZ } = car, cos = Math.cos(yaw), sin = Math.sin(yaw);
  const hgt = (dx, dz) => W.groundY(x + cos * dx + sin * dz, z - sin * dx + cos * dz);
  const fl = hgt(-wheelX, -wheelZ), fr = hgt(wheelX, -wheelZ), bl = hgt(-wheelX, wheelZ), br = hgt(wheelX, wheelZ), y = (fl + fr + bl + br) / 4;
  car.group.position.set(x, y, z); car.group.rotation.set(Math.atan2(fl + fr - bl - br, 4 * wheelZ), yaw, Math.atan2(fr + br - fl - bl, 4 * wheelX), 'YXZ');
  car.group.updateMatrix(); scene.add(car.group);
  const info = { kind: 'car', name, car: W.cars.length }, v = new T.Vector3();
  W.cars.push({ car, x, y, z, yaw, alarm: 0 });
  for (const shell of car.shell) {
    const at = shell.attributes.position, pts = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) v.fromBufferAttribute(at, i).applyMatrix4(car.group.matrix).toArray(pts, 3 * i);
    staticHull(pts, info, { rest: 0.04 });
  }
  W.nearTargets.push({ x, z, r: car.L / 2, kind: name, box: { hx: car.W / 2, hz: car.L / 2, yaw } });
  return car;
}

// a box that is both drawn and solid, in a local frame
const _eu = new T.Euler();
export function solid(B, F, w, h, d, x, y, z, color, name = 'DISPLAY', kind = 'wall') {
  bx(B, F, w, h, d, x, y, z, color);
  const p = new T.Vector3(x, y, z).applyMatrix4(F); _eu.setFromRotationMatrix(F, 'YXZ');
  staticBox(p.x, p.y, p.z, w / 2, h / 2, d / 2, _eu.y, { kind, name }, _eu.x, _eu.z);
}
export const local = (F, x, y, z) => new T.Vector3(x, y, z).applyMatrix4(F);

// ---------------- signs ----------------
// Every sign and board in a level painted onto one sheet and drawn as one mesh (and their posts go in the
// ordinary batches), instead of a texture and three draw calls each.
export class SignSheet {
  constructor(scene, w = 2048, h = 1024) {
    this.canvas = document.createElement('canvas'); this.canvas.width = w; this.canvas.height = h; this.g = this.canvas.getContext('2d');
    this.scene = scene; this.w = w; this.h = h; this.x = 0; this.y = 0; this.rowH = 0; this.B = new Batch();
  }
  // tex: a canvas texture from plainSign() or fascia(); it is copied onto the sheet and thrown away
  slot(tex) {
    const c = tex.userData.canvas, pad = 4; if (this.x + c.width > this.w) { this.x = 0; this.y += this.rowH + pad; this.rowH = 0; }
    if (this.y + c.height > this.h) console.warn('sign sheet is full');
    this.g.drawImage(c, this.x, this.y); const r = [this.x / this.w, 1 - (this.y + c.height) / this.h, (this.x + c.width) / this.w, 1 - this.y / this.h];
    this.x += c.width + pad; this.rowH = Math.max(this.rowH, c.height); tex.dispose(); return r;
  }
  // a flat plate w by h centred on (x, y, z); yaw is the way its face points: (sin yaw, 0, cos yaw)
  plate(tex, x, y, z, yaw, w, h) {
    const cx = Math.cos(yaw) * w / 2, sz = -Math.sin(yaw) * w / 2;
    this.B.quad([x - cx, y - h / 2, z - sz], [x + cx, y - h / 2, z + sz], [x + cx, y + h / 2, z + sz], [x - cx, y + h / 2, z - sz], 0xffffff, this.slot(tex));
  }
  // the same on a post standing on the ground at (x, y, z), with a grey back and something to hit
  post(chunk, tex, x, y, z, yaw, w, h, postH = 1.45, name = 'SIGN') {
    const L = sb(chunk, 'lam'), nx = Math.sin(yaw), nz = Math.cos(yaw), top = postH + h * 0.5;
    cy(L, null, 0.04, top, x - nx * 0.035, y + top / 2, z - nz * 0.035, 0x8a8d92, 6);
    this.plate(tex, x, y + postH + h / 2, z, yaw, w, h);
    const cx = Math.cos(yaw) * w * 0.49, sz = -Math.sin(yaw) * w * 0.49, bx0 = x - nx * 0.012, bz0 = z - nz * 0.012, y0 = y + postH + h * 0.01, y1 = y + postH + h * 0.99;
    L.quad([bx0 + cx, y0, bz0 + sz], [bx0 - cx, y0, bz0 - sz], [bx0 - cx, y1, bz0 - sz], [bx0 + cx, y1, bz0 + sz], 0x8a8d92);
    staticCyl(x, y + postH / 2, z, 0.045, postH / 2, { kind: 'sign', name });
  }
  finish() {
    const t = new T.CanvasTexture(this.canvas); t.anisotropy = 8;
    const m = new T.Mesh(this.B.geometry(), new T.MeshBasicMaterial({ map: t })); m.name = 'signs'; this.scene.add(m); return m;
  }
}

// ---------------- loop the loop ----------------
// A teardrop loop (wide radius at the bottom, tight at the top) built as a strip wound round a horizontal
// cylinder. The strip follows a geodesic and the whole thing is yawed by the skew angle, so a trolley that
// drives straight in along the route comes straight out again, `shift` metres to one side, with no steering.
export function loopTrack(scene, W, s, d, { rBot = 14, rTop = 2.3, width = 3.0, shift = 3.6, lip = 0.22, lead = 4, mat = 'deck', colors = [0xffffff, 0xe6e0d2], name = 'LOOP', camSide = -1, camDist = 15, runIn = 0, reach = width / 2 - 0.35 } = {}) {
  // curvature eases in from 1/rBot at the foot to 1/rTop at the top and back out again (by arc length), so the
  // load builds up gently on the way in however fast you arrive
  const n = 96, k0 = 1 / rBot, k1 = 1 / rTop, len = TAU / (k0 + (k1 - k0) / 2), curve = [[0, 0, 0]];
  let u = 0, v = 0, phi = 0;
  for (let i = 0; i < n; i++) { const st = len / n, k = k0 + (k1 - k0) * Math.sin(Math.PI * (i + 0.5) / n) ** 2; phi += k * st / 2; u += Math.cos(phi) * st; v += Math.sin(phi) * st; phi += k * st / 2; curve.push([u, v, (i + 1) * st]); }
  const skew = Math.atan2(shift, len), base = W.site(s, d, skew);
  // loop frame: local x = cylinder axis, local -z = u (into the loop), y = up
  const at = (cu, cv, lat) => local(base.F, lat, cv + 0.015, -cu).toArray();
  const pts = [[-lead, -0.09, -lead], ...curve, [u + lead, v - 0.09, len + lead]], B = sb(name + Math.round(s), mat), body = new Batch(), side = sb(name + Math.round(s), 'lam');
  const tan = shift / len, w = width / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], la = a[2] * tan, lb = b[2] * tan;
    const q = [at(a[0], a[1], la - w), at(a[0], a[1], la + w), at(b[0], b[1], lb + w), at(b[0], b[1], lb - w)];
    B.quad(...q, colors[i % 2], [0, a[2] / 2, width / 2, b[2] / 2]); body.quad(...q);
    B.quad(q[1], q[0], q[3], q[2], 0x8a6a48, [0, 0, 1, 1]); // underside
    // low lips along both edges of the loop itself keep a slightly crooked entry on the strip; they taper away to
    // nothing at the foot, so there is no kerb to trip over on the way in or out
    if (i === 0 || i === pts.length - 2) continue;
    const ta = lip * Math.min(1, (i - 1) / 6, (pts.length - 2 - i) / 6), tb = lip * Math.min(1, i / 6, (pts.length - 3 - i) / 6);
    const nx = (b[1] - a[1]), nu = -(b[0] - a[0]), nl = Math.hypot(nx, nu) || 1, ox = -nx / nl, oy = -nu / nl; // inward normal in (u, v)
    for (const e of [-1, 1]) {
      const p0 = at(a[0], a[1], la + e * w), p1 = at(b[0], b[1], lb + e * w), p2 = at(b[0] + ox * tb, b[1] + oy * tb, lb + e * w), p3 = at(a[0] + ox * ta, a[1] + oy * ta, la + e * w);
      side.quad(...(e > 0 ? [p0, p3, p2, p1] : [p0, p1, p2, p3]), 0xd8482e); side.quad(...(e > 0 ? [p0, p1, p2, p3] : [p0, p3, p2, p1]), 0xd8482e); body.quad(p0, p1, p2, p3);
    }
  }
  const g = body.geometry(); staticMeshCol(g, { kind: 'ground', name }, { friction: 0.8, rest: 0.02 }); g.dispose();
  // two legs hold it up
  const L = sb(name + Math.round(s), 'lam');
  for (const k of [0.32, 0.68]) { const c = curve[Math.round(n * k)], la = c[2] * tan, e = k < 0.5 ? 1 : -1, top = at(c[0], c[1], la + e * (w + 0.25)), foot = [top[0], W.groundY(top[0], top[2]), top[2]]; seg(L, null, foot, top, 0.12, 0x6a6e74, 8); seg(L, null, top, at(c[0], c[1], la + e * w), 0.09, 0x6a6e74); }
  // the same curve as something to be carried along: see Trolley.railStep
  const dirOf = (x, y, z) => new T.Vector3(x, y, z).transformDirection(base.F), st = len / n, inv = 1 / Math.hypot(1, tan);
  // The rail starts `runIn` metres before the foot of the loop, along the ground and in line with the way in: the
  // trolley is taken hold of out there, anywhere across a wide mouth, and brought into line before it starts to climb.
  const run = runIn, flat = new T.Vector3(), ahead = new T.Vector3();
  const ground = (s1, out) => { out.copy(local(base.F, s1 * tan, 0, -s1)); if (s1 < -0.5) out.y = W.groundY(out.x, out.z); out.y += 0.015; return out; };
  const rail = {
    cam: local(base.F, shift / 2 + camSide * camDist, curve[n / 2][1] * 0.42, -u * 0.5 + 1.5), // where it is watched from
    run, len: run + len, curv: sg => sg < run ? 0 : k0 + (k1 - k0) * Math.sin(Math.PI * clamp((sg - run) / len, 0, 1)) ** 2,
    at(sg, out) {
      const s1 = sg - run;
      if (s1 < 0) { ground(s1, flat); out.p.copy(flat); out.t.copy(ground(s1 + 0.6, ahead).sub(flat).normalize()); out.n.set(0, 1, 0).addScaledVector(out.t, -out.t.y).normalize(); return out; }
      const f = clamp(s1 / st, 0, n - 1e-6), i = Math.floor(f), a = curve[i], b = curve[i + 1], q = f - i, du = (b[0] - a[0]) / st, dv = (b[1] - a[1]) / st;
      out.p.copy(local(base.F, s1 * tan, lerp(a[1], b[1], q) + 0.015, -lerp(a[0], b[0], q)));
      out.t.copy(dirOf(tan * inv, dv * inv, -du * inv)); out.n.copy(dirOf(0, du, dv)); return out;
    },
  };
  const e = rail.at(0, { p: new T.Vector3(), t: new T.Vector3(), n: new T.Vector3() });
  // gate: the mouth of the run-in. `half` wide out there, narrowing to the width of the track at the foot.
  return { x: base.x, z: base.z, height: curve[n / 2][1], exit: local(base.F, shift, 0, -u), len, rail, gate: { x: e.p.x, y: e.p.y, z: e.p.z, dx: e.t.x, dz: e.t.z, yaw: Math.atan2(-e.t.x, -e.t.z), half: reach, foot: width / 2 - 0.35, run } };
}
// Let a loop take hold of the trolley if it comes into the mouth of the run-in going the right way. Call every update.
// Returns true on the update it lets go again at the far end. From where it is caught the trolley is eased onto the
// middle of the track (position and attitude both), so nothing jumps.
const _o = { p: new T.Vector3(), t: new T.Vector3(), n: new T.Vector3() };
export function rideLoop(loop, tr, { vmin = 8, top = 5 } = {}) {
  if (loop.finished) { loop.finished = false; return true; }
  if (tr.rail || tr.nWheels < 3) return false;
  const p = tr.pos(), v = tr.vel(), g = loop.gate, ax = p.x - g.x, az = p.z - g.z, along = ax * g.dx + az * g.dz, side = -ax * g.dz + az * g.dx, sp = v.x * g.dx + v.z * g.dz;
  if (along < -0.2 || along > g.run + 1.6 || Math.abs(side) > lerp(g.half, g.foot, clamp(along / (g.run || 1), 0, 1)) || sp < vmin || sp < 0.9 * Math.hypot(v.x, v.z)) return false;
  const sigma = Math.max(0, along), o = loop.rail.at(sigma, _o), h = 0.5 * tr.s + 0.012, lift = (p.x - o.p.x) * o.n.x + (p.y - o.p.y) * o.n.y + (p.z - o.p.z) * o.n.z - h;
  if (Math.abs(lift) > 1.2) return false; // in the air over it, or under it
  const q = tr.body.rotation();
  // enough speed left at the top to look as though it should stay up there
  tr.rail = { ...loop.rail, sigma, v: sp, vmin: top, off: side, offY: lift, q0: new T.Quaternion(q.x, q.y, q.z, q.w), ease: [sigma, Math.max(sigma + 5, g.run + 1)], yaw: g.yaw, done: () => { loop.finished = true; } };
  return false;
}

