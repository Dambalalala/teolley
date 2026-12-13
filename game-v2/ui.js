import { C } from './core.js?v=menus6';
import { fmt } from './util.js?v=menus6';
import { cleanName, getBoard, nameProblem, readPlayer, runId, savePlayer } from './leaderboard.js?v=menus6';
const $ = id => document.getElementById(id);
const NOTE = '<svg class="px" viewBox="0 0 8 9" width="16" height="18" aria-hidden="true"><path d="M3 0h3v1h-3zM3 1h1v1h-1zM5 1h2v1h-2zM3 2h1v1h-1zM6 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM1 5h3v1h-3zM0 6h4v1h-4zM0 7h4v1h-4zM1 8h2v1h-2z"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// what the card says when a run ends without the trolley going back
const OVER = { crash: 'Unexpected item in bagging area', void: 'Unexpected item in bagging area', pond: 'Trolley found in river', stopped: 'Trolley gave up' };
// the screens that stand on the sky rather than over the street (the title is the other one: see backdrop)
const MENUS = new Set(['pause', 'over', 'results', 'select', 'board']);

// The menus. Every one is ink lettering on the sky.
//
//   TITLE ── START ──────────────────── a run ── PAUSE: RESUME · RESTART · MENU
//     ├─ TROLLEYS: START · MENU              └── its end: AGAIN · TROLLEYS · MENU
//     └─ SCOREBOARD: BACK                        (with the receipt and the board, if the trolley went back)
export class UI {
  constructor() {
    this.cur = null;
    this.saved = readPlayer(); // (the name and key kept in this browser, or null)
    this.player = null; // who this visit's runs go on the board as (null: no one)
    this.ranked = !/[?&](debug|all)\b/.test(location.search);
    const on = (id, f) => $(id).addEventListener('click', () => { C.audio.init(); f(); });
    $('playerForm').addEventListener('submit', e => { e.preventDefault(); if (this.takeName()) this.leaveTitle(() => this.show('hud')); });
    $('playerName').addEventListener('input', () => this.problem($('playerError'), ''));
    on('bStartTrolleys', () => { if (this.takeName()) this.leaveTitle(() => this.trolleys()); });
    on('bStartBoard', () => { if (this.takeName()) this.scoreboard(); });
    on('bBoardBack', () => this.show('hud'));
    for (const id of ['bAgain', 'bOverAgain', 'bRestart']) on(id, () => C.game.startRun());
    for (const id of ['bTrolleys', 'bOverTrolleys']) on(id, () => this.trolleys());
    for (const id of ['bResMenu', 'bOverMenu', 'bPauseMenu', 'bSelMenu']) on(id, () => this.menu());
    on('bResume', () => this.resume());
    on('bMute', () => this.toggleMute());
    $('bPause').addEventListener('click', () => this.pause());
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
    if (name === 'select') C.select.show();
    const screen = this.screen();
    if (screen) this.choices(screen)[0]?.focus({ preventScroll: true }); else $('gl').focus({ preventScroll: true });
  }
  screen() { return MENUS.has(this.cur) ? $(this.cur) : C.gate ? $('tap') : null; }
  // the choices on a screen, top to bottom, that the keys go between (not the name box, which takes the letters, nor
  // anything on a receipt: those are for clicking)
  choices(screen) { return [...screen.querySelectorAll('.opt:not(.arrow)')].filter(el => el.offsetParent && !el.closest('.receipt')); }
  trolleys() { C.audio.sfx('click'); C.game.toMenu('select'); }
  // MENU: the run is let go, and the title comes up over a trolley waiting at the top of the hill
  menu() { C.armed = false; C.game.startRun(); }

  // ---- the title ----
  // The first run of a visit waits here, and so does every MENU. The name from last time is filled in. The tap on
  // START (or any choice) is also what lets the sound start.
  gate() {
    C.gate = true;
    const input = $('playerName');
    input.value = this.saved?.name ?? '';
    this.problem($('playerError'), '', input);
    this.show('hud');
    this.topScore();
  }
  // the name in the box, checked and kept (blank is fine: the runs just aren't posted). false if it won't do.
  takeName() {
    const input = $('playerName'), name = cleanName(input.value), problem = name && nameProblem(name);
    if (problem) { this.problem($('playerError'), problem, input); return false; }
    this.saved = savePlayer(name, this.saved);
    this.player = name ? this.saved : null;
    input.blur(); return true;
  }
  leaveTitle(then) {
    C.gate = false; C.armed = true;
    C.input.release(); C.audio.init(); C.audio.fromTheTop();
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

  // ---- the end of a run ----
  over(why) { $('overTitle').textContent = OVER[why] || 'Run over'; this.show('over'); }
  // The receipt, for a trolley brought back: the score, the best, and the board. A run with a name goes on the board
  // by itself; one without can be put on it from here.
  receipt(d) {
    const R = d.R, el = $('receipt');
    el.innerHTML = `
      <div class="shop">${esc(C.game.level.shop.toUpperCase())}</div>
      <p class="head">Trolley returned in ${clock(R.time)}</p><hr>
      <dl class="total"><div><dt>SCORE</dt><dd>${fmt(d.total)}</dd></div></dl>
      <p class="rbest${d.newBest ? ' new' : ''}">${d.newBest ? 'New best' : 'Best ' + fmt(d.best)}</p>
      <p class="refund">£1 deposit refunded</p>
      ${d.unlocked.length ? `<div class="stamps">${d.unlocked.map(name => `<p class="stamp">${esc(name)} unlocked</p>`).join('')}</div>` : ''}
      <section class="board"><h3>Scoreboard</h3><div data-ranks></div><div class="status" data-status role="status"></div>
        <form class="postForm hidden" data-post novalidate>
          <label class="mLabel" for="postName">Put this run on the board</label>
          <div class="postRow"><input id="postName" class="mField" type="text" maxlength="16" placeholder="your name" autocomplete="nickname" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="send"><button class="opt small" type="submit">Post</button></div>
          <p class="mError hidden" data-error role="alert"></p>
        </form></section>`;
    el.scrollTop = 0;
    const board = el.querySelector('.board'), form = board.querySelector('[data-post]');
    // (one id for the run, made now, so however many times it is sent it only goes on once)
    const run = this.ranked && d.total > 0 ? { score: d.total, seconds: Math.round(R.time * 10) / 10, runId: runId() } : null;
    form.addEventListener('submit', e => {
      e.preventDefault();
      const input = form.querySelector('input'), name = cleanName(input.value), problem = nameProblem(name);
      if (problem) return this.problem(form.querySelector('[data-error]'), problem, input);
      this.saved = savePlayer(name, this.saved); this.player = this.saved; input.blur();
      this.loadBoard(board, run, run, 5);
    });
    board.addEventListener('click', e => { const retry = e.target.closest('[data-retry]'); if (retry) this.loadBoard(board, retry.dataset.retry === 'post' ? run : null, run, 5); });
    this.loadBoard(board, this.player ? run : null, run, 5);
  }
  // The scoreboard on its own, from the title: the top ten, and the player's own place if they are further down.
  scoreboard() {
    const el = $('boardReceipt');
    el.innerHTML = `<div class="shop">${esc(C.game.level.shop.toUpperCase())}</div><p class="head">Scoreboard</p><hr>
      <section class="board solo"><div data-ranks></div><div class="status" data-status role="status"></div><form class="hidden" data-post></form></section>`;
    const board = el.querySelector('.board');
    board.addEventListener('click', e => { if (e.target.closest('[data-retry]')) this.loadBoard(board, null, null, 10); });
    this.show('board');
    this.loadBoard(board, null, null, 10);
  }
  // one line on the title: who is top, if the board can be reached
  async topScore() {
    const el = $('startTop');
    try {
      const [first] = await getBoard(null, null, 1);
      el.textContent = first ? `Top score: ${first.username}, ${fmt(first.score)}` : ''; el.classList.toggle('hidden', !first);
    } catch (e) { /* (no line, then) */ }
  }
  // The board on the receipt or the scoreboard screen, after posting a run to it if there is one to post.
  // post: the run to post now; run: this run, if it could go on the board at all; top: how many places to show.
  async loadBoard(board, post, run, top) {
    const ranks = board.querySelector('[data-ranks]'), status = board.querySelector('[data-status]'), form = board.querySelector('[data-post]');
    const say = html => { status.innerHTML = html; };
    form.classList.add('hidden');
    say(post ? 'Posting…' : 'Getting the scores…');
    try {
      const entries = await getBoard(this.player, post, top);
      if (!board.isConnected) return;
      let last = 0;
      ranks.innerHTML = entries.length ? `<table>${entries.map(e => {
        const gap = e.rank > last + 1 ? '<tr class="gap"><td></td><td>…</td><td></td></tr>' : ''; last = e.rank;
        return `${gap}<tr${e.yours ? ' class="yours"' : ''}><td>${e.rank}</td><td>${esc(e.username)}</td><td>${fmt(e.score)}</td></tr>`;
      }).join('')}</table>` : '';
      const mine = entries.find(e => e.yours), who = mine && `${esc(mine.username)} is ${ordinal(mine.rank)}`;
      if (post && mine) say(mine.score === post.score ? `${who}. That's your best.` : `${who}, with a best of ${fmt(mine.score)}.`);
      else if (run && !post) { say(entries.length ? '' : 'No scores yet. Be the first.'); form.classList.remove('hidden'); }
      else if (!entries.length) say('No scores yet. Be the first.');
      else say(!run && top <= 5 && !this.ranked ? 'Practice run: not posted.' : mine ? `${who}.` : '');
    } catch (error) {
      if (!board.isConnected) return;
      if (error.code === 'invalid_name' && run) { say(''); form.classList.remove('hidden'); this.problem(form.querySelector('[data-error]'), error.message, form.querySelector('input')); return; }
      say(esc(error.message) + (error.code === 'invalid_score' ? '' : ` <button type="button" class="linkBtn" data-retry="${post ? 'post' : 'get'}">Try again</button>`));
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
      if (G.paused) this.resume(); else if (this.cur === 'board') this.show('hud'); else if (this.cur === 'select') this.menu();
      return true;
    }
    if (code === 'KeyR' && (G.paused || this.cur === 'over' || this.cur === 'results')) { e.preventDefault(); G.startRun(); return true; }
    if (code === 'KeyT' && (this.cur === 'over' || this.cur === 'results')) { e.preventDefault(); this.trolleys(); return true; }
    if (code === 'KeyM') { this.toggleMute(); return true; }
    if ((code === 'Enter' || code === 'Space') && !screen.contains(document.activeElement)) { this.choices(screen)[0]?.click(); e.preventDefault(); }
    return true; // (anything else is the browser's: Enter or Space presses the choice that has the focus)
  }
}
