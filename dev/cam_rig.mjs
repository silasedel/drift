// [cam] camera / motion blur rig: runs a page-side script (a file whose body is an async function of (W, g, K)) on a map in
// the dev build, muted, one headless Chromium. Run it under the machine-wide lock:
//   node dev/bg_locked.mjs node dev/cam_rig.mjs --port 5377 --map sakura,city --js dev/cam_plans/survey.js --tag before [--w 1280 --h 720]
// K (dev/cam_lib.js): snap(name) saves the frame just rendered (dev/shots/<name>.jpg, no re-render: the blur needs the real
// frame-to-frame motion), car(id) swaps the car, cruise(secs, kmh) drives the bot at a held speed, gpu(frames) GPU ms per stage.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const PORT = arg('port', 5377), MAPS = arg('map', 'sakura').split(','), TAG = arg('tag', 'x'), JS = arg('js'), W = +arg('w', 1280), H = +arg('h', 720), Q = arg('q', 'high');
const body = fs.readFileSync(JS, 'utf8');
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const MAP of MAPS) {
const p = await b.newPage({ viewport: { width: W, height: H } }); const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); if (m.text().startsWith('[cam]')) console.log(m.text()); });
await p.goto(`http://127.0.0.1:${PORT}/?dev&mute&map=${MAP}`, { waitUntil: 'load' });
try {
  const r = await p.evaluate(async ({ body, Q, MAP, TAG }) => {
    const W = (await import('/dev/wave.js')).W, K = (await import('/dev/cam_lib.js')).K; await W.ready(); const g = window.__game; g.muted = true;
    const R = g.renderer; R.applyQuality(Q); g.level.setupShadows(R.q); R.drs.on = false; R.pipe.setScale(1); W.play();
    const fn = new Function('W', 'g', 'K', 'MAP', 'TAG', `return (async () => { ${body} })();`);
    return await fn(W, g, K, MAP, TAG);
  }, { body, Q, MAP, TAG });
  console.log(JSON.stringify(r, null, 1));
} catch (e) { console.log('FAIL', String(e).slice(0, 600)); }
console.log(MAP, 'errors', errs.length, errs.slice(0, 4).join(' | '));
await p.close();
}
await b.close();
