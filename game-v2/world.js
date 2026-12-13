import { C } from './core.js?v=dave17';
import { TAU, clamp, lerp, sstep, rng, Batch, GEO, M, FM, frame, bx, vnoise } from './util.js?v=dave17';
import { TX, ctex } from './textures.js?v=dave17';
import { mats, sb, chunkOf, buildSky, staticBox, staticMeshCol, finishCol } from './terrain.js?v=dave17';
export { mats, sb, chunkOf, staticBox, staticCyl, staticHull, staticMeshCol } from './terrain.js?v=dave17';
const T = C.T;

// ============ the road: centreline, elevation and cross-section ============
export const RA_S = 420;            // roundabout centre (arc length)
export const RA_ENTRY = 15.5;
export const ZEBRA_S = 180;
const HUMP_HALF_LENGTH = 0.9;
export const S_END = 782;           // where the hill road meets the bottom junction
const KERB = 0.13, PAVE = 2.2, CROWN = 0.07;
const kerbHeight = s => lerp(0.018, KERB, sstep(1.6, 3.2, Math.abs(s - ZEBRA_S)));
const makeWorld = () => ({
  KERB, PAVE,
  bumps: [72, 136, 226, 516, 652],
  potholes: [], nearTargets: [], pickups: [],
  houses: { L: [[8, 372], [486, 738]], R: [[8, 296], [490, 738]] },
});
export let W;
export function releaseWorld() { W = null; }

// monotone cubic interpolation (keeps the hill profile from overshooting)
function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
const ELEV = pchip([-200, 0, 25, 110, 190, 300, 370, 395, 445, 470, 560, 700, 742, 772, 1000], [60, 60, 59.7, 54, 47.4, 39, 35, 34.3, 33.4, 32.3, 22.2, 6.2, 1.2, 0, 0]);
const TURNS = [[0, 110, 0], [110, 190, -0.35], [190, 480, 0], [480, 570, 0.35], [570, 2000, 0]];
const S0 = -160, S1 = 1000, DS = 0.5, NS = Math.round((S1 - S0) / DS) + 1;
const CX = new Float64Array(NS), CZ = new Float64Array(NS), CTH = new Float64Array(NS);
(function () {
  // integrate heading from s=0 both ways
  const i0 = Math.round(-S0 / DS);
  const rate = s => { for (const [a, b, t] of TURNS) if (s >= a && s < b) return t / (b - a); return 0; };
  CX[i0] = 0; CZ[i0] = 0; CTH[i0] = 0;
  for (let i = i0 + 1; i < NS; i++) { const s = S0 + (i - 0.5) * DS, th = CTH[i - 1] + rate(s) * DS; CTH[i] = th; const tm = (CTH[i - 1] + th) / 2; CX[i] = CX[i - 1] + Math.sin(tm) * DS; CZ[i] = CZ[i - 1] - Math.cos(tm) * DS; }
  for (let i = i0 - 1; i >= 0; i--) { CTH[i] = 0; CX[i] = CX[i + 1]; CZ[i] = CZ[i + 1] + DS; }
})();
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
export function roadW(s) {
  let w = 3.6; const u = (s - RA_S) / 17;
  if (Math.abs(u) < 1) w = smax(w, 13.4 * Math.sqrt(1 - u * u), 2.5);
  if (s > 758) w += sstep(758, 784, s) * 6;
  return w;
}
const RS = { x: 0, z: 0, th: 0, y: 0, w: 0, rx: 0, rz: 0, fx: 0, fz: 0 };
export function roadAt(s, o = RS) {
  const f = clamp((s - S0) / DS, 0, NS - 1.001), i = Math.floor(f), t = f - i;
  o.x = CX[i] + (CX[i + 1] - CX[i]) * t; o.z = CZ[i] + (CZ[i + 1] - CZ[i]) * t; o.th = CTH[i] + (CTH[i + 1] - CTH[i]) * t;
  o.y = ELEV(s); o.w = roadW(s); o.fx = Math.sin(o.th); o.fz = -Math.cos(o.th); o.rx = Math.cos(o.th); o.rz = Math.sin(o.th);
  return o;
}
export function hasHouse(s, side) { for (const [a, b] of W.houses[side < 0 ? 'L' : 'R']) if (s >= a && s <= b) return true; return false; }
const gardenH = (s, side) => (hasHouse(s, side) ? 0.30 : 0.16);
export function humpAt(s, ad, w) {
  if (ad > w - 0.35) return 0;
  const edge = sstep(w - 0.35, w - 0.75, ad);
  for (const b of W.bumps) { const u = (s - b) / HUMP_HALF_LENGTH; if (Math.abs(u) < 1) { const c = Math.cos(u * Math.PI / 2); return 0.085 * c * c * edge; } }
  return 0;
}
const PR = { x: 0, z: 0, th: 0, y: 0, w: 0, rx: 0, rz: 0, fx: 0, fz: 0 };
// surface height relative to nothing (absolute) across the corridor at (s, d)
export function prof(s, d) {
  const R = roadAt(s, PR), w = R.w, ad = Math.abs(d);
  if (ad <= w) return R.y + CROWN * sstep(0, 10, s) * (1 - (ad / w) * (ad / w)) * (3.6 / w) + humpAt(s, ad, w);
  if (ad <= w + PAVE) return R.y + kerbHeight(s) + 0.03 * (ad - w) / PAVE;
  return R.y + gardenH(s, Math.sign(d));
}
// world position on the corridor
export function P(s, d, h = 0) { const R = roadAt(s, PR); return { x: R.x + R.rx * d, y: prof(s, d) + h, z: R.z + R.rz * d, th: R.th }; }
// yaw for an object whose local +z should point along (dx, dz)
export const yawTo = (dx, dz) => Math.atan2(dx, dz);

// nearest centreline point for any (x,z): grid hash of samples
const GH = new Map(), GCELL = 12;
const cellKey = (x, z) => x * 65536 + z;
for (let i = 0; i < NS; i += 2) { const k = cellKey(Math.floor(CX[i] / GCELL), Math.floor(CZ[i] / GCELL)); if (!GH.has(k)) GH.set(k, []); GH.get(k).push(i); }
const LOC = { s: 0, d: 0, dist: 1e9 };
export function locate(x, z, o = LOC) {
  const cx = Math.floor(x / GCELL), cz = Math.floor(z / GCELL); let best = -1, bd = 1e18;
  for (let r = 0; r < 12 && best < 0; r++) {
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const L = GH.get(cellKey(cx + a, cz + b)); if (!L) continue;
      for (const i of L) { const dx = x - CX[i], dz = z - CZ[i], dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } }
    }
    if (best >= 0 && r < 11) { // one more ring to be safe
      for (let a = -r - 1; a <= r + 1; a++) for (let b = -r - 1; b <= r + 1; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r + 1) continue; const L = GH.get(cellKey(cx + a, cz + b)); if (!L) continue; for (const i of L) { const dx = x - CX[i], dz = z - CZ[i], dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } } }
    }
  }
  if (best < 0) { o.s = 0; o.d = 0; o.dist = 1e9; return o; }
  let i = best; // refine against neighbours
  for (let k = 0; k < 4; k++) { const a = Math.max(0, i - 1), b = Math.min(NS - 1, i + 1); const da = (x - CX[a]) ** 2 + (z - CZ[a]) ** 2, db = (x - CX[b]) ** 2 + (z - CZ[b]) ** 2, di = (x - CX[i]) ** 2 + (z - CZ[i]) ** 2; if (da < di) i = a; else if (db < di) i = b; else break; }
  const th = CTH[i], fx = Math.sin(th), fz = -Math.cos(th), dx = x - CX[i], dz = z - CZ[i];
  const along = dx * fx + dz * fz; o.s = S0 + i * DS + along; o.d = dx * Math.cos(th) + dz * Math.sin(th); o.dist = Math.abs(o.d);
  return o;
}

// ============ corridor mesh + collider ============
function sampleList() {
  // The first road row meets the car park at its edge without an overlapping surface.
  const L = new Set([-TOP.z0]);
  for (let s = 1; s <= S_END + 0.01; s += 2) L.add(+s.toFixed(3));
  for (const b of W.bumps) for (let u = -1.2; u <= 1.21; u += 0.15) L.add(+(b + u).toFixed(3));
  for (let i = -8; i <= 8; i++) L.add(ZEBRA_S + i * 0.4);
  for (let s = 395; s <= 446; s += 1) L.add(s);
  for (let s = 752; s <= S_END; s += 1) L.add(s);
  return [...L].sort((a, b) => a - b);
}
function triOK(P, a, b, c) {
  const ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2], bx2 = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2];
  const cx = ay * bz - az * by, cy2 = az * bx2 - ax * bz, cz = ax * by - ay * bx2; return cx * cx + cy2 * cy2 + cz * cz > 1e-8;
}
function buildCorridor(scene) {
  const MM = mats(), ss = sampleList(), n = ss.length;
  const phys = { p: [], i: [] }, renderBatches = new Map();
  // lanes: list of d (with explicit y overrides) across the road, left to right
  const lanes = [
    { mat: 'grass', pts: (w, s) => [[-w - 16, null], [-w - PAVE, gardenH(s, -1)]], uv: (d, s, w) => [d / 5, s / 5] }, // (level with the top of the kerb up to it, as the houses, walls and paths are)
    { mat: 'kerb', pts: (w, s) => [[-w - PAVE, gardenH(s, -1)], [-w - PAVE, kerbHeight(s) + 0.03]], uv: (d, s, w, j) => [s / 1, j * 0.2] },
    { mat: 'pave', pts: (w, s) => [[-w - PAVE, null], [-w - 0.15, null]], uv: (d, s, w) => [(Math.abs(d) - w) / 1.8, s / 1.8] },
    { mat: 'kerb', pts: (w, s) => [[-w - 0.15, kerbHeight(s)], [-w, kerbHeight(s)]], uv: (d, s, w, j) => [s / 1, j * 0.25] },
    { mat: 'kerb', pts: (w, s) => [[-w, kerbHeight(s)], [-w, 0]], uv: (d, s, w, j) => [s / 1, 0.25 + j * 0.2] },
    { mat: 'road', pts: (w, s) => { const a = []; for (let j = 0; j <= 10; j++) a.push([-w + 2 * w * j / 10, null]); return a; }, uv: (d, s, w) => [d / 4, s / 4] },
    { mat: 'kerb', pts: (w, s) => [[w, 0], [w, kerbHeight(s)]], uv: (d, s, w, j) => [s / 1, 0.25 + j * 0.2] },
    { mat: 'kerb', pts: (w, s) => [[w, kerbHeight(s)], [w + 0.15, kerbHeight(s)]], uv: (d, s, w, j) => [s / 1, j * 0.25] },
    { mat: 'pave', pts: (w, s) => [[w + 0.15, null], [w + PAVE, null]], uv: (d, s, w) => [(Math.abs(d) - w) / 1.8, s / 1.8] },
    { mat: 'kerb', pts: (w, s) => [[w + PAVE, kerbHeight(s) + 0.03], [w + PAVE, gardenH(s, 1)]], uv: (d, s, w, j) => [s / 1, j * 0.2] },
    { mat: 'grass', pts: (w, s) => [[w + PAVE, gardenH(s, 1)], [w + 16, null]], uv: (d, s, w) => [d / 5, s / 5] },
  ];
  // chunked render meshes
  const CH = 110;
  for (const lane of lanes) {
    let B = null, chunk = null, prevRow = null;
    for (let k = 0; k < n; k++) {
      const s = ss[k], R = roadAt(s), pts = lane.pts(R.w, s), row = [];
      for (let j = 0; j < pts.length; j++) {
        const d = pts[j][0], y = pts[j][1] == null ? prof(s, d) : R.y + pts[j][1];
        const x = R.x + R.rx * d, z = R.z + R.rz * d; row.push([x, y, z, lane.uv(d, s, R.w, j)]);
      }
      const ck = Math.floor((s + 10) / CH);
      if (ck !== chunk) { if (B) { addLaneMesh(B, lane.mat, chunk); } B = { p: [], u: [], i: [], n: 0 }; chunk = ck; if (prevRow) pushRow(B, prevRow); }
      pushRow(B, row);
      // physics
      const base = phys.p.length / 3; for (const r of row) phys.p.push(r[0], r[1], r[2]);
      if (prevRow) { const pb = base - row.length; for (let j = 0; j < row.length - 1; j++) { const a = pb + j, b = base + j, c = pb + j + 1, d = base + j + 1; if (triOK(phys.p, a, c, b)) phys.i.push(a, c, b); if (triOK(phys.p, b, c, d)) phys.i.push(b, c, d); } }
      prevRow = row;
    }
    if (B) addLaneMesh(B, lane.mat, chunk);
  }
  for (const { batch, material } of renderBatches.values()) {
    const mesh = batch.mesh(material, [false, true]);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
  function pushRow(B, row) {
    const base = B.n; for (const r of row) { B.p.push(r[0], r[1], r[2]); B.u.push(r[3][0], r[3][1]); } B.n += row.length;
    if (base > 0) { const pb = base - row.length; for (let j = 0; j < row.length - 1; j++) { const a = pb + j, b = base + j, c = pb + j + 1, d = base + j + 1; B.i.push(a, c, b, b, c, d); } }
  }
  function addLaneMesh(B, mat, chunk) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(B.u, 2));
    g.setIndex(B.i); g.computeVertexNormals();
    const key = chunk + '|' + mat;
    if (!renderBatches.has(key)) renderBatches.set(key, { batch: new Batch(), material: MM[mat] });
    renderBatches.get(key).batch.add(g, null);
  }
  // end caps so the raised pavements don't show open edges
  for (const s of [ss[0], ss[n - 1]]) {
    const R = roadAt(s), B = sb('caps', 'kerb'), dl = [-R.w - 16, -R.w - PAVE, -R.w, R.w, R.w + PAVE, R.w + 16];
    for (let j = 0; j < dl.length - 1; j++) {
      const a = dl[j], b = dl[j + 1], ya = prof(s, a + 0.01 * Math.sign(b - a)), yb = prof(s, b - 0.01 * Math.sign(b - a));
      const p = d => [R.x + R.rx * d, R.z + R.rz * d];
      const [ax, az] = p(a), [bx2, bz] = p(b), lo = R.y - 1;
      if (s === ss[0]) B.quad([ax, lo, az], [bx2, lo, bz], [bx2, yb, bz], [ax, ya, az], 0xbdb9ae); else B.quad([bx2, lo, bz], [ax, lo, az], [ax, ya, az], [bx2, yb, bz], 0xbdb9ae);
    }
  }
  for (const side of [-1, 1]) for (let s = 0; s < S_END; s += 6) {
    const edge = a => P(a, side * (roadW(a) + 15.6));
    const a = edge(s), b = edge(Math.min(s + 6, S_END));
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2;
    const length = Math.hypot(b.x - a.x, b.z - a.z), yaw = yawTo(a.x - b.x, a.z - b.z);
    const pitch = Math.atan2(b.y - a.y, length), F = frame(x, y, z, yaw, pitch), wood = sb(chunkOf(s), 'lam');
    bx(wood, F, 0.16, 2.1, length + 0.035, 0, 1, 0, 0x9a8b73);
    bx(wood, F, 0.24, 2.18, 0.18, 0, 1.02, length / 2, 0x796b58);
    const centre = new T.Vector3(0, 1, 0).applyMatrix4(F);
    staticBox(centre.x, centre.y, centre.z, 0.08, 1.05, (length + 0.035) / 2, yaw, { kind: 'wall', name: 'FENCE' }, pitch);
  }
  const R = C.RAPIER;
  const desc = R.ColliderDesc.trimesh(new Float32Array(phys.p), new Uint32Array(phys.i));
  finishCol(desc, { kind: 'ground' }, { friction: 0.8, rest: 0.05 });
}

// ============ road markings ============
function markStrip(s0, s1, d0, width0, color, { end = d0, width = width0, step = 1, lift = 0.019 } = {}) {
  const steps = Math.ceil((s1 - s0) / step - 1e-8);
  const point = (s, d) => { const p = P(s, d, lift); return [p.x, p.y, p.z]; };
  for (let k = 0; k < steps; k++) {
    const a = k / steps, b = (k + 1) / steps;
    const sa = lerp(s0, s1, a), sz = lerp(s0, s1, b);
    const da = lerp(d0, end, a), dz = lerp(d0, end, b);
    const wa = lerp(width0, width, a) / 2, wz = lerp(width0, width, b) / 2;
    sb(chunkOf(sa), 'mark').quad(point(sa, da - wa), point(sa, da + wa), point(sz, dz + wz), point(sz, dz - wz), color);
  }
}
function buildMarkings(scene) {
  const WHITE = 0xf2f2ee, YEL = 0xe7b727;
  const zigLength = 1.979, zigGap = 0.15, giveWay = 2.8;
  const terminal = giveWay + 0.1 + 8 * zigLength + 9 * zigGap + 0.1;
  const crossingFrom = ZEBRA_S - terminal - 0.25, crossingTo = ZEBRA_S + terminal + 0.25, entry = RA_ENTRY;
  // Centre-line module is 2 m of paint, 4 m clear. Reverse that near hazards.
  const centre = (from, to, warning = false) => {
    for (let s = from; s < to; s += 6) {
      const end = Math.min(to, s + (warning ? 4 : 2));
      const overHump = W.bumps.some(b => s < b + HUMP_HALF_LENGTH && end > b - HUMP_HALF_LENGTH);
      markStrip(s, end, 0, 0.1, WHITE, { step: overHump ? 0.15 : 1 });
    }
  };
  for (const [from, to] of [[6, crossingFrom], [crossingTo, RA_S - entry], [RA_S + entry, 772]]) {
    const hazards = W.bumps.filter(s => s > from && s < to).map(s => [s - 14, s + 14]);
    if (from === crossingTo) hazards.push([RA_S - 46, to]);
    if (from > RA_S) hazards.unshift([from, RA_S + 46]);
    let s = from;
    for (const [a, b] of hazards) {
      centre(s, a);
      centre(a, b, true);
      s = b;
    }
    centre(s, to);
  }
  // Double yellows track the kerb and stop clear of the crossing controls.
  for (const [a, b] of [[2, 40], [148, crossingFrom - 1], [crossingTo + 1, 206], [380, 402], [438, 460], [736, 772]]) {
    for (const side of [-1, 1]) for (const off of [0.15, 0.35]) {
      for (let s = a; s < b; s++) {
        const end = Math.min(b, s + 1);
        markStrip(s, end, side * (roadW(s) - off), 0.1, YEL, { end: side * (roadW(end) - off) });
      }
    }
  }
  // Two Diagram 1062 triangles on the approaching half of each lane.
  for (const s of W.bumps) {
    for (const d of [-2.53, -1.02]) markStrip(s - HUMP_HALF_LENGTH, s, d, 0.75, WHITE, { width: 0.005, step: 0.15 });
    for (const d of [1.02, 2.53]) markStrip(s, s + HUMP_HALF_LENGTH, d, 0.005, WHITE, { width: 0.75, step: 0.15 });
  }
  // Zebra stripes, dotted give-way lines and eight zigzags in each row.
  const half = roadW(ZEBRA_S);
  for (let d = -3; d <= 3; d += 1.2) markStrip(ZEBRA_S - 1.6, ZEBRA_S + 1.6, d, 0.6, WHITE);
  for (const side of [-1, 1]) {
    const line = ZEBRA_S + side * giveWay, edge = ZEBRA_S + side * terminal;
    for (let d = -3; d <= 3; d++) markStrip(line - 0.1, line + 0.1, d, 0.5, WHITE);
    for (const d of [-half + 0.36, 0, half - 0.36]) {
      markStrip(edge - 0.1, edge + 0.1, d, 0.6, WHITE);
      for (let i = 0; i < 8; i++) {
        const from = giveWay + 0.1 + zigGap + i * (zigLength + zigGap);
        const a = ZEBRA_S + side * from, b = a + side * zigLength;
        const offset = (d > 0 ? 1 : -1) * (i % 2 ? -0.25 : 0.25) * side;
        markStrip(Math.min(a, b), Math.max(a, b), d + offset, 0.1, WHITE, { end: d - offset });
      }
    }
  }
  const blister = ctex(32, 32, g => {
    g.fillStyle = '#a75648'; g.fillRect(0, 0, 32, 32);
    for (const x of [4, 12, 20, 28]) for (const y of [4, 12, 20, 28]) {
      g.fillStyle = '#864238'; g.fillRect(x - 2, y - 1, 5, 4);
      g.fillStyle = '#b66555'; g.fillRect(x - 2, y - 2, 4, 4);
    }
  });
  blister.repeat.set(3, 10);
  const tactile = new T.MeshLambertMaterial({ map: blister, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const side of [-1, 1]) roadDecal(scene, tactile, ZEBRA_S, side * (half + 0.64), 0.96, 3.2);
  // Single broken give-way line at each roundabout entry, on the left of travel.
  for (const side of [-1, 1]) {
    const s = RA_S + side * entry, w = roadW(s);
    for (let d = 0.2; d < w - 0.3; d += 1.2) {
      const dash = Math.min(0.6, w - 0.17 - d);
      markStrip(s - 0.15, s + 0.15, side * (d + dash / 2), dash, WHITE);
    }
  }
  // Speed camera calibration marks give the player a visible cue on the approach.
  for (let s = 558; s <= 568; s++) markStrip(s - 0.04, s + 0.04, -1.8, 1.4, WHITE);
  // SLOW painted on the road (one textured decal each)
  const slowTex = ctex(256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f2f2ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 110px "Barlow Condensed",Arial Narrow,Arial'; g.fillText('SLOW', w / 2, h / 2 + 6); }, { clamp: true });
  const slowMat = new T.MeshLambertMaterial({ map: slowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const [s, d] of [[152, -1.8], [384, -1.8], [600, -1.8]]) {
    roadDecal(scene, slowMat, s, d, 2.6, 3.6);
  }
}

// Follow the road's grade and crown so transparent markings stay above its mesh.
function roadDecal(scene, material, s, d, width, length) {
  const geo = new T.PlaneGeometry(width, length, 4, Math.ceil(length / 0.35));
  const vertices = geo.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const point = P(s + vertices.getY(i), d + vertices.getX(i), 0.027);
    vertices.setXYZ(i, point.x, point.y, point.z);
  }
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, material);
  mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  scene.add(mesh);
}

// ============ potholes (virtual dips with a decal) ============
function buildPotholes(scene) {
  const list = [[96, 1.2], [161, -2.0], [248, 0.6], [279, -1.4], [506, 2.2], [546, -0.8], [612, 1.5], [681, -2.4], [706, 0.3], [62, -1.2], [455, 4.5]];
  const tex = ctex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); const r = rng(5); g.fillStyle = '#26272a'; g.beginPath(); for (let a = 0; a < 6.3; a += 0.4) { const rr = 22 + r() * 9; g.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); } g.fill(); g.fillStyle = '#3a3b3f'; g.beginPath(); g.arc(30, 30, 12, 0, 7); g.fill(); g.fillStyle = 'rgba(90,110,120,.6)'; g.beginPath(); g.ellipse(34, 36, 9, 5, 0.4, 0, 7); g.fill(); }, { clamp: true });
  const mat = new T.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const [s, d] of list) {
    const R = roadAt(s), x = R.x + R.rx * d, z = R.z + R.rz * d, rad = 0.45 + (s % 3) * 0.08;
    W.potholes.push({ x, z, r: rad, depth: 0.06 + (s % 2) * 0.03 });
    roadDecal(scene, mat, s, d, rad * 2.4, rad * 2.4);
  }
}

// ============ the bottom plaza (heightfield) ============
export const BOT = { lf0: 2, lf1: 136, lx0: -48, lx1: 48 };
let BE = null;
export function botToWorld(lx, lf, out = {}) { if (!BE) BE = roadAt(780, {}); out.x = BE.x + lx; out.z = BE.z - lf; return out; }
export function worldToBot(x, z, out = {}) { if (!BE) BE = roadAt(780, {}); out.lx = x - BE.x; out.lf = BE.z - z; return out; }
// The river: across the whole plaza, between Station Road and the car park, 1.5 m deep in the middle with sloping
// banks. A ford to the right of the bridge, where it is only ankle deep.
export const RIVER = { lf: 38, half: 4.5, bank: 2, depth: 1.5, water: -0.35, fordX: 19, fordHalf: 2.5, fordBank: 2, fordDepth: 0.45 };
export const POND = { lx: 0, lf: RIVER.lf, rx: 48, rz: RIVER.half + RIVER.bank, water: RIVER.water, band: true }; // (the water, for the ducks and for falling in)
export const riverK = lf => 1 - sstep(RIVER.half, RIVER.half + RIVER.bank, Math.abs(lf - RIVER.lf)); // 1 in the river, 0 on the banks
export const fordK = lx => 1 - sstep(RIVER.fordHalf, RIVER.fordHalf + RIVER.fordBank, Math.abs(lx - RIVER.fordX)); // 1 in the ford
export function botH(lx, lf) {
  let h = 0;
  const k = riverK(lf); if (k > 0) h -= k * (RIVER.depth - (RIVER.depth - RIVER.fordDepth) * fordK(lx));
  // gentle banks at the edges
  const edge = Math.min(lx - BOT.lx0, BOT.lx1 - lx, BOT.lf1 - lf);
  h += 2.5 * (1 - sstep(0, 6, edge)) * sstep(17.5, 24, lf);
  return h;
}
function buildBottom(scene) {
  const MM = mats();
  // Use the same triangles for the visible grass, pond bed and physics.
  const step = 2, gx = Math.round((BOT.lx1 - BOT.lx0) / step), gf = Math.round((BOT.lf1 - BOT.lf0) / step);
  const pos = [], uv = [], colr = [], idx = [];
  for (let i = 0; i <= gf; i++) for (let j = 0; j <= gx; j++) {
    const lx = BOT.lx0 + j * step, lf = BOT.lf0 + i * step, w = botToWorld(lx, lf), h = botH(lx, lf); pos.push(w.x, h, w.z); uv.push(lx / 5, lf / 5);
    // (the river bed is mud, the ford's a concrete slab, and the banks go muddy at the water's edge)
    const k = riverK(lf);
    let c = [1, 1, 1]; if (k > 0.6) c = fordK(lx) > 0.5 ? [0.72, 0.72, 0.7] : [0.55, 0.5, 0.36]; else if (k > 0.2) c = [0.75, 0.68, 0.5];
    colr.push(...c);
  }
  // (forward along the grid is south in the world, which turns it over: these triangles are wound so that they face
  // up, or they are not drawn at all and all there is round the pond is the colour of the sky below the horizon)
  const up = [];
  for (let i = 0; i < gf; i++) for (let j = 0; j < gx; j++) { const a = i * (gx + 1) + j, b = a + 1, c = a + gx + 1, d = c + 1; idx.push(a, c, b, b, c, d); up.push(a, b, c, b, d, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(colr, 3)); g.setIndex(up); g.computeVertexNormals();
  const ground = new T.Mesh(g, MM.grass); ground.receiveShadow = true; scene.add(ground);
  { const pg = new T.BufferGeometry(); pg.setAttribute('position', g.attributes.position); pg.setIndex(idx); staticMeshCol(pg, { kind: 'ground', name: 'BOTTOM PLAZA' }, { friction: 0.8, rest: 0.05 }); }
  // flat overlays
  const flat = (mat, lx0, lx1, lf0, lf1, uvs, lift = 0.02) => {
    const B = sb('bot', mat); const a = botToWorld(lx0, lf0), b = botToWorld(lx1, lf0), c = botToWorld(lx1, lf1), d = botToWorld(lx0, lf1);
    B.quad([a.x, lift, a.z], [b.x, lift, b.z], [c.x, lift, c.z], [d.x, lift, d.z], 0xffffff, [lx0 / uvs, lf0 / uvs, lx1 / uvs, lf1 / uvs]);
  };
  flat('road', BOT.lx0, BOT.lx1, 5, 15, 4, 0.03);
  flat('pave', BOT.lx0, BOT.lx1, 2, 5, 1.8, 0.05); flat('pave', BOT.lx0, BOT.lx1, 15, 17.5, 1.8, 0.05);
  flat('tarmac', -36, 36, 54, 104, 4, 0.03); flat('pave', -36, 36, 104, 108, 1.8, 0.05);
  // markings
  const MB = sb('bot', 'mark'), WHITE = 0xf2f2ee, YEL = 0xf2c81f;
  const mq = (lx0, lx1, lf0, lf1, c, lift = 0.05) => { const a = botToWorld(lx0, lf0), b = botToWorld(lx1, lf0), cc = botToWorld(lx1, lf1), d = botToWorld(lx0, lf1); MB.quad([a.x, lift, a.z], [b.x, lift, b.z], [cc.x, lift, cc.z], [d.x, lift, d.z], c); };
  for (let x = BOT.lx0 + 8; x < BOT.lx1 - 8; x += 6) mq(x, x + 2.5, 9.95, 10.05, WHITE);
  mq(-34, -20, 14.58, 14.7, YEL);
  mq(-34, -33.88, 11.12, 14.7, YEL); mq(-20.12, -20, 11.12, 14.7, YEL);
  for (let x = -34; x < -20; x += 2) mq(x, x + 1, 11.12, 11.24, YEL);
  for (let f = 58; f < 100; f += 13) for (let b = 0; b <= 26; b++) {
    const x = -34 + b * 2.6;
    if (Math.abs(x) >= 4) mq(x - 0.05, x + 0.05, f, f + 5.5, WHITE);
  }
  // the river's water: one long strip, flowing from left to right (its texture is slid along in the frame loop)
  const span = BOT.lx1 - BOT.lx0, wide = 2 * (RIVER.half + RIVER.bank) - 0.8;
  const wg = new T.PlaneGeometry(span, wide); wg.rotateX(-Math.PI / 2);
  const wtex = TX.water; wtex.repeat.set(span / 4, wide / 4);
  const water = new T.Mesh(wg, new T.MeshLambertMaterial({ map: wtex, transparent: true, opacity: 0.86, color: 0xbfe0dc }));
  const pc = botToWorld(POND.lx, POND.lf); water.position.set(pc.x, POND.water, pc.z); scene.add(water);
  W.water = water; W.pondCentre = { x: pc.x, z: pc.z };
}

// ============ top car park ============
export const TOP = { x0: -44, x1: 44, z0: 0, z1: 86, y: 60 };
function buildTop(scene) {
  const y = TOP.y;
  staticBox(0, y - 1, (TOP.z0 + TOP.z1) / 2, (TOP.x1 - TOP.x0) / 2, 1, (TOP.z1 - TOP.z0) / 2, 0, { kind: 'ground' }, 0, 0, { friction: 0.8, rest: 0.05 });
  const B = sb('top', 'tarmac'); B.quad([TOP.x0, y, TOP.z1], [TOP.x1, y, TOP.z1], [TOP.x1, y, TOP.z0], [TOP.x0, y, TOP.z0], 0xffffff, [TOP.x0 / 4, TOP.z1 / 4, TOP.x1 / 4, TOP.z0 / 4]);
  const MB = sb('top', 'mark');
  const mq = (x0, x1, z0, z1, c) => MB.quad([x0, y + 0.01, z1], [x1, y + 0.01, z1], [x1, y + 0.01, z0], [x0, y + 0.01, z0], c);
  for (const zr of [14, 30]) for (let x = -40; x <= 40; x += 2.7) { if (Math.abs(x) < 6) continue; mq(x - 0.05, x + 0.05, zr, zr + 5, 0xf2f2ee); }
  mq(-6, 6, 2.0, 2.25, 0xf2c81f); // the trolley boundary line
  for (let x = -5.6; x < 5.6; x += 0.7) mq(x, x + 0.35, 2.3, 3.3, 0xf2c81f);
  // skirts down the sides of the car park so it reads as a terrace on the hilltop
  const K = sb('top', 'brickB');
  const edge = (ax, az, bx2, bz) => K.quad([ax, y - 8, az], [bx2, y - 8, bz], [bx2, y, bz], [ax, y, az], 0xffffff, [0, 0, Math.hypot(bx2 - ax, bz - az) / 1.2, 8 / 1.2]);
  edge(TOP.x1, TOP.z0, TOP.x1, TOP.z1); edge(TOP.x0, TOP.z1, TOP.x0, TOP.z0); edge(TOP.x0, TOP.z0, -5.9, TOP.z0); edge(5.9, TOP.z0, TOP.x1, TOP.z0);
}

// ============ distant town and countryside (visual only) ============
function buildBackdrop(scene) {
  const n = vnoise(77), n2 = vnoise(91);
  const size = 2600, N = 90, pos = [], colr = [], idx = [];
  const fieldCols = [[0.47, 0.62, 0.3], [0.56, 0.66, 0.34], [0.72, 0.68, 0.4], [0.42, 0.55, 0.27], [0.62, 0.58, 0.36], [0.5, 0.6, 0.32]];
  const loc = { s: 0, d: 0, dist: 0 };
  const coarse = []; for (let s = -150; s <= 950; s += 8) { const R = roadAt(s, {}); coarse.push([s, R.x, R.z]); }
  const near = (x, z) => { let bs = 0, bd = 1e18; for (const c of coarse) { const dd = (x - c[1]) ** 2 + (z - c[2]) ** 2; if (dd < bd) { bd = dd; bs = c[0]; } } loc.s = bs; loc.dist = Math.sqrt(bd); return loc; };
  const heightAt = (x, z) => {
    near(x, z); const s = clamp(loc.s, -150, 950), base = ELEV(s) - 6;
    const far = sstep(150, 600, loc.dist + Math.max(0, -loc.s - 120) + Math.max(0, loc.s - 940));
    return base * (1 - far * 0.35) - 4 * sstep(60, 160, loc.dist) + far * (40 + 45 * n(x * 0.0022, z * 0.0022) + 12 * n2(x * 0.008, z * 0.008)) + 6 * n2(x * 0.004 + 3, z * 0.004);
  };
  const cx = 0, cz = -380;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = cx - size / 2 + size * j / N, z = cz - size / 2 + size * i / N, h = heightAt(x, z);
    pos.push(x, h, z);
    const fx = Math.floor(x / 140 + n(x * 0.01, z * 0.01) * 0.6), fz = Math.floor(z / 110 + n2(x * 0.01, z * 0.01) * 0.6);
    const c = fieldCols[Math.abs((fx * 7 + fz * 13) % fieldCols.length)]; const sh = 0.92 + 0.12 * n(x * 0.05, z * 0.05);
    colr.push(c[0] * sh, c[1] * sh, c[2] * sh);
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(colr, 3)); g.setIndex(idx); g.computeVertexNormals();
  const g2 = g.toNonIndexed(); g2.computeVertexNormals();
  const m = new T.Mesh(g2, new T.MeshLambertMaterial({ vertexColors: true })); m.userData.background = true; scene.add(m);
  W.backdropH = heightAt;
  const r = rng(31);
  // church with a spire, a gasholder and some wind turbines on the far hills
  const BB = sb('bg-landmarks', 'lam'), BR = sb('bg-landmarks', 'roof'), E = roadAt(760, {});
  const ch = frame(E.x - 190, heightAt(E.x - 190, E.z - 120), E.z - 120, 0.4);
  bx(BB, ch, 9, 9, 22, 0, 4.5, 0, 0x9a9488); BR.add(GEO.prism, FM(ch, 0, 9, 0, 0, 0, 0, 10, 4, 22.4), 0xffffff, [4, 2]);
  bx(BB, ch, 6, 18, 6, 0, 9, 12, 0x9a9488); BB.add(GEO.cone8, FM(ch, 0, 26, 12, 0, Math.PI / 8, 0, 4.2, 16, 4.2), 0x6a6e76);
  const gh = { x: E.x + 210, z: E.z - 40 }; const ghy = heightAt(gh.x, gh.z);
  BB.add(GEO.cyl16, FM(null, gh.x, ghy + 11, gh.z, 0, 0, 0, 22, 22, 22), 0x7a8a7e);
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; BB.add(GEO.box, FM(null, gh.x + Math.cos(a) * 23, ghy + 13, gh.z + Math.sin(a) * 23, 0, -a, 0, 0.6, 26, 0.6), 0x4a5a50); }
  W.turbines = [];
  for (let k = 0; k < 5; k++) {
    const x = -500 + k * 70 + r() * 30, z = -1150 - r() * 80, y0 = heightAt(x, z);
    bx(BB, null, 1.6, 60, 1.6, x, y0 + 30, z, 0xe8eaee);
    // (part of the far view like the towers they sit on, so never hidden for being far away: they were, and stopped turning)
    const hub = new T.Group(); hub.position.set(x, y0 + 60, z + 1.2); hub.userData.background = true; scene.add(hub);
    const bb = new Batch(); for (let b = 0; b < 3; b++) bb.add(GEO.box, M(0, 0, 0, 0, 0, b * TAU / 3, 1.2, 0.5, 0.3), 0xf2f2f2).add(GEO.box, FM(new T.Matrix4().makeRotationZ(b * TAU / 3), 0, 12, 0, 0, 0, 0, 1.4, 24, 0.3), 0xf2f2f2);
    hub.add(new T.Mesh(bb.geometry(), mats().lam)); hub.rotation.z = r() * 3; W.turbines.push(hub);
  }
  // a hot air balloon out over the hills to the right, drifting about slowly (moved along in the frame loop)
  {
    const g = new T.SphereGeometry(1, 16, 12).toNonIndexed(), pos = g.attributes.position, col = [], cols = [[0.86, 0.12, 0.14], [0.96, 0.93, 0.86], [0.1, 0.3, 0.62], [0.98, 0.78, 0.1]];
    for (let i = 0; i < pos.count; i += 3) { // (each gore its own colour, by where round the balloon the face sits)
      const x = pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2), z = pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2), c = cols[Math.floor((Math.atan2(z, x) / TAU + 1) * 16) % cols.length];
      for (let k = 0; k < 3; k++) col.push(...c);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const balloon = new T.Group(), env = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })); env.scale.set(9, 11, 9); env.position.y = 13; balloon.add(env);
    const bb = new Batch();
    bb.add(GEO.cone8, M(0, 2.8, 0, Math.PI, 0, 0, 4.6, 6, 4.6), 0xb8261e); // the skirt, narrowing to the burner
    bb.add(GEO.box, M(0, 0.2, 0, 0, 0, 0, 2.2, 1.6, 2.2), 0x8a6a3c); // the basket
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bb.add(GEO.box, M(x * 0.9, 1.8, z * 0.9, 0, 0, 0, 0.12, 2.4, 0.12), 0x3a3a3e); // ropes
    balloon.add(new T.Mesh(bb.geometry(), mats().lam));
    balloon.userData.background = true; balloon.position.set(150, 115, -330); scene.add(balloon); W.balloon = balloon;
  }
}

// ============ sky ============
// ============ queries used by gameplay ============
const bottomPosition = {};
export function groundY(x, z) {
  if (z > TOP.z0 && x > TOP.x0 && x < TOP.x1 && z < TOP.z1) return TOP.y;
  const b = worldToBot(x, z, bottomPosition);
  if (b.lf >= BOT.lf0 && b.lf < BOT.lf1 && b.lx > BOT.lx0 && b.lx < BOT.lx1) return botH(b.lx, b.lf) + (W.bermH ? W.bermH(b.lx, b.lf) : 0);
  const L = locate(x, z, {}); return prof(L.s, L.d);
}

export function buildWorldBase(scene) {
  W = makeWorld();
  mats();
  buildSky(scene, W);
  buildCorridor(scene);
  buildMarkings(scene);
  buildPotholes(scene);
  buildTop(scene);
  buildBottom(scene);
  buildBackdrop(scene);
  W.start = { x: 0, y: TOP.y, z: 24, yaw: 0 };
  Object.assign(W, { locate, groundY, P, roadAt, prof, botToWorld, worldToBot, botH });
  C.world = W;
  W.busRoute = { min: BOT.lx0, max: BOT.lx1, lane: 12.7, stop: -27 };
  W.carParkCamera = true;
  return W;
}
