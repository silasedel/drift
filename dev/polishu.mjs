// [polishU] Look-dev / perf runner for the older-map polish pass (The Lot, Airfield, Harbor Yard, Night City).
//   node dev/polishu.mjs <map[,map...]> <outDir> [--port=5301] [--views=road,high] [--perf] [--tier=mhigh] [--prefix=before]
// Loads each map muted in headless Chromium (under the machine-wide headless lock), takes the views from
// dev/polishu_views.js (chase stills at road level and elevated free-camera looks), writes <outDir>/<prefix>_<map>_<view>.jpg,
// and with --perf runs dev/perf_bench.js on medium (GPU ms per frame, calls, tris) and prints it as JSON.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const ARG = process.argv.slice(2), pos = ARG.filter((a) => !a.startsWith('--'));
const flag = (k, d) => { const a = ARG.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(k.length + 3) : true) : d; };
const maps = (pos[0] || 'lot').split(','), out = pos[1] || 'dev/shots/polishu', port = flag('port', '5301');
const views = flag('views', '') ? String(flag('views')).split(',') : null, prefix = flag('prefix', 'shot'), tier = flag('tier', 'mhigh');
const perfTiers = String(flag('perfTiers', 'medium')).split(',');
fs.mkdirSync(out, { recursive: true });
const LOCK = '/tmp/dw_headless.lock';
for (;;) { try { fs.mkdirSync(LOCK); break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', release); process.on('SIGINT', () => { release(); process.exit(130); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const mapId of maps) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 300)); if (t.startsWith('[polishU]')) console.log(t); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    const t0 = Date.now();
    await p.goto(`http://127.0.0.1:${port}/?mute&dev&quality=${tier}${flag('car') ? '&car=' + flag('car') : ''}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    await p.evaluate((q) => { const g = window.__game; if (g.settings) g.settings.quality = q; g.renderer.applyQuality(q); }, tier);
    await p.evaluate((id) => window.__game.start(id), mapId);
    await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
    const load = ((Date.now() - t0) / 1000).toFixed(0);
    const shots = await p.evaluate(async ([id, vs, bm]) => { const V = await import('/dev/polishu_views.js'); return bm ? V.beamShots(id, bm) : V.shoot(id, vs); }, [mapId, views, flag('beams', '')]);
    for (const [name, url] of Object.entries(shots.img || {})) fs.writeFileSync(`${out}/${prefix}_${mapId}_${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`== ${mapId} load ${load} s, views ${Object.keys(shots.img || {}).join(' ')}`, JSON.stringify(shots.info || {}));
    if (flag('perf')) {
      const r = await p.evaluate(async (tiers) => { const P = await import('/dev/perf_bench.js'); return P.run({ tiers, pr: 1, frames: 16 }); }, perfTiers);
      for (const [t, v] of Object.entries(r.tiers)) console.log(`PERF ${mapId} ${t} gpu ${v.gpu} p90 ${v.gpuP90} cpu ${v.cpu} calls ${v.calls} tris ${v.tris} tex ${v.textures} texMB ${v.texMB} progs ${v.programs}`);
    }
    if (flag('profile')) {   // [polishU] where a frame goes: stages per pass, draw calls / triangles per pass with the heaviest objects, each feature's cost
      const r = await p.evaluate(async () => { const P = await import('/dev/perf_bench.js'); const run = await P.run({ tiers: ['medium'], pr: 1, frames: 16 }); const t = P.tally({ tier: 'medium', at: 0.35, frames: 2, top: 12 }); const ab = await P.ab({ tier: 'medium' }); return { m: run.tiers.medium, t, ab }; });
      console.log('PROFILE', mapId, JSON.stringify({ gpu: r.m.gpu, cpu: r.m.cpu, calls: r.m.calls, tris: r.m.tris, stages: r.m.stages, parts: r.m.parts }));
      for (const [k, v] of Object.entries(r.t)) console.log('PASS', mapId, k, v.calls, 'calls', v.ktris, 'ktris', JSON.stringify(v.top));
      console.log('AB', mapId, JSON.stringify(r.ab));
    }
    if (flag('eval')) { const body = fs.readFileSync(flag('eval'), 'utf8'); const r = await p.evaluate(`(async () => { ${body} })()`); console.log('EVAL', mapId, JSON.stringify(r)); }   // [polishU]
    if (flag('cost')) {   // [polishU] GPU ms per scene group (hidden one at a time) and the heaviest meshes
      const G = { lot: { set: 'LotSet', skyline: 'far:skyline', tires: 'tires|tyre|Rubber', wear: 'wear:', glow: 'Halo|Glow|halo|glow', terrain: 'errain', road: 'Road|road', car: 'body_|CarShadow|wheel|tire_', beams: 'lampBeam', inst: '^inst' },
        city: { bld: 'city:bld_|city:tower_', district: 'city2:', roofs: 'roofplant|roofmembrane|backs', trees: 'palm|oak|lime', cones: 'lampCones|lightpools', lampArm: 'lamp_arm', props: 'city:(st_|fu_|sg_|car_)|kit:', terrain: 'errain', road: 'Road|road', beams: 'lampBeam', glow: 'Halo|Glow|halo|glow', tunnel: 'tun' } }[mapId] || {};
      const X = { terrainMesh: "const L = []; g.scene.traverse((o) => { if (o.isMesh && o.visible && o.material && o.material.customProgramCacheKey && /terrain/.test(o.material.customProgramCacheKey())) { o.visible = false; L.push(o); } }); return () => L.forEach((o) => { o.visible = true; });",
        pool: "const K = await import('/src/drift/dress_kit.js'); const v = K.POOL.on.value; K.POOL.on.value = 0; return () => { K.POOL.on.value = v; };",
        lights: "const L = []; g.scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) { L.push([o, o.intensity]); o.intensity = 0; } }); return () => L.forEach(([o, i]) => { o.intensity = i; });" };
      const r = await p.evaluate(async ([groups, extra]) => { const C = await import('/dev/polishu_cost.js'); return { c: await C.cost({ groups, extra }), h: C.heavy(25) }; }, [G, X]);
      console.log('COST', mapId, JSON.stringify(r.c)); for (const l of r.h) console.log('HEAVY', mapId, l);
    }
    console.log('ERRORS', errs.length); errs.slice(0, 8).forEach((e) => console.log('  ', e));
    await p.close();
  }
} finally { await b.close(); release(); }
