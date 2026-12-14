// [smoke] Loads every map (or the ids given) on a built game served at http://localhost:5195 (or --port / PORT), screenshots each (shot_<id>.jpg
// in the current folder) and prints 'ERRORS <n>' for console / page errors. Muted: ?mute + --mute-audio. See docs/TESTING_AND_PUBLISHING.md.
//   node dev/smoke/smoke.mjs [--port N] [mapId ...]      (or PORT=N node dev/smoke/smoke.mjs ...)
import { chromium } from 'playwright-core';
// [smoke] port: --port N or env PORT (default 5195, what dev/smoke/publish.sh serves)
const argv = process.argv.slice(2), pi = argv.indexOf('--port'), PORT = +(pi >= 0 ? argv.splice(pi, 2)[1] : process.env.PORT || 5195);
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 1500)); });
p.on('pageerror', e => errs.push('PAGEERR ' + (e.stack||String(e)).slice(0,1500)));
// [preload2] SMOKE_RES=<file>: also write which files each map's load requested (dev/preload_check.mjs compares them with
// public/drift/preload.json; publish.sh uses it). Off by default: nothing else changes.
const RES = process.env.SMOKE_RES || '', res = { boot: [], maps: {} };
if (RES) await p.addInitScript(() => { try { performance.setResourceTimingBufferSize(50000); } catch (e) { /* */ } });
const seenRes = new Set(), newRes = async () => { const all = await p.evaluate(() => ({ names: performance.getEntriesByType('resource').map((e) => e.name.split('#')[0]), pf: window.__prefetch ? [...window.__prefetch.issued] : [] })); const pf = new Set(all.pf), out = []; for (const n of all.names) if (!seenRes.has(n)) { seenRes.add(n); if (!pf.has(n)) out.push(n); } return out; };
await p.goto(`http://localhost:${PORT}/?mute`, { waitUntil: 'load' });
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
const ids = await p.evaluate(() => window.__game.maps().map(m => m.id));
// (the garage scene loads in the background just after the title: its files are the boot's, not the first map's)
if (RES) { await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 }).catch(() => {});
  await p.evaluate(async () => { const g = window.__game; for (let i = 0; i < 40 && !g._garageP; i++) await new Promise((r) => setTimeout(r, 50)); if (g._garageP) await Promise.race([g._garageP, new Promise((r) => setTimeout(r, 30000))]); }).catch(() => {});
  res.boot = await newRes(); }
console.log('maps', ids.join(','));
for (const id of argv.length ? argv : ids) {
  const t0 = Date.now();
  try {
    await p.evaluate((id) => { window.__game.start(id); }, id);
    // [smoke] wait for the run itself: a start() made while the game still boots waits for the boot (state 'boot' / 'title'
    // meanwhile), and a map that fails to load goes back to the menu ('menu' after 'loading' is reported as such)
    await p.waitForFunction(() => { const g = window.__game, s = g.state; if (s === 'loading') g._smokeSawLoad = true;
      return ['countdown', 'play', 'paused', 'results'].includes(s) || (g._smokeSawLoad && s === 'menu'); }, null, { timeout: 300000 });   // 5 min: this Mac also runs other heavy jobs (load ~40); a fresh island load is ~1 min
    await p.evaluate(() => { window.__game._smokeSawLoad = false; });
    await p.waitForTimeout(1500);
    const st = await p.evaluate(() => window.__game.state);
    await p.screenshot({ path: `shot_${id}.jpg`, quality: 60 });
    if (RES) res.maps[id] = await newRes();
    console.log(id, st, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } catch (e) { console.log(id, 'FAIL', String(e).slice(0, 120)); }
  await p.evaluate(() => { try { window.__game.toMenu ? window.__game.toMenu() : 0; } catch (e) {} });
}
if (RES) { const fs = await import('node:fs'); fs.writeFileSync(RES, JSON.stringify({ port: PORT, ...res })); }
console.log('ERRORS', errs.length); errs.slice(0, 15).forEach(e => console.log(' ', e));
await b.close();
