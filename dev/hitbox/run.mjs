// [hitbox] Runner for the collision audit (dev/hitbox/audit.js) in muted headless Chromium, under the machine-wide headless lock.
//   node dev/hitbox/run.mjs <mapId[,mapId...]|all> <mode[,mode...]> [--port=5187] [--opt=key:val ...] [--car=s13]
// modes (see audit.js): inventory | edges | probes
// Each run prints a short summary per map and writes the full JSON to dev/shots/hitbox/<map>_<mode>.json.
// Needs the dev server on the port (npx vite --port 5187 --host 127.0.0.1) and playwright-core (see TESTING_AND_PUBLISHING).
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const ARG = process.argv.slice(2), pos = ARG.filter((a) => !a.startsWith('--'));
const flag = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
export const ALL = ['lot', 'airfield', 'circuit', 'cota', 'harbor', 'valley', 'heights', 'coast', 'redrock', 'city', 'island', 'sakura', 'pg', 'vine', 'highland', 'outback', 'karst', 'ring'];
const maps = (pos[0] || 'lot') === 'all' ? ALL : pos[0].split(','), modes = (pos[1] || 'edges').split(','), port = flag('port', '5187');
const opt = {}; for (const a of ARG.filter((x) => x.startsWith('--opt='))) { const q = a.slice(6), c = q.indexOf(':'), k = q.slice(0, c), v = q.slice(c + 1); opt[k] = isNaN(+v) ? (v === 'true' ? true : v === 'false' ? false : v) : +v; }
if (flag('car')) opt.car = flag('car');
fs.mkdirSync('dev/shots/hitbox', { recursive: true });
let LOCK = null;   // [audit] two machine-wide slots (dev/bg_locked.mjs): whichever is free, never both
for (; !LOCK;) { for (const l of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(l); LOCK = l; break; } catch (e) { /* taken */ } } if (!LOCK) await new Promise((r) => setTimeout(r, 150)); }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', release); process.on('SIGINT', () => { release(); process.exit(130); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const mapId of maps) {
    const p = await b.newPage({ viewport: { width: 960, height: 540 } });
    const errs = [];
    p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 300)); if (t.startsWith('[hitbox]')) console.log(t); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    const t0 = Date.now();
    await p.goto(`http://127.0.0.1:${port}/?mute&dev${opt.car ? '&car=' + opt.car : ''}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    await p.evaluate((id) => window.__game.start(id), mapId);
    await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
    for (const mode of modes) {
      const out = await p.evaluate(async ([m, o]) => { const A = await import('/dev/hitbox/audit.js'); return A.run(m, o); }, [mode, opt]);
      fs.writeFileSync(`dev/shots/hitbox/${mapId}_${mode}.json`, JSON.stringify(out, null, 1));
      console.log(`== ${mapId} ${mode} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); console.log(JSON.stringify(out.summary || out, null, 0).slice(0, 5000));
    }
    console.log('ERRORS', errs.length); errs.slice(0, 6).forEach((e) => console.log('  ', e));
    await p.close();
  }
} finally { await b.close(); release(); }
