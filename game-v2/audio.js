import { C } from './core.js?v=weather1';
import { clamp } from './util.js?v=weather1';

// Everything is synthesised: rattling wire, squeaky casters, a scanner beep, overdramatic crashes,
// and supermarket muzak that turns into chase music as the trolley speeds up.
export class Audio {
  constructor() { this.ok = false; this.muted = false; this.intensity = 0; this.int = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const A = this.ctx = new AC();
      this.master = A.createGain(); this.master.gain.value = this.muted ? 0 : 0.55;
      const comp = A.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(A.destination);
      this.sfxBus = A.createGain(); this.sfxBus.gain.value = 1; this.sfxBus.connect(this.master);
      this.birdBus = A.createGain(); this.birdBus.gain.value = BIRDS; this.birdBus.connect(this.sfxBus); this.birdT = 1.5;
      this.musBus = A.createGain(); this.musBus.gain.value = MUSIC;
      this.musLP = A.createBiquadFilter(); this.musLP.type = 'lowpass'; this.musLP.frequency.value = 20000; this.musBus.connect(this.musLP); this.musLP.connect(this.master);
      // a little room so things don't sound bone dry
      const dl = A.createDelay(0.5); dl.delayTime.value = 0.13; const fb = A.createGain(); fb.gain.value = 0.22; const wet = A.createGain(); wet.gain.value = 0.18; const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      this.sfxBus.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(this.master); this.verb = dl;
      const n = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
      const loop = (type, f, q) => { const s = A.createBufferSource(); s.buffer = n; s.loop = true; const fl = A.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = A.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.sfxBus); s.start(0, Math.random()); return { f: fl, g }; };
      this.wind = loop('lowpass', 400, 0.5); this.rumble = loop('bandpass', 260, 0.9); this.rattle = loop('highpass', 2600, 0.7);
      this.water = loop('lowpass', 600, 0.7); this.skid = loop('bandpass', 1500, 3);
      // squeak and alarm oscillators
      const sq = A.createOscillator(); sq.type = 'sine'; sq.frequency.value = 2100; const sqg = A.createGain(); sqg.gain.value = 0; const vib = A.createOscillator(); vib.frequency.value = 17; const vg = A.createGain(); vg.gain.value = 160; vib.connect(vg); vg.connect(sq.frequency); sq.connect(sqg); sqg.connect(this.sfxBus); sq.start(); vib.start(); this.squeak = { o: sq, g: sqg };
      const al = A.createOscillator(); al.type = 'square'; al.frequency.value = 1200; const alf = A.createBiquadFilter(); alf.type = 'lowpass'; alf.frequency.value = 2400; const alg = A.createGain(); alg.gain.value = 0; al.connect(alf); alf.connect(alg); alg.connect(this.sfxBus); al.start(); this.alarmO = { o: al, g: alg };
      this.ambience();
      this.ok = true; this.startMusic();
      // when the page is put away (another app, another tab) every sound stops where it is, and carries on when it's back
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { this.hush(); A.suspend().catch(() => {}); } else if (A.state === 'suspended') A.resume().catch(() => {});
      });
    } catch (e) { this.ok = false; }
  }
  // the trolley's own noises off at once (not faded: for when the page goes away)
  hush() { const t = this.ctx.currentTime; for (const l of [this.wind, this.rumble, this.rattle, this.water, this.skid, this.squeak, this.alarmO]) { l.g.gain.cancelScheduledValues(t); l.g.gain.setValueAtTime(0, t); } }
  setMuted(m) { this.muted = m; if (this.ok) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.03); }
  // ---------- one-shots ----------
  tone(f, dur, type = 'sine', vol = 0.1, f2 = 0, when = 0, bus) { vol = Math.max(vol, 0.0002); const A = this.ctx, t = A.currentTime + when, o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(bus || this.sfxBus); o.start(t); o.stop(t + dur + 0.05); }
  hiss(dur, vol, f, q = 0.8, type = 'bandpass', when = 0, f2 = 0) { const A = this.ctx, t = A.currentTime + when, s = A.createBufferSource(); s.buffer = this.noise; const fl = A.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q; const g = A.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(this.sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05); }
  clang(k = 1, when = 0) { const base = 380 + Math.random() * 160, parts = [1, 2.51, 4.07, 5.93, 8.2]; parts.forEach((p, i) => this.tone(base * p, (0.5 + Math.random() * 0.5) * (1.4 - i * 0.2), 'sine', 0.05 * k / (1 + i * 0.6), 0, when)); this.hiss(0.08, 0.12 * k, 3200, 0.7, 'bandpass', when); }
  sfx(name, k = 1) {
    if (!this.ok || this.muted) return; k = clamp(k, 0, 1.5);
    switch (name) {
      case 'beep': this.tone(2630, 0.09, 'square', 0.07); break;
      case 'beep2': this.tone(2630, 0.07, 'square', 0.06); this.tone(2630, 0.07, 'square', 0.06, 0, 0.11); break;
      case 'kaching': this.tone(1318, 0.5, 'triangle', 0.06); this.tone(2637, 0.4, 'sine', 0.04, 0, 0.02); for (let i = 0; i < 5; i++) this.tone(3500 + Math.random() * 2000, 0.05, 'sine', 0.025, 0, 0.12 + i * 0.045); this.hiss(0.05, 0.08, 4000, 1, 'highpass'); break;
      case 'clang': this.clang(k); break;
      case 'clatter': for (let i = 0; i < 4; i++) this.clang(0.35 * k, i * 0.045 + Math.random() * 0.02); break;
      case 'bonk': this.tone(190, 0.22, 'sine', 0.16 * k, 110); this.tone(420, 0.16, 'triangle', 0.09 * k, 230); this.hiss(0.1, 0.12 * k, 950, 1.3); break; // a wheelie bin: hollow plastic
      case 'thwop': this.tone(520, 0.12, 'triangle', 0.13 * k, 260); this.hiss(0.05, 0.08 * k, 1600, 1.5); break; // a cone
      case 'thud': this.tone(90, 0.25, 'sine', 0.2 * k, 50); this.hiss(0.15, 0.12 * k, 260, 0.7, 'lowpass'); this.hiss(0.08, 0.09 * k, 700, 1.1); break;
      case 'item': this.tone(480 + Math.random() * 300, 0.07, 'triangle', 0.05 * k, 300); break; // the shopping, knocking about in the basket
      case 'kerb': this.clang(0.7 * k); this.tone(120, 0.15, 'sine', 0.15 * k, 70); break;
      case 'hop': this.tone(260, 0.18, 'triangle', 0.06, 520); this.clang(0.25); break;
      case 'land': this.tone(110, 0.2, 'sine', 0.16 * k, 60); for (let i = 0; i < 3; i++) this.clang(0.3 * k, i * 0.05); break;
      case 'puddle': this.hiss(0.28, 0.24 * k, 1800, 0.6, 'bandpass', 0, 700); this.hiss(0.14, 0.12 * k, 4200, 0.9); break; // riding through a puddle
      case 'splash': {
        const vol = Math.max(0.1, k);
        this.hiss(0.35, 0.22 * vol, 2400, 0.75, 'lowpass', 0, 420);
        this.tone(155, 0.23, 'sine', 0.14 * vol, 67);
        this.tone(180, 0.12, 'sine', 0.035 * vol, 105, 0.16);
        break;
      }
      case 'quack': for (let i = 0; i < 3; i++) { this.tone(620, 0.12, 'sawtooth', 0.03, 380, i * 0.22); this.hiss(0.1, 0.03, 900, 3, 'bandpass', i * 0.22); } break;
      case 'spin': // cartoon launch: a boing, then a warbling slide whistle spinning off into the distance
        this.tone(180, 0.28, 'triangle', 0.12, 520);
        for (let i = 0; i < 12; i++) this.tone(520 + i * 70, 0.1, 'sine', 0.07, 980 + i * 90, 0.08 + i * 0.1);
        this.tone(700, 1.4, 'sine', 0.05, 2600, 0.2); break;
      case 'flash': this.hiss(0.04, 0.12, 6000, 0.8, 'highpass'); this.tone(5200, 0.4, 'sine', 0.02, 9000, 0.03); break;
      case 'tick': this.tone(1568, 0.12, 'sine', 0.045); break;
      case 'trick': this.tone(880, 0.08, 'triangle', 0.04); this.tone(1320, 0.12, 'triangle', 0.035, 0, 0.06); break;
      case 'click': this.tone(1400, 0.04, 'square', 0.03); break;
      case 'smash': this.hiss(0.5, 0.2, 5200, 0.7, 'highpass'); this.hiss(0.18, 0.14, 2400, 1, 'bandpass'); for (let i = 0; i < 9; i++) this.tone(2600 + Math.random() * 3800, 0.12 + Math.random() * 0.25, 'sine', 0.02, 0, 0.04 + i * 0.045 + Math.random() * 0.04); break; // a pane of glass, everywhere
      case 'doors': this.hiss(0.55, 0.09, 700, 1.4, 'bandpass', 0, 1100); break; // automatic doors parting
      case 'chime': this.tone(659, 0.55, 'sine', 0.05); this.tone(523, 0.8, 'sine', 0.05, 0, 0.34); break; // and the bing-bong as you go in
      case 'push': this.hiss(0.09, 0.1, 700, 1.2, 'bandpass'); break; // a shoe, scuffing off
      case 'coin': this.tone(3200, 0.06, 'triangle', 0.05); this.tone(4700, 0.12, 'sine', 0.035, 0, 0.035); this.tone(170, 0.09, 'triangle', 0.1, 90, 0.2); this.hiss(0.05, 0.07, 2600, 1.4, 'bandpass', 0.2); break; // a pound in the lock: the clink, then the clunk as it lets go
      case 'dock': // a trolley run onto the end of the row: the bump and the rattle, and then the pound dropping out
        this.tone(150, 0.1, 'triangle', 0.1, 70); this.hiss(0.07, 0.07, 2400, 1.2, 'bandpass'); this.sfx('clatter', 0.4);
        this.tone(1900, 0.05, 'square', 0.03, 0, 0.26); this.tone(2500, 0.3, 'sine', 0.035, 0, 0.32); break;
      case 'crash': {
        // absurdly dramatic: boom + orchestra hit + cymbal + metal
        const A = this.ctx; this.tone(70, 1.6, 'sine', 0.35, 28); this.hiss(2.2, 0.16, 7000, 0.5, 'highpass');
        for (const f of [130.8, 155.6, 196, 261.6, 311.1, 392]) { const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, A.currentTime); lp.frequency.exponentialRampToValueAtTime(400, A.currentTime + 1.4); const g = A.createGain(); g.gain.setValueAtTime(0.0001, A.currentTime); g.gain.exponentialRampToValueAtTime(0.05, A.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + 1.6); o.connect(lp); lp.connect(g); g.connect(this.sfxBus); o.start(); o.stop(A.currentTime + 1.7); }
        this.sfx('clatter', 1.2); break;
      }
    }
  }
  alarm(on) { if (!this.ok) return; const t = this.ctx.currentTime; this.alarmO.g.gain.setTargetAtTime(on && !this.muted ? 0.018 : 0, t, 0.05); if (on) this.alarmO.o.frequency.setValueAtTime(Math.sin(t * 12) > 0 ? 1150 : 1500, t); }
  // continuous sounds driven by the trolley
  update(dt, st) {
    if (!this.ok) return; const A = this.ctx, t = A.currentTime, sp = st.speed || 0;
    const on = st.active && !this.muted;
    this.wind.g.gain.setTargetAtTime(on ? Math.min(0.056, sp * sp * 0.000126 + (st.air ? 0.007 : 0)) : 0, t, 0.15); this.wind.f.frequency.setTargetAtTime(300 + sp * 35, t, 0.2);
    const ground = st.wheels > 0 ? 1 : 0;
    this.rumble.g.gain.setTargetAtTime(on ? ground * Math.min(0.08, sp * 0.0047) * (st.surface === 'pave' ? 1.4 : 1) : 0, t, 0.06); this.rumble.f.frequency.setTargetAtTime(180 + sp * 14, t, 0.1);
    const rat = on ? ground * Math.min(0.028, sp * 0.0012 + st.bump * 0.02 * Math.min(1, sp / 1.5)) * (0.6 + 0.8 * Math.random()) : 0; this.rattle.g.gain.setTargetAtTime(rat, t, 0.02); // (a trolley standing still doesn't rattle)
    // a powerslide: castors scraping sideways, and squealing about it
    const sk = on ? ground * (st.slide || 0) : 0; this.skid.g.gain.setTargetAtTime(sk * 0.09, t, 0.04); this.skid.f.frequency.setTargetAtTime(1100 + sp * 70, t, 0.08);
    const sq = on ? sk * 1.4 : 0; this.squeak.g.gain.setTargetAtTime(sq * 0.012, t, 0.05); this.squeak.o.frequency.setTargetAtTime(1900 + Math.sin(t * 3) * 300, t, 0.1);
    this.water.g.gain.setTargetAtTime(on && st.wet ? 0.09 : 0, t, 0.1);
    this.musLP.frequency.setTargetAtTime(st.paused ? 1000 : 20000, t, 0.08);
    this.intensity = st.active ? clamp((sp - 2.5) / 15, 0, 1) : 0.05; this.int += (this.intensity - this.int) * Math.min(1, dt * 1.2);
    if (st.birds && !this.muted) { if ((this.birdT -= dt) <= 0) { this.bird(); this.birdT = 2.5 + Math.random() * 6.5; } }
    // the weather: the rain's wash and drops (quieter behind a pause), the hiss of wet wheels; the night's breath of wind
    const k = this.muted ? 0 : st.paused ? 0.3 : 1, rain = this.wx === 'rain' ? k : 0, night = this.wx === 'night' ? k : 0;
    this.rainL.gain.setTargetAtTime(0.013 * rain, t, 0.6); this.rainR.gain.setTargetAtTime(0.013 * rain, t, 0.6);
    this.rainBody.gain.setTargetAtTime(0.012 * rain, t, 0.6); this.rainLow.gain.setTargetAtTime(0.03 * rain, t, 0.6);
    this.nightAir.gain.setTargetAtTime((0.016 + 0.01 * Math.sin(t * 0.41) * Math.sin(t * 0.17)) * night, t, 0.8);
    this.tyres.gain.setTargetAtTime(rain && on ? ground * Math.min(0.016, sp * 0.0012) : 0, t, 0.08);
    if (rain) { this.dripT -= dt; while (this.dripT < 0) { this.drip(Math.random() * dt); this.dripT += 0.035 + Math.random() * 0.07; } }
    this.musBus.gain.setTargetAtTime(MUSIC * (this.wx === 'rain' || this.wx === 'night' ? 0.82 : 1), t, 1.5); // (the music a little lower, so the rain or the night comes through)
  }
  // ---------- the weather ----------
  weather(name) { this.wx = name; }
  ambience() {
    const A = this.ctx, bus = this.ambBus = A.createGain(); bus.connect(this.master);
    const bed = (type, f, q, pan) => {
      const s = A.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = A.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = A.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); this.pan(g, pan); s.start(0, Math.random() * 1.9); return g;
    };
    this.rainL = bed('bandpass', 4600, 0.4, -0.75); this.rainR = bed('bandpass', 4100, 0.4, 0.75); // (two, one each side, for the width of it)
    this.rainBody = bed('lowpass', 750, 0.5, 0); this.rainLow = bed('lowpass', 220, 0.7, 0);
    this.nightAir = bed('lowpass', 520, 0.6, 0); this.tyres = bed('bandpass', 3000, 0.9, 0);
    this.dripT = 0;
  }
  pan(node, p) { const A = this.ctx; if (p && A.createStereoPanner) { const P = A.createStereoPanner(); P.pan.value = p; node.connect(P); P.connect(this.ambBus); } else node.connect(this.ambBus); }
  // a drop landing near by: mostly a tick, now and then a plink into a puddle
  drip(when) {
    const A = this.ctx, t = A.currentTime + 0.03 + when, r = Math.random;
    if (r() < 0.16) {
      const o = A.createOscillator(), g = A.createGain(), f = 1100 + r() * 2300; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.05);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.003 + r() * 0.004, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g); this.pan(g, r() * 1.6 - 0.8); o.start(t); o.stop(t + 0.08); return;
    }
    const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = this.noise;
    f.type = 'bandpass'; f.frequency.value = 2000 + r() * 6000; f.Q.value = 1 + r() * 2.5;
    g.gain.setValueAtTime(0.004 + r() * r() * 0.016, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.01 + r() * 0.025);
    s.connect(f); f.connect(g); this.pan(g, r() * 1.8 - 0.9); s.start(t, r() * 1.9); s.stop(t + 0.05);
  }
  // thunder a long way off: a low roll, swelling and rumbling away (delay: from the flash; k: how big)
  thunder(delay, k = 1) {
    if (!this.ok || this.muted) return;
    const A = this.ctx, t = A.currentTime + delay, dur = 5 + 3 * k, r = Math.random, att = 0.35 + r() * 0.5, peak = 0.06 + 0.05 * k;
    const s = A.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8; lp.frequency.setValueAtTime(380 + 200 * k, t); lp.frequency.exponentialRampToValueAtTime(110, t + dur * 0.7);
    const lp2 = A.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 650;
    const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att);
    for (let i = 1; i <= 5; i++) g.gain.linearRampToValueAtTime(peak * (1 - i / 6) * (0.45 + r() * 0.55), t + att + (dur - att) * (i - 0.3 + r() * 0.6) / 6.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(lp); lp.connect(lp2); lp2.connect(g); g.connect(this.ambBus); s.start(t, r() * 1.5); s.stop(t + dur + 0.1);
  }
  // A tawny owl, off in the trees to one side: a long hoo, a pause, a short hu, then hu-hu-hu-hoooo, quavering.
  owl() {
    if (!this.ok || this.muted) return;
    const A = this.ctx, r = Math.random, t0 = A.currentTime + 0.1, f = 760 + r() * 60;
    const out = A.createGain(), lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; out.connect(lp);
    if (A.createStereoPanner) { const p = A.createStereoPanner(); p.pan.value = (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.4); lp.connect(p); p.connect(this.birdBus); } else lp.connect(this.birdBus);
    const hoot = (t, dur, a, b, c, vol, trem) => {
      const g = A.createGain(); let end = g;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.09, dur * 0.4)); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      for (const [m, v] of [[1, 1], [2, 0.12]]) {
        const o = A.createOscillator(), og = A.createGain(); og.gain.value = v;
        o.frequency.setValueAtTime(f * a * m, t); o.frequency.linearRampToValueAtTime(f * b * m, t + dur * 0.35); o.frequency.linearRampToValueAtTime(f * c * m, t + dur);
        o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.05);
      }
      if (trem) { const tg = A.createGain(), lfo = A.createOscillator(), lg = A.createGain(); tg.gain.value = 0.6; lg.gain.value = 0.4; lfo.frequency.setValueAtTime(13, t); lfo.frequency.linearRampToValueAtTime(8, t + dur); lfo.connect(lg); lg.connect(tg.gain); g.connect(tg); end = tg; lfo.start(t); lfo.stop(t + dur + 0.05); }
      end.connect(out);
      const s = A.createBufferSource(), bf = A.createBiquadFilter(), bg = A.createGain(); s.buffer = this.noise; bf.type = 'bandpass'; bf.frequency.value = f; bf.Q.value = 6; // (the breath in it)
      bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.06); bg.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(bf); bf.connect(bg); bg.connect(out); s.start(t, r()); s.stop(t + dur + 0.05);
    };
    hoot(t0, 0.95, 0.98, 1.1, 1.0, 0.09);
    hoot(t0 + 3.1, 0.12, 1.02, 1.03, 1.0, 0.055);
    let t = t0 + 3.55; for (let i = 0; i < 3; i++) { hoot(t, 0.09, 1.03, 1.05, 1.02, 0.06); t += 0.15; }
    hoot(t + 0.02, 1.35, 1.06, 1.07, 0.98, 0.09, true);
  }
  // ---------- birds ----------
  // A little birdsong over the gardens: now and then one of the birds of a British street (a blackbird, a robin, a great
  // tit, sparrows, a wood pigeon), near or far, to the left or the right. (kind: which, for trying them out)
  bird(kind) {
    const A = this.ctx, t0 = A.currentTime + 0.05, r = Math.random, near = r();
    // (a far one is quieter and duller)
    const out = A.createGain(); out.gain.value = 0.35 + 0.65 * near;
    const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4500 + 6500 * near; out.connect(lp);
    if (A.createStereoPanner) { const pan = A.createStereoPanner(); pan.pan.value = (r() * 2 - 1) * 0.8; lp.connect(pan); pan.connect(this.birdBus); } else lp.connect(this.birdBus);
    // one note: a pure whistle sliding from f0 to f1, with a touch of its octave, a flutter if asked for, and a breath
    const note = (t, f0, f1, dur, vol, o = {}) => {
      const osc = A.createOscillator(), g = A.createGain(); osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      if (o.flutter) { const v = A.createOscillator(), vg = A.createGain(); v.frequency.value = o.flutter; vg.gain.value = f0 * 0.012; v.connect(vg); vg.connect(osc.frequency); v.start(t); v.stop(t + dur + 0.02); }
      const att = o.soft ? Math.min(0.05, dur * 0.3) : Math.min(0.006, dur * 0.2);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + dur + 0.02);
      if (o.octave) { const o2 = A.createOscillator(), g2 = A.createGain(); o2.frequency.setValueAtTime(f0 * 2, t); o2.frequency.exponentialRampToValueAtTime(f1 * 2, t + dur); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(vol * o.octave, t + att); g2.gain.exponentialRampToValueAtTime(0.0001, t + dur); o2.connect(g2); g2.connect(out); o2.start(t); o2.stop(t + dur + 0.02); }
    };
    kind ??= (x => x < 0.3 ? 'blackbird' : x < 0.55 ? 'robin' : x < 0.75 ? 'tit' : x < 0.9 ? 'sparrow' : 'pigeon')(r());
    let t = t0;
    if (kind === 'blackbird') { // slow fluting, sliding from note to note, and often a scratchy twitter to end on
      let f = 1700 + r() * 800;
      for (let i = 0, n = 5 + Math.floor(r() * 5); i < n; i++) { const d = 0.08 + r() * 0.16, f2 = clamp(f * (0.8 + r() * 0.45), 1300, 3400); note(t, f, f2, d, 0.05, { flutter: 18 + r() * 10, octave: 0.12 }); t += d + 0.03 + r() * 0.06; f = clamp(f2 * (0.9 + r() * 0.25), 1300, 3400); }
      if (r() < 0.6) for (let i = 0; i < 4 + Math.floor(r() * 3); i++) { const f = 5200 + r() * 1800; note(t, f, f * 0.8, 0.025, 0.02); t += 0.035; }
    } else if (kind === 'robin') { // thin and high, quick, all over the place
      for (let i = 0, n = 8 + Math.floor(r() * 8); i < n; i++) { const f = 3500 + r() * 4000, d = 0.03 + r() * 0.07; note(t, f, f * (0.85 + r() * 0.3), d, 0.035); t += d + 0.01 + r() * 0.04; }
    } else if (kind === 'tit') { // tea-cher, tea-cher, tea-cher
      const hi = 5600 + r() * 800, lo = hi * 0.72;
      for (let i = 0, n = 3 + Math.floor(r() * 3); i < n; i++) { note(t, hi * 1.02, hi * 0.97, 0.09, 0.04); note(t + 0.12, lo * 1.05, lo * 0.94, 0.1, 0.035); t += 0.28; }
    } else if (kind === 'sparrow') { // chirp, chirp
      for (let i = 0, n = 2 + Math.floor(r() * 4); i < n; i++) { note(t, 4200 + r() * 600, 3300 + r() * 400, 0.07, 0.06, { octave: 0.3 }); t += 0.18 + r() * 0.1; }
    } else { // the wood pigeon: coo-COO-coo, coo-coo (low and soft, so given its octave to carry)
      const f = 470 + r() * 60;
      for (const [at, d, k] of [[0, 0.25, 0.8], [0.34, 0.45, 1], [0.9, 0.3, 0.8], [1.45, 0.25, 0.7], [1.8, 0.3, 0.8]]) note(t + at, f * 1.04, f * 0.96, d, 0.045 * k, { soft: true, octave: 0.35 });
    }
  }
  // ---------- music ----------
  // One sequencer. A tune says how fast it goes, how loud each of its five layers is for a given intensity (how fast
  // the trolley is going) and what to play on each step, and it goes round and round until another is put on.
  // The menus have a song of their own (MENU_TUNE); every run has one of the others.
  play(name) {
    this.tuneName = name; this.tune = TUNES[name]; this.step = 0;
    if (!this.ok) return;
    const t = this.ctx.currentTime; this.next = t + 0.25; // (from its first bar, after a breath)
    for (const g of this.layers) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => g.disconnect(), 2000); }
    this.layers = this.band();
  }
  // five faders, one for each layer of a song, at its levels for how fast the trolley is going
  band() {
    const lv = this.tune.levels(this.int); return lv.map(v => { const g = this.ctx.createGain(); g.gain.value = v; g.connect(this.musBus); return g; });
  }
  menuMusic() { if (this.tuneName !== MENU_TUNE) this.play(MENU_TUNE); }
  startMusic() {
    const A = this.ctx; this.step = 0; this.next = A.currentTime + 0.1;
    this.tuneName = TUNES[this.tuneName] ? this.tuneName : MENU_TUNE; this.tune = TUNES[this.tuneName]; this.layers = this.band();
    this.timer = setInterval(() => this.schedule(), 40);
  }
  // One song a run, however short. They come out of a hat, so each gets a turn before any comes round again and the
  // same one never plays twice running. Only a run that never got going (the one set up behind the receipt, which
  // START carries on with) keeps its song. (last: how many seconds the run before lasted.)
  newRun(last) {
    if (this.picked && last < 1) { if (this.tuneName !== this.runName) this.play(this.runName); return; }
    if (!this.hat || !this.hat.length) {
      const h = this.hat = Object.keys(TUNES).filter(name => name !== MENU_TUNE); for (let i = h.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [h[i], h[j]] = [h[j], h[i]]; }
      // (not the one that has just been on: in the first run of a visit, the one the last visit ended on)
      let before = this.picked ? this.runName : null;
      if (!this.picked) try { before = localStorage.getItem(TUNE_KEY); } catch (e) {}
      const z = h.length - 1; if (z > 0 && h[z] === before) [h[0], h[z]] = [h[z], h[0]];
    }
    this.picked = true;
    this.runName = this.hat.pop(); this.play(this.runName);
    try { localStorage.setItem(TUNE_KEY, this.runName); } catch (e) {}
  }
  schedule() {
    if (!this.ok || this.muted || document.hidden || this.ctx.state !== 'running') return;
    const A = this.ctx, I = this.int, L = this.layers, t0 = A.currentTime, beat = tune => 60 / (typeof tune.bpm === 'function' ? tune.bpm(I) : tune.bpm) / tune.div;
    const tune = this.tune, spb = beat(tune);
    if (this.next < t0) { const missed = Math.ceil((t0 - this.next) / spb); this.step += missed; this.next += missed * spb; }
    while (this.next < A.currentTime + 0.2) { tune.play(this, this.step % tune.len, this.next, I, spb, L); this.step++; this.next += spb; }
    const lv = tune.levels(I); for (let k = 0; k < 5; k++) L[k].gain.setTargetAtTime(lv[k], t0, 0.4);
  }
  note(f, t, dur, kind, bus, vol) {
    const A = this.ctx, o = A.createOscillator(), g = A.createGain();
    if (kind === 'ep') { o.type = 'sine'; const m = A.createOscillator(), mg = A.createGain(); m.frequency.value = f * 2; mg.gain.value = f * 0.6; m.connect(mg); mg.connect(o.frequency); m.start(t); m.stop(t + dur + 0.1); }
    else if (kind === 'bass') o.type = 'triangle'; else if (kind === 'lead') o.type = 'square'; else o.type = 'sawtooth';
    o.frequency.value = f;
    let out = o;
    if (kind === 'lead' || kind === 'stab') { const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'lead' ? 2200 : 1800; o.connect(lp); out = lp; }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  // the band: tin whistle, fiddle, squeezebox, tuba, clarinet, plucked strings, glockenspiel
  voice(kind, f, t, dur, bus, vol, cut) {
    const A = this.ctx, g = A.createGain(), o = A.createOscillator(); let out = o, att = 0.012, rel = 0.05, hold = true;
    const lowpass = (hz, q = 0.7) => { const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = hz; lp.Q.value = q; return lp; };
    o.frequency.setValueAtTime(f, t);
    if (kind === 'whistle') {
      o.type = 'sine'; if (cut) { o.frequency.setValueAtTime(f * 1.122, t); o.frequency.setValueAtTime(f, t + 0.03); }
      if (dur > 0.24) this.vibrato(o, f * 0.011, 5.6, t + 0.1, t + dur);
      // a puff of breath at the front of each note
      const s = A.createBufferSource(), bp = A.createBiquadFilter(), ng = A.createGain(); s.buffer = this.noise; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2; ng.gain.setValueAtTime(vol * 1.1, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(bp); bp.connect(ng); ng.connect(bus); s.start(t, Math.random()); s.stop(t + 0.07);
    } else if (kind === 'fiddle') { o.type = 'sawtooth'; this.vibrato(o, f * 0.007, 6.2, t + 0.05, t + dur); out = lowpass(2600, 1.2); o.connect(out); att = 0.03; }
    else if (kind === 'box') { o.type = 'square'; o.frequency.setValueAtTime(f * 1.004, t); const o2 = A.createOscillator(); o2.type = 'square'; o2.frequency.setValueAtTime(f * 0.996, t); out = lowpass(1700); o.connect(out); o2.connect(out); o2.start(t); o2.stop(t + dur + 0.08); att = 0.016; rel = 0.06; }
    else if (kind === 'tuba') { o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.93, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045); out = lowpass(640, 1.1); o.connect(out); att = 0.02; rel = 0.08; }
    else if (kind === 'clarinet') { o.type = 'square'; if (dur > 0.3) this.vibrato(o, f * 0.006, 5.2, t + 0.15, t + dur); out = lowpass(Math.min(3200, f * 3.2), 0.9); o.connect(out); att = 0.03; rel = 0.07; }
    else if (kind === 'pluck') { o.type = 'triangle'; out = lowpass(Math.min(4200, f * 5)); o.connect(out); att = 0.004; hold = false; }
    else { o.type = 'sine'; const o2 = A.createOscillator(), g2 = A.createGain(); o2.frequency.setValueAtTime(f * 4, t); g2.gain.setValueAtTime(0.25, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.08); const mix = A.createGain(); o.connect(mix); o2.connect(g2); g2.connect(mix); o2.start(t); o2.stop(t + 0.1); out = mix; att = 0.003; hold = false; } // glock
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att);
    if (hold && dur - rel > att) g.gain.setValueAtTime(vol, t + dur - rel);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  vibrato(o, depth, rate, t0, t1) { const A = this.ctx, v = A.createOscillator(), vg = A.createGain(); v.frequency.value = rate; vg.gain.setValueAtTime(0, t0); vg.gain.linearRampToValueAtTime(depth, t0 + 0.12); v.connect(vg); vg.connect(o.frequency); v.start(t0); v.stop(t1 + 0.06); }
  // jaw harp: a buzzing drone with a mouth opening and closing over it. Boing.
  harp(f, t, dur, bus, vol) {
    const A = this.ctx, o = A.createOscillator(), bp = A.createBiquadFilter(), g = A.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
    bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.setValueAtTime(420, t); bp.frequency.exponentialRampToValueAtTime(2300, t + dur * 0.22); bp.frequency.exponentialRampToValueAtTime(520, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(bp); bp.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  // morris bells: a shake of little high partials
  bells(t, bus, k = 1) { const w = t - this.ctx.currentTime; for (let i = 0; i < 3; i++) this.tone(3100 + Math.random() * 3600, 0.1 + Math.random() * 0.12, 'sine', 0.012 * k, 0, Math.max(0, w + i * 0.012 + Math.random() * 0.01), bus); }
  drum(kind, t, bus, k = 1) {
    const A = this.ctx;
    if (kind === 'kick' || kind === 'tom') { const tom = kind === 'tom', o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(tom ? 128 : 140, t); o.frequency.exponentialRampToValueAtTime(tom ? 72 : 42, t + (tom ? 0.09 : 0.12)); g.gain.setValueAtTime((tom ? 0.3 : 0.35) * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (tom ? 0.17 : 0.22)); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.25); }
    else {
      const [type, hz, q, d, vol] = { hat: ['highpass', 7000, 1, 0.04, 0.05], snare: ['bandpass', 1800, 1, 0.16, 0.16], spoon: ['bandpass', 3400, 4, 0.022, 0.09], brush: ['bandpass', 5200, 0.8, 0.09, 0.04], clap: ['bandpass', 1350, 1.3, 0.1, 0.12], ohat: ['highpass', 6200, 1, 0.22, 0.04], shaker: ['highpass', 5000, 0.7, 0.045, 0.03] }[kind];
      const s = A.createBufferSource(); s.buffer = this.noise; const f = A.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; const g = A.createGain();
      g.gain.setValueAtTime(vol * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + d + 0.02);
    }
  }
}

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// ---- Grumbleton: supermarket bossa that turns into chase music (I-vi-ii-V in C) ----
const BOSSA = { chords: [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65]], bass: [36, 33, 38, 31] };
// ---- A jig for whistle, squeezebox, tuba, jaw harp, spoons and morris bells. 0 holds the note before. ----
const JIG = {
  chords: { D: { bass: [38, 45], notes: [62, 66, 69] }, G: { bass: [43, 38], notes: [59, 62, 67] }, A: { bass: [45, 40], notes: [61, 64, 69] } },
  A: { ch: 'DAGADGAD', tune: [[69, 74, 74, 78, 76, 74], [76, 73, 69, 69, 71, 73], [74, 71, 67, 67, 69, 71], [73, 76, 73, 69, 0, 0], [69, 74, 74, 78, 76, 74], [79, 78, 76, 74, 71, 67], [69, 73, 76, 79, 78, 76], [74, 0, 74, 74, 0, 0]] },
  B: { ch: 'DGDADGAD', tune: [[78, 81, 78, 74, 78, 81], [83, 79, 83, 81, 0, 78], [81, 78, 74, 78, 76, 74], [76, 73, 76, 69, 0, 0], [78, 81, 78, 74, 78, 81], [83, 79, 76, 74, 71, 67], [69, 73, 76, 81, 79, 76], [74, 0, 78, 74, 0, 0]] },
};
// ---- Light music for an afternoon's televised sport. Swung, so twelve steps to the bar. ----
const SWING = {
  chords: { F: [65, 69, 72], Dm: [62, 65, 69], Gm: [62, 67, 70], C: [64, 67, 70], Bb: [62, 65, 70] },
  bars: [['F', [53, 57, 60, 57]], ['Dm', [50, 53, 57, 53]], ['Gm', [55, 58, 62, 58]], ['C', [48, 52, 55, 58]], ['F', [53, 57, 60, 57]], ['Bb', [58, 62, 65, 62]], ['Gm', [55, 58, 48, 52]], ['F', [53, 60, 53, 0]]],
  tune: [[72, 0, 69, 72, 0, 77, 76, 0, 74, 72, 0, 0], [74, 0, 0, 69, 0, 74, 77, 0, 0, 76, 0, 74], [70, 0, 74, 79, 0, 0, 77, 0, 74, 70, 0, 0], [72, 0, 0, 76, 0, 79, 82, 0, 0, 81, 0, 79],
    [81, 0, 77, 72, 0, 69, 72, 0, 0, 77, 0, 0], [74, 0, 70, 74, 0, 77, 79, 0, 0, 77, 0, 74], [79, 0, 0, 70, 0, 0, 76, 0, 0, 72, 0, 74], [77, 0, 0, 0, 0, 0, 72, 0, 0, 65, 0, 0]],
};
// ---- Pop star: a lazy, bouncing bit of new wave (an octave bass that skips, chords chopped on the off-beat, as a
// bass player who has wandered into a synthesiser might do it) put through a German electronics laboratory: a drum
// machine, sixteenths on the hi-hat, a square-wave tune, arpeggios going round like clockwork, and a few beeps.
// Sixteen bars: C C Bb Bb F F G G, then Am Am F F C C G G with the toms rolling round at the end. No words.
const POP = {
  chord: { C: [60, 64, 67], Bb: [58, 62, 65], F: [57, 60, 65], G: [59, 62, 67], Am: [57, 60, 64] },
  root: { C: 36, Bb: 34, F: 41, G: 43, Am: 45 },
  bars: ['C', 'C', 'Bb', 'Bb', 'F', 'F', 'G', 'G', 'Am', 'Am', 'F', 'F', 'C', 'C', 'G', 'G'],
  bass: [[0, 0, 1.6], [2, 12, 0.9], [4, 0, 0.9], [6, 12, 0.9], [7, 0, 0.8], [8, 0, 1.6], [10, 12, 0.9], [12, 7, 0.9], [14, 12, 0.9], [15, 10, 0.8]], // [step, above the root, how long]
  tune: [ // [step, note, how long]
    [[0, 67, 2], [2, 64, 2], [4, 67, 2], [6, 72, 6]], [[12, 70, 2], [14, 72, 2]],
    [[0, 74, 3], [3, 72, 1], [4, 70, 4], [10, 65, 2], [12, 67, 4]], [[0, 65, 8], [12, 62, 2], [14, 65, 2]],
    [[0, 69, 2], [2, 67, 2], [4, 69, 2], [6, 72, 6]], [[12, 72, 2], [14, 74, 2]],
    [[0, 76, 3], [3, 74, 1], [4, 71, 4], [8, 74, 2], [10, 71, 2], [12, 67, 4]], [[0, 67, 6], [12, 79, 1], [13, 77, 1], [14, 76, 1], [15, 74, 1]],
    [[0, 69, 4], [4, 72, 4], [8, 76, 6]], [[0, 74, 2], [2, 72, 2], [4, 71, 2], [6, 69, 6]],
    [[0, 65, 4], [4, 69, 4], [8, 72, 6]], [[0, 74, 2], [2, 72, 2], [4, 69, 2], [6, 65, 6]],
    [[0, 67, 2], [2, 72, 2], [4, 76, 2], [6, 79, 6]], [[0, 77, 2], [2, 76, 2], [4, 74, 2], [6, 72, 6]],
    [[0, 71, 4], [4, 74, 4], [8, 79, 4], [12, 74, 4]], [[0, 79, 1], [1, 77, 1], [2, 76, 1], [3, 74, 1], [4, 72, 1], [5, 71, 1], [6, 69, 1], [7, 67, 1], [8, 67, 6]],
  ],
};
// a sequencer's bass: a saw and a square an octave down, through a filter that snaps shut on every note
function seqBass(a, f, t, dur, bus, vol) {
  const A = a.ctx, o = A.createOscillator(), o2 = A.createOscillator(), sub = A.createGain(), lp = A.createBiquadFilter(), g = A.createGain();
  o.type = 'sawtooth'; o.frequency.value = f; o2.type = 'square'; o2.frequency.value = f / 2; sub.gain.value = 0.45;
  lp.type = 'lowpass'; lp.Q.value = 2.8; lp.frequency.setValueAtTime(Math.min(3200, f * 7), t); lp.frequency.exponentialRampToValueAtTime(Math.max(160, f * 2.2), t + Math.min(dur, 0.14)); // (a pluck, not a zap)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp); o2.connect(sub); sub.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
// the tune: a square wave that slides up to each note from just under it, clean as a calculator
function popLead(a, f, t, dur, bus, vol) {
  const A = a.ctx, o = A.createOscillator(), lp = A.createBiquadFilter(), g = A.createGain();
  o.type = 'square'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
  lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 1.2;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.setValueAtTime(vol * 0.8, t + Math.max(0.02, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// an electric organ, the kind Philip Glass's ensemble played: no attack to speak of, held for as long as the key is down
// and gone the moment it's let go. A square wave and the octave over it, a little filtered.
function organ(a, f, t, dur, bus, vol, att = 0.006) {
  const A = a.ctx, o = A.createOscillator(), o2 = A.createOscillator(), up = A.createGain(), lp = A.createBiquadFilter(), g = A.createGain();
  o.type = 'square'; o.frequency.value = f; o2.type = 'square'; o2.frequency.value = f * 2; up.gain.value = 0.3;
  lp.type = 'lowpass'; lp.frequency.value = Math.min(5000, 1200 + f * 3); lp.Q.value = 0.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att);
  g.gain.setValueAtTime(vol, t + Math.max(2 * att, dur - 0.025)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp); o2.connect(up); up.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
// Minimalism: four chords round and round (A minor, F, D minor, E), two bars each, the organ going up and down each in
// eighths; and every time round, the shape it goes in changes (four and four; three, three and two; up to the octave;
// up to the top and back), which is how Philip Glass made a few notes go a long way. (MIDI note numbers)
const GLASS = {
  chords: [[57, 60, 64, 69, 72, 76], [57, 60, 64, 65, 69, 72], [57, 60, 62, 65, 69, 72], [56, 59, 64, 68, 71, 76]],
  bass: [45, 41, 38, 40],
  shapes: [[0, 1, 2, 1, 0, 1, 2, 1], [0, 1, 2, 0, 1, 2, 0, 1], [0, 1, 2, 3, 0, 1, 2, 3], [0, 1, 2, 3, 4, 3, 2, 1]],
  groups: [[0, 4], [0, 3, 6], [0, 4], [0, 5]], // (where each shape's groups start: played a touch harder)
  tune: [76, 72, 77, 76, 74, 77, 80, 83], // the fiddle's: one long note a bar
};
const TUNE_KEY = 'trolley-tune'; // (the song last put on, so the next visit doesn't open with it)
const MUSIC = 0.5; // the music's level, all told
const BIRDS = 0.25; // the birdsong's: under the music, heard best at the top of the hill, before the trolley gets going
const MENU_TUNE = 'swing'; // the menus' song: the light music, which is the gentlest and has the best tune
export const TUNES = {
  // the chords on their own, then the bass, the drums, the tune, and at full tilt the arpeggios and the beeps
  popstar: {
    bpm: I => 118 + 8 * I, div: 4, len: 256,
    levels: I => [2 - 1.4 * I, clamp(0.5 + I * 8, 0, 1) * 0.95, clamp((I - 0.08) * 4, 0, 1), clamp((I - 0.3) * 3, 0, 1) * 0.85, clamp((I - 0.6) * 3, 0, 1) * 0.75].map(v => v * 0.63), // (as loud as the others)
    play(a, st, t, I, spb, L) {
      const bar = st >> 4, s = st & 15, name = POP.bars[bar], ch = POP.chord[name], root = POP.root[name], last = bar === 15;
      // the chords, chopped short on every off-beat
      if (s % 4 === 2) for (const m of ch) a.note(mtof(m), t, spb * 0.55, 'stab', L[0], 0.032);
      // the bass, skipping between its octaves
      for (const [q, up, n] of POP.bass) if (q === s) seqBass(a, mtof(root + up), t, spb * n, L[1], 0.11);
      // the drum machine: kick on one and three (and a push before three when it gets going), a clap and snare on two
      // and four, sixteenths on the hat with the eighths leaning on, and electronic toms round the last bar
      const D = L[2];
      if (!(last && s >= 8)) {
        if (s === 0 || s === 8 || (s === 6 && I > 0.5) || (s === 11 && I > 0.75)) a.drum('kick', t, D, 1);
        if (s === 4 || s === 12) { a.drum('snare', t, D, 0.75); a.drum('clap', t, D, 0.8); }
        a.drum(s === 14 && I > 0.6 ? 'ohat' : 'hat', t, D, s % 2 ? 0.32 : s % 4 === 2 ? 0.9 : 0.6);
      } else if (s % 2 === 0) { const k = (s - 8) / 2; a.drum('tom', t, D, 0.9); a.tone(220 - k * 30, 0.14, 'sine', 0.09, 110 - k * 12, Math.max(0, t - a.ctx.currentTime), D); }
      // the tune
      for (const [q, m, n] of POP.tune[bar]) if (q === s) popLead(a, mtof(m), t, spb * n * 0.95, L[3], 0.05);
      // and at full speed: the arpeggios going round the chord an octave up, and a pair of beeps to end each phrase
      if (I > 0.55) {
        const arp = [0, 1, 2, 1][s & 3]; a.note(mtof(ch[arp] + 12), t, spb * 0.7, 'lead', L[4], 0.016);
        if ((bar & 1) && (s === 13 || s === 15)) a.tone(mtof(s === 13 ? 96 : 91), 0.05, 'square', 0.02, 0, Math.max(0, t - a.ctx.currentTime), L[4]);
      }
    },
  },
  muzak: {
    bpm: 116, div: 4, len: 64,
    levels: I => [0.9 - I * 0.35, clamp((I - 0.12) * 3, 0, 1) * 0.9, clamp((I - 0.3) * 3, 0, 1), clamp((I - 0.6) * 3, 0, 1) * 0.6, clamp((I - 0.82) * 5, 0, 1) * 0.6],
    play(a, st, t, I, spb, L) {
      const bar = Math.floor(st / 16), s = st % 16, ch = BOSSA.chords[bar];
      if (s === 0 || s === 6 || s === 10) for (const m of ch) a.note(mtof(m), t, spb * (s === 0 ? 5 : 3), 'ep', L[0], 0.05); // keys: bossa comping
      if (s % 4 === 0 || (I > 0.5 && s % 2 === 0)) { const m = BOSSA.bass[bar] + (s === 8 ? 7 : (s === 12 && I > 0.4 ? 12 : 0)); a.note(mtof(m), t, spb * 1.8, 'bass', L[1], 0.13); } // root and fifth
      if (s % 8 === 0 || (I > 0.7 && s === 10)) a.drum('kick', t, L[2]); if (s === 4 || s === 12) a.drum('snare', t, L[2]);
      if (s % 2 === 0 || I > 0.65) a.drum('hat', t, L[2], s % 4 === 2 ? 1 : 0.6);
      if (s % 2 === 0) { const m = ch[(s / 2) % 4] + 12 + (s % 8 === 6 ? 12 : 0); a.note(mtof(m), t, spb * 1.6, 'lead', L[3], 0.05); } // arpeggio up the chord
      if (s === 2 || s === 7 || s === 11) for (const m of ch.slice(0, 3)) a.note(mtof(m + 12), t, spb * 0.9, 'stab', L[4], 0.04);
    },
  },
  // plucked bass and strings, a clarinet with the tune, brushes, a glockenspiel, and brass when it gets going
  swing: {
    bpm: I => 108 + 18 * I, div: 3, len: 96,
    levels: I => [0.95 - I * 0.3, 0.42 + clamp(I * 3, 0, 1) * 0.48, clamp((I - 0.2) * 3, 0, 1) * 0.9, clamp((I - 0.45) * 3, 0, 1) * 0.75, clamp((I - 0.72) * 4, 0, 1) * 0.75],
    play(a, st, t, I, spb, L) {
      const bar = Math.floor(st / 12), q = st % 12, [name, bass] = SWING.bars[bar], ch = SWING.chords[name], notes = SWING.tune[bar];
      if (q % 3 === 0 && bass[q / 3]) a.voice('pluck', mtof(bass[q / 3]), t, spb * 2.6, L[0], 0.1);
      if (q === 3 || q === 9) for (const m of ch) a.voice('pluck', mtof(m + 12), t, spb * 1.2, L[0], 0.024);
      const m = notes[q];
      if (m) { let n = 1; while (q + n < 12 && !notes[q + n]) n++; a.voice('clarinet', mtof(m), t, spb * Math.min(n, 5) * 0.9, L[1], 0.024); if (q % 6 === 0) a.voice('glock', mtof(m + 12), t, spb * 3, L[3], 0.03); }
      if (q % 3 === 0 || q % 3 === 2) a.drum('brush', t, L[2], q % 6 === 3 ? 1.5 : 0.8); if (q === 0 || q === 6) a.drum('kick', t, L[2], 0.45);
      if (q === 5 || q === 11) for (const c of ch) a.note(mtof(c + 12), t, spb * 0.8, 'stab', L[4], 0.03);
      if (q % 3 === 0) a.drum('hat', t, L[4], 0.7);
    },
  },
  // Minimalism, after Philip Glass's operas: the organ going round the chords in eighths, its pattern changing shape each
  // time round, and its pedal under it; then a reed in threes against the organ's twos; a fiddle holding long notes over
  // the top; and flat out, the organ doubled an octave up, twice as fast.
  glass: {
    bpm: I => 138 + 30 * I, div: 2, len: 256,
    levels: I => [0.95 - I * 0.25, 0.45 + clamp(I * 3, 0, 1) * 0.5, clamp((I - 0.2) * 3, 0, 1) * 0.9, clamp((I - 0.45) * 3, 0, 1) * 0.85, clamp((I - 0.72) * 4, 0, 1) * 0.7].map(v => v * 0.8), // (an organ never lets up, so a little down, to sit as loud as the others)
    play(a, st, t, I, spb, L) {
      const pass = st >> 6, bar = (st >> 3) & 7, s = st & 7, c = bar >> 1, ch = GLASS.chords[c], shape = GLASS.shapes[pass];
      organ(a, mtof(ch[shape[s]]), t, spb * 0.92, L[0], GLASS.groups[pass].includes(s) ? 0.03 : 0.022);
      if (s === 0 && bar % 2 === 0) organ(a, mtof(GLASS.bass[c]), t, spb * 16 + 0.04, L[1], 0.05, 0.03); // (the pedal: held through both bars of its chord, into the next)
      if (s % 2 === 0) for (let k = 0; k < 3; k++) a.voice('clarinet', mtof(ch[(s / 2 + k) % 4] + 12), t + k * spb * 2 / 3, spb * 0.6, L[2], 0.02);
      if (s === 0) a.voice('fiddle', mtof(GLASS.tune[bar]), t, spb * 7.6, L[3], 0.026);
      if (I > 0.6) for (const h of [0, 1]) organ(a, mtof(ch[shape[(2 * s + h) % 8]] + 12), t + h * spb / 2, spb * 0.45, L[4], 0.012);
    },
  },
  // 6/8, two eight-bar parts each played twice; it speeds up as you do
  jig: {
    bpm: I => 104 + 26 * I, div: 3, len: 192,
    levels: I => [0.85 - I * 0.3, clamp((I - 0.08) * 4, 0, 1) * 0.9, clamp((I - 0.3) * 3, 0, 1) * 0.9, clamp((I - 0.5) * 3, 0, 1) * 0.8, clamp((I - 0.72) * 4, 0, 1) * 0.8],
    play(a, st, t, I, spb, L) {
      const bar = Math.floor(st / 6), q = st % 6, part = bar < 16 ? JIG.A : JIG.B, notes = part.tune[bar % 8], ch = JIG.chords[part.ch[bar % 8]];
      // squeezebox and tuba: oom on the beat, pah after it
      if (q === 0 || q === 3) a.voice('tuba', mtof(ch.bass[q ? 1 : 0] + 12), t, spb * 1.7, L[0], 0.046);
      if (q === 2 || q === 5) for (const m of ch.notes) a.voice('box', mtof(m), t, spb * 0.85, L[0], 0.017);
      if (q === 0 || (q === 3 && I > 0.45)) a.harp(mtof(ch.bass[0] + 12), t, spb * 2.6, L[0], 0.15);
      // the tune: whistle up top, fiddle underneath, piccolo over the lot when it gets silly
      const m = notes[q];
      if (m) { let n = 1; while (q + n < 6 && !notes[q + n]) n++; a.voice('whistle', mtof(m + 12), t, spb * n * 0.92, L[1], 0.021, q % 3 === 0); a.voice('fiddle', mtof(m), t, spb * n * 0.95, L[3], 0.034); if (q % 3 === 0) a.voice('whistle', mtof(m + 24), t, spb * 0.8, L[4], 0.007); }
      // bodhran, spoons, bells
      if (q === 0 || q === 3) a.drum('tom', t, L[2], q ? 0.7 : 1); else if (I > 0.55 || q === 2 || q === 5) a.drum('tom', t, L[2], 0.28);
      a.drum('spoon', t, L[2], q % 3 === 0 ? 1 : 0.5); if (q % 3 === 0) a.drum('spoon', t + spb * 0.5, L[2], 0.35);
      if (q === 0 || q === 3) a.bells(t, L[4], q ? 0.6 : 0.85);
    },
  },
};
