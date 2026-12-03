# DRIFT WORLD credits

Family-only private game. Car models are the user's own downloads (CC0 / CC-BY / CC-BY-NC or unstated; recorded per
car below and in `public/drift/cars/manifest.json` → `credit`). Manufacturer logos, badges and lettering are removed
from every car; number plates are the game's own DRIFT WORLD plates (`tools/cars/scripts/plates.py`).

## Cars, batch 2 (Dec 3) — `tools/cars/scripts/roster_b2.py`

| id | car | model download (source-models/incoming/…) | author / license | changes |
|---|---|---|---|---|
| laurel | Nissan Laurel Medalist Club S (C33) | `nissan-laurel-c33-drift` — Sketchfab "1993 Nissan Laurel Drift Custom" (OBJ) | not named in the archive; no license file | drift livery and sponsor decals replaced by solid paint (painted panels taken out of the livery atlas, `glbstrip.py`), stickers and "LAUREL" lettering painted out of the detail atlas |
| altezza | Toyota Altezza RS200 (SXE10, TRD) | `toyota-altezza-trd` — Sketchfab "Toyota Altezza TRD" (RAR, FBX 6.1) | not named in the archive; no license file | interior emblems, wheel-cap logos, plates removed |
| s14rb | Nissan Silvia S14 Rocket Bunny | `2015-rocket-bunnys-nissan-silvia-s14-v2-boss` — Sketchfab download (FBX) | game-derived model; not named; no license file | badges, plates, wheel badges removed |
| s2000 | Honda S2000 (AP1, Pandem) | `2018-honda-s2000-pandem-widebody-kit` — Sketchfab download (FBX) | game-derived model; not named; no license file | badges, plates, wheel badges removed |
| r32 | Nissan Skyline GT-R (R32) | `nissan-skyline-r32-gt-r` — Sketchfab "Nissan Skyline R32 GT-R" (OBJ) | not named; no license file | logos and number plates removed |
| r33 | Nissan Skyline GT-R V-spec (R33, Pandem) | `2023-pandem-nissan-skyline-rocket-bunny-r33` — Sketchfab download (FBX) | game-derived model; not named; no license file | livery decals, badges, plates removed |
| a90 | Toyota GR Supra 3.0 (A90, HKS) | `2020-hks-gr-toyota-supra-a90` — Sketchfab download (FBX) | game-derived model; not named; no license file | badges, plates, wheel badges removed |
| rtr | Ford Mustang RTR (S550) | `2015-ford-mustang-rtr` — Sketchfab download (FBX) | game-derived model; not named; no license file | badges, plates, caliper badges removed |
| c6 | Chevrolet Corvette ZR1 (C6) | `2012-chevrolet-corvette-c6-zr1` — Sketchfab download (GLB) | game-derived model; not named; no license file | badges, plates removed |
| r35 | Nissan GT-R (R35, LB-Works) | `2015-lb-works-nissan-gt-r-r35-ver1-wing` — Sketchfab download (FBX) | game-derived model; not named; no license file | livery decals, badges, plates removed |
| tesla | Tesla Model S Plaid | `2023-tesla-model-s-plaid` — Sketchfab "2023 Tesla Model S Plaid" (GLB) | not named; no license file | badges, lettering, plates removed |

Not used: `lexus-is300200` (the same car as the Altezza; Collada, which Blender 5 no longer imports, and less
detailed than the Altezza TRD model) and `nissan-r34-brians-fast-furious-wwwvecarzcom` (an R34 duplicate of `ronin`;
the existing Sunline R34 model is cleaner — Brian's has placeholder-coloured wheels and lamp materials and the movie
livery).

### Specs, batch 2

Stock road-car figures (body kits do not change them). Sources: Wikipedia model pages; Tesla owner's manual (Plaid
reduction 7.56:1) and Car and Driver test (Plaid); Nissan Heritage Collection and goo-net / jdmbuysell catalogues
(Laurel C33, Skyline GT-R R32/R33); tc-v.com and goo-net-exchange (Altezza RS200 6MT ratios); Corvette Action
Center (C6 ZR1 specifications); Toyota pressroom (GR Supra); gtspirit / RTR Vehicles (Mustang RTR); docs/car_specs.json.
R32/R33 gearbox: the 5-speed FS5R30A (3.214 / 1.925 / 1.302 / 1.000 / 0.752, final 4.111).
