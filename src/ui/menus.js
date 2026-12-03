// Menus for DRIFTLINE II canyon runs: title → main → run select → (preflight) → run; pause; results;
// hangar; settings; phone pairing; credits. Plain DOM. Keyboard / gamepad / touch all drive the same
// "[data-nav]" focus model (see onKey / move / activate).
import * as THREE from 'three';
import QRCode from 'qrcode';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SHIPS, MODULES, ABILITIES, buildShipMesh, computeStats } from '../game/ships.js';
import * as SaveMod from '../game/save.js';
import { fmtTime, fmtDelta } from './runhud.js';

const h = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => Math.round(n || 0).toLocaleString('en-US');
const cells = (n, unit = false, sign = '') => `<span class="cells"><i></i>${sign}${num(n)}${unit ? '<span class="u">CELLS</span>' : ''}</span>`;
const TIERS = ['gold', 'silver', 'bronze'];
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 4.9 1.3 7.1L12 17.9l-6.3 3.4 1.3-7.1-5.2-4.9 7.1-.9z" fill="currentColor"/></svg>';
const DASH = '<svg viewBox="0 0 24 24"><path d="M6 12h12" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/><path d="M12 14.5v3" stroke-linecap="round"/></svg>';
const HIDDEN_MODULES = new Set(['magnet']);   // shard pickup radius: shards are gone
const DIRS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };

const parRow = (par, medal) => {
  if (!par) return '';
  const got = medal ? TIERS.indexOf(medal) : 99;
  return `<div class="par">${TIERS.map((t, i) => `<div class="${i >= got ? 'got' : ''}"><i class="mdl ${t}"></i>${fmtTime(par[t]).replace(/\.00$/, '')}</div>`).join('')}</div>`;
};
const ART = { gorge: 0, heights: 1, quarter: 2, wastes: 3, ring: 4 };   // palette per known run id; others cycle by position
const runArt = (r, i) => `<div class="art rart art-${(r && ART[r.id] !== undefined ? ART[r.id] : i) % 6}"${r && r.thumb ? ` style="background:url(${esc(r.thumb)}) center/cover"` : ''}><div class="sun"></div><div class="gates"></div></div>`;

export class Menus {
  constructor(root, game) {
    this.root = root; this.game = game;
    this.layer = h('div', 'interactive', root);
    this.layer.style.position = 'fixed'; this.layer.style.inset = '0'; this.layer.style.pointerEvents = 'none';
    this.loadingEl = null;
    this.rotateHint = h('div', 'rotate-hint', document.body, `<div class="phone"></div><div>ROTATE TO LANDSCAPE</div>`);
    this.stack = [];
    this.view = null; this.focusEl = null; this.refreshConnect = null; this.titleGo = null;
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.layer.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const t = e.target.closest && e.target.closest('[data-nav]');
      if (t && t !== this.focusEl && this.scope().contains(t)) this.setFocus(t, false, true);
    });
    this._padTimer = setInterval(() => this.pollPad(), 110);
  }
  get g() { return this.game; }
  get save() { return this.game.save; }
  sfx(n) { try { this.g.audio && this.g.audio.play(n); } catch (e) { /* audio not ready */ } }
  runs() { try { return this.g.runList() || []; } catch (e) { return []; } }
  currentRun() { const id = this.g.levelId ?? (this.g.run && this.g.run.id) ?? this.g.currentRunId; return this.runs().find((r) => r.id === id) || null; }
  persist() { if (this.g.saveSoon) this.g.saveSoon(); else if (SaveMod.writeSave) SaveMod.writeSave(this.save); }

  // ---------------------------------------------------------------- view stack
  hideAll() {
    this.layer.innerHTML = ''; this.stack = []; this.disposeHangar(); this.refreshConnect = null;
    this.focusEl = null; this.view = null;
    if (this.titleGo) { window.removeEventListener('keydown', this.titleGo); this.titleGo = null; }
  }
  push(fn) {
    const top = this.stack[this.stack.length - 1];
    if (top) top.focus = this.navItems().indexOf(this.focusEl);
    this.stack.push({ fn, focus: -1 });
    this.render();
  }
  back() {
    if (this.stack.length < 2) return;
    this.sfx('uiBack'); this.disposeHangar(); this.refreshConnect = null;
    this.stack.pop();
    this.render();
  }
  render() {
    const top = this.stack[this.stack.length - 1];
    this.layer.innerHTML = ''; this.focusEl = null;
    if (!top) return;
    top.fn();
    if (top.focus >= 0) { const it = this.navItems()[top.focus]; if (it) { this.setFocus(it, true); return; } }
    this.focusAuto();
  }

  // ---------------------------------------------------------------- focus / navigation
  scope() { const ms = document.querySelectorAll('.modal'); return ms.length ? ms[ms.length - 1] : this.layer; }
  isOpen() { return this.layer.childElementCount > 0 || !!document.querySelector('.modal'); }
  navItems() { return [...this.scope().querySelectorAll('[data-nav]')].filter((e) => !e.disabled && e.getClientRects().length > 0); }
  focusAuto(scope = this.scope()) {
    const el = scope.querySelector('[data-autofocus]') || scope.querySelector('[data-nav]');
    if (el) this.setFocus(el, true);
  }
  setFocus(el, scroll = true, sound = false) {
    if (this.focusEl === el) return;
    if (this.focusEl) { this.focusEl.classList.remove('focus'); const r = this.focusEl.closest('.setrow'); if (r) r.classList.remove('focus-in'); }
    this.focusEl = el;
    if (!el) return;
    el.classList.add('focus');
    const row = el.closest('.setrow'); if (row) row.classList.add('focus-in');
    if (scroll && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest', inline: el.classList.contains('rcard') ? 'center' : 'nearest' }); } catch (e) { /* old browsers */ } }
    if (sound) this.sfx('ui');
    if (el._onFocus) el._onFocus();
  }
  move(dx, dy) {
    const items = this.navItems();
    if (!items.length) return;
    const cur = this.focusEl;
    if (!cur || !items.includes(cur)) { this.setFocus(items[0], true, true); return; }
    if (cur.type === 'range' && dx) { this.nudge(cur, dx); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    // settings-style rows: up / down always steps one row, landing on the control nearest in x
    const row = dy && cur.closest('.setrow');
    if (row) {
      const rows = [...this.scope().querySelectorAll('.setrow')].filter((x) => x.querySelector('[data-nav]'));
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
    const ms = document.querySelectorAll('.modal');
    if (ms.length) { const m = ms[ms.length - 1]; this.sfx('uiBack'); if (m._cancel) m._cancel(); else this.closeModal(m); return true; }
    if (this.stack.length > 1) { this.back(); return true; }
    if (this.view === 'pause' && this.g.state === 'paused') { this.g.resume(); return true; }
    return false;
  }
  onKey(e) {
    const k = e.code, ae = document.activeElement;
    const typing = ae && ae.tagName === 'INPUT' && ae.type !== 'range';
    if (k === 'Escape' || ((k === 'KeyP' || k === 'Backspace') && !typing)) { if (this.isOpen() && this.cancel()) e.preventDefault(); return; }
    if (!this.isOpen() || this.view === 'title' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (typing) { if (k === 'Enter') { const p = this.scope().querySelector('.btn.primary'); if (p) p.click(); } return; }
    if (ae && ae !== document.body && ae.blur && this.layer.contains(ae)) ae.blur();   // we drive focus ourselves; avoid native double-activation
    const d = DIRS[k];
    if (d) { e.preventDefault(); this.move(d[0], d[1]); return; }
    if (k === 'Tab') { e.preventDefault(); const it = this.navItems(); if (it.length) this.setFocus(it[(it.indexOf(this.focusEl) + (e.shiftKey ? -1 : 1) + it.length) % it.length], true, true); return; }
    if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') { e.preventDefault(); if (!e.repeat) this.activate(); }
  }
  pollPad() {
    if (!this.isOpen() || !navigator.getGamepads) { this._pad = null; return; }
    let p = null; for (const x of navigator.getGamepads()) if (x && x.connected) { p = x; break; }
    if (!p) { this._pad = null; return; }
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    const st = { u: b(12) || ay < -0.6, d: b(13) || ay > 0.6, l: b(14) || ax < -0.6, r: b(15) || ax > 0.6, a: b(0), bk: b(1) };
    const prev = this._pad || st, now = performance.now();   // first poll: treat held buttons as already handled
    this._pad = st;
    if (this.titleGo) { if ((st.a && !prev.a) || b(9)) this.titleGo(); return; }
    for (const [key, dx, dy] of [['u', 0, -1], ['d', 0, 1], ['l', -1, 0], ['r', 1, 0]]) {
      if (st[key] && (!prev[key] || now > this._padRep)) { this._padRep = now + (prev[key] ? 150 : 400); this.move(dx, dy); }
    }
    if (st.a && !prev.a) this.activate();
    if (st.bk && !prev.bk) this.cancel();
  }

  // ---------------------------------------------------------------- building blocks
  loading(on, msg = '', tip = '', progress) {
    if (on) {
      let el = this.loadingEl;
      if (!el) {
        el = this.loadingEl = h('div', 'loading', document.body, `<div class="brand">DRIFTLINE<span>II</span></div><div class="lk">LOADING</div><div class="msg"></div><div class="lbar ind"><i></i></div><div class="tip"></div>`);
        el._msg = el.querySelector('.msg'); el._bar = el.querySelector('.lbar'); el._fill = el.querySelector('.lbar i'); el._tip = el.querySelector('.tip');
        el._m = null; el._t = null; el._p = null;
      }
      el.style.opacity = 1;
      msg = String(msg || '').replace(/^LOADING\s+/i, '');
      if (msg !== el._m) { el._m = msg; el._msg.textContent = msg; }
      if (tip && tip !== el._t) { el._t = tip; el._tip.innerHTML = `<b>TIP</b>${esc(tip)}`; }
      const p = typeof progress === 'number' && isFinite(progress) ? Math.min(1, Math.max(0, progress)) : null;
      if (p !== el._p) {
        el._p = p;
        el._bar.classList.toggle('ind', p === null);
        el._fill.style.transform = p === null ? '' : `scaleX(${p.toFixed(3)})`;
      }
    } else if (this.loadingEl) {
      const el = this.loadingEl; this.loadingEl = null;
      el.style.opacity = 0; el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), 600);
    }
  }

  btn(parent, label, sub, fn, cls = '') {
    const b = h('button', 'mbtn ' + cls, parent, `<span class="lbl">${label}</span>${sub ? `<span class="sub">${sub}</span>` : ''}`);
    b.dataset.nav = '';
    b.onclick = (e) => { e.stopPropagation(); this.g.audio && this.g.audio.init && this.g.audio.init(); this.sfx('uiSelect'); fn(b); };
    return b;
  }
  navBtn(el, fn) { el.dataset.nav = ''; if (fn) el.onclick = (e) => { e.stopPropagation(); this.sfx('uiSelect'); fn(e); }; return el; }

  logo(parent, sub = 'HIGH-SPEED CANYON RUNS') {
    return h('div', '', parent, `<div class="logo"><span class="main">DRIFTLINE</span><span class="two">II</span><div class="swoosh"></div></div><div class="logo-sub">${sub}</div>`);
  }

  modal(html, parent = this.layer) {
    const m = h('div', 'modal', parent, `<div class="panel">${html}</div>`);
    m._prev = this.focusEl;
    m.querySelectorAll('button').forEach((b) => { b.dataset.nav = ''; });
    this.focusEl && this.focusEl.classList.remove('focus'); this.focusEl = null;
    const first = m.querySelector('.btn.primary') || m.querySelector('[data-nav]');
    if (first) this.setFocus(first, false);
    return m;
  }
  closeModal(m) {
    m.remove();
    this.focusEl = null;
    if (m._prev && m._prev.isConnected) this.setFocus(m._prev, false); else this.focusAuto();
  }
  toastModal(text) {
    const m = this.modal(`<p>${text}</p><div class="actions"><button class="btn primary">OK</button></div>`, document.body);
    m.querySelector('button').onclick = () => this.closeModal(m);
  }
  confirm(title, text, yes, yesLabel = 'CONFIRM') {
    const m = this.modal(`<h3>${title}</h3><p>${text}</p><div class="actions"><button class="btn primary">${yesLabel}</button><button class="btn ghost">CANCEL</button></div>`);
    const [a, b] = m.querySelectorAll('button');
    a.onclick = () => { this.closeModal(m); yes(); };
    b.onclick = () => { this.sfx('uiBack'); this.closeModal(m); };
  }

  pageShell(title, extra = '', { clear = false, foot = false, sub = '' } = {}) {
    this.layer.innerHTML = '';
    const p = h('div', 'page' + (clear ? ' clear' : ''), this.layer);
    const head = h('div', 'page-head', p, `<button class="btn ghost back">‹ BACK</button><h2>${title}${sub ? `<small>${sub}</small>` : ''}</h2><div class="spacer"></div>${extra}`);
    this.navBtn(head.querySelector('button')).onclick = () => this.back();
    const body = h('div', 'page-body', p);
    const footEl = foot ? h('div', 'page-foot', p) : null;
    return { p, head, body, foot: footEl };
  }
  keyhint(parent, pairs) {
    return h('div', 'keyhint', parent, pairs.map(([k, l]) => `<span>${k.split(' ').map((x) => `<b>${x}</b>`).join('')}${l}</span>`).join(''));
  }

  // ---------------------------------------------------------------- title
  showTitle() {
    this.hideAll();
    this.view = 'title';
    const s = h('div', 'screen vignette-bg', this.layer); s.id = 'title';
    h('div', 'tag', s, `FLY FAST <b>//</b> CHAIN GATES <b>//</b> BEAT THE CLOCK`);
    this.logo(s);
    h('div', 'press', s, this.g.isTouch ? 'TAP TO START' : 'PRESS ANY KEY');
    h('div', 'ver', s, 'YOUR PHONE CAN BE THE CONTROLLER · HEADPHONES RECOMMENDED');
    const go = (e) => {
      if (e && e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key))) return;
      if (this.titleGo !== go) return;
      window.removeEventListener('keydown', go); this.titleGo = null;
      const a = this.g.audio;
      if (a) { a.init && a.init(); a.setSong && a.setSong('menu'); }
      this.sfx('uiSelect');
      this.g.state = 'menu';
      this.showMain();
    };
    this.titleGo = go;
    s.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
  }

  // ---------------------------------------------------------------- main menu
  showMain() { this.hideAll(); this.push(() => this.mainView()); }
  nextUp(runs) {
    const open = runs.filter((r) => !r.locked);
    return open.find((r) => !r.best) || open.find((r) => !r.best.medal) || open.find((r) => r.best.medal !== 'gold') || open[open.length - 1] || null;
  }
  mainView() {
    this.view = 'main';
    const g = this.g, S = this.save, runs = this.runs();
    const s = h('div', 'screen vignette-bg', this.layer); s.id = 'menu';
    const L = h('div', 'left', s);
    this.logo(L);
    const list = h('div', 'menu-list', L);
    const cleared = runs.filter((r) => r.best).length;
    const play = this.btn(list, 'PLAY', runs.length ? `${cleared}/${runs.length} RUNS CLEARED` : '', () => this.push(() => this.runsPage()), 'play');
    h('span', 'shine', play); play.dataset.autofocus = '';
    this.btn(list, 'HANGAR', cells(S.currency), () => this.push(() => this.hangarPage()));
    if (!g.isTouch) {
      const on = !!(g.remote && g.remote.connected);
      const cb = this.btn(list, 'CONNECT PHONE', on ? '● CONNECTED' : 'AS CONTROLLER', () => this.push(() => this.connectPage()));
      if (on) cb.querySelector('.sub').classList.add('live');
    }
    else this.btn(list, 'PHONE CONTROLLER', '', () => this.controllerModeModal());
    this.btn(list, 'SETTINGS', '', () => this.push(() => this.settingsPage()));
    this.btn(list, 'CREDITS', '', () => this.push(() => this.creditsPage()));
    const foot = h('div', 'foot', L);
    this.keyhint(foot, [['↑ ↓', 'SELECT'], ['ENTER', 'CONFIRM']]);

    const R = h('div', 'right', s);
    const next = this.nextUp(runs);
    if (next) {
      const i = runs.indexOf(next);
      const c = h('div', 'panel nextup', R, `${runArt(next, i)}<div class="body"><span class="k">${next.best ? 'BEAT YOUR BEST' : 'NEXT RUN'}</span><h3>${esc(next.name)}</h3><p>${esc(next.sub || '')}</p>
        <div class="stat-row"><div class="stat"><span class="v">${next.lengthKm ?? '–'}<small style="font-size:11px;color:var(--muted)">KM</small></span><span class="kk">LENGTH</span></div>
        <div class="stat"><span class="v c">${next.best ? fmtTime(next.best.time) : '–:––.––'}</span><span class="kk">BEST</span></div>
        <div class="stat"><span class="v"><i class="mdl gold"></i>${next.par ? fmtTime(next.par.gold).replace(/\.00$/, '') : '–'}</span><span class="kk">GOLD PAR</span></div></div></div>`);
      c.onclick = () => { this.sfx('uiSelect'); this.launch(next.id); };
    }
    const count = (t) => runs.filter((r) => r.best && r.best.medal === t).length;
    const ship = SHIPS[S.ship] || SHIPS.wisp;
    h('div', 'panel', R, `<h3>PILOT RECORD</h3>
      <div class="stat-row"><div class="stat"><span class="v"><i class="mdl gold"></i>${count('gold')}<i class="mdl silver" style="margin-left:8px"></i>${count('silver')}<i class="mdl bronze" style="margin-left:8px"></i>${count('bronze')}</span><span class="kk">MEDALS</span></div>
      <div class="stat"><span class="v c">${cells(S.currency)}</span><span class="kk">CELLS</span></div>
      <div class="stat"><span class="v">${esc(ship.name)}</span><span class="kk">SHIP</span></div></div>`);
  }

  // ---------------------------------------------------------------- run select
  runsPage() {
    this.view = 'runs';
    const runs = this.runs();
    const golds = runs.filter((r) => r.best && r.best.medal === 'gold').length;
    const { body, foot } = this.pageShell('SELECT RUN', `<div class="chip"><i class="mdl gold"></i>${golds}/${runs.length}</div><div class="chip">${cells(this.save.currency)}</div>`, { clear: true, foot: true });
    body.style.display = 'flex'; body.style.alignItems = 'center'; body.style.overflow = 'hidden';
    const row = h('div', 'run-row', body); row.style.width = '100%'; row.style.height = 'min(100%, 520px)';
    const want = this.nextUp(runs);
    runs.forEach((r, i) => {
      const medal = r.best && r.best.medal;
      const prev = runs[i - 1];
      const badge = r.locked ? '' : medal ? `<div class="badge ${medal}"><i class="mdl ${medal}"></i>${medal.toUpperCase()}</div>` : r.best ? `<div class="badge"><i class="mdl none"></i>NO MEDAL</div>` : `<div class="badge new">NEW</div>`;
      const c = h('div', 'rcard' + (r.locked ? ' locked' : ''), row, `
        <div class="idx">${String(i + 1).padStart(2, '0')}</div>${badge}${runArt(r, i)}
        <div class="body"><h4>${esc(r.name)}</h4><div class="rsub">${esc(r.sub || '')}</div>
          <div class="rstats"><div class="stat"><span class="v">${r.lengthKm ?? '–'}<small style="font-size:10px;color:var(--muted)">KM</small></span><span class="kk">LENGTH</span></div>
          <div class="stat best"><span class="v">${r.best ? fmtTime(r.best.time) : '–:––.––'}</span><span class="kk">BEST</span></div>
          ${r.best && r.best.score ? `<div class="stat sc"><span class="v">${num(r.best.score)}</span><span class="kk">SCORE</span></div>` : ''}</div>
          ${parRow(r.par, medal)}${r.locked ? '' : '<div class="go">FLY ›</div>'}</div>
        ${r.locked ? `<div class="lock">${LOCK}<div class="l1">LOCKED</div><div class="l2">CLEAR <b>${esc(prev ? prev.name : 'THE PREVIOUS RUN')}</b><br>TO UNLOCK</div></div>` : ''}`);
      c.dataset.nav = '';
      if (r === want) c.dataset.autofocus = '';
      c.onclick = () => {
        if (r.locked) { this.sfx('locked'); this.setFocus(c, true); c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); return; }
        this.sfx('uiSelect'); this.launch(r.id);
      };
    });
    this.keyhint(foot, [['← →', 'SELECT'], ['ENTER', 'FLY'], ['ESC', 'BACK']]);
  }
  launch(id) { this.preflight(() => this.start(id)); }
  start(id) {
    let p;
    try { p = this.g.startRun(id); } catch (e) { p = Promise.reject(e); }
    if (p && p.catch) p.catch((e) => { console.error(e); this.loading(false); this.g.state = 'menu'; this.showMain(); this.toastModal('That run could not be loaded.'); });
  }

  // gyro permission + calibration flow before flying on touch devices
  preflight(then) {
    const g = this.g;
    if (!g.isTouch || g.input.gyroActive || g.input._askedGyro) { then(); this.afterStart(); return; }
    g.input._askedGyro = true;
    const m = this.modal(`<h3>CHOOSE YOUR CONTROLS</h3><p>Hold your phone sideways like a steering wheel. Tilt to steer, tip back to climb, tip forward to dive, hold the screen to boost.</p>
      <div class="actions"><button class="btn primary">GYRO (RECOMMENDED)</button><button class="btn">TOUCH STICK</button></div>`);
    m._cancel = () => { g.input._askedGyro = false; this.closeModal(m); };
    const [b1, b2] = m.querySelectorAll('button');
    b1.onclick = async () => {
      const ok = await g.input.enableGyro();
      m.remove();
      if (!ok) { g.input.mode = 'touch'; this.toastModal('Motion sensors unavailable — using touch stick.' + (window.isSecureContext ? '' : ' (Gyro needs an HTTPS link.)')); }
      else { g.input.calibrate(); }
      try { const fs = document.documentElement.requestFullscreen?.(); fs && fs.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch (e) {}
      then(); this.afterStart();
    };
    b2.onclick = () => { m.remove(); g.input.mode = 'touch'; try { document.documentElement.requestFullscreen?.()?.catch(() => {}); } catch (e) {} then(); this.afterStart(); };
  }
  afterStart() { setTimeout(() => this.g.updateTouchVisibility && this.g.updateTouchVisibility(), 100); }

  // ---------------------------------------------------------------- pause
  showPause() { this.hideAll(); this.push(() => this.pauseView()); }
  pauseView() {
    this.view = 'pause';
    const g = this.g, run = this.currentRun();
    const s = h('div', 'screen pause', this.layer); s.id = 'menu';
    const L = h('div', 'left', s);
    h('div', 'ttl', L, 'PAUSED');
    h('div', 'ttl-sub', L, esc(run ? run.name : 'DRIFTLINE II'));
    const list = h('div', 'menu-list', L);
    this.btn(list, 'RESUME', '', () => g.resume()).dataset.autofocus = '';
    this.btn(list, 'RESTART RUN', '', () => g.restartRun());
    if (g.input && g.input.gyroActive) this.btn(list, 'RECENTER GYRO', '', () => { g.input.calibrate(); g.resume(); });
    const camLabel = () => ((g.camMode || g.settings.camera) === 'cockpit' ? 'COCKPIT' : 'CHASE');
    this.btn(list, 'CAMERA', camLabel(), (b) => { g.setCamMode((g.camMode || g.settings.camera) === 'cockpit' ? 'chase' : 'cockpit'); b.querySelector('.sub').textContent = camLabel(); });
    this.btn(list, 'SETTINGS', '', () => this.push(() => this.settingsPage()));
    this.btn(list, 'HANGAR', cells(this.save.currency), () => this.push(() => this.hangarPage()));
    this.btn(list, 'QUIT TO MENU', '', () => g.toMainMenu());
    const R = h('div', 'right', s);
    if (run) {
      h('div', 'panel', R, `<h3>${esc(run.name)}</h3>
        <div class="stat-row" style="margin-top:4px"><div class="stat"><span class="v c">${run.best ? fmtTime(run.best.time) : '–:––.––'}</span><span class="kk">YOUR BEST</span></div>
        ${run.best && run.best.medal ? `<div class="stat"><span class="v"><i class="mdl ${run.best.medal}"></i>${run.best.medal.toUpperCase()}</span><span class="kk">MEDAL</span></div>` : ''}</div>
        <div style="margin-top:12px">${parRow(run.par, run.best && run.best.medal)}</div>`);
    }
    this.controlsPanel(R);
  }
  controlsPanel(parent) {
    const g = this.g, inv = !!(g.settings && g.settings.invertPitch);
    const mode = g.remote && g.remote.active ? 'remote' : g.input && g.input.mode === 'gyro' ? 'gyro' : g.isTouch ? 'touch' : g.input && g.input.mode === 'gamepad' ? 'gamepad' : 'keyboard';
    const K = (...ks) => ks.map((k) => (k === '/' ? '<span>/</span>' : `<b>${k}</b>`)).join('');
    const pitch = inv ? 'Dive / climb <small>inverted</small>' : 'Climb / dive';
    const SETS = {
      keyboard: ['CONTROLS · KEYBOARD', [
        [K('A', 'D', '/', '←', '→'), 'Steer'], [K('W', 'S', '/', '↑', '↓'), pitch], [K('SHIFT'), 'Boost'], [K('SPACE'), 'Airbrake'],
        [K('Q', 'E'), 'Barrel-roll dodge'], [K('C'), 'Camera'], [K('ESC'), 'Pause'], [K('MOUSE'), 'Click to capture, move to steer'],
      ]],
      gamepad: ['CONTROLS · GAMEPAD', [
        [K('L-STICK'), 'Steer, climb / dive'], [K('RT', '/', 'A'), 'Boost'], [K('LT', '/', 'B'), 'Airbrake'], [K('LB', 'RB'), 'Barrel-roll dodge'], [K('Y'), 'Camera'], [K('START'), 'Pause'],
      ]],
      gyro: ['CONTROLS · TILT', [
        [K('TILT'), 'Steer'], [K('TIP'), inv ? 'Forward to climb, back to dive' : 'Back to climb, forward to dive'], [K('HOLD'), 'Boost — anywhere on screen'], [K('AIR BRAKE'), 'Snap through tight bends'],
        [K('TWIST'), 'Barrel-roll dodge <small>or the roll buttons</small>'], [K('SLIDER'), 'Throttle'],
      ]],
      touch: ['CONTROLS · TOUCH', [
        [K('LEFT THUMB'), 'Steer, climb / dive'], [K('HOLD RIGHT'), 'Boost'], [K('AIR BRAKE'), 'Snap through tight bends'], [K('ROLL'), 'Barrel-roll dodge'], [K('SLIDER'), 'Throttle'],
      ]],
    };
    SETS.remote = ['CONTROLS · PHONE CONTROLLER', SETS.gyro[1]];
    const [title, rows] = SETS[mode];
    h('div', 'panel', parent, `<h3>${title}</h3><div class="ctl">${rows.map(([k, a]) => `<div class="keys">${k}</div><div class="act">${a}</div>`).join('')}</div>`);
  }

  // ---------------------------------------------------------------- results
  showResults(r) { this.hideAll(); this.push(() => this.resultsView(r || this.g.results || {})); }
  resultsView(r) {
    this.view = 'results';
    const g = this.g, runs = this.runs();
    const s = h('div', 'screen', this.layer); s.id = 'results';
    const medal = TIERS.includes(r.medal) ? r.medal : null;
    const par = r.par || null;
    // time vs previous best
    let delta;
    if (r.best === null || r.best === undefined) delta = `<div class="rs-delta first">FIRST CLEAR</div>`;
    else if (r.isBest) delta = `<div class="rs-delta best">NEW BEST <b>${fmtDelta(r.time - r.best)}</b></div>`;
    else delta = `<div class="rs-delta bad"><b>${fmtDelta(r.time - r.best)}</b> BEST ${fmtTime(r.best)}</div>`;
    // what the next medal needs
    let nextLine = '';
    if (par) {
      const target = medal === 'gold' ? null : medal === 'silver' ? 'gold' : medal === 'bronze' ? 'silver' : 'bronze';
      nextLine = target ? `${target.toUpperCase()} MEDAL IS <b>${(r.time - par[target]).toFixed(2)}s</b> AWAY` : `GOLD PAR BEATEN BY <b>${(par.gold - r.time).toFixed(2)}s</b>`;
    }
    const allGates = r.gatesTotal > 0 && r.gates >= r.gatesTotal;
    const unlockedRun = r.unlocked ? runs.find((x) => x.id === r.unlocked) : null;
    s.innerHTML = `
      <div class="rs-head"><span class="k">RUN COMPLETE</span><h2>${esc(r.name || '')}</h2></div>
      <div class="rs-main">
        <div class="rs-left">
          <div class="rs-medal ${medal || ''}">
            <div class="medal ${medal || 'none'}"><div class="rays"></div><div class="ring"></div><div class="disc"></div>${medal ? STAR : DASH}</div>
            <div class="rs-mname">${medal ? medal.toUpperCase() + ' MEDAL' : 'NO MEDAL'}</div>
          </div>
          <div class="rs-timeblock">
            <div class="k">TIME</div>
            <div class="rs-time">${fmtTime(r.time)}</div>
            ${delta}
            ${par ? `<div class="rs-par">${parRow(par, medal)}<div class="rs-next">${nextLine}</div></div>` : ''}
          </div>
        </div>
        <div class="rs-right"><div class="panel">
          <div class="rs-rows">
            <div>GATES</div><div class="${allGates ? 'zero' : ''}">${r.gates ?? 0}<small> / ${r.gatesTotal ?? 0}</small></div>
            <div>MAX COMBO</div><div>×${r.maxCombo ?? 1}</div>
            <div>NEAR MISSES</div><div>${r.nearMisses ?? 0}</div>
            <div>CRASHES</div><div class="${r.crashes ? 'warn' : 'zero'}">${r.crashes ? r.crashes : 'CLEAN'}</div>
          </div>
          <div class="rs-score"><span class="k">SCORE</span><span class="v">${num(r.score)}</span></div>
          <div class="rs-reward"><span class="k" style="color:#dff6fb">REWARD</span><span class="v">${cells(r.reward || 0, true, '+')}</span></div>
          ${unlockedRun ? `<div class="rs-unlock">NEW RUN UNLOCKED<b>${esc(unlockedRun.name)}</b></div>` : ''}
        </div></div>
      </div>
      <div class="rs-actions"></div>`;
    const act = s.querySelector('.rs-actions');
    const mk = (label, cls, fn) => { const b = h('button', 'btn ' + cls, act, label); this.navBtn(b, fn); return b; };
    const nextId = g.nextRunId ? g.nextRunId() : null;
    const nextRun = nextId ? runs.find((x) => x.id === nextId) : null;
    if (nextId) mk(`NEXT RUN${nextRun ? ' · ' + esc(nextRun.name) : ''} ›`, 'primary big', () => this.launch(nextId)).dataset.autofocus = '';
    const retry = mk('RETRY', nextId ? 'big' : 'primary big', () => g.restartRun());
    if (!nextId) retry.dataset.autofocus = '';
    mk('HANGAR', '', () => this.push(() => this.hangarPage()));
    mk('MENU', 'ghost', () => g.toMainMenu());
    h('div', 'spacer', act);
    h('div', 'chip', act, cells(this.save.currency));
  }

  // ---------------------------------------------------------------- settings
  settingsPage() {
    this.view = 'settings';
    const { body } = this.pageShell('SETTINGS');
    const g = this.g, S = g.settings;
    const box = h('div', 'settings', body);
    const apply = () => { if (g.applySettings) g.applySettings(); else this.persist(); };
    const sec = (t) => h('div', 'set-sec', box, t);
    const row = (label, hint, ctl, val) => {
      const r = h('div', 'setrow', box, `<label>${label}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`);
      if (val) r.appendChild(val);
      r.appendChild(ctl); return r;
    };
    const pct = (v) => Math.round(v * 100) + '%';
    const slider = (label, hint, key, min, max, step, fmt = pct, def, { live } = {}) => {
      const i = document.createElement('input'); i.type = 'range'; i.className = 'sl'; i.min = min; i.max = max; i.step = step;
      if (typeof S[key] !== 'number') S[key] = def;
      i.value = S[key]; i.dataset.nav = '';
      const val = h('div', 'val');
      const paint = () => { val.textContent = fmt(parseFloat(i.value)); i.style.setProperty('--p', ((parseFloat(i.value) - min) / (max - min) * 100).toFixed(1) + '%'); };
      i.oninput = () => { S[key] = parseFloat(i.value); paint(); this.persist(); if (live) live(S[key]); };
      i.onchange = () => { S[key] = parseFloat(i.value); apply(); };
      paint();
      return row(label, hint, i, val);
    };
    const seg = (label, hint, key, opts, onSet) => {
      const d = h('div', 'seg');
      for (const [v, l] of opts) {
        const b = h('button', S[key] === v ? 'on' : '', d, l); b.dataset.nav = '';
        b.onclick = () => { S[key] = v; d.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); onSet && onSet(v); apply(); this.sfx('ui'); };
      }
      return row(label, hint, d);
    };
    const vol = () => { try { g.audio && g.audio.setVolumes && !g.muted && g.audio.setVolumes({ master: S.master, music: S.music, sfx: S.sfx }); } catch (e) { /* audio not ready */ } };
    if (S.invertPitch === undefined) S.invertPitch = false;
    if (!S.camera) S.camera = g.camMode || 'chase';
    if (!S.quality) S.quality = 'auto';

    sec('DISPLAY');
    seg('Graphics quality', 'Auto adapts to your device', 'quality', [['auto', 'AUTO'], ['low', 'LOW'], ['medium', 'MED'], ['high', 'HIGH'], ['ultra', 'ULTRA']]);
    seg('Camera', 'Chase sits behind the jet · Cockpit puts you in the seat', 'camera', [['chase', 'CHASE'], ['cockpit', 'COCKPIT']], (v) => g.setCamMode && g.setCamMode(v));
    slider('Field of view', 'Wider feels faster', 'fov', 60, 100, 1, (v) => Math.round(v) + '°', 80);
    slider('Camera shake', '', 'shake', 0, 1.5, 0.05, pct, 1);

    sec('FLIGHT');
    seg('Invert pitch', S.invertPitch ? 'Now: up / tip back dives' : 'Now: up / tip back climbs', 'invertPitch', [[false, 'OFF'], [true, 'ON']], (v) => {
      const hint = box.querySelector('[data-inv]'); if (hint) hint.textContent = v ? 'Now: up / tip back dives' : 'Now: up / tip back climbs';
    }).querySelector('.hint').dataset.inv = '';
    slider('Steering assist', 'Gently lines you up with the canyon and the next gate', 'assist', 0, 1, 0.05, pct, 1);

    sec('CONTROLS');
    if (!g.isTouch) slider('Mouse sensitivity', 'Click the game to capture the mouse, move to steer', 'mouseSens', 0.3, 2.5, 0.05, (v) => v.toFixed(2) + '×', 1);
    if (g.isTouch) {
      slider('Gyro sensitivity', 'How far you tilt the phone for a full turn', 'gyroSens', 0.5, 2, 0.05, (v) => v.toFixed(2) + '×', 1);
      slider('Twist-roll threshold', 'Higher = a sharper twist is needed for a barrel roll', 'twistThreshold', 0.6, 2, 0.05, (v) => v.toFixed(2) + '×', 1);
      const d = h('div', 'seg');
      const b1 = h('button', g.input.mode === 'gyro' ? 'on' : '', d, 'GYRO'); b1.dataset.nav = '';
      const b2 = h('button', g.input.mode !== 'gyro' ? 'on' : '', d, 'TOUCH STICK'); b2.dataset.nav = '';
      b1.onclick = async () => { const ok = await g.input.enableGyro(); if (ok) { b1.classList.add('on'); b2.classList.remove('on'); } else this.toastModal('Motion sensors unavailable on this connection/device.'); };
      b2.onclick = () => { g.input.disableGyro(); g.input.mode = 'touch'; b2.classList.add('on'); b1.classList.remove('on'); };
      row('Control scheme', '', d);
    }

    sec('AUDIO');
    slider('Master volume', '', 'master', 0, 1, 0.01, pct, 0.8, { live: vol });
    slider('Music', '', 'music', 0, 1, 0.01, pct, 0.6, { live: vol });
    slider('Effects', '', 'sfx', 0, 1, 0.01, pct, 0.9, { live: vol });

    sec('DATA');
    const rb = h('button', 'btn', null, 'RESET'); this.navBtn(rb, () => this.confirm('ERASE ALL PROGRESS?', 'Best times, medals, cells, ships and upgrades will be wiped. Settings are kept. This cannot be undone.', () => {
      clearTimeout(g._saveT);
      try { if (SaveMod.resetSave) SaveMod.resetSave(true); else localStorage.removeItem('driftline2.save.v1'); } catch (e) { /* storage unavailable */ }
      location.reload();
    }, 'ERASE'));
    row('Reset progress', 'Erase best times, medals, cells and ships (settings are kept)', rb);
  }

  // ---------------------------------------------------------------- hangar
  hangarPage(tab = 'ships') {
    this.view = 'hangar';
    const S = this.save, g = this.g;
    if (!S.modules) S.modules = {}; if (!S.abilities) S.abilities = {}; if (!S.ships) S.ships = { wisp: true };
    const { body, head } = this.pageShell('HANGAR', `<div class="chip">${cells(S.currency, true)}</div>`);
    body.style.overflow = 'hidden';
    const wrap = h('div', 'hangar-wrap', body);
    const view = h('div', 'hangar-view', wrap, `<div class="hv-name"><b></b><span></span></div><div class="hv-stats"><div class="bars"></div></div><div class="hv-hint">DRAG TO ROTATE</div>`);
    const side = h('div', 'hangar-side', wrap);
    const tabs = h('div', 'tabs', side);
    const content = h('div', 'hangar-list', side);
    const chip = head.querySelector('.chip');
    const nameEl = view.querySelector('.hv-name b'), tagEl = view.querySelector('.hv-name span'), barsEl = view.querySelector('.bars');
    let preview = SHIPS[S.ship] ? S.ship : 'wisp';
    const runs = this.runs();
    const allGold = runs.length > 0 && runs.every((r) => r.best && r.best.medal === 'gold');
    const equip = () => { try { g.player && g.player.setShip && g.player.setShip(S.ship, S.modules, S.abilities); } catch (e) { console.warn(e); } };
    const BARS = [['TOP SPEED', (st) => st.maxSpeed / 260], ['BOOST SPEED', (st) => st.boostSpeed / 420], ['HANDLING', (st) => st.rollRate / 5.5], ['BOOST RESERVE', (st) => st.boostCap / 10], ['HULL', (st) => st.hull / 260]];
    const showShip = (id) => {
      preview = id; this.setHangarShip(id);
      const sh = SHIPS[id];
      nameEl.textContent = sh.name; tagEl.textContent = sh.tagline;
      const st = computeStats(id, S.modules);
      if (!barsEl.childElementCount) barsEl.innerHTML = BARS.map(([k]) => `<span class="k">${k}</span><div class="bar"><i></i></div>`).join('');
      barsEl.querySelectorAll('.bar i').forEach((el, i) => { el.style.width = Math.min(100, BARS[i][1](st) * 100).toFixed(0) + '%'; });
    };
    const nope = (c) => { this.sfx('locked'); c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); };
    const buy = (cost, c, fn) => {
      if (S.currency < cost) { nope(c); return; }
      S.currency -= cost; fn(); this.persist(); this.sfx('purchase');
      chip.innerHTML = cells(S.currency, true);
      render(true); equip();
    };
    const price = (cost) => `<div class="price${S.currency < cost ? ' no' : ''}">${cells(cost)}</div>`;
    const render = (keepFocus) => {
      const idx = keepFocus ? [...content.querySelectorAll('[data-nav]')].indexOf(this.focusEl) : -1;
      content.innerHTML = '';
      const grid = h('div', 'grid', content);
      const card = (cls, html, fn, onFocus) => { const c = h('div', 'card ' + cls, grid, html); c.dataset.nav = ''; c.onclick = () => fn(c); if (onFocus) c._onFocus = onFocus; return c; };
      if (tab === 'ships') {
        for (const id of Object.keys(SHIPS)) {
          const sh = SHIPS[id];
          const owned = !!S.ships[id];
          const special = !!sh.unlock;
          const earned = special && (owned || S.ending || allGold);
          const locked = special && !earned;
          const status = S.ship === id ? '<div class="price eq">● EQUIPPED</div>' : owned ? '<div class="price own">OWNED · TAP TO EQUIP</div>'
            : locked ? '<div class="price own">GOLD MEDAL ON EVERY RUN</div>' : special ? '<div class="price">UNLOCKED · SELECT TO CLAIM</div>' : price(sh.cost);
          card((S.ship === id ? 'sel' : '') + (locked ? ' locked' : ''), `<h4>${sh.name}</h4><p>${sh.tagline}</p>${status}`, (c) => {
            showShip(id);
            if (locked) { nope(c); return; }
            if (owned) { if (S.ship !== id) { S.ship = id; this.persist(); this.sfx('uiSelect'); equip(); render(true); } }
            else if (special) { S.ships[id] = true; S.ship = id; this.persist(); this.sfx('unlock'); equip(); render(true); }
            else if (S.currency < sh.cost) nope(c);
            else this.confirm(`BUY ${sh.name}?`, `This costs ${cells(sh.cost, true)}. You have ${cells(S.currency)}.`, () => buy(sh.cost, c, () => { S.ships[id] = true; S.ship = id; }), 'BUY');
          }, () => showShip(id));
        }
      } else if (tab === 'modules') {
        for (const [k, m] of Object.entries(MODULES)) {
          if (HIDDEN_MODULES.has(k)) continue;
          const lvl = S.modules[k] || 0;
          const max = lvl >= m.costs.length;
          const cost = max ? 0 : m.costs[lvl];
          card(max ? 'sel' : '', `<h4>${m.name}</h4><p>${m.desc}</p><div class="pips">${m.costs.map((_, i) => `<div class="pip ${i < lvl ? 'on' : ''}"></div>`).join('')}</div>
            ${max ? '<div class="price eq">MAXED</div>' : price(cost)}`, (c) => { if (max) return; buy(cost, c, () => { S.modules[k] = lvl + 1; }); });
        }
      } else {
        for (const [k, a] of Object.entries(ABILITIES)) {
          const own = !!S.abilities[k];
          card(own ? 'sel' : '', `<h4>${a.name}</h4><p>${a.desc}</p>${own ? '<div class="price eq">● INSTALLED</div>' : price(a.cost)}`, (c) => { if (!own) buy(a.cost, c, () => { S.abilities[k] = true; }); });
        }
      }
      showShip(tab === 'ships' ? preview : S.ship);
      if (idx >= 0) { const it = content.querySelectorAll('[data-nav]')[idx]; this.focusEl = null; if (it) this.setFocus(it, false); }
    };
    const setTab = (t) => { tab = t; tabs.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x.dataset.t === t)); render(); };
    for (const [t, l] of [['ships', 'SHIPS'], ['modules', 'UPGRADES'], ['abilities', 'ABILITIES']]) { const b = h('button', 'tab', tabs, l); b.dataset.t = t; b.dataset.nav = ''; b.onclick = () => { this.sfx('ui'); setTab(t); }; }
    this.initHangarView(view, preview);
    setTab(tab);
    const first = content.querySelector('.card.sel') || content.querySelector('.card'); if (first) first.dataset.autofocus = '';
  }

  initHangarView(container, shipId) {
    this.disposeHangar();
    const canvas = document.createElement('canvas'); container.insertBefore(canvas, container.firstChild);
    let r;
    try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
    catch (e) { console.warn('hangar preview unavailable', e); canvas.remove(); return; }
    r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.8;
    const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    cam.position.set(10, 5, 13); cam.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0x8fbfd0, 0x101418, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 3); key.position.set(5, 8, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0x38e8ff, 3); rim.position.set(-6, 2, -8); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.RingGeometry(5, 5.15, 64), new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.5 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.8; scene.add(floor);
    const floor2 = new THREE.Mesh(new THREE.CircleGeometry(5, 64), new THREE.MeshStandardMaterial({ color: 0x0a1418, metalness: 0.4, roughness: 0.6 }));
    floor2.rotation.x = -Math.PI / 2; floor2.position.y = -1.82; scene.add(floor2);
    const holder = new THREE.Group(); scene.add(holder);
    const H = this.hangar = { r, scene, cam, holder, canvas, container, alive: true, rotY: 0.6, shipId: null, w: 0, h: 0 };
    this.setHangarShip(shipId);
    let down = null;
    canvas.addEventListener('pointerdown', (e) => { down = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (down !== null) { H.rotY += (e.clientX - down) * 0.01; down = e.clientX; } });
    const up = () => (down = null);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    const tick = () => {
      if (!H.alive || this.hangar !== H) return;
      const w = container.clientWidth, hh = container.clientHeight;
      if (w > 0 && hh > 0) {
        const jet = !!(holder.children[0] && holder.children[0].userData.isJet);
        if (w !== H.w || hh !== H.h || jet !== H.jet) {
          H.w = w; H.h = hh; H.jet = jet;
          r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix();
          const k = (jet ? 1.5 : 1.25) * Math.max(1, 1.3 / cam.aspect); cam.position.set(10, 5, 13).multiplyScalar(k); cam.lookAt(0, 0, 0);
        }
        if (down === null) H.rotY += 0.006;
        holder.rotation.y = H.rotY;
        holder.position.y = Math.sin(performance.now() / 900) * 0.15;
        try { r.render(scene, cam); } catch (e) { console.warn(e); H.alive = false; return; }
      }
      requestAnimationFrame(tick);
    };
    tick();
  }
  setHangarShip(id) {
    const H = this.hangar;
    if (!H || H.shipId === id) return;
    H.shipId = id;
    H.holder.clear();
    try { const m = buildShipMesh(id); m.rotation.y = Math.PI; H.holder.add(m); } catch (e) { console.warn('ship preview failed', e); }
  }
  disposeHangar() {
    if (!this.hangar) return;
    this.hangar.alive = false;
    try { this.hangar.r.dispose(); this.hangar.r.forceContextLoss?.(); } catch (e) { /* already gone */ }
    this.hangar = null;
  }

  // ---------------------------------------------------------------- phone pairing
  connectPage() {
    this.view = 'connect';
    const { body } = this.pageShell('CONNECT PHONE');
    const R = this.g.remote;
    const wrap = h('div', 'connect', body);
    const render = async () => {
      wrap.innerHTML = '';
      if (!R.available) {
        h('div', 'panel', wrap, `<h3>PHONE LINK UNAVAILABLE HERE</h3><p>To use your phone as a controller, run the game with the local server (<b>npm run play</b> in the game folder, then open <b>http://localhost:8080</b>), or open the published DRIFTLINE II link.</p>
          <p style="margin-top:10px;color:var(--muted)">You can also play directly on your phone — open the game link on the phone itself.</p>`).style.maxWidth = '560px';
        return;
      }
      if (!R.code) { h('div', 'panel', wrap, '<h3>CONNECTING…</h3>'); R.connect(); return; }
      const url = R.padUrl();
      if (url) {
        const qr = h('div', 'qr', wrap);
        const c = document.createElement('canvas'); qr.appendChild(c);
        try { await QRCode.toCanvas(c, url, { margin: 1, width: 400, color: { dark: '#021014', light: '#ffffff' } }); } catch (e) {}
        c.style.width = '100%'; c.style.height = '100%';
      }
      const info = h('div', 'panel', wrap);
      info.style.maxWidth = '540px';
      const steps = R.kind === 'ws'
        ? `1. Make sure your phone is on the <b>same Wi-Fi</b> as this computer.<br>
           2. Scan the code with the camera app, or open:<br><span style="font-family:Orbitron;font-size:13px;color:var(--cyan);word-break:break-all;user-select:text;-webkit-user-select:text">${url}</span><br>
           3. ${R.info.httpsPort ? 'Your phone will warn about a private certificate — tap <b>Show Details → visit this website</b> (it\'s your own computer).' : 'Dev server: gyro on iPhone needs the HTTPS server (<b>npm run play</b>).'}<br>
           4. Tap <b>CONNECT</b> and hold the phone sideways like a steering wheel.`
        : `1. On your phone, open ${url ? 'the QR code link, or ' : ''}this same DRIFTLINE II link (signed in to the same account).<br>
           2. Tap <b>PHONE CONTROLLER</b> in the main menu and enter the code below.<br>
           3. Tap <b>CONNECT</b> and hold the phone sideways like a steering wheel.`;
      info.innerHTML = `<h3 style="${R.connected ? 'color:var(--green)' : ''}">${R.connected ? '● PHONE CONNECTED' : 'PAIR YOUR PHONE'}</h3><p>${steps}</p>
        <div class="k" style="margin-top:14px">ROOM CODE</div><div class="code">${R.code}</div>
        <p style="margin-top:8px;color:var(--muted)">Tilt = steer · tip = climb / dive · hold = boost · twist = barrel roll · slider = throttle</p>`;
    };
    this.refreshConnect = render;
    render();
  }

  controllerModeModal() {
    const m = this.modal(`<h3>USE THIS PHONE AS A CONTROLLER</h3>
      <p>Open DRIFTLINE II on your computer, choose <b>CONNECT PHONE</b>, and enter the 4-letter code shown there.</p>
      <input class="codein" maxlength="4" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" />
      <div class="actions"><button class="btn primary">CONTINUE</button><button class="btn ghost">CANCEL</button></div>`);
    const inp = m.querySelector('input');
    const [a, b] = m.querySelectorAll('button');
    a.onclick = () => {
      const code = inp.value.trim().toUpperCase();
      if (code.length !== 4) { inp.classList.add('bad'); return; }
      this.g.halt();
      m.remove();
      this.hideAll();
      import('../controller/pad.js').then(({ startPad }) => startPad(code));
    };
    b.onclick = () => this.closeModal(m);
  }

  // ---------------------------------------------------------------- credits
  creditsPage() {
    this.view = 'credits';
    const { body } = this.pageShell('CREDITS');
    h('div', 'credits', body, `
      <div class="logo"><span class="main">DRIFTLINE</span><span class="two">II</span><div class="swoosh"></div></div>
      <div class="logo-sub">HIGH-SPEED CANYON RUNS</div>
      <div class="row"><span class="k">JET MODEL</span><span>Combat jet model by Dennis Haupt (Blend Swap)</span></div>
      <div class="row"><span class="k">TYPEFACES</span><span>Orbitron · Rajdhani (SIL Open Font License)</span></div>
      <div class="row"><span class="k">ENGINE</span><span>Built with three.js</span></div>
      <div class="thanks">THANK YOU FOR FLYING</div>`);
  }
  showCredits() { if (!this.stack.length) this.showMain(); this.push(() => this.creditsPage()); }
}
