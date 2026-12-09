// [fun] each new car on a map: load, drive a moment, a chase shot and a side shot. Muted, one headless slot.
//   node dev/smoke/funshot.mjs <port> <outdir> <map> ids...
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port, out, MAP, ...IDS] = process.argv.slice(2);
const L = '/tmp/dw_headless.lock'; while (true) { try { fs.mkdirSync(L); break; } catch (e) { await new Promise((r) => setTimeout(r, 500)); } }
process.on('exit', () => { try { fs.rmdirSync(L); } catch (e) {} });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const id of IDS) {
    const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
    await p.addInitScript(() => { localStorage.setItem('driftworld.lb.name', 'tester'); });
    await p.goto(`http://127.0.0.1:${port}/?dev&mute&map=${MAP}&car=${id}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot' && window.__game.menus, null, { timeout: 120000 });
    await p.evaluate((c) => { const g = window.__game; g.save.car = c; if (g.save.owned) g.save.owned[c] = true; }, id);
    await p.evaluate((m) => window.__game.start(m), MAP);
    await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 180000 }).catch(() => {});
    await p.keyboard.down('ArrowUp'); await p.waitForTimeout(2500); await p.keyboard.up('ArrowUp'); await p.waitForTimeout(800);
    const st = await p.evaluate(() => { const g = window.__game, v = g.veh; return { car: g.save.car, model: g.modelId, mass: Math.round(v.S && v.S.mass || 0), kmh: Math.round(v.speed * 3.6), y: +(v.y || 0).toFixed(2), state: g.state }; });
    await p.screenshot({ path: `${out}/fun_${id}_chase.jpg`, quality: 70 });
    await p.evaluate(() => { const g = window.__game, c = g.camera, v = g.veh; g.updateCamera = () => {}; const L = (g.carOf(g.save.car).dims || {}).length || 4.5, d = Math.max(4, L * 1.35); c.position.set(v.x + Math.cos(v.h) * d, (v.y || 0) + 1.4, v.z - Math.sin(v.h) * d); c.lookAt(v.x, (v.y || 0) + 0.6, v.z); c.fov = 45; c.updateProjectionMatrix(); });
    await p.waitForTimeout(120); await p.screenshot({ path: `${out}/fun_${id}_side.jpg`, quality: 70 });
    console.log(id, JSON.stringify(st), 'errors', errs.length, errs.slice(0, 2));
    await p.context().close();
  }
} finally { await b.close(); }
