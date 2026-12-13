import { C } from './core.js?v=dave17';
import { fmt } from './util.js?v=dave17';
import { LIST_NAMES } from './game.js?v=dave17';
const ITEM_NAMES = { gnome: 'Garden gnome' }; // things that can turn up in the basket without being on the list
const $ = id => document.getElementById(id);
const NOTE = '<svg class="px" viewBox="0 0 8 9" width="16" height="18" aria-hidden="true"><path d="M3 0h3v1h-3zM3 1h1v1h-1zM5 1h2v1h-2zM3 2h1v1h-1zM6 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM1 5h3v1h-3zM0 6h4v1h-4zM0 7h4v1h-4zM1 8h2v1h-2z"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor() {
    this.cur = null;
    const menus = { bTrolleys: 'select' };
    for (const [id, screen] of Object.entries(menus)) {
      $(id).addEventListener('click', () => { C.audio.init(); C.audio.sfx('click'); C.game.toMenu(screen); });
    }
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
    for (const screen of ['select', 'results', 'pause']) $(screen).classList.toggle('hidden', name !== screen);
    $('hudBtns').classList.toggle('hidden', name !== 'hud'); // (not over the pause screen's title)
    if (name === 'results') $('bTrolleys').classList.toggle('hidden', !C.game.hasTrolleyChoice());
    this.refreshTouch();
    if (name === 'select') C.select.show();
    const focus = { select: 'bSelDone', hud: 'gl', pause: 'bResume', results: 'bAgain' };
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
  // TAP TO START (PRESS ANY KEY with a keyboard), over the trolley waiting in the car park. The tap is what lets the
  // sound start, and on a phone that is only as the finger lifts, so it is the lift that is waited for; a key, or a
  // mouse button, counts as it goes down. The pads stay out of the way until then.
  gate() {
    C.gate = true; const el = $('tap'); el.querySelector('span').textContent = C.touch ? 'TAP TO START' : 'PRESS ANY KEY'; el.classList.remove('hidden'); this.refreshTouch();
    const go = e => {
      if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return; // (a finger: wait for the lift)
      if (e.type === 'keydown' && (e.key === 'Escape' || e.metaKey || e.ctrlKey || e.altKey)) return;
      for (const [type, target] of handlers) target.removeEventListener(type, go, true);
      C.gate = false; C.armed = true; el.classList.add('hidden');
      C.audio.init(); C.audio.fromTheTop(); this.refreshTouch();
    };
    const handlers = [['pointerup', el], ['pointerdown', el], ['keydown', window]];
    for (const [type, target] of handlers) target.addEventListener(type, go, true);
  }
  refreshTouch() { const on = C.touch && (this.cur === 'hud') && !C.gate; $('touch').classList.toggle('hidden', !on); document.querySelectorAll('.only-keys').forEach(e => e.classList.toggle('hidden', !!C.touch)); }
  listHTML(R) {
    const li = (label, done, pts) => `<li${done ? ' class="done"' : ''}><span>${esc(label)}</span>${pts ? `<small>+${fmt(pts)}</small>` : ''}</li>`;
    const level = C.game.level;
    const items = level.shopping.map(k => li(LIST_NAMES[k], R?.got[k]));
    const tasks = level.goals.map(t => {
      const count = R?.goalCounts[t.id];
      const label = t.n && count && !R.done[t.id] ? `${t.label} (${count}/${t.n})` : t.label;
      return li(label, R?.done[t.id], R ? 0 : t.pts);
    });
    return `<section><h3>Shopping list</h3><ul>${items.join('')}</ul></section><section><h3>Challenges</h3><ul>${tasks.join('')}</ul></section>`;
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
  pause() { const G = C.game; if (!(G.state === 'run' || G.state === 'push') || G.paused) return; G.paused = true; C.input.release(); C.audio.alarm(false); $('pauseList').innerHTML = this.listHTML(G.run) + this.howHTML(); this.show('pause'); }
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
    const head = { returned: 'TROLLEY RETURNED', pond: 'TROLLEY FOUND IN RIVER', crash: 'TROLLEY ABANDONED', stopped: 'TROLLEY GAVE UP', void: 'TROLLEY LOST TO THE VOID' }[R.end] || 'RUN OVER';
    // A till receipt: what was on the list (what was missed, faded), the time, the score. Nothing else.
    const { shopping: list, shop } = C.game.level;
    const items = list.map(k => `<div${R.got[k] ? '' : ' class="miss"'}><dt>${esc(LIST_NAMES[k])}</dt><dd>${R.got[k] ? '✓' : '–'}</dd></div>`);
    for (const k of R.extras) items.push(`<div><dt>${esc(ITEM_NAMES[k] || k)}</dt><dd>✓</dd></div>`);
    const receipt = $('receipt');
    receipt.innerHTML = `
      <div class="shop">${esc(shop.toUpperCase())}</div><p class="head">${esc(head)}</p><hr>
      <dl class="items">${items.join('')}</dl><hr>
      <dl>${R.end === 'returned' ? `<div><dt>Time</dt><dd>${clock(R.time)}</dd></div>` : ''}<div><dt>Challenges</dt><dd>${d.goalsDone} of ${d.goals.length}</dd></div></dl>
      <dl class="total"><div><dt>SCORE</dt><dd>${fmt(d.total)}</dd></div></dl>
      <p class="rbest${d.newBest ? ' new' : ''}">${d.newBest ? 'NEW BEST' : `BEST ${fmt(d.best)}`}</p>
      ${R.end === 'returned' ? '<p class="refund">£1 deposit refunded</p>' : ''}
      ${d.unlocked.map(name => `<p class="stamp">${esc(name)} unlocked</p>`).join('')}`;
    receipt.scrollTop = 0;
  }
}
