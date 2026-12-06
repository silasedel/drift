// [preload2] Is public/drift/preload.json (the background download's per-map file lists, src/drift/prefetch.js) still in
// step with what the maps load? No browser: it reads what the smoke suite saw (dev/smoke/smoke.mjs with SMOKE_RES=<file>
// records the files each map's load requested) and the build folder.
//   node dev/preload_check.mjs --res /tmp/dw_smoke_res.json --dist /tmp/dwbuild_out [--fix]
// A map is stale when its load requested a file that is in no list for it (a new or renamed asset: not in its own list and
// not in the boot set), when a file in its list no longer exists, or when it has no list at all (a new map). With --fix the
// build's drift/preload.json is rewritten: the missing files added to that map's list (biggest first), the gone ones
// dropped. A file several maps share is only seen for the first map the smoke loads (the game keeps it loaded), so a fixed
// list can still miss files of a later map: that only costs a cache miss; dev/preload_manifest.mjs makes a complete one.
// Prints one line: "PRELOAD ok (<n> maps)" or "PRELOAD stale <ids> ..." ("PRELOAD fixed ..." with --fix). Exit code 0 unless
// the inputs are missing (2).
import fs from 'node:fs';
import path from 'node:path';
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const RES = arg('--res'), DIST = arg('--dist'), FIX = A.includes('--fix'), MAN = arg('--manifest', DIST && path.join(DIST, 'drift/preload.json'));
if (!RES || !DIST || !fs.existsSync(RES) || !fs.existsSync(MAN)) { console.log('PRELOAD check skipped (no smoke record or no preload.json)'); process.exit(2); }
const res = JSON.parse(fs.readFileSync(RES, 'utf8')), M = JSON.parse(fs.readFileSync(MAN, 'utf8'));
const size = (rel) => { try { return fs.statSync(path.join(DIST, rel)).size; } catch (e) { return -1; } };
const rel = (u) => { try { return decodeURI(new URL(u).pathname.replace(/^\//, '')); } catch (e) { return null; } };
const wanted = (r) => r && r.startsWith('drift/') && !r.startsWith('drift/cars/') && r !== 'drift/preload.json' && size(r) > 0;
const common = new Set(M.common || []), boot = new Set((res.boot || []).map(rel).filter(wanted));
const maps = { ...(M.maps || {}) }, why = {};
for (const [id, urls] of Object.entries(res.maps || {})) {
  const list = new Set(maps[id] || []);
  const add = [...new Set(urls.map(rel).filter(wanted))].filter((r) => !list.has(r) && !common.has(r) && !boot.has(r));
  const gone = [...list].filter((r) => size(r) < 0);
  if (!maps[id]) why[id] = 'no list';
  else if (add.length || gone.length) why[id] = [add.length ? `${add.length} new (${add.slice(0, 2).join(', ')})` : '', gone.length ? `${gone.length} gone` : ''].filter(Boolean).join(', ');
  if (FIX && (add.length || gone.length || !maps[id])) maps[id] = [...[...list].filter((r) => size(r) >= 0), ...add].sort((a, b) => size(b) - size(a));
}
const stale = Object.keys(why);
if (!stale.length) { console.log(`PRELOAD ok (${Object.keys(res.maps || {}).length} maps)`); process.exit(0); }
const detail = stale.map((id) => `${id}: ${why[id]}`).join('; ');
if (FIX) { fs.writeFileSync(MAN, JSON.stringify({ ...M, maps, fixed: new Date().toISOString().slice(0, 10) }) + '\n'); console.log(`PRELOAD fixed ${stale.join(',')} in the build (${detail}); the repo copy is refreshed by node dev/preload_manifest.mjs`); }
else console.log(`PRELOAD stale ${stale.join(',')} (${detail})`);
