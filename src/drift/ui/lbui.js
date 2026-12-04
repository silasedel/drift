// DRIFT WORLD — leaderboard UI: the name entry + top 5 on the results screen, and the LEADERBOARDS page (a tab per map,
// top 10). Built with the menus' own helpers so keyboard / gamepad / touch focus works the same as everywhere else.
// Network trouble never blocks anything: the board just reads "Leaderboard offline".
import './leaderboard.css';
import { h, esc, num, artImg } from './pedals.js';
import { leaderboard as lb, isLapMap, lapBoard, lapToScore, scoreToLap, fmtLap } from '../leaderboard.js';
import { cleanName, NAME_MAX } from '../namefilter.js';

const TOP_RESULTS = 5, TOP_PAGE = 10;
const OFFLINE = 'Leaderboard offline';
const where = () => (lb.online ? '' : ' · THIS DEVICE');
const carNameOf = (M, id) => { const c = M.cars().find((x) => x.id === id); return c ? c.name : String(id || ''); };
const refocus = (M) => { if (!M.focusEl || !M.focusEl.isConnected) M.focusAuto(); };

/** results screen: fetch the map's top 5; if the run places, ask for a name, then show the board with the player's row lit */
export function resultsBoard(M, panel, r, before) {
  if (!r || !r.map || r.practice || r.map === 'lot' || (M.maps().find((m) => m.id === r.map) || {}).practice) return;   // practice maps keep no scores
  // [lap] circuits post the best lap to their own board ('<map>_lap'): the time rides as a score (higher = faster), shown as a time
  if (r.lapMode) { if (!(r.bestLap > 0)) return; r = r._lapR || (r._lapR = Object.assign(Object.create(r), { map: lapBoard(r.map), score: lapToScore(r.bestLap) })); }
  else if (!(r.score > 0)) return;
  const val = (v) => (r.lapMode ? fmtLap(scoreToLap(v)) : num(v));
  const box = h('div', 'rs-cars lb-res');
  panel.insertBefore(box, before || null);
  const head = (k) => `<span class="k">${k}${where()}</span>`;
  const note = (t) => { box.innerHTML = head('LEADERBOARD') + `<span class="lb-note">${esc(t)}</span>`; refocus(M); };
  const board = (list, mine = -1) => {
    if (!box.isConnected) return;
    box.innerHTML = head('TOP 5') + (list.length ? list.map((row, i) => `<div class="${i === mine ? 'me' : ''}"><em>${i + 1}</em><span>${esc(row.name)}</span><b>${val(row.score)}</b></div>`).join('') : '<span class="lb-note">No scores yet</span>');
    goldMedal(mine === 0);
    refocus(M);
  };
  // [lead] a known driver never sees a form: the run is submitted on its own and the box shows where it ranks, with a
  // small callout for anything achieved (#1, top 5, top 10, personal best). Only a first-time player is asked for a name.
  const RANKED = 50;
  const ranked = (list, rank, mine, achieved) => {
    if (!box.isConnected) return;
    const top = list.slice(0, TOP_RESULTS);
    const rows = top.map((row, i) => `<div class="${i === mine ? 'me' : ''}"><em>${i + 1}</em><span>${esc(row.name)}</span><b>${val(row.score)}</b></div>`).join('');
    const you = rank > TOP_RESULTS ? `<div class="me"><em>${rank > RANKED ? '—' : rank}</em><span>${esc(lb.lastName() || 'YOU')}</span><b>${val(Math.round(r.score))}</b></div>` : '';
    const badge = achieved ? `<span class="lb-ach${rank === 1 ? ' gold' : ''}">${esc(achieved)}</span>` : '';
    box.innerHTML = head(rank <= RANKED ? `YOU RANK #${rank}` : 'LEADERBOARD') + badge + (list.length ? rows + you : '<span class="lb-note">No scores yet</span>');
    goldMedal(rank === 1);
    refocus(M);
  };
  // [ui] #1 on the map's board: a gold medal hangs at the left of the box (drops in on its ribbon, settles, a slow shine)
  const goldMedal = (on) => {
    box.classList.toggle('gold', !!on);
    if (!on) return;
    const m = h('div', 'lb-medal', null, '<div class="lb-medal-in"><div class="lb-disc"><b>1</b></div><i class="lb-shine"></i></div>');
    m.title = 'Gold medal: #1 on this map'; m.setAttribute('role', 'img'); m.setAttribute('aria-label', m.title);
    box.insertBefore(m, box.firstChild);
    artImg(m.firstChild, 'medal_gold.png', 'lb-medal-img').then((url) => { if (url) m.firstChild.style.setProperty('--medal', `url("${url}")`); });
  };
  const auto = async () => {
    if (r._lb) { ranked(r._lb.list, r._lb.rank, r._lb.mine, r._lb.achieved); return; }
    note('POSTING YOUR RUN…');
    let list = [];
    try { list = await lb.top(r.map, RANKED); } catch (e) { note(OFFLINE); return; }
    const score = Math.round(r.score), rank = list.filter((x) => x.score > score).length + 1, name = cleanName(lb.lastName()).name;
    if (rank <= RANKED && !r._lbSent) {
      r._lbSent = true;
      try { await lb.submit({ map: r.map, name, score, car: carNameOf(M, r.car) }); list = (await lb.top(r.map, RANKED).catch(() => null)) || [...list, { name, score, car: '' }].sort((a, b) => b.score - a.score); }
      catch (e) { r._lbSent = false; }
    }
    const mine = list.findIndex((x) => x.name === name && x.score === score);
    const achieved = rank === 1 ? 'NEW #1 ON THIS MAP' : rank <= 5 ? 'TOP 5' : rank <= 10 ? 'TOP 10' : r.isBest ? 'NEW PERSONAL BEST' : '';
    r._lb = { list, rank, mine, achieved };
    ranked(list, rank, mine, achieved);
  };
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
    box.innerHTML = head(`YOU PLACED #${rank}`);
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
      r._lbSent = true; send.disabled = skip.disabled = input.disabled = true; err.textContent = 'SENDING…';
      lb.rememberName(c.name);
      const row = { map: r.map, name: c.name, score: Math.round(r.score), car: carNameOf(M, r.car) };
      try { await lb.submit(row); } catch (e) {
        r._lbSent = false; send.disabled = skip.disabled = input.disabled = false; form.style.display = '';   // auto-submit failed: show the form so it can be retried
        err.textContent = /HTTP|fetch|network|abort|Failed/i.test(String(e && e.message)) ? OFFLINE : String((e && e.message) || OFFLINE);
        return;
      }
      let fresh = null;
      try { fresh = await lb.top(r.map, TOP_RESULTS); } catch (e) { /* show our own copy below */ }
      if (!fresh) fresh = [...list, { ...row, created_at: '~' }].sort((a, b) => b.score - a.score).slice(0, TOP_RESULTS);
      const mine = fresh.findIndex((x) => x.name === row.name && x.score === row.score);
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
      const rows = list.map((row, i) => `<div class="lb-row${me && row.name === me ? ' me' : ''}"><em>${i + 1}</em><span class="n">${esc(row.name)}</span><b>${lap ? fmtLap(scoreToLap(row.score)) : num(row.score)}</b></div>`).join('');
      card.querySelector('.lb-note').outerHTML = list.length ? `<div class="lb-table"><div class="lb-row hd"><em>#</em><span class="n">NAME</span><b>${lap ? 'LAP TIME' : 'SCORE'}</b></div>${rows}</div>` : `<div class="lb-note">${lap ? 'No lap times yet. Set the first.' : 'No scores yet. Be the first.'}</div>`;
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
