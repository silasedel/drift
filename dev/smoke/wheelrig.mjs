import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port, out, MAP = 'harbor', CAR = ''] = process.argv.slice(2);
const L = '/tmp/dw_headless.lock'; while (true) { try { fs.mkdirSync(L); break; } catch (e) { await new Promise((r) => setTimeout(r, 500)); } }
process.on('exit', () => { try { fs.rmdirSync(L); } catch (e) {} });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto(`http://127.0.0.1:${port}/?dev&mute&map=${MAP}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot' && window.__game.menus, null, { timeout: 120000 });
  if (CAR) await p.evaluate((c) => { window.__game.save.car = c; }, CAR);
  await p.evaluate((id) => window.__game.start(id), MAP);
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 180000 });
  await p.waitForTimeout(3000);
  const info = await p.evaluate(() => { const g = window.__game; let piv = null, sw = 0, morph = []; g.model.root.traverse((o) => { if (o.name === 'steering_pivot') piv = o; if (o.name === 'steering_wheel') sw++; if (o.name === 'driver_human' && o.morphTargetInfluences) morph.push(o.morphTargetInfluences.length); });
    g.updateCamera = () => {}; window.__piv = piv; return { car: g.save.car, piv: !!piv, sw, morph }; });
  console.log(JSON.stringify(info));
  const shot = async (name, steerKey) => {
    if (steerKey) await p.keyboard.down(steerKey);
    await p.waitForTimeout(900);
    await p.evaluate(() => { const g = window.__game, c = g.camera, T = window.__THREE || null; const piv = window.__piv || g.model.root; const w = piv.getWorldPosition(piv.position.clone()); const h = g.veh.h;
      // from the passenger side, a little behind and above the wheel, looking at it
      c.position.set(w.x + Math.cos(h) * 0.9 - Math.sin(h) * 0.35, w.y + 0.25, w.z - Math.sin(h) * 0.9 - Math.cos(h) * 0.35); c.lookAt(w); c.fov = 55; c.updateProjectionMatrix(); });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${name}.jpg`, quality: 75 });
    const m = await p.evaluate(() => { const g = window.__game; let w = null; g.model.root.traverse((o) => { if (o.name === 'driver_human' && o.morphTargetInfluences && !w) w = [...o.morphTargetInfluences].map((x) => +x.toFixed(2)); }); return { steer: +g.veh.steer.toFixed(3), w, rot: window.__piv ? +window.__piv.children[0].rotation.z.toFixed(2) : null }; });
    console.log(name, JSON.stringify(m));
    if (steerKey) await p.keyboard.up(steerKey);
  };
  await shot('w0', null); await shot('wL', 'ArrowLeft'); await shot('wR', 'ArrowRight');
  console.log('errors', errs.length, errs.slice(0, 3));
} finally { await b.close(); }
