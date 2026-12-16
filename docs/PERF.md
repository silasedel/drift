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

## Ranked: all 18 maps after the changes (Dec 5, merged main incl. polishU pass 2)

Ranked by GPU time against Skyreach Valley in the same batch ("raw x valley"). On this shared GPU the calibration pass
swung more than the maps did (1.6-3.7 ms for the same workload within minutes), so the calibrated columns ("norm",
"norm x valley", "Air est.") are shown for completeness but are less reliable than the raw ratio. Draw calls are the most
in any one frame over the course points (main view + shadow maps + a probe face + post); "shadow calls" counts one frame's
shadow-pass draws, "casters" the visible meshes flagged castShadow (instances in brackets). Raw lines:
`dw_overnight/shots/perf/perf_before.jsonl`, `perf_after.jsonl` (`python3 dev/perf_table.py` reprints them).

Lowest calibration of the run: 1.57 ms

#### medium at 1280x720

| # | map | GPU ms (p50 / p90) | raw x valley | norm | norm x valley | Air est. ms | calls | tris k | casters (inst) | shadow calls |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | city | 10.3 / 13.79 | 2.62 | 2.85 | 1.52 | 22.3 | 568 | 4725 | 90 (570) | 0 |
| 2 | karst | 6.74 / 8.57 | 1.72 | 3.15 | 1.68 | 24.7 | 432 | 13287 | 150 (3991) | 56 |
| 3 | lot | 6.51 / 7.29 | 1.66 | 4.15 | 2.22 | 32.5 | 478 | 1487 | 135 (736) | 0 |
| 4 | sakura | 4.98 / 7.93 | 1.27 | 2.75 | 1.47 | 21.6 | 466 | 3820 | 281 (3420) | 90 |
| 5 | harbor | 4.43 / 4.93 | 1.13 | 1.98 | 0.97 | 15.5 | 382 | 3144 | 158 (7393) | 39 |
| 6 | island | 4.17 / 4.61 | 1.07 | 2.02 | 0.99 | 15.9 | 485 | 3854 | 171 (11604) | 42 |
| 7 | valley | 3.91 / 4.27 | 1.00 | 2.05 | 1.00 | 16.1 | 354 | 1996 | 133 (2573) | 60 |
| 8 | ring | 3.28 / 4.01 | 0.83 | 1.41 | 0.76 | 11.1 | 1563 | 5630 | 662 (1402) | 124 |
| 9 | vine | 3.27 / 3.64 | 0.83 | 1.66 | 0.89 | 13.0 | 893 | 4623 | 485 (7642) | 136 |
| 10 | highland | 3.15 / 3.93 | 0.81 | 1.74 | 0.85 | 13.7 | 370 | 2120 | 88 (1436) | 30 |
| 11 | coast | 2.85 / 3.09 | 0.73 | 1.57 | 0.77 | 12.4 | 404 | 2317 | 220 (4524) | 91 |
| 12 | outback | 2.59 / 2.92 | 0.66 | 1.42 | 0.68 | 11.1 | 394 | 3615 | 226 (563) | 65 |
| 13 | airfield | 2.48 / 2.71 | 0.63 | 1.36 | 0.67 | 10.7 | 345 | 1381 | 183 (1094) | 60 |
| 14 | redrock | 2.44 / 2.59 | 0.62 | 1.28 | 0.61 | 10.0 | 336 | 3129 | 149 (777) | 41 |
| 15 | heights | 2.36 / 2.73 | 0.60 | 1.36 | 0.65 | 10.6 | 280 | 1868 | 105 (2807) | 39 |
| 16 | circuit | 2.26 / 2.54 | 0.58 | 1.34 | 0.64 | 10.5 | 406 | 2369 | 166 (686) | 77 |
| 17 | cota | 2.15 / 2.34 | 0.55 | 1.28 | 0.61 | 10.0 | 389 | 2242 | 176 (763) | 59 |
| 18 | pg | 2.04 / 2.22 | 0.52 | 1.21 | 0.59 | 9.5 | 434 | 2343 | 253 (1821) | 66 |

#### medium at 1600x900

| # | map | GPU ms (p50 / p90) | raw x valley | norm | norm x valley | Air est. ms | calls | tris k | casters (inst) | shadow calls |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | city | 12.74 / 16.87 | 2.36 | 6.40 | 2.72 | 50.3 | 568 | 4725 | 90 (570) | 0 |
| 2 | karst | 8.32 / 11.4 | 1.54 | 3.25 | 1.38 | 25.5 | 399 | 9031 | 150 (3991) | 56 |
| 3 | sakura | 6.64 / 9.32 | 1.23 | 3.06 | 1.30 | 24.0 | 533 | 3910 | 281 (3420) | 90 |
| 4 | lot | 6.62 / 7.79 | 1.23 | 2.65 | 1.13 | 20.8 | 476 | 1489 | 135 (736) | 0 |
| 5 | valley | 5.37 / 5.84 | 1.00 | 2.12 | 1.00 | 16.7 | 343 | 2160 | 133 (2573) | 60 |
| 6 | harbor | 5.2 / 6.45 | 0.97 | 1.58 | 0.74 | 12.4 | 382 | 3144 | 160 (7397) | 39 |
| 7 | island | 4.96 / 6.1 | 0.92 | 1.98 | 0.93 | 15.5 | 403 | 4460 | 171 (11604) | 42 |
| 8 | ring | 4.04 / 4.81 | 0.75 | 1.54 | 0.66 | 12.1 | 1065 | 3955 | 662 (1402) | 124 |
| 9 | vine | 3.83 / 4.42 | 0.71 | 1.62 | 0.69 | 12.7 | 878 | 3877 | 485 (7642) | 136 |
| 10 | coast | 3.59 / 3.82 | 0.67 | 1.81 | 0.85 | 14.2 | 404 | 2317 | 220 (4524) | 91 |
| 11 | outback | 3.34 / 3.62 | 0.62 | 1.54 | 0.73 | 12.1 | 383 | 2730 | 226 (563) | 65 |
| 12 | airfield | 3.19 / 3.32 | 0.59 | 1.60 | 0.76 | 12.6 | 309 | 1299 | 183 (1094) | 60 |
| 13 | highland | 3.19 / 4.72 | 0.59 | 1.74 | 0.82 | 13.7 | 335 | 2300 | 88 (1436) | 30 |
| 14 | redrock | 3.17 / 3.35 | 0.59 | 1.86 | 0.89 | 14.6 | 298 | 3106 | 149 (777) | 41 |
| 15 | heights | 3.14 / 3.42 | 0.58 | 1.34 | 0.64 | 10.5 | 280 | 1868 | 105 (2807) | 39 |
| 16 | circuit | 3.03 / 3.25 | 0.56 | 1.36 | 0.65 | 10.7 | 406 | 2369 | 166 (686) | 77 |
| 17 | cota | 2.82 / 2.97 | 0.53 | 1.40 | 0.67 | 11.0 | 377 | 2194 | 176 (763) | 59 |
| 18 | pg | 2.7 / 2.9 | 0.50 | 1.48 | 0.70 | 11.6 | 390 | 2266 | 253 (1821) | 66 |

#### mhigh at 1280x720

| # | map | GPU ms (p50 / p90) | raw x valley | norm | norm x valley | Air est. ms | calls | tris k | casters (inst) | shadow calls |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | city | 10.89 / 12.79 | 3.39 | 3.42 | 1.95 | 26.9 | 603 | 4811 | 90 (570) | 22 |
| 2 | lot | 7.72 / 15.22 | 2.40 | 1.20 | 0.69 | 9.4 | 663 | 1997 | 135 (736) | 167 |
| 3 | sakura | 6.93 / 9.67 | 2.16 | 3.12 | 1.78 | 24.5 | 467 | 4349 | 281 (3491) | 91 |
| 4 | karst | 6.02 / 8.36 | 1.88 | 3.65 | 2.08 | 28.6 | 433 | 10573 | 150 (3963) | 58 |
| 5 | island | 4.73 / 5.81 | 1.52 | 2.58 | 1.57 | 20.3 | 492 | 5600 | 176 (11889) | 43 |
| 6 | harbor | 4.21 / 4.73 | 1.35 | 2.39 | 1.45 | 18.8 | 398 | 3779 | 158 (7393) | 39 |
| 7 | ring | 3.41 / 4.04 | 1.06 | 1.70 | 0.97 | 13.3 | 1064 | 3944 | 662 (1402) | 124 |
| 8 | valley | 3.12 / 3.46 | 1.00 | 1.65 | 1.00 | 13.0 | 357 | 2522 | 133 (2633) | 60 |
| 9 | coast | 3.05 / 3.25 | 0.98 | 1.79 | 1.09 | 14.1 | 400 | 2557 | 219 (4220) | 90 |
| 10 | highland | 3 / 3.86 | 0.96 | 1.78 | 1.08 | 13.9 | 337 | 2658 | 88 (1403) | 30 |
| 11 | vine | 3.02 / 3.3 | 0.94 | 1.49 | 0.85 | 11.7 | 921 | 4187 | 483 (7649) | 133 |
| 12 | outback | 2.93 / 3.51 | 0.91 | 1.57 | 0.94 | 12.3 | 384 | 3296 | 226 (629) | 65 |
| 13 | redrock | 2.79 / 2.99 | 0.87 | 1.64 | 0.99 | 12.9 | 302 | 3662 | 149 (908) | 41 |
| 14 | heights | 2.67 / 3.07 | 0.83 | 1.53 | 0.92 | 12.0 | 285 | 2789 | 105 (3117) | 39 |
| 15 | circuit | 2.57 / 2.78 | 0.80 | 1.53 | 0.92 | 12.0 | 420 | 2696 | 166 (719) | 77 |
| 16 | cota | 2.37 / 2.52 | 0.74 | 1.36 | 0.82 | 10.7 | 377 | 2421 | 176 (768) | 59 |
| 17 | pg | 2.16 / 2.36 | 0.69 | 1.16 | 0.70 | 9.1 | 392 | 2485 | 253 (1821) | 66 |
| 18 | airfield | 1.89 / 2.04 | 0.61 | 1.12 | 0.68 | 8.8 | 311 | 1545 | 183 (1094) | 60 |

#### mhigh at 1600x900

| # | map | GPU ms (p50 / p90) | raw x valley | norm | norm x valley | Air est. ms | calls | tris k | casters (inst) | shadow calls |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | city | 13.77 / 17.25 | 3.29 | 4.30 | 2.06 | 33.8 | 582 | 5078 | 90 (570) | 22 |
| 2 | sakura | 9.02 / 11.16 | 2.16 | 3.73 | 1.78 | 29.3 | 531 | 4887 | 281 (3491) | 91 |
| 3 | lot | 8.49 / 14.97 | 2.03 | 4.38 | 2.09 | 34.4 | 663 | 1998 | 135 (736) | 167 |
| 4 | karst | 7.07 / 10.92 | 1.69 | 2.60 | 1.24 | 20.4 | 433 | 10573 | 150 (3963) | 58 |
| 5 | island | 5.77 / 7.38 | 1.37 | 2.50 | 1.46 | 19.6 | 407 | 5082 | 176 (11889) | 43 |
| 6 | harbor | 5.06 / 5.98 | 1.20 | 1.53 | 0.90 | 12.0 | 383 | 3339 | 160 (7397) | 39 |
| 7 | ring | 4.25 / 4.75 | 1.02 | 1.74 | 0.83 | 13.7 | 1064 | 3944 | 662 (1402) | 124 |
| 8 | valley | 4.2 / 4.52 | 1.00 | 1.71 | 1.00 | 13.4 | 352 | 2822 | 133 (2633) | 60 |
| 9 | coast | 3.86 / 4.12 | 0.92 | 1.92 | 1.12 | 15.1 | 400 | 2557 | 219 (4220) | 90 |
| 10 | outback | 3.74 / 4.16 | 0.89 | 1.79 | 0.91 | 14.0 | 384 | 3296 | 226 (629) | 65 |
| 11 | highland | 3.74 / 4.84 | 0.89 | 2.03 | 1.19 | 16.0 | 337 | 2658 | 88 (1403) | 30 |
| 12 | redrock | 3.55 / 3.79 | 0.85 | 1.93 | 0.98 | 15.1 | 302 | 3662 | 149 (908) | 41 |
| 13 | vine | 3.53 / 3.83 | 0.84 | 1.58 | 0.75 | 12.4 | 921 | 4187 | 483 (7649) | 133 |
| 14 | heights | 3.51 / 3.88 | 0.84 | 1.74 | 0.88 | 13.6 | 285 | 2789 | 105 (3117) | 39 |
| 15 | circuit | 3.31 / 3.47 | 0.79 | 1.84 | 0.93 | 14.4 | 420 | 2696 | 166 (719) | 77 |
| 16 | cota | 3.07 / 3.31 | 0.73 | 1.63 | 0.83 | 12.8 | 377 | 2421 | 176 (768) | 59 |
| 17 | pg | 2.82 / 3.01 | 0.67 | 1.26 | 0.74 | 9.9 | 392 | 2485 | 253 (1821) | 66 |
| 18 | airfield | 2.62 / 2.82 | 0.62 | 1.36 | 0.80 | 10.7 | 311 | 1545 | 183 (1094) | 60 |

## Before -> after per map

The "after" run includes polishU pass 2 from main (no moonlight shadow map on The Lot / Night City at medium, a lighter car
shadow mesh, a coarser clipmap under The Lot) as well as the `[perf]` changes below, so for The Lot and Night City the
difference is mostly theirs; Sakura's is the curve-mirror fix and the instanced culling. Sizes and tiers not shown move the
same way (`python3 dev/perf_table.py perf_before.jsonl perf_after.jsonl` prints all four).

#### medium at 1280x720

| map | tier @ size | raw x valley before -> after | GPU ms before -> after | calls before -> after | shadow calls | casters |
|---|---|---|---|---|---|---|
| valley | medium @ 1280x720 | 1.00 -> 1.00 | 3.98 -> 3.91 | 345 -> 354 | 55 -> 60 | 128 -> 133 |
| lot | medium @ 1280x720 | 1.49 -> 1.66 | 7.43 -> 6.51 | 661 -> 478 | 167 -> 0 | 135 -> 135 |
| city | medium @ 1280x720 | 2.87 -> 2.62 | 14.24 -> 10.3 | 584 -> 568 | 22 -> 0 | 90 -> 90 |
| sakura | medium @ 1280x720 | 2.19 -> 1.27 | 10.9 -> 4.98 | 894 -> 466 | 175 -> 90 | 281 -> 281 |
| karst | medium @ 1280x720 | 1.97 -> 1.72 | 9.79 -> 6.74 | 427 -> 432 | 54 -> 56 | 146 -> 150 |
| ring | medium @ 1280x720 | 0.61 -> 0.83 | 3.01 -> 3.28 | 1441 -> 1563 | 115 -> 124 | 601 -> 662 |
| vine | medium @ 1280x720 | 0.67 -> 0.83 | 3.32 -> 3.27 | 894 -> 893 | 137 -> 136 | 485 -> 485 |
| heights | medium @ 1280x720 | 0.57 -> 0.60 | 2.35 -> 2.36 | 259 -> 280 | 39 -> 39 | 105 -> 105 |
| redrock | medium @ 1280x720 | 0.58 -> 0.62 | 2.41 -> 2.44 | 294 -> 336 | 40 -> 41 | 148 -> 149 |
| circuit | medium @ 1280x720 | 0.56 -> 0.58 | 2.31 -> 2.26 | 391 -> 406 | 77 -> 77 | 166 -> 166 |
| cota | medium @ 1280x720 | 0.53 -> 0.55 | 2.2 -> 2.15 | 377 -> 389 | 59 -> 59 | 176 -> 176 |
| outback | medium @ 1280x720 | 0.65 -> 0.66 | 2.66 -> 2.59 | 394 -> 394 | 66 -> 65 | 226 -> 226 |
| harbor | medium @ 1280x720 | 1.03 -> 1.13 | 4.08 -> 4.43 | 347 -> 382 | 42 -> 39 | 158 -> 158 |
| island | medium @ 1280x720 | 1.10 -> 1.07 | 4.37 -> 4.17 | 486 -> 485 | 42 -> 42 | 171 -> 171 |
| coast | medium @ 1280x720 | 0.76 -> 0.73 | 3.04 -> 2.85 | 423 -> 404 | 85 -> 91 | 214 -> 220 |
| airfield | medium @ 1280x720 | 0.63 -> 0.63 | 2.49 -> 2.48 | 309 -> 345 | 61 -> 60 | 183 -> 183 |
| pg | medium @ 1280x720 | 0.53 -> 0.52 | 2.09 -> 2.04 | 417 -> 434 | 84 -> 66 | 253 -> 253 |
| highland | medium @ 1280x720 | 0.76 -> 0.81 | 3.01 -> 3.15 | 337 -> 370 | 33 -> 30 | 88 -> 88 |

#### mhigh at 1600x900

| map | tier @ size | raw x valley before -> after | GPU ms before -> after | calls before -> after | shadow calls | casters |
|---|---|---|---|---|---|---|
| valley | mhigh @ 1600x900 | 1.00 -> 1.00 | 4.3 -> 4.2 | 345 -> 352 | 55 -> 60 | 128 -> 133 |
| lot | mhigh @ 1600x900 | 1.83 -> 2.03 | 10.37 -> 8.49 | 660 -> 663 | 167 -> 167 | 135 -> 135 |
| city | mhigh @ 1600x900 | 3.14 -> 3.29 | 17.8 -> 13.77 | 557 -> 582 | 22 -> 22 | 90 -> 90 |
| sakura | mhigh @ 1600x900 | 3.16 -> 2.16 | 17.94 -> 9.02 | 888 -> 531 | 177 -> 91 | 281 -> 281 |
| karst | mhigh @ 1600x900 | 1.78 -> 1.69 | 10.12 -> 7.07 | 435 -> 433 | 54 -> 58 | 146 -> 150 |
| ring | mhigh @ 1600x900 | 0.85 -> 1.02 | 4.82 -> 4.25 | 969 -> 1064 | 115 -> 124 | 601 -> 662 |
| vine | mhigh @ 1600x900 | 0.78 -> 0.84 | 4.43 -> 3.53 | 922 -> 921 | 134 -> 133 | 483 -> 483 |
| heights | mhigh @ 1600x900 | 0.86 -> 0.84 | 3.64 -> 3.51 | 283 -> 285 | 39 -> 39 | 105 -> 105 |
| redrock | mhigh @ 1600x900 | 0.84 -> 0.85 | 3.53 -> 3.55 | 298 -> 302 | 40 -> 41 | 148 -> 149 |
| circuit | mhigh @ 1600x900 | 0.81 -> 0.79 | 3.41 -> 3.31 | 420 -> 420 | 77 -> 77 | 166 -> 166 |
| cota | mhigh @ 1600x900 | 0.75 -> 0.73 | 3.16 -> 3.07 | 377 -> 377 | 59 -> 59 | 176 -> 176 |
| outback | mhigh @ 1600x900 | 0.90 -> 0.89 | 3.8 -> 3.74 | 384 -> 384 | 66 -> 65 | 226 -> 226 |
| harbor | mhigh @ 1600x900 | 1.10 -> 1.20 | 4.71 -> 5.06 | 330 -> 383 | 42 -> 39 | 160 -> 160 |
| island | mhigh @ 1600x900 | 1.39 -> 1.37 | 5.98 -> 5.77 | 407 -> 407 | 43 -> 43 | 176 -> 176 |
| coast | mhigh @ 1600x900 | 0.97 -> 0.92 | 4.17 -> 3.86 | 397 -> 400 | 84 -> 90 | 213 -> 219 |
| airfield | mhigh @ 1600x900 | 0.62 -> 0.62 | 2.66 -> 2.62 | 311 -> 311 | 61 -> 60 | 183 -> 183 |
| pg | mhigh @ 1600x900 | 0.67 -> 0.67 | 2.89 -> 2.82 | 419 -> 392 | 84 -> 66 | 253 -> 253 |
| highland | mhigh @ 1600x900 | 0.89 -> 0.89 | 3.82 -> 3.74 | 339 -> 337 | 33 -> 30 | 88 -> 88 |

What it means for a base M1 / M2 Air (roughly 5x this GPU): the valley-class maps (most of the list, 0.5-1.1x valley)
sit around 10-20 ms at full scale and hold 60 with dynamic resolution at 0.8-1.0. At medium, Night City (2.6x), Karst
(1.7x) and The Lot (1.7x) need the 0.7 floor; at mhigh (what Auto starts an Air on) Night City is 3.3x, Sakura 2.2x and
The Lot 2.0x, so on those Auto will often take the deferred step to medium after the first run. Sakura moved from 2.2x to
1.3x at medium (3.2x to 2.2x at mhigh) and is now in the valley's group there.


## Pass 2 (Dec 5, later): Night City, Vineyard, THE RING, The Lot

The pass-1 "after" run against a sweep of the touched maps with the pass-2 changes (`perf_after2.jsonl`, same harness,
Skyreach Valley in the same batch). Draw calls are exact; GPU ratios move by +-0.2 between runs on this shared GPU, so the
same-page A/B numbers in "What changed" are the cleaner measure. Night City's draw calls go up by ~100: the prepass's own
depth-only draws.

| map | tier @ size | raw x valley before -> after | GPU ms before -> after | calls before -> after | shadow calls | casters |
|---|---|---|---|---|---|---|
| valley | medium @ 1280x720 | 1.00 -> 1.00 | 3.91 -> 4.32 | 354 -> 354 | 60 -> 60 | 133 -> 133 |
| valley | medium @ 1600x900 | 1.00 -> 1.00 | 5.37 -> 6.43 | 343 -> 343 | 60 -> 60 | 133 -> 133 |
| valley | mhigh @ 1280x720 | 1.00 -> 1.00 | 3.12 -> 3.59 | 357 -> 357 | 60 -> 60 | 133 -> 133 |
| valley | mhigh @ 1600x900 | 1.00 -> 1.00 | 4.2 -> 5.14 | 352 -> 352 | 60 -> 60 | 133 -> 133 |
| lot | medium @ 1280x720 | 1.66 -> 1.53 | 6.51 -> 6.59 | 478 -> 478 | 0 -> 0 | 135 -> 135 |
| lot | medium @ 1600x900 | 1.23 -> 1.05 | 6.62 -> 6.75 | 476 -> 476 | 0 -> 0 | 135 -> 135 |
| lot | mhigh @ 1280x720 | 2.40 -> 2.16 | 7.72 -> 7.74 | 663 -> 663 | 167 -> 167 | 135 -> 135 |
| lot | mhigh @ 1600x900 | 2.03 -> 1.63 | 8.49 -> 8.39 | 663 -> 661 | 167 -> 167 | 135 -> 135 |
| city | medium @ 1280x720 | 2.62 -> 2.19 | 10.3 -> 9.44 | 568 -> 673 | 0 -> 0 | 90 -> 90 |
| city | medium @ 1600x900 | 2.36 -> 1.75 | 12.74 -> 11.23 | 568 -> 657 | 0 -> 0 | 90 -> 90 |
| city | mhigh @ 1280x720 | 3.39 -> 3.22 | 10.89 -> 11.56 | 603 -> 671 | 22 -> 22 | 90 -> 90 |
| city | mhigh @ 1600x900 | 3.29 -> 2.38 | 13.77 -> 12.21 | 582 -> 671 | 22 -> 22 | 90 -> 90 |
| ring | medium @ 1280x720 | 0.83 -> 0.78 | 3.28 -> 3.35 | 1563 -> 736 | 124 -> 118 | 662 -> 356 |
| ring | medium @ 1600x900 | 0.75 -> 0.65 | 4.04 -> 4.2 | 1065 -> 736 | 124 -> 118 | 662 -> 356 |
| ring | mhigh @ 1280x720 | 1.06 -> 1.01 | 3.41 -> 3.62 | 1064 -> 735 | 124 -> 118 | 662 -> 356 |
| ring | mhigh @ 1600x900 | 1.02 -> 0.83 | 4.25 -> 4.27 | 1064 -> 735 | 124 -> 118 | 662 -> 356 |
| vine | medium @ 1280x720 | 0.83 -> 0.79 | 3.27 -> 3.43 | 893 -> 457 | 136 -> 124 | 485 -> 260 |
| vine | medium @ 1600x900 | 0.71 -> 0.63 | 3.83 -> 4.04 | 878 -> 421 | 136 -> 124 | 485 -> 260 |
| vine | mhigh @ 1280x720 | 0.94 -> 1.07 | 3.02 -> 3.84 | 921 -> 502 | 133 -> 121 | 483 -> 262 |
| vine | mhigh @ 1600x900 | 0.84 -> 0.87 | 3.53 -> 4.48 | 921 -> 447 | 133 -> 121 | 483 -> 262 |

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

**Fixed (pass 2): a tier drop now rebuilds the level's density.** Auto's deferred step down used to change the renderer
only; the same map kept the scatter density and LOD reach it was built with until another map loaded. `game.loadMap` now
rebuilds the same map when its level quality (`LEVEL_QUALITY`) no longer matches the tier, behind the loading card that
`start()` already shows. Checked: Skyreach Valley built at mhigh (scatter 1.0, lodK 0.8), `_tierDue = medium`, start again:
rebuilt at 0.65 / 0.7 in 2.0 s, countdown reached, no errors; a second start kept it (0.3 s).

Known limit: dynamic resolution only scales pixel work. Draw calls, triangles and shadow / probe passes do not shrink with
it, so a map whose cost is mostly geometry (Karst, the probe faces) gains less from 0.7 than the pixel share suggests.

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
| Pass 2: Night City occluder depth prepass (`def.occluders`, 99 meshes: blocks, library buildings, streets, viaduct / tunnel shells) | `core/photoreal.js occPrepass`, `instcull.js setOccluders`, `maps.js` | same page: GPU 11.54 -> 10.29 ms, p90 14.1 -> 12.4; fresh pages: 10.68 -> 6.07 and 7.27 -> 6.11 ms; stills identical |
| Pass 2: Vineyard far band one instanced draw per variant and part (`?nofarmerge` = old) | `vine_geo.js lodInstances` | draw calls 627 -> 357 (p90 858 -> 468), main view 471 -> 196; GPU unchanged within noise; stills identical |
| Pass 2: THE RING chunk meshes merged per 600 m of circumference (`?nomerge` = old) | `instcull.js mergeStatic`, `dress_ring.js` | meshes 1188 -> 310 (1182 -> 306 with the tunnel shells kept whole), draw calls 688 -> 523 (p90 1624 -> 1013), main 473 -> 333; stills and look-up shots identical |
| Pass 2: tier drop rebuilds the level | `game.js loadMap` | see the safety nets |

## Open, by map (after pass 2)

- **Night City**: still the heaviest, but the occluder prepass took the overdraw out. Tried and dropped: splitting its
  map-wide instanced sets into 160 m cells (80 sets -> 4182 cells, draw calls 466 -> 2303, GPU unchanged). What is left is
  the shading of visible pixels (facades, street props, the lamp pool): cheaper facade shaders or fewer pool fixtures
  per cell would change the look, so they are the map owner's call.
- **The Lot**: the wet-road mirror frame costs ~3-5 ms more than a plain one, but not in pixels: a 0.7x smaller mirror
  target measured 7.29 -> 7.53 ms (no gain), and a redraw every third frame lowered the median (7.27 -> 5.55) but doubled
  p90 (8.2 -> 13.8: every sixth frame draws the probe face and the mirror together). Both would change the look, neither is a
  clean win, so the tier settings are unchanged. The mirror's cost is its draw calls (~150-200 a mirror frame).
- **Karst Peaks**: geometry-bound (4.6 M triangles a frame at medium, 8.4 M with a probe face); a probe-only far LOD for the
  pillars would cut ~3.8 M triangles from every other frame. Left to the karst work stream. ([kperf] Round 8 below: the
  railings, the rock-covered ground, the cliff plants and the probe's banyans; 11.5-12 M -> 4.9-5.6 M triangles a frame.)
- **Vineyard / THE RING**: done in pass 2. The Ring's kit towers are still excluded from the instanced culling (bend).
- **Other maps**: the occluder prepass is generic (`def.occluders`), but it only pays where big opaque things hide a lot
  of shading. Measured same-page and left off: Harbor Yard (27 occluders: quay, cranes, buildings) 5.13 -> 5.58 ms, p90
  5.75 -> 8.08; Sakura (99: bridges, tunnel linings, walkways) 5.30 -> 5.73, p90 8.8 -> 11.2; The Lot has nothing big
  enough. Night City is the only map where it wins.

## Motion blur cost (`[mblur]`, Dec 5)

`node dev/render_bench.mjs --maps sakura --script dev/mblur_passes.js --q "mbtiers=medium,mhigh,high"` times each blur pass
alone (min of 5 x 20 runs). Sakura at 1440x810, driving at ~160 km/h, M3 Max (calibration 1.4-1.9 ms):

| tier | old blur (half-res geometry + 1 gather) | new (velocity, tiles, neighbor max, reconstruction) |
|---|---|---|
| medium | 0.48 ms | 0.29 ms |
| mhigh | 0.45 ms | 0.30 ms |
| high | 0.54 ms | 0.33 ms |

Roughly 1.5 ms on a base Air at full scale for mhigh (x5). The gather takes the fast path (a plain streak) wherever the
3 x 3 tiles all move alike; whole-frame on/off A/B on the shared GPU was too noisy to use (±20 ms swings).

## Loading hitches (Dec 5, `[preload]`)

The user: no lag or loading hitches. Loading everything at startup is not possible (about 900 MB of files; all 18 maps and
51 cars on the GPU at once would crash a MacBook Air tab or a phone), so three things instead:

1. **Background download after the title** (`src/drift/prefetch.js`). On the menus and the results card only, two
   low-priority `fetch`es at a time put every car's `car.glb` + `thumb.webp`, the shared engine / tire / impact samples and
   wheel parts, and the likely next maps (the card highlighted in SELECT MAP, the selected map, NEXT MAP after it) into the
   HTTP cache. Nothing is decoded or uploaded. `game.start()` aborts whatever is in flight (re-queued at the front) and a
   500 ms watchdog stops it in any other state, so a run never shares the connection. Off with Data Saver, 2G or
   `?noprefetch`; 3G / cellular: the hinted maps and the nearest cars only. GitHub Pages sends `max-age=600` + ETag (after 10
   minutes every use is a 304 round trip), so car GLBs are also kept in memory (LRU, 160 MB on 8 GB+ devices, 96 / 32 MB on
   smaller ones, 48 MB on phones that do not report memory) and `carmodel.js` parses them from there (`setByteSource`); a
   car still downloading is joined, not fetched twice. The per-map lists are `public/drift/preload.json`, written by
   `dev/preload_manifest.mjs` (re-run it when a map's files change; a stale entry only wastes a download).
2. **Warm garage neighbors** (`carmodel.js`, `ui/menus.js`). The garage keeps the shown car ±2 warm (parsed, uploaded,
   compiled for the garage's lights); in ALL CARS the hovered card and the cards either side of it in the order shown
   (`preloadSet`). `WARM_KEEP` (6 GLBs) bounds it. Fixed on the way: the warm compiles used the menu's stale probe (wrong mip
   count), so a warm neighbor could still be recompiled when shown (`game.garageEnv()` + `withEnv`); background warming did
   one tiny step per idle callback (often its 120 ms timeout) and now works ~4 ms per callback; the shadow casters
   reflect.js builds per car instance and the baked driver pose per car were never freed (~20 GPU geometries a car).
3. **Graphics prepared ahead** (`src/drift/prewarm.js`, hooks in `game.warmShaders` / `start`): the particle stage and the
   driving-only post passes (motion-blur reconstruction, tile max) through their own full-screen quads, after the warm
   frames so a tier change's pass defines are in; hidden car parts (spoke smear, brake glow) once the car probe is bound;
   the wall-scuff decals built before the compile, with a zero-scale stand-in drawn in the first frames; the mod shop's part
   looks (every distinct `looks()` kind) fitted to the shown car for one synchronous step and compiled in idle time. Hidden
   meshes are made visible to compile, hidden lights are not (a hidden light adds a shadow map to every lit program).

Measured with `dev/preload_trace.mjs` (muted headless, 1600x900, production builds on one port, a fresh on-disk profile;
frames over 50 ms are long). Before = `main` 4ce26d2, after = this work merged with it, same steps. One shared M3 Max, so
single frames are noisy. Raw logs: `dw_overnight/preload_before2.txt`, `preload_after3.txt`, `preload_net_*.txt`.

| | before | after |
|---|---|---|
| garage open, first frame / longest frame | 483 / 468 ms | 473 / 459 ms (unchanged: the full-res showroom frame) |
| next / prev car (16 presses), median / worst call | 37 / 374 ms | 58 / 86 ms |
| next / prev car, worst frame | 50 ms | 50 ms |
| a far car, localhost | 467 ms | 482 ms |
| a far car, 100 Mbit/s and 40 ms RTT | 1740 ms | 465 ms (from memory) |
| mod shop previews (24 parts): worst frame, long frames | 283 ms, 7 | 50 ms, 0 |
| all 51 cars in a row: median / worst call | 97 / 961 ms | 66 / 106 ms |
| The Lot: worst frame in the first 5 s after GO; long frames in 12 s driving | 50 ms; 0 | 51 ms; 1 |
| Sakura Pass | 458 ms; 3 | 34 ms; 0 |
| Night City | 333 ms; 3 | 49 ms; 0 |
| Karst | 357 ms; 13 | 42 ms; 0 |
| results card, worst frame (4 maps) | 9-26 ms | 9-26 ms |
| countdown, worst frame: Sakura / Night City / Karst (last fix, `dw_overnight/preload_m5.txt`) | 108 / 309 / 26 ms | 33 / 18 / 16 ms |

What compiled mid-drive before: the wheels' spoke smear (300-360 ms ~1.5 s after GO, every map), the wall scuffs at the
first wall contact (370-550 ms), the motion-blur passes (130-170 ms ~0.9 s after GO), the particle stage (~200 ms at the
first smoke). Memory: textures stay flat (~390-445) through the 51-car cycle and 4 maps in both; GPU geometries over the
cycle 1059 -> 2224 before, 807 -> 1170 after (6-7 car GLBs parsed at any time, ~90-200 MB of their textures); JS heap after
the 4 maps 937 MB before, 1068 MB after (the 160 MB car-bytes cache). Network: the prefetcher started 0 requests outside the
menus; ~366 MB of cars plus two maps took ~27 s at 100 Mbit/s.

Open: the garage's first frame still builds ~40 programs. `dev/preload_trace.mjs` shows them compiled with one more point
light and two more cookie spot lights (5 / 5 / 4 maps) than the garage scene holds when the prewarm compiles it, and when
the garage turns on (4 / 3 / 2); so they are drawn by a pass that sees other lights (the floor mirror or the probe faces
are the suspects), plus showroom post-pass variants. Matching the car's night lights and pre-compiling the passes in
`prewarmGarage` did not remove them, so that change was not kept.

**Texture units (`[preload2]`).** The lamp-pool stand-in (`dress_kit.js poolStandIns`) adds one sampler to every lit
material on a map with street lamps. Materials already at 16 (Karst's `karst:rock`, and since the preload work the wall
scuff decals, which now exist before the map's patch runs) went to 17: `VALIDATE_STATUS false` errors and three's "Trying to
use 17 texture units" warnings on Harbor, The Lot, Highland, Karst and Sakura. The patch now counts the program's samplers
from three's program parameters before the compile (`samplerEstimate`: the maps, env map, three's `dfgLUT`, shadow maps,
spot-light maps, rect-area LUTs, morph / skin textures and the texture uniforms other patches added) and leaves the stand-in
out when it would not fit (`MAX_TEXTURE_IMAGE_UNITS`). `dev/preload_trace.mjs --audit` checks the estimate against the
compiled programs: on Harbor, Night City and Karst it was exact for 364 of 379 patched programs, never under, and a few
over (a declared patch texture the compiler drops), which costs those few materials the lamp light; no program on any of
the audited maps passes 16, and Karst after Night City now logs no errors.

## Round 3: more preloading and texture sharpness (`[preload3]`, `[texres]`)

Measured with `dev/preload_trace.mjs --tour --texaudit` (main vs this branch, same steps, 6 maps). The headless lock now has two
slots, so another agent's browser often ran beside these runs: single frames are noisy (raw logs
`dw_overnight/p3_before.txt`, `p3_after.txt`, `p3_prof.txt`).

- `--tour` puts the car (the game's own respawn) into every tagged section of each map and at three plain respawn points and
  times 1.2 s there. On main already no section built a shader on arrival (island tube / glass, THE RING's void, Karst's
  wrap / arch / gallery, Sakura's stair / dam): the earlier prewarm had them. The loading card now also draws one frame inside
  every tagged section with the level's per-frame update run for that camera (what only shows near a section is switched on,
  compiled and uploaded behind the card). Worst arrival frame, before -> after: lot 26 -> 66, sakura 75 -> 66, city 58 -> 74,
  karst 104 -> 50, island 42 -> 45, ring 55 -> 17 ms (no programs built in either; the differences are mostly noise).
- Worst frame in the first 5 s after GO, before -> after: lot 583 -> 105, sakura 434 -> 66, city 776 -> 76, karst 384 -> 79,
  island 598 -> 50, ring 33 -> 291 ms; none of these frames built a program, so they are uploads, GC or the other browser.
- Mod shop: the part previews now preload every wheel model any part can fit (found through `looks()`, so new rims and
  exhausts from the mod shop are covered without naming them). Worst preview frame 676 -> 283 ms (the remaining compiles are
  42-92 ms). Paint finishes compile nothing on main already (they are uniforms), so no paint prewarm was kept.
- Not fixed: THE RING's countdown has one 1.9-3.2 s frame on main and here, with no program built and no single game step,
  render or level updater over 125 ms (`--prof`): it happens outside the frame's own work (a timer task or garbage
  collection after the load); the garage's first frame still builds ~40 programs (matching the view, mirror and probe layer
  masks and the car's night lights in the prewarm did not remove them, so that change was not kept).

Texture sharpness (`--texaudit` lists, per map, the textures within 40 m of the road with their texels per meter, size and
anisotropy):

- Anisotropic filtering was 8x on every texture set (road, curbs, ground, walls, rock), 4x on every prop (barriers,
  buildings, walls, rocks, containers) and 8x on the terrain's ground layers on medium / mhigh. Now the GPU's maximum (16x on
  every Mac) from medium up (`assets.js TEXQ`, set per tier by `game.loadMap`; 4x on low), for props except foliage (the
  coast agent's foliage values stay), the terrain layers on medium / mhigh, and Night City's facade arrays. Anisotropy costs
  no memory. Textures at 16x near the road, before -> after: lot 14 -> 45, sakura 14 -> 52, city 18 -> 106, karst 14 -> 19,
  island 16 -> 73, ring 14 -> 14.
- Sources: no ground, road or wall texture is above the renderer's 2048 px upload cap; the 6 props that are (Harbor / Lot
  containers at 3072-4096, Eilean Donan at 4096) are kept at 2048, which is still ~340 px/m on a container. Car textures are
  1024 px or less in the GLBs themselves (`node dev/tex_sizes.mjs public/drift/cars`): sharper paint decals need new sources,
  not a loader change.
- Render scale: the high tier (Auto's floor for Apple Pro / Max and fast discrete GPUs) renders at 1.75x instead of 1.5x
  (Retina: 88 % of the screen's pixels per axis instead of 75 %), +36 % pixels, roughly +40-60 MB of render targets at
  1600 x 900; dynamic resolution still steps down to 0.7 where 60 fps does not hold. medium / mhigh (MacBook Air) unchanged.
- No mip bias anywhere (WebGL has no per-texture LOD bias; it would need every shader patched), so none was changed.
- Low texel density close to the road, for the map owners (mesh UV scales, not loader settings): Night City "Material.001"
  (2048 px stretched to ~12 px/m at the road), Sakura's dam faces and stream bed (~26 px/m), The Lot's building
  "Main Ncl1 2" / "Sidewalk Ncl1 2" (29-35 px/m), Karst's "Rock Moss Set 01" (64-73 px/m), Volcano Island "material0" (46 px/m).

## Round 4 (`[preload4]`, `[texres2]`): what the CDP trace showed, and detail on thin surfaces

`node dev/preload_trace.mjs --cdpmap <map>` records a Chrome performance trace (timeline, V8 sampling profile) from the map's
start to 4 s into the run and breaks the longest main-thread tasks down (`--gprog`: every shader program three builds, with
the draw or compile call that built it and the lights that call saw, and how its cache key differs from the nearest earlier
program of the same material). The raw trace is written to `/tmp/dw_trace_<map>.json` (open it in Chrome DevTools).

- **THE RING's countdown freeze (1.7-3.2 s): not on the page's main thread.** The renderer's main thread is idle through the
  gap; Chrome's GPU main thread spends ~1.65 s in one WebGL command-buffer flush (`CrGpuMain CommandBuffer::Flush > WebGL`)
  with no texture upload, image decode, GC or JSON parse around it. That is the GPU process executing the first frame's GL
  calls, most likely ANGLE's Metal backend building render pipeline states for draws it has not seen in this exact form
  (program x render target format / sample count x blend state), which it does lazily at draw time, not at link. The load
  itself also blocks for 3.4 s and 6.6 s in `getProgramInfoLog` / `GetProgramiv` (three's `checkMaterialsReady` polling
  `compileAsync`): on this ANGLE the completion query waits for the link, so the "parallel" compile is synchronous there
  (behind the loading card). Not fixed yet: the next step is a trace with the `gpu.angle` categories (added to the rig) to
  name the pipeline builds, then drawing those exact combinations behind the card.
- **Garage first frame:** the ~40 programs are built in two calls the prewarm does not make: 24 when the warm window
  re-compiles the shown car's hidden warm copy for the garage (`compile car_<id>`, 4 point / 3 spot / 2 light-mapped spots,
  into the 4 px target), and 13 in the garage's floor-mirror draw (`render garage`, camera layer mask 1, the 800 px mirror
  target). The light counts match the prewarm's, so the remaining difference is another cache-key field; the key diff
  (`--gprog diffs`) was added to the rig but not run before this round ended.
- **Detail on thin surfaces** (`src/drift/detail.js`, called by `game.loadMap` before the lamp-pool patch): a tiling scan of a
  matching texture set, sampled in world space on three planes blended by the normal, modulates the albedo around its own
  mean (`k` 0.22-0.35), so a surface keeps its color and large-scale look and gains grain at 410-820 px/m. One more sampler,
  skipped on any material that would pass the texture-unit limit. Checked by eye with `dev/detail_shots.mjs` (it finds the
  surface's triangle beside the road and stands off it along its normal, 3 m and 12 m, detail off / on in the same frame;
  stills in `dw_overnight/shots/texres2/`): kept on Sakura's dam faces (concrete, k 0.3: lift-line concrete gains pores and
  mottling, no visible repeat) and Volcano Island's lava flows (basalt, k 0.35: the stretched smooth stretches of the scan
  gain vesicular grain). Dropped: Night City's downtown blocks and The Lot's hangars (their nearest surface is ~80 m / ~48 m
  from the road; the audit's 12 / 29-35 px/m came from a bounding-sphere distance, and at their real distance the texture is
  near the screen's own density, so the grain did not show) and Sakura's reservoir bed (already a dirt texture, under water:
  no visible change). Karst left to the Karst agents.

## Round 5 (`[preload5]`): shader links before GO, two garage variants

- **ANGLE trace** (`--cdpmap ring`, categories `gpu.angle`): the GPU main thread's long waits are
  `Program::MainLinkLoadEvent::wait` (Metal: the program's MSL libraries, built on worker threads by
  `ProgramMtl::compileMslShaderLibs`, waited for at the program's first use): 3.2 s for 48 programs and 2.5 s for 28 during
  THE RING's load. When a program is compiled behind the loading card but first drawn after it, that wait lands in the
  countdown. Fix: the last step behind the card (`prewarm.js drawAll`, after `warmHidden`) draws one frame of the whole scene
  with hidden meshes shown and nothing culled, into the real pipeline, then reads one pixel back, which waits until the GPU has
  finished all of it. Re-measured with both headless slots free at the start (`dev/bg_quiet.mjs`): it does NOT remove THE
  RING's freeze on the map's first load (countdown worst frame 1668 ms on main, 1716 ms with it; the 366 ms of the first
  measurement was run-to-run variance), while a second and third load of THE RING in the same session have none (10 ms, 10
  ms, on main too). What does change: the worst frame in the first 5 s after GO (main -> this branch, first loads): Karst
  193 -> 59, Night City 492 -> 51, THE RING 192 -> 18 ms. The step costs 278 ms (Karst), 50 ms (Night City), 371 ms (THE
  RING), 422 ms (The Lot) of loading card on a first load and ~20 ms on a reload.
- Car switching in the garage, quiet runs, main -> this branch (two runs each): median call 279 / 284 -> 37 / 37 ms, worst
  call 1087 / 1158 -> 68 / 72 ms, worst frame 1192 / 1192 -> 42 / 43 ms; far car 1021 / 1050 -> 704 / 495 ms. The 1190 ms
  frame of the earlier run is main's own first switch after opening the garage (both quiet main runs have it).
- **Garage first frame** (`--gprog diffs`), 43 -> 30 programs at the opening:
  - the floor mirror draws the car with its own env map, not the probe: `prewarmGarage` now also compiles without the stand-in
    probe (the 11 mirror programs are gone);
  - 24 programs come from the warm window re-compiling the shown car's hidden warm copy at the opening, with one more car's
    lamps in the light count (5 point / 5 spot / 4 light-mapped spots instead of 4 / 3 / 2) than any frame draws. Keeping the
    copy's own lamps out of that compile (`carmodel.js withEnv`) did not change it: where the extra lamps come from is not
    found yet.

## Round 6 (`[preload6]`): THE RING's first-load countdown, quiet

Four first loads of THE RING on current main, each in a fresh headless browser started only with both headless slots free
(`dev/bg_quiet.mjs`): countdown worst frame 17, 10, 10, 16 ms; worst frame in the first 5 s after GO 11, 10, 10, 15 ms. The
first was cold for the shader links (11.2 s load; `dev/trace_gaps.mjs` on its CDP trace: a 2.9 s gap behind the loading
card made of `Program::MainLinkLoadEvent::wait` on the GPU thread and ANGLE's MSL compile tasks on the worker threads, nothing
after it); the later ones loaded in ~3.2 s with Metal's shader cache warm. Every run that showed the 1.7-3.2 s countdown
freeze had another browser running on the machine (the other headless slot taken during the run): the GPU's shader compiler
serves every process, so the links ran long enough to reach past the card. No code change: a player's single browser does
not hit it, and `prewarm.js drawAll` already waits for every link of what it draws. `node dev/trace_gaps.mjs
/tmp/dw_trace_<map>.json [--min ms]` lists the frame gaps of a `--cdpmap` trace with what each thread did in them.

## Round 7 (`[preload7]`): the garage's 24 programs

`--gprog` now also logs, for a compile of one object into a scene, the object's own visible lights and (with
`Error.stackTraceLimit` raised) who called it. The 24 programs were the mod shop's part-preview warm-up (`prewarmMods`,
1.5 s after the garage opens): it compiled the shown car (`car_<id>`, already inside the garage scene) into that scene, and
three gathers the lights of the target scene AND of the object compiled, so the car's own night lamps (two cookie spots, a
tail point light) were counted twice. Every one of those programs was a variant no frame draws, and each part preview then
built its real one. `compileIn()` takes the object out of its parent for the synchronous part of the compile (same place in
the children afterwards, no events); used by the part warm-up, the garage's car swap and `warmShaders`' per-group compile
(a group with its own lights had the same double count). Programs built at the garage's opening 43 -> 12 (the neighbors' own
warm compiles); mod-shop part previews 0 programs (was one for each wing, lip, skirt, tip and rim kind, up to ~600 ms).

## Round 8 (`[kperf]`): Karst Peaks' GPU frame

**How it was measured.** The GPU here is shared (Roblox Studio and Chrome were drawing all along), and an Apple GPU also
clocks itself to the load: taking work away from a frame often saved less than it cost, or nothing, and long runs drifted
by 30-50 %. `dev/gpu_break.js` (render_bench `--script`) times each part by taking it away, in blocks of 8 frames
A B B A at six course points, with a `null` part (the noise floor) and a `ref` part (one extra calibration pass: should read
as its own cost); `gbLoad=3` keeps the GPU busy (three calibration passes a frame) so its clock stays up. Only runs whose
`null` read ~0 and `ref` its own cost were used. Shader features were timed in the same page with a variant terrain
material (`gbFlags`: `ground.<flag>` flipped). Toggling the clouds frame by frame reads 10-20 ms (a frame after one without
them costs far more): blocks only. End to end: render_bench at medium (level built at medium) and high, Valley and Karst
twice per run (the first map of a run is always ~3 ms slow, so the second Valley is the reference), the main tree (4b9f089,
served from a copy) and this branch alternately, two rounds each, 1440x900 at devicePixelRatio 2.

**Where Karst's frame went (medium).** The ground was the biggest single part (Valley ~3.2 ms, Karst ~4.5-6 ms: steep rock
everywhere, so turf + three-way scree + triplanar rock were all sampled on most pixels); then geometry: **11.5-12 M
triangles a frame** (main view 5.8-6.4 M, sun shadow map 4.4-4.6 M, the car's probe face 0.7-1.7 M) against Valley's
1.3-1.7 M. Of that, the concrete bridge railings were 2.4 M in the main view and as many again in the shadow map (one
InstancedMesh per kind over the whole course: every post and baluster of every bridge, 300-triangle rounded boxes, through
the vertex shader twice a frame); the roadside banyans (17k triangles each, 37-57 in view) ~1 M in each of the main view,
the shadow map and the probe face; the cliff ferns (6k each) 0.2-0.7 M. Clouds ~1.2 ms (Valley ~0.5), the sun shadow pass
~2 ms (Valley ~0.4). Fog bands and mist: within the noise.

**What changed.**
- Terrain `ground.rockSkip` (Karst only, `TG_ROCKSKIP`): where the rock weight is >= 0.9 the rock layer's height blend is 1
  whatever the heights under it, so the turf, alt and scree layers it overwrites are not sampled at all. Exact (the same
  pixels); -1.3 to -1.6 ms in the same page, every point.
- Railings (`karst_kit.js instanced`): every instanced part set in 120 m cells, each its own InstancedMesh (the main view and
  the 70 m shadow box draw only the cells they see), plain-box stand-ins from 60 m (a rounded box is 300 triangles, a plain
  one 12; the 1-2.5 cm bevels are far below a pixel there), the concrete rail without balusters from 180 m. Shadow map
  4.4-4.6 M -> 1.2-1.5 M triangles, main view 5.8-6.4 M -> 3.1-3.3 M; draw calls +25-45.
- Cliff plants (`karst_flora.js`): past 45 m only those within +-75 deg of the view (as scatter.js does), re-picked as soon
  as the camera turns 20 deg; off while looking more than ~35 deg up or down.
- `NATURE.karst.probeLod` (scatter.js, opt-in): a heavy distance-picked tree is seen by the car's reflection probe as its
  clustered copy (as the chunked heavy pieces already were).

Triangles a frame (main + shadow + probe) at two course points: 11.5 -> 4.9 M and 12.1 -> 5.6 M. Stills from the same twelve
cameras (`dev/karst_shots.js`: road, decks, both railing kinds near to far, a high view, the cut walls) match the main tree
(mean pixel difference 0.6-2.5 of 255: the drifting clouds and the bamboo in the wind).

| GPU ms (median / p90) | main | kperf |
|---|---|---|
| Valley medium (second slot, 2 runs each) | 6.5 / 10.0 | 6.7 / 10.0 |
| Karst medium (4 runs each) | 12.1 / 23.8 | 10.65 / 19.2 |
| Karst / Valley, medium | 1.86 | 1.59 |
| Valley high (second slot) | 22.9 / 25.9 | 22.2 / 25.7 |
| Karst high | 39.2 / 82 | 33.0 / 62 |
| Karst / Valley, high | 1.71 | 1.49 |

**Not reached: 1.3x at medium.** What is left is mostly shading: the ground on steep rock (~1.3 ms over Valley's even with
the skip), the volumetric low cloud banks (~0.7 ms over), the banyans in the shadow map (~1 M triangles: they all stand
within the shadow box's reach) and the fern clumps in the main view. Each further cut changes the look (the rock's near
copy out to 190 m, the cloud banks' 3 km reach, the banyans' mesh range and impostor hand-over, the ferns' 300 m reach, or a
lower-poly banyan / fern asset), so they are left to the map's owner.

## [perf2] Fewer triangles on every map, 2026-12-15

Triangles a frame (main + probe / mask + shadow, thousands, medium, mean of three course points; draw calls unchanged):

| map | before | after | map | before | after |
|---|---|---|---|---|---|
| Vineyard Hills | 8657 | 4457 | Harbor Yard | 2563 | 2259 |
| Lone Star | 3165 | 2011 | Volcano Island | 4316 | 3773 |
| Skyreach Circuit | 3222 | 2204 | Sakura Pass | 4107 | 3298 |
| Mount Koora | 5114 | 3750 | Karst Peaks | 4218 | 3685 |
| Coastal Cliffs | 3906 | 2914 | Red Rock | 3971 | 3460 |
| Skyreach Valley | 2380 | 1822 | Highland Pass | 3477 | 2928 |
| Glacier Pass | 2477 | 1905 | Proving Ground | 4328 | 3650 |
| Airfield | 1928 | 1384 | Night City | 6142 | 5868 |

- Car reflection probe: no blade grass, the ground as a half-density clipmap (`terrain:probe`), heavy scattered meshes as
  their clustered copies on every map.
- Car motion-blur mask: vertices welded at 7 mm (220k -> 138k triangles).
- Vineyard: olive trunks in three steps (22 m, 120 m), near cypresses cast with their lighter version.
- Coast: sage scrub past 100 m with a third of the cards, each larger (`thinCards`).
- Water barriers and tire stacks: one mesh per neighborhood, so they are culled; Koora's boulders get a far version at 80 m.

Stills before / after match (mean pixel difference 1-4 of 255, the moving clouds, smoke and wind).
