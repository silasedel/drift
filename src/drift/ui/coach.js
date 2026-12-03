// DRIFT WORLD — first-run teaching: a short, skippable "how to drift" sequence that watches what the player
// actually does, plus contextual one-line hints (wrong way, stuck / reset, try the handbrake, spin, shift up).
//
// It is driven entirely by the per-frame HUD data (DriftHUD.update(d, dt)), so it needs no extra per-frame hook:
//   speed + unit, throttle, handbrake, steer, angle (deg, + = sliding right), drifting, mult, offRoad, wrongWay, limiter.
// From the game object (optional, DriftHUD.setGame) it only reads: mapId, state, input.mode, settings.transmission,
// and — while the lesson runs on a timed free map — it holds run.time still so the lesson never eats the clock.
//
// The lesson arms itself on THE LOT until it has been finished or skipped once (store key coachDone); the pause menu
// can replay it. `?dev` URLs never auto-arm (other tooling drives the car there); add `&coach` to force it.
import { h } from './pedals.js';
import { store } from './store.js';

const Q = typeof location !== 'undefined' ? location.search : '';
const DEV = /[?&]dev\b/.test(Q), FORCE = /[?&]coach\b/.test(Q);
const GLYPH = {
  keys: { gas: ['W'], steer: ['A', 'D'], hb: ['SPACE'], clutch: ['SHIFT'], reset: ['R'], up: ['E'], skip: ['ENTER'] },
  gamepad: { gas: ['RT'], steer: ['L-STICK'], hb: ['A'], clutch: ['LB'], reset: ['BACK'], up: ['B'], skip: [] },
  touch: { gas: ['GAS PEDAL'], steer: ['SLIDER'], hb: ['HANDBRAKE'], reset: ['↻'], up: ['▲'], skip: [] },
  gyro: { gas: ['GAS PEDAL'], steer: ['TILT'], hb: ['HANDBRAKE'], reset: ['↻'], up: ['▲'], skip: [] },
  remote: { gas: ['GAS PEDAL'], steer: ['TILT'], hb: ['HANDBRAKE'], reset: ['RESET'], up: ['▲'], skip: [] },
};
const keys = (list) => list.map((k) => `<kbd>${k}</kbd>`).join('');
// the four moves (step 0 is just "get moving")
const STEPS = [
  { id: 'speed', title: 'BUILD SPEED', text: (K) => `Drift cars break traction three ways: the handbrake lever, a stab of brake to shift weight, or a clutch kick. All three work here. First, hold ${keys(K.gas)} and get rolling.` },
  { id: 'init', title: 'PULL THE HANDBRAKE', text: (K) => `Turn in with ${keys(K.steer)}, then give ${keys(K.hb)} a quick pull. It locks the rear wheels and the tail steps out.` },
  { id: 'catch', title: 'CATCH THE SLIDE', text: (K) => `Steer the other way with ${keys(K.steer)}, toward where the car is sliding.` },
  { id: 'hold', title: 'HOLD IT ON THE THROTTLE', text: (K) => `Balance the angle with ${keys(K.gas)}. More gas, more angle. Keep the needle in the bright zone.` },
  { id: 'link', title: 'LINK THE NEXT ONE', text: (K) => `Flick it the other way before the chain timer runs out. Every link raises the multiplier.` },
];
const HINT_MAX_LIFETIME = 4, HINT_GAP = 14;

export class Coach {
  constructor(hud) {
    this.hud = hud;
    this.el = h('div', 'dh-coach off', hud.el, `
      <div class="co-top"><span class="co-k">HOW TO DRIFT</span><span class="co-pips">${'<i></i>'.repeat(4)}</span><button class="co-skip" type="button">SKIP</button></div>
      <div class="co-title"></div><div class="co-text"></div>
      <div class="co-bar"><i></i></div><div class="co-sub"></div>`);
    this.hintEl = h('div', 'dh-hint off', hud.el, '<b></b><span></span>');
    const q = (s) => this.el.querySelector(s);
    this.n = { title: q('.co-title'), text: q('.co-text'), bar: q('.co-bar i'), sub: q('.co-sub'), pips: [...this.el.querySelectorAll('.co-pips i')], skip: q('.co-skip'), hintT: this.hintEl.querySelector('b'), hintS: this.hintEl.querySelector('span') };
    this.n.skip.addEventListener('click', (e) => { e.stopPropagation(); this.skip(); });
    window.addEventListener('keydown', (e) => { if (this.active && e.code === 'Enter' && !e.repeat && this.playing()) { e.preventDefault(); this.skip(); } });
    this.active = false; this.step = -1; this.shown = {}; this.sess = {};
    this.reset();
  }
  playing() { const g = this.hud.game; return !g || g.state === 'play' || g.state === 'countdown'; }
  mode(d) { const g = this.hud.game, m = g && g.input && g.input.mode; return GLYPH[m] ? m : d && d.touch ? 'touch' : 'keys'; }

  /** called from DriftHUD.reset() (every run start) */
  reset() {
    this.checked = false; this.t = 0; this.hintUntil = 0; this.hintCd = 6; this.acc = {}; this.c = {}; this.h = null; this.finUntil = 0; this.holdT = undefined;
    this.el.classList.add('off'); this.hintEl.classList.add('off');
    this.active = false; this.step = -1;
    this.hud.el.classList.remove('coaching');
  }
  /** start the lesson now (pause menu "HOW TO DRIFT", or auto on THE LOT) */
  start() {
    this.active = true; this.step = -1; this.done = 0; this.acc = {}; this.c = {};
    this.el.classList.remove('off', 'fin'); this.hud.el.classList.add('coaching');
    this.hintEl.classList.add('off');
    this.go(0, null);
  }
  skip() { if (!this.active) return; store.set('coachDone', true); this.finish(false); }
  finish(ok) {
    this.active = false; this.step = -1; this.hud.el.classList.remove('coaching');
    if (ok) {
      store.set('coachDone', true);
      this.el.classList.add('fin');
      const K = GLYPH[this.mode(null)];
      this.n.title.textContent = 'THAT IS A DRIFT'; this.n.text.innerHTML = `Straighten up to bank the chain. Next, try starting a slide with a stab of brake on turn-in${K.clutch ? `, or a clutch kick with ${keys(K.clutch)}` : ''}. The handbrake also extends a slide that is dying.`;
      this.n.sub.textContent = ''; this.n.bar.style.transform = 'scaleX(1)';
      for (const p of this.n.pips) p.className = 'on';
      this.finUntil = 8;
    } else { this.el.classList.add('off'); this.finUntil = 0; }
  }
  go(i, d) {
    this.step = i; this.acc = { t: 0, a: 0, b: 0, mult0: d ? d.mult || 1 : 1, slow: 0 };
    const K = GLYPH[this.mode(d)], s = STEPS[i];
    this.n.title.textContent = s.title; this.n.text.innerHTML = s.text(K);
    this.n.sub.textContent = ''; this.c.sub = '';
    this.n.bar.style.transform = 'scaleX(0)'; this.c.bar = 0;
    this.n.pips.forEach((p, k) => { p.className = k < i - 1 ? 'on' : k === i - 1 ? 'cur' : ''; });
    this.n.title.classList.remove('kick'); void this.n.title.offsetWidth; this.n.title.classList.add('kick');
    this.n.skip.innerHTML = 'SKIP' + keys(K.skip);
  }
  sub(t) { if (t === this.c.sub) return; this.c.sub = t; this.n.sub.textContent = t; }
  bar(v) { const q = Math.round(Math.max(0, Math.min(1, v)) * 50); if (q === this.c.bar) return; this.c.bar = q; this.n.bar.style.transform = `scaleX(${q / 50})`; }

  hint(id, title, html, dur = 5) {
    if (this.hintCd > 0 || (this.sess[id] || 0) >= 2 || store.get('hint_' + id, 0) >= HINT_MAX_LIFETIME) return false;
    this.sess[id] = (this.sess[id] || 0) + 1; store.bump('hint_' + id);
    this.n.hintT.textContent = title; this.n.hintS.innerHTML = html;
    this.hintEl.classList.add('off'); void this.hintEl.offsetWidth; this.hintEl.classList.remove('off');
    this.hintUntil = dur; this.hintCd = dur + HINT_GAP;
    return true;
  }

  update(d, dt) {
    const g = this.hud.game, playing = !g || g.state === 'play';
    if (!this.checked) {
      this.checked = true;
      if (FORCE || (!DEV && g && g.mapId === 'lot' && !store.get('coachDone'))) this.start();
    }
    if (this.finUntil > 0) { this.finUntil -= dt; if (this.finUntil <= 0) this.el.classList.add('off'); }
    if (this.hintUntil > 0) { this.hintUntil -= dt; if (this.hintUntil <= 0) this.hintEl.classList.add('off'); }
    if (this.hintCd > 0) this.hintCd -= dt;
    if (!playing) return;
    const kmh = (d.unit === 'MPH' ? 1.609 : 1) * (d.speed || 0), ang = d.angle || 0, aa = Math.abs(ang);
    const A = this.acc;
    if (this.active) {
      // a timed free map (THE LOT): the lesson holds the clock
      if (g && g.run && g.run.limit) { if (this.holdT === undefined) this.holdT = g.run.time; g.run.time = this.holdT; }
      A.t += dt;
      // wedged against something: the lesson cannot continue until the car is free
      A.stuck = kmh < 3 && d.throttle > 0.5 && A.t > 3 ? (A.stuck || 0) + dt : 0;
      if (A.stuck > 2.5) { this.n.sub.innerHTML = `Stuck? ${keys(GLYPH[this.mode(d)].reset)} puts you back in the open.`; this.c.sub = 'stuck'; return; }
      const id = STEPS[this.step].id;
      if (id === 'speed') {
        this.bar(kmh / 40);
        if (d.drifting && aa > 14) { this.go(2, d); return; }               // already sliding: skip ahead, the lesson follows the player
        if (kmh >= 40) this.go(1, d);
        else if (A.t > 6 && kmh < 8) this.sub('Hold the throttle to move.');
      } else if (id === 'init') {
        if (d.handbrake > 0.5 && kmh > 28 && Math.abs(d.steer || 0) >= 0.15) A.a = 1.6;                       // pulled it at speed: now watch for the tail stepping out
        if (A.a > 0) { A.a -= dt; this.bar(0.5 + Math.min(0.5, aa / 28)); if (aa > 14) { this.go(2, d); return; } }
        else this.bar(0);
        if (A.a <= 0 && d.drifting && aa > 16) { this.go(2, d); this.sub('That works too: brake stabs and clutch kicks also break traction.'); return; }
        if (kmh < 22) { A.slow += dt; if (A.slow > 1.4) { this.go(0, d); this.sub('Too slow. Speed first, then the handbrake.'); } } else A.slow = 0;
        if (A.a <= 0 && d.handbrake > 0.5 && Math.abs(d.steer || 0) < 0.15) this.sub('Steer into the corner first, then pull it.');
        else if (A.a <= 0 && A.t > 7) this.sub('Turn, then pull the handbrake for half a second.');
      } else if (id === 'catch') {
        // countersteer = steering toward the slide (same sign as the slip angle)
        if (aa > 10 && Math.abs(d.steer || 0) > 0.12 && Math.sign(d.steer) === Math.sign(ang)) A.a += dt;
        if (d.drifting) A.b += dt;
        this.bar(Math.max(A.a / 0.6, A.b / 1.6));
        if (A.a >= 0.6 || A.b >= 1.6) { this.go(3, d); return; }
        if (aa > 100) { this.go(1, d); this.sub('Spun it. Catch it sooner and ease off the gas.'); }
        else if (aa < 6 && A.t > 2.5) { this.go(1, d); this.sub('It straightened up. Pull the handbrake again.'); }
      } else if (id === 'hold') {
        if (d.drifting) { A.a += dt; A.b = 0; } else { A.b += dt; if (A.b > 0.5) A.a = Math.max(0, A.a - dt * 2); }
        this.bar(A.a / 2.4);
        if (A.a >= 2.4) { this.go(4, d); return; }
        if (aa > 100) { A.a = 0; this.sub('Too much angle. Lift a little before it spins.'); }
        else if (!d.drifting && kmh < 22) this.sub('Out of speed. Build it up and slide again.');
        else if (!d.drifting && aa < 8 && A.b > 1) this.sub('Grip came back. Handbrake again, then gas.');
        else if (d.drifting) this.sub(d.throttle < 0.3 ? 'More throttle to keep it sliding.' : '');
      } else if (id === 'link') {
        // a link = the slide changes direction while the chain is still alive (a multiplier that only grew with time does not count)
        const sg = aa > 12 && d.drifting ? Math.sign(ang) : 0;
        if (sg) { if (A.dir && sg !== A.dir) { this.finish(true); return; } A.dir = sg; }
        if (!d.drifting && !(d.chain > 0)) A.dir = 0;                        // banked or lost: start the pair again
        this.bar(A.dir ? 0.5 : 0.1);
        if (!A.dir && A.t > 5) this.sub('Start a slide, then swing it the other way.');
        else if (A.dir) this.sub(A.dir > 0 ? 'Now flick it back the other way.' : 'Now flick it back the other way.');
      }
      return;
    }
    this.holdT = undefined;

    // ---- contextual hints (never during the lesson)
    if (DEV && !FORCE) return;
    const K = GLYPH[this.mode(d)];
    this.t += dt;
    const H = this.h || (this.h = { wrong: 0, off: 0, stuck: 0, nohb: 0, lim: 0 });
    H.wrong = d.wrongWay ? H.wrong + dt : 0;
    H.off = d.offRoad ? H.off + dt : 0;
    H.stuck = kmh < 4 && d.throttle > 0.5 ? H.stuck + dt : 0;
    H.lim = d.limiter ? H.lim + dt : 0;
    if (d.handbrake > 0.5 || d.drifting) H.used = true;
    if (H.wrong > 2.5) this.hint('wrong', 'WRONG WAY', `Turn around, or press ${keys(K.reset)} to be put back on the road.`);
    else if (H.off > 3 || H.stuck > 3.5) this.hint('reset', 'STUCK?', `${keys(K.reset)} puts you back on the road.`);
    else if (aa > 105 && kmh > 18) this.hint('spin', 'SPUN OUT', 'Add countersteer sooner and ease off the gas.');
    else if (H.lim > 1.6 && g && g.settings && g.settings.transmission === 'manual') this.hint('shift', 'ON THE LIMITER', `Shift up with ${keys(K.up)}.`);
    else if (!H.used && this.t > 22 && kmh > 40) this.hint('hb', 'USE THE HANDBRAKE', `Turn in, then tap ${keys(K.hb)} to kick the tail out.`);
  }
}
