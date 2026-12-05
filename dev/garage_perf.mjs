// [uiv2] Garage speed: how long opening the garage and switching cars take (muted, one headless Chromium; take
// /tmp/dw_headless.lock first).   node dev/garage_perf.mjs [port=5304] [wait=menu idle s before opening, 4] [cars=6]
// Prints, in ms:
//   boot      page load -> title (game state leaves boot); garageReady: page load -> the garage scene loaded (g.garage.ready)
//   open      GARAGE pressed -> the garage scene is on (g.garageOn) with the car on the turntable; first = the first frame
//             after that; hitch = the longest frame gap in the 3 s after the press; longTasks = main-thread tasks > 50 ms
//   switch    per car: selectCar(next) -> resolved (the new car on show), and the longest frame gap meanwhile; cold = the
//             car's GLB was not in the preload cache yet
import { chromium } from 'playwright-core';
const [PORT = '5304', WAIT = '4', NCARS = '6'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errs = [];
try {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e).slice(0, 200)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await ctx.addInitScript(() => {
    window.__perf = { gaps: [], long: [] }; let last = performance.now();
    const loop = (t) => { window.__perf.gaps.push([t, t - last]); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* */ }
  });
  const t0 = Date.now();
  await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  const boot = Date.now() - t0;
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
  await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (m) { const i = m.querySelector('input'); if (i) i.value = 'QA'; const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); } });
  const gr = await p.evaluate(async () => { const g = window.__game; const t = performance.now(); if (g._garageP) await g._garageP; return { at: Math.round(performance.now()), waited: Math.round(performance.now() - t) }; });
  await p.waitForTimeout(+WAIT * 1000);
  const open = await p.evaluate(async () => {
    const g = window.__game, M = g.menus, P = window.__perf, t = performance.now();
    const btn = [...document.querySelectorAll('.fm-list .fm-btn')].find((x) => /GARAGE/.test(x.textContent));
    if (btn) btn.click(); else M.push(() => M.garagePage());
    while (!(g.garageOn && g.model && g.garage && g.garage.ready)) { await new Promise((r) => setTimeout(r, 5)); if (performance.now() - t > 30000) break; }
    const on = performance.now() - t;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const first = performance.now() - t;
    await new Promise((r) => setTimeout(r, 3000));
    const gaps = P.gaps.filter(([x]) => x > t && x < t + 3000).map(([, d]) => d), long = P.long.filter(([x]) => x > t - 50 && x < t + 3000);
    return { on: Math.round(on), first: Math.round(first), hitch: Math.round(Math.max(0, ...gaps)), frames: gaps.length, longTasks: long.length, longMs: Math.round(long.reduce((a, [, d]) => a + d, 0)) };
  });
  const sw = await p.evaluate(async (n) => {
    const g = window.__game, P = window.__perf, ids = g.carList.map((c) => c.id), out = [];
    let i = Math.max(0, ids.indexOf(g.save.car));
    for (let k = 0; k < n; k++) {
      i = (i + 1) % ids.length; const id = ids[i];
      const t = performance.now();
      await g.selectCar(id);
      const dt = performance.now() - t;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const gaps = P.gaps.filter(([x]) => x > t && x < performance.now()).map(([, d]) => d);
      out.push({ id, ms: Math.round(dt), hitch: Math.round(Math.max(0, ...gaps)) });
      await new Promise((r) => setTimeout(r, 600));   // a player looks at a car for a moment
    }
    return out;
  }, +NCARS);
  // a far car (not a neighbour: cold unless everything was preloaded)
  const far = await p.evaluate(async () => {
    const g = window.__game, P = window.__perf, ids = g.carList.map((c) => c.id), id = ids[Math.floor(ids.length * 0.6)], t = performance.now();
    await g.selectCar(id); const dt = performance.now() - t;
    const gaps = P.gaps.filter(([x]) => x > t && x < performance.now()).map(([, d]) => d);
    return { id, ms: Math.round(dt), hitch: Math.round(Math.max(0, ...gaps)) };
  });
  console.log(JSON.stringify({ boot, garageReady: gr, open, switch: sw, far }));
  const ms = sw.map((x) => x.ms).sort((a, c) => a - c);
  console.log(`SUMMARY boot ${boot} | garage scene ready at ${gr.at} | open: on ${open.on} first ${open.first} hitch ${open.hitch} longTasks ${open.longTasks}/${open.longMs}ms | switch median ${ms[ms.length >> 1]} max ${ms[ms.length - 1]} | far ${far.ms} (hitch ${far.hitch})`);
} finally { await b.close(); console.log('ERRORS', errs.length); for (const e of errs.slice(0, 10)) console.log(e); }
