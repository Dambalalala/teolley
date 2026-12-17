import { C } from './core.js?v=weather2';
import { fmt } from './util.js?v=weather2';
import { NAME_MAX, cleanName, getBoard, nameKey, nameProblem, readPlayer, runId, savePlayer } from './leaderboard.js?v=weather2';
const $ = id => document.getElementById(id);
const NOTE = '<svg class="px" viewBox="0 0 8 9" width="16" height="18" aria-hidden="true"><path d="M3 0h3v1h-3zM3 1h1v1h-1zM5 1h2v1h-2zM3 2h1v1h-1zM6 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM1 5h3v1h-3zM0 6h4v1h-4zM0 7h4v1h-4zM1 8h2v1h-2z"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// what the receipt says when a run ends without the trolley going back (a crash: one, then the other, by turns)
const CRASH = ['Unexpected item in bagging area', 'Clean up in aisle four'];
const OVER = { pond: 'Trolley found in river', stopped: 'Trolley gave up' };
// A tip at the foot of each receipt, a different one each time, in this order (it carries on where it got to last
// visit). The first time a run scores nothing, the tip is why.
const NOTHING = 'Crash or end up in the river and you score nothing. Get it back to a shop.';
const TIPS = [
  'Keep doing tricks and your combo keeps multiplying. Stop for three seconds and it pays out.',
  'Tap left then right quickly to go up on two wheels. Balance it to keep your combo going.',
  'Hold STOP and a direction to skid. Landing sideways skids too. Both keep your combo going.',
  'Grabbing shopping keeps your combo going.',
  'In the air, left and right spin you, and PUSH and STOP flip you. Land it level.',
  'The bridge, the skip, the car transporter and the roundabout all make good jumps.',
  NOTHING,
  'Shopping still in the trolley when you get back counts double.',
  "Taking it back to Spendwells is worth 5,000. Harrisons isn't.",
  'Back at Spendwells in under 65 seconds earns a bonus.',
  'Flash the speed camera (over 30 mph) for a bonus.',
  'Knock over ten cones for a bonus.',
  'Get everything on the shopping list for a bonus.',
  'There is a garden gnome by the door at Harrisons, behind where you start. Grab it.',
  '15,000 in one combo earns a bonus.',
];
const TIP_KEY = 'trolley-tip';
// the screens, each drawn over the game, veiled
const MENUS = new Set(['start', 'end', 'pause']);

// Three screens, each over the game, veiled:
//
//   START (a pound coin) ── a run ── PAUSE: RESUME · RESTART
//                              └── its end: the receipt (the high scores, and a line to put the score up under a
//                                  name), and START again
//
// Each run waits at the top of the hill (out of sight) behind START, which is a pound coin for the trolley's lock.
export class UI {
  constructor() {
    this.cur = null;
    this.saved = readPlayer(); // (the name and key kept in this browser, or null)
    this.player = this.saved?.name ? this.saved : null; // the name the last score went up under
    this.ranked = !/[?&](debug|all)\b/.test(location.search);
    this.last = null; // the run just played, for the receipt: { end, time, total, newBest, best, run, posting, posted }
    this.seen = null; // the high scores as last fetched, kept for five minutes (so a busy board isn't asked every time)
    this.crashes = 0; // (how many this visit, for which thing the receipt says)
    const on = (id, f) => $(id).addEventListener('click', () => { C.audio.init(); f(); });
    for (const id of ['bStart', 'bAgain']) on(id, () => this.insert($(id)));
    on('bRestart', () => C.game.startRun());
    on('bResume', () => this.resume());
    on('bMute', () => this.toggleMute());
    $('bPause').addEventListener('click', () => this.pause());
    // (the receipt is written afresh for each run, so what happens on it is listened for here)
    const R = $('receipt');
    R.addEventListener('click', e => { if (e.target.closest('[data-retry]')) this.loadBoard(); });
    R.addEventListener('submit', e => { e.preventDefault(); this.post(); });
    R.addEventListener('input', () => this.problem(''));
    this.setMuteBtn();
  }
  // true while a menu is up: the game draws itself behind it under a veil
  backdrop() { return !!C.gate || MENUS.has(this.cur); }
  show(name) {
    this.cur = name;
    for (const screen of MENUS) $(screen).classList.toggle('hidden', name !== screen);
    $('hudBtns').classList.toggle('hidden', name !== 'hud' || !!C.gate);
    this.refreshTouch();
    const screen = this.screen();
    if (screen) this.primary(screen)?.focus({ preventScroll: true });
    else $('gl').focus({ preventScroll: true });
  }
  screen() { return MENUS.has(this.cur) ? $(this.cur) : null; }
  // the choices on a screen, top to bottom, that the keys go between
  choices(screen) { return [...screen.querySelectorAll('.opt')].filter(el => el.offsetParent); }
  // the one a key or a tap takes if none has been picked: the first of the main ones (START, mostly)
  primary(screen) { return screen.querySelector('.mOpts .opt') || this.choices(screen)[0]; }
  // ---- the start, and the end of a run ----
  // the first run of a visit (the tap on the coin is also what lets the sound start)
  begin() { this.last = null; this.wait('start'); }
  // the end of a run: its receipt, over the next run
  home(last) { this.last = last; C.game.startRun(); this.wait('end'); this.receipt(); }
  wait(screen) { C.gate = true; C.trolley.vis.root.visible = false; this.show(screen); C.audio.menuMusic(); }
  // START: the coin goes in the trolley's lock (with a clink), and then the trolley is let go
  insert(coin) {
    if (coin.classList.contains('in')) return;
    C.audio.sfx('coin'); coin.classList.add('in');
    setTimeout(() => { coin.classList.remove('in'); this.go(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280);
  }
  // away: the trolley waiting at the top of the hill is let go
  go() { C.gate = false; this.last = null; C.input.release(); C.game.startRun(); C.trolley.vis.root.visible = true; }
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
  pause() {
    const G = C.game; if (C.gate || !(G.state === 'run' || G.state === 'push') || G.paused) return;
    G.paused = true; C.input.release(); C.audio.alarm(false);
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

  // ---- the receipt ----
  // HIGH SCORES; the run just played (how long the trolley took to go back and what it scored, or why it didn't
  // score); a line for a name, with POST, if the score can go up; then the table.
  receipt() {
    const L = this.last, el = $('receipt');
    // (one id for the run, made once, so however many times it is sent it only goes up once)
    if (L.end === 'returned' && !L.run && this.ranked && L.total > 0) L.run = { score: L.total, seconds: Math.round(L.time * 10) / 10, runId: runId() };
    const run = L.end === 'returned'
      ? `<dl><div><dt>${L.wrongShop ? 'Left at Harrisons after' : 'Trolley returned in'}</dt><dd>${clock(L.time)}</dd></div></dl>
        <dl class="total"><div><dt>SCORE</dt><dd>${fmt(L.total)}</dd></div></dl>
        <p class="rbest${L.newBest ? ' new' : ''}">${L.newBest ? 'New best' : 'Your best: ' + fmt(L.best)}</p>`
      : `<div class="stamps"><p class="stamp">${esc(L.end === 'crash' || L.end === 'void' ? CRASH[this.crashes++ % 2] : OVER[L.end] || 'Run over')}</p></div><p class="status">No score this time.</p>`;
    const name = L.run && !L.posted ? `<form class="rName" novalidate><input id="playerName" type="text" maxlength="${NAME_MAX}" value="${esc(this.saved?.name ?? '')}" placeholder="Name for high scores" aria-label="Name for high scores" autocomplete="nickname" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="send"><button type="submit">Post</button></form><p class="rError hidden" id="playerError" role="alert"></p>` : '';
    el.innerHTML = `<p class="rTitle">HIGH SCORES</p><hr>${run}${name}<div class="status" data-status role="status"></div><hr><p class="tip"><b>TOP TIP</b>${esc(this.tip(L.end !== 'returned'))}</p><hr><div data-ranks></div>`;
    el.scrollTop = 0;
    this.loadBoard();
  }
  tip(scoredNothing) {
    if (scoredNothing && !this.toldNothing) { this.toldNothing = true; return NOTHING; }
    let n = 0; try { n = parseInt(localStorage.getItem(TIP_KEY), 10) || 0; } catch {}
    try { localStorage.setItem(TIP_KEY, String(n + 1)); } catch {}
    return TIPS[n % TIPS.length];
  }
  // POST: the run just played goes up under the name on the line (which is kept for next time)
  post() {
    const L = this.last, input = $('playerName'); if (!L?.run || L.posted || !input) return;
    const name = cleanName(input.value), problem = nameProblem(name);
    if (problem) return this.problem(problem);
    this.saved = savePlayer(name, this.saved); this.player = this.saved; L.posting = true; input.blur();
    this.loadBoard();
  }
  problem(text) {
    const el = $('playerError'), input = $('playerName'); if (!el) return;
    el.textContent = text; el.classList.toggle('hidden', !text);
    if (text) { input.setAttribute('aria-invalid', 'true'); input.focus({ preventScroll: true }); } else input.removeAttribute('aria-invalid');
  }
  // The table on the receipt, after putting the run up if POST has been pressed for it and it hasn't gone yet.
  async loadBoard() {
    const el = $('receipt'), ranks = el.querySelector('[data-ranks]'), status = el.querySelector('[data-status]'), L = this.last;
    const post = L?.run && L.posting && !L.posted ? L.run : null, say = html => { status.innerHTML = html; };
    say(post ? 'Posting…' : 'Getting the high scores…');
    try {
      const top = 100, fresh = !post && this.seen?.top === top && performance.now() - this.seen.at < 300000;
      const got = fresh ? this.seen.entries : await getBoard(this.player, post, top);
      if (!fresh) this.seen = { top, at: performance.now(), entries: got };
      // (the player's own rows, picked out by name: the board is the same for everyone until something is posted)
      const mine = this.player ? nameKey(this.player.name) : null, entries = got.map(e => ({ ...e, yours: e.yours || (!!mine && nameKey(e.username) === mine) }));
      if (!ranks.isConnected) return;
      if (post) { L.posted = true; el.querySelector('.rName')?.remove(); }
      let last = 0;
      ranks.innerHTML = entries.length ? `<table>${entries.map(e => {
        const gap = e.rank > last + 1 ? '<tr class="gap"><td></td><td>…</td><td></td></tr>' : ''; last = e.rank;
        return `${gap}<tr${e.yours ? ' class="yours"' : ''}><td>${e.rank}</td><td>${esc(e.username)}</td><td>${fmt(e.score)}</td></tr>`;
      }).join('')}</table>` : '';
      // (just posted: the receipt rolls on to the player's own row, picked out in the table, so there is nothing to say about it)
      if (post) { const row = ranks.querySelector('tr.yours'); if (row) el.scrollTo({ top: Math.max(0, row.offsetTop - el.clientHeight / 2), behavior: 'smooth' }); }
      if (!entries.length) say('No scores yet. Be the first.');
      else if (L?.end === 'returned' && !this.ranked) say('Practice run: not posted.');
      else say('');
    } catch (error) {
      if (!ranks.isConnected) return;
      if (error.code === 'invalid_name' && post) { L.posting = false; say(''); this.problem(error.message); return; }
      say(esc(error.message) + (error.code === 'invalid_score' ? '' : ' <button type="button" class="linkBtn" data-retry>Try again</button>'));
    }
  }

  // ---- keys in a menu ----
  // Up and down (or W and S) go between the choices, Enter or Space takes one; Escape goes back. R is another go, as
  // in a run. (true: the key was used here)
  key(e) {
    const screen = this.screen(); if (!screen) return false;
    const G = C.game, code = e.code, up = code === 'ArrowUp' || code === 'KeyW', down = code === 'ArrowDown' || code === 'KeyS';
    if (e.target?.tagName === 'INPUT') { // (writing a name: Enter posts it, Escape leaves the line, and the rest are letters)
      if (code === 'Escape') { e.target.blur(); return true; }
      return false;
    }
    // (at the start and the end, push or R is START as well)
    if ((this.cur === 'start' || this.cur === 'end') && (code === 'KeyR' || code === 'KeyW' || code === 'ArrowUp')) { e.preventDefault(); if (!e.repeat) this.primary(screen)?.click(); return true; }
    if (up || down) {
      const opts = this.choices(screen), at = opts.indexOf(document.activeElement), d = up ? -1 : 1;
      opts[at < 0 ? (d > 0 ? 0 : opts.length - 1) : (at + d + opts.length) % opts.length]?.focus();
      e.preventDefault(); return true;
    }
    if (e.repeat) return true;
    if (code === 'Escape' || (code === 'KeyP' && G.paused)) { e.preventDefault(); if (G.paused) this.resume(); return true; }
    if (code === 'KeyR') { e.preventDefault(); if (G.paused) G.startRun(); else this.primary(screen)?.click(); return true; }
    if (code === 'KeyM') { this.toggleMute(); return true; }
    if ((code === 'Enter' || code === 'Space') && !screen.contains(document.activeElement)) { this.primary(screen)?.click(); e.preventDefault(); }
    return true; // (anything else is the browser's: Enter or Space presses the choice that has the focus)
  }
}
