import { C } from './core.js?v=powerslide';
import { Batch, GEO, M, FM, bx, cy, seg, lam, rng, pick, TAU, clamp } from './util.js?v=powerslide';
import { TX, labelTex, signTex } from './textures.js?v=powerslide';
const T = C.T;

// ======================= THE TROLLEY =======================
// Heights are above the ground; local frame puts the centre of mass at the origin, so local y = h + GY.
export const TD = {
  GY: -0.5, r: 0.0625, pivotH: 0.165, trail: 0.035,
  wheels: [{ x: -0.18, z: -0.40, front: true }, { x: 0.18, z: -0.40, front: true }, { x: -0.25, z: 0.36, front: false }, { x: 0.25, z: 0.36, front: false }],
  top: { y: 0.98, x: 0.29, zf: -0.50, zb: 0.40 },
  bot: { y: 0.56, x: 0.24, zf: -0.38, zb: 0.36 },
  handle: { y: 1.00, z: 0.53, x: 0.29 },
};

export const VARIANTS = {
  dave: { name: 'Standard Dave', blurb: 'The one from the bay. Does everything all right.', scale: 1, metal: 0xc5c9cf, plastic: 0xf26a1b, plate: 'plate' },
  demon: { name: 'Speed Demon', blurb: 'Light frame. Fastest down the hill, first to fall over.', scale: 0.8, metal: 0xd9dade, plastic: 0xc81e1e, plate: 'plateR' },
  tank: { name: 'The Tank', blurb: 'Heavy duty. Slow to get going, then nothing stops it.', scale: 1.22, metal: 0x58705a, plastic: 0x2a2f2b, plate: 'plateT' },
  pensioner: { name: 'The Pensioner', blurb: 'Pulls to the right. Rolls faster than it should.', scale: 1, metal: 0x9a5a3a, plastic: 0x5a4a3a, plate: 'plateP' },
  flatbed: { name: 'Garden Flatbed', blurb: 'Long, low and hard to tip. Nothing much to keep your shopping on it.', body: 'flatbed', scale: 1, metal: 0x4a8f5a, plastic: 0x2f7a3a, plate: 'plateG' },
  green: { name: 'Green Fingers', blurb: 'Two-tier, extra shelf. Turns on a sixpence. Not quick.', scale: 0.95, metal: 0x4f7f56, plastic: 0x2f7a3a, plate: 'plateG' },
  kiddie: { name: 'The School Run', blurb: 'Seats one toddler, not supplied. Heavy at the front and built to be crashed.', body: 'kiddie', scale: 1, metal: 0xc5c9cf, plastic: 0x2a6fc9, plate: 'plateK' },
  caddy: { name: 'The Caddy', blurb: 'Three wheels and a bag of somebody else’s clubs. Quick, light, and it does fall over.', body: 'bag', scale: 1, metal: 0xb9bec6, plastic: 0x1f2f55, plate: 'plateRG' },
  gold: { name: 'Golden Dave', blurb: 'For ticking every box. Handles like a dream, looks like a mid-life crisis.', scale: 1, metal: 0xe6bb4e, plastic: 0x8a5a14, plate: 'plateAu' },
};
// What each kind of body is like to carry things in, and what it is made of as far as the physics goes.
// floor / top: the space your shopping lives in (heights above the ground); mount: where a new item appears
// (above the trolley's middle); mouth: where it reaches things from. colliders: [part, half x, half y, half z, x, height, z, tilt, friction]
const BASKET = [['floor', 0.24, 0.015, 0.37, 0, 0.56, 0], ['basket', 0.015, 0.21, 0.44, -0.265, 0.77, -0.05], ['basket', 0.015, 0.21, 0.44, 0.265, 0.77, -0.05],
  ['front', 0.27, 0.22, 0.015, 0, 0.77, -0.44, -Math.atan2(0.12, 0.42)], ['basket', 0.27, 0.21, 0.015, 0, 0.77, 0.385]];
// the golf bag leans back; LEAN and bagAt() place things along it (t up the bag, ox across, oz front-to-back)
const LEAN = 0.28, bagAt = (t, ox = 0, oz = 0) => [ox, 0.2 + Math.cos(LEAN) * t - Math.sin(LEAN) * oz, -0.12 + Math.sin(LEAN) * t + Math.cos(LEAN) * oz];
const bagWall = (part, hx, hy, hz, t, ox, oz) => { const [x, h, z] = bagAt(t, ox, oz); return [part, hx, hy, hz, x, h, z, LEAN]; };
export const BODIES = {
  basket: { floor: 0.56, top: 0.98, mount: 0.32, mouth: 0.42, colliders: BASKET },
  // everything goes in the top of the bag, in among the clubs
  bag: { floor: 0.55, top: 1.03, mount: 0.3, mouth: 0.5, spread: [0.1, 0.1], cz: 0.05, colliders: [bagWall('floor', 0.14, 0.015, 0.14, 0.36, 0, 0), bagWall('basket', 0.015, 0.26, 0.14, 0.62, -0.15, 0), bagWall('basket', 0.015, 0.26, 0.14, 0.62, 0.15, 0),
    bagWall('front', 0.15, 0.26, 0.015, 0.62, 0, -0.15), bagWall('basket', 0.15, 0.26, 0.015, 0.62, 0, 0.15), bagWall('front', 0.13, 0.17, 0.12, 0.17, 0, 0)] },
  flatbed: { floor: 0.295, top: 0.405, mount: -0.025, mouth: 0.1, colliders: [['floor', 0.28, 0.02, 0.5, 0, 0.275, -0.04], ['basket', 0.014, 0.06, 0.5, -0.28, 0.345, -0.04], ['basket', 0.014, 0.06, 0.5, 0.28, 0.345, -0.04],
    ['front', 0.28, 0.06, 0.016, 0, 0.345, -0.54], ['basket', 0.28, 0.06, 0.016, 0, 0.345, 0.46]] },
  kiddie: { floor: 0.56, top: 0.98, mount: 0.32, mouth: 0.42, colliders: [...BASKET, ['front', 0.3, 0.125, 0.2, 0, 0.345, -0.655, 0, 0.15], ['basket', 0.3, 0.02, 0.17, 0, 0.955, -0.69]] },
};

const wireMats = new Map(), trolleyMaterial = lam();
function wireMat(color) {
  if (!wireMats.has(color)) wireMats.set(color, new T.MeshLambertMaterial({ map: TX.wire, alphaTest: 0.45, side: T.DoubleSide, color }));
  return wireMats.get(color);
}

// A push golf trolley: one wheel at the front, two big ones at the back, and a tour bag strapped to it.
function makeCaddy(V) {
  const root = new T.Group(), H = h => h + TD.GY, matV = trolleyMaterial, metal = V.metal, navy = V.plastic, tan = 0xc9a675;
  const at = (t, ox, oz) => { const [x, h, z] = bagAt(t, ox, oz); return [x, H(h), z]; };
  // ---- the bag (its own group, so it can be crushed) ----
  const basket = new T.Group(); root.add(basket);
  const B = new Batch(), tube = (r, len, t, color, ox = 0, oz = 0) => B.add(GEO.cyl12, M(...at(t, ox, oz), LEAN, 0, 0, r, len, r), color), box = (w, h, d, t, ox, oz, color) => B.add(GEO.box, M(...at(t, ox, oz), LEAN, 0, 0, w, h, d), color);
  tube(0.135, 0.8, 0.42, navy); tube(0.142, 0.06, 0.03, 0x1c1c1e); tube(0.146, 0.07, 0.835, tan); tube(0.12, 0.012, 0.872, 0x15151a);
  box(0.2, 0.36, 0.08, 0.42, 0, -0.15, 0x2a4a8a); box(0.16, 0.15, 0.07, 0.13, 0, -0.145, 0x2a4a8a); box(0.21, 0.02, 0.085, 0.6, 0, -0.15, tan); // pockets and a flap
  box(0.03, 0.5, 0.02, 0.5, -0.135, 0.02, tan); box(0.11, 0.2, 0.012, 0.66, 0.15, 0.02, 0xf4f2ea); // strap, towel
  B.add(GEO.cyl6, M(...at(0.52, 0.168, 0.02), LEAN, 0, 0, 0.02, 0.86, 0.02), 0xd8322a); B.add(GEO.cyl6, M(...at(0.99, 0.168, 0.02), LEAN, 0, 0, 0.026, 0.1, 0.026), tan); // the umbrella nobody ever opens
  // clubs: irons, a putter, and a driver with a woolly hat on
  for (const [ox, oz, top, head] of [[-0.06, -0.04, 1.02, 0], [0.05, -0.05, 1.05, 0], [-0.02, 0.05, 1.0, 0], [0.07, 0.04, 0.98, 1], [-0.07, 0.03, 1.1, 2]]) {
    seg(B, null, at(0.78, ox, oz), at(top, ox * 1.25, oz * 1.25), 0.007, 0xb9bec6, 4); const p = at(top, ox * 1.25, oz * 1.25);
    if (head === 0) B.add(GEO.box, M(p[0], p[1] + 0.012, p[2] - 0.012, LEAN, ox * 6, 0.3, 0.07, 0.028, 0.018), 0x9da2aa);
    else if (head === 1) B.add(GEO.box, M(p[0], p[1] + 0.01, p[2], 0, 0.4, 0, 0.1, 0.022, 0.03), 0x6a6e76);
    else { B.add(GEO.ico, M(p[0], p[1] + 0.04, p[2], 0, 0, 0, 0.055, 0.07, 0.055), 0xd8322a); B.add(GEO.ico, M(p[0], p[1] + 0.03, p[2], 0, 0.6, 0, 0.057, 0.02, 0.057), 0xf4f2ea); B.add(GEO.ico, M(p[0], p[1] + 0.125, p[2], 0, 0, 0, 0.025, 0.025, 0.025), 0xf4f2ea); }
  }
  const bagMesh = new T.Mesh(B.geometry(), matV); bagMesh.castShadow = true; basket.add(bagMesh);
  const plate = new T.Mesh(new T.PlaneGeometry(0.16, 0.06), lblMat(V.plate)); plate.position.set(...at(0.42, 0, -0.192)); plate.rotation.set(LEAN, Math.PI, 0, 'YXZ'); basket.add(plate);
  // ---- frame ----
  const Ch = new Batch(), t2 = (a, b, r = 0.014) => seg(Ch, null, a, b, r, metal);
  t2([0, H(0.2), -0.42], [0, H(0.2), -0.02], 0.016); t2([0, H(0.2), -0.02], [0, H(0.62), 0.34], 0.016); t2([0, H(0.62), 0.34], [0, H(0.98), 0.55], 0.016); // the spine
  t2([-0.31, H(0.14), 0.3], [0.31, H(0.14), 0.3], 0.012); for (const x of [-0.29, 0.29]) t2([x, H(0.14), 0.3], [0, H(0.52), 0.25], 0.011); // axle and struts
  for (const x of [-0.03, 0.03]) t2([x, H(0.09), -0.42], [x, H(0.2), -0.42], 0.008);
  bx(Ch, null, 0.24, 0.02, 0.16, 0, H(0.185), -0.13, 0x2a2a2e); bx(Ch, null, 0.24, 0.05, 0.02, 0, H(0.21), -0.21, 0x2a2a2e); // the cradle the bag stands in
  for (const x of [-0.14, 0.14]) t2(at(0.64, x, 0.17), at(0.64, x, 0.02), 0.009); t2(at(0.64, -0.14, 0.17), at(0.64, 0.14, 0.17), 0.009);
  const chassis = new T.Mesh(Ch.geometry(), matV); chassis.castShadow = true; root.add(chassis);
  // ---- handle: a T-bar with a scorecard clipped to it ----
  const handle = new T.Group(); handle.position.set(0, H(0.97), 0.5); root.add(handle);
  const Hb = new Batch(); seg(Hb, null, [-0.15, 0.04, 0.06], [0.15, 0.04, 0.06], 0.014, metal);
  for (const x of [-0.12, 0.12]) cy(Hb, null, 0.02, 0.08, x, 0.04, 0.06, 0x1c1c1e, 8, 0, 0, Math.PI / 2);
  bx(Hb, null, 0.13, 0.014, 0.1, 0, 0.065, 0.0, 0x2a2a2e, -0.5); bx(Hb, null, 0.09, 0.006, 0.07, 0, 0.076, -0.004, 0xf7f3e2, -0.5); bx(Hb, null, 0.008, 0.008, 0.07, 0.055, 0.08, -0.004, 0xf2c81f, -0.5);
  const handleMesh = new T.Mesh(Hb.geometry(), matV); handleMesh.castShadow = true; handle.add(handleMesh);
  // ---- wheels: the physics still thinks there are four. The second front one is a ghost. ----
  const wheelOf = (r, w) => { const b = new Batch(); cy(b, null, r, w, 0, 0, 0, 0x26262b, 12, 0, 0, Math.PI / 2); cy(b, null, r * 0.72, w * 1.08, 0, 0, 0, 0xd9dade, 12, 0, 0, Math.PI / 2); for (let i = 0; i < 3; i++) bx(b, null, w * 1.14, r * 1.5, 0.022, 0, 0, 0, 0x8a9096, i * Math.PI / 3); return b.geometry(); };
  const small = wheelOf(0.09, 0.04), big = wheelOf(0.14, 0.05), wheels = [];
  TD.wheels.forEach((w, i) => {
    const pivot = new T.Group(); root.add(pivot); let wheel;
    if (i === 1) wheel = new T.Object3D();
    else if (i === 0) { pivot.position.set(0, H(TD.pivotH), -0.42); wheel = new T.Mesh(small, matV); wheel.position.set(0, 0.09 - TD.pivotH, 0); }
    else { pivot.position.set(Math.sign(w.x) * 0.335, H(TD.pivotH), 0.3); wheel = new T.Mesh(big, matV); wheel.position.set(0, 0.14 - TD.pivotH, 0); }
    wheel.castShadow = true; pivot.add(wheel); wheels.push({ pivot, wheel, fork: null, spin: 0 });
  });
  return { root, basket, handle, wheels, plate };
}

export function makeTrolley(vkey) {
  const V = VARIANTS[vkey] || VARIANTS.dave, s = V.scale, GY = TD.GY;
  if (V.body === 'bag') return makeCaddy(V);
  const root = new T.Group(); root.scale.setScalar(s);
  const metal = V.metal, plastic = V.plastic;
  const matV = trolleyMaterial;
  const H = h => h + GY; // ground height -> local y
  const t = TD.top, b = TD.bot;
  // ---- basket (its own group so it can be crushed) ----
  const basket = new T.Group(); root.add(basket);
  const body = V.body || 'basket';
  if (body === 'flatbed') {
    const deck = new Batch(), dy = H(0.275), x0 = 0.28, zf = -0.54, zb = 0.46, zm = (zf + zb) / 2, ry = dy + 0.1, c = [[-x0, zf], [x0, zf], [x0, zb], [-x0, zb]];
    const tube = (p, q, r = 0.012) => seg(deck, null, p, q, r, plastic);
    for (let i = 0; i < 4; i++) bx(deck, null, 0.132, 0.028, zb - zf - 0.02, -0.21 + i * 0.14, dy, zm, i % 2 ? 0xc9a675 : 0xb8935e); // planks
    for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx2, bz] = c[(i + 1) % 4]; tube([ax, dy - 0.012, az], [bx2, dy - 0.012, bz], 0.016); tube([ax, dy, az], [ax, ry, az], 0.011); }
    tube([-x0, ry, zf], [x0, ry, zf]); for (const x of [-x0, x0]) { tube([x, ry, zf], [x, ry, zb]); tube([x, dy, zm], [x, ry, zm], 0.009); } // a low rail round three sides
    bx(deck, null, 0.5, 0.05, 0.022, 0, dy + 0.004, zf - 0.022, 0x2a2a2e);
    const cargo = new T.Mesh(deck.geometry(), matV); cargo.castShadow = true; basket.add(cargo);
  } else {
    const P = {
      tfl: [-t.x, H(t.y), t.zf], tfr: [t.x, H(t.y), t.zf], tbl: [-t.x, H(t.y), t.zb], tbr: [t.x, H(t.y), t.zb],
      bfl: [-b.x, H(b.y), b.zf], bfr: [b.x, H(b.y), b.zf], bbl: [-b.x, H(b.y), b.zb], bbr: [b.x, H(b.y), b.zb],
    };
    const W = new Batch();
    const rep = 2.6; // wire cells per metre / 8
    const wq = (a, b2, c, d, lu, lv) => W.quad(a, b2, c, d, metal, [0, 0, lu * rep, lv * rep]);
    wq(P.bfl, P.bbl, P.tbl, P.tfl, 0.9, 0.42); // left
    wq(P.bbr, P.bfr, P.tfr, P.tbr, 0.9, 0.42); // right
    wq(P.bfr, P.bfl, P.tfl, P.tfr, 0.56, 0.44); // front (sloped)
    wq(P.bbl, P.bbr, P.tbr, P.tbl, 0.56, 0.42); // back gate
    wq(P.bfl, P.bfr, P.bbr, P.bbl, 0.5, 0.74); // floor
    const wires = new T.Mesh(W.geometry(), wireMat(metal)); wires.castShadow = true; wires.receiveShadow = true; basket.add(wires);
    const F = new Batch(), tube = 0.009;
    const edges = [['tfl', 'tfr'], ['tfr', 'tbr'], ['tbr', 'tbl'], ['tbl', 'tfl'], ['bfl', 'bfr'], ['bfr', 'bbr'], ['bbr', 'bbl'], ['bbl', 'bfl'], ['tfl', 'bfl'], ['tfr', 'bfr'], ['tbl', 'bbl'], ['tbr', 'bbr']];
    for (const [a, c] of edges) seg(F, null, P[a], P[c], tube * 1.3, metal);
    const mid = (a, c, k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k];
    for (const k of [0.5]) { seg(F, null, mid(P.bfl, P.tfl, k), mid(P.bbl, P.tbl, k), tube, metal); seg(F, null, mid(P.bfr, P.tfr, k), mid(P.bbr, P.tbr, k), tube, metal); }
    // child seat flap + advert plate
    bx(F, null, 0.5, 0.012, 0.16, 0, H(t.y) - 0.02, t.zb - 0.09, plastic, 0.35);
    bx(F, null, 0.08, 0.03, 0.03, -t.x + 0.02, H(t.y) + 0.01, t.zf + 0.02, 0x333338);
    bx(F, null, 0.08, 0.03, 0.03, t.x - 0.02, H(t.y) + 0.01, t.zf + 0.02, 0x333338);
    const frame = new T.Mesh(F.geometry(), matV); frame.castShadow = true; basket.add(frame);
  }
  const plate = new T.Mesh(new T.PlaneGeometry(0.34, 0.12), lblMat(V.plate));
  const ph = t.y - 0.12, fz = b.zf + (t.zf - b.zf) * (ph - b.y) / (t.y - b.y) - 0.012; plate.position.set(0, H(ph), fz); plate.rotation.set(-Math.atan2(b.zf - t.zf, t.y - b.y), Math.PI, 0); basket.add(plate);
  if (body === 'flatbed') { plate.scale.set(0.9, 0.62, 1); plate.position.set(0, H(0.33), -0.5805); plate.rotation.set(0, Math.PI, 0); }
  // ---- chassis ----
  const Ch = new Batch();
  const rail = H(0.19);
  seg(Ch, null, [-0.25, rail, 0.38], [-0.17, rail, -0.44], 0.013, metal); seg(Ch, null, [0.25, rail, 0.38], [0.17, rail, -0.44], 0.013, metal);
  seg(Ch, null, [-0.17, rail, -0.44], [0.17, rail, -0.44], 0.013, metal); seg(Ch, null, [-0.25, rail, 0.38], [0.25, rail, 0.38], 0.013, metal);
  // lower tray wires
  const Tw = new Batch(); Tw.quad([-0.19, H(0.235), -0.32], [0.19, H(0.235), -0.32], [0.23, H(0.235), 0.3], [-0.23, H(0.235), 0.3], metal, [0, 0, 1, 1.6]);
  if (body === 'flatbed') { // a crossbar, and a little wire tray under the handle for the list and the gloves
    seg(Ch, null, [-0.262, H(0.6), 0.445], [0.262, H(0.6), 0.445], 0.011, metal);
    const tw = new Batch(), y0 = H(0.76), y1 = H(0.86), q = (a, b2, c2, d) => tw.quad(a, b2, c2, d, metal, [0, 0, 1.2, 0.4]);
    q([-0.2, y0, 0.3], [0.2, y0, 0.3], [0.2, y0, 0.47], [-0.2, y0, 0.47]); q([-0.2, y0, 0.3], [0.2, y0, 0.3], [0.2, y1, 0.3], [-0.2, y1, 0.3]);
    for (const x of [-0.2, 0.2]) q([x, y0, 0.3], [x, y0, 0.47], [x, y1, 0.47], [x, y1, 0.3]);
    const tray = new T.Mesh(tw.geometry(), wireMat(metal)); tray.castShadow = true; root.add(tray);
  } else { const tray = new T.Mesh(Tw.geometry(), wireMat(metal)); tray.castShadow = true; root.add(tray); }
  for (const sx of [-1, 1]) {
    seg(Ch, null, [sx * 0.25, rail, 0.38], [sx * 0.27, H(0.97), 0.5], 0.014, metal); // rear upright to handle
    const deckHeight = body === 'flatbed' ? 0.26 : b.y;
    seg(Ch, null, [sx * 0.21, rail, 0.0], [sx * 0.24, H(deckHeight), 0.1], 0.011, metal);
    seg(Ch, null, [sx * 0.19, rail, -0.3], [sx * 0.24, H(deckHeight), -0.3], 0.011, metal);
    seg(Ch, null, [sx * 0.23, H(0.235), 0.3], [sx * 0.25, rail, 0.38], 0.009, metal);
    bx(Ch, null, 0.05, 0.04, 0.06, sx * 0.17, rail - 0.01, -0.46, 0x3a3a40); // corner bumpers
  }
  for (const w of TD.wheels) bx(Ch, null, 0.06, 0.012, 0.06, w.x, H(TD.pivotH) + 0.006, w.z, metal);
  const chassis = new T.Mesh(Ch.geometry(), matV); chassis.castShadow = true; root.add(chassis);
  // ---- handle ----
  const handle = new T.Group(); handle.position.set(0, H(0.97), 0.5); root.add(handle);
  const Hb = new Batch();
  seg(Hb, null, [-0.29, 0.03, 0.03], [0.29, 0.03, 0.03], 0.012, metal);
  cy(Hb, null, 0.021, 0.44, 0, 0.03, 0.03, plastic, 12, 0, 0, Math.PI / 2);
  bx(Hb, null, 0.07, 0.05, 0.07, -0.22, 0.0, 0.01, 0xd21f26); // coin lock
  bx(Hb, null, 0.03, 0.012, 0.035, -0.22, 0.03, -0.02, 0xffd21f);
  for (let i = 0; i < 4; i++) bx(Hb, null, 0.012, 0.014, 0.012, -0.22 + i * 0.012, -0.03 - i * 0.018, 0.02, 0xb9bcc2); // chain
  if (vkey === 'pensioner') { bx(Hb, null, 0.22, 0.28, 0.12, 0.08, -0.17, 0.1, 0x4b2a5e); for (let i = 0; i < 4; i++) bx(Hb, null, 0.225, 0.012, 0.125, 0.08, -0.29 + i * 0.07, 0.1, 0xc23a2a); for (let i = 0; i < 3; i++) bx(Hb, null, 0.012, 0.285, 0.125, 0.0 + i * 0.08, -0.17, 0.1, 0x2a6a3a); }
  const handleMesh = new T.Mesh(Hb.geometry(), matV); handleMesh.castShadow = true; handle.add(handleMesh);
  // ---- casters ----
  const wheels = [];
  const wb = new Batch(); cy(wb, null, TD.r, 0.032, 0, 0, 0, 0x2b2b30, 12, 0, 0, Math.PI / 2); cy(wb, null, TD.r * 0.45, 0.036, 0, 0, 0, 0xe2e2e2, 8, 0, 0, Math.PI / 2);
  const wheelGeo = wb.geometry();
  const fb = new Batch(); bx(fb, null, 0.008, 0.1, 0.05, -0.022, -0.05, TD.trail * 0.5, metal); bx(fb, null, 0.008, 0.1, 0.05, 0.022, -0.05, TD.trail * 0.5, metal); bx(fb, null, 0.05, 0.012, 0.05, 0, 0, 0, metal);
  const forkGeo = fb.geometry();
  for (const w of TD.wheels) {
    const pivot = new T.Group(); pivot.position.set(w.x, H(TD.pivotH), w.z); root.add(pivot);
    const fork = new T.Mesh(forkGeo, matV); fork.castShadow = true; pivot.add(fork);
    const wheel = new T.Mesh(wheelGeo, matV); wheel.castShadow = true; wheel.position.set(0, TD.r - TD.pivotH, TD.trail); pivot.add(wheel);
    wheels.push({ pivot, wheel, fork, spin: 0 });
  }
  if (body === 'kiddie') {
    const kb = new Batch(), red = 0xd8322a, y0 = H(0.22), zc = -0.655;
    bx(kb, null, 0.6, 0.25, 0.4, 0, y0 + 0.125, zc, red); bx(kb, null, 0.6, 0.09, 0.14, 0, y0 + 0.045, zc - 0.25, 0x2a2a2e); // body and bumper
    bx(kb, null, 0.5, 0.012, 0.24, 0, y0 + 0.256, zc - 0.07, 0xb5241d); // bonnet
    for (const x of [-0.2, 0.2]) { cy(kb, null, 0.05, 0.02, x, y0 + 0.16, zc - 0.205, 0xffe9a8, 12, Math.PI / 2); bx(kb, null, 0.1, 0.03, 0.01, x, y0 + 0.08, zc - 0.203, 0xf4f2ea); } // headlamps and a smile
    bx(kb, null, 0.22, 0.03, 0.01, 0, y0 + 0.08, zc - 0.203, 0xf4f2ea);
    for (const x of [-0.31, 0.31]) for (const z of [zc - 0.11, zc + 0.11]) cy(kb, null, 0.085, 0.045, x, y0 + 0.03, z, 0x1c1c1e, 12, 0, 0, Math.PI / 2); // pretend wheels
    for (const x of [-0.275, 0.275]) { seg(kb, null, [x, y0 + 0.25, zc - 0.17], [x, H(0.945), zc - 0.12], 0.016, 0xf2c81f); seg(kb, null, [x, y0 + 0.25, zc + 0.16], [x, H(0.945), zc + 0.1], 0.016, 0xf2c81f); }
    bx(kb, null, 0.62, 0.03, 0.34, 0, H(0.955), zc - 0.03, 0xf2c81f); // roof
    cy(kb, null, 0.075, 0.016, 0, y0 + 0.36, zc - 0.03, 0x1c1c1e, 12, -0.9); seg(kb, null, [0, y0 + 0.25, zc - 0.09], [0, y0 + 0.36, zc - 0.03], 0.012, 0x1c1c1e); // steering wheel
    bx(kb, null, 0.3, 0.2, 0.03, 0, y0 + 0.33, zc + 0.16, 0x2a6fc9); // seat back
    const car = new T.Mesh(kb.geometry(), matV); car.castShadow = true; root.add(car);
  }
  if (vkey === 'tank') { const tb = new Batch(); for (const sx of [-1, 1]) seg(tb, null, [sx * 0.31, H(0.6), -0.52], [sx * 0.31, H(1.0), -0.52], 0.02, 0x2a2f2b); seg(tb, null, [-0.31, H(0.82), -0.53], [0.31, H(0.82), -0.53], 0.025, 0xffd21f); root.add(new T.Mesh(tb.geometry(), matV)); }
  if (vkey === 'green') { // a couple of plants in the basket and a tray of bedding on the bottom shelf
    const gb = new Batch();
    for (const [x, z, sc] of [[-0.1, -0.15, 1], [0.11, 0.08, 0.8]]) { cy(gb, null, 0.075 * sc, 0.13 * sc, x, H(b.y) + 0.07 * sc, z, 0xb5653a, 10); gb.add(GEO.ico1, M(x, H(b.y) + 0.2 * sc, z, 0.3, 1, 0, 0.12 * sc, 0.1 * sc, 0.12 * sc), 0x3f8a3a); }
    bx(gb, null, 0.34, 0.05, 0.4, 0, H(0.27), 0, 0x2a2a2e); for (let i = 0; i < 6; i++) gb.add(GEO.ico, M(-0.11 + (i % 3) * 0.11, H(0.32), -0.1 + Math.floor(i / 3) * 0.2, i, i, 0, 0.05, 0.04, 0.05), [0xd2486a, 0xf2c94a, 0x8a5ad2][i % 3]);
    const gm = new T.Mesh(gb.geometry(), matV); gm.castShadow = true; basket.add(gm); }
  if (vkey === 'demon') { const db = new Batch(); for (let i = 0; i < 3; i++) bx(db, null, 0.012, 0.05 + i * 0.03, 0.18, -t.x - 0.01, H(t.y) - 0.15, -0.3 + i * 0.12, [0xff3b1f, 0xffa21f, 0xffe21f][i]); root.add(new T.Mesh(db.geometry(), matV)); }
  return { root, basket, handle, wheels, plate };
}

// A parked trolley baked into static batches, so a row of them costs no draw calls of its own.
// solid: a batch drawn with the plain vertex-colour material; wires: a batch drawn with the 'wire' material.
const BAKED = new Map();
export function bakeTrolley(vkey, matrix, solid, wires) {
  let baked = BAKED.get(vkey);
  if (!baked) {
    const t = makeTrolley(vkey), S = new Batch(), Wr = new Batch(); t.root.updateMatrixWorld(true);
    t.root.traverse(o => { if (!o.isMesh || o === t.plate) return; if (o.material === trolleyMaterial) S.add(o.geometry, o.matrixWorld, null); else Wr.add(o.geometry, o.matrixWorld, o.material.color); });
    const seen = new Set(); t.root.traverse(o => { if (o.isMesh && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } });
    BAKED.set(vkey, baked = { solid: S.geometry(), wires: Wr.empty ? null : Wr.geometry() });
  }
  solid.add(baked.solid, matrix, null); if (baked.wires && wires) wires.add(baked.wires, matrix, null);
}

// ======================= SHOPPING =======================
export const ITEMS = {
  milk: { name: 'MILK', pts: 150, mass: 2.3, shape: ['cuboid', 0.06, 0.12, 0.06] },
  loo: { name: 'TOILET ROLL', pts: 200, mass: 0.7, shape: ['cuboid', 0.11, 0.075, 0.11] },
  tampons: { name: 'TAMPONS', pts: 110, mass: 0.15, shape: ['cuboid', 0.05, 0.06, 0.035] },
  pineapple: { name: 'PINEAPPLE', pts: 500, mass: 1.2, shape: ['cuboid', 0.07, 0.15, 0.07], bargain: true },
  sausage: { name: 'EMERGENCY SAUSAGE ROLL', pts: 750, mass: 0.4, shape: ['cuboid', 0.115, 0.045, 0.055], bargain: true },
  seed: { name: 'BARGAIN SEEDS', pts: 160, mass: 0.15, shape: ['cuboid', 0.06, 0.09, 0.032] },
  potPlant: { name: 'BEDDING PLANT', pts: 250, mass: 0.7, shape: ['cuboid', 0.07, 0.10, 0.07] },
  fishFood: { name: 'KOI FOOD', pts: 300, mass: 0.4, shape: ['cuboid', 0.07, 0.10, 0.05] },
  mincePie: { name: 'MINCE PIE', pts: 350, mass: 0.3, shape: ['cylinder', 0.045, 0.08] },
  gnome: { name: 'CLEARANCE GNOME', pts: 750, mass: 1.5, shape: ['cuboid', 0.07, 0.14, 0.07], bargain: true },
  balls: { name: 'GOLF BALLS', show: 4.4, pts: 200, mass: 0.3, shape: ['cuboid', 0.075, 0.03, 0.03] },
  sarnie: { name: 'CLUB SANDWICH', show: 4.6, pts: 400, mass: 0.3, shape: ['cuboid', 0.065, 0.05, 0.05] },
  cap: { name: 'FLAT CAP', show: 3.6, pts: 300, mass: 0.2, shape: ['cylinder', 0.03, 0.09] },
  flask: { name: 'HIP FLASK', show: 4.6, pts: 500, mass: 0.4, shape: ['cuboid', 0.045, 0.065, 0.02] },
  pint: { name: 'PINT OF BITTER', show: 4.4, pts: 600, mass: 0.6, shape: ['cylinder', 0.07, 0.042] },
};

const labelMats = {};
function lblMat(k) { if (!labelMats[k]) labelMats[k] = new T.MeshLambertMaterial({ map: labelTex(k) }); return labelMats[k]; }
const itemModels = new Map();
export function makeItemMesh(k) {
  const existing = itemModels.get(k);
  if (existing) return existing.clone();
  const g = new T.Group(), mv = lam();
  const B = new Batch();
  if (k === 'milk') { const m = new T.Mesh(GEO.box, lblMat('milk')); m.scale.set(0.12, 0.2, 0.12); m.position.y = -0.02; g.add(m); B.add(GEO.cyl8, M(0, 0.1, 0.02, 0, 0, 0, 0.03, 0.04, 0.03), 0xf4f4f0); B.add(GEO.cyl8, M(0, 0.125, 0.02, 0, 0, 0, 0.022, 0.02, 0.022), 0x2f9a4a); B.add(GEO.box, M(0, 0.03, -0.055, 0, 0, 0, 0.04, 0.12, 0.02), 0xf4f4f0); }
  else if (k === 'loo') { for (let i = 0; i < 4; i++) B.add(GEO.cyl12, M((i % 2 - 0.5) * 0.105, 0, (Math.floor(i / 2) - 0.5) * 0.105, 0, 0, 0, 0.052, 0.14, 0.052), 0xf8f8f8); const w = new T.Mesh(GEO.box, new T.MeshLambertMaterial({ map: labelTex('loo'), transparent: true, opacity: 0.55 })); w.scale.set(0.22, 0.12, 0.222); g.add(w); }
  else if (k === 'tampons') { const m = new T.Mesh(GEO.box, lblMat('tampons')); m.scale.set(0.1, 0.12, 0.07); g.add(m); }
  else if (k === 'pineapple') { B.add(GEO.ico1, M(0, -0.03, 0, 0, 0, 0, 0.07, 0.11, 0.07), 0xc98d2a); for (let i = 0; i < 6; i++) B.add(GEO.cone8, M(Math.cos(i) * 0.02, 0.12, Math.sin(i) * 0.02, Math.cos(i) * 0.4, 0, Math.sin(i) * 0.4, 0.02, 0.12, 0.012), 0x3f8a32); }
  else if (k === 'sausage') {
    B.add(GEO.cyl8, M(0, 0.005, 0, 0, 0, Math.PI / 2, 0.054, 0.23, 0.045), 0xd78e36);
    for (const x of [-0.063, 0, 0.063]) B.add(GEO.box, M(x, 0.05, 0, -0.1, -0.3, 0, 0.013, 0.009, 0.063), 0x9b521a);
    for (const x of [-0.114, 0.114]) B.add(GEO.cyl8, M(x, 0.006, 0, 0, 0, Math.PI / 2, 0.03, 0.006, 0.029), 0x975335);
  }
  else if (k === 'seed' || k === 'fishFood') {
    const seed = k === 'seed';
    B.add(GEO.box, M(0, 0, 0, 0, 0, 0, 0.12, 0.18, 0.065), seed ? 0xf0cd53 : 0x356e89);
    B.add(GEO.box, M(0, 0.013, -0.035, 0, 0, 0, 0.095, 0.09, 0.01), 0xf1ecd4);
    B.add(GEO.ico, M(0, 0.01, -0.045, 0, 0, 0, 0.039, 0.023, 0.012), seed ? 0x508847 : 0xe98d4b);
    B.add(GEO.box, M(0, -0.075, 0, 0, 0, 0, 0.124, 0.014, 0.068), seed ? 0x63964b : 0xe89c43);
  }
  else if (k === 'potPlant') {
    B.add(GEO.cyl8, M(0, -0.04, 0, 0, 0, 0, 0.068, 0.105, 0.068), 0xb66034);
    for (const [x, z] of [[0, 0], [-0.039, 0.017], [0.034, -0.02]]) {
      B.add(GEO.ico, M(x, 0.058, z, 0, 0, 0, 0.038, 0.07, 0.038), 0x43833c);
      B.add(GEO.ico, M(x, 0.105, z, 0, 0, 0, 0.027, 0.02, 0.027), 0xde6792);
    }
  }
  else if (k === 'mincePie') {
    B.add(GEO.cyl12, M(0, -0.012, 0, 0, 0, 0, 0.081, 0.06, 0.081), 0xbcb9ac);
    B.add(GEO.cyl12, M(0, 0.026, 0, 0, 0, 0, 0.077, 0.024, 0.077), 0xd19a55);
    for (let j = 0; j < 4; j++) B.add(GEO.box, M(0, 0.041, 0, 0, j * Math.PI / 4, 0, 0.018, 0.012, 0.09), 0xf3dcab);
  }
  else if (k === 'gnome') { B.add(GEO.cyl8, M(0, -0.06, 0, 0, 0, 0, 0.055, 0.08, 0.05), 0x2f62b8); B.add(GEO.cyl8, M(0, 0.02, 0, 0, 0, 0, 0.05, 0.08, 0.045), 0xc8402f); B.add(GEO.sph, M(0, 0.08, 0, 0, 0, 0, 0.04, 0.04, 0.04), 0xf0c8a0); B.add(GEO.cone8, M(0, 0.06, 0.015, 0, 0, 0, 0.04, 0.05, 0.03), 0xf4f4f4); B.add(GEO.cone8, M(0, 0.15, 0, 0, 0, 0, 0.042, 0.1, 0.042), 0xd21f26); }
  else if (k === 'balls') { B.add(GEO.box, M(0, -0.012, 0, 0, 0, 0, 0.16, 0.036, 0.06), 0x1f5a36); for (const x of [-0.05, 0, 0.05]) B.add(GEO.ico1, M(x, 0.018, 0, 0, x * 9, 0, 0.026, 0.026, 0.026), 0xf8f8f4); B.add(GEO.box, M(0, -0.012, -0.031, 0, 0, 0, 0.12, 0.02, 0.004), 0xf2c81f); }
  else if (k === 'sarnie') {
    for (const [y, h, c, w] of [[-0.04, 0.02, 0xd9b77a, 0.13], [-0.022, 0.012, 0x6a9a48, 0.14], [-0.008, 0.014, 0xd8482e, 0.125], [0.006, 0.012, 0xf2e6b0, 0.13], [0.022, 0.02, 0xd9b77a, 0.13], [0.036, 0.01, 0xe9c88a, 0.128]]) B.add(GEO.prism, M(0, y - h / 2 + 0.01, 0, Math.PI / 2, 0, 0, w, 0.1, h), c);
    B.add(GEO.cyl6, M(0, 0.06, -0.01, 0, 0, 0, 0.004, 0.09, 0.004), 0xc9a675); B.add(GEO.ico, M(0, 0.105, -0.01, 0, 0, 0, 0.013, 0.013, 0.013), 0x4c7a35);
  }
  else if (k === 'cap') { B.add(GEO.sph, M(0, -0.005, 0.01, 0, 0, 0, 0.088, 0.034, 0.1), 0x7a6a4a); B.add(GEO.box, M(0, -0.022, -0.085, 0.12, 0, 0, 0.12, 0.012, 0.07), 0x6a5a3e); B.add(GEO.ico, M(0, 0.03, 0.01, 0, 0, 0, 0.012, 0.008, 0.012), 0x5a4a32); for (const x of [-0.04, 0.04]) B.add(GEO.box, M(x, 0.012, 0.01, 0, 0, 0, 0.006, 0.03, 0.17), 0x9a8a62); }
  else if (k === 'flask') { B.add(GEO.cyl12, M(0, -0.008, 0, 0, 0, 0, 0.046, 0.11, 0.021), 0xc5c9cf); B.add(GEO.cyl8, M(0.012, 0.058, 0, 0, 0, 0, 0.014, 0.022, 0.014), 0x8a8d92); B.add(GEO.box, M(0, -0.01, -0.0215, 0, 0, 0, 0.05, 0.05, 0.002), 0x7a2f24); }
  else if (k === 'pint') { B.add(GEO.cyl12, M(0, -0.012, 0, 0, 0, 0, 0.04, 0.115, 0.04), 0xa8611c); B.add(GEO.cyl12, M(0, 0.056, 0, 0, 0, 0, 0.043, 0.022, 0.043), 0xf7f0dc); B.add(GEO.cyl12, M(0, 0.02, 0, 0, 0, 0, 0.0435, 0.012, 0.0435), 0xc98a3a); }
  if (!B.empty) { const m = new T.Mesh(B.geometry(), mv); g.add(m); }
  if (ITEMS[k].bargain) { const st = new T.Mesh(new T.PlaneGeometry(0.12, 0.06), new T.MeshBasicMaterial({ map: labelTex('reduced'), transparent: true, alphaTest: 0.3, side: T.DoubleSide })); st.position.set(0, 0.02, 0.08); g.add(st); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  itemModels.set(k, g);
  return g.clone();
}

// ======================= PROPS =======================
export function makeBin(lidColor) {
  const B = new Batch(), g = new T.Group();
  // UK 240L wheelie bin: body tapers to the bottom; origin at the body centre
  const body = new T.CylinderGeometry(0.5, 0.42, 1, 4, 1); body.rotateY(Math.PI / 4);
  B.add(body, M(0, -0.03, 0, 0, 0, 0, 0.82, 0.96, 1.02), lidColor === 0x2a2a2c ? 0x2f2f33 : 0x3b3f45);
  B.add(GEO.box, M(0, 0.47, 0.37, 0, 0, 0, 0.6, 0.05, 0.08), 0x2a2a2c);
  cy(B, null, 0.1, 0.05, -0.25, -0.43, 0.32, 0x202022, 10, 0, 0, Math.PI / 2); cy(B, null, 0.1, 0.05, 0.25, -0.43, 0.32, 0x202022, 10, 0, 0, Math.PI / 2);
  B.add(GEO.box, M(0, -0.1, -0.375, 0, 0, 0, 0.3, 0.12, 0.02), 0xf4f4f4);
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; m.receiveShadow = true; g.add(m);
  const lidG = new T.Group(); lidG.position.set(0, 0.5, 0.36); g.add(lidG);
  const LB = new Batch(); LB.add(GEO.box, M(0, 0.02, -0.37, 0, 0, 0, 0.62, 0.05, 0.76), lidColor); const lid = new T.Mesh(LB.geometry(), lam()); lid.castShadow = true; lidG.add(lid);
  return { group: g, lid: lidG };
}
export function makeFlag(color = 0xd8322a) {
  const B = new Batch();
  B.add(GEO.cyl6, M(0, 0, 0, 0, 0, 0, 0.014, 2.2, 0.014), 0xf4f2ea); for (let i = 0; i < 3; i++) B.add(GEO.cyl6, M(0, -0.9 + i * 0.5, 0, 0, 0, 0, 0.0155, 0.12, 0.0155), 0x1c1c1e);
  B.add(GEO.box, M(0.2, 0.93, 0, 0, 0, 0, 0.4, 0.26, 0.012), color); B.add(GEO.box, M(0.2, 0.93, 0, 0, 0, 0, 0.14, 0.1, 0.014), 0xf4f2ea);
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; return m;
}
export function makeCone() {
  const B = new Batch();
  B.add(GEO.box, M(0, -0.34, 0, 0, 0, 0, 0.36, 0.04, 0.36), 0x202022);
  B.add(GEO.cone12, M(0, 0.0, 0, 0, 0, 0, 0.16, 0.68, 0.16), 0xff6a14);
  B.add(GEO.cyl12, M(0, 0.02, 0, 0, 0, 0, 0.085, 0.1, 0.085), 0xf2f2f2);
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; return m;
}
export function makeBarrier() {
  const B = new Batch();
  for (let i = 0; i < 6; i++) B.add(GEO.box, M(-0.83 + i * 0.333, 0.25, 0, 0, 0, 0, 0.333, 0.16, 0.04), i % 2 ? 0xffffff : 0xd0202a);
  for (const sx of [-1, 1]) { B.add(GEO.box, M(sx * 0.9, -0.05, 0, 0, 0, 0, 0.05, 0.9, 0.05), 0x2a2a2a); B.add(GEO.box, M(sx * 0.9, -0.48, 0, 0, 0, 0, 0.06, 0.06, 0.5), 0x2a2a2a); }
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; return m;
}
export function makePicket(w = 2.4, h = 0.9) {
  const B = new Batch();
  for (let x = -w / 2 + 0.06; x < w / 2; x += 0.14) { B.add(GEO.box, M(x, 0, 0, 0, 0, 0, 0.08, h, 0.02), 0xf4f2ea); B.add(GEO.box, M(x, h / 2 + 0.03, 0, 0, Math.PI / 4, 0, 0.056, 0.056, 0.02), 0xf4f2ea); }
  B.add(GEO.box, M(0, h * 0.25, 0.02, 0, 0, 0, w, 0.06, 0.02), 0xe8e6de); B.add(GEO.box, M(0, -h * 0.25, 0.02, 0, 0, 0, w, 0.06, 0.02), 0xe8e6de);
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; return m;
}
export function makeHeras(w = 3.4, h = 2.0) {
  const g = new T.Group();
  const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: TX.mesh, alphaTest: 0.4, side: T.DoubleSide, color: 0xd8dcd6 }));
  p.material.map = TX.mesh.clone(); p.material.map.needsUpdate = true; p.material.map.repeat.set(w * 2.5, h * 2.5); g.add(p);
  const B = new Batch(); seg(B, null, [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], 0.02, 0xb9bcc2); seg(B, null, [-w / 2, h / 2, 0], [w / 2, h / 2, 0], 0.02, 0xb9bcc2); seg(B, null, [-w / 2, -h / 2, 0], [-w / 2, h / 2, 0], 0.02, 0xb9bcc2); seg(B, null, [w / 2, -h / 2, 0], [w / 2, h / 2, 0], 0.02, 0xb9bcc2);
  for (const sx of [-1, 1]) B.add(GEO.box, M(sx * w / 2, -h / 2 - 0.05, 0, 0, 0, 0, 0.25, 0.12, 0.6), 0x8a8a85);
  const fr = new T.Mesh(B.geometry(), lam()); fr.castShadow = true; g.add(fr); p.castShadow = true;
  return g;
}
export function makePallet() {
  const B = new Batch();
  for (let i = 0; i < 5; i++) B.add(GEO.box, M(-0.48 + i * 0.24, 0.05, 0, 0, 0, 0, 0.14, 0.025, 1.2), 0xb8935e);
  for (const z of [-0.55, 0, 0.55]) B.add(GEO.box, M(0, -0.03, z, 0, 0, 0, 1.0, 0.1, 0.1), 0xa07e4e);
  for (let i = 0; i < 8; i++) B.add(GEO.box, M((i % 4 - 1.5) * 0.24, 0.17 + Math.floor(i / 4) * 0.1, (Math.floor(i / 4) - 0.5) * 0.3, 0, 0, 0, 0.22, 0.08, 0.1), 0xa4523a);
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; m.receiveShadow = true; return m;
}
export function makePot(color = 0xb5603a) {
  const B = new Batch(); B.add(new T.CylinderGeometry(0.24, 0.17, 0.4, 10), M(0, 0, 0), color);
  for (let i = 0; i < 5; i++) B.add(GEO.ico, M(Math.cos(i * 1.3) * 0.1, 0.32 + (i % 2) * 0.08, Math.sin(i * 1.3) * 0.1, i, i, 0, 0.14, 0.13, 0.14), [0x4c8a3a, 0x5f9c44, 0xd2486a, 0xf2c94a][i % 4]);
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; return m;
}
export function makeCompost() { const B = new Batch(); B.add(GEO.box, M(0, 0, 0, 0, 0, 0, 0.55, 0.16, 0.85), 0x2f6b32); B.add(GEO.box, M(0, 0.081, 0.1, 0, 0, 0, 0.3, 0.005, 0.3), 0xf2e6c8); const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; return m; }
export function makePane(w = 1.0, h = 1.6) { const m = new T.Mesh(new T.BoxGeometry(w, h, 0.02), new T.MeshLambertMaterial({ color: 0xbfe0e8, transparent: true, opacity: 0.45 })); return m; }

// ======================= PEOPLE & ANIMALS =======================
const PEOPLE = {
  lollipop: { top: 0xf4f4f0, legs: 0x2a2a36, shoes: 0x1a1a1a, skin: 0xf0c8a8, hair: 0xb8b8b8, hat: 'peak', h: 0.98, hivis: true },
};
export function makePerson(kind) {
  const P = PEOPLE[kind] || PEOPLE.lollipop, s = P.h, mat = lam();
  const g = new T.Group(); const body = new T.Group(); body.scale.setScalar(s); g.add(body);
  const part = (fn) => { const B = new Batch(); fn(B); const m = new T.Mesh(B.geometry(), mat); m.castShadow = true; return m; };
  const torso = part(B => {
    B.add(GEO.box, M(0, 1.18, 0, 0, 0, 0, 0.44, 0.6, 0.25), P.top);
    if (P.hivis) { B.add(GEO.box, M(0, 1.18, 0, 0, 0, 0, 0.45, 0.6, 0.26), 0xe8f23a); B.add(GEO.box, M(0, 1.1, 0, 0, 0, 0, 0.46, 0.05, 0.27), 0xd8d8d8); }
    B.add(GEO.box, M(0, 0.86, 0, 0, 0, 0, 0.42, 0.14, 0.24), P.legs);
    B.add(GEO.cyl8, M(0, 1.5, 0, 0, 0, 0, 0.06, 0.1, 0.06), P.skin);
  });
  body.add(torso);
  const head = new T.Group(); head.position.set(0, 1.62, 0); body.add(head);
  head.add(part(B => {
    B.add(GEO.ico1, M(0, 0, 0, 0, 0, 0, 0.12, 0.135, 0.12), P.skin);
    B.add(GEO.box, M(0, -0.01, -0.12, 0, 0, 0, 0.03, 0.04, 0.03), P.skin);
    B.add(GEO.box, M(-0.04, 0.03, -0.11, 0, 0, 0, 0.025, 0.018, 0.01), 0x1a1a1a); B.add(GEO.box, M(0.04, 0.03, -0.11, 0, 0, 0, 0.025, 0.018, 0.01), 0x1a1a1a);
    if (P.hat === 'peak') { B.add(GEO.cyl12, M(0, 0.1, 0, 0, 0, 0, 0.13, 0.07, 0.13), 0xf4f4f0); B.add(GEO.box, M(0, 0.08, -0.13, -0.2, 0, 0, 0.2, 0.02, 0.1), 0x1a1a1a); }
    else B.add(GEO.ico1, M(0, 0.05, 0.02, 0, 0, 0, 0.125, 0.1, 0.12), P.hair);
  }));
  const limb = (x, y, len, w, colTop, colEnd, endH) => { const grp = new T.Group(); grp.position.set(x, y, 0); body.add(grp); grp.add(part(B => { B.add(GEO.box, M(0, -len / 2, 0, 0, 0, 0, w, len, w * 1.1), colTop); B.add(GEO.box, M(0, -len - endH / 2, -0.03, 0, 0, 0, w * 1.05, endH, w * 1.6), colEnd); })); return grp; };
  const legL = limb(-0.11, 0.82, 0.74, 0.15, P.legs, P.shoes, 0.08), legR = limb(0.11, 0.82, 0.74, 0.15, P.legs, P.shoes, 0.08);
  const armL = limb(-0.29, 1.44, 0.56, 0.11, P.hivis ? 0xe8f23a : P.top, P.skin, 0.09), armR = limb(0.29, 1.44, 0.56, 0.11, P.hivis ? 0xe8f23a : P.top, P.skin, 0.09);
  let sign = null;
  if (kind === 'lollipop') {
    sign = new T.Group(); sign.position.set(0.36, 1, -0.05); body.add(sign);
    sign.add(part(B => {
      B.add(GEO.cyl8, M(0, -0.1, 0, 0, 0, 0, 0.02, 1.8, 0.02), 0xf2f2f2);
      B.add(GEO.cyl16, M(0, 0.9, 0, Math.PI / 2, 0, 0, 0.3, 0.02, 0.3), 0xd0202a);
      B.add(GEO.cyl16, M(0, 0.9, -0.012, Math.PI / 2, 0, 0, 0.25, 0.01, 0.25), 0xffffff);
    }));
    const label = signTex(128, 64, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.font = '700 46px "Barlow Condensed",Arial';
      g.fillText('STOP', 64, 48);
    });
    const face = new T.Mesh(new T.PlaneGeometry(0.4, 0.2), new T.MeshBasicMaterial({ map: label, transparent: true }));
    face.position.set(0, 0.9, -0.025); face.rotation.y = Math.PI; sign.add(face);
  }
  return { group: g, body, head, legL, legR, armL, armR, torso, sign, kind };
}
export function makeDuck(drake) {
  const B = new Batch();
  B.add(GEO.sph, M(0, 0.08, 0, 0, 0, 0, 0.13, 0.08, 0.2), drake ? 0xb8b4ac : 0x8a6a48);
  B.add(GEO.sph, M(0, 0.1, -0.12, 0, 0, 0, 0.09, 0.08, 0.08), drake ? 0x7a4a3a : 0x8a6a48);
  B.add(GEO.box, M(0, 0.13, 0.17, -0.4, 0, 0, 0.08, 0.04, 0.08), drake ? 0x2a2a2a : 0x6a5038);
  B.add(GEO.sph, M(0, 0.24, -0.15, 0, 0, 0, 0.065, 0.07, 0.07), drake ? 0x1f6a3a : 0x7a5a3c);
  if (drake) B.add(GEO.cyl8, M(0, 0.18, -0.15, 0, 0, 0, 0.05, 0.015, 0.05), 0xf2f2f2);
  B.add(GEO.box, M(0, 0.22, -0.23, 0, 0, 0, 0.05, 0.02, 0.07), 0xf2a21f);
  B.add(GEO.box, M(-0.11, 0.1, 0.02, 0, 0, 0, 0.03, 0.05, 0.14), drake ? 0x3a4a8a : 0x6a5038); B.add(GEO.box, M(0.11, 0.1, 0.02, 0, 0, 0, 0.03, 0.05, 0.14), drake ? 0x3a4a8a : 0x6a5038);
  const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; return m;
}

// ======================= VEHICLES =======================
const CARCOLS = [0xb8bcc4, 0xb3202a, 0x2a4f9c, 0xf2f2ee, 0x1c1c20, 0x1f4d36, 0x8a8f96, 0x5a2a6a, 0xd2a21f];
// ---------- cars ----------
// Each body is a side profile extruded across the width with rounded edges, with a narrower glasshouse on top
// that leans in towards the roof. Shapes are built once per kind and recoloured per car.
const CAR_GEO = {};
const sideX = (draw, width, bt, bs, seg = 5) => {
  const s = new T.Shape(); draw(s);
  const g = new T.ExtrudeGeometry(s, { depth: width - 2 * bt, bevelEnabled: bt > 0, bevelThickness: bt, bevelSize: bs, bevelSegments: 2, curveSegments: seg, steps: 1 });
  g.applyMatrix4(new T.Matrix4().makeRotationY(-Math.PI / 2)); g.translate((width - 2 * bt) / 2, 0, 0); return g;
};
const polyS = pts => s => { s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); };
const archTo = (s, uc, yc, r, y0) => { const a = Math.asin(clamp((y0 - yc) / r, -1, 1)); s.absarc(uc, yc, r, Math.PI - a, a, true); };
const tumble = (g, y0, y1, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = clamp((p.getY(i) - y0) / (y1 - y0), 0, 1); p.setX(i, p.getX(i) * (1 - k * t)); } p.needsUpdate = true; return g; };
// glass lying along a→b of the side profile (outside is to the left of a→b), pushed out by off
function pane(B, a, b, off, w, t0, t1, col) {
  const du = b[0] - a[0], dv = b[1] - a[1], len = Math.hypot(du, dv), d = [du / len, dv / len], n = [-d[1], d[0]], tm = (t0 + t1) / 2;
  B.add(GEO.box, M(0, a[1] + dv * tm + n[1] * off, a[0] + du * tm + n[0] * off, Math.atan2(-d[1], d[0]), 0, 0, w, 0.014, len * (t1 - t0)), col);
}
// side windows: thin prisms through the glasshouse; only their ends show, on each side
function windows(B, list, width, col) { for (const pts of list) B.add(sideX(polyS(pts), width, 0, 0, 1), null, col); }
const GLASS = 0x26303a;
function carParts(kind) {
  if (CAR_GEO[kind]) return CAR_GEO[kind];
  const P = { body: [], glass: null }, G = new Batch();
  if (kind === 'hatch' || kind === 'estate') {
    const est = kind === 'estate', L = est ? 4.5 : 3.9, W = 1.72, f = -L / 2 + 0.04, b = L / 2 - 0.04, wz = L / 2 - 0.75, y0 = 0.26, rY = est ? 1.46 : 1.41, cw = W - 0.2;
    P.body.push(sideX(s => {
      s.moveTo(f + 0.16, y0); archTo(s, -wz, 0.32, 0.46, y0); archTo(s, wz, 0.32, 0.46, y0);
      s.lineTo(b - 0.16, y0); s.quadraticCurveTo(b, y0, b, y0 + 0.16); s.lineTo(b, 0.7); s.quadraticCurveTo(b, 0.88, b - 0.2, 0.88);
      s.lineTo(-wz + 0.35, 0.86); s.quadraticCurveTo(f + 0.36, 0.84, f + 0.16, 0.73); s.quadraticCurveTo(f, 0.7, f, 0.56); s.lineTo(f, y0 + 0.16); s.quadraticCurveTo(f, y0, f + 0.16, y0);
    }, W, 0.1, 0.04));
    const ws0 = [-wz + 0.22, 0.8], ws1 = [-wz + 0.94, rY - 0.06];
    const rear = est ? [[b - 0.3, rY], [b - 0.14, rY], [b - 0.12, rY - 0.16], [b - 0.06, 0.8]] : [[b - 0.69, rY - 0.01], [b - 0.41, rY - 0.01], [b - 0.33, rY - 0.15], [b - 0.12, 0.8]];
    const cab = sideX(s => {
      s.moveTo(ws0[0], ws0[1]); s.lineTo(ws1[0], ws1[1]); s.quadraticCurveTo(-wz + 1.06, rY, -wz + 1.24, rY);
      s.lineTo(rear[0][0], rear[0][1]); s.quadraticCurveTo(rear[1][0], rear[1][1], rear[2][0], rear[2][1]); s.lineTo(rear[3][0], rear[3][1]);
    }, cw, 0.1, 0.04);
    P.body.push(tumble(cab, 0.9, rY + 0.04, 0.13));
    const wl = Math.hypot(ws1[0] - ws0[0], ws1[1] - ws0[1]), wd = [(ws1[0] - ws0[0]) / wl, (ws1[1] - ws0[1]) / wl];
    const uIn = v => ws0[0] + 0.08 / wd[1] + (v - ws0[1]) * wd[0] / wd[1], lo = 0.97, hi = rY - 0.08;
    const wins = est
      ? [[[uIn(lo), lo], [uIn(hi), hi], [0.02, hi], [0.02, lo]], [[0.14, lo], [0.14, hi], [1.05, hi], [1.05, lo]], [[1.17, lo], [1.17, hi], [b - 0.42, hi], [b - 0.3, lo]]]
      : [[[uIn(lo), lo], [uIn(hi), hi], [0.3, hi], [0.3, lo]], [[0.42, lo], [0.42, hi], [1.15, hi], [1.38, lo]]];
    windows(G, wins, cw + 0.012, GLASS);
    pane(G, ws0, ws1, 0.047, cw - 0.3, 0.18, 0.93, GLASS);
    if (est) pane(G, rear[2], rear[3], 0.047, cw - 0.34, 0.05, 0.5, GLASS); else pane(G, rear[2], rear[3], 0.047, cw - 0.34, 0.08, 0.86, GLASS);
    P.glass = tumble(G.geometry(), 0.9, rY + 0.04, 0.13);
    P.dims = { L, W, H: est ? 1.5 : 1.45, wheelX: W / 2 - 0.13, wheelZ: wz };
    P.trim = (B, c) => {
      for (const sx of [-1, 1]) {
        B.add(GEO.box, M(sx * 0.6, 0.6, -L / 2 + 0.05, 0, 0, 0, 0.32, 0.12, 0.1), 0xfff2c8);                 // headlamps
        B.add(GEO.box, M(sx * 0.68, 0.68, L / 2 - 0.025, 0, 0, 0, 0.24, 0.15, 0.06), 0xc81f28);              // tail lamps
        B.add(GEO.box, M(sx * (W / 2 + 0.03), 0.98, -wz + 0.42, 0, 0, 0, 0.1, 0.08, 0.06), c);                 // mirrors
        B.add(GEO.box, M(sx * (W / 2 + 0.005), 0.78, -wz + 0.95, 0, 0, 0, 0.02, 0.03, 0.14), 0x2a2a2e);      // door handle
      }
      B.add(GEO.box, M(0, 0.5, -L / 2 + 0.01, 0, 0, 0, 0.6, 0.1, 0.05), 0x2a2a2e);                            // grille
      for (const sz of [-1, 1]) B.add(GEO.box, M(0, 0.33, sz * (L / 2 - 0.05), 0, 0, 0, W - 0.22, 0.13, 0.12), 0x2e2e32); // bumpers
      B.add(GEO.box, M(0, 0.42, -L / 2 - 0.015, 0, 0, 0, 0.52, 0.11, 0.02), 0xf6f6f2); B.add(GEO.box, M(0, 0.55, L / 2 - 0.005, 0, 0, 0, 0.52, 0.11, 0.02), 0xf2c81f);
      wheel4(B, W / 2 - 0.13, wz, 0.32);
    };
    P.lamps = [[0.6, 0.6, -L / 2 + 0.04], [0.68, 0.68, L / 2 - 0.02]];
  } else if (kind === 'van') {
    const L = 5.2, W = 1.95, f = -L / 2 + 0.04, b = L / 2 - 0.04, y0 = 0.3;
    P.body.push(tumble(sideX(s => {
      s.moveTo(f + 0.14, y0); archTo(s, -1.6, 0.36, 0.5, y0); archTo(s, 1.6, 0.36, 0.5, y0);
      s.lineTo(b - 0.1, y0); s.quadraticCurveTo(b, y0, b, y0 + 0.1); s.lineTo(b, 2.06); s.quadraticCurveTo(b, 2.26, b - 0.2, 2.26);
      s.lineTo(-1.25, 2.26); s.quadraticCurveTo(-1.6, 2.26, -1.7, 2.04); s.lineTo(-2.06, 1.32); s.quadraticCurveTo(-2.14, 1.17, -2.3, 1.15); s.quadraticCurveTo(f, 1.12, f, 0.9);
      s.lineTo(f, y0 + 0.14); s.quadraticCurveTo(f, y0, f + 0.14, y0);
    }, W, 0.12, 0.04), 1.3, 2.3, 0.05));
    const uIn = v => -2.06 + 0.08 / 0.894 + (v - 1.32) * 0.5;
    windows(G, [[[uIn(1.4), 1.4], [uIn(1.98), 1.98], [-1.02, 1.98], [-1.02, 1.4]]], W + 0.012, GLASS);
    pane(G, [-2.06, 1.32], [-1.7, 2.04], 0.047, W - 0.4, 0.08, 0.93, GLASS);
    P.glass = tumble(G.geometry(), 1.3, 2.3, 0.05);
    P.dims = { L, W, H: 2.3, wheelX: W / 2 - 0.15, wheelZ: 1.6 };
    P.trim = (B) => {
      for (const sx of [-1, 1]) {
        B.add(GEO.box, M(sx * 0.68, 0.98, -L / 2 + 0.05, 0, 0, 0, 0.3, 0.15, 0.1), 0xfff2c8);
        B.add(GEO.box, M(sx * 0.86, 1.0, L / 2 - 0.02, 0, 0, 0, 0.13, 0.34, 0.06), 0xc81f28);
        B.add(GEO.box, M(sx * 0.42, 1.8, L / 2 - 0.006, 0, 0, 0, 0.62, 0.42, 0.03), GLASS);                   // rear door windows
        B.add(GEO.box, M(sx * (W / 2 + 0.05), 1.55, -1.72, 0, 0, 0, 0.06, 0.24, 0.14), 0x2a2a2e);
      }
      B.add(GEO.box, M(0, 0.72, -L / 2 + 0.01, 0, 0, 0, 0.9, 0.22, 0.05), 0x2a2a2e);
      for (const sz of [-1, 1]) B.add(GEO.box, M(0, 0.42, sz * (L / 2 - 0.05), 0, 0, 0, W - 0.26, 0.2, 0.14), 0x2e2e32);
      B.add(GEO.box, M(0, 0.52, -L / 2 - 0.025, 0, 0, 0, 0.52, 0.11, 0.02), 0xf6f6f2); B.add(GEO.box, M(0, 0.62, L / 2 + 0.025, 0, 0, 0, 0.52, 0.11, 0.02), 0xf2c81f);
      wheel4(B, W / 2 - 0.15, 1.6, 0.36);
    };
    P.lamps = [[0.68, 0.98, -L / 2 + 0.04], [0.86, 1.0, L / 2 - 0.01]];
  } else { // robin
    const L = 3.3, W = 1.45, f = -L / 2 + 0.04, b = L / 2 - 0.04, y0 = 0.24, cw = W - 0.14;
    P.body.push(sideX(s => {
      s.moveTo(f + 0.18, y0); archTo(s, 0.95, 0.27, 0.36, y0); s.lineTo(b - 0.14, y0); s.quadraticCurveTo(b, y0, b, y0 + 0.14); s.lineTo(b, 0.66); s.quadraticCurveTo(b, 0.8, b - 0.16, 0.8);
      s.lineTo(-0.55, 0.8); s.quadraticCurveTo(-1.3, 0.76, f + 0.12, 0.6); s.quadraticCurveTo(f, 0.56, f, 0.44); s.lineTo(f, y0 + 0.14); s.quadraticCurveTo(f, y0, f + 0.18, y0);
    }, W, 0.09, 0.04));
    const ws0 = [-0.62, 0.76], ws1 = [-0.1, 1.3];
    P.body.push(tumble(sideX(s => { s.moveTo(ws0[0], ws0[1]); s.lineTo(ws1[0], ws1[1]); s.quadraticCurveTo(0.0, 1.36, 0.14, 1.36); s.lineTo(0.85, 1.35); s.quadraticCurveTo(1.15, 1.34, 1.25, 1.2); s.lineTo(1.5, 0.76); }, cw, 0.09, 0.04), 0.84, 1.4, 0.1));
    const wl = Math.hypot(0.52, 0.54), wd = [0.52 / wl, 0.54 / wl], uIn = v => ws0[0] + 0.08 / wd[1] + (v - ws0[1]) * wd[0] / wd[1];
    windows(G, [[[uIn(0.9), 0.9], [uIn(1.28), 1.28], [0.4, 1.28], [0.4, 0.9]], [[0.52, 0.9], [0.52, 1.28], [0.9, 1.28], [1.12, 0.9]]], cw + 0.012, GLASS);
    pane(G, ws0, ws1, 0.047, cw - 0.28, 0.16, 0.92, GLASS); pane(G, [1.25, 1.2], [1.5, 0.76], 0.047, cw - 0.32, 0.1, 0.8, GLASS);
    P.glass = tumble(G.geometry(), 0.84, 1.4, 0.1);
    P.dims = { L, W, H: 1.4 };
    P.trim = (B) => {
      for (const sx of [-1, 1]) { B.add(GEO.box, M(sx * 0.48, 0.5, -L / 2 + 0.05, 0, 0, 0, 0.24, 0.12, 0.1), 0xfff2c8); B.add(GEO.box, M(sx * 0.55, 0.6, L / 2 - 0.02, 0, 0, 0, 0.16, 0.14, 0.05), 0xc81f28); }
      for (const sz of [-1, 1]) B.add(GEO.box, M(0, 0.3, sz * (L / 2 - 0.05), 0, 0, 0, W - 0.2, 0.11, 0.1), 0x2e2e32);
      B.add(GEO.box, M(0, 0.4, -L / 2 - 0.01, 0, 0, 0, 0.44, 0.1, 0.02), 0xf6f6f2); B.add(GEO.box, M(0, 0.48, L / 2 - 0.0, 0, 0, 0, 0.44, 0.1, 0.02), 0xf2c81f);
      tyre(B, 0, 0.27, -1.1, 0.27, 0.17); tyre(B, -(W / 2 - 0.1), 0.27, 0.95, 0.27, 0.18); tyre(B, W / 2 - 0.1, 0.27, 0.95, 0.27, 0.18);
    };
    P.lamps = [[0.48, 0.5, -L / 2 + 0.04], [0.55, 0.6, L / 2 - 0.01]];
  }
  CAR_GEO[kind] = P; return P;
}
function tyre(B, x, y, z, r, w) { cy(B, null, r, w, x, y, z, 0x1c1c1e, 8, 0, 0, Math.PI / 2); cy(B, null, r * 0.58, w + 0.01, x, y, z, 0xb8bcc4, 10, 0, 0, Math.PI / 2); cy(B, null, r * 0.2, w + 0.02, x, y, z, 0x6a6e76, 6, 0, 0, Math.PI / 2); }
function wheel4(B, x, z, r) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) tyre(B, sx * x, r, sz * z, r, 0.21); }
export function makeCar(kind, color, seed = 1) {
  const r = rng(seed), c = color != null ? color : pick(r, CARCOLS), P = carParts(kind === 'van' || kind === 'robin' || kind === 'estate' ? kind : 'hatch'), B = new Batch();
  for (const g of P.body) B.add(g, null, c);
  B.add(P.glass, null, null); P.trim(B, c);
  const g = new T.Group(); const m = new T.Mesh(B.geometry(), lam()); m.castShadow = true; m.receiveShadow = true; g.add(m);
  // hazard lamps that flash when the alarm goes off
  const IB = new Batch(); for (const [lx, ly, lz] of P.lamps) for (const sx of [-1, 1]) IB.add(GEO.box, M(sx * lx, ly, lz, 0, 0, 0, 0.2, 0.13, 0.1), 0xffa21f);
  const ind = new T.Mesh(IB.geometry(), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 })); ind.visible = false; m.add(ind);
  return { group: g, ind, shell: P.body, ...P.dims };
}
let BUS_GEO = null;
export function makeBus() {
  const red = 0xc81e24, L = 10.8, W = 2.5, f = -L / 2 + 0.04, b = L / 2 - 0.04, y0 = 0.32;
  if (!BUS_GEO) {
    const G = new Batch();
    G.add(sideX(s => {
      s.moveTo(f + 0.2, y0); archTo(s, -3.6, 0.5, 0.64, y0); archTo(s, 3.4, 0.5, 0.64, y0); s.lineTo(b - 0.2, y0); s.quadraticCurveTo(b, y0, b, y0 + 0.2);
      s.lineTo(b, 3.86); s.quadraticCurveTo(b, 4.26, b - 0.4, 4.26); s.lineTo(f + 0.45, 4.26); s.quadraticCurveTo(f, 4.26, f, 3.8); s.lineTo(f, y0 + 0.2); s.quadraticCurveTo(f, y0, f + 0.2, y0);
    }, W, 0.16, 0.04), null, red);
    G.add(sideX(polyS([[f + 0.03, 2.0], [b - 0.03, 2.0], [b - 0.03, 2.2], [f + 0.03, 2.2]]), W + 0.02, 0.17, 0.06, 1), null, 0xe8e4da); // the cream band between decks
    windows(G, [[[-4.0, 1.15], [4.6, 1.15], [4.6, 1.95], [-4.0, 1.95]], [[-5.0, 2.8], [5.0, 2.8], [5.0, 3.72], [-5.0, 3.72]]], W + 0.012, 0x26303a);
    for (const z of [-2.9, -1.6, -0.3, 1.0, 2.3, 3.6]) G.add(GEO.box, M(0, 3.26, z, 0, 0, 0, W + 0.03, 0.92, 0.09), red);           // upper deck pillars
    for (const z of [-1.3, 0.4, 2.1, 3.8]) G.add(GEO.box, M(0, 1.55, z, 0, 0, 0, W + 0.03, 0.8, 0.09), red);                   // lower deck pillars
    G.add(GEO.box, M(0, 1.55, -L / 2 - 0.006, 0, 0, 0, W - 0.4, 1.0, 0.01), 0x26303a); G.add(GEO.box, M(0, 3.06, -L / 2 - 0.006, 0, 0, 0, W - 0.4, 0.66, 0.01), 0x26303a);
    G.add(GEO.box, M(0, 0.56, -L / 2 - 0.03, 0, 0, 0, W - 0.3, 0.34, 0.1), 0x2a2a2e); G.add(GEO.box, M(0, 0.56, L / 2 + 0.03, 0, 0, 0, W - 0.3, 0.34, 0.1), 0x2a2a2e);
    for (const sx of [-1, 1]) { G.add(GEO.box, M(sx * 0.95, 0.86, -L / 2 - 0.01, 0, 0, 0, 0.26, 0.16, 0.04), 0xfff2c8); G.add(GEO.box, M(sx * 1.05, 1.0, L / 2 + 0.0, 0, 0, 0, 0.14, 0.34, 0.05), 0xc81f28); }
    for (const z of [-3.6, 3.4]) for (const sx of [-1, 1]) tyre(G, sx * (W / 2 - 0.16), 0.5, z, 0.5, 0.3);
    BUS_GEO = G.geometry();
  }
  const g = new T.Group(); const m = new T.Mesh(BUS_GEO, lam()); m.castShadow = true; m.receiveShadow = true; g.add(m);
  const blind = new T.Mesh(new T.PlaneGeometry(1.8, 0.32), new T.MeshBasicMaterial({ map: signTex(256, 48, (g2, w, h) => { g2.fillStyle = '#111'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#ffb21f'; g2.textAlign = 'center'; let sz = 34; const txt = '37  GRUMBLETON'; do { g2.font = `700 ${sz}px "Barlow Condensed",Arial`; } while (g2.measureText(txt).width > w - 16 && --sz > 14); g2.fillText(txt, w / 2, 24 + sz * 0.36); }) }));
  blind.position.set(0, 3.6, -L / 2 - 0.012); blind.rotation.y = Math.PI; g.add(blind);
  return { group: g, L, W, H: 4.3 };
}
