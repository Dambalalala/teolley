import { C } from './core.js?v=post1';
import { clamp, lerp, angDiff } from './util.js?v=post1';
import { ITEMS, VARIANTS } from './models.js?v=post1';
import { Trolley } from './trolley.js?v=post1';

import { grumbleton } from './levels/grumbleton.js?v=post1';
import { primsbury } from './levels/primsbury.js?v=post1';

const SAVE_KEY = 'trolley-save-v1';
export const LEVELS = [grumbleton, primsbury];
export const LIST_NAMES = { pineapple: 'Pineapple', sausage: 'Sausage roll', milk: 'Milk', tampons: 'Tampons', loo: 'Loo roll',
  postcard: 'Postcard', loveletter: 'Love letter', airmail: 'Air mail', bill: 'Final demand', sternletter: 'Stern letter' };
const SPIN_NAMES = ['', '180', '360', '540', '720', 'THE 900', '1080', '1260', '1440'];
// What a spin, a flip, or both in one jump are called.
//   Spins go by their degrees, as they do in every game of this sort (and two and a half turns is THE 900).
//   A backflip with a half turn in it is a FLAIR, which is BMX's name for it; with a whole turn more, a 540 FLAIR;
//   with two flips, a DOUBLE FLAIR. A front flip with a turn and a half is a MISTY FLIP.
//   Anything else says what it is, turns first: 360 BACKFLIP, 180 FRONTFLIP.
//   Out of fakie a half turn is a HALF CAB and a whole one a FULL CAB; anything else says FAKIE in front.
// (Forwards and backwards are as the trolley is going, so a flip from fakie is named the way it looks.)
function trickName(halfSpins, flips, back, fakie) {
  const many = ['', '', 'DOUBLE ', 'TRIPLE '][Math.min(flips, 3)], deg = halfSpins * 180;
  if (!flips) return fakie && halfSpins < 3 ? ['', 'HALF CAB', 'FULL CAB'][halfSpins] : (fakie ? 'FAKIE ' : '') + (SPIN_NAMES[halfSpins] || deg + '');
  let name;
  if (!halfSpins) name = many + (back ? 'BACKFLIP' : 'FRONTFLIP');
  else if (back && halfSpins % 2) name = (halfSpins > 1 ? deg + ' ' : '') + many + 'FLAIR';
  else if (!back && halfSpins === 3 && flips === 1) name = 'MISTY FLIP';
  else name = deg + ' ' + many + (back ? 'BACKFLIP' : 'FRONTFLIP');
  return (fakie ? 'FAKIE ' : '') + name;
}
const BIG_COMBO = 50000, BIG_SHOP = 200000, EXPRESS = 65, TWO_SECONDS = 4; // what four of the challenges ask for (a level can set its own: level.asks)
// the only messages the game prints, each at most once a run
const QUIPS = { lost: 'UNEXPECTED ITEM IN BAGGING AREA' };
const levelProgress = unlocked => ({ best: 0, goals: {}, runs: 0, unlocked });
// How each trolley is earned. Dave is yours from the start.
const goalsDone = (save, id) => Object.keys(save.levels[id]?.goals || {}).length;
export const UNLOCKS = {
  pensioner: { how: 'Finish ten runs', when: S => LEVELS.reduce((n, level) => n + S.levels[level.id].runs, 0) >= 10 },
  gold: { how: 'Do ten Grumbleton goals', when: S => goalsDone(S, 'grumbleton') >= 10 },
};

export class Game {
  constructor() {
    this.state = 'title'; this.paused = false; this.level = null;
    const levels = Object.fromEntries(LEVELS.map(level => [level.id, levelProgress(!level.requires)]));
    this.save = { unlocked: { dave: true, postie: true }, sel: 'dave', muted: false, levels };
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        const unlocked = this.save.unlocked;
        for (const key of Object.keys(VARIANTS)) if (saved.unlocked?.[key] === true) unlocked[key] = true;
        if (Object.hasOwn(unlocked, saved.sel)) this.save.sel = saved.sel;
        this.save.muted = saved.muted === true;
        for (const level of LEVELS) {
          const previous = saved.levels?.[level.id] ?? (level === grumbleton ? saved : {});
          const progress = levels[level.id];
          if (Number.isFinite(previous.best) && previous.best >= 0) progress.best = previous.best;
          if (Number.isSafeInteger(previous.runs) && previous.runs >= 0) progress.runs = previous.runs;
          if (Object.hasOwn(VARIANTS, previous.selected)) progress.selected = previous.selected;
          for (const task of level.goals) if (previous.goals?.[task.id] === true) progress.goals[task.id] = true;
        }
        this.updateLevelUnlocks(); this.refreshUnlocks();
      }
    } catch (e) { /* Storage may be unavailable in embedded browsers. */ }
    // ?all on the address opens every level and trolley for this visit only (for trying things out); nothing extra is saved
    this.open = new URLSearchParams(window.location.search).has('all');
    if (this.open) for (const level of LEVELS) levels[level.id].unlocked = true;
    this.msgs = []; this.pops = []; this.shake = 0; this.flash = 0;
    this.roadPosition = {}; this.lastPos = {}; this.scrapePoint = {};
    this.onContactForce = this.onContactForce.bind(this);
    this.onCollision = this.onCollision.bind(this);
    this.resetRun();
  }
  get progress() { return this.save.levels[this.level.id]; }
  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) {} }
  updateLevelUnlocks() {
    for (const level of LEVELS) if (level.requires) {
      const { level: other, goals } = level.requires;
      if (Object.keys(this.save.levels[other].goals).length >= goals) this.save.levels[level.id].unlocked = true;
    }
  }
  canUseTrolley(key) { return this.open || this.save.unlocked[key] === true; }
  // anything newly earned (returns the keys)
  refreshUnlocks() { const fresh = []; for (const [key, u] of Object.entries(UNLOCKS)) if (!this.save.unlocked[key] && u.when(this.save)) { this.save.unlocked[key] = true; fresh.push(key); } return fresh; }
  get selectedTrolley() {
    // (a level can have a trolley of its own waiting at the top, which is the one you get until you choose another)
    const selected = this.progress.selected ?? this.level.trolley ?? this.save.sel;
    return this.canUseTrolley(selected) ? selected : 'dave';
  }
  hasTrolleyChoice() { return true; }
  resetRun() {
    this.run = { got: {}, done: {}, doneOrder: [], goalCounts: {}, extras: [], cones: 0, score: 0, taskPts: 0, time: 0, dist: 0, maxSpeed: 0, maxMph: 0, items: {}, lost: 0, broken: 0, brokenBy: {}, peds: 0, nearMisses: 0, wheels: 0, bestCombo: 0, airMax: 0, tricks: 0, ducks: false, end: null, flags: {}, speedCam: false };
    this.combo = { list: [], base: 0, mult: 0, timer: 0, live: {} };
    this.collectTimes = []; this.chain = { n: 0, t: -9 }; this.lastHit = { t: -9, x: 0, z: 0 };
    this.near = new Map(); this.stillT = 0; this.tiltT = 0; this.wetT = 0; this.wetN = 0; this.overT = 0; this.trail = []; this.trailT = 0;
    this.air = null; this.twoT = 0; this.scrapeT = 0; this.hasLastPos = false; this.pushT = 0;
  }
  // ---------- messages ----------
  say(text, o = {}) { const m = { text, t: 0, dur: o.dur || 2.4, kind: o.kind || 'notice', big: o.big }; if (o.now) this.msgs.unshift(m); else this.msgs.push(m); if (this.msgs.length > 4) this.msgs.splice(1, 1); }
  quip(key, o) { const t = QUIPS[key] || key; if (this.run.flags['q_' + key] && !o?.again) return; this.run.flags['q_' + key] = true; this.say(t, o); }
  pop(text, o = {}) { this.pops.push({ text, t: 0, col: o.col || null, s: o.s || 1 }); if (this.pops.length > 2) this.pops.shift(); }
  // ---------- tasks ----------
  // (late: one that is judged as the run ends, or after it)
  task(id, late = false) {
    const R = this.run; if (R.done[id] || !(late || this.state === 'run' || this.state === 'push' || (id === 'return' && this.state === 'over'))) return;
    const task = this.level.goals.find(t => t.id === id);
    if (!task) return;
    R.done[id] = true;
    if (!this.progress.goals[id]) {
      this.progress.goals[id] = true;
      this.updateLevelUnlocks();
      this.persist();
    }
    R.taskPts += task.pts; R.doneOrder.push(id);
    C.audio.sfx('kaching');
    // (no message for a trick, which the combo line has already named, nor while the trolley is being put away, which says it better)
    if (this.state !== 'results' && !task.quiet && !(C.trolley && C.trolley.parking)) this.say(task.short, { kind: 'cheer', dur: id === 'return' ? 3 : 2 });
  }
  goalCount(id) {
    const goal = this.level.goals.find(task => task.id === id);
    if (!goal?.n || this.run.done[id]) return;
    const counts = this.run.goalCounts;
    counts[id] = (counts[id] || 0) + 1;
    if (counts[id] >= goal.n) this.task(id);
  }
  listTick(k) {
    const R = this.run, list = this.level.shopping;
    if (!list.includes(k) || R.got[k]) return;
    R.got[k] = true;
    if (list.every(x => R.got[x])) this.task('list'); else C.audio.sfx('tick');
  }
  // ---------- combo ----------
  addCombo(name, pts, o = {}) {
    if (this.state !== 'run' && this.state !== 'push') return;
    const C2 = this.combo; let reps = 0; for (const e of C2.list) if (e.name === name) reps++;
    pts = Math.round(pts * Math.pow(0.6, reps));
    C2.list.push({ name, pts, big: !!o.big, at: C.time }); C2.base += pts; if (!o.flat) C2.mult += 1; C2.timer = o.hold || 3.0; // (flat: points, but nothing on the multiplier)
    if (o.trick) { this.pop(name, o); if (o.sound !== false) C.audio.sfx('trick'); }
  }
  countCombo(key, name, pts) { const C2 = this.combo; let e = C2.live[key]; if (!e) { e = C2.live[key] = { name, pts: 0 }; C2.list.push(e); C2.mult += 1; } e.name = name; e.pts += pts; C2.base += pts; C2.timer = Math.max(C2.timer, 3.0); }
  liveCombo(key, name, rate, dt) { const C2 = this.combo; let e = C2.live[key]; if (!e) { e = C2.live[key] = { name, pts: 0 }; C2.list.push(e); C2.mult += 1; } e.pts += rate * dt; C2.base += rate * dt; C2.timer = Math.max(C2.timer, 1.4); }
  endLive(key) { delete this.combo.live[key]; }
  bank(playSound = true) {
    const C2 = this.combo; if (!C2.list.length) return; const tot = Math.round(C2.base * C2.mult);
    this.run.score += tot; this.run.bestCombo = Math.max(this.run.bestCombo, tot); this.run.tricks += C2.list.length;
    if (tot >= (this.level.asks?.combo ?? BIG_COMBO)) this.task('combo', true);
    this.bankPop = { v: tot, mult: C2.mult, t: 0 };
    if (playSound) C.audio.sfx('kaching');
    this.combo = { list: [], base: 0, mult: 0, timer: 0, live: {} };
  }
  loseCombo() { const C2 = this.combo; if (C2.list.length) { this.lostPop = { v: Math.round(C2.base * C2.mult), t: 0 }; C.audio.sfx('sting'); } this.combo = { list: [], base: 0, mult: 0, timer: 0, live: {} }; }
  // ---------- events from the world ----------
  ev(type, d) {
    const R = this.run, active = this.state === 'run' || this.state === 'push';
    switch (type) {
      case 'collect': {
        const I = ITEMS[d.k]; R.items[d.k] = (R.items[d.k] || 0) + 1;
        C.audio.sfx(I.bargain ? 'beep2' : 'beep');
        this.addCombo(I.name, I.pts); if (active) this.listTick(d.k);
        if (I.goal) { this.task(I.goal); R.extras.push(d.k); } // (not on the list: the receipt says so)
        const t = C.time; this.collectTimes = this.collectTimes.filter(x => t - x < 4.5); this.collectTimes.push(t);
        if (this.collectTimes.length >= 3) this.countCombo('spree', (this.level.spree || 'SHOPPING') + ' ×' + this.collectTimes.length, 150);
        break;
      }
      case 'kerb': { C.audio.sfx('kerb', clamp(d.v / 8, 0.3, 1.2));
        // (a level can say that a particular bump in the ground is something with a name of its own)
        const q = C.trolley.pos(), bump = (C.world.namedBumps || []).find(b => Math.hypot(b.x - q.x, b.z - q.z) < b.r);
        if (d.v > 5.5 && active) this.addCombo(bump ? bump.name : 'KERB', bump ? bump.pts : 80); } this.shake = Math.max(this.shake, Math.min(0.5, d.v * 0.04)); break;
      case 'hop': C.audio.sfx('hop'); break;
      case 'flick': C.audio.sfx('kerb', 0.45); break;
      case 'push': C.audio.sfx('push'); break;
      case 'nearMiss': R.nearMisses++; this.addCombo('NEAR MISS', d.pts || 200); if (d.name === 'LAMP POST') this.goalCount('lamps'); break;
      case 'ducks': R.ducks = true; this.addCombo('DUCKS', 500); break;
    }
  }
  // Rapier contact events (called after each physics step)
  processEvents() {
    C.events.drainContactForceEvents(this.onContactForce);
    C.events.drainCollisionEvents(this.onCollision);
  }
  onContactForce(e) {
    const h1 = e.collider1(), h2 = e.collider2(), i1 = C.colInfo.get(h1), i2 = C.colInfo.get(h2);
    if (!i1 || !i2) return;
    let mine = null, other = null, mh = 0, oh = 0;
    if (i1.kind === 'trolley') { mine = i1; other = i2; mh = h1; oh = h2; } else if (i2.kind === 'trolley') { mine = i2; other = i1; mh = h2; oh = h1; }
    if (!mine) { if (i1.kind === 'item' || i2.kind === 'item') { const f = e.totalForceMagnitude(); if (f > 60 && Math.random() < 0.3) C.audio.sfx('item', clamp(f / 400, 0.2, 1)); } return; }
    this.trolleyImpact(mine, other, e.totalForceMagnitude(), mh, oh);
  }
  onCollision(h1, h2, started) {
    if (!started) return;
    const i1 = C.colInfo.get(h1), i2 = C.colInfo.get(h2); if (!i1 || !i2) return;
    const tv = C.trolley.vel(), ts = Math.hypot(tv.x, tv.y, tv.z);
    const pair = (a, b) => (i1.kind === a && i2.kind === b) ? [i1, i2] : (i2.kind === a && i1.kind === b) ? [i2, i1] : null;
    let pp;
    if ((pp = pair('trolley', 'prop'))) {
      const p = pp[1].prop;
      if (ts <= 1.2) return;
      if (C.props.knock(p, ts, tv)) this.broke(p, ts); else this.sfxFor(p.type, ts);
    }
    else if ((pp = pair('trolley', 'ped'))) { const pd = pp[1].ped, S = pd.spec; if (ts > 1.6 && C.props.hitPed(pd, tv)) { this.run.peds++; this.addCombo(S.name || 'LOLLIPOP LADY', S.pts || 700, { big: !!S.big }); this.task(S.goal || 'lollipop'); } }
    else if ((pp = pair('prop', 'prop'))) { const a = pp[0].prop, b = pp[1].prop; const moving = p => !p.body.isFixed() && !p.body.isSleeping() && (C.time - p.hitT < 3); const src = moving(a) ? a : moving(b) ? b : null, dst = src === a ? b : a; if (src && dst && !dst.hit) { const v = src.body.linvel(), rs = Math.hypot(v.x, v.y, v.z); if (rs > 1.5 && C.props.knock(dst, rs, v)) { this.broke(dst, rs, true); } } }
  }
  grazeCones(from, to, velocity, speed, scale) {
    const props = C.props;
    if (speed < 0.35 || to.z < props.coneMinZ || to.z > props.coneMaxZ) return;
    // Sweep from the last update so a fast pass and a small gap both count as a hit.
    const dx = to.x - from.x, dz = to.z - from.z, length2 = dx * dx + dz * dz;
    const reach2 = (0.67 + 0.37 * scale) ** 2;
    for (const cone of props.cones) {
      if (cone.hit) continue;
      const centre = cone.body.isSleeping() ? cone.mesh.position : cone.body.translation();
      const u = length2 > 0 && length2 < 4
        ? clamp(((centre.x - from.x) * dx + (centre.z - from.z) * dz) / length2, 0, 1) : 1;
      const x = centre.x - lerp(from.x, to.x, u), z = centre.z - lerp(from.z, to.z, u);
      if (x * x + z * z > reach2 || Math.abs(centre.y - lerp(from.y, to.y, u)) > 0.78 * scale) continue;
      if (props.knock(cone, speed, velocity)) this.broke(cone, speed);
    }
  }
  sfxFor(type, sp) { const k = clamp(sp / 8, 0.3, 1.2); if (type === 'bin') C.audio.sfx('bonk', k); else if (type === 'cone') C.audio.sfx('thwop', k); else C.audio.sfx('thud', k * 0.7); }
  broke(p, sp, chain) {
    const R = this.run; R.broken++; R.brokenBy[p.S.name] = (R.brokenBy[p.S.name] || 0) + 1;
    this.sfxFor(p.type, sp);
    const t = C.time; if (t - this.chain.t < 1.5) this.chain.n++; else this.chain.n = 1; this.chain.t = t;
    if (this.state === 'run' || this.state === 'push') {
      this.addCombo(p.S.name, p.S.pts);
      if (p.type === 'cone') { R.cones++; this.goalCount('cones'); }
      if (this.chain.n >= 3) this.countCombo('chain', 'CHAIN REACTION ×' + this.chain.n, 60);
    }
  }
  trolleyImpact(mine, other, F, mh, oh) {
    if (other.kind === 'item') return;
    const tr = C.trolley, m = tr.mass / 28, t = C.time, v = tr.vel(), sp = Math.hypot(v.x, v.y, v.z);
    const F0 = 5200 * m;
    const kind = other.kind;
    if (F > F0 * 0.6) {
      const k = clamp(F / (30000 * m), 0.25, 1.3);
      if (!this.lastClang || t - this.lastClang > 0.09) { this.lastClang = t; C.audio.sfx(kind === 'ground' ? 'clatter' : 'clang', k); }
      if (kind !== 'ground' && sp > 3) {
        let point;
        C.phys.contactPair(tr.colliders.get(mh), C.phys.getCollider(oh), man => {
          if (!point && man.numSolverContacts() > 0) point = man.solverContactPoint(0);
        });
        const p = point || tr.pos();
        C.fx.emit('spark', p.x, p.y, p.z, 0, 1.5, 0, Math.round(6 + k * 10), 2.5);
      }
      this.shake = Math.max(this.shake, Math.min(0.8, F / (60000 * m)));
      this.lastHit.t = t;
    }
    const active = this.state === 'run' || this.state === 'push';
    if (!active) return;
    // run hard into something solid and that is the end of it (tr.knock: how much speed it has just had taken off it)
    if (kind !== 'prop' && kind !== 'ped' && kind !== 'debris' && tr.knock > 6.5 && !tr.wreck && !tr.submerged) tr.crash('hit');
    if (kind === 'car' && F > F0 * 0.5) { if (C.props.alarm(other.car)) this.addCombo('CAR ALARM', 250); }
    if ((kind === 'sign' || kind === 'pole') && F > F0 * 0.4) { if (other.wob != null) C.props.wobble(other.wob, sp * 0.5); if (!this.run.flags['pole' + oh]) { this.run.flags['pole' + oh] = true; this.addCombo(other.name || 'STREET FURNITURE', 100); } }
    if (kind === 'bus' && F > F0) { if (!this.run.flags.bus) { this.run.flags.bus = true; this.addCombo('HIT BY A BUS', 750); } }
  }
  // ---------- per-frame run logic ----------
  update(dt, t) {
    const tr = C.trolley; if (!tr) return;
    const msg = this.msgs[0]; if (msg) { msg.t += dt; if (msg.t > msg.dur) this.msgs.shift(); }
    for (let i = this.pops.length - 1; i >= 0; i--) { this.pops[i].t += dt; if (this.pops[i].t > 1.3) this.pops.splice(i, 1); }
    if (this.bankPop) { this.bankPop.t += dt; if (this.bankPop.t > 2) this.bankPop = null; }
    if (this.lostPop) { this.lostPop.t += dt; if (this.lostPop.t > 1.8) this.lostPop = null; }
    this.shake = Math.max(0, this.shake - dt * 1.8); this.flash = Math.max(0, this.flash - dt * 3);
    if (this.state !== 'push' && this.state !== 'run' && this.state !== 'over') return;
    const R = this.run, p = tr.pos(), v = tr.vel(), sp = Math.hypot(v.x, v.y, v.z), mph = sp * 2.237, W = C.world;
    if (this.state === 'over') {
      // a returned trolley is being put away: when it meets the row it is heard, the pound drops out, and only then is it counted as returned
      const K = tr.parking;
      if (K && K.hit && !R.docked) { R.docked = true; C.audio.sfx('dock'); this.shake = Math.max(this.shake, 0.12); }
      if (R.docked && !R.done.return && (!K || K.t > K.T + 0.3)) this.returned();
      this.overT -= dt;
      if (this.overT <= 0) { if (R.end === 'returned') this.returned(); this.showResults(); }
      return;
    }
    if (this.state === 'push') { this.pushT -= dt; if (this.pushT <= 0 || (W.carParkCamera && p.z < 4)) this.beginRun(); }
    if (this.state === 'run') R.time += dt;
    this.grazeCones(this.hasLastPos ? this.lastPos : p, p, v, sp, tr.s);
    if (this.hasLastPos) { const d = Math.hypot(p.x - this.lastPos.x, p.z - this.lastPos.z); if (d < 5) R.dist += d; }
    this.lastPos.x = p.x; this.lastPos.y = p.y; this.lastPos.z = p.z; this.hasLastPos = true;
    R.maxSpeed = Math.max(R.maxSpeed, sp); R.maxMph = Math.max(R.maxMph, mph);
    // where are we on the hill?
    const L = W.locate(p.x, p.z, this.roadPosition), s = L.s;
    // speed
    // (it starts over 30 and lasts until it has dropped under 27, so that a trolley sitting at about 30 is not for ever
    // starting again; and only the first time in a combo does it add to the multiplier)
    if (mph > (this.combo.live.speed ? 27 : 30) && tr.nWheels > 0) { if (!this.combo.live.speed && this.combo.list.some(e => e.name === 'SPEEDING')) this.combo.mult -= 1; this.liveCombo('speed', 'SPEEDING', 55, dt); } else this.endLive('speed');
    if (W.speedCam && !R.speedCam && Math.abs(s - W.speedCam.s) < 2.5 && mph > 30 && Math.abs(L.d) < W.roadAt(s).w) { R.speedCam = true; this.flash = 1; C.audio.sfx('flash'); this.addCombo(`SPEED CAMERA ${Math.round(mph)} MPH`, 400); this.task('camera'); }
    // air and landing
    const air = tr.flying;
    if (air) {
      if (!this.air && tr.airT > 0.22) { this.air = { t: 0, x0: p.x, z0: p.z, maxH: 0, pitch: tr.flipA || 0, yaw: tr.spunYaw || 0, roll: 0, wet0: this.wetN, fakie: tr.fakie, gaps: 0 }; tr.air = this.air; // (it can have begun to turn already)
        // (and where it left the ground can have a name: the end of a ramp, say)
        if (W.zones) for (const Z of W.zones) if ((p.x - Z.x) ** 2 + (p.z - Z.z) ** 2 < Z.r * Z.r && !(p.y < Z.y)) this.air.zone = Z; }
      if (this.air) { this.air.t += dt; const h = p.y - W.groundY(p.x, p.z) - 0.5 * tr.s; if (h > this.air.maxH) this.air.maxH = h;
        // (right over the top of the bus, clear of its roof)
        const B = C.props.bus; if (B && B.x != null && p.y > 4.7 && Math.abs(p.x - B.x) < 5.4 && Math.abs(p.z - B.z) < 1.25) this.air.bus = true;
        // (or over some other gap that has a name)
        if (W.gaps) for (let i = 0; i < W.gaps.length; i++) if (W.gaps[i].over(p.x, p.y, p.z)) this.air.gaps |= 1 << i; }
    } else if (this.air) { if (!tr.wreck) this.land(this.air, tr, v); this.air = null; tr.air = null; }
    // two wheels, scraping
    // (like skids, the first two in a combo add to its multiplier; after that they add their points and keep it alive)
    const nw = tr.nWheels; if (tr.two && tr.two.k > 0.4 && !air && sp > 3) { this.twoT += dt; if (this.twoT > TWO_SECONDS) this.task('two'); if (this.twoT > 0.15) { if (!this.combo.live.two && this.combo.list.filter(e => e.name === 'TWO-WHEELER').length >= 2) this.combo.mult -= 1; this.liveCombo('two', 'TWO-WHEELER', 140, dt); } } else { this.twoT = 0; this.endLive('two'); }
    if (tr.touching && tr.hullGround && sp > 4 && nw < 4) { this.scrapeT += dt; if (this.scrapeT > 0.3) { this.liveCombo('scrape', 'SPARKY SCRAPE', 120, dt); const q = tr.local(0, -0.3 * tr.s, 0, this.scrapePoint); if (Math.random() < 0.6) C.fx.emit('spark', q.x, q.y, q.z, -v.x * 0.2, 1, -v.z * 0.2, 2, 1.5); } } else { this.scrapeT = 0; this.endLive('scrape'); }
    // powerslide (the trolley says when it is skidding sideways): worth more a second the longer it lasts; sparks off the wheels that don't swivel
    const sl = tr.slide;
    if (sl && sl.t > 0.3) {
      // (the first two skids in a combo add to its multiplier; after that they add their points and no more, a hop
      // sideways being too easy a way to start one)
      if (!this.combo.live.slide && this.combo.list.filter(e => e.name.startsWith('POWERSLIDE')).length >= 2) this.combo.mult -= 1;
      this.liveCombo('slide', 'POWERSLIDE', 60 + 90 * sl.t, dt); this.combo.live.slide.name = `POWERSLIDE ${Math.round(sl.dist)} M`;
      R.slideMax = Math.max(R.slideMax || 0, sl.dist); if (sl.dist >= 15) this.task('slide');
      for (const w of tr.wheels) if (!w.swivel && w.contact && Math.random() < 0.55) C.fx.emit('spark', w.px, w.py + 0.03, w.pz, -v.x * 0.15, 1.2, -v.z * 0.15, 2, 1.6);
      if (Math.random() < 0.25) C.fx.emit('dust', p.x, p.y - 0.4 * tr.s, p.z, 0, 0.4, 0, 1, 1);
    } else if (this.combo.live.slide) { const e = this.combo.live.slide; this.endLive('slide'); if (e.pts >= 100) { this.pop(e.name, { trick: true }); C.audio.sfx('trick'); } }
    // near misses with parked cars, posts, the bus
    this.nearMisses(p, sp, t);
    // combo timer
    if (this.combo.list.length && !this.air) { this.combo.timer -= dt; if (this.combo.timer <= 0) this.bank(); }
    if (this.combo.live.chain && t - this.chain.t > 1.5) this.endLive('chain');
    if (this.combo.live.spree && (!this.collectTimes.length || t - this.collectTimes[this.collectTimes.length - 1] > 4.5)) this.endLive('spree');
    // run endings
    { const bay = W.finishes?.find(f => p.y < (f.y ?? 0) + 3 && Math.abs(p.x - f.x) < f.hx && Math.abs(p.z - f.z) < f.hz); if (bay) return this.endRun('returned', bay); }
    if (tr.submerged) {
      if (this.wetT === 0) {
        C.fx.pondSplash(p.x, p.z, clamp(0.85 + sp * 0.045, 0.85, 1.5), W.pond || { x: p.x, z: p.z, rx: 1e6, rz: 1e6, water: tr.waterY });
        if (C.props.disturbDucks()) this.ev('ducks', {});
      }
      this.wetN++; this.wetT += dt;
      if (this.wetT > 1.4) return this.endRun('pond');
    } else this.wetT = 0;
    if (p.y < -25) return this.endRun('void');
    const up = tr.up;
    if (tr.wreck && !tr.submerged) return this.endRun('crash');
    // (and the long stop: on its side or upside down on the ground for a while, however it got there)
    const lying = up < 0.3 && (tr.touching || nw > 0), flat = up < -0.4 && tr.touching;
    if (!tr.submerged && (lying || up < 0.15)) { this.tiltT += dt * (flat ? 1.6 : 1); if (this.tiltT > (sp < 6 ? 1.3 : 2.2)) return this.endRun('crash'); } else this.tiltT = Math.max(0, this.tiltT - dt * 2);
    const inputting = C.input && (C.input.ctl.push || C.input.ctl.brake);
    if (this.state === 'run' && sp < 0.35 && s > 2) { this.stillT += inputting ? dt * 0.45 : dt; if (this.stillT > 5.5) return this.endRun('stopped'); } else this.stillT = 0;
    // wedged against something and getting nowhere for a while
    if (this.state === 'run') { this.trailT = (this.trailT || 0) + dt; if (this.trailT > 0.5) { this.trailT = 0; (this.trail = this.trail || []).push({ x: p.x, z: p.z }); if (this.trail.length > 18) this.trail.shift(); if (this.trail.length === 18 && Math.hypot(p.x - this.trail[0].x, p.z - this.trail[0].z) < 2.2) return this.endRun('stopped'); } }
  }
  land(a, tr, v) {
    const p = tr.pos(), L = tr.landing || {}; if (a.t < 0.35) return;
    const R = this.run; R.airMax = Math.max(R.airMax, a.t);
    // (a turn done in a hop is small beer next to one off a ramp: it can be done all day on the flat, so it pays
    // little, adds nothing to the multiplier and earns no landing bonus)
    const hop = a.t < 0.55;
    // Spins are counted by how it lands, as they look: riding away forwards or backwards, it is the nearest half
    // turn that leaves it facing that way (it squares itself up on landing, so one that stopped a little short of
    // 360 looks like a 360, and is one). Landing sideways, only the half turns it got all the way round.
    const turned = Math.abs(a.yaw) / Math.PI; let halfSpins;
    if (L.sideways) halfSpins = Math.floor(turned + 0.15);
    else { const odd = !!L.fakie !== !!a.fakie; halfSpins = Math.round(turned); if ((halfSpins % 2 === 1) !== odd) halfSpins += turned >= halfSpins || halfSpins === 0 ? 1 : -1; }
    const flips = Math.floor((Math.abs(a.pitch) + 0.9) / (Math.PI * 2)), rolls = Math.floor((Math.abs(a.roll) + 0.9) / (Math.PI * 2));
    if (a.t > 0.52) this.addCombo(a.t > 1.2 ? 'BIG AIR' : 'AIR', Math.round(120 * a.t + 60 * a.t * a.t + (a.maxH > 4 ? a.maxH * 40 : 0)), { trick: a.t > 1.2 });
    const dist = Math.hypot(p.x - a.x0, p.z - a.z0); if (dist > 9) this.addCombo(`${Math.round(dist)} M`, Math.round(dist * 14));
    // A spin and a flip in the same jump are one trick with one name (see trickName, at the top).
    let tricks = 0;
    if (halfSpins || flips) {
      const back = a.fakie ? a.pitch < 0 : a.pitch > 0, name = trickName(halfSpins, flips, back, a.fakie);
      // (a big move: two whole turns or more, a spin and a flip at once, or two flips. The combo line keeps it in gold.)
      const big = !hop && (halfSpins >= 4 || (flips > 0 && halfSpins > 0) || flips >= 2);
      const pts = 260 * Math.pow(halfSpins, 1.5) * (hop ? 0.4 : 1) + 900 * Math.pow(flips, 1.6);
      tricks = (halfSpins ? 1 : 0) + (flips ? 1 : 0);
      this.addCombo(name, Math.round(pts * (tricks > 1 ? 1.15 : 1) * (a.fakie ? 1.1 : 1)), { trick: true, flat: hop && !flips, big });
      if (tricks > 1) this.combo.mult += 1; // (two tricks' worth)
      if (flips) this.task('flip');
      if (halfSpins >= 2 && !hop) this.task('spin');
    }
    if (rolls >= 1) { tricks++; this.addCombo('BARREL ROLL', 1100 * rolls, { trick: true }); }
    // the bus: over the top of it, or down on its roof
    if (tr.onBus) this.addCombo('TOP DECK', 1500, { trick: true, big: true });
    else if (a.bus) this.addCombo('OVER THE BUS', 2500, { trick: true, big: true });
    // a gap with a name, cleared; the end of a ramp with a name, left behind
    if (a.gaps && !tr.submerged) C.world.gaps.forEach((gap, i) => { if (a.gaps & 1 << i && gap.landed(p.x, p.z)) { this.addCombo(gap.name, gap.pts, { trick: true, big: true }); if (gap.goal) this.task(gap.goal); } });
    if (a.zone && !tr.submerged) { this.addCombo(a.zone.name, a.zone.pts, { trick: true }); if (a.zone.goal) this.task(a.zone.goal); }
    if (!hop && !L.sideways && L.off < 0.45 && L.level > 0.9 && (tricks || a.t > 0.9)) this.addCombo('CLEAN LANDING', 150 + tricks * 150);
    C.audio.sfx('land', clamp(a.t / 1.5, 0.3, 1.2)); this.shake = Math.max(this.shake, Math.min(0.6, a.t * 0.25));
    const q = tr.pos(); C.fx.emit('dust', q.x, q.y - 0.4 * tr.s, q.z, 0, 0.3, 0, 8, 1.2);
  }
  nearMisses(p, sp, t) {
    const W = C.world, tr = C.trolley, r0 = 0.42 * tr.s;
    const check = (key, d, kind, pts) => {
      let n = this.near.get(key);
      if (d < 3.5) { if (!n) { n = { min: d, t }; this.near.set(key, n); } else n.min = Math.min(n.min, d); }
      else if (n) { this.near.delete(key); const recentHit = t - this.lastHit.t < 1.2; if (n.min < 0.7 && n.min > 0.02 && sp > 6 && !recentHit && t - n.t < 3) this.ev('nearMiss', { name: kind, pts }); }
    };
    if (sp > 5 || this.near.size) {
      for (let i = 0; i < W.nearTargets.length; i++) { const g = W.nearTargets[i], dx = p.x - g.x, dz = p.z - g.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) { if (this.near.has(i)) check(i, 99, g.kind, 200); continue; }
        let d; if (g.box) { const c = Math.cos(g.box.yaw), s2 = Math.sin(g.box.yaw), lx = dx * c - dz * s2, lz = dx * s2 + dz * c; const qx = Math.max(0, Math.abs(lx) - g.box.hx), qz = Math.max(0, Math.abs(lz) - g.box.hz); d = Math.hypot(qx, qz) - r0; } else d = Math.hypot(dx, dz) - g.r - r0;
        check(i, d, g.kind, g.kind === 'PARKED CAR' || g.kind === 'WHITE VAN' ? 200 : 150); }
      const B = C.props.bus; if (B && B.x != null) { const dx = p.x - B.x, dz = p.z - B.z; const d = Math.hypot(Math.max(0, Math.abs(dx) - 5.4), Math.max(0, Math.abs(dz) - 1.25)) - r0; check('bus', d, 'THE BUS', 600); }
    }
  }
  // ---------- flow ----------
  ensureTrolley() {
    const key = this.selectedTrolley;
    if (!C.trolley || C.trolley.key !== key) { if (C.trolley) C.trolley.dispose(); C.trolley = new Trolley(key); }
  }
  toMenu(screen) {
    C.select.close(false);
    this.state = screen; this.paused = false; this.slowmo = 0;
    if (C.world && screen === 'select') { this.ensureTrolley(); this.resetWorld(); }
    else C.input.release();
    this.resetRun();
    this.msgs = []; this.pops = [];
    C.audio.alarm(false);
    C.ui.show(screen);
  }
  resetWorld() {
    C.input.release(); C.props.reset(); C.shopping.reset(); C.fx.clear(); C.world.reset?.();
    this.shake = 0; this.flash = 0;
    C.trolley.reset(C.world.start); C.camera.userData.snap = true;
  }
  startRun() {
    if (!C.world) return;
    C.audio.init(); C.audio.newRun(this.run ? this.run.time : 99); // a song for the run
    C.select.close(false); this.ensureTrolley(); this.resetWorld(); this.resetRun();
    this.msgs = []; this.pops = []; this.bankPop = null; this.lostPop = null;
    this.state = 'push'; this.pushT = 2.4; this.paused = false; this.slowmo = 0;
    if (C.pace) { C.pace.frames = 0; C.pace.time = 0; C.pace.slow = 0; }
    C.ui.show('hud');
  }
  beginRun() {
    if (this.state !== 'push') return; this.state = 'run';
  }
  pushTap() { if (this.state === 'push' || this.state === 'run') C.input.pushQ = true; }
  // (bay: the trolley bay it was returned to, which puts it away before the receipt comes up)
  endRun(why, bay = null) {
    if (this.state !== 'run' && this.state !== 'push') return;
    const R = this.run; R.end = why; this.state = 'over'; this.overT = why === 'returned' ? 2.2 : 2.6;
    if (bay && bay.dock && C.trolley && !C.trolley.wreck) { C.trolley.park(bay.dock); this.overT = C.trolley.parking.T + 1.6; }
    R.basketPts = C.shopping.inBasket().reduce((pts, it) => pts + ITEMS[it.k].pts, 0);
    this.endLive('speed'); this.endLive('two'); this.endLive('scrape'); this.endLive('slide');
    this.msgs = [];
    if (why === 'crash' || why === 'void') { this.loseCombo(); C.audio.sfx('crash'); this.slowmo = 1.4; this.say(QUIPS.lost, { dur: 2.6, now: true }); }
    else { this.bank(why !== 'returned'); }
    if (why === 'returned' && !(C.trolley && C.trolley.parking)) this.returned(); // (one being put away is counted when it is in)
  }
  returned() { const R = this.run; if (R.done.return) return; this.task('return'); if (R.time <= (this.level.asks?.express ?? EXPRESS)) this.task('express', true); }
  showResults() {
    const R = this.run; this.state = 'results'; C.audio.alarm(false);
    const tally = () => R.score + (R.basketPts ?? 0) * 2 + (R.end === 'pond' ? 1500 : 0) + Math.round(R.dist * 2)
      + this.level.goals.reduce((sum, task) => sum + (R.done[task.id] ? task.pts : 0), 0) + Math.round(Math.max(0, R.maxMph - 30) * 40);
    let total = tally();
    if (total >= (this.level.asks?.shop ?? BIG_SHOP) && !R.done.bigshop) { this.task('bigshop', true); total = tally(); } // (the big shop is judged on the whole bill)
    const progress = this.progress, newBest = total > progress.best;
    if (newBest) progress.best = total;
    progress.runs++;
    const unlocked = this.refreshUnlocks().map(key => VARIANTS[key].name);
    this.persist();
    C.ui.receipt({ R, total, newBest, best: progress.best, unlocked, goals: this.level.goals, goalsDone: goalsDone(this.save, this.level.id) });
    C.ui.show('results');
  }
}
