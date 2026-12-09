// [career] DRIFT WORLD — the money chip, buying cars, the MOD SHOP and the PAINT SHOP (both over the 3D garage), the
// results' earnings card and Settings → Game mode. Built with the menus' own helpers (h, b, modal, [data-nav] focus) so
// keyboard / gamepad / touch work as everywhere else. All state lives in game.career (career.js); this file only draws it.
import './shop.css';
import { h, esc, num, clamp, ICON } from './pedals.js';
import { modShopPage as msPage } from './modshop.js';
import { paintLocked } from '../carpaint.js';   // [cyb] bare-metal cars: the factory finish only   // [modshop]
import { ECONOMY_ON, PROGRESSION_ON, CATS, SLOTS, PART, partsFor, partPrice, stockText, carPrice, FINISHES, PALETTE, paintCost, factoryPaint, paintKey, infoFor, TUNES, tuneDefaults } from '../career.js';
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
const SOUND_SLOTS = new Set(['swap', 'intake', 'exhaust', 'ecu', 'cams', 'build', 'fi']);   // parts with a voice: a preview button

const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
// [modshop] a plain open-end wrench (the user: "just make it a normal cool wrench icon"): a C-shaped head and a straight handle, at 45 degrees
const WRENCH = '<svg viewBox="0 0 24 24" fill="currentColor"><g transform="rotate(45 12 12)"><path d="M10.3 1.54A4.4 4.4 0 1 0 13.7 1.54V6.1H10.3Z"/><path d="M10.6 9H13.4V20.4A1.4 1.4 0 0 1 10.6 20.4Z"/></g></svg>';
const BRUSH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.4 2.6l3 3-9.9 9.9-3-3z"/><path d="M8.5 12.5c-2.5 0-4 1.6-4 3.8 0 1.4-.8 2.3-2 2.7 1.3 1.6 3.3 2.4 5.3 2.4 3 0 4.7-2 4.7-4.4"/></svg>';
export const SHOP_ICON = { lock: LOCK, check: CHECK, wrench: WRENCH, brush: BRUSH };
export const money = (n) => '$' + num(n);
const STAT_ROWS = [['speed', 'SPEED'], ['accel', 'ACCELERATION'], ['control', 'CONTROL'], ['drift', 'DRIFT'], ['braking', 'BRAKING']];

// ---------------------------------------------------------------------------------------------- money chip
/** the balance in a page head (career) or the CREATIVE badge; every chip on screen is refreshed by refreshMoney() */
export function moneyChip(M, parent, cls = '') {
  const C = M.g.career; if (!C || !ECONOMY_ON) return null;   // [uiv2] no money for now: no balance, no CREATIVE badge
  const el = h('div', 'fm-money ' + cls, parent);
  el._draw = () => { el.classList.toggle('creative', C.creative); el.innerHTML = C.creative ? '<i>∞</i><b>CREATIVE</b>' : `<i>$</i><b>${num(C.money)}</b>`; };
  el._draw(); return el;
}
export function refreshMoney(M, kick = false) {
  for (const el of M.root.querySelectorAll('.fm-money')) { el._draw && el._draw(); if (kick) { el.classList.remove('kick'); void el.offsetWidth; el.classList.add('kick'); } }
}

// ---------------------------------------------------------------------------------------------- buying a car
export function buyCar(M, c, done) {
  const g = M.g, C = g.career, price = carPrice(c.id);
  if (C.owns(c.id)) { done && done(); return; }
  if (C.money < price) {
    M.toastModal(`<b class="sh-big">${esc(c.name)}</b><br>costs <b>${money(price)}</b>. You have <b>${money(C.money)}</b>: <b>${money(price - C.money)}</b> more to go.<br><small>Drift on the EASY to EXTREME maps or set lap times on the circuits to earn it.</small>`);
    return;
  }
  const m = M.modal(`<div class="sh-buy"><div class="sh-buy-k">BUY CAR</div><h3>${esc(c.name)}</h3>
    <div class="sh-buy-rows"><div><span>PRICE</span><b>${money(price)}</b></div><div><span>BALANCE</span><b>${money(C.money)}</b></div><div class="after"><span>AFTER</span><b>${money(C.money - price)}</b></div></div>
    <div class="fm-actions"><button class="fm-b primary"><span>BUY ${money(price)}</span></button><button class="fm-b"><span>CANCEL</span></button></div></div>`);
  const [a, b] = m.querySelectorAll('.fm-actions button');
  a.onclick = () => {
    M.closeModal(m);
    if (!C.buyCar(c.id)) { M.toastModal('Not enough money.'); return; }
    g.save.career.car = c.id; g.saveSoon(); M.sfx('bank'); refreshMoney(M, true);
    done && done(true);
  };
  b.onclick = () => { M.sfx('uiBack'); M.closeModal(m); };
}

// ---------------------------------------------------------------------------------------------- figures with parts
function stockReal(c) { const sp = c.spec || {}, r = (c._rate && c._rate.real) || {}; return { hp: Math.round((sp.powerKW || 0) * 1.341) || r.hp, kg: Math.round(sp.massKg || r.kg || 0), zeroTo100: sp.zeroTo100 || r.zeroTo100, topKmh: sp.topKmh || r.topKmh }; }
function figsFor(g, c, inst, tv) {
  const md = Object.keys(inst).length ? g.modRate(c, inst, tv === undefined ? g.career.tuneOf(c.id) : tv) : null;
  return { stats: md ? md.stats : c._rate.stats, real: { ...stockReal(c), ...(md ? md.real : {}) } };
}
function statsCard(M, parent) {
  const el = h('div', 'sh-stats', parent, `<div class="sh-fig"></div>` + STAT_ROWS.map(([k, l]) => `<div class="fg-stat" data-k="${k}"><span>${l}</span><em></em><b></b><div class="bar"><i></i><u></u></div></div>`).join(''));
  const mph = () => M.mph();
  el.show = (now, next) => {
    const n = next || now, cmp = !!next;
    el.classList.toggle('cmp', cmp);
    for (const [k] of STAT_ROWS) {
      const row = el.querySelector(`[data-k="${k}"]`), a = clamp(+now.stats[k] || 0, 0, 10), v = clamp(+n.stats[k] || 0, 0, 10), d = Math.round((v - a) * 10) / 10;
      row.querySelector('b').textContent = v.toFixed(1);
      row.querySelector('i').style.transform = `scaleX(${(v / 10).toFixed(3)})`;
      const u = row.querySelector('u'); u.style.display = cmp && d ? 'block' : 'none'; u.style.transform = `translateX(${(a * 10).toFixed(1)}%)`;
      const em = row.querySelector('em'); em.textContent = cmp && d ? (d > 0 ? '+' : '') + d.toFixed(1) : ''; em.className = d > 0 ? 'up' : d < 0 ? 'dn' : '';
    }
    const f = (lbl, a, b, unit, lower) => { const dd = b - a, good = lower ? dd < 0 : dd > 0; return `<div><span>${lbl}</span><b>${b}<u>${unit}</u></b>${cmp && Math.abs(dd) > 1e-6 ? `<em class="${good ? 'up' : 'dn'}">${dd > 0 ? '+' : ''}${Number.isInteger(dd) ? num(dd) : dd.toFixed(1)}</em>` : ''}</div>`; };
    const R0 = now.real, R1 = n.real, kg = (x) => Math.round(mph() ? x * 2.20462 : x), z = (x) => (x > 0 ? Math.round(x * (mph() ? 0.95 : 1) * 10) / 10 : '–'), top = (x) => Math.round(mph() ? (x || 0) * 0.621371 : x || 0);
    el.querySelector('.sh-fig').innerHTML = f('POWER', R0.hp, R1.hp, 'HP') + f('WEIGHT', kg(R0.kg), kg(R1.kg), mph() ? 'LB' : 'KG', true) + f(mph() ? '0–60' : '0–100', z(R0.zeroTo100), z(R1.zeroTo100), 'S', true) + f('TOP', top(R0.topKmh), top(R1.topKmh), mph() ? 'MPH' : 'KM/H');
  };
  return el;
}

const PARTS_ALL = (I) => { const out = new Set(partsFor(I)); for (const w of ['sr20', '2jz', 'ls3', '13b']) for (const q of partsFor(infoFor(I, { swap: 'sw_' + w }))) out.add(q); return [...out]; };

// ---------------------------------------------------------------------------------------------- TUNING
// [career] sliders for what the fitted parts make adjustable (career.js TUNES), saved per car; the bars compare the
// parts' own setup (before) with this tune (after). A change is applied to the car (physics, ride height) on release.
export function tunePage(M) {
  M.view = 'tune';
  const g = M.g, C = g.career, id = g.save.car, car = g.carOf(id), I = car._info || {};
  const { p, head, body } = M.pageShell('TUNING', { clear: true, sub: esc(car.name) });
  p.classList.add('fm-shop', 'fm-tune');
  moneyChip(M, head);
  const left = h('div', 'sh-cats tn-note', body), stage = h('div', 'sh-stage', body), right = h('div', 'sh-right', body);
  const listEl = h('div', 'sh-list tn-list', right), stats = statsCard(M, right);
  const inst = C.installed(id), Jn = infoFor(I, inst), defs = tuneDefaults(inst, car._spec0);
  const rows = TUNES.filter((T) => T.need(inst, Jn));
  left.innerHTML = '<div class="tn-k">SETUP</div>';   // [modshop] no helper text (the user: "stop adding so many little instructions")
  const reset = M.b(left, 'RESET ALL', () => { C.resetTune(id); g.modsChanged(id); M.render(); }, 'tn-reset');
  const base = () => figsFor(g, car, inst, {}), cur = () => figsFor(g, car, inst, C.tuneOf(id));
  const show = () => stats.show(base(), cur());
  let grp = null;
  for (const T of rows) {
    if (T.g !== grp) { grp = T.g; h('div', 'sh-slot', listEl, `<b>${esc(grp)}</b><span></span>`); }
    const max = T.k === 'boost' && (inst.build === 'build1' || inst.build === 'build2') ? T.maxBuilt : T.max;
    const v0 = C.tuneOf(id)[T.k] ?? defs[T.k] ?? T.min;
    const r = h('div', 'st-row tn-row', listEl, `<label>${esc(T.label)}</label>`);
    const val = h('div', 'st-val', r), i = document.createElement('input');
    i.type = 'range'; i.className = 'st-sl'; i.min = T.min; i.max = max; i.step = T.step; i.value = v0; i.dataset.nav = ''; r.appendChild(i);
    const paint = () => { const v = parseFloat(i.value); val.textContent = T.fmt(v); i.style.setProperty('--p', ((v - T.min) / (max - T.min) * 100).toFixed(1) + '%'); r.classList.toggle('chg', Math.abs(v - (defs[T.k] ?? v)) > 1e-6); };
    i.oninput = paint;
    i.onchange = () => { C.setTune(id, T.k, parseFloat(i.value)); g.modsChanged(id); show(); M.sfx('ui'); };
    paint();
  }
  if (!rows.length) h('div', 'sh-none', listEl, 'NOTHING TO ADJUST');
  M.pageKey = (dx, dy) => { const f = M.focusEl; if (dx && f && f.type === 'range') { f.value = clamp(parseFloat(f.value) + dx * parseFloat(f.step), parseFloat(f.min), parseFloat(f.max)); f.oninput(); f.onchange(); return true; } return false; };
  show(); void stage; void reset;
}

// ---------------------------------------------------------------------------------------------- MOD SHOP
// [modshop] the redesigned shop lives in modshop.js (rows of steps with icons, live preview)
export function modShopPage(M) { return msPage(M, { statsCard, figsFor, tunePage, paintShopPage }); }

// ---------------------------------------------------------------------------------------------- PAINT SHOP
export function paintShopPage(M) {
  M.view = 'paint';
  const g = M.g, C = g.career, id = g.save.car, car = g.carOf(id), fac = factoryPaint(car);
  const { p, head, body } = M.pageShell('PAINT SHOP', { clear: true, sub: esc(car.name) });
  p.classList.add('fm-paintshop');
  moneyChip(M, head);
  const stage = h('div', 'sh-stage', body), right = h('div', 'ps-right', body);
  const cur = g.paintOf(id); let sel = { hex: cur.hex, finish: cur.finish, name: '', kind: 'factory' };
  const info = car.paintInfo || [];
  const nameOf = (hex) => { const pi = info.find((x) => String(x.hex).toLowerCase() === String(hex).toLowerCase()); if (pi) return pi.name; const q = PALETTE.find((x) => x[1] === String(hex).toLowerCase()); return q ? q[0] : 'Custom'; };
  const kindOf = (hex) => ((car.paints || []).some((x) => String(x).toLowerCase() === String(hex).toLowerCase()) ? 'factory' : 'custom');
  const finEl = h('div', 'ps-fin', right, '<div class="ps-k">FINISH</div><div class="fm-seg"></div>'), finSeg = finEl.querySelector('.fm-seg');
  const facEl = h('div', 'ps-sec', right, '<div class="ps-k">FACTORY COLORS</div><div class="ps-grid"></div>'), cusEl = h('div', 'ps-sec', right, '<div class="ps-k">CUSTOM COLORS</div><div class="ps-grid"></div>');
  const foot = h('div', 'ps-foot', right, '<div class="ps-sel"><i></i><div><b></b><span></span></div></div><div class="ps-price"></div>');
  const go = M.b(foot, 'APPLY', () => apply(), 'primary big'); if (!ECONOMY_ON) go.style.display = 'none';   // a click sets the paint
  const cost = () => (C.ownsPaint(car, sel.hex, sel.finish) ? 0 : paintCost(id, sel.kind, sel.finish));
  const drawFoot = () => {
    const owned = C.ownsPaint(car, sel.hex, sel.finish), c = cost(), worn = paintKey(sel.hex, sel.finish) === paintKey(g.paintOf(id).hex, g.paintOf(id).finish);
    foot.querySelector('.ps-sel i').style.setProperty('--c', sel.hex);
    foot.querySelector('.ps-sel b').textContent = nameOf(sel.hex).toUpperCase();
    foot.querySelector('.ps-sel span').textContent = String((FINISHES.find((f) => f[0] === sel.finish) || [0, sel.finish])[1] || '').toUpperCase();
    foot.querySelector('.ps-price').innerHTML = !ECONOMY_ON ? '' : worn ? `${CHECK}ON THE CAR` : C.creative ? 'FREE' : owned ? `${CHECK}OWNED` : money(c);
    go.querySelector('span').textContent = worn ? 'ON THE CAR' : C.creative || owned ? 'APPLY' : `BUY ${money(c)}`;
    go.classList.toggle('poor', !C.creative && !owned && C.money < c);
    for (const sw of right.querySelectorAll('.ps-sw')) { sw.classList.toggle('on', sw._hex === sel.hex); sw.classList.toggle('own', ECONOMY_ON && C.ownsPaint(car, sw._hex, sel.finish)); }   // (no money: no OWNED dots)
    for (const b of finSeg.children) b.classList.toggle('on', b._f === sel.finish);
  };
  // [modshop] no hover preview: a click sets the color (or finish) and sprays it on (game.setPaint sweep); with money on, a
  // click previews and APPLY buys as before
  const pick = (hex, finish, kind) => {
    sel = { hex, finish: finish || sel.finish, kind: kind || kindOf(hex) };
    const worn = g.paintOf(id);
    if (!ECONOMY_ON) { if (paintKey(sel.hex, sel.finish) !== paintKey(worn.hex, worn.finish)) { g.setPaint(sel.hex, sel.finish, true); M.sfx('uiSelect'); } }
    else g.previewPaint(sel.hex, sel.finish);
    drawFoot();
  };
  const locked = paintLocked(car);   // [cyb] a bare-metal car (the Cybertruck's stainless): its own finish only, no colors or finishes to choose
  if (locked) { finEl.style.display = 'none'; cusEl.style.display = 'none'; facEl.querySelector('.ps-k').textContent = 'FINISH'; }
  if (!locked) for (const [f, label, add] of FINISHES) {
    const b = h('button', '', finSeg, `${label}${add && !C.creative ? `<small>+${money(paintCost(id, 'custom', f) - paintCost(id, 'custom', 'solid'))}</small>` : ''}`); b._f = f; b.dataset.nav = '';
    b.onclick = (e) => { e.stopPropagation(); M.sfx('ui'); pick(sel.hex, f, sel.kind); };
  }
  const sw = (grid, hex, name, kind, finish) => {
    const b = h('button', 'ps-sw', grid, `<i></i><span>${esc(name)}</span>`); b._hex = String(hex).toLowerCase(); b.style.setProperty('--c', hex); b.dataset.nav = '';
    b.onclick = (e) => { e.stopPropagation(); pick(b._hex, kind === 'factory' && finish ? finish : sel.finish, kind); };
    return b;
  };
  (car.paints || []).forEach((hex) => { const pi = info.find((x) => String(x.hex).toLowerCase() === String(hex).toLowerCase()); sw(facEl.querySelector('.ps-grid'), hex, pi ? pi.name : 'Factory', 'factory', pi && pi.finish); });
  if (!locked) for (const [name, hex] of PALETTE) sw(cusEl.querySelector('.ps-grid'), hex, name, 'custom');
  const apply = () => {
    const worn = g.paintOf(id); if (paintKey(sel.hex, sel.finish) === paintKey(worn.hex, worn.finish)) return;
    const done = () => { g.setPaint(sel.hex, sel.finish); M.sfx('bank'); refreshMoney(M, true); drawFoot(); };
    if (C.creative || C.ownsPaint(car, sel.hex, sel.finish)) { done(); return; }
    const c = cost();
    if (C.money < c) { M.toastModal(`This paint costs <b>${money(c)}</b>. You need <b>${money(c - C.money)}</b> more.`); return; }
    M.confirm('PAINT JOB', `${esc(nameOf(sel.hex))}, ${esc((FINISHES.find((f) => f[0] === sel.finish) || [0, sel.finish])[1]).toLowerCase()}, for <b>${money(c)}</b>?<br><small>Once bought, you can switch back to it for free.</small>`, () => { if (C.buyPaint(car, sel.hex, sel.finish, c)) done(); }, `BUY ${money(c)}`);
  };
  M._leave = () => g.previewPaint(null);
  drawFoot();
  const on = right.querySelector('.ps-sw.on') || right.querySelector('.ps-sw'); if (on) on.dataset.autofocus = '';
  void fac; void stage;
}

// ---------------------------------------------------------------------------------------------- results
/** the EARNINGS card on the results screen (career: the run's pay, counting up; creative: a note) */
export function resultsPay(M, parent, r, before) {
  // [modshop] REP for the run (the money card stays off while the economy is): +n, the level and its bar, LEVEL UP
  if (!ECONOMY_ON) {
    const R = r && r.rep; if (!R || !PROGRESSION_ON || (!R.n && !R.up)) return null;   // (practice maps earn none: no card)
    const el = h('div', 'rs-pay rs-rep' + (R.up ? ' up' : '')); parent.insertBefore(el, before || null);
    el.innerHTML = `<div class="k">${R.up ? 'LEVEL UP' : 'REPUTATION'}</div><div class="tot"><span>THIS RUN</span><b>+${num(R.n)} REP</b></div>
      <div class="bal"><span>LV ${R.level} · ${esc(R.name)}</span><b>${num(R.rep)}${R.hi !== null ? ` / ${num(R.hi)}` : ''}</b></div><div class="rs-repbar"><u style="width:${(R.frac * 100).toFixed(1)}%"></u></div>${R.up ? `<p>New parts unlocked in the MOD SHOP.</p>` : ''}`;
    el.classList.add('done'); return el;
  }
  const P = r && r.pay; if (!P) return null;
  if (P.creative) { const el = h('div', 'rs-pay creative'); parent.insertBefore(el, before || null); el.innerHTML = '<div class="k">CREATIVE MODE</div><p>No money in creative: everything is unlocked.</p>'; return el; }
  const el = h('div', 'rs-pay'); parent.insertBefore(el, before || null);
  el.innerHTML = `<div class="k">EARNINGS</div>${P.lines.length ? P.lines.map(([l, v]) => `<div class="ln"><span>${esc(l)}</span><b>+${money(v)}</b></div>`).join('') : '<div class="ln none"><span>NO LAPS TIMED</span><b>$0</b></div>'}
    <div class="tot"><span>TOTAL</span><b>+${money(P.total)}</b></div><div class="bal"><span>BALANCE</span><b>${money(P.money)}</b></div>`;
  const tot = el.querySelector('.tot b'), bal = el.querySelector('.bal b'), from = P.money - P.total;
  if (P.total > 0 && typeof requestAnimationFrame === 'function' && !document.documentElement.classList.contains('ui-static')) {
    let t0 = 0; const dur = 1300;
    const step = (now) => { if (!el.isConnected) return; if (!t0) t0 = now + 500; const k = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 3);
      tot.textContent = '+' + money(P.total * e); bal.textContent = money(from + P.total * e); if (k < 1) requestAnimationFrame(step); else el.classList.add('done'); };
    requestAnimationFrame(step);
  } else el.classList.add('done');
  return el;
}

// ---------------------------------------------------------------------------------------------- settings
/** Settings → GAME MODE: career / creative, and a cheat-code box */
export function settingsMode(M, box, seg, sec) {
  const g = M.g, C = g.career; if (!C || !ECONOMY_ON) return;   // [uiv2] no CAREER / CREATIVE toggle and no (money) cheat box
  sec('GAME MODE');
  seg('Mode', '', 'mode', [['career', 'CAREER'], ['creative', 'CREATIVE']], 'career', (v) => { g.setMode(v); refreshMoney(M); });
  const r = h('div', 'st-row st-cheat', box, '<label>Cheat code</label>');
  const f = h('div', 'lb-form', r, '<input class="lb-in" type="text" maxlength="16" placeholder="CODE" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-label="Cheat code">');
  const inp = f.querySelector('input'); inp.dataset.nav = '';
  const ok = M.b(f, 'ENTER', () => cheat(), '');
  const cheat = () => {
    const c = String(inp.value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); inp.value = '';
    const res = CHEATS[c] ? CHEATS[c](g) : null;
    M.toastModal(res || 'Nothing happens.'); refreshMoney(M, !!res); g.saveSoon();
  };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); cheat(); } });
  void ok;
}
// career cheats (the user asked for an optional cheat field): money, or every car in the career garage
const CHEATS = {
  PAYDAY: (g) => { g.save.career.money += 100000; return '+$100,000 in your career account.'; },
  MILLIONAIRE: (g) => { g.save.career.money += 1000000; return '+$1,000,000 in your career account.'; },
  FULLGARAGE: (g) => { for (const c of g.carList) g.save.career.owned[c.id] = 1; return 'Every car is now in your career garage.'; },
};
