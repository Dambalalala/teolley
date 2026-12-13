import { C, G, ig, ALL } from './core.js?v=dave17';
import { clamp, TAU } from './util.js?v=dave17';
import { makeTrolley, TD, VARIANTS, BODY } from './models.js?v=dave17';
const T = C.T;

// The trolley. It is a box in the physics engine, so that it can run into things, but how it goes is decided here
// and it is simple on purpose:
//   - On the ground it goes where it is pointed. Left and right turn it, it holds its line, and it sits square to
//     whatever is under its wheels. Springs hold it up and do nothing else.
//   - STOP and a direction together at speed throws it sideways into a skid, held for as long as STOP is.
//   - A kerb met with one side at speed puts it up on two wheels for a moment, longer while it is being steered.
//   - In the air, left and right spin it and PUSH and STOP flip it, for as long as they are held.
//   - How it lands is a rule, not luck: near enough level and it rides on (forwards, backwards or sliding, whichever
//     way it is pointing); too far over and it crashes. The other ways to crash are to hit something solid hard,
//     and to get one side so much higher than the other (half on a ramp) that it goes over.
//   - Crashed, it is a plain tumbling box with nothing steering it, so it falls over, skids and stops.

// How each trolley goes.
//   push, pushV : what PUSH is worth (m/s2): all of it from a standstill, two fifths of it
//                 at pushV (m/s), and none at PUSH_TOP times pushV
//   roll, drag  : what slows it (m/s2, and per (m/s) squared)
//   turn : how sharply it steers (1 = Standard Dave)      grip : how quickly it stops sliding sideways (per second)
//   brake : STOP, in m/s2     hop : how hard it jumps (m/s)     pull : a steady drift to the right (rad/s)
//   stats : the three bars on the select screen (speed, stability, handling), out of 10
export const VPARAM = {
  dave: { mass: 28, push: 3.4, pushV: 8.6, roll: 0.13, drag: 0.00195, turn: 1.0, grip: 14, brake: 7, hop: 3.5, cap: 10, stats: [6, 6, 6] },
  pensioner: { mass: 30, push: 3.5, pushV: 9.4, roll: 0.09, drag: 0.00152, turn: 0.86, grip: 10, brake: 6, hop: 3.3, cap: 10, pull: 0.07, stats: [8, 7, 3] },
  gold: { mass: 26, push: 4.0, pushV: 9.8, roll: 0.1, drag: 0.00165, turn: 1.18, grip: 18, brake: 8, hop: 3.7, cap: 12, stats: [8, 6, 8] },
};
export function trolleyStats(key) { const [speed, stability, handling] = VPARAM[key].stats; return { speed, stability, handling }; }

const REACH = 0.3;       // how far below a wheel that is off the ground the trolley still looks for it (m)
const ABOVE = 0.3;       // and how far above its mounting the look starts, so that ground that has come up through it is still found
const SLACK = 0.04;      // a wheel this far clear of the ground still counts as down, and
const CLEAR = 0.09;      // it is off the ground when the nearest wheel is this far clear of it
const PUSH_TOP = 2.35;    // PUSH has nothing left to give at this many times a trolley's pushV
const TURN = 11;         // steering: sideways pull at speed (m/s2)
const TURN_R = 2.5;      // the tightest circle it will turn, which is what limits it at walking pace (m), and
const TURN_REST = 0.9;   // how fast it can be swung round standing still (rad/s)
const SLIDE_ANG = 1.3;   // how far round a skid holds it (rad; about 75 degrees)
const SLIDE_BRAKE = 3.2; // what a skid takes off its speed with STOP held (m/s2), and
const SLIDE_GLIDE = 1.6; // without, when it has landed sideways and is only being steered
const SLIDE_BEND = 0.42; // how fast the arrows bend the line of a skid (rad/s)
const TWO_ANG = 0.44;    // how far over it rides on two wheels (rad; about 25 degrees)
const FLICK = 0.22;      // one arrow and then the other within this many seconds puts it up on two wheels
const PIVOT = 0.36;      // it turns about its fixed back wheels, this far behind its middle (m, for a trolley of scale 1)
const SPIN = 7.5;        // spinning in the air (rad/s), and
const SPIN_WIND = 0.45;  // how much faster a spin has got by the time it has been held a second and a half (so a 900 wants a big jump)
const FLIP = 10;         // flipping in the air (rad/s), and
const FLIP_MAX = 14;     // the fastest it will hurry one round to get it finished
const FLIP_ROOM = 0.8;   // a jump needs this many seconds of air ahead of it for the flip buttons to wake up (never a hop or a bump)
const FLIP_START = 0.35; // and they stay awake until this long before it comes down; a flip begun too late lands short, and that is a crash
const LAND_TILT = 0.66;  // a landing has to be within about 48 degrees of level (this is the cosine), or it is a crash
const SIDEWAYS = 0.87;   // landing more than 50 degrees off the way it is going, it lands in a skid
const _q = new T.Quaternion(), _e = new T.Euler();
const wrap = a => a - TAU * Math.round(a / TAU);

export class Trolley {
  constructor(vkey) {
    this.key = vkey; this.V = VARIANTS[vkey]; this.P = VPARAM[vkey]; this.s = this.V.scale; this.B = BODY;
    this.cargoFloor = BODY.floor; this.cargoTop = BODY.top; this.cargoMount = BODY.mount;
    const s = this.s, P = this.P;
    this.mass = P.mass; this.I = { x: P.mass * 0.19 * s * s, y: P.mass * 0.12 * s * s, z: P.mass * 0.13 * s * s };
    this.vis = makeTrolley(vkey); C.scene.add(this.vis.root);
    this.R = new Float64Array(9);
    this.wheels = TD.wheels.map((w, i) => ({ i, lx: w.x * s, lz: w.z * s, front: w.front, swivel: w.front, contact: false, seen: false, comp: 0, tt: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, yaw: 0, roll: 0, gone: false, hp: 1 }));
    // wheel rays start at the wheel's mount and reach Ln to where the wheel just touches; the springs settle a centimetre in
    this.attachY = (TD.pivotH + TD.GY) * s; this.Ln = TD.pivotH * s + 0.01; this.k = P.mass * 9.81 / (4 * 0.01); this.cd = 2 * Math.sqrt(this.k * P.mass / 4);
    this.hp = { basket: 1, handle: 1 }; // (nothing on it wears out any more; other parts of the game still look)
    this.colliders = new Map();
    this.previousPosition = new T.Vector3(); this.currentPosition = new T.Vector3();
    this.previousRotation = new T.Quaternion(); this.currentRotation = new T.Quaternion();
    this.v = new T.Vector3(); this.w = new T.Vector3();
    this.safePose = { p: new T.Vector3(), q: new T.Quaternion() };
    this.at = { push: -9, brake: -9, left: -9, right: -9 }; this.upAt = { push: -9, brake: -9, left: -9, right: -9 }; this.was = {}; this.stale = {};
    this.scanHullPair = this.scanHullPair.bind(this); this.scanHullManifold = this.scanHullManifold.bind(this);
    this.wheelRay = new C.RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.makeBody(C.world.start);
    this.clear();
    this.capturePose(true);
  }
  makeBody(at) {
    const R = C.RAPIER, s = this.s, P = this.P;
    const desc = R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.5 * s + 0.01, at.z).setCanSleep(false)
      .setAdditionalMassProperties(P.mass, { x: 0, y: 0, z: 0 }, this.I, { x: 0, y: 0, z: 0, w: 1 });
    this.body = C.phys.createRigidBody(desc);
    this.setYaw(at.yaw || 0);
    // One rounded box. Riding, it stops short of the ground by more than the height of a kerb, so only the wheels
    // (which are rays, not shapes) ever meet the road. Crashed, a second box takes over that reaches down to where
    // the wheels are, so that it comes to rest sitting on the ground and not sunk into it.
    const box = (hy, y, fr) => {
      const r = 0.06, d = R.ColliderDesc.roundCuboid((0.28 - r) * s, (hy - r) * s, (0.52 - r) * s, r * s).setTranslation(0, y * s, 0.02 * s).setDensity(0)
        .setFriction(fr).setRestitution(0.05).setCollisionGroups(ig(G.TROLLEY, ALL)).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS | R.ActiveEvents.COLLISION_EVENTS).setContactForceEventThreshold(250 * P.mass / 28);
      const c = C.phys.createCollider(d, this.body); this.colliders.set(c.handle, c); C.colInfo.set(c.handle, { kind: 'trolley', part: 'basket' }); return c;
    };
    this.hull = box(0.4, 0.1, 0.25); this.full = box(0.5, 0, 0.5); this.full.setEnabled(false);
  }
  setYaw(yaw) { _q.setFromEuler(_e.set(0, yaw, 0)); this.body.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w }, true); }
  // everything that is about the run in hand and not about the trolley itself
  clear() {
    for (const w of this.wheels) Object.assign(w, { contact: false, seen: false, comp: 0, yaw: 0, roll: 0 });
    this.mode = 'ride'; this.stance = 1; this.sl = null; this.slide = null; this.two = null; this.twoAir = 0; this.wreck = null; this.landing = null; this.parking = null;
    this.airT = 0; this.offT = 0; this.downN = 0; this.tipT = 0; this.air = null; this.hopCD = 0; this.hopped = false; this.gripK = 1; this.pushK = 0; this.pushing = false; this.pushDead = false;
    this.gx = 0; this.gy = 1; this.gz = 0; this.kerbT = -9; this.kerbSide = 0; this.kerbBoth = false; this.kerbDone = true; this.knock = 0; this.sx = 0; this.sz = 0; this.sy = 0;
    this.flipped = false; this.flipA = 0; this.flipOn = 0; this.flipAsk = 0; this.flipMore = false; this.bigAir = false; this.landIn = 9; this.landCk = 0;
    this.airP = 0; this.airR = 0; this.spinW = 0; this.spunYaw = 0; this.spinHeld = 0;
    this.nWheels = 4; this.onBus = false; this.touching = false; this.hullGround = false; this.submerged = false; this.up = 1; this.safe = null; this.safeT = 0;
    for (const k of ['push', 'brake', 'left', 'right']) { this.at[k] = -9; this.upAt[k] = -9; this.was[k] = false; this.stale[k] = false; }
  }
  reset(at) {
    const s = this.s, b = this.body;
    b.setTranslation({ x: at.x, y: at.y + 0.5 * s + 0.01, z: at.z }, true); this.setYaw(at.yaw || 0);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setLinearDamping(0); b.setAngularDamping(0);
    this.full.setEnabled(false); this.hull.setEnabled(true); b.setGravityScale(1, true);
    this.clear(); this.capturePose(true);
    for (const w of this.vis.wheels) { w.pivot.visible = true; w.pivot.rotation.y = 0; w.wheel.rotation.x = 0; }
  }
  dispose() {
    C.scene.remove(this.vis.root);
    const geometries = new Set();
    this.vis.root.traverse(o => { if (o.isMesh) geometries.add(o.geometry); });
    for (const geometry of geometries) geometry.dispose();
    for (const h of this.colliders.keys()) C.colInfo.delete(h);
    C.phys.removeRigidBody(this.body);
  }
  capturePose(reset = false) {
    this.previousPosition.copy(this.currentPosition); this.previousRotation.copy(this.currentRotation);
    this.currentPosition.copy(this.body.translation()); this.currentRotation.copy(this.body.rotation());
    if (reset) { this.previousPosition.copy(this.currentPosition); this.previousRotation.copy(this.currentRotation); }
  }
  updR(q = this.body.rotation()) { const x = q.x, y = q.y, z = q.z, w = q.w, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y); }
  get fakie() { return this.stance < 0; }

  // ---------------- one step of the physics (before the engine's own) ----------------
  step(dt, ctl, t) {
    const b = this.body, R = this.R, s = this.s, P = this.P, W4 = this.wheels;
    if (this.parking) return this.parkStep(dt);
    this.updR();
    const p = b.translation(), v = this.v.copy(b.linvel()), w = this.w.copy(b.angvel());
    const upx = R[1], upy = R[4], upz = R[7], fwx = -R[2], fwy = -R[5], fwz = -R[8], rtx = R[0], rty = R[3], rtz = R[6];
    // when each button went down (one that has been down a while when it leaves the ground is not a trick)
    // (and a flick: one arrow tapped and the other pressed straight after it, which is how it is put up on two wheels)
    let flick = 0;
    // (let-gos first: a thumb slid straight from one arrow onto the other lets go and presses in the same moment, and
    // it has to count as a flick whichever way round it goes)
    for (const k of ['push', 'brake', 'left', 'right']) if (!ctl[k] && this.was[k]) this.upAt[k] = t;
    for (const k of ['push', 'brake', 'left', 'right']) {
      if (ctl[k] && !this.was[k]) {
        const o = k === 'left' ? 'right' : k === 'right' ? 'left' : null;
        if (o && (ctl[o] ? t - this.at[o] < FLICK : t - this.upAt[o] < FLICK && this.upAt[o] - this.at[o] < FLICK + 0.05)) flick = k === 'right' ? 1 : -1;
        this.at[k] = t;
      }
      this.was[k] = !!ctl[k];
    }
    if (this.hopCD > 0) this.hopCD -= dt;
    // (PUSH comes on and goes off over a moment, never all at once: there must be no jolt in it)
    this.pushK += ((ctl.push && this.mode !== 'air' ? 1 : 0) - this.pushK) * (1 - Math.exp(-dt / 0.15)); this.pushing = false;

    // ---- what is under the wheels ----
    let n = 0, seen = 0, lift = 0, deep = 0, snx = 0, sny = 0, snz = 0, clear = 9, bus = 0;
    const stop = 0.028 * s; // (the springs have this much travel; past it the landing is simply stopped)
    const ray = this.wheelRay; ray.dir.x = -upx; ray.dir.y = -upy; ray.dir.z = -upz;
    for (const W of W4) {
      const was = W.seen; W.contact = false; W.seen = false; W.comp = 0;
      const rx = R[0] * W.lx + R[1] * this.attachY + R[2] * W.lz, ry = R[3] * W.lx + R[4] * this.attachY + R[5] * W.lz, rz = R[6] * W.lx + R[7] * this.attachY + R[8] * W.lz;
      const ax = p.x + rx, ay = p.y + ry, az = p.z + rz;
      const above = ABOVE * s; ray.origin.x = ax + upx * above; ray.origin.y = ay + upy * above; ray.origin.z = az + upz * above;
      const hit = C.phys.castRayAndGetNormal(ray, this.Ln + REACH * s + above, true, undefined, ig(G.TROLLEY, G.GROUND), undefined, b);
      if (!hit) continue;
      let tt = hit.timeOfImpact - above; const hx0 = ax - upx * tt, hz0 = az - upz * tt; // (measured from the mounting: less than nothing when the ground is above it)
      // potholes: dips that are drawn on the road and felt, but not modelled
      let dip = 0; for (const ph of C.world.potholes) { const dx = hx0 - ph.x, dz = hz0 - ph.z, d2 = dx * dx + dz * dz; if (d2 < ph.r * ph.r) dip = Math.max(dip, ph.depth * (1 - d2 / (ph.r * ph.r))); }
      tt += dip / Math.max(0.3, upy);
      const hx = ax - upx * tt, hy = ay - upy * tt, hz = az - upz * tt;
      let nx = hit.normal.x, ny = hit.normal.y, nz = hit.normal.z; if (!(Math.abs(nx) + Math.abs(ny) + Math.abs(nz) > 0.5) || ny < 0.2) { nx = 0; ny = 1; nz = 0; }
      // a kerb: the ground under this wheel has stepped up since a moment ago (measured against where it was lying,
      // and steeper than any ramp, so that neither a bank nor a hard landing reads as one)
      if (was && this.mode !== 'air' && !this.wreck) {
        const rise = (hx - W.px) * W.nx + (hy - W.py) * W.ny + (hz - W.pz) * W.nz;
        if (rise > 0.07 * s && rise < 0.45 && rise > 0.6 * Math.hypot(hx - W.px, hz - W.pz)) this.kerb(W, rise, t, v);
      }
      W.px = hx; W.py = hy; W.pz = hz; W.nx = nx; W.ny = ny; W.nz = nz; W.tt = tt; W.seen = true; seen++;
      if (tt - this.Ln < clear) clear = tt - this.Ln;
      if (tt >= this.Ln + SLACK * s) continue;
      n++; snx += nx; sny += ny; snz += nz;
      if (hit.collider && C.colInfo.get(hit.collider.handle)?.kind === 'bus') bus++;
      // the springs: they hold it up and that is all (their push goes through its middle, so they cannot tip it over)
      const comp = this.Ln - tt; if (comp <= 0) continue;
      W.contact = true; W.comp = comp; if (comp > stop) deep = Math.max(deep, comp - stop);
      const vax = v.x + w.y * rz - w.z * ry, vay = v.y + w.z * rx - w.x * rz, vaz = v.z + w.x * ry - w.y * rx;
      // (how fast the spring is closing: the wheel's speed into the ground, not along the trolley's own upright,
      // or leaning over while it moves along would read as being squashed)
      const cdot = clamp(-(vax * nx + vay * ny + vaz * nz) / Math.max(0.5, upx * nx + upy * ny + upz * nz), -4, 4);
      lift += clamp(this.k * Math.min(comp, stop) + this.cd * cdot, 0, this.mass * 9.81 * 1.5);
    }
    this.nWheels = n; this.onBus = bus >= 2; // (riding on the roof of the bus, which the game has a name for)
    if (this.wreck) return this.wrecked(dt, p, v, w);

    // ---- the lie of the ground: the plane through where the wheels touch, or would ----
    let gx = this.gx, gy = this.gy, gz = this.gz;
    if (this.mode === 'air' && n === 0) { // in the air: the lie of the land below it (not whatever its wheels can see as they leave a ramp)
      const e = 0.8, W2 = C.world, hx2 = W2.groundY(p.x + e, p.z) - W2.groundY(p.x - e, p.z), hz2 = W2.groundY(p.x, p.z + e) - W2.groundY(p.x, p.z - e), l = Math.hypot(hx2, 2 * e, hz2);
      gx = -hx2 / l; gy = 2 * e / l; gz = -hz2 / l;
    } else if (this.two && n > 0) { const l = Math.hypot(snx, sny, snz) || 1; gx = snx / l; gy = sny / l; gz = snz / l; } // (up on two wheels: the road it is on, not the kerb beside it)
    else if (seen >= 3) {
      // wheels: 0 front left, 1 front right, 2 back left, 3 back right; one that can't see the ground is put where
      // the other three say it would be
      const H = this._h || (this._h = [{}, {}, {}, {}]);
      for (let i = 0; i < 4; i++) { const W = W4[i]; if (W.seen) { H[i].x = W.px; H[i].y = W.py; H[i].z = W.pz; } }
      for (let i = 0; i < 4; i++) if (!W4[i].seen) { const a = H[i ^ 1], c = H[i ^ 2], o = H[3 - i]; H[i].x = a.x + c.x - o.x; H[i].y = a.y + c.y - o.y; H[i].z = a.z + c.z - o.z; }
      const fx = H[0].x + H[1].x - H[2].x - H[3].x, fy = H[0].y + H[1].y - H[2].y - H[3].y, fz = H[0].z + H[1].z - H[2].z - H[3].z; // back to front
      const sx = H[1].x + H[3].x - H[0].x - H[2].x, sy = H[1].y + H[3].y - H[0].y - H[2].y, sz = H[1].z + H[3].z - H[0].z - H[2].z; // left to right
      let px = sy * fz - sz * fy, py = sz * fx - sx * fz, pz = sx * fy - sy * fx; const l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
      if (py < 0) { px = -px; py = -py; pz = -pz; }
      if (py > 0.35) { gx = px; gy = py; gz = pz; }
    } else if (n > 0) { const l = Math.hypot(snx, sny, snz) || 1; gx = snx / l; gy = sny / l; gz = snz / l; }
    this.gx = gx; this.gy = gy; this.gz = gz;
    const hsp = Math.hypot(v.x, v.z);
    // which way it points against the way it is going: 0 nose first, pi backwards, + turned to the left
    const facing = hsp > 1.5 ? Math.atan2(v.z * fwx - v.x * fwz, v.x * fwx + v.z * fwz) : this.stance > 0 ? 0 : Math.PI;

    // ---- leaving the ground, and coming back to it ----
    if (this.mode === 'air') {
      const level = upx * gx + upy * gy + upz * gz;
      if (this.submerged) { if (n > 0) { this.mode = 'ride'; this.airT = 0; } }
      else if (this.touching && this.airT > 0.15 && level < LAND_TILT) this.crash('landing'); // down on anything, too far over to ride away
      else if (n > 0 && v.x * gx + v.y * gy + v.z * gz < 0.8) { if (++this.downN >= 2) this.touchdown(t, hsp, facing, level, -(v.x * gx + v.y * gy + v.z * gz)); } // (a wheel clipping something on the way up is not a landing)
      else this.downN = 0;
      if (this.wreck) return; // (the crash has already given it its speeds)
    } else if (clear > CLEAR * s && !this.touching) {
      if ((this.offT += dt) > 0.05) {
        const fromTwo = !!this.two; // (up on two wheels as it went: see below)
        this.mode = 'air'; this.airT = this.offT; this.downN = 0; this.sl = null; this.slide = null; this.two = null;
        this.flipped = false; this.flipA = 0; this.flipOn = 0; this.flipAsk = 0; this.flipMore = false; this.bigAir = false; this.landCk = 0; this.spunYaw = 0; this.spinHeld = 0;
        // what it was doing as it left carries on, within reason (leaving a ramp lopsided must not set it tumbling):
        // its turning is kept from here as three rates (see the air, below)
        this.airP = clamp(w.x * rtx + w.y * rty + w.z * rtz, -3, 3); this.airR = clamp(-(w.x * fwx + w.y * fwy + w.z * fwz), -1.5, 1.5); this.spinW = clamp(w.y - (rty * this.airP - fwy * this.airR), -2, 2);
        // Off a jump on two wheels it goes straight: none of the wheels' roll or turn is kept, it is brought level fast,
        // and for a moment the arrows (still being tapped to keep it up) don't spin it.
        this.twoAir = fromTwo ? 0.4 : 0; if (fromTwo) { this.airR = 0; this.spinW = 0; }
        for (const k of ['push', 'brake', 'left', 'right']) this.stale[k] = !!ctl[k] && t - this.at[k] > 0.3;
      }
    } else this.offT = 0;
    if (this.mode !== 'air' && this.hopCD < 0.3) this.hopped = false;

    const steer = (ctl.right ? 1 : 0) - (ctl.left ? 1 : 0), grounded = this.mode !== 'air' && clear < CLEAR * s;
    // one side far higher than the other (half on a ramp, say): past 40 degrees it goes over
    if (grounded && !this.two) { const cross = Math.abs(gx * rtx + gz * rtz) / (Math.hypot(rtx, rtz) || 1); this.tipT = cross > 0.64 ? this.tipT + dt : 0; if (this.tipT > 0.12) return this.crash('tipped'); }
    let wyaw = w.x * gx + w.y * gy + w.z * gz, wtx = w.x - gx * wyaw, wty = w.y - gy * wyaw, wtz = w.z - gz * wyaw; // turning about the ground's upright, and tipping
    if (this.mode !== 'air') {
      // ---- on the ground ----
      // the way it is going (its nose, or in fakie its handle) and its left, both lying in the ground
      const st = this.stance; let ux = fwx * st, uy = fwy * st, uz = fwz * st; { const d = ux * gx + uy * gy + uz * gz; ux -= gx * d; uy -= gy * d; uz -= gz * d; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; }
      const qx = gy * uz - gz * uy, qy = gz * ux - gx * uz, qz = gx * uy - gy * ux;
      let vn = v.x * gx + v.y * gy + v.z * gz, long = v.x * ux + v.y * uy + v.z * uz, lat = v.x * qx + v.y * qy + v.z * qz;
      const V0 = Math.hypot(long, lat), phi = V0 > 0.6 ? -Math.atan2(lat, long) : 0; // phi: how far its leading end is turned from the way it is going
      // Held up by the springs. Past the end of their travel the wheels are rigid: it is put back on top of the ground
      // there and then, and stops going down. (Its speed is left alone, which is what leaves it no bounce; what throws
      // it off a ramp is that its speed is kept lying along whatever its wheels are on.)
      vn += lift / this.mass * dt;
      if (deep > 0) { const c = Math.min(deep, 0.35); p.x += upx * c; p.y += upy * c; p.z += upz * c; b.setTranslation(p, true); if (vn < 0) vn = 0; }
      if (grounded && !this.submerged) {
        if (this.gripK < 1) this.gripK = Math.min(1, this.gripK + dt * 3);
        // a kerb met with one side only, at speed: up on two wheels (decided a moment after, once the other side has had its chance to meet it too)
        if (!this.kerbDone && t - this.kerbT > 0.1) { this.kerbDone = true; if (!this.kerbBoth && V0 > 4.5 && !this.sl && !this.two) { this.two = { side: this.kerbSide, t: 0, k: 0, idle: 0, free: 1.5 }; vn += 0.9; } }
        // or flicked up: it goes over away from the second arrow, the way a trolley thrown into a bend would
        if (flick && V0 > 4.5 && !this.sl && !this.two && !ctl.brake) { this.two = { side: flick, t: 0, k: 0, idle: 0, free: 0.6 }; vn += 0.7; C.game && C.game.ev('flick', {}); }
        // (up on two wheels, it stays up while it is being steered, for eight seconds at most, and a moment after)
        if (this.two) { const tw = this.two; tw.t += dt; tw.idle = steer ? 0 : tw.idle + dt; const keep = V0 > 3 && !this.sl && !ctl.brake && tw.t < 8 && tw.idle < tw.free; tw.k += ((keep ? 1 : 0) - tw.k) * (1 - Math.exp(-dt / (keep ? 0.09 : 0.2))); if (!keep && tw.k < 0.04) this.two = null; }
        if (ctl.brake && steer && long > 4.5 && !this.sl && !this.two) this.sl = { dir: -steer, kind: 'braked', t: 0, out: false }; // STOP and a direction: throw it sideways
        const sl = this.sl;
        if (sl) {
          // ---- skidding ----
          // It is held at an angle to the way it is going for as long as STOP is held (or, landed sideways, for as
          // long as an arrow is). It carries straight on unless an arrow is held, which bends its line that way.
          // Let go and it squares itself up to the way it is going, and carries on.
          sl.t += dt;
          if (!sl.out && (V0 < 2.5 || !(ctl.brake || (sl.kind === 'landed' && (steer !== 0 || sl.t < 0.4))))) sl.out = true;
          const bend = sl.out ? 0 : -steer * SLIDE_BEND, a = bend * dt, ca = Math.cos(a), sa = Math.sin(a);
          { const l2 = long * ca - lat * sa; lat = long * sa + lat * ca; long = l2; }
          const want = bend + clamp(((sl.out ? 0 : sl.dir * SLIDE_ANG) - phi) * 14, -10, 10); wyaw += (want - wyaw) * (1 - Math.exp(-dt / 0.045));
          const drop = (sl.out ? P.roll + P.drag * V0 * V0 : ctl.brake ? SLIDE_BRAKE : SLIDE_GLIDE) * dt, k = V0 > 0.01 ? Math.max(0, V0 - drop) / V0 : 0; long *= k; lat *= k;
          if (sl.out && Math.abs(phi) < 0.12) { this.sl = null; this.gripK = 0.4; }
        } else {
          // ---- riding ----
          // steering: it turns at the rate asked for, more sharply the slower it is going, down to walking pace, where
          // it turns no tighter than a trolley can. Standing still it can be swung round slowly.
          let want = -steer * Math.min(TURN / (V0 + 0.4), Math.max(TURN_REST, V0 / TURN_R)) * P.turn * (this.two ? 0.35 : 1);
          if (P.pull) want -= P.pull * Math.min(1, V0 / 8);
          wyaw += (want - wyaw) * (1 - Math.exp(-dt / 0.07));
          // grip: its fixed back wheels don't go sideways, so it turns about them (its middle swings round with its
          // nose). Sideways speed beyond that dies away, and most of what that would cost is handed back, so bends
          // don't slow it much.
          const swing = wyaw * PIVOT * s * st;
          lat = swing + (lat - swing) * Math.exp(-P.grip * this.gripK * dt);
          const V1 = Math.hypot(long, lat); if (V1 > 0.05 && V1 < V0) { const k = (V0 - (V0 - V1) * 0.3) / V1; long *= k; lat *= k; }
          // PUSH: a steady push for as long as it is held. It is strongest from a standstill and less the faster it is
          // going, until there is nothing left to give. (A press makes a small sound, and that is all it does.)
          const top = P.pushV * PUSH_TOP, pk = long < P.pushV ? 1 - 0.6 * Math.max(0, long) / P.pushV : 0.4 * Math.max(0, 1 - (long - P.pushV) / (top - P.pushV));
          this.pushDead = pk <= 0; this.pushing = !!ctl.push && pk > 0;
          long += P.push * 0.84 * pk * this.pushK * dt;
          if (ctl.pushTap && pk > 0) C.game && C.game.ev('push', {});
          // STOP: the brake, and from a standstill a slow reverse
          if (ctl.brake) { if (long > 0.8) long = Math.max(0.8, long - P.brake * dt); else if (long > -1.5) long -= P.push * 0.55 * dt; }
          if (Math.abs(long) > 0.05) long -= Math.sign(long) * Math.min(Math.abs(long), (P.roll + P.drag * long * long) * dt);
          // Rolling backwards at any speed it is fakie, and behaves the same that way round. Near enough stopped,
          // its front is whichever end points down the hill (its nose, on the flat), so that PUSH always sets it off downhill.
          if (long < -2.2) this.stance = -st;
          else if (V0 < 1) { const gh = Math.hypot(gx, gz), down = fwx * gx + fwz * gz; this.stance = gh > 0.03 && down < -0.3 * gh ? -1 : 1; }
        }
        // a skid for the scoring: how long, how far, and how far round
        const side = Math.abs(phi);
        if (this.sl && !this.sl.out && side > 0.45 && V0 > 2.5) { const k = this.slide || (this.slide = { t: 0, dist: 0, side }); k.t += dt; k.dist += V0 * dt; k.side = side; } else this.slide = null;
        // hop
        // hop: straight up, whatever the slope
        if (ctl.hop && this.hopCD <= 0) { vn = Math.max(vn, 0) + P.hop * gy; long += P.hop * uy; lat += P.hop * qy; this.hopCD = 0.5; this.hopped = true; C.game && C.game.ev('hop', {}); }
      }
      v.x = gx * vn + ux * long + qx * lat; v.y = gy * vn + uy * long + qy * lat; v.z = gz * vn + uz * long + qz * lat;
      // ---- how it sits: square to the ground, with a lean into a bend, back from a skid, and over on two wheels ----
      if (n > 0 || seen >= 3) {
        let roll = -st * clamp(wyaw * V0 * 0.004, -0.09, 0.09);
        if (this.sl && !this.sl.out) roll -= st * Math.sign(phi) * 0.13 * Math.min(1, Math.abs(phi));
        if (this.two) roll -= this.two.side * TWO_ANG * this.two.k;
        const pitch = ctl.brake && long > 2 && !this.sl ? -0.05 * st : 0;
        // (the trolley's own right and forward, laid in the ground)
        let rgx = rtx, rgy = rty, rgz = rtz; { const d = rgx * gx + rgy * gy + rgz * gz; rgx -= gx * d; rgy -= gy * d; rgz -= gz * d; const l = Math.hypot(rgx, rgy, rgz) || 1; rgx /= l; rgy /= l; rgz /= l; }
        const fgx = rgy * gz - rgz * gy, fgy = rgz * gx - rgx * gz, fgz = rgx * gy - rgy * gx; // (right x up = back; the sign is taken up below)
        let tx = gx + rgx * roll + fgx * pitch, ty = gy + rgy * roll + fgy * pitch, tz = gz + rgz * roll + fgz * pitch; { const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l; }
        let ex = upy * tz - upz * ty, ey = upz * tx - upx * tz, ez = upx * ty - upy * tx; // the turn that would bring its upright to where it should be
        // (up on two wheels, none of it about the ground's upright, which is the steering's: its upright and the ground's
        // are far apart then, and as the ground under it tipped up a ramp, squaring it to that swung it round off the jump)
        if (this.two) { const eg = ex * gx + ey * gy + ez * gz; ex -= gx * eg; ey -= gy * eg; ez -= gz * eg; }
        wtx += (ex * 380 - wtx * 31) * dt; wty += (ey * 380 - wty * 31) * dt; wtz += (ez * 380 - wtz * 31) * dt;
      }
      w.x = wtx + gx * wyaw; w.y = wty + gy * wyaw; w.z = wtz + gz * wyaw;
    } else {
      // ---- in the air ----
      // Its turning is kept as three rates and written back every step: a flip about its own cross axis, a roll about
      // its length, and a spin about the vertical whatever attitude it is in. That way it can flip and spin at once.
      this.airT += dt;
      // (clipping something in the air, what that does to its turning stands: the rates are read back off it)
      if (this.touching) { this.airP = w.x * rtx + w.y * rty + w.z * rtz; this.airR = -(w.x * fwx + w.y * fwy + w.z * fwz); this.spinW = clamp(w.y - (rty * this.airP - fwy * this.airR), -SPIN, SPIN); }
      for (const k of ['push', 'brake', 'left', 'right']) if (this.stale[k] && !ctl[k]) this.stale[k] = false;
      const pin = ((ctl.brake && !this.stale.brake ? 1 : 0) - (ctl.push && !this.stale.push ? 1 : 0)) * this.stance; // BACK tips it over backwards the way it is going
      const yin = this.twoAir > 0 ? 0 : (ctl.left && !this.stale.left ? 1 : 0) - (ctl.right && !this.stale.right ? 1 : 0);
      if ((this.landCk -= dt) <= 0) { this.landCk = 0.05; this.landIn = this.timeToLand(p, v); } else this.landIn -= dt;
      if (this.landIn > FLIP_ROOM) this.bigAir = true;
      // spins: it turns while an arrow is held and stops when it is let go. Held past half a second it winds up,
      // getting faster for the next second, so a hop or a small jump spins as it always did and a big one can get
      // two and a half or three turns in.
      this.spinHeld = yin ? this.spinHeld + dt : 0;
      const spin = SPIN * (1 + SPIN_WIND * clamp((this.spinHeld - 0.5) / 0.9, 0, 1));
      this.spinW += clamp(yin * spin - this.spinW, -70 * dt, 70 * dt); this.spunYaw += this.spinW * dt;
      // (while it spins, level means level with the horizon: the ground under a spinning trolley changes too fast to chase)
      let lx = gx, ly = gy, lz = gz; { const q = clamp(Math.abs(this.spinW) / 2, 0, 1); lx *= 1 - q; lz *= 1 - q; ly += (1 - ly) * q; const l = Math.hypot(lx, ly, lz); lx /= l; ly /= l; lz /= l; }
      const rollErr = rtx * lx + rty * ly + rtz * lz, pitchErr = fwx * lx + fwy * ly + fwz * lz;
      // Flips: it turns over for as long as PUSH or STOP is held, so how long you hold is how far round it goes. Let
      // go the wrong way up and it carries on round to the right way up; let go near the right way up and it is
      // brought square to the ground; and with the ground coming it finishes the turn it is on, as fast as it can.
      // The buttons wake up on a proper jump (never a hop or a bump) and stay awake until half a second before it
      // comes down. A flip begun in the last of that comes down short.
      let nlx = this.airP, nlz = this.airR;
      const A = Math.abs(this.flipA), going = A >= 0.5, way = Math.sign(this.flipA) || pin;
      const off = A - Math.round(A / TAU) * TAU, near = Math.abs(off) < 1.3, togo = near ? Math.max(0, -off) : TAU * Math.ceil(A / TAU) - A;
      if (!pin) this.flipOn = 0; else if (this.flipOn !== pin) this.flipOn = (this.flipped && !near) || (this.bigAir && this.landIn > FLIP_START) ? pin : 0;
      // (whether a held flip may go round again is settled once, as it comes up to upright; any later and it would
      // be too far over to stop. It may if there is time for what is left of this turn and all of the next, flat out.)
      const upright = A > 3 && near && off > -0.5, nth = Math.round(A / TAU);
      if (upright && this.flipAsk !== nth) { this.flipAsk = nth; this.flipMore = this.landIn > (TAU - way * Math.asin(clamp(pitchErr, -1, 1))) / FLIP_MAX + 0.02; }
      const mustFinish = going && togo / FLIP_MAX + 0.12 > this.landIn, turning = this.flipOn && !mustFinish && !(upright && pin === way && !this.flipMore);
      if (turning) { nlx += clamp(pin * FLIP - nlx, -50 * dt, 50 * dt); this.flipped = true; }
      else if (!this.flipped) {
        // an ordinary jump: it leaves at the angle of whatever it left, and is brought level in time for the landing
        // (a hop lifts its nose, and holds it up until it is nearly down)
        const ang = Math.asin(clamp(pitchErr, -1, 1));
        const want = this.hopped ? (0.2 * this.stance * clamp((this.landIn - 0.1) / 0.3, 0, 1) - ang) * 8 : -ang / Math.max(0.25, this.landIn - 0.15);
        nlx += clamp(clamp(want, -4, 4) - nlx, -25 * dt, 25 * dt);
      }
      else if (near) { // brought square to the ground: gently while there is time, and in time when there is not
        if (this.landIn > 0.45) nlx += (-pitchErr * 40 - nlx * 9) * dt;
        else { const want = clamp(-Math.asin(clamp(pitchErr, -1, 1)) / Math.max(0.06, this.landIn - 0.08), -FLIP_MAX, FLIP_MAX); nlx += clamp(want - nlx, -60 * dt, 60 * dt); }
      } else { const want = way * clamp(togo / Math.max(0.08, this.landIn - 0.1), 5, FLIP_MAX); nlx += clamp(want - nlx, -60 * dt, 60 * dt); }
      this.flipA += nlx * dt;
      if (this.twoAir > 0) { this.twoAir -= dt; nlz += -rollErr * 70 * dt; nlz *= 1 - 14 * dt; } // (off two wheels: level, and quickly)
      else { nlz += -rollErr * 24 * dt; nlz *= 1 - 7 * dt; } // the roll levels itself
      this.airP = nlx; this.airR = nlz;
      // (just off two wheels, still leaning, its nose goes up and down about the level line across it and not its own
      // leaning one, which would swing it round)
      let ax = rtx, ay = rty, az = rtz; if (this.twoAir > 0 && Math.abs(rty) < 0.6) { const l = Math.hypot(rtx, rtz) || 1; ax = rtx / l; ay = 0; az = rtz / l; }
      w.x = ax * nlx - fwx * nlz; w.y = ay * nlx - fwy * nlz + this.spinW; w.z = az * nlx - fwz * nlz;
      if (this.air) { this.air.pitch += nlx * dt; this.air.yaw += this.spinW * dt; this.air.roll += nlz * dt; }
      const dk = P.drag * Math.hypot(v.x, v.y, v.z) * dt; v.x -= v.x * dk; v.y -= v.y * dk; v.z -= v.z * dk;
    }
    // ---- water, limits, and never through the floor ----
    if (this.submerged) { v.x *= 1 - 2.5 * dt; v.z *= 1 - 2.5 * dt; v.y = v.y * (1 - 3 * dt) + 7 * dt; w.x *= 1 - 2 * dt; w.y *= 1 - 2 * dt; w.z *= 1 - 2 * dt; }
    this.finish(p, v, w, 0.2);
    if (this.up > 0.8 && n >= 3 && this.mode === 'ride' && (!this.safeT || t - this.safeT > 0.5)) { this.safeT = t; this.safe = this.safePose; this.safe.p.copy(p); this.safe.q.copy(b.rotation()); }
  }
  // ---------------- put away ----------------
  // Returned to a bay, it is put away by hand and not by the physics: from wherever it is and however it is going, it
  // runs in on one smooth path, squares itself up to the row, and nests onto the end of it with a bump.
  //   dock: { x, y, z, yaw }: where it ends up (y is the ground there) and which way it faces
  park(dock) {
    const b = this.body, p = b.translation(), q = b.rotation(), v = b.linvel(), s = this.s;
    const to = { x: dock.x, y: dock.y + 0.5 * s, z: dock.z }, fx = -Math.sin(dock.yaw), fz = -Math.cos(dock.yaw); // (the way the row faces)
    const dist = Math.hypot(to.x - p.x, to.z - p.z), sp = Math.hypot(v.x, v.z), T2 = clamp(2 * dist / Math.max(sp, 1.2), 0.75, 1.7);
    // (its speed is carried into the path, but no more of it than the path can use up without running on past the row)
    const k = sp * T2 > 2.6 * dist ? 2.6 * dist / (sp * T2) : 1;
    this.parking = { t: 0, T: T2, hit: false, to, fx, fz, p0: { x: p.x, y: p.y, z: p.z }, v0: { x: v.x * k, z: v.z * k }, v1: { x: fx * 1.1, z: fz * 1.1 },
      q0: new T.Quaternion(q.x, q.y, q.z, q.w), q1: new T.Quaternion().setFromEuler(new T.Euler(0, dock.yaw, 0)) };
    this.hull.setEnabled(false); this.full.setEnabled(false); b.setGravityScale(0, true);
    this.mode = 'ride'; this.sl = null; this.slide = null; this.two = null; this.pushing = false;
  }
  parkStep(dt) {
    const K = this.parking, b = this.body; K.t += dt;
    const u = Math.min(1, K.t / K.T), u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = 3 * u2 - 2 * u3, h11 = u3 - u2;
    let x = h00 * K.p0.x + h10 * K.T * K.v0.x + h01 * K.to.x + h11 * K.T * K.v1.x, z = h00 * K.p0.z + h10 * K.T * K.v0.z + h01 * K.to.z + h11 * K.T * K.v1.z;
    if (u >= 1) { // it has met the row: knocked back a couple of centimetres, and settles
      K.hit = true; const a = (K.t - K.T) / 0.09, back = 0.028 * a * Math.exp(1 - a); x -= K.fx * back; z -= K.fz * back;
    }
    _q.copy(K.q0).slerp(K.q1, h01);
    b.setTranslation({ x, y: K.p0.y + (K.to.y - K.p0.y) * h01, z }, true); b.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.nWheels = 4; this.onBus = false;
  }
  // write the speeds back, sanely
  finish(p, v, w, floor) {
    const b = this.body;
    const vm = Math.hypot(v.x, v.y, v.z); if (vm > 45) { v.x *= 45 / vm; v.y *= 45 / vm; v.z *= 45 / vm; }
    const wm = Math.hypot(w.x, w.y, w.z); if (wm > 25) { w.x *= 25 / wm; w.y *= 25 / wm; w.z *= 25 / wm; }
    if (!(isFinite(v.x) && isFinite(v.y) && isFinite(v.z) && isFinite(w.x) && isFinite(w.y) && isFinite(w.z))) return this.recover();
    // (nothing in the game sweeps ahead of fast things any more, which was most of what made it slow; this is the net)
    const gy = C.world.groundY(p.x, p.z); if (p.y < gy + floor - 0.25) { b.setTranslation({ x: p.x, y: gy + floor + 0.15, z: p.z }, true); if (v.y < 0) v.y = 0; }
    b.setLinvel(v, true); b.setAngvel(w, true); this.sx = v.x; this.sz = v.z; this.sy = v.y;
  }
  // one wheel has met a kerb
  kerb(W, rise, t, v) {
    const side = W.lx > 0 ? 1 : -1;
    if (t - this.kerbT > 0.3) { this.kerbT = t; this.kerbSide = side; this.kerbBoth = false; this.kerbDone = false; C.game && C.game.ev('kerb', { wheel: W.i, v: Math.hypot(v.x, v.z), rise }); }
    else if (side !== this.kerbSide) this.kerbBoth = true; // the other side as well: it was met square on
  }
  // back on its wheels
  touchdown(t, hsp, facing, level, fall = 0) {
    if (level < LAND_TILT) return this.crash('landing');
    const st = hsp > 2.5 ? (Math.abs(facing) > Math.PI / 2 ? -1 : 1) : 1, off = st > 0 ? facing : wrap(facing - Math.PI);
    this.stance = st; this.mode = 'ride'; this.offT = 0;
    this.landing = { t, fakie: st < 0, off: Math.abs(off), level, air: this.airT, fall: Math.max(0, fall), sideways: Math.abs(off) > SIDEWAYS && hsp > 3.5 };
    // sideways, it lands in a skid; otherwise it is turned to face the way it is going (a skid that is already ending)
    this.sl = this.landing.sideways ? { dir: Math.sign(off), kind: 'landed', t: 0, out: false } : { dir: 0, kind: 'landed', t: 0, out: true };
    this.airT = 0;
  }
  // The end of the run. From here it is a plain box: nothing holds it up, steers it or rights it. It is given a
  // shove over so that it goes down rather than stands there, and made heavy-footed so that it stops soon.
  crash(why) {
    if (this.wreck || this.submerged) return;
    const b = this.body, v = b.linvel(), w = b.angvel(), now = Math.hypot(v.x, v.z), before = Math.hypot(this.sx, this.sz);
    // (run into something, it has already been stopped by the time this is called: what counts is how it was going before)
    const stopped = before - now > 3, dx = stopped ? this.sx / before : now > 0.5 ? v.x / now : 0, dz = stopped ? this.sz / before : now > 0.5 ? v.z / now : 0, sp = stopped ? before : now;
    this.wreck = { t: 0, why }; this.mode = 'wreck'; this.sl = null; this.slide = null; this.two = null; this.airT = 0;
    this.hull.setEnabled(false); this.full.setEnabled(true); b.setLinearDamping(0.35); b.setAngularDamping(2.2);
    let wx = w.x, wy = w.y, wz = w.z; const wm = Math.hypot(wx, wy, wz); if (wm > 6) { wx *= 6 / wm; wy *= 6 / wm; wz *= 6 / wm; }
    const k = clamp(sp * 0.5, 2.5, 6.5); wx += dz * k; wz -= dx * k; // over its nose, the way it was going (a turn about the level line across its path)
    wy += (Math.random() - 0.5) * 4;
    b.setAngvel({ x: wx, y: wy, z: wz }, true);
    // stopped dead by something, it comes back off it a little and up; otherwise it carries on, slower
    if (stopped) b.setLinvel({ x: -dx * Math.min(2.5, sp * 0.14), y: 2 + Math.min(1.5, sp * 0.08), z: -dz * Math.min(2.5, sp * 0.14) }, true);
    else b.setLinvel({ x: v.x * 0.75, y: Math.max(v.y, 1.2), z: v.z * 0.75 }, true);
    C.shopping && C.shopping.spill && C.shopping.spill(dx * sp, dz * sp);
  }
  wrecked(dt, p, v, w) {
    this.wreck.t += dt;
    if (this.submerged) { v.x *= 1 - 2.5 * dt; v.z *= 1 - 2.5 * dt; v.y = v.y * (1 - 3 * dt) + 7 * dt; }
    // sparks while it is still scraping along
    if (this.touching && Math.hypot(v.x, v.z) > 3 && Math.random() < 0.5 && C.fx) C.fx.emit('spark', p.x, p.y - 0.3 * this.s, p.z, -v.x * 0.2, 1.2, -v.z * 0.2, 2, 1.6);
    this.finish(p, v, w, 0.25);
  }
  // whether PUSH and STOP would start a flip, or carry one on, just now (the pads say FRONT and BACK while they would)
  get flipOpen() { return this.mode === 'air' && this.airT > 0.1 && (this.flipped ? this.landIn > 0.3 : this.bigAir && this.landIn > FLIP_START); }
  get flying() { return this.mode === 'air'; }
  // seconds until the ground comes up to meet it, on the path it is on now (the lie of the land only: not cars or ramps)
  timeToLand(p, v) {
    const W = C.world, h0 = 0.5 * this.s; let t0 = 0, d0 = p.y - h0 - W.groundY(p.x, p.z);
    if (d0 <= 0) return 0;
    for (let t = 0.12; t < 3; t += 0.12) {
      const d = p.y + v.y * t - 4.905 * t * t - h0 - W.groundY(p.x + v.x * t, p.z + v.z * t);
      if (d <= 0) return t0 + (t - t0) * d0 / (d0 - d);
      t0 = t; d0 = d;
    }
    return 3;
  }
  recover() {
    const b = this.body, S = this.safe || { p: C.world.start, q: { x: 0, y: 0, z: 0, w: 1 } };
    b.setTranslation({ x: S.p.x, y: S.p.y + 0.3, z: S.p.z }, true); b.setRotation(S.q, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  hurt() {} // (it used to bend and shed wheels)
  capacity() { return this.P.cap; }
  // ---------------- after the engine's step ----------------
  post() {
    this.capturePose();
    this.updR(this.currentRotation);
    const R = this.R, p = this.currentPosition;
    // is the box touching anything, and is any of it ground?
    this.touching = false; this.hullGround = false; this.hullCollider = this.wreck ? this.full : this.hull;
    C.phys.contactPairsWith(this.hullCollider, this.scanHullPair);
    const pond = C.world.pond; this.submerged = false;
    if (pond) { const u = (p.x - pond.x) / pond.rx, v2 = (p.z - pond.z) / pond.rz, inside = pond.band ? Math.abs(u) < 1 && Math.abs(v2) < 1 : u * u + v2 * v2 < 1.05; if (inside && p.y < pond.water + 0.25 * this.s) this.submerged = true; }
    this.up = R[4];
    // how hard it has just been knocked: the speed that something solid took off it, over the last few steps
    const va = this.body.linvel(); this.knock = this.knock * 0.85 + Math.hypot(va.x - this.sx, va.z - this.sz);
    // (and nothing it bumps into throws it upward harder than a nudge: coming down on a bin or a barrier must not launch it)
    if (!this.wreck && va.y - this.sy > 2.2) this.body.setLinvel({ x: va.x, y: this.sy + 2.2, z: va.z }, true);
    // knocked off its line, it is turned to face the way it is now going (rather than fighting its way back)
    if (this.mode === 'ride' && !this.sl && this.knock > 1.5 && this.touching) this.sl = { dir: 0, kind: 'landed', t: 0, out: true };
  }
  scanHullPair(other) {
    if (this.hullGround || this.colliders.has(other.handle)) return;
    const info = C.colInfo.get(other.handle);
    if (info?.kind === 'item' || info?.kind === 'debris') return;
    this.hullPairIsGround = info?.kind === 'ground';
    C.phys.contactPair(this.hullCollider, other, this.scanHullManifold);
  }
  scanHullManifold(manifold) {
    if (manifold.numContacts() > 0 && manifold.contactDist(0) < 0.03) { this.touching = true; if (this.hullPairIsGround) this.hullGround = true; }
  }
  sync(dtR, blend) {
    const V = this.vis;
    V.root.position.lerpVectors(this.previousPosition, this.currentPosition, blend);
    V.root.quaternion.copy(this.previousRotation).slerp(this.currentRotation, blend);
    // the wheels are for show: they roll at the speed it is going and the casters trail whichever way that is
    const v = this.body.linvel(), R = this.R, lf = -(v.x * R[2] + v.y * R[5] + v.z * R[8]), lr = v.x * R[0] + v.y * R[3] + v.z * R[6], sp = Math.hypot(lf, lr);
    for (const W of this.wheels) {
      const vw = V.wheels[W.i]; W.swivel = W.front !== this.fakie;
      const aim = sp > 0.4 && W.front ? Math.atan2(lr, lf) : 0; W.yaw += wrap(aim - W.yaw) * Math.min(1, dtR * 12);
      const shimmy = W.front && this.mode !== 'wreck' ? Math.sin(C.time * (25 + W.i * 7)) * Math.min(0.12, sp * 0.008) * (this.key === 'pensioner' && W.i === 0 ? 3 : 1) : 0;
      vw.pivot.rotation.y = -(W.yaw + shimmy);
      if (this.mode !== 'wreck') vw.wheel.rotation.x -= (W.front ? sp * Math.sign(lf || 1) : lf) / (TD.r * this.s) * dtR;
    }
  }
  // helpers for other modules
  pos() { return this.body.translation(); }
  vel() { return this.body.linvel(); }
  speed() { const v = this.body.linvel(); return Math.hypot(v.x, v.y, v.z); }
  fwd() { this.updR(); return { x: -this.R[2], y: -this.R[5], z: -this.R[8] }; }
  local(x, y, z, out = {}) {
    this.updR(); const p = this.body.translation(), R = this.R;
    out.x = p.x + R[0] * x + R[1] * y + R[2] * z; out.y = p.y + R[3] * x + R[4] * y + R[5] * z; out.z = p.z + R[6] * x + R[7] * y + R[8] * z;
    return out;
  }
  toLocal(x, y, z, out = {}) {
    this.updR(); const p = this.body.translation(), R = this.R, dx = x - p.x, dy = y - p.y, dz = z - p.z;
    out.x = R[0] * dx + R[3] * dy + R[6] * dz; out.y = R[1] * dx + R[4] * dy + R[7] * dz; out.z = R[2] * dx + R[5] * dy + R[8] * dz;
    return out;
  }
}
