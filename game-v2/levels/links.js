import { C } from '../core.js?v=bagforlife';
import { Batch, GEO, M, FM, frame, bx, cy, seg, clamp, lerp, sstep, rng, pick, vnoise, TAU } from '../util.js?v=bagforlife';
import { buildSky, mats, sb, staticBox, staticCyl } from '../terrain.js?v=bagforlife';
import { plainSign, fascia, TX } from '../textures.js?v=bagforlife';
import { bakeTrolley } from '../models.js?v=bagforlife';
import { pchip, tracePath, makeRoute, makeLand, buildRibbon, buildFar, hedgerows, tree, hamlet, church, turbines, hedgeLine, lineSD, parkCar, solid, local, SignSheet, loopTrack, rideLoop } from '../land.js?v=bagforlife';

// ROYAL GRUMBLETON GOLF CLUB. Golfers call them trolleys too. From the clubhouse on top of the hill:
// the 1st (a cliff of a fairway, and a lake to clear at the bottom of it), the 2nd (a gully that steers you
// like a bobsleigh run), the 3rd (a bunker to jump or plough through), and the loop on the crazy golf.
const T = C.T;
// the centre line: [length, turn]. The gully bends; everything you jump is on a straight.
const PIECES = [[60, 0], [200, 0], [70, 24], [20, 0], [100, -34], [20, 0], [80, 26], [60, 0], [290, 0]];
const Q = Object.assign({ lipH: 3.2, lipLen: 12, gullyDepth: 6, gullyHalf: 12, gullyFloor: 3.2, tabH: 2.4, tabUp: 11, tabTop: 16, tabDown: 14 }, typeof window !== 'undefined' && window.LABQ || {});
// where things are along the route (metres from the clubhouse)
const Z = { top: -46, tee: 46, drop: 62, lip: 150, lake: 161, land: 173, green1: 240, gully0: 262, gully1: 612, green2: 636, table: 656, green3: 720, hill: 740, loop: 804, shack: 862, end: 890 };
const EDGE = 70, FAIR = 12, RECORD = 36; // the longest drive on the 1st, in metres, and it has stood since 1987
const ELEV = pchip([-80, 0, 40, 58, 62, 124, 131, 136, 151, 171, 173, 216, 224, 262, 612, 640, 740, 788, 796, 852, 892, 970],
  [120, 120, 119.6, 119.3, 119.0, 96.9, 96.45, 96.4, 96.4, 96.3, 96.0, 82.0, 81.3, 80.2, 53.2, 51.8, 47.4, 36.2, 35.8, 35.4, 35.1, 34.5]);
const LAKE = { a: 9.5, b: 25, depth: 1.7, water: 95.7 };
const lakeR = (s, d) => Math.hypot((s - Z.lake) / LAKE.a, d / LAKE.b);
const valley = s => sstep(Z.gully0, Z.gully0 + 28, s) * (1 - sstep(Z.gully1 - 32, Z.gully1, s));
const TAB = { s: Z.table, up: Q.tabUp, top: Q.tabTop, down: Q.tabDown, h: Q.tabH };
function table(s) {
  const u = s - TAB.s; if (u <= 0 || u >= TAB.up + TAB.top + TAB.down) return 0;
  if (u < TAB.up) return TAB.h * Math.pow(u / TAB.up, 1.8);
  return u < TAB.up + TAB.top ? TAB.h : TAB.h * (1 - sstep(0, 1, (u - TAB.up - TAB.top) / TAB.down));
}
const inBunker = (s, d) => s > TAB.s + TAB.up + 0.5 && s < TAB.s + TAB.up + TAB.top - 0.5 && Math.abs(d) < 9.5;
const inPark = (s, d) => s > -30 && s < 27 && d > 9 && d < 34;
// the gully in section: a flat floor to steer on, banks that steepen as they climb and round off at the rim, so a
// trolley is carried round the bends but there is no edge at the top to be thrown off (0 on the floor, 1 at the rim)
const gullyWall = ad => sstep(Q.gullyFloor, Q.gullyHalf, ad);
// the hill down to the crazy golf runs between two long mounds, which gather whoever is on the fairway towards the
// middle. Then the loop's own run-in takes hold (see loopTrack) and lines the trolley up. Nothing hard to hit.
const RUN = { s0: Z.hill + 2, s1: Z.loop - 15, floor: 4.8, crest: 12, foot: 22, h: 1.2, in: 16, reach: 6.5 };
function mounds(s, ad) {
  if (s <= RUN.s0 || s >= RUN.s1 || ad <= RUN.floor || ad >= RUN.foot) return 0;
  const along = sstep(RUN.s0, RUN.s0 + 10, s) * (1 - sstep(RUN.s1 - 9, RUN.s1, s));
  return RUN.h * along * (ad < RUN.crest ? sstep(RUN.floor, RUN.crest, ad) : 1 - sstep(RUN.crest, RUN.foot, ad));
}
function height(s, d) {
  const ad = Math.abs(d);
  let y = ELEV(s);
  // the 1st: a bank across the foot of the drop, and the lake it throws you over
  if (s > Z.lip - Q.lipLen && s <= Z.lip && ad < 30) y += Q.lipH * Math.pow((s - (Z.lip - Q.lipLen)) / Q.lipLen, 1.8) * (1 - sstep(22, 30, ad));
  const lr = lakeR(s, d); if (lr < 1) y -= LAKE.depth * (1 - sstep(0.6, 1, lr));
  // the 2nd: the gully, a valley cut into the hill with sides you can ride up (see gullyWall)
  const v = valley(s); if (v > 0 && ad < Q.gullyHalf) y -= Q.gullyDepth * v * (1 - gullyWall(ad));
  // the 3rd: a bunker on a table that runs right across the hole, so there is no edge to fall off. Clear it or plough through it.
  if (ad < 30) { const t = table(s); if (t) y += t * (1 - sstep(16, 30, ad)) - (inBunker(s, d) ? 0.25 : 0); }
  return y + mounds(s, ad);
}
const DS = [-70, -46, -30, -22, -16, -12, -9.5, -7.4, -6.1, -4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8, 6.1, 7.4, 9.5, 12, 16, 22, 30, 46, 70];
const detail = s => (s > 54 && s < 228) || (s > Z.gully0 - 4 && s < Z.gully0 + 34) || (s > Z.gully1 - 38 && s < Z.gully1 + 6) || (s > TAB.s - 4 && s < TAB.s + TAB.up + TAB.top + TAB.down + 4) || (s > Z.hill - 6 && s < Z.loop + 14);
function surface(s, d) {
  const ad = Math.abs(d);
  if (s < Z.top || ad > 46) return { m: 'grass', c: 0x86a560, u: 3.4 };
  if (lakeR(s, d) < 0.99) return lakeR(s, d) < 0.88 ? { m: 'dirt', c: 0xa8a27a } : { m: 'grass', c: 0x7f9a55, u: 2.6 };
  if (inBunker(s, d)) return { m: 'sand', c: 0xffffff, u: 2.4 };
  if (inPark(s, d) || (s > -46 && s < -30 && d > 12 && d < 22)) return { m: 'tarmac', c: 0xf2efe6, u: 3 };
  if (s <= 44) { // round the clubhouse: a cart path down to the tee, lawns either side
    if (ad < 1.6 && s > -12) return { m: 'gravel', c: 0xffffff, u: 2.2 };
    return { m: 'grass', c: ad < 22 ? 0xb4d488 : 0xa3c47a, u: 2.4 };
  }
  if (s > Z.lip && s <= Z.lip + 1.2 && ad < 30) return { m: 'grass', c: 0x6a8a4a, u: 3 }; // the back of the bank
  if (s < 61 && ad < 6.1) return { m: 'fairway', c: 0xeaffd2, u: 3 }; // the tee
  if (ad < (valley(s) > 0.3 ? 4.8 : FAIR)) return { m: 'fairway', c: Math.floor(s / 7) % 2 ? 0xffffff : 0xe6f5d2, u: 3 };
  if (ad < 22) return { m: 'grass', c: 0xa3c47a, u: 2.6 };
  return { m: 'grass', c: 0x8fae68, u: 3 };
}

const xyz = ({ x, y, z }) => [x, y, z];
let SIGNS = null;
function sign(p, lines, width = 2.2, color = '#1f2f55', post = 1.45) {
  SIGNS.post('rg-signs', plainSign(lines, { w: 256, h: 128, bg: color, fg: color === '#f4efe2' ? '#1f2f55' : '#f7efcf', border: '#c9a675' }), p.x, p.y, p.z, -p.th, width, width / 2.25, post, lines[0]);
}
function board(F, x, y, z, w, h, tex, ry = 0) { const p = local(F, x, y, z); SIGNS.plate(tex, p.x, p.y, p.z, Math.atan2(F.elements[8], F.elements[10]) + ry, w, h); }
const pickup = (W, k, s, d = 0, y = 0.94, reach = 1.17) => W.pickups.push({ k, ...W.P(s, d, y), reach });
// a patch painted on the ground (a green, a bunker): two rings of a fan that follow the lie of the land
function patch(W, chunk, s, d, r, color, { n = 20, squash = 1, lift = 0.035 } = {}) {
  const c = W.P(s, d), B = sb(chunk, 'mark'), ring = k => { const out = []; for (let i = 0; i <= n; i++) { const a = i * TAU / n, x = c.x + Math.cos(a) * r * k, z = c.z + Math.sin(a) * r * k * squash; out.push([x, W.groundY(x, z) + lift, z]); } return out; };
  const inner = ring(0.5), outer = ring(1), mid = [c.x, c.y + lift, c.z];
  for (let i = 0; i < n; i++) { B.quad(mid, inner[i + 1], inner[i], inner[i], color); B.quad(inner[i], inner[i + 1], outer[i + 1], outer[i], color); }
  return c;
}
// a scots pine: a long bare trunk and a flat dark top
function pine(B, x, y, z, k, r) {
  cy(B, null, 0.17 * k, 5.2 * k, x, y + 2.6 * k, z, 0x7a5a42, 6);
  for (let i = 0; i < 2; i++) B.add(GEO.ico, M(x + (r() - 0.5) * 1.4 * k, y + (5.2 + i * 0.9) * k, z + (r() - 0.5) * 1.4 * k, 0, r() * 3, 0, (2.2 - i * 0.5) * k, 0.9 * k, (2.2 - i * 0.5) * k), i ? 0x3f6a3a : 0x34593a);
}
function gorse(B, x, y, z, k, r) {
  B.add(GEO.ico, M(x, y + 0.42 * k, z, r(), r() * 3, 0, 1.15 * k, 0.75 * k, 1.15 * k), 0x3d5f2a);
  B.add(GEO.ico, M(x + (r() - 0.5) * 0.7 * k, y + 0.82 * k, z + (r() - 0.5) * 0.7 * k, 0, r() * 3, 0, 0.5 * k, 0.3 * k, 0.5 * k), 0xf2c81f);
}
// a golf buggy, parked. Something to hit.
function buggy(W, chunk, s, d, yaw, color = 0xf4f2ea) {
  const p = W.site(s, d, yaw), L = sb(chunk, 'lam'), F = p.F;
  bx(L, F, 1.2, 0.42, 2.3, 0, 0.5, 0, color); bx(L, F, 1.1, 0.3, 0.7, 0, 0.82, -0.75, color, 0.3); bx(L, F, 1.14, 0.12, 0.6, 0, 0.78, 0.1, 0x2a2a2e); bx(L, F, 1.14, 0.5, 0.12, 0, 1.0, 0.42, 0x2a2a2e);
  for (const x of [-0.56, 0.56]) for (const z of [-0.95, 0.6]) seg(L, F, [x, 0.7, z], [x, 1.86, z * 0.86], 0.025, 0x3a3a40, 4);
  bx(L, F, 1.3, 0.06, 1.9, 0, 1.9, -0.14, color); cy(L, F, 0.13, 0.03, 0, 1.1, -0.42, 0x1c1c1e, 8, -1.0);
  for (const x of [-0.6, 0.6]) for (const z of [-0.8, 0.8]) cy(L, F, 0.22, 0.2, x, 0.22, z, 0x1c1c1e, 8, 0, 0, Math.PI / 2);
  bx(L, F, 0.5, 0.75, 0.28, -0.25, 1.05, 0.98, 0x1f2f55, 0.25); bx(L, F, 0.5, 0.75, 0.28, 0.3, 1.05, 0.98, 0x7a2f24, 0.25);
  staticBox(...local(F, 0, 0.95, 0).toArray(), 0.65, 0.95, 1.2, p.yaw, { kind: 'wall', name: 'GOLF BUGGY' });
  W.nearTargets.push({ x: p.x, z: p.z, r: 1.3, kind: 'GOLF BUGGY' });
}
function green(W, chunk, s, d, r, [fs, fd], color) {
  patch(W, chunk, s, d, r + 1.1, 0x45852e, { lift: 0.02 }); patch(W, chunk, s, d, r, 0x74b552);
  const f = W.P(s + fs, d + fd); W.dyn.push({ type: 'flag', x: f.x, y: f.y + 1.1, z: f.z, yaw: -f.th, color });
  cy(sb(chunk, 'lam'), null, 0.07, 0.02, f.x, f.y + 0.045, f.z, 0x1c1c1e, 8);
}
function bunker(W, chunk, s, d, r) { patch(W, chunk, s, d, r + 0.5, 0x4f7a34, { squash: 0.8, lift: 0.02 }); const c = patch(W, chunk, s, d, r, 0xd6c48c, { squash: 0.8 }); W.bunkers.push({ x: c.x, z: c.z, r: r * 0.85 }); }

// ---------------- the clubhouse, the car park, the first tee ----------------
function clubhouse(scene, W) {
  const L = sb('rg-club', 'lam'), R = sb('rg-club', 'render'), G = sb('rg-club', 'glass'), mark = sb('rg-club', 'mark'), r = rng(18);
  const start = W.P(8, 0); W.start = { x: start.x, y: start.y, z: start.z, yaw: -start.th };
  // the clubhouse: long, white, a veranda along the front and a clock that has been wrong since 1987
  const ch = W.site(-4, -22, -Math.PI / 2), F = ch.F;
  solid(R, F, 32, 6.4, 11, 0, 3.2, 0, 0xf4efe2, 'THE CLUBHOUSE'); sb('rg-club', 'tile').add(GEO.prism, FM(F, 0, 6.4, 0, 0, Math.PI / 2, 0, 12, 3, 33), 0xffffff, [5, 9]);
  solid(R, F, 7, 8.2, 3, 0, 4.1, -6.2, 0xf4efe2, 'THE CLUBHOUSE'); sb('rg-club', 'tile').add(GEO.prism, FM(F, 0, 8.2, -6.2, 0, 0, 0, 8, 2.4, 3.6), 0xffffff, [3, 2]);
  cy(L, F, 0.75, 0.08, 0, 6.9, -7.74, 0xf7f3e2, 12, Math.PI / 2); bx(L, F, 0.06, 0.5, 0.03, 0, 7.1, -7.8, 0x1c1c1e); bx(L, F, 0.36, 0.06, 0.03, 0.15, 6.9, -7.8, 0x1c1c1e);
  for (const x of [-13, -9, 9, 13]) bx(G, F, 2.6, 2.2, 0.08, x, 1.9, -5.53, 0xffffff, 0, 0, 0, [2, 1]); for (const x of [-13, -9, -5, 5, 9, 13]) bx(G, F, 1.6, 1.4, 0.08, x, 4.9, -5.53, 0xffffff, 0, 0, 0, [1, 1]);
  bx(L, F, 2.4, 2.6, 0.1, 0, 1.3, -7.74, 0x1f2f55); for (const x of [-2.4, 2.4]) bx(G, F, 1.6, 1.8, 0.08, x, 1.7, -7.73, 0xffffff);
  for (const sx of [-1, 1]) { bx(L, F, 11.8, 0.16, 3.2, sx * 9.6, 3.1, -7.1, 0x1f2f55); for (const x of [4.2, 9.6, 15.2]) { cy(L, F, 0.09, 3.1, sx * x, 1.55, -8.5, 0xf4f2ea, 6); staticCyl(...local(F, sx * x, 1.5, -8.5).toArray(), 0.1, 1.5, { kind: 'pole', name: 'VERANDA POST' }); } }
  board(F, 0, 5.3, -7.76, 6.2, 0.7, fascia('ROYAL GRUMBLETON', { w: 512, h: 58, size: 40, bg: '#1f2f55', fg: '#f2e6b0' }), Math.PI);
  board(F, -9.6, 3.72, -8.72, 6, 0.5, plainSign(['MEMBERS ONLY · JACKET AND TIE'], { w: 512, h: 42, bg: '#f4efe2', fg: '#1f2f55', border: '#f4efe2' }), Math.PI);
  board(F, 9.6, 3.72, -8.72, 6, 0.5, plainSign(['NO DENIM · NO TRAINERS · NO FUN'], { w: 512, h: 42, bg: '#f4efe2', fg: '#1f2f55', border: '#f4efe2' }), Math.PI);
  for (const x of [-12, -7, 7, 12]) { solid(L, F, 1.5, 0.45, 0.5, x, 0.42, -7.2, 0x8a6a48, 'BENCH'); bx(L, F, 1.5, 0.5, 0.08, x, 0.85, -6.98, 0x8a6a48); }
  // the flag
  const fp = W.site(14, -11); cy(L, fp.F, 0.07, 9, 0, 4.5, 0, 0xf4f2ea, 6); bx(L, fp.F, 0.04, 1.2, 2.0, 0, 8.2, -1.05, 0x1f2f55); bx(L, fp.F, 0.045, 0.3, 2.02, 0, 8.2, -1.05, 0xf2c81f); staticCyl(fp.x, fp.y + 2, fp.z, 0.09, 2, { kind: 'pole', name: 'FLAGPOLE' });
  // car park: nothing in it under forty grand
  const line = (s, d0, d1) => { const a = W.P(s - 0.05, d0, 0.014), b = W.P(s - 0.05, d1, 0.014), c = W.P(s + 0.05, d1, 0.014), e = W.P(s + 0.05, d0, 0.014); mark.quad(xyz(a), xyz(b), xyz(c), xyz(e), 0xf1efe2); };
  for (let k = 0; k <= 18; k++) { const s = -28 + 2.9 * k; line(s, 10, 15); line(s, 27.5, 32.5); }
  const cols = [0x1f2f55, 0x2a2a2e, 0x4a5a4a, 0xc5c9cf, 0x7a2f24, 0xe8e6de];
  for (const [k, d, turn] of [[1, 12.5, 1], [3, 12.5, 1], [6, 12.5, 1], [10, 12.5, 1], [13, 12.5, 1], [2, 30, -1], [5, 30, -1], [9, 30, -1], [14, 30, -1]]) {
    const p = W.P(-26.55 + 2.9 * k, d); parkCar(scene, W, 'estate', pick(r, cols), Math.floor(r() * 1e6), p.x, p.z, -p.th + turn * Math.PI / 2 + (r() - 0.5) * 0.05, 'LEASED RANGE ROVER');
  }
  sign(W.P(24, 9.2), ['CAPTAIN’S SPACE', 'DON’T EVEN THINK IT'], 2.0, '#7a2f24', 0.9);
  buggy(W, 'rg-club', 30, 6.2, 0.15); buggy(W, 'rg-club', 33.5, 6.6, 0.05, 0x1f5a36);
  // the pro shop, and the trolleys it hires out
  const ps = W.site(38, 13.5, Math.PI / 2);
  solid(sb('rg-club', 'wood'), ps.F, 6.5, 2.8, 4.5, 0, 1.4, 0, 0xb9c4a2, 'THE PRO SHOP'); L.add(GEO.prism, FM(ps.F, 0, 2.8, 0, 0, Math.PI / 2, 0, 5, 1.3, 7.2), 0x3f7a55);
  bx(G, ps.F, 2.6, 1.3, 0.08, -1.4, 1.6, -2.27, 0xffffff); bx(L, ps.F, 1, 2.1, 0.08, 1.8, 1.05, -2.27, 0x1f2f55);
  board(ps.F, 0, 2.5, -2.32, 5.6, 0.5, plainSign(['PRO SHOP · TROLLEY HIRE £3'], { w: 512, h: 44, bg: '#1f2f55', fg: '#f2e6b0', border: '#c9a675' }), Math.PI);
  for (let i = 0; i < 4; i++) { const p = W.P(41.5 + i * 0.75, 8.2, 0.5); bakeTrolley('caddy', frame(p.x, p.y, p.z, -p.th - 0.5), L, null); }
  // practice putting green, with the first flag to knock over
  patch(W, 'rg-club', 24, -8.5, 6, 0x45852e, { lift: 0.02 }); const pg = patch(W, 'rg-club', 24, -8.5, 5.2, 0x74b552);
  W.dyn.push({ type: 'flag', x: pg.x, y: pg.y + 1.1, z: pg.z, yaw: 0, color: 0xf2c81f });
  for (const [ds, dd] of [[-2.5, 1.5], [2, -2.2], [1, 2.8]]) { const q = W.P(24 + ds, -8.5 + dd, 0.05); cy(L, null, 0.055, 0.02, q.x, q.y, q.z, 0x1c1c1e, 8); L.add(GEO.ico, M(q.x + 0.4, q.y + 0.03, q.z + 0.2, 0, 0, 0, 0.03, 0.03, 0.03), 0xffffff); }
  // the first tee
  for (const d of [-4, 4]) { const q = W.P(57, d, 0.09); L.add(GEO.ico, M(q.x, q.y, q.z, 0, 0, 0, 0.13, 0.13, 0.13), 0xf4f2ea); }
  sign(W.P(49, -8.2), ['1st · THE DROP', '197 YDS · PAR 3 · GOOD LUCK'], 2.6);
  const bw = W.site(50, 7.2); cy(L, bw.F, 0.05, 1.0, 0, 0.5, 0, 0x2a2a2e, 6); bx(L, bw.F, 0.22, 0.3, 0.22, 0, 1.1, 0, 0xb5241d); staticCyl(bw.x, bw.y + 0.6, bw.z, 0.12, 0.6, { kind: 'pole', name: 'BALL WASHER' });
  solid(L, W.site(53, 8.4, 0.3).F, 0.5, 0.45, 1.6, 0, 0.42, 0, 0x8a6a48, 'BENCH');
  pickup(W, 'balls', 55, 0, 1.0);
  // the way in from the road, and the sign
  const g = W.site(-46, 17); for (const x of [-4.4, 4.4]) { solid(R, g.F, 0.9, 2.2, 0.9, x, 1.1, 0, 0xf4efe2, 'GATEPOST'); L.add(GEO.ico, FM(g.F, x, 2.5, 0, 0, 0, 0, 0.4, 0.4, 0.4), 0xd9d4c4); }
  board(g.F, -9.2, 1.5, -0.2, 6.4, 1.5, plainSign(['ROYAL GRUMBLETON', 'GOLF CLUB · EST. 1894', 'VISITORS BY GRUDGING ARRANGEMENT'], { w: 512, h: 124, bg: '#1f2f55', fg: '#f2e6b0', border: '#c9a675' }), Math.PI);
  bx(L, g.F, 6.6, 1.7, 0.16, -9.2, 1.5, -0.1, 0xf4efe2); for (const x of [-12.2, -6.2]) bx(L, g.F, 0.2, 2.6, 0.2, x, 1.3, -0.1, 0xf4efe2);
}

// ---------------- the 1st: the drop, the lip, the lake ----------------
function theDrop(scene, W) {
  const L = sb('rg-one', 'lam');
  sign(W.P(63, 13.3), ['CAUTION', 'FAIRWAY FALLS AWAY'], 2.0, '#7a2f24');
  sign(W.P(72, -13.3), ['DO NOT BRAKE', 'BY ORDER OF THE COMMITTEE'], 2.4, '#7a2f24');
  for (const side of [-1, 1]) { const f = W.site(Z.lip - 0.6, side * 12.6); cy(L, f.F, 0.05, 4.4, 0, 2.2, 0, 0xf4f2ea, 6); bx(L, f.F, 0.03, 0.7, 1.3, 0, 3.9, -0.7, 0xd8322a); staticCyl(f.x, f.y + 2.2, f.z, 0.06, 2.2, { kind: 'pole', name: 'MARKER FLAG' }); }
  // the lake
  const c = W.P(Z.lake, 0), yaw = -c.th;
  const wm = new T.MeshLambertMaterial({ color: 0x9fd0de, map: TX.water.clone(), transparent: true, opacity: 0.86 }); wm.map.repeat.set(7, 3); wm.map.needsUpdate = true;
  const g = new T.CircleGeometry(1, 32); g.rotateX(-Math.PI / 2);
  const wat = W.water = new T.Mesh(g, wm); wat.scale.set(LAKE.b * 0.985, 1, LAKE.a * 0.985); wat.position.set(c.x, LAKE.water, c.z); wat.rotation.y = yaw; scene.add(wat);
  W.pond = { x: c.x, z: c.z, rx: LAKE.b, rz: LAKE.a, water: LAKE.water };
  const jet = W.P(Z.lake, -15); W.jet = { x: jet.x, y: LAKE.water + 0.1, z: jet.z }; cy(L, null, 0.25, 0.3, jet.x, LAKE.water, jet.z, 0x8a8d92, 8);
  const r = rng(61);
  for (let i = 0; i < 26; i++) { const a = r() * TAU, k = 0.93 + r() * 0.1, sd = [Z.lake + Math.sin(a) * LAKE.a * k, Math.cos(a) * LAKE.b * k]; if (Math.abs(sd[1]) < 9) continue; const p = W.P(sd[0], sd[1]); for (let j = 0; j < 3; j++) bx(L, null, 0.05, 1.2 + r() * 0.8, 0.05, p.x + (r() - 0.5) * 0.6, LAKE.water + 0.5, p.z + (r() - 0.5) * 0.6, 0x5a7a3a, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); }
  sign(W.P(Z.lip - 16, -13.4), ['CASUAL WATER', 'NO RELIEF WHATSOEVER'], 2.3);
  sign(W.P(Z.land + 30, -13.2), ['PLEASE REPLACE', 'ALL DIVOTS'], 1.9, '#f4efe2');
  sign(W.P(Z.green1 - 13, 13), ['NO TROLLEYS', 'ON THE GREEN'], 1.9, '#f4efe2');
  pickup(W, 'sarnie', Z.lake + 2, 0, 7.4, 2.2);
  W.waterSound = p => clamp(1 - Math.hypot(p.x - c.x, p.z - c.z) / 34, 0, 1);
  // the record to beat, marked across the fairway where the Colonel's ball came down
  const rec = Z.lip + RECORD + 0.5, mark = sb('rg-one', 'mark');
  for (let d = -FAIR; d < FAIR; d += 2) mark.quad(xyz(W.P(rec - 0.22, d, 0.03)), xyz(W.P(rec - 0.22, d + 2, 0.03)), xyz(W.P(rec + 0.22, d + 2, 0.03)), xyz(W.P(rec + 0.22, d, 0.03)), 0xf7f4ea);
  sign(W.P(rec, -13.6), ['LONGEST DRIVE', RECORD + ' M · THE COLONEL · 1987'], 2.4);
  for (const m of [30, 35, 40, 45]) { const q = W.P(Z.lip + m + 0.5, 13.3); SIGNS.post('rg-signs', plainSign([m + ' M'], { w: 128, h: 64, bg: '#f4efe2', fg: '#1f2f55', border: '#1f2f55' }), q.x, q.y, q.z, -q.th, 1.1, 0.55, 0.5, 'YARDAGE BOARD'); }
  // the first green, at the bottom, with a flag that wants knocking over
  green(W, 'rg-one', Z.green1, 0, 9, [5, 2.4], 0xd8322a);
  bunker(W, 'rg-one', Z.green1 - 3, -14, 4.6); bunker(W, 'rg-one', Z.green1 + 5, 13, 4.2);
}

// ---------------- the 2nd: the gully ----------------
// a footbridge from rim to rim, for people who play the hole the long way
function footbridge(W, s) {
  // high enough over the rim that a trolley riding the bank goes under it
  const up = 1.7, p = W.site(s, 0, 0, Q.gullyDepth * valley(s) + up), L = sb('rg-gully' + Math.floor(s / 130), 'lam'), wood = sb('rg-gully' + Math.floor(s / 130), 'wood'), F = p.F, half = Q.gullyHalf + 1.2;
  bx(wood, F, half * 2, 0.16, 1.7, 0, 0, 0, 0xc9a675, 0, 0, 0, [10, 1]); staticBox(p.x, p.y, p.z, half, 0.08, 0.85, p.yaw, { kind: 'wall', name: 'FOOTBRIDGE' });
  for (const z of [-0.8, 0.8]) { bx(L, F, half * 2, 0.07, 0.07, 0, 1.0, z, 0x8a6a48); bx(L, F, half * 2, 0.05, 0.05, 0, 0.55, z, 0x8a6a48); for (let x = -half; x <= half + 0.01; x += half / 6) bx(L, F, 0.08, 1.05, 0.08, x, 0.5, z, 0x8a6a48); }
  for (const e of [-1, 1]) { // steps down to the path at each end, and a pair of legs into the bank
    bx(wood, F, 3.6, 0.14, 1.5, e * (half + 1.6), -up / 2 - 0.04, 0, 0xc9a675, 0, 0, -e * Math.atan2(up, 3.4), [3, 1]);
    const x = e * half * 0.62; seg(L, F, [x, 0, 0], [x * 1.12, -up - 0.3 - Q.gullyDepth * valley(s) * (1 - gullyWall(Math.abs(x) * 1.12)), 0], 0.1, 0x7a5a42, 6);
  }
}

function gully(scene, W) {
  const r = rng(202);
  sign(W.P(Z.gully0 - 9, 13.3), ['2nd · THE GULLY', '383 YDS · PAR 4 · LET GO'], 2.6);
  sign(W.P(Z.gully0 - 4, -13.3), ['SLOW PLAY WILL', 'NOT BE TOLERATED'], 2.0, '#7a2f24');
  for (const s of [392, 508]) footbridge(W, s);
  for (let s = Z.gully0 + 8; s < Z.gully1 - 6; s += 6.5) for (const side of [-1, 1]) {
    const skip = r() < 0.22, ds = r() * 3, dd = Q.gullyHalf + 1.3 + r() * 3.2, k = 0.8 + r() * 0.7; if (skip) continue;
    const p = W.P(s + ds, side * dd); gorse(sb('rg-gully' + Math.floor(s / 130), 'lam'), p.x, p.y, p.z, k, r);
  }
  // white stakes down both rims: out of bounds is anywhere you leave by air
  for (let s = Z.gully0 + 20; s < Z.gully1 - 26; s += 13) for (const side of [-1, 1]) { const p = W.P(s, side * (Q.gullyHalf + 0.5)); bx(sb('rg-gully' + Math.floor(s / 130), 'lam'), null, 0.07, 0.8, 0.07, p.x, p.y + 0.4, p.z, 0xf4f2ea); }
  pickup(W, 'cap', Z.gully0 + 58, -2.6, 1.0, 1.5);
  // the halfway hut, where the gully lets you out
  const hut = W.site(Z.gully1 + 16, 17.5, Math.PI / 2), H = sb('rg-three', 'lam');
  solid(sb('rg-three', 'wood'), hut.F, 5, 2.5, 3.6, 0, 1.25, 0, 0xd8cfa8, 'THE HALFWAY HUT'); H.add(GEO.prism, FM(hut.F, 0, 2.5, 0, 0, Math.PI / 2, 0, 4.2, 1.1, 5.6), 0x7a2f24);
  bx(H, hut.F, 2.4, 0.9, 0.1, 0, 1.55, -1.82, 0x2a2a2e); bx(H, hut.F, 2.8, 0.08, 0.45, 0, 1.05, -2.0, 0x8a6a48);
  board(hut.F, 0, 2.25, -1.86, 4.6, 0.42, plainSign(['HALFWAY HUT · BACON ROLLS · CASH ONLY'], { w: 512, h: 46, bg: '#f4efe2', fg: '#7a2f24', border: '#7a2f24' }), Math.PI);
  // a greenkeeper has left the mower where you come out
  const m = W.site(Z.gully1 + 9, -15, 0.7), L = sb('rg-three', 'lam');
  solid(L, m.F, 1.5, 0.6, 2.2, 0, 0.6, 0, 0x2f7a3a, 'RIDE-ON MOWER'); bx(L, m.F, 1.9, 0.25, 0.9, 0, 0.3, -1.4, 0xd8322a); bx(L, m.F, 0.6, 0.5, 0.6, 0, 1.15, 0.5, 0x1c1c1e); cy(L, m.F, 0.16, 0.03, 0, 1.25, -0.3, 0x1c1c1e, 8, -0.9);
  for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.8]) cy(L, m.F, z > 0 ? 0.36 : 0.24, 0.26, x, z > 0 ? 0.36 : 0.24, z, 0x1c1c1e, 8, 0, 0, Math.PI / 2);
}

// ---------------- the 3rd: the beach ----------------
function theBeach(scene, W) {
  const L = sb('rg-three', 'lam');
  green(W, 'rg-three', Z.green2, 0, 8, [0, -3], 0xf2c81f);
  bunker(W, 'rg-three', Z.green2 + 2, 13.6, 4);
  sign(W.P(Z.table - 12, -13.3), ['3rd · THE BEACH', 'CARRY THE BUNKER. OR DON’T.'], 2.6);
  // a rake, as required by the committee
  const rk = W.lie(Z.table + TAB.up + 4, 10.6, 0.6); seg(L, rk.F, [0, 0.06, -0.9], [0, 0.06, 0.9], 0.02, 0xc9a675, 4); bx(L, rk.F, 0.6, 0.04, 0.06, 0, 0.06, -0.9, 0x2f7a3a);
  sign(W.P(Z.table + TAB.up + 9, 13.2), ['PLEASE RAKE BUNKER', 'AFTER USE'], 1.6, '#f4efe2', 0.7);
  pickup(W, 'flask', Z.table + TAB.up + 7.5, 0, 2.5, 1.7);
  green(W, 'rg-three', Z.green3, 0, 8.5, [0, 1.8], 0xd8322a);
  bunker(W, 'rg-three', Z.green3 - 2, -13.5, 4.4);
}

// ---------------- the crazy golf: the loop ----------------
function crazyGolf(scene, W) {
  const L = sb('rg-crazy', 'lam');
  sign(W.P(Z.hill + 4, 13.3), ['CRAZY GOLF ↓', 'HOLE 19 · THE LOOP'], 2.4, '#b5241d');
  sign(W.P(Z.loop - 30, -14.5), ['MINIMUM SPEED', '30 MPH'], 1.8, '#b5241d');
  W.loop = loopTrack(scene, W, Z.loop, 0, { rBot: 14, rTop: 2.3, width: 3.6, shift: 4.2, camSide: -1, camDist: 16, name: 'THE LOOP', colors: [0xfff4e0, 0xe86a5c], runIn: RUN.in, reach: RUN.reach });
  // the run-in, in crazy golf carpet: anywhere on this and the loop has you. It narrows as the trolley is brought into line.
  const mark = sb('rg-crazy', 'mark'), wide = a => lerp(RUN.reach, 1.8, a / RUN.in), at = (a, d, lift) => xyz(W.P(Z.loop - RUN.in + a, d, lift));
  for (let a = 0; a < RUN.in; a++) {
    const w0 = wide(a), w1 = wide(a + 1);
    mark.quad(at(a, -w0, 0.03), at(a, w0, 0.03), at(a + 1, w1, 0.03), at(a + 1, -w1, 0.03), 0xb5241d);
    for (const e of [-1, 1]) { const l0 = e > 0 ? w0 - 0.3 : -w0, l1 = e > 0 ? w1 - 0.3 : -w1; mark.quad(at(a, l0, 0.045), at(a, l0 + 0.3, 0.045), at(a + 1, l1 + 0.3, 0.045), at(a + 1, l1, 0.045), 0xf7f4ea); }
  }
  for (let a = 1.5; a < RUN.in - 2; a += 3.4) for (const e of [-1, 1]) { // arrows up the middle of it
    const w = Math.min(1.5, wide(a) - 0.7);
    const A = at(a, e * w, 0.045), B = at(a + 0.55, e * w, 0.045), Cc = at(a + 1.75, 0, 0.045), D = at(a + 1.2, 0, 0.045);
    if (e > 0) mark.quad(D, A, B, Cc, 0xf7f4ea); else mark.quad(A, D, Cc, B, 0xf7f4ea);
  }
  for (const e of [-1, 1]) { const p = W.P(Z.loop - RUN.in - 0.4, e * (RUN.reach + 0.5)); for (let i = 0; i < 5; i++) bx(L, null, 0.1, 0.3, 0.1, p.x, p.y + 0.15 + i * 0.3, p.z, i % 2 ? 0xf4f2ea : 0xd8322a); }
  { const p = W.loop.rail.at(W.loop.rail.run + W.loop.len * 0.5, { p: new T.Vector3(), t: new T.Vector3(), n: new T.Vector3() }); W.pickups.push({ k: 'pint', x: p.p.x + p.n.x * 0.7, y: p.p.y + p.n.y * 0.7, z: p.p.z + p.n.z * 0.7, reach: 1.4 }); }
  // a windmill, because there has to be one (on the far side: the loop is filmed from the left)
  const wm = W.site(Z.loop + 22, 25, -0.7); cy(L, wm.F, 1.3, 4.4, 0, 2.2, 0, 0xf4efe2, 8, 0, 0, 0, 1.3); L.add(GEO.cone8, FM(wm.F, 0, 5.1, 0, 0, 0, 0, 1.6, 1.5, 1.6), 0xb5241d); bx(L, wm.F, 0.8, 1.5, 0.1, 0, 0.75, -1.3, 0x7a2f24);
  staticCyl(wm.x, wm.y + 2.2, wm.z, 1.3, 2.2, { kind: 'wall', name: 'WINDMILL' });
  const hold = new T.Group(); hold.position.copy(local(wm.F, 0, 4.2, -1.45)); hold.rotation.y = wm.yaw; scene.add(hold);
  const hub = new T.Group(); hold.add(hub); const sails = new Batch();
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4, cx = Math.cos(a), sy = Math.sin(a); sails.add(GEO.box, M(cx * 1.6, sy * 1.6, 0, 0, 0, a, 3.0, 0.12, 0.06), 0x8a6a48); sails.add(GEO.box, M(cx * 1.9 - sy * 0.35, sy * 1.9 + cx * 0.35, -0.02, 0, 0, a, 2.1, 0.6, 0.03), 0xf4efe2); }
  hub.add(new T.Mesh(sails.geometry(), mats().lam)); W.turbines.push(hub);
  // and a golf ball the size of a shed
  const gb = W.site(Z.loop + 5, 24.5); L.add(GEO.ico1, FM(gb.F, 0, 1.75, 0, 0.3, 0.5, 0, 1.4, 1.4, 1.4), 0xf8f8f4); L.add(GEO.cone8, FM(gb.F, 0, 0.3, 0, Math.PI, 0, 0, 0.5, 0.7, 0.5), 0xd8322a); staticCyl(gb.x, gb.y + 1.6, gb.z, 1.3, 1.6, { kind: 'wall', name: 'A VERY LARGE GOLF BALL' });
}

// ---------------- the caddy shack: where the trolley goes back ----------------
function shack(scene, W) {
  const L = sb('rg-shack', 'lam'), wood = sb('rg-shack', 'wood'), bay = W.site(Z.shack, 2);
  // open to the sky, so nothing comes between the camera and the trolley: a painted floor, a banner over the way in
  bx(sb('rg-shack', 'mark'), bay.F, 9.4, 0.012, 5.4, 0, 0.03, 0, 0xe9cf4a);
  // (high enough for the camera to follow the trolley under it)
  for (const x of [-5.3, 5.3]) solid(L, bay.F, 0.18, 5.6, 0.18, x, 2.8, 2.7, 0x1f2f55, 'TROLLEY PARK POST', 'pole');
  bx(L, bay.F, 10.78, 0.18, 0.18, 0, 5.52, 2.7, 0x1f2f55);
  board(bay.F, 0, 4.92, 2.81, 9.6, 0.96, plainSign(['TROLLEY PARK · RETURNS'], { w: 512, h: 52, bg: '#1f2f55', fg: '#f2e6b0', border: '#c9a675' }));
  W.finishes = [{ x: bay.x, y: bay.y, z: bay.z, hx: 4.6, hz: 2.6 }];
  for (const side of [-1, 1]) { // the ones already brought back, in a row either side
    for (let i = 0; i < 4; i++) { const p = local(bay.F, side * (6.3 + i * 0.7), 0.5, -0.4); bakeTrolley('caddy', frame(p.x, p.y, p.z, bay.yaw), L, null); }
    staticBox(...local(bay.F, side * 7.35, 0.6, -0.4).toArray(), 1.5, 0.6, 0.55, bay.yaw, { kind: 'wall', name: 'PARKED TROLLEYS' });
  }
  const sh = W.site(Z.shack - 3, 14, Math.PI / 2);
  solid(wood, sh.F, 7, 2.7, 4.6, 0, 1.35, 0, 0xc9a675, 'THE CADDY SHACK'); L.add(GEO.prism, FM(sh.F, 0, 2.7, 0, 0, Math.PI / 2, 0, 5.2, 1.3, 7.6), 0x3f7a55);
  bx(L, sh.F, 3, 1.1, 0.1, -1, 1.5, -2.32, 0x2a2a2e); bx(L, sh.F, 3.4, 0.1, 0.5, -1, 0.95, -2.5, 0x8a6a48);
  board(sh.F, 0, 2.42, -2.36, 6, 0.5, plainSign(['CADDYMASTER · NO REFUNDS'], { w: 512, h: 44, bg: '#f4efe2', fg: '#1f2f55', border: '#1f2f55' }), Math.PI);
  sign(W.P(Z.shack - 24, -13.2), ['TROLLEY RETURNS', 'STRAIGHT ON'], 2.2);
  buggy(W, 'rg-shack', Z.shack + 4, -9, 2.6);
  // the end of the course: a hedge, and the 19th beyond it
  hedgeLine(W, 'rg-shack', lineSD(W, [[Z.end, -34], [Z.end, 34]]), { h: 2.2, w: 1.6 });
  // and the 19th itself, over the hedge
  const pub = W.site(Z.end + 14, 0, 0), R = sb('rg-shack', 'render');
  bx(R, pub.F, 20, 6, 9, 0, 3, 0, 0xf4efe2); sb('rg-shack', 'tile').add(GEO.prism, FM(pub.F, 0, 6, 0, 0, Math.PI / 2, 0, 10, 3, 21), 0xffffff, [4, 6]);
  for (const x of [-7, -3.5, 3.5, 7]) bx(sb('rg-shack', 'glass'), pub.F, 1.6, 1.3, 0.08, x, 4.3, 4.53, 0xffffff);
  for (const x of [-6.5, 6.5]) bx(R, pub.F, 1.1, 2.6, 1.1, x, 8.2, 0, 0xb5704a);
  board(pub.F, 0, 3.05, 4.56, 11, 1.4, plainSign(['THE 19TH HOLE'], { w: 512, h: 66, bg: '#1f2f55', fg: '#f2e6b0', border: '#c9a675' }));
}

// ---------------- trees, rough, and everything beyond ----------------
function planting(scene, W) {
  const r = rng(77);
  for (let s = -40; s < Z.end + 8; s += 8.5) for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
    const d = side * (k ? 44 + r() * 20 : 27 + r() * 12), ss = s + r() * 8, big = 0.9 + r() * 0.7, piney = r() < 0.55, thin = r() < 0.25;
    if (ss < 34 && d > -40 && d < 40) continue; // the clubhouse and its car park
    if (lakeR(ss, d) < 1.25 || (k === 0 && thin) || (Math.abs(ss - Z.loop - 13) < 17 && d > 18 && d < 33)) continue; // the lake; the windmill
    const p = W.P(ss, d), B = sb((k ? 'bg-rgtrees' : 'rg-trees') + Math.floor((ss + 60) / 160), 'lam');
    if (piney) pine(B, p.x, p.y, p.z, big, r); else tree(B, p.x, p.y, p.z, big * 1.2, r);
    if (!k) staticCyl(p.x, p.y + 2, p.z, 0.22, 2, { kind: 'pole', name: 'TREE' });
  }
  // gorse in the rough
  for (let i = 0; i < 70; i++) { const s = 70 + r() * 800, d = (r() < 0.5 ? -1 : 1) * (14.5 + r() * 9), k = 0.7 + r() * 0.8; if (lakeR(s, d) < 1.2 || (s > Z.gully0 - 6 && s < Z.gully1 + 6) || Math.abs(s - Z.loop) < 40) continue; const p = W.P(s, d); gorse(sb('rg-trees' + Math.floor((s + 60) / 160), 'lam'), p.x, p.y, p.z, k, r); }
  // white stakes: beyond these it is out of bounds, and the committee will be writing to you
  for (let s = -36; s < Z.end; s += 22) for (const side of [-1, 1]) { const p = W.P(s, side * 63); sb('bg-rgtrees' + Math.floor((s + 60) / 160), 'lam').add(GEO.box, M(p.x, p.y + 0.55, p.z, 0, 0, 0, 0.1, 1.1, 0.1), 0xf7f4ea); }
  // hedges round the clubhouse end
  hedgeLine(W, 'rg-club', lineSD(W, [[Z.top, -46], [Z.top, 12.2]]), { h: 2.0, w: 1.4 }); hedgeLine(W, 'rg-club', lineSD(W, [[Z.top, 21.8], [Z.top, 46]]), { h: 2.0, w: 1.4 });
  hedgeLine(W, 'rg-club', lineSD(W, [[-30, 35], [28, 35]]), { h: 1.6, w: 1.1 });
}
function countryside(scene, W) {
  const n1 = vnoise(31), n2 = vnoise(47);
  // high ground inland to the right, falling away to the sea on the left
  const scape = (x, z) => {
    const base = ELEV(clamp(30 - z, -80, 960)), west = sstep(-140, -520, x), inland = sstep(120, 800, x);
    return lerp(base, -9, west) + inland * 70 + (14 * n1(x * 0.003, z * 0.003) + 5 * n2(x * 0.01, z * 0.01)) * (1 - west) + 30 * sstep(80, 400, z) * (1 - west);
  };
  buildFar(scene, W, { scape, edge: EDGE, cx: 20, cz: -380, fineX: 170, fineZ: 520, size: 3200 });
  const L = {}; hedgerows(W, { cx: 20, cz: -380, reach: 300, reachZ: 520, skip: (x, z) => W.locate(x, z, L).dist < EDGE + 18 || W.farH(x, z) < 6 });
  // the sea
  const sea = new T.Mesh(new T.PlaneGeometry(7000, 7000), new T.MeshLambertMaterial({ color: 0x4f8fb4 })); sea.rotation.x = -Math.PI / 2; sea.position.set(-3400, 1.2, -400); sea.userData.background = true; sea.name = 'sea'; scene.add(sea);
  hamlet(W, 420, -760, 26, 11, 120); church(W, 380, -690, 0.8);
  // the coast: a lighthouse on the point, and somebody else's better afternoon out on the water
  const B = sb('bg-town', 'lam'), lx = -420, lz = -560, ly = Math.max(1.2, W.farH(lx, lz));
  for (let i = 0; i < 4; i++) cy(B, null, 3.4 - i * 0.45, 6.5, lx, ly + 3.25 + i * 6.5, lz, i % 2 ? 0xc8322a : 0xf4f2ea, 8, 0, 0, 0, 3.4 - i * 0.45);
  cy(B, null, 2.1, 2.4, lx, ly + 27.2, lz, 0x2a2a2e, 8); cy(B, null, 1.5, 2.2, lx, ly + 27.3, lz, 0xfff1a8, 8); B.add(GEO.cone8, M(lx, ly + 29.9, lz, 0, 0, 0, 2.5, 2.6, 2.5), 0xc8322a);
  const rb = rng(9);
  for (let i = 0; i < 6; i++) { const x = -640 - rb() * 520, z = 150 - rb() * 1100, k = 2.2 + rb() * 1.6, yaw = rb() * 6; B.add(GEO.box, M(x, 1.7, z, 0, yaw, 0, 1.6 * k, 0.9 * k, 5 * k), 0xf4f2ea); B.add(GEO.prism, M(x, 1.9, z, 0, yaw, 0, 0.12 * k, 6.5 * k, 3.4 * k), pick(rb, [0xf7f4ea, 0xf7f4ea, 0xc8322a, 0x1f4f8a])); }
  turbines(scene, W, [[560, -300, 0.3], [640, -420, 1.4], [700, -560, 2.2]]);
}

// ---------------- things that happen ----------------
function update(W, dt, time) {
  const game = C.game, tr = C.trolley, p = tr.pos(), active = game.state === 'run' || game.state === 'push', K = W.keep;
  if (rideLoop(W.loop, tr) && active) { game.task('loop'); game.addCombo('LOOP THE LOOP', 1500, { trick: true }); for (let i = 0; i < 3; i++) C.fx.emit('confetti', p.x, p.y + 1, p.z, 0, 4, 0, 14, 5); C.audio.sfx('fanfare'); }
  if (time >= K.jetNext) { K.jetNext = time + 0.09; if ((W.jet.x - p.x) ** 2 + (W.jet.z - p.z) ** 2 < 150 ** 2) C.fx.emit('fountain', W.jet.x, W.jet.y, W.jet.z, 0, 7.5, 0, 5, 1.2); }
  if (!active) return;
  const L = W.locate(p.x, p.z, W.tmpL), air = tr.nWheels === 0 && !tr.rail;
  if (tr.speed() * 2.237 >= 50) game.task('fifty');
  // sand
  let sand = inBunker(L.s, L.d); if (!sand) for (const b of W.bunkers) if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 < b.r * b.r) { sand = true; break; }
  sand = sand && !air;
  if (sand && !K.sand) game.addCombo('IN THE BUNKER', 150);
  if (sand && tr.speed() > 3 && time >= K.sandNext) { K.sandNext = time + 0.06; C.fx.emit('sand', p.x, p.y - 0.35, p.z, 0, 2.4, 0, 3, 2.2); }
  K.sand = sand;
}

export function buildLinks(scene) {
  const route = makeRoute(tracePath(0, 30, PIECES), { step: 1.15, lead: 60, tail: 30, half: FAIR });
  Z.lip = route.rows.reduce((a, b) => Math.abs(b.s - 150) < Math.abs(a.s - 150) ? b : a).s + 0.01;
  const W = C.world = makeLand(route, height);
  Object.assign(W, { tmpL: {}, sections: Z, bunkers: [], keep: { jetNext: 0, sandNext: 0, sand: false } });
  buildSky(scene, W);
  W.sky.material.uniforms.top.value.setHex(0x5f9ad8); W.sky.material.uniforms.hor.value.setHex(0xdcebf2);
  SIGNS = new SignSheet(scene);
  buildRibbon(W, { ds: DS, surface, name: 'rg-land', rowsPerChunk: 30, group: 2, detail });
  countryside(scene, W);
  clubhouse(scene, W); theDrop(scene, W); gully(scene, W); theBeach(scene, W); crazyGolf(scene, W); shack(scene, W); planting(scene, W);
  SIGNS.finish(); SIGNS = null;
  const q = {};
  W.surfaceDrag = (x, z) => {
    const L = W.locate(x, z, q), ad = Math.abs(L.d); if (inBunker(L.s, L.d)) return 0.3;
    for (const b of W.bunkers) if ((x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return 0.3;
    return ad < FAIR || L.s < 45 ? 0 : ad < 22 ? 0.03 : 0.07;
  };
  W.fellOff = (p, L) => p.y < W.h(L.s, L.d) - 4 || Math.abs(L.d) > EDGE - 3 || L.s < -52 || L.s > W.total + 20;
  W.reset = () => { Object.assign(W.keep, { sand: false, jetNext: 0, sandNext: 0 }); W.loop.finished = false; };
  // off the bank, over the water and down the other side: how far?
  const from = {}, to = {};
  W.onLand = (a, dist, p) => {
    if (Math.abs(W.locate(a.x0, a.z0, from).s - Z.lip) > 7 || W.locate(p.x, p.z, to).s < Z.lake + LAKE.a) return;
    C.game.addCombo('WATER CARRIED', 600, { trick: true });
    // rounded the same way as the distance the player is shown
    if (Math.round(dist) >= RECORD) { C.game.task('drive'); C.game.addCombo('NEW CLUB RECORD', 1000, { trick: true }); C.audio.sfx('fanfare'); }
  };
  W.update = (dt, time) => update(W, dt, time);
}
