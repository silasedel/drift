// [modshop] The MOD SHOP: PERFORMANCE and LOOKS as a few rows each (modtiers.js), each row a handful of steps drawn as
// icon tiles; PAINT and TUNE one tap away. Resting on a step (focus or hover) PREVIEWS it: the part goes onto the car, the
// garage camera eases to the area it changes, the stats compare before / after with the gain highlighted, the class badge
// shows the new performance index; a performance step also shows itself where the model allows (the car drops on
// coilovers, the front wheels swing to an angle kit's lock, big brakes put colored calipers in the wheels, a turbo kit's
// intercooler shows through the grille). Choosing a step fits it. Steps above the player's REP level are shown locked
// ("REACH LEVEL n"), previewable but not fittable (career.js PROGRESSION_ON). Keyboard, gamepad and touch: the menus'
// spatial focus (rows left, steps right), Q / E switch PERFORMANCE / LOOKS, T opens TUNE.
import { h, esc } from './pedals.js';
import { MI } from './modicons.js';
import { GROUPS, ROWS, TIER_NAMES, rowOptions, rowCurrent, withOption, perfIndex, perfClass } from '../modtiers.js';
import { PART, PROGRESSION_ON, LEVEL_NAMES, REP_LEVELS } from '../career.js';
import { visualSig } from '../carmods.js';

/** the REP chip (level, bar, REP to the next level), for the garage and shop heads; null with progression off */
export function repChip(M, parent) {
  const C = M.g.career; if (!C || !PROGRESSION_ON) return null;
  const L = C.level, el = h('div', 'ms-rep', parent);
  el.innerHTML = `<b>LV ${L.level}</b><span>${esc(L.name)}</span><i><u style="width:${(L.frac * 100).toFixed(1)}%"></u></i><em>${L.hi === null ? `${L.rep.toLocaleString('en-US')} REP` : `${L.rep.toLocaleString('en-US')} / ${L.hi.toLocaleString('en-US')} REP`}</em>`;
  el.title = L.hi === null ? 'Top level reached' : `${(L.hi - L.rep).toLocaleString('en-US')} REP to ${LEVEL_NAMES[L.level]}: drift, set lap times, win medals and beat your bests`;
  return el;
}
const pips = (n) => (n ? `<span class="ms-pips">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>` : '');

export function modShopPage(M, { statsCard, figsFor, tunePage, paintShopPage }) {
  M.view = 'shop';
  const g = M.g, C = g.career, id = g.save.car, car = g.carOf(id), I = car._info || {};
  const { p, head, body } = M.pageShell('MOD SHOP', { clear: true });
  p.classList.add('fm-shop', 'ms-shop');
  const tabsEl = h('div', 'ms-tabs', head); head.insertBefore(tabsEl, head.querySelector('.fm-spacer'));
  M.keyhint(head, [['Q E', 'SECTION'], ['ENTER', 'FIT'], ['T', 'TUNE']]);
  const left = h('div', 'ms-rows', body), stage = h('div', 'sh-stage', body), right = h('div', 'ms-panel', body);
  // the build strip: the car, its performance class (live while previewing) and the REP level
  const bar = h('div', 'ms-build', right, `<span class="car">${esc(car.name)}</span>`), piEl = h('div', 'ms-pi', bar); repChip(M, bar);
  const ph = h('div', 'ms-ph', right), optsEl = h('div', 'ms-opts', right), note = h('div', 'ms-note', right), stats = statsCard(M, right);
  void stage;
  const inst = () => ({ ...C.installed(id) });
  const now = () => figsFor(g, car, inst());
  const visible = (gr) => gr.sections.map(([n, rows]) => [n, rows.filter((r) => rowOptions(r, car, I, inst()).length)]).filter(([, rows]) => rows.length);
  const groups = GROUPS.filter((gr) => visible(gr).length);
  let tab = groups.find((x) => x.id === M._msTab) || groups[0], row = null;

  // ---- the tabs: PERFORMANCE / LOOKS in place, PAINT and TUNE open their pages
  const TABS = [...groups.map((x) => [x.id, x.name, x.id === 'perf' ? 'engine' : 'wingGT']), ['paint', 'PAINT', 'paint'], ['tune', 'TUNE', 'tune']];
  const tabBtns = TABS.map(([k, n, ic]) => {
    const b = M.b(tabsEl, `<i class="ic">${MI(ic)}</i>${n}`, () => { if (k === 'paint') M.push(() => paintShopPage(M)); else if (k === 'tune') M.push(() => tunePage(M)); else setTab(groups.find((x) => x.id === k)); }, 'ms-tab');
    b.dataset.tab = k; return b;
  });

  // ---- preview: the car wears the candidate, the camera frames it, the stats and the class compare
  let camT = 0;
  const frame = (where) => { clearTimeout(camT); camT = setTimeout(() => { g.cam.focus = where || null; }, where ? 0 : 350); };
  const showPI = (a, b) => {
    const p0 = perfIndex(a.stats), c0 = perfClass(p0);
    let html = `<span class="k">CLASS</span><b style="--c:${c0.color}">${c0.letter}</b><em>${p0}</em>`;
    if (b) { const p1 = perfIndex(b.stats), c1 = perfClass(p1), d = p1 - p0; if (d) html += `<i class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}</i><b style="--c:${c1.color}">${c1.letter}</b><em class="${d > 0 ? 'up' : 'dn'}">${p1}</em>`; }
    piEl.innerHTML = html;
  };
  const cue = (cand) => {   // performance steps that can show on the car
    const angle = cand && PART[cand.angle];
    g.previewSteer = angle ? -(angle.fx.lock || 48) * Math.PI / 180 * 0.92 : null;
  };
  let sig0 = '';
  const preview = (opt) => {
    const c0 = inst(), f0 = now();
    if (!opt || !row) { stats.show(f0); showPI(f0); cue(null); try { g.dress(g.model, car); sig0 = visualSig(g.model); } catch (e) { /* */ } seen(null); return; }
    const c1 = withOption(row, c0, opt), f1 = figsFor(g, car, c1);
    stats.show(f0, f1); showPI(f0, f1);
    try { if (g.model && g.modelId === id) g.dress(g.model, car, c1); } catch (e) { /* */ }
    cue(c1); frame(ROWS[row].cam);
    // [modshop] a step that changes nothing you can see on this car says so (it still does what it does)
    seen(!opt.stock && !g.previewSteer && g.model && visualSig(g.model) === sig0 ? opt : null);
  };
  const seen = (opt) => { for (const el of optsEl.querySelectorAll('.ms-opt')) el.classList.toggle('novis', !!opt && el.dataset.opt === opt.id); const nv = optsEl.querySelector('.ms-novis'); if (nv) nv.remove(); if (opt) h('div', 'ms-novis', optsEl, 'No visible change on this car'); };

  // ---- the rows (left) and the steps of the chosen row (right)
  const rowEls = {};
  const drawRows = () => {
    left.innerHTML = ''; const ins = inst();
    for (const [sec, rows] of visible(tab)) {
      h('div', 'ms-sec', left, `<b>${esc(sec)}</b><i></i>`);
      for (const r of rows) {
        const R = ROWS[r], opts = rowOptions(r, car, I, ins), cur = rowCurrent(r, opts, ins);
        const label = cur.exact ? (cur.opt.stock ? 'STOCK' : cur.opt.name) : 'YOUR BUILD';
        const el = h('button', 'ms-row' + (r === row ? ' on' : '') + (cur.opt.stock && cur.exact ? ' stock' : ''), left,
          `<i class="ic">${MI(cur.exact && !cur.opt.stock ? cur.opt.icon : R.icon, cur.exact ? cur.opt.color : null)}</i><span class="nm">${esc(R.name)}</span><span class="cur">${esc(label)}</span>${pips(cur.exact ? cur.opt.pips || (cur.opt.stock ? 0 : 0) : 0)}`);
        el.dataset.nav = ''; el.dataset.row = r; el._key = 'row:' + r; rowEls[r] = el;
        el._onFocus = () => { if (row !== r) setRow(r, false); frame(ROWS[r].cam); };
        el.onclick = (e) => { e.stopPropagation(); setRow(r, true); };
      }
    }
  };
  const drawOpts = () => {
    optsEl.innerHTML = ''; if (!row) return;
    const R = ROWS[row], ins = inst(), opts = rowOptions(row, car, I, ins), cur = rowCurrent(row, opts, ins);
    ph.innerHTML = `<i class="ic">${MI(R.icon)}</i><div><b>${esc(R.name)}</b><span>${R.look ? 'Rest on a choice to see it on the car' : 'Rest on a step to compare, choose it to fit'}</span></div>`;
    note.textContent = ''; stats.style.display = R.look ? 'none' : '';   // the looks: the car is the comparison (the class badge still moves)
    if (!cur.exact && cur.mine.length) note.innerHTML = `<b>YOUR BUILD</b> ${cur.mine.map((q) => esc((PART[q] || {}).name || q)).join(' · ')}`;
    optsEl.classList.toggle('swatches', !!opts.some((o) => o.color));
    for (const o of opts) {
      const on = cur.exact && cur.opt === o, lock = !on && !o.stock && !C.unlocked(o.tier);
      const lv = Math.max(1, o.tier || 0);
      const el = h('button', 'ms-opt' + (on ? ' on' : '') + (lock ? ' lock' : '') + (o.stock ? ' stock' : ''), optsEl,
        `<i class="ic">${MI(o.stock ? R.icon : o.icon, o.color)}</i><div class="tx"><b>${esc(o.name)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ''}</div>`
        + `<em class="st">${on ? MI('check') + 'FITTED' : lock ? MI('lock') + `LEVEL ${lv} · ${LEVEL_NAMES[lv - 1]}` : o.stock || R.look ? '' : esc(TIER_NAMES[o.tier] || '')}</em>${pips(o.pips || 0)}`
        + (R.sound && !o.stock && !I.ev ? `<span class="ms-hear" title="Hear it">${MI('speaker')}</span>` : ''));
      el.dataset.nav = ''; el.dataset.opt = o.id; el._key = row + ':' + o.id;
      el._onFocus = () => preview(on ? null : o);
      el.addEventListener('pointerenter', () => { if (M.focusEl !== el) preview(on ? null : o); });
      el.onclick = (e) => {
        e.stopPropagation();
        if (e.target.closest && e.target.closest('.ms-hear')) { g.previewRev(withOption(row, inst(), o)); return; }
        if (on) return;
        if (lock) { M.sfx('uiBack'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); M.toastModal(`<b>${esc(o.name)}</b> unlocks at <b>LEVEL ${lv} · ${LEVEL_NAMES[lv - 1]}</b> (${REP_LEVELS[lv - 1].toLocaleString('en-US')} REP).<br><small>Earn REP by drifting, setting lap times, winning medals and beating your bests.</small>`); return; }
        fitOpt(o);
      };
    }
  };
  const fitOpt = (o) => {
    for (const s of ROWS[row].slots) C.remove(id, s);
    for (const q of o.parts) C.install(id, q, I);
    g.modsChanged(id); M.sfx('uiSelect');
    const keep = row; drawRows(); drawOpts(); setRow(keep, false);
    const it = optsEl.querySelector(`[data-opt="${o.id}"]`); if (it) M.setFocus(it, false);
    preview(null); frame(ROWS[row].cam);
  };
  const setRow = (r, focusIn) => {
    row = r; M._msRow = r;
    for (const [k, el] of Object.entries(rowEls)) el.classList.toggle('on', k === r);
    drawOpts();
    if (focusIn) { const t = optsEl.querySelector('.ms-opt.on') || optsEl.querySelector('.ms-opt'); if (t) M.setFocus(t, true); }
  };
  const setTab = (t) => {
    if (!t) return; tab = t; M._msTab = t.id;
    tabBtns.forEach((b) => b.classList.toggle('on', b.dataset.tab === t.id));
    drawRows();
    const rows = visible(t).flatMap(([, rs]) => rs), r = rows.includes(M._msRow) ? M._msRow : rows[0];
    setRow(r, false); const el = rowEls[r]; if (el) M.setFocus(el, true);
    preview(null);
  };
  M.pageKey = (dx, dy, force) => { if (!force) return false; const i = groups.indexOf(tab); setTab(groups[(i + dx + groups.length) % groups.length]); M.sfx('ui'); return true; };
  M.pageAlt = null; M.pageTune = () => M.push(() => tunePage(M));
  // [modshop] the car centered in the free space between the rows and the panel (desktop; a narrow screen keeps it centered)
  const shift = () => { const a = left.getBoundingClientRect(), b2 = right.getBoundingClientRect(); g.cam.viewShift = innerWidth > 900 && b2.left > a.right ? ((a.right + b2.left) / 2 - innerWidth / 2) / innerWidth : 0; };
  requestAnimationFrame(shift); addEventListener('resize', shift);
  M._leave = () => { removeEventListener('resize', shift); g.cam.viewShift = 0; clearTimeout(camT); g.cam.focus = null; g.previewSteer = null; try { g.dress(g.model, car); } catch (e) { /* */ } };
  if (!groups.length) { h('div', 'sh-none', optsEl, 'This is a race car, built to its rules: nothing to fit. Paint it in the paint shop.'); showPI(now()); return; }
  setTab(tab);
  const first = rowEls[row]; if (first) first.dataset.autofocus = '';
}
