import { C } from './core.js?v=weather1';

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
      if (G.state === 'loading') return;
      if (C.ui.backdrop()) { C.ui.key(e); return; } // (a menu is up: its keys are its own)
      if (e.target?.tagName === 'INPUT') return;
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
    // An iPhone takes two quick taps as "zoom in" wherever it is let, and, while it waits to see whether a tap is the
    // first of two, can drop the second. The pads are tapped fast all the time, so nothing a finger does on them is
    // left to the browser (the pads read it as pointers, above). If the page has been zoomed in all the same, it is put
    // straight back: everything on it stops pinching, so the player could not zoom back out themselves.
    for (const zid of ['zL', 'zR']) for (const event of ['touchstart', 'touchend']) document.getElementById(zid).addEventListener(event, e => e.preventDefault(), { passive: false });
    const vv = window.visualViewport, meta = document.querySelector('meta[name=viewport]');
    if (vv && meta) vv.addEventListener('resize', () => {
      if (vv.scale < 1.02 || meta.dataset.resetting) return;
      const was = meta.content; meta.dataset.resetting = '1'; meta.content = was + ',maximum-scale=1';
      setTimeout(() => { meta.content = was; delete meta.dataset.resetting; }, 400);
    });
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
