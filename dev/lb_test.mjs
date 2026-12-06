// [lb2] Leaderboard test against MOCK servers (never the live board): src/drift/leaderboard.js is loaded once per simulated
// device, each with its own localStorage, a shared fake clock, and fetch answered in memory by a restful-api.dev double
// (one JSON object, a 50-a-day cap per address if asked) or a PostgREST double (the Supabase table + the scores_best view).
//   node dev/lb_test.mjs [livecopy.json]     (a saved GET of the live board seeds the shared double; read-only)
// Checks: every ranked map posts and reads back; boards list each player once, best first, everyone's rows visible to everyone;
// only a new best is posted; a quota error backs off and the run goes up later; a write lost to another player's write is
// re-sent; runs kept on a device by older builds are sent up once; existing rows are never dropped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src/drift/leaderboard.js'), 'utf8');
const NAMEFILTER = pathToFileURL(path.join(ROOT, 'src/drift/namefilter.js')).href;
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'lbtest-'));
let fails = 0, passes = 0; const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL ' + m); } };

// ---- fake clock + per-device storage
let OFF = 0; globalThis.__clock = () => Date.now() + OFF; const advance = (ms) => { OFF += ms; };
const mkStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; };
globalThis.__lsFor = {};
let devN = 0;
async function device(config, preset) {
  const id = 'd' + (++devN), st = mkStore(); globalThis.__lsFor[id] = st;
  if (preset) for (const [k, v] of Object.entries(preset)) st.setItem(k, JSON.stringify(v));
  const src = `const __LS = globalThis.__lsFor['${id}'], __now = () => globalThis.__clock();\n` + SRC
    .replace(/import config from '\.\/leaderboard\.config\.js';/, `const config = ${JSON.stringify(config)};`)
    .replace(/'\.\/namefilter\.js'/, `'${NAMEFILTER}'`)
    .replace(/\blocalStorage\b/g, '__LS').replace(/Date\.now\(\)/g, '__now()');
  const f = path.join(TMP, id + '.mjs'); fs.writeFileSync(f, src);
  const mod = await import(pathToFileURL(f).href);
  return { id, lb: mod.leaderboard, mod, st };
}

// ---- restful-api.dev double: one object, GET / PUT, optional daily cap, optional hook after a PUT
const SHARED_ID = 'ff80TEST';
const shared = { data: { v: 1, maps: {} }, gets: 0, puts: 0, cap: Infinity, used: 0, afterPut: null };
// ---- PostgREST double
const sb = { rows: [], posts: 0, gets: 0 };
globalThis.fetch = async (u, o = {}) => {
  const url = String(u), method = (o.method || 'GET').toUpperCase();
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(JSON.stringify(body)), text: async () => JSON.stringify(body) });
  if (url.startsWith('https://api.restful-api.dev/objects/')) {
    if (!url.endsWith(SHARED_ID)) return res(404, { error: 'not found' });
    if (++shared.used > shared.cap) return res(405, { error: 'You have reached your limit of 50 requests per 24 hours' });
    if (method === 'GET') { shared.gets++; return res(200, { id: SHARED_ID, name: 'driftworld-leaderboard-v1', data: shared.data }); }
    if (method === 'PUT') { shared.puts++; const b = JSON.parse(o.body); shared.data = b.data; if (shared.afterPut) { const h = shared.afterPut; shared.afterPut = null; h(); } return res(200, { id: SHARED_ID, ...b }); }
  }
  if (url.startsWith('https://sb.test/rest/v1/')) {
    const q = new URL(url), t = q.pathname.split('/').pop();
    if (method === 'POST' && t === 'scores') { sb.posts++; for (const r of JSON.parse(o.body)) { if (!/^[a-z0-9]{2,20}(_lap)?$/.test(r.map) || !(r.score >= 1 && r.score <= 1e6)) return res(400, { message: 'check constraint' }); sb.rows.push({ ...r, created_at: new Date(globalThis.__clock()).toISOString() }); } return res(201, {}); }
    if (method === 'GET') { sb.gets++; const map = q.searchParams.get('map').replace(/^eq\./, ''), n = +q.searchParams.get('limit');
      let rows = sb.rows.filter((r) => r.map === map).sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at));
      if (t === 'scores_best') { const seen = new Set(); rows = rows.filter((r) => { const k = r.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); }
      return res(200, rows.slice(0, n)); }
  }
  return res(500, { error: 'unexpected ' + method + ' ' + url });
};

const BOARDS = ['harbor', 'valley', 'vine', 'heights', 'coast', 'highland', 'redrock', 'city', 'ring', 'island', 'sakura', 'karst', 'circuit_lap', 'cota_lap', 'outback_lap'];
const SH = { sharedObjectId: SHARED_ID, supabaseUrl: '', supabaseAnonKey: '' }, SB = { sharedObjectId: SHARED_ID, supabaseUrl: 'https://sb.test', supabaseAnonKey: 'anon-test' };
const gap = () => advance(6000);   // the client's 5 s gap between posts
const rowsOf = (m) => shared.data.maps[m] || [];

// ======================================================== shared store (restful-api.dev)
const live = process.argv[2] && fs.existsSync(process.argv[2]) ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : null;
if (live && live.data && live.data.maps) shared.data = JSON.parse(JSON.stringify(live.data));
const before = JSON.parse(JSON.stringify(shared.data.maps));
{
  const A = await device(SH), B = await device(SH);
  // every ranked board: A posts, B reads it back
  for (const m of BOARDS) { gap(); const r = await A.lb.submit({ map: m, name: 'Alpha', score: m.endsWith('_lap') ? 1e6 - 95000 : 4000, car: 'Test Car' }); ok(r.online, 'A posted ' + m); }
  advance(4 * 60e3);   // B's cache (none yet) / A's cache age out
  for (const m of BOARDS) { const t = await B.lb.top(m, 10); ok(t.some((x) => x.name === 'Alpha'), 'B sees Alpha on ' + m); }
  ok(shared.gets <= 2 + BOARDS.length, `B read the whole store once (gets ${shared.gets})`);
  // the pre-existing rows are all still there
  for (const [m, list] of Object.entries(before)) for (const r of list) ok(rowsOf(m).some((x) => x.name === r.name && x.score === r.score), `kept ${m} ${r.name} ${r.score}`);
  // B posts on valley; both see both, one row per player, best first
  gap(); await B.lb.submit({ map: 'valley', name: 'Bravo', score: 9000, car: 'B Car' });
  gap(); const p0 = shared.puts; await B.lb.submit({ map: 'valley', name: 'bravo', score: 300, car: 'B Car' });
  ok(shared.puts === p0, 'a lower run (not a best) is not posted');
  advance(4 * 60e3);
  const ta = await A.lb.top('valley', 10);
  ok(ta[0].name === 'Bravo' && ta[0].score === 9000, 'A sees Bravo first on valley');
  ok(ta.filter((x) => x.name.toLowerCase() === 'bravo').length === 1, 'Bravo listed once (best only)');
  ok(ta.every((x, i) => !i || ta[i - 1].score >= x.score), 'sorted best first');
  ok(ta.every((x) => 'car' in x && 'created_at' in x), 'rows carry car + date');
  // quota: the store refuses; the run stays here, the board rests, then the run goes up
  shared.cap = shared.used; gap();
  const rq = await A.lb.submit({ map: 'karst', name: 'Alpha', score: 7777, car: 'Test Car' });
  ok(!rq.online && A.lb.label !== '', 'quota: post failed, label ' + A.lb.label);
  ok((await A.lb.top('karst', 10)).some((x) => x.score === 7777), 'quota: the run shows on this device');
  ok(A.lb.pending >= 1, 'quota: the run waits in the outbox');
  const u0 = shared.used; await A.lb.top('karst', 10); await A.lb.top('valley', 10);
  ok(shared.used === u0, 'quota: no requests while resting');
  shared.cap = Infinity; advance(21 * 60e3);
  await A.lb.top('karst', 10); await new Promise((r) => setTimeout(r, 20));
  ok(rowsOf('karst').some((x) => x.name === 'Alpha' && x.score === 7777), 'after the rest the waiting run went up');
  // race: Charlie's write lands right after Alpha's and was based on an older read: Alpha's row vanishes, then comes back
  const stale = JSON.parse(JSON.stringify(shared.data));
  shared.afterPut = () => { const d = JSON.parse(JSON.stringify(stale)); d.maps.coast = [...(d.maps.coast || []), { name: 'Charlie', score: 5000, car: 'C', created_at: new Date().toISOString() }]; shared.data = d; };
  gap(); advance(4 * 60e3); await A.lb.submit({ map: 'coast', name: 'Alpha', score: 8888, car: 'Test Car' });
  ok(!rowsOf('coast').some((x) => x.score === 8888) && rowsOf('coast').some((x) => x.name === 'Charlie'), 'race: Alpha lost to Charlie\'s write');
  advance(4 * 60e3); await A.lb.top('coast', 10); await new Promise((r) => setTimeout(r, 20));   // read sees it missing → re-queued
  advance(3 * 60e3); await A.lb.top('coast', 10); await new Promise((r) => setTimeout(r, 20));
  ok(rowsOf('coast').some((x) => x.name === 'Alpha' && x.score === 8888) && rowsOf('coast').some((x) => x.name === 'Charlie'), 'race: Alpha re-sent, both on the board');
  ok(A.lb.pending === 0 || (advance(4 * 60e3), await A.lb.top('coast', 10), A.lb.pending === 0), 'race: outbox empties once confirmed');
}
// a device with runs from older builds that never got up (the fall-back-to-local period)
{
  const old = { 'driftworld.lb.v1': { highland: [{ name: 'Delta', score: 6100, car: 'D', created_at: '2026-12-04T10:00:00Z' }, { name: 'Delta', score: 2000, car: 'D', created_at: '2026-12-04T11:00:00Z' }], lot: [{ name: 'Delta', score: 50, car: 'D' }] }, 'driftworld.lb.name': 'Delta' };
  const D = await device(SH, old); advance(4 * 60e3);
  await D.lb.top('highland', 10); await new Promise((r) => setTimeout(r, 20));
  ok(rowsOf('highland').some((x) => x.name === 'Delta' && x.score === 6100), 'old device-only best went up');
  ok(!rowsOf('highland').some((x) => x.name === 'Delta' && x.score === 2000), 'only the best of it');
  ok(!rowsOf('lot').length, 'practice map never posted');
  ok(await D.lb.submit({ map: 'pg', name: 'Delta', score: 10, car: '' }).then(() => false, () => true), 'pg (practice) refused');
}
const sharedReport = { gets: shared.gets, puts: shared.puts };

// ======================================================== Supabase (PostgREST)
{
  const A = await device(SB), B = await device(SB);
  for (const m of BOARDS) { gap(); const r = await A.lb.submit({ map: m, name: 'Alpha', score: 3000, car: 'Test Car' }); ok(r.online, 'supabase: A posted ' + m); }
  gap(); await B.lb.submit({ map: 'vine', name: 'Bravo', score: 5000, car: 'B' });
  gap(); await B.lb.submit({ map: 'vine', name: 'Bravo', score: 6000, car: 'B' });
  const t = await A.lb.top('vine', 10);
  ok(t.length === 2 && t[0].name === 'Bravo' && t[0].score === 6000 && t[1].name === 'Alpha', 'supabase: A sees everyone, one row each, best first');
  ok(B.lb.label === '' && A.lb.kind === 'supabase', 'supabase: online label');
}

console.log(`lb_test: ${passes} passed, ${fails} failed · shared double: ${sharedReport.gets} GET, ${sharedReport.puts} PUT · supabase double: ${sb.posts} POST, ${sb.gets} GET`);
fs.rmSync(TMP, { recursive: true, force: true });
process.exitCode = fails ? 1 : 0;
