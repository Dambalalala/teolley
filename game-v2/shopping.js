import { C, G, ig, ALL } from './core.js?v=post1';
import { TAU } from './util.js?v=post1';
import { ITEMS, makeItemMesh } from './models.js?v=post1';
const T = C.T;

// Floating pickups along the route, and the shopping in the basket. The shopping rides in the basket as part of the
// trolley, rattling a little, and stays put however the trolley is thrown about. In a crash it is tipped out, and
// only then does it become loose things for the physics to throw around.
const SLOTS = [[-0.11, -0.2], [0.12, -0.15], [0, 0.08], [-0.12, 0.24], [0.11, 0.26]]; // where things sit on the basket floor (x, z)
const STANDS = [[0, -0.2], [-0.13, 0.04], [0.13, 0.06], [0, 0.29]];             // and where the ones that stand up stand
const CART_STANDS = [[0, 0.2], [-0.13, 0.33], [0.13, 0.08], [0.02, 0.4]];
const FILES = [[-0.07, -0.42], [0.07, -0.37], [-0.06, -0.32], [0.08, -0.27], [0, -0.22]]; // and the post, stood up one behind another at the front
export class Shopping {
  constructor() {
    this.pickups = []; this.items = []; // items: {k, mesh, state: 'basket' | 'loose', body, handle}
    this.mouth = {}; this.at = {}; this.lift = 0;
    const ringG = new T.TorusGeometry(0.42, 0.04, 6, 24); ringG.rotateX(Math.PI / 2);
    this.ringMat = new T.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.85 });
    for (const sp of C.world.pickups) {
      const g = new T.Group(); g.position.set(sp.x, sp.y, sp.z); C.scene.add(g);
      // shown bigger than life, so it can be seen coming: turning in the air over a ring, or (stand) on its feet on the ground, as big as it will be in the trolley
      const m = makeItemMesh(sp.k); m.scale.setScalar(sp.stand ? 1.8 : 2.3); g.add(m);
      const ring = sp.stand ? null : new T.Mesh(ringG, this.ringMat); if (ring) { ring.position.y = -0.45; g.add(ring); }
      this.pickups.push({ k: sp.k, g, m, ring, x: sp.x, y: sp.y, z: sp.z, reach: sp.reach ?? 0.95, reachY: sp.reachY ?? sp.reach ?? 0.95, stand: !!sp.stand, taken: false, ph: Math.random() * TAU });
    }
  }
  reset() {
    for (const p of this.pickups) { p.taken = false; p.g.visible = true; }
    for (const it of this.items) this.removeItem(it);
    this.items = []; this.lift = 0;
  }
  removeItem(it) {
    if (it.body) { C.phys.removeRigidBody(it.body); C.colInfo.delete(it.handle); it.body = null; }
    if (it.mesh.parent) it.mesh.parent.remove(it.mesh);
  }
  inBasket() { return this.items.filter(i => i.state === 'basket'); }
  basketCount() { let count = 0; for (const item of this.items) if (item.state === 'basket') count++; return count; }
  addToBasket(k) {
    const tr = C.trolley, n = this.basketCount(), slot = SLOTS[n % SLOTS.length], layer = Math.floor(n / SLOTS.length);
    const mesh = makeItemMesh(k), y0 = tr.cargoFloor - 0.5 + ITEMS[k].shape[2] + 0.012 + layer * 0.14;
    if (ITEMS[k].stand) { // stood at the front of the basket, looking where it is going, and big enough to be seen over the side (any more of them stand behind)
      const big = 1.8, S = tr.V.cart ? CART_STANDS : STANDS, at = S[this.items.filter(i => i.state === 'basket' && ITEMS[i.k].stand).length % S.length]; // (in a postman's trolley they ride in the back pouch: the front one is for the post)
      mesh.scale.setScalar(big); mesh.position.set(at[0], tr.cargoFloor - 0.5 + ITEMS[k].shape[2] * big + 0.012, at[1]); mesh.rotation.y = 0;
    }
    else if (ITEMS[k].file) { // post: upright on top of the rest of it, its face to whoever is pushing, each a little higher than the one behind
      const i = this.items.filter(q => q.state === 'basket' && ITEMS[q.k].file).length, at = FILES[i % FILES.length], big = 1.25;
      mesh.scale.setScalar(big); mesh.position.set(at[0], tr.cargoFloor - 0.5 + 0.085 * big + 0.01 + (FILES.length - 1 - i % FILES.length) * 0.02, at[1]); mesh.rotation.set(-0.12, 0, (i % 2 ? -1 : 1) * 0.06);
    }
    else { mesh.position.set(slot[0], y0, slot[1]); mesh.rotation.y = Math.random() * TAU; }
    tr.vis.root.add(mesh);
    const it = { k, mesh, state: 'basket', y0: mesh.position.y, ph: Math.random() * TAU, body: null, handle: null };
    this.items.push(it); return it;
  }
  // a crash: out it all comes
  // everything in the basket is thrown out, the way the trolley was going (vx, vz: its speed before whatever stopped it)
  spill(vx, vz) {
    const R = C.RAPIER, tr = C.trolley, v0 = tr.vel(), q = tr.body.rotation(), v = { x: vx ?? v0.x, y: v0.y, z: vz ?? v0.z };
    for (const it of this.items) {
      if (it.state !== 'basket') continue;
      const m = it.mesh, I = ITEMS[it.k], sh = I.shape, p = tr.local(m.position.x * tr.s, m.position.y * tr.s, m.position.z * tr.s, this.at);
      tr.vis.root.remove(m); C.scene.add(m); m.position.set(p.x, p.y, p.z); m.quaternion.set(q.x, q.y, q.z, q.w);
      const body = C.phys.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.05, p.z).setRotation(q)
        .setLinvel(v.x * (0.45 + Math.random() * 0.4) + (Math.random() - 0.5) * 3, Math.max(v.y, 0) + 2.5 + Math.random() * 3, v.z * (0.45 + Math.random() * 0.4) + (Math.random() - 0.5) * 3)
        .setAngvel({ x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 9, z: (Math.random() - 0.5) * 9 }).setAngularDamping(0.4).setLinearDamping(0.05));
      const c = C.phys.createCollider(R.ColliderDesc.cuboid(sh[1], sh[2], sh[3]).setMass(I.mass).setFriction(0.65).setRestitution(0.2).setCollisionGroups(ig(G.ITEM, ALL)), body);
      it.body = body; it.handle = c.handle; it.state = 'loose'; C.colInfo.set(c.handle, { kind: 'item', item: it });
    }
  }
  update(dt, active) {
    const tr = C.trolley; if (!tr) return;
    const s = tr.s, mouth = tr.local(0, tr.B.mouth * s, -0.05 * s, this.mouth);
    for (const p of this.pickups) {
      if (p.taken) continue;
      p.ph += dt;
      if (p.stand) { p.g.rotation.y = Math.atan2(p.x - mouth.x, p.z - mouth.z); p.m.rotation.z = Math.sin(p.ph * 5) * 0.07; } // (it watches you come, shifting from foot to foot)
      else { p.m.rotation.y += dt * 1.6; p.m.position.y = Math.sin(p.ph * 2.2) * 0.08; }
      if (!active) continue;
      // (how near counts: a ball round it, or a squashed one when it reaches further sideways than up and down)
      const dx = p.x - mouth.x, dy = p.y - mouth.y, dz = p.z - mouth.z, k = Math.max(1, s), r = p.reach * k, ry = p.reachY * k;
      if ((dx * dx + dz * dz) / (r * r) + dy * dy / (ry * ry) < 1) {
        p.taken = true; p.g.visible = false;
        this.addToBasket(p.k);
        C.game.ev('collect', { k: p.k, x: p.x, y: p.y, z: p.z });
      }
    }
    // what is in the basket rattles with the road and floats up off the floor a little while the trolley is in the air
    const sp = tr.speed(), rattle = tr.nWheels > 0 ? Math.min(0.016, sp * 0.0011) : 0;
    this.lift += ((tr.flying ? 0.07 : 0) - this.lift) * Math.min(1, dt * 7);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.state === 'basket') it.mesh.position.y = it.y0 + Math.abs(Math.sin(C.time * 23 + it.ph)) * rattle + this.lift * (0.6 + 0.4 * Math.sin(it.ph));
      else if (it.body && it.body.translation().y < -40) { this.removeItem(it); this.items.splice(i, 1); }
    }
  }
  sync() {
    const camera = C.camera.position;
    for (const p of this.pickups) {
      const dx = p.x - camera.x, dz = p.z - camera.z;
      p.g.visible = !p.taken && !this.hidden && dx * dx + dz * dz < 160 ** 2;
    }
    for (const it of this.items) if (it.body) { const p = it.body.translation(), q = it.body.rotation(); it.mesh.position.set(p.x, p.y, p.z); it.mesh.quaternion.set(q.x, q.y, q.z, q.w); }
  }
}
