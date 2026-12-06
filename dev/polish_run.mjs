// [polishN] Run page-side scripts on several maps (and servers) in ONE muted headless Chromium session, under the machine-wide
// headless lock taken once (dev/highland_run.mjs takes it per map). Returned data: URLs are written as <out>/<key>.jpg.
//   node dev/polish_run.mjs jobs.json        jobs: [{ "port": 5302, "map": "valley", "script": "/abs/shots.js", "out": "/abs/dir" }, ...]
// Prints one JSON line per job (non-image results) and the page errors.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const [VW, VH] = (process.argv[3] || '1280x720').split('x').map(Number);
// two slots machine-wide (/tmp/dw_headless.lock, /tmp/dw_headless.lock2): take whichever is free, never both
let lock = null;
const t0 = Date.now(); while (!lock) { for (const p of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(p); lock = p; break; } catch (e) { /* taken */ } } if (!lock) { if (Date.now() - t0 > 40 * 60e3) throw new Error('lock timeout'); await new Promise((r) => setTimeout(r, 120)); } }
console.log('lock', lock, 'after', ((Date.now() - t0) / 1000).toFixed(0), 's');
const release = () => { try { if (lock) fs.rmdirSync(lock); } catch (e) {} lock = null; };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const j of jobs) {
    const p = await b.newPage({ viewport: { width: VW, height: VH } });
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    try {
      await p.goto(`http://127.0.0.1:${j.port}/?mute&dev`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
      await p.evaluate((id) => window.__game.start(id), j.map);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 300000 });
      const out = await p.evaluate(`(async () => { ${fs.readFileSync(j.script, 'utf8')} })()`);
      const res = {};
      if (j.out) fs.mkdirSync(j.out, { recursive: true });
      for (const [k, v] of Object.entries(out || {})) {
        if (typeof v === 'string' && v.startsWith('data:image')) fs.writeFileSync(`${j.out}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64')); else res[k] = v;
      }
      console.log(JSON.stringify({ port: j.port, map: j.map, ...res, errors: errs.length }));
    } catch (e) { console.log(JSON.stringify({ port: j.port, map: j.map, fail: String(e).slice(0, 300), errors: errs.length })); }
    errs.slice(0, 6).forEach((e) => console.log('  ', e));
    await p.close();
  }
} finally { await b.close(); release(); }
