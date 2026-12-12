import { C } from './core.js?v=post1';
import { fmt } from './util.js?v=post1';
import { LEVELS, LIST_NAMES } from './game.js?v=post1';
const ITEM_NAMES = { gnome: 'Garden gnome', penguin: 'Penguin' }; // things that can turn up in the basket without being on the list
const $ = id => document.getElementById(id);
const NOTE = '<svg class="px" viewBox="0 0 8 9" width="16" height="18" aria-hidden="true"><path d="M3 0h3v1h-3zM3 1h1v1h-1zM5 1h2v1h-2zM3 2h1v1h-1zM6 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM1 5h3v1h-3zM0 6h4v1h-4zM0 7h4v1h-4zM1 8h2v1h-2z"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor() {
    this.cur = null;
    const menus = {
      bPlay: 'levels', bLevelBack: 'title', bSelBack: 'levels',
      bPauseLevels: 'levels', bResultsLevels: 'levels', bTrolleys: 'select',
    };
    for (const [id, screen] of Object.entries(menus)) {
      $(id).addEventListener('click', () => { C.audio.init(); C.audio.sfx('click'); C.game.toMenu(screen); });
    }
    $('levelCards').addEventListener('click', event => {
      const button = event.target.closest('button[data-level]');
      if (!button || button.disabled) return;
      C.audio.init(); C.audio.sfx('click');
      C.loadLevel(button.dataset.level);
    });
    $('bAgain').addEventListener('click', () => C.game.startRun());
    $('bResume').addEventListener('click', () => this.resume());
    $('bRestart').addEventListener('click', () => C.game.startRun());
    $('select').addEventListener('pointerdown', () => C.audio.init()); // sound can only start after a touch or a key
    $('bMute').addEventListener('click', () => { C.audio.init(); this.toggleMute(); });
    $('bPause').addEventListener('click', () => this.pause());
    this.setMuteBtn();
  }
  show(name) {
    this.cur = name;
    for (const screen of ['title', 'levels', 'select', 'results', 'pause']) $(screen).classList.toggle('hidden', name !== screen);
    $('hudBtns').classList.toggle('hidden', !(name === 'hud' || name === 'pause'));
    if (name === 'levels') { this.levelCards(); $('levels').scrollTop = 0; }
    if (name === 'results') $('bTrolleys').classList.toggle('hidden', !C.game.hasTrolleyChoice());
    this.refreshTouch();
    if (name === 'select') C.select.show();
    const focus = { title: 'bPlay', levels: 'bLevelPlay', select: 'bSelDone', hud: 'gl', pause: 'bResume', results: 'bAgain' };
    $(focus[name])?.focus({ preventScroll: true });
  }
  levelCards() {
    const levels = C.game.save.levels;
    $('levelCards').innerHTML = LEVELS.map(level => {
      const state = levels[level.id], lock = !state.unlocked;
      const count = level.goals.filter(goal => state.goals[goal.id]).length;
      const goals = level.goals.map(goal => `<li${state.goals[goal.id] ? ' class="done"' : ''}>${esc(goal.label)}${state.goals[goal.id] ? '<span class="sr-only"> (complete)</span>' : ''}</li>`).join('');
      const requirement = lock ? `Complete ${level.requires.goals} goals in ${LEVELS.find(option => option.id === level.requires.level).name} to unlock` : '';
      return `<article class="levelCard${lock ? ' locked' : ''}" aria-labelledby="heading-${level.id}">
        <img src="${level.preview}" width="480" height="160" alt="${esc(level.previewAlt)}">
        <div class="levelBody">
          <h3 id="heading-${level.id}">${esc(level.name)}</h3>
          <p class="levelStats"><span>${count}/${level.goals.length} goals</span><span>Best ${fmt(state.best)}</span></p>
          <ul class="levelGoals" aria-label="${esc(level.name)} goals">${goals}</ul>
          ${lock ? `<p class="lockMessage">${esc(requirement)}</p>`
            : `<p class="levelShopping"><strong>${esc(level.listTitle || 'Shopping list')}</strong> ${level.shopping.map(key => esc(LIST_NAMES[key])).join(' · ')}</p>`}
          <button id="${level === LEVELS[0] ? 'bLevelPlay' : 'bPlay-' + level.id}" class="btn" data-level="${level.id}"${lock ? ' disabled' : ''}>Choose trolley</button>
        </div>
      </article>`;
    }).join('');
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
  refreshTouch() { const on = C.touch && (this.cur === 'hud'); $('touch').classList.toggle('hidden', !on); document.querySelectorAll('.only-keys').forEach(e => e.classList.toggle('hidden', !!C.touch)); }
  listHTML(R) {
    const li = (label, done, pts) => `<li${done ? ' class="done"' : ''}><span>${esc(label)}</span>${pts ? `<small>+${fmt(pts)}</small>` : ''}</li>`;
    const level = C.game.level;
    const items = level.shopping.map(k => li(LIST_NAMES[k], R?.got[k]));
    const tasks = level.goals.map(t => {
      const count = R?.goalCounts[t.id];
      const label = t.n && count && !R.done[t.id] ? `${t.label} (${count}/${t.n})` : t.label;
      return li(label, R?.done[t.id], R ? 0 : t.pts);
    });
    return `<section><h3>${esc(level.listTitle || 'Shopping list')}</h3><ul>${items.join('')}</ul></section><section><h3>Challenges</h3><ul>${tasks.join('')}</ul></section>`;
  }
  // what the buttons do beyond the obvious, where someone who has stopped to look will find it
  tricksHTML() {
    const [push, stop, steer, hop, arrow] = C.touch ? ['PUSH', 'STOP', 'the arrows', 'HOP', 'an arrow'] : ['W', 'S', 'A and D', 'Space', 'A or D'];
    return `<section class="tricks"><h3>Tricks</h3><p>Push: hold ${push} to go faster. It adds less the faster you’re going, and nothing once you’re flat out.</p><p>Powerslide: ${stop} and ${arrow} together at speed. It slides while ${stop} is held, and ${steer} bend its line.</p><p>Spins: ${hop}, then hold ${arrow}. It turns while you hold, and faster the longer you hold. Land backwards and it rolls on backwards.</p><p>Flips: off a big jump, hold ${push} to flip forwards or ${stop} to flip back. Add ${arrow} to spin as well. Begin too late and it’s a crash.</p><p>Two wheels: ${C.touch ? 'tap one arrow then the other' : 'tap A then D (or D then A)'}, quickly, at speed, and keep tapping to hold it up. Or clip a kerb with one side.</p></section>`;
  }
  // how fast the game has been running this run (small print on the pause screen)
  paceHTML() { const P = C.pace; return P && P.time > 3 ? `<section class="pace"><p>${Math.round(P.frames / P.time)} frames a second</p></section>` : ''; }
  pause() { const G = C.game; if (!(G.state === 'run' || G.state === 'push') || G.paused) return; G.paused = true; C.input.release(); C.audio.alarm(false); $('pauseList').innerHTML = this.listHTML(G.run) + this.tricksHTML() + this.paceHTML(); this.show('pause'); }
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
    const level = C.game.level, { shopping: list, shop } = level;
    const head = { returned: 'TROLLEY RETURNED', pond: level.wet || 'TROLLEY FOUND IN POND', crash: 'TROLLEY ABANDONED', stopped: 'TROLLEY GAVE UP', void: 'TROLLEY LOST TO THE VOID' }[R.end] || 'RUN OVER';
    // (things that were not on the list, counted: three penguins are one line)
    const extras = [...new Set(R.extras)].map(k => { const n = R.extras.filter(x => x === k).length; return `<div><dt>${esc(ITEM_NAMES[k] || k)}${n > 1 ? ' × ' + n : ''}</dt><dd>not on list</dd></div>`; }).join('');
    const listCount = list.filter(k => R.got[k]).length;
    const shopping = listCount === list.length ? 'Complete' : `${listCount} / ${list.length}`;
    const receipt = $('receipt');
    receipt.className = level.card === 'postcard' ? 'receipt postcard' : 'receipt';
    if (level.card === 'postcard') { // (this level sends a postcard and not a till receipt)
      const frank = { returned: 'DELIVERED', pond: 'FOUND IN CANAL', crash: 'RETURN TO SENDER', stopped: 'ADDRESSEE GONE AWAY', void: 'LOST IN THE POST' }[R.end] || 'RETURN TO SENDER';
      const say = [{ returned: R.done.express ? 'The post got there early. Nobody will believe it.' : 'The post got there.', pond: 'Weather lovely. Canal cold. The trolley is in it.', crash: 'The post will be late. So will the trolley.', stopped: 'Stopped for a rest. Still resting.' }[R.end] || 'Not sure where I am. Send help.'];
      if (R.done.canal) say.push('Jumped the canal.'); if (R.done.chimp) say.push('Met a chimp, briefly.'); if (R.extras.includes('penguin')) say.push('Gave a penguin a lift.');
      const when = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();
      receipt.innerHTML = `
        <div class="pcPic"${level.preview ? ` style="background-image:url(${esc(level.preview)})"` : ''}><span>Greetings from Primsbury</span></div>
        <div class="pcTop">
          <div class="pcMsg"><p>Dear Mum,</p><p>${esc(say.slice(0, 3).join(' '))} Wish you were here.</p><p class="pcSign">The postman x</p></div>
          <div class="pcRight"><div class="pcStamp"><b>1st</b><i>Royal Snail</i></div><div class="pcMark">PRIMSBURY<br>${esc(when)}</div></div>
        </div>
        <p class="pcFrank ${R.end === 'returned' ? 'ok' : ''}">${esc(frank)}</p>
        <div class="receiptScore${d.newBest ? ' new' : ''}"><h2>${d.newBest ? 'New high score' : 'High score'}</h2><strong>${fmt(d.best)}</strong></div>
        <dl class="pcLines">
          <div><dt>This run</dt><dd>${fmt(d.total)}</dd></div>
          <div><dt>${esc(level.listTitle || 'Shopping list')}</dt><dd>${shopping}</dd></div>
          ${extras}
          <div><dt>Best combo</dt><dd>${fmt(R.bestCombo)}</dd></div>
          <div><dt>Top speed</dt><dd>${Math.round(R.maxMph)} mph</dd></div>
          ${R.end === 'returned' ? `<div><dt>Time</dt><dd>${clock(R.time)}</dd></div>` : ''}
          ${R.doneOrder.map(id => { const t = d.goals.find(goal => goal.id === id); return `<div class="pcGoal"><dt>${esc(t.short)}</dt><dd>${fmt(t.pts)}</dd></div>`; }).join('')}
          <div><dt>Challenges</dt><dd>${d.goalsDone} of ${d.goals.length}</dd></div>
        </dl>
        ${R.end === 'returned' ? `<p class="refund">${esc(level.refund || '')}</p>` : ''}
        ${d.unlocked.map(name => `<p class="stamp">${esc(name)} unlocked</p>`).join('')}`;
      receipt.scrollTop = 0; return;
    }
    receipt.innerHTML = `
      <div class="shop">${esc(shop.toUpperCase())}</div><p class="head">${esc(head)}</p><hr>
      <div class="receiptScore${d.newBest ? ' new' : ''}">
        <h2>${d.newBest ? 'New high score' : 'High score'}</h2><strong>${fmt(d.best)}</strong>
      </div>
      <hr><dl>
        <div><dt>This run</dt><dd>${fmt(d.total)}</dd></div>
        <div><dt>${esc(level.listTitle || 'Shopping list')}</dt><dd>${shopping}</dd></div>
        ${extras}
        <div><dt>Best combo</dt><dd>${fmt(R.bestCombo)}</dd></div>
        <div><dt>Top speed</dt><dd>${Math.round(R.maxMph)} mph</dd></div>
        ${R.end === 'returned' ? `<div><dt>Time</dt><dd>${clock(R.time)}</dd></div>` : ''}
      </dl>
      ${R.doneOrder.length ? `<hr><dl class="lines">${R.doneOrder.map(id => { const t = d.goals.find(goal => goal.id === id); return `<div><dt>${esc(t.short)}</dt><dd>${fmt(t.pts)}</dd></div>`; }).join('')}</dl>` : ''}
      <hr><dl><div><dt>Challenges</dt><dd>${d.goalsDone} of ${d.goals.length}</dd></div></dl>
      ${R.end === 'returned' ? `<p class="refund">${esc(level.refund || '£1 deposit refunded')}</p>` : ''}
      ${d.unlocked.map(name => `<p class="stamp">${esc(name)} unlocked</p>`).join('')}`;
    receipt.scrollTop = 0;
  }
}
