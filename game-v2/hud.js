import { C } from './core.js?v=glass1';
import { clamp, fmt, TURN, TAU } from './util.js?v=glass1';

// All three fonts are drawn on an 8-pixel grid, so sizes stay at multiples of 8 and every glyph is placed on a whole
// device pixel; that keeps the letters as hard-edged as the rest of the game.
const FACE = { d: '"Press Start 2P",monospace', l: '"Silkscreen",monospace', b: '"Tiny5","Silkscreen",monospace' };
const MID = { d: 4.5, l: 2.5, b: 2.5 }; // font pixels from the middle of a capital down to the baseline
// chrome bands for the big numbers, one per pixel row of a capital (top to bottom)
const STEEL = ['#ffffff', '#dde3ea', '#b4bfcb', '#69737f', '#8995a3', '#c3ccd6', '#eef2f6'];
const GOLD = ['#fffbe0', '#ffe680', '#ffd21f', '#c47a0a', '#e8a313', '#ffd54d', '#fff1a6'];
const HOT = ['#fff0e0', '#ffc28a', '#ff8a3d', '#b43c0c', '#e0601a', '#ff9a4d', '#ffd0a8'];
const RING = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const INK = '#0d0f12', PAPER = '#f6f2e7';

export class HUD {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.w = 1; this.h = 1; this.dpr = 1; this.grads = new Map(); this.widths = new Map(); this.elapsed = 0; this.visible = false; this.live = false; this.spin = 0; this.badge = null; this.logo = null;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
  }
  resize(w, h) {
    this.dpr = clamp(Math.floor(window.devicePixelRatio || 1), 1, 2); this.w = w; this.h = h;
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.grads.clear(); this.elapsed = 1;
    const css = getComputedStyle(document.documentElement);
    this.insets = ['t', 'r', 'b', 'l'].map(key => parseFloat(css.getPropertyValue('--safe-' + key)) || 0);
  }
  measure(t) {
    const key = this.g.font + '|' + t;
    let width = this.widths.get(key);
    if (width === undefined) {
      if (this.widths.size >= 256) this.widths.clear();
      width = this.g.measureText(t).width; this.widths.set(key, width);
    }
    return width;
  }
  snap(v) { return Math.round(v * this.dpr) / this.dpr; }
  // y is the middle of the capitals; o.metal is a band palette for chrome lettering (Press Start only)
  text(t, x, y, face, size, col, align = 'left', o = {}) {
    const g = this.g, fp = size / 8; g.font = `${o.bold ? '700 ' : ''}${size}px ${FACE[face]}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const w = this.measure(t), x0 = this.snap(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x), yb = this.snap(y + MID[face] * fp);
    if (o.metal) {
      g.fillStyle = INK; g.fillText(t, x0 + fp, yb + 2 * fp); for (const [dx, dy] of RING) g.fillText(t, x0 + dx * fp, yb + dy * fp);
      g.fillStyle = this.bands(yb - 8 * fp, fp, o.metal); g.fillText(t, x0, yb);
    } else {
      if (o.shadow !== false) { g.fillStyle = 'rgba(12,12,16,.85)'; g.fillText(t, x0 + fp, yb + fp); }
      g.fillStyle = col; g.fillText(t, x0, yb);
    }
    return w;
  }
  bands(top, fp, pal) {
    const key = `${top}|${fp}|${pal[2]}`; let gr = this.grads.get(key); if (gr) return gr;
    gr = this.g.createLinearGradient(0, top, 0, top + 8 * fp);
    pal.forEach((c, i) => { gr.addColorStop(i / 8, c); gr.addColorStop((i + 1) / 8 - 1e-4, c); }); gr.addColorStop(7 / 8, pal[5]); gr.addColorStop(1, pal[5]);
    if (this.grads.size > 96) this.grads.clear(); this.grads.set(key, gr); return gr;
  }
  // the biggest of the given sizes that fits
  fit(t, maxW, sizes, face) { const g = this.g; for (const s of sizes) { g.font = `${s}px ${FACE[face]}`; if (this.measure(t) <= maxW) return s; } return sizes[sizes.length - 1]; }
  rect(x, y, w, h) { const s = v => this.snap(v); this.g.fillRect(s(x), s(y), s(x + w) - s(x), s(y + h) - s(y)); }
  draw(dt) {
    const g = this.g, G = C.game, W = this.w, H = this.h, st = G.state;
    // (gone the moment a run ends without the trolley going back: none of it counts, and a card says so)
    const visible = !G.paused && !C.gate && (st === 'push' || st === 'run' || (st === 'over' && G.run.end === 'returned'));
    const logo = visible ? null : C.ui.logoRect(), live = visible || !!logo; // (logo: on the menu, the game's name in gold)
    this.elapsed += dt; this.spin += dt;
    if (live === this.live && (!live || (dt > 0 && this.elapsed < 1 / 30))) return;
    this.live = live; this.visible = visible; this.elapsed %= 1 / 30;
    g.clearRect(0, 0, W, H);
    if (logo) return this.menuLogo(logo);
    if (!visible) return;
    const [top, right, bottom, left] = this.insets;
    const R = G.run, tr = C.trolley, small = W < 640, narrow = W < 520, pad = small ? 12 : 16;
    const xPad = pad + left, yPad = pad + top, width = W - left - right, mid = left + width / 2;
    // score
    this.text('SCORE', xPad, yPad + 6, 'l', 16, PAPER);
    const score = fmt(R.score + R.taskPts);
    const size = this.fit(score, width - 2 * pad, small ? [24, 16] : [32, 24], 'd');
    this.text(score, xPad, yPad + (small ? 26 : 34), 'd', size, null, 'left', { metal: GOLD });
    // On a narrow screen the clock reads as part of the score block.
    if (st !== 'push') {
      const ticks = Math.floor(R.time * 10), mm = Math.floor(ticks / 600), ss = (ticks % 600 / 10).toFixed(1).padStart(4, '0');
      if (narrow) this.text(`${mm}:${ss}`, xPad, yPad + 49, 'b', 16, PAPER);
      else this.text(`${mm}:${ss}`, mid, yPad + 14, 'd', 24, PAPER, 'center');
    }
    // combo
    const cb = G.combo, cy = yPad + (narrow ? 77 : 69);
    const comboSize = small || H < 440 ? 24 : 32;
    if (cb.list.length) {
      // The last few things done, newest last. A big move is drawn in gold and stays on the line until the combo is
      // banked or lost: when the line is too long for the screen, the oldest ordinary things are dropped first. For
      // its first moment it has the line to itself, a size bigger.
      const live = Object.values(cb.live), label = e => e.name + (e.pts >= 1 && e.name.length < 18 && live.includes(e) ? ' ' + Math.round(e.pts) : '');
      // (a thing done again and again, SPEEDING for one, is shown once: where it was last done)
      const shown = [], kept = cb.list.filter(e => e.big).pop();
      for (let i = cb.list.length - 1; i >= 0 && shown.length < 4; i--) { const e = cb.list[i]; if (!shown.some(x => x.name === e.name)) shown.unshift(e); }
      if (kept && !shown.includes(kept)) shown.unshift(kept);
      if (kept && C.time - kept.at < 1.6) this.text(kept.name, mid, cy, 'b', this.fit(kept.name, W * 0.92, [24, 16], 'b'), '#ffd21f', 'center');
      else {
        const SEP = ' + ', line = () => shown.map(label).join(SEP);
        g.font = '16px ' + FACE.b;
        while (shown.length > 1 && this.measure(line()) > width * 0.88) { const i = shown.findIndex((e, k) => !e.big && k < shown.length - 1); shown.splice(i < 0 ? 0 : i, 1); }
        const size = this.fit(line(), W * 0.92, small ? [16] : [24, 16], 'b'); g.font = `${size}px ${FACE.b}`;
        let x = mid - this.measure(line()) / 2;
        shown.forEach((e, k) => { if (k) x += this.text(SEP, x, cy, 'b', size, PAPER); x += this.text(label(e), x, cy, 'b', size, e.big ? '#ffd21f' : PAPER); });
      }
      this.text(`${fmt(cb.base)} × ${cb.mult}`, mid, cy + (small ? 30 : 38), 'd', comboSize, null, 'center', { metal: GOLD });
      const tw = Math.min(160, W * 0.3), by = cy + (small ? 52 : 64); g.fillStyle = 'rgba(22,22,26,.5)'; this.rect(mid - tw / 2, by, tw, 4); g.fillStyle = '#f26a1b'; this.rect(mid - tw / 2, by, tw * clamp(cb.timer / 3, 0, 1), 4);
    } else if (G.bankPop) { g.globalAlpha = clamp(2 - G.bankPop.t, 0, 1); this.text('+' + fmt(G.bankPop.v), mid, cy + 24 - Math.round(G.bankPop.t * 12), 'd', small ? 24 : 40, null, 'center', { metal: GOLD }); g.globalAlpha = 1; }
    // trick names (actual tricks only)
    if (G.pops.length && !C.touch) {
      const p = G.pops[G.pops.length - 1], a = p.t > 0.9 ? clamp((1.3 - p.t) / 0.4, 0, 1) : 1, big = p.t < 0.1 ? 8 : 0;
      g.globalAlpha = a; this.text(p.text, W / 2, H * 0.38, 'd', this.fit(p.text, W * 0.86, small ? [24 + big, 16] : [32 + big, 24, 16], 'd'), null, 'center', { metal: p.col ? HOT : STEEL }); g.globalAlpha = 1;
    }
    // the occasional message
    if (G.msgs.length) this.message(G.msgs[0], W, H, small);
    // speed
    const mph = Math.round((tr ? tr.speed() : 0) * 2.237);
    // (the number is gold while PUSH is adding to it, so the button can be seen to be doing something)
    if (!(tr && tr.parking)) { // (no speed to read while it is being put away)
      const shoved = tr && tr.pushing, metal = shoved ? GOLD : mph > 30 ? HOT : STEEL;
      if (C.touch) {
        // Keep speed by the score in portrait and between the thumb pads in landscape.
        const y = narrow ? yPad + 8 : H - bottom - 14, speedSize = narrow ? 16 : 24;
        const num = String(mph), nw = (g.font = `${speedSize}px ${FACE.d}`, this.measure(num)), x = mid - (nw + 6 + 28) / 2;
        this.text(num, x, y, 'd', speedSize, null, 'left', { metal }); this.text('MPH', x + nw + 6, y + 1, 'l', 16, PAPER, 'left');
      } else {
        const speedSize = small ? 32 : 40;
        this.text(String(mph), mid, H - bottom - pad - (small ? 36 : 48), 'd', speedSize, null, 'center', { metal });
        this.text('MPH', mid, H - bottom - pad - 8, 'l', 16, PAPER, 'center');
      }
    }
    this.nameBadge(C.ui.player?.name?.toUpperCase(), W, top, right);
    if (G.flash > 0 && !this.motion.matches) { g.fillStyle = `rgba(255,255,255,${G.flash * 0.5})`; g.fillRect(0, 0, W, H); }
  }
  // The player's name, under the sound and pause buttons, in the same gold as the score. It turns slowly about its
  // upright like a sign on a pole: two-sided, so it is never seen backwards, and drawn in thin vertical strips so the
  // near side is a little taller than the far side as it goes round.
  nameBadge(name, W, top, right) {
    if (!name) return;
    const g = this.g, maxW = Math.min(W * 0.5, 280);
    g.font = `16px ${FACE.d}`; const size = this.measure(name) <= maxW ? 16 : 8;
    const key = `${name}|${size}|${this.dpr}`;
    if (this.badge?.key !== key) this.badge = { key, ...this.metalImage(name, size, GOLD) };
    this.turning(this.badge, W - right - 8 - this.badge.w / 2, top + 8 + 44 + 12 + this.badge.h / 2);
  }
  // TROLLEY, in gold, as big as fits the place the menu leaves for it (in whole steps of 8, as all the lettering is)
  menuLogo(r) {
    const g = this.g; let size = Math.max(8, Math.floor(r.height / 1.5 / 8) * 8);
    g.font = `${size}px ${FACE.d}`; while (size > 8 && this.measure('TROLLEY') + 3 * size / 8 > r.width) { size -= 8; g.font = `${size}px ${FACE.d}`; }
    const key = `TROLLEY|${size}|${this.dpr}`;
    if (this.logo?.key !== key) this.logo = { key, ...this.metalImage('TROLLEY', size, GOLD) };
    this.turning(this.logo, r.left + r.width / 2, r.top + r.height / 2);
  }
  // Lettering turning about its upright, as a sign on a post does: a turn every TURN seconds, like a trolley on its
  // stand. It is drawn in strips, each where it is now and as tall as it looks from there.
  turning(badge, cx, cy) {
    const g = this.g, { img, w, h } = badge, d = this.dpr;
    const turn = this.motion.matches ? 0 : this.spin * TAU / TURN;
    const c = Math.cos(turn), s = Math.sin(turn), back = c < 0, D = Math.max(220, w * 2.5), N = Math.max(12, Math.min(48, Math.round(w / 3)));
    if (Math.abs(c) > 0.999) { g.drawImage(img, this.snap(cx - w / 2), this.snap(cy - h / 2), w, h); return; }
    for (let i = 0; i < N; i++) {
      // a strip of the name, where it is on the sign now (the far side reads from the other edge), and how it looks
      const u0 = -w / 2 + w * i / N, u1 = u0 + w / N, x0 = back ? -u0 : u0, x1 = back ? -u1 : u1;
      const p0 = D / (D + x0 * s), p1 = D / (D + x1 * s), sx0 = cx + x0 * c * p0, sx1 = cx + x1 * c * p1, hh = h * (p0 + p1) / 2;
      const left = Math.min(sx0, sx1), wide = Math.abs(sx1 - sx0);
      if (wide < 0.05) continue;
      g.drawImage(img, (u0 + w / 2) * d, 0, (w / N) * d, img.height, left, cy - hh / 2, wide + 0.35, hh);
    }
  }
  // gold (or steel) lettering drawn once into its own canvas, for drawing again cheaply each frame
  metalImage(t, size, pal) {
    const fp = size / 8, d = this.dpr, cv = document.createElement('canvas'), x = cv.getContext('2d'), font = `${size}px ${FACE.d}`;
    x.font = font; const tw = Math.ceil(x.measureText(t).width), w = tw + 3 * fp, h = 12 * fp;
    cv.width = Math.ceil(w * d); cv.height = Math.ceil(h * d);
    x.scale(d, d); x.font = font; x.textBaseline = 'alphabetic';
    const x0 = fp, yb = 9 * fp;
    x.fillStyle = INK; x.fillText(t, x0 + fp, yb + 2 * fp); for (const [dx, dy] of RING) x.fillText(t, x0 + dx * fp, yb + dy * fp);
    const gr = x.createLinearGradient(0, yb - 8 * fp, 0, yb);
    pal.forEach((c, i) => { gr.addColorStop(i / 8, c); gr.addColorStop((i + 1) / 8 - 1e-4, c); }); gr.addColorStop(7 / 8, pal[5]); gr.addColorStop(1, pal[5]);
    x.fillStyle = gr; x.fillText(t, x0, yb);
    return { img: cv, w, h };
  }
  message(m, W, H, small) {
    // one plain style: a dark label with light text
    const g = this.g, a = m.t < 0.2 ? m.t / 0.2 : m.t > m.dur - 0.4 ? clamp((m.dur - m.t) / 0.4, 0, 1) : 1, y = Math.round(H * (C.touch ? 0.56 : small ? 0.3 : 0.25));
    g.globalAlpha = a;
    const size = this.fit(m.text, W * 0.84, small ? [16] : [24, 16], 'b'); g.font = `${size}px ${FACE.b}`;
    const tw = this.measure(m.text), bw = Math.round(tw + 32), bh = size + 16, x = Math.round(W / 2 - bw / 2);
    g.fillStyle = 'rgba(22,22,26,.78)'; this.rect(x, y - bh / 2, bw, bh);
    this.text(m.text, W / 2, y, 'b', size, m.kind === 'cheer' ? '#ffd21f' : PAPER, 'center', { shadow: false });
    g.globalAlpha = 1;
  }
}
