// [carlook] the car on a map: chase-camera stills (dev/cine_shots.js) and the laptop bench (dev/perf_bench.js) at medium.
// Run: CL_MAP=sakura CL_SCRIPT=dev/carlook_track.js CL_TAG=after [CL_CAR=ae86] node dev/carlook_shots.mjs <port> x medium
if (window.CL_CAR && g.save.car !== window.CL_CAR) { await g.selectCar(window.CL_CAR); }
const C = await import('/dev/cine_shots.js');
const shots = await C.shots('cl' + (window.CL_TAG || ''), [0.18, 0.52], 'medium');
const P = await import('/dev/perf_bench.js');
const perf = await P.run({ tiers: ['medium'], pr: 1 });
const m = perf.tiers && perf.tiers.medium;
return { shots, gpu: m && m.gpu, gpuP90: m && m.gpuP90, cpu: m && m.cpu, calls: m && m.calls, tris: m && m.tris, stages: m && m.stages };
