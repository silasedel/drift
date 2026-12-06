// [texres2] Before / after stills of the world-space detail (src/drift/detail.js): for each map, the first meshes with a
// detailed material are framed from the nearest road point (3 m up), drawn with the detail off and on, saved as JPEGs.
//   node dev/bg_locked.mjs node dev/detail_shots.mjs --port 5316 --out /path/to/dir [maps...]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const PORT = arg('--port', '5316'), OUT = arg('--out', '/tmp/dw_detail'), MAPS = argv.length ? argv : ['city', 'sakura', 'lot', 'island'];
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(`http://127.0.0.1:${PORT}/?mute&noprefetch`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 180000 });
  for (const id of MAPS) {
    await p.evaluate((id) => window.__game.start(id), id);
    await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
    await p.waitForTimeout(2000);
    const shots = await p.evaluate(async () => {
      const g = window.__game, cam = g.camera, tr = g.level.track, out = [], seen = new Set();
      const V = cam.position.constructor, list = [];
      g.level.root.traverse((o) => {
        if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || !m.userData._dtU || seen.has(m)) return;
        o.geometry.computeBoundingSphere(); const c = new V().copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
        list.push([c, m]); seen.add(m);
      });
      for (const [ctr, m] of list.slice(0, 2)) {
        let best = null; const a = tr.s0 ?? 0, bb = tr.s1 ?? tr.length;
        for (let s = a; s < bb; s += 5) { const d = Math.hypot(tr.x(s) - ctr.x, tr.z(s) - ctr.z); if (!best || d < best[0]) best = [d, s]; }
        const s = best[1]; cam.position.set(tr.x(s), tr.y(s) + 3, tr.z(s)); cam.lookAt(ctr.x, Math.max(tr.y(s) + 1, ctr.y), ctr.z); cam.updateMatrixWorld();
        const frame = (k) => { m.userData._dtU.uDt.value.z = k; for (let i = 0; i < 6; i++) g.renderer.render(1 / 60, g.time); return g.renderer.gl.domElement.toDataURL('image/jpeg', 0.9); };
        const k0 = m.userData._dtU.uDt.value.z, off = frame(0), on = frame(k0);
        out.push({ name: m.name, dist: Math.round(best[0]), off, on });
      }
      return out;
    });
    for (const [i, sh] of shots.entries()) for (const k of ['off', 'on']) fs.writeFileSync(path.join(OUT, `${id}_${i}_${k}.jpg`), Buffer.from(sh[k].split(',')[1], 'base64'));
    console.log(id, shots.map((x) => `${x.name} @${x.dist} m`).join(', ') || 'no detailed material');
    await p.evaluate(() => { try { window.__game.toMenu(); } catch (e) { /* */ } });
    await p.waitForTimeout(1000);
  }
} finally { await b.close(); }
