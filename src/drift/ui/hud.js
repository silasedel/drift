// DRIFT WORLD — drift HUD. Plain DOM + two small inline SVG gauges (tachometer, slip-angle arc).
// update() runs every frame: every write below is guarded by a "did the shown value change" check and touches
// only transform / opacity / stroke-dasharray / textContent of a cached node. Nothing here uses timers or rAF
// for state — transient things (popups, banner, toast, countdown) expire inside update(dt), with a wall-clock
// safety net so they also clear while the game is not ticking the HUD.
import './style.css';
import { h, clamp, num, ICON } from './pedals.js';
import { Coach } from './coach.js';
import { store } from './store.js';

export const fmtTime = (t) => {
  if (t === null || t === undefined || !isFinite(t)) return '-:--.--';
  t = Math.max(0, t);
  let m = Math.floor(t / 60), cs = Math.round((t - m * 60) * 100);
  if (cs >= 6000) { m++; cs -= 6000; }
  const s = Math.floor(cs / 100), c = cs - s * 100;
  return `${m}:${s < 10 ? '0' : ''}${s}.${c < 10 ? '0' : ''}${c}`;
};

// ---- tachometer geometry (viewBox 200×200, angles in clock degrees: 0 = 12 o'clock, clockwise positive)
const T_CX = 100, T_CY = 100, T_R = 84, T_A0 = -135, T_SWEEP = 270;
const T_LEN = T_R * T_SWEEP * Math.PI / 180;
const pol = (cx, cy, r, deg) => { const a = deg * Math.PI / 180; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; };
const arc = (cx, cy, r, a0, a1) => {
  const [x0, y0] = pol(cx, cy, r, a0), [x1, y1] = pol(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
function tachFace(redline, dialMax) {
  const f = (rpm) => T_A0 + T_SWEEP * rpm / dialMax;
  let s = `<path class="t-track" d="${arc(T_CX, T_CY, T_R, T_A0, T_A0 + T_SWEEP)}"/>`;
  s += `<path class="t-red" d="${arc(T_CX, T_CY, T_R, f(redline), T_A0 + T_SWEEP)}"/>`;
  for (let rpm = 0; rpm <= dialMax; rpm += 500) {
    const major = rpm % 1000 === 0, a = f(rpm), hot = rpm >= redline;
    const [x0, y0] = pol(T_CX, T_CY, major ? 69 : 74, a), [x1, y1] = pol(T_CX, T_CY, 79, a);
    s += `<path class="t-tick${major ? ' maj' : ''}${hot ? ' hot' : ''}" d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}"/>`;
    if (major) { const [tx, ty] = pol(T_CX, T_CY, 58, a); s += `<text class="t-num${hot ? ' hot' : ''}" x="${tx.toFixed(1)}" y="${(ty + 4.5).toFixed(1)}">${rpm / 1000}</text>`; }
  }
  return s;
}

// ---- slip-angle arc (viewBox 320×70): ±90° of body slip drawn over ±38° of a shallow arc
const G_CX = 160, G_CY = 236, G_R = 220, G_HALF = 38, G_MAX = 90;
const G_LEN = G_R * (2 * G_HALF) * Math.PI / 180;
function angleFace() {
  const z0 = 35 * G_HALF / G_MAX, z1 = 62 * G_HALF / G_MAX;   // the scoring sweet zone, both ways
  let s = `<path class="g-track" d="${arc(G_CX, G_CY, G_R, -G_HALF, G_HALF)}"/><path class="g-zone" d="${arc(G_CX, G_CY, G_R, z0, z1)}"/><path class="g-zone" d="${arc(G_CX, G_CY, G_R, -z1, -z0)}"/>`;
  for (let d = -90; d <= 90; d += 15) {
    const a = d * G_HALF / G_MAX, major = d % 30 === 0;
    const [x0, y0] = pol(G_CX, G_CY, G_R - (major ? 11 : 7), a), [x1, y1] = pol(G_CX, G_CY, G_R - 3, a);
    s += `<path class="g-tick${major ? ' maj' : ''}" d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}"/>`;
    if (major && Math.abs(d) >= 60) { const [tx, ty] = pol(G_CX, G_CY, G_R - 21, a); s += `<text class="g-num" x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}">${Math.abs(d)}</text>`; }
  }
  return s;
}

const GRADES = { '': 0, GOOD: 1, GREAT: 2, INSANE: 3 };
const POP_LIFE = { bank: 1.7, link: 1.3, clip: 1.4, wall: 1.3, speed: 1.3, fail: 1.7, info: 1.6 };
// always-visible control legend for the first runs (settings.hudHints: 'auto' = first runs | 'on' | 'off'); rows light up as you use them
const LEGEND = {
  keys: [['gas', 'W|↑', 'GAS'], ['brake', 'S|↓', 'BRAKE'], ['steer', 'A|D', 'STEER'], ['hb', 'SPACE', 'HANDBRAKE'], ['', 'SHIFT', 'CLUTCH KICK'], ['', 'R', 'RESET'], ['', 'C', 'CAMERA']],
  gamepad: [['gas', 'RT', 'GAS'], ['brake', 'LT', 'BRAKE'], ['steer', 'L-STICK', 'STEER'], ['hb', 'A', 'HANDBRAKE'], ['', 'LB', 'CLUTCH KICK'], ['', 'BACK', 'RESET'], ['', 'Y', 'CAMERA']],
};
const LEGEND_RUNS = 6;
const DEV_URL = typeof location !== 'undefined' && /[?&]dev\b/.test(location.search) && !/[?&]coach\b/.test(location.search);
const MULT_HEAT = (m) => (m >= 7 ? 3 : m >= 4 ? 2 : m >= 2 ? 1 : 0);
const C_ARROW = '<svg class="c-turn" viewBox="0 0 32 32"><path d="M9 29V16a8 8 0 0 1 8-8h8M20 2l6 6-6 6"/></svg><svg class="c-hair" viewBox="0 0 32 32"><path d="M8 29V13a7.5 7.5 0 0 1 15 0v10M17 18l6 7 6-7"/></svg>';
const MAX_POPS = 3;
const TIERS = [['bronze', 'BRONZE'], ['silver', 'SILVER'], ['gold', 'GOLD']];

export class DriftHUD {
  constructor(root) {
    const el = this.el = h('div', 'dh hidden', root);
    el.innerHTML = `
      <div class="dh-shade"></div>
      <div class="dh-tl">
        <div class="dh-k">TIME</div>
        <div class="dh-time">0:00.00</div>
        <div class="dh-rail"><div class="dh-rtrack"><i class="dh-rfill"></i></div><i class="dh-rmark"></i><span class="dh-rs">START</span><span class="dh-rp">0%</span><span class="dh-re">FINISH</span></div>
        <div class="dh-free">FREE RUN</div>
      </div>
      <div class="dh-tr">
        <div class="dh-k">SCORE</div>
        <div class="dh-score">0</div>
        <div class="dh-stars">${`<i>${ICON.star}</i>`.repeat(3)}</div>
        <div class="dh-next"><span class="dh-nk"></span><b class="dh-nv"></b></div>
        <div class="dh-nbar"><i></i></div>
        <div class="dh-best"><span>BEST</span><b></b></div>
        <div class="dh-lapsc off"><span>THIS LAP</span><b></b></div>
      </div>
      <div class="dh-drift idle g0">
        <svg class="dh-gauge" viewBox="0 0 320 70" aria-hidden="true">${angleFace()}<path class="g-fill" d="${arc(G_CX, G_CY, G_R, -G_HALF, G_HALF)}"/><g class="g-mark"><path d="M160 12l-8-12h16z"/><path class="g-line" d="M160 11v13"/></g></svg>
        <div class="dh-ang"><b>0</b><span>°</span></div>
        <div class="dh-grade"></div>
        <div class="dh-chain off"><div class="dh-crow"><b class="dh-cv">0</b><span class="dh-mult">×1</span></div><div class="dh-ctime"><i></i></div></div>
      </div>
      <div class="dh-pops"></div>
      <div class="dh-keys off"></div>
      <div class="dh-corner off">${C_ARROW}<div><b></b><span></span></div></div>
      <div class="dh-map off"><svg viewBox="0 0 100 100" aria-hidden="true"><path class="m-track"/><path class="m-done" pathLength="1"/><circle class="m-fin" r="3.2"/></svg><i class="m-car"></i></div>
      <div class="dh-warn off"><span></span></div>
      <div class="dh-count off"><b></b></div>
      <div class="dh-banner off"><b></b><span></span></div>
      <div class="dh-toast off"><b></b><span></span></div>
      <div class="dh-inputs">
        <div class="dh-bars">
          <div class="dh-bar thr"><div><i></i></div><span>THR</span></div>
          <div class="dh-bar brk"><div><i></i></div><span>BRK</span></div>
          <div class="dh-bar hbk"><div><i></i></div><span>E-BRK</span></div>
        </div>
        <div class="dh-steer"><i class="mid"></i><i class="dot"></i></div>
      </div>
      <div class="dh-tach">
        <svg viewBox="0 0 200 200" aria-hidden="true"><circle class="t-bg" cx="100" cy="100" r="97"/><g class="t-face"></g><path class="t-sweep" d="${arc(T_CX, T_CY, T_R, T_A0, T_A0 + T_SWEEP)}"/><g class="t-needle"><path d="M97.6 60L100 6l2.4 54z"/></g></svg>
        <div class="dh-leds">${'<i></i>'.repeat(5)}</div>
        <div class="dh-gear">N</div>
        <div class="dh-rpmk">RPM ×1000</div>
        <div class="dh-speed"><b>0</b><span>KM/H</span></div>
      </div>`;
    const q = (s) => el.querySelector(s);
    this.n = {
      time: q('.dh-time'), tl: q('.dh-tl'), rfill: q('.dh-rfill'), rmark: q('.dh-rmark'), rp: q('.dh-rp'),
      score: q('.dh-score'), stars: [...el.querySelectorAll('.dh-stars i')], nk: q('.dh-nk'), nv: q('.dh-nv'), nbar: q('.dh-nbar i'), next: q('.dh-tr'),
      best: q('.dh-best'), bestV: q('.dh-best b'),
      drift: q('.dh-drift'), gfill: q('.g-fill'), gmark: q('.g-mark'), ang: q('.dh-ang b'), grade: q('.dh-grade'),
      chain: q('.dh-chain'), cv: q('.dh-cv'), mult: q('.dh-mult'), ctime: q('.dh-ctime'), ctimeI: q('.dh-ctime i'),
      pops: q('.dh-pops'), warn: q('.dh-warn'), warnT: q('.dh-warn span'), count: q('.dh-count'), countT: q('.dh-count b'),
      banner: q('.dh-banner'), bannerT: q('.dh-banner b'), bannerS: q('.dh-banner span'), toast: q('.dh-toast'), toastT: q('.dh-toast b'), toastS: q('.dh-toast span'),
      thr: q('.dh-bar.thr i'), brk: q('.dh-bar.brk i'), hbk: q('.dh-bar.hbk i'), hbkBar: q('.dh-bar.hbk'), dot: q('.dh-steer .dot'),
      tach: q('.dh-tach'), face: q('.t-face'), sweep: q('.t-sweep'), needle: q('.t-needle'), leds: q('.dh-leds'), gear: q('.dh-gear'),
      spd: q('.dh-speed b'), unit: q('.dh-speed span'),
      keys: q('.dh-keys'), rs: q('.dh-rs'), re: q('.dh-re'), lapsc: q('.dh-lapsc'), lapscV: q('.dh-lapsc b'),
      map: q('.dh-map'), mtrack: q('.m-track'), mdone: q('.m-done'), mfin: q('.m-fin'), mcar: q('.m-car'), corner: q('.dh-corner'), cornerT: q('.dh-corner b'), cornerD: q('.dh-corner span'),
    };
    this.game = null; this.popQ = []; this.compact = false;
    this.mqSmall = typeof matchMedia === 'function' ? matchMedia('(max-height: 520px)') : { matches: false };
    this.coach = new Coach(this);
    this.popList = [];
    this.c = {};
    this.vScore = 0; this.vChain = 0;
    this.until = { count: 0, banner: 0, toast: 0 };
    this._sweep = setInterval(() => this.expire(performance.now()), 500);   // safety net only (see header)
    this.setRedline(8000);
    this.reset();
  }

  show(b) { b = !!b; if (b === this.visible) return; this.visible = b; this.el.classList.toggle('hidden', !b); }
  /** optional: lets the HUD draw the minimap / next-corner call and run the drift lesson. Reads only (see coach.js and updateTrack). */
  setGame(game) { this.game = game; }

  reset() {
    this.c = {}; this.vScore = 0; this.vChain = 0; this.warnText = null;
    for (const p of this.popList) p.el.remove();
    this.popList.length = 0; if (this.popQ) this.popQ.length = 0;
    this.runs = DEV_URL ? 99 : store.bump('runs');
    if (this.coach) this.coach.reset();
    const n = this.n;
    n.count.classList.add('off'); n.banner.classList.add('off'); n.toast.classList.add('off'); n.warn.classList.add('off');
    this.until.count = this.until.banner = this.until.toast = 0;
  }

  /** tach numerals: redline in rpm. Optional — the game may pass d.redline in update(); default 8000. */
  setRedline(rpm) {
    rpm = clamp(Math.round(Number(rpm) || 8000), 3000, 13000);
    if (rpm === this.redline) return;
    this.redline = rpm;
    this.dialMax = (Math.floor(rpm / 1000) + 1) * 1000;
    this.n.face.innerHTML = tachFace(rpm, this.dialMax);
    this.c.rf = -1;
  }

  update(d, dt = 1 / 60) {
    if (!d) return;
    const n = this.n, c = this.c;
    dt = dt > 0 ? dt : 0;
    if (d.redline && d.redline !== c.redlineIn) { c.redlineIn = d.redline; this.setRedline(d.redline); }
    const touch = !!d.touch;
    if (touch !== c.touch) { c.touch = touch; this.el.classList.toggle('touch', touch); }
    const lefty = touch && !!(this.game && this.game.settings && this.game.settings.touchLayout === 'left');
    if (lefty !== c.lefty) { c.lefty = lefty; this.el.classList.toggle('lefty', lefty); }
    const compact = touch || this.mqSmall.matches;      // small screens: one popup at a time, right under the chain, never over the car
    if (compact !== c.compact) { c.compact = compact; this.compact = compact; this.el.classList.toggle('compact', compact); }

    // ---- speed / gear / tach
    const spd = Math.max(0, Math.round(d.speed || 0));
    if (spd !== c.spd) { c.spd = spd; n.spd.textContent = spd; }
    const unit = d.unit || 'KM/H';
    if (unit !== c.unit) { c.unit = unit; n.unit.textContent = unit; }
    const gear = String(d.gear ?? 'N');
    if (gear !== c.gear) { c.gear = gear; n.gear.textContent = gear; n.gear.classList.remove('kick'); void n.gear.offsetWidth; n.gear.classList.add('kick'); }
    const rpm01 = clamp(d.rpm01 || 0, 0, 1.04);
    const rf = Math.round(clamp(rpm01 * this.redline / this.dialMax, 0, 1) * 540) / 540;
    if (rf !== c.rf) {
      c.rf = rf;
      n.needle.style.transform = `rotate(${(T_A0 + T_SWEEP * rf).toFixed(1)}deg)`;
      n.sweep.style.strokeDasharray = `${(T_LEN * rf).toFixed(1)} ${T_LEN + 4}`;
    }
    const lim = !!d.limiter, led = rpm01 < 0.8 ? 0 : Math.min(5, 1 + Math.floor((rpm01 - 0.8) / 0.04));
    const ledKey = lim || rpm01 >= 0.97 ? 9 : led;
    if (ledKey !== c.led) { c.led = ledKey; n.leds.className = 'dh-leds l' + ledKey; n.tach.classList.toggle('hot', ledKey === 9); }

    // ---- inputs
    const thr = Math.round(clamp(d.throttle || 0, 0, 1) * 50), brk = Math.round(clamp(d.brake || 0, 0, 1) * 50), hbk = Math.round(clamp(Number(d.handbrake) || 0, 0, 1) * 50);
    if (thr !== c.thr) { c.thr = thr; n.thr.style.transform = `scaleY(${thr / 50})`; }
    if (brk !== c.brk) { c.brk = brk; n.brk.style.transform = `scaleY(${brk / 50})`; }
    if (hbk !== c.hbk) { c.hbk = hbk; n.hbk.style.transform = `scaleY(${hbk / 50})`; n.hbkBar.classList.toggle('on', hbk > 25); }
    const st = Math.round(clamp(d.steer || 0, -1, 1) * 50);
    if (st !== c.st) { c.st = st; n.dot.style.transform = `translate3d(${st}%,0,0)`; }

    // ---- drift block
    const chainTarget = Math.max(0, Math.round(d.chain || 0));
    const live = !!d.drifting || chainTarget > 0;
    if (live !== c.live) { c.live = live; n.drift.classList.toggle('idle', !live); }
    const ang = clamp(d.angle || 0, -G_MAX, G_MAX), angQ = Math.round(ang * 2) / 2;
    if (angQ !== c.angQ) {
      c.angQ = angQ;
      n.gmark.style.transform = `rotate(${(angQ * G_HALF / G_MAX).toFixed(2)}deg)`;
      const seg = Math.abs(angQ) / G_MAX * G_LEN / 2;
      n.gfill.style.strokeDasharray = `0 ${(angQ >= 0 ? G_LEN / 2 : G_LEN / 2 - seg).toFixed(1)} ${seg.toFixed(1)} ${G_LEN + 4}`;
    }
    const angI = Math.round(Math.abs(ang));
    if (angI !== c.angI) { c.angI = angI; n.ang.textContent = angI; }
    const grade = d.grade || '';
    if (grade !== c.grade) {
      c.grade = grade;
      n.grade.textContent = grade;
      n.drift.classList.remove('g0', 'g1', 'g2', 'g3'); n.drift.classList.add('g' + (GRADES[grade] || 0));
      if (grade) { n.grade.classList.remove('kick'); void n.grade.offsetWidth; n.grade.classList.add('kick'); }
    }
    // chain score counts up towards its target, drops instantly
    if (chainTarget < this.vChain) this.vChain = chainTarget;
    else if (chainTarget > this.vChain) this.vChain = Math.min(chainTarget, this.vChain + Math.max(1, (chainTarget - this.vChain) * Math.min(1, dt * 14)));
    const cv = Math.round(this.vChain);
    if (cv !== c.cv) { c.cv = cv; n.cv.textContent = num(cv); }
    const mult = Math.max(1, d.mult || 1), multQ = Math.round(mult * 10) / 10;
    const chainOn = chainTarget > 0 || multQ > 1;
    if (chainOn !== c.chainOn) { c.chainOn = chainOn; n.chain.classList.toggle('off', !chainOn); }
    if (multQ !== c.mult) {
      const up = multQ > (c.mult || 1);
      c.mult = multQ;
      n.mult.textContent = '×' + (multQ % 1 ? multQ.toFixed(1) : multQ);
      n.mult.className = 'dh-mult h' + MULT_HEAT(multQ);
      n.drift.classList.toggle('hot', multQ >= 4);
      if (up) { n.mult.classList.remove('kick'); void n.mult.offsetWidth; n.mult.classList.add('kick'); }
    }
    const ct = Math.round(clamp(d.chainT ?? 1, 0, 1) * 100);
    if (ct !== c.ct) { c.ct = ct; n.ctimeI.style.transform = `scaleX(${ct / 100})`; }
    const ctLow = chainOn && ct < 30;
    if (ctLow !== c.ctLow) { c.ctLow = ctLow; n.ctime.classList.toggle('low', ctLow); }

    // ---- banked score, stars, next target
    const score = Math.max(0, Math.round(d.score || 0));
    if (score < this.vScore) this.vScore = score;
    else if (score > this.vScore) this.vScore = Math.min(score, this.vScore + Math.max(1, (score - this.vScore) * Math.min(1, dt * 7)));
    const sv = Math.round(this.vScore);
    if (sv !== c.sv) { c.sv = sv; n.score.textContent = num(sv); }
    const tg = d.targets || null, tKey = tg ? `${tg.bronze}|${tg.silver}|${tg.gold}` : '';
    if (tKey !== c.tKey) { c.tKey = tKey; c.stars = -1; c.nb = -1; n.next.classList.toggle('no-targets', !tg); }
    if (tg) {
      const vals = [tg.bronze, tg.silver, tg.gold];
      const stars = (score >= vals[0]) + (score >= vals[1]) + (score >= vals[2]);
      if (stars !== c.stars) {
        const was = c.stars; c.stars = stars;
        for (let i = 0; i < 3; i++) { const on = i < stars; n.stars[i].classList.toggle('on', on); if (on && was >= 0 && i >= was) { n.stars[i].classList.remove('kick'); void n.stars[i].offsetWidth; n.stars[i].classList.add('kick'); } }
        if (stars < 3) { n.nk.textContent = TIERS[stars][1]; n.nv.textContent = num(vals[stars]); n.nk.className = 'dh-nk ' + TIERS[stars][0]; }
        else { n.nk.textContent = 'ALL TARGETS'; n.nv.textContent = 'CLEARED'; n.nk.className = 'dh-nk gold'; }
      }
      const lo = stars > 0 ? vals[stars - 1] : 0, hi = stars < 3 ? vals[stars] : vals[2];
      const nb = stars >= 3 ? 100 : Math.round(clamp((score - lo) / Math.max(1, hi - lo), 0, 1) * 100);
      if (nb !== c.nb) { c.nb = nb; n.nbar.style.transform = `scaleX(${nb / 100})`; }
    }
    const best = d.best === null || d.best === undefined ? -1 : Math.round(d.best);
    if (best !== c.best) { c.best = best; n.best.classList.toggle('off', best < 0); if (best >= 0) n.bestV.textContent = num(best); }

    // ---- time / progress
    const tcs = Math.round((d.time || 0) * 100);
    if (tcs !== c.tcs) { c.tcs = tcs; n.time.textContent = fmtTime(tcs / 100); }
    const hasP = d.progress !== null && d.progress !== undefined;
    if (hasP !== c.hasP) { c.hasP = hasP; n.tl.classList.toggle('free', !hasP); }
    if (hasP) {
      const p = Math.round(clamp(d.progress, 0, 1) * 500) / 5;
      if (p !== c.p) { c.p = p; n.rfill.style.transform = `scaleX(${p / 100})`; n.rmark.style.transform = `translate3d(${p}%,0,0)`; }
      const pi = Math.round(p);
      if (pi !== c.pi) { c.pi = pi; n.rp.textContent = pi + '%'; }
    }

    // ---- laps (loop maps): d.lap (1-based), d.laps (total, 0 = open-ended), d.lapScore (points this lap)
    const lap = d.lap | 0, laps = d.laps | 0, lapKey = lap + '/' + laps;
    if (lapKey !== c.lapKey) {
      const was = c.lap || 0; c.lapKey = lapKey; c.lap = lap;
      n.tl.classList.toggle('laps', lap > 0);
      n.rs.textContent = lap > 0 ? 'LAP ' + lap + (laps ? ' / ' + laps : '') : 'START';
      n.re.textContent = lap > 0 ? '' : 'FINISH';
      if (was > 0 && lap > was) this.popup(laps && lap === laps ? 'FINAL LAP' : 'LAP ' + lap + (laps ? ' / ' + laps : ''), 'link');
    }
    const lsc = lap > 0 && d.lapScore !== undefined && d.lapScore !== null ? Math.round(d.lapScore) : -1;
    if (lsc !== c.lsc) { c.lsc = lsc; n.lapsc.classList.toggle('off', lsc < 0); if (lsc >= 0) n.lapscV.textContent = num(lsc); }

    // ---- control legend
    const g = this.game, mode = g && g.input && g.input.mode, pref = (g && g.settings && g.settings.hudHints) || 'auto';
    const lkey = LEGEND[mode] && !touch && (pref === 'on' || (pref === 'auto' && this.runs <= LEGEND_RUNS)) ? mode : '';
    if (lkey !== c.lkey) {
      c.lkey = lkey; c.lg = c.lb = c.ls = c.lh = undefined;
      n.keys.classList.toggle('off', !lkey);
      if (lkey) n.keys.innerHTML = LEGEND[lkey].map(([id, k, l]) => `<div data-k="${id}"><span>${k.split('|').map((x) => `<kbd>${x}</kbd>`).join('')}</span><b>${l}</b></div>`).join('');
      this.lgRows = lkey ? { gas: n.keys.querySelector('[data-k="gas"]'), brake: n.keys.querySelector('[data-k="brake"]'), steer: n.keys.querySelector('[data-k="steer"]'), hb: n.keys.querySelector('[data-k="hb"]') } : null;
    }
    if (lkey && this.lgRows) {
      const R = this.lgRows, lg = thr > 3, lb = brk > 3, ls = Math.abs(st) > 6, lh = hbk > 25;
      if (lg !== c.lg) { c.lg = lg; R.gas.classList.toggle('on', lg); }
      if (lb !== c.lb) { c.lb = lb; R.brake.classList.toggle('on', lb); }
      if (ls !== c.ls) { c.ls = ls; R.steer.classList.toggle('on', ls); }
      if (lh !== c.lh) { c.lh = lh; R.hb.classList.toggle('on', lh); }
    }

    // ---- warnings (explicit setWarning wins, then WRONG WAY, then OFF ROAD)
    const w = this.warnText || (d.wrongWay ? 'WRONG WAY' : d.offRoad ? 'OFF ROAD' : '');
    if (w !== c.warn) { c.warn = w; if (w) n.warnT.textContent = w; n.warn.classList.toggle('off', !w); n.warn.classList.toggle('soft', w === 'OFF ROAD'); }

    // ---- transient lifetimes
    if (this.popList.length) {
      for (let i = this.popList.length - 1; i >= 0; i--) { const p = this.popList[i]; p.life -= dt; if (p.life <= 0) { p.el.remove(); this.popList.splice(i, 1); } }
    }
    if (this.popQ.length && !this.popList.length) { const q = this.popQ.shift(); this.showPop(q.text, q.kind, this.popQ.length ? 0.7 : (POP_LIFE[q.kind] || 1.5) * 0.85); }
    if (this.game) this.updateTrack(d);
    this.coach.update(d, dt);
    this.expire(performance.now());
  }

  expire(now) {
    const u = this.until, n = this.n;
    if (u.count && now >= u.count) { u.count = 0; n.count.classList.add('off'); }
    if (u.banner && now >= u.banner) { u.banner = 0; n.banner.classList.add('off'); }
    if (u.toast && now >= u.toast) { u.toast = 0; n.toast.classList.add('off'); }
    for (let i = this.popList.length - 1; i >= 0; i--) { const p = this.popList[i]; if (now >= p.dead) { p.el.remove(); this.popList.splice(i, 1); } }
  }

  /** kind: 'bank' | 'link' | 'clip' | 'wall' | 'speed' | 'fail' | 'info' */
  popup(text, kind = 'info') {
    if (this.compact) {
      // queue: the one on screen is cut short so a burst (bank + link + wall tap) reads as a quick ticker
      if (this.popList.length) { const cur = this.popList[0]; cur.life = Math.min(cur.life, 0.35); }
      this.popQ.push({ text, kind }); if (this.popQ.length > 4) this.popQ.shift();
      if (!this.popList.length) { const q = this.popQ.shift(); this.showPop(q.text, q.kind, (POP_LIFE[q.kind] || 1.5) * 0.85); }
      return;
    }
    while (this.popList.length >= MAX_POPS) this.popList.shift().el.remove();
    this.showPop(text, kind, POP_LIFE[kind] || 1.5);
  }
  showPop(text, kind, life) {
    const el = h('div', 'dh-pop k-' + kind, this.n.pops);
    el.textContent = text;
    el.style.animationDuration = life + 's';
    this.popList.push({ el, life, dead: performance.now() + life * 1000 + 400 });
  }

  // ---- minimap + next-corner call. Reads from the game: level.track (x, z, ds), level.road (sStart, sFinish, corners[]),
  //      veh (x, z, hintS), run.free. Free maps (THE LOT) have neither.
  updateTrack(d) {
    const g = this.game, n = this.n, c = this.c;
    let road = null, tr = null;
    try { road = g.level && g.level.road; tr = g.level && g.level.track; } catch (e) { road = null; }
    const free = !road || !tr || !(road.sFinish > road.sStart) || !!(g.run && g.run.free);
    if (road !== c.mRoad || free !== c.mFree) {
      c.mRoad = road; c.mFree = free; c.ci = 0; c.cKey = ''; c.mp = -1; c.mu = c.mv = -999;
      n.map.classList.toggle('off', free); n.corner.classList.add('off');
      if (!free) {
        const s0 = road.sStart, s1 = road.sFinish, N = 180, pts = [];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i <= N; i++) { const s = s0 + (s1 - s0) * i / N, x = -tr.x(s), y = -tr.z(s); pts.push(x, y); if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        const k = 84 / Math.max(1, maxX - minX, maxY - minY), ox = 50 - (minX + maxX) / 2 * k, oy = 50 - (minY + maxY) / 2 * k;
        this.mapFit = { k, ox, oy };
        let p = '';
        for (let i = 0; i < pts.length; i += 2) p += (i ? 'L' : 'M') + (pts[i] * k + ox).toFixed(1) + ' ' + (pts[i + 1] * k + oy).toFixed(1);
        n.mtrack.setAttribute('d', p); n.mdone.setAttribute('d', p);
        n.mfin.setAttribute('cx', (pts[pts.length - 2] * k + ox).toFixed(1)); n.mfin.setAttribute('cy', (pts[pts.length - 1] * k + oy).toFixed(1));
        this.corners = (road.corners || []).filter((q) => q.sApex > s0 && q.sApex < s1).map((q) => ({ s0: (q.i0 || 0) * (tr.ds || 1), sA: q.sApex, dir: q.dir, r: q.radius, a: q.angle }));
      }
    }
    if (free) return;
    const v = g.veh, f = this.mapFit;
    const mu = Math.round((-v.x * f.k + f.ox - 50) * 4) / 4, mv = Math.round((-v.z * f.k + f.oy - 50) * 4) / 4;
    if (mu !== c.mu || mv !== c.mv) { c.mu = mu; c.mv = mv; n.mcar.style.transform = `translate3d(${mu}%,${mv}%,0)`; }
    const mp = Math.round(clamp(d.progress || 0, 0, 1) * 200) / 200;
    if (mp !== c.mp) { c.mp = mp; n.mdone.style.strokeDasharray = `${mp} 1`; }
    // next corner: called from 220 m out, "NOW" from its entry to the apex
    const s = v.hintS || 0, cs = this.corners;
    if (c.ci > 0 && cs[c.ci - 1] && cs[c.ci - 1].sA > s + 4) c.ci = 0;                 // went backwards (reset)
    while (c.ci < cs.length && cs[c.ci].sA < s - 2) c.ci++;
    const q = cs[c.ci], dist = q ? q.s0 - s : Infinity;
    let key = '';
    if (q && dist < 220) { const dd = dist <= 0 ? 0 : Math.max(10, Math.round(dist / 10) * 10); key = c.ci + '|' + dd + '|' + (d.unit || ''); }
    if (key !== c.cKey) {
      c.cKey = key;
      n.corner.classList.toggle('off', !key);
      if (key) {
        const hair = q.a > 2.3 || q.r < 16, kind = hair ? 'HAIRPIN' : q.r < 32 ? 'TIGHT' : q.r < 70 ? 'MEDIUM' : 'FAST';
        const dd = dist <= 0 ? 0 : Math.max(10, Math.round(dist / 10) * 10), mph = d.unit === 'MPH';
        n.cornerT.textContent = kind + (q.dir === 'L' ? ' LEFT' : ' RIGHT');
        n.cornerD.textContent = dd === 0 ? 'NOW' : mph ? Math.round(dd * 3.281 / 50) * 50 + ' FT' : dd + ' M';
        n.corner.className = 'dh-corner ' + (q.dir === 'L' ? 'l' : 'r') + (hair ? ' hair' : '') + (dd <= 60 ? ' near' : '') + (kind === 'FAST' ? ' fast' : '');
      }
    }
  }

  /** '3' '2' '1' 'GO' … empty / null hides it. Anything that is not a digit auto-hides after a beat. */
  countdown(text) {
    const n = this.n;
    text = text === null || text === undefined ? '' : String(text);
    if (!text) { n.count.classList.add('off'); this.until.count = 0; return; }
    n.countT.textContent = text;
    const go = !/^\d+$/.test(text);
    n.count.className = 'dh-count' + (go ? ' go' : '');
    n.countT.classList.remove('kick'); void n.countT.offsetWidth; n.countT.classList.add('kick');
    this.until.count = performance.now() + (go ? 950 : 1400);
  }

  banner(title, sub = '', dur = 2.8) {
    const n = this.n;
    if (!title) { n.banner.classList.add('off'); this.until.banner = 0; return; }
    n.bannerT.textContent = title; n.bannerS.textContent = sub || '';
    n.banner.classList.add('off'); void n.banner.offsetWidth; n.banner.classList.remove('off');
    this.until.banner = performance.now() + dur * 1000;
  }

  toast(title, sub = '', dur = 3) {
    const n = this.n;
    if (!title) { n.toast.classList.add('off'); this.until.toast = 0; return; }
    n.toastT.textContent = title; n.toastS.textContent = sub || '';
    n.toast.classList.add('off'); void n.toast.offsetWidth; n.toast.classList.remove('off');
    this.until.toast = performance.now() + (dur || 3) * 1000;
  }

  /** sticky warning strip (e.g. 'RETURN TO THE ROAD'); null clears it and hands back to offRoad / wrongWay */
  setWarning(text) { this.warnText = text || null; }
}
