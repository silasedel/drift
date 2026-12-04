// [smoke] Loads every map (or the ids given) on a built game served at http://localhost:5195, screenshots each (shot_<id>.jpg
// in the current folder) and prints 'ERRORS <n>' for console / page errors. Muted: ?mute + --mute-audio. See docs/TESTING_AND_PUBLISHING.md.
//   node dev/smoke/smoke.mjs [mapId ...]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 1500)); });
p.on('pageerror', e => errs.push('PAGEERR ' + (e.stack||String(e)).slice(0,1500)));
await p.goto('http://localhost:5195/?mute', { waitUntil: 'load' });
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
const ids = await p.evaluate(() => window.__game.maps().map(m => m.id));
console.log('maps', ids.join(','));
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ids) {
  const t0 = Date.now();
  try {
    await p.evaluate((id) => { window.__game.start(id); }, id);
    await p.waitForFunction(() => window.__game.state !== 'loading' && window.__game.state !== 'menu', null, { timeout: 120000 });
    await p.waitForTimeout(1500);
    const st = await p.evaluate(() => window.__game.state);
    await p.screenshot({ path: `shot_${id}.jpg`, quality: 60 });
    console.log(id, st, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } catch (e) { console.log(id, 'FAIL', String(e).slice(0, 120)); }
  await p.evaluate(() => { try { window.__game.toMenu ? window.__game.toMenu() : 0; } catch (e) {} });
}
console.log('ERRORS', errs.length); errs.slice(0, 15).forEach(e => console.log(' ', e));
await b.close();
