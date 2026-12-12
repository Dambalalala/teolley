import { C } from './core.js?v=zoo2';
import { clamp, sstep, vnoise } from './util.js?v=zoo2';
import { TX } from './textures.js?v=zoo2';
import { mats, sb, buildSky, staticBox, staticCyl, staticMeshCol, finishCol } from './terrain.js?v=zoo2';
export { mats, sb, staticBox, staticCyl, staticMeshCol };
const T = C.T;

// Primsbury Park: the ground. Grumbleton is a road with things beside it. This is open country: how high the ground
// is at any spot is a plain sum (groundY), and the route is only a line drawn across it.
//   North is +z and west is +x, so going down the hill is -z and the zoo lies off to the left.
//   From the top: the hill, the park gate, the road, the canal in its cutting, the zoo's forecourt, and then the zoo,
//   on ground that falls gently away to the south-east.
export let W;
export function releasePark() { W = null; }

// monotone cubic interpolation (the profile of the hill never overshoots)
function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - t2 * 2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

// ============ the route ============
// Straight down the hill, through the gate and over the bridge; left round the forecourt and in at the zoo gate;
// a wiggle across the lawn; straight through the penguin pool; left again into the keepers' yard.
// (s is metres along it from the summit; a turn is [from, to, radians], right-handed turns positive)
const TURNS = [[446, 492, -1.2], [560, 620, 0.45], [620, 680, -0.45], [790, 850, -0.4]];
const S0 = -40, S1 = 960, DS = 0.5, NS = Math.round((S1 - S0) / DS) + 1;
const CX = new Float64Array(NS), CZ = new Float64Array(NS), CTH = new Float64Array(NS);
(function () {
  const i0 = Math.round(-S0 / DS), rate = s => { for (const [a, b, t] of TURNS) if (s >= a && s < b) return t / (b - a); return 0; };
  for (let i = i0 + 1; i < NS; i++) { const s = S0 + (i - 0.5) * DS, th = CTH[i - 1] + rate(s) * DS; CTH[i] = th; const tm = (CTH[i - 1] + th) / 2; CX[i] = CX[i - 1] + Math.sin(tm) * DS; CZ[i] = CZ[i - 1] - Math.cos(tm) * DS; }
  for (let i = i0 - 1; i >= 0; i--) CZ[i] = CZ[i + 1] + DS;
})();
// (how wide the made path is, either side of the line)
const pathW = s => s < 430 ? 2.5 : 3.5;
const RS = {};
export function roadAt(s, o = RS) {
  const f = clamp((s - S0) / DS, 0, NS - 1.001), i = Math.floor(f), t = f - i;
  o.x = CX[i] + (CX[i + 1] - CX[i]) * t; o.z = CZ[i] + (CZ[i + 1] - CZ[i]) * t; o.th = CTH[i] + (CTH[i + 1] - CTH[i]) * t;
  o.w = pathW(s); o.fx = Math.sin(o.th); o.fz = -Math.cos(o.th); o.rx = Math.cos(o.th); o.rz = Math.sin(o.th); o.y = groundY(o.x, o.z);
  return o;
}
const PR = {};
export function P(s, d, h = 0) { const R = roadAt(s, PR), x = R.x + R.rx * d, z = R.z + R.rz * d; return { x, y: groundY(x, z) + h, z, th: R.th }; }
export const prof = (s, d) => P(s, d).y;
// the nearest point of the route to anywhere (a grid of its samples)
const GH = new Map(), GCELL = 12, cellKey = (x, z) => x * 65536 + z;
for (let i = 0; i < NS; i += 2) { const k = cellKey(Math.floor(CX[i] / GCELL), Math.floor(CZ[i] / GCELL)); if (!GH.has(k)) GH.set(k, []); GH.get(k).push(i); }
const LOC = { s: 0, d: 0, dist: 1e9 };
export function locate(x, z, o = LOC) {
  const cx = Math.floor(x / GCELL), cz = Math.floor(z / GCELL); let best = -1, bd = 1e18, found = -1;
  for (let r = 0; r < 14 && (found < 0 || r <= found + 1); r++) {
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const L = GH.get(cellKey(cx + a, cz + b)); if (!L) continue;
      for (const i of L) { const dx = x - CX[i], dz = z - CZ[i], dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } }
    }
    if (best >= 0 && found < 0) found = r;
  }
  if (best < 0) { o.s = 0; o.d = x; o.dist = 1e9; return o; }
  let i = best;
  for (let k = 0; k < 4; k++) { const a = Math.max(0, i - 1), b = Math.min(NS - 1, i + 1); const da = (x - CX[a]) ** 2 + (z - CZ[a]) ** 2, db = (x - CX[b]) ** 2 + (z - CZ[b]) ** 2, di = (x - CX[i]) ** 2 + (z - CZ[i]) ** 2; if (da < di) i = a; else if (db < di) i = b; else break; }
  const th = CTH[i], dx = x - CX[i], dz = z - CZ[i];
  o.s = S0 + i * DS + dx * Math.sin(th) - dz * Math.cos(th); o.d = dx * Math.cos(th) + dz * Math.sin(th); o.dist = Math.abs(o.d);
  return o;
}

// ============ the lie of the land ============
// K: what lies where along the first leg, in metres south of the summit, and the heights that matter
export const K = { TOP: 56, STREET: 20, GATE: 392, ROAD0: 396, ROAD1: 410, CANAL0: 414, CANAL1: 427, WATER: 18.75, BED: 17.6 };
// The hill. Its height depends on how far a spot is from the summit against how far it is from the gate, so the
// contours are rings round the summit at the top and rings round the gate at the bottom: leave the summit any way
// you like and the slope fans you out and then gathers you in again at the gate.
const HL = K.GATE, ELEV = pchip([0, 10, 60, 130, 200, 280, 340, 378, 392], [K.TOP, 55.92, 52, 43.5, 35.5, 27.5, 22.8, 20.25, K.STREET]);
function hillBase(x, z) {
  const v = -z; if (v >= 390) return K.STREET;
  const r1 = Math.hypot(x, v), r2 = Math.hypot(x, HL - v), away = v < 0 ? r1 : Math.abs(x);
  return K.STREET + (ELEV(HL * r1 / (r1 + r2)) - K.STREET) * (1 - sstep(105, 240, away)) * (1 - sstep(372, 390, v));
}
// Mounds: humps in the grass either side of the path, the kind a hill like this collects. Each has a long hollow
// face on its uphill side, a rounded top and a short steep back: ride up the face and the top throws you off.
//   x, v: the foot of its face, on its middle line; turn: how far it is slewed round;
//   m: how steep the face gets; a: the length of the hollow part of the face; b: of the rounding-over at the top;
//   n, c: how steep the back gets, and the length of its rounding-over;
//   wf, we: half the width of its level middle, and the width of the shoulder either side of that
export const MOUNDS = [
  { x: 9.5, v: 76, turn: 0.05, m: 0.33, a: 6, b: 2, n: 0.5, c: 2.5, wf: 2.2, we: 4.3 },
  { x: -9.5, v: 112, turn: -0.04, m: 0.36, a: 6.5, b: 2, n: 0.5, c: 2.5, wf: 2.3, we: 4.4 },
  { x: 10, v: 146, turn: -0.03, m: 0.38, a: 7.5, b: 2.2, n: 0.5, c: 3, wf: 2.4, we: 4.5 },
  { x: -10, v: 184, turn: 0.05, m: 0.38, a: 7.5, b: 2.2, n: 0.5, c: 3, wf: 2.4, we: 4.5 },
  { x: 9.5, v: 222, turn: 0, m: 0.42, a: 8.5, b: 2.3, n: 0.55, c: 3, wf: 2.6, we: 4.6 },
];
for (const M of MOUNDS) { M.H = M.m * (M.a + M.b) / 2; M.d = M.m * (M.a + M.b) / M.n - M.c; M.L = M.a + M.b + M.c + M.d; M.cs = Math.cos(M.turn); M.sn = Math.sin(M.turn); M.hw = M.wf + M.we; }
// how far a mound lifts the ground, u metres along it from the foot of its face and w across from its middle line
function moundLift(M, u, w) {
  if (u <= 0 || u >= M.L) return 0;
  const aw = Math.abs(w) / (0.72 + 0.28 * Math.sin(Math.PI * u / M.L)); if (aw >= M.hw) return 0; // (it is narrower at its two ends)
  const { m, a, b, n, c, d } = M; let h;
  if (u < a) h = m * u * u / (2 * a);
  else if (u < a + b) { const t = u - a; h = m * a / 2 + m * t - m * t * t / (2 * b); }
  else if (u < a + b + c) { const t = u - a - b; h = M.H - n * t * t / (2 * c); }
  else { const t = u - a - b - c; h = M.H - n * c / 2 - n * t + n * t * t / (2 * d); }
  return h * (aw <= M.wf ? 1 : Math.cos(Math.PI / 2 * (aw - M.wf) / M.we) ** 2);
}
const moundUW = (M, x, z, o) => { const dx = x - M.x, dv = -z - M.v; o.u = dv * M.cs + dx * M.sn; o.w = dx * M.cs - dv * M.sn; return o; };
const UW = {};
function moundAt(x, z) {
  const v = -z; let h = 0;
  for (const M of MOUNDS) { if (Math.abs(x - M.x) > M.hw + 6 || v < M.v - 6 || v > M.v + M.L + 6) continue; moundUW(M, x, z, UW); h += moundLift(M, UW.u, UW.w); }
  return h;
}
// a place on a mound: u along it and w across, h above it
export const moundP = (M, u, w = 0, h = 0) => { const x = M.x + u * M.sn + w * M.cs, z = -(M.v + u * M.cs - w * M.sn); return { x, y: hillY(x, z) + h, z }; };
export function hillY(x, z) { return hillBase(x, z) + moundAt(x, z); }
// The park is the shape of a leaf, stalk at the summit and tip 350 m down, and from the tip a straight avenue runs
// the last of the way to the gate: this is how far it reaches either side of the main path, v metres down from the
// summit. One path runs straight down the middle of it.
const bow = (sag, len) => { const R = (len * len / 4 + sag * sag) / (2 * sag); return v => v <= 0 || v >= len ? 0 : Math.sqrt(R * R - (v - len / 2) * (v - len / 2)) - (R - sag); };
export const AVENUE = { v: 350, hw: 8.6 }, leaf = bow(72, AVENUE.v);
export const parkHalf = v => v <= 0 || v >= HL ? 0 : Math.max(leaf(v), v > 300 ? AVENUE.hw : 0);
export const inPark = (x, z, m = 0) => Math.hypot(x, z) < 11 + m || (z < 0 && z > -HL && Math.abs(x) < parkHalf(-z) + m);
// The zoo's ground: level across the forecourt, then falling one in twenty to the south-east as far as the yard.
export const LEG = roadAt_(492), DX = LEG.fx, DZ = LEG.fz, RX = LEG.rx, RZ = LEG.rz;
function roadAt_(s) { const i = Math.round((s - S0) / DS), th = CTH[i]; return { x: CX[i], z: CZ[i], th, fx: Math.sin(th), fz: -Math.cos(th), rx: Math.cos(th), rz: Math.sin(th) }; }
export const qOf = (x, z) => (x - LEG.x) * DX + (z - LEG.z) * DZ, rOf = (x, z) => (x - LEG.x) * RX + (z - LEG.z) * RZ;
const qAt = s => { const R = roadAt_(s); return qOf(R.x, R.z); };
const ease = q => q <= 0 ? 0 : q < 12 ? q * q / 24 : q - 6;
const QG = 8, QE = qAt(858), FALL = 0.05;
export const zooPlane = q => K.STREET - FALL * (ease(q - QG) - ease(q - QE));
// The old penguin pool: a long dish let into the slope, open at both ends. You drop in at the top end and ride out
// level at the bottom. (a: metres along it from its middle; b: across)
export const POOL = { s: 735, A: 22, B: 12.5, cut: 18, flat: -9.5 };
{ const R = roadAt_(POOL.s); POOL.x = R.x; POOL.z = R.z; POOL.q = qOf(R.x, R.z); POOL.r = rOf(R.x, R.z); POOL.y = zooPlane(POOL.q + POOL.cut); POOL.drop = zooPlane(POOL.q - POOL.cut) - POOL.y; }
export const poolHalf = a => POOL.B * Math.sqrt(Math.max(0, 1 - (a / POOL.A) * (a / POOL.A)));
export const poolFloor = a => POOL.y + POOL.drop * (1 - sstep(-POOL.cut, POOL.flat, a));
export const poolAt = (a, b, h = 0) => ({ x: POOL.x + a * DX + b * RX, y: (Math.abs(a) < POOL.cut && Math.abs(b) < poolHalf(a) ? poolFloor(a) : zooPlane(POOL.q + a)) + h, z: POOL.z + a * DZ + b * RZ });
// The footbridge: a low hump of a deck over the canal, in line with the gate.
export const BRIDGE = { v0: 412, v1: 429, hw: 2.5, rise: 0.6 };
export const deckY = v => K.STREET + BRIDGE.rise * Math.cos(Math.PI / 2 * clamp((v - 420.5) / 8.5, -1, 1)) ** 2;

// How high the ground is. Asked with no height (by anything working out where a jump will come down, or where the
// camera may go), the canal counts as level with its banks: that is where a trolley that clears it lands. Asked with
// one (y: how high the asker is), it is the truth: the bed of the canal, unless the asker is up on the bridge.
export function groundY(x, z, y) {
  const v = -z;
  if (v < 391) return hillY(x, z);
  if (v <= K.CANAL0) return K.STREET;
  if (v < K.CANAL1) return Math.abs(x) < BRIDGE.hw && !(y < K.STREET - 0.3) ? deckY(v) : y == null ? K.STREET : K.BED;
  const q = qOf(x, z), a = q - POOL.q;
  if (Math.abs(a) < POOL.cut && Math.abs(rOf(x, z) - POOL.r) < poolHalf(a)) return poolFloor(a);
  return zooPlane(q);
}
// the water, where there is any (the canal, wall to wall)
export const waterAt = (x, z) => -z > K.CANAL0 && -z < K.CANAL1 ? K.WATER : null;
// what is underfoot, for the sound of the wheels
const LS = {};
export function surface(x, z) {
  const v = -z;
  if (v < 390) {
    if (Math.hypot(x, z) < 9) return 'pave';
    return Math.abs(x) < 2.5 && v > 0 ? 'road' : 'grass';
  }
  if (v < K.ROAD0 || (v > K.ROAD1 && v < K.CANAL1 + 2)) return 'pave';
  if (v < K.ROAD1) return 'road';
  const L = locate(x, z, LS);
  if (L.s < 500) return 'pave';
  if (Math.abs(L.s - POOL.s) < POOL.cut && Math.abs(L.d) < POOL.B + 3.5) return 'pave';
  return Math.abs(L.d) < 3.6 || L.s > 858 ? 'road' : 'grass';
}

// ============ building it ============
// The ground is made of four-sided pieces, each handed over with what it is made of. Pieces near each other are
// joined into one mesh, and the ones that can be ridden on go into one collider.
const WHITE = [1, 1, 1];
export const rgb = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
class Ground {
  constructor() { this.parts = new Map(); this.pv = []; this.pi = []; this.weld = new Map(); }
  // corners in order round the piece. o: mat (a name in mats()), key (which mesh it joins), uv (metres to one repeat
  // of its texture), col ([r, g, b], or a sum of x and z), nrm (a sum of x and z, for ground that should shade
  // smoothly), solid (in the physics as well), face ([x, z]: the way a wall looks; ground looks up)
  quad(a, b, c, d, o) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = d[0] - b[0], wy = d[1] - b[1], wz = d[2] - b[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const flip = o.face ? nx * o.face[0] + nz * o.face[1] < 0 : ny < 0, q = flip ? [a, d, c, b] : [a, b, c, d]; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const name = (o.key || 'far') + '|' + o.mat; let p = this.parts.get(name); if (!p) { p = { mat: o.mat, p: [], n: [], c: [], u: [], i: [] }; this.parts.set(name, p); }
    const base = p.p.length / 3, uv = o.uv || 5;
    for (const v of q) {
      p.p.push(v[0], v[1], v[2]);
      const n = o.nrm ? o.nrm(v[0], v[2]) : null; if (n) p.n.push(n[0], n[1], n[2]); else p.n.push(nx, ny, nz);
      const col = typeof o.col === 'function' ? o.col(v[0], v[2]) : o.col || WHITE; p.c.push(col[0], col[1], col[2]);
      if (o.face) p.u.push((v[2] * o.face[0] - v[0] * o.face[1]) / uv, v[1] / uv); else p.u.push(v[0] / uv, v[2] / uv);
    }
    p.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    if (o.solid) { const k = q.map(v => this.vert(v)); this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]); }
  }
  vert(v) { const key = Math.round(v[0] * 200) + ',' + Math.round(v[1] * 200) + ',' + Math.round(v[2] * 200); let i = this.weld.get(key); if (i == null) { i = this.pv.length / 3; this.pv.push(v[0], v[1], v[2]); this.weld.set(key, i); } return i; }
  tri(a, b, c) { if (a !== b && b !== c && a !== c) this.pi.push(a, b, c); }
  build(scene) {
    const MM = mats();
    for (const [name, p] of this.parts) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(p.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(p.u, 2));
      g.setIndex(p.p.length / 3 > 65000 ? new T.Uint32BufferAttribute(p.i, 1) : new T.Uint16BufferAttribute(p.i, 1)); g.computeBoundingSphere();
      const m = new T.Mesh(g, MM[p.mat] || MM.lam), far = name.startsWith('far'); m.name = name; m.userData.background = far; m.receiveShadow = !far;
      m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m);
    }
    finishCol(C.RAPIER.ColliderDesc.trimesh(new Float32Array(this.pv), new Uint32Array(this.pi)), { kind: 'ground' }, { friction: 0.8, rest: 0.05 });
  }
}

const noise = vnoise(41), noise2 = vnoise(57);
// grass that is not all one green, and the town beyond the park, seen from far enough off that it is only patches
const grassCol = (x, z) => { const k = 0.93 + 0.12 * noise(x * 0.021, z * 0.021) + 0.05 * noise2(x * 0.11, z * 0.11); return [k * 1.03, k, k * 0.9]; };
const TOWN = [[0.66, 0.63, 0.58], [0.5, 0.48, 0.46], [0.44, 0.52, 0.38], [0.6, 0.52, 0.47], [0.56, 0.56, 0.57], [0.4, 0.47, 0.36]];
// (close to the park it is all one quiet colour, streets and gardens; the patchwork only begins well away from it)
const townCol = (x, z) => { const i = Math.floor(x / 58 + noise(x * 0.01, z * 0.01) * 1.3) * 7 + Math.floor(z / 46 + noise2(x * 0.012, z * 0.012) * 1.3) * 13, c = TOWN[Math.abs(i) % TOWN.length], k = 0.94 + 0.1 * noise2(x * 0.05, z * 0.05), f = sstep(170, 330, Math.max(Math.abs(x), z - 60));
  return [(0.6 + (c[0] - 0.6) * f) * k, (0.62 + (c[1] - 0.62) * f) * k, (0.56 + (c[2] - 0.56) * f) * k]; };
const slopeN = (f, e) => (x, z) => { const hx = f(x + e, z) - f(x - e, z), hz = f(x, z + e) - f(x, z - e), l = Math.hypot(hx, 2 * e, hz); return [-hx / l, 2 * e / l, -hz / l]; };
const hillN = slopeN(hillBase, 0.6), moundN = slopeN(hillY, 0.3);

// The hill: a grid, fine where the park is and coarse beyond. Its middle lane is the main path.
function buildHill(G) {
  const xs = []; for (let x = 2.5; x < 81; x += 3) xs.push(x); xs.push(96, 120, 160, 220, 320, 480, 700);
  const X = [...xs.map(x => -x).reverse(), ...xs], Z = [700, 450, 300, 200, 130, 80, 45];
  for (let z = 21; z > -390.5; z -= 3) Z.push(z);
  for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < X.length - 1; j++) {
    const x0 = X[j], x1 = X[j + 1], z0 = Z[i], z1 = Z[i + 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, v = -cz;
    const path = x0 === -2.5 && v > 8 && v < 392, near = inPark(cx, cz, 24) && v < 392, mat = path ? 'tarmac' : near ? 'grass' : 'lam';
    G.quad([x0, hillBase(x0, z0), z0], [x1, hillBase(x1, z0), z0], [x1, hillBase(x1, z1), z1], [x0, hillBase(x0, z1), z1],
      { mat, key: near ? 'h' + Math.floor(v / 80) : 'far', uv: path ? 4 : 5, solid: inPark(cx, cz, 6), nrm: hillN, col: path ? null : near ? grassCol : townCol });
  }
}
// The mounds: each a finer piece of ground laid over the hill, sunk a finger's width so that its edge is lost in
// the grass. Where people have walked up one the grass is worn.
function buildMounds(G) {
  for (const M of MOUNDS) {
    const nu = Math.round((M.L + 1.2) / 0.8), hw = M.hw + 0.4, nw = Math.round(2 * hw / 1.25), o = {};
    const at = (i, j) => { const u = -0.6 + (M.L + 1.2) * i / nu, w = -hw + 2 * hw * j / nw, x = M.x + u * M.sn + w * M.cs, z = -(M.v + u * M.cs - w * M.sn); return [x, hillBase(x, z) + moundLift(M, u, w) - 0.035, z]; };
    const col = (x, z) => { const g = grassCol(x, z); moundUW(M, x, z, o);
      const t = 0.55 * (1 - sstep(0.5, 2, Math.abs(o.w))) * sstep(M.a * 0.4, M.a + M.b * 0.5, o.u) * (1 - sstep(M.a + M.b + 0.4, M.a + M.b + M.c + 1.2, o.u));
      return [g[0] * (1 + 0.22 * t), g[1] * (1 - 0.05 * t), g[2] * (1 - 0.42 * t)]; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++)
      G.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), { mat: 'grass', key: 'h' + Math.floor((M.v + M.L / 2) / 80), uv: 5, solid: true, nrm: moundN, col });
  }
}
// A level strip running east and west, in three lengths: the middle one is the one that can be reached.
function band(G, mat, v0, v1, y, o = {}) {
  for (const [x0, x1, solid] of [[-700, -90, false], [-90, 90, true], [90, 700, false]]) for (let x = x0; x < x1; x += solid ? 30 : 610) {
    const xe = Math.min(x1, x + (solid ? 30 : 610));
    G.quad([x, y, -v0], [xe, y, -v0], [xe, y, -v1], [x, y, -v1], { mat, key: solid ? 'road' : 'far', uv: o.uv || 4, solid: solid && o.solid !== false, col: o.col });
  }
}
function buildRoad(G) {
  const y = K.STREET;
  band(G, 'grass', 390, 392.6, y, { uv: 5 });
  band(G, 'pave', 392.6, K.ROAD0 - 0.15, y, { uv: 1.8 }); band(G, 'kerb', K.ROAD0 - 0.15, K.ROAD0, y, { uv: 1 });
  band(G, 'road', K.ROAD0, K.ROAD1, y);
  band(G, 'kerb', K.ROAD1, K.ROAD1 + 0.15, y, { uv: 1 }); band(G, 'pave', K.ROAD1 + 0.15, K.CANAL0 - 0.4, y, { uv: 1.8 });
  // the canal: stone copings, brick walls, and the bed (which nothing ever sees but the trolley)
  band(G, 'kerb', K.CANAL0 - 0.4, K.CANAL0, y, { uv: 1 }); band(G, 'kerb', K.CANAL1, K.CANAL1 + 0.4, y, { uv: 1 });
  band(G, 'lam', K.CANAL0, K.CANAL1, K.BED, { col: rgb(0x39463f) });
  for (const [v, f] of [[K.CANAL0, -1], [K.CANAL1, 1]]) for (const [x0, x1] of [[-700, -90], [-90, 90], [90, 700]])
    G.quad([x0, K.BED, -v], [x1, K.BED, -v], [x1, y, -v], [x0, y, -v], { mat: 'brickB', key: x0 === -90 ? 'road' : 'far', uv: 1.6, face: [0, f], col: rgb(0xc9c2ba) });
  staticBox(0, (K.BED + y) / 2, -(K.CANAL0 - 0.2), 95, (y - K.BED) / 2, 0.2, 0, { kind: 'wall', name: 'CANAL WALL' });
  staticBox(0, (K.BED + y) / 2, -(K.CANAL1 + 0.2), 95, (y - K.BED) / 2, 0.2, 0, { kind: 'wall', name: 'CANAL WALL' });
}
// Everything south of the canal is one tilted sheet, laid in strips across the way it falls.
function buildSouth(G) {
  const edge = q => (-K.CANAL1 - LEG.z - q * DZ) / RZ; // (where a strip meets the canal)
  const qs = new Set([-700, -400, -200, -120, QE + 30, QE + 60, QE + 120, 450, 700, POOL.q - POOL.cut, POOL.q + POOL.cut]);
  for (let q = -90; q < QG - 2; q += 15) qs.add(q);
  for (let q = QG - 2; q <= QG + 14; q += 2) qs.add(q);
  for (let q = QG + 26; q < QE - 4; q += 15) qs.add(q);
  for (let q = QE - 2; q <= QE + 14; q += 2) qs.add(q);
  const Q = [...qs].sort((a, b) => a - b), R = [-700, -50, POOL.r - POOL.B, POOL.r + POOL.B, 75, 700];
  const at = (q, r) => [LEG.x + q * DX + r * RX, zooPlane(q), LEG.z + q * DZ + r * RZ];
  for (let i = 0; i < Q.length - 1; i++) for (let j = 0; j < R.length - 1; j++) {
    const q0 = Q[i], q1 = Q[i + 1], lo0 = Math.max(R[j], edge(q0)), hi0 = Math.max(R[j + 1], edge(q0)), lo1 = Math.max(R[j], edge(q1)), hi1 = Math.max(R[j + 1], edge(q1));
    if (j === 2 && q0 > POOL.q - POOL.cut - 0.01 && q1 < POOL.q + POOL.cut + 0.01) continue; // (the pool goes here)
    const near = j > 0 && j < 4 && q0 > -130 && q1 < QE + 70;
    G.quad(at(q0, lo0), at(q0, hi0), at(q1, hi1), at(q1, lo1), { mat: 'grass', key: near ? 'z' + Math.floor((q0 + 90) / 90) : 'far', uv: 5, solid: near, col: grassCol });
  }
}
function buildPool(G) {
  const N = 22, key = 'pool', white = rgb(0xeeece4), blue = rgb(0x6fb3c9), slab = rgb(0xd9d6cc);
  for (let k = 0; k < N; k++) {
    const a0 = -POOL.cut + 2 * POOL.cut * k / N, a1 = -POOL.cut + 2 * POOL.cut * (k + 1) / N, b0 = poolHalf(a0), b1 = poolHalf(a1);
    const g0 = zooPlane(POOL.q + a0), g1 = zooPlane(POOL.q + a1), f0 = poolFloor(a0), f1 = poolFloor(a1);
    const pt = (a, b, y) => [POOL.x + a * DX + b * RX, y, POOL.z + a * DZ + b * RZ];
    G.quad(pt(a0, -b0, f0), pt(a0, b0, f0), pt(a1, b1, f1), pt(a1, -b1, f1), { mat: 'lam', key, col: blue, solid: true });
    for (const sd of [-1, 1]) {
      G.quad(pt(a0, sd * POOL.B, g0), pt(a0, sd * b0, g0), pt(a1, sd * b1, g1), pt(a1, sd * POOL.B, g1), { mat: 'pave', key, uv: 1.8, col: slab, solid: true });
      G.quad(pt(a0, sd * b0, g0), pt(a0, sd * b0, f0), pt(a1, sd * b1, f1), pt(a1, sd * b1, g1), { mat: 'lam', key, col: white, face: [-sd * RX, -sd * RZ], solid: true });
    }
  }
}
function buildDeck(G) {
  const N = 20, hw = BRIDGE.hw;
  for (let k = 0; k < N; k++) {
    const v0 = BRIDGE.v0 + (BRIDGE.v1 - BRIDGE.v0) * k / N, v1 = BRIDGE.v0 + (BRIDGE.v1 - BRIDGE.v0) * (k + 1) / N;
    G.quad([-hw, deckY(v0), -v0], [hw, deckY(v0), -v0], [hw, deckY(v1), -v1], [-hw, deckY(v1), -v1], { mat: 'wood', key: 'road', uv: 1.1, solid: true, col: rgb(0xb9b2a6) });
  }
}

export function buildParkBase(scene) {
  W = { potholes: [], bumps: [], nearTargets: [], pickups: [], dyn: [], peds: [], wobblers: [], cars: [], turbines: [], finishes: [], zones: [], gaps: [], mounds: MOUNDS };
  mats(); buildSky(scene, W);
  // dawn: a peach horizon under a pale sky, and the clouds have caught it
  W.sky.material.uniforms.top.value.set(0x7fa6d6); W.sky.material.uniforms.hor.value.set(0xf4dccb); W.clouds.material.color.set(0xffeadc);
  const G = new Ground();
  buildHill(G); buildMounds(G); buildRoad(G); buildSouth(G); buildPool(G); buildDeck(G);
  G.build(scene);
  const wtex = TX.water; wtex.repeat.set(110, 2);
  const water = new T.Mesh(new T.PlaneGeometry(1400, K.CANAL1 - K.CANAL0), new T.MeshLambertMaterial({ map: wtex, transparent: true, opacity: 0.88, color: 0x9fc4bd }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, K.WATER, -(K.CANAL0 + K.CANAL1) / 2); scene.add(water); W.water = water;
  W.start = { x: 0, y: K.TOP, z: -3.5, yaw: 0 };
  // (flying over the canal clear of the bridge, and coming down on the far bank, is a thing with a name)
  W.gaps = [{ name: 'CANAL JUMP', pts: 2500, goal: 'canal', over: (x, y, z) => -z > K.CANAL0 + 0.5 && -z < K.CANAL1 - 0.5 && Math.abs(x) > BRIDGE.hw + 0.4 && y > K.STREET - 0.4, landed: (x, z) => -z > K.CANAL1 }];
  Object.assign(W, { locate, groundY, P, roadAt, prof, waterAt, surface });
  C.world = W;
  return W;
}
