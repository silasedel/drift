// [lb3] DRIFT WORLD leaderboard merge (run by .github/workflows/leaderboard.yml every few minutes):
//   node tools/lb/merge.mjs <board.json> <relayTopic>
// Reads the scores players posted to the ntfy.sh relay topic in the last 12 h (ntfy keeps messages 12 h), merges them into
// board.json (each board's best KEEP rows, at most PER_PLAYER per player, best first) and writes it back when anything changed.
// The game reads board.json from the 'leaderboard' branch (raw.githubusercontent.com) plus the relay's recent messages itself.
import fs from 'node:fs';

const [file, topic] = process.argv.slice(2);
const KEEP = 100, PER_PLAYER = 1e9,   // [lb4] every run, any number per player
  SCORE_MAX = 1000000;
const nkey = (n) => String(n || '').trim().toLowerCase();
const valid = (r) => r && typeof r.map === 'string' && /^[a-z0-9_]{1,40}$/.test(r.map) && Number.isFinite(Number(r.score)) && Number(r.score) > 0 && Number(r.score) <= SCORE_MAX && typeof r.name === 'string' && r.name.trim();
const byScore = (a, b) => Number(b.score) - Number(a.score) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
const clean = (r) => { const o = { name: String(r.name).trim().slice(0, 12), score: Math.round(Number(r.score)), car: String(r.car || '').slice(0, 40), created_at: String(r.created_at || '').slice(0, 30) };
  if (Number(r.time) > 0 && Number(r.time) < 36000) o.time = +Number(r.time).toFixed(2); if (r.id) o.id = String(r.id).slice(0, 32); return o; };
const trim = (rows) => { const seen = new Set(), per = new Map(), out = [];
  for (const r of rows.slice().sort(byScore)) { const k = nkey(r.name) + '|' + r.score, p = nkey(r.name); if (seen.has(k) || (per.get(p) || 0) >= PER_PLAYER) continue; seen.add(k); per.set(p, (per.get(p) || 0) + 1); out.push(r); if (out.length >= KEEP) break; }
  return out; };

const board = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { v: 1, maps: {} };
board.maps = board.maps || {};
const before = JSON.stringify(board.maps);
const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}/json?poll=1&since=12h`);
if (!res.ok) { console.error('relay HTTP', res.status); process.exit(1); }
let n = 0;
for (const line of (await res.text()).split('\n')) {
  if (!line.trim()) continue;
  let ev, r; try { ev = JSON.parse(line); r = JSON.parse(ev.message || ''); } catch (e) { continue; }
  for (const x of Array.isArray(r) ? r : [r]) {
    if (!valid(x)) continue;
    if (!x.created_at) x.created_at = new Date((ev.time || 0) * 1000).toISOString();
    (board.maps[x.map] = board.maps[x.map] || []).push(clean(x)); n++;
  }
}
for (const m of Object.keys(board.maps)) board.maps[m] = trim(board.maps[m].map((r) => ({ ...r, map: m })).filter(valid).map(clean));
const changed = JSON.stringify(board.maps) !== before;
if (changed) { board.updated = new Date().toISOString(); fs.writeFileSync(file, JSON.stringify(board) + '\n'); }
console.log(`relay rows ${n}, changed ${changed}`);
