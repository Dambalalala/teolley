import { C, G, ig, ALL } from './core.js?v=post1';
import { clamp, TAU, angDiff } from './util.js?v=post1';
import { makeBin, makeCone, makeBarrier, makePicket, makeHeras, makePallet, makePerson, makeChimp, makeDuck, makeBus } from './models.js?v=post1';
const T = C.T, PL = {}, PR = {};

const SPEC = {
  bin: { shape: ['cuboid', 0.3, 0.5, 0.37], off: -0.03, mass: 11, name: 'WHEELIE BIN', pts: 150 },
  cone: { shape: ['cylinder', 0.34, 0.26], off: -0.02, mass: 0.45, name: 'TRAFFIC CONE', pts: 50 },
  barrier: { shape: ['cuboid', 0.95, 0.42, 0.22], off: -0.09, far: 180,  mass: 8, name: 'ROADWORKS BARRIER', pts: 100 },
  picket: { shape: ['cuboid', 1.2, 0.45, 0.05], far: 160,  mass: 6, name: 'PICKET FENCE', pts: 150, fixed: true },
  heras: { shape: ['cuboid', 1.7, 1.0, 0.25], far: 220,  mass: 14, name: 'SITE FENCE', pts: 120 },
  pallet: { shape: ['cuboid', 0.5, 0.2, 0.6], off: 0.1, mass: 30, name: 'PALLET OF BRICKS', pts: 120 },
};
export class Props {
  constructor() {
    this.list = []; this.debris = [];
    this.worldPoint = {};
    // Keep per-object frustum culling for the desktop shadow pass.
    this.instances = C.renderer.shadowMap.enabled ? null : new Map();
    this.frustum = new T.Frustum(); this.viewProjection = new T.Matrix4(); this.sphere = new T.Sphere();
    for (const d of C.world.dyn) this.create(d);
    this.cones = this.list.filter(p => p.type === 'cone'); // things the trolley only has to brush past
    this.coneMinZ = Math.min(...this.cones.map(p => p.home.z)) - 3;
    this.coneMaxZ = Math.max(...this.cones.map(p => p.home.z)) + 3;
    if (this.instances) for (const batch of this.instances.values()) {
      batch.meshes = batch.parts.map(part => {
        const mesh = new T.InstancedMesh(part.geometry, part.material, batch.props.length);
        mesh.count = 0; mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
        C.scene.add(mesh);
        return mesh;
      });
    }
    this.peds = C.world.peds.map(s => this.makePed(s));
    this.makeDucks(); if (C.world.busRoute) this.makeBusLine();
  }
  create(d) {
    const R = C.RAPIER, S = SPEC[d.type]; if (!S) return;
    const keys = { bin: `bin/${d.lid}`, cone: 'cone', barrier: 'barrier', picket: `picket/${d.w || 2.4}` };
    const key = this.instances && keys[d.type];
    let batch = key && this.instances.get(key);
    let mesh, lid = null;
    if (batch) { mesh = batch.template.clone(); if (d.type === 'bin') lid = mesh.children[1]; }
    else if (d.type === 'bin') { const b = makeBin(d.lid); mesh = b.group; lid = b.lid; }
    else if (d.type === 'cone') mesh = makeCone(); else if (d.type === 'barrier') mesh = makeBarrier(); else if (d.type === 'picket') mesh = makePicket(d.w || 2.4, 0.9);
    else if (d.type === 'heras') mesh = makeHeras(); else if (d.type === 'pallet') mesh = makePallet();
    const parts = lid ? [mesh.children[0], lid.children[0]] : [mesh];
    if (key && !batch) {
      const radius = new T.Box3().setFromObject(mesh).getBoundingSphere(this.sphere).radius;
      batch = { template: mesh.clone(), radius: radius + (lid ? 0.65 : 0.12), parts, props: [], packed: [], meshes: [] };
      this.instances.set(key, batch);
    }
    if (!batch) C.scene.add(mesh);
    const q = new T.Quaternion().setFromEuler(new T.Euler(0, d.yaw || 0, d.roll || 0, 'YXZ'));
    const bd = (S.fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic().setSleeping(true).setCcdEnabled(false)).setTranslation(d.x, d.y, d.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setAngularDamping(0.3).setLinearDamping(0.1);
    const body = C.phys.createRigidBody(bd);
    const sh = S.shape; let cd = sh[0] === 'cylinder' ? R.ColliderDesc.cylinder(sh[1], sh[2]) : R.ColliderDesc.cuboid(d.w ? d.w / 2 : sh[1], sh[2], sh[3]);
    // The trolley checks for grazes separately. Cones still collide with the world and other props.
    const collidesWith = d.type === 'cone' ? ALL & ~G.TROLLEY : ALL;
    cd.setTranslation(0, S.off || 0, 0).setMass(S.mass).setFriction(0.6).setRestitution(0.2).setCollisionGroups(ig(G.PROP, collidesWith)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    const col = C.phys.createCollider(cd, body);
    const p = { type: d.type, S, body, col, mesh, lid, lidA: 0, batch, parts, matrixDirty: true, fixed: !!S.fixed, far2: (S.far || 135) ** 2,
      home: { x: d.x, y: d.y, z: d.z, q: { x: q.x, y: q.y, z: q.z, w: q.w } }, hit: false, hitT: -9 };
    mesh.position.set(d.x, d.y, d.z); mesh.quaternion.copy(q);
    this.list.push(p);
    if (batch) batch.props.push(p);
    C.colInfo.set(col.handle, { kind: 'prop', prop: p, name: S.name });
  }
  // called by the game when the trolley (or a flying prop) bumps a prop
  knock(p, relSpeed, velocity) {
    const R = C.RAPIER;
    if (p.fixed) { if (relSpeed < 2.2) return false; p.body.setBodyType(R.RigidBodyType.Dynamic, true); p.fixed = false; }
    const first = !p.hit; p.hit = true; p.hitT = C.time;
    if (p.type === 'cone' && first) {
      const horizontal = Math.hypot(velocity.x, velocity.z);
      const x = horizontal > 0.1 ? velocity.x / horizontal : 0, z = horizontal > 0.1 ? velocity.z / horizontal : -1;
      const carry = clamp(2 + relSpeed * 0.37, 2, 8), spin = clamp(15 + relSpeed, 15, 27);
      p.body.setGravityScale(0.78, true);
      p.body.setLinvel({ x: x * carry - z * 2.1, y: 5.8 + Math.min(relSpeed, 16) * 0.14, z: z * carry + x * 2.1 }, true);
      p.body.setAngvel({ x: -z * spin, y: 10, z: x * spin }, true);
    }
    if (p.type === 'bin' && first) { const q = p.body.translation(); C.fx.emit('rubbish', q.x, q.y + 0.4, q.z, 0, 2.5, 0, 16, 2.2); }
    return first;
  }
  reset() {
    const R = C.RAPIER;
    for (const p of this.list) {
      if (p.S.fixed && !p.fixed) { p.body.setBodyType(R.RigidBodyType.Fixed, false); p.fixed = true; }
      p.body.setTranslation(p.home, false); p.body.setRotation(p.home.q, false);
      if (p.type === 'cone' && p.hit) p.body.setGravityScale(1, false);
      if (!p.fixed) { p.body.setLinvel({ x: 0, y: 0, z: 0 }, false); p.body.setAngvel({ x: 0, y: 0, z: 0 }, false); p.body.sleep(); }
      p.hit = false; p.wasMoving = false; p.matrixDirty = true; p.mesh.visible = true; p.lidA = 0; if (p.lid) p.lid.rotation.x = 0;
      p.mesh.position.set(p.home.x, p.home.y, p.home.z); p.mesh.quaternion.set(p.home.q.x, p.home.q.y, p.home.q.z, p.home.q.w);
    }
    for (const d of this.debris) { C.phys.removeRigidBody(d.body); C.scene.remove(d.mesh); } this.debris = [];
    for (const pd of this.peds) this.resetPed(pd);
    for (const dk of this.ducks) { dk.state = 'swim'; dk.mesh.visible = true; dk.mesh.scale.set(1, 1, 1); dk.t = Math.random() * 10; dk.y = 0; }
    this.ducksGone = false;
    for (const c of C.world.cars) { c.alarm = 0; c.car.ind.material.opacity = 0; c.car.ind.visible = false; }
    for (const w of C.world.wobblers) { w.a = 0; w.v = 0; w.obj.rotation.x = 0; w.obj.rotation.z = 0; }
    const B = this.bus;
    if (B) { B.lx = B.route.min - 6; B.wait = 0; B.stopped = false; this.placeBus(true); }
    C.audio?.alarm(false);
  }
  spawnDebrisWheel(tr, W) {
    const R = C.RAPIER, vw = tr.vis.wheels[W.i], p = new T.Vector3(); vw.wheel.getWorldPosition(p);
    const v = tr.vel(), body = C.phys.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.05, p.z).setLinvel(v.x * 0.8 + (Math.random() - 0.5) * 3, v.y + 2.5, v.z * 0.8 + (Math.random() - 0.5) * 3).setAngvel({ x: (Math.random() - 0.5) * 30, y: 0, z: (Math.random() - 0.5) * 30 }).setCcdEnabled(true));
    C.phys.createCollider(R.ColliderDesc.cylinder(0.016 * tr.s, 0.0625 * tr.s).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setMass(0.4).setFriction(0.5).setRestitution(0.4).setCollisionGroups(ig(G.DEBRIS, G.GROUND | G.PROP | G.DEBRIS)), body);
    const mesh = new T.Group(); const wm = vw.wheel.clone(); wm.position.set(0, 0, 0); mesh.add(wm); mesh.scale.setScalar(tr.s); C.scene.add(mesh);
    this.debris.push({ body, mesh });
  }
  // ---------------- the lollipop lady, and anybody else who can be run into ----------------
  // spec: kind, where (s, d), and optionally name, pts, goal, big (what hitting them is called and worth) and
  // walk: { d0, d1, v } (they amble to and fro across the route between those two distances from its middle)
  // runs: { see, stop, off, v, back } (it runs up the route to meet the trolley, from `see` metres off, and stops when
  //   the trolley is `stop` metres away, `off` to one side of the line the trolley is on: near enough to wave at,
  //   not near enough to be run over unless the trolley is turned at it; it will not go more than `back` from home)
  makePed(spec) {
    const R = C.RAPIER, P = spec.kind === 'chimp' ? makeChimp() : makePerson(spec.kind); C.scene.add(P.group);
    const body = C.phys.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0));
    const col = C.phys.createCollider(R.ColliderDesc.capsule(0.55, 0.24).setTranslation(0, 0.82, 0).setMass(70).setFriction(0.7).setCollisionGroups(ig(G.PED, ALL)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), body);
    const pd = { spec, P, body, state: 'still', x: 0, y: 0, z: 0, yaw: 0, near: null, hitOnce: false };
    C.colInfo.set(col.handle, { kind: 'ped', ped: pd, name: spec.name || 'LOLLIPOP LADY' });
    this.resetPed(pd);
    return pd;
  }
  resetPed(pd) {
    const R = C.RAPIER, s = pd.spec;
    if (pd.body.bodyType() !== R.RigidBodyType.KinematicPositionBased) pd.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true); pd.body.setGravityScale(1, true);
    pd.state = 'still'; pd.near = null; pd.hitOnce = false; pd.d = s.walk ? s.walk.d0 : s.d; pd.dir = 1; pd.stare = 0;
    pd.s = s.s; pd.mode = 'amble'; pd.runK = 0; pd.side = 1; if (pd.P.body) { pd.P.body.rotation.x = 0; pd.P.body.position.y = 0; }
    const p = C.world.P(s.s, pd.d);
    pd.x = p.x; pd.y = p.y; pd.z = p.z; pd.yaw = -p.th + (s.d < 0 ? -Math.PI / 2 : Math.PI / 2);
    pd.body.setTranslation(p, true); pd.body.setNextKinematicTranslation(p);
    const upright = { x: 0, y: 0, z: 0, w: 1 };
    pd.body.setRotation(upright, true); pd.body.setNextKinematicRotation(upright);
    pd.P.group.position.copy(p); pd.P.group.rotation.set(0, pd.yaw, 0);
    pd.P.legL.rotation.set(0, 0, 0); pd.P.legR.rotation.set(0, 0, 0);
    pd.P.armL.rotation.set(0, 0, 0); pd.P.armR.rotation.set(pd.P.sign ? -0.25 : 0, 0, 0);
  }
  hitPed(pd, tv) {
    // off she goes: launched up and away, spinning, falling far too slowly
    const R = C.RAPIER; if (pd.state === 'down') return false;
    pd.state = 'down'; pd.body.setBodyType(R.RigidBodyType.Dynamic, true); pd.body.setGravityScale(0.35, true);
    const vh = Math.hypot(tv.x, tv.z) || 1, k = (14 + vh * 0.6) / vh;
    pd.body.setLinvel({ x: tv.x * k, y: 11, z: tv.z * k }, true); pd.body.setAngvel({ x: 9, y: 26, z: 7 }, true);
    C.audio.sfx(pd.spec.kind === 'chimp' ? 'chimp' : 'spin');
    if (pd.P.body) { pd.P.body.rotation.x = 0; pd.P.body.position.y = 0; }
    const first = !pd.hitOnce; pd.hitOnce = true; return first;
  }

  updatePeds(dt, t) {
    const tr = C.trolley, tp = tr.pos(), tv = tr.vel();
    for (const pd of this.peds) {
      const A = pd.P;
      if (pd.state === 'down') {
        const lv = pd.body.linvel(), fl = Math.min(1, Math.hypot(lv.x, lv.y, lv.z) / 3), w = t * 22;
        A.legL.rotation.x = Math.sin(w) * 1.3 * fl; A.legR.rotation.x = -Math.sin(w * 1.1) * 1.3 * fl;
        A.armL.rotation.x = -2.2 * fl + Math.sin(w * 1.3) * 1.1 * fl; A.armR.rotation.x = -2.2 * fl - Math.sin(w * 0.9) * 1.1 * fl;
        A.armL.rotation.z = Math.cos(w) * 0.9 * fl; A.armR.rotation.z = -Math.cos(w * 1.2) * 0.9 * fl;
        continue;
      }
      const dx = tp.x - pd.x, dz = tp.z - pd.z, dist = Math.hypot(dx, dz), vh = Math.hypot(tv.x, tv.z);
      let want = Math.atan2(-dx, -dz);
      const wk = pd.spec.walk, rn = pd.spec.runs;
      if (wk) {
        // ambling across. With something bearing down on it, it stops where it is, turns to look, and throws its arms
        // up; or, if it is the kind that runs, it comes galloping up the route to meet it first.
        let stare = dist < 14 && vh > 2.5, moved = false, bounce = 0;
        if (rn) {
          const L = C.world.locate(tp.x, tp.z, PL), R = C.world.roadAt(pd.s, PR), gap = pd.s - L.s, coming = tv.x * R.fx + tv.z * R.fz;
          const go = gap > rn.stop + (pd.mode === 'run' ? 0 : 6) && gap < rn.see && coming > 2.5;
          if (gap < -5 || gap > rn.see + 20) pd.mode = 'amble';
          else if (go) { if (pd.mode === 'amble') pd.side = pd.d >= L.d ? 1 : -1; pd.mode = 'run'; }
          else if (pd.mode === 'run') pd.mode = 'wait';
          if (pd.mode === 'run') {
            const dd = clamp(L.d + pd.side * rn.off, wk.d0, wk.d1) - pd.d, step = rn.v * 0.8 * dt;
            pd.s = Math.max(pd.spec.s - rn.back, pd.s - rn.v * dt); pd.d += clamp(dd, -step, step); moved = true;
          }
          stare = pd.mode === 'wait' || (pd.mode === 'amble' && stare);
        }
        pd.runK += ((pd.mode === 'run' ? 1 : 0) - pd.runK) * Math.min(1, dt * 10);
        pd.stare += ((stare ? 1 : 0) - pd.stare) * Math.min(1, dt * 9);
        if (!stare && !moved) {
          pd.d += pd.dir * wk.v * dt; if (pd.d > wk.d1) { pd.d = wk.d1; pd.dir = -1; } else if (pd.d < wk.d0) { pd.d = wk.d0; pd.dir = 1; }
          want = -C.world.roadAt(pd.s, PR).th + (pd.dir > 0 ? -Math.PI / 2 : Math.PI / 2); moved = true;
        }
        if (rn && stare) bounce = Math.abs(Math.sin(t * 9)) * 0.2 * pd.stare; // (up and down on the spot)
        if (moved || bounce || pd.bounce) {
          const p = C.world.P(pd.s, pd.d); pd.x = p.x; pd.y = p.y; pd.z = p.z; pd.body.setNextKinematicTranslation(p); A.group.position.set(p.x, p.y + bounce, p.z); pd.bounce = bounce;
        }
        const k = pd.runK, sw = Math.sin(t * 6.5) * (1 - pd.stare) * (1 - k), up = pd.stare, gal = Math.sin(t * 17) * k;
        // (galloping: down on all fours, the arms reaching forward together as the legs go back)
        if (A.body) { A.body.rotation.x = -0.9 * k; A.body.position.y = (0.16 + 0.1 * Math.abs(gal)) * k; }
        A.legL.rotation.x = sw * 0.55 + (0.9 - gal * 0.75) * k; A.legR.rotation.x = -sw * 0.55 + (0.9 - gal * 0.75) * k;
        A.armL.rotation.x = -sw * 0.45 - up * 2.7 + (0.9 + gal * 0.8) * k; A.armR.rotation.x = sw * 0.45 - up * 2.7 + (0.9 + gal * 0.8) * k; A.armL.rotation.z = -up * 0.35; A.armR.rotation.z = up * 0.35;
      }
      pd.yaw += angDiff(want, pd.yaw) * Math.min(1, dt * (wk ? 6 : 4));
      A.group.rotation.y = pd.yaw;
      if (dist < 4.5 && vh > 5 && !pd.hitOnce) {
        if (!pd.near) pd.near = { min: dist, t };
        else pd.near.min = Math.min(pd.near.min, dist);
      } else if (pd.near && dist > 5) {
        if (pd.near.min < 1.7 && !pd.hitOnce && t - pd.near.t < 3) C.game.ev('nearMiss', { name: pd.spec.name || 'LOLLIPOP LADY', pts: 300 });
        pd.near = null;
      }
    }
  }
  // ---------------- ducks ----------------
  makeDucks() {
    this.ducks = []; const W = C.world;
    for (const d of W.ducks || []) { const m = makeDuck(d.drake); C.scene.add(m); this.ducks.push({ ...d, mesh: m, state: 'swim', t: Math.random() * 10, y: 0, vx: 0, vz: 0, vy: 0 }); }
  }
  disturbDucks() {
    if (this.ducksGone || !this.ducks.length) return false; this.ducksGone = true;
    for (const dk of this.ducks) { dk.state = 'fly'; const a = Math.random() * TAU; dk.vx = Math.cos(a) * 4; dk.vz = Math.sin(a) * 4; dk.vy = 3 + Math.random() * 2; dk.t = 0; const p = dk.mesh.position; C.fx.emit('feather', p.x, p.y + 0.3, p.z, 0, 1, 0, 6, 1.2); }
    C.audio.sfx('quack'); return true;
  }
  updateDucks(dt, t, active) {
    const W = C.world, pond = W.pond; if (!this.ducks.length || !pond) return;
    for (const dk of this.ducks) {
      if (dk.state === 'swim') { dk.t += dt * 0.3; const lx = dk.lx + Math.cos(dk.t + dk.lf) * 1.5, lf = dk.lf + Math.sin(dk.t * 0.8 + dk.lx) * 1.2; const p = W.botToWorld(lx, lf, this.worldPoint); dk.mesh.position.set(p.x, pond.water - 0.02 + Math.sin(t * 2 + dk.lx) * 0.015, p.z); dk.mesh.rotation.y = -dk.t - Math.PI / 2; }
      else if (dk.state === 'fly') { dk.t += dt; dk.vy += (2.4 - dk.vy) * dt; const p = dk.mesh.position; p.x += dk.vx * dt; p.y += dk.vy * dt; p.z += dk.vz * dt; dk.mesh.rotation.y = Math.atan2(-dk.vx, -dk.vz); dk.mesh.scale.set(1 + Math.sin(t * 30) * 0.4, 1, 1); if (dk.t > 7) { dk.state = 'gone'; dk.mesh.visible = false; } }
    }
    // disturbing them: the trolley on the ground near the pond (not flying over it)
    const tr = C.trolley; if (!active || this.ducksGone) return;
    const p = tr.pos(), u = (p.x - pond.x) / (pond.rx * 1.6), v = (p.z - pond.z) / (pond.rz * 1.6);
    if (u * u + v * v < 1 && (tr.nWheels > 0 || tr.submerged)) { if (this.disturbDucks()) C.game.ev('ducks', {}); }
  }
  // ---------------- the number 37 bus ----------------
  makeBusLine() {
    const R = C.RAPIER, b = makeBus(); C.scene.add(b.group);
    const body = C.phys.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0));
    const col = C.phys.createCollider(R.ColliderDesc.cuboid(1.25, 2.1, 5.4).setTranslation(0, 2.15, 0).setFriction(0.5).setCollisionGroups(ig(G.GROUND, ALL)), body);
    C.colInfo.set(col.handle, { kind: 'bus', name: 'THE NUMBER 37' });
    const route = C.world.busRoute;
    this.bus = { b, body, route, lx: route.min - 6, wait: 0, stopped: false,
      rotation: { x: 0, y: -Math.SQRT1_2, z: 0, w: Math.SQRT1_2 } };
    this.placeBus(true);
  }
  stepBus(dt) {
    const B = this.bus;
    if (!B) return;
    if (B.wait > 0) { B.wait -= dt; return; }
    const prev = B.lx;
    B.lx += 8.5 * dt;
    if (prev < B.route.stop && B.lx >= B.route.stop && !B.stopped) { B.wait = 3.5; B.stopped = true; }
    if (B.lx > B.route.max + 6) { B.lx = B.route.min - 6; B.wait = 5; B.stopped = false; this.placeBus(true); }
    else this.placeBus(false);
  }
  placeBus(reset) {
    const B = this.bus, p = C.world.botToWorld(B.lx, B.route.lane, this.worldPoint);
    p.y = 0.03;
    if (reset) { B.body.setTranslation(p, true); B.body.setRotation(B.rotation, true); }
    B.body.setNextKinematicTranslation(p);
    B.body.setNextKinematicRotation(B.rotation);
    B.x = p.x; B.z = p.z;
  }
  // ---------------- cars, signs ----------------
  alarm(idx) { const c = C.world.cars[idx]; if (!c) return false; const first = c.alarm <= 0; c.alarm = 7; return first; }
  wobble(i, dir) { const w = C.world.wobblers[i]; if (!w) return; w.v += clamp(dir, -6, 6); }
  update(dt, t, active) {
    if (active) this.updatePeds(dt, t);
    this.updateDucks(dt, t, active);
    if (!active) return;
    for (const c of C.world.cars) { if (c.alarm > 0) { c.alarm -= dt; c.car.ind.material.opacity = Math.sin(t * 12) > 0 ? 0.85 : 0; if (c.alarm <= 0) c.car.ind.material.opacity = 0; c.car.ind.visible = c.car.ind.material.opacity > 0; } }
    this.refreshAlarm();
    for (const w of C.world.wobblers) { if (w.a === 0 && w.v === 0) continue; w.v += (-w.a * 60 - w.v * 3.2) * dt; w.a += w.v * dt; if (Math.abs(w.a) < 0.002 && Math.abs(w.v) < 0.01) { w.a = 0; w.v = 0; } w.obj.rotation.x = w.a; }
    for (const b of C.world.blink || []) b.visible = Math.sin(t * 5.2) > -0.2;
  }
  refreshAlarm() { C.audio.alarm(C.world.cars.some(c => c.alarm > 0)); }
  sync(dt) {
    const camera = C.camera, cp = camera.position;
    if (this.instances) {
      camera.updateMatrixWorld();
      this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    for (const p of this.list) {
      if (!p.fixed) {
        const moving = !p.body.isSleeping();
        if (moving || p.wasMoving) {
          p.mesh.position.copy(p.body.translation());
          p.mesh.quaternion.copy(p.body.rotation());
          p.matrixDirty = true;
        }
        p.wasMoving = moving;
      }
      const dx = p.mesh.position.x - cp.x, dz = p.mesh.position.z - cp.z;
      p.mesh.visible = dx * dx + dz * dz < p.far2;
      if (p.batch && p.mesh.visible) {
        this.sphere.center.copy(p.mesh.position); this.sphere.radius = p.batch.radius;
        p.mesh.visible = this.frustum.intersectsSphere(this.sphere);
      }
      if (p.lid && p.hit && p.lidA < 2.2) {
        p.lidA = Math.min(2.2, p.lidA + dt * 7.2);
        p.lid.rotation.x = -p.lidA;
        p.matrixDirty = true;
      }
    }
    if (this.instances) for (const batch of this.instances.values()) this.syncInstances(batch);
    for (const pd of this.peds) {
      const group = pd.P.group;
      if (pd.state === 'down') { group.position.copy(pd.body.translation()); group.quaternion.copy(pd.body.rotation()); }
      const dx = group.position.x - cp.x, dz = group.position.z - cp.z;
      group.visible = dx * dx + dz * dz < 170 ** 2;
    }
    for (const d of this.debris) {
      d.mesh.position.copy(d.body.translation()); d.mesh.quaternion.copy(d.body.rotation());
    }
    const B = this.bus;
    if (!B) return;
    B.b.group.position.copy(B.body.translation());
    B.b.group.quaternion.copy(B.rotation);
    B.b.group.visible = B.lx + B.b.L / 2 > B.route.min && B.lx - B.b.L / 2 < B.route.max;
  }
  syncInstances({ props, packed, meshes }) {
    let count = 0, upload = false;
    for (const p of props) {
      if (!p.mesh.visible) continue;
      if (packed[count] !== p || p.matrixDirty) {
        p.mesh.updateMatrixWorld(true);
        for (let i = 0; i < meshes.length; i++) meshes[i].setMatrixAt(count, p.parts[i].matrixWorld);
        packed[count] = p; p.matrixDirty = false; upload = true;
      }
      count++;
    }
    packed.length = count;
    for (const mesh of meshes) {
      mesh.count = count;
      if (upload) { mesh.instanceMatrix.updateRange.count = count * 16; mesh.instanceMatrix.needsUpdate = true; }
    }
  }
}
