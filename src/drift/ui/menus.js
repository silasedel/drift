// DRIFT WORLD — menus: title → main → garage (car select over the 3D showroom) → map select → (touch: steering
// preflight) → start; pause; results; settings; controls; phone pairing; credits; loading screen.
// Plain DOM. Keyboard / gamepad / touch all drive the same "[data-nav]" focus model (onKey / move / activate).
// Everything lives inside the uiRoot passed in (nothing is appended to <body>).
import './style.css';
import QRCode from 'qrcode';
import { h, esc, num, clamp, ICON, ART_BASE, art, artImg, artBg } from './pedals.js';
import { fmtTime } from './hud.js';
import { resultsBoard, boardsPage, postRun } from './lbui.js';   // [lb]
import { leaderboard as LB, isLapMap } from '../leaderboard.js';
import { cleanName, NAME_MAX } from '../namefilter.js';
import { normCode } from '../mp.js';
import { setDevicePref } from '../input.js';   // [device]
import { moneyChip, refreshMoney, buyCar, modShopPage, paintShopPage, resultsPay, settingsMode, money, SHOP_ICON } from './shop.js';   // [career]
import { factoryPaint, paintKey, FINISHES, PALETTE } from '../career.js';
import { paintLocked } from '../carpaint.js';   // [cyb]
const SHOWROOM_VIEWS = new Set(['garage', 'cargrid', 'shop', 'paint', 'tune']);   // [career] the pages drawn over the 3D garage

const DIRS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const TIERS = ['bronze', 'silver', 'gold'];
const HIDDEN_MAPS = new Set([]);     // [lb] in the game files but not offered to players (map select, NEXT MAP, leaderboards)
const DIFFS = ['PRACTICE', 'EASY', 'MEDIUM', 'HARD', 'EXTREME'];
// [lead] map select: one column per group, two maps stacked in each. Built maps go by id; planned ones show greyed IN PROGRESS.
const MAP_GROUPS = [
  { k: 'PRACTICE', maps: ['pg', 'lot', { id: 'airfield', name: 'AIRFIELD', sub: 'Runway and hangars' }] },
  { k: 'EASY', maps: [{ id: 'harbor', name: 'HARBOR YARD', sub: 'Foggy container port' }, 'valley', 'vine'] },   // [vine]
  { k: 'MEDIUM', maps: ['heights', { id: 'coast', name: 'COASTAL CLIFFS', sub: 'Sunset coast road' }, 'highland'] },   // [highland]
  { k: 'HARD', maps: ['redrock', { id: 'city', name: 'NIGHT CITY', sub: 'Downtown at night' }, 'ring'] },   // [ring2]
  { k: 'EXTREME', maps: [{ id: 'sakura', name: 'SAKURA PASS', sub: 'Cherry-blossom touge' }, { id: 'island', name: 'VOLCANO ISLAND', sub: 'Lava fields, sea cliffs' }, { id: 'karst', name: 'KARST PEAKS', sub: 'Misty pillar mountain road' }] },   // [karst]
  { k: 'CIRCUIT', maps: ['circuit', { id: 'cota', name: 'LONE STAR CIRCUIT', sub: 'Texas GP circuit' }, 'outback'] },   // [outback]
];
// what each difficulty means, in one line (map select)
const DIFF_TEXT = {
  PRACTICE: 'Open pad, no clock and no points: just practice. Learn the handbrake here.',
  EASY: 'Wide road and long sweepers with room to recover. Hold one slide through each corner.',
  MEDIUM: 'Real hairpins and elevation. Link the corners or the chain runs out between them.',
  HARD: 'Tight, blind and lined with concrete. A wall tap scores, a crash ends the chain.',
  EXTREME: 'Steel on both sides and no runoff. One mistake and the whole chain is gone.',
  CIRCUIT: 'A closed race track: curbs, run-off and no finish line. Lap it as long as you like.',
};
// [cargrid] car classes: tab order (new classes sort last)
const CLASS_ORDER = ['street', 'drift', 'tuner', 'sports', 'rally', 'muscle', 'super', 'hyper', 'ev', 'gt', 'prototype', 'formula', 'classic', 'fun'];   // [fun] odd and silly rides (trucks, kei, ATV, three-wheelers): a tab of their own once a car has class 'fun'   // [garage] cheap street cars first, race cars last   // [f1] formula: the open-wheel class; [evrace] rally / gt / prototype
const CLASS_TEXT = {};   // [roster] plain class names only (no flavour lines)
const MTHUMB_KEY = 'driftworld.thumbs.mod';   // [mthumb] photos of the player's modded / repainted cars
const PIN_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M15 3l6 6-2.2.6-3.6 3.6.4 4.6-1.4 1.4-3.6-3.6L5 21l-1-1 5.4-5.6-3.6-3.6 1.4-1.4 4.6.4 3.6-3.6z"/></svg>';   // [pin]
const GRID_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="7.5" height="7.5"/><rect x="13.5" y="3" width="7.5" height="7.5"/><rect x="3" y="13.5" width="7.5" height="7.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5"/></svg>';
const LOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const CAR_BASE = (import.meta.env && import.meta.env.BASE_URL ? import.meta.env.BASE_URL : './') + 'drift/cars/';
const THUMBS = new Map();   // car id -> data URL photographed this session (cars with no thumb.webp yet)
const STAT_ROWS = [['speed', 'SPEED'], ['accel', 'ACCELERATION'], ['control', 'CONTROL'], ['drift', 'DRIFT'], ['braking', 'BRAKING']];
const TIPS = [
  'Angle scores, speed multiplies. A slow slide is worth less than a fast one.',
  'Link corners without straightening up to keep the chain, and the multiplier, alive.',
  'A light wall tap scores a bonus. A hard hit ends the chain.',
  'The chain banks when you straighten up. Until then it can still be lost.',
  'Too much angle and the car spins: the bright zone on the angle meter is where the points are.',
  'Each car keeps its own best on every map.',
];
// how a drift is started, in plain words (controls page, loading card)
const TECHNIQUES = [
  ['HANDBRAKE', 'Turn in and pull it for a moment. The rear wheels lock and the tail swings out. Also rescues a slide that is straightening up.'],
  ['BRAKE', 'A sharp stab of the foot brake as you turn in throws the weight onto the front tires, so the rear goes light and lets go.'],
  ['CLUTCH KICK', 'Stay on the throttle and kick the clutch. The engine revs jump and shock the rear tires loose. Best mid-corner, to add angle.'],
];
// decorative corner glyph per map (not the real layout)
const SQUIGGLE = {
  lot: 'M22 44c0-16 22-16 22 0s22 16 22 0-22-16-22 0-22 16-22 0',
  valley: 'M8 46c14 0 14-24 28-24s12 22 26 22 10-18 18-18',
  heights: 'M8 50l14-22 10 12 12-26 12 22 10-10 12 22',
  redrock: 'M10 48h44c10 0 10-12 0-12H34c-10 0-10-12 0-12h44',
  ring: 'M12 30a32 14 0 1 0 64 0a32 14 0 1 0-64 0M30 30a14 6 0 1 0 28 0a14 6 0 1 0-28 0',
};
const stars = (n, cls = '') => `<span class="fm-stars ${cls}">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}">${ICON.star}</i>`).join('')}</span>`;
const cssHex = (p) => (typeof p === 'number' ? '#' + p.toString(16).padStart(6, '0') : String(p || '#888'));
const sameHex = (a, b) => a !== undefined && a !== null && b !== undefined && b !== null && cssHex(a).toLowerCase() === cssHex(b).toLowerCase();
const fix = (v, d = 1) => (Number.isFinite(Number(v)) ? Number(v).toFixed(d) : '–');

export class Menus {
  constructor(root, game) {
    this.root = root; this.game = game;
    this.layer = h('div', 'fm-layer', root);
    this.rotateHint = h('div', 'fm-rotate', root, `<div class="ph"></div><div>ROTATE TO LANDSCAPE</div>`);
    this.loadingEl = null;
    this.stack = [];
    this.view = null; this.focusEl = null; this.refreshConnect = null; this.titleGo = null; this.pageKey = null;
    this._showroom = false; this._tip = 0;
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.layer.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const t = e.target.closest && e.target.closest('[data-nav]');
      if (t && t !== this.focusEl && this.scope().contains(t)) this.setFocus(t, false, true);
    });
    this._padTimer = setInterval(() => this.pollPad(), 110);
    // btn.png = a pill plate: used as a 3-slice (round caps kept, middle stretched) behind the big menu buttons
    art('btn.png').then((url) => {
      if (!url) return;
      const img = new Image();
      img.onload = () => {
        if (!(img.naturalHeight > 1)) return;
        this.root.style.setProperty('--btn-plate', `url("${url}")`);
        this.root.style.setProperty('--btn-cap', String(Math.round(Math.min(img.naturalHeight / 2, img.naturalWidth / 2 - 1))));
        this.root.classList.add('has-btn');
      };
      img.src = url;
    });
    art('icon.png').then((url) => {
      if (!url) return;
      for (const rel of ['icon', 'apple-touch-icon']) { let l = document.head.querySelector(`link[rel="${rel}"]`); if (!l) { l = document.createElement('link'); l.rel = rel; document.head.appendChild(l); } l.href = url; }
    });
    try { if (game.hud && game.hud.setGame) game.hud.setGame(game); } catch (e) { /* HUD without minimap / lesson */ }
    const R = game.remote;
    if (R && R.on) { try { R.on(() => { if (this.refreshConnect) this.refreshConnect(); if (this.refreshMain) this.refreshMain(); }); } catch (e) { /* no events */ } }
  }
  get g() { return this.game; }
  get S() { return this.game.settings || (this.game.save && this.game.save.settings) || {}; }
  sfx(n) { try { this.g.audio && this.g.audio.play && this.g.audio.play(n); } catch (e) { /* audio not ready */ } }
  cars() { try { return this.g.cars() || []; } catch (e) { console.warn(e); return []; } }
  maps() { try { return this.g.maps() || []; } catch (e) { console.warn(e); return []; } }
  car() { const cs = this.cars(); return cs.find((c) => c.id === (this.g.save && this.g.save.car)) || cs[0] || null; }
  map(id = this.g.save && this.g.save.map) { const ms = this.maps(); return ms.find((m) => m.id === id) || null; }
  mph() { return this.S.units === 'mph'; }
  speed(kmh) { return this.mph() ? [Math.round((kmh || 0) * 0.621371), 'MPH'] : [Math.round(kmh || 0), 'KM/H']; }
  dist(km) { return this.mph() ? [fix((km || 0) * 0.621371, 1), 'MI'] : [fix(km || 0, 1), 'KM']; }
  persist() { try { this.g.saveSoon && this.g.saveSoon(); } catch (e) { console.warn(e); } }
  setShowroom(on) { on = !!on; if (on === this._showroom) return; this._showroom = on; try { this.g.showroom && this.g.showroom(on); } catch (e) { console.warn(e); } }

  // ---------------------------------------------------------------- view stack
  hideAll() {
    this.leavePage();
    this.layer.innerHTML = ''; this.stack = []; this.refreshConnect = null; this.refreshMain = null; this.pageKey = null; this.pageAlt = null; this.pageTune = null; this.pageGrid = null; this.photoOff = null;
    this.focusEl = null; this.view = null;
    this.root.querySelectorAll('.fm-modal').forEach((m) => m.remove());
    if (this.titleGo) { window.removeEventListener('keydown', this.titleGo); this.titleGo = null; }
    this.setShowroom(false);
  }
  push(fn) {
    const top = this.stack[this.stack.length - 1];
    if (top) top.focus = this.navItems().indexOf(this.focusEl);
    this.stack.push({ fn, focus: -1 });
    this.render();
  }
  back() {
    if (this.stack.length < 2) return;
    this.sfx('uiBack');
    this.stack.pop();
    this.render();
  }
  // [career] a page's own clean-up (the shops put the car's real parts / paint back after a preview)
  leavePage() { const f = this._leave; this._leave = null; if (f) { try { f(); } catch (e) { console.warn(e); } } }
  render() {
    const top = this.stack[this.stack.length - 1];
    this.leavePage();
    this.layer.innerHTML = ''; this.focusEl = null; this.refreshConnect = null; this.refreshMain = null; this.pageKey = null; this.pageAlt = null; this.pageTune = null; this.pageGrid = null; this.photoOff = null;
    if (!top) { this.setShowroom(false); return; }
    top.fn();
    this.setShowroom(SHOWROOM_VIEWS.has(this.view));
    if (!SHOWROOM_VIEWS.has(this.view) && this.g.ensureOwned) this.g.ensureOwned();   // [career] out of the garage: back in a car you own
    if (top.focus >= 0) { const it = this.navItems()[top.focus]; if (it) { this.setFocus(it, true); return; } }
    this.focusAuto();
  }

  // ---------------------------------------------------------------- focus / navigation
  scope() { const ms = this.root.querySelectorAll('.fm-modal'); return ms.length ? ms[ms.length - 1] : this.layer; }
  isOpen() { return this.layer.childElementCount > 0 || !!this.root.querySelector('.fm-modal'); }
  navItems() { return [...this.scope().querySelectorAll('[data-nav]')].filter((e) => !e.disabled && e.getClientRects().length > 0); }
  focusAuto(scope = this.scope()) {
    const el = scope.querySelector('[data-autofocus]') || scope.querySelector('[data-nav]');
    if (el) this.setFocus(el, true);
  }
  setFocus(el, scroll = true, sound = false) {
    if (this.focusEl === el) return;
    if (this.focusEl) { this.focusEl.classList.remove('focus'); const r = this.focusEl.closest('.st-row'); if (r) r.classList.remove('focus-in'); }
    this.focusEl = el;
    if (!el) return;
    el.classList.add('focus');
    const row = el.closest('.st-row'); if (row) row.classList.add('focus-in');
    if (scroll && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest', inline: el.classList.contains('mp-card') ? 'center' : 'nearest' }); } catch (e) { /* old browsers */ } }
    if (sound) this.sfx('ui');
    if (el._onFocus) el._onFocus();
  }
  move(dx, dy) {
    if (this.pageKey && !this.root.querySelector('.fm-modal') && this.pageKey(dx, dy)) return;
    const items = this.navItems();
    if (!items.length) return;
    const cur = this.focusEl;
    if (!cur || !items.includes(cur)) { this.setFocus(items[0], true, true); return; }
    if (cur.type === 'range' && dx) { this.nudge(cur, dx); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    // settings rows: up / down always steps one row, landing on the control nearest in x
    const row = dy && cur.closest('.st-row');
    if (row) {
      const rows = [...this.scope().querySelectorAll('.st-row')].filter((x) => x.querySelector('[data-nav]'));
      const next = rows[rows.indexOf(row) + dy];
      if (next) {
        let pick = null, pd = Infinity;
        for (const it of next.querySelectorAll('[data-nav]')) { const q = it.getBoundingClientRect(); const d = Math.abs(q.left + q.width / 2 - cx); if (d < pd && !it.disabled) { pd = d; pick = it; } }
        if (pick) { this.setFocus(pick, true, true); return; }
      }
    }
    let best = null, bs = Infinity;
    for (const it of items) {
      if (it === cur) continue;
      const q = it.getBoundingClientRect();
      const along = dx ? (dx > 0 ? q.left - r.right : r.left - q.right) : (dy > 0 ? q.top - r.bottom : r.top - q.bottom);
      const cAlong = dx ? (q.left + q.width / 2 - cx) * dx : (q.top + q.height / 2 - cy) * dy;
      if (cAlong < 3 || along < -Math.min(dx ? r.width : r.height, dx ? q.width : q.height) * 0.6) continue;
      const ov = dx ? Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) : Math.min(r.right, q.right) - Math.max(r.left, q.left);
      if (dx && ov < -12) continue;   // sideways moves stay in the same row; up / down may jump anywhere
      const across = ov > 0 ? 0 : (dx ? Math.abs(q.top + q.height / 2 - cy) : Math.abs(q.left + q.width / 2 - cx));
      const score = Math.max(0, along) + across * 3 + cAlong * 0.02;
      if (score < bs) { bs = score; best = it; }
    }
    if (best) this.setFocus(best, true, true);
  }
  nudge(input, dir) {
    const step = parseFloat(input.step) || 1, min = parseFloat(input.min), max = parseFloat(input.max);
    const big = Math.max(step, (max - min) / 20);
    const v = Math.min(max, Math.max(min, parseFloat(input.value) + dir * big));
    input.value = Math.round(v / step) * step;
    input.dispatchEvent(new Event('input')); input.dispatchEvent(new Event('change'));
  }
  activate() { const el = this.focusEl; if (el && el.isConnected && el.type !== 'range') el.click(); }
  cancel() {
    const ms = this.root.querySelectorAll('.fm-modal');
    if (ms.length) { const m = ms[ms.length - 1]; this.sfx('uiBack'); if (m._cancel) m._cancel(); else this.closeModal(m); return true; }
    if (this.photoOff) { this.photoOff(); return true; }
    if (this.stack.length > 1) { this.back(); return true; }
    if (this.view === 'pause' && this.g.state === 'paused') { this.resumeSoon(); return true; }
    return false;
  }
  // Esc / P is also the game's pause key: resume one frame later so the same key press is not read as "pause" again
  resumeSoon() {
    if (this._resuming) return; this._resuming = true;
    const go = () => { if (!this._resuming) return; this._resuming = false; if (this.g.state === 'paused') this.g.resume(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
    setTimeout(go, 120);
  }
  onKey(e) {
    const k = e.code, ae = document.activeElement;
    const typing = ae && ae.tagName === 'INPUT' && ae.type !== 'range';
    if (k === 'Escape' || ((k === 'KeyP' || k === 'Backspace') && !typing)) { if (this.isOpen() && this.view !== 'title' && this.cancel()) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (!this.isOpen() || this.view === 'title' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (typing) { if (k === 'Enter') { const p = this.scope().querySelector('.fm-b.primary'); if (p) p.click(); } return; }
    if (ae && ae !== document.body && ae.blur && this.root.contains(ae)) ae.blur();   // we drive focus ourselves
    const d = DIRS[k];
    if (d) { e.preventDefault(); this.move(d[0], d[1]); return; }
    if (this.photoOff) { e.preventDefault(); this.photoOff(); return; }     // photo mode: any key brings the interface back
    if (k === 'KeyH' && this.pageAlt) { this.pageAlt(); return; }
    if (k === 'KeyG' && this.pageGrid) { this.pageGrid(); return; }
    if (k === 'KeyT' && this.pageTune) { this.pageTune(); return; }   // [career] mod shop -> tuning
    if (k === 'KeyQ' || k === 'BracketLeft') { if (this.pageKey) this.pageKey(-1, 0, true); return; }
    if (k === 'KeyE' || k === 'BracketRight') { if (this.pageKey) this.pageKey(1, 0, true); return; }
    if (k === 'Tab') { e.preventDefault(); const it = this.navItems(); if (it.length) this.setFocus(it[(it.indexOf(this.focusEl) + (e.shiftKey ? -1 : 1) + it.length) % it.length], true, true); return; }
    if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') { e.preventDefault(); if (!e.repeat) this.activate(); }
  }
  pollPad() {
    if (!this.isOpen() || !navigator.getGamepads) { this._pad = null; return; }
    let p = null; for (const x of navigator.getGamepads()) if (x && x.connected) { p = x; break; }
    if (!p) { this._pad = null; return; }
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    const st = { u: b(12) || ay < -0.6, d: b(13) || ay > 0.6, l: b(14) || ax < -0.6, r: b(15) || ax > 0.6, a: b(0), bk: b(1), lb: b(4), rb: b(5), y: b(3), x: b(2) };
    const prev = this._pad || st, now = performance.now();   // first poll: treat held buttons as already handled
    this._pad = st;
    if (this.titleGo) { if ((st.a && !prev.a) || b(9)) this.titleGo(); return; }
    for (const [key, dx, dy] of [['u', 0, -1], ['d', 0, 1], ['l', -1, 0], ['r', 1, 0]]) {
      if (st[key] && (!prev[key] || now > this._padRep)) { this._padRep = now + (prev[key] ? 150 : 400); this.move(dx, dy); }
    }
    if (this.pageKey && st.lb && !prev.lb) this.pageKey(-1, 0, true);
    if (this.pageKey && st.rb && !prev.rb) this.pageKey(1, 0, true);
    if (this.photoOff) { if ((st.a && !prev.a) || (st.bk && !prev.bk) || (st.y && !prev.y)) this.photoOff(); return; }
    if (this.pageAlt && st.y && !prev.y) this.pageAlt();
    if (this.pageGrid && st.x && !prev.x) this.pageGrid();
    if (st.a && !prev.a) this.activate();
    if (st.bk && !prev.bk) this.cancel();
  }

  // ---------------------------------------------------------------- building blocks
  logo(parent, cls = '') {
    const el = h('div', 'fm-logo ' + cls, parent, `<span class="w"><span class="a">DRIFT</span><span class="b">WORLD</span></span><i class="sl"></i>`);
    artImg(el, 'logo.png', 'fm-logo-img');
    return el;
  }
  btn(parent, label, sub, fn, cls = '') {
    const b = h('button', 'fm-btn ' + cls, parent, `<span class="lbl">${label}</span><span class="sub">${sub || ''}</span>`);
    b.dataset.nav = '';
    b.onclick = (e) => { e.stopPropagation(); try { this.g.audio && this.g.audio.init && this.g.audio.init(); } catch (err) { /* later */ } this.sfx('uiSelect'); fn(b); };
    return b;
  }
  /** compact button (page heads, modals, results actions) */
  b(parent, label, fn, cls = '') {
    const b = h('button', 'fm-b ' + cls, parent, `<span>${label}</span>`);
    b.dataset.nav = '';
    b.onclick = (e) => { e.stopPropagation(); this.sfx('uiSelect'); fn(b, e); };
    return b;
  }
  modal(html) {
    const m = h('div', 'fm-modal', this.root, `<div class="fm-panel">${html}</div>`);
    m._prev = this.focusEl;
    m.querySelectorAll('button').forEach((b) => { b.dataset.nav = ''; });
    this.focusEl && this.focusEl.classList.remove('focus'); this.focusEl = null;
    const first = m.querySelector('.fm-b.primary') || m.querySelector('[data-nav]');
    if (first) this.setFocus(first, false);
    return m;
  }
  closeModal(m) {
    m.remove();
    this.focusEl = null;
    if (m._prev && m._prev.isConnected) this.setFocus(m._prev, false); else this.focusAuto();
  }
  // [mp] player name: asked once on first launch, used for the leaderboard and in multiplayer lobbies
  nameModal(then) {
    const m = this.modal(`<h3>YOUR DRIVER NAME</h3><p>Shown on leaderboards and to players in your lobby.</p><div class="lb-form"><input class="lb-in" type="text" maxlength="${NAME_MAX}" placeholder="YOUR NAME" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-label="Driver name"></div><p class="mp-err"></p><div class="fm-actions"><button class="fm-b primary"><span>SAVE</span></button></div>`);
    const input = m.querySelector('input'), err = m.querySelector('.mp-err'), ok = m.querySelector('button');
    input.value = LB.lastName(); input.dataset.nav = '';
    input.addEventListener('input', () => { const v = input.value.replace(/[^A-Za-z0-9 _-]/g, ''); if (v !== input.value) input.value = v; err.textContent = ''; });
    const go = async () => { const c = cleanName(input.value); if (!c.ok) { err.textContent = c.reason; input.focus(); return; } if (await LB.nameTaken(c.name)) { err.textContent = 'THAT NAME IS TAKEN. PICK ANOTHER.'; input.focus(); return; } LB.rememberName(c.name); this.closeModal(m); then && then(c.name); };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); go(); } });
    ok.onclick = go;
    setTimeout(() => { input.focus(); input.select(); }, 30);
    return m;
  }
  // [mp] lobby panel: create / join with a code, see who is in it and where, jump to their map, leave
  mpPanel() {
    const g = this.g, mp = g.mp; if (!mp) { this.toastModal('Multiplayer is not available in this browser.'); return; }
    if (!LB.lastName()) { this.nameModal(() => this.mpPanel()); return; }
    const m = this.modal('<div class="mp-panel"></div>'), P = m.querySelector('.mp-panel');
    const close = () => { this._mpRefresh = null; this.closeModal(m); };
    const draw = () => {
      if (!P.isConnected) { this._mpRefresh = null; return; }
      const foc = !!(P._chat && P._chat.contains(document.activeElement));   // [chat] typing survives the panel's redraws
      const name = esc(LB.lastName());
      if (!mp.code) {
        P.innerHTML = `<h3>MULTIPLAYER</h3><p>Drive with friends anywhere: create a lobby and share its code, or enter theirs. Players on the same map see each other as ghost cars.</p>
          <div class="mp-row"><button class="fm-b primary mp-create"><span>CREATE LOBBY</span></button></div>
          <div class="lb-form mp-join"><input class="lb-in" type="text" maxlength="6" placeholder="CODE" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-label="Lobby code"><button class="fm-b"><span>JOIN</span></button></div>
          <p class="mp-err"></p>
          <div class="mp-foot"><span>Driving as <b>${name}</b></span><button class="fm-b mp-name"><span>CHANGE NAME</span></button><button class="fm-b mp-close"><span>CLOSE</span></button></div>`;
        const inp = P.querySelector('.mp-join input');
        const join = () => { const c = normCode(inp.value); if (c.length < 4) { P.querySelector('.mp-err').textContent = 'Codes are 4 characters.'; inp.focus(); return; } if (mp.isBanned && mp.isBanned(c)) { P.querySelector('.mp-err').textContent = 'The host removed you from that lobby.'; return; } mp.join(c); draw(); };
        inp.addEventListener('input', () => { inp.value = normCode(inp.value); });
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); join(); } });
        P.querySelector('.mp-join button').onclick = join;
        P.querySelector('.mp-create').onclick = () => { mp.create(); draw(); };
      } else {
        const ps = mp.list(), mapName = (id) => { const x = this.maps().find((q) => q.id === id); return x ? x.name : ''; };
        const rows = ps.length ? ps.map((p) => {
          const where = p.state === 'menu' ? 'in menus' : p.state === 'loading' ? 'loading' : mapName(p.map) ? 'driving ' + esc(mapName(p.map)) : 'driving';
          const can = p.map && mapName(p.map) && !(g.mapId === p.map && ['play', 'countdown', 'paused'].includes(g.state));
          return `<div class="mp-p"><b>${esc(p.name)}</b><span>${p.host ? 'host · ' : ''}${where}${p.score && p.map ? ' · ' + p.score.toLocaleString() : ''}</span>${can ? `<button class="fm-b mp-go" data-map="${esc(p.map)}"><span>JOIN MAP</span></button>` : ''}${mp.host ? `<button class="fm-b mp-kick" data-id="${esc(p.id)}"><span>KICK</span></button>` : ''}</div>`;   // [kick] the host only
        }).join('') : '<div class="mp-p empty">Waiting for players: share the code.</div>';
        const nP = ps.length + 1;   // [mpfix] you are still in the lobby after DONE: only LEAVE LOBBY takes you out
        P.innerHTML = `<h3>LOBBY</h3><div class="mp-inlobby"><i></i><b>IN LOBBY · ${mp.code}</b><span>${nP} PLAYER${nP === 1 ? '' : 'S'}</span></div><div class="mp-code">${mp.code}</div><p class="mp-st">${mp.connected ? 'Connected' : 'Connecting…'} · tell a friend to open the game, choose MULTIPLAYER and enter this code</p>
          <div class="mp-mode"><span>MODE</span>${mp.host ? `<button class="fm-b mp-m${mp.mode === 'ghost' ? ' on' : ''}" data-m="ghost"><span>GHOST</span></button><button class="fm-b mp-m${mp.mode === 'real' ? ' on' : ''}" data-m="real"><span>REALISTIC</span></button>` : `<b>${mp.mode === 'real' ? 'REALISTIC' : 'GHOST'}</b><em>the host chooses</em>`}</div>
          <p class="mp-st">${mp.mode === 'real' ? 'Solid cars that hit each other; everyone starts side by side on the grid.' : 'See-through cars, no contact; everyone starts on the same spot.'}</p>
          <div class="mp-list"><div class="mp-p me"><b>${name}</b><span>you${mp.host ? ' · host' : ''}</span></div>${rows}</div>
          <div class="mp-chat-slot"></div>
          <div class="mp-foot"><button class="fm-b mp-leave"><span>LEAVE LOBBY</span></button><button class="fm-b mp-name"><span>CHANGE NAME</span></button><button class="fm-b primary mp-close"><span>DONE</span></button></div>`;
        { const slot = P.querySelector('.mp-chat-slot'), keep = P._chat; if (keep) { slot.replaceWith(keep); mp.chatSubs.add(keep._draw); keep._draw(); if (foc) { const i = keep.querySelector('input'); i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { /* */ } } } else P._chat = mp.chatBox(slot); }   // [chat] the lobby's chat (kept across redraws, so a half-typed message survives)
        P.querySelector('.mp-leave').onclick = () => { mp.leave(); draw(); };
        P.querySelectorAll('.mp-m').forEach((b) => { b.onclick = () => { mp.setMode(b.dataset.m); draw(); }; });
        P.querySelectorAll('.mp-kick').forEach((b) => { b.onclick = () => { mp.kick(b.dataset.id); draw(); }; });
        P.querySelectorAll('.mp-go').forEach((b) => { b.onclick = () => { close(); this.launch(b.dataset.map); }; });
      }
      P.querySelectorAll('button').forEach((b) => { b.dataset.nav = ''; });
      P.querySelector('.mp-close').onclick = close;
      P.querySelector('.mp-name').onclick = () => { this.nameModal(() => draw()); };
    };
    this._mpRefresh = draw; draw();
    const tick = setInterval(() => { if (!P.isConnected) { clearInterval(tick); return; } if (mp.code) draw(); }, 2000);
  }
  toastModal(text) {
    const m = this.modal(`<p>${text}</p><div class="fm-actions"><button class="fm-b primary"><span>OK</span></button></div>`);
    m.querySelector('button').onclick = () => this.closeModal(m);
    return m;
  }
  confirm(title, text, yes, yesLabel = 'CONFIRM') {
    const m = this.modal(`<h3>${title}</h3><p>${text}</p><div class="fm-actions"><button class="fm-b primary"><span>${yesLabel}</span></button><button class="fm-b"><span>CANCEL</span></button></div>`);
    const [a, b] = m.querySelectorAll('button');
    a.onclick = () => { this.closeModal(m); yes(); };
    b.onclick = () => { this.sfx('uiBack'); this.closeModal(m); };
  }
  pageShell(title, { clear = false, foot = false, sub = '' } = {}) {
    this.layer.innerHTML = '';
    const p = h('div', 'fm-page' + (clear ? ' clear' : ''), this.layer);
    const head = h('div', 'fm-head', p, `<button class="fm-b back"><span>${ICON.left}BACK</span></button><h2>${title}</h2><div class="fm-hsub">${sub}</div><div class="fm-spacer"></div>`);
    const bk = head.querySelector('button'); bk.dataset.nav = ''; bk.onclick = (e) => { e.stopPropagation(); this.back(); };
    const body = h('div', 'fm-body', p);
    const footEl = foot ? h('div', 'fm-foot', p) : null;
    return { p, head, body, foot: footEl };
  }
  keyhint(parent, pairs) {
    return h('div', 'fm-keys', parent, pairs.map(([k, l]) => `<span>${k.split(' ').map((x) => `<b>${x}</b>`).join('')}${l}</span>`).join(''));
  }

  // ---------------------------------------------------------------- loading
  loading(on, msg = '', tip = '', progress) {
    if (on) {
      let el = this.loadingEl;
      const m = this.map();
      const mapId = m ? m.id : '';
      if (!el) {
        el = this.loadingEl = h('div', 'fm-loading', this.root, `<div class="ld-art"></div><div class="ld-shade"></div>
          <div class="ld-top"></div>
          <div class="ld-box"><div class="ld-diff"></div><div class="ld-name"></div><div class="ld-sub"></div>
            <div class="ld-row"><span class="ld-msg"></span><b class="ld-pct"></b></div><div class="ld-bar ind"><i></i></div>
            <div class="ld-tip"><b>TIP</b><span></span></div></div>`);
        this.logo(el.querySelector('.ld-top'), 'small');
        const q = (s) => el.querySelector(s);
        el._art = q('.ld-art'); el._msg = q('.ld-msg'); el._bar = q('.ld-bar'); el._fill = q('.ld-bar i'); el._pct = q('.ld-pct'); el._tip = q('.ld-tip span');
        el._name = q('.ld-name'); el._sub = q('.ld-sub'); el._diff = q('.ld-diff');
        el._m = null; el._t = null; el._p = undefined; el._map = null;
        this._tip = (this._tip + 1) % TIPS.length;
      }
      if (mapId !== el._map) {
        el._map = mapId;
        el._art.className = 'ld-art art-' + (mapId || 'none'); el._art.style.backgroundImage = '';
        if (mapId) { const lk = m && m.like; el._artP = artBg(el._art, `load_${mapId}.jpg`).then((ok) => (ok || !lk ? ok : artBg(el._art, `load_${lk}.jpg`))); }
        el._name.textContent = m ? m.name : 'DRIFT WORLD'; el._sub.textContent = m ? m.sub || '' : '';
        el._diff.textContent = m ? m.difficulty || '' : ''; el._diff.className = 'ld-diff fm-diff d-' + String(m ? m.difficulty : '').toLowerCase();
      }
      msg = String(msg || 'LOADING').toUpperCase();
      if (msg !== el._m) { el._m = msg; el._msg.textContent = msg; }
      tip = tip || TIPS[this._tip];
      if (tip !== el._t) { el._t = tip; el._tip.textContent = tip; }
      const p = typeof progress === 'number' && isFinite(progress) ? clamp(progress, 0, 1) : null;
      if (p !== el._p) {
        el._p = p;
        el._bar.classList.toggle('ind', p === null);
        if (p === null) { if (el._anim) el._anim.cancel(); el._anim = null; el._goal = 0; el._fill.style.transform = ''; el._pct.textContent = ''; } else this.loadingGoal(el, p);
      }
    } else if (this.loadingEl) {
      const el = this.loadingEl; this.loadingEl = null;
      el.classList.add('out'); setTimeout(() => { if (el._anim) el._anim.cancel(); el.remove(); }, 500);
      if (el._settle) el._settle();
    }
  }
  // [ui] the loading bar never jumps, stalls or goes back. Real progress is a goal: the bar catches up to it quickly, then
  // keeps creeping toward a soft ceiling a little past it (exponential approach: always moving, slower and slower, never
  // reaching the ceiling), so a long step reads as work going on. It reaches 100% only when the game says ready. The bar
  // is a Web Animation on transform, so it keeps moving on the compositor even while a heavy step blocks the main thread.
  loadingShown(el) {   // where the bar is now, from the segment's own curve and the wall clock (true even right after a long blocking step)
    const g = el._seg;
    if (!g) return el._shown || 0;
    const t = performance.now() - g.t0;
    if (t < g.catchMs) { const k = t / g.catchMs; return g.cur + (g.goal - g.cur) * (1 - Math.pow(1 - k, 3)); }
    return g.done ? 1 : g.goal + (g.ceil - g.goal) * (1 - Math.exp(-(t - g.catchMs) / g.tau));
  }
  loadingGoal(el, p) {
    const fill = el._fill, done = p >= 1;
    if (!done) p *= 0.97;   // [ui] the last 3% is the cut: the bar shows at most 97% until the world is truly ready
    el._goal = Math.max(el._goal || 0, p);
    if (document.documentElement.classList.contains('ui-static') || typeof fill.animate !== 'function') {
      el._shown = el._goal; fill.style.transform = `scaleX(${el._goal.toFixed(3)})`; el._pct.textContent = Math.round(el._goal * 100) + '%';
      if (done && el._settle) el._settle();
      return;
    }
    const cur = Math.max(el._shown || 0, this.loadingShown(el)), goal = Math.max(el._goal, cur);
    const ceil = done ? 1 : Math.max(goal, Math.min(0.97, el._goal + Math.min(0.12, (0.97 - el._goal) * 0.6)));
    const catchMs = done ? 90 + 200 * (1 - cur) : goal > cur + 0.001 ? 140 + 520 * Math.min(1, goal - cur) : 0;
    const creepMs = done ? 0 : 60000, tau = 4500, total = catchMs + creepMs, kf = [{ transform: `scaleX(${cur.toFixed(4)})`, offset: 0, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }];
    if (catchMs) kf.push({ transform: `scaleX(${goal.toFixed(4)})`, offset: catchMs / total });
    for (let i = 1; !done && i <= 24; i++) {   // the creep: goal → ceiling, 1 - e^(-t/tau), sampled (linear between samples)
      const t = creepMs * Math.pow(i / 24, 1.6);
      kf.push({ transform: `scaleX(${(goal + (ceil - goal) * (1 - Math.exp(-t / tau))).toFixed(4)})`, offset: Math.min(1, (catchMs + t) / total) });
    }
    if (el._anim) el._anim.cancel();
    const a = el._anim = fill.animate(kf, { duration: total, fill: 'forwards' });
    el._seg = { t0: performance.now(), cur, goal, ceil, catchMs, tau, done }; el._shown = cur;
    if (done) a.finished.then(() => { el._shown = 1; el._pct.textContent = '100%'; if (el._settle) el._settle(); }).catch(() => {});
    if (!el._raf) {   // the % readout follows the bar (floored: it shows 100 only when the bar is full)
      const tick = () => {
        if (!el.isConnected || el._p === null) { el._raf = 0; return; }
        const v = this.loadingShown(el); el._shown = Math.max(el._shown || 0, v);
        const txt = Math.floor(el._shown * 100 + 1e-6) + '%'; if (el._pct.textContent !== txt) el._pct.textContent = txt;
        el._raf = requestAnimationFrame(tick);
      };
      el._raf = requestAnimationFrame(tick);
    }
  }
  /** [ui] resolves once the map's loading art is in (or after ms): start() waits for it so the card never opens on a bare background */
  loadingArt(ms = 800) {
    const el = this.loadingEl;
    return el && el._artP ? Promise.race([el._artP.then(() => (el._art.style.backgroundImage ? this.decodeBg(el._art) : null)), new Promise((r) => setTimeout(r, ms))]) : Promise.resolve();
  }
  decodeBg(div) {   // decode the background image before the heavy work starts, so the first frames of the card already show it
    const m = /url\("?([^")]+)"?\)/.exec(div.style.backgroundImage || ''); if (!m) return null;
    const i = new Image(); i.src = m[1]; return i.decode ? i.decode().catch(() => null) : null;
  }
  /** [ui] the end of a load: the bar runs from where it is (97% at most) to 100% in about a tenth of a second, the run
   * begins under the card, and the card is cut (no fade) on the first frame after the world has been drawn (`drawn()`) */
  async loadingCut(begin, drawn = () => true) {
    const el = this.loadingEl;
    if (el) { this.loading(true, 'READY', el._t, 1); await this.loadingSettled(); }
    if (begin) begin();
    for (let i = 0; i < 8; i++) { await new Promise((r) => requestAnimationFrame(r)); if (drawn()) break; }   // our frame callback runs after the game loop's: the world is on the canvas
    if (el && this.loadingEl === el) { this.loadingEl = null; if (el._anim) el._anim.cancel(); el.remove(); if (el._settle) el._settle(); }
  }
  /** resolves once the loading bar has filled to 100% (start() waits for it before the run begins); never waits long */
  loadingSettled() {
    const el = this.loadingEl;
    if (!el || el._shown >= 1 || !el._anim) return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return new Promise((r) => { const t = setTimeout(r, 700); el._settle = () => { clearTimeout(t); el._settle = null; r(); }; if (el._shown >= 1) el._settle(); });
  }

  // ---------------------------------------------------------------- title
  showTitle() {
    this.hideAll();
    this.view = 'title';
    const s = h('div', 'fm-screen fm-title', this.layer);
    const key = h('div', 'fm-keyart', s);
    artBg(key, 'title.jpg');
    h('div', 'fm-title-shade', s);
    const mid = h('div', 'fm-title-in', s);
    this.logo(mid, 'big');
    h('div', 'fm-tag', mid, `<span>ANGLE.</span><span>SMOKE.</span><span>POINTS.</span>`);
    h('div', 'fm-press', s, this.g.isTouch ? 'TAP TO START' : 'PRESS ANY KEY');
    h('div', 'fm-ver', s, 'YOUR PHONE CAN BE THE CONTROLLER  ·  HEADPHONES RECOMMENDED');
    const go = (e) => {
      if (e && e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key))) return;
      if (this.titleGo !== go) return;
      window.removeEventListener('keydown', go); this.titleGo = null;
      try { const a = this.g.audio; a && a.init && a.init(); } catch (err) { /* later */ }
      this.sfx('uiSelect');
      if (this.g.state === 'title' || this.g.state === 'boot') this.g.state = 'menu';
      this.showMain();
    };
    this.titleGo = go;
    s.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
  }

  // ---------------------------------------------------------------- main menu
  showMain() {
    const a = this._after && performance.now() - this._after.t < 2500 ? this._after : null, after = a && a.view;
    if (after && this.view === after) return;          // the game echoed showMain() after we already moved on
    this._after = null;
    this.hideAll(); this.push(() => this.mainView());
    if (after === 'garage') {
      // results / pause → garage: map select sits underneath, so DONE (or BACK) lands on the maps
      const mp = a.map ? this.map(a.map) : null;
      this.push(() => this.mapsPage());
      this.push(() => this.garagePage(mp ? { drive: { label: 'DRIVE ' + esc(mp.name), fn: () => this.launch(mp.id) } } : {}));
    }
  }
  mainView() {
    this.view = 'main';
    const g = this.g;
    const s = h('div', 'fm-screen fm-main', this.layer);
    const L = h('div', 'fm-left', s);
    moneyChip(this, s, 'corner');   // [career]
    this.logo(L, 'mid');
    h('div', 'fm-tag small', L, `<span>ANGLE.</span><span>SMOKE.</span><span>POINTS.</span>`);
    const list = h('div', 'fm-list', L);
    const car = this.car(), maps = this.maps();
    this.btn(list, 'DRIVE', '', () => this.push(() => this.mapsPage()), 'go').dataset.autofocus = '';   // [lead] no star counter
    this.btn(list, 'GARAGE', car ? esc(car.name) : '', () => this.push(() => this.garagePage()));
    this.btn(list, 'LEADERBOARDS', '', () => this.push(() => boardsPage(this)));   // [lb]
    const mpB = this.btn(list, 'MULTIPLAYER', g.mp && g.mp.code ? 'LOBBY ' + g.mp.code : '', () => this.mpPanel());
    if (g.mp) g.mp.onChange = () => { if (mpB.isConnected) mpB.querySelector('.sub').textContent = g.mp.code ? 'LOBBY ' + g.mp.code : ''; if (this._mpRefresh) this._mpRefresh(); };
    // [qa] only while this main menu is still up: a map started within the delay must not get the prompt over the run
    // (its focused input would swallow the driving keys); it is asked the next time the main menu shows instead
    if (!LB.lastName() && !this._askedName) { this._askedName = true; setTimeout(() => { if (s.isConnected && !['loading', 'countdown', 'play', 'paused'].includes(g.state) && !LB.lastName()) this.nameModal(); else this._askedName = false; }, 350); }
    if (g.isTouch) this.btn(list, 'USE AS CONTROLLER', '', () => this.controllerModeModal());
    this.btn(list, 'SETTINGS', '', () => this.push(() => this.settingsPage()));
    // [lead] phone pairing lives in a small QR card in the bottom-right corner of the main menu (no menu entry, no credits page)
    const qrBox = !g.isTouch ? h('div', 'fm-pairqr', s, '<div class="q"></div><div class="t">SCAN TO PAIR PHONE</div><div class="c"></div>') : null;
    let qrUrl = null;
    this.refreshMain = async () => {
      if (!qrBox || !qrBox.isConnected) return;
      const R = g.remote; if (!R || !R.available) { qrBox.classList.add('off'); return; }
      if (!R.code) { try { R.connect && R.connect(); } catch (e) { /* retried on the next room event */ } return; }
      const on = !!R.connected; qrBox.classList.toggle('live', on);
      qrBox.querySelector('.t').textContent = on ? '● PHONE CONNECTED' : 'SCAN TO PAIR PHONE';
      qrBox.querySelector('.c').textContent = on ? '' : 'CODE ' + R.code;
      let url = null; try { url = R.padUrl && R.padUrl(); } catch (e) { url = null; }
      if (url && url !== qrUrl) { qrUrl = url; const c = document.createElement('canvas'); try { await QRCode.toCanvas(c, url, { margin: 0, width: 360, color: { dark: '#0b0b0d', light: '#ffffff' } }); const q = qrBox.querySelector('.q'); q.innerHTML = ''; q.appendChild(c); } catch (e) { /* no code */ } }
    };
    if (qrBox) { if (g.remote && g.remote.probe && !g.remote.available) g.remote.probe().then(() => this.refreshMain && this.refreshMain()); setTimeout(() => this.refreshMain && this.refreshMain(), 0); clearInterval(this._qrPoll); this._qrPoll = setInterval(() => { if (!qrBox.isConnected) { clearInterval(this._qrPoll); return; } if (g.remote && g.remote.refreshInfo) g.remote.refreshInfo().then((ch) => { if (ch) { qrUrl = null; this.refreshMain && this.refreshMain(); } }); }, 4000); }
    this.refreshMain();
  }

  // ---------------------------------------------------------------- garage (car select over the 3D showroom)
  paintInfoOf(c) {
    // finish names live in the car manifest (paintInfo: [{ name, hex, finish }]); cars() may pass them, else read the raw list
    let info = c && c.paintInfo;
    if (!info) { try { const raw = (this.g.carList || []).find((x) => x.id === c.id); info = raw && raw.paintInfo; } catch (e) { info = null; } }
    return Array.isArray(info) ? info : [];
  }
  /** opts.drive = { label, fn }: a primary button that goes driving instead of back (pause → garage → same map) */
  garagePage(opts = {}) {
    this.view = 'garage';
    const g = this.g, cars = this.cars();
    const { p, head, body } = this.pageShell('GARAGE', { clear: true });
    p.classList.add('fm-garage');
    const C = g.career; moneyChip(this, head);   // [career]
    if (!cars.length) { h('div', 'fm-empty', body, 'NO CARS AVAILABLE'); return; }
    // [garage] shown = the car on the turntable (its name, card, paint row and number are drawn); idx = the latest pick, which
    // may still be loading. Everything is redrawn together in onCarShown, in the step the game swaps the model in.
    const at = (id) => Math.max(0, cars.findIndex((c) => c.id === id));
    let shown = at(g.save.car), idx = at(g._carPend && g._carWant ? g._carWant : g.save.car);
    const info = h('div', 'fg-info', body);
    const stage = h('div', 'fg-stage', body);
    // [cargrid] the right-hand card: RATING (the bars you choose by) and a separate SPECS sheet behind a tab
    const statsEl = h('div', 'fg-stats', body, `<div class="fg-tabs"></div>
      <div class="fg-pane fg-rating"><div class="fg-ovr"><b></b><span>OVERALL<br>RATING</span></div>` + STAT_ROWS.map(([k, l]) => `<div class="fg-stat" data-k="${k}"><span>${l}</span><em></em><b></b><div class="bar"><i></i><u></u></div></div>`).join('') + `</div>
      <div class="fg-pane fg-specs"></div>`);
    const tabsEl = statsEl.querySelector('.fg-tabs'), specsEl = statsEl.querySelector('.fg-specs');
    const tabs = ['RATING', 'SPECS'].map((l, i) => { const t = this.b(tabsEl, l, () => setTab(i), 'fg-tab'); return t; });
    const setTab = (i) => { this._garageTab = i; statsEl.classList.toggle('show-specs', i === 1); tabs.forEach((t, k) => t.classList.toggle('on', k === i)); };
    setTab(this._garageTab || 0);
    const aL = h('button', 'fg-arrow l', stage, ICON.left), aR = h('button', 'fg-arrow r', stage, ICON.right);
    const loadEl = h('div', 'fg-load', stage, '<i></i>'), errEl = h('div', 'fg-err', stage);
    const bottom = h('div', 'fg-bottom', body);
    const left = h('div', 'fg-left', bottom);
    const allBtn = this.b(left, GRID_ICON + 'ALL CARS', () => this.push(() => this.carGridPage()), 'big fg-all');
    const dots = h('div', 'fg-dots', left);
    const paintBox = h('div', 'fg-paintbox', bottom, `<div class="fg-pname"><b></b><span></span></div><div class="fg-paints"></div>`);
    const paintsEl = paintBox.querySelector('.fg-paints'), pName = paintBox.querySelector('.fg-pname b'), pFinish = paintBox.querySelector('.fg-pname span');
    const acts = h('div', 'fg-acts', bottom);
    const photoBtn = this.b(acts, ICON.camera + 'PHOTO', () => photo(true), 'big');
    // [career] MODS and PAINT open the shops for the car on show (only for a car you own); an unowned car's primary is BUY
    const locked = () => !!(C && !C.owns(cars[shown].id));
    const needOwn = (fn) => () => { if (locked()) { this.toastModal('Buy this car first to fit parts or paint it.'); return; } fn(); };
    const modsBtn = this.b(acts, SHOP_ICON.wrench + 'MODS', needOwn(() => this.push(() => modShopPage(this))), 'big fg-shopb');
    const primLabel = opts.drive ? opts.drive.label + ICON.right : 'DONE';
    const primary = this.b(acts, primLabel, () => { if (locked()) { buyCar(this, cars[shown], () => { cars[shown].locked = false; cars[shown].owned = true; paint(); }); return; } if (opts.drive) opts.drive.fn(); else this.back(); }, 'primary big');
    primary.dataset.autofocus = '';
    // [modshop] no key hints or instructions in the garage (the user: "remove all the stupid instructions"); photo mode still
    // ends on any key, a tap or a click on the stage
    const photoHint = h('div', 'fg-photohint', p, '');
    // photo mode: nothing on screen but the car
    const photo = (on) => {
      p.classList.toggle('photo', on);
      this.photoOff = on ? () => photo(false) : null;
      if (!on) this.setFocus(photoBtn, false);
    };
    p.addEventListener('pointerdown', (e) => { if (this.photoOff && !e.target.closest('.fm-b') && !e.target.closest('.fg-stage')) { e.stopPropagation(); this.photoOff(); } }, true);   // [garage] on the stage: drag to spin, tap to come back
    photoHint.onclick = () => this.photoOff && this.photoOff();
    const paintLabel = (c, hex, finish) => {
      const pi = this.paintInfoOf(c).find((x) => sameHex(x.hex, hex));
      const pal = !pi && PALETTE.find((q) => sameHex(q[1], hex)); pName.textContent = pi ? String(pi.name || '').toUpperCase() : pal ? pal[0].toUpperCase() : 'CUSTOM PAINT';
      const f = finish || (pi && pi.finish); pFinish.textContent = f ? ((FINISHES.find((x) => x[0] === f) || [0, f])[1] || '').toUpperCase() : '';
    };
    const paint = () => {
      const c = cars[shown], f = this.figs(c);
      info.innerHTML = `<div class="fg-id"><div class="fg-class">${esc(String(c.class || '').toUpperCase())}<i></i>${esc(c.drivetrain || '')}</div>
        <div class="fg-name">${esc(c.name)}</div>
        </div>
        <div class="fg-real">
          <div><span>POWER</span><b>${f.hp}<u>HP</u></b></div>
          <div><span>WEIGHT</span><b>${f.wt}<u>${f.wu}</u></b></div>
          <div><span>${f.zl}</span><b>${f.z}<u>S</u></b></div>
        </div>`;
      let sum = 0, n = 0;
      for (const [k] of STAT_ROWS) {
        const row = statsEl.querySelector(`[data-k="${k}"]`), v = clamp(Number(c.stats && c.stats[k]) || 0, 0, 10);
        sum += v; n++;
        row.querySelector('b').textContent = v.toFixed(1);
        row.querySelector('i').style.transform = `scaleX(${(v / 10).toFixed(3)})`;
        row.querySelector('u').style.display = 'none';
        row.querySelector('em').textContent = '';
        row.classList.toggle('max', v >= 9.5);
      }
      statsEl.querySelector('.fg-ovr b').textContent = (n ? sum / n : 0).toFixed(1);
      // [career] for sale: a price plate under the name, BUY as the primary action, the shop buttons dimmed
      const lk = !!(C && !C.owns(c.id));
      if (lk) h('div', 'fg-sale', info, `${SHOP_ICON.lock}<span>FOR SALE</span><b>${money(c.price)}</b>`);   // [uiv2] no "$X SHORT" (the user: "don't have a thing that says how much money you are short")
      else if (c.modded) h('div', 'fg-modded', info, `${SHOP_ICON.wrench}<span>MODIFIED</span>`);
      primary.querySelector('span').innerHTML = lk ? `${SHOP_ICON.lock}BUY ${money(c.price)}` : primLabel;
      primary.classList.toggle('buy', lk); primary.classList.toggle('poor', lk && C.money < c.price);
      modsBtn.classList.toggle('off', lk); p.classList.toggle('forsale', lk);
      specsEl.innerHTML = this.specsHtml(c);
      dots.innerHTML = `<b>${shown + 1}</b><span>/ ${cars.length}</span>`;
      const had = this.focusEl && this.focusEl.classList.contains('fg-sw') ? [...paintsEl.children].indexOf(this.focusEl) : -1;
      paintsEl.innerHTML = '';
      // [career] the swatches are the paints this car owns (its factory paint plus every paint job bought for it; creative: all
      // its factory colors), each in its own finish, then a brush that opens the PAINT SHOP. A car for sale shows its factory
      // colors as a preview only.
      const fac = factoryPaint(c), worn = c.id === (g.save && g.save.car) && g.paintOf ? g.paintOf(c.id) : fac;
      const pinfo = (hex) => this.paintInfoOf(c).find((x) => sameHex(x.hex, hex));
      let list = (c.paints || []).map((hex) => ({ hex: String(hex).toLowerCase(), finish: (pinfo(hex) || {}).finish || fac.finish }));
      if (C && !C.creative && C.owns(c.id)) {
        const st = g.save.career.cars[c.id], keys = [paintKey(fac.hex, fac.finish), ...Object.keys((st && st.paints) || {})];
        list = [...new Set(keys)].map((k) => { const [hex, finish] = k.split('/'); return { hex, finish }; });
      }
      const bare = paintLocked(c);   // [cyb] a bare-metal car shows its one finish, no paint-shop brush
      if (bare) list = [{ hex: fac.hex, finish: fac.finish }];
      if (!list.some((x) => paintKey(x.hex, x.finish) === paintKey(worn.hex, worn.finish)) && !lk && !bare) list.push({ hex: worn.hex, finish: worn.finish });
      const cur = list.findIndex((x) => paintKey(x.hex, x.finish) === paintKey(worn.hex, worn.finish));
      list.forEach((P, i) => {
        const sw = h('button', 'fg-sw' + (i === cur ? ' on' : '') + (P.finish === 'matte' || P.finish === 'satin' ? ' matte' : ''), paintsEl, '<i></i>');
        sw.style.setProperty('--c', cssHex(P.hex)); sw.dataset.nav = '';
        sw._onFocus = () => paintLabel(c, P.hex, P.finish);
        sw.onclick = (e) => {
          e.stopPropagation(); this.sfx('uiSelect');
          try { if (lk) g.previewPaint(P.hex, P.finish); else g.setPaint(P.hex, P.finish); } catch (err) { console.warn(err); }
          paintsEl.querySelectorAll('.fg-sw').forEach((x) => x.classList.toggle('on', x === sw));
          paintLabel(c, P.hex, P.finish);
        };
      });
      if (C && !bare) { const sb = h('button', 'fg-sw shop' + (lk ? ' off' : ''), paintsEl, SHOP_ICON.brush); sb.dataset.nav = ''; sb.title = 'Paint shop'; sb._onFocus = () => { pName.textContent = 'PAINT SHOP'; pFinish.textContent = C.creative ? '' : 'BUY A NEW COLOR'; }; sb.onclick = (e) => { e.stopPropagation(); this.sfx('uiSelect'); needOwn(() => this.push(() => paintShopPage(this)))(); }; }
      paintLabel(c, (list[Math.max(0, cur)] || fac).hex, (list[Math.max(0, cur)] || fac).finish);
      if (had >= 0) { this.focusEl = null; const it = paintsEl.querySelector('.fg-sw.on') || paintsEl.children[Math.min(had, paintsEl.children.length - 1)]; if (it) this.setFocus(it, false); }   // [garage] focus lands on the worn color, not the old car's index
    };
    // [garage] a pick: the shown car and its card stay until the new car is ready, then all of it changes in one step. The
    // arrow pressed pulses at once and shows a spinner after 150 ms; a failed load says so, with a retry. Rapid presses: only
    // the latest pick is loaded to the end (game.selectCar), the earlier ones are dropped without changing anything.
    let seq = 0, busyT = 0, busyA = null;
    const busy = (a) => {
      clearTimeout(busyT); for (const x of [aL, aR]) x.classList.remove('busy'); loadEl.classList.remove('on'); busyA = a;
      if (a !== null) busyT = setTimeout(() => { if (busyA) busyA.classList.add('busy'); else loadEl.classList.add('on'); }, 150);
    };
    const pick = (i, a) => {
      idx = i; const id = cars[i].id, my = ++seq;
      errEl.classList.remove('on');
      let pr; try { pr = g.selectCar(id); } catch (err) { pr = Promise.reject(err); }
      busy(a || undefined);
      Promise.resolve(pr).then((ok) => { if (my === seq) { busy(null); if (ok && shown !== at(g.save.car) && this.onCarShown) this.onCarShown(g.save.car); } }, (err) => {
        console.warn('[garage] car failed', id, err);
        if (my !== seq || !p.isConnected) return;
        busy(null); idx = shown;
        errEl.innerHTML = `<span>COULDN'T LOAD ${esc(String(cars[i].name || '').toUpperCase())}</span>`;
        this.b(errEl, 'RETRY', () => pick(i, null), 'fg-retry');
        errEl.classList.add('on');
      });
    };
    this.onCarShown = (id) => {
      if (!p.isConnected) { this.onCarShown = null; return; }
      const i = cars.findIndex((c) => c.id === id); if (i < 0) return;
      shown = i; if (!g._carPend) idx = i;
      paint();
    };
    const go = (dir) => {
      const a = dir < 0 ? aL : aR;
      pick((idx + dir + cars.length) % cars.length, a);
      this.sfx('uiTick');
      a.classList.remove('kick'); void a.offsetWidth; a.classList.add('kick');
    };
    aL.onclick = (e) => { e.stopPropagation(); go(-1); };
    aR.onclick = (e) => { e.stopPropagation(); go(1); };
    // [garage] drag across the car to spin it (mouse or touch): it follows the pointer, a flick keeps it turning, then the slow
    // orbit takes over again (garage.js spinStart). The arrows change the car. Pointer capture: a drag that ends over a button
    // never clicks it. In photo mode a tap (no drag) still brings the garage back.
    let sx = 0, sid = null, moved = 0;
    const G = () => (g.garageOn && g.garage && g.garage.spinStart ? g.garage : null);
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.fg-arrow') || e.target.closest('.fg-err') || (e.pointerType === 'mouse' && e.button !== 0) || sid !== null) return;
      sid = e.pointerId; sx = e.clientX; moved = 0;
      try { stage.setPointerCapture(sid); } catch (err) { /* synthetic */ }
      const gg = G(); if (gg) gg.spinStart();
      stage.classList.add('drag'); e.preventDefault();
    });
    stage.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      const dx = e.clientX - sx; sx = e.clientX; moved += Math.abs(dx);
      const gg = G(); if (gg) gg.spinMove(dx, innerWidth);
    });
    const endDrag = (e) => {
      if (e.pointerId !== sid) return; sid = null; stage.classList.remove('drag');
      const gg = G(); if (gg) gg.spinEnd();
      if (e.type === 'pointerup' && moved < 6 && this.photoOff) this.photoOff();
    };
    stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag); stage.addEventListener('lostpointercapture', endDrag);
    // ← → change car unless a paint swatch or a tab has focus; Q/E, [ ], LB/RB always do. H / gamepad Y = photo mode,
    // G / gamepad X = the car grid. Up / down: see below.
    const backBtn = head.querySelector('.back');
    this.pageAlt = () => photo(!this.photoOff);
    this.pageGrid = () => this.push(() => this.carGridPage());
    this.pageKey = (dx, dy, force) => {
      if (this.photoOff) { this.photoOff(); return true; }
      const f = this.focusEl, onSw = !!(f && f.classList.contains('fg-sw')), onAct = f === primary || f === photoBtn || f === modsBtn, onTab = tabs.includes(f);
      // every control is reachable with the arrows / gamepad D-pad alone: BACK ↕ RATING|SPECS ↕ paint row ↕ PHOTO|DONE,
      // ALL CARS ↑ BACK, and the paint row's ends step out to ALL CARS / PHOTO. ← → elsewhere still change the car.
      const sw = paintsEl.querySelector('.fg-sw.on') || paintsEl.firstElementChild, tabOn = tabs.find((t) => t.classList.contains('on')) || tabs[0];
      if (dy) {
        const target = onSw ? (dy > 0 ? primary : tabOn) : onAct ? (dy < 0 ? sw || tabOn : null) : onTab ? (dy < 0 ? backBtn || null : sw || primary)
          : f === allBtn ? (dy < 0 ? backBtn || tabOn : null) : f === backBtn && dy > 0 ? tabOn : undefined;
        if (target === undefined) return false;
        if (target) this.setFocus(target, false, true);
        return true;
      }
      if (!force && f === allBtn && dx > 0 && sw) { this.setFocus(sw, false, true); return true; }
      if (!force && (onTab || f === allBtn)) return false;
      if (!force && onSw) { const sws = [...paintsEl.children], i = sws.indexOf(f); if (sws[i + dx]) return false; this.setFocus(dx < 0 ? allBtn : photoBtn, false, true); return true; }
      go(dx); return true;
    };
    paint();
    if (g._carPend) { const pend = g._carPend; busy(undefined); pend.then(() => { if (!g._carPend) busy(null); }, () => busy(null)); }   // [garage] a pick from the car grid still loading
  }

  /** headline figures of a car in the chosen units: { hp, wt, wu, z, zl } */
  figs(c) {
    const r = c.real || {}, mph = this.mph();
    return { hp: num(r.hp), wt: num(mph ? (r.kg || 0) * 2.20462 : r.kg), wu: mph ? 'LB' : 'KG', z: r.zeroTo100 > 0 ? fix(r.zeroTo100 * (mph ? 0.95 : 1), 1) : '–', zl: mph ? '0–60 MPH' : '0–100 KM/H' };
  }
  /** the "car nerd" sheet: power / torque with rpm, weight and balance, engine, drivetrain, gearbox, sprint, top speed, years, fact */
  specsHtml(c) {
    // [roster] only the figures that are not already under the name (power, weight and the sprint stay there)
    const sp = c.spec || {}, inf = c.info || {}, r = c.real || {}, mph = this.mph();
    const rpm = (v) => (v ? `${esc(String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','))} <u>RPM</u>` : '');
    const nm = sp.torqueNm || r.nm, tq = nm ? (mph ? `${num(nm * 0.737562)} <u>LB-FT</u>` : `${num(nm)} <u>NM</u>`) : '';
    const ev = String(sp.engine || '').toLowerCase() === 'electric';
    const wf = sp.weightFront ? `${Math.round(sp.weightFront * 100)} / ${100 - Math.round(sp.weightFront * 100)} <u>F / R</u>` : '';
    const lay = ev ? (/three|tri/i.test(inf.engine || '') ? 'Tri-motor electric' : /two|dual/i.test(inf.engine || '') ? 'Dual-motor electric' : 'Electric') : ({ FR: 'Front-engine', MR: 'Mid-engine', RR: 'Rear-engine' }[c.layout] || '');
    const dt = `${lay ? lay + ', ' : ''}${c.drivetrain === 'AWD' ? 'all-wheel drive' : 'rear-wheel drive'}`;
    const [top, tu] = this.speed(r.topKmh || sp.topKmh);
    // [garage] the same eight rows for every car (a dash where a figure is unknown) and every value held to its row's height
    // (one line; the engine, drivetrain and gearbox two), so the card never changes size from car to car; the full text is the tooltip
    const tip = (t) => esc(String(t || '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim());
    const row = (k, v, two) => `<div class="fs-row${two ? ' two' : ''}"><span>${k}</span><b title="${tip(v)}">${v || '<i>–</i>'}</b></div>`;
    return `<div class="fs-grid">
      ${row('TORQUE', tq + (inf.torqueRpm ? ` <small>@ ${rpm(inf.torqueRpm)}</small>` : ''))}
      ${row('PEAK POWER', ev ? '' : rpm(inf.powerRpm))}
      ${row('BALANCE', wf)}
      ${row('ENGINE', inf.engine ? `<i>${esc(inf.engine)}</i>` : '', true)}
      ${row('DRIVETRAIN', `<i>${esc(dt)}</i>`, true)}
      ${row('GEARBOX', inf.gearbox || c.gears ? `<i>${esc(inf.gearbox || c.gears + '-speed')}</i>` : '', true)}
      ${row('TOP SPEED', top ? `${num(top)} <u>${tu}</u>` : '')}
      ${row('YEARS', inf.years ? `<i>${esc(inf.years)}</i>` : '')}
    </div>`;
  }


  // ---------------------------------------------------------------- [cargrid] car select: every car as a card, by class
  // Opened from the garage (ALL CARS / G / gamepad X). Tabs come from the classes in the manifest (known ones first,
  // any new class gets its own tab). Picking a card selects the car and goes back to the turntable. Cards can be
  // locked (half colour, lock, price) once there is a shop; for now nothing is locked.
  carGridPage() {
    this.view = 'cargrid';
    const g = this.g, cars = this.cars();
    const own = cars.filter((c) => !c.locked).length;
    const { p, head, body } = this.pageShell('CARS', { sub: own < cars.length ? `${own}/${cars.length}` : `${cars.length} CARS` });
    p.classList.add('fm-cargrid');
    moneyChip(this, head);   // [career]
    const classes = [...new Set(cars.map((c) => String(c.class || 'other').toLowerCase()))].sort((a, b) => (CLASS_ORDER.indexOf(a) + 1 || 99) - (CLASS_ORDER.indexOf(b) + 1 || 99));
    const tabsEl = h('div', 'cg-tabs', head);
    head.insertBefore(tabsEl, head.querySelector('.fm-spacer'));
    const grid = h('div', 'cg-grid', body);
    const cards = [], heads = {};
    let tab = this._gridTab && (this._gridTab === 'all' || classes.includes(this._gridTab)) ? this._gridTab : 'all';
    const tabBtns = ['all', ...classes].map((k) => {
      const n = k === 'all' ? cars.length : cars.filter((c) => String(c.class || 'other').toLowerCase() === k).length;
      const t = this.b(tabsEl, `${k === 'all' ? 'ALL' : esc(k.toUpperCase())}<em>${n}</em>`, () => setTab(k), 'cg-tab');
      t.dataset.k = k; return t;
    });
    // [pin] pinned cars: their own PINNED row at the top (and first on their class's tab); the pin on each card, H / gamepad Y
    const pins = new Set((Array.isArray(g.save.pins) ? g.save.pins : []).filter((id) => cars.some((c) => c.id === id)));
    const togglePin = (id) => { if (pins.has(id)) pins.delete(id); else pins.add(id); g.save.pins = [...pins]; this.persist(); this.sfx('uiTick'); this._gridFocus = id; this.render(); const f = this._gridCards && this._gridCards.find((c) => c._car.id === id); if (f) this.setFocus(f, true); };
    const groups = [...(pins.size ? [['pinned', cars.filter((c) => pins.has(c.id))]] : []), ...classes.map((k) => [k, cars.filter((x) => String(x.class || 'other').toLowerCase() === k && !pins.has(x.id))])];
    for (const [k, list] of groups) {
      heads[k] = h('div', 'cg-sec' + (k === 'pinned' ? ' pinned' : ''), grid, `<b>${k === 'pinned' ? PIN_ICON + 'PINNED' : esc(k.toUpperCase())}</b><i></i>`);
      for (const c of list) {
        const sel = c.id === g.save.car, locked = !!c.locked, pinned = pins.has(c.id);
        const card = h('button', 'cg-card' + (sel ? ' sel' : '') + (locked ? ' locked' : '') + (pinned ? ' pinned' : ''), grid, `
          <div class="cg-thumb"><img alt="" draggable="false" decoding="async"><div class="cg-load"></div>${sel ? '<span class="cg-cur">SELECTED</span>' : ''}
            <span class="cg-lock"><span class="cg-tag">${LOCK_ICON}${c.price ? `<b>$${num(c.price)}</b>` : ''}</span></span></div>
          <div class="cg-in">
            <div class="cg-name">${esc(c.name)}</div>
          </div>`);
        card.dataset.nav = ''; card.dataset.k = String(c.class || 'other').toLowerCase(); card.dataset.sec = k; card._car = c;
        { const pin = h('span', 'cg-pin' + (pinned ? ' on' : ''), card, PIN_ICON); pin.title = pinned ? 'Unpin (H)' : 'Pin to the top (H)'; pin.setAttribute('role', 'button'); pin.setAttribute('aria-label', pinned ? 'Unpin ' + c.name : 'Pin ' + c.name); pin.onclick = (e) => { e.stopPropagation(); e.preventDefault(); togglePin(c.id); }; }
        if (sel) card.dataset.autofocus = '';
        card._onFocus = () => { this._gridFocus = c.id; this.warmPick(c.id); };
        card.addEventListener('pointerenter', () => this.warmPick(c.id));   // [uiv2]
        card.onclick = (e) => { e.stopPropagation(); this.setFocus(card, false); this.sfx('uiTick'); pick(c); };
        this.cardThumb(card.querySelector('img'), c);
        cards.push(card);
      }
    }
    this._gridCards = cards;   // [preload] warmPick: the hovered card's neighbors in the order shown
    const pick = (c) => {
      // [career] a car you do not own goes onto the turntable to look at, with BUY as the garage's primary action
      const sel = () => { try { const pr = g.selectCar(c.id); if (pr && pr.catch) pr.catch((err) => console.warn(err)); } catch (err) { console.warn(err); } };
      this._thumbStop = true;
      if (this._thumbBusy) { this._thumbQ.then(() => { sel(); if (this.view === 'garage') this.render(); }); this.back(); return; }   // a thumbnail is being photographed: then switch
      sel(); this.back();
    };
    const setTab = (k) => {
      tab = this._gridTab = k;
      tabBtns.forEach((t) => t.classList.toggle('on', t.dataset.k === k));
      for (const c of cards) c.style.display = k === 'all' || c.dataset.k === k ? '' : 'none';
      for (const [hk, el] of Object.entries(heads)) el.style.display = (hk === 'pinned' ? cards.some((c) => c.dataset.sec === 'pinned' && c.style.display !== 'none') : k === 'all' || hk === k) ? '' : 'none';
      grid.classList.remove('swap'); void grid.offsetWidth; grid.classList.add('swap');
      const f = this.focusEl;
      if (!f || (f.classList.contains('cg-card') && f.style.display === 'none')) { const first = cards.find((c) => c.style.display !== 'none'); if (first) this.setFocus(first, true); }
      body.scrollTo({ top: 0, behavior: 'smooth' });
    };
    setTab(tab);
    this.pageAlt = () => { const f = this.focusEl; if (f && f._car) togglePin(f._car.id); };   // [pin] H / gamepad Y pins the focused car
    if (this._gridFocus) { const f = cards.find((c) => c._car.id === this._gridFocus && c.style.display !== 'none'); if (f) f.dataset.autofocus = ''; }
    this.pageKey = (dx, dy, force) => {
      if (!force) return false;
      const ks = tabBtns.map((t) => t.dataset.k), i = ks.indexOf(tab);
      setTab(ks[(i + dx + ks.length) % ks.length]); this.sfx('ui');
      const first = cards.find((c) => c.style.display !== 'none' && c.classList.contains('sel')) || cards.find((c) => c.style.display !== 'none');
      if (first) this.setFocus(first, true);
      return true;
    };
  }
  // [uiv2] garage speed: a car card the player rests on (focus or hover, 180 ms) starts loading that car for the garage
  // (GLB, textures, programs for the garage's lights), so a pick from ALL CARS is usually ready by the time it is clicked
  // [preload] and the cards either side of it (in the order shown, the class tab applied) are warmed after it, so moving
  // along the row is ready too; the warm set is the shown car + these three (carmodel.js WARM_KEEP bounds the GPU memory)
  warmPick(id) {
    clearTimeout(this._warmPickT);
    this._warmPickT = setTimeout(() => {
      const g = this.g; if (this.view !== 'cargrid' || !g.garageOn || !g.mCar || !g.mCar.preloadCar) return;
      if (this._warmPickBusy) { this._warmPickNext = id; return; }   // one at a time, then only the latest
      this._warmPickBusy = true; const ctx = g.warmCtx(); ctx.sceneKey = 'garage'; ctx.stop = () => this.view !== 'cargrid' || !g.garageOn;
      const vis = (this._gridCards || []).filter((c) => c.isConnected && c.style.display !== 'none').map((c) => c._car.id), i = vis.indexOf(id);
      const ids = i < 0 ? [id] : [id, vis[i + 1], vis[i - 1]].filter(Boolean);
      const run = g.mCar.preloadSet ? g.mCar.preloadSet(ids, ctx, [...ids, g.modelId]) : g.mCar.preloadCar(id, ctx);
      Promise.resolve(run).catch(() => {}).then(() => {
        this._warmPickBusy = false;
        if (!g.mCar.preloadSet) { try { g.warmCars(); } catch (e) { /* */ } }   // re-centre the warm window: frees the least recently used beyond WARM_KEEP
        const nx = this._warmPickNext; this._warmPickNext = null; if (nx && nx !== id) this.warmPick(nx);
      });
    }, 180);
  }
  /** a card's picture: <id>/thumb.webp, else one photographed in the garage now (queued, cached for the session) */
  // [mthumb] a car you repainted or fitted parts to: its card shows your car (a photo taken in the garage, kept per car until its
  // paint or parts change), not the factory picture
  thumbSig(id) { const C = this.g.career; if (!C) return ''; const pt = C.paint(id), md = C.installed(id); return (pt && pt.hex) || (md && Object.keys(md).length) ? JSON.stringify([pt, md]) : ''; }
  cardThumb(img, c) {
    const box = img.parentElement, done = (src) => { img.src = src; img.onload = () => box.classList.add('ok'); };
    const sig = this.thumbSig(c.id);
    if (sig) {
      let store = {}; try { store = JSON.parse(localStorage.getItem(MTHUMB_KEY) || '{}') || {}; } catch (e) { /* private mode */ }
      const hit = store[c.id];
      if (hit && hit.sig === sig && hit.url) { done(hit.url); return; }
      if (THUMBS.has(c.id)) done(THUMBS.get(c.id)); else { img.onload = () => box.classList.add('ok'); img.src = `${CAR_BASE}${encodeURIComponent(c.id)}/thumb.webp`; }   // the factory picture until yours is taken
      this._thumbStop = false;
      this._thumbQ = Promise.resolve(this._thumbQ).then(async () => {
        if (this._thumbStop || !img.isConnected || this.view !== 'cargrid') return;
        this._thumbBusy = true; let url = null;
        try { url = this.g.carThumb ? await this.g.carThumb(c.id, { w: 480, h: 300 }) : null; } finally { this._thumbBusy = false; }
        if (!url) return;
        try { const st = JSON.parse(localStorage.getItem(MTHUMB_KEY) || '{}') || {}; st[c.id] = { sig, url, t: Date.now() }; const ks = Object.keys(st).sort((a, b) => st[b].t - st[a].t); for (const k of ks.slice(24)) delete st[k]; localStorage.setItem(MTHUMB_KEY, JSON.stringify(st)); } catch (e) { /* full: shown this session only */ }
        if (img.isConnected) done(url);
      }).catch((e) => console.warn(e));
      return;
    }
    if (THUMBS.has(c.id)) { done(THUMBS.get(c.id)); return; }
    img.onerror = () => {
      img.onerror = null;
      this._thumbStop = false;
      this._thumbQ = Promise.resolve(this._thumbQ).then(async () => {
        if (this._thumbStop || !img.isConnected || this.view !== 'cargrid') return;
        this._thumbBusy = true; let url = null;
        try { url = this.g.carThumb ? await this.g.carThumb(c.id) : null; } finally { this._thumbBusy = false; }
        if (url) { THUMBS.set(c.id, url); if (img.isConnected) done(url); }
      }).catch((e) => console.warn(e));
    };
    img.onload = () => box.classList.add('ok');
    img.src = `${CAR_BASE}${encodeURIComponent(c.id)}/thumb.webp`;
  }

  // ---------------------------------------------------------------- map select
  mapCardArt(m) {
    return `<svg class="mp-sq" viewBox="0 0 88 60" aria-hidden="true"><path d="${SQUIGGLE[m.id] || SQUIGGLE.valley}"/></svg>`;
  }
  diffBadge(d) {
    const i = Math.max(0, DIFFS.indexOf(String(d || '').toUpperCase()));
    if (String(d || '').toUpperCase() === 'CIRCUIT') return `<span class="fm-diff d-circuit">CIRCUIT</span>`;   // [td] circuits carry no difficulty pips
    if (i === 0) return `<span class="fm-diff d-practice">PRACTICE</span>`;   // [lead] practice: the word, no bars
    return `<span class="fm-diff d-${String(d || '').toLowerCase()}">${esc(d || '')}<em>${[1, 2, 3, 4].map((k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</em></span>`;   // [lead] easy 1 bar ... extreme 4
  }
  targetsHtml(t, score) {
    if (!t) return '';
    return `<div class="fm-targets">${TIERS.map((k) => `<div class="${k}${score !== undefined && score !== null && score >= t[k] ? ' got' : ''}"><i></i><span>${k.toUpperCase()}</span><b>${num(t[k])}</b></div>`).join('')}</div>`;
  }
  mapsPage() {
    this.view = 'maps';
    const g = this.g, maps = this.maps(), car = this.car();
    const { p, head, body, foot } = this.pageShell('SELECT MAP', { foot: true });
    p.classList.add('fm-maps');
    moneyChip(this, head);   // [career]
    const row = h('div', 'mp-row stacked', body);
    const byId = new Map(maps.map((m) => [m.id, m])), cols = [];
    for (const G of MAP_GROUPS) { const list = G.maps.map((x) => (typeof x === 'string' ? byId.get(x) : byId.get(x.id) || { ...x, wip: true })).filter(Boolean); if (list.length) cols.push({ k: G.k, list }); }
    for (const m of maps) if (!HIDDEN_MAPS.has(m.id) && !cols.some((c) => c.list.includes(m))) cols.push({ k: String(m.difficulty || 'MORE').toUpperCase(), list: [m] });   // anything new not placed yet
    const colEl = {}; for (const c of cols) { const el = h('div', 'mp-col' + (c.list.length > 2 ? ' tri' : ''), row);   /* [outback] three maps: compact cards */ colEl[c.k] = el; for (const m of c.list) m._col = el; }
    let sel = maps.find((m) => m.id === g.save.map) || maps[0];
    const startBtn = null;   // [lead] each card has its own PLAY button
    const garageBtn = this.b(foot, `<b>GARAGE</b><small>${car ? esc(car.name) : ''}</small>`, () => this.push(() => this.garagePage()), 'big two');
    const explain = { set innerHTML(v) { /* [lead] no description strip */ } };
    const showExplain = (m) => {
      const d = String(m.difficulty || '').toUpperCase();
      explain.innerHTML = `${this.diffBadge(m.difficulty)}<span>${DIFF_TEXT[d] || ''}</span>`;
    };
    cols.flatMap((c) => c.list).forEach((m) => {
      if (m.wip) { const w = h('button', 'mp-card wip', m._col, `<div class="mp-thumb art-${esc(m.id)}"><span class="mp-wip">IN PROGRESS</span></div><div class="mp-in"><div class="mp-name">${esc(m.name)}</div><div class="mp-sub">${esc(m.sub || '')}</div></div>`); artBg(w.querySelector('.mp-thumb'), `load_${m.id}.jpg`); w.dataset.nav = ''; w._onFocus = () => { row.querySelectorAll('.mp-card').forEach((x) => x.classList.toggle('sel', x === w)); explain.innerHTML = '<span>This map is being built. It will unlock in an update.</span>'; }; w.onclick = (e) => { e.stopPropagation(); this.setFocus(w, true, true); }; return; }
      const [len, lu] = this.dist(m.lengthKm * (m.loop && m.laps ? m.laps : 1));   // [lead] the whole run's distance (laps included)
      const c = h('button', 'mp-card', m._col || row, `
        <div class="mp-thumb art-${esc(m.id)}">${this.mapCardArt(m)}${this.diffBadge(m.difficulty)}${m.loop ? `<span class="mp-loop">${m.laps ? m.laps + ' LAPS' : 'CIRCUIT'}</span>` : ''}</div>
        <div class="mp-in">
          <div class="mp-name">${esc(m.name)}</div>
          <div class="mp-sub">${esc(m.sub || '')}</div>
          <div class="mp-meta"><span><b>${len}</b>${lu}</span>${m.corners ? `<span><b>${num(m.corners * (m.loop && m.laps ? m.laps : 1))}</b>CORNERS</span>` : `<span><b>OPEN</b>PAD</span>`}</div>
          ${m.practice ? '' : isLapMap(m) ? `<div class="mp-best"><span class="k">BEST LAP</span>${this.lapBest(m.id) ? `<b>${fmtTime(this.lapBest(m.id).time)}</b>` : `<span>NO LAP YET</span>`}</div>` : `<div class="mp-best"><span class="k">BEST</span>${m.best ? `<b>${num(m.best.score)}</b>` : `<span>NO SCORE YET</span>`}</div>
          ${this.targetsHtml(m.targets, m.best ? m.best.score : null)}`}
          <div class="mp-play">PLAY${ICON.right}</div>
        </div>`);
      { const th = c.querySelector('.mp-thumb'); artBg(th, `load_${m.id}.jpg`).then((ok) => { if (!ok && m.like) artBg(th, `load_${m.like}.jpg`); }); }   // [lead] new maps borrow art until theirs exists
      c.dataset.nav = '';
      if (m === sel) c.dataset.autofocus = '';
      c._onFocus = () => { sel = m; row.querySelectorAll('.mp-card').forEach((x) => x.classList.toggle('sel', x === c)); showExplain(m); g.prefetch && g.prefetch.hintMap(m.id); };   // [preload] its files download in the background
      c.addEventListener('pointerenter', () => { g.prefetch && g.prefetch.hintMap(m.id); });   // [preload]
      c.onclick = (e) => {
        e.stopPropagation();
        this.setFocus(c, true, true); this.sfx('uiSelect'); this.launch(m.id);   // [lead] one click (card or its PLAY button) drives
      };
    });
    if (sel) showExplain(sel);
    // ↑ from START returns to the selected card, not whichever card happens to sit above the button
    this.pageKey = (dx, dy) => {
      if (dy < 0 && this.focusEl === garageBtn) { const c = row.querySelector('.mp-card.sel') || row.firstElementChild; if (c) this.setFocus(c, true, true); return true; }
      return false;
    };
  }

  /** [device] the touch / computer decision changed: rebuild what is on screen for the other kind of device */
  deviceRefresh() {
    if (!this.isOpen() || this.view === 'title' || this.root.querySelector('.fm-modal')) return;
    if (this.view === 'results') { this.showResults(this.g.results); return; }
    if (this.view === 'pause') { this.showPause(); return; }
    if (this.stack.length) this.render();
  }
  /** [lb] the maps a player can pick (map select shows every map but the hidden ones) */
  selectableMaps() { return this.maps().filter((m) => !HIDDEN_MAPS.has(m.id)); }
  /** [lap] the fastest lap on a circuit ({ time, car }) or null */
  lapBest(id) { const b = this.g.save && this.g.save.lapBests; return (b && b[id]) || null; }
  launch(id) { this.preflight(() => this.start(id)); }
  start(id) {
    let pr;
    try { pr = this.g.start(id); } catch (e) { pr = Promise.reject(e); }
    if (pr && pr.catch) pr.catch((e) => { console.error(e); this.loading(false); if (this.g.state === 'loading') this.g.state = 'menu'; this.showMain(); this.toastModal('That map could not be loaded.'); });
  }
  fullscreen() {
    try { const fs = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); fs && fs.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) { /* fire and forget */ }
  }
  // touch devices: TILT STEERING vs TOUCH STEERING (asked once, remembered in settings.touchSteer)
  preflight(then) {
    const g = this.g, inp = g.input || {}, S = this.S;
    if (!g.isTouch) { then(); return; }
    this.fullscreen();
    if (inp.mode === 'gyro' && S.touchSteer !== 'touch') { then(); return; }
    const tilt = async () => {
      let ok = false;
      try { ok = await inp.enableGyro(); } catch (e) { ok = false; }
      if (ok) { try { inp.calibrate && inp.calibrate(); } catch (e) { /* optional */ } S.touchSteer = 'tilt'; this.persist(); then(); return; }
      inp.mode = 'touch'; S.touchSteer = 'touch'; this.persist();
      const m = this.toastModal('Motion sensors are not available here — using touch steering.' + (window.isSecureContext ? '' : ' (Tilt needs an HTTPS link.)'));
      const done = () => { this.closeModal(m); then(); };
      m.querySelector('button').onclick = done; m._cancel = done;
    };
    if (S.touchSteer === 'touch') { inp.mode = 'touch'; then(); return; }
    if (S.touchSteer === 'tilt') { tilt(); return; }
    const m = this.modal(`<h3>HOW DO YOU WANT TO STEER?</h3>
      <div class="fm-choice">
        <button class="fm-b primary tall"><span>${ICON.phone}<b>TILT STEERING</b><small>Hold the phone like a steering wheel and tilt it</small></span></button>
        <button class="fm-b tall"><span>${ICON.left}${ICON.right}<b>TOUCH STEERING</b><small>Drag a slider at the bottom of the screen</small></span></button>
      </div>
      <p class="dim">Pedals and the handbrake are on screen either way. You can change this in Settings.</p>`);
    const [b1, b2] = m.querySelectorAll('button');
    b1.onclick = () => { m.remove(); this.focusEl = null; tilt(); };
    b2.onclick = () => { m.remove(); this.focusEl = null; inp.mode = 'touch'; S.touchSteer = 'touch'; this.persist(); then(); };
  }

  // ---------------------------------------------------------------- pause
  showPause() { this.hideAll(); this.push(() => this.pauseView()); }
  pauseView() {
    this.view = 'pause';
    const g = this.g, m = this.map(), car = this.car();
    const s = h('div', 'fm-screen fm-pause', this.layer);
    const L = h('div', 'fm-left', s);
    h('div', 'fm-ttl', L, 'PAUSED');
    h('div', 'fm-ttl-sub', L, esc(m ? m.name : 'DRIFT WORLD'));
    const list = h('div', 'fm-list', L);
    this.btn(list, 'RESUME', '', () => g.resume(), 'go').dataset.autofocus = '';
    this.btn(list, 'RESTART', '', () => g.restart());
    if (g.run && g.run.loop && g.run.laps.length && !g.run.finished && !(g.maps().find((m) => m.id === g.mapId) || {}).laps) this.btn(list, 'END SESSION', isLapMap(g.maps().find((m) => m.id === g.mapId)) ? 'KEEP YOUR BEST LAP TIME' : 'SCORE YOUR BEST LAP', () => { g.resume(); g.finish(); });   // [lb] loop maps have no finish line
    const coach = g.hud && g.hud.coach;
    if (coach && coach.active) this.btn(list, 'SKIP THE LESSON', '', () => { coach.skip(); g.resume(); });
    if (!g.isTouch) this.btn(list, 'CONNECT PHONE', g.remote && g.remote.connected ? '● CONNECTED' : 'SHOW QR CODE', () => this.push(() => this.connectPage()));
    this.btn(list, 'MULTIPLAYER', g.mp && g.mp.code ? 'LOBBY ' + g.mp.code : 'PLAY WITH FRIENDS', () => this.mpPanel());
    this.btn(list, 'SETTINGS', '', () => this.push(() => this.settingsPage()));
    this.btn(list, 'GARAGE', 'ENDS THIS RUN', () => this.leaveTo('garage', { map: m && m.id }));
    this.btn(list, 'QUIT TO MENU', '', () => g.toMenu());
    const R = h('div', 'fm-right', s);
    if (g.mp && g.mp.code && g.mp.peers.size) { const c = h('div', 'fm-card mp-chatcard', R, '<div class="fm-card-h"><b>LOBBY CHAT</b><span>' + esc(g.mp.code) + '</span></div>'); g.mp.chatBox(c); }   // [chat]
    if (m) {
      h('div', 'fm-card', R, `<div class="fm-card-h">${this.diffBadge(m.difficulty)}<b>${esc(m.name)}</b></div>
        <div class="fm-kv"><span>CAR</span><b>${esc(car ? car.name : '–')}</b></div>
        ${m.practice ? '<div class="fm-kv"><span>MODE</span><b>FREE PRACTICE</b></div>' : isLapMap(m) ? `<div class="fm-kv"><span>BEST LAP</span><b>${this.lapBest(m.id) ? fmtTime(this.lapBest(m.id).time) : '–'}</b></div>` : `<div class="fm-kv"><span>YOUR BEST</span><b>${m.best ? num(m.best.score) : '–'}</b></div>
        ${this.targetsHtml(m.targets, m.best ? m.best.score : null)}`}`);
    }
  }
  inputMode() {
    const g = this.g, m = g.input && g.input.mode;
    if (m === 'remote' || (g.remote && g.remote.connected && m !== 'gamepad' && m !== 'keys' && !g.isTouch)) return 'remote';
    if (m === 'gyro') return 'gyro';
    if (m === 'touch' || (g.isTouch && m !== 'gamepad')) return 'touch';
    if (m === 'gamepad') return 'gamepad';
    return 'keys';
  }
  controlSets() {
    const sets = {
      keys: ['KEYBOARD', [['W|↑', 'Throttle'], ['S|↓', 'Brake / reverse'], ['A|D|←|→', 'Steer'], ['SPACE', 'Handbrake'], ['SHIFT', 'Clutch kick'], ['E|Q', 'Shift up / down <small>manual</small>'], ['C', 'Camera'], ['H', 'Horn'], ['R', 'Reset to road'], ['ESC|P', 'Pause']]],
      gamepad: ['GAMEPAD', [['RT', 'Throttle'], ['LT', 'Brake / reverse'], ['L-STICK', 'Steer'], ['A|RB', 'Handbrake'], ['LB', 'Clutch kick'], ['B|X', 'Shift up / down <small>manual</small>'], ['Y', 'Camera'], ['L3', 'Horn'], ['BACK', 'Reset to road'], ['START', 'Pause']]],
      touch: ['TOUCH', [['RIGHT PEDAL', 'Throttle — slide up for more'], ['LEFT PEDAL', 'Brake / reverse'], ['LEVER', 'Hold for handbrake'], ['SLIDER', 'Drag to steer, release to center'], ['▲|▼', 'Shift <small>manual</small>'], ['TOP LEFT', 'Pause · camera · reset']]],
      gyro: ['TILT', [['TILT', 'Turn the phone like a steering wheel'], ['RIGHT PEDAL', 'Throttle — slide up for more'], ['LEFT PEDAL', 'Brake / reverse'], ['LEVER', 'Hold for handbrake'], ['▲|▼', 'Shift <small>manual</small>'], ['TOP LEFT', 'Pause · camera · reset']]],
      remote: ['PHONE CONTROLLER', [['TILT', 'Turn the phone like a steering wheel'], ['RIGHT PEDAL', 'Throttle — slide up for more'], ['LEFT PEDAL', 'Brake / reverse'], ['LEVER', 'Hold for handbrake'], ['▲|▼', 'Shift <small>manual</small>'], ['TOP ROW', 'Camera · pause · reset · center']]],
    };
    try {   // optional: the game may publish its real bindings — game.controls() → { keys: [[key, label]…], gamepad: […] }
      const o = this.g.controls && this.g.controls();
      if (o) for (const k of Object.keys(o)) if (sets[k] && Array.isArray(o[k]) && o[k].length) sets[k] = [sets[k][0], o[k]];
    } catch (e) { /* defaults */ }
    return sets;
  }
  controlsSheet(parent, mode) {
    const [title, rows] = this.controlSets()[mode] || this.controlSets().keys;
    const K = (s) => String(s).split('|').map((k) => `<b>${esc(k)}</b>`).join('');
    parent.innerHTML = `<div class="fm-card-h"><b>CONTROLS</b><span>${title}</span></div><div class="fm-ctl">${rows.map(([k, l]) => `<div><span class="keys">${K(k)}</span><span class="what">${l}</span></div>`).join('')}</div>`;
  }
  controlsPage() {
    this.view = 'controls';
    const { body } = this.pageShell('CONTROLS');
    const wrap = h('div', 'fm-controls', body);
    const tabs = h('div', 'fm-seg wide', wrap), cols = h('div', 'fm-ctlcols', wrap), sheet = h('div', 'fm-card ctl', cols);
    h('div', 'fm-card tech', cols, `<div class="fm-card-h"><b>HOW A DRIFT STARTS</b><span>ALL THREE WORK HERE</span></div><p class="dim">Real drift cars use a hydraulic handbrake lever to start or extend a slide, the foot brake to shift weight, and the clutch kick to break traction.</p>` + TECHNIQUES.map(([k, t]) => `<div class="fm-tech"><b>${k}</b><span>${t}</span></div>`).join(''));
    const sets = this.controlSets();
    let mode = this.inputMode();
    const order = this.g.isTouch ? ['touch', 'gyro', 'gamepad', 'keys', 'remote'] : ['keys', 'gamepad', 'remote', 'touch', 'gyro'];
    const show = (m) => { mode = m; tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === m)); this.controlsSheet(sheet, m); };
    for (const m of order) { const b = h('button', '', tabs, sets[m][0]); b.dataset.nav = ''; b.dataset.m = m; if (m === mode) b.dataset.autofocus = ''; b.onclick = (e) => { e.stopPropagation(); this.sfx('ui'); show(m); }; }
    show(mode);
  }

  // ---------------------------------------------------------------- results
  showResults(results) {
    this.hideAll();
    this.view = 'results';
    const g = this.g, r = results || g.results || {};
    const maps = this.maps(), cars = this.cars(), mi = maps.findIndex((m) => m.id === r.map), next = mi >= 0 && maps[mi + 1] && !HIDDEN_MAPS.has(maps[mi + 1].id) ? maps[mi + 1] : null;
    const st = clamp(Math.round(r.stars || 0), 0, 3), medal = st > 0 ? TIERS[st - 1] : null;
    const t = null;   // [lead] medals removed (scores and bests only)
    const [top, tu] = this.speed(r.topSpeedKmh);
    const nextT = t && st < 3 ? [TIERS[st], t[TIERS[st]]] : null;
    const lapMode = !!r.lapMode;   // [lap] a circuit session: ranked by the best lap time, no drift score
    const s = h('div', 'fm-screen fm-results', this.layer);
    const P = h('div', 'rs-panel', s);
    h('div', 'rs-head', P, `<span>${r.practice ? 'SESSION OVER' : 'RUN COMPLETE'}</span><b>${esc(r.mapName || (maps[mi] && maps[mi].name) || '')}</b>${r.practice ? '' : r.isBest ? '<em>NEW BEST</em>' : ''}`);   // [ui] no per-car bests: your score, your best, the board
    const mpRows = g.mp && g.mp.raceRows ? g.mp.raceRows(r.map) : null;   // [mpfix] in a lobby with others on this map: the race results
    if (mpRows) { postRun(this, r); this.mpResults(P, r, mpRows, maps[mi]); return; }
    const main = h('div', 'rs-main', P);
    // [lead] no medal targets any more: the results lead with the score and your best (no medal disc, no stars)
    const A = t ? h('div', 'rs-award', main, `
      <div class="rs-medal ${medal || 'none'}"><div class="disc"><i></i>${ICON.star}</div></div>
      <div class="rs-mname ${medal || 'none'}">${medal ? medal.toUpperCase() : 'NO MEDAL'}</div>
      ${stars(st, 'big')}`) : null;
    if (medal && A) {
      const box = A.querySelector('.rs-medal');
      artImg(box, `medal_${medal}.png`, 'rs-medal-img').then((url) => {
        if (url || medal === 'gold' || !box.isConnected) return;
        artImg(box, 'medal_gold.png', 'rs-medal-img tint-' + medal);   // file missing: derive it from the gold one
      });
    }
    const C = lapMode ? h('div', 'rs-score lap', main, `
      <div class="k">BEST LAP</div><div class="v">${fmtTime(r.bestLap)}</div>
      <div class="rs-sub">${r.isBest && r.prevBestLap ? `<span>PREVIOUS BEST</span><b>${fmtTime(r.prevBestLap)}</b>` : r.isBest ? '<span>YOUR FIRST TIMED LAP HERE</span>' : `<span>YOUR BEST</span><b>${fmtTime(r.prevBestLap)}</b>`}</div>`)
      : h('div', 'rs-score' + (r.practice ? ' off' : ''), main, r.practice ? '<div class="v"></div>' : `
      <div class="k">SCORE</div><div class="v">${num(r.score)}</div>
      <div class="rs-sub">${r.isBest ? `<span>PREVIOUS BEST</span><b>${r.best !== null && r.best !== undefined && r.best !== r.score ? num(r.best) : '–'}</b>` : `<span>YOUR BEST</span><b>${r.best !== null && r.best !== undefined ? num(r.best) : '–'}</b>`}</div>
      ${nextT ? `<div class="rs-next ${nextT[0]}"><i></i>${nextT[0].toUpperCase()} AT <b>${num(nextT[1])}</b><span>${num(Math.max(0, nextT[1] - (r.score || 0)))} TO GO</span></div>` : t ? `<div class="rs-next gold"><i></i>ALL TARGETS CLEARED</div>` : ''}
      ${this.targetsHtml(t, r.score)}`);
    if (lapMode) h('div', 'rs-break', main, [['LAST LAP', fmtTime(r.lastLap), ''], ['LAPS', num((r.laps || []).length), ''], ['TOP SPEED', num(top), tu], ['BEST ANGLE', Math.round(r.bestAngle || 0) + '°', ''], ['CRASHES', num(r.hits), r.hits ? '' : 'CLEAN'], ['TIME', fmtTime(r.time), '']]
      .map(([k, v, u]) => `<div><span>${k}</span><b>${v}${u ? `<u>${u}</u>` : ''}</b></div>`).join(''));
    else h('div', 'rs-break', main, [
      ...(r.practice ? [] : [['LONGEST DRIFT', num(r.longestChain), '']]), ['BEST ANGLE', Math.round(r.bestAngle || 0) + '°', ''], ['TOP SPEED', num(top), tu],
      ['DRIFTS', num(r.drifts), r.links ? num(r.links) + (r.links === 1 ? ' TRANSITION' : ' TRANSITIONS') : ''], ['WALL TAPS', num(r.wallTaps), ''], ['CRASHES', num(r.hits), r.hits ? '' : 'CLEAN'], ['TIME', fmtTime(r.time), ''],
    ].map(([k, v, u]) => `<div><span>${k}</span><b>${v}${u ? `<u>${u}</u>` : ''}</b></div>`).join(''));
    if (lapMode && Array.isArray(r.laps) && r.laps.length) {
      const bi = r.laps.reduce((a, b, i) => (b.time > 0 && b.time < r.laps[a].time ? i : a), 0);
      h('div', 'rs-cars laps', P, `<span class="k">LAPS</span>` + r.laps.map((lp, i) => `<div class="${i === bi && r.laps.length > 1 ? 'me' : ''}"><span>LAP ${i + 1}</span><b>${fmtTime(lp.time)}</b></div>`).join(''));
    } else if (Array.isArray(r.laps) && r.laps.length) {
      const bestLap = r.laps.reduce((a, b, i) => ((b.score || 0) > (r.laps[a].score || 0) ? i : a), 0);
      h('div', 'rs-cars laps', P, `<span class="k">LAPS</span>` + r.laps.map((lp, i) => `<div class="${i === bestLap && r.laps.length > 1 ? 'me' : ''}"><span>LAP ${i + 1}</span><b>${num(lp.score)}</b>${lp.time ? `<span>${fmtTime(lp.time)}</span>` : ''}</div>`).join(''));
    }
    const acts = h('div', 'rs-actions', P);
    const retry = this.b(acts, 'RETRY', () => g.restart(), 'big');
    const nx = next ? this.b(acts, 'NEXT MAP' + ICON.right, () => this.launch(next.id), 'big') : null;
    this.b(acts, 'GARAGE', () => this.leaveTo('garage'), 'big');
    this.b(acts, 'MENU', () => this.leaveTo(null), 'big');
    const pick = nx && st > 0 ? nx : retry;
    pick.classList.add('primary'); pick.dataset.autofocus = '';
    this.stack = [{ fn: () => {}, focus: -1 }];
    this.focusAuto();
    resultsBoard(this, main, r, main.firstChild);   // [lbp] the LEADERBOARD column left of the score (top 10, medals), async
    resultsPay(this, C, r, null);   // [career] what the run paid, under the score
    // score count-up (the final value is already in the DOM; if frames are not running it simply stays)
    const vEl = C.querySelector('.v'), total = r.practice ? 0 : Math.round(r.score || 0);
    if (total > 0 && !document.documentElement.classList.contains('ui-static') && typeof requestAnimationFrame === 'function') {
      let t0 = 0;
      const dur = 1100;
      const step = (now) => {
        if (!vEl.isConnected) return;
        if (!t0) t0 = now;
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        vEl.textContent = num(total * e);
        if (k < 1) requestAnimationFrame(step); else { vEl.textContent = num(total); vEl.classList.add('done'); }
      };
      requestAnimationFrame(step);
    }
  }
  /** results → menu (optionally straight into the garage). The game's toMenu() normally calls showMain() itself. */
  // [mpfix] multiplayer finish: the lobby's standings for this race (name, score, time; you highlighted), live
  // while others are still driving (RACING with their score so far). Only the host picks the next race (everyone follows);
  // the others wait for it here.
  mpResults(P, r, rows0, map) {
    const g = this.g, mp = g.mp;
    const lap = !!r.lapMode;
    // the user's spec: NAME, SCORE, TIME, sorted by score (highest first; lap maps: fastest lap first); you highlighted
    const sorted = (rows) => rows.slice().sort((a, b) => (lap ? (a.score || 1e9) - (b.score || 1e9) : b.score - a.score));
    { const hs = P.querySelector('.rs-head span'); if (hs) hs.textContent = 'RACE RESULTS'; }
    const T = h('div', 'rs-mp', P);
    const draw = (rows) => {
      T.innerHTML = `<div class="rs-mp-h"><span>NAME</span><span>${lap ? 'BEST LAP' : 'SCORE'}</span><span>TIME</span></div>` + sorted(rows).map((x) => {
        const sc = lap ? (x.fin && x.score ? fmtTime(x.score) : '–') : num(x.score);
        return `<div class="rs-mp-r${x.me ? ' me' : ''}${x.fin ? '' : ' racing'}"><span class="nm"><i style="background:${esc(x.color || '#9aa3ad')}"></i>${esc(x.name)}${x.me ? '<em>YOU</em>' : ''}</span><b class="sc">${sc}</b><span class="tm">${x.fin ? fmtTime(x.time) : x.racing ? 'RACING' : 'NOT FINISHED'}</span></div>`;
      }).join('');
    };
    draw(rows0);
    const tick = setInterval(() => { if (!T.isConnected) { clearInterval(tick); return; } const rows = mp.raceRows(r.map); if (rows) draw(rows); }, 500);
    const acts = h('div', 'rs-actions', P);
    const lead = mp.host || !mp.hostPresent();
    const maps = this.maps(), mi = maps.findIndex((m) => m.id === r.map), next = mi >= 0 && maps[mi + 1] && !HIDDEN_MAPS.has(maps[mi + 1].id) ? maps[mi + 1] : null;
    let pick = null;
    if (lead) {
      pick = this.b(acts, 'RACE AGAIN', () => g.restart(), 'big');
      if (next) pick = this.b(acts, 'NEXT RACE' + ICON.right, () => this.launch(next.id), 'big');
    } else h('div', 'rs-mp-wait', acts, '<i></i>THE HOST PICKS THE NEXT RACE');
    const ga = this.b(acts, 'GARAGE', () => this.leaveTo('garage'), 'big');
    this.b(acts, 'MENU', () => this.leaveTo(null), 'big');
    pick = pick || ga; pick.classList.add('primary'); pick.dataset.autofocus = '';
    this.stack = [{ fn: () => {}, focus: -1 }];
    this.focusAuto();
  }
  leaveTo(view, extra) {
    this._after = view ? { view, t: performance.now(), ...(extra || {}) } : null;
    const before = this.view;
    try { this.g.toMenu(); } catch (e) { console.warn(e); }
    if (this.view === before) this.showMain();
  }

  // ---------------------------------------------------------------- settings
  // Everything is written to game.settings and applied with game.applySettings(). Keys the game did not have before this
  // round (the lead wires them): gfxScale, gfxAA, gfxShadows, gfxReflections, gfxMotionBlur ('auto' = follow the quality
  // preset), gyroDead (tilt dead zone, 0..0.15 of full lock), touchLayout ('right' | 'left': read by TouchDrive itself),
  // touchSteer ('tilt' | 'touch': set by the preflight).
  settingsPage() {
    this.view = 'settings';
    const g = this.g, S = this.S;
    const { body } = this.pageShell('SETTINGS');
    const box = h('div', 'st-box', body);
    const apply = () => { try { g.applySettings && g.applySettings(); } catch (e) { console.warn(e); } this.persist(); };
    const sec = (t) => h('div', 'st-sec', box, t);
    const row = (label, hint, ctl, val) => {
      const r = h('div', 'st-row', box, `<label>${label}</label>`);   // [ui] no hint lines: the setting names and LOW/MED/HIGH speak for themselves
      if (val) r.appendChild(val);
      r.appendChild(ctl); return r;
    };
    const pct = (v) => Math.round(v * 100) + '%';
    const slider = (label, hint, key, min, max, step, fmt = pct, def = 1, live) => {
      const i = document.createElement('input'); i.type = 'range'; i.className = 'st-sl'; i.min = min; i.max = max; i.step = step;
      if (typeof S[key] !== 'number') S[key] = def;
      i.value = S[key]; i.setAttribute('value', S[key]); i.dataset.nav = '';
      const val = h('div', 'st-val');
      const paint = () => { val.textContent = fmt(parseFloat(i.value)); i.style.setProperty('--p', ((parseFloat(i.value) - min) / (max - min) * 100).toFixed(1) + '%'); };
      i.oninput = () => { S[key] = parseFloat(i.value); paint(); if (live) live(); };
      i.onchange = () => { S[key] = parseFloat(i.value); apply(); };
      paint();
      return row(label, hint, i, val);
    };
    // opts: [value, label, description?] — when descriptions are given, the hint line explains the chosen one in plain words
    const seg = (label, hint, key, opts, def, onSet) => {
      const d = h('div', 'fm-seg');
      if (S[key] === undefined || S[key] === null) S[key] = def;
      const r = row(label, hint, d);
      const describe = () => {};   // [ui] option descriptions are no longer shown
      for (const [v, l] of opts) {
        const b = h('button', S[key] === v ? 'on' : '', d, l); b.dataset.nav = '';
        b.onclick = (e) => { e.stopPropagation(); S[key] = v; d.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); describe(); onSet && onSet(v, d); apply(); this.sfx('ui'); };
      }
      describe();
      return r;
    };
    const vol = () => { try { g.audio && g.audio.setVolumes && !g.muted && g.audio.setVolumes({ master: S.master, engine: S.engine, tires: S.tires, sfx: S.sfx, music: S.music }); } catch (e) { /* audio not ready */ } };
    // steering assist is stored as a number (0..1); snap whatever is saved to the nearest named level
    const ASSIST = [[0, 'OFF', 'Raw. The car never steers for you: every catch is yours.'], [0.35, 'LOW', 'A light nudge toward the slide. You still do most of the countersteering.'],
      [0.65, 'MEDIUM', 'Helps you catch the slide and stops most spins. Recommended for keyboard and for learning.'], [1, 'HIGH', 'The car countersteers for you. Point it with the throttle and handbrake.']];
    if (typeof S.steerAssist !== 'number') S.steerAssist = 0.65;
    S.steerAssist = ASSIST.reduce((a, b) => (Math.abs(b[0] - S.steerAssist) < Math.abs(a[0] - S.steerAssist) ? b : a))[0];

    // controls and the drift lesson live here and nowhere else
    const links = h('div', 'st-links', box);
    const bCtl = this.b(links, 'CONTROLS', () => this.push(() => this.controlsPage()), 'big');
    const bLes = this.b(links, 'HOW TO DRIFT', () => this.startLesson(), 'big');
    settingsMode(this, box, seg, sec);   // [career] CAREER / CREATIVE and the cheat code
    sec('PLAYER');   // [names] the leaderboard name, changeable here; one that another player already uses is refused
    {
      const d = h('div', 'st-name'), inp = h('input', 'lb-in', d), ok = this.b(d, 'SAVE', async () => {
        const c = cleanName(inp.value); if (!c.ok) { msg.textContent = c.reason; return; }
        if (await LB.nameTaken(c.name)) { msg.textContent = 'TAKEN: PICK ANOTHER'; return; }
        LB.rememberName(c.name); inp.value = c.name; msg.textContent = 'SAVED'; this.sfx('ui');
      }), msg = h('span', 'st-name-msg', d);
      Object.assign(inp, { type: 'text', maxLength: NAME_MAX, value: LB.lastName(), placeholder: 'YOUR NAME', autocomplete: 'off', spellcheck: false });
      inp.dataset.nav = ''; inp.addEventListener('input', () => { inp.value = inp.value.replace(/[^A-Za-z0-9 _-]/g, ''); msg.textContent = ''; });
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') ok.click(); });
      row('Leaderboard name', 'Shown next to your scores. Each name belongs to one player.', d);
    }
    sec('DRIVING');
    seg('Transmission', '', 'transmission', [['auto', 'AUTOMATIC', 'Shifts for you and holds a gear while you are sliding. Start here.'], ['manual', 'MANUAL', 'You shift. Hold a low gear to keep the rear tires spinning through a corner.']], 'auto');
    seg('Steering assist', '', 'steerAssist', ASSIST, 0.65);
    seg('Camera', '', 'camera', [['chase', 'CHASE', 'Behind the car. Best for judging your angle.'], ['far', 'FAR', 'Higher and further back: see more of the corner.'], ['hood', 'HOOD', 'On the hood. Fast and immersive, harder to judge the tail.']], 'chase');
    slider('Camera shake', 'Bumps, impacts and speed rumble', 'shake', 0, 1, 0.05, pct, 0.6);
    seg('Units', '', 'units', [['kmh', 'KM/H'], ['mph', 'MPH']], 'kmh');

    sec('CONTROLS');
    // [device] which UI this machine gets; Auto decides from the pointer / screen and switches on a real key or mouse
    seg('Device', '', 'device', [['auto', 'AUTO', 'Picks for you: a touchscreen with a keyboard, trackpad or mouse counts as a computer.'], ['computer', 'COMPUTER', 'Keyboard, mouse, gamepad, and your phone as the controller (QR code).'], ['touch', 'PHONE / TABLET', 'On-screen pedals and tilt or touch steering.']], 'auto',
      (v) => { setDevicePref(v); const b = this.layer.querySelector(`.st-row button[data-dev="${v}"]`); if (b) this.setFocus(b, true); }).querySelectorAll('button').forEach((b, i) => { b.dataset.dev = ['auto', 'computer', 'touch'][i]; });
    if (g.isTouch) {
      const d = h('div', 'fm-seg');
      const cur = g.input && g.input.mode === 'gyro' ? 'tilt' : S.touchSteer === 'tilt' ? 'tilt' : 'touch';
      const b1 = h('button', cur === 'tilt' ? 'on' : '', d, 'TILT'), b2 = h('button', cur === 'touch' ? 'on' : '', d, 'TOUCH');
      b1.dataset.nav = ''; b2.dataset.nav = '';
      b1.onclick = async (e) => {
        e.stopPropagation();
        let ok = false; try { ok = await g.input.enableGyro(); } catch (err) { ok = false; }
        if (ok) { S.touchSteer = 'tilt'; b1.classList.add('on'); b2.classList.remove('on'); apply(); this.sfx('ui'); }
        else this.toastModal('Motion sensors are not available on this connection or device.');
      };
      b2.onclick = (e) => { e.stopPropagation(); S.touchSteer = 'touch'; if (g.input) { g.input.disableGyro && g.input.disableGyro(); g.input.mode = 'touch'; } b2.classList.add('on'); b1.classList.remove('on'); apply(); this.sfx('ui'); };
      row('Steering on this device', 'Tilt the device like a wheel, or drag a slider', d);
      seg('Pedal layout', '', 'touchLayout', [['right', 'GAS RIGHT', 'Throttle under your right thumb, brake and handbrake under your left.'], ['left', 'GAS LEFT', 'Mirrored: throttle under your left thumb, brake and handbrake under your right.']], 'right');
    }
    if (!g.isTouch) {   // [ui] steering from the mouse or trackpad when no phone is connected (input.js / mousesteer.js)
      seg('Steering', '', 'steerInput', [['keys', 'KEYBOARD', 'Arrow keys or A / D. A gamepad stick always works too.'], ['mouse', 'MOUSE / TRACKPAD', 'Move the pointer left or right like turning a wheel: the middle of the screen is straight ahead. A phone controller takes over while connected.']], 'keys');
      seg('Mouse pedals', '', 'mousePedals', [['keys', 'KEYBOARD', 'Gas and brake stay on W / S or the arrow keys.'], ['buttons', 'MOUSE BUTTONS', 'Left button is gas, right button is brake (with mouse steering on).']], 'keys');
      slider('Mouse steering sensitivity', 'Higher = less pointer travel for full lock', 'mouseSens', 0.5, 2, 0.05, (v) => v.toFixed(2) + '×', 1.25);
    }
    slider('Tilt sensitivity', 'Higher = less turning of the device for full lock', 'gyroSens', 0.5, 2, 0.05, (v) => v.toFixed(2) + '×', 1);
    slider('Tilt dead zone', 'How far you can wobble around center before the car steers', 'gyroDead', 0, 0.15, 0.01, (v) => Math.round(v * 100) + '%', 0.03);

    sec('GRAPHICS');
    seg('Quality preset', '', 'quality', [['auto', 'AUTO', 'Picks a preset for this device.'], ['low', 'LOW', 'Fastest. No shadows, reflections or haze.'], ['medium', 'MED', 'Shadows, soft haze and simple reflections.'],
      ['high', 'HIGH', 'Full lighting, 4× anti-aliasing, live car reflections. The intended look.'], ['ultra', 'ULTRA', 'Everything at its best. For fast desktop graphics cards.']], 'auto');
    seg('Resolution', '', 'gfxScale', [['auto', 'AUTO', 'Follows the quality preset.'], [0.5, '50%', 'Half resolution: much faster, visibly soft.'], [0.75, '75%', 'A little soft, a good trade on laptops and phones.'], [1, '100%', 'One rendered pixel per screen point.'], [1.5, '150%', 'Sharper on high-density screens.'], [2, '200%', 'Full sharpness on high-density screens. Heavy.']], 'auto');
    seg('Anti-aliasing', '', 'gfxAA', [['auto', 'AUTO', 'Follows the quality preset.'], ['off', 'OFF', 'Jagged edges, fastest.'], ['fxaa', 'FAST', 'Smooths edges after the frame is drawn. Nearly free.'], ['msaa', '4× MSAA', 'True edge smoothing on geometry. Cleanest fences, wires and car outlines.']], 'auto');
    seg('Shadows', '', 'gfxShadows', [['auto', 'AUTO', 'Follows the quality preset.'], ['off', 'OFF', 'No sun shadows.'], ['low', 'LOW', 'Soft, short-range shadows.'], ['medium', 'MED', 'Sharper shadows with some reach down the road.'], ['high', 'HIGH', 'Sharp shadows that reach far down the road.']], 'auto');
    seg('Reflections', '', 'gfxReflections', [['auto', 'AUTO', 'Follows the quality preset.'], ['off', 'OFF', 'Paint and wet road reflect the sky only.'], ['low', 'LOW', 'The car reflects its surroundings, refreshed slowly.'], ['medium', 'MED', 'Sharper car reflections and a wet-road mirror.'], ['high', 'HIGH', 'Live reflections on the paint and a mirror on wet asphalt.']], 'auto');
    seg('Motion blur', '', 'gfxMotionBlur', [['auto', 'AUTO', 'Follows the quality preset.'], ['off', 'OFF', 'Every frame is crisp.'], ['low', 'LOW', 'A touch of blur at speed.'], ['medium', 'MED', 'Noticeable blur at speed.'], ['high', 'HIGH', 'Strong streaking at speed, like a long camera exposure.']], 'auto');
    seg('Tire smoke', '', 'smoke', [['low', 'LOW', 'Fewer, simpler puffs.'], ['medium', 'MED', 'Fully lit smoke, a little less dense. A good trade on laptops.'], ['high', 'HIGH', 'Dense smoke that catches the sun and the car’s lights.']], 'high');

    sec('AUDIO');
    slider('Master volume', '', 'master', 0, 1, 0.01, pct, 0.8, vol);
    slider('Engine', '', 'engine', 0, 1, 0.01, pct, 0.8, vol);
    slider('Tires', '', 'tires', 0, 1, 0.01, pct, 0.8, vol);
    slider('Effects', '', 'sfx', 0, 1, 0.01, pct, 0.8, vol);
    slider('Music', 'Menu, garage and driving music. Off at zero', 'music', 0, 1, 0.01, (v) => (v > 0 ? pct(v) : 'OFF'), 0.7, vol);   // [music]

    // start on the first setting; BACK sits above the first row
    const rowCtl = (r) => r && (r.querySelector('.fm-seg button.on') || r.querySelector('[data-nav]'));
    const rows = [...box.querySelectorAll('.st-row')], first = rowCtl(rows[0]), backBtn = this.layer.querySelector('.fm-head .back');
    if (first) first.dataset.autofocus = '';
    this.pageKey = (dx, dy) => {
      const f = this.focusEl;
      const onLink = f === bCtl || f === bLes;
      if (dy > 0 && f === backBtn) { this.setFocus(bCtl, true, true); return true; }
      if (dy > 0 && onLink) { const c = rowCtl(rows[0]); if (c) this.setFocus(c, true, true); return true; }
      if (dy < 0 && onLink) { this.setFocus(backBtn, true, true); return true; }
      if (dy < 0 && f && f.closest('.st-row') === rows[0]) { this.setFocus(bCtl, true, true); body.scrollTop = 0; return true; }
      return false;
    };
  }

  /** Settings > HOW TO DRIFT: paused → resume and teach right there; from the menus → start THE LOT with the lesson armed */
  startLesson() {
    const g = this.g, coach = g.hud && g.hud.coach;
    if (!coach) return;
    if (g.state === 'paused') { g.resume(); coach.start(); return; }
    const maps = this.maps(), lot = maps.find((m) => m.id === 'lot') || maps[0];
    if (!lot) return;
    coach.armed = true; this.launch(lot.id);
  }

  // ---------------------------------------------------------------- phone pairing
  connectPage() {
    this.view = 'connect';
    const { body } = this.pageShell('CONNECT PHONE');
    const R = this.g.remote || {};
    const wrap = h('div', 'fm-connect', body);
    let token = 0;
    const render = async () => {
      const my = ++token;
      wrap.innerHTML = '';
      if (!R.available) {
        h('div', 'fm-card', wrap, `<div class="fm-card-h"><b>PHONE LINK UNAVAILABLE HERE</b></div><p>To use your phone as a controller, run the game with the local server (<b>npm run play</b> in the game folder, then open the address it prints), or open the published DRIFT WORLD link.</p>
          <p class="dim">You can also play directly on your phone — open the game link on the phone itself.</p>`);
        return;
      }
      if (!R.code) { h('div', 'fm-card', wrap, '<div class="fm-card-h"><b>OPENING A ROOM…</b></div><p class="dim">One moment.</p>'); try { R.connect && R.connect(); } catch (e) { /* retried on next event */ } return; }
      let url = null; try { url = R.padUrl && R.padUrl(); } catch (e) { url = null; }
      if (url) {
        const qr = h('div', 'fm-qr', wrap);
        const c = document.createElement('canvas'); qr.appendChild(c);
        try { await QRCode.toCanvas(c, url, { margin: 1, width: 400, color: { dark: '#0b0b0d', light: '#ffffff' } }); } catch (e) { qr.remove(); }
        if (my !== token) return;
        c.style.width = '100%'; c.style.height = '100%';
      }
      const info = h('div', 'fm-card', wrap);
      const https = !!(R.info && R.info.httpsPort);
      const pub = !!(R.info && R.info.publicUrl) || R.kind === 'net';                    // [lead] internet link: phone can be on cellular
      const steps = pub
        ? [`Your phone can be on <b>any network</b>: cellular or a different Wi-Fi both work.`,
          `Scan the code with the camera, or open <span class="url">${esc(url || '')}</span>`,
          `Tap <b>CONNECT</b> and hold the phone sideways like a steering wheel.`]
        : R.kind === 'ws'
        ? [`Put your phone on the <b>same Wi-Fi</b> as this computer.`,
          `Scan the code with the camera, or open <span class="url">${esc(url || '')}</span>`,
          https ? `Your phone will warn about a private certificate — choose <b>Show details → visit this website</b> (it is your own computer).` : `Tilt steering on iPhone needs the HTTPS server (<b>npm run play</b>). Without it you get drag steering.`,
          `Tap <b>CONNECT</b> and hold the phone sideways like a steering wheel.`]
        : [`On your phone, open ${url ? 'the QR code link, or ' : ''}this same DRIFT WORLD link.`,
          `Choose <b>USE AS CONTROLLER</b> in the main menu and enter the code below.`,
          `Tap <b>CONNECT</b> and hold the phone sideways like a steering wheel.`];
      info.innerHTML = `<div class="fm-card-h"><b class="${R.connected ? 'ok' : ''}">${R.connected ? '● PHONE CONNECTED' : 'PAIR YOUR PHONE'}</b></div>
        <ol class="fm-steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
        <div class="fm-code"><span>ROOM CODE</span><b>${esc(R.code)}</b></div>
        <p class="dim">Tilt = steer · right pedal = throttle · left pedal = brake · lever = handbrake</p>`;
    };
    this.refreshConnect = render;
    render();
    // [lead] the internet address appears a few seconds after the server starts: pick it up while this page is open
    const poll = async (n) => { if (this.view !== 'connect' || !R.refreshInfo) return; if (await R.refreshInfo()) render(); if (n > 0 && !(R.info && R.info.publicUrl)) setTimeout(() => poll(n - 1), 2500); };
    poll(8);
  }
  controllerModeModal() {
    const m = this.modal(`<h3>USE THIS PHONE AS A CONTROLLER</h3>
      <p>Open DRIFT WORLD on your computer, choose <b>CONNECT PHONE</b>, and enter the 4-letter code shown there.</p>
      <input class="fm-codein" maxlength="4" placeholder="CODE" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" />
      <div class="fm-actions"><button class="fm-b primary"><span>CONTINUE</span></button><button class="fm-b"><span>CANCEL</span></button></div>`);
    const inp = m.querySelector('input');
    const [a, b] = m.querySelectorAll('button');
    inp.oninput = () => inp.classList.remove('bad');
    a.onclick = () => {
      const code = inp.value.trim().toUpperCase();
      if (code.length !== 4) { inp.classList.add('bad'); return; }
      try { this.g.halt && this.g.halt(); } catch (e) { console.warn(e); }
      m.remove();
      this.hideAll();
      import('../pad.js').then(({ startPad }) => startPad(code));
    };
    b.onclick = () => this.closeModal(m);
  }

  // ---------------------------------------------------------------- credits
  creditsPage() {
    this.view = 'credits';
    const { body } = this.pageShell('CREDITS');
    const box = h('div', 'fm-credits', body);
    this.logo(box, 'mid');
    h('div', 'fm-tag small', box, `<span>ANGLE.</span><span>SMOKE.</span><span>POINTS.</span>`);
    const us = (s) => String(s).replace(/\blicence/g, 'license').replace(/\bLicence/g, 'License').replace(/\bcentre/g, 'center');   // manifests are written in mixed spelling
    let lines = [];
    try { lines = (this.g.credits && this.g.credits()) || []; } catch (e) { lines = []; }
    const rowsEl = h('div', 'cr-rows', box);
    const add = (k, v, parent = rowsEl) => h('div', 'cr-row' + (k ? '' : ' plain'), parent, k ? `<span class="k">${esc(us(k))}</span><span>${esc(us(v))}</span>` : `<span>${esc(us(v))}</span>`);
    h('div', 'cr-sec', rowsEl, 'CARS');
    if (!lines.length) add('', 'Car models from the Southline library.');
    for (const line of lines) {
      const s = String(line), m = /^([^:—–]{2,30})\s*[:—–]\s+(.+)$/.exec(s);
      if (m) add(m[1].trim().toUpperCase(), m[2]); else add('', s);
    }
    // scenery: generated from the props manifest (one row per distinct source), filled in when it arrives
    h('div', 'cr-sec', rowsEl, 'SCENERY');
    const scenery = h('div', 'cr-group', rowsEl);
    add('', 'Trees, rocks, barriers and set pieces from the Southline library.', scenery);
    fetch(ART_BASE.replace(/art\/$/, 'props/manifest.json')).then((r) => (r.ok ? r.json() : null)).then((m) => {
      const list = Array.isArray(m) ? m : m && Array.isArray(m.props) ? m.props : null;
      if (!list || !scenery.isConnected) return;
      const seen = new Map();
      for (const pr of list) {
        if (!pr || !pr.credit) continue;
        const mm = /^(.*?)\s+-\s+(.*)$/.exec(String(pr.credit)), name = (mm ? mm[1] : String(pr.credit)).replace(/\s*\([^)]*\)\s*$/, ''), src = mm ? mm[2] : '';
        if (!seen.has(name)) seen.set(name, src);
      }
      if (!seen.size) return;
      scenery.innerHTML = '';
      for (const [name, src] of seen) add(name.toUpperCase(), src || 'Southline library', scenery);
    }).catch(() => { /* keep the summary line */ });
    h('div', 'cr-sec', rowsEl, 'SURFACES · SKIES · ART');
    add('TEXTURES', 'Southline library road, ground and rock materials; Poly Haven (CC0) asphalt, gravel, sand and forest floor.');
    add('ARTWORK', 'Key art, loading screens, medals and controller art supplied by the player.');
    h('div', 'cr-sec', rowsEl, 'BUILT WITH');
    add('ENGINE', 'three.js');
    add('TYPEFACE', 'Rajdhani — Indian Type Foundry (SIL Open Font License)');
    h('div', 'cr-thanks', box, 'THANKS FOR DRIVING');
  }
  showCredits() { if (!this.stack.length) this.showMain(); this.push(() => this.creditsPage()); }
}
