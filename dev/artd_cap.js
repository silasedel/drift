// [artd] Road-level review frames: the chase camera every STEP m of the course plus a few elevated views.
//   node dev/run_page.mjs <map> dev/artd_cap.js <port>   (under the headless lock; frames land in dev/shots/artd_<map>_<tag>_*.jpg)
// Settings come from localStorage 'artd' ({ tag, step, ups, only:[s...] }) so one file serves every pass.
const W = (await import('/dev/wave.js')).W; await W.ready();
const g = W.g, R = g.renderer;
let o = {}; try { o = JSON.parse(localStorage.getItem('artd') || '{}'); } catch (e) {}
const tag = o.tag || 'b', STEP = o.step || 150;
try { R.applyQuality(o.tier || 'high'); R.q.pixelRatio = 1; R.resize(); g.level.setupShadows && g.level.setupShadows(R.q); } catch (e) {}
W.play();
const r = g.level.road, len = Math.round(r.sFinish - r.sStart), id = g.mapId, out = [];
const list = o.only || []; if (!o.only) for (let s = 20; s < len - 10; s += STEP) list.push(s);
for (const s of list) {
  W.at(s, o.t || 0, 18); W.step(20);
  out.push(await W.shot(`artd_${id}_${tag}_${String(s).padStart(4, '0')}`, 960));
}
const ups = o.ups || [0.15, 0.4, 0.65, 0.9];
for (const f of ups) { const s = Math.round(len * f); out.push(await W.look(`artd_${id}_${tag}_up${Math.round(f * 100)}`, s, 40, 30, s + 120, 0, 0, 60)); }
// free views: [name, s, t, up, s2, t2, up2, fov]
for (const v of o.looks || []) out.push(await W.look(`artd_${id}_${tag}_${v[0]}`, ...v.slice(1)));
let perf = null;
if (o.perf) { const P = await import('/dev/perf_bench.js'); const r = await P.run({ tiers: ['medium'], pr: 1, frames: 30, stages: false }); const t = r.tiers.medium || {}; perf = { gpu: t.gpu, gpuP90: t.gpuP90, gpuAvg: t.gpuAvg, cpu: t.cpu, calls: t.calls, tris: t.tris }; }
const st = g.level && (g.level.natOutback || g.level.pgStats || null);
return { id, len, n: out.length, perf, stats: st && JSON.stringify(st).slice(0, 300) };
