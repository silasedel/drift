// [perf] Per-map laptop-tier sweep: GPU median / p90, draw calls, triangles and shadow casters of every map at the laptop
// tiers and window sizes, in one headless Chromium session (muted, under the headless lock), normalised two ways so runs on a
// shared GPU compare: by the calibration pass (pipe.calibrate, a fixed 1024x1024 workload timed right before each tier) and
// by a reference map measured in the same session (the calibration is the median of 4 reps at each of the 5 course points) (--ref, default valley = Skyreach Valley).
//   node dev/perf_maps.mjs --maps valley,lot,city --tiers medium,mhigh --sizes 1280x720,1600x900 --port 5331 --tag before
//        [--frames 12] [--out dir] [--q "extra=1"]
// devicePixelRatio 1 (a 1080p-class laptop window): the tiers' own pixel ratios (1.1 / 1.25) are capped at 1, so 1280x720
// renders 1280x720. Each map: a fresh page (?mute&dev), started and the countdown run out, then for each size dev/perf_bench.js
// run() at the tiers, plus one passes() frame per tier (shadow-pass calls) and a count of the shadow-casting meshes.
// Each tier gets its own page load with Settings > quality set to it first: the level builds its density and LOD for the
// quality it loads at (run/level.js LEVEL_QUALITY: medium scatter 0.65 / lodK 0.7, mhigh 1.0 / 0.8), as the game does.
// Prints one JSON line per map and writes them all to <out>/perf_<tag>.jsonl.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const A = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const ALL = ['lot', 'valley', 'heights', 'redrock', 'ring', 'circuit', 'cota', 'outback', 'harbor', 'city', 'island', 'coast', 'sakura', 'airfield', 'vine', 'pg', 'highland', 'karst'];
const maps = A.maps && A.maps !== 'all' ? String(A.maps).split(',') : ALL, tiers = String(A.tiers || 'medium,mhigh').split(',');
const sizes = String(A.sizes || '1280x720,1600x900').split(',').map((s) => s.split('x').map(Number));
const tag = A.tag || 'run', port = A.port || 5331, frames = +(A.frames || 12), extra = A.q ? '&' + A.q : '';
const out = A.out || '/Users/silasedel/dw_overnight/shots/perf'; fs.mkdirSync(out, { recursive: true });
const file = path.join(out, `perf_${tag}.jsonl`);

const LOCK = '/tmp/dw_headless.lock';
let held = false;
const release = () => { if (!held) return; held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
process.on('exit', release); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { release(); process.exit(1); });

const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const id of maps) {
   const res = { map: id, sizes: {} }, errs = [], t0 = Date.now();
   for (const tier of tiers) {
    const ctx = await b.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, deviceScaleFactor: 1 });
    await ctx.addInitScript((q) => { try { const K = 'driftworld.save.v1', s = JSON.parse(localStorage.getItem(K) || '{}'); s.settings = { ...(s.settings || {}), quality: q }; s.assistV3 = 1; localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* private */ } }, tier);
    const p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 400)));
    try {
      await p.goto(`http://127.0.0.1:${port}/?mute&dev${extra}`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
      await p.evaluate((mid) => window.__game.start(mid), id);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 180000 });
      await p.evaluate(async () => { const W = (await import('/dev/wave.js')).W; await W.ready(); W.play(); });
      for (const [w, h] of sizes) {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
        const key = w + 'x' + h; res.sizes[key] = res.sizes[key] || {};
        res.sizes[key][tier] = (await p.evaluate(async ({ tiers, frames }) => {
          const P = await import('/dev/perf_bench.js'), g = window.__game, R = g.renderer;
          R.resize();
          const r = await P.run({ tiers, frames, pr: null, stages: false, calibEach: true });
          const o = {};
          for (const t of tiers) {
            const T = r.tiers[t];
            R.applyQuality(t); g.level.setupShadows(R.q);
            const W = (await import('/dev/wave.js')).W, len = g.level.road.sFinish - g.level.road.sStart; W.at(len * 0.5, 0, 22); W.step(4);
            const ps = P.passes({ top: 4 });
            // shadow casters: visible meshes flagged castShadow (instanced: one object, `inst` instances)
            let casters = 0, inst = 0;
            g.scene.traverseVisible((m) => { if ((m.isMesh || m.isInstancedMesh) && m.castShadow) { casters++; inst += m.isInstancedMesh ? m.count : 1; } });
            o[t] = { size: T.size, gpu: T.gpu, gpuP90: T.gpuP90, calib: T.calib, cpu: T.cpu, calls: T.calls, ktris: Math.round(T.tris / 1000), casters, casterInst: inst,
              pass: Object.fromEntries(Object.entries(ps).map(([k, v]) => [k, [v.calls, v.ktris]])), topShadow: ps.shadow ? ps.shadow.topCalls : [], topMain: ps.main ? ps.main.topCalls : [], texMB: T.texMB, rtMB: T.rtMB, level: g.level.q && [g.level.q.scatter, g.level.q.lodK || 1] };
          }
          return o;
        }, { tiers: [tier], frames }))[tier];
      }
    } catch (e) { res.fail = (res.fail || '') + tier + ': ' + String(e).slice(0, 300) + ' '; }
    await ctx.close();
   }
   res.secs = Math.round((Date.now() - t0) / 1000); res.errors = errs.length; res.err = errs.slice(0, 3);
   const line = JSON.stringify(res); console.log(line); fs.appendFileSync(file, line + '\n');
  }
} finally { await b.close(); release(); }
