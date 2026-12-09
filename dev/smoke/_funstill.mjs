// [fun] stills of a parked car: front-left 3/4 and rear-right 3/4, the camera held (muted, one headless slot)
//   node dev/smoke/_funstill.mjs <outdir> <map> ids...
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [out, MAP, ...IDS] = process.argv.slice(2);
const L = '/tmp/dw_headless.lock'; while (true) { try { fs.mkdirSync(L); break; } catch (e) { await new Promise((r) => setTimeout(r, 500)); } }
process.on('exit', () => { try { fs.rmdirSync(L); } catch (e) {} });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const id of IDS) {
    const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
    await p.addInitScript(() => { localStorage.setItem('driftworld.lb.name', 'tester'); });
    await p.goto(`http://127.0.0.1:5391/?dev&mute&map=${MAP}&car=${id}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot' && window.__game.menus, null, { timeout: 120000 });
    await p.evaluate((m) => window.__game.start(m), MAP);
    await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 180000 }).catch(() => {});
    await p.waitForTimeout(1500);
    for (const [k, fx, sx] of [['fl', 0.75, 0.65], ['rr', -0.75, -0.65]]) {
      await p.evaluate(([fx, sx]) => { const g = window.__game, c = g.camera, v = g.veh, L = (g.carOf(g.save.car).dims || {}).length || 4.5, d = Math.max(3.2, L * 1.25);
        const f = [Math.sin(v.h), Math.cos(v.h)], r = [-Math.cos(v.h), Math.sin(v.h)];
        g.updateCamera = () => {}; c.position.set(v.x + (f[0] * fx - r[0] * sx) * d, (v.y || 0) + 1.2 + L * 0.08, v.z + (f[1] * fx - r[1] * sx) * d); c.lookAt(v.x, (v.y || 0) + 0.5, v.z); c.fov = 45; c.updateProjectionMatrix(); }, [fx, sx]);
      await p.waitForTimeout(250); await p.screenshot({ path: `${out}/still_${id}_${k}.jpg`, quality: 75 });
    }
    console.log(id, 'errors', errs.length, errs.slice(0, 2));
    await p.context().close();
  }
} finally { await b.close(); }
