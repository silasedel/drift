// [modshop] Does every step show on the car? (muted, one headless Chromium; take /tmp/dw_headless.lock first; DEV server)
//   node dev/modvisual_audit.mjs [port=5312] [outdir=.] [sheetCars=s13,ae86,chaser,rtr,gr86,z33] [mode=all|audit|sheets]
// audit: every car x every MOD SHOP step (modtiers.js rowOptions on a stock car): the car is dressed with the step alone and
//   its visual signature (carmods.js visualSig: parts added, ride height, camber, tire profile, rims, calipers) compared
//   with the stock car's; an angle kit counts as visible where the model has steering nodes (the preview turns the wheels
//   to the kit's lock). Prints a table per row (cars that show it / cars offered it) and every car / step with no change.
// sheets: tires (stock / sport / drift / semi-slick), suspension (stock / street / race) and the angle kit (at lock) on
//   the sheet cars, from the shop's wheel camera -> <outdir>/vis_<set>_<car>.jpg
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [PORT = '5312', OUT = '.', CARS = 's13,ae86,chaser,rtr,gr86,z33', MODE = 'all'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errs = [];
try {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'QA TESTER'); } catch (e) { /* */ } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|mqtt/i.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(500); }
  await p.evaluate(() => { const M = window.__game.menus; M.push(() => M.garagePage()); });
  await p.waitForFunction(() => window.__game.garageOn, null, { timeout: 60000 });
  const show = (id) => p.evaluate(async (id) => { const g = window.__game; try { await g.selectCar(id); } catch (e) { return 'fail'; } return g.modelId; }, id);
  if (MODE !== 'sheets') {
    const ids = await p.evaluate(() => window.__game.carList.map((c) => c.id));
    const tally = {}, none = [];
    for (const id of ids) {
      if ((await show(id)) !== id) { console.log('load failed', id); continue; }
      const r = await p.evaluate(async (id) => {
        const g = window.__game, car = g.carOf(id), T = await import('/src/drift/modtiers.js'), CM = await import('/src/drift/carmods.js'), M = g.model, out = [];
        g.dress(M, car, {}); const s0 = CM.visualSig(M), steer = !!(M.steer && M.steer.length);
        for (const rid of Object.keys(T.ROWS)) {
          for (const o of T.rowOptions(rid, car, car._info || {}, {}).slice(1)) {
            const inst = T.withOption(rid, {}, o); g.dress(M, car, inst);
            const vis = CM.visualSig(M) !== s0 || (!!inst.angle && steer);
            out.push([rid, o.id, vis]);
          }
        }
        g.dress(M, car); return out;
      }, id);
      for (const [rid, oid, vis] of r) { const k = rid + ':' + oid, t = tally[k] || (tally[k] = [0, 0]); t[1]++; if (vis) t[0]++; else none.push(`${id} ${k}`); }
    }
    console.log('== shows on the car (cars / cars offered), per step');
    for (const [k, [v, n]] of Object.entries(tally)) console.log(`${k.padEnd(16)} ${String(v).padStart(2)}/${n}${v < n ? '' : '  all'}`);
    console.log('== no visible change (car step)');
    const byStep = {}; for (const x of none) { const [car, k] = x.split(' '); (byStep[k] = byStep[k] || []).push(car); }
    for (const [k, cars] of Object.entries(byStep)) console.log(`${k.padEnd(16)} ${cars.length}: ${cars.join(' ')}`);
  }
  if (MODE !== 'audit') {
    await p.evaluate(() => { window.__game.menus.layer.style.display = 'none'; });
    const SETS = { tire_stock: [{}, 0], tire_sport: [{ tires: 'tSport' }, 0], tire_drift: [{ tires: 'tDrift' }, 0], tire_semi: [{ tires: 'tSemi' }, 0],
      susp_stock: [{}, 0], susp_street: [{ susp: 'coilS' }, 0], susp_race: [{ susp: 'coilT', angle: 'angle2' }, 0], angle_kit: [{ susp: 'coilT', angle: 'angle2' }, 1] };
    for (const id of CARS.split(',')) {
      if ((await show(id)) !== id) continue;
      for (const [set, [inst, steer]] of Object.entries(SETS)) {
        await p.evaluate(([id, inst, steer, set]) => { const g = window.__game; g.dress(g.model, g.carOf(id), inst); g.previewSteer = steer ? -52 * Math.PI / 180 * 0.92 : null; g.cam.focus = set.startsWith('susp') ? 'side' : 'wheel'; }, [id, inst, steer, set]);
        await p.waitForTimeout(set === 'tire_stock' ? 2600 : 1400);
        fs.writeFileSync(`${OUT}/vis_${set}_${id}.jpg`, await p.screenshot({ type: 'jpeg', quality: 82 }));
      }
      await p.evaluate((id) => { const g = window.__game; g.previewSteer = null; g.cam.focus = null; g.dress(g.model, g.carOf(id)); }, id);
    }
  }
} finally { await b.close(); console.log('ERRORS', errs.length); for (const e of errs.slice(0, 20)) console.log(e); }
