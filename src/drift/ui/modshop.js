// [modshop] The MOD SHOP: PERFORMANCE and LOOKS as a few rows each (modtiers.js), each row a handful of steps drawn as
// icon tiles; PAINT and TUNE one tap away. Resting on a step (focus or hover) PREVIEWS it: the part goes onto the car, the
// garage camera eases to the area it changes, the stats compare before / after with the gain highlighted, the class badge
// shows the new performance index; a performance step also shows itself where the model allows (the car drops on
// coilovers, the front wheels swing to an angle kit's lock, big brakes put colored calipers in the wheels, a turbo kit's
// intercooler shows through the grille). Choosing a step fits it; every step is open (no levels). Only the essentials are
// written: the part's name, its icon, the stat change (the user: no helper sentences, no class or level). Keyboard, gamepad
// and touch: the menus' spatial focus (rows left, steps right), Q / E switch PERFORMANCE / LOOKS, T opens TUNE.
import { h, esc } from './pedals.js';
import { MI } from './modicons.js';
import { GROUPS, ROWS, rowOptions, rowCurrent, withOption } from '../modtiers.js';
import { PART } from '../career.js';
import { rimThumbs, loadRim } from '../carmods.js';
const pips = (n) => (n ? `<span class="ms-pips">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>` : '');

export function modShopPage(M, { statsCard, figsFor, tunePage, paintShopPage }) {
  M.view = 'shop';
  const g = M.g, C = g.career, id = g.save.car, car = g.carOf(id), I = car._info || {};
  const { p, head, body } = M.pageShell('MOD SHOP', { clear: true });
  p.classList.add('fm-shop', 'ms-shop');
  const tabsEl = h('div', 'ms-tabs', head); head.insertBefore(tabsEl, head.querySelector('.fm-spacer'));
  const left = h('div', 'ms-rows', body), stage = h('div', 'sh-stage', body), right = h('div', 'ms-panel', body);
  // the build strip: the car's name (the rating bars below are the comparison; no class, no level)
  h('div', 'ms-build', right, `<span class="car">${esc(car.name)}</span>`);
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
  const cue = (cand) => {   // performance steps that can show on the car
    const angle = cand && PART[cand.angle];
    g.previewSteer = angle ? -(angle.fx.lock || 48) * Math.PI / 180 * 0.92 : null;
  };
  const preview = (opt) => {
    const c0 = inst(), f0 = now();
    if (!opt || !row) { stats.show(f0); cue(null); try { g.dress(g.model, car); } catch (e) { /* */ } return; }
    const c1 = withOption(row, c0, opt), f1 = figsFor(g, car, c1);
    stats.show(f0, f1);
    try { if (g.model && g.modelId === id) g.dress(g.model, car, c1); } catch (e) { /* */ }
    cue(c1); frame(ROWS[row].cam);
  };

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
    ph.innerHTML = `<i class="ic">${MI(R.icon)}</i><div><b>${esc(R.name)}</b></div>`;
    note.textContent = ''; stats.style.display = R.look ? 'none' : '';   // the looks: the car is the comparison
    if (!cur.exact && cur.mine.length) note.innerHTML = `<b>YOUR BUILD</b> ${cur.mine.map((q) => esc((PART[q] || {}).name || q)).join(' · ')}`;
    optsEl.classList.toggle('swatches', !!opts.some((o) => o.color)); optsEl.classList.toggle('wheels', row === 'wheels');
    for (const o of opts) {
      const on = cur.exact && cur.opt === o;
      const el = h('button', 'ms-opt' + (on ? ' on' : '') + (o.stock ? ' stock' : ''), optsEl,
        `<i class="ic">${MI(o.stock ? R.icon : o.icon, o.color)}</i><div class="tx"><b>${esc(o.name)}</b></div>`
        + `<em class="st">${on ? MI('check') + 'FITTED' : ''}</em>${pips(o.pips || 0)}`
        + (R.sound && !o.stock && !I.ev ? `<span class="ms-hear" title="Hear it">${MI('speaker')}</span>` : ''));
      el.dataset.nav = ''; el.dataset.opt = o.id; el._key = row + ':' + o.id;
      el._onFocus = () => preview(on ? null : o);
      el.addEventListener('pointerenter', () => { if (M.focusEl !== el) preview(on ? null : o); });
      el.onclick = (e) => {
        e.stopPropagation();
        if (e.target.closest && e.target.closest('.ms-hear')) { g.previewRev(withOption(row, inst(), o)); return; }
        if (on) return;
        fitOpt(o);
      };
    }
    if (row === 'wheels') wheelTiles(opts);
  };
  // [modshop] the WHEELS tiles: each wheel as it will look (carmods.js rimThumbs: rendered once per car and option, cached)
  const wheelTiles = (opts) => {
    const thumbs = M._rimThumbs || (M._rimThumbs = {}), k = (o) => id + ':' + o.id;
    const fill = () => { for (const o of opts) { const u = thumbs[k(o)], el = optsEl.querySelector(`[data-opt="${o.id}"] .ic`); if (u && el) el.innerHTML = `<img alt="" src="${u}">`; } };
    const need = opts.filter((o) => !thumbs[k(o)]); if (!need.length) { fill(); return; }
    loadRim('5spoke').catch(() => null).then(() => {
      if (row !== 'wheels' || !g.model || g.modelId !== id || !g.renderer || !g.renderer.gl) return;
      const looks = need.map((o) => { const f = (o.parts[0] && PART[o.parts[0]] && PART[o.parts[0]].fx) || {}; return { rim: f.rim || null, kind: f.rimModel || null }; });
      let urls = []; try { urls = rimThumbs(g.renderer.gl, g.model, looks, g.garageEnv ? g.garageEnv() : null); } catch (e) { console.warn('[modshop] wheel tiles', e); }
      need.forEach((o, i) => { if (urls[i]) thumbs[k(o)] = urls[i]; }); fill();
    });
  };
  const fitOpt = (o) => {
    for (const s of ROWS[row].slots) C.remove(id, s);
    for (const q of o.parts) C.install(id, q, I);
    g.modsChanged(id); M.sfx('uiSelect');
    if (row === 'exhaust' && !I.ev) g.previewRev(inst());   // [modshop] a new exhaust: hear it straight away (the build's exhaust level, career.js exhaustOf)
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
  if (!groups.length) { h('div', 'sh-none', optsEl, 'NOTHING TO FIT'); stats.show(now()); return; }
  setTab(tab);
  const first = rowEls[row]; if (first) first.dataset.autofocus = '';
}
