// [modshop] Visual-part fit audit (muted, one headless Chromium; take /tmp/dw_headless.lock first; needs the DEV server).
//   node dev/modfit_audit.mjs [port=5312] [outdir=.] [sheetCars=s13,ae86,...] [mode=all|audit|sheets] [sets=rear_duck,rear_street (sheets: only these)]
// audit: every car in the manifest is loaded in the garage and dressed with each visual part alone; prints, per part, the
//        cars where carmods.js hid it (_modMiss: it could not be seated) and the cars where a fitted part's bounds break out
//        of the body (wider than the car + 3 cm, a roof part higher than the roof + 8 cm, a part below the ground).
// sheets: front / rear / side three-quarter shots of each part set on the sheet cars -> <outdir>/fitshot_<set>_<car>.jpg
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [PORT = '5312', OUT = '.', CARS = 's13,ae86,mx5,chaser,s14rb,rtr,r35,veloce', MODE = 'all', ONLY = ''] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const PARTS = { gt: { wing: 'gtwing' }, swan: { wing: 'swan' }, street: { wing: 'streetwing' }, duck: { wing: 'ducktail' }, twin: { wing: 'twinwing' }, roof: { roof: 'roofwing' }, lip: { lip: 'lip' }, skirts: { skirts: 'skirts' }, diffuser: { diffuser: 'diff' }, vent: { hood: 'vent' }, fmic: { fmic: 'fmic' }, tips: { tip: 'tipTi' } };
// each set: the parts and the MOD SHOP camera preset (garage.js FOCUS) it is seen from
const SETS = { rear_gt: [{ wing: 'gtwing', diffuser: 'diff', tip: 'tipTi' }, 'rear'], rear_swan: [{ wing: 'swan' }, 'rear'], rear_street: [{ wing: 'streetwing' }, 'rear'], rear_duck: [{ wing: 'ducktail' }, 'rear'], rear_twin: [{ wing: 'twinwing' }, 'rear'], side_gt: [{ wing: 'gtwing' }, 'side'], side_swan: [{ wing: 'swan' }, 'side'], rear_roof: [{ roof: 'roofwing' }, 'rear'], front_kit: [{ lip: 'lip', hood: 'vent', fmic: 'fmic' }, 'front'], front_fmic: [{ fmic: 'fmic' }, 'front'], side_kit: [{ skirts: 'skirts', lip: 'lip', diffuser: 'diff' }, 'side'], wheel_brakes: [{ brakes: 'brk2', rims: 'r5Bronze', susp: 'coilS' }, 'wheel'] };
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errs = [];
try {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 800 } }); const p = await ctx.newPage();
  await ctx.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'QA TESTER'); } catch (e) { /* */ } });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|mqtt/i.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(500); }
  await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (m) { const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); } });
  await p.evaluate(() => { const M = window.__game.menus; M.push(() => M.garagePage()); });
  await p.waitForFunction(() => window.__game.garageOn, null, { timeout: 60000 });
  // main's mod prewarm (prewarm.js) re-dresses the car with its fitted build 1.5 s after it is shown, unless a shop is open;
  // this audit dresses with the menu hidden, so it is off here
  await p.evaluate(() => { const g = window.__game; clearTimeout(g._pmT); g.prewarmModsSoon = () => {}; });
  const show = (id) => p.evaluate(async (id) => { const g = window.__game; try { await g.selectCar(id); } catch (e) { return 'fail'; } return g.modelId; }, id);
  if (MODE !== 'sheets') {
    const ids = await p.evaluate(() => window.__game.carList.map((c) => c.id));
    const miss = {}, bad = {};
    for (const id of ids) {
      if ((await show(id)) !== id) { console.log('load failed', id); continue; }
      const r = await p.evaluate(([id, PARTS]) => {
        const g = window.__game, car = g.carOf(id), M = g.model, out = {};
        const body = M.body || M.root, W = (car.dims && car.dims.width) || 1.8, top = (car.dims && car.dims.height) || 1.3;
        for (const [k, inst] of Object.entries(PARTS)) {
          g.dress(M, car, inst);
          const ud = M.userData || {}, parts = ud._modParts || [];
          const res = { miss: (ud._modMiss || []).length > 0, issues: [], aero: ud._aeroHidden || 0 };
          body.updateMatrixWorld(true); const inv = body.matrixWorld.clone().invert();
          for (const o of parts) {
            if (o.name === 'mod_glow') continue;
            // bounds in body space
            let x0 = 9, x1 = -9, y0 = 9, y1 = -9; o.updateMatrixWorld(true);
            o.traverse((m) => { if (!m.isMesh) return; const P = m.geometry.attributes.position, mw = m.matrixWorld;
              for (let i = 0; i < P.count; i += 7) { const e = mw.elements, x = P.getX(i), y = P.getY(i), z = P.getZ(i);
                const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14], f = inv.elements;
                const lx = f[0] * wx + f[4] * wy + f[8] * wz + f[12], ly = f[1] * wx + f[5] * wy + f[9] * wz + f[13];
                x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly); } });
            if (Math.max(-x0, x1) > W / 2 + 0.03) res.issues.push(`wide ${(Math.max(-x0, x1) * 2).toFixed(2)}>${W.toFixed(2)}`);
            if (k === 'roof' || k === 'vortex') { if (y1 > top + 0.08) res.issues.push(`high ${y1.toFixed(2)}>${top.toFixed(2)}`); }
            if (y0 < 0.0) res.issues.push(`below ground ${y0.toFixed(2)}`);
          }
          out[k] = res;
        }
        g.dress(M, car);
        return out;
      }, [id, PARTS]);
      const why = await p.evaluate(async (id) => { const F = (await import('/src/drift/carmods.js')).FIT.get(id) || {}; return { roof: F.roofWhy, skirts: F.skirtWhy, vent: F.ventWhy, wing: F.wingWhy, trim: F.wingTrim, lip: F.lipWhy, fmic: F.fmicWhy, fmicInfo: F.fmicInfo, lipInfo: F.lipInfo, W: (window.__game.carOf(id).dims || {}).width }; }, id);
      if (why.lipInfo) console.log(`  ${id} lip: ${why.lipInfo.w} m wide (car ${why.W}), outer edge ${why.lipInfo.half} m from center`);
      if (why.fmicInfo) console.log(`  ${id} fmic: ${why.fmicInfo.w} x ${why.fmicInfo.h} m, tanks ${why.fmicInfo.tanks}`);
      if (why.trim) console.log(`  ${id} duck/street lid: ${why.trim}`);
      for (const k of ['gt', 'street', 'duck']) if (r[k] && r[k].miss && why.wing) console.log(`  ${id} ${k}: ${why.wing}`);
      for (const k of ['roof', 'skirts', 'vent', 'lip', 'fmic']) if (r[k] && r[k].miss && why[k]) console.log(`  ${id} ${k}: ${why[k]}`);
      if (r.gt && r.gt.aero) console.log(`  ${id} factory aero hidden under an aftermarket wing: ${r.gt.aero} faces`);
      for (const [k, v] of Object.entries(r)) { if (v.miss) (miss[k] = miss[k] || []).push(id); if (v.issues.length) (bad[k] = bad[k] || []).push(`${id}(${v.issues.join(',')})`); }
    }
    // which cars the shop offers the body-colored spoilers on (career.js: not on WINGED / TAILED cars)
    const offered = await p.evaluate(async () => { const C = await import('/src/drift/career.js'); return window.__game.carList.filter((c) => C.partsFor(c._info).some((q) => q.id === 'ducktail')).map((c) => c.id); });
    console.log(`== ducktail / lip spoiler offered on ${offered.length}: ${offered.join(' ')}`);
    console.log('== hidden (could not be seated), per part');
    for (const k of Object.keys(PARTS)) console.log(`${k.padEnd(9)} ${(miss[k] || []).length}/${ids.length}  ${(miss[k] || []).join(' ')}`);
    console.log('== fitted but out of bounds');
    for (const k of Object.keys(PARTS)) console.log(`${k.padEnd(9)} ${(bad[k] || []).length}  ${(bad[k] || []).join(' ')}`);
  }
  if (MODE !== 'audit') {
    await p.evaluate(() => { window.__game.menus.layer.style.display = 'none'; });
    for (const id of CARS.split(',')) {
      if ((await show(id)) !== id) continue;
      for (const [set, [inst, a]] of Object.entries(SETS).filter(([k]) => !ONLY || ONLY.split(',').includes(k))) {
        await p.evaluate(([id, inst, a]) => { const g = window.__game; g.dress(g.model, g.carOf(id), inst); g.cam.focus = a; }, [id, inst, a]);
        await p.waitForTimeout(set === Object.keys(SETS)[0] ? 3600 : 2200);   // the first set of a car: the camera comes from the orbit
        fs.writeFileSync(`${OUT}/fitshot_${set}_${id}.jpg`, await p.screenshot({ type: 'jpeg', quality: 82 }));
      }
      await p.evaluate((id) => { const g = window.__game; g.cam.focus = null; g.dress(g.model, g.carOf(id)); }, id);
    }
  }
} finally { await b.close(); console.log('ERRORS', errs.length); for (const e of errs.slice(0, 20)) console.log(e); }
