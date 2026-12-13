import { C } from './core.js?v=veil3';
import { fmt, TURN } from './util.js?v=veil3';
import { makeTrolley, VARIANTS } from './models.js?v=veil3';
import { trolleyStats } from './trolley.js?v=veil3';
import { UNLOCKS } from './game.js?v=veil3';
const T = C.T, $ = id => document.getElementById(id);

const ORDER = ['dave', 'pensioner', 'gold'];

// The trolleys, one at a time, turning on a stand in front of the veiled street. The picture is drawn by main.js (the stage): this
// keeps the models, which one is showing, and the card that names it.
export class Select {
  constructor() {
    this.open = false; this.idx = 0; this.models = new Map(); this.t = 0; this.pop = 1;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    $('selPrev').addEventListener('click', () => { C.audio.init(); this.step(-1); });
    $('selNext').addEventListener('click', () => { C.audio.init(); this.step(1); });
    $('bSelDone').addEventListener('click', () => this.confirm());
    // (a swipe across the picture changes trolley too)
    let swipe = null;
    const stage = $('selStage');
    stage.addEventListener('pointerdown', e => { swipe = { id: e.pointerId, x: e.clientX }; });
    stage.addEventListener('pointerup', e => { if (swipe?.id === e.pointerId && Math.abs(e.clientX - swipe.x) > 40) this.step(e.clientX < swipe.x ? 1 : -1); swipe = null; });
    stage.addEventListener('pointercancel', () => { swipe = null; });
  }
  get key() { return ORDER[this.idx]; }
  locked(key = this.key) { return !C.game.canUseTrolley(key); }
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
  show() {
    this.open = true; this.t = 0;
    const i = ORDER.indexOf(C.game.selectedTrolley); this.idx = i < 0 ? 0 : i;
    if (C.trolley) C.trolley.vis.root.visible = false;
    this.swap(); this.panel();
  }
  close() {
    if (!this.open) return;
    this.open = false;
    for (const m of this.models.values()) m.root.visible = false;
    C.game.ensureTrolley(); C.trolley.vis.root.visible = true;
  }
  releaseLevel() { this.open = false; this.models.clear(); }
  confirm() {
    if (!this.open) return;
    C.audio.init();
    if (this.locked()) { C.audio.sfx('bonk', 0.6); return; }
    const G = C.game; G.progress.selected = this.key; G.persist();
    C.audio.sfx('click'); this.close(); G.startRun();
  }
  step(d) {
    if (!this.open) return;
    this.idx = (this.idx + d + ORDER.length) % ORDER.length;
    C.audio.sfx('click'); this.swap(); this.panel();
  }
  swap() { for (const [key, m] of this.models) m.root.visible = false; this.model(this.key).root.visible = true; this.pop = 0; }
  // turning on its stand, and settling in for a moment when it first appears
  update(dt) {
    if (!this.open) return;
    const m = this.models.get(this.key); if (!m) return;
    this.t += this.motion.matches ? 0 : dt;
    this.pop = Math.min(1, this.pop + dt / 0.25);
    const e = 1 - (1 - this.pop) ** 3, s = (VARIANTS[this.key].scale || 1) * (0.85 + 0.15 * e);
    m.root.rotation.y = 0.6 + this.t * Math.PI * 2 / TURN; m.root.scale.setScalar(s); m.root.position.y = 0.5 * s + 0.01; // (its middle is half its height up)
  }
  panel() {
    const key = this.key, V = VARIANTS[key], S = trolleyStats(key), locked = this.locked();
    $('selName').textContent = V.name;
    $('selBlurb').textContent = V.blurb;
    $('selStats').innerHTML = [['Speed', S.speed], ['Stability', S.stability], ['Handling', S.handling]].map(([n, v]) =>
      `<div class="sst"><span>${n}</span><span class="segs" role="img" aria-label="${n} ${v} out of 10">${'<i class="on"></i>'.repeat(v)}${'<i></i>'.repeat(10 - v)}</span></div>`).join('');
    $('selUnlock').classList.toggle('hidden', !locked);
    if (locked) {
      const threshold = UNLOCKS[key], best = C.game.bestScore, meter = $('selProgress');
      $('selLock').textContent = `Score ${fmt(threshold)} in one run to unlock`;
      $('selBest').textContent = best ? `Your best: ${fmt(best)}` : '';
      meter.max = threshold; meter.value = Math.min(best, threshold);
    }
    const go = $('bSelDone'); go.textContent = locked ? 'Locked' : 'Start'; go.classList.toggle('off', locked); go.setAttribute('aria-disabled', String(locked));
    $('selCount').textContent = `${this.idx + 1} of ${ORDER.length}`;
  }
}
