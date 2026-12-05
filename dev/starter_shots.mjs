// [uiv2] The stock starter (s13) in the garage and on track, the ALL CARS grid (desktop and a landscape phone) and the
// default paints of a few cars (muted, one headless Chromium; take /tmp/dw_headless.lock first).
//   node dev/starter_shots.mjs [port=5304] [outdir=.] [tag=a] [map=valley]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [PORT = '5304', OUT = '.', TAG = 'a', MAP = 'valley'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errs = [];
const toMenu = async (p) => {
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(500); }
  await p.waitForTimeout(1200);
  await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (!m) return; const i = m.querySelector('input'); if (i) { i.value = 'QA'; i.dispatchEvent(new Event('input', { bubbles: true })); } const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); });
  await p.waitForTimeout(600);
};
const shown = (p, id) => p.waitForFunction((id) => window.__game.modelId === id && !window.__game._carPend && window.__game.garageOn, id, { timeout: 60000 });
try {
  for (const v of ['desk', 'land']) {
    const ctx = await b.newContext(v === 'desk' ? { viewport: { width: 1600, height: 900 } } : { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(`[${v}] PAGEERR ` + String(e).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|mqtt/i.test(m.text())) errs.push(`[${v}] ` + m.text().slice(0, 200)); });
    const shot = async (n) => fs.writeFileSync(`${OUT}/${TAG}_${v}_${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 86 }));
    await p.goto(`${BASE}/?mute`, { waitUntil: 'load' }); await toMenu(p);
    await p.evaluate(() => { const M = window.__game.menus; M.push(() => M.garagePage()); });
    await shown(p, 's13'); await p.waitForTimeout(2500); await shot('garage_s13');
    const info = await p.evaluate(() => ({ first: window.__game.cars()[0].id, car: window.__game.save.car, dots: (document.querySelector('.fg-dots, .fg-count') || {}).textContent || '', primary: (document.querySelector('.fg-acts .fm-b.primary') || {}).textContent || '' }));
    console.log(v, 'garage', JSON.stringify(info));
    if (v === 'desk') {
      // the rear three-quarter: the deck without the wing
      await p.evaluate(() => { const g = window.__game; g.cam.pose = { a: 2.5, r: 5.6, y: 1.25, fill: 0.86 }; g.cam.init = false; });
      await p.waitForTimeout(1500); await shot('garage_s13_rear');
      await p.evaluate(() => { const g = window.__game; g.cam.pose = null; g.cam.init = false; });
      for (const id of ['ae86', 'zgt4', 'amggt3']) { await p.evaluate((id) => window.__game.selectCar(id), id); await shown(p, id); await p.waitForTimeout(1500); await shot('garage_' + id); }
      await p.evaluate(() => window.__game.selectCar('s13')); await shown(p, 's13');
    }
    await p.evaluate(() => { const M = window.__game.menus; M.push(() => M.carGridPage()); }); await p.waitForTimeout(2500); await shot('grid');
    const grid = await p.evaluate(() => { const cs = [...document.querySelectorAll('.cg-card')].filter((c) => c.style.display !== 'none'); const vis = cs.filter((c) => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); return { cards: cs.length, onScreen: vis.length, first: cs[0] && cs[0]._car && cs[0]._car.id, w: cs[0] && Math.round(cs[0].getBoundingClientRect().width) }; });
    console.log(v, 'grid', JSON.stringify(grid));
    // keyboard navigation in the denser grid: right, down, then ENTER picks a car
    const nav = await p.evaluate(() => { const M = window.__game.menus, a = M.focusEl && M.focusEl._car && M.focusEl._car.id; M.move(1, 0); const r = M.focusEl && M.focusEl._car && M.focusEl._car.id; M.move(0, 1); const d = M.focusEl && M.focusEl._car && M.focusEl._car.id; return { a, r, d }; });
    console.log(v, 'grid nav', JSON.stringify(nav));
    if (v === 'desk') {
      await p.evaluate(() => window.__game.menus.hideAll());
      await p.evaluate((m) => window.__game.menus.launch(m), MAP);
      await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
      await p.waitForTimeout(5000); await shot('track_s13');
      const drv = await p.evaluate(() => ({ car: window.__game.save.car, hp: Math.round(window.__game.veh.S.powerKW * 1.341), kit: window.__game.veh.S.cntLock }));
      console.log(v, 'track', JSON.stringify(drv));
    }
    await ctx.close();
  }
} finally { await b.close(); console.log('ERRORS', errs.length); for (const e of errs.slice(0, 20)) console.log(e); }
