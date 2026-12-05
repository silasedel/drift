// [artd] medium-tier GPU ms (dev/perf_bench.js), compact: node dev/artd_run.mjs <map> dev/artd_perf.js <port>
const W = (await import('/dev/wave.js')).W; await W.ready(); W.play();
const P = await import('/dev/perf_bench.js');
const r = await P.run({ tiers: ['medium'], pr: 1, frames: 30, stages: false });
const t = r.tiers.medium || {};
return { map: r.map, gpu: t.gpu, gpuP90: t.gpuP90, gpuAvg: t.gpuAvg, cpu: t.cpu, calls: t.calls, tris: t.tris, texMB: t.texMB };
