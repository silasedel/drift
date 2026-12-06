// [texres2] Before / after stills of the world-space detail (src/drift/detail.js). For every detailed material on a map,
// the triangle of its meshes nearest the road is found; the camera stands off that surface along its normal (a little
// raised), close (3 m) and mid-range (12 m), and each view is drawn with the detail off and on in the same frame.
//   node dev/bg_locked.mjs node dev/detail_shots.mjs --port 5316 --out /path/to/dir [--k 0.3] [maps...]
//   --k overrides every rule's strength (tuning); the JPEGs are <map>_<material>_<close|mid>_<off|on>.jpg
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const PORT = arg('--port', '5316'), OUT = arg('--out', '/tmp/dw_detail'), K = arg('--k', null), MAPS = argv.length ? argv : ['city', 'sakura', 'lot', 'island'];
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(`http://127.0.0.1:${PORT}/?mute&noprefetch`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 180000 });
  for (const id of MAPS) {
    await p.evaluate((id) => window.__game.start(id), id);
    await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
    await p.waitForTimeout(2500);
    const shots = await p.evaluate(async (K) => {
      const g = window.__game, cam = g.camera, tr = g.level.track, V = cam.position.constructor, M4 = cam.matrixWorld.constructor;
      const a = tr.s0 ?? 0, bb = tr.s1 ?? tr.length, road = []; for (let s = a; s < bb; s += 4) road.push([tr.x(s), tr.y(s), tr.z(s)]);
      const roadD = (x, z) => { let d = 1e18; for (const r of road) d = Math.min(d, (r[0] - x) ** 2 + (r[2] - z) ** 2); return Math.sqrt(d); };
      const byMat = new Map();
      g.level.root.traverse((o) => { if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && m.userData._dtU) (byMat.get(m) || byMat.set(m, []).get(m)).push(o); });
      const out = [], p0 = new V(), p1 = new V(), p2 = new V(), e1 = new V(), e2 = new V(), n = new V(), M = new M4(), IM = new M4();
      for (const [m, meshes] of byMat) {
        let best = null;   // the triangle nearest the road (center within reach, area over 0.5 m^2), its point and normal
        for (const o of meshes) {
          o.updateWorldMatrix(true, false); const P = o.geometry.attributes.position, I = o.geometry.index, nt = (I ? I.count : P.count) / 3;
          const inst = o.isInstancedMesh ? Math.min(o.count, 40) : 1;
          for (let k = 0; k < inst; k++) {
            if (o.isInstancedMesh) { o.getMatrixAt(k, IM); M.multiplyMatrices(o.matrixWorld, IM); } else M.copy(o.matrixWorld);
            const step = Math.max(1, Math.floor(nt / 3000));
            for (let t = 0; t < nt; t += step) {
              const i0 = I ? I.getX(t * 3) : t * 3, i1 = I ? I.getX(t * 3 + 1) : t * 3 + 1, i2 = I ? I.getX(t * 3 + 2) : t * 3 + 2;
              p0.fromBufferAttribute(P, i0).applyMatrix4(M); p1.fromBufferAttribute(P, i1).applyMatrix4(M); p2.fromBufferAttribute(P, i2).applyMatrix4(M);
              n.crossVectors(e1.subVectors(p1, p0), e2.subVectors(p2, p0)); const area = n.length() / 2; if (area < 0.5) continue; n.normalize();
              const cx = (p0.x + p1.x + p2.x) / 3, cy = (p0.y + p1.y + p2.y) / 3, cz = (p0.z + p1.z + p2.z) / 3, d = roadD(cx, cz);
              const score = d < 6 ? 100 + (6 - d) : Math.abs(d - 10);   // beside the road (6-30 m, nearest 10 m) rather than under it
              if (!best || score < best.score) best = { d, score, c: new V(cx, cy, cz), n: n.clone() };
            }
          }
        }
        if (!best) continue;
        // face the camera side: the normal pointing toward the road (or up)
        const r0 = road.reduce((q, r) => ((r[0] - best.c.x) ** 2 + (r[2] - best.c.z) ** 2 < (q[0] - best.c.x) ** 2 + (q[2] - best.c.z) ** 2 ? r : q), road[0]);
        const toRoad = new V(r0[0] - best.c.x, 0, r0[2] - best.c.z); if (best.n.dot(toRoad) < 0 && best.n.y < 0.5) best.n.negate();
        const kOn = K != null ? +K : m.userData._dtU.uDt.value.z;
        for (const [tag, dist] of [['close', 3], ['mid', 12]]) {
          cam.position.copy(best.c).addScaledVector(best.n, dist); cam.position.y += dist * 0.25; cam.lookAt(best.c); cam.updateMatrixWorld();
          const frame = (k) => { m.userData._dtU.uDt.value.z = k; for (let i = 0; i < 8; i++) g.renderer.render(1 / 60, g.time); return g.renderer.gl.domElement.toDataURL('image/jpeg', 0.92); };
          out.push({ name: m.name, tag, roadD: Math.round(best.d), off: frame(0), on: frame(kOn) });
        }
        m.userData._dtU.uDt.value.z = kOn;
      }
      return out;
    }, K);
    for (const sh of shots) for (const k of ['off', 'on']) fs.writeFileSync(path.join(OUT, `${id}_${sh.name.replace(/[^\w.-]+/g, '_')}_${sh.tag}_${k}.jpg`), Buffer.from(sh[k].split(',')[1], 'base64'));
    console.log(id, [...new Set(shots.map((x) => `${x.name} (${x.roadD} m from the road)`))].join(', ') || 'no detailed material');
    await p.evaluate(() => { try { window.__game.toMenu(); } catch (e) { /* */ } });
    await p.waitForTimeout(1000);
  }
} finally { await b.close(); }
