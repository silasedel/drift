// [bgv2] Background-layer audit stills: chase cam round the course plus high / wide free-camera views out to the horizon, muted,
// under the machine-wide headless lock (/tmp/dw_headless.lock). Quality 'high' with DRS off so the stills are comparable.
//   node dev/bg_shots.mjs --port 5305 --out /path/dir --tag before highland [vine ...]
//   options: --chase 0.05,0.18,...  (fractions of the course)   --wide 0.3:400:60,...  (fraction : metres out (+right/-left) : height)
//            --only chase|wide   --q medium
// Stills: <out>/<map>_<tag>_c<pct>.jpg (chase) and <out>/<map>_<tag>_w<pct><L|R><h>.jpg (wide). A probe of the far layers is printed.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a.splice(i, 2)[1] : d; };
const PORT = opt('port', 5305), OUT = opt('out', '.'), TAG = opt('tag', 'x'), Q = opt('q', 'high'), ONLY = opt('only', '');
const CH = opt('chase', '0.03,0.15,0.27,0.4,0.52,0.64,0.76,0.88,0.97').split(',').map(Number);
const WD = opt('wide', '0.2:-1:60,0.2:1:60,0.5:-1:80,0.5:1:80,0.8:-1:40,0.8:1:40').split(',').map((s) => s.split(':').map(Number));
const maps = a.length ? a : ['highland'];
fs.mkdirSync(OUT, { recursive: true });
const lock = '/tmp/dw_headless.lock';
const t0 = Date.now(); while (true) { try { fs.mkdirSync(lock); break; } catch (e) { if (Date.now() - t0 > 40 * 60e3) throw new Error('lock timeout'); await new Promise((r) => setTimeout(r, 400)); } }
console.log('lock after', ((Date.now() - t0) / 1000).toFixed(0), 's');
const release = () => { try { fs.rmdirSync(lock); } catch (e) {} };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const m of maps) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
    p.on('console', (msg) => { if (msg.type() === 'error') errs.push(msg.text().slice(0, 300)); });
    await p.goto(`http://127.0.0.1:${PORT}/?dev&mute&map=${m}`, { waitUntil: 'load' });
    const r = await p.evaluate(async ({ CH, WD, Q, ONLY }) => {
      const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true;
      const R = g.renderer; R.applyQuality(Q); g.level.setupShadows && g.level.setupShadows(R.q); if (R.drs) R.drs.on = false; R.pipe && R.pipe.setScale && R.pipe.setScale(1); W.play();
      const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.88); };
      const len = g.level.road.sFinish - g.level.road.sStart, out = {}, T = g.level.terrain;
      if (ONLY !== 'wide') for (const f of CH) { W.at(len * f, 0.5, 18); W.drive(1, () => ({ throttle: 0.35 })); for (let i = 0; i < 6; i++) R.render(0.016, g.time); out['c' + Math.round(f * 100)] = grab(); }
      if (ONLY !== 'chase') for (const [f, side, up] of WD) {
        const s = len * f, r = g.level.road, tr = g.level.track, A = r.pose(r.sStart + s, 0, {}), B = r.pose(r.sStart + s, side * 600, {});
        g.level.focusS = r.sStart + s; g.camera.position.set(A.x, tr.y(r.sStart + s) + up, A.z); g.camera.up.set(0, 1, 0);
        g.camera.lookAt(B.x, tr.y(r.sStart + s) + up * 0.55, B.z); g.camera.fov = 62; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
        g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true);
        if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
        for (let i = 0; i < 8; i++) R.render(0.016, g.time);
        out['w' + Math.round(f * 100) + (side < 0 ? 'L' : 'R') + up] = grab();
      }
      const names = {}; g.level.root.traverse((o) => { if (o.isMesh && /far|Backdrop|sea|water|loch|range|shore|impost/i.test(o.name)) names[o.name] = (names[o.name] || 0) + 1; });
      out.probe = { terrain: T ? { ox: T.ox, oz: T.oz, sx: T.sx, sz: T.sz } : null, far: g.camera.far, lochY: g.level.track.lochY, names, len: Math.round(len) };
      return out;
    }, { CH, WD, Q, ONLY });
    for (const [k, v] of Object.entries(r)) if (typeof v === 'string' && v.startsWith('data:image')) fs.writeFileSync(`${OUT}/${m}_${TAG}_${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
    console.log(m, JSON.stringify(r.probe), 'errors', errs.length, errs.slice(0, 3).join(' | '));
    await p.close();
  }
} finally { await b.close(); release(); }
