import { C } from './core.js?v=glass1';
import { fmt } from './util.js?v=glass1';
import { NAME_MAX, cleanName, getBoard, nameProblem, readPlayer, runId, savePlayer } from './leaderboard.js?v=glass1';
const $ = id => document.getElementById(id);
const NOTE = '<svg class="px" viewBox="0 0 8 9" width="16" height="18" aria-hidden="true"><path d="M3 0h3v1h-3zM3 1h1v1h-1zM5 1h2v1h-2zM3 2h1v1h-1zM6 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM1 5h3v1h-3zM0 6h4v1h-4zM0 7h4v1h-4zM1 8h2v1h-2z"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// what the receipt says when a run ends without the trolley going back
const OVER = { crash: 'Unexpected item in bagging area', void: 'Unexpected item in bagging area', pond: 'Trolley found in river', stopped: 'Trolley gave up' };
// the screens that stand on the sky instead of the street (and the menu, which does whenever it is up: see backdrop)
const MENUS = new Set(['pause', 'select']);
// two columns, and room for the top ten (one column, or not much height: the top five)
const ROOMY = matchMedia('(min-aspect-ratio: 5/4) and (min-height: 640px)');

// The menus. Every one is ink lettering on the sky.
//
//   MENU ── START ─────────────── a run ── PAUSE: RESUME · RESTART · MENU
//     │                              └── its end: back to the MENU, the run on the receipt
//     └── TROLLEYS: START · MENU
//
// The menu always has the high scores on it, as a till receipt; after a run, the run is at the top of it, and the
// player's place is picked out.
export class UI {
  constructor() {
    this.cur = null;
    this.saved = readPlayer(); // (the name and key kept in this browser, or null)
    this.player = null; // who this visit's runs go up as (null: no one)
    this.ranked = !/[?&](debug|all)\b/.test(location.search);
    this.last = null; // the run just played, for the receipt: { end, time, total, newBest, best, unlocked, run, posted }
    this.seen = null; // the high scores as last fetched, kept for a minute (so a busy board isn't asked every time the menu comes up)
    $('playerName').maxLength = NAME_MAX;
    const on = (id, f) => $(id).addEventListener('click', () => { C.audio.init(); f(); });
    $('playerForm').addEventListener('submit', e => { e.preventDefault(); this.start(); });
    $('playerName').addEventListener('input', () => this.problem($('playerError'), ''));
    on('bStartTrolleys', () => { if (this.takeName()) this.leaveMenu(() => this.trolleys(), false); });
    on('bPost', () => this.post());
    on('bRestart', () => C.game.startRun());
    for (const id of ['bPauseMenu', 'bSelMenu']) on(id, () => this.menu());
    on('bResume', () => this.resume());
    on('bMute', () => this.toggleMute());
    $('bPause').addEventListener('click', () => this.pause());
    $('menuReceipt').addEventListener('click', e => { if (e.target.closest('[data-retry]')) this.loadBoard(); });
    this.setMuteBtn();
  }
  // true while a menu is up: the game draws the sky behind it instead of the street
  backdrop() { return !!C.gate || MENUS.has(this.cur); }
  show(name) {
    this.cur = name;
    for (const screen of MENUS) $(screen).classList.toggle('hidden', name !== screen);
    $('tap').classList.toggle('hidden', !C.gate || name !== 'hud');
    $('hudBtns').classList.toggle('hidden', name !== 'hud' || !!C.gate);
    this.refreshTouch();
    if (name === 'select') { C.select.show(); C.audio.menuMusic(); }
    const screen = this.screen();
    if (screen) this.primary(screen)?.focus({ preventScroll: true });
    else $('gl').focus({ preventScroll: true });
  }
  screen() { return MENUS.has(this.cur) ? $(this.cur) : C.gate ? $('tap') : null; }
  // the choices on a screen, top to bottom, that the keys go between (not the name box, which takes the letters)
  choices(screen) { return [...screen.querySelectorAll('.opt:not(.arrow)')].filter(el => el.offsetParent); }
  // the one a key or a tap takes if none has been picked: the first of the main ones (START, mostly)
  primary(screen) { return screen.querySelector('.mOpts .opt:not(.arrow):not(.off)') || this.choices(screen)[0]; }
  // where the gold name goes on the menu, while it is up (the HUD draws it there, turning)
  logoRect() {
    if (!C.gate || this.cur !== 'hud') return null;
    const r = $('menuLogo').getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null;
  }
  trolleys() { C.audio.sfx('click'); C.game.toMenu('select'); }
  // MENU: the run is let go, and the menu comes up over a trolley waiting at the top of the hill
  menu() { C.armed = false; C.game.startRun(); }
  // the end of a run: the menu, with the run on its receipt
  home(last) { this.last = last; this.menu(); }

  // ---- the menu ----
  // The first run of a visit waits here, and so does every MENU and every end of a run. The name from last time is
  // filled in. The tap on START (or any choice) is also what lets the sound start.
  gate() {
    C.gate = true;
    const input = $('playerName');
    input.value = this.saved?.name ?? '';
    this.problem($('playerError'), '', input);
    this.show('hud');
    C.audio.menuMusic();
    this.receipt();
  }
  start() { if (this.takeName()) this.leaveMenu(() => this.show('hud')); }
  // the name in the box, checked and kept (blank is fine: the runs just don't go up). false if it won't do.
  takeName() {
    const input = $('playerName'), name = cleanName(input.value), problem = name && nameProblem(name);
    if (problem) { this.problem($('playerError'), problem, input); return false; }
    this.saved = savePlayer(name, this.saved);
    this.player = name ? this.saved : null;
    input.blur(); return true;
  }
  // (music: the run's song from its first bar; not for the trolleys, which keep the menu's)
  leaveMenu(then, music = true) {
    C.gate = false; C.armed = true; this.last = null;
    C.input.release(); C.audio.init(); if (music) C.audio.fromTheTop();
    then();
  }
  problem(el, text, input) {
    el.textContent = text; el.classList.toggle('hidden', !text);
    if (!input) return;
    if (text) { input.setAttribute('aria-invalid', 'true'); input.focus({ preventScroll: true }); } else input.removeAttribute('aria-invalid');
  }
  refreshTouch() { $('touch').classList.toggle('hidden', !(C.touch && this.cur === 'hud' && !C.gate)); }
  // In the air the push and stop pads are the flip buttons, and they say so until the ground is too close to use them.
  flipPads(on) {
    if (on === this.flipOn) return; this.flipOn = on;
    const push = $('tG'), stop = $('tB'); push.textContent = on ? 'FRONT' : 'PUSH'; stop.textContent = on ? 'BACK' : 'STOP';
    push.classList.toggle('flip', on); stop.classList.toggle('flip', on);
  }
  // The push pad goes dim while PUSH has nothing left to give (flat out).
  pushPad(spent) { if (spent === this.padSpent) return; this.padSpent = spent; $('tG').classList.toggle('spent', spent); }
  // (the thumb pads stand aside while the trolley is being put away: there is nothing for them to do)
  awayPads(on) { if (on === this.padsAway) return; this.padsAway = on; $('touch').classList.toggle('away', on); }

  // ---- pause ----
  // This run's challenges, ticked as they are done (with how far along the counted ones are), and the controls.
  challengesHTML(R) {
    const level = C.game.level, got = level.shopping.filter(k => R.got[k]).length;
    const counts = { list: [got, level.shopping.length], cones: [Math.min(R.goalCounts.cones || 0, 10), 10] };
    const rows = level.goals.map(goal => {
      const done = !!R.done[goal.id], c = counts[goal.id];
      const right = done ? '' : c && c[0] ? `${c[0]}/${c[1]}` : '+' + fmt(goal.pts);
      return `<li${done ? ' class="done"' : ''}><span>${esc(goal.label)}</span>${right ? `<small>${right}</small>` : ''}</li>`;
    });
    return `<section><h3>This run</h3><ul class="ticks">${rows.join('')}</ul></section>`;
  }
  howHTML() {
    const [push, stop, hop, arrow, both] = C.touch ? ['PUSH', 'STOP', 'HOP', 'an arrow', 'Left then right'] : ['W', 'S', 'Space', 'A or D', 'A then D'];
    return `<section class="how"><h3>How to play</h3>
      <p><b>${push}</b>: hold it to go faster.</p>
      <p><b>${stop}</b> and ${arrow} at speed: powerslide.</p>
      <p><b>${hop}</b>, then hold ${arrow}: spin. In the air, ${push} or ${stop} flips it.</p>
      <p>${both}, quickly: up on two wheels.</p></section>`;
  }
  pause() {
    const G = C.game; if (C.gate || !(G.state === 'run' || G.state === 'push') || G.paused) return;
    G.paused = true; C.input.release(); C.audio.alarm(false);
    $('pauseList').innerHTML = this.challengesHTML(G.run) + this.howHTML();
    this.show('pause');
  }
  resume() {
    C.game.paused = false;
    C.input.release();
    C.props.refreshAlarm();
    this.show('hud');
  }
  toggleMute() { const S = C.game.save; S.muted = !S.muted; C.game.persist(); C.audio.setMuted(S.muted); this.setMuteBtn(); }
  setMuteBtn() { const m = C.game && C.game.save.muted; $('bMute').setAttribute('aria-pressed', String(!!m)); $('bMute').innerHTML = m ? '×' : NOTE; }

  // ---- the high scores ----
  // The receipt on the menu: HIGH SCORES, the run just played if there was one (how long the trolley took to go back
  // and what it scored, or why it didn't score), then the table. A run with a name goes up by itself; one without
  // can be put up from the name box (POST).
  receipt() {
    const L = this.last, el = $('menuReceipt');
    // (one id for the run, made once, so however many times it is sent it only goes up once)
    if (L?.end === 'returned' && !L.run && this.ranked && L.total > 0) L.run = { score: L.total, seconds: Math.round(L.time * 10) / 10, runId: runId() };
    let run = '';
    if (L?.end === 'returned') {
      run = `<hr><dl><div><dt>${L.wrongShop ? 'Left at Harrisons after' : 'Trolley returned in'}</dt><dd>${clock(L.time)}</dd></div></dl>
        <dl class="total"><div><dt>SCORE</dt><dd>${fmt(L.total)}</dd></div></dl>
        <p class="rbest${L.newBest ? ' new' : ''}">${L.newBest ? 'New best' : 'Your best ' + fmt(L.best)}</p>
        ${L.unlocked.length ? `<div class="stamps">${L.unlocked.map(name => `<p class="stamp">${esc(name)} unlocked</p>`).join('')}</div>` : ''}`;
    } else if (L) run = `<hr><div class="stamps"><p class="stamp">${esc(OVER[L.end] || 'Run over')}</p></div><p class="status">No score this time.</p>`;
    el.innerHTML = `<p class="rTitle">HIGH SCORES</p>${run}<div class="status" data-status role="status"></div><hr><div data-ranks></div>`;
    el.scrollTop = 0;
    this.loadBoard();
  }
  // POST: the run just played goes up under the name in the box
  post() {
    const input = $('playerName'), name = cleanName(input.value), problem = nameProblem(name);
    if (problem) return this.problem($('playerError'), problem, input);
    this.saved = savePlayer(name, this.saved); this.player = this.saved; input.blur();
    this.loadBoard();
  }
  // The table on the receipt, after posting the run just played if it is to go up and hasn't yet.
  async loadBoard() {
    const el = $('menuReceipt'), ranks = el.querySelector('[data-ranks]'), status = el.querySelector('[data-status]'), L = this.last;
    const pending = L?.run && !L.posted ? L.run : null, post = pending && this.player ? pending : null, say = html => { status.innerHTML = html; };
    $('bPost').classList.add('hidden');
    say(post ? 'Posting…' : 'Getting the high scores…');
    try {
      const top = ROOMY.matches ? 10 : 5, key = `${this.player?.name ?? ''}|${top}`, fresh = !post && this.seen?.key === key && performance.now() - this.seen.at < 60000;
      const entries = fresh ? this.seen.entries : await getBoard(this.player, post, top);
      if (!fresh) this.seen = { key, at: performance.now(), entries };
      if (!ranks.isConnected) return;
      if (post) L.posted = true;
      let last = 0;
      ranks.innerHTML = entries.length ? `<table>${entries.map(e => {
        const gap = e.rank > last + 1 ? '<tr class="gap"><td></td><td>…</td><td></td></tr>' : ''; last = e.rank;
        return `${gap}<tr${e.yours ? ' class="yours"' : ''}><td>${e.rank}</td><td>${esc(e.username)}</td><td>${fmt(e.score)}</td></tr>`;
      }).join('')}</table>` : '';
      // (the player's own row is picked out in the table, so there is nothing to say about it)
      if (pending && !this.player) { say('Type your name and press POST to put this score up.'); $('bPost').classList.remove('hidden'); }
      else if (!entries.length) say('No scores yet. Be the first.');
      else if (L?.end === 'returned' && !this.ranked) say('Practice run: not posted.');
      else say('');
    } catch (error) {
      if (!ranks.isConnected) return;
      if (error.code === 'invalid_name' && pending) { say(''); $('bPost').classList.remove('hidden'); this.problem($('playerError'), error.message, $('playerName')); return; }
      say(esc(error.message) + (error.code === 'invalid_score' ? '' : ' <button type="button" class="linkBtn" data-retry>Try again</button>'));
    }
  }

  // ---- keys in a menu ----
  // Up and down (or W and S) go between the choices, Enter or Space takes one; left and right (A and D) look through
  // the trolleys; Escape goes back. R is another go and T the trolleys, as in a run. (true: the key was used here)
  key(e) {
    const screen = this.screen(); if (!screen) return false;
    const G = C.game, code = e.code, up = code === 'ArrowUp' || code === 'KeyW', down = code === 'ArrowDown' || code === 'KeyS';
    if (e.target?.tagName === 'INPUT') { // (typing a name: only the arrows leave the box)
      if (!(up || down) || code === 'KeyW' || code === 'KeyS') return code !== 'Escape' ? false : (e.target.blur(), true);
    }
    if (up || down) {
      const opts = this.choices(screen), at = opts.indexOf(document.activeElement), d = up ? -1 : 1;
      opts[at < 0 ? (d > 0 ? 0 : opts.length - 1) : (at + d + opts.length) % opts.length]?.focus();
      e.preventDefault(); return true;
    }
    if (e.repeat) return true;
    if (this.cur === 'select' && (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD')) {
      C.select.step(code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1); e.preventDefault(); return true;
    }
    if (code === 'Escape' || (code === 'KeyP' && G.paused)) {
      e.preventDefault();
      if (G.paused) this.resume(); else if (this.cur === 'select') this.menu();
      return true;
    }
    if (code === 'KeyR' && (G.paused || C.gate)) { e.preventDefault(); if (G.paused) G.startRun(); else this.start(); return true; }
    if (code === 'KeyT' && C.gate) { e.preventDefault(); $('bStartTrolleys').click(); return true; }
    if (code === 'KeyM') { this.toggleMute(); return true; }
    if ((code === 'Enter' || code === 'Space') && !screen.contains(document.activeElement)) { this.primary(screen)?.click(); e.preventDefault(); }
    return true; // (anything else is the browser's: Enter or Space presses the choice that has the focus)
  }
}
