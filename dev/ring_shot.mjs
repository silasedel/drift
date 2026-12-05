// [ring2] Screenshots of THE RING from points along the lap (muted headless Chromium; take /tmp/dw_headless.lock first).
//   node dev/ring_shot.mjs <port> <outDir> [s,s,...] [--look=up|back] [--w=1600 --h=900] [--q=medium]
//   --look=out: from the car out through the glass toward the sun (space must stay black-blue) [ring5]
// Each shot parks the car at lap distance s (metres from the line), lets a few frames settle and saves <outDir>/ring_<s>.jpg.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const args = process.argv.slice(2), flag = (k, d) => { const a = args.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const [port = '5181', out = '.', list = '60,900,1700,2600,3300,4400,5600,6500,7600,8600'] = args.filter((a) => !a.startsWith('--'));
const W = +flag('w', 1600), H = +flag('h', 900), look = flag('look', ''), q = flag('q', '');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 300)); if (/\[ring|\[track\]/.test(t)) console.log('console:', t.slice(0, 300)); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev${q ? '&q=' + q : ''}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  const t0 = Date.now();
  await p.evaluate(() => window.__game.start('ring'));
  await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 240000 });
  if (!args.includes('--hud')) await p.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; } canvas { visibility: visible !important; }' });
  console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(await p.evaluate(() => window.__game.level.ringStats)), JSON.stringify(await p.evaluate(() => [window.__game.level.ringTowers, window.__game.level.ringTrees, window.__game.level.ringPark])));
  if (args.includes('--perf')) {   // the project's laptop bench (dev/perf_bench.js): GPU ms per frame per tier, five points round the lap
    const r = await p.evaluate(async () => { const P = await import('/dev/perf_bench.js'); return await P.run({ tiers: ['medium', 'mhigh', 'high'], pr: 1, frames: 16 }); });
    console.log('perf', JSON.stringify(r, null, 0).slice(0, 3000));
  }
  if (args.includes('--switch')) {   // leave THE RING for another map: the bend, the scene hooks and the sky turn must be gone
    const other = flag('switch', 'valley') === 'true' ? 'valley' : flag('switch', 'valley');
    await p.evaluate((id) => window.__game.start(id), other);
    await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 240000 });
    await p.waitForTimeout(1500);
    const r = await p.evaluate(async () => { const B = (await import('/src/drift/ringbend.js')).BEND, g = window.__game; return { map: g.mapId, bend: B.w, skyRot: g.level.sky.mesh.rotation.z, hooked: g.level.scene.onBeforeRender !== Object.getPrototypeOf(g.level.scene).onBeforeRender }; });
    console.log('switch', JSON.stringify(r));
    await p.screenshot({ type: 'jpeg', quality: 80, path: `${out}/switch_${other}.jpg` });
  }
  if (args.includes('--finish')) {   // the line: a car rolling at 108 km/h 60 m before the end of the lap must finish it, be moved back one period, and keep its road
    await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 30000 });
    const r = await p.evaluate(async () => {
      const g = window.__game, road = g.level.road, v = g.veh, S = road.sLine + road.lapLength - 60, pose = road.pose(S, 0, {});
      v.reset(pose.x, pose.z, pose.h, 30); v.hintS = S; g.cam.init = false; const x0 = v.x;
      await new Promise((res) => setTimeout(res, 3500));
      return { x0: +x0.toFixed(1), x1: +v.x.toFixed(1), s: +(v.hintS - road.sLine).toFixed(1), t: +v.t.toFixed(2), laps: g.run.laps.length, finished: !!g.run.finished, state: g.state, camX: +g.camera.position.x.toFixed(1) };
    });
    console.log('finish', JSON.stringify(r));
  }
  if (flag('eval', '')) console.log('eval', JSON.stringify(await p.evaluate(async (src) => { const AT = await import('/src/run/atmos.js'); return eval(src); }, decodeURIComponent(flag('eval', '')))));   // [ringv2] e.g. --eval=AT.ATMOS.uniforms.uAtFog2.value.x%3D0
  for (const s of list.split(',').map(Number)) {
    await p.evaluate(({ s, look }) => {
      const g = window.__game, road = g.level.road, S = road.sLine + s, pose = road.pose(S, 0, {}), v = g.veh;
      v.reset(pose.x, pose.z, pose.h, 0); v.hintS = S; v.y = road.surface(pose.x, pose.z, S, {}).y; g.cam.init = false;
      g.state = 'play'; g.run && (g.run.finished = false);
      g._shotLook = look;
    }, { s, look });
    if (look) await p.evaluate((look) => {   // a fixed camera instead of the chase view: up (the arch overhead), high (a crane shot), side
      const g = window.__game; if (!g._uc0) g._uc0 = g.updateCamera;
      g.updateCamera = function () {
        const c = this.camera, v = this.veh, f = [Math.sin(v.h), Math.cos(v.h)];
        if (look === 'up') { c.position.set(v.x - f[0] * 7, v.y + 1.6, v.z - f[1] * 7); c.lookAt(v.x + f[0] * 30, v.y + 34, v.z + f[1] * 30); c.fov = 75; }
        else if (look === 'high') { c.position.set(v.x - f[0] * 60, v.y + 45, v.z - f[1] * 60); c.lookAt(v.x + f[0] * 200, v.y + 40, v.z + f[1] * 200); c.fov = 70; }
        else if (look === 'out') { c.position.set(v.x, v.y + 2, v.z); c.lookAt(v.x + 60, v.y + 60, v.z + 100); c.fov = 70; }   // [ring5] out through the glass toward the sun
        else if (look === 'side') { c.position.set(v.x + f[1] * 9 - f[0] * 3, v.y + 1.4, v.z - f[0] * 9 - f[1] * 3); c.lookAt(v.x, v.y + 0.8, v.z); c.fov = 50; }
        c.updateProjectionMatrix();
      };
    }, look);
    await p.waitForTimeout(1600);
    if (!args.includes('--hud')) await p.evaluate(() => { const main = window.__game.renderer.gl.domElement; for (const el of document.querySelectorAll('body *')) if (el !== main && !el.contains(main)) el.style.setProperty('display', 'none', 'important'); });   // menus, HUD, the phone-pairing QR
    const buf = await p.screenshot({ type: 'jpeg', quality: 88 });
    fs.writeFileSync(`${out}/ring_${s}${look ? '_' + look : ''}.jpg`, buf);
    const perf = await p.evaluate(() => { const r = window.__game.renderer, i = r.gl.info; return { calls: i.render.calls, tris: i.render.triangles, q: r.qualityName }; });
    console.log('shot', s, JSON.stringify(perf));
  }
  console.log('ERRORS', errs.length); errs.slice(0, 12).forEach((e) => console.log(' ', e));
} finally { await b.close(); }
