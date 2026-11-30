import { C, G, ig, ALL } from './core.js?v=fakie';
import { clamp, lerp, angDiff, TAU, sstep } from './util.js?v=fakie';
import { makeTrolley, TD, VARIANTS, BODY } from './models.js?v=fakie';
const T = C.T;

// Per-trolley handling. Push is self-propulsion (m/s^2) up to pushV; crr is rolling resistance, drag is air drag.
// level: self-righting torque; gripH: how far above the contact the sideways grip acts (higher = less tippy);
// inert: rotational inertia multiplier; pull: a front caster that sits permanently off-straight (rad).
export const VPARAM = {
  dave: { mass: 28, push: 3.4, pushV: 8.6, crr: 0.012, drag: 0.00145, mu: 0.48, muC: 0.3, steer: 1.0, wobble: 1.0, cap: 10, brake: 0.42, hp: 1.0, level: 2.6, gripH: 0.22, inert: 1  },
  pensioner: { mass: 30, push: 3.5, pushV: 9.4, crr: 0.008, drag: 0.00112, mu: 0.47, muC: 0.34, steer: 0.9, wobble: 1.4, cap: 10, brake: 0.38, hp: 1.0, level: 3.2, gripH: 0.26, inert: 1, badWheel: 0, pull: 0.08  },
  gold: { mass: 26, push: 4.0, pushV: 9.8, crr: 0.009, drag: 0.0012, mu: 0.52, muC: 0.33, steer: 1.2, wobble: 0.8, cap: 12, brake: 0.46, hp: 1.3, level: 3.0, gripH: 0.24, inert: 1 },
};
// Stat bars (1-10) worked out from the numbers above, so what the select screen says is what the physics does.
export function trolleyStats(key) {
  const P = VPARAM[key], c = (v) => Math.max(1, Math.min(10, Math.round(v)));
  const vt = Math.sqrt(9.81 * (0.09 - P.crr) / P.drag); // free-rolling speed on a typical stretch of the hill
  const speed = 1 + 9 * (0.8 * (vt - 18) / 10 + 0.2 * (P.push - 2.0) / 2.4);
  const stab = 1 + 9 * (0.45 * (P.level - 1) / 3.6 + 0.3 * (P.gripH - 0.1) / 0.22 + 0.25 * Math.log(P.mass / 15) / Math.log(75 / 15) + 0.05);
  const hand = 1 + 9 * (0.75 * (P.steer - 0.6) / 0.9 + 0.15 * (P.mu - 0.4) / 0.16 - 0.12 * (P.wobble - 1) - 2.0 * (P.pull || 0) + 0.12);
  return { speed: c(speed), stability: c(stab), handling: c(hand) };
}

const _q = new T.Quaternion(), _a = new T.Vector3();
// Flips, and how much air they are allowed to begin with. A whole flip from level takes about 0.6 seconds, so the
// second of these lets one begin with slightly too little: it comes down short of all the way round, still turning,
// and how that goes is up to the landing. (Holding the button down for another on the end of one is very nearly
// safe: that is worked out from how far it really has to go, as it comes up to upright.)
const FLIP_ROOM = 0.8;  // a jump has to have had this much air ahead of it for the flip buttons to wake up at all
const FLIP_START = 0.5; // from level, a flip can be begun until this long before it comes down
export class Trolley {
  constructor(vkey) {
    this.key = vkey; this.V = VARIANTS[vkey]; this.P = VPARAM[vkey]; this.s = this.V.scale; this.B = BODY;
    this.cargoFloor = this.B.floor; this.cargoTop = this.B.top; this.cargoMount = this.B.mount;
    const s = this.s, P = this.P;
    this.mass = P.mass;
    // inertia of a ~1m box-ish trolley (scaled); generous pitch/roll inertia keeps it from feeling twitchy
    const ik = P.inert || 1; this.I = { x: P.mass * 0.19 * s * s * ik, y: P.mass * 0.12 * s * s * ik, z: P.mass * 0.13 * s * s * ik };
    this.vis = makeTrolley(vkey); C.scene.add(this.vis.root);
    this.R = new Float64Array(9);
    this.wheels = TD.wheels.map((w, i) => ({ i, lx: w.x * s, lz: w.z * s, front: w.front, phi: 0, stick: 0, stickA: 0, contact: false, wasContact: false, comp: 0, prevComp: 0, hitY: null, load: 0, hp: 1, gone: false, roll: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, slip: 0, blocked: 0, kerbT: 0 }));
    this.attachY = (TD.pivotH + TD.GY) * s; this.Ln = TD.pivotH * s + 0.010; this.k = P.mass * 9.81 / (4 * 0.010); this.cd = 2 * 0.7 * Math.sqrt(this.k * P.mass / 4);
    this.hp = { basket: 1, handle: 1 };
    this.colliders = new Map();
    this.previousPosition = new T.Vector3();
    this.currentPosition = new T.Vector3();
    this.previousRotation = new T.Quaternion();
    this.currentRotation = new T.Quaternion();
    this.v = new T.Vector3(); this.w = new T.Vector3();
    this.heldAtTakeoff = { push: false, brake: false }; this.pushAt = -9; this.brakeAt = -9;
    this.safePose = { p: new T.Vector3(), q: new T.Quaternion() };
    this.scanHullPair = this.scanHullPair.bind(this);
    this.scanHullManifold = this.scanHullManifold.bind(this);
    this.wheelRay = new C.RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.airT = 0; this.air = null; this.groundT = 0; this.hopCD = 0; this.pushPh = 0; this.steerFlip = 0; this.steerFlipT = 2;
    this.tilt = 0; this.touching = false; this.submerged = false; this.scrape = 0;
    this.slide = null; this.flipped = false; this.flipA = 0; this.landIn = 9; this.landCk = 0;
    this.flipOn = 0; this.bigAir = false; this.flipAsk = 0; this.flipMore = false; this.fakie = false; this.hopAir = false; this.hopQ = 0; this.hopAuto = false; this.hopTap = 0; this.hopOff = 0; this.steerHeld = 0; this.steerAt = -9; this.spunYaw = 0; this.takeoffT = 0;
    this.makeBody(C.world.start);
    this.capturePose(true);
  }
  makeBody(at) {
    const R = C.RAPIER, s = this.s, P = this.P;
    const desc = R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.5 * s + 0.01, at.z).setCcdEnabled(true).setCanSleep(false).setAngularDamping(0.05)
      .setAdditionalMassProperties(P.mass, { x: 0, y: 0, z: 0 }, this.I, { x: 0, y: 0, z: 0, w: 1 });
    this.body = C.phys.createRigidBody(desc);
    this.setYaw(at.yaw || 0);
    const H = h => (h + TD.GY);
    const add = (part, hx, hy, hz, x, y, z, rx = 0, fr = 0.45) => {
      const q = new T.Quaternion().setFromEuler(new T.Euler(rx, 0, 0));
      const d = R.ColliderDesc.cuboid(hx * s, hy * s, hz * s).setTranslation(x * s, y * s, z * s).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setDensity(0)
        .setFriction(fr).setRestitution(0.04).setCollisionGroups(ig(G.TROLLEY, ALL)).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS | R.ActiveEvents.COLLISION_EVENTS).setContactForceEventThreshold(250 * P.mass / 28);
      const c = C.phys.createCollider(d, this.body); this.colliders.set(c.handle, c); C.colInfo.set(c.handle, { kind: 'trolley', part }); return c;
    };
    for (const [part, hx, hy, hz, x, h, z, tilt = 0, fr] of this.B.colliders) add(part, hx, hy, hz, x, H(h), z, tilt, fr);
    add('handle', 0.29, 0.03, 0.05, 0, H(1.0), 0.53);
    add('base', 0.21, 0.03, 0.44, 0, H(0.19), -0.02, 0, 0.12);
  }
  setYaw(yaw) { _q.setFromEuler(new T.Euler(0, yaw, 0)); this.body.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w }, true); }
  reset(at) {
    const s = this.s; this.body.setTranslation({ x: at.x, y: at.y + 0.5 * s + 0.01, z: at.z }, true); this.setYaw(at.yaw || 0);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const w of this.wheels) Object.assign(w, { phi: 0, phiEff: 0, stick: 0, stickA: 0, contact: false, wasContact: false, comp: 0, prevComp: 0, hitY: null, hp: 1, gone: false, roll: 0, slip: 0, kerbT: -1, blocked: 0 });
    this.hp.basket = 1; this.hp.handle = 1; this.airT = 0; this.air = null; this.submerged = false;
    this.safe = null; this.safeT = 0; this.landT = null; this.landOK = 1; this.hopCD = 0; this.pushPh = 0; this.steerFlip = 0; this.steerFlipT = 2;
    this.nWheels = 4; this.touching = false; this.hullGround = false; this.up = 1;
    this.slide = null; this.flipped = false; this.flipA = 0; this.landIn = 9; this.landCk = 0;
    this.flipOn = 0; this.bigAir = false; this.flipAsk = 0; this.flipMore = false; this.fakie = false; this.hopAir = false; this.hopQ = 0; this.hopAuto = false; this.hopTap = 0; this.hopOff = 0; this.steerHeld = 0; this.steerAt = -9; this.spunYaw = 0; this.takeoffT = 0;
    this.capturePose(true);
    for (const w of this.vis.wheels) { w.pivot.visible = true; w.wheel.rotation.x = 0; }
    this.vis.basket.scale.set(1, 1, 1); this.vis.basket.rotation.set(0, 0, 0); this.vis.handle.rotation.set(0, 0, 0);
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
    this.previousPosition.copy(this.currentPosition);
    this.previousRotation.copy(this.currentRotation);
    this.currentPosition.copy(this.body.translation());
    this.currentRotation.copy(this.body.rotation());
    if (reset) {
      this.previousPosition.copy(this.currentPosition);
      this.previousRotation.copy(this.currentRotation);
    }
  }
  updR(q = this.body.rotation()) { const x = q.x, y = q.y, z = q.z, w = q.w, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y); }
  // world inverse inertia applied to a world vector
  invI(ax, ay, az, o) { const R = this.R, lx = R[0] * ax + R[3] * ay + R[6] * az, ly = R[1] * ax + R[4] * ay + R[7] * az, lz = R[2] * ax + R[5] * ay + R[8] * az; const tx = lx / this.I.x, ty = ly / this.I.y, tz = lz / this.I.z; o.x = R[0] * tx + R[1] * ty + R[2] * tz; o.y = R[3] * tx + R[4] * ty + R[5] * tz; o.z = R[6] * tx + R[7] * ty + R[8] * tz; return o; }
  effM(nx, ny, nz, rx, ry, rz) { this.invI(ry * nz - rz * ny, rz * nx - rx * nz, rx * ny - ry * nx, _a); const ux = _a.y * rz - _a.z * ry, uy = _a.z * rx - _a.x * rz, uz = _a.x * ry - _a.y * rx; return 1 / (1 / this.mass + nx * ux + ny * uy + nz * uz); }
  imp(jx, jy, jz, rx, ry, rz) { const v = this.v, w = this.w, im = 1 / this.mass; v.x += jx * im; v.y += jy * im; v.z += jz * im; this.invI(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx, _a); w.x += _a.x; w.y += _a.y; w.z += _a.z; }

  // ---------------- physics substep (before world.step) ----------------
  step(dt, ctl, t) {
    const b = this.body, R = this.R, s = this.s, P = this.P;
    if (this.hp.handle < 0.5) { this.steerFlipT -= dt; if (this.steerFlipT < 0) { this.steerFlip = this.steerFlip > 0 ? 0 : 0.45; this.steerFlipT = this.steerFlip > 0 ? 0.45 : 1.5 + Math.random() * 2; } if (this.steerFlip > 0) this.steerFlip -= dt; }
    this.updR();
    const p = b.translation(), v = this.v.copy(b.linvel()), w = this.w.copy(b.angvel());
    const upx = R[1], upy = R[4], upz = R[7], fwx = -R[2], fwy = -R[5], fwz = -R[8], rtx = R[0], rty = R[3], rtz = R[6];
    const sp = Math.hypot(v.x, v.y, v.z), vfwd = v.x * fwx + v.y * fwy + v.z * fwz;
    const dmg = 1 - (this.wheels.reduce((a, w2) => a + w2.hp, 0) / 4) * 0.7 - this.hp.basket * 0.15 - this.hp.handle * 0.15;
    // ---- wheels: raycast suspension ----
    let n = 0, nax = 0, nay = 0, naz = 0;
    const ray = this.wheelRay;
    ray.dir.x = -upx; ray.dir.y = -upy; ray.dir.z = -upz;
    for (const W of this.wheels) {
      W.wasContact = W.contact; W.contact = false; W.load = 0;
      if (W.gone) continue;
      const ax = p.x + R[0] * W.lx + R[1] * this.attachY + R[2] * W.lz, ay = p.y + R[3] * W.lx + R[4] * this.attachY + R[5] * W.lz, az = p.z + R[6] * W.lx + R[7] * this.attachY + R[8] * W.lz;
      ray.origin.x = ax; ray.origin.y = ay; ray.origin.z = az;
      const hit = C.phys.castRayAndGetNormal(ray, this.Ln + 0.08, true, undefined, ig(G.TROLLEY, G.GROUND), undefined, b);
      if (!hit) { W.hitY = null; continue; }
      let tt = hit.timeOfImpact; const hx = ax - upx * tt, hz = az - upz * tt;
      // potholes: virtual dips
      let dip = 0; for (const ph of C.world.potholes) { const dx = hx - ph.x, dz = hz - ph.z, d2 = dx * dx + dz * dz; if (d2 < ph.r * ph.r) dip = Math.max(dip, ph.depth * (1 - d2 / (ph.r * ph.r))); }
      tt += dip / Math.max(0.3, upy);
      const gy = ay - upy * tt;
      // a sudden step up (kerb) at this wheel: how far the ground has jumped above the plane it was in a moment ago.
      // Measured against that plane, so neither a steep bank taken at speed nor a hard landing reads as a kerb.
      if (W.hitY != null && W.wasContact) {
        const rise = (ax - upx * tt - W.px) * W.nx + (gy - W.py) * W.ny + (az - upz * tt - W.pz) * W.nz;
        if (rise > 0.075 * s && rise < 0.5) {
          const rx2 = ax - p.x, ry2 = ay - p.y, rz2 = az - p.z, vx = v.x + w.y * rz2 - w.z * ry2, vz = v.z + w.x * ry2 - w.y * rx2, vh = Math.hypot(vx, vz);
          if (vh < 2.3 * Math.sqrt(s)) { // jammed against it
            const J = Math.min(vh, 2) * this.mass * 0.35; this.imp(-vx / (vh || 1) * J, 0, -vz / (vh || 1) * J, rx2, ry2, rz2); W.blocked = 0.08; W.kerbT = t;
            tt = ay - W.hitY; // keep the wheel down below the step
          } else if (t - W.kerbT > 0.12) {
            const J = this.mass * (0.25 + vh * 0.03) * Math.min(1, rise / 0.13); this.imp(upx * J * 0.7, upy * J * 0.7, upz * J * 0.7, 0, 0, 0); this.imp(upx * J * 0.3, upy * J * 0.3, upz * J * 0.3, rx2 * 0.5, ry2 * 0.5, rz2 * 0.5);
            const Jb = this.mass / 4 * vh * 0.05; this.imp(-vx / (vh || 1) * Jb, 0, -vz / (vh || 1) * Jb, rx2, ry2, rz2);
            W.kerbT = t; C.game && C.game.ev('kerb', { wheel: W.i, v: vh, rise });
            this.hurtWheel(W, (vh - 2.5) * 0.03 * (rise / 0.13));
          }
        }
      }
      W.hitY = ay - upy * tt;
      if (tt >= this.Ln) continue;
      W.contact = true; n++;
      W.px = ax - upx * tt; W.py = ay - upy * tt; W.pz = az - upz * tt; W.nx = hit.normal.x; W.ny = hit.normal.y; W.nz = hit.normal.z;
      if (!(Math.abs(W.nx) + Math.abs(W.ny) + Math.abs(W.nz) > 0.5) || W.ny < 0) { W.nx = upx; W.ny = upy; W.nz = upz; }
      nax += W.nx; nay += W.ny; naz += W.nz;
      const rxw = ax - p.x, ryw = ay - p.y, rzw = az - p.z;
      const vax = v.x + w.y * rzw - w.z * ryw, vay = v.y + w.z * rxw - w.x * rzw, vaz = v.z + w.x * ryw - w.y * rxw;
      const comp = this.Ln - tt, cdot = clamp(-(vax * upx + vay * upy + vaz * upz), -4, 4); W.prevComp = comp; W.comp = comp;
      let F = this.k * comp + this.cd * cdot; const stop = 0.028 * s;
      if (comp > stop) { F += this.k * 18 * (comp - stop); if (cdot > 2.6 && !W.wasContact) this.hurtWheel(W, (cdot - 2.6) * 0.03); }
      if (F < 0) F = 0;
      const cap = this.mass * 9.81 * 2.6;
      const rx = ax - p.x, ry = ay - p.y, rz = az - p.z;
      if (F > cap) {
        // bottoming out: soak up the rest of a landing through the centre of mass, so one wheel can't flip it
        const vn = v.x * W.nx + v.y * W.ny + v.z * W.nz;
        if (vn < 0) { const j = Math.min(-vn * this.mass * 0.25, (F - cap) * dt) / this.mass; v.x += W.nx * j; v.y += W.ny * j; v.z += W.nz * j; }
        F = cap;
      }
      W.load = F;
      this.imp(upx * F * dt, upy * F * dt, upz * F * dt, rx, ry, rz);
    }
    for (const W of this.wheels) if (!W.contact) W.prevComp = 0;
    this.nWheels = n;
    // a landing roughly the right way up gets a moment of help settling onto its wheels
    // (the further off level it comes down, the less of it: all of it within 25 degrees or so, none beyond 45)
    if (n > 0 && this.airT > 0.15) { this.landT = t; this.landOK = clamp((upy - 0.7) / 0.22, 0, 1); }
    const landK = this.landOK && this.landT != null ? 1 - this.landOK * (1 - clamp((t - this.landT) / 0.5, 0, 1)) : 1;
    // ---- fakie ----
    // Rolling backwards at more than a crawl, the trolley behaves as if it had been built the other way round: the
    // pair of wheels that leads swivels and the pair that follows holds its line, so it runs as true backwards as
    // forwards. A push sends it on the way it is going, and left and right swap over. It stays that way until it is
    // turned or jumped round, or slows to a crawl (about where the camera stops facing the way it is going; backing
    // up from a standstill is slower than that, and is not fakie).
    { const hv = Math.hypot(v.x, v.z), back = hv > 0.5 ? -(v.x * fwx + v.z * fwz) / hv : 0; // 1 = going dead backwards
      if (n >= 2) { if (!this.fakie) this.fakie = vfwd < -2.2 && back > 0.77; else if (vfwd > -1.8 || back < 0.5) this.fakie = false; } }
    // ---- caster swivel (the front pair; in fakie, the back pair) ----
    const wob = P.wobble * (1 + dmg * 2.2);
    for (const W of this.wheels) {
      W.swivel = W.front !== this.fakie;
      if (!W.swivel) { W.phi += clamp(angDiff(Math.round(W.phi / Math.PI) * Math.PI, W.phi), -10 * dt, 10 * dt); continue; } // square to the trolley, whichever way round it had turned
      const rx = R[0] * W.lx + R[1] * this.attachY + R[2] * W.lz, ry = R[3] * W.lx + R[4] * this.attachY + R[5] * W.lz, rz = R[6] * W.lx + R[7] * this.attachY + R[8] * W.lz;
      const vx = v.x + w.y * rz - w.z * ry, vy = v.y + w.z * rx - w.x * rz, vz = v.z + w.x * ry - w.y * rx;
      const lx = vx * rtx + vy * rty + vz * rtz, lf = vx * fwx + vy * fwy + vz * fwz, vp = Math.hypot(lx, lf);
      if (vp > 0.05) { const tgt = Math.atan2(lx, lf), rate = vp / (TD.trail * s * 2.5); const dphi = angDiff(tgt, W.phi); W.phi += clamp(dphi, -rate * dt, rate * dt); }
      // A healthy caster rolls cleanly at push-off speed. Damage can still make it stick.
      const jamChance = sstep(7, 14, vp) + 0.5 * dmg;
      if (W.stick > 0) W.stick -= dt;
      else if (vp > 2 && jamChance > 0 && Math.random() < dt * 0.12 * wob * jamChance) {
        W.stick = 0.25 + Math.random() * 0.45;
        W.stickA = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.35);
      }
      if (P.badWheel === W.i && vp > 1 && W.stick <= 0 && Math.random() < dt * 0.25) { W.stick = 0.25 + Math.random() * 0.3; W.stickA = 0.3 * (Math.random() < 0.75 ? 1 : -1); }
      const shimmy = wob * (0.015 + 0.06 * sstep(3, 15, vp)) * Math.sin(t * TAU * (4 + vp * 0.45) + W.i * 1.7) * (W.hp < 0.6 ? 2.5 : 1);
      W.phiEff = W.phi + shimmy + (W.stick > 0 ? W.stickA : 0);
    }
    // ---- skids ----
    // Nothing here steers the trolley. It only notices when it is going along sideways (braking into a turn does it,
    // and so does a hard turn at real speed), so that the game can score the slide and so that a skid, once it has
    // properly begun, runs on a bit further than the tyres alone would let it.
    const hsp = Math.hypot(v.x, v.z), beta = hsp > 1.5 ? Math.atan2(v.z * fwx - v.x * fwz, v.x * fwx + v.z * fwz) : 0;
    const side = Math.min(Math.abs(beta), Math.PI - Math.abs(beta)); // how far off straight it is, rolling forwards or backwards
    const skid = n >= 2 && !this.submerged ? sstep(0.3, 0.7, side) * sstep(2.5, 5, hsp) : 0; // 0 until it is a good 20 degrees off straight
    let sl = this.slide;
    if (!sl && side > 0.4 && n >= 3 && hsp > 4 && !this.submerged) sl = this.slide = { t: 0, dist: 0, side, out: 0 };
    if (sl) {
      sl.out = side < 0.25 || n < 2 ? sl.out + dt : 0; // a bump mid-skid doesn't end it, nor a moment pointing straight
      if (sl.out > 0.3 || hsp < 2.5 || this.submerged) this.slide = sl = null;
      else { sl.t += dt; sl.dist += hsp * dt; sl.side = side; }
    }
    // ---- tyre friction: rolling/braking along each wheel, sideways grip at the axle ----
    const braking = ctl.brake && (vfwd > 0.8 || vfwd < -1.5); // (between the two, the brake is reverse)
    for (let it = 0; it < 2; it++) for (const W of this.wheels) {
      if (!W.contact) continue;
      const nx = W.nx, ny = W.ny, nz = W.nz;
      let fx = fwx, fy = fwy, fz = fwz;
      if (W.swivel) { const c = Math.cos(W.phiEff || 0), sn = Math.sin(W.phiEff || 0); fx = fwx * c + rtx * sn; fy = fwy * c + rty * sn; fz = fwz * c + rtz * sn; }
      const fn = fx * nx + fy * ny + fz * nz; fx -= nx * fn; fy -= ny * fn; fz -= nz * fn; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      const qx = ny * fz - nz * fy, qy = nz * fx - nx * fz, qz = nx * fy - ny * fx;
      const rx = W.px - p.x, ry = W.py - p.y, rz = W.pz - p.z;
      const vx = v.x + w.y * rz - w.z * ry, vy = v.y + w.z * rx - w.x * rz, vz = v.z + w.x * ry - w.y * rx;
      const vl = vx * fx + vy * fy + vz * fz;
      // sideways grip acts a little above the contact so cornering doesn't tip it over on every bend
      const gh = P.gripH * s, lrx = rx + upx * gh, lry = ry + upy * gh, lrz = rz + upz * gh;
      const lvx = v.x + w.y * lrz - w.z * lry, lvy = v.y + w.z * lrx - w.x * lrz, lvz = v.z + w.x * lry - w.y * lrx;
      const vq = lvx * qx + lvy * qy + lvz * qz;
      const Fdt = W.load * dt / 2;
      const mu = (W.swivel ? P.muC : P.mu) * (W.hp < 0.3 ? 0.7 : 1) * (0.3 + 0.7 * landK) * (1 - 0.35 * skid);
      let jq = -vq * this.effM(qx, qy, qz, lrx, lry, lrz) * 0.9; const lim = mu * Fdt; if (Math.abs(jq) > lim) jq = Math.sign(jq) * lim;
      W.slip = Math.abs(vq) > 0.6 ? Math.abs(vq) : 0;
      this.imp(qx * jq, qy * jq, qz * jq, lrx, lry, lrz);
      // a bent front wheel drags the nose to the right (a small steady sideways shove at that wheel)
      if (it === 0 && P.pull && P.badWheel === W.i) { const jp = -P.pull * W.load * dt * sstep(0.4, 3, Math.abs(vl)); this.imp(qx * jp, qy * jp, qz * jp, lrx, lry, lrz); }
      let crr = P.crr + (W.hp < 0.6 ? 0.09 * (0.6 - W.hp) / 0.6 : 0);
      if (braking) crr += P.brake * (1 - 0.45 * skid);
      const jlMax = crr * Fdt; let jl = -vl * this.effM(fx, fy, fz, rx, ry, rz); if (Math.abs(jl) > jlMax) jl = Math.sign(jl) * jlMax;
      this.imp(fx * jl, fy * jl, fz * jl, rx, ry, rz);
      if (it === 1) W.roll = vl;
    }
    // ---- driver inputs ----
    const grounded = n >= 2, hl = Math.hypot(fwx, fwz) || 1;
    if (this.hopCD > 0) this.hopCD -= dt;
    if (grounded && !this.submerged) {
      const steerIn = ((ctl.right ? 1 : 0) - (ctl.left ? 1 : 0)) * (this.hp.handle < 0.5 && this.steerFlip > 0 ? -1 : 1);
      const handleK = this.hp.handle < 0.5 ? 0.55 : 1;
      const spd = Math.hypot(v.x, v.z), wt = -steerIn * (this.fakie ? -1 : 1) * Math.min(2.6, 7.5 / (spd + 0.6)) * P.steer * handleK;
      const navx = nax / n, navy = nay / n, navz = naz / n, wy = w.x * navx + w.y * navy + w.z * navz;
      // steering yaws the trolley about the axle that holds its line (the back one, like swinging the handle; in fakie the
      // front one), so those wheels don't scrub against it;
      // let go and it straightens up gently
      const dw = steerIn !== 0 ? clamp((wt - wy) * 24 * dt, -30 * dt, 30 * dt) : clamp(-wy * 2.2 * dt, -3 * dt, 3 * dt);
      if (dw !== 0) {
        w.x += navx * dw; w.y += navy * dw; w.z += navz * dw;
        const ry0 = -0.5 * s, rz0 = TD.wheels[this.fakie ? 0 : 2].z * s, rrx = R[1] * ry0 + R[2] * rz0, rry = R[4] * ry0 + R[5] * rz0, rrz = R[7] * ry0 + R[8] * rz0;
        v.x -= dw * (navy * rrz - navz * rry); v.y -= dw * (navz * rrx - navx * rrz); v.z -= dw * (navx * rry - navy * rrx);
      }
      // push: hold for a steady shove, tap for an extra stroke each time
      // pushing still helps once it's rolling, just less and less the faster it goes
      // (in fakie the push goes the way it is rolling: backwards)
      const way = this.fakie ? -1 : 1, vgo = vfwd * way, pk = vgo < P.pushV ? 1 - 0.7 * Math.max(0, vgo) / P.pushV : 0.3 * Math.max(0, 1 - (vgo - P.pushV) / (P.pushV * 1.2));
      if (ctl.pushTap && pk > 0) { const dv = 0.42 * (P.push / 2.8) * pk * way; v.x += fwx / hl * dv; v.z += fwz / hl * dv; C.game && C.game.ev('push', { dv }); }
      if (ctl.push) { this.pushPh += dt * TAU * 2.2; const stroke = 0.55 + 0.9 * Math.max(0, Math.sin(this.pushPh)); const a = P.push * pk * stroke * way; v.x += fwx / hl * a * dt; v.z += fwz / hl * a * dt; }
      if (ctl.brake && vfwd < 0.8 && vfwd > -1.5) { const a = P.push * 0.55; v.x -= fwx / hl * a * dt; v.z -= fwz / hl * a * dt; }
      // keep it on its wheels unless something big happens: a gentle roll-levelling torque
      const cx = upy * navz - upz * navy, cy2 = upz * navx - upx * navz, cz = upx * navy - upy * navx, tr = cx * fwx + cy2 * fwy + cz * fwz;
      const lk = P.level / 2.5;
      if (Math.abs(tr) < 0.55 + Math.max(0, lk - 1) * 0.15) { const wr = w.x * fwx + w.y * fwy + w.z * fwz, tq = (tr * this.mass * P.level - wr * this.mass * 0.25 * lk) * dt; this.invI(fwx * tq, fwy * tq, fwz * tq, _a); w.x += _a.x; w.y += _a.y; w.z += _a.z; }
    }
    if (landK < 1) {
      // settling after a landing: steer pitch and roll rates towards lying flat on the ground, at a capped rate
      let gx, gy, gz;
      if (n > 0) { const nl = Math.hypot(nax, nay, naz) || 1; gx = nax / nl; gy = nay / nl; gz = naz / nl; }
      else { const e = 0.8, W2 = C.world, hx2 = W2.groundY(p.x + e, p.z) - W2.groundY(p.x - e, p.z), hz2 = W2.groundY(p.x, p.z + e) - W2.groundY(p.x, p.z - e), gl = Math.hypot(hx2, 2 * e, hz2); gx = -hx2 / gl; gy = 2 * e / gl; gz = -hz2 / gl; }
      const a = (1 - landK) * 0.3;
      const lx = w.x * rtx + w.y * rty + w.z * rtz, lz = -(w.x * fwx + w.y * fwy + w.z * fwz);
      const ex = -(fwx * gx + fwy * gy + fwz * gz), ez = -(rtx * gx + rty * gy + rtz * gz);
      const dx = (clamp(ex * 7, -4.5, 4.5) - lx) * a, dz = (clamp(ez * 7, -4.5, 4.5) - lz) * a;
      w.x += rtx * dx - fwx * dz; w.y += rty * dx - fwy * dz; w.z += rtz * dx - fwz * dz;
    }
    // hop
    // (a hop out of fakie turns it round to face the way it is going, unless told otherwise: see the spins below)
    if (ctl.hop && this.hopCD <= 0 && n >= 2 && !this.submerged) { v.y += 3.15; w.x += rtx * 0.9; w.y += rty * 0.9; w.z += rtz * 0.9; this.hopCD = 0.55; this.hopAir = true; this.hopAuto = this.fakie; this.hopQ = this.fakie ? 2 : 0; C.game && C.game.ev('hop', {}); }
    else if (n >= 2 && this.hopCD < 0.4) this.hopAir = false;
    // ---- air control ----
    // (when each was last pressed: one pressed just before take-off and still held counts as meant for the air)
    if (ctl.push && !this.wasPush) this.pushAt = t;
    if (ctl.brake && !this.wasBrake) this.brakeAt = t;
    this.wasPush = !!ctl.push; this.wasBrake = !!ctl.brake;
    { const st = (ctl.left ? 1 : 0) - (ctl.right ? 1 : 0); if (st !== this.steerHeld) { this.steerHeld = st; this.steerAt = t; if (st) this.hopTap = st; } } // (hopTap: a fresh press, for a hop to act on)
    const airborne = n === 0 && !this.touching;
    if (airborne) {
      // keys held since well before take-off (pushing, braking) don't flip you until you press them again
      if (this.airT === 0) { this.heldAtTakeoff.push = !!ctl.push && !(t - this.pushAt < 0.5); this.heldAtTakeoff.brake = !!ctl.brake && !(t - this.brakeAt < 0.5); this.flipped = false; this.flipA = 0; this.spinW = null; this.landCk = 0; this.spunYaw = 0; this.flipOn = 0; this.bigAir = false; this.flipAsk = 0; this.flipMore = false;
        // (for a hop: a press of left or right in the moment before it counts as asking for a turn, steering held for
        // longer does not; and the turn is squared up to the way it is going, so it lands on a true quarter)
        if (!(this.steerHeld && t - this.steerAt < 0.2)) this.hopTap = 0;
        const d = hsp > 2 ? Math.atan2(v.z * fwx - v.x * fwz, v.x * fwx + v.z * fwz) : 0; this.hopOff = Math.round(d / (Math.PI / 2)) * Math.PI / 2 - d; }
      if (this.heldAtTakeoff.push && !ctl.push) this.heldAtTakeoff.push = false;
      if (this.heldAtTakeoff.brake && !ctl.brake) this.heldAtTakeoff.brake = false;
      this.airT += dt;
      if (this.airT > 0.08) {
        const auth = clamp((this.airT - 0.12) / 0.3, 0, 1);
        const pin = (ctl.brake && !this.heldAtTakeoff.brake ? 1 : 0) - (ctl.push && !this.heldAtTakeoff.push ? 1 : 0), yin = (ctl.left ? 1 : 0) - (ctl.right ? 1 : 0);
        // In the air its turning is kept as three rates and written back every step: a flip about the trolley's own
        // cross axis, a roll about its length, and a spin about the vertical whatever attitude it is in. That way it
        // can flip and spin at once: the flip goes on about the cross axis while that axis swings round with the spin.
        // (Read back from the body each step instead, the flip would leak into the roll as the axes turned.)
        if (this.spinW == null) { this.airP = w.x * rtx + w.y * rty + w.z * rtz; this.airR = -(w.x * fwx + w.y * fwy + w.z * fwz); this.spinW = w.y - (rty * this.airP - fwy * this.airR); }
        // how long until it comes down: looked up a few times a second, counted down in between
        if ((this.landCk -= dt) <= 0) { this.landCk = 0.05; this.landIn = this.timeToLand(p, v); } else this.landIn -= dt;
        if (this.landIn > FLIP_ROOM) this.bigAir = true; // a proper jump, whatever it was that launched it
        // Spins. In a hop it turns in quarters: each fresh press of left or right asks for one more, and it is turned
        // to face exactly there before it comes down: square across the way it is going, which lands it sliding, or
        // after two, dead backwards. Out of fakie a hop turns it round to face forwards without being asked, unless
        // a press asks for something else. Off a ramp (or a hop that turns out to have a proper jump's worth of air
        // under it), left and right spin it for as long as they are held, as they always have, and it is brought
        // round to the nearest quarter as it comes in to land.
        const QT = Math.PI / 2;
        if (this.hopAir && !this.bigAir) {
          if (this.hopTap) { this.hopQ = clamp((this.hopAuto ? 0 : this.hopQ) + this.hopTap, -2, 2); this.hopAuto = false; }
          const want = clamp((this.hopQ * QT + this.hopOff - this.spunYaw) / 0.05, -13, 13); // smartly: a hop is not long
          this.spinW += clamp(want - this.spinW, -110 * dt, 110 * dt);
        } else {
          if (yin) { if (yin * this.spinW < 6.5) this.spinW += yin * 12 * auth * dt; } else this.spinW *= 1 - 2.2 * dt;
          if (this.landIn < 0.3 && Math.abs(this.spinW) > 0.4 && hsp > 2) {
            const d = Math.atan2(v.z * fwx - v.x * fwz, v.x * fwx + v.z * fwz), dir = Math.abs(this.spinW) > 2 ? Math.sign(this.spinW) : yin, left = Math.max(0.05, this.landIn - 0.03);
            let target = Math.round(d / QT) * QT;
            if (dir) { const ahead = (dir > 0 ? Math.ceil(d / QT - 0.06) : Math.floor(d / QT + 0.06)) * QT; if (Math.abs(ahead - d) / left < 8) target = ahead; } // on round to the next one, if that is within reach
            this.spinW += (clamp((target - d) / left, -12, 12) - this.spinW) * Math.min(1, 10 * dt);
          }
        }
        this.hopTap = 0;
        this.spunYaw += this.spinW * dt;
        let nlx = this.airP, nlz = this.airR;
        const gx = p.x, gz = p.z, e = 0.8, W2 = C.world, hx2 = W2.groundY(gx + e, gz) - W2.groundY(gx - e, gz), hz2 = W2.groundY(gx, gz + e) - W2.groundY(gx, gz - e);
        let gnx = -hx2, gny = 2 * e, gnz = -hz2; const gl = Math.hypot(gnx, gny, gnz); gnx /= gl; gny /= gl; gnz /= gl;
        // (while it is spinning, "level" means level with the horizon: the lie of the land under a spinning trolley
        // changes too fast to chase, and the landing sorts out the difference)
        { const q = clamp(Math.abs(this.spinW) / 2, 0, 1); gnx *= 1 - q; gnz *= 1 - q; gny += (1 - gny) * q; const l2 = Math.hypot(gnx, gny, gnz); gnx /= l2; gny /= l2; gnz /= l2; }
        const rollErr = rtx * gnx + rty * gny + rtz * gnz, pitchErr = fwx * gnx + fwy * gny + fwz * gnz;
        // Flips: it turns over for as long as push or brake is held, so how long you hold is how far round it goes.
        // What the game does for you: let go the wrong way up and it carries on round to the right way up; let go
        // near the right way up and it is brought square to the ground; and when the ground is coming it finishes the
        // turn it is on by itself, as fast as it can. What it no longer does is refuse a flip there is not quite air
        // for. The buttons wake up on a proper jump (never a hop or a speed bump) and stay awake until half a second
        // before it comes down; a flip begun in the last of that lands short.
        const A = Math.abs(this.flipA), going = A >= 0.5, way = Math.sign(this.flipA) || pin;
        const off = A - Math.round(A / TAU) * TAU, near = Math.abs(off) < 1.3; // how far from the nearest time it is the right way up
        const togo = near ? Math.max(0, -off) : TAU * Math.ceil(A / TAU) - A;
        // (a press takes hold if it is already turning over, or if it is level and the buttons are awake)
        if (!pin) this.flipOn = 0; else if (this.flipOn !== pin) this.flipOn = (this.flipped && !near) || (this.bigAir && this.landIn > FLIP_START) ? pin : 0;
        // (whether a held flip may go round again is settled once, as it comes up to upright: asked any later and it
        // would be too far over to stop. It may if there is time, near enough, for what is left of this turn and the
        // whole of the next, flat out; "what is left" being measured against the ground, since a trolley that left
        // the ramp nose up has further to go forwards than backwards.)
        const upright = A > 3 && near && off > -0.5, nth = Math.round(A / TAU);
        if (upright && this.flipAsk !== nth) { this.flipAsk = nth; this.flipMore = this.landIn > (TAU - way * Math.asin(clamp(pitchErr, -1, 1))) / 14 + 0.02; }
        const mustFinish = going && togo / 14 + 0.12 > this.landIn;
        const turning = this.flipOn && !mustFinish && !(upright && pin === way && !this.flipMore);
        if (turning) { nlx += clamp(pin * 10 - nlx, -50 * dt, 50 * dt); this.flipped = true; }
        else if (!this.flipped) { nlx *= 1 - 2.2 * dt; if (upy > 0) nlx += -pitchErr * 5.5 * dt; } // an ordinary jump: left to hang
        else if (near) { // brought square to the ground: gently while there is time, and in time when there is not
          if (this.landIn > 0.45) nlx += (-pitchErr * 40 - nlx * 9) * dt;
          else { const want = clamp(-Math.asin(clamp(pitchErr, -1, 1)) / Math.max(0.06, this.landIn - 0.08), -14, 14); nlx += clamp(want - nlx, -60 * dt, 60 * dt); }
        }
        else { const want = way * clamp(togo / Math.max(0.08, this.landIn - 0.1), 5, 14); nlx += clamp(want - nlx, -60 * dt, 60 * dt); }
        this.flipA += nlx * dt;
        const squaring = this.flipped && !turning;
        nlz += -rollErr * (squaring ? 24 : 6) * dt; nlz *= 1 - (squaring ? 7 : 2.5) * dt; // roll levels itself
        // put it back together
        this.airP = nlx; this.airR = nlz;
        w.x = rtx * nlx - fwx * nlz; w.y = rty * nlx - fwy * nlz + this.spinW; w.z = rtz * nlx - fwz * nlz;
        if (this.air) { this.air.pitch += nlx * dt; this.air.yaw += this.spinW * dt; this.air.roll += nlz * dt; }
      }
    } else this.airT = 0;
    // ---- drag, water ----
    const dk = P.drag * sp * dt; v.x -= v.x * dk; v.y -= v.y * dk; v.z -= v.z * dk;
    if (this.submerged) { v.x *= 1 - 2.5 * dt; v.z *= 1 - 2.5 * dt; v.y = v.y * (1 - 3 * dt) + 7 * dt; w.x *= 1 - 2 * dt; w.y *= 1 - 2 * dt; w.z *= 1 - 2 * dt; }
    const vm = Math.hypot(v.x, v.y, v.z); if (vm > 45) { v.x *= 45 / vm; v.y *= 45 / vm; v.z *= 45 / vm; }
    const wm = Math.hypot(w.x, w.y, w.z); if (wm > 25) { w.x *= 25 / wm; w.y *= 25 / wm; w.z *= 25 / wm; }
    if (!(isFinite(v.x) && isFinite(v.y) && isFinite(v.z) && isFinite(w.x) && isFinite(w.y) && isFinite(w.z))) { this.recover(); return; }
    b.setLinvel(v, true); b.setAngvel(w, true);

    if (this.up > 0.8 && n >= 3 && (!this.safeT || t - this.safeT > 0.5)) {
      this.safeT = t; this.safe = this.safePose;
      this.safe.p.copy(p);
      this.safe.q.copy(b.rotation());
    }
  }
  // whether push and brake would start a flip, or carry one on, just now (the pads say FRONT and BACK while they would)
  get flipOpen() { return this.airT > 0.1 && (this.flipped ? this.landIn > 0.3 : this.bigAir && this.landIn > FLIP_START); }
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
  hurtWheel(W, amt) {
    if (amt <= 0 || W.gone) return; W.hp -= amt / this.P.hp;
    if (W.hp <= 0) { W.hp = 0; W.gone = true; C.game && C.game.ev('wheelLost', { wheel: W.i }); this.dropWheel(W); }
    else C.game && C.game.ev('damage', { part: 'wheel', amt });
  }
  hurt(part, amt) {
    if (amt <= 0) return;
    if (part === 'handle') { this.hp.handle = Math.max(0, this.hp.handle - amt / this.P.hp); }
    else if (part === 'base') { this.updR(); const fronts = this.wheels.filter(w => w.front && !w.gone); for (const w of fronts) this.hurtWheel(w, amt * 0.5); }
    else { this.hp.basket = Math.max(0, this.hp.basket - amt / this.P.hp); }
    C.game && C.game.ev('damage', { part, amt });
  }
  dropWheel(W) {
    const vw = this.vis.wheels[W.i]; vw.pivot.visible = false;
    C.props && C.props.spawnDebrisWheel(this, W);
  }
  capacity() { return Math.max(2, Math.round(this.P.cap * (0.35 + 0.65 * this.hp.basket))); }
  // ---------------- after the physics step ----------------
  post() {
    this.capturePose();
    this.updR(this.currentRotation);
    const R = this.R, p = this.currentPosition;
    // touching anything with the body (for airborne logic, scraping)
    this.touching = false; this.hullGround = false;
    for (const c of this.colliders.values()) {
      if (this.hullGround) break;
      this.hullCollider = c;
      C.phys.contactPairsWith(c, this.scanHullPair);
    }
    // pond
    const pond = C.world.pond; this.submerged = false;
    if (pond) { const u = (p.x - pond.x) / pond.rx, v2 = (p.z - pond.z) / pond.rz; if (u * u + v2 * v2 < 1.05 && p.y < pond.water + 0.25 * this.s) this.submerged = true; }
    // tilt and crash
    this.up = R[4];
  }
  scanHullPair(other) {
    if (this.hullGround || this.colliders.has(other.handle)) return;
    const info = C.colInfo.get(other.handle);
    if (info?.kind === 'item' || info?.kind === 'debris') return;
    this.hullPairIsGround = info?.kind === 'ground';
    C.phys.contactPair(this.hullCollider, other, this.scanHullManifold);
  }
  scanHullManifold(manifold) {
    if (manifold.numContacts() > 0 && manifold.contactDist(0) < 0.03) {
      this.touching = true;
      if (this.hullPairIsGround) this.hullGround = true;
    }
  }
  sync(dtR, blend) {
    const V = this.vis;
    V.root.position.lerpVectors(this.previousPosition, this.currentPosition, blend);
    V.root.quaternion.copy(this.previousRotation).slerp(this.currentRotation, blend);
    for (const W of this.wheels) {
      const vw = V.wheels[W.i]; if (W.gone) continue;
      vw.pivot.rotation.y = -(W.swivel ? (W.phiEff || 0) : W.phi);
      vw.wheel.rotation.x -= (W.roll || 0) / (TD.r * this.s) * dtR;
    }
    V.basket.scale.y = 0.72 + 0.28 * this.hp.basket; V.basket.position.y = -(1 - V.basket.scale.y) * 0.1; V.basket.rotation.z = (1 - this.hp.basket) * 0.09; V.basket.rotation.x = (1 - this.hp.basket) * 0.05;
    V.handle.rotation.x = (1 - this.hp.handle) * 0.9; V.handle.rotation.z = this.hp.handle < 0.5 ? 0.15 : 0;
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
