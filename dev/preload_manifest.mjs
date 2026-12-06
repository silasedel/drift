// [preload] Writes public/drift/preload.json, the file list src/drift/prefetch.js downloads in the background:
//   maps.<id>  every file a fresh page fetches to load that map (muted headless, ?map=<id>), minus what every map loads (the
//              boot itself) and the cars (prefetched on their own), plus the map's loading art and song
//   shared     the engine / tire / impact samples (not the songs) and the wheel parts
// Re-run after adding a map or changing what a map loads (a stale entry only costs a wasted download; a missing one a cache miss).
// Serve a build first, then under the headless lock:
//   node dev/bg_locked.mjs node dev/preload_manifest.mjs --port 5316 [mapIds...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2), pi = argv.indexOf('--port'), PORT = +(pi >= 0 ? argv.splice(pi, 2)[1] : 5316), BASE = `http://127.0.0.1:${PORT}`;
const fi = argv.indexOf('--from'), FROM = fi >= 0 ? argv.splice(fi, 2)[1] : null, RAW = '/tmp/dw_preload_raw.json';   // --from: re-write from a saved run (no browser)
const PUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public'), OUT = path.join(PUB, 'drift/preload.json');
const size = (rel) => { try { return fs.statSync(path.join(PUB, rel)).size; } catch (e) { return 0; } };
const b = FROM ? null : await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const got = FROM ? JSON.parse(fs.readFileSync(FROM, 'utf8')) : {};
if (!FROM) try {
  let ids = argv;
  if (!ids.length) {
    const p = await b.newPage(); await p.goto(`${BASE}/?mute&noprefetch`); await p.waitForFunction(() => window.__game && window.__game.carList && window.__game.carList.length, null, { timeout: 120000 });
    ids = await p.evaluate(() => window.__game.maps().map((m) => m.id)); await p.close();
  }
  for (const id of ids) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage(), t0 = Date.now();
    await ctx.addInitScript(() => performance.setResourceTimingBufferSize(20000));
    try {
      await p.goto(`${BASE}/?mute&noprefetch&map=${id}`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game && ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
      await p.waitForTimeout(2500);
      got[id] = await p.evaluate(() => [...new Set(performance.getEntriesByType('resource').map((e) => e.name.split('#')[0]))]);
      console.log(id, got[id].length, 'files', ((Date.now() - t0) / 1000).toFixed(0) + 's');
    } catch (e) { console.log(id, 'FAIL', String(e).slice(0, 100)); }
    await ctx.close();
  }
} finally { await b.close(); fs.writeFileSync(RAW, JSON.stringify(got)); }
const rel = (u) => { const x = new URL(u); return x.origin === BASE ? decodeURI(x.pathname.replace(/^\//, '')) : null; };
const lists = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.map(rel).filter((u) => u && u.startsWith('drift/') && !u.startsWith('drift/cars/') && !u.endsWith('preload.json'))]));
const all = Object.values(lists), common = all.length > 1 ? new Set(all[0].filter((u) => all.every((l) => l.includes(u)))) : new Set();
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { maps: {} };
const maps = { ...(old.maps || {}) }, mb = {};
for (const [id, l] of Object.entries(lists)) {
  const extra = [`drift/art/load_${id}.jpg`, `drift/audio/music_${id}.ogg`].filter((u) => size(u) > 0);
  maps[id] = [...new Set([...l.filter((u) => !common.has(u) && size(u) > 0), ...extra])].sort((a, c) => size(c) - size(a));   // biggest first
  mb[id] = +(maps[id].reduce((a, u) => a + size(u), 0) / 1e6).toFixed(1);
}
const aud = fs.readdirSync(path.join(PUB, 'drift/audio')).filter((f) => f.endsWith('.ogg') && !f.startsWith('music_')).map((f) => 'drift/audio/' + f);
const parts = fs.existsSync(path.join(PUB, 'drift/parts')) ? fs.readdirSync(path.join(PUB, 'drift/parts')).filter((f) => /\.(glb|png|jpg|webp|ktx2)$/.test(f)).map((f) => 'drift/parts/' + f) : [];
const shared = [...parts, ...aud];
fs.writeFileSync(OUT, JSON.stringify({ v: 1, note: 'written by dev/preload_manifest.mjs [preload]; publish.sh fixes stale lists in the deployed build (dev/preload_check.mjs)', maps, shared, common: common.size ? [...common].sort() : (old.common || []) }, null, 0) + '\n');
console.log('common (boot) files skipped', common.size, '| MB per map', JSON.stringify(mb), '| shared', shared.length, 'files', (shared.reduce((a, u) => a + size(u), 0) / 1e6).toFixed(1), 'MB');
