// [artd] several page jobs in one headless Chromium under one hold of the headless lock (muted):
//   node dev/artd_multi.mjs '[{"port":5341,"map":"vine","script":"dev/artd_perf.js","opts":{}} , ...]'
// Each job: a fresh page on http://127.0.0.1:<port>/?mute&dev, localStorage 'artd' = opts, map started, script body run.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const jobs = JSON.parse(process.argv[2]);
const LOCK = '/tmp/dw_headless.lock';
for (;;) { try { fs.mkdirSync(LOCK); break; } catch (e) { await new Promise((r) => setTimeout(r, 120)); } }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) {} };
process.on('SIGINT', () => { release(); process.exit(1); });
let b;
try {
  b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  for (const j of jobs) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); if (m.text().startsWith('[artd]')) console.log(m.text()); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    try {
      await p.addInitScript((o) => { try { localStorage.setItem('artd', o); } catch (e) {} }, JSON.stringify(j.opts || {}));
      await p.goto(`http://127.0.0.1:${j.port}/?mute&dev`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
      await p.evaluate((id) => window.__game.start(id), j.map);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
      const out = await p.evaluate(`(async () => { ${fs.readFileSync(j.script, 'utf8')} })()`);
      console.log('JOB', j.port, j.map, JSON.stringify(out), 'ERRORS', errs.length); errs.slice(0, 6).forEach((e) => console.log('  ', e));
    } catch (e) { console.log('JOB', j.port, j.map, 'FAILED', String(e).slice(0, 300)); }
    await p.close();
  }
} finally { if (b) await b.close(); release(); }
