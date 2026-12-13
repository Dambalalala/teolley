import { C } from './core.js?v=ui2';
import { TURN } from './util.js?v=ui2';
import { makeTrolley, VARIANTS } from './models.js?v=ui2';
const $ = id => document.getElementById(id);

const ORDER = ['dave', 'pensioner', 'gold'];

// The trolley at the start, turning on its stand in front of the veiled street. The picture is drawn by main.js (the
// stage): this keeps the models and which one is on the stand. Once there is more than one trolley to ride, the
// arrows either side of START (or a swipe across the trolley, or left and right) go between them.
export class Select {
  constructor() {
    this.open = false; this.idx = 0; this.models = new Map(); this.t = 0; this.pop = 1;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    $('selPrev').addEventListener('click', () => { C.audio.init(); this.step(-1); });
    $('selNext').addEventListener('click', () => { C.audio.init(); this.step(1); });
    let swipe = null;
    const stage = $('selStage');
    stage.addEventListener('pointerdown', e => { swipe = { id: e.pointerId, x: e.clientX }; });
    stage.addEventListener('pointerup', e => { if (swipe?.id === e.pointerId && Math.abs(e.clientX - swipe.x) > 40) this.step(e.clientX < swipe.x ? 1 : -1); swipe = null; });
    stage.addEventListener('pointercancel', () => { swipe = null; });
  }
  // the trolleys there are to ride (the rest are earned by scoring)
  get keys() { return ORDER.filter(key => C.game.canUseTrolley(key)); }
  get key() { return this.keys[this.idx] ?? 'dave'; }
  model(key) {
    let m = this.models.get(key);
    if (!m) {
      m = makeTrolley(key);
      if (key === 'pensioner') m.wheels[0].pivot.rotation.y = 0.6; // (the wonky one)
      m.root.traverse(o => o.layers.set(2)); m.root.visible = false;
      C.stage.group.add(m.root); this.models.set(key, m);
    }
    return m;
  }
  // (key: the one to put on the stand; otherwise the one ridden last)
  show(key = C.game.selectedTrolley) {
    this.open = true; this.t = 0;
    const keys = this.keys, i = keys.indexOf(key); this.idx = i < 0 ? 0 : i;
    if (C.trolley) C.trolley.vis.root.visible = false;
    for (const id of ['selPrev', 'selNext']) $(id).classList.toggle('hidden', keys.length < 2);
    this.swap();
  }
  close() {
    if (!this.open) return;
    this.open = false;
    for (const m of this.models.values()) m.root.visible = false;
    C.game.ensureTrolley(); C.trolley.vis.root.visible = true;
  }
  releaseLevel() { this.open = false; this.models.clear(); }
  // START: the trolley on the stand is the one to ride (and the one on the stand next time)
  choose() {
    if (!this.open) return;
    const G = C.game; G.progress.selected = this.key; G.persist();
    this.close();
  }
  step(d) {
    const n = this.keys.length; if (!this.open || n < 2) return;
    this.idx = (this.idx + d + n) % n;
    C.audio.sfx('click'); this.swap();
  }
  swap() { for (const m of this.models.values()) m.root.visible = false; this.model(this.key).root.visible = true; this.pop = 0; }
  // turning on its stand, and settling in for a moment when it first appears
  update(dt) {
    if (!this.open) return;
    const m = this.models.get(this.key); if (!m) return;
    this.t += this.motion.matches ? 0 : dt;
    this.pop = Math.min(1, this.pop + dt / 0.25);
    const e = 1 - (1 - this.pop) ** 3, s = (VARIANTS[this.key].scale || 1) * (0.85 + 0.15 * e);
    m.root.rotation.y = 0.6 + this.t * Math.PI * 2 / TURN; m.root.scale.setScalar(s); m.root.position.y = 0.5 * s + 0.01; // (its middle is half its height up)
  }
}
