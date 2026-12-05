// [art] backdrop check: chase stills on the maps with the user's horizon strips. node dev/bd_shots.mjs --port 5310 vine highland ...
// Run it under /tmp/dw_headless.lock (see TESTING_AND_PUBLISHING) with a dev server on the port. Muted. Stills land in dev/shots/bd_<map>_<pct>.jpg.
import { chromium } from 'playwright-core';
const a = process.argv.slice(2), pi = a.indexOf('--port'), PORT = pi >= 0 ? a.splice(pi, 2)[1] : 5310, maps = a.length ? a : ['vine', 'highland', 'karst', 'outback', 'pg'];
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const m of maps) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(`http://127.0.0.1:${PORT}/?dev&mute&map=${m}`, { waitUntil: 'load' });
  const r = await p.evaluate(async (m) => {
    const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true;
    const R = g.renderer; R.applyQuality('high'); g.level.setupShadows(R.q); R.drs.on = false; R.pipe.setScale(1); W.play();
    const len = g.level.road.sFinish - g.level.road.sStart, out = [];
    for (const f of [0.12, 0.4, 0.7]) { W.at(len * f); W.step(40); out.push(await W.shot(`bd_${m}_${Math.round(f * 100)}`)); }
    return { map: g.mapId, bd: !!g.level.scene.getObjectByName('Backdrop') };
  }, m);
  console.log(JSON.stringify(r), 'errors', errs.length, errs.slice(0, 2).join(' | '));
  await p.close();
}
await b.close();
