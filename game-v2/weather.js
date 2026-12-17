import { C } from './core.js?v=weather2';
import { TAU, clamp, lerp, rng, pick, Batch, GEO, M } from './util.js?v=weather2';
import { mats } from './terrain.js?v=weather2';
import { ctex } from './textures.js?v=weather2';

const T = C.T;

// The weather for a run. Most runs get the bright, hazy day the town was built for; now and then it's a rainy storm
// (rain you can see, puddles, a rumble of thunder far off, no balloon and no birds) or a calm night (the street lamps
// and the windows lit, stars, the moon, an owl, a fox). They come out of a hat, like the songs.
// (?weather=day, rain or night gives every run that one, for trying them out)
const LOOKS = {
  rain: { sun: 0.24, sunC: 0xdfe5ec, hemi: 0.86, sky: 0xb3bdc6, gnd: 0x5a6150, fog: 0x8c959d, near: 30, far: 400, top: 0x5a646e, hor: 0x8c959d, cloud: 0x7a838b, cloudA: 0.97 },
  night: { sun: 0.3, sunC: 0x9fb4e8, hemi: 0.46, sky: 0x6a7eae, gnd: 0x1d2028, fog: 0x121a2b, near: 40, far: 620, top: 0x02050e, hor: 0x121a2b, cloud: 0x1a2232, cloudA: 0.9 },
};
const HAT = ['day', 'day', 'rain', 'night'];
const KEY = 'trolley-weather'; // (the last one, so a visit doesn't open on the weather the one before ended on)
// in the rain: the ground and the roofs darker for being wet
const WET = { road: 0.6, tarmac: 0.62, pave: 0.72, kerb: 0.78, mark: 0.8, grass: 0.86, dirt: 0.72, roof: 0.78, tile: 0.8 };
const FLASH = new T.Color(0xdfe2f4);

// rain: a streak for each drop, falling and blown a little, in a box that goes wherever the camera does (each drop
// keeps its place in the world, and comes round again at the far side of the box). One draw for all of it.
const RAIN_VS = `
attribute float aW;
attribute vec2 aCorner;
uniform float uTime, uSpeed, uLen, uPx;
uniform vec3 uBox;
uniform vec2 uWind;
varying float vA;
varying float vV;
void main() {
  vec3 v = vec3(uWind.x, -uSpeed, uWind.y), dir = normalize(v);
  vec3 base = position * uBox + v * (uTime * (0.85 + 0.3 * aW));
  vec3 p = cameraPosition + mod(base - cameraPosition + 0.5 * uBox, uBox) - 0.5 * uBox;
  p -= dir * uLen * (0.7 + 0.6 * aW) * aCorner.y;
  vec3 toCam = cameraPosition - p;
  float dist = length(toCam);
  p += normalize(cross(dir, toCam)) * max(0.008, dist * uPx * 0.75) * aCorner.x; // (never under a pixel and a half across)
  vA = (1.0 - smoothstep(uBox.x * 0.24, uBox.x * 0.48, dist)) * smoothstep(0.5, 2.4, dist) * (0.55 + 0.45 * aW);
  vV = aCorner.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RAIN_FS = `
uniform vec3 uColor;
uniform float uAlpha;
varying float vA;
varying float vV;
void main() { gl_FragColor = vec4(uColor, vA * uAlpha * (1.0 - 0.75 * vV)); }`;

// where the drops land: a ring spreading out and a speck thrown up, flattened to lie on the ground
const SPLASH_VS = `
attribute float aBorn;
attribute float aSize;
uniform float uTime, uScale, uLife;
varying float vT;
varying float vFlat;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vT = (uTime - aBorn) / uLife;
  vFlat = clamp(abs(normalize(cameraPosition - position).y) * 1.3, 0.2, 1.0);
  gl_PointSize = (vT < 0.0 || vT > 1.0) ? 0.0 : uScale * aSize / -mv.z;
  mv.xyz *= 1.0 - min(0.8, 0.45 / length(mv.xyz)); // (brought forward a little, so the ground in front doesn't cut off the near half)
  gl_Position = projectionMatrix * mv;
}`;
const SPLASH_FS = `
uniform vec3 uColor;
varying float vT;
varying float vFlat;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; q.y /= vFlat;
  float r = length(q), R = 0.2 + 0.75 * vT;
  float a = (1.0 - smoothstep(0.0, 0.17, abs(r - R))) * (1.0 - vT) * 0.55 + (1.0 - smoothstep(0.0, 0.32, r)) * max(0.0, 1.0 - vT * 3.5) * 0.5;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
}`;

// a puddle: the sky in it, a ragged edge, and rings where the rain lands in it
const PUDDLE_VS = `
#include <common>
#include <fog_pars_vertex>
attribute vec2 aP;
attribute vec3 aM;
varying vec2 vP;
varying vec3 vM;
void main() {
  vP = aP; vM = aM;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PUDDLE_FS = `
#include <common>
#include <fog_pars_fragment>
uniform float uTime, uAlpha;
uniform vec3 uRefl, uRing;
varying vec2 vP;
varying vec3 vM;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float s = vM.z, ang = atan(vP.y, vP.x), r = length(vP);
  float edge = 0.8 + 0.09 * sin(ang * 3.0 + s * 6.3) + 0.06 * sin(ang * 5.0 + s * 11.0);
  float a = 1.0 - smoothstep(edge - 0.25, edge, r);
  if (a <= 0.0) discard;
  vec2 g = vM.xy * 1.8, cell = floor(g);
  float ring = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 c = cell + vec2(float(i), float(j));
    float h = hh(c + s * 17.0);
    vec2 o = vec2(hh(c + s * 17.0 + 3.1), hh(c + s * 17.0 + 7.7));
    float t = fract(uTime * (0.55 + 0.5 * h) + h * 7.0);
    ring += (1.0 - smoothstep(0.0, 0.07, abs(length(g - c - o) - t * 0.85))) * (1.0 - t) * (1.0 - t);
  }
  ring = clamp(ring, 0.0, 1.0);
  gl_FragColor = vec4(mix(uRefl, uRing, ring * 0.75), a * uAlpha * (0.85 + 0.25 * ring));
  #include <fog_fragment>
}`;

// a glow round each lamp: soft, added on, fading a little into the distance
const HALO_VS = `
attribute float aSize;
attribute vec3 aCol;
uniform float uScale;
varying vec3 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = -mv.z;
  gl_PointSize = uScale * aSize / d;
  vC = aCol * (1.0 - 0.6 * smoothstep(60.0, 600.0, d));
  mv.xyz *= 1.0 - min(0.9, 0.7 / length(mv.xyz)); // (in front of the lamp it comes from)
  gl_Position = projectionMatrix * mv;
}`;
const HALO_FS = `
varying vec3 vC;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, a = pow(max(0.0, 1.0 - r), 2.4);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vC * a, 1.0);
}`;

// the stars: specks of a pixel or two, a few twinkling, fewer towards the horizon
const STAR_VS = `
attribute float aSize;
attribute float aPhase;
attribute vec3 aCol;
uniform float uTime, uDpr;
varying float vA;
varying vec3 vC;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float el = normalize(position).y;
  vA = smoothstep(0.02, 0.22, el) * (0.78 + 0.22 * sin(uTime * (0.8 + 2.4 * aPhase) + aPhase * 40.0));
  vC = aCol;
  gl_PointSize = aSize * uDpr;
}`;
const STAR_FS = `
varying float vA;
varying vec3 vC;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, a = (1.0 - smoothstep(0.25, 1.0, r)) * vA;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vC, a);
}`;

export class Weather {
  constructor(level) {
    const W = C.world, U = W.sky.material.uniforms, cm = W.clouds.material;
    this.looks = { day: { ...level.light, top: U.top.value.getHex(), hor: U.hor.value.getHex(), cloud: cm.color.getHex(), cloudA: cm.opacity }, ...LOOKS };
    this.name = null; this.t = 0; this.pulses = []; this.objects = { rain: [], night: [] }; this.menuT = 0;
    this.base = { top: new T.Color(), hor: new T.Color(), cloud: new T.Color(), fog: new T.Color(), hemi: 1 };
    this.v = new T.Vector3(); this.L = {}; this.c = new T.Color();
    const q = new URLSearchParams(location.search).get('weather'); this.forced = this.looks[q] ? q : null;
    this.buildRain(); this.buildSplashes(); this.buildPuddles();
    this.buildLights(); this.buildWindows(); this.buildSky(); this.buildFox();
    this.prepareSigns();
  }
  add(object, kind) { object.visible = false; object.userData.animated = true; object.frustumCulled = false; C.scene.add(object); this.objects[kind].push(object); return object; }

  // ---------------- which ----------------
  // A run keeps its weather if the one before it never got going (the run set up behind the receipt, which START
  // carries on with). (last: how many seconds the run before lasted)
  newRun(last) {
    if (this.name && last < 1) return;
    this.set(this.forced || this.draw());
  }
  // Two sunny days, a rainy one and a night in every four runs, in no order, and never the same rain or night twice
  // running. A first visit starts on a sunny day, and the run after it doesn't.
  draw() {
    let before = this.name;
    if (!before) { try { before = localStorage.getItem(KEY); } catch (e) {} }
    let w = 'day';
    if (before) {
      if (!this.hat || !this.hat.length) {
        const h = this.hat = [...HAT]; for (let i = h.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [h[i], h[j]] = [h[j], h[i]]; }
        const z = h.length - 1; if (h[z] === before) { const j = h.findIndex(x => x !== before); [h[j], h[z]] = [h[z], h[j]]; } // (the first out not the one just had)
      }
      w = this.hat.pop();
    }
    try { localStorage.setItem(KEY, w); } catch (e) {}
    return w;
  }
  set(name) {
    const K = this.looks[name]; if (!K) return;
    this.name = name;
    const W = C.world, { hemi, sun } = C.lights, fog = C.scene.fog, U = W.sky.material.uniforms, rain = name === 'rain', night = name === 'night';
    hemi.color.set(K.sky); hemi.groundColor.set(K.gnd); hemi.intensity = K.hemi;
    sun.color.set(K.sunC); sun.intensity = K.sun;
    fog.color.set(K.fog); fog.near = K.near; fog.far = K.far;
    U.top.value.set(K.top); U.hor.value.set(K.hor);
    W.clouds.material.color.set(K.cloud); W.clouds.material.opacity = K.cloudA;
    this.base.top.set(K.top); this.base.hor.set(K.hor); this.base.cloud.set(K.cloud); this.base.fog.set(K.fog); this.base.hemi = K.hemi;
    for (const o of this.objects.rain) o.visible = rain;
    for (const o of this.objects.night) o.visible = night;
    if (W.balloon) W.balloon.visible = name === 'day'; // (not up in the rain, nor in the dark)
    if (W.pigeons) W.pigeons.mesh.visible = !night; // (gone to roost)
    const MM = mats(); for (const k in WET) if (MM[k]) { const f = rain ? WET[k] : 1; MM[k].color.setRGB(f, f, Math.min(1, f * 1.04)); }
    // (a dark afternoon in the rain: the lights on in some of the houses, and the shops' signs, a little)
    if (this.windows) { this.windows.visible = night || rain; this.windows.material.color.setScalar(rain ? 0.85 : 1); }
    for (const s of this.signs) s.mat.emissiveIntensity = night ? s.night : rain ? lerp(s.day, s.night, 0.45) : s.day;
    this.pulses.length = 0; this.flashAt = this.t + 7 + Math.random() * 9; this.splashFirst = true;
    this.fox.on = false; this.fox.used = false; this.fox.at = 60 + Math.random() * 420; this.foxRoot.visible = false;
    this.owlDone = false; this.owlAt = 4 + Math.random() * 12; this.menuT = 0;
    C.audio.weather(name);
  }

  // ---------------- every frame ----------------
  frame(dt) {
    if (!this.name) return;
    this.t += dt;
    const t = this.t, scale = C.fx ? C.fx.systems[0].mat.uniforms.uScale.value : 600, G = C.game;
    if (this.name === 'rain') {
      const u = this.rain.material.uniforms; u.uTime.value = t % 3000; u.uPx.value = 1 / scale;
      this.splashes(t, scale);
      this.puddleMat.uniforms.uTime.value = t % 3000;
      this.storm(t);
      this.puddleSpray(dt);
    } else if (this.name === 'night') {
      this.stars.material.uniforms.uTime.value = t % 3000; this.stars.material.uniforms.uDpr.value = C.renderer.getPixelRatio();
      this.halos.material.uniforms.uScale.value = scale;
      if (!G.paused) this.foxStep(dt);
      // the owl, once: a little way into the run, or while the menus are up
      const inRun = G.state === 'run' || G.state === 'push';
      this.menuT = inRun && !C.gate ? 0 : this.menuT + dt;
      if (!this.owlDone && !G.paused && ((G.state === 'run' && G.run && G.run.time > this.owlAt) || this.menuT > 9)) { this.owlDone = true; C.audio.owl(); }
    }
  }

  // ---------------- rain ----------------
  buildRain() {
    const N = C.touch ? 7000 : 9000, pos = new Float32Array(N * 12), w = new Float32Array(N * 4), cor = new Float32Array(N * 8), idx = new Uint16Array(N * 6), r = rng(11);
    for (let i = 0; i < N; i++) {
      const x = r(), y = r(), z = r(), a = r();
      for (let k = 0; k < 4; k++) { const v = i * 4 + k; pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; w[v] = a; cor[v * 2] = k === 0 || k === 3 ? -1 : 1; cor[v * 2 + 1] = k < 2 ? 0 : 1; }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aW', new T.BufferAttribute(w, 1)); g.setAttribute('aCorner', new T.BufferAttribute(cor, 2)); g.setIndex(new T.BufferAttribute(idx, 1));
    const mat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSpeed: { value: 9 }, uLen: { value: 0.62 }, uPx: { value: 0.002 }, uBox: { value: new T.Vector3(40, 24, 40) }, uWind: { value: new T.Vector2(1.2, 0.5) }, uColor: { value: new T.Color(0xc8d0da) }, uAlpha: { value: 0.45 } },
      vertexShader: RAIN_VS, fragmentShader: RAIN_FS, transparent: true, depthWrite: false, side: T.DoubleSide,
    });
    this.rain = this.add(new T.Mesh(g, mat), 'rain'); this.rain.name = 'RAIN'; this.rain.renderOrder = 3;
  }
  buildSplashes() {
    const N = C.touch ? 110 : 170, g = new T.BufferGeometry(), A = (k, usage) => { const a = new T.BufferAttribute(new Float32Array(N * k), k); if (usage) a.setUsage(T.DynamicDrawUsage); return a; };
    g.setAttribute('position', A(3, true)); g.setAttribute('aBorn', A(1, true)); g.setAttribute('aSize', A(1));
    const size = g.attributes.aSize.array, born = g.attributes.aBorn.array; for (let i = 0; i < N; i++) { size[i] = 0.12 + Math.random() * 0.1; born[i] = -1e4; }
    const mat = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uLife: { value: 0.32 }, uColor: { value: new T.Color(0xdfe6ee) } }, vertexShader: SPLASH_VS, fragmentShader: SPLASH_FS, transparent: true, depthWrite: false });
    this.splash = this.add(new T.Points(g, mat), 'rain'); this.splash.name = 'SPLASHES'; this.splash.renderOrder = 2;
  }
  // (each drop that has landed goes again, somewhere on the ground in front of the camera)
  splashes(t, scale) {
    const S = this.splash, g = S.geometry, pos = g.attributes.position.array, born = g.attributes.aBorn.array, u = S.material.uniforms, life = u.uLife.value, W = C.world, cam = C.camera.position;
    u.uTime.value = t; u.uScale.value = scale;
    C.camera.getWorldDirection(this.v); const fl = Math.hypot(this.v.x, this.v.z) || 1, cx = cam.x + this.v.x / fl * 9, cz = cam.z + this.v.z / fl * 9;
    let moved = false; const first = this.splashFirst; this.splashFirst = false; // (the first time round, at all stages of landing, so they don't all go together)
    for (let i = 0; i < born.length; i++) {
      if (!first && t - born[i] < life) continue;
      const a = Math.random() * TAU, rr = 11 * Math.sqrt(Math.random()), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      pos[i * 3] = x; pos[i * 3 + 1] = W.groundY(x, z) + 0.04; pos[i * 3 + 2] = z; born[i] = t - Math.random() * (first ? life : 0.03); moved = true;
    }
    if (moved) { g.attributes.position.needsUpdate = true; g.attributes.aBorn.needsUpdate = true; }
  }
  // Puddles: in the gutters down the hill, and a few in the car parks. Each one a little grid laid over the ground.
  buildPuddles() {
    const W = C.world, r = rng(77), list = this.puddles = [];
    for (let s = 24; s < W.sEnd - 16; s += 10 + r() * 24) {
      if (Math.abs(s - W.raS) < 42) continue;
      const side = r() < 0.5 ? -1 : 1, R = W.roadAt(s, {}), len = 0.9 + r() * 1.5, wid = 0.4 + r() * 0.4, d = side * (R.w - wid * 0.82 - 0.06 - r() * 0.35), p = W.P(s, d);
      list.push({ x: p.x, z: p.z, ax: R.fx, az: R.fz, len, wid }); // (in the gutter, not over the kerb)
    }
    for (let i = 0; i < 7; i++) { const a = r() * Math.PI; list.push({ x: -36 + r() * 72, z: 6 + r() * 74, ax: Math.cos(a), az: Math.sin(a), len: 1.1 + r() * 1.6, wid: 0.6 + r() * 0.6 }); } // (the top car park)
    for (let i = 0; i < 8; i++) { const a = r() * Math.PI, p = W.botToWorld(-40 + r() * 80, 58 + r() * 70); list.push({ x: p.x, z: p.z, ax: Math.cos(a), az: Math.sin(a), len: 1.1 + r() * 1.8, wid: 0.6 + r() * 0.7 }); } // (Spendwells')
    const N = 5, pos = [], aP = [], aM = [], idx = [];
    list.forEach((P, n) => {
      const base = pos.length / 3, seed = r();
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const u = i / (N - 1) * 2 - 1, v = j / (N - 1) * 2 - 1, x = P.x + P.ax * u * P.len - P.az * v * P.wid, z = P.z + P.az * u * P.len + P.ax * v * P.wid;
        pos.push(x, W.groundY(x, z) + 0.014, z); aP.push(u, v); aM.push(u * P.len, v * P.wid, seed);
      }
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = base + j * N + i; idx.push(a, a + N + 1, a + 1, a, a + N, a + N + 1); }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new T.Float32BufferAttribute(aP, 2)); g.setAttribute('aM', new T.Float32BufferAttribute(aM, 3)); g.setIndex(idx);
    const mat = this.puddleMat = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uTime: { value: 0 }, uAlpha: { value: 0.62 }, uRefl: { value: new T.Color(0x9aa5b0) }, uRing: { value: new T.Color(0xe4eaf0) } }]),
      vertexShader: PUDDLE_VS, fragmentShader: PUDDLE_FS, fog: true, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    this.add(new T.Mesh(g, mat), 'rain').name = 'PUDDLES';
  }
  // riding through one: a spray off the wheels, and the sound of it
  puddleSpray(dt) {
    const G = C.game, tr = C.trolley; this.sprayT = Math.max(0, (this.sprayT || 0) - dt);
    if (!tr || G.paused || (G.state !== 'run' && G.state !== 'push') || tr.nWheels === 0) { this.inPuddle = false; return; }
    const sp = tr.speed(); if (sp < 1.5) { this.inPuddle = false; return; }
    const p = tr.vis.root.position; let hit = null;
    for (const P of this.puddles) {
      const dx = p.x - P.x, dz = p.z - P.z; if (dx * dx + dz * dz > 9) continue;
      const u = (dx * P.ax + dz * P.az) / P.len, v = (-dx * P.az + dz * P.ax) / P.wid; if (u * u + v * v < 0.7) { hit = P; break; }
    }
    if (hit && !this.inPuddle) C.audio.sfx('puddle', clamp(sp / 8, 0.4, 1.2));
    this.inPuddle = !!hit;
    if (hit && this.sprayT <= 0) { this.sprayT = 0.06; const vel = tr.body?.linvel?.() || { x: 0, z: 0 }; C.fx.emit('foam', p.x, p.y + 0.08, p.z, vel.x * 0.25, 1.4, vel.z * 0.25, 5, 1.1); }
  }
  // the storm, far off: now and then the sky flickers, and a while after, the thunder
  storm(t) {
    const G = C.game;
    if (t > this.flashAt) {
      this.flashAt = t + 26 + Math.random() * 38;
      if (!G.paused && !document.hidden) {
        const k = 0.5 + Math.random() * 0.5;
        this.pulses.push([t, 0.75 * k], [t + 0.1, 0.3 * k], [t + 0.22 + Math.random() * 0.14, 0.55 * k]);
        C.audio.thunder(1.8 + Math.random() * 3, k);
      }
    }
    let f = 0; for (const [s, a] of this.pulses) if (t >= s) f += a * Math.exp(-(t - s) * 14);
    if (this.pulses.length && t - this.pulses[this.pulses.length - 1][0] > 0.7) this.pulses.length = 0;
    if (f === this.flashF) return; this.flashF = f;
    const W = C.world, U = W.sky.material.uniforms, B = this.base;
    C.lights.hemi.intensity = B.hemi + f * 0.75;
    U.top.value.copy(B.top).lerp(FLASH, f * 0.5); U.hor.value.copy(B.hor).lerp(FLASH, f * 0.35);
    W.clouds.material.color.copy(B.cloud).lerp(FLASH, f * 0.45); C.scene.fog.color.copy(B.fog).lerp(FLASH, f * 0.2);
  }

  // ---------------- after dark ----------------
  // The lamps: their heads lit, a glow round each, and a pool of light on the ground under the street lamps and the
  // car park lamps (the bus shelters a little white one).
  buildLights() {
    const W = C.world, heads = new Batch(), hp = [], hs = [], hc = [], pos = [], col = [], idx = [];
    const disc = (cx, cz, R, c) => {
      const base = pos.length / 3, RINGS = 5, SEG = 20;
      pos.push(cx, W.groundY(cx, cz) + 0.035, cz); col.push(c[0], c[1], c[2]);
      for (let i = 1; i <= RINGS; i++) { const f = (1 - (i / RINGS) ** 2) ** 2;
        for (let j = 0; j < SEG; j++) { const a = j / SEG * TAU, x = cx + Math.cos(a) * R * i / RINGS, z = cz + Math.sin(a) * R * i / RINGS; pos.push(x, W.groundY(x, z) + 0.035, z); col.push(c[0] * f, c[1] * f, c[2] * f); } }
      for (let j = 0; j < SEG; j++) idx.push(base, base + 1 + (j + 1) % SEG, base + 1 + j);
      for (let i = 1; i < RINGS; i++) for (let j = 0; j < SEG; j++) { const a = base + 1 + (i - 1) * SEG, b = a + SEG, j2 = (j + 1) % SEG; idx.push(a + j, a + j2, b + j2, a + j, b + j2, b + j); }
    };
    for (const L of W.lamps) {
      const c = L.cool ? [0.84, 0.93, 1] : [1, 0.79, 0.5];
      heads.add(GEO.box, M(L.at.x, L.at.y - 0.012, L.at.z, 0, L.yaw, 0, L.w + 0.02, 0.022, L.d + 0.02), L.cool ? 0xeef6ff : 0xffe2ae);
      hp.push(L.at.x, L.at.y - 0.06, L.at.z); hs.push(L.pool > 6 ? 3.4 : L.pool > 3 ? 2.7 : 1.5); hc.push(c[0] * 0.5, c[1] * 0.5, c[2] * 0.5);
      if (L.pool) { const k = L.cool ? 0.22 : 0.36; disc(L.at.x, L.at.z, L.pool, [c[0] * k, c[1] * k, c[2] * k]); }
    }
    this.add(new T.Mesh(heads.geometry(), new T.MeshBasicMaterial({ vertexColors: true, fog: false })), 'night').name = 'LAMP LIGHTS';
    const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(hp, 3)); hg.setAttribute('aSize', new T.Float32BufferAttribute(hs, 1)); hg.setAttribute('aCol', new T.Float32BufferAttribute(hc, 3));
    this.halos = this.add(new T.Points(hg, new T.ShaderMaterial({ uniforms: { uScale: { value: 600 } }, vertexShader: HALO_VS, fragmentShader: HALO_FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending })), 'night');
    this.halos.name = 'LAMP GLOW'; this.halos.renderOrder = 4;
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); pg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); pg.setIndex(idx);
    const pools = this.add(new T.Mesh(pg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), 'night');
    pools.name = 'LAMP POOLS'; pools.renderOrder = 1;
  }
  // The windows: in most houses the front room's light is on, upstairs now and then, sometimes the hall; the corner
  // shop and the pub all lit up. Each lit one a pane of light just in front of its glass, behind its frame.
  buildWindows() {
    const W = C.world, r = rng(23), B = new Batch(), houses = new Map(), WARM = [0xffd38a, 0xffc878, 0xffe0a8, 0xffbd6e];
    for (const w of W.windows) {
      let h = houses.get(w.house);
      if (!h) houses.set(w.house, h = { down: r() < 0.62, up: [r() < 0.3, r() < 0.2], hall: r() < 0.3, tv: r() < 0.2, col: pick(r, WARM), ups: 0 });
      const room = w.room;
      const lit = room === 'shop' || room === 'pub' || (room === 'down' ? h.down : room === 'up' ? h.up[h.ups++ % 2] : h.hall);
      if (!lit) continue;
      const colour = room === 'shop' ? 0xfff4de : room === 'pub' ? 0xffbf66 : room === 'down' && h.tv ? 0xb4c8ff : h.col;
      const tile = room === 'shop' || room === 'hall' ? 3 : room === 'pub' ? 0 : room === 'up' ? (r() < 0.5 ? 2 : 1) : (r() < 0.5 ? 0 : 1);
      const u0 = (tile % 2) * 0.5, v0 = tile < 2 ? 0.5 : 0, [a, b, c, d] = w.q;
      const n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new T.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize().multiplyScalar(0.006);
      const o = p => [p[0] + n.x, p[1] + n.y, p[2] + n.z];
      B.quad(o(a), o(b), o(c), o(d), colour, [u0 + 0.01, v0 + 0.01, u0 + 0.49, v0 + 0.49]);
    }
    if (B.empty) return;
    const map = ctex(128, 128, (g, w, h) => {
      const tile = (x, y, draw) => { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, 64, 64); g.clip(); draw(); g.restore(); };
      const glow = () => { const gr = g.createRadialGradient(32, 18, 4, 32, 30, 46); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b8b0a4'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); };
      const curtains = (c1, c2) => { for (const [x0, dir] of [[0, 1], [64, -1]]) { for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? c1 : c2; g.fillRect(x0 + dir * k * 3 - (dir < 0 ? 3 : 0), 0, 3, 64); } } };
      tile(0, 0, () => { glow(); curtains('#7a2a22', '#5e1e18'); }); // curtains drawn back (the top-left quarter: v from 0.5)
      tile(64, 0, () => { glow(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 34, 64, 30); curtains('#2f4a6e', '#243a58'); }); // nets, and blue curtains
      tile(0, 64, () => { glow(); g.fillStyle = '#c9b48e'; g.fillRect(0, 0, 64, 22); g.fillStyle = '#a8946e'; g.fillRect(0, 20, 64, 3); }); // a blind half down
      tile(64, 64, glow);
    }, { clamp: true });
    const m = this.windows = new T.Mesh(B.geometry(), new T.MeshBasicMaterial({ map, vertexColors: true }));
    this.add(m, 'night').name = 'LIT WINDOWS';
  }
  // The stars and the moon, on the sky (which goes wherever the camera does).
  buildSky() {
    const W = C.world, r = rng(5), N = 700, pos = [], size = [], col = [], ph = [];
    for (let i = 0; i < N; i++) {
      const y = 0.04 + r() * 0.96, a = r() * TAU, rr = Math.sqrt(1 - y * y), b = r(), tint = r();
      pos.push(Math.cos(a) * rr * 2600, y * 2600, Math.sin(a) * rr * 2600);
      size.push(b > 0.975 ? 3.2 : b > 0.88 ? 2.3 : 1.2 + r() * 0.7);
      col.push(...(tint < 0.1 ? [1, 0.88, 0.74] : tint < 0.22 ? [0.8, 0.87, 1] : [1, 1, 1])); ph.push(r());
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aSize', new T.Float32BufferAttribute(size, 1)); g.setAttribute('aCol', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aPhase', new T.Float32BufferAttribute(ph, 1));
    const stars = this.stars = new T.Points(g, new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uDpr: { value: 1 } }, vertexShader: STAR_VS, fragmentShader: STAR_FS, transparent: true, depthWrite: false }));
    stars.renderOrder = -9.5; stars.frustumCulled = false; stars.visible = false; W.sky.add(stars); this.objects.night.push(stars);
    // the moon: low over the town ahead, going down the hill, with a haze round it
    const map = ctex(256, 256, (g2, w, h) => {
      const halo = g2.createRadialGradient(128, 128, 40, 128, 128, 128); halo.addColorStop(0, 'rgba(190,206,255,.32)'); halo.addColorStop(0.45, 'rgba(150,170,230,.08)'); halo.addColorStop(1, 'rgba(120,140,200,0)');
      g2.fillStyle = halo; g2.fillRect(0, 0, w, h);
      const disc = g2.createRadialGradient(120, 120, 6, 128, 128, 44); disc.addColorStop(0, '#fbf8ee'); disc.addColorStop(0.85, '#ebe6d8'); disc.addColorStop(1, '#cfc9ba');
      g2.fillStyle = disc; g2.beginPath(); g2.arc(128, 128, 42, 0, TAU); g2.fill();
      g2.fillStyle = 'rgba(150,146,136,.35)'; for (const [x, y, rad] of [[112, 112, 12], [134, 104, 8], [140, 130, 11], [118, 140, 7], [102, 128, 6]]) { g2.beginPath(); g2.arc(x, y, rad, 0, TAU); g2.fill(); }
    }, { clamp: true });
    const moon = new T.Mesh(new T.PlaneGeometry(250, 250), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }));
    const dir = new T.Vector3(-0.14, 0.34, -1).normalize(); moon.position.copy(dir).multiplyScalar(2400); moon.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), dir.clone().negate());
    moon.renderOrder = -9.4; moon.visible = false; W.sky.add(moon); this.objects.night.push(moon);
  }
  // signs that light up after dark (the shops', the pub's, the billboards'): their own pictures, glowing
  prepareSigns() {
    const seen = new Set(); this.signs = [];
    C.scene.traverse(o => {
      const night = o.userData.lit, m = o.material; if (!night || !m || seen.has(m) || !m.emissive) return; seen.add(m);
      if (!m.emissiveMap && m.map) { m.emissiveMap = m.map; m.needsUpdate = true; }
      const day = m.emissive.getHex() ? m.emissiveIntensity : 0; m.emissive.set(0xffffff); m.emissiveIntensity = day;
      this.signs.push({ mat: m, day, night });
    });
  }

  // ---------------- the fox ----------------
  // Once a night, somewhere down the hill, a fox trots across the road in front of you and off along the pavement.
  buildFox() {
    const RUS = 0xc4561c, WHITE = 0xf0e8dc, BLACK = 0x231d1a, mat = new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a1408 });
    const root = this.foxRoot = new T.Group(), body = new Batch();
    body.add(GEO.box, M(0, 0.38, 0, 0, 0, 0, 0.2, 0.2, 0.6), RUS);
    body.add(GEO.box, M(0, 0.32, 0.17, 0, 0, 0, 0.17, 0.1, 0.26), WHITE);
    body.add(GEO.box, M(0, 0.45, 0.26, -0.5, 0, 0, 0.15, 0.16, 0.14), RUS);
    body.add(GEO.box, M(0, 0.5, 0.36, 0, 0, 0, 0.18, 0.15, 0.17), RUS);
    body.add(GEO.box, M(0, 0.45, 0.42, 0, 0, 0, 0.16, 0.06, 0.1), WHITE);
    body.add(GEO.cone8, M(0, 0.47, 0.5, Math.PI / 2, 0, 0, 0.065, 0.17, 0.065), RUS);
    body.add(GEO.box, M(0, 0.47, 0.585, 0, 0, 0, 0.032, 0.03, 0.03), BLACK);
    for (const sx of [-1, 1]) body.add(GEO.cone8, M(sx * 0.055, 0.62, 0.34, 0, 0, 0, 0.042, 0.1, 0.03), BLACK);
    root.add(new T.Mesh(body.geometry(), mat));
    const eyes = new Batch(); for (const sx of [-1, 1]) eyes.add(GEO.box, M(sx * 0.05, 0.53, 0.447, 0, 0, 0, 0.026, 0.02, 0.01), 0xd8ff9a); // (the shine of a fox's eyes in the dark)
    root.add(new T.Mesh(eyes.geometry(), new T.MeshBasicMaterial({ vertexColors: true })));
    const tail = new T.Group(); tail.position.set(0, 0.42, -0.28); tail.rotation.x = 0.35;
    const tb = new Batch(); tb.add(GEO.ico1, M(0, 0, -0.22, 0, 0, 0, 0.075, 0.075, 0.24), RUS); tb.add(GEO.ico1, M(0, 0, -0.45, 0, 0, 0, 0.05, 0.05, 0.075), WHITE);
    tail.add(new T.Mesh(tb.geometry(), mat)); root.add(tail);
    const legGeo = new Batch().add(GEO.box, M(0, -0.15, 0, 0, 0, 0, 0.05, 0.31, 0.05), 0x3a2a20).geometry();
    const legs = [[-0.06, 0.2], [0.06, 0.2], [-0.06, -0.2], [0.06, -0.2]].map(([x, z]) => { const p = new T.Group(); p.position.set(x, 0.31, z); p.add(new T.Mesh(legGeo, mat)); root.add(p); return p; });
    root.scale.setScalar(1.15); root.name = 'FOX';
    this.fox = { on: false, used: false, at: 0, tail, legs, path: [], seg: 0, u: 0, speed: 3.4, t: 0, phase: 0, yaw: 0 };
    root.visible = false; root.userData.animated = true; C.scene.add(root); // (not in the night list: it shows only while it's out)
  }
  foxStep(dt) {
    const F = this.fox, G = C.game, W = C.world, tr = C.trolley, root = this.foxRoot;
    if (!F.on) {
      if (F.used || G.state !== 'run' || !tr) return;
      const p = tr.vis.root.position, L = W.locate(p.x, p.z, this.L); if (L.dist > 30 || L.s < F.at) return;
      const s = L.s + clamp(15 + 1.8 * tr.speed(), 24, 46);
      if (Math.abs(s - W.raS) < 48 || Math.abs(s - W.zebraS) < 12 || s > W.sEnd - 40) { F.at = L.s + 30; return; }
      const side = Math.random() < 0.5 ? -1 : 1, R = W.roadAt(s, {}), pv = R.w + 1.1;
      F.path = [W.P(s - 1.5, side * (R.w + 2.7)), W.P(s, side * pv), W.P(s + 4.5, -side * pv), W.P(s + 18, -side * pv), W.P(s + 19.5, -side * (R.w + 3))];
      F.len = []; for (let i = 0; i < F.path.length - 1; i++) F.len.push(Math.hypot(F.path[i + 1].x - F.path[i].x, F.path[i + 1].z - F.path[i].z));
      Object.assign(F, { on: true, used: true, seg: 0, u: 0, speed: 3.4, t: 0 }); F.yaw = Math.atan2(F.path[1].x - F.path[0].x, F.path[1].z - F.path[0].z);
      root.visible = true;
    }
    F.t += dt;
    const cam = C.camera.position, rp = root.position;
    if (tr) { const p = tr.vis.root.position; if ((p.x - rp.x) ** 2 + (p.z - rp.z) ** 2 < 49) F.speed = Math.min(8, F.speed + dt * 12); } // (too close: it legs it)
    F.u += F.speed * dt;
    while (F.seg < F.len.length && F.u > F.len[F.seg]) { F.u -= F.len[F.seg]; F.seg++; }
    if (F.seg >= F.len.length || F.t > 18) { F.on = false; root.visible = false; return; }
    const a = F.path[F.seg], b = F.path[F.seg + 1], k = F.u / F.len[F.seg], x = lerp(a.x, b.x, k), z = lerp(a.z, b.z, k);
    C.camera.getWorldDirection(this.v); // (gone once it's behind the camera, or a long way off)
    if ((F.t > 1 && (x - cam.x) * this.v.x + (z - cam.z) * this.v.z < -3) || (x - cam.x) ** 2 + (z - cam.z) ** 2 > 90 * 90) { F.on = false; root.visible = false; return; }
    const want = Math.atan2(b.x - a.x, b.z - a.z); let d = want - F.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); F.yaw += d * Math.min(1, dt * 7);
    F.phase += dt * F.speed * 5.2; const sw = Math.sin(F.phase) * 0.6;
    F.legs[0].rotation.x = F.legs[3].rotation.x = sw; F.legs[1].rotation.x = F.legs[2].rotation.x = -sw;
    F.tail.rotation.y = Math.sin(F.t * 3.1) * 0.22;
    rp.set(x, W.groundY(x, z) + Math.abs(Math.cos(F.phase)) * 0.02, z); root.rotation.y = F.yaw;
  }
}
