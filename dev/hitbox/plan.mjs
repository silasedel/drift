// [audit] Several audit runs (dev/hitbox/audit.js) with their own options under ONE take of the headless lock, muted:
//   node dev/hitbox/plan.mjs '<map>:<mode,mode>[:key=val;key=val]' ... [--port=5187] [--out=dev/shots/hitbox]
// e.g. node dev/hitbox/plan.mjs 'valley:scrapes:at=300:1:12:60+520:-1:25:90' 'redrock:scrapes:at=200:1:15:70' --port=5461
// Each run prints its summary and writes the full JSON to <out>/<map>_<mode>.json.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const ARG = process.argv.slice(2), flag = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const port = flag('port', '5187'), outDir = flag('out', 'dev/shots/hitbox');
const plan = ARG.filter((a) => !a.startsWith('--')).map((q) => { const P = q.split(':'), map = P[0], modes = P[1] || 'edges', opts = P.slice(2).join(':'); const o = {}; for (const kv of opts.split(';').filter(Boolean)) { const e = kv.indexOf('='), k = kv.slice(0, e), v = kv.slice(e + 1); o[k] = isNaN(+v) ? (v === 'true' ? true : v === 'false' ? false : v) : +v; } return { map, modes: modes.split(','), o }; });
fs.mkdirSync(outDir, { recursive: true });
const t0 = Date.now(); let LOCK = null;   // two machine-wide slots (dev/bg_locked.mjs): whichever is free, never both
for (; !LOCK;) { for (const l of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(l); LOCK = l; break; } catch (e) { /* taken */ } } if (!LOCK) await new Promise((r) => setTimeout(r, 300)); }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
console.log('lock after', ((Date.now() - t0) / 1000).toFixed(0), 's');
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const { map, modes, o } of plan) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = [], t1 = Date.now();
    p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 300)); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    try {
      await p.goto(`http://127.0.0.1:${port}/?mute&dev${o.car ? '&car=' + o.car : ''}`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
      await p.evaluate((id) => window.__game.start(id), map);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
      const got = await p.evaluate(() => window.__game.mapId); if (got !== map) throw new Error(`asked for map "${map}", the game is on "${got}"`);
      for (const mode of modes) {
        const out = await p.evaluate(async ([m, oo]) => { const A = await import('/dev/hitbox/audit.js'); return A.run(m, oo); }, [mode, o]);
        fs.writeFileSync(`${outDir}/${map}_${mode}.json`, JSON.stringify(out, null, 1));
        console.log(`== ${map} ${mode} (${((Date.now() - t1) / 1000).toFixed(0)} s)`); console.log(JSON.stringify(out.summary || out, null, 0).slice(0, 6000));
      }
    } catch (e) { console.log(`== ${map} FAILED`, String(e).slice(0, 400)); }
    console.log('ERRORS', errs.length); errs.slice(0, 6).forEach((e) => console.log('  ', e));
    await p.close();
  }
} finally { await b.close(); release(); }
