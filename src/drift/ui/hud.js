// DRIFT WORLD — drift HUD. Plain DOM + two small inline SVG gauges (tachometer, slip-angle arc).
// update() runs every frame: every write below is guarded by a "did the shown value change" check and touches
// only transform / opacity / stroke-dasharray / textContent of a cached node. Nothing here uses timers or rAF
// for state — transient things (popups, banner, toast, countdown) expire inside update(dt), with a wall-clock
// safety net so they also clear while the game is not ticking the HUD.
import './style.css';
import { h, clamp, num, ICON } from './pedals.js';
import { Coach } from './coach.js';
import { createDash } from './dash.js';
import { GOOD_ANGLE, INSANE_ANGLE } from '../scoring.js';

export const fmtTime = (t) => {
  if (t === null || t === undefined || !isFinite(t)) return '-:--.--';
  t = Math.max(0, t);
  let m = Math.floor(t / 60), cs = Math.round((t - m * 60) * 100);
  if (cs >= 6000) { m++; cs -= 6000; }
  const s = Math.floor(cs / 100), c = cs - s * 100;
  return `${m}:${s < 10 ? '0' : ''}${s}.${c < 10 ? '0' : ''}${c}`;
};

// angles in clock degrees: 0 = 12 o'clock, clockwise positive
const pol = (cx, cy, r, deg) => { const a = deg * Math.PI / 180; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; };
const arc = (cx, cy, r, a0, a1) => {
  const [x0, y0] = pol(cx, cy, r, a0), [x1, y1] = pol(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
// ---- slip-angle arc (viewBox 320×70): ±90° of body slip drawn over ±38° of a shallow arc
const G_CX = 160, G_CY = 236, G_R = 220, G_HALF = 38, G_MAX = 90;
const G_LEN = G_R * (2 * G_HALF) * Math.PI / 180;
function angleFace() {
  // [score2] the scoring tiers, both ways: GOOD (x1.5) is the highlighted band, INSANE (x2.5) the hot band out to the edge
  const z0 = GOOD_ANGLE * G_HALF / G_MAX, z1 = INSANE_ANGLE * G_HALF / G_MAX;
  let s = `<path class="g-track" d="${arc(G_CX, G_CY, G_R, -G_HALF, G_HALF)}"/><path class="g-zone" d="${arc(G_CX, G_CY, G_R, z0, z1)}"/><path class="g-zone" d="${arc(G_CX, G_CY, G_R, -z1, -z0)}"/>`;
  s += `<path class="g-hot" d="${arc(G_CX, G_CY, G_R, z1, G_HALF)}"/><path class="g-hot" d="${arc(G_CX, G_CY, G_R, -G_HALF, -z1)}"/>`;
  for (let d = -90; d <= 90; d += 15) {
    const a = d * G_HALF / G_MAX, major = d % 30 === 0;
    const [x0, y0] = pol(G_CX, G_CY, G_R - (major ? 11 : 7), a), [x1, y1] = pol(G_CX, G_CY, G_R - 3, a);
    s += `<path class="g-tick${major ? ' maj' : ''}" d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}"/>`;
    if (major && Math.abs(d) >= 60) { const [tx, ty] = pol(G_CX, G_CY, G_R - 21, a); s += `<text class="g-num" x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}">${Math.abs(d)}</text>`; }
  }
  return s;
}

const GRADES = { '': 0, GOOD: 2, INSANE: 3 };   // [score2] the angle tiers (scoring.js): g2 amber, g3 red
const POP_LIFE = { bank: 1.7, bonus: 1.7, mult: 1.6, link: 1.3, clip: 1.4, wall: 1.3, speed: 1.3, fail: 1.5, crash: 1.5, info: 1.6 };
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
        <div class="dh-k dh-sk">SCORE</div>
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
        <div class="dh-chain off"><b class="dh-cv">0</b><div class="dh-ctime"><i></i></div></div>
      </div>
      <div class="dh-pops"></div>
      <div class="dh-corner off">${C_ARROW}<div><b></b><span></span></div></div>
      <div class="dh-map off"><svg viewBox="0 0 100 100" aria-hidden="true"><path class="m-track"/><path class="m-done" pathLength="1"/><circle class="m-fin" r="2.4"/></svg><i class="m-car"></i></div>
      <div class="dh-warn off"><span></span></div>
      <div class="dh-count off"><b></b></div>
      <div class="dh-banner off"><b></b><span></span></div>
      <div class="dh-toast off"><b></b><span></span></div>`;
    // bottom right: the instrument cluster (shared with the phone controller, see dash.js)
    this.dash = createDash(el, { cls: 'dh-dash' });
    const q = (s) => el.querySelector(s);
    this.n = {
      time: q('.dh-time'), tl: q('.dh-tl'), rfill: q('.dh-rfill'), rmark: q('.dh-rmark'), rp: q('.dh-rp'),
      score: q('.dh-score'), stars: [...el.querySelectorAll('.dh-stars i')], nk: q('.dh-nk'), nv: q('.dh-nv'), nbar: q('.dh-nbar i'), next: q('.dh-tr'),
      best: q('.dh-best'), bestV: q('.dh-best b'), bestK: q('.dh-best span'), sk: q('.dh-sk'), lapscK: q('.dh-lapsc span'),
      drift: q('.dh-drift'), gfill: q('.g-fill'), gmark: q('.g-mark'), ang: q('.dh-ang b'), grade: q('.dh-grade'),
      chain: q('.dh-chain'), cv: q('.dh-cv'), ctime: q('.dh-ctime'), ctimeI: q('.dh-ctime i'),
      pops: q('.dh-pops'), warn: q('.dh-warn'), warnT: q('.dh-warn span'), count: q('.dh-count'), countT: q('.dh-count b'),
      banner: q('.dh-banner'), bannerT: q('.dh-banner b'), bannerS: q('.dh-banner span'), toast: q('.dh-toast'), toastT: q('.dh-toast b'), toastS: q('.dh-toast span'),
      rs: q('.dh-rs'), re: q('.dh-re'), lapsc: q('.dh-lapsc'), lapscV: q('.dh-lapsc b'),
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
    this.reset();
  }

  show(b) { b = !!b; if (b === this.visible) return; this.visible = b; this.el.classList.toggle('hidden', !b); }
  /** optional: lets the HUD draw the minimap / next-corner call and run the drift lesson. Reads only (see coach.js and updateTrack). */
  setGame(game) { this.game = game; }

  reset() {
    this.c = {}; this.vScore = 0; this.vChain = 0; this.warnText = null;
    for (const p of this.popList) p.el.remove();
    this.popList.length = 0; if (this.popQ) this.popQ.length = 0;
    if (this.coach) this.coach.reset();
    if (this.dash) this.dash.reset();
    const n = this.n;
    n.count.classList.add('off'); n.banner.classList.add('off'); n.toast.classList.add('off'); n.warn.classList.add('off');
    this.until.count = this.until.banner = this.until.toast = 0;
  }

  /** tach numerals: redline in rpm (the game passes d.redline in update(); default 8000) */
  setRedline(rpm) { this.dash.setRedline(rpm); }

  update(d, dt = 1 / 60) {
    if (!!d.practice !== this._practice) { this._practice = !!d.practice; this.el.classList.toggle('practice', this._practice); }   // [lead] the lot: angle gauge only
    if (!d) return;
    const n = this.n, c = this.c;
    dt = dt > 0 ? dt : 0;
    const touch = !!d.touch;
    if (touch !== c.touch) { c.touch = touch; this.el.classList.toggle('touch', touch); }
    const lefty = touch && !!(this.game && this.game.settings && this.game.settings.touchLayout === 'left');
    if (lefty !== c.lefty) { c.lefty = lefty; this.el.classList.toggle('lefty', lefty); }
    const compact = touch || this.mqSmall.matches;      // small screens: one popup at a time, right under the chain, never over the car
    if (compact !== c.compact) { c.compact = compact; this.compact = compact; this.el.classList.toggle('compact', compact); }

    // ---- instrument cluster: rpm sweep, shift lights, gear, speed, pedals, handbrake lamp, angle bar, boost / slip.
    //      Boost (turbo cars) and rear tire slip are read from the game object when it is attached (veh.boost, _slipN).
    const D = this._dash || (this._dash = {}), gm = this.game;
    D.redline = d.redline; D.rpm01 = d.rpm01; D.limiter = d.limiter; D.gear = d.gear; D.speed = d.speed; D.unit = d.unit;
    D.angle = d.angle; D.drifting = d.drifting; D.grade = d.grade; D.throttle = d.throttle; D.brake = d.brake; D.handbrake = d.handbrake;
    D.boost = d.boost; D.slip = d.slip;
    if (gm && gm.veh) {
      const v = gm.veh, sn = gm._slipN;
      if (D.boost === undefined && v.S && v.S.turbo && typeof v.boost === 'number') D.boost = v.boost;
      if (D.slip === undefined && sn) D.slip = Math.max(sn[2] || 0, sn[3] || 0);
    }
    this.dash.update(D);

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
      n.grade.textContent = '';   // the gauge's lit sections show the tier; no GOOD / INSANE words
      n.drift.classList.remove('g0', 'g1', 'g2', 'g3'); n.drift.classList.add('g' + (GRADES[grade] || 0));

    }
    // chain score counts up towards its target, drops instantly
    if (chainTarget < this.vChain) this.vChain = chainTarget;
    else if (chainTarget > this.vChain) this.vChain = Math.min(chainTarget, this.vChain + Math.max(1, (chainTarget - this.vChain) * Math.min(1, dt * 14)));
    const cv = Math.round(this.vChain);
    if (cv !== c.cv) { c.cv = cv; n.cv.textContent = num(cv); }
    // [score2] no multiplier badge: the named multipliers are popups (TRANSITION / DOCK / DAM DRIFT), the score just counts
    const chainOn = chainTarget > 0;
    if (chainOn !== c.chainOn) { c.chainOn = chainOn; n.chain.classList.toggle('off', !chainOn); }
    const ct = Math.round(clamp(d.chainT ?? 1, 0, 1) * 100);
    if (ct !== c.ct) { c.ct = ct; n.ctimeI.style.transform = `scaleX(${ct / 100})`; }
    const ctLow = chainOn && ct < 30;
    if (ctLow !== c.ctLow) { c.ctLow = ctLow; n.ctime.classList.toggle('low', ctLow); }

    // ---- [lap] circuits: the top right is a lap timer (this lap, best lap, last lap) instead of the score
    const lapMode = !!d.lapMode;
    if (lapMode !== c.lapMode) {
      c.lapMode = lapMode; c.sv = c.best = c.lsc = c.lt = c.bl = c.ll = undefined;
      n.next.classList.toggle('lapmode', lapMode);
      n.sk.textContent = lapMode ? 'LAP TIME' : 'SCORE'; n.bestK.textContent = lapMode ? 'BEST LAP' : 'BEST'; n.lapscK.textContent = lapMode ? 'LAST LAP' : 'THIS LAP';
    }
    if (lapMode) {
      const lt = Math.round((d.lapTime || 0) * 100);
      if (lt !== c.lt) { c.lt = lt; n.score.textContent = fmtTime(lt / 100); }
      const bl = d.bestLap > 0 ? Math.round(d.bestLap * 100) : -1, ll = d.lastLap > 0 ? Math.round(d.lastLap * 100) : -1;
      if (bl !== c.bl) { c.bl = bl; n.best.classList.remove('off'); n.bestV.textContent = bl < 0 ? '-:--.--' : fmtTime(bl / 100); }
      if (ll !== c.ll) { c.ll = ll; n.lapsc.classList.remove('off'); n.lapscV.textContent = ll < 0 ? '-:--.--' : fmtTime(ll / 100); }
    }
    // ---- banked score, stars, next target
    const score = Math.max(0, Math.round(d.score || 0));
    if (score < this.vScore) this.vScore = score;
    else if (score > this.vScore) this.vScore = Math.min(score, this.vScore + Math.max(1, (score - this.vScore) * Math.min(1, dt * 7)));
    const sv = Math.round(this.vScore);
    if (sv !== c.sv && !lapMode) { c.sv = sv; n.score.textContent = num(sv); }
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
    if (best !== c.best && !lapMode) { c.best = best; n.best.classList.toggle('off', best < 0); if (best >= 0) n.bestV.textContent = num(best); }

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
      // [score2] no LAP popup under the drift score: the game's lap toast already says it
    }
    const lsc = lap > 0 && d.lapScore !== undefined && d.lapScore !== null ? Math.round(d.lapScore) : -1;
    if (lsc !== c.lsc && !lapMode) { c.lsc = lsc; n.lapsc.classList.toggle('off', lsc < 0); if (lsc >= 0) n.lapscV.textContent = num(lsc); }

    // ---- warnings (explicit setWarning wins, then WRONG WAY, then OFF ROAD)
    const w = this.warnText || (d.wrongWay ? 'WRONG WAY' : '');   // [lead] no OFF ROAD banner: the grass and the shake already say so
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

  /** kind: 'bank' | 'bonus' | 'mult' | 'fail' | 'info' (older: 'link' | 'clip' | 'wall' | 'speed') */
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
        // [mm] the lap fitted to the box: every map's track fills the same 84 x 84 middle of the 100 x 100 box (8 units of padding
        // all round), centered, aspect kept. A long thin track is turned to the angle that lets it fill the box best (a minimap
        // that is not north-up anyway); THE RING's own projection (the lap as a ring) is fitted the same way, never turned.
        const s0 = road.sStart, s1 = road.sFinish, N = 240, raw = [], FIT = 84;
        const MX = g.level.miniXY || null;   // [ring2] a map can draw its own minimap projection (THE RING: the lap as a ring)
        for (let i = 0; i <= N; i++) { const s = s0 + (s1 - s0) * i / N, q = MX ? MX(tr.x(s), tr.z(s)) : null; raw.push(q ? q[0] : -tr.x(s), q ? q[1] : -tr.z(s)); }
        const box = (cs, sn) => { let a = Infinity, b = -Infinity, c2 = Infinity, d2 = -Infinity; for (let i = 0; i < raw.length; i += 2) { const u = raw[i] * cs - raw[i + 1] * sn, w = raw[i] * sn + raw[i + 1] * cs; if (u < a) a = u; if (u > b) b = u; if (w < c2) c2 = w; if (w > d2) d2 = w; } return [a, b, c2, d2]; };
        let rc = 1, rs = 0, bb = box(1, 0), side = Math.max(1e-6, bb[1] - bb[0], bb[3] - bb[2]);
        if (!MX) for (let deg = 3; deg < 180; deg += 3) { const t = deg * Math.PI / 180, cs = Math.cos(t), sn = Math.sin(t), b2 = box(cs, sn), sd = Math.max(b2[1] - b2[0], b2[3] - b2[2]); if (sd < side / 1.1 || (rs !== 0 && sd < side)) { rc = cs; rs = sn; bb = b2; side = sd; } }   // turn only for a real gain (>10%)
        // [mmc] the backdrop is a circle: the lap is centered on its smallest enclosing circle (Badoiu-Clarkson), not its box, so
        // the start and the finish sit as far in from the round edge as each other; that circle fills FIT across
        rc = 1; rs = 0; let cx = raw[0], cy = raw[1], R0 = 0;
        for (let it = 0; it < 300; it++) { let fx = cx, fy = cy, fd = -1; for (let i = 0; i < raw.length; i += 2) { const d = (raw[i] - cx) ** 2 + (raw[i + 1] - cy) ** 2; if (d > fd) { fd = d; fx = raw[i]; fy = raw[i + 1]; } } cx += (fx - cx) / (it + 2); cy += (fy - cy) / (it + 2); }
        for (let i = 0; i < raw.length; i += 2) R0 = Math.max(R0, Math.hypot(raw[i] - cx, raw[i + 1] - cy));
        const k = FIT / 2 / Math.max(1e-6, R0) * 1.08, ox = 50 - cx * k, oy = 50 - cy * k;   // (x1.08: a circle's fit is looser than a box's; the drawing may graze the padding)
        this.mapFit = { k, ox, oy, MX, rc, rs };
        const pts = []; for (let i = 0; i < raw.length; i += 2) pts.push((raw[i] * rc - raw[i + 1] * rs) * k + ox, (raw[i] * rs + raw[i + 1] * rc) * k + oy);
        let p = '';
        for (let i = 0; i < pts.length; i += 2) p += (i ? 'L' : 'M') + pts[i].toFixed(1) + ' ' + pts[i + 1].toFixed(1);
        n.mtrack.setAttribute('d', p); n.mdone.setAttribute('d', p);
        n.mfin.setAttribute('cx', pts[pts.length - 2].toFixed(1)); n.mfin.setAttribute('cy', pts[pts.length - 1].toFixed(1));
        this.corners = (road.corners || []).filter((q) => q.sApex > s0 && q.sApex < s1).map((q) => ({ s0: (q.i0 || 0) * (tr.ds || 1), sA: q.sApex, dir: q.dir, r: q.radius, a: q.angle }));
      }
    }
    if (free) return;
    const v = g.veh, f = this.mapFit;
    const cq = f.MX ? f.MX(v.x, v.z) : null, x0 = cq ? cq[0] : -v.x, y0 = cq ? cq[1] : -v.z;   // [mm] the same turn + fit as the track
    const mu = Math.round(((x0 * f.rc - y0 * f.rs) * f.k + f.ox - 50) * 4) / 4, mv = Math.round(((x0 * f.rs + y0 * f.rc) * f.k + f.oy - 50) * 4) / 4;
    if (mu !== c.mu || mv !== c.mv) { c.mu = mu; c.mv = mv; n.mcar.style.transform = `translate3d(${mu}%,${mv}%,0)`; }
    this.mapPeers(f);   // [mp] the other players in the lobby on this map: dots in their paint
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

  // [mp] lobby players on the minimap: one small dot each, in the color of their car's paint (mp.minimapPeers())
  mapPeers(f) {
    const g = this.game, n = this.n, ps = g.mp && g.mp.minimapPeers ? g.mp.minimapPeers() : [], D = this.mpDots || (this.mpDots = new Map());
    const keep = new Set();
    for (const p of ps) {
      let el = D.get(p.id); if (!el) { el = document.createElement('i'); el.className = 'm-peer'; n.map.insertBefore(el, n.mcar); D.set(p.id, el); }
      keep.add(p.id);
      const q = f.MX ? f.MX(p.x, p.z) : null, x0 = q ? q[0] : -p.x, y0 = q ? q[1] : -p.z;
      const mu = Math.round(((x0 * f.rc - y0 * f.rs) * f.k + f.ox - 50) * 4) / 4, mv = Math.round(((x0 * f.rs + y0 * f.rc) * f.k + f.oy - 50) * 4) / 4;
      const tf = `translate3d(${mu}%,${mv}%,0)`; if (el._tf !== tf) { el._tf = tf; el.style.transform = tf; }
      if (el._c !== p.color) { el._c = p.color; el.style.setProperty('--pc', p.color); }
    }
    for (const [id, el] of D) if (!keep.has(id)) { el.remove(); D.delete(id); }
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
    // [mp] the same banner already on screen (WAITING FOR PLAYERS, refreshed every second): only its text and time change.
    // Restarting the rise animation each time made it flicker in and out
    if (n.bannerT.textContent === title && !n.banner.classList.contains('off') && this.until.banner > performance.now()) { if (n.bannerS.textContent !== (sub || '')) n.bannerS.textContent = sub || ''; this.until.banner = performance.now() + dur * 1000; return; }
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
