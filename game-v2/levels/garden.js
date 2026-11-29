import { C } from '../core.js?v=squeezebox';
import { Batch, GEO, M, FM, frame, bx, cy, seg, clamp, lerp, sstep, rng, pick, vnoise, TAU } from '../util.js?v=squeezebox';
import { buildSky, mats, sb, staticBox, staticCyl } from '../terrain.js?v=squeezebox';
import { addRamp } from '../course.js?v=squeezebox';
import { plainSign, fascia, TX } from '../textures.js?v=squeezebox';
import { bakeTrolley } from '../models.js?v=squeezebox';
import { pchip, tracePath, makeRoute, makeLand, buildRibbon, buildFar, hedgerows, tree, conifer, sheep, pylon, hamlet, church, turbines, hedgeLine, fenceLine, railLine, lineSD, parkCar, solid, local, SignSheet } from '../land.js?v=squeezebox';

// GREEN FINGERS GARDEN CENTRE: a real hillside above Grumbleton. Car park and shop at the top, then the
// outdoor plants, the rockery (rollers), the glasshouse, the big bank with the decking display (a ski jump
// over the koi pond), the Christmas trees and the café and tills at the bottom.
const T = C.T, HALF = 2.85;
// the centre line: [length, turn]. Bends in the quiet bits; everything you jump is on a straight.
const PIECES = [[56, 0], [28, 14], [66, -21], [218, 0], [30, 6], [180, 0]];
const Q = Object.assign({ rockA: 0.3, rockL: 12, rockN: 4, tabH: 1.8, tabUp: 9, tabTop: 13, tabDown: 13 }, typeof window !== 'undefined' && window.LABQ || {});
// where things are along the route (metres from the top)
const Z = { top: -13, park: 50, gate: 54, plants: 84, rock: 156, rockN: Q.rockN, rockL: Q.rockL, glass: 219, glassEnd: 261, bank: 266, lip: 318, lipLen: 9, lipH: 1.75, pond: 324.3, land: 330, snow0: 398, snow1: 452, cafe: 458, bay: 494, end: 524 };
const TAB = { s: 412, up: Q.tabUp, top: Q.tabTop, down: Q.tabDown, h: Q.tabH };
const FENCE = 32, EDGE = 56;
const ELEV = pchip([-60, 0, 50, 58, 82, 150, 205, 215, 262, 266, 300, 303, 318, 330, 364, 368, 392, 446, 458, 505, 560, 640],
  [48, 48, 47.7, 47.5, 44.9, 40.1, 35.2, 34.9, 34.7, 34.3, 24.3, 24.1, 24.1, 24.0, 13.1, 12.8, 12.2, 8.9, 7.5, 7.0, 6.5, 4.5]);
const POND = { a: 3.9, b: 4.4, depth: 0.5 };
const pondR = (s, d) => Math.hypot((s - Z.pond) / POND.a, d / POND.b);
const rockEnd = () => Z.rock + Z.rockN * Z.rockL;
function table(s) {
  const u = s - TAB.s; if (u <= 0 || u >= TAB.up + TAB.top + TAB.down) return 0;
  if (u < TAB.up) return TAB.h * Math.pow(u / TAB.up, 1.8);
  return u < TAB.up + TAB.top ? TAB.h : TAB.h * (1 - sstep(0, 1, (u - TAB.up - TAB.top) / TAB.down));
}
function height(s, d) {
  const ad = Math.abs(d);
  let y = ELEV(s);
  // the rockery: four rollers down the middle
  if (s > Z.rock && s < rockEnd() && ad < 5.6) y += Q.rockA * (1 - Math.cos((s - Z.rock) * TAU / Z.rockL)) * (1 - sstep(3.05, 5.6, ad));
  // the sledge run: a snow tabletop. Fast enough and you clear the top and land on the far slope; too slow and you just roll over it.
  if (ad < 7) { const t = table(s); if (t) y += t * (1 - sstep(4.4, 7, ad)); }
  // the decking display: a curved lip the full width of the boardwalk, at the foot of the bank
  if (s > Z.lip - Z.lipLen && s <= Z.lip && ad < 3.05) y += Z.lipH * Math.pow((s - (Z.lip - Z.lipLen)) / Z.lipLen, 1.8) * (1 - sstep(2.85, 3.05, ad));
  // koi pond
  const pr = pondR(s, d); if (pr < 1) y -= POND.depth * (1 - sstep(0.55, 1, pr));
  // outside the fence the hill carries on: up to the left, falling away to the valley on the right
  if (d > FENCE + 2) y -= 0.1 * (d - FENCE - 2); else if (d < -FENCE - 2) y += 0.08 * (-d - FENCE - 2);
  return y;
}
const DS = [-56, -34, -27, -21, -16, -12, -9, -7, -5.6, -4.4, -3.05, -2.85, 0, 2.85, 3.05, 4.4, 5.6, 7, 9, 12, 16, 21, 27, 34, 56];
// where the ground has shape that needs every row of the mesh: the rollers, the bank and the jump, the sledge run
const detail = s => (s > Z.rock - 3 && s < rockEnd() + 3) || (s > Z.bank - 5 && s < Z.land + 42) || (s > TAB.s - 3 && s < TAB.s + TAB.up + TAB.top + TAB.down + 3);
const inPark = (s, d) => s > Z.top && s < Z.park + 0.5 && d > -27 && d < 11;
const onSnow = (s, d) => s > Z.snow0 && s < Z.snow1 && Math.abs(d) < 17;
const inRock = s => s > Z.rock - 4 && s < rockEnd() + 4;
const onTerrace = (s, d) => s > 300 && s < Z.land + 1 && Math.abs(d) < 9;
const onPatio = (s, d) => s > Z.cafe && s <= Z.end && Math.abs(d) < 15;
function surface(s, d) {
  const ad = Math.abs(d);
  if (s > -37 && s < -27) return { m: 'road', c: 0xffffff, u: 3 }; // the lane
  if (s >= -27 && s <= Z.top && ad < 5.6) return { m: 'tarmac', c: 0xf2efe6, u: 3 }; // the way in
  if (ad > FENCE || s < Z.top || s > Z.end) return { m: 'grass', c: (Math.floor(s / 37) + (d > 0 ? 1 : 0)) % 2 ? 0xb2bf7c : 0xa6b872, u: 3.2 };
  if (inPark(s, d)) return { m: 'tarmac', c: 0xf2efe6, u: 3 };
  if (pondR(s, d) < 0.92) return { m: 'dirt', c: 0x5d7f76 };
  // the boardwalk down the bank and the lip at the bottom of it
  if (s > Z.lip - Z.lipLen - 0.6 && s <= Z.lip + 1.2 && ad < 3.05) return s > Z.lip || ad > HALF ? { m: 'wood', c: 0x8a6a48 } : { m: 'deck', c: 0xffffff, u: 1.6 };
  if (s > Z.bank - 2 && s <= Z.lip && ad < HALF) return { m: 'deck', c: 0xffffff, u: 1.6 };
  if (onTerrace(s, d)) return { m: 'pave', c: ad < HALF ? 0xe8decc : 0xd6cab2 };
  if (s > Z.glass && s < Z.glassEnd && ad < 4.5) return { m: 'pave', c: ad < HALF ? 0xdcd6c8 : 0xc4beb0 };
  if (onPatio(s, d)) return { m: 'pave', c: ad < HALF ? 0xe8decc : 0xdacfb8 };
  if (inRock(s) && ad < 7) return { m: 'gravel', c: ad < HALF ? 0xffffff : 0xb9b3a3, u: 2.4 };
  if (s > TAB.s - 1.5 && s < TAB.s + TAB.up + TAB.top + TAB.down + 1.5 && ad < 7) return { m: 'render', c: ad < HALF ? 0xffffff : 0xeef2f6, u: 2.2 }; // the sledge run
  if (ad < HALF) return { m: 'pave', c: 0xe8decc };
  if (ad < 3.05) return { m: 'pave', c: 0xc9c2b2 };
  if (onSnow(s, d)) return { m: 'render', c: 0xffffff, u: 2.2 };
  return { m: 'grass', c: Math.floor((d + 60) / 2.3) % 2 ? 0xa9cc80 : 0x9cc274 };
}

const xyz = ({ x, y, z }) => [x, y, z];
let SIGNS = null; // every sign in the level on one sheet
function parkSign(scene, p, lines, width = 1.9, color = '#245b3c', post = 1.45) {
  SIGNS.post('gf-signs', plainSign(lines, { w: 256, h: 128, bg: color, fg: '#fff2ca', border: '#163b2a' }), p.x, p.y, p.z, -p.th, width, width / 2.25, post, lines[0]);
}
// a flat board in a local frame; ry 0 faces back up the hill (local +z), PI faces down it
function board(scene, F, x, y, z, w, h, tex, ry = 0) {
  const p = local(F, x, y, z); SIGNS.plate(tex, p.x, p.y, p.z, Math.atan2(F.elements[8], F.elements[10]) + ry, w, h);
}
const pickup = (W, k, s, d = 0, y = 0.94, reach = 1.17) => W.pickups.push({ k, ...W.P(s, d, y), reach });
function plants(B, F, x, y, z, tint, size = 0.8) {
  cy(B, F, size * 0.36, size * 0.32, x, y + size * 0.16, z, 0xae613d, 6);
  B.add(GEO.ico, FM(F, x, y + size * 0.52, z, 0, x * 3, 0, size * 0.44, size * 0.4, size * 0.44), 0x508046);
  B.add(GEO.ico, FM(F, x + size * 0.13, y + size * 0.76, z - size * 0.08, 0, 0, 0, size * 0.2, size * 0.17, size * 0.2), tint);
  B.add(GEO.ico, FM(F, x - size * 0.17, y + size * 0.68, z + size * 0.13, 0, 0, 0, size * 0.15, size * 0.13, size * 0.15), tint);
}
const BLOOM = [0xe46a8a, 0xf2d04b, 0xe9eef2, 0xb57ad8, 0xef8b3c, 0xde5a4a];

// ---------------- car park and shop ----------------
function carPark(scene, W) {
  const L = sb('gf-park', 'lam'), mark = sb('gf-park', 'mark'), r = rng(41);
  const start = W.P(11, 0); W.start = { x: start.x, y: start.y, z: start.z, yaw: -start.th };
  // bays either side of the aisle, and a back row on the left
  const line = (s, d0, d1) => { const a = W.P(s - 0.05, d0, 0.012), b = W.P(s - 0.05, d1, 0.012), c = W.P(s + 0.05, d1, 0.012), e = W.P(s + 0.05, d0, 0.012); mark.quad(xyz(a), xyz(b), xyz(c), xyz(e), 0xf1efe2); };
  const bay = k => 1.75 + 2.7 * k;
  for (let k = 0; k <= 17; k++) { const s = 0.4 + 2.7 * k; line(s, 3.9, 8.8); line(s, -8.8, -3.9); line(s, -21.5, -16.6); }
  const kinds = ['hatch', 'hatch', 'estate', 'hatch', 'van', 'estate'];
  const cars = [[1, 6.4, -1], [5, 6.4, -1], [10, 6.4, -1], [14, 6.4, -1], [6, -6.4, 1], [11, -6.4, 1], [16, -6.4, 1], [2, -19, 1], [8, -19, 1], [13, -19, 1]];
  for (const [k, d, turn] of cars) { const p = W.P(bay(k), d), kind = pick(r, kinds); parkCar(scene, W, kind, kind === 'van' ? 0xf2f2ee : null, Math.floor(r() * 1e6), p.x, p.z, -p.th + turn * Math.PI / 2 + (r() - 0.5) * 0.06, kind === 'van' ? 'WHITE VAN' : 'PARKED CAR'); }
  // trolley shelter with the flatbeds
  const sh = W.site(6.6, -6.3);
  for (const x of [-2.2, 2.2]) for (const z of [-2.4, 2.4]) solid(L, sh.F, 0.1, 2.1, 0.1, x, 1.05, z, 0x3a5040, 'TROLLEY SHELTER', 'pole');
  bx(L, sh.F, 4.9, 0.1, 5.4, 0, 2.15, 0, 0x35754b); bx(L, sh.F, 0.06, 0.5, 5.2, -2.24, 1.8, 0, 0x2c5f3e);
  board(scene, sh.F, 2.47, 1.82, 0, 2.4, 0.5, plainSign(['FLATBED TROLLEYS · £1'], { w: 256, h: 52, bg: '#245b3c', fg: '#fff2ca', border: '#163b2a' }), Math.PI / 2);
  for (const [x, z] of [[-1.3, 0.9], [-0.2, 0.9], [-1.3, -1.0]]) { const p = local(sh.F, x, 0.5, z); bakeTrolley('flatbed', frame(p.x, p.y, p.z, sh.yaw + Math.PI / 2), L, sb('gf-park', 'wire')); }
  // height barrier and the way in from the lane
  const inn = W.site(Z.top, 0);
  for (const x of [-4.2, 4.2]) solid(L, inn.F, 0.16, 2.5, 0.16, x, 1.25, 0, 0xf2c81f, 'HEIGHT BARRIER', 'pole');
  bx(L, inn.F, 8.6, 0.22, 0.22, 0, 2.45, 0, 0xf2c81f); for (let k = -3; k <= 3; k += 2) bx(L, inn.F, 0.5, 0.23, 0.23, k, 2.45, 0, 0x1c1c1e);
  solid(L, inn.F, 8.3, 0.1, 0.1, 0, 0.95, 0.5, 0xd8322a, 'CAR PARK BARRIER'); for (let k = -3; k <= 3; k += 2) bx(L, inn.F, 0.7, 0.105, 0.105, k, 0.95, 0.5, 0xf4f2ea);
  board(scene, inn.F, 0, 2.95, -0.02, 3.4, 0.5, plainSign(['MAX HEADROOM 2.1m'], { w: 320, h: 48, bg: '#f2c81f', fg: '#111', border: '#111' }), Math.PI);
  // bottle banks and a row of flags
  for (let k = 0; k < 3; k++) { const b = W.site(1.5 + k * 1.9, -24.6); solid(L, b.F, 1.5, 1.7, 1.5, 0, 0.85, 0, [0x2f7a3a, 0x8a5a2a, 0xe8e8e2][k], 'BOTTLE BANK'); cy(L, b.F, 0.16, 0.06, 0.76, 1.2, 0, 0x1c1c1e, 8, 0, 0, Math.PI / 2); }
  for (let k = 0; k < 4; k++) { const f = W.site(49.7, -24 + k * 6.2); cy(L, f.F, 0.05, 6, 0, 3, 0, 0xd8dade, 6); bx(L, f.F, 0.03, 0.95, 1.6, 0, 5.4, -0.85, [0x2f7a3a, 0xf2c81f, 0x2f7a3a, 0xf4f2ea][k]); staticCyl(f.x, f.y + 3, f.z, 0.06, 3, { kind: 'pole', name: 'FLAGPOLE' }); }
  // a pallet of compost with a plank up it: the first jump of the day
  const k = W.P(34, -1.5); addRamp(scene, k, k.th, 1.3, 3.0, 0.52, 'wood', 'COMPOST PALLET', 24);
  const pal = W.site(35.15, -1.5); for (let i = 0; i < 5; i++) bx(L, pal.F, 1.78 - i * 0.03, 0.1, 0.64, 0, 0.05 + i * 0.1, 0, i % 2 ? 0x719244 : 0x3f7a3c);
  bx(L, pal.F, 1.9, 0.12, 0.9, 0, -0.04, 0, 0xb08a5a);
  pickup(W, 'seed', 37.4, -1.5, 1.3);
  // the shop: brick and glass down the right-hand side
  const shop = W.site(24, 19.4), BR = sb('gf-park', 'brickY'), G = sb('gf-park', 'glass');
  solid(BR, shop.F, 16.4, 5.2, 40, 0, 2.6, 0, 0xd9c9a8, 'GREEN FINGERS');
  sb('gf-park', 'roof').add(GEO.prism, FM(shop.F, 0, 5.2, 0, 0, 0, 0, 17.4, 2.3, 41), 0x4f7f62, [5, 10]);
  bx(L, shop.F, 0.5, 1.15, 40.2, -8.3, 4.5, 0, 0x245b3c);
  for (let z = -17; z <= 17; z += 4.25) if (Math.abs(z) > 2.3) bx(G, shop.F, 0.08, 2.5, 3.5, -8.24, 1.75, z, 0xffffff, 0, 0, 0, [2, 1]);
  bx(L, shop.F, 0.1, 2.7, 3.4, -8.25, 1.35, 0, 0x2a3a34); bx(G, shop.F, 0.12, 2.4, 1.45, -8.27, 1.25, -0.8, 0xffffff); bx(G, shop.F, 0.12, 2.4, 1.45, -8.27, 1.25, 0.8, 0xffffff);
  board(scene, shop.F, -8.58, 4.5, 0, 15, 0.95, fascia('GREEN FINGERS', { w: 512, h: 64, size: 46, bg: '#245b3c', fg: '#fff2ca' }), -Math.PI / 2);
  board(scene, shop.F, -8.58, 4.5, 14.3, 9, 0.6, plainSign(['CAFÉ · PETS · AQUATICS · GNOMES'], { w: 512, h: 40, bg: '#245b3c', fg: '#ffe9a8', border: '#245b3c' }), -Math.PI / 2);
  // canopy over the door, with the things garden centres always put outside
  for (const z of [-4.5, 4.5]) solid(L, shop.F, 0.12, 2.9, 0.12, -10.6, 1.45, z, 0x3a5040, 'CANOPY POST', 'pole'); bx(L, shop.F, 2.6, 0.12, 9.6, -9.5, 2.95, 0, 0x35754b);
  for (let i = 0; i < 4; i++) { const z = -15.5 + i * 3.2; solid(L, shop.F, 0.9, 0.9, 1.1, -8.95, 0.45, z, i % 2 ? 0x3f7a3c : 0xc9a675, i % 2 ? 'COMPOST STACK' : 'LOGS'); }
  for (let i = 0; i < 3; i++) { const z = 7.5 + i * 2.6; cy(L, shop.F, 0.33, 0.55, -9.0, 0.62, z, 0x1c1c1e, 12); cy(L, shop.F, 0.36, 0.08, -9.0, 0.93, z, 0x3a3a40, 12); for (const q of [-0.2, 0.2]) cy(L, shop.F, 0.02, 0.36, -9.0 + q, 0.18, z + q, 0x3a3a40, 6); staticCyl(...local(shop.F, -9, 0.5, z).toArray(), 0.36, 0.5, { kind: 'wall', name: 'BARBECUE' }); }
  parkSign(scene, W.P(46.5, 9.6), ['OUTDOOR PLANTS', 'THIS WAY ↓'], 2.2);
}

// ---------------- the gate into the plant area ----------------
function gateway(scene, W) {
  const L = sb('gf-gate', 'lam'), g = W.site(Z.gate, 0);
  for (const x of [-3.5, 3.5]) solid(sb('gf-gate', 'wood'), g.F, 0.3, 3.5, 0.3, x, 1.75, 0, 0xb08a5a, 'GATE POST', 'pole');
  bx(sb('gf-gate', 'wood'), g.F, 7.8, 0.36, 0.36, 0, 3.55, 0, 0xb08a5a);
  board(scene, g.F, 0, 3.02, 0.2, 6.2, 0.7, plainSign(['OUTDOOR PLANT AREA'], { w: 512, h: 58, bg: '#245b3c', fg: '#fff2ca', border: '#163b2a' }));
  for (const x of [-3.5, 3.5]) for (let k = 0; k < 3; k++) plants(L, g.F, x + Math.sign(x) * (0.9 + k * 0.75), 0, 0.2, BLOOM[k + (x > 0 ? 3 : 0)], 0.95);
  fenceLine(W, 'gf-gate', lineSD(W, [[Z.gate, -FENCE], [Z.gate, -5.9]])); fenceLine(W, 'gf-gate', lineSD(W, [[Z.gate, 5.9], [Z.gate, FENCE]]));
  // banners down the ramp
  for (let k = 0; k < 4; k++) { const f = W.site(60 + k * 6, k % 2 ? 4.2 : -4.2); cy(L, f.F, 0.04, 3.6, 0, 1.8, 0, 0xd8dade, 6); bx(L, f.F, 0.03, 2.3, 0.62, 0, 2.35, -0.36, k % 2 ? 0xf2c81f : 0x2f7a3a); }
}

// ---------------- outdoor plants: benches to grind, pots to smash ----------------
function outdoor(scene, W) {
  const s0 = Z.plants, r = rng(903);
  for (let i = 0; i < 6; i++) {
    const s = s0 + 10 + Math.floor(i / 2) * 20, side = i % 2 ? -1 : 1, p = W.lie(s, side * 3.95), L = sb('gf-plants' + Math.floor(i / 2), 'lam'), grade = Math.tan(p.pitch);
    solid(L, p.F, 1.25, 0.12, 6.4, 0, 0.38, 0, 0x815a3b, 'PLANT BENCH', 'ground');
    for (const x of [-0.49, 0.49]) for (const z of [-2.85, 2.85]) bx(L, p.F, 0.1, 0.34, 0.12, x, 0.17, z, 0x4f583a);
    const railX = -side * 0.43; solid(L, p.F, 0.15, 0.06, 6.45, railX, 0.473, 0, 0xafb3a6, 'BENCH RAIL', 'ground');
    const lead = local(p.F, railX, 0, 4.4); addRamp(scene, lead, p.th, 0.83, 2.15, 0.45, 'wood', 'BENCH LEAD-IN', 21, grade);
    const rail = local(p.F, railX, 0.503, 0); W.grinds.push({ x: rail.x, z: rail.z, y: rail.y, fx: Math.sin(p.th), fz: -Math.cos(p.th), half: 3.1, grade });
    for (let n = -2; n < 3; n++) { plants(L, p.F, side * 0.2, 0.44, n * 1.14, pick(r, BLOOM), 0.75); bx(L, p.F, 0.028, 0.12, 0.24, -side * 0.63, 0.4, n * 1.14, 0xf7ebce); }
  }
  for (let i = 0; i < 9; i++) { const p = W.P(s0 + 6 + i * 6.6, i % 2 ? -0.9 : 0.9, 0.22); W.dyn.push({ type: 'pot', ...p, yaw: 0 }); }
  // beds of stock behind the benches, and two hanging-basket arches over the path
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const p = W.lie(s0 + 6 + i * 12.5, side * 7.6), B = sb('gf-plants' + Math.floor(i / 2), 'lam');
    solid(B, p.F, 2.3, 0.3, 7, 0, 0.15, 0, 0x7c6242, 'PLANT BED');
    for (let j = 0; j < 6; j++) plants(B, p.F, j % 2 ? -0.55 : 0.5, 0.3, -2.4 + Math.floor(j / 2) * 2.4, pick(r, BLOOM), 1.1);
  }
  for (const s of [s0 + 20, s0 + 60]) {
    const p = W.site(s, 0), B = sb('gf-plants1', 'lam');
    for (const x of [-3.45, 3.45]) { cy(B, p.F, 0.06, 3.3, x, 1.65, 0, 0x2f4a3a, 6); staticCyl(...xyz(W.P(s, x, 1.65)), 0.07, 1.65, { kind: 'pole', name: 'ARCH POST' }); }
    bx(B, p.F, 7.0, 0.1, 0.1, 0, 3.3, 0, 0x2f4a3a);
    for (const x of [-2, 0, 2]) { seg(B, p.F, [x, 3.3, 0], [x, 2.78, 0], 0.012, 0x333333, 4); plants(B, p.F, x, 2.45, 0, pick(r, BLOOM), 0.55); }
  }
  // polytunnels along the left, the way every garden centre has them
  const poly = new T.MeshLambertMaterial({ color: 0xf2f4ee, transparent: true, opacity: 0.82, side: T.DoubleSide });
  for (const d of [-15.5, -23.5]) {
    const p = W.site(s0 + 34, d), pitch = Math.atan2(W.P(s0 + 54, d).y - W.P(s0 + 14, d).y, 40);
    const g = new T.CylinderGeometry(3.2, 3.2, 42, 14, 1, true, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2);
    const m = new T.Mesh(g, poly); m.position.set(p.x, p.y - 0.1, p.z); m.rotation.set(pitch, p.yaw, 0, 'YXZ'); scene.add(m);
    const F = frame(p.x, p.y, p.z, p.yaw, pitch), B = sb('gf-plants1', 'lam');
    for (let z = -21; z <= 21; z += 7) for (let a = 0; a < 7; a++) { const a0 = a * Math.PI / 7, a1 = (a + 1) * Math.PI / 7; seg(B, F, [Math.cos(a0) * 3.22, Math.sin(a0) * 3.22, z], [Math.cos(a1) * 3.22, Math.sin(a1) * 3.22, z], 0.035, 0xb9bcc2, 4); }
    for (const z of [-21, 21]) { bx(B, F, 0.08, 2.2, 0.08, -1, 1.1, z, 0xb9bcc2); bx(B, F, 0.08, 2.2, 0.08, 1, 1.1, z, 0xb9bcc2); bx(B, F, 2.08, 0.08, 0.08, 0, 2.2, z, 0xb9bcc2); }
    staticBox(p.x, p.y + 1.3, p.z, 2.9, 1.5, 21, p.yaw, { kind: 'wall', name: 'POLYTUNNEL' }, pitch);
  }
  parkSign(scene, W.P(s0 + 1, -3.9), ['OUTDOOR PLANTS', 'BEDDING 3 FOR £6'], 2.65);
  parkSign(scene, W.P(s0 + 39, 4.5), ['POTS & PLANTERS', 'MIND THE TERRACOTTA'], 2.3);
  pickup(W, 'potPlant', s0 + 20, 0, 1.0);
}

// ---------------- the rockery: four rollers with boulders down both sides ----------------
function rockery(scene, W) {
  const r = rng(77), end = rockEnd();
  parkSign(scene, W.P(Z.rock - 7, -4.2), ['ALPINE & ROCKERY', 'PLEASE KEEP OFF'], 2.5);
  for (let s = Z.rock - 2; s < end + 3; s += 2.6) for (const side of [-1, 1]) {
    const d = side * (5.9 + r() * 2.4), p = W.P(s + r() * 1.5, d), k = 0.5 + r() * 0.75, B = sb('gf-rock' + (s < Z.rock + 22 ? 0 : 1), 'lam');
    B.add(GEO.ico, M(p.x, p.y + k * 0.3, p.z, r(), r() * 3, r(), k * 1.1, k * 0.75, k), pick(r, [0x8f8e86, 0x9d9a8e, 0x7f7e78, 0xa7a294]));
    if (k > 0.85) staticCyl(p.x, p.y + k * 0.3, p.z, k * 0.8, k * 0.45, { kind: 'wall', name: 'BOULDER' });
    if (r() < 0.6) { const q = W.P(s + r() * 2, side * (5 + r() * 3.6)); B.add(GEO.ico, M(q.x, q.y + 0.16, q.z, 0, r() * 3, 0, 0.36, 0.22, 0.36), pick(r, [0xb57ad8, 0xe46a8a, 0x6a9a48, 0xf2d04b])); }
  }
  for (const s of [Z.rock - 3, end + 2]) for (const side of [-1, 1]) { const p = W.P(s, side * 9.5); conifer(sb('gf-rock0', 'lam'), p.x, p.y, p.z, 1.3, 0x3f6f4a); }
  // builders' bags of gravel and slabs down the left, fence panels down the right
  for (let i = 0; i < 5; i++) { const p = W.lie(Z.rock + 4 + i * 9, -13.5), B = sb('gf-rock1', 'lam'); solid(B, p.F, 1.1, 1.0, 1.1, 0, 0.5, 0, 0xe9e4d4, 'BULK BAG'); bx(B, p.F, 0.9, 0.12, 0.9, 0, 1.02, 0, pick(r, [0xb9ab8e, 0x8f8e86, 0xcdbf9f])); solid(B, p.F, 1.2, 0.5 + (i % 3) * 0.25, 0.9, 2.6, 0.25 + (i % 3) * 0.12, 0, 0xb0aea6, 'PAVING SLABS'); }
  for (let i = 0; i < 6; i++) { const p = W.lie(Z.rock + 2 + i * 7.5, 12.5, 0.5), B = sb('gf-rock1', 'wood'); solid(B, p.F, 1.8, 1.8, 0.08, 0, 0.9, 0, pick(r, [0xc9a675, 0xb08a5a, 0x9b7148]), 'FENCE PANEL'); }
  parkSign(scene, W.P(Z.rock + 30, 9.6), ['FENCING · TRELLIS', 'PAVING · GRAVEL'], 2.3, '#5a4630');
  pickup(W, 'gnome', Z.rock + 1.5 * Z.rockL + 2, 0, 1.5, 1.5);
}

// ---------------- the glasshouse: straight through, and out through the end wall ----------------
function glasshouse(scene, W) {
  const s0 = Z.glass + 1.5, len = Z.glassEnd - Z.glass - 3, mid = W.site(s0 + len / 2, 0), F = mid.F, st = sb('gf-glass', 'lam'), w = 4.4, eave = 2.9, ridge = 4.3, white = 0xf1f1ea;
  const glass = new T.MeshLambertMaterial({ color: 0xbfe6d8, transparent: true, opacity: 0.34, side: T.DoubleSide, depthWrite: false }), GB = new Batch();
  const lp = (x, y, z) => local(F, x, y, z).toArray();
  for (let z = -len / 2; z <= len / 2 + 0.01; z += len / 10) {
    for (const x of [-w, w]) { solid(st, F, 0.12, eave, 0.12, x, eave / 2, z, white, 'GLASSHOUSE FRAME', 'pole'); seg(st, F, [x, eave, z], [0, ridge, z], 0.05, white, 3); }
    if (z + len / 10 > len / 2 + 0.01) continue;
    const z1 = z + len / 10;
    for (const x of [-w, w]) {
      GB.quad(lp(x, 0.5, z), lp(x, 0.5, z1), lp(x, eave, z1), lp(x, eave, z), 0xffffff);
      GB.quad(lp(x, eave, z), lp(x, eave, z1), lp(0, ridge, z1), lp(0, ridge, z), 0xffffff);
      bx(st, F, 0.1, 0.5, len / 10, x, 0.25, (z + z1) / 2, 0xb9b3a3); seg(st, F, [x, eave, z], [x, eave, z1], 0.05, white, 3); seg(st, F, [x, 1.6, z], [x, 1.6, z1], 0.03, white, 3);
    }
    seg(st, F, [0, ridge, z], [0, ridge, z1], 0.06, white, 3);
  }
  for (const x of [-w, w]) staticBox(...lp(x, 0.25, 0), 0.06, 0.25, len / 2, mid.yaw, { kind: 'wall', name: 'GLASSHOUSE WALL' });
  // staging down both sides: tomatoes, cacti, things with labels
  const r = rng(12);
  for (const x of [-3.6, 3.6]) {
    bx(st, F, 1.3, 0.08, len - 3, x, 0.79, 0, 0x8a8f86); for (let z = -len / 2 + 2; z < len / 2 - 1.5; z += 3.5) for (const q of [-0.55, 0.55]) bx(st, F, 0.06, 0.75, 0.06, x + q, 0.375, z, 0x6c716a);
    staticBox(...lp(x, 0.415, 0), 0.65, 0.415, (len - 3) / 2, mid.yaw, { kind: 'wall', name: 'STAGING' });
    for (let z = -len / 2 + 2.5; z < len / 2 - 2; z += 1.9) plants(st, F, x + (r() - 0.5) * 0.5, 0.83, z, pick(r, [0xd8482e, 0xf2d04b, 0x6a9a48, 0xe46a8a]), 0.5 + r() * 0.3);
  }
  // three walls of glass across the aisle, four panes each. Hold the middle and you take two at a time.
  for (const k of [0.36, 0.68, 1]) {
    const z = len / 2 - len * k;
    for (let n = 0; n < 4; n++) { const p = W.P(s0 + len * k, -2.175 + n * 1.45, 1.08); W.dyn.push({ type: 'pane', ...p, yaw: -p.th, w: 1.45 }); }
    for (const x of [-2.93, 2.93]) bx(st, F, 0.07, 2.2, 0.07, x, 1.1, z, white);
    bx(st, F, 2 * w, 0.07, 0.07, 0, 2.2, z, white);
    for (const x of [-1, 1]) GB.quad(lp(x * 2.93, 0, z), lp(x * w, 0, z), lp(x * w, 2.2, z), lp(x * 2.93, 2.2, z), 0xffffff);
    GB.quad(lp(-w, 2.2, z), lp(w, 2.2, z), lp(w, eave, z), lp(-w, eave, z), 0xffffff);
    GB.add(new T.BufferGeometry().setFromPoints([new T.Vector3(...lp(-w, eave, z)), new T.Vector3(...lp(w, eave, z)), new T.Vector3(...lp(0, ridge, z))]).setIndex([0, 1, 2]), null, 0xffffff);
  }
  scene.add(GB.mesh(glass, [false, false]));
  board(scene, F, 0, 2.55, len / 2 + 0.07, 8.7, 0.5, plainSign(['GLASSHOUSE · PLEASE SHUT THE DOOR'], { w: 512, h: 30, bg: '#f1f1ea', fg: '#245b3c', border: '#f1f1ea' }));
  seg(st, F, [-w, eave, len / 2], [w, eave, len / 2], 0.06, white); bx(st, F, 2 * w, 0.07, 0.07, 0, 2.25, len / 2, white);
}

// ---------------- the big bank: boardwalk, decking lip, koi pond, landing ----------------
function megaDeck(scene, W) {
  const L = sb('gf-deck', 'lam');
  parkSign(scene, W.P(Z.bank - 4, -4.3), ['DECKING DISPLAY', 'NOT A RAMP'], 2.5, '#5a4630');
  parkSign(scene, W.P(Z.bank - 4, 4.3), ['WATER GARDENS', 'STEEP BANK ↓'], 2.3);
  // handrails down the boardwalk
  for (const side of [-1, 1]) railLine(W, 'gf-deck', lineSD(W, [[Z.bank + 3, side * 3.3], [Z.bank + 14, side * 3.3], [Z.bank + 25, side * 3.3]]), { h: 0.95, color: 0xb08a5a, name: 'HANDRAIL' });
  for (const side of [-1, 1]) { const f = W.site(Z.lip - 0.5, side * 4.2); cy(L, f.F, 0.05, 5, 0, 2.5, 0, 0xd8dade, 6); bx(L, f.F, 0.03, 2.6, 0.8, 0, 3.6, -0.45, 0xd8322a); bx(L, f.F, 0.035, 0.5, 0.82, 0, 3.6, -0.45, 0xf4f2ea); staticCyl(f.x, f.y + 2.5, f.z, 0.06, 2.5, { kind: 'pole', name: 'SALE FLAG' }); }
  // the pond
  const c = W.P(Z.pond, 0), base = ELEV(Z.pond), water = base - 0.13, yaw = -c.th;
  const wm = new T.MeshLambertMaterial({ color: 0x79b3a8, map: TX.water.clone(), transparent: true, opacity: 0.8 }); wm.map.repeat.set(2.2, 2.2); wm.map.needsUpdate = true;
  const g = new T.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2);
  const wat = W.water = new T.Mesh(g, wm); wat.scale.set(POND.b * 0.97, 1, POND.a * 0.97); wat.position.set(c.x, water, c.z); wat.rotation.y = yaw; scene.add(wat);
  const rim = new T.RingGeometry(0.93, 1.12, 28); rim.rotateX(-Math.PI / 2); const rm = new T.Mesh(rim, new T.MeshLambertMaterial({ color: 0xb8b29a })); rm.scale.set(POND.b, 1, POND.a); rm.position.set(c.x, base + 0.02, c.z); rm.rotation.y = yaw; scene.add(rm);
  W.koi = { x: c.x, z: c.z, yaw, water, scattered: false, t0: 0, in: false, over: false, splash: { x: c.x, z: c.z, rx: POND.b, rz: POND.a, water } }; W.fish = [];
  const r = rng(807), orange = [0xfba05b, 0xfbede2, 0xf37324, 0xffd3a2];
  for (let i = 0; i < 9; i++) {
    const b = new Batch(), size = 0.8 + r() * 0.4;
    b.add(GEO.ico, M(0, 0, 0, 0, 0, 0, 0.16 * size, 0.09, 0.39 * size), orange[i % 4]); b.add(GEO.ico, M(0, 0, 0.31 * size, 0, 0, 0, 0.2 * size, 0.07, 0.16 * size), 0xeb7131);
    const mesh = new T.Mesh(b.geometry(), mats().lam); mesh.userData.animated = true; scene.add(mesh); W.fish.push({ mesh, phase: r() * TAU, ring: 0.2 + r() * 0.5 });
  }
  // fountains either side and the one nobody buys
  W.fountains = [];
  for (const d of [-6.6, 6.6]) { const p = W.site(Z.pond, d); solid(L, p.F, 1.3, 0.7, 1.3, 0, 0.35, 0, 0x8b9a92, 'FOUNTAIN'); for (const [h, rad] of [[0.8, 0.6], [1.25, 0.44], [1.65, 0.3]]) cy(L, p.F, rad, 0.13, 0, h, 0, 0xc5d3c5, 12); cy(L, p.F, 0.12, 1.1, 0, 1.2, 0, 0xb1c1b7, 8); W.fountains.push({ x: p.x, y: p.y + 1.75, z: p.z }); }
  parkSign(scene, W.P(Z.pond + 3, 8.2), ['£899', 'DELUXE CASCADE'], 1.4);
  W.waterSound = p => clamp(1 - Math.hypot(p.x - c.x, p.z - c.z) / 16, 0, 1);
  pickup(W, 'fishFood', Z.pond + 0.5, 0, 3.6, 1.6);
  // rolls of turf stacked down the landing bank, well out of the way
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    const p = W.lie(Z.land + 8 + k * 9, side * 9.5);
    for (const [y, z, col] of [[0.28, -0.3, 0x5f8a3e], [0.28, 0.3, 0x5f8a3e], [0.76, 0, 0x6f9b48]]) { cy(L, p.F, 0.28, 1.3, 0, y, z, col, 8, 0, 0, Math.PI / 2); cy(L, p.F, 0.2, 1.32, 0, y, z, 0x7a5a3a, 8, 0, 0, Math.PI / 2); }
    solid(L, p.F, 1.5, 0.1, 1.3, 0, 0.02, 0, 0xb08a5a, 'ROLLS OF TURF'); staticBox(...local(p.F, 0, 0.5, 0).toArray(), 0.65, 0.5, 0.6, p.yaw, { kind: 'wall', name: 'ROLLS OF TURF' }, p.pitch, p.roll);
  }
  parkSign(scene, W.P(Z.land + 3, -7.4), ['TURF', 'FRESH TODAY'], 1.5);
}

// ---------------- Christmas: trees, Santa, the sleigh ----------------
function santaModel() {
  const B = new Batch();
  B.add(GEO.sph, M(0, -0.19, 0, 0, 0, 0, 0.66, 0.73, 0.48), 0xc52f39); B.add(GEO.sph, M(0, 0.52, 0, 0, 0, 0, 0.38, 0.34, 0.36), 0xebbf9c);
  B.add(GEO.sph, M(0, 0.4, 0.22, 0, 0, 0, 0.36, 0.24, 0.24), 0xf6efe0); B.add(GEO.cone12, M(0.04, 0.93, 0, 0, 0, -0.22, 0.4, 0.56, 0.4), 0xc62c38); B.add(GEO.sph, M(0.14, 1.22, 0, 0, 0, 0, 0.125, 0.125, 0.125), 0xf5f0e5);
  for (const side of [-1, 1]) { B.add(GEO.sph, M(side * 0.53, -0.1, 0.06, 0, 0, side * 0.58, 0.22, 0.47, 0.23), 0xcb3843); B.add(GEO.sph, M(side * 0.29, -1.02, 0.12, 0, 0, 0, 0.25, 0.2, 0.34), 0x302d33); B.add(GEO.sph, M(side * 0.14, 0.59, 0.325, 0, 0, 0, 0.035, 0.047, 0.022), 0x292631); }
  cy(B, null, 0.61, 0.13, 0, -0.35, 0, 0x312d32, 12, 0, 0, 0, 0.5); bx(B, null, 0.18, 0.16, 0.05, 0, -0.35, 0.49, 0xf2c251);
  return B.mesh(mats().lam);
}
function christmas(scene, W) {
  const s0 = Z.snow0, B = sb('gf-xmas', 'lam'), lights = new Batch(), r = rng(1225), top = TAB.s + TAB.up, grotto = s0 + 7;
  parkSign(scene, W.P(s0 - 9, -3.9), ['CHRISTMAS TREES', 'NORDMANN · FROM £35'], 2.6, '#772c35');
  parkSign(scene, W.P(TAB.s - 3, 7.6), ['SLEDGE RUN', 'STRICTLY NO TROLLEYS'], 2.3, '#772c35');
  for (let s = s0 + 2; s < Z.snow1 - 2; s += 4.4) for (const side of [-1, 1]) for (const d of [8, 11, 14]) {
    const jig = r() * 1.4, off = r() * 0.8, k = 0.95 + r() * 0.7, on = r() < 0.45;
    if (d < 13 && s < s0 + 16) continue; // room for the grotto on one side and the sleigh on the other
    const p = W.P(s + jig, side * (d + off));
    conifer(sb('gf-xmas' + (s < s0 + 27 ? 0 : 1), 'lam'), p.x, p.y, p.z, k, pick(r, [0x2f5a34, 0x34653a, 0x2a5230]));
    if (d < 9) staticCyl(p.x, p.y + 0.9, p.z, 0.3, 0.9, { kind: 'pole', name: 'CHRISTMAS TREE' });
    if (on) for (let n = 0; n < 5; n++) lights.add(GEO.ico, M(p.x + Math.cos(n * 2.4) * (0.75 - n * 0.12) * k, p.y + (0.9 + n * 0.5) * k, p.z + Math.sin(n * 2.4) * (0.75 - n * 0.12) * k, 0, 0, 0, 0.07, 0.07, 0.07), [0xffe989, 0xff6b6b, 0x95edaf, 0x8ac6ff][n % 4]);
  }
  // Santa's sleigh and a team of log reindeer, parked beside the run
  const reindeer = (s, d) => {
    const p = W.site(s, d);
    B.add(GEO.ico, FM(p.F, 0, 0.73, 0, 0, 0, 0, 0.36, 0.36, 0.67), 0xa38152); seg(B, p.F, [0, 0.79, -0.36], [0, 1.32, -0.65], 0.115, 0xbc9963); B.add(GEO.ico, FM(p.F, 0, 1.35, -0.77, 0, 0, 0, 0.19, 0.19, 0.29), 0xbc9963);
    for (const a of [-1, 1]) { for (const z of [-0.39, 0.39]) seg(B, p.F, [a * 0.19, 0.7, z], [a * 0.22, 0.08, z + 0.08], 0.05, 0x806544); seg(B, p.F, [a * 0.12, 1.41, -0.71], [a * 0.29, 1.77, -0.57], 0.033, 0x8f7250); seg(B, p.F, [a * 0.22, 1.63, -0.62], [a * 0.31, 1.68, -0.84], 0.023, 0x8f7250); }
    lights.add(GEO.ico, FM(p.F, 0, 1.32, -1, 0, 0, 0, 0.1, 0.085, 0.09), 0xf65154);
    staticBox(p.x, p.y + 0.61, p.z, 0.32, 0.4, 0.6, p.yaw, { kind: 'wall', name: 'LOG REINDEER' });
  };
  const sl = W.site(s0 + 4.5, -9.4), sf = sl.F;
  solid(B, sf, 1.25, 0.5, 2.1, 0, 0.55, 0, 0xb23338, 'SANTA’S SLEIGH'); bx(B, sf, 1.25, 0.75, 0.14, 0, 1.1, 1.0, 0xb23338); bx(B, sf, 1.25, 0.4, 0.14, 0, 0.95, -1.05, 0xb23338, -0.4);
  bx(B, sf, 1.05, 0.16, 0.6, 0, 0.84, 0.5, 0x2f7a3a); B.add(GEO.ico, FM(sf, 0.1, 1.15, -0.2, 0, 0.6, 0, 0.45, 0.5, 0.45), 0x8a5a2a);
  for (const x of [-0.6, 0.6]) { seg(B, sf, [x, 0.1, 1.2], [x, 0.1, -1.3], 0.06, 0xe3b653, 8); seg(B, sf, [x, 0.1, -1.3], [x, 0.5, -1.75], 0.06, 0xe3b653, 8); for (const z of [-0.7, 0.7]) seg(B, sf, [x, 0.1, z], [x * 0.9, 0.34, z], 0.04, 0xe3b653); }
  reindeer(s0 + 8.4, -9.4); reindeer(s0 + 11, -9.4); seg(B, sf, [0, 0.75, -1.1], [0, 0.85, -7.2], 0.02, 0x5a4530, 4);
  // the grotto, door facing the path
  const g = W.site(grotto, 11, Math.PI / 2);
  solid(sb('gf-xmas', 'wood'), g.F, 3.4, 2.3, 2.8, 0, 1.15, 0, 0xb08a5a, 'SANTA’S GROTTO'); B.add(GEO.prism, FM(g.F, 0, 2.3, 0, 0, 0, 0, 3.8, 1.1, 3.1), 0xf4f2ea); bx(B, g.F, 0.9, 1.8, 0.06, 0, 0.9, -1.42, 0xb23338);
  board(scene, g.F, 0, 2.05, -1.46, 2.6, 0.42, plainSign(['SANTA’S GROTTO'], { w: 256, h: 42, bg: '#772c35', fg: '#fff2ca', border: '#f2c251' }), Math.PI);
  scene.add(lights.mesh(new T.MeshBasicMaterial({ vertexColors: true }), [false, false]));
  // the inflatable Santa stands in the middle of the run-up, and there's a mince pie over the top of the table
  const sp = W.P(s0 + 5, 0, 1.23); W.dyn.push({ type: 'santa', ...sp, yaw: -sp.th, mesh: santaModel() });
  pickup(W, 'mincePie', top + 6, 0, 1.5, 1.5);
  for (const side of [-1, 1]) for (const s of [top, top + TAB.top]) { const f = W.site(s, side * 5.2); cy(B, f.F, 0.04, 2.2, 0, 1.1, 0, 0xd8322a, 6); bx(B, f.F, 0.03, 0.5, 0.7, 0, 1.9, -0.38, s === top ? 0x2f7a3a : 0xf2c81f); }
}

// ---------------- the rest of the stock, out on the lawns ----------------
function displays(scene, W) {
  const r = rng(311);
  // sheds and a summerhouse, doors facing the path
  const shed = (s, d, w, len, h, col, roofCol, door) => {
    const p = W.site(s, d, d > 0 ? Math.PI / 2 : -Math.PI / 2), B = sb('gf-shed', 'wood'), L = sb('gf-shed', 'lam');
    bx(L, p.F, w + 0.3, 0.5, len + 0.3, 0, -0.1, 0, 0x9a968c); solid(B, p.F, w, h, len, 0, 0.15 + h / 2, 0, col, 'SHED');
    sb('gf-shed', 'roof').add(GEO.prism, FM(p.F, 0, 0.15 + h, 0, 0, 0, 0, w + 0.35, 0.7, len + 0.35), roofCol, [2, 2]);
    bx(L, p.F, 0.8, 1.75, 0.06, door, 1.03, -len / 2 - 0.02, 0x4a3a2a); bx(sb('gf-shed', 'glass'), p.F, 0.7, 0.6, 0.06, -door, 1.5, -len / 2 - 0.02, 0xffffff);
  };
  const S = Z.plants;
  shed(S + 14, 17, 2.4, 2.0, 2.0, 0xc9a675, 0x4a4f48, 0.5); shed(S + 20, 17.6, 3.0, 2.6, 2.1, 0x9b7148, 0x4a4f48, -0.6); shed(S + 27, 17.3, 2.6, 2.2, 2.0, 0xb9c4a2, 0x3f4a40, 0.5); shed(S + 35, 18.2, 4.2, 3.4, 2.3, 0x9fc0c4, 0x6a6e74, 0);
  shed(S + 44, 17.2, 2.2, 1.8, 1.9, 0xc9a675, 0x4a4f48, 0.4); shed(S + 50, 17.5, 2.8, 2.2, 2.0, 0x7a5a3a, 0x3f4a40, -0.5);
  parkSign(scene, W.P(S + 9, 11.5), ['SHEDS & SUMMERHOUSES', 'ERECTED WHILE YOU WAIT'], 2.7, '#5a4630');
  // garden furniture on the lawn beside the glasshouse
  const F0 = Z.glass, L = sb('gf-furn', 'lam');
  for (let i = 0; i < 3; i++) {
    const p = W.site(F0 + 7 + i * 12, 11 + (i % 2) * 5.5, r() * 1.2);
    cy(L, p.F, 0.75, 0.06, 0, 0.74, 0, 0x8a8f86, 12); cy(L, p.F, 0.06, 0.72, 0, 0.36, 0, 0x4a4f48, 6); staticCyl(p.x, p.y + 0.4, p.z, 0.75, 0.4, { kind: 'wall', name: 'PATIO SET' });
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.4, x = Math.cos(a) * 1.25, z = Math.sin(a) * 1.25; bx(L, p.F, 0.5, 0.08, 0.5, x, 0.45, z, 0x6c756b, 0, -a); bx(L, p.F, 0.5, 0.5, 0.06, x + Math.cos(a) * 0.24, 0.72, z + Math.sin(a) * 0.24, 0x6c756b, 0, Math.PI / 2 - a); }
    cy(L, p.F, 0.03, 2.5, 0, 1.25, 0, 0xd8dade, 6); L.add(GEO.cone12, FM(p.F, 0, 2.5, 0, 0, 0, 0, 1.6, 0.45, 1.6), [0xd8482e, 0xf4f2ea, 0x2f7a3a][i]);
  }
  for (let i = 0; i < 2; i++) {
    const p = W.site(F0 + 13 + i * 13, 21 - i * 4.5, 0.5 + i * 2.2);
    solid(L, p.F, 2.3, 0.42, 0.85, 0, 0.21, 0, 0x5d5f63, 'RATTAN SOFA'); bx(L, p.F, 2.3, 0.45, 0.2, 0, 0.6, 0.33, 0x5d5f63); bx(L, p.F, 2.1, 0.14, 0.62, 0, 0.49, -0.08, 0xe9e4d4);
    solid(L, p.F, 0.85, 0.42, 1.5, -0.73, 0.21, -1.17, 0x5d5f63, 'RATTAN SOFA'); bx(L, p.F, 0.62, 0.14, 1.4, -0.73, 0.49, -1.15, 0xe9e4d4); bx(L, p.F, 0.9, 0.34, 0.9, 0.75, 0.17, -1.3, 0x5d5f63);
  }
  parkSign(scene, W.P(F0 + 1, 7.5), ['GARDEN FURNITURE', 'SALE NOW ON'], 2.4);
  // little greenhouses for sale, water butts and compost bins on the other side
  const glass = new T.MeshLambertMaterial({ color: 0xbfe6d8, transparent: true, opacity: 0.4, side: T.DoubleSide, depthWrite: false }), GB = new Batch();
  for (let i = 0; i < 2; i++) {
    const p = W.site(F0 + 9 + i * 13, -12 - i * 3, -Math.PI / 2 + (i ? 0.25 : -0.15)), w = 1.3, l = 1.7, e = 1.6, rg = 2.3, lp = (x, y, z) => local(p.F, x, y, z).toArray(), c = 0x9aa39c;
    for (const x of [-w, w]) for (const z of [-l, l]) bx(L, p.F, 0.06, e, 0.06, x, e / 2, z, c);
    for (const z of [-l, l]) { seg(L, p.F, [-w, e, z], [0, rg, z], 0.03, c, 4); seg(L, p.F, [w, e, z], [0, rg, z], 0.03, c, 4); seg(L, p.F, [-w, e, z], [w, e, z], 0.03, c, 4); }
    for (const x of [-w, w]) { seg(L, p.F, [x, e, -l], [x, e, l], 0.03, c, 4); GB.quad(lp(x, 0, -l), lp(x, 0, l), lp(x, e, l), lp(x, e, -l)); GB.quad(lp(x, e, -l), lp(x, e, l), lp(0, rg, l), lp(0, rg, -l)); }
    seg(L, p.F, [0, rg, -l], [0, rg, l], 0.03, c, 4); GB.quad(lp(-w, 0, l), lp(w, 0, l), lp(w, e, l), lp(-w, e, l));
    staticBox(p.x, p.y + 0.9, p.z, w, 0.9, l, p.yaw, { kind: 'wall', name: 'GREENHOUSE' });
  }
  scene.add(GB.mesh(glass, [false, false]));
  for (let i = 0; i < 5; i++) { const p = W.site(F0 + 30 + i * 1.5, -10.5); cy(L, p.F, 0.42, 1.1, 0, 0.55, 0, i % 2 ? 0x2f5a3a : 0x2a2c2e, 12, 0, 0, 0, 0.42); cy(L, p.F, 0.44, 0.06, 0, 1.12, 0, 0x1c1c1e, 12); staticCyl(p.x, p.y + 0.55, p.z, 0.44, 0.55, { kind: 'wall', name: 'WATER BUTT' }); }
  parkSign(scene, W.P(F0 + 1, -7.5), ['GREENHOUSES', 'WATER BUTTS · COMPOSTERS'], 2.4);
  // statuary at the bottom of the bank
  const st = 372;
  for (let i = 0; i < 6; i++) {
    const p = W.site(st + i * 3.4, (i % 2 ? 9.5 : 7.2), r() * 3), c = pick(r, [0xc9c5b8, 0xb8b4a6, 0xd6d2c4]), kind = i % 3;
    cy(L, p.F, 0.32, 0.5, 0, 0.25, 0, c, 8); staticCyl(p.x, p.y + 0.6, p.z, 0.34, 0.6, { kind: 'wall', name: 'STATUE' });
    if (kind === 0) { cy(L, p.F, 0.12, 0.6, 0, 0.8, 0, c, 8); cy(L, p.F, 0.5, 0.12, 0, 1.14, 0, c, 12); } // bird bath
    else if (kind === 1) { L.add(GEO.ico, FM(p.F, 0, 0.85, 0, 0, 0, 0, 0.3, 0.4, 0.26), c); L.add(GEO.ico, FM(p.F, 0, 1.38, 0, 0, 0, 0, 0.17, 0.19, 0.17), c); } // somebody's bust
    else { cy(L, p.F, 0.2, 0.5, 0, 0.75, 0, c, 8, 0, 0, 0, 0.3); L.add(GEO.ico, FM(p.F, 0, 1.15, 0, 0, 0, 0, 0.3, 0.2, 0.3), c); } // urn
  }
  parkSign(scene, W.P(st - 3, 6.2), ['STATUARY', 'HALF PRICE · NO REFUNDS'], 2.2);
}

// ---------------- café, tills and the trolley bay ----------------
function cafe(scene, W) {
  const L = sb('gf-cafe', 'lam'), BR = sb('gf-cafe', 'brickY'), c = W.site(Z.cafe + 21, -15.6, -Math.PI / 2);
  solid(BR, c.F, 26, 4.2, 9, 0, 2.1, 0, 0xcabaa0, 'GARDEN CAFÉ'); sb('gf-cafe', 'roof').add(GEO.prism, FM(c.F, 0, 4.2, 0, 0, 0, 0, 27, 2, 10), 0x4f7f62, [8, 3]);
  for (const x of [-9.5, -5, 5, 9.5]) bx(sb('gf-cafe', 'glass'), c.F, 3.2, 1.9, 0.08, x, 1.75, -4.53, 0xffffff, 0, 0, 0, [2, 1]);
  bx(L, c.F, 2.6, 2.5, 0.1, 0, 1.25, -4.54, 0x2a3a34); bx(L, c.F, 26.2, 0.9, 0.3, 0, 3.75, -4.6, 0x245b3c);
  board(scene, c.F, 0, 3.75, -4.77, 12, 0.72, fascia('THE POTTING SHED CAFÉ', { w: 512, h: 48, size: 34, bg: '#245b3c', fg: '#fff2ca' }), Math.PI);
  const r = rng(9);
  for (let i = 0; i < 6; i++) {
    const p = W.site(Z.cafe + 5 + i * 6.2, i % 2 ? -7.6 : -5.4, r() * 0.5);
    solid(L, p.F, 1.45, 0.1, 1.5, 0, 0.72, 0, 0x996b43, 'PICNIC TABLE', 'ground'); for (const x of [-0.87, 0.87]) solid(L, p.F, 0.32, 0.08, 1.5, x, 0.42, 0, 0x996b43, 'PICNIC BENCH', 'ground');
    for (const x of [-0.5, 0.5]) for (const z of [-0.55, 0.55]) bx(L, p.F, 0.1, 0.68, 0.1, x, 0.34, z, 0x556045);
    cy(L, p.F, 0.045, 2.4, 0, 1.2, 0, 0x6c756b); L.add(GEO.cone12, FM(p.F, 0, 2.45, 0, 0, 0, 0, 1.55, 0.5, 1.55), i % 2 ? 0x2f7a3a : 0xf4f2ea);
  }
  // tills kiosk on the right, trolley bay straight ahead
  const k = W.site(Z.bay - 16, 8.6, Math.PI / 2);
  solid(sb('gf-cafe', 'wood'), k.F, 5.2, 2.6, 3, 0, 1.3, 0, 0xc9a675, 'TILLS'); bx(L, k.F, 5.6, 0.14, 3.6, 0, 2.67, -0.2, 0x35754b); bx(L, k.F, 4.4, 0.1, 0.5, 0, 1.0, -1.7, 0x8a8f86);
  board(scene, k.F, 0, 2.2, -1.52, 2.4, 0.6, plainSign(['TILLS', 'PLEASE PAY HERE'], { w: 256, h: 64, bg: '#f4f2ea', fg: '#245b3c', border: '#245b3c' }), Math.PI);
  const bay = W.site(Z.bay, 0);
  for (const x of [-2.6, 2.6]) for (const z of [-2.2, 2.2]) solid(L, bay.F, 0.12, 2.3, 0.12, x, 1.15, z, 0x4b6252, 'RETURN BAY POST', 'pole');
  bx(L, bay.F, 5.4, 0.14, 4.7, 0, 2.39, 0, 0x397954); bx(sb('gf-cafe', 'mark'), bay.F, 4.9, 0.012, 4.5, 0, 0.02, 0, 0xe9cf4a);
  board(scene, bay.F, 0, 2.02, 2.36, 4.2, 0.55, plainSign(['TROLLEY RETURN'], { w: 256, h: 34, bg: '#245b3c', fg: '#fff2ca', border: '#163b2a' }));
  for (const [x, z] of [[-1.9, -1.2], [1.9, -1.2]]) { const p = local(bay.F, x, 0.5, z); bakeTrolley('flatbed', frame(p.x, p.y, p.z, bay.yaw), L, sb('gf-cafe', 'wire')); }
  W.finishes = [{ x: bay.x, y: bay.y, z: bay.z, hx: 2.5, hz: 2.2 }];
  parkSign(scene, W.P(Z.cafe + 4, 4.2), ['TROLLEY RETURN', 'CAFÉ & TILLS'], 2.5);
  // the way out
  const out = W.site(Z.end - 6, 0);
  for (const x of [-4.2, 4.2]) solid(sb('gf-cafe', 'wood'), out.F, 0.3, 3.6, 0.3, x, 1.8, 0, 0xb08a5a, 'EXIT ARCH', 'pole'); bx(sb('gf-cafe', 'wood'), out.F, 9, 0.36, 0.36, 0, 3.65, 0, 0xb08a5a);
  board(scene, out.F, 0, 3.1, 0.2, 7.4, 0.74, plainSign(['THANK YOU · HAPPY GARDENING'], { w: 512, h: 52, bg: '#245b3c', fg: '#fff2ca', border: '#163b2a' }));
}

// ---------------- fences, hedges, and everything beyond them ----------------
function boundary(scene, W) {
  const side = (d, a, b) => { const pts = []; for (let s = a; s < b - 0.1; s += 6) pts.push(W.P(s, d)); pts.push(W.P(b, d)); return pts; };
  for (const d of [-FENCE, FENCE]) for (let a = Z.top; a < Z.end; a += 60) {
    const b = Math.min(Z.end, a + 60), ch = 'gf-edge' + (a < 250 ? 0 : 1) + (d > 0 ? 'r' : 'l');
    fenceLine(W, ch, side(d, a, b)); hedgeLine(W, ch, side(d + Math.sign(d) * 1.3, a, b), { h: 2.7, w: 1.5, color: 0xb9d4a6, solid: false });
  }
  for (const sg of [-1, 1]) fenceLine(W, 'gf-ends', lineSD(W, [[Z.top, sg * FENCE], [Z.top, sg * 4.4]]));
  fenceLine(W, 'gf-ends', lineSD(W, [[Z.end, -FENCE], [Z.end, FENCE]]));
  hedgeLine(W, 'gf-ends', lineSD(W, [[Z.end + 1.4, -FENCE], [Z.end + 1.4, FENCE]]), { h: 2.4, w: 1.4, solid: false });
  // the lane along the top, hedged both sides, with the brown sign everybody misses
  hedgeLine(W, 'gf-ends', lineSD(W, [[-40, -EDGE], [-40, EDGE]]), { h: 2.2, w: 1.6 });
  for (const sg of [-1, 1]) hedgeLine(W, 'gf-ends', lineSD(W, [[-24.5, sg * EDGE], [-24.5, sg * 7]]), { h: 1.6, w: 1.2 });
  const b = W.P(-24, 8.5); SIGNS.post('gf-signs', plainSign(['Green Fingers', '← Garden Centre'], { w: 256, h: 110, bg: '#6b4a2b', fg: '#ffffff', border: '#ffffff' }), b.x, b.y, b.z, -b.th - Math.PI / 2, 2.0, 0.86, 1.3, 'BROWN SIGN');
  // trees: inside the fence, along the lane, and a wood up the hill to the left
  const r = rng(52), bg = sb('bg-gftrees', 'lam');
  for (let s = 60; s < Z.end; s += 17 + r() * 14) for (const sg of [-1, 1]) {
    const d = sg * (22 + r() * 6), k = 1 + r() * 0.5;
    if ((s > Z.bank - 6 && s < Z.land + 34) || (sg < 0 && s > Z.plants + 6 && s < Z.plants + 62)) continue;
    const p = W.P(s, d); tree(sb('gf-edge' + (s < 250 ? 0 : 1) + (sg > 0 ? 'r' : 'l'), 'lam'), p.x, p.y, p.z, k, r); staticCyl(p.x, p.y + 1.5, p.z, 0.2, 1.5, { kind: 'pole', name: 'TREE' });
  }
  for (let i = 0; i < 46; i++) { const s = -20 + r() * 560, d = -(40 + r() * 15), p = W.P(s, d); if (r() < 0.75) tree(bg, p.x, p.y, p.z, 1.3 + r() * 1.1, r); else conifer(bg, p.x, p.y, p.z, 2 + r() * 1.5); }
  for (let i = 0; i < 9; i++) { const p = W.P(-43 + (r() - 0.5) * 3, -52 + i * 12.5 + r() * 4); tree(bg, p.x, p.y, p.z, 1.4 + r() * 0.8, r); }
  for (const sg of [-1, 1]) for (let i = 0; i < 4; i++) { const p = W.P(-38 + i * 3.6 + r(), sg * (51 + r() * 4)); tree(bg, p.x, p.y, p.z, 1.5 + r() * 0.7, r); } // the lane disappears into trees
  // sheep in the field on the right
  for (let i = 0; i < 12; i++) { const p = W.P(90 + r() * 330, 38 + r() * 15); sheep(bg, p.x, p.y, p.z, r() * TAU, 0.9 + r() * 0.3); }
}
function countryside(scene, W) {
  const n1 = vnoise(77), n2 = vnoise(91);
  const scape = (x, z) => {
    const base = ELEV(clamp(30 - z, -260, 640)) - 6 * sstep(-560, -900, z) + 60 * sstep(-800, -1500, z), east = x - 20;
    const tilt = east > 0 ? -26 * sstep(0, 300, east) + 44 * sstep(420, 1000, east) : 22 * sstep(0, 280, -east) + 14 * sstep(300, 900, -east);
    return base + tilt + 16 * n1(x * 0.0026, z * 0.0026) + 5 * n2(x * 0.009, z * 0.009) + 26 * sstep(60, 360, z);
  };
  buildFar(scene, W, { scape, edge: EDGE, cz: -240, cx: 0 });
  const L = {}; hedgerows(W, { cz: -240, reach: 290, reachZ: 400, skip: (x, z) => W.locate(x, z, L).dist < EDGE + 16 });
  // Grumbleton down in the valley, the church, and the turbines on the far ridge
  hamlet(W, 330, -470, 30, 7, 110); hamlet(W, 250, -620, 22, 8, 90); church(W, 235, -500, 0.5);
  turbines(scene, W, [[-420, -1190, 0.4], [-330, -1240, 1.7], [-250, -1215, 2.6], [-150, -1260, 0.9]]);
  const bg = sb('bg-gftrees', 'lam');
  for (let k = 0; k < 5; k++) { const x = -210 - k * 26, z = -80 - k * 150; pylon(bg, x, W.farH(x, z), z, 0.2, 34); }
}

// ---------------- things that move ----------------
function update(W, dt, time) {
  const game = C.game, tr = C.trolley, p = tr.pos(), v = tr.vel(), active = game.state === 'run' || game.state === 'push', K = W.koi;
  const L = W.locate(p.x, p.z, W.tmpL), pr = pondR(L.s, L.d), air = tr.nWheels === 0;
  if (active && !K.scattered && pr < 2.3 && !air && Math.abs(p.y - K.water) < 1.6) { K.scattered = true; K.t0 = time; for (const f of W.fish) f.escape = Math.atan2(f.mesh.position.z - p.z, f.mesh.position.x - p.x); game.addCombo('KOI SCATTER', 350); }
  const sc = K.scattered ? Math.min(1, (time - K.t0) / 0.7) : 0, cs = Math.cos(K.yaw), sn = Math.sin(K.yaw);
  for (const f of W.fish) {
    const a = K.scattered ? f.escape : f.phase + time * (0.6 - f.ring * 0.3), rr = lerp(f.ring, 0.9, sc), lx = Math.cos(a) * POND.b * rr, lz = Math.sin(a) * POND.a * rr;
    f.mesh.position.set(K.x + lx * cs + lz * sn, K.water - 0.06 - 0.14 * sc, K.z - lx * sn + lz * cs); f.mesh.rotation.y = K.scattered ? Math.atan2(-Math.cos(a), -Math.sin(a)) : -a + K.yaw;
  }
  if (!active) return;
  // in the pond: a big splash and a wet, slow trolley, but the run carries on
  const wet = pr < 0.95 && p.y < K.water + 0.75 * tr.s && !air;
  if (wet && !K.in) { C.fx.pondSplash(p.x, p.z, clamp(0.8 + Math.hypot(v.x, v.z) * 0.05, 0.8, 1.5), K.splash); C.audio.sfx('splash', 1); game.addCombo('IN WITH THE KOI', 200); }
  K.in = wet;
  // clear over the top of it and land on the far side
  if (air && pr < 1 && p.y > K.water + 1.3) K.over = true;
  if (wet) K.over = false;
  if (K.over && !air) { K.over = false; if (L.s > Z.pond + POND.a) { game.task('pond'); game.addCombo('POND GAP', 500, { trick: true }); } }
  if (time >= W.fountainNext) { W.fountainNext = time + 0.1; for (const f of W.fountains) if ((f.x - p.x) ** 2 + (f.z - p.z) ** 2 < 45 ** 2) C.fx.emit('fountain', f.x, f.y, f.z, 0, 3.2, 0, 4, 0.9); }
  // plant bench rails
  let grinding = false;
  if (!air && tr.up > 0.66) for (const rail of W.grinds) {
    const x = p.x - rail.x, z = p.z - rail.z, along = x * rail.fx + z * rail.fz, across = -x * rail.fz + z * rail.fx, speed = v.x * rail.fx + v.z * rail.fz;
    if (Math.abs(along) > rail.half || Math.abs(across) > 0.44 || Math.abs(p.y - (rail.y + along * rail.grade + 0.5 * tr.s)) > 0.23 || Math.abs(speed) < 3) continue;
    const corr = clamp(-across * 5, -1.5, 1.5), k = Math.min(1, dt * 5);
    tr.body.setLinvel({ x: lerp(v.x, speed * rail.fx - corr * rail.fz, k), y: v.y, z: lerp(v.z, speed * rail.fz + corr * rail.fx, k) }, true);
    game.liveCombo('plantBench', 'PLANT BENCH GRIND', 155, dt); grinding = true; break;
  }
  if (!grinding) game.endLive('plantBench');
}

export function buildGarden(scene) {
  const route = makeRoute(tracePath(0, 30, PIECES), { step: 1.15, lead: 60, tail: 30, half: HALF });
  // the lip ends exactly on a row of the ground mesh, so its edge is crisp
  Z.lip = route.rows.reduce((a, b) => Math.abs(b.s - 318) < Math.abs(a.s - 318) ? b : a).s + 0.01;
  const W = C.world = makeLand(route, height);
  Object.assign(W, { grinds: [], fountainNext: 0, tmpL: {}, sections: Z });
  buildSky(scene, W);
  W.sky.material.uniforms.top.value.setHex(0x7fa9d6); W.sky.material.uniforms.hor.value.setHex(0xe6ecd2);
  SIGNS = new SignSheet(scene);
  buildRibbon(W, { ds: DS, surface, name: 'gf-land', rowsPerChunk: 30, group: 2, detail });
  countryside(scene, W);
  carPark(scene, W); gateway(scene, W); outdoor(scene, W); rockery(scene, W); glasshouse(scene, W); megaDeck(scene, W); christmas(scene, W); cafe(scene, W); displays(scene, W);
  boundary(scene, W);
  SIGNS.finish(); SIGNS = null;
  const q = {};
  W.surfaceDrag = (x, z) => { const L = W.locate(x, z, q), ad = Math.abs(L.d); if (pondR(L.s, L.d) < 0.95) return 0.55; if (onSnow(L.s, L.d)) return 0.03; if (ad < 3.05 || inPark(L.s, L.d) || onTerrace(L.s, L.d) || onPatio(L.s, L.d) || (L.s > Z.glass && L.s < Z.glassEnd && ad < 4.5)) return 0; return 0.045; };
  W.fellOff = (p, L) => p.y < W.h(L.s, L.d) - 3 || Math.abs(L.d) > EDGE - 3 || L.s < -44 || L.s > W.total + 20;
  W.reset = () => { Object.assign(W.koi, { scattered: false, in: false, over: false }); W.fountainNext = 0; };
  W.update = (dt, time) => update(W, dt, time);
}
