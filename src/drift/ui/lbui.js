// DRIFT WORLD — leaderboard UI: the name entry + top 5 on the results screen, and the LEADERBOARDS page (a tab per map,
// top 10). Built with the menus' own helpers so keyboard / gamepad / touch focus works the same as everywhere else.
// Network trouble never blocks anything: the board just reads "Leaderboard offline".
import './leaderboard.css';
import { h, esc, num, artImg, ART_BASE } from './pedals.js';
import { leaderboard as lb, isLapMap, lapBoard, lapToScore, scoreToLap, fmtLap } from '../leaderboard.js';
import { cleanName, NAME_MAX } from '../namefilter.js';

const TOP_RESULTS = 10, TOP_PAGE = 10;
const OFFLINE = 'Leaderboard offline';
// [lbp] places 1-3 wear the game's medal art (small WebP cut from medal_<x>.png); every board always lists all 10 places
const MEDALS = ['gold', 'silver', 'bronze'];
const medalHtml = (i, cls) => `<i class="${cls} ${MEDALS[i]}" title="#${i + 1}"><img src="${ART_BASE}medal_${MEDALS[i]}_sm.webp" alt="#${i + 1}" draggable="false"></i>`;
const pad10 = (list, n) => { const out = list.slice(0, n); while (out.length < n) out.push(null); return out; };
const where = () => (lb.label ? ' · ' + lb.label : '');   // [lb2] '' online; THIS DEVICE / SAVED COPY otherwise
const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();   // [lb2] a player is one name, any case
const dateOf = (iso) => { const t = Date.parse(iso); if (!t) return ''; const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
const carNameOf = (M, id) => { const c = M.cars().find((x) => x.id === id); return c ? c.name : String(id || ''); };
// [lbcar] a run's car on the boards: its plain name (the chassis code and build notes in brackets left out, also from rows
// already posted), then (modded) when any part or tune is fitted. Stored in 40 characters: a long name ends on a whole word.
const MOD = ' (modded)', plain = (c) => { const s = String(c || ''), m = s.endsWith(MOD), n = (m ? s.slice(0, -MOD.length) : s).replace(/\s*\([^)]*(\)|$)/g, '').trim(); return n && m ? n + MOD : n; };
const runCar = (M, id, modded) => { let n = id ? plain(carNameOf(M, id)) : ''; const max = modded ? 40 - MOD.length : 40; if (n.length > max) n = n.slice(0, max + 1).replace(/\s+\S*$/, ''); return n && modded ? n + MOD : n; };
const carHtml = (c) => esc(plain(c)).replace(/ \(modded\)$/, ' <u>(modded)</u>');
// [lb3] a run's time: m:ss (the board ranks by score; the time sits beside it, quieter)
const fmtRun = (t) => { t = Number(t); if (!(t > 0)) return ''; const m = Math.floor(t / 60), s = Math.floor(t - m * 60); return `${m}:${s < 10 ? '0' : ''}${s}`; };
const refocus = (M) => { if (!M.focusEl || !M.focusEl.isConnected) M.focusAuto(); };

/** [lbmp] a lobby race's results show the race table, not the board: post the run to the public board anyway (named
 * players only, once per run), so every player's scores reach it */
export function postRun(M, r) {
  if (!r || !r.map || r._lbSent || r.practice || r.map === 'lot' || (M.maps().find((m) => m.id === r.map) || {}).practice) return;
  const c = cleanName(lb.lastName()); if (!c.ok) return;
  const row = r.lapMode ? (r.bestLap > 0 ? { map: lapBoard(r.map), score: lapToScore(r.bestLap) } : null) : r.score > 0 ? { map: r.map, score: Math.round(r.score) } : null;
  if (!row) return;
  r._lbSent = true;
  lb.submit({ ...row, name: c.name, car: runCar(M, r.car, r.modded), time: r.lapMode ? 0 : r.time }).catch(() => { r._lbSent = false; });
}

/** results screen: fetch the map's top 5; if the run places, ask for a name, then show the board with the player's row lit */
export function resultsBoard(M, panel, r, before) {
  if (!r || !r.map || r.practice || r.map === 'lot' || (M.maps().find((m) => m.id === r.map) || {}).practice) return;   // practice maps keep no scores
  // [lap] circuits post the best lap to their own board ('<map>_lap'): the time rides as a score (higher = faster), shown as a time
  if (r.lapMode) { if (!(r.bestLap > 0)) return; r = r._lapR || (r._lapR = Object.assign(Object.create(r), { map: lapBoard(r.map), score: lapToScore(r.bestLap) })); }
  else if (!(r.score > 0)) return;
  const val = (v) => (r.lapMode ? fmtLap(scoreToLap(v)) : num(v));
  // [lbp] the results screen's LEADERBOARD column (left of the score): top 10, medals for 1-3, the player's own rows lightly
  // tinted, this run's row lit in the accent red. A run outside the top 10 gets its own row under a gap.
  const box = h('div', 'rs-lbp');
  panel.insertBefore(box, before || null); panel.classList.add('has-lb');
  const me = () => cleanName(lb.lastName()).name;
  const head = () => `<div class="lbp-h">LEADERBOARD${where() ? `<em>${where().replace(' · ', '')}</em>` : ''}</div>`;
  const note = (t) => { box.innerHTML = head() + `<span class="lb-note">${esc(t)}</span>`; refocus(M); };
  const rowHtml = (row, i, cls) => `<div class="lbp-r${cls ? ' ' + cls : ''}${row ? '' : ' empty'}"${row && row.car ? ` title="${esc(plain(row.car) + (dateOf(row.created_at) ? ' · ' + dateOf(row.created_at) : ''))}"` : ''}>${i < 3 ? medalHtml(i, 'lbp-m') : `<em>${i + 1}</em>`}<span>${row ? esc(row.name) : '—'}${row && row.car ? `<small>${carHtml(row.car)}</small>` : ''}</span><i class="lbp-t">${row && !r.lapMode ? fmtRun(row.time) : ''}</i><b>${row ? val(row.score) : ''}</b></div>`;
  const rowsHtml = (list, mine) => pad10(list, TOP_RESULTS).map((row, i) => rowHtml(row, i, !row ? '' : i === mine ? 'new' : same(row.name, me()) ? 'mine' : '')).join('');
  const board = (list, mine = -1) => {
    if (!box.isConnected) return;
    box.innerHTML = head() + rowsHtml(list, mine);
    refocus(M);
  };
  const RANKED = 50;
  const ranked = (list, rank, mine) => {
    if (!box.isConnected) return;
    // [lbr] a run the board doesn't list (not the player's best: each player shows once) is slotted in where its score
    // falls, as its own lit row; only past 10th place does it sit under the gap, with that real place
    let L = list, at = mine;
    if (at < 0) {
      const sc = Math.round(r.score), row = { name: lb.lastName() || 'YOU', score: sc, car: runCar(M, r.car, r.modded), created_at: '', time: r.time };
      at = list.findIndex((x) => x.score < sc); if (at < 0) at = list.length;
      L = [...list.slice(0, at), row, ...list.slice(at)];
    }
    const you = at >= TOP_RESULTS ? `<div class="lbp-gap"></div><div class="lbp-r new"><em>${at + 1 > RANKED ? '—' : at + 1}</em><span>${esc(L[at].name)}${L[at].car ? `<small>${carHtml(L[at].car)}</small>` : ''}</span><i class="lbp-t">${r.lapMode ? '' : fmtRun(L[at].time)}</i><b>${val(L[at].score)}</b></div>` : '';
    box.innerHTML = head() + rowsHtml(L, at < TOP_RESULTS ? at : -1) + you;
    refocus(M);
  };
  const auto = async () => {
    if (r._lb) { ranked(r._lb.list, r._lb.rank, r._lb.mine); return; }
    note('POSTING YOUR RUN…');
    let list = [];
    try { list = await lb.top(r.map, RANKED); } catch (e) { note(OFFLINE); return; }
    const score = Math.round(r.score), name = cleanName(lb.lastName()).name, rank = list.filter((x) => x.score > score).length + 1;   // [lb4] every run ranks, the player's own others too
    if (rank <= RANKED && !r._lbSent) {
      r._lbSent = true;
      try { await lb.submit({ map: r.map, name, score, car: runCar(M, r.car, r.modded), time: r.lapMode ? 0 : r.time }); list = (await lb.top(r.map, RANKED).catch(() => null)) || [...list, { name, score, car: runCar(M, r.car, r.modded) }].sort((a, b) => b.score - a.score); }
      catch (e) { r._lbSent = false; }
    }
    const mine = list.findIndex((x) => same(x.name, name) && x.score === score);
    r._lbNotBest = false;   // [lb4] every run is on the board
    const achieved = r._lbNotBest ? '' : rank === 1 ? 'NEW #1 ON THIS MAP' : rank <= 5 ? 'TOP 5' : rank <= 10 ? 'TOP 10' : r.isBest ? 'NEW PERSONAL BEST' : '';
    r._lb = { list, rank, mine, achieved };
    ranked(list, rank, mine);
  };
  { const nm = cleanName(lb.lastName()), b = !r.lapMode && M.g && M.g.save && M.g.save.bests && M.g.save.bests[r.map];   // [lbm] the personal best is on the board too
    if (nm.ok && b && b.score > 0 && Math.round(b.score) !== Math.round(r.score)) lb.seed(r.map, nm.name, b.score, runCar(M, b.car, b.modded)); }
  if (cleanName(lb.lastName()).ok) { auto(); return; }
  if (r._lb) { board(r._lb.list, r._lb.mine); return; }   // results shown again for the same run
  note('LOADING…');
  lb.top(r.map, TOP_RESULTS).then((list) => {
    if (!box.isConnected) return;
    if (r._lbSent || !lb.places(list, r.score, TOP_RESULTS)) board(list);
    else entry(list);
  }).catch(() => note(OFFLINE));

  function entry(list) {
    const rank = list.filter((x) => x.score >= r.score).length + 1;
    box.innerHTML = head();
    const form = h('div', 'lb-form', box);
    const input = h('input', 'lb-in', form);
    Object.assign(input, { type: 'text', maxLength: NAME_MAX, value: lb.lastName(), placeholder: 'YOUR NAME', autocomplete: 'off', spellcheck: false });
    input.setAttribute('autocapitalize', 'characters'); input.setAttribute('aria-label', 'Name for the leaderboard');
    input.dataset.nav = '';
    input._onFocus = () => { if (document.activeElement !== input) input.focus(); };
    const send = M.b(form, 'SUBMIT', () => go());
    const skip = M.b(form, 'SKIP', () => { r._lbSent = 'skipped'; r._lb = { list, mine: -1 }; board(list); });
    const err = h('span', 'lb-err', form);
    input.addEventListener('input', () => { const v = input.value.replace(/[^A-Za-z0-9 _-]/g, ''); if (v !== input.value) input.value = v; err.textContent = ''; });
    input.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); e.stopPropagation(); go(); } else if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); skip.click(); }
    });
    // [lead] a known driver name submits on its own: no SUBMIT click (the name was asked for once, on first launch)
    if (cleanName(lb.lastName()).ok) { form.style.display = 'none'; go(); return; }
    if (!M.g.isTouch) { M.setFocus(input, false); input.focus(); input.select(); }   // desktop: type straight away (touch would pop the keyboard)

    async function go() {
      if (r._lbSent) return;   // one submit per finished run
      const c = cleanName(input.value);
      if (!c.ok) { err.textContent = c.reason; input.focus(); return; }
      if (await lb.nameTaken(c.name)) { err.textContent = 'THAT NAME IS TAKEN. PICK ANOTHER.'; input.focus(); return; }   // [names]
      r._lbSent = true; send.disabled = skip.disabled = input.disabled = true; err.textContent = 'SENDING…';
      lb.rememberName(c.name);
      const row = { map: r.map, name: c.name, score: Math.round(r.score), car: runCar(M, r.car, r.modded) };
      try { await lb.submit(row); } catch (e) {
        r._lbSent = false; send.disabled = skip.disabled = input.disabled = false; form.style.display = '';   // auto-submit failed: show the form so it can be retried
        err.textContent = /HTTP|fetch|network|abort|Failed/i.test(String(e && e.message)) ? OFFLINE : String((e && e.message) || OFFLINE);
        return;
      }
      let fresh = null;
      try { fresh = await lb.top(r.map, TOP_RESULTS); } catch (e) { /* show our own copy below */ }
      if (!fresh) fresh = [...list, { ...row, created_at: '~' }].sort((a, b) => b.score - a.score).slice(0, TOP_RESULTS);
      const mine = fresh.findIndex((x) => same(x.name, row.name) && x.score === row.score);
      r._lb = { list: fresh, mine };
      board(fresh, mine);
    }
  }
}

/** main menu → LEADERBOARDS: a tab per map (not the lot), top 10 with rank, name and score (lap time on circuits) */
export function boardsPage(M) {
  M.view = 'leaderboards';
  const { body } = M.pageShell('LEADERBOARDS', { sub: `TOP ${TOP_PAGE}${where()}` });
  const wrap = h('div', 'lb-page', body);
  const tabs = h('div', 'fm-seg wide', wrap), card = h('div', 'fm-card lb-card', wrap);
  const maps = (M.selectableMaps ? M.selectableMaps() : M.maps()).filter((m) => m.id !== 'lot' && !m.practice);   // [ui] practice maps have no board; [lb] nor do maps players cannot pick (the Ring)
  if (!maps.length) { card.innerHTML = '<div class="lb-note">No maps</div>'; return; }
  const me = lb.lastName();
  let cur = (maps.find((m) => m.id === (M.g.save && M.g.save.map)) || maps[0]).id, token = 0;
  const show = (id) => {
    cur = id; const t = ++token, m = maps.find((x) => x.id === id);
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === id));
    const lap = isLapMap(m);   // [lap] circuits: fastest laps, lowest time first
    card.innerHTML = `<div class="fm-card-h"><b>${esc(m.name)}</b><span>${esc(m.difficulty || '')}${m.loop ? (m.laps ? ` · ${m.laps} LAPS` : ' · BEST LAP') : ''}</span></div><div class="lb-note">LOADING…</div>`;
    lb.top(lap ? lapBoard(id) : id, TOP_PAGE).then((list) => {
      if (t !== token || !card.isConnected) return;
      const rows = pad10(list, TOP_PAGE).map((row, i) => `<div class="lb-row${row && me && same(row.name, me) ? ' me' : ''}${row ? '' : ' empty'}">${i < 3 ? medalHtml(i, 'lb-m') : `<em>${i + 1}</em>`}<span class="n">${row ? esc(row.name) : '—'}</span><span class="c">${row ? carHtml(row.car) : ''}</span><span class="d">${row ? esc(dateOf(row.created_at)) : ''}</span><span class="t">${row && !lap ? fmtRun(row.time) : ''}</span><b>${!row ? '' : lap ? fmtLap(scoreToLap(row.score)) : num(row.score)}</b></div>`).join('');
      card.querySelector('.lb-note').outerHTML = `<div class="lb-table"><div class="lb-row hd"><em>#</em><span class="n">NAME</span><span class="c">CAR</span><span class="d">DATE</span><span class="t">${lap ? '' : 'TIME'}</span><b>${lap ? 'LAP TIME' : 'SCORE'}</b></div>${rows}</div>`;   // all 10 places, empty ones dimmed
    }).catch(() => { if (t === token && card.isConnected) card.querySelector('.lb-note').textContent = OFFLINE; });
  };
  for (const m of maps) {
    const b = h('button', '', tabs, esc(m.name)); b.dataset.nav = ''; b.dataset.m = m.id;
    if (m.id === cur) b.dataset.autofocus = '';
    b.onclick = (e) => { e.stopPropagation(); M.sfx('ui'); show(m.id); };
  }
  M.pageKey = (dx, dy, force) => {   // Q / E and the bumpers flip tabs
    if (!force || !dx) return false;
    const i = maps.findIndex((m) => m.id === cur), n = maps[(i + dx + maps.length) % maps.length];
    show(n.id); const b = tabs.querySelector(`[data-m="${n.id}"]`); if (b) M.setFocus(b, true);
    return true;
  };
  show(cur);
}
