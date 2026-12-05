# Performance on laptop tiers

The standing rule (CONVENTIONS.md): MacBook Air-class laptops (base M-series, Intel / AMD integrated graphics) hold 60 fps on
the `medium` / `mhigh` tiers, which is what Auto starts them on (`autoTier` in `src/core/renderer.js`). This page is the
measured state of all 18 maps on those tiers (Dec 5, 2026, `[perf]`), what the safety nets do when a GPU is too slow, and
what was changed.

## How it is measured

Every number here comes from one M3 Max shared with several other agents' headless sessions, so **absolute GPU times are
noisy and ~4-6x faster than a base M1 / M2 Air**. Compare ratios, not milliseconds.

| Tool | What it does |
|---|---|
| `node dev/perf_maps.mjs --maps all --tag x` | The sweep: a page load per tier with Settings > quality set first (the level builds its scatter density and LOD for the tier it loads at), devicePixelRatio 1, 1280x720 and 1600x900; GPU p50 / p90 over 5 course points, draw calls, triangles, shadow casters, draw calls per pass. Writes `perf_<tag>.jsonl` |
| `python3 dev/perf_table.py a.jsonl [b.jsonl]` | The ranked tables below, or a before -> after table |
| `node dev/render_bench.mjs --quality medium --size 1280x720 --dpr 1 --script dev/perf_frames.js` | Frame kinds: GPU p50 / p90 of plain frames, car-probe frames (per cube face), mirror frames, far-shadow frames |
| `... --script dev/perf_who.js` | Every draw call by pass (main, probe face, mirror, sun / far sun / lamp shadow, post) with the object's path |
| `... --script dev/perf_toggle.js` / `dev/perf_cull.js` | Same-page A/B of a code switch (alternating rounds, same course points) |
| `node dev/drs_check.mjs` | The real rAF loop with dynamic resolution on and an artificial GPU load (`?gpuload=K`) |
| `node dev/drs_sim.mjs [--timer 0]` | Node rig: dynamic resolution on a simulated 60 Hz display, with or without GPU timer queries |

- **norm** = GPU ms / the calibration pass (a fixed 1024x1024 workload, `pipe.calibrate`, median of 4 reps at each of the 5
  points). A busy shared GPU slows both alike.
- **x valley** = norm against Skyreach Valley measured in the same batch (each sweep batch starts with the valley).
- **Air est.** = norm x the lowest calibration of the run x 5: a rough base-Air GPU time at full render scale. Dynamic
  resolution then renders at 0.7-1.0 scale (0.6 in a pinch), which takes roughly a third to a half off the pixel work.
- p90 matters as much as p50: a map with p90 twice its p50 hitches on a slow GPU even when its median fits.

<!-- tables -->

## The safety nets (verified Dec 5)

| Net | Where | What it does | Verified |
|---|---|---|---|
| Auto tier | `renderer.autoTier` + `benchmarkTier` at boot | The GPU's class sets the range (base Apple M / Intel / AMD iGPU: `mhigh`, M Pro / Max: `high`+), a ~10-frame benchmark of the loaded map with the car probe moves it within the range | read; the class table is unchanged |
| Dynamic resolution | `renderer.autoScale` (every ~0.5 s) | Frame interval and GPU time (timer queries) against 82 % of the frame: render scale 1 -> 0.9 -> 0.8 -> 0.7, back up only when the GPU time says the bigger size fits; 120 Hz displays settle for 60 at full sharpness when 0.9 cannot hold 120 | `drs_check.mjs`, below |
| Tier step-down | `autoScale` -> `game.onSlow` | Still slow at 0.7 for three windows: one tier down (never below medium; low only as a last resort). In a run it is deferred (`_tierDue`, scale 0.6 meanwhile) and applied at the next loading screen / menu | `drs_check.mjs`, below |
| Smoke budget | `game.trackLoad` -> `frameLoad` | A fast (0.25 s) frame-time watch shrinks the tire-smoke fill budget to 40 % during heavy moments | read |

`dev/drs_check.mjs` (Chromium, real rAF loop, `?drs=1`, quality auto, the car driving on Skyreach Valley at mhigh 1280x720):
with `window.__gpuload = 30` (30 extra calibration passes at the internal render size) the GPU frame went 4.5 -> 38.8 ms; the
scale stepped 1 -> 0.9 -> 0.8 -> 0.7 within 1.5 s, held 15.9 ms at 0.7 for three windows, then the tier drop was deferred
(`_tierDue = medium`) and the scale went to 0.6 (10.4 ms, inside the 13.7 ms budget). At the menu `applyDueTier()` switched
to medium and the scale returned to 1. Headless Chromium runs rAF at 120 Hz and did not throttle it to the GPU, so the
frame-interval path cannot be checked there.

**Fixed: dynamic resolution without GPU timer queries (Safari, Firefox).** With only the frame interval to go by, a step up
is a guess: it went up after the 8 s cool-down, was slow again half a second later and stepped down, every ~4.7 s forever.
`dev/drs_sim.mjs --timer 0` (60 Hz vsync, GPU = 3 ms + 16 ms x scale^2): 77 scale changes in 180 s and 6.1 % of frames
missed 60. Now a step up that is slow again within 3 s doubles the next wait (8, 16, 32, 60 s) and one that holds halves it:
11 changes, 0.9 % missed. With timer queries nothing changed (2 changes, settles at 0.8).

Known limits (not changed):
- A tier drop changes the renderer at once but the level keeps the scatter density / LOD it was built with until a
  different map loads (`loadMap` returns early for the same map). Medium's level (scatter 0.65, lodK 0.7) only arrives
  with the next map.
- Dynamic resolution only scales pixel work. Draw calls, triangles and shadow / probe passes do not shrink with it, so a map
  whose cost is mostly geometry (Karst, Night City's probe faces) gains less from 0.7 than the pixel share suggests.

## Where the frame goes on the heavy maps

`dev/perf_frames.js`, medium 1280x720 (GPU ms p50 by frame kind; the car probe draws one cube face every other frame on the
laptop tiers, the wet-road mirror the other frames):

| Map | plain frame | probe-face frame | mirror frame | notes |
|---|---|---|---|---|
| Skyreach Valley | 3.9 | 4.2 | - | the reference |
| The Lot | 4.6-5.2 | 6.8-8.2 | 8.0-10.1 | the wet-road mirror (planar 0.35, every other frame) costs ~3-5 ms a mirror frame; with the probe the frame alternates 4.6 / 8 ms |
| Night City | 11.3-14.2 | 14-19 | - | fragment-bound in the main view (polishU's breakdown in ROADMAP.md); probe faces ~530 draw calls |
| Sakura Pass | 5.7 | 5.4 | - | before the curve-mirror fix every frame near a mirror carried a second sun shadow pass |
| Karst Peaks | 4.4-5.9 | 6.6-9.9 | - | geometry-bound: 4.6 M triangles a plain frame, a probe face adds ~3.8 M (the pillars at full detail in a 96-192 px face) |
| Volcano Island | 5.6 | 5.5-6.5 | - | p90 spikes come from rare probe frames |

All maps show rare 20-60 ms probe frames in this harness; they do not follow a face or a place and look like other agents'
GPU work landing inside the timer query (the shared GPU), so the p90 column of the sweep is an upper bound.

Draw calls per frame (dev/perf_who.js, medium): Vineyard ~590 in the main view alone (its cypress lines are chunked into
instanced meshes of 1-3 trees each, 4 variants x 2-3 parts per 200 m chunk, out to 2.5 km); THE RING ~460 main + ~530 per
probe face (ring parts drawn per segment: service road, hull, dark rails, glow); Sakura ~315 main. On Intel / AMD iGPU laptops
WebGL submission is CPU-bound at roughly 10-20 us a call in Chrome / ANGLE, so these two are the CPU risks there even though
their GPU time is low (3 ms on the M3 Max).

## What changed (Dec 5, `[perf]`)

Each was measured in the same page against the old behaviour (alternating rounds at the same course points, medium
1280x720), which is the only comparison a shared GPU allows:

| Change | Where | Measured |
|---|---|---|
| Curve mirrors reuse the sun shadow map (no second shadow pass per frame) and redraw a face every other frame on medium / mhigh | `curvemirror.js` | Sakura near mirrors: GPU p50 9.58 -> 8.11 ms, p90 15.4 -> 9.7, draw calls 802 -> 672 |
| Frustum culling for the instanced sets (spheres refreshed when instances move) | `instcull.js`, called from `world.js` | Sakura calls 587 -> 439, triangles 4.0 -> 2.6 M, GPU -22 %; Island triangles -36 %, GPU -10 %; The Lot calls -28 %; Karst calls -13 % |
| Night City's ground clipmap drawn after the other opaques | `run/terrain.js` | Night City GPU 12.08 -> 11.29 ms, identical stills |
| Dynamic resolution backs off a failed step up | `core/renderer.js` | no-timer browsers: 77 -> 11 scale changes in 3 min, 6.1 -> 0.9 % missed frames |
| Dev: `?gpuload=K` | `core/photoreal.js` | test hook only |

## Open, by map (cheapest next wins, for the map owners)

- **Night City** (heaviest): fragment-bound; see polishU's breakdown in ROADMAP.md (district facades, street props, library
  buildings, lamp pool). Its map-wide merged instanced sets cannot be culled by camera; splitting `city2:buildings` and the
  street props into ~200 m cells would let the probe faces and the shadow map skip most of them.
- **Karst Peaks**: geometry-bound (4.6 M triangles a frame at medium, 8.4 M with a probe face). The pillars draw their near
  geometry in the probe faces; a probe-only far LOD (or `userData.noProbe` on the near column meshes with the far set
  taking their place in the probe) would cut ~3.8 M triangles from every other frame. Left to the karst work stream.
- **The Lot**: the wet-road mirror is the big cost (+3-5 ms a mirror frame at medium); `planar` 0.35 -> 0.25 or
  `planarEvery` 3 on medium are the knobs if the look allows.
- **Vineyard**: ~590 main-view draw calls; the cypress lines and the far LOD sets (`vine_geo.js lodInstances`, 1-3
  instances per chunk mesh) would draw in a handful of calls as one instanced mesh per variant and band, re-filled when the
  camera crosses a chunk.
- **THE RING**: ~460 main + ~530 per probe face; the ring parts (service road, hull, rails, glow) per segment could be
  merged per ~100 m, and its kit towers would benefit from the instanced culling once checked against the bend.
