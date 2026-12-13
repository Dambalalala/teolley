import { C } from './core.js?v=menus3';

const CONTROL_KEYS = ['push', 'brake', 'left', 'right'];

// Keyboard and touch. Held keys drive ctl; taps drive the push-off and hops.
export class Input {
  constructor() {
    this.k = { push: false, brake: false, left: false, right: false };
    this.t = { push: false, brake: false, left: false, right: false };
    this.ctl = { push: false, brake: false, left: false, right: false, hop: false, pushTap: false };
    this.hopQ = false; this.pushQ = false; this.keys = new Set(); this.fingers = new Map();
    const map = { KeyW: 'push', ArrowUp: 'push', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
    addEventListener('keydown', e => {
      const G = C.game; if (!G) return; C.audio && C.audio.init();
      const ui = G.state, typing = e.target?.tagName === 'INPUT';
      if (typing || ui === 'loading') return;
      // On the start card the driving keys start the run as well as the START button does.
      if (C.gate) {
        if (!e.repeat && (map[e.code] || ((e.code === 'Space' || e.code === 'Enter') && e.target?.tagName !== 'BUTTON'))) { e.preventDefault(); document.getElementById('playerForm').requestSubmit(); }
        return;
      }
      if (ui === 'select' || ui === 'results' || G.paused) {
        if (e.repeat && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); return; }
      }
      if (ui === 'select') {
        const onBtn = e.target && e.target.tagName === 'BUTTON';
        if (!e.repeat && (e.code === 'Enter' || e.code === 'Space') && !onBtn) { e.preventDefault(); C.select.confirm(); }
        else if (e.code === 'KeyA' || e.code === 'ArrowLeft') { e.preventDefault(); C.select.step(-1); }
        else if (e.code === 'KeyD' || e.code === 'ArrowRight') { e.preventDefault(); C.select.step(1); }
        else if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); C.select.confirm(); }
        return;
      }
      // the receipt, or the card for a run that ended any other way: R (or Enter) for another go, T for the trolleys
      if (ui === 'results' || (ui === 'over' && C.ui.cur === 'over')) {
        const onButton = e.target?.tagName === 'BUTTON';
        if (!e.repeat && (e.code === 'KeyR' || (!onButton && (e.code === 'Enter' || e.code === 'Space')))) {
          e.preventDefault(); G.startRun();
        } else if (!e.repeat && e.code === 'KeyT') { e.preventDefault(); C.ui.trolleys(); }
        return;
      }
      if (G.paused) {
        if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); C.ui.resume(); }
        else if (!e.repeat && e.code === 'KeyR') G.startRun();
        return;
      }
      if (G.state === 'over' && e.code !== 'KeyR' && e.code !== 'KeyM') return;
      if (map[e.code] && (!e.repeat || this.keys.has(e.code))) {
        e.preventDefault();
        if (!e.repeat && map[e.code] === 'push') this.pushQ = true;
        this.keys.add(e.code); this.k[map[e.code]] = true;
      }
      if (e.code === 'Space' && !e.target?.matches('#hudBtns button')) {
        e.preventDefault();
        if (!e.repeat) this.hopQ = true;
      }
      if (e.repeat) return;
      if (e.code === 'KeyR') G.startRun();
      else if (e.code === 'KeyP' || e.code === 'Escape') C.ui.pause();
      else if (e.code === 'KeyM') C.ui.toggleMute();
    });
    addEventListener('keyup', e => {
      if (!map[e.code]) return;
      this.keys.delete(e.code);
      this.k[map[e.code]] = [...this.keys].some(code => map[code] === map[e.code]);
    });
    const pauseOnExit = () => { this.release(); C.ui?.pause(); };
    addEventListener('blur', pauseOnExit);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnExit(); });
    // Thumb zones. Each bottom corner of the screen is one thumb's: the buttons drawn there are only where to aim, and a
    // finger anywhere in the corner counts as on whichever button it is nearest (the arrows go by left and right only).
    // So a thumb can slide from one to the next without lifting: left to right and back for a flick, PUSH down onto HOP.
    const PADS = { tL: 'left', tR: 'right', tG: 'push', tB: 'brake', tH: 'hop' };
    const press = id => {
      document.getElementById(id).classList.add('on');
      const k = PADS[id];
      if (k === 'hop') this.hopQ = true; else { this.t[k] = true; if (k === 'push') this.pushQ = true; }
    };
    const letGo = id => {
      for (const f of this.fingers.values()) if (f.pad === id) return; // (another finger is still on it)
      document.getElementById(id).classList.remove('on');
      const k = PADS[id]; if (k !== 'hop') this.t[k] = false;
    };
    const gap = (f, r, x, y) => Math.hypot(x - r.x, f.flat ? 0 : y - r.y);
    const nearest = (f, x, y) => {
      let best = f.rects[0];
      for (const r of f.rects) if (gap(f, r, x, y) < gap(f, best, x, y)) best = r;
      // (a little give, so a thumb resting on the line between two buttons does not flicker between them)
      const cur = f.pad && f.rects.find(r => r.id === f.pad);
      return cur && gap(f, cur, x, y) - gap(f, best, x, y) < 10 ? cur.id : best.id;
    };
    const zone = (zid, ids) => {
      const z = document.getElementById(zid);
      z.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault(); C.audio.init();
        z.setPointerCapture(e.pointerId);
        const rects = ids.map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        const f = { z, pad: null, rects, flat: zid === 'zL' };
        f.pad = nearest(f, e.clientX, e.clientY); this.fingers.set(e.pointerId, f); press(f.pad);
      });
      z.addEventListener('pointermove', e => {
        const f = this.fingers.get(e.pointerId); if (!f) return;
        const id = nearest(f, e.clientX, e.clientY); if (id === f.pad) return;
        const old = f.pad; f.pad = id; letGo(old); press(id);
      });
      const end = e => { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); letGo(f.pad); };
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(event, end);
      z.addEventListener('contextmenu', e => e.preventDefault());
    };
    zone('zL', ['tL', 'tR']); zone('zR', ['tG', 'tB', 'tH']);
    addEventListener('touchstart', () => { if (!C.touch) { C.touch = true; document.body.classList.add('touch'); C.ui && C.ui.refreshTouch(); } }, { passive: true });
  }
  release() {
    for (const [id, f] of this.fingers) if (f.z.hasPointerCapture(id)) f.z.releasePointerCapture(id);
    this.fingers.clear(); this.keys.clear();
    document.querySelectorAll('.pad.on').forEach(el => el.classList.remove('on'));
    for (const key of Object.keys(this.k)) { this.k[key] = false; this.t[key] = false; }
    this.hopQ = false; this.pushQ = false;
  }
  // sample the controls for this physics substep
  sample() {
    const on = C.game && (C.game.state === 'run' || C.game.state === 'push') && !C.game.paused && !C.gate;
    for (const k of CONTROL_KEYS) this.ctl[k] = on && (this.k[k] || this.t[k]);
    this.ctl.hop = on && this.hopQ; this.hopQ = false;
    this.ctl.pushTap = on && this.pushQ; this.pushQ = false;
    return this.ctl;
  }
}
