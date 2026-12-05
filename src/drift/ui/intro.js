// [intro] The title drop: loading done → (PRESS ANY KEY, which also unlocks audio) → on the first hit of the menu song the
// backdrop punches in a few percent and settles, a flash and an anamorphic streak fire, the frame kicks, and the logo,
// tagline, menu buttons and phone QR card swoop in with motion blur that fades as they decelerate (blur and stretch are
// computed from each element's velocity along its path, so they are strongest mid-flight and gone on landing).
// Everything is Web Animations on transform-type properties (translate / scale), opacity and filter: compositor work,
// no layout. Input is never blocked: the menu is live from the hit, its buttons work mid-flight.
//   full  : first load, ~0.2 s pre-roll + ~1.0 s after the hit ([uiv2] was 1.6 s: the user asked for a quicker fly-in and a softer
//           flash; every flight's duration and delay is scaled by FLY, the flash peaks at 0.38 instead of 0.85)
//   light : back to the menu from a run, ~0.7 s, no flash / kick
//   prefers-reduced-motion: a short fade, nothing moves
// THE AUDIO HOOK is syncMusicHit() below: the single place the visual hit is tied to the music.

const RM = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = `
.dwi-bg { position: absolute; inset: 0; background-image: inherit; background-size: cover; background-position: center; will-change: transform; pointer-events: none; }
.dwi-dim { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at 40% 45%, rgba(4,4,6,.35) 0%, rgba(4,4,6,.92) 80%); opacity: 0; will-change: opacity; }
.dwi-fx { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 50; }
.dwi-flash { position: absolute; inset: -10%; background: radial-gradient(ellipse at 32% 42%, rgba(255,240,244,.8) 0%, rgba(255,120,150,.4) 26%, rgba(255,45,85,.12) 48%, rgba(0,0,0,0) 70%); mix-blend-mode: screen; opacity: 0; will-change: opacity; }
.dwi-streak { position: absolute; left: -20%; right: -20%; height: 3px; top: var(--y, 40%); background: linear-gradient(90deg, rgba(255,45,85,0), rgba(255,140,170,.9) 30%, #fff 50%, rgba(255,140,170,.9) 70%, rgba(255,45,85,0)); box-shadow: 0 0 18px 4px rgba(255,60,100,.55); mix-blend-mode: screen; opacity: 0; will-change: transform, opacity; }
.dwi-sweep { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(105deg, rgba(255,255,255,0) 40%, rgba(255,255,255,.95) 50%, rgba(255,255,255,0) 60%) no-repeat; background-size: 300% 100%; background-position: 100% 0; -webkit-mask: var(--m) 0 0 / 100% 100% no-repeat; mask: var(--m) 0 0 / 100% 100% no-repeat; mix-blend-mode: screen; }
`;

// Motion-blurred flight: easeOutBack along `from` → 0, sampled into keyframes. Blur and stretch follow the speed.
function flight(el, o) {
  const N = 14, s = o.over ?? 1.4, dx = o.from[0], dy = o.from[1], horiz = Math.abs(dx) >= Math.abs(dy);
  const f = (p) => 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2;                 // easeOutBack
  const v = (p) => Math.abs(3 * (s + 1) * (p - 1) ** 2 + 2 * s * (p - 1));      // its speed
  const vmax = v(0), kf = [];
  for (let i = 0; i <= N; i++) {
    const p = i / N, k = 1 - f(p), sp = v(p) / vmax, st = 1 + (o.stretch ?? 0.8) * sp, sc = o.scale ? 1 + (o.scale - 1) * (1 - Math.min(1, f(p))) : 1;
    kf.push({ offset: p, translate: `${(dx * k).toFixed(1)}px ${(dy * k).toFixed(1)}px`, scale: horiz ? `${(st * sc).toFixed(3)} ${(sc / Math.sqrt(st)).toFixed(3)}` : `${(sc / Math.sqrt(st)).toFixed(3)} ${(st * sc).toFixed(3)}`,
      filter: `blur(${((o.blur ?? 12) * sp).toFixed(2)}px)`, opacity: Math.min(1, p * (o.fadeIn ?? 7)) });
  }
  kf[N] = { offset: 1, translate: '0px 0px', scale: '1 1', filter: 'blur(0px)', opacity: 1 };
  return el.animate(kf, { duration: o.dur, delay: o.delay || 0, easing: 'linear', fill: 'backwards' });
}

export class TitleIntro {
  constructor(game) {
    this.g = game; this.ui = document.getElementById('ui');
    if (!document.getElementById('dwi-css')) { const st = document.createElement('style'); st.id = 'dwi-css'; st.textContent = css; document.head.appendChild(st); }
  }
  // gate whenever there is sound to unlock; muted (?mute) or music / master off → straight in
  gateWanted() {
    const P = new URLSearchParams(location.search), g = this.g, s = g.settings || {};
    if (P.has('gate')) return true; if (P.has('nogate')) return false;
    // always when there is something to hear: whether the browser would already let audio play depends on load timing,
    // autoplay policy and (in automation) evaluated scripts counting as gestures, so it does not decide this
    return !(g.muted || P.has('mute') || !(s.master ?? 1) || !(s.music ?? 0.7));
  }
  // audio counts as unlocked after a gesture on this page with the context actually running (?nogate path only)
  unlocked() {
    const a = this.g.audio, ua = navigator.userActivation;
    return !!(ua && ua.hasBeenActive && a && a.ctx && a.ctx.state === 'running');
  }

  // first load: boot screen → (gate) → hit → main menu with the full intro. showMenu() builds the main menu.
  async first(boot, showMenu) {
    const g = this.g, gate = this.gateWanted();
    // the song and the whoosh are fetched and decoded while the prompt waits (the graph is built during loading); nothing plays
    try { const a = g.audio; if (a && a.preloadMenuMusic) (a.whenReady ? a.whenReady() : Promise.resolve()).then(() => a.preloadMenuMusic()); } catch (e) { /* fetched on the press instead */ }
    // no prompt but audio already unlocked (the page was clicked during loading): same synced drop, straight from loading
    const live = !gate && !g.muted && this.unlocked();
    if (live) { try { g.audio.init(); g.applySettings(); } catch (e) { /* later */ } }
    let hit = false;
    const go = () => {
      if (hit) return; hit = true; window.__dwIntroHit = performance.now();
      showMenu(); this.play('full');
    };
    if (gate) {
      await boot.finish({ gate: g.isTouch ? 'TAP TO START' : 'PRESS ANY KEY', onPress: () => { this.preroll(400); syncMusicHit(g.audio, go, { onPlan: (ms) => this.preroll(ms) }); } });
    } else {
      await boot.finish({ quick: true, onOut: () => this.preroll(300) });
      syncMusicHit(live ? g.audio : null, go, { fallbackMs: 0, onPlan: (ms) => this.preroll(ms) });
    }
  }

  // between the press and the hit (the song's pickup: up to ~1 s): the backdrop eases back and the frame darkens toward
  // the edges, so the hit has somewhere to come from. Called again with the exact time left once the music knows it.
  preroll(ms) {
    if (RM()) return;
    if (!this.bg) { const bg = this.bg = document.createElement('div'); bg.className = 'dwi-bg'; this.ui.insertBefore(bg, this.ui.firstChild); }
    if (!this.dim) { const d = this.dim = document.createElement('div'); d.className = 'dwi-dim'; this.bg.after(d); }
    const sc = this._pre ? getComputedStyle(this.bg).scale : '1', op = this._preD ? getComputedStyle(this.dim).opacity : '0';
    if (this._pre) this._pre.cancel(); if (this._preD) this._preD.cancel();
    const o = { duration: Math.max(180, ms), easing: 'cubic-bezier(.45,0,.75,.3)', fill: 'forwards' };
    this._pre = this.bg.animate([{ scale: sc === 'none' ? '1' : sc }, { scale: '0.975' }], o);
    this._preD = this.dim.animate([{ opacity: op }, { opacity: 0.6 }], o);
  }

  play(mode = 'light') {
    const L = this.g.menus && this.g.menus.layer, screen = L && L.querySelector('.fm-main');
    if (!screen) { this.cleanBg(); return; }
    const reduce = RM(), full = mode === 'full';
    window.__dwIntro = { mode: reduce ? 'reduced' : mode, t0: performance.now() };
    const logo = screen.querySelector('.fm-logo'), tag = screen.querySelectorAll('.fm-tag > span'), btns = screen.querySelectorAll('.fm-list > .fm-btn'), qr = screen.querySelector('.fm-pairqr');
    const all = [screen, logo, qr, ...btns].filter(Boolean);
    for (const el of all) el.style.animation = 'none';   // the menus' own fade / slide-in would fight this
    const anims = [];
    if (reduce) {
      anims.push(screen.animate([{ opacity: 0 }, { opacity: 1 }], { duration: full ? 500 : 300, easing: 'ease-out', fill: 'backwards' }));
      this.cleanBg(); this.done(anims, all, null); return;
    }
    const W = innerWidth, H = innerHeight;
    // backdrop: punch in a few percent on the hit, settle back
    if (!this.bg) { const bg = this.bg = document.createElement('div'); bg.className = 'dwi-bg'; this.ui.insertBefore(bg, this.ui.firstChild); }
    let from = 1;
    if (this._pre) { const c = getComputedStyle(this.bg).scale; from = c === 'none' ? 1 : parseFloat(c) || 1; this._pre.cancel(); this._pre = null; }
    if (this.dim) { const d = this.dim, a = d.animate([{ opacity: getComputedStyle(d).opacity }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' }); if (this._preD) this._preD.cancel(); this._preD = null; this.dim = null; a.finished.then(() => d.remove(), () => d.remove()); }
    if (full && from === 1) from = 0.985;
    const amp = full ? 1.05 : 1.018;
    anims.push(this.bg.animate([{ scale: `${from}`, easing: 'cubic-bezier(.16,1,.3,1)' }, { scale: `${amp}`, offset: full ? 0.26 : 0.35, easing: 'cubic-bezier(.45,0,.25,1)' }, { scale: '1' }],
      { duration: full ? 1600 * FLY : 900, fill: 'both' }));
    let fx = null;
    if (full) {
      // the hit: flash, an anamorphic streak through the logo line, a short kick of the whole frame
      fx = document.createElement('div'); fx.className = 'dwi-fx'; fx.innerHTML = '<div class="dwi-flash"></div><div class="dwi-streak"></div>'; this.ui.appendChild(fx);
      const lr = logo && logo.getBoundingClientRect(); if (lr && lr.height) fx.style.setProperty('--y', ((lr.top + lr.height * 0.55) / H * 100).toFixed(1) + '%');
      const D = LAND * 1000;   // [land] the flash, streak and kick fire on the beat, as the logo lands
      // [uiv2] a softer, shorter flash: peak 0.38 (was 0.85) over 260 ms (was 420). It starts from 0, so fill: 'both' no longer
      // holds it at full strength through the LAND delay (before, the frame sat washed out from the press until the beat).
      anims.push(fx.firstChild.animate([{ opacity: 0 }, { opacity: 0.38, offset: 0.08 }, { opacity: 0.14, offset: 0.35 }, { opacity: 0 }], { duration: 260, delay: D - 20, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }));
      anims.push(fx.lastChild.animate([{ opacity: 0, scale: '0.05 1' }, { opacity: 0.8, scale: '1 1', offset: 0.18 }, { opacity: 0, scale: '1.25 0.3' }], { duration: 650 * FLY, delay: D, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }));
      anims.push(screen.animate([{ translate: '0 0' }, { translate: '-7px 4px', offset: 0.12 }, { translate: '5px -3px', offset: 0.3 }, { translate: '-3px 2px', offset: 0.5 }, { translate: '1px -1px', offset: 0.72 }, { translate: '0 0' }],
        { duration: 300, delay: D, easing: 'ease-out' }));
    }
    // logo: slams in from the left on the hit (huge, stretched and blurred), overshoots, locks
    if (logo) {
      anims.push(flight(logo, full ? { from: [-0.12 * W, 0], dur: LAND * 1000 + 20, over: 1.7, stretch: 1.3, blur: 18, scale: 1.45, fadeIn: 22 } : { from: [-0.06 * W, 0], dur: 380, over: 1.2, stretch: 0.5, blur: 8 }));
      const img = logo.querySelector('img');
      if (full && img && img.currentSrc) {   // a light sweep across the logo art, masked to its shape
        const sw = document.createElement('div'); sw.className = 'dwi-sweep'; sw.style.setProperty('--m', `url("${img.currentSrc}")`); logo.appendChild(sw);
        const a = sw.animate([{ backgroundPosition: '100% 0', opacity: 1 }, { backgroundPosition: '0% 0', opacity: 1 }], { duration: 640 * FLY, delay: 200 * FLY, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
        anims.push(a); a.finished.then(() => sw.remove(), () => sw.remove());
      }
    }
    // tagline words from the right, buttons from the left in a quick ripple, the QR card up from the corner
    tag.forEach((el, i) => anims.push(flight(el, full ? { from: [0.3 * W, 0], dur: 420 * FLY, delay: (140 + i * 50) * FLY, stretch: 1.1, blur: 12 } : { from: [0.05 * W, 0], dur: 300, delay: 60 + i * 30, stretch: 0.4, blur: 5 })));
    btns.forEach((el, i) => anims.push(flight(el, full ? { from: [-0.5 * W, 0], dur: 480 * FLY, delay: (170 + i * 55) * FLY, over: 1.5, stretch: 1.2, blur: 16 } : { from: [-0.1 * W, 0], dur: 320, delay: 40 + i * 28, stretch: 0.5, blur: 6 })));
    if (qr) anims.push(flight(qr, full ? { from: [0.18 * W, 0.22 * H], dur: 560 * FLY, delay: 330 * FLY, over: 1.3, stretch: 0.9, blur: 14, scale: 1.25 } : { from: [0.04 * W, 0.04 * H], dur: 340, delay: 120, stretch: 0.4, blur: 5 }));
    this.done(anims, all, fx);
  }
  // when every part has landed: drop the layers (the backdrop ends at scale 1, identical to the art under it)
  done(anims, els, fx) {
    let fin = false;
    const end = () => { if (fin) return; fin = true; clearTimeout(t); fx && fx.remove(); this.cleanBg(); window.__dwIntro && (window.__dwIntro.done = performance.now()); };
    const t = setTimeout(end, 8000);
    Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(end);
  }
  cleanBg() { if (this._pre) { this._pre.cancel(); this._pre = null; } if (this.bg) { this.bg.remove(); this.bg = null; } if (this.dim) { this.dim.remove(); this.dim = null; } }
}

// lead: the press → hit gap. The whoosh needs ~0.46 s to build to its peak; the rest covers fetching / scheduling.
const LEAD = 0.78;   // [uiv2] was 0.9: a little less wait between the press and the drop (the whoosh still gets its 0.46 s)
// [land] the fly-in starts LAND s before the downbeat, so the logo slams home (and the flash, streak, kick and the boom land)
// on the hit instead of the music starting as everything is still flying in
export const LAND = 0.27;   // [uiv2] was 0.4 with the logo's 0.44 s flight; both scaled with FLY so the logo still slams home on the beat
// [uiv2] the full drop's time scale: every flight's duration and delay (the user: "get there just a bit quicker"). 0.65 = 35% shorter.
const FLY = 0.65;
// THE AUDIO HOOK. hit() fires once, on the menu song's first downbeat:
//   audio.startMenuMusic({ onHit, lead, sting }) (audio.js) starts the song right on that downbeat `lead` s or more from now
//   (the whoosh peaking and a low boom landing on it, all on the audio clock),
//   calls onHit at that moment and resolves { synced, hitPerf }; onPlan(ms until the hit) lets the pre-roll match it.
// Unsynced (muted, music off, audio still locked, no API) → hit() after `fallbackMs`. Never waits more than `cap` ms.
export function syncMusicHit(audio, hit, { fallbackMs = 180, cap = 2600, onPlan = null } = {}) {
  let fired = false; const fire = () => { if (!fired) { fired = true; hit(); } }, t0 = performance.now();
  const at = (ms) => setTimeout(fire, Math.max(0, ms));
  try {
    const r = audio && typeof audio.startMenuMusic === 'function' ? audio.startMenuMusic({ onHit: fire, lead: LEAD, sting: true }) : null;
    if (r && typeof r.then === 'function') {
      r.then((res) => {
        if (res && res.synced && isFinite(res.hitPerf)) { const ms = res.hitPerf - performance.now() - LAND * 1000; if (onPlan && !fired) onPlan(ms); at(ms); }   // [land] the visuals go LAND early so they land on the beat
        else at(fallbackMs - (performance.now() - t0));
      }, () => at(0));
      at(cap); return;
    }
  } catch (e) { console.warn('[intro] music hit', e); }
  at(fallbackMs);
}
