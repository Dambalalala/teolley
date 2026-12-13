import { C } from './core.js?v=dave21';
import { fmt } from './util.js?v=dave21';
import { cleanName, getLeaderboard, readPlayer, savePlayer, validName } from './leaderboard.js?v=score-unlocks';
const $ = id => document.getElementById(id);
const NOTE = '<svg class="px" viewBox="0 0 8 9" width="16" height="18" aria-hidden="true"><path d="M3 0h3v1h-3zM3 1h1v1h-1zM5 1h2v1h-2zM3 2h1v1h-1zM6 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM1 5h3v1h-3zM0 6h4v1h-4zM0 7h4v1h-4zM1 8h2v1h-2z"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const nameHint = 'Use 2–20 letters, numbers, spaces, hyphens or underscores. Start with a letter or number.';
const runDate = new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export class UI {
  constructor() {
    this.cur = null;
    this.savedPlayer = readPlayer();
    this.player = null;
    const params = new URLSearchParams(location.search);
    this.ranked = !params.has('debug') && !params.has('all');
    $('playerForm').addEventListener('submit', event => {
      event.preventDefault();
      const input = $('playerName'), name = cleanName(input.value);
      if (!validName(name)) {
        const error = $('playerError');
        error.textContent = nameHint;
        error.classList.remove('hidden');
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      this.savedPlayer = savePlayer(name, this.savedPlayer);
      this.enter(this.savedPlayer);
    });
    $('playerName').addEventListener('input', () => this.clearNameError());
    $('bGuest').addEventListener('click', () => this.enter(null));
    const menus = { bTrolleys: 'select' };
    for (const [id, screen] of Object.entries(menus)) {
      $(id).addEventListener('click', () => { C.audio.init(); C.audio.sfx('click'); C.game.toMenu(screen); });
    }
    $('bAgain').addEventListener('click', () => C.game.startRun());
    $('bCrashRestart').addEventListener('click', () => C.game.startRun());
    $('bResume').addEventListener('click', () => this.resume());
    $('bRestart').addEventListener('click', () => C.game.startRun());
    $('select').addEventListener('pointerdown', () => C.audio.init()); // sound can only start after a touch or a key
    $('bMute').addEventListener('click', () => { C.audio.init(); this.toggleMute(); });
    $('bPause').addEventListener('click', () => this.pause());
    this.setMuteBtn();
  }
  show(name) {
    this.cur = name;
    for (const screen of ['select', 'results', 'pause', 'crash']) $(screen).classList.toggle('hidden', name !== screen);
    $('hudBtns').classList.toggle('hidden', name !== 'hud'); // (not over the pause screen's title)
    if (name === 'results') $('bTrolleys').classList.toggle('hidden', !C.game.hasTrolleyChoice());
    this.refreshTouch();
    if (name === 'select') C.select.show();
    const focus = { select: 'bSelDone', hud: 'gl', pause: 'bResume', results: 'bAgain', crash: 'bCrashRestart' };
    $(focus[name])?.focus({ preventScroll: true });
  }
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
  clearNameError() {
    $('playerError').classList.add('hidden');
    $('playerName').removeAttribute('aria-invalid');
  }
  gate() {
    C.gate = true;
    $('playerName').value = this.savedPlayer?.name ?? '';
    this.clearNameError();
    $('hudBtns').classList.add('hidden');
    $('tap').classList.remove('hidden');
    $('bStartRun').focus({ preventScroll: true });
    this.refreshTouch();
  }
  enter(player) {
    if (!C.gate) return;
    this.player = player;
    C.gate = false;
    C.armed = true;
    $('tap').classList.add('hidden');
    $('hudBtns').classList.toggle('hidden', this.cur !== 'hud');
    C.input.release();
    C.audio.init();
    C.audio.fromTheTop();
    this.refreshTouch();
    $('gl').focus({ preventScroll: true });
  }
  refreshTouch() {
    const on = C.touch && (this.cur === 'hud') && !C.gate;
    $('touch').classList.toggle('hidden', !on);
    document.querySelectorAll('.only-keys').forEach(e => e.classList.toggle('hidden', !!C.touch));
    const player = $('hudPlayer');
    player.textContent = this.player?.name ?? 'Guest';
    player.title = player.textContent;
  }
  goalsHTML() {
    const tasks = C.game.level.goals.map(goal => `<li>${esc(goal.label)}</li>`);
    return `<details class="challengeGuide"><summary>Challenges</summary><ul>${tasks.join('')}</ul></details>`;
  }
  // the controls, in four short lines
  howHTML() {
    const [push, stop, hop, arrow, both] = C.touch ? ['PUSH', 'STOP', 'HOP', 'an arrow', 'left then right'] : ['W', 'S', 'Space', 'A or D', 'A then D'];
    return `<section class="how"><h3>How to</h3>
      <p><b>${push}</b>: hold it to go faster.</p>
      <p><b>${stop}</b> and ${arrow} at speed: powerslide.</p>
      <p><b>${hop}</b>, then hold ${arrow}: spin. In the air, ${push} or ${stop} flips it.</p>
      <p>${both[0].toUpperCase() + both.slice(1)}, quickly: up on two wheels.</p></section>`;
  }
  pause() { const G = C.game; if (C.gate || !(G.state === 'run' || G.state === 'push') || G.paused) return; G.paused = true; C.input.release(); C.audio.alarm(false); $('pauseList').innerHTML = this.howHTML() + this.goalsHTML(); this.show('pause'); }
  resume() {
    C.game.paused = false;
    C.input.release();
    C.audio.init();
    C.props.refreshAlarm();
    this.show('hud');
  }
  toggleMute() { const S = C.game.save; S.muted = !S.muted; C.game.persist(); C.audio.setMuted(S.muted); this.setMuteBtn(); }
  setMuteBtn() { const m = C.game && C.game.save.muted; $('bMute').setAttribute('aria-pressed', String(!!m)); $('bMute').innerHTML = m ? '×' : NOTE; }
  receipt(d) {
    const R = d.R, clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const head = { returned: 'TROLLEY RETURNED', pond: 'TROLLEY FOUND IN RIVER', stopped: 'TROLLEY GAVE UP' }[R.end] || 'RUN OVER';
    const { shop } = C.game.level;
    const receipt = $('receipt');
    receipt.innerHTML = `
      <div class="shop">${esc(shop.toUpperCase())}</div><p class="head">${esc(head)}</p><hr>
      <dl class="total"><div><dt>SCORE</dt><dd>${fmt(d.total)}</dd></div></dl>
      <p class="rbest${d.newBest ? ' new' : ''}">${d.newBest ? 'NEW BEST' : `BEST ${fmt(d.best)}`}</p>
      <section class="rankBoard" aria-labelledby="boardTitle"><h2 id="boardTitle">Grumbleton leaderboard</h2>
        <p data-status role="status">Fetching scores…</p><div data-ranks></div><div data-action></div>
        <button type="button" class="rankAction" data-profile>${this.player ? 'Change username' : 'Choose a username'}</button></section>
      <section class="runHistory hidden" data-history aria-labelledby="historyTitle">
        <h2 id="historyTitle">Your recent scores</h2><dl></dl></section>
      ${R.end === 'returned' ? `<dl><div><dt>Time</dt><dd>${clock(R.time)}</dd></div></dl>` : ''}
      ${R.end === 'returned' ? '<p class="refund">£1 deposit refunded</p>' : ''}
      ${d.unlocked.map(name => `<p class="stamp">${esc(name)} unlocked</p>`).join('')}`;
    receipt.scrollTop = 0;
    const board = receipt.querySelector('.rankBoard');
    board.querySelector('[data-profile]').addEventListener('click', () => {
      C.armed = false;
      C.game.startRun();
    });
    const qualifier = this.ranked && C.trolley.key === 'dave' && R.end === 'returned' && d.total > 0;
    const run = this.player && qualifier ? { score: d.total, seconds: R.time, runId: crypto.randomUUID() } : null;
    const note = !this.ranked ? 'Practice run.' : !this.player ? 'Guest run.' :
      qualifier ? '' : 'Return Standard Dave to Spendwells to post a score.';
    this.loadRanks(board, run, note);
  }
  async loadRanks(board, run, note) {
    const status = board.querySelector('[data-status]'), ranks = board.querySelector('[data-ranks]');
    const action = board.querySelector('[data-action]');
    status.textContent = run ? 'Posting score…' : 'Fetching scores…';
    action.replaceChildren();
    try {
      const { entries, recent } = await getLeaderboard(this.player, run);
      if (!board.isConnected) return;
      const mine = entries.find(row => row.yours);
      if (run && mine) status.textContent = `Your best is #${mine.rank} on the board.`;
      else if (entries.length) status.textContent = note;
      else status.textContent = [note, 'No scores yet.'].filter(Boolean).join(' ');
      status.classList.toggle('hidden', !status.textContent);
      ranks.innerHTML = entries.length ? `<table aria-label="Leaderboard standings"><tbody>${entries.map(row =>
        `<tr${row.yours ? ' class="yours" aria-label="Your best score"' : ''}><td>${fmt(row.rank)}</td><td>${esc(row.username)}</td><td>${fmt(row.score)}</td></tr>`).join('')}</tbody></table>` : '';
      const history = board.parentElement.querySelector('[data-history]');
      history.classList.toggle('hidden', !recent.length);
      history.querySelector('dl').innerHTML = recent.map(row => {
        const label = row.current ? 'This run' : row.previous_best ? 'Previous best' : runDate.format(row.finished_at);
        return `<div${row.current ? ' class="currentRun"' : ''}><dt>${esc(label)}</dt><dd>${fmt(row.score)}</dd></div>`;
      }).join('');
    } catch (error) {
      if (!board.isConnected) return;
      status.classList.remove('hidden');
      if (run && error.message === 'name_taken') {
        status.textContent = 'That username is taken. Pick another to post this score.';
        action.innerHTML = '<form><label for="receiptName">New username</label><input id="receiptName" class="nameField" maxlength="20" autocomplete="nickname"><button class="rankAction">Post score</button></form>';
        const input = action.querySelector('input');
        action.querySelector('form').addEventListener('submit', event => {
          event.preventDefault();
          const name = cleanName(input.value);
          if (!validName(name)) { status.textContent = nameHint; input.focus(); return; }
          this.savedPlayer = this.player = savePlayer(name, this.player);
          this.loadRanks(board, run, note);
        });
      } else if (error.message === 'invalid_score') {
        this.loadRanks(board, null, 'This run was outside the leaderboard limits.');
      } else {
        status.textContent = 'Leaderboard unavailable.';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'rankAction';
        retry.textContent = 'Try again';
        retry.addEventListener('click', () => this.loadRanks(board, run, note));
        action.append(retry);
      }
    }
  }
}
