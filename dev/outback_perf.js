// [outback] the project's laptop bench (dev/perf_bench.js: GPU ms per frame from EXT_disjoint_timer_query, five points round
// the lap, pixel ratio 1) at the laptop tiers. node dev/run_page.mjs <map> dev/outback_perf.js <port>  (1280x720, muted, take the lock)
const W = (await import('/dev/wave.js')).W; await W.ready(); W.play();
const P = await import('/dev/perf_bench.js');
const r = await P.run({ tiers: ['medium', 'mhigh'], pr: 1, frames: 16 });
return r;
