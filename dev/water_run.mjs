// [water] Drive a car through the puddles of a map in headless Chromium (muted), under the machine-wide headless lock.
// Runs dev/water_drive.js in the page with the given options; data: URL results are written to <outDir>/<key>.jpg,
// the rest (grip / wetness logs) is printed as JSON.
//   node dev/water_run.mjs <mapId[,mapId...]> <outDir> [port] ['{"speeds":[30,60,100],"modes":["straight","drift"]}'] [WxH]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [maps, outDir = '.', port = '5318', optJson = '{}', size = '1280x720'] = process.argv.slice(2);
const [VW, VH] = size.split('x').map(Number);
const body = fs.readFileSync(new URL(process.env.DW_SCRIPT || './water_drive.js', import.meta.url), 'utf8');   // DW_SCRIPT=./trample_drive.js: the grass interaction
// the machine-wide headless lock has two slots: take whichever is free (never both)
let lock = null;
const t0 = Date.now(); while (!lock) { for (const L of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(L); lock = L; break; } catch (e) {} } if (lock) break; if (Date.now() - t0 > 40 * 60e3) throw new Error('lock timeout'); await new Promise((r) => setTimeout(r, 400)); }
console.log('lock after', ((Date.now() - t0) / 1000).toFixed(0), 's');
const release = () => { try { fs.rmdirSync(lock); } catch (e) {} };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: VW, height: VH } });
  const errs = [];
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 400)); if (t.startsWith('[water]') || t.startsWith('[trample]')) console.log(t.slice(0, 600)); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  for (const mapId of maps.split(',')) {   // several maps in one session (one turn of the shared headless lock)
  await p.evaluate((id) => { const g = window.__game; g.loop = g._loop0 || g.loop; return g.start(id); }, mapId);
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 300000 });
  const out = await p.evaluate(`(async () => { globalThis.__water = globalThis.__tr = ${optJson}; ${body} })()`);
  fs.mkdirSync(outDir, { recursive: true });
  const res = {};
  for (const [k, v] of Object.entries(out || {})) {
    if (typeof v === 'string' && v.startsWith('data:image')) { fs.writeFileSync(`${outDir}/${mapId}_${k}.jpg`, Buffer.from(v.split(',')[1], 'base64')); res[k] = 'saved'; } else res[k] = v;
  }
  fs.writeFileSync(`${outDir}/${mapId}_log.json`, JSON.stringify(res));
  for (const [k, v] of Object.entries(res)) if (v && v.log) console.log(k, JSON.stringify({ ...v, log: v.log.length + ' rows' }));
  }
  console.log('ERRORS', errs.length); errs.slice(0, 12).forEach((e) => console.log(' ', e));
} finally { await b.close(); release(); }
