// In-run HUD for DRIFTLINE II canyon runs.
// Plain DOM + one small canvas (compass). update() is called every frame: every DOM write below is
// guarded by a "did the displayed value change" check and uses transform / opacity / clip-path only.

const h = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const fmtTime = (t) => {
  if (t === null || t === undefined || !isFinite(t)) return '-:--.--';
  t = Math.max(0, t);
  let m = Math.floor(t / 60), cs = Math.round((t - m * 60) * 100);
  if (cs >= 6000) { m++; cs -= 6000; }
  const s = Math.floor(cs / 100), c = cs - s * 100;
  return `${m}:${s < 10 ? '0' : ''}${s}.${c < 10 ? '0' : ''}${c}`;
};
export const fmtDelta = (d) => (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2);

// Fixed-width character cells so fast-changing numerals never jitter. Only changed cells are written.
class Cells {
  constructor(parent, n, alignRight = true) {
    this.n = n; this.right = alignRight; this.cells = []; this.cur = [];
    for (let i = 0; i < n; i++) { const c = h('i', 'e', parent); this.cells.push(c); this.cur.push(''); }
  }
  set(str) {
    const n = this.n, len = str.length;
    for (let i = 0; i < n; i++) {
      const si = this.right ? len - (n - i) : i;
      const ch = si >= 0 && si < len ? str[si] : '';
      if (ch === this.cur[i]) continue;
      const c = this.cells[i], was = this.cur[i];
      this.cur[i] = ch;
      c.textContent = ch;
      if ((was === '') !== (ch === '')) c.classList.toggle('e', ch === '');
      const sep = ch === ':' || ch === '.' || ch === ',';
      if (sep !== (was === ':' || was === '.' || was === ',')) c.classList.toggle('sep', sep);
    }
  }
}

const HULL_PIPS = 10;
const POP_LIFE = { gate: 1000, near: 1100, boost: 1100, bad: 1300, perfect: 1400, combo: 1500, checkpoint: 1700 };
const COMPASS_LABELS = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

function crackSvg() {
  // deterministic radial fracture pattern
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let d = '';
  const cx = 500, cy = 300;
  for (let i = 0; i < 13; i++) {
    let a = (i / 13) * Math.PI * 2 + rnd() * 0.35, r = 14 + rnd() * 18;
    let x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.8;
    d += `M${x.toFixed(0)} ${y.toFixed(0)}`;
    const steps = 4 + Math.floor(rnd() * 3);
    for (let k = 0; k < steps; k++) {
      a += (rnd() - 0.5) * 0.5; r += 60 + rnd() * 120;
      x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r * 0.8;
      d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
      if (rnd() > 0.55) { const b = a + (rnd() > 0.5 ? 0.7 : -0.7), l = 30 + rnd() * 70; d += `M${x.toFixed(0)} ${y.toFixed(0)}L${(x + Math.cos(b) * l).toFixed(0)} ${(y + Math.sin(b) * l).toFixed(0)}M${x.toFixed(0)} ${y.toFixed(0)}`; }
    }
  }
  // two concentric shatter rings
  let ring = '';
  for (const R of [70, 170]) {
    for (let i = 0; i < 9; i++) {
      const a0 = (i / 9) * Math.PI * 2 + rnd(), a1 = a0 + 0.3 + rnd() * 0.3;
      ring += `M${(cx + Math.cos(a0) * R).toFixed(0)} ${(cy + Math.sin(a0) * R * 0.8).toFixed(0)}L${(cx + Math.cos(a1) * R * (0.9 + rnd() * 0.2)).toFixed(0)} ${(cy + Math.sin(a1) * R * 0.8).toFixed(0)}`;
    }
  }
  return `<svg viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice"><path d="${d}" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d="${ring}" fill="none" stroke="rgba(190,240,255,0.6)" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`;
}

export class RunHUD {
  constructor(root) {
    const el = this.el = h('div', 'rhud hidden', root); el.id = 'rhud';
    el.innerHTML = `
      <div class="rh-fx">
        <div class="rh-streaks"><i></i><i></i></div>
        <div class="rh-boostv"></div>
        <div class="rh-graze"></div>
        <div class="rh-ceil"></div>
        <div class="rh-dmg"></div>
        <div class="rh-crack">${crackSvg()}</div>
        <div class="rh-flash"></div>
      </div>
      <div class="rh-marker hide">
        <div class="rh-brk"><svg viewBox="0 0 64 64"><path d="M4 18V4h14M46 4h14v14M60 46v14H46M18 60H4V46" fill="none" stroke="currentColor" stroke-width="3"/><path d="M32 25l7 7-7 7-7-7z" fill="currentColor"/></svg></div>
        <div class="rh-arr"><svg viewBox="0 0 48 48"><path d="M10 6l20 18-20 18" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M26 10l16 14-16 14" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity="0.55"/></svg></div>
        <div class="rh-mdist"><b></b><span>NEXT GATE</span></div>
      </div>
      <div class="rh-tl rh-plate">
        <div class="rh-k">TIME</div>
        <div class="rh-time"></div>
        <div class="rh-row"><div class="rh-gate"><span class="rh-k">GATE</span><b class="rh-gn">0</b><span class="rh-gt">/0</span></div><div class="rh-pb hide"><span class="rh-k">BEST</span><b></b></div></div>
        <div class="rh-split"></div>
      </div>
      <div class="rh-tc">
        <canvas class="rh-compass"></canvas>
        <div class="rh-hdg"><i></i><b>000</b></div>
        <div class="rh-rail"><div class="rh-rfill"></div><div class="rh-rticks"></div><div class="rh-rmark"></div><span class="rh-rs">START</span><span class="rh-re">FINISH</span></div>
      </div>
      <div class="rh-tr rh-plate">
        <div class="rh-k">SCORE</div>
        <div class="rh-score">0</div>
        <div class="rh-combo off"><div class="rh-cx"><span>×</span><b>1</b></div><div class="rh-cl">COMBO</div><div class="rh-cbar"><i></i></div></div>
      </div>
      <div class="rh-bl rh-plate">
        <div class="rh-hull"><span class="rh-k">HULL</span><div class="rh-pips">${'<i></i>'.repeat(HULL_PIPS)}</div></div>
        <div class="rh-alt"><span class="rh-k">ALT</span><b>0</b><span class="rh-u">M</span></div>
      </div>
      <div class="rh-br rh-plate">
        <div class="rh-spd"><div class="rh-num"></div><div class="rh-unit">KM/H</div></div>
        <div class="rh-sbar"><div class="rh-sfill"></div></div>
        <div class="rh-boost"><span class="rh-k">BOOST</span><div class="rh-bbar"><div class="rh-bfill"></div></div><span class="rh-gz">GRAZE</span></div>
      </div>
      <div class="rh-pops"></div>
      <div class="rh-banner"><div class="rh-bn"></div><div class="rh-bline"></div><div class="rh-bs"></div></div>
      <div class="rh-count"><b></b></div>
      <div class="rh-warn"><span></span></div>
      <div class="rh-toasts"></div>`;
    const q = (s) => el.querySelector(s);
    this.n = {
      streaks: q('.rh-streaks'), graze: q('.rh-graze'), ceil: q('.rh-ceil'), dmg: q('.rh-dmg'),
      marker: q('.rh-marker'), brk: q('.rh-brk'), arr: q('.rh-arr'), mdist: q('.rh-mdist b'), mlabel: q('.rh-mdist span'),
      gn: q('.rh-gn'), gt: q('.rh-gt'), gate: q('.rh-gate'), split: q('.rh-split'), pb: q('.rh-pb'), pbv: q('.rh-pb b'),
      compass: q('.rh-compass'), hdg: q('.rh-hdg b'), rail: q('.rh-rail'), rfill: q('.rh-rfill'), rticks: q('.rh-rticks'), rmark: q('.rh-rmark'),
      score: q('.rh-score'), combo: q('.rh-combo'), cx: q('.rh-cx b'), cbar: q('.rh-cbar i'),
      pips: [...el.querySelectorAll('.rh-pips i')], hull: q('.rh-hull'), alt: q('.rh-alt b'), bl: q('.rh-bl'),
      sfill: q('.rh-sfill'), bfill: q('.rh-bfill'), boost: q('.rh-boost'), br: q('.rh-br'),
      pops: q('.rh-pops'), banner: q('.rh-banner'), bn: q('.rh-bn'), bs: q('.rh-bs'),
      count: q('.rh-count'), countB: q('.rh-count b'), warn: q('.rh-warn'), warnT: q('.rh-warn span'), toasts: q('.rh-toasts'),
    };
    this.time = new Cells(q('.rh-time'), 8, true);
    this.spd = new Cells(q('.rh-num'), 4, true);
    this.ctx = this.n.compass.getContext('2d');

    // popup pool
    this.popPool = [];
    for (let i = 0; i < 5; i++) { const w = h('div', 'rh-pop', this.n.pops, '<span></span>'); this.popPool.push({ w, s: w.firstChild, timer: 0, on: false }); }
    this.popActive = [];
    this._abs = {};

    this.W = window.innerWidth; this.H = window.innerHeight; this.rowH = 34; this.railW = 300;
    this._onResize = () => { if (this.visible) this.measure(); else this._dirtySize = true; };
    window.addEventListener('resize', this._onResize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { this.c.hdgDraw = -999; });
    this.visible = false; this._dirtySize = true;
    this.c = {};
    this._clearCache();
    this._timers = { count: 0, split: 0, banner: 0, respawn: 0, gatePop: 0 };
  }

  _clearCache() {
    this.c = {
      time: '', speed: -1, spdT: 0, s01: -1, boost: -1, boosting: null, boostFull: null, boostLow: null,
      hull: -1, hullLow: null, gate: -1, gates: -1, prog: -1, cps: null, cpsKey: '',
      pb: -1, score: -1, scoreShown: 0, combo: -1, comboT: -1, comboTier: '', alt: null, altT: 0, hdgDraw: -999, hdgTxt: '',
      mk: false, mkOff: null, mkScale: -1, mkDist: '', mkT: 0, mkAng: null,
      graze: -1, grazeTag: null, ceil: -1, streak: -1, dmg: -1,
      cam: null, touch: null, warnAuto: null, warnShown: undefined,
    };
    this.warnText = null;
  }

  // ---------------------------------------------------------------- layout cache
  measure() {
    this._dirtySize = false;
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.rowH = this.H < 500 ? 24 : 36;
    const cv = this.n.compass;
    const cw = cv.clientWidth, ch = cv.clientHeight;
    if (cw > 0) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
      this.cw = cw; this.ch = ch; this.dpr = dpr;
      this.c.hdgDraw = -999;
    }
    const rw = this.n.rail.clientWidth; if (rw > 0) this.railW = rw;
    this.c.prog = -1;
    const cs = getComputedStyle(this.el);
    this.insL = parseFloat(cs.getPropertyValue('--mk-l')) || 70;
    this.insR = parseFloat(cs.getPropertyValue('--mk-r')) || 70;
    this.insT = parseFloat(cs.getPropertyValue('--mk-t')) || 96;
    this.insB = parseFloat(cs.getPropertyValue('--mk-b')) || 120;
    this._restack();
  }

  show(v) {
    v = !!v;
    if (v === this.visible) return;
    this.visible = v;
    this.el.classList.toggle('hidden', !v);
    if (v) this.measure();
  }

  reset() {
    for (const p of this.popPool) { clearTimeout(p.timer); p.on = false; p.w.className = 'rh-pop'; }
    this.popActive.length = 0;
    for (const k in this._timers) { clearTimeout(this._timers[k]); this._timers[k] = 0; }
    this.n.toasts.textContent = '';
    this.n.count.className = 'rh-count';
    this.n.banner.className = 'rh-banner';
    this.n.split.className = 'rh-split';
    this.n.warn.className = 'rh-warn';
    this.el.classList.remove('crashed', 'respawn', 'boosting', 'finished');
    this._clearCache();
    this.n.combo.className = 'rh-combo off';
    if (this.visible) this.measure();
  }

  // ---------------------------------------------------------------- per-frame
  update(d, dt) {
    if (!this.visible) return;
    if (this._dirtySize) this.measure();
    const c = this.c, n = this.n;
    dt = dt > 0 ? Math.min(dt, 0.1) : 0.016;

    // mode classes
    if (d.camMode !== c.cam) { c.cam = d.camMode; this.el.classList.toggle('cockpit', d.camMode === 'cockpit'); this._dirtySize = true; }
    const touch = !!d.touch;
    if (touch !== c.touch) { c.touch = touch; this.el.classList.toggle('touch', touch); this._dirtySize = true; }
    const fin = !!d.finished;
    if (fin !== c.fin) { c.fin = fin; this.el.classList.toggle('finished', fin); }

    // timer
    if (!fin || c.time === '') {
      const ts = fmtTime(d.time || 0);
      if (ts !== c.time) { c.time = ts; this.time.set(ts); }
    }

    // speed (digits at ~15 Hz so they stay readable)
    c.spdT -= dt;
    const sp = Math.round(d.speed || 0);
    if (sp !== c.speed && (c.spdT <= 0 || c.speed < 0)) { c.speed = sp; c.spdT = 0.066; this.spd.set(String(sp)); }
    const s01 = clamp(d.speed01 || 0, 0, 1.3);
    if (Math.abs(s01 - c.s01) > 0.004) {
      c.s01 = s01;
      n.sfill.style.clipPath = `inset(0 ${(100 - s01 / 1.3 * 100).toFixed(1)}% 0 0)`;
    }
    const st = Math.round(clamp((s01 - 1.0) / 0.22, 0, 1) * 0.55 * 20) / 20;   // overdrive only
    if (st !== c.streak) { c.streak = st; n.streaks.style.opacity = st; n.streaks.classList.toggle('on', st > 0); }

    // boost
    const b = clamp(d.boost || 0, 0, 1);
    if (Math.abs(b - c.boost) > 0.003) { c.boost = b; n.bfill.style.clipPath = `inset(0 ${(100 - b * 100).toFixed(1)}% 0 0)`; }
    const boosting = !!d.boosting;
    if (boosting !== c.boosting) { c.boosting = boosting; this.el.classList.toggle('boosting', boosting); }
    const full = b > 0.985, low = b < 0.15;
    if (full !== c.boostFull) { c.boostFull = full; n.boost.classList.toggle('full', full); }
    if (low !== c.boostLow) { c.boostLow = low; n.boost.classList.toggle('low', low); }

    // hull
    const hp = Math.ceil(clamp(d.hull ?? 1, 0, 1) * HULL_PIPS - 0.001);
    if (hp !== c.hull) {
      const prev = c.hull; c.hull = hp;
      for (let i = 0; i < HULL_PIPS; i++) n.pips[i].className = i < hp ? 'on' : '';
      if (prev >= 0 && hp < prev) this._flip(n.bl, 'hit');
    }
    const hl = (d.hull ?? 1) < 0.3;
    if (hl !== c.hullLow) { c.hullLow = hl; this.el.classList.toggle('low-hull', hl); }

    // gates
    if (d.gate !== c.gate) {
      const first = c.gate < 0; c.gate = d.gate; n.gn.textContent = d.gate | 0;
      if (!first) this._flip(n.gate, 'pop');
    }
    if (d.gates !== c.gates) { c.gates = d.gates; n.gt.textContent = '/' + (d.gates | 0); }
    const pb = d.best > 0 ? d.best : 0;   // optional: personal best time for this run
    if (pb !== c.pb) { c.pb = pb; n.pb.classList.toggle('hide', !pb); if (pb) n.pbv.textContent = fmtTime(pb); }

    // progress rail
    const cps = d.checkpoints;
    if (cps !== c.cps || (cps && cps.length !== c.cpsLen)) {
      c.cps = cps; c.cpsLen = cps ? cps.length : 0;
      const key = cps ? cps.join(',') : '';
      if (key !== c.cpsKey) {
        c.cpsKey = key; n.rticks.textContent = '';
        if (cps) for (const p of cps) h('i', '', n.rticks).style.left = (clamp(p, 0, 1) * 100).toFixed(2) + '%';
        c.cpPassed = -1;
      }
    }
    const pr = clamp(d.progress || 0, 0, 1);
    if (Math.abs(pr - c.prog) > 0.0008) {
      c.prog = pr;
      n.rfill.style.transform = `scaleX(${pr.toFixed(4)})`;
      n.rmark.style.transform = `translate3d(${(pr * this.railW).toFixed(1)}px,0,0)`;
      if (cps && cps.length) {
        let passed = 0; for (let i = 0; i < cps.length; i++) if (cps[i] <= pr) passed++;
        if (passed !== c.cpPassed) { c.cpPassed = passed; const ks = n.rticks.children; for (let i = 0; i < ks.length; i++) ks[i].className = cps[i] <= pr ? 'on' : ''; }
      }
    }

    // score (rolls toward the target)
    const score = d.score | 0;
    if (c.scoreShown !== score) {
      const diff = score - c.scoreShown;
      c.scoreShown = diff < 3 || c.score < 0 ? score : Math.round(c.scoreShown + diff * Math.min(1, dt * 12));
      n.score.textContent = c.scoreShown.toLocaleString('en-US');
      c.score = score;
    }

    // combo
    const combo = Math.max(1, d.combo | 0);
    if (combo !== c.combo) {
      const up = combo > c.combo && c.combo > 0; c.combo = combo;
      n.cx.textContent = combo;
      const tier = combo <= 1 ? 'off' : combo >= 10 ? 't3' : combo >= 5 ? 't2' : 't1';
      c.comboTier = tier;
      n.combo.className = 'rh-combo ' + tier + (up ? (this._ab('combo') ? ' pa' : ' pb') : '');
      c.comboHurry = false;
    }
    if (combo > 1) {
      const ct = clamp(d.comboT ?? 1, 0, 1);
      if (Math.abs(ct - c.comboT) > 0.005) {
        c.comboT = ct; n.cbar.style.transform = `scaleX(${ct.toFixed(3)})`;
        const hurry = ct < 0.3; if (hurry !== c.comboHurry) { c.comboHurry = hurry; n.combo.classList.toggle('hurry', hurry); }
      }
    }

    // altitude + heading
    c.altT -= dt;
    if (c.altT <= 0) {
      c.altT = 0.1;
      const alt = Math.round(d.alt || 0);
      if (alt !== c.alt) { c.alt = alt; n.alt.textContent = alt; }
      const hd = ((Math.round(d.heading || 0) % 360) + 360) % 360;
      const ht = hd < 10 ? '00' + hd : hd < 100 ? '0' + hd : '' + hd;
      if (ht !== c.hdgTxt) { c.hdgTxt = ht; n.hdg.textContent = ht; }
    }
    const hdg = d.heading || 0;
    if (Math.abs(hdg - c.hdgDraw) > 0.12) { c.hdgDraw = hdg; this._drawCompass(hdg); }

    // next-gate marker
    this._marker(d.target, dt);

    // proximity / ceiling / damage vignette
    const prox = clamp(d.proximity || 0, 0, 1);
    const gz = Math.round(prox * prox * 25) / 25;
    if (gz !== c.graze) { c.graze = gz; n.graze.style.opacity = gz; }
    const tag = prox > 0.5;
    if (tag !== c.grazeTag) { c.grazeTag = tag; n.boost.classList.toggle('graze', tag); }
    const ce = Math.round(clamp(d.ceiling || 0, 0, 1) * 20) / 20;
    if (ce !== c.ceil) { c.ceil = ce; n.ceil.style.opacity = ce; }
    const dm = Math.round(clamp(1 - (d.hull ?? 1) / 0.45, 0, 1) * 10) / 10;
    if (dm !== c.dmg) { c.dmg = dm; n.dmg.style.opacity = dm * 0.8; }

    // automatic warnings (explicit setWarning() text wins)
    const auto = d.wrongWay ? 'WRONG WAY' : (d.ceiling || 0) > 0.4 ? 'DESCEND' : null;
    if (auto !== c.warnAuto) { c.warnAuto = auto; this._applyWarn(); }
  }

  _ab(key) { return (this._abs[key] = !this._abs[key]); }
  _flip(node, base) {
    // restart a CSS animation without forcing layout: alternate two identical keyframe names
    const a = base + '-a', b = base + '-b';
    if (node.classList.contains(a)) { node.classList.remove(a); node.classList.add(b); }
    else { node.classList.remove(b); node.classList.add(a); }
  }

  _drawCompass(hdg) {
    const g = this.ctx, w = this.cw, hh = this.ch; if (!w) return;
    const dpr = this.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, hh);
    const ppd = w / 110; // 110° visible
    const half = 55, start = Math.floor((hdg - half) / 5) * 5;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let deg = start; deg <= hdg + half; deg += 5) {
      const x = w / 2 + (deg - hdg) * ppd;
      const dd = ((deg % 360) + 360) % 360;
      const major = dd % 15 === 0;
      g.fillStyle = major ? 'rgba(56,232,255,0.95)' : 'rgba(210,244,252,0.5)';
      g.fillRect(Math.round(x) - 0.5, hh - (major ? 9 : 5), 1, major ? 9 : 5);
      if (major) {
        const lab = COMPASS_LABELS[dd];
        if (lab) { g.font = `700 ${dd % 90 === 0 ? 12 : 10}px Orbitron, sans-serif`; g.fillStyle = dd % 90 === 0 ? '#ffffff' : 'rgba(56,232,255,0.95)'; g.fillText(lab, x, hh - 13); }
        else { g.font = '500 9px Orbitron, sans-serif'; g.fillStyle = 'rgba(210,244,252,0.7)'; g.fillText(String(dd), x, hh - 13); }
      }
    }
  }

  _marker(t, dt) {
    const c = this.c, n = this.n, m = n.marker;
    if (!t) { if (c.mk) { c.mk = false; m.classList.add('hide'); } return; }
    if (!c.mk) { c.mk = true; m.classList.remove('hide'); }
    const W = this.W, H = this.H;
    let x = t.x, y = t.y;
    if (t.behind) { x = -x; y = -y; }
    const lim = c.mkOff ? 0.8 : 0.9;
    const off = !!t.behind || Math.abs(x) > lim || Math.abs(y) > lim;
    let px = (x + 1) * 0.5 * W, py = (1 - y) * 0.5 * H;
    if (off) {
      let dx = px - W / 2, dy = py - H / 2;
      if (t.behind && Math.abs(dx) < W * 0.04 && Math.abs(dy) < H * 0.04) { dx = 0; dy = 1; }
      const hx = (dx < 0 ? W / 2 - this.insL : W / 2 - this.insR), hy = (dy < 0 ? H / 2 - this.insT : H / 2 - this.insB);
      const k = Math.min(hx / Math.max(1e-4, Math.abs(dx)), hy / Math.max(1e-4, Math.abs(dy)));
      px = W / 2 + dx * k; py = H / 2 + dy * k;
      const ang = Math.round(Math.atan2(dy, dx) * 57.2958);
      if (ang !== c.mkAng) { c.mkAng = ang; n.arr.style.transform = `rotate(${ang}deg)`; }
    } else {
      px = clamp(px, this.insL * 0.5, W - this.insR * 0.5);
      const sc = Math.round(clamp(0.8 + 150 / Math.max(50, t.dist || 1e4), 0.8, 2.3) * 40) / 40;
      if (sc !== c.mkScale) { c.mkScale = sc; n.brk.style.transform = `scale(${sc})`; }
    }
    if (off !== c.mkOff) { c.mkOff = off; m.classList.toggle('off', off); c.mkBehind = null; }
    if (off && !!t.behind !== c.mkBehind) { c.mkBehind = !!t.behind; n.mlabel.textContent = t.behind ? 'BEHIND' : 'NEXT GATE'; }
    m.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0)`;
    c.mkT -= dt;
    if (c.mkT <= 0) {
      c.mkT = 0.1;
      const dist = t.dist || 0;
      const ds = dist >= 1000 ? (dist / 1000).toFixed(1) + ' KM' : Math.round(dist / 5) * 5 + ' M';
      if (ds !== c.mkDist) { c.mkDist = ds; n.mdist.textContent = ds; }
    }
  }

  // ---------------------------------------------------------------- events
  countdown(text) {
    const n = this.n, go = String(text).toUpperCase() === 'GO';
    n.countB.textContent = text;
    n.count.className = 'rh-count on ' + (this._ab('count') ? 'ca' : 'cb') + (go ? ' go' : '');
    clearTimeout(this._timers.count);
    this._timers.count = setTimeout(() => { n.count.className = 'rh-count'; }, go ? 900 : 1050);
  }

  popup(text, kind = 'gate') {
    // newest sits on the anchor row; older ones step upward
    let p = this.popPool.find((x) => !x.on);
    if (!p) { p = this.popActive[this.popActive.length - 1]; this._popOff(p); }
    p.on = true;
    p.s.textContent = text;
    p.ab = !p.ab;
    p.w.className = `rh-pop on k-${kind} ${p.ab ? 'pa' : 'pb'}`;
    this.popActive.unshift(p);
    const max = this.H < 500 ? 3 : 4;
    while (this.popActive.length > max) this._popOff(this.popActive[this.popActive.length - 1]);
    this._restack();
    clearTimeout(p.timer);
    p.timer = setTimeout(() => { this._popOff(p); }, POP_LIFE[kind] || 1100);
  }
  _popOff(p) {
    clearTimeout(p.timer); p.on = false; p.w.className = 'rh-pop';
    const i = this.popActive.indexOf(p); if (i >= 0) this.popActive.splice(i, 1);
  }
  _restack() {
    for (let i = 0; i < this.popActive.length; i++) this.popActive[i].w.style.transform = `translate3d(0,${-i * this.rowH}px,0)`;
  }

  split(delta) {
    const s = this.n.split;
    clearTimeout(this._timers.split);
    if (delta === null || delta === undefined || !isFinite(delta)) { s.className = 'rh-split'; return; }
    s.textContent = fmtDelta(delta);
    s.className = 'rh-split on ' + (delta > 0 ? 'bad' : 'good') + (this._ab('split') ? ' sa' : ' sb');
    this._timers.split = setTimeout(() => { s.className = 'rh-split'; }, 3600);
  }

  toast(title, sub = '', dur = 2.6) {
    const box = this.n.toasts;
    while (box.children.length > 1) box.firstChild.remove();
    const e = h('div', 'rh-toast', box);
    h('div', 't1', e).textContent = title;
    if (sub) h('div', 't2', e).textContent = sub;
    setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 450); }, dur * 1000);
  }

  banner(name, sub = '') {
    const n = this.n;
    n.bn.textContent = name; n.bs.textContent = sub;
    n.banner.className = 'rh-banner on ' + (this._ab('banner') ? 'ba' : 'bb');
    clearTimeout(this._timers.banner);
    this._timers.banner = setTimeout(() => {
      n.banner.classList.add('out');
      this._timers.banner = setTimeout(() => { n.banner.className = 'rh-banner'; }, 500);
    }, 3400);
  }

  setWarning(text) {
    text = text || null;
    if (text === this.warnText) return;
    this.warnText = text; this._applyWarn();
  }
  _applyWarn() {
    const text = this.warnText || this.c.warnAuto || null;
    if (text === this.c.warnShown) return;
    this.c.warnShown = text;
    const w = this.n.warn;
    if (!text) { w.className = 'rh-warn'; return; }
    this.n.warnT.textContent = text;
    const soft = !this.warnText && text === 'DESCEND';
    w.className = 'rh-warn on' + (soft || /DESCEND|CEILING/i.test(text) ? ' amber' : '');
  }

  crash() {
    clearTimeout(this._timers.respawn);
    this.el.classList.remove('respawn');
    this._flip(this.el, 'crash');
    this.el.classList.add('crashed');
  }
  respawned() {
    if (!this.el.classList.contains('crashed')) return;
    this.el.classList.remove('crashed', 'crash-a', 'crash-b');
    this.el.classList.add('respawn');
    clearTimeout(this._timers.respawn);
    this._timers.respawn = setTimeout(() => this.el.classList.remove('respawn'), 600);
  }
}
