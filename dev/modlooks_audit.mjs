// [modshop] Looks audit (muted, one headless Chromium; run it through dev/bg_locked.mjs; needs the DEV server):
//   node dev/modlooks_audit.mjs <mode> [port=5312] [outdir=.] [cars=all|a,b]
// tips: every car with each exhaust (cat-back, titanium, straight): what carmods.js found (outlets, radius, how) and a shot
//       from behind and one from below the bumper -> tips_<exhaust>_<view>_<car>.jpg
// fmic: every car with its turbo / supercharger steps: where the intercooler went or why not, a head-on and a three-quarter
//       shot -> fmic_<step>_<view>_<car>.jpg
// rims: the listed cars in every wheel finish (and stock) -> rims_<part>_<car>.jpg
// ui:   the garage, the mod shop (performance, exhaust, looks, wheels), paint (before / during / after a click) and tune
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [MODE = 'tips', PORT = '5312', OUT = '.', CARS = 'all'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errs = [];
const shot = async (p, name) => fs.writeFileSync(`${OUT}/${name}.jpg`, await p.screenshot({ type: 'jpeg', quality: 82 }));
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
  await p.evaluate(() => { const g = window.__game; clearTimeout(g._pmT); g.prewarmModsSoon = () => {}; });
  const ids = CARS === 'all' ? await p.evaluate(() => window.__game.carList.map((c) => c.id)) : CARS.split(',');
  const show = (id) => p.evaluate(async (id) => { const g = window.__game; try { await g.selectCar(id); } catch (e) { return 'fail'; } return g.modelId; }, id);
  const hideUI = () => p.evaluate(() => { window.__game.menus.layer.style.display = 'none'; });
  const dress = (id, inst, focus) => p.evaluate(async ([id, inst, focus]) => {
    const g = window.__game, car = g.carOf(id), C = await import('/src/drift/career.js'), CM = await import('/src/drift/carmods.js');
    const ok = Object.values(inst).every((q) => C.PART[q] && C.PART[q].ok(car._info || {}));
    g.dress(g.model, car, inst); g.cam.focus = focus;
    const F = CM.FIT.get(id) || {}, ud = g.model.userData || {};
    return { ok, miss: ud._modMiss || [], tips: F.tipInfo || null, clusters: (F.tipClusters || []).filter((c) => c.tip), ex: car.exhausts, tipWhy: F.tipWhy || null, fmic: F.fmicInfo || null, fmicWhy: F.fmicWhy || null, parts: (ud._modParts || []).map((o) => o.name) };
  }, [id, inst, focus]);
  if (MODE === 'tips') {
    await hideUI();
    for (const id of ids) {
      if ((await show(id)) !== id) { console.log('load failed', id); continue; }
      let first = true;
      for (const ex of ['catback', 'catbackTi', 'straight']) {
        const r = await dress(id, { exhaust: ex }, 'exhaust');
        if (!r.ok) { console.log(`  ${id}: no exhaust parts (not offered)`); break; }
        if (ex === 'catback') console.log(`  ${id}: ${r.tips ? JSON.stringify(r.tips) : 'NO TIPS: ' + r.tipWhy}\n      manifest ${JSON.stringify(r.ex)} tip-shaped clusters ${JSON.stringify(r.clusters)}`);
        if (ex === 'straight' || (ex === 'catback' && process.env.TIPS_ALL)) {
          await p.waitForTimeout(first ? 3600 : 1800); first = false; await shot(p, `tips_${ex}_rear_${id}`);
          await p.evaluate(() => { window.__game.cam.focus = 'under'; }); await p.waitForTimeout(1800); await shot(p, `tips_${ex}_under_${id}`);
        }
      }
      await p.evaluate((id) => { const g = window.__game; g.cam.focus = null; g.dress(g.model, g.carOf(id)); }, id);
    }
  }
  if (MODE === 'fmic') {
    await hideUI();
    for (const id of ids) {
      if ((await show(id)) !== id) { console.log('load failed', id); continue; }
      const steps = await p.evaluate(async (id) => { const T = await import('/src/drift/modtiers.js'), g = window.__game, car = g.carOf(id); return T.rowOptions('power', car, car._info || {}, {}).filter((o) => !o.stock).map((o) => ({ id: o.id, name: o.name, parts: o.parts })); }, id);
      if (!steps.length) { console.log(`  ${id}: no forced-induction steps`); continue; }
      let first = true;
      for (const s of steps) {
        const inst = {}; for (const q of s.parts) inst[await p.evaluate((q) => import('/src/drift/career.js').then((C) => C.PART[q].slot), q)] = q;
        const r = await dress(id, inst, 'nose');
        const has = r.parts.includes('mod_fmic'), vent = r.parts.includes('mod_vent');
        console.log(`  ${id} ${s.name}: ${has ? 'intercooler ' + JSON.stringify(r.fmic) : vent ? 'vented hood instead (' + r.fmicWhy + ')' : r.fmicWhy ? 'nothing shown (' + r.fmicWhy + ')' : 'no intercooler with this step'}`);
        if (!has && !vent) continue;
        await p.waitForTimeout(first ? 3600 : 1800); first = false; await shot(p, `fmic_${s.id}_nose_${id}`);
        await p.evaluate(() => { window.__game.cam.focus = 'front'; }); await p.waitForTimeout(1800); await shot(p, `fmic_${s.id}_front_${id}`);
      }
      await p.evaluate((id) => { const g = window.__game; g.cam.focus = null; g.dress(g.model, g.carOf(id)); }, id);
    }
  }
  if (MODE === 'rims') {
    await hideUI();
    // with cars=all: the stock rim color of every car (material color x its texture's average), then one car per base color
    let pick = ids;
    if (CARS === 'all') {
      const col = {};
      for (const id of ids) {
        if ((await show(id)) !== id) continue;
        col[id] = await p.evaluate(() => {
          const g = window.__game, w = (g.model.wheels || [])[0]; if (!w) return null; let r = 0, gg = 0, bb = 0, n = 0;
          w.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { const role = (m.userData && m.userData.role) || ''; if (!/^rim/.test(role) && !/rim/i.test(o.name)) continue; if (/tire|disc|caliper/.test(role)) continue;
            let c = [m.color.r, m.color.g, m.color.b];
            if (m.map && m.map.image) { try { const cv = document.createElement('canvas'); cv.width = cv.height = 16; const x = cv.getContext('2d'); x.drawImage(m.map.image, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let a = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { a[0] += d[i]; a[1] += d[i + 1]; a[2] += d[i + 2]; } c = c.map((v, k) => v * Math.pow(a[k] / 256 / 255, 2.2)); } catch (e) { /* */ } }
            const k = o.geometry.index ? o.geometry.index.count : 1; r += c[0] * k; gg += c[1] * k; bb += c[2] * k; n += k; } });
          return n ? [r / n, gg / n, bb / n].map((v) => Math.pow(v, 1 / 2.2)) : null;
        });
      }
      const cls = (c) => { const mx = Math.max(...c), mn = Math.min(...c), L = (mx + mn) / 2, s = mx - mn; let h = 0; if (s > 0.02) { h = mx === c[0] ? ((c[1] - c[2]) / s) % 6 : mx === c[1] ? (c[2] - c[0]) / s + 2 : (c[0] - c[1]) / s + 4; h = (h * 60 + 360) % 360; }
        if (L < 0.16) return 'black'; if (s > 0.12 && h > 70 && h < 170) return 'green'; if (s > 0.15 && h >= 38 && h <= 62 && L > 0.35) return 'gold'; if (s > 0.12 && h >= 15 && h < 40) return 'bronze'; if (L > 0.72 && s < 0.12) return 'white'; if (s < 0.12) return 'silver'; return 'other'; };
      const by = {}; for (const [id, c] of Object.entries(col)) { if (!c) continue; const k = cls(c); (by[k] = by[k] || []).push(id); console.log(`  ${id}: stock rims ${c.map((v) => v.toFixed(2)).join(' ')} -> ${k}`); }
      pick = ['green', 'black', 'white', 'gold', 'bronze', 'silver'].map((k) => by[k] && by[k][0]).filter(Boolean);
      console.log(`  rim sheet cars: ${pick.join(', ')} (${['green', 'black', 'white', 'gold', 'bronze', 'silver'].map((k) => k + ' ' + ((by[k] || []).length)).join(', ')})`);
    }
    for (const id of pick) {
      if ((await show(id)) !== id) { console.log('load failed', id); continue; }
      let first = true;
      for (const part of ['stock', 'rWhite', 'rGun', 'rGold', 'rBlack', 'rChrome', 'rBronze', 'r5Chrome']) {
        await dress(id, part === 'stock' ? {} : { rims: part }, 'wheel');
        await p.waitForTimeout(first ? 3600 : 1500); first = false; await shot(p, `rims_${part}_${id}`);
      }
      await p.evaluate((id) => { const g = window.__game; g.cam.focus = null; g.dress(g.model, g.carOf(id)); }, id);
    }
  }
  if (MODE === 'ui') {
    const id = ids[0] === 'all' ? 's13' : ids[0];
    await show(id); await p.waitForTimeout(3000); await shot(p, 'ui_garage');
    await p.click('.fg-shopb'); await p.waitForTimeout(2500); await shot(p, 'ui_shop_perf');
    await p.evaluate(() => { const r = document.querySelector('.ms-row[data-row="exhaust"]'); r && r.click(); }); await p.waitForTimeout(2200); await shot(p, 'ui_shop_exhaust');
    await p.evaluate(() => { const r = document.querySelector('.ms-row[data-row="power"]'); r && r.click(); }); await p.waitForTimeout(2200); await shot(p, 'ui_shop_power');
    await p.evaluate(() => { document.querySelector('.ms-tab[data-tab="looks"]').click(); }); await p.waitForTimeout(1500);
    await p.evaluate(() => { const r = document.querySelector('.ms-row[data-row="wheels"]'); r && r.click(); }); await p.waitForTimeout(2600); await shot(p, 'ui_shop_wheels');
    const thumbs = await p.evaluate(() => document.querySelectorAll('.ms-opts.wheels .ms-opt .ic img').length);
    console.log(`  wheel tiles rendered: ${thumbs}`);
    await p.evaluate(() => { const r = document.querySelector('.ms-row[data-row="wing"]'); r && r.click(); }); await p.waitForTimeout(2200); await shot(p, 'ui_shop_wing');
    await p.evaluate(() => { const t = document.querySelector('.ms-tab[data-tab="tune"]'); t && t.click(); }); await p.waitForTimeout(2200); await shot(p, 'ui_tune');
    await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
    await p.evaluate(() => { const t = document.querySelector('.ms-tab[data-tab="paint"]'); t && t.click(); }); await p.waitForTimeout(2200); await shot(p, 'ui_paint');
    // a click on a swatch: the coat sweeps over the car (shots during and after)
    await p.evaluate(() => { const sw = [...document.querySelectorAll('.ps-sw')].find((x) => !x.classList.contains('on')); sw && sw.click(); });
    for (const t of [250, 300, 300]) { await p.waitForTimeout(t); await shot(p, `ui_paint_sweep_${t}_${Date.now() % 100000}`); }
    await p.waitForTimeout(1200); await shot(p, 'ui_paint_after');
    const txt = await p.evaluate(() => (document.querySelector('#ui') || document.body).innerText);
    console.log('  hint words on screen: ' + ((txt.match(/ENTER|Q E|\bTUNE\b.*\bT\b|LEVEL \d|CLASS|REP\b|No visible change|Rest on|PRESS ANY KEY/gi) || []).join(', ') || 'none'));
  }
  console.log(`ERRORS ${errs.length}${errs.length ? '\n' + errs.slice(0, 8).join('\n') : ''}`);
} finally { await b.close(); }
