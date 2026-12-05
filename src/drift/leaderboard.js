// DRIFT WORLD — leaderboard store: top(mapId, n) and submit({ map, name, score, car }).
// With leaderboard.config.js filled in it talks to Supabase's REST API (PostgREST) with plain fetch; otherwise it keeps
// a per-device board in localStorage. Both return rows { name, score, car, created_at } sorted best first, and both
// reject on failure so the UI can show "Leaderboard offline". Names are re-checked on the way out (bad ones read PLAYER).
import config from './leaderboard.config.js';
import { cleanName, displayName } from './namefilter.js';

export const SCORE_MAX = 1000000;   // must match the check constraint in docs/LEADERBOARD_SETUP.md
const LOCAL_KEY = 'driftworld.lb.v1', NAME_KEY = 'driftworld.lb.name', KEEP = 50, TIMEOUT = 6000, MIN_GAP = 5000;

const url = String((config && config.supabaseUrl) || '').trim().replace(/\/+$/, '');
const key = String((config && config.supabaseAnonKey) || '').trim();

const tidy = (rows, n) => { const seen = new Set(); return (Array.isArray(rows) ? rows : [])
  .filter((r) => { if (!r || !Number.isFinite(Number(r.score))) return false; const k = String(r.name) + '|' + Math.round(Number(r.score)); if (seen.has(k)) return false; seen.add(k); return true; })   // [lbm] one row per (name, score): a run is never listed twice
  .map((r) => ({ name: displayName(r.name), score: Math.round(Number(r.score)), car: String(r.car || '').slice(0, 40), created_at: r.created_at || '' }))
  .sort((a, b) => b.score - a.score || String(a.created_at).localeCompare(String(b.created_at)))
  .slice(0, n); };

// [lbm] online rows + this device's rows, one entry per (name, score): a run that never reached the shared store (offline,
// rate-limited, an older build) still shows on the board, and is sent up with the next post
const rowKey = (r) => r.name + '|' + Math.round(Number(r.score));
const uniq = (list) => { const seen = new Set(); return list.filter((r) => { if (!r) return false; const k = rowKey(r); if (seen.has(k)) return false; seen.add(k); return true; }); };   // stored lists are cleaned of repeats on every write
function mergeRows(a, b, n) { const seen = new Set(), out = []; for (const r of [...(a || []), ...(b || [])]) { const k = rowKey(r); if (!seen.has(k)) { seen.add(k); out.push(r); } } return tidy(out, n); }

// ---------------------------------------------------------------- local (this device only)
const local = {
  kind: 'local',
  read() { try { const o = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } },
  async top(map, n) { return tidy(this.read()[map], n); },
  async submit(row) {
    const all = this.read(), list = Array.isArray(all[row.map]) ? all[row.map] : [];
    if (list.some((r) => r && r.name === row.name && Math.round(Number(r.score)) === Math.round(Number(row.score)))) return true;   // [lbm] already here
    list.push({ ...row, created_at: new Date().toISOString() });
    list.sort((a, b) => b.score - a.score); all[row.map] = uniq(list).slice(0, KEEP);
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); } catch (e) { throw new Error('storage unavailable'); }
    return true;
  },
};

// ---------------------------------------------------------------- Supabase (PostgREST, no SDK)
async function req(path, opts = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await fetch(url + '/rest/v1/' + path, { ...opts, signal: ctl && ctl.signal, headers: { apikey: key, Authorization: 'Bearer ' + key, ...(opts.headers || {}) } });
    if (!res.ok) throw new Error('leaderboard HTTP ' + res.status);
    return res;
  } finally { if (t) clearTimeout(t); }
}
const remote = {
  kind: 'supabase',
  async top(map, n) {
    const q = `scores?select=name,score,car,created_at&map=eq.${encodeURIComponent(map)}&order=score.desc,created_at.asc&limit=${n}`;
    return tidy(await (await req(q)).json(), n);
  },
  async submit(row) {
    await req('scores', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(row) });
    return true;
  },
};

// ---------------------------------------------------------------- [lead] shared board on a free no-account JSON store
// One record holds every map's top KEEP rows ({ v, maps: { valley: [...] } }); submit reads it, merges, writes it back.
// It needs no sign-up, keeps working without anything running here, and rate-limits each player to 50 requests a day,
// far more than a session uses. It is a free public test service: if it ever resets, the board starts empty again.
const shared = String((config && config.sharedObjectId) || '').trim(), SHARED_API = 'https://api.restful-api.dev/objects/';
let cache = null, cacheT = 0;
async function sreq(opts = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await fetch(SHARED_API + shared, { ...opts, signal: ctl && ctl.signal, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    if (!res.ok) throw new Error('leaderboard HTTP ' + res.status);
    return res.json();
  } finally { if (t) clearTimeout(t); }
}
const sharedStore = {
  kind: 'shared',
  async load(fresh) { if (!fresh && cache && Date.now() - cacheT < 120000) return cache; const o = await sreq(); cache = (o && o.data && typeof o.data.maps === 'object') ? o.data : { v: 1, maps: {} }; cacheT = Date.now(); return cache; },
  async top(map, n) { return tidy((await this.load()).maps[map], n); },
  async submit(row) {
    const d = await this.load(true), list = Array.isArray(d.maps[row.map]) ? d.maps[row.map] : [];
    list.push({ name: row.name, score: row.score, car: row.car, created_at: new Date().toISOString() });
    { const have = new Set(list.map((r) => r && r.name + '|' + Math.round(Number(r.score)))); for (const r of (local.read()[row.map] || [])) if (r && !have.has(r.name + '|' + Math.round(Number(r.score)))) list.push({ name: r.name, score: r.score, car: r.car, created_at: r.created_at || '' }); }   // [lbm] this device's unsent runs go up too
    list.sort((a, b) => b.score - a.score); d.maps[row.map] = uniq(list).filter((r) => r && Number(r.score) > 0 && Number(r.score) <= SCORE_MAX).slice(0, KEEP);
    await sreq({ method: 'PUT', body: JSON.stringify({ name: 'driftworld-leaderboard-v1', data: d }) });
    cache = d; cacheT = Date.now(); local.submit(row).catch(() => {});   // a copy on this device too
    return true;
  },
};

// [lap] circuits (difficulty CIRCUIT, open-ended, not practice) are about lap times, not drift points. Their boards live
// under '<map>_lap' and store the time as a score (SCORE_MAX minus milliseconds), so every backend still sorts highest
// first and the fastest lap comes out on top. Takes a MAPS def or a Game.maps() row.
export const isLapMap = (m) => !!m && String(m.difficulty || '').toUpperCase() === 'CIRCUIT' && !m.free && !m.practice && !m.laps;
export const lapBoard = (map) => String(map) + '_lap';
export const lapToScore = (sec) => Math.max(1, Math.min(SCORE_MAX, SCORE_MAX - Math.round(Number(sec) * 1000)));
export const scoreToLap = (score) => (SCORE_MAX - Number(score)) / 1000;
/** m:ss.cc, or -:--.-- for no time */
export const fmtLap = (t) => {
  if (t === null || t === undefined || !isFinite(t)) return '-:--.--';
  let m = Math.floor(Math.max(0, t) / 60), cs = Math.round((Math.max(0, t) - m * 60) * 100);
  if (cs >= 6000) { m++; cs -= 6000; }
  const sec = Math.floor(cs / 100), c = cs - sec * 100;
  return `${m}:${sec < 10 ? '0' : ''}${sec}.${c < 10 ? '0' : ''}${c}`;
};

// [lead] automated browsers (the headless test runs: navigator.webdriver) never touch the shared board: the free store allows
// 50 requests a day per internet address, and test runs on the same machine used up the player's own allowance
const automated = typeof navigator !== 'undefined' && !!navigator.webdriver;
const backend = url && key ? remote : shared && !automated ? sharedStore : local;
let lastSubmit = 0;
const NO_BOARD = new Set(['lot', 'airfield', 'pg']);   // [pg]   // [ui] practice maps (difficulty PRACTICE / free): never posted, whatever the caller does

// [lb] when the online board can't be reached, fall back to this device's board instead of showing "offline";
// the next successful call switches back to the online board.
let fellBack = false;
// [lbm] one-time clean-up of repeats already stored on this device (from the brief double-post bug)
try { const raw = typeof localStorage !== 'undefined' && localStorage.getItem(LOCAL_KEY); if (raw) { const all = JSON.parse(raw); let ch = false; for (const m of Object.keys(all || {})) if (Array.isArray(all[m])) { const u = uniq(all[m]); if (u.length !== all[m].length) { all[m] = u; ch = true; } } if (ch) localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); } } catch (e) { /* keep going */ }

export const leaderboard = {
  get kind() { return fellBack ? 'local' : backend.kind; },
  get online() { return backend.kind !== 'local' && !fellBack; },
  /** best n rows for a map, best first */
  async top(mapId, n = 5) {
    n = Math.max(1, Math.min(100, n | 0));
    if (backend === local) return local.top(String(mapId), n);
    try { const r = await backend.top(String(mapId), KEEP); fellBack = false; return mergeRows(r, await local.top(String(mapId), KEEP), n); }
    catch (e) { fellBack = true; return local.top(String(mapId), n); }
  },
  /** would this score make the top n of the given list? */
  places(list, score, n = 5) { return score > 0 && (list.length < n || score > list[n - 1].score); },
  /** add a score; rejects with a readable message when the name or score is not accepted */
  async submit({ map, name, score, car }) {
    const c = cleanName(name);
    if (!c.ok) throw new Error(c.reason);
    score = Math.round(Number(score));
    if (!(score > 0 && score <= SCORE_MAX)) throw new Error('Score out of range.');
    if (!map || NO_BOARD.has(String(map).replace(/_lap$/, ''))) throw new Error('This map has no leaderboard.');
    const now = Date.now(); if (now - lastSubmit < MIN_GAP) throw new Error('Please wait a moment.');
    lastSubmit = now;
    const row = { map: String(map), name: c.name, score, car: String(car || '').slice(0, 40) };
    if (backend === local) return local.submit(row);
    try { const r = await backend.submit(row); fellBack = false; return r; }
    catch (e) { fellBack = true; return local.submit(row); }   // kept on this device when the online board is down
  },
  /** [lbm] a personal best from before the board existed (or never posted): keep it on this device's board under the player's name */
  seed(map, name, score, car = '') {
    if (!map || !name || !(score > 0) || NO_BOARD.has(String(map).replace(/_lap$/, ''))) return;
    const all = local.read(), list = Array.isArray(all[map]) ? all[map] : [];
    if (list.some((r) => r && r.name === name && Math.round(Number(r.score)) === Math.round(score))) return;
    local.submit({ map, name, score: Math.round(score), car }).catch(() => {});
  },
  lastName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } },
  rememberName(n) { try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* private mode */ } },
};
export default leaderboard;
