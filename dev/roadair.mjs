// [ledge] a driver following the road's center line at a held speed on terrain maps (built game, muted, under a lock slot): how often an axle leaves the road,
// how long, at what speed; any tumble. node dev/bg_locked.mjs node dev/roadair.mjs [maps] [kmh] (a preview of the build on :5315)
import { chromium } from 'playwright-core';
const maps = (process.argv[2] || 'highland,outback,heights').split(','), KMH = +(process.argv[3] || 110);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await p.goto('http://localhost:5315/?mute', { waitUntil: 'load' }); await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
for (const mp of maps) {
  await p.evaluate((id) => window.__game.start(id), mp);
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 240000 });
  const r = await p.evaluate(async (KMH) => {
    const g = window.__game, road = g.level.road, tr = road.track, v = g.veh, st = { n: 0, offF: 0, offR: 0, air: 0, maxAirT: 0, tum: 0, maxKmh: 0, ev: [] };
    const orig = g.input.update.bind(g.input);
    g.input.update = function (dt) { const s = orig(dt), la = v.hintS + 8 + v.speed * 0.4, h = tr.heading(la), x = tr.x(la), z = tr.z(la), want = Math.atan2(x - v.x, z - v.z);
      let e = want - v.h; e = Math.atan2(Math.sin(e), Math.cos(e)); s.steer = Math.max(-1, Math.min(1, -e * 2.5)); s.digital = false; s.throttle = v.speed < KMH / 3.6 ? 1 : 0.15; s.brake = v.speed > KMH / 3.6 + 3 ? 0.4 : 0; s.handbrake = 0; return s; };
    for (let k = 0; k < 600; k++) { await new Promise((q) => setTimeout(q, 50)); const A = g._air; st.n++; st.maxKmh = Math.max(st.maxKmh, v.speed * 3.6);
      if (A && A.live) { if (A.cF === false) st.offF++; if (A.cR === false) st.offR++; if (A.on) { st.air++; st.maxAirT = Math.max(st.maxAirT, A.t); if (st.ev.length < 8) st.ev.push(Math.round(v.hintS) + '@' + Math.round(v.speed * 3.6)); } }
      if (g.run && g.run.roll && g.run.roll.tumble) st.tum++; if (g.state !== 'play') break; }
    g.input.update = orig; return st; }, KMH);
  console.log(mp.padEnd(9), JSON.stringify(r));
}
console.log('ERRORS', errs.length, errs.slice(0, 3).join(' | ')); await b.close();
