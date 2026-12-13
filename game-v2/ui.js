import { C } from './core.js?v=walls2';
import { fmt } from './util.js?v=walls2';
import { cleanName, getBoard, nameProblem, readPlayer, runId, savePlayer } from './leaderboard.js?v=walls2';
const $ = id => document.getElementById(id);
const NOTE = '<svg class="px" viewBox="0 0 8 9" width="16" height="18" aria-hidden="true"><path d="M3 0h3v1h-3zM3 1h1v1h-1zM5 1h2v1h-2zM3 2h1v1h-1zM6 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM1 5h3v1h-3zM0 6h4v1h-4zM0 7h4v1h-4zM1 8h2v1h-2z"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// what the card says when a run ends without the trolley going back
const OVER = { crash: 'Unexpected item in bagging area', void: 'Unexpected item in bagging area', pond: 'Trolley found in river', stopped: 'Trolley gave up' };

// The menus. There are five, and each is the same paper card: start, pause, run over, the trolleys, and the receipt
// (a till receipt, with the scoreboard on it) when a trolley is brought back.
export class UI {
  constructor() {
    this.cur = null;
    this.saved = readPlayer(); // (the name and key kept in this browser, or null)
    this.player = null; // who this visit's runs go on the board as (null: no one)
    this.ranked = !/[?&](debug|all)\b/.test(location.search);
    $('playerForm').addEventListener('submit', e => { e.preventDefault(); this.startWithName(); });
    $('playerName').addEventListener('input', () => this.problem($('playerError'), ''));
    $('bAgain').addEventListener('click', () => C.game.startRun());
    $('bOverAgain').addEventListener('click', () => C.game.startRun());
    for (const id of ['bTrolleys', 'bOverTrolleys']) $(id).addEventListener('click', () => this.trolleys());
    $('bResume').addEventListener('click', () => this.resume());
    $('bRestart').addEventListener('click', () => C.game.startRun());
    $('select').addEventListener('pointerdown', () => C.audio.init()); // sound can only start after a touch or a key
    $('bMute').addEventListener('click', () => { C.audio.init(); this.toggleMute(); });
    $('bPause').addEventListener('click', () => this.pause());
    this.setMuteBtn();
  }
  show(name) {
    this.cur = name;
    for (const screen of ['select', 'results', 'pause', 'over']) $(screen).classList.toggle('hidden', name !== screen);
    $('hudBtns').classList.toggle('hidden', name !== 'hud' || !!C.gate);
    this.refreshTouch();
    if (name === 'select') C.select.show();
    const focus = { select: 'bSelDone', hud: 'gl', pause: 'bResume', results: 'bAgain', over: 'bOverAgain' };
    $(focus[name])?.focus({ preventScroll: true });
  }
  trolleys() { C.audio.init(); C.audio.sfx('click'); C.game.toMenu('select'); }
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

  // ---- start ----
  // The first run of a visit waits here, over the trolley in the car park. The name from last time is filled in; START
  // (or, with a keyboard, any of the driving keys) goes. The tap on START is also what lets the sound start.
  gate() {
    C.gate = true;
    const input = $('playerName'), change = this.changing; this.changing = false;
    input.value = this.saved?.name ?? '';
    this.problem($('playerError'), '', input);
    $('hudBtns').classList.add('hidden'); $('tap').classList.remove('hidden');
    this.refreshTouch();
    // (straight into the name box only when the name is being changed: otherwise a key pressed to start would end up
    // in the name, and a phone would bring its keyboard up uninvited)
    if (change) { input.focus({ preventScroll: true }); input.select(); }
    else $('bStartRun').focus({ preventScroll: true });
  }
  startWithName() {
    if (!C.gate) return;
    const input = $('playerName'), name = cleanName(input.value), problem = name && nameProblem(name);
    if (problem) return this.problem($('playerError'), problem, input);
    this.saved = savePlayer(name, this.saved);
    this.player = name ? this.saved : null;
    C.gate = false; C.armed = true;
    $('tap').classList.add('hidden'); input.blur();
    $('hudBtns').classList.toggle('hidden', this.cur !== 'hud');
    C.input.release(); C.audio.init(); C.audio.fromTheTop(); this.refreshTouch();
    $('gl').focus({ preventScroll: true });
  }
  // (from the receipt: a new run, which starts with the name to change)
  changeName() { this.changing = true; C.armed = false; C.game.startRun(); }
  problem(el, text, input) {
    el.textContent = text; el.classList.toggle('hidden', !text);
    if (!input) return;
    if (text) { input.setAttribute('aria-invalid', 'true'); input.focus({ preventScroll: true }); } else input.removeAttribute('aria-invalid');
  }
  refreshTouch() {
    const on = C.touch && this.cur === 'hud' && !C.gate;
    $('touch').classList.toggle('hidden', !on);
    document.querySelectorAll('.only-keys').forEach(e => e.classList.toggle('hidden', !!C.touch));
  }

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
    C.audio.init();
    C.props.refreshAlarm();
    this.show('hud');
  }
  toggleMute() { const S = C.game.save; S.muted = !S.muted; C.game.persist(); C.audio.setMuted(S.muted); this.setMuteBtn(); }
  setMuteBtn() { const m = C.game && C.game.save.muted; $('bMute').setAttribute('aria-pressed', String(!!m)); $('bMute').innerHTML = m ? '×' : NOTE; }

  // ---- the end of a run ----
  over(why) { $('overTitle').textContent = OVER[why] || 'Run over'; this.show('over'); }
  // The receipt, for a trolley brought back: the score, the best, and the scoreboard. A run with a name goes on the
  // board by itself; one without can still be put on it from here.
  receipt(d) {
    const R = d.R, el = $('receipt');
    el.innerHTML = `
      <div class="shop">${esc(C.game.level.shop.toUpperCase())}</div>
      <p class="head">Trolley returned in ${clock(R.time)}</p><hr>
      <dl class="total"><div><dt>SCORE</dt><dd>${fmt(d.total)}</dd></div></dl>
      <p class="rbest${d.newBest ? ' new' : ''}">${d.newBest ? 'NEW BEST' : 'BEST ' + fmt(d.best)}</p>
      <p class="refund">£1 deposit refunded</p>
      ${d.unlocked.length ? `<div class="stamps">${d.unlocked.map(name => `<p class="stamp">${esc(name)} unlocked</p>`).join('')}</div>` : ''}
      <section class="board" aria-labelledby="boardTitle">
        <h3 id="boardTitle">Scoreboard</h3>
        <div data-ranks></div>
        <div class="status" data-status role="status"></div>
        <form class="postForm hidden" data-post novalidate>
          <label class="cardLabel" for="postName">Put this run on the board</label>
          <div class="postRow"><input id="postName" class="nameField" type="text" maxlength="16" placeholder="Your name" autocomplete="nickname" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="send"><button class="btn" type="submit">Post</button></div>
          <p class="cardError hidden" data-error role="alert"></p>
        </form>
      </section>`;
    el.scrollTop = 0;
    const board = el.querySelector('.board'), form = board.querySelector('[data-post]');
    // (one id for the run, made now, so however many times it is sent it only goes on once)
    const run = this.ranked && d.total > 0 ? { score: d.total, seconds: Math.round(R.time * 10) / 10, runId: runId() } : null;
    form.addEventListener('submit', e => {
      e.preventDefault();
      const input = form.querySelector('input'), name = cleanName(input.value), problem = nameProblem(name);
      if (problem) return this.problem(form.querySelector('[data-error]'), problem, input);
      this.saved = savePlayer(name, this.saved); this.player = this.saved; input.blur();
      this.loadBoard(board, run);
    });
    board.addEventListener('click', e => {
      if (e.target.closest('[data-change]')) this.changeName();
      else if (e.target.closest('[data-retry]')) this.loadBoard(board, e.target.closest('[data-retry]').dataset.retry === 'post' ? run : null, run);
    });
    this.loadBoard(board, this.player ? run : null, run);
  }
  async loadBoard(board, post, run = post) {
    const ranks = board.querySelector('[data-ranks]'), status = board.querySelector('[data-status]'), form = board.querySelector('[data-post]');
    const say = html => { status.innerHTML = html; };
    const change = '<button type="button" class="linkBtn" data-change>Change name</button>';
    form.classList.add('hidden');
    say(post ? 'Posting…' : 'Getting the scores…');
    try {
      const entries = await getBoard(this.player, post);
      if (!board.isConnected) return;
      let last = 0;
      ranks.innerHTML = entries.length ? `<table>${entries.map(e => {
        const gap = e.rank > last + 1 ? '<tr class="gap"><td></td><td>…</td><td></td></tr>' : ''; last = e.rank;
        return `${gap}<tr${e.yours ? ' class="yours"' : ''}><td>${e.rank}</td><td>${esc(e.username)}</td><td>${fmt(e.score)}</td></tr>`;
      }).join('')}</table>` : '';
      const mine = post && entries.find(e => e.yours);
      if (!run) say(this.ranked ? '' : 'Practice run: not posted.');
      else if (mine) say(`${esc(mine.username)} is ${ordinal(mine.rank)}. ${change}`);
      else if (post) say(change);
      else { say(entries.length ? '' : 'No scores yet. Be the first.'); form.classList.remove('hidden'); }
    } catch (error) {
      if (!board.isConnected) return;
      if (error.code === 'invalid_name') { say(''); form.classList.remove('hidden'); this.problem(form.querySelector('[data-error]'), error.message, form.querySelector('input')); return; }
      const retry = error.code === 'invalid_score' ? '' : `<button type="button" class="linkBtn" data-retry="${post ? 'post' : 'get'}">Try again</button>`;
      say(esc(error.message) + retry);
    }
  }
}
