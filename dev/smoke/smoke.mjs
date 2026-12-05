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
await p.goto(`http://localhost:${PORT}/?mute`, { waitUntil: 'load' });
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
const ids = await p.evaluate(() => window.__game.maps().map(m => m.id));
console.log('maps', ids.join(','));
for (const id of argv.length ? argv : ids) {
  const t0 = Date.now();
  try {
    await p.evaluate((id) => { window.__game.start(id); }, id);
    // [smoke] wait for the run itself: a start() made while the game still boots waits for the boot (state 'boot' / 'title'
    // meanwhile), and a map that fails to load goes back to the menu ('menu' after 'loading' is reported as such)
    await p.waitForFunction(() => { const g = window.__game, s = g.state; if (s === 'loading') g._smokeSawLoad = true;
      return ['countdown', 'play', 'paused', 'results'].includes(s) || (g._smokeSawLoad && s === 'menu'); }, null, { timeout: 180000 });
    await p.evaluate(() => { window.__game._smokeSawLoad = false; });
    await p.waitForTimeout(1500);
    const st = await p.evaluate(() => window.__game.state);
    await p.screenshot({ path: `shot_${id}.jpg`, quality: 60 });
    console.log(id, st, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } catch (e) { console.log(id, 'FAIL', String(e).slice(0, 120)); }
  await p.evaluate(() => { try { window.__game.toMenu ? window.__game.toMenu() : 0; } catch (e) {} });
}
console.log('ERRORS', errs.length); errs.slice(0, 15).forEach(e => console.log(' ', e));
await b.close();
