// DRIFT WORLD — leaderboard store: top(mapId, n) and submit({ map, name, score, car }).
// [lb2] One public board per map that every player reads and posts to. Backends, first that is set up wins:
//   supabase  leaderboard.config.js has supabaseUrl + supabaseAnonKey (docs/LEADERBOARD_SETUP.md): a real table, one
//             INSERT per run, no read-modify-write race, no daily cap worth mentioning. The sturdy option.
//   shared    leaderboard.config.js has sharedObjectId: one JSON object on the free, no-account api.restful-api.dev. It caps
//             every internet address at 50 requests a day and every post is read-modify-write, so this backend is frugal
//             (boards cached for minutes, here and in localStorage; only a player's new best on a map is posted) and patient
//             (failed or overwritten posts wait in an outbox on this device and go up later; errors back off for a while).
//   local     neither, or an automated browser: this device only.
// Every run is also kept on this device's board, so a player always sees their own runs. Boards list each player once
// (their best), best first: rows { name, score, car, created_at }. Names are re-checked on the way out (bad ones read PLAYER).
import config from './leaderboard.config.js';
import { cleanName, displayName } from './namefilter.js';

export const SCORE_MAX = 1000000;   // must match the check constraint in docs/LEADERBOARD_SETUP.md
const LOCAL_KEY = 'driftworld.lb.v1', NAME_KEY = 'driftworld.lb.name', OUTBOX_KEY = 'driftworld.lb.outbox', CACHE_KEY = 'driftworld.lb.cache', BACKOFF_KEY = 'driftworld.lb.backoff', MIGRATED_KEY = 'driftworld.lb.v2';
const KEEP = 100, PER_PLAYER = 1e9,   // [lb4] every run counts: a player can hold any number of places (was 3 stored, 1 shown)
  TIMEOUT = 8000, MIN_GAP = 5000;
const FRESH = 8 * 60e3;   // [lbq] was 3 min: the free store allows 50 requests a day per address
//         // a shared-board read is reused this long (memory and localStorage): page reloads cost nothing
const BACKOFF = 20 * 60e3;       // after an error (quota, outage), leave the online board alone this long
const RESEND = 2 * 60e3;         // a post not on the board this long after it was sent (lost to another player's write) goes again
const OUTBOX_MAX = 200, OUTBOX_AGE = 30 * 86400e3;

const url = String((config && config.supabaseUrl) || '').trim().replace(/\/+$/, '');
const key = String((config && config.supabaseAnonKey) || '').trim();
const shared = String((config && config.sharedObjectId) || '').trim(), SHARED_API = 'https://api.restful-api.dev/objects/';
const relayT = String((config && config.relayTopic) || '').trim(), boardUrl = String((config && config.boardUrl) || '').trim(), RELAY = 'https://ntfy.sh/';   // [lb3]

const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
};
// [names] this device's id: rides on every row it posts, so a name belongs to the device that first used it
const myId = () => { let d = ls.get('driftworld.lb.device', ''); if (!d) { d = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); ls.set('driftworld.lb.device', d); } return d; };
const nkey = (n) => String(n || '').trim().toLowerCase();
const rowKey = (r) => nkey(r.name) + '|' + Math.round(Number(r.score));
const valid = (r) => r && Number.isFinite(Number(r.score)) && Number(r.score) > 0 && Number(r.score) <= SCORE_MAX && typeof r.name === 'string' && r.name;
const byScore = (a, b) => Number(b.score) - Number(a.score) || String(a.created_at || '').localeCompare(String(b.created_at || ''));

/** for display: each player once (their best), best first, names re-checked */
const tidy = (rows, n) => { const seen = new Set(), out = [];   // [lb4] every run, best first (the same run twice, e.g. from the board and this device, once)
  for (const r of (Array.isArray(rows) ? rows : []).filter(valid).slice().sort(byScore)) { const k = rowKey(r); if (seen.has(k)) continue; seen.add(k); out.push({ name: displayName(r.name), score: Math.round(Number(r.score)), car: String(r.car || '').slice(0, 40), created_at: r.created_at || '', time: Number(r.time) > 0 ? Number(r.time) : null }); if (out.length >= n) break; }
  return out; };
/** for storage: valid rows, one per (name, score), at most PER_PLAYER per player, the best KEEP */
const trim = (rows) => { const seen = new Set(), per = new Map(), out = [];
  for (const r of (Array.isArray(rows) ? rows : []).filter(valid).slice().sort(byScore)) { const k = rowKey(r), p = nkey(r.name); if (seen.has(k) || (per.get(p) || 0) >= PER_PLAYER) continue; seen.add(k); per.set(p, (per.get(p) || 0) + 1); out.push({ name: String(r.name).slice(0, 12), score: Math.round(Number(r.score)), car: String(r.car || '').slice(0, 40), created_at: r.created_at || '', ...(Number(r.time) > 0 ? { time: +Number(r.time).toFixed(2) } : {}) }); if (out.length >= KEEP) break; }
  return out; };
const bestOf = (rows, name) => { let b = 0; for (const r of rows || []) if (r && nkey(r.name) === nkey(name)) b = Math.max(b, Number(r.score) || 0); return b; };

// ---------------------------------------------------------------- local (this device only)
const local = {
  kind: 'local',
  read() { const o = ls.get(LOCAL_KEY, {}); return o && typeof o === 'object' ? o : {}; },
  async top(map, n) { return tidy(this.read()[map], n); },
  async submit(row) {
    const all = this.read(), list = Array.isArray(all[row.map]) ? all[row.map] : [];
    if (list.some((r) => r && rowKey(r) === rowKey(row))) return true;
    list.push({ name: row.name, score: row.score, car: row.car, time: row.time, created_at: row.created_at || new Date().toISOString() });
    all[row.map] = trim(list);
    if (!ls.set(LOCAL_KEY, all)) throw new Error('storage unavailable');
    return true;
  },
};

// ---------------------------------------------------------------- outbox: posts that have not (yet) been seen on the online board
// entries { map, name, score, car, created_at, sent }: sent = when it last went up (0 = waiting)
const outbox = {
  read() { const a = ls.get(OUTBOX_KEY, []); return Array.isArray(a) ? a.filter((e) => valid(e) && e.map && Date.now() - (Date.parse(e.created_at) || Date.now()) < OUTBOX_AGE) : []; },
  write(a) { a.sort(byScore); ls.set(OUTBOX_KEY, a.slice(0, OUTBOX_MAX)); },
  add(row) { const a = this.read(); if (a.some((e) => e.map === row.map && rowKey(e) === rowKey(row))) return; a.push({ map: row.map, name: row.name, score: Math.round(row.score), car: row.car || '', ...(row.time > 0 ? { time: +Number(row.time).toFixed(2) } : {}), created_at: row.created_at || new Date().toISOString(), sent: 0 }); this.write(a); },
  pending() { return this.read().filter((e) => !e.sent); },
  /** drop what a board already shows (or what the same player beat there, or what cannot make a full board); re-queue what was
   *  sent before `seenAt - RESEND` and is still missing (another player's write replaced it). maps: { map: rows } read at seenAt */
  reconcile(maps, seenAt, only) {
    const a = this.read(); let ch = false;
    const keep = a.filter((e) => {
      if (only && e.map !== only) return true;
      const list = (maps && maps[e.map]) || [];
      const there = list.some((r) => r && rowKey(r) === rowKey(e)) || (list.length >= KEEP && Number(list[list.length - 1].score) >= e.score);   // [lb4] a run is gone from the queue once the board has it (not just a better one)
      if (there) { ch = true; return false; }
      if (e.sent && seenAt - e.sent > RESEND) { e.sent = 0; ch = true; }
      return true;
    });
    if (ch) this.write(keep);
  },
  mark(sent, t) { const ks = new Set(sent.map((e) => e.map + '#' + rowKey(e))), a = this.read(); for (const e of a) if (ks.has(e.map + '#' + rowKey(e))) e.sent = t; this.write(a); },
  drop(sent) { const ks = new Set(sent.map((e) => e.map + '#' + rowKey(e))); this.write(this.read().filter((e) => !ks.has(e.map + '#' + rowKey(e)))); },
};

const backoff = { until() { return Number(ls.get(BACKOFF_KEY, 0)) || 0; }, active() { return Date.now() < this.until(); }, hit() { ls.set(BACKOFF_KEY, Date.now() + BACKOFF); }, clear() { if (this.until()) ls.set(BACKOFF_KEY, 0); } };

async function fetchT(u, opts = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), TIMEOUT);
  try { const res = await fetch(u, { ...opts, signal: ctl && ctl.signal }); if (!res.ok) { const e = new Error('leaderboard HTTP ' + res.status); e.status = res.status; throw e; } return res; }
  finally { if (t) clearTimeout(t); }
}

// ---------------------------------------------------------------- Supabase (PostgREST, no SDK)
const sbHead = (h) => ({ apikey: key, ...(/^eyJ/.test(key) ? { Authorization: 'Bearer ' + key } : {}), ...(h || {}) });   // a legacy anon JWT also rides as the bearer; a new sb_publishable_ key goes in apikey alone
let sbView = true;   // the scores_best view (one row per player); the plain table if the view was not created
const remote = {
  kind: 'supabase',
  async top(map, n) {
    const q = (t) => `${url}/rest/v1/${t}?select=name,score,car,created_at&map=eq.${encodeURIComponent(map)}&order=score.desc,created_at.asc&limit=${n}`;
    let rows;
    if (sbView) { try { rows = await (await fetchT(q('scores_best'), { headers: sbHead() })).json(); } catch (e) { if (e.status === 404 || e.status === 400) sbView = false; else throw e; } }
    if (!rows) rows = await (await fetchT(q('scores'), { headers: sbHead() })).json();
    outbox.reconcile({ [map]: rows }, Date.now(), map);
    return rows;
  },
  async post(rows) {   // one INSERT for any number of rows
    await fetchT(url + '/rest/v1/scores', { method: 'POST', headers: sbHead({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify(rows.map((r) => ({ map: r.map, name: r.name, score: r.score, car: r.car || '' }))) });
    outbox.drop(rows);   // an insert is durable: nothing to confirm later
  },
};

// ---------------------------------------------------------------- shared board on the free no-account JSON store
// One record holds every board's top KEEP rows: { v, maps: { valley: [...], circuit_lap: [...] } }. Posting reads it fresh,
// merges, writes it back; a write that lands between another player's read and write can be replaced, which the outbox repairs.
let mem = null, memT = 0;
const sharedStore = {
  kind: 'shared',
  cached() { if (mem) return { data: mem, t: memT }; const c = ls.get(CACHE_KEY, null); if (c && c.data && typeof c.data.maps === 'object') { mem = c.data; memT = Number(c.t) || 0; return { data: mem, t: memT }; } return null; },
  keep(d) { mem = d; memT = Date.now(); ls.set(CACHE_KEY, { t: memT, data: d }); outbox.reconcile(d.maps, memT); },
  async load(fresh) {
    const c = this.cached();
    if (!fresh && c && Date.now() - c.t < FRESH) return c.data;
    if (backoff.active()) { if (c && !fresh) return c.data; throw new Error('leaderboard resting'); }
    try {
      const o = await (await fetchT(SHARED_API + shared)).json();
      const d = o && o.data && typeof o.data.maps === 'object' ? o.data : null;
      if (!d) throw new Error('leaderboard: unexpected record');   // never treat a bad read as an empty board (a post would wipe it)
      this.keep(d); return d;
    } catch (e) { backoff.hit(); if (c && !fresh) return c.data; throw e; }
  },
  async top(map) { return (await this.load()).maps[map] || []; },
  async post(rows) {
    const c = this.cached(), d = c && Date.now() - c.t < 90e3 ? JSON.parse(JSON.stringify(c.data)) : await this.load(true), t = Date.now();   // [lbq] a read under 90 s old is merged into (one request a post, not two); a write it misses is repaired by the outbox
    for (const r of rows) { const list = Array.isArray(d.maps[r.map]) ? d.maps[r.map] : []; list.push({ name: r.name, score: r.score, id: myId(), car: r.car || '', created_at: r.created_at || new Date().toISOString() }); d.maps[r.map] = trim(list); }
    try { await fetchT(SHARED_API + shared, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'driftworld-leaderboard-v1', data: d }) }); }
    catch (e) { backoff.hit(); throw e; }
    outbox.mark(rows, t); mem = d; memT = t; ls.set(CACHE_KEY, { t, data: d });   // confirmed (and dropped) by a later read
  },
};

// ---------------------------------------------------------------- [lb3] relay: ntfy.sh topic + the merged board on GitHub
// Posting is one small POST per run to the relay (durable for 12 h, no read-modify-write, no 50-a-day cap); reading is the
// merged board.json (raw.githubusercontent.com, refreshed by the Action every ~5 min) plus the relay's last 12 h, merged here.
let rmem = null, rmemT = 0;
const RFRESH = 60e3;
const relay = {
  kind: 'relay',
  cached() { if (rmem) return { data: rmem, t: rmemT }; const c = ls.get(CACHE_KEY + '3', null); if (c && c.data && typeof c.data.maps === 'object') { rmem = c.data; rmemT = Number(c.t) || 0; return { data: rmem, t: rmemT }; } return null; },
  keep(d) { rmem = d; rmemT = Date.now(); ls.set(CACHE_KEY + '3', { t: rmemT, data: d }); outbox.reconcile(d.maps, rmemT); },
  async load(fresh) {
    const c = this.cached();
    if (!fresh && c && Date.now() - c.t < RFRESH) return c.data;
    try {
      const [b, q] = await Promise.all([
        fetchT(boardUrl + '?t=' + Math.floor(Date.now() / 60e3)).then((x) => x.json()).catch(() => null),
        fetchT(RELAY + encodeURIComponent(relayT) + '/json?poll=1&since=12h').then((x) => x.text()),
      ]);
      const maps = {};
      for (const [m, l] of Object.entries((b && b.maps) || {})) if (Array.isArray(l)) maps[m] = l.slice();
      for (const line of q.split('\n')) { if (!line.trim()) continue; let ev, x; try { ev = JSON.parse(line); x = JSON.parse(ev.message || ''); } catch (e) { continue; }
        for (const r of Array.isArray(x) ? x : [x]) if (r && typeof r.map === 'string' && valid(r)) (maps[r.map] = maps[r.map] || []).push({ ...r, created_at: r.created_at || new Date((ev.time || 0) * 1000).toISOString() }); }
      for (const m of Object.keys(maps)) maps[m] = trim(maps[m]);
      const d = { v: 1, maps }; this.keep(d); return d;
    } catch (e) { if (c) return c.data; throw e; }
  },
  async top(map) { return (await this.load()).maps[map] || []; },
  async post(rows) {
    for (const r of rows) {
      const row = { map: r.map, name: r.name, score: Math.round(r.score), car: r.car || '', id: myId(), created_at: r.created_at || new Date().toISOString(), ...(r.time > 0 ? { time: +Number(r.time).toFixed(2) } : {}) };
      await fetchT(RELAY + encodeURIComponent(relayT), { method: 'POST', body: JSON.stringify(row) });
      const c = this.cached(); if (c) { const d = c.data; d.maps[r.map] = trim([...(d.maps[r.map] || []), row]); rmem = d; ls.set(CACHE_KEY + '3', { t: rmemT, data: d }); }
    }
    outbox.drop(rows);   // the relay keeps it; the Action merges it into the board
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

// [lead] automated browsers (the headless test runs: navigator.webdriver) never touch an online board: the free store allows
// 50 requests a day per internet address, shared with the player on the same machine. Tests that mock the network can opt in
// with globalThis.__LB_ONLINE_IN_TESTS = true before this module loads.
const automated = typeof navigator !== 'undefined' && !!navigator.webdriver && !globalThis.__LB_ONLINE_IN_TESTS;
const backend = url && key && !automated ? remote : relayT && boardUrl && !automated ? relay : shared && !automated ? sharedStore : local;   // [lb3] the relay before the capped store
let lastSubmit = 0, lastFlush = 0, fellBack = false;
const NO_BOARD = new Set(['lot', 'airfield', 'pg']);   // practice maps (difficulty PRACTICE / free roam): no score to rank, never posted

/** send whatever waits in the outbox (one request for supabase, one read + one write for the shared store) */
async function flush(force) {
  if (backend === local) return false;
  const rows = outbox.pending();
  if (!rows.length) return true;
  if (backend === sharedStore && backoff.active()) { fellBack = true; return false; }
  if (!force && Date.now() - lastFlush < RESEND) return false;
  lastFlush = Date.now();
  try { await backend.post(rows); backoff.clear(); fellBack = false; return true; } catch (e) { fellBack = true; return false; }
}

// [lb2] once per device: this device's own runs that never reached the online board (offline, quota, older builds) are queued,
// each player's best per board; ones the board already has are dropped at the first read
try {
  if (typeof localStorage !== 'undefined' && !ls.get(MIGRATED_KEY + '.all', false) && backend !== local) {   // [lb4] again, every run this time
    const all = local.read();
    for (const m of Object.keys(all)) if (!NO_BOARD.has(m.replace(/_lap$/, ''))) { const seen = new Set(); for (const r of trim(all[m])) { const k = rowKey(r); if (seen.has(k) || !cleanName(r.name).ok) continue; seen.add(k); outbox.add({ ...r, map: m }); } }
    ls.set(MIGRATED_KEY, true); ls.set(MIGRATED_KEY + '.all', true);
  }
} catch (e) { /* keep going */ }

export const leaderboard = {
  get kind() { return fellBack ? 'local' : backend.kind; },
  get online() { return backend.kind !== 'local' && !fellBack; },
  /** '' online, 'THIS DEVICE' with no online board; 'SAVED COPY' when the online board is resting and an earlier read is shown */
  get label() { return backend === local || (fellBack && !((backend === sharedStore || backend === relay) && backend.cached())) ? 'THIS DEVICE' : fellBack || (backend === sharedStore && backoff.active()) ? 'SAVED COPY' : ''; },
  get pending() { return outbox.read().length; },
  /** best n rows for a map (each player once), best first: the online board plus this device's own runs */
  async top(mapId, n = 5) {
    n = Math.max(1, Math.min(100, n | 0)); const map = String(mapId);
    const mine = local.read()[map] || [];
    if (backend === local) return tidy(mine, n);
    try {
      const r = await backend.top(map, KEEP);
      fellBack = backend === sharedStore && backoff.active();
      if (outbox.pending().length && (backend !== sharedStore || !backoff.active())) flush(backend === relay).catch(() => {});   // [lb3] the relay: queued runs go up at once
      return tidy([...r, ...mine], n);
    } catch (e) { fellBack = true; return tidy(mine, n); }
  },
  /** would this score make the top n of the given list? */
  places(list, score, n = 5) { return score > 0 && (list.length < n || score > list[n - 1].score); },
  /** add a score. It is always kept on this device; online it goes up when it is the player's best there. Rejects with a
   *  readable message when the name or score is not accepted. Resolves { online } (false: kept here, sent later). */
  async submit({ map, name, score, car, time }) {
    const c = cleanName(name);
    if (!c.ok) throw new Error(c.reason);
    score = Math.round(Number(score));
    if (!(score > 0 && score <= SCORE_MAX)) throw new Error('Score out of range.');
    if (!map || NO_BOARD.has(String(map).replace(/_lap$/, ''))) throw new Error('This map has no leaderboard.');
    const now = Date.now(); if (now - lastSubmit < MIN_GAP) throw new Error('Please wait a moment.');
    lastSubmit = now;
    const row = { map: String(map), name: c.name, score, car: String(car || '').slice(0, 40), ...(time > 0 ? { time: +Number(time).toFixed(2) } : {}), created_at: new Date().toISOString() };
    await local.submit(row);
    if (backend === local) return { online: false };
    // only a new best for this player on this board goes up (the board lists each player once); the shared store's last read
    // tells, a fresh read is not spent on it
    const seen = (backend === sharedStore || backend === relay) && backend.cached();
    void seen;   // [lb4] every run goes up, not only a new best
    outbox.add(row);
    const ok = await flush(true);
    return { online: ok };
  },
  /** [lbm] a personal best from before the board existed (or never posted): keep it on this device's board and queue it */
  seed(map, name, score, car = '') {
    if (!map || !name || !(score > 0) || NO_BOARD.has(String(map).replace(/_lap$/, '')) || !cleanName(name).ok) return;
    const all = local.read(), list = Array.isArray(all[map]) ? all[map] : [];
    if (list.some((r) => r && rowKey(r) === rowKey({ name, score }))) return;
    const row = { map, name, score: Math.round(score), car };
    local.submit(row).catch(() => {});
    if (backend !== local) outbox.add(row);
  },
  /** [names] is this name someone else's on the online board? (a row under it from another device; an older row with no
   *  device id counts as someone else's unless this device has played under that name). false when the board cannot be read */
  async nameTaken(name) {
    const k = nkey(cleanName(name).name || name); if (!k) return false;
    if (nkey(this.lastName()) === k) return false;
    const mine = Object.values(local.read()).some((l) => Array.isArray(l) && l.some((r) => r && nkey(r.name) === k));
    let d = null; try { d = backend === sharedStore || backend === relay ? await backend.load() : null; } catch (e) { return false; }
    if (!d) return false;
    for (const l of Object.values(d.maps || {})) if (Array.isArray(l)) for (const r of l) if (r && nkey(r.name) === k && (r.id ? r.id !== myId() : !mine)) return true;
    return false;
  },
  lastName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } },
  rememberName(n) { try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* private mode */ } },
  /** for tests and the console: what is waiting, whether the online board is resting */
  debug() { return { backend: backend.kind, outbox: outbox.read(), backoffUntil: backoff.until(), cachedAt: (sharedStore.cached() || {}).t || 0 }; },
};
export default leaderboard;
