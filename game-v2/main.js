import RAPIER from './rapier.js';
import { C } from './core.js?v=veil3';
import { buildTextures, TX } from './textures.js?v=veil3';
import { flushStatics, mats } from './terrain.js?v=veil3';
import { FX } from './fx.js?v=veil3';
import { Props } from './props.js?v=veil3';
import { Shopping } from './shopping.js?v=veil3';
import { Audio } from './audio.js?v=veil3';
import { Game, LEVELS } from './game.js?v=veil3';
import { Input } from './input.js?v=veil3';
import { Cam } from './camera.js?v=veil3';
import { HUD } from './hud.js?v=veil3';
import { UI } from './ui.js?v=veil3';
import { Select } from './select.js?v=veil3';
import { makeContactShadow } from './shadows.js?v=veil3';
import { stepDoors } from './stores.js?v=veil3';

const T = C.T, $ = id => document.getElementById(id);
function fail(msg) { $('loading').classList.add('hidden'); const e = $('err'); e.textContent = msg; e.classList.remove('hidden'); }
const DT = 1 / 120, GAME_DT = 2 * DT, MAX_STEPS = 6;

async function boot() {
  if (!T) return fail("The 3D engine didn't load. Check your connection and reload.");
  // Start physics and the fonts used by procedural signs at the same time.
  const fonts = Promise.race([Promise.all(['16px "Press Start 2P"', '16px Silkscreen', '700 16px Silkscreen', '16px Tiny5', '16px Bungee', '700 16px "Barlow Condensed"', '600 16px "Barlow Condensed"'].map(f => document.fonts.load(f))).catch(() => {}), new Promise(r => setTimeout(r, 2000))]);
  try { await RAPIER.init(); } catch (e) { return fail('The physics engine could not start in this browser. Reload to try again.'); }
  await fonts;
  C.RAPIER = RAPIER;
  // renderer: low-res, vertex-lit materials: a lost PS2 game. (Edges are smoothed, multisampled: without it every thin
  // thing, a gate bar or a window frame, sparkles and flickers as it goes by.)
  const canvas = $('gl');
  const touchy = matchMedia('(pointer: coarse)').matches;
  C.touch = touchy; document.body.classList.toggle('touch', touchy);
  const options = { alpha: false, antialias: true, depth: true, stencil: true, powerPreference: touchy ? 'default' : 'high-performance' };
  const context = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
  if (!context) return fail('Trolley needs WebGL. Try opening it in an up-to-date browser with hardware acceleration enabled.');
  const renderer = C.renderer = new T.WebGLRenderer({ canvas, context, ...options });
  renderer.shadowMap.enabled = !touchy;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const camera = C.camera = new T.PerspectiveCamera(62, 1, 0.3, 4000);
  // The menus stand in the game: behind them, the world as the game has it (the trolley waiting in the car park, or the
  // run as it was paused), under a dark veil; on the trolleys screen a trolley turns on a stand in front of that
  // (layer 2, stageCam, its own two lights).
  // (the veil is light over the sky, so the day stays a bright one, and darker going down, where the lettering is)
  const veilCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), veil = new T.Scene();
  { const c = document.createElement('canvas'); c.width = 1; c.height = 64; const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(13,15,18,.1)'); grad.addColorStop(0.382, 'rgba(13,15,18,.3)'); grad.addColorStop(1, 'rgba(13,15,18,.55)'); g.fillStyle = grad; g.fillRect(0, 0, 1, 64);
    veil.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false }))); }
  const stageCam = new T.PerspectiveCamera(30, 1, 0.1, 60); stageCam.layers.set(2);
  const UP = 18 * Math.PI / 180; // (the stand is looked down on from this far above level)
  const SUN = new T.Vector3(0.55, 0.78, 0.3).normalize(), snapP = new T.Vector3();
  const shadowRadius = 32, shadowSize = 2048, TEX = 2 * shadowRadius / shadowSize;
  const LR = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), SUN).normalize();
  const LU = new T.Vector3().crossVectors(SUN, LR).normalize();
  buildTextures();
  const sharedTextures = new Set(Object.values(TX)), sharedMaterials = new Set(Object.values(mats()));
  let scene, contactShadow, releaseWorld;
  const staticBounds = [], box = new T.Box3();

  function disposeLevel() {
    if (!scene) return;
    C.select.releaseLevel();
    const geometries = new Set(), materials = new Set(), textures = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.isInstancedMesh) object.dispose();
      if (Array.isArray(object.material)) object.material.forEach(material => materials.add(material));
      else if (object.material) materials.add(object.material);
    });
    for (const material of materials) if (!sharedMaterials.has(material)) {
      for (const value of Object.values(material)) if (value?.isTexture && !sharedTextures.has(value)) textures.add(value);
      material.dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    for (const texture of textures) texture.dispose();
    C.lights.sun.shadow.map?.dispose();
    renderer.renderLists.dispose();
    C.events.free(); C.phys.free();
    C.colInfo.clear(); staticBounds.length = 0;
    releaseWorld?.(); releaseWorld = null;
    scene.clear(); scene = contactShadow = null;
    C.scene = C.world = C.props = C.shopping = C.fx = C.trolley = C.lights = C.events = C.phys = null;
  }

  // The stand the trolleys turn on in the menus: two lights set like the level's daylight, and a soft shadow on the
  // ground under the trolley. All of it on layer 2, so it is only ever seen by stageCam.
  function makeStage(scene, light) {
    const group = new T.Group(), hemi = new T.HemisphereLight(light.sky, light.gnd, light.hemi), sun = new T.DirectionalLight(light.sunC, light.sun);
    sun.position.set(-2.5, 5, 3.5); group.add(hemi, sun, sun.target);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(22,22,26,.32)'); r.addColorStop(0.55, 'rgba(22,22,26,.14)'); r.addColorStop(1, 'rgba(22,22,26,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const shadow = new T.Mesh(new T.PlaneGeometry(1.4, 1.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.004; group.add(shadow);
    group.traverse(o => o.layers.set(2)); group.userData.animated = true; scene.add(group); // (animated: never put away for being far off)
    return { group };
  }
  function assemble(level, builder) {
    const { light } = level;
    scene = C.scene = new T.Scene();
    scene.fog = new T.Fog(light.fog, light.near, light.far);
    const hemi = new T.HemisphereLight(light.sky, light.gnd, light.hemi);
    const sun = new T.DirectionalLight(light.sunC, light.sun); sun.castShadow = !touchy;
    sun.shadow.mapSize.setScalar(shadowSize);
    Object.assign(sun.shadow.camera, { left: -shadowRadius, right: shadowRadius, top: shadowRadius, bottom: -shadowRadius, near: 22, far: 198 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.camera.updateProjectionMatrix();
    sun.position.set(55, 78, 30);
    scene.add(hemi, sun, sun.target); C.lights = { hemi, sun };
    C.stage = makeStage(scene, light);
    C.phys = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    C.phys.timestep = DT; C.phys.numSolverIterations = 6;
    C.events = new RAPIER.EventQueue(true);
    releaseWorld = builder.release; C.time = 0;
    builder.build(scene);
    flushStatics(scene);
    const animated = new Set([C.world.sky, C.world.clouds, C.world.balloon, C.world.pigeons?.mesh, ...C.world.turbines, ...C.world.wobblers.map(w => w.obj)]);
    for (const object of scene.children) {
      if (object.isLight || object === sun.target || object.userData.animated) continue;
      if (!animated.has(object)) { object.updateMatrix(); object.matrixAutoUpdate = false; }
      if (object.userData.background || object === C.world.sky || object === C.world.clouds || object === C.world.water) continue;
      box.setFromObject(object);
      if (box.isEmpty()) continue;
      const bounds = box.getBoundingSphere(new T.Sphere());
      if (bounds.radius < 135) staticBounds.push({ object, bounds });
    }
    contactShadow = touchy ? makeContactShadow(scene) : null;
    C.fx = new FX(); C.props = new Props(); C.shopping = new Shopping();
    C.fx?.setScale(renderer.getDrawingBufferSize(bufferSize).y / (2 * Math.tan(camera.fov * Math.PI / 360)));
    C.phys.updateSceneQueries();
  }

  // Draw the whole level once, very small and out of sight, so that every model and picture in it is already on the
  // graphics card when the run starts. Left to itself each is sent the first time it comes into view, mid-run, and
  // on a phone that shows as a stutter all the way down the first run.
  function warm() {
    const hidden = [], culled = [];
    scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } if ((o.isMesh || o.isPoints) && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    const target = new T.WebGLRenderTarget(8, 8);
    try { renderer.setRenderTarget(target); renderer.render(scene, camera); } finally {
      renderer.setRenderTarget(null); target.dispose();
      for (const o of hidden) o.visible = false;
      for (const o of culled) o.frustumCulled = true;
    }
  }

  C.loadLevel = async (id, go = false) => {
    const game = C.game, level = LEVELS.find(option => option.id === id);
    if (!level || game.state === 'loading') return;
    if (scene && level === game.level) { game.toMenu('select'); return; }
    game.state = 'loading'; C.ui.show('loading'); $('loading').classList.remove('hidden');
    try {
      const builder = await level.load();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      disposeLevel();
      game.level = level; assemble(level, builder);
      // (any pictures the level is fetching, within reason: it is not worth holding the game for a slow one)
      if (C.world.loads?.length) await Promise.race([Promise.allSettled(C.world.loads), new Promise(resolve => setTimeout(resolve, 8000))]);
      acc = gameAcc = 0;
      if (go) game.startRun(); else game.toMenu('select'); // (go: straight into a run, with the trolley waiting in the car park)
      if (location.search.includes('fresh=')) { const q = new URLSearchParams(location.search); q.delete('fresh'); history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
      // (getting the shaders ready now saves a stutter later, but it is not worth failing the load over)
      try { if (!contextLost) { renderer.compile(scene, camera); warm(); } } catch (e) { console.warn('Shader warm-up skipped', e); }
      dirty = true;
    } catch (e) {
      console.error(e);
      disposeLevel(); game.level = null;
      // Most often this is the browser holding on to some of the files from a version of a few minutes ago while the
      // site sends the rest from this one, which do not fit together. So once, quietly, go back for all of it afresh.
      const q = new URLSearchParams(location.search);
      if (go && !q.has('fresh')) { q.set('fresh', Date.now().toString(36)); location.replace(location.pathname + '?' + q + location.hash); return; }
      return fail('The game could not load (' + String(e && e.message || e).slice(0, 140) + '). Reload to try again.');
    } finally {
      $('loading').classList.add('hidden');
    }
  };

  const offset = new T.Vector3(), view = new T.Frustum(), viewProjection = new T.Matrix4();
  let visibilityAge = 1;
  function updateVisibility(dt, snap) {
    visibilityAge += dt;
    if (!snap && visibilityAge < 0.1) return;
    visibilityAge = 0;
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // (how far things are drawn: far enough that, from the top of the roundabout down, everything to the bottom of the
    // hill is there already, rather than arriving bit by bit on the way down to Spendwells)
    // How far things are drawn. On a phone the top half of the hill, where the view runs the whole way down, is kept
    // light; from the roundabout on, everything to the bottom is drawn at once, rather than arriving bit by bit on
    // the way down to Spendwells.
    const W = C.world, pastRoundabout = W && W.raZ !== undefined && camera.position.z < W.raZ - 30; // (from its far side, where the view swings round to the hill below)
    // (a phone that is keeping up draws 520 m everywhere, so nothing arrives late on the way down; one that has had to
    // drop its resolution keeps the top half of the hill lighter, as before)
    const range = C.viewRange || (touchy ? (pastRoundabout || quality >= 0.94 ? 520 : 290) : 700);
    for (const { object, bounds } of staticBounds) {
      offset.subVectors(bounds.center, camera.position);
      object.visible = offset.lengthSq() < (55 + bounds.radius) ** 2 ||
        (offset.lengthSq() < (range + bounds.radius) ** 2 && view.intersectsSphere(bounds));
    }
  }
  C.audio = new Audio(); C.game = new Game();
  C.audio.muted = !!C.game.save.muted;
  C.input = new Input(); C.cam = new Cam(camera); C.hud = new HUD($('hud')); C.ui = new UI(); C.select = new Select();
  let width = 0, height = 0, pixelRatio = 0, quality = 1, frameTime = 16.7, qualityTime = 0, resizePending = false;
  let last = 0, acc = 0, gameAcc = 0, audioAcc = 0, contextLost = false, dirty = true, menuDt = 0, odd = false;
  C.pace = { frames: 0, time: 0, slow: 0 };
  const bufferSize = new T.Vector2(), roadPosition = {}, road = {}, audioState = {};
  function resize() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    // on a phone the thumb pads sit where thumbs are: well up from the bottom edge when it is held upright, a little in landscape
    const lift = C.touch ? Math.round(h > w ? Math.min(120, Math.max(56, h * 0.13)) : h * 0.05) : 0;
    if (lift !== C.padLift) { C.padLift = lift; document.documentElement.style.setProperty('--lift', lift + 'px'); dirty = true; }
    // (big enough for a thumb: about a fifth of the width of a phone held upright)
    const padSize = Math.round(Math.min(84, Math.max(60, w >= 560 ? h * 0.17 : w * 0.19)));
    if (padSize !== C.padSize) { C.padSize = padSize; document.documentElement.style.setProperty('--pad', padSize + 'px'); dirty = true; }
    const maxRatio = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt((touchy ? 550000 : 1600000) / (w * h)));
    const ratio = maxRatio * quality;
    if (w === width && h === height && ratio === pixelRatio) return;
    if (w !== width || h !== height) {
      C.hud.resize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    width = w; height = h; pixelRatio = ratio; dirty = true;
    renderer.setDrawingBufferSize(w, h, ratio);
    C.fx?.setScale(renderer.getDrawingBufferSize(bufferSize).y / (2 * Math.tan(camera.fov * Math.PI / 360)));
  }
  resize();
  const scheduleResize = () => { resizePending = true; };
  addEventListener('resize', scheduleResize);
  window.visualViewport?.addEventListener('resize', scheduleResize);
  document.addEventListener('visibilitychange', () => { last = 0; });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); contextLost = true; C.ui.pause();
    const error = $('err'); error.textContent = 'Graphics paused. Waiting for the browser to recover…'; error.classList.remove('hidden');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false; dirty = true; last = 0; $('err').classList.add('hidden');
  });
  // One frame. The next one is booked before anything else happens, so whatever goes wrong in this one, the game goes on.
  function loop(now) {
    requestAnimationFrame(loop);
    if (pace(now)) return;
    try { frame(now); troubles = 0; } catch (e) { trouble(e); }
  }
  // A steady pace. Screens that refresh 120 times a second ask for a frame every 8 ms, and a phone that can only
  // sometimes manage that gives an uneven picture, which looks worse than a steady 60. So the time between the
  // screen's calls is watched, and if too many frames in a run are arriving late, every other call is passed up
  // for the rest of the visit. (true: pass this one up)
  const tempo = { last: 0, period: 16.7, n: 0, late: 0, bad: 0, half: false, ran: 0 };
  function pace(now) {
    const gap = tempo.last ? now - tempo.last : 0; tempo.last = now;
    if (tempo.half) { if (now - tempo.ran < tempo.period * 1.5) return true; tempo.ran = now; return false; } // (by the clock, not by counting: a slow frame has already cost a call)
    const game = C.game;
    if (!gap || gap > 250 || !game || game.state !== 'run' || game.paused || document.hidden) { tempo.n = tempo.late = 0; return false; }
    // the screen's own beat is the shortest gap that keeps turning up
    if (gap < tempo.period) tempo.period += (gap - tempo.period) * 0.2; else if (gap < tempo.period * 1.25) tempo.period += (gap - tempo.period) * 0.02;
    if (tempo.period > 10.5) { tempo.n = tempo.late = 0; return false; } // an ordinary screen: nothing to decide
    tempo.n++; if (gap > tempo.period * 1.6) tempo.late++;
    if (tempo.n >= 240) { tempo.bad = tempo.late > 14 ? tempo.bad + 1 : 0; tempo.n = tempo.late = 0; if (tempo.bad >= 2) tempo.half = true; }
    return false;
  }
  function frame(now) {
    const elapsed = last ? (now - last) / 1000 : 0; last = now;
    if (contextLost || document.hidden || frozen) return;
    if (resizePending) { resizePending = false; resize(); }
    const dt = Math.min(MAX_STEPS * DT, elapsed);
    step(dt);
    const game = C.game;
    if (elapsed > 0 && game.state === 'run' && !game.paused) {
      C.pace.frames++; C.pace.time += elapsed; if (elapsed > 0.034) C.pace.slow++; // (shown on the pause screen: frames a second this run)
      frameTime += (Math.min(70, elapsed * 1000) - frameTime) * Math.min(1, dt * 3);
      qualityTime += dt;
      if (qualityTime >= 4) {
        let next = quality;
        if (frameTime > 24) next = Math.max(0.68, quality - 0.12);
        else if (frameTime < 17.5 && qualityTime >= 10) next = Math.min(1, quality + 0.06);
        if (next !== quality) { quality = next; qualityTime = 0; scheduleResize(); }
      }
    } else { qualityTime = 0; frameTime = 16.7; }
    if (!skipRender && scene && game.state !== 'loading') {
      if (C.ui.backdrop()) { menuDt += dt; if ((odd = !odd) || dirty) { renderMenu(menuDt); menuDt = 0; dirty = false; } }
      else { render(dt); dirty = false; }
    }
    if (C.trolley) updateAudio(dt);
    heartbeat(elapsed);
  }
  // ---- when things go wrong ----
  // A frame that throws says so in a line at the top of the screen and is remembered for the next visit; if it goes
  // on throwing, the trolley is stood back up where it last was, and after that the run is started again.
  const store = { get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }, set(key, value) { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch (e) {} } };
  const ALIVE = 'trolley-alive', TRIPPED = 'trolley-tripped';
  let troubles = 0, noteTimer = 0, beat = 0, alive = false;
  function whereNow() {
    try {
      const g = C.game, tr = C.trolley, p = tr.pos(), L = C.world.locate(p.x, p.z, {});
      return `${g.level.name}, ${Math.round(L.s)} m, ${Math.round(tr.speed() * 2.237)} mph${tr.nWheels === 0 ? ', in the air' : ''}${tr.slide ? ', skidding' : ''}${tr.submerged ? ', in the water' : ''}, ${new Date().toTimeString().slice(0, 5)}`;
    } catch (e) { return C.game?.state || 'starting'; }
  }
  function note(text, ms = 7000) { const el = $('note'); el.textContent = text; el.classList.remove('hidden'); clearTimeout(noteTimer); noteTimer = setTimeout(() => el.classList.add('hidden'), ms); }
  function trouble(e) {
    const message = String(e && e.message || e).slice(0, 140);
    if (troubles++ === 0) { console.error(e); note('Something tripped: ' + message); store.set(TRIPPED, `${message} (${whereNow()})`); }
    if (troubles === 90) { try { C.trolley?.recover(); } catch (x) {} }
    if (troubles === 300) { troubles = 1; try { C.game.startRun(); } catch (x) {} }
  }
  // While a run is on, a note of where it has got to is kept and thrown away again whenever the page goes away in the
  // ordinary way. If it is still there at the next visit, the last one ended without warning, and the title says where.
  function heartbeat(elapsed) {
    const g = C.game, on = (g.state === 'run' || g.state === 'push') && !g.paused && !!C.trolley;
    if (!on) { if (alive) calm(); return; }
    if ((beat -= elapsed) > 0) return;
    beat = 2; alive = true; store.set(ALIVE, whereNow());
  }
  function calm() { alive = false; beat = 0; store.set(ALIVE, null); }
  addEventListener('pagehide', calm);
  document.addEventListener('visibilitychange', () => { if (document.hidden) calm(); });
  { const stopped = store.get(ALIVE), tripped = store.get(TRIPPED); store.set(ALIVE, null); store.set(TRIPPED, null);
    const words = [stopped && 'Last time it stopped without warning: ' + stopped, tripped && 'Last error: ' + tripped].filter(Boolean).join(' · ');
    if (words && /[?&]debug\b/.test(location.search)) { const el = $('lastWords'); el.textContent = words; el.classList.remove('hidden'); } }
  // ---- the phone's back gesture ----
  // A thumb sliding in from the side of the screen is "back" to the phone, and that used to throw the player out of
  // the game in the middle of a run. While a run is on there is now a spare page of history for it to use up, and
  // going back pauses the game instead. (From a menu it leaves as it always did.)
  let spare = false;
  const bookSpare = () => {
    const s = C.game.state;
    if (!C.gate && !spare && (s === 'select' || s === 'push' || s === 'run')) { try { history.pushState({ trolley: 1 }, ''); spare = true; } catch (e) {} }
  };
  for (const event of ['pointerup', 'click', 'keyup']) addEventListener(event, bookSpare, true);
  addEventListener('popstate', () => {
    if (!spare) return; spare = false;
    const s = C.game.state;
    if (s === 'push' || s === 'run') C.ui.pause(); else history.back();
  });
  function step(dtR) {
    const game = C.game;
    if (!scene || game.paused || game.state === 'loading') return;
    if (game.state === 'select') {
      C.props.update(dtR, C.time, false);
      return;
    }

    game.slowmo = Math.max(0, game.slowmo - dtR);
    acc = Math.min(MAX_STEPS * DT, acc + dtR * (game.slowmo > 0 ? 0.35 : 1));
    for (let i = 0; i < MAX_STEPS && acc >= DT; i++) {
      C.props.stepBus(DT);
      C.trolley.step(DT, C.input.sample(), C.time);
      stepPhysics();
      C.trolley.post();
      game.processEvents();
      C.time += DT; acc -= DT; gameAcc += DT;
      if (gameAcc >= GAME_DT) {
        gameAcc = 0;
        C.shopping.update(GAME_DT, game.state === 'run' || game.state === 'push');
        C.props.update(GAME_DT, C.time, true);
        C.world.update?.(GAME_DT, C.time);
        game.update(GAME_DT, C.time);
      }
    }
    C.fx.update(dtR * (game.slowmo > 0 ? 0.35 : 1));
  }
  function stepPhysics() {
    const phys = C.phys;
    // The wheel, camera and ground-shadow rays only see GROUND. The bus is
    // its sole moving collider. Keep the query tree current near Station Road.
    if (C.props.bus && Math.abs(C.trolley.currentPosition.z - C.props.bus.z) < 28) {
      phys.step(C.events);
      return;
    }
    phys.physicsPipeline.step(phys.gravity, phys.integrationParameters, phys.islands, phys.broadPhase,
      phys.narrowPhase, phys.bodies, phys.colliders, phys.impulseJoints, phys.multibodyJoints, phys.ccdSolver, C.events);
  }
  let skipRender = false, frozen = false; // (frozen: the tests step the game themselves)
  function render(dtR) {
    if (!scene || !C.trolley) return;
    const tr = C.trolley, game = C.game;
    const frozen = game.paused;
    const drawDt = frozen ? 0 : dtR;
    const snap = camera.userData.snap;
    const blend = snap ? 1 : acc / DT;
    tr.sync(drawDt * (game.slowmo > 0 ? 0.35 : 1), blend);
    C.cam.update(drawDt);
    stepDoors(drawDt);
    updateVisibility(drawDt, snap || skipRender);
    C.props.sync(drawDt);
    C.shopping.sync();
    if (contactShadow) contactShadow(tr.vis.root, false, tr.submerged);
    else {
      const { sun } = C.lights;
      const p = tr.vis.root.position;
      const a = Math.round(p.dot(LR) / TEX) * TEX, b = Math.round(p.dot(LU) / TEX) * TEX, c = p.dot(SUN);
      snapP.copy(LR).multiplyScalar(a).addScaledVector(LU, b).addScaledVector(SUN, c);
      sun.position.copy(snapP).addScaledVector(SUN, 120); sun.target.position.copy(snapP);
    }
    const W = C.world;
    W.sky.position.copy(camera.position);
    W.clouds.position.set(camera.position.x * 0.9, 0, camera.position.z * 0.9);
    W.clouds.rotation.y += drawDt * 0.002;
    if (W.water?.material.map) W.water.material.map.offset.x += drawDt * 0.01;
    for (const t of W.turbines) t.rotation.z += drawDt * 0.9;
    if (W.snowman) W.snowman.rotation.z = 0.05 * Math.sin(C.time * 1.9); // (an inflatable, in a breeze)
    if (W.fairyLights) for (const m of W.fairyLights) m.visible = Math.sin(C.time * 3 + m.userData.phase * 2.1) > -0.45;
    if (W.balloon) { const t = C.time; W.balloon.position.set(150 + 30 * Math.sin(t * 0.02), 115 + 6 * Math.sin(t * 0.09), -330 + 25 * Math.cos(t * 0.013)); W.balloon.rotation.y = t * 0.05; }
    renderer.render(scene, camera);
    C.hud.draw(dtR);
    { const tr = C.trolley, g = C.game, on = !!tr && (g.state === 'run' || g.state === 'push') && !g.paused; C.ui.flipPads(on && g.state === 'run' && tr.flipOpen);
      C.ui.pushPad(on && tr.mode === 'ride' && tr.pushDead); C.ui.awayPads(!!tr && !!tr.parking); }
  }
  // A menu's picture: the game, veiled, and on the trolleys screen the trolley on its stand in front, placed in the
  // space the page leaves for it (#selStage) and sized to fill it.
  function renderMenu(dt) {
    render(dt);
    renderer.autoClear = false; renderer.render(veil, veilCam); renderer.autoClear = true;
    if (C.select.open) {
      C.select.update(dt);
      const r = $('selStage').getBoundingClientRect(), w = innerWidth, h = innerHeight, size = Math.max(64, Math.min(r.width, r.height));
      // (far enough back that a trolley, about 1.4 m across whichever way it faces, fills nine tenths of the space)
      const d = h * 1.4 / (0.9 * size * 2 * Math.tan(stageCam.fov * Math.PI / 360));
      stageCam.position.set(0, 0.5 + d * Math.sin(UP), d * Math.cos(UP)); stageCam.lookAt(0, 0.5, 0);
      stageCam.aspect = w / h; stageCam.setViewOffset(w, h, w / 2 - (r.left + r.width / 2), h / 2 - (r.top + r.height / 2), w, h);
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, stageCam); renderer.autoClear = true;
    }
  }
  function updateAudio(dt) {
    if (!C.audio.ok || !C.trolley) return;
    audioAcc += dt;
    if (audioAcc >= 1 / 30) {
      const tr = C.trolley, game = C.game, p = tr.vis.root.position, W = C.world;
      // (the trolley is heard only in a run, once it has been pushed: not behind a menu, nor waiting at the top)
      const active = !C.gate && !game.paused && (game.state === 'run' || game.state === 'over' || (game.state === 'push' && tr.speed() > 0.3));
      let bump = 0;
      for (const wheel of tr.wheels) if (wheel.contact) bump += Math.abs(wheel.comp - 0.01) * 20;
      const L = active ? W.locate(p.x, p.z, roadPosition) : roadPosition;
      const surface = active && Math.abs(L.d) > W.roadAt(L.s, road).w ? 'pave' : 'road';
      audioState.active = active;
      audioState.speed = active ? tr.speed() : 0;
      audioState.air = tr.nWheels === 0;
      audioState.wheels = tr.nWheels;
      audioState.bump = Math.min(1, bump);
      audioState.wet = tr.submerged;
      audioState.surface = surface;
      audioState.squeak = tr.key === 'pensioner' ? 0.6 : 0;
      audioState.slide = active && tr.slide ? Math.min(1, tr.slide.side / 0.7) : 0;
      audioState.paused = game.paused;
      C.audio.update(audioAcc, audioState);
      audioAcc = 0;
    }
  }
  requestAnimationFrame(loop);
  // sound can only start once the page has been touched or a key pressed: the first touch or key starts it
  // (sound may only start on a user's gesture; on a phone a touch counts only as it lifts, so those are listened for too)
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchstart', 'touchend']) addEventListener(type, () => C.audio.init(), { capture: true, passive: true });
  C.booting = C.loadLevel('grumbleton', true);
  // Expose automation tools only when explicitly enabled.
  if (!new URLSearchParams(window.location.search).has('debug')) return;
  window.__trolley = {
    get: () => { const tr = C.trolley; if (!tr) return { state: C.game.state }; const p = tr.pos(), v = tr.vel(), L = C.world.locate(p.x, p.z, {}); return { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, speed: tr.speed(), mph: tr.speed() * 2.237, s: L.s, d: L.d, up: tr.up, wheels: tr.nWheels, touching: tr.touching, state: C.game.state, score: C.game.run.score + C.game.run.taskPts, combo: C.game.combo.list.map(e => e.name), mult: C.game.combo.mult, basket: C.shopping.inBasket().length, end: C.game.run.end, msgs: C.game.msgs.map(m => m.text), air: tr.airT, time: C.game.run.time }; },
    keys: k => { if (C.gate) { C.gate = false; C.armed = true; $('tap').classList.add('hidden'); C.ui.refreshTouch(); } for (const n of ['push', 'brake', 'left', 'right']) C.input.k[n] = !!(k && k[n]); if (k && k.hop) C.input.hopQ = true; if (k && k.tap) C.input.pushQ = true; }, // (the tools are through the gate)
    start: () => C.game.startRun(),
    load: async id => { await C.booting; return C.loadLevel(id); }, // (after the first load, which the page does by itself)
    place: (s, d, yawOff = 0, h = 0.6) => { const tr = C.trolley, R = C.world.roadAt(s, {}), P = C.world.P(s, d); tr.reset({ x: P.x, y: P.y + h, z: P.z, yaw: -R.th + yawOff }); C.camera.userData.snap = true; },
    placeXZ: (x, z, yaw = 0, h = 0.6) => { C.trolley.reset({ x, y: C.world.groundY(x, z) + h, z, yaw }); C.camera.userData.snap = true; },
    vel: (vx, vy, vz) => C.trolley.body.setLinvel({ x: vx, y: vy, z: vz }, true),
    sim: (sec, k) => { window.__trolley.keys(k || {}); const n = Math.round(sec * 60); for (let i = 0; i < n; i++) step(1 / 60); return window.__trolley.get(); },
    render: on => { skipRender = !on; },
    freeze: on => { frozen = on; },
    frame: () => render(1 / 60),
    world: () => C.world, C,
  };
}
boot().catch(e => { console.error(e); fail('Something went wrong starting the game: ' + (e && e.message || e)); });
