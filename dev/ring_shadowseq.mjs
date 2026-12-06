// [ring2] (r4) THE RING's shadow steadiness: the car rolls slowly along the course with the chase camera, a frame every
// `--dt` ms; the frames are saved and the mean absolute change of the ground below the horizon between consecutive frames
// is printed (shadows that swim or flicker raise it; smooth motion keeps it low and even). Take /tmp/dw_headless.lock.
//   node dev/ring_shadowseq.mjs <port> <outDir> <s> [--q=bentshadow] [--n=10] [--dt=120] [--kmh=6]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const args = process.argv.slice(2), flag = (k, d) => { const a = args.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const [port = '5302', out = '/tmp/ring_shadowseq', s0 = '600'] = args.filter((a) => !a.startsWith('--'));
const n = +flag('n', 10), dt = +flag('dt', 120), kmh = +flag('kmh', 6), q = flag('q', '');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  await p.goto(`http://127.0.0.1:${port}/?mute&dev${q ? '&' + q : ''}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  await p.evaluate(() => window.__game.start('ring'));
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 240000 });
  await p.evaluate(() => { const main = window.__game.renderer.gl.domElement; for (const el of document.querySelectorAll('body *')) if (el !== main && !el.contains(main)) el.style.setProperty('display', 'none', 'important'); });
  await p.evaluate(([s, kmh]) => { const g = window.__game, road = g.level.road, S = road.sLine + s, pose = road.pose(S, 0, {}), v = g.veh; v.reset(pose.x, pose.z, pose.h, kmh / 3.6); v.hintS = S; v.y = road.surface(pose.x, pose.z, S, {}).y; g.cam.init = false; g.keys && (g.keys.up = false); }, [+s0, kmh]);
  await p.waitForTimeout(1500);
  const frames = [];
  for (let k = 0; k < n; k++) {
    await p.evaluate((kmh) => { const v = window.__game.veh, sp = Math.hypot(v.vx, v.vz) || 1, f = kmh / 3.6 / sp; v.vx *= f; v.vz *= f; }, kmh);   // hold the speed
    const buf = await p.screenshot({ type: 'png' }); fs.writeFileSync(`${out}/f${String(k).padStart(2, '0')}.png`, buf); frames.push(buf);
    await p.waitForTimeout(dt);
  }
  // mean absolute change of the lower half (the ground) between consecutive frames, in the page (no image libraries here)
  const diffs = await p.evaluate(async (list) => {
    const load = (b64) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/png;base64,' + b64; });
    const ims = await Promise.all(list.map(load)), W = ims[0].width, H = ims[0].height, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
    const px = ims.map((im) => { g.drawImage(im, 0, 0); return g.getImageData(0, Math.floor(H * 0.55), W, Math.floor(H * 0.3)).data; });
    const out = []; for (let k = 1; k < px.length; k++) { let s = 0; for (let i = 0; i < px[k].length; i += 4) s += Math.abs(px[k][i] - px[k - 1][i]) + Math.abs(px[k][i + 1] - px[k - 1][i + 1]) + Math.abs(px[k][i + 2] - px[k - 1][i + 2]); out.push(+(s / (px[k].length / 4) / 3).toFixed(2)); }
    return out;
  }, frames.map((f) => f.toString('base64')));
  console.log('ground change per frame', JSON.stringify(diffs), 'mean', (diffs.reduce((a, x) => a + x, 0) / diffs.length).toFixed(2), 'max', Math.max(...diffs));
} finally { await b.close(); }
