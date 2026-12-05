// [carlook] garage audit shots of the cars in headless Chromium (muted). Takes the headless lock itself.
//   node dev/carlook_shots.mjs <port> <prefix> <tier> [ids,comma | all] [angles: t1,t2,..] [paint hex:finish]
// Saves dev/shots/<prefix>_<id>_<t>.jpg (garage orbit at time t; see dev/garage_shots.js).
// A page-side script can run instead of the orbit shots: CL_SCRIPT=file.js (its body runs as an async function with G and g).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5188', prefix = 'cl', tier = 'mhigh', idsArg = 'all', anglesArg = '3', paint = ''] = process.argv.slice(2);
const script = process.env.CL_SCRIPT ? fs.readFileSync(process.env.CL_SCRIPT, 'utf8') : '';
const LOCK = '/tmp/dw_headless.lock';
while (true) { try { fs.mkdirSync(LOCK); break; } catch { await new Promise((r) => setTimeout(r, 400)); } }
const release = () => { try { fs.rmdirSync(LOCK); } catch {} };
process.on('exit', release); process.on('SIGINT', () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); if (m.text().startsWith('[cl]')) console.log(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.carList && window.__game.carList.length && window.__game.model && window.__game.state !== 'boot', null, { timeout: 120000 });
  const vars = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('CL_') && k !== 'CL_SCRIPT'));
  if (process.env.CL_MAP) {                       // a map instead of the garage: the script runs once it is playing
    await p.evaluate((id) => window.__game.start(id), process.env.CL_MAP);
    await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
  }
  const out = await p.evaluate(async ({ prefix, tier, idsArg, anglesArg, paint, script, vars }) => {
    Object.assign(window, vars);
    const G = await import('/dev/garage_shots.js'); const g = window.__game;
    g.renderer.applyQuality(tier); g.level && g.level.setupShadows && g.level.setupShadows(g.renderer.q);
    if (!window.CL_MAP) await G.open();
    if (script) return await (new Function('G', 'g', `return (async () => { ${script} })()`))(G, g);
    const ids = idsArg === 'all' ? g.carList.map((c) => c.id) : idsArg.split(',');
    const ts = anglesArg.split(',').map(Number); const res = [];
    for (const id of ids) {
      try {
        await g.selectCar(id);
        for (let i = 0; i < 20; i++) { g.step(1 / 60); await new Promise((r) => setTimeout(r, 30)); }
        if (paint) { const [hx, fin] = paint.split(':'); const car = g.model; if (car && car.setPaint) car.setPaint('#' + hx, fin); }
        for (const t of ts) res.push(await G.at(t, `${prefix}_${id}_${String(t).replace('.', 'p')}`));
        console.log('[cl] ' + id);
      } catch (e) { res.push(id + ':ERR ' + e.message); }
    }
    return res;
  }, { prefix, tier, idsArg, anglesArg, paint, script, vars });
  console.log(JSON.stringify(out));
  console.log('ERRORS', errs.length); errs.slice(0, 10).forEach((e) => console.log(' ', e));
} finally { await b.close(); release(); }
