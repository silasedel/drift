> **Historical.** This is a record from an earlier work session and may be out of date. Current docs start at the [README](../README.md).


## Harbor Yard: fix pass (track design)

**Changed**
- **Containers** are now the library's scanned 20 ft containers (`container_a`, `container_b`, already in `public/drift/props/`), instanced with a per-instance paint tint; 2,186 of them in 34 chunks of 160 m. Chunks further than 330 m from the camera are hidden. Collision boxes kept (one per ground-level stack). The ship's deck cargo stays as plain boxes.
- **The flat surface.** Two candidates, both changed: the water was a flat plane level with the quay, and the wet road showed large hard-edged dark puddle mirrors.
  - Water is now the engine's real water in a channel cut beside the quay straight (1.3 m below the edge, dark, with the existing swell), with the fender beam and bollards on the edge.
  - Puddles are smaller (`roadWet` 0.9 to 0.5).
- **Layout** is simpler: grid, square right, 200 m lane, square left, 480 m quay straight, one wide 180 degree sweep (R78) round the pedestal crane, 320 m return lane (Reefer Row), square left, lane, square right, finish. 2.16 km, 5 corners. The 240 degree circle and the S are gone.
- **Lights.** The six real lights no longer jump: each fades out over 0.7 s, moves, fades in (largest change seen in a full run: 3.6 % of full brightness per physics step). Every lamp's halo strength now follows its distance (full inside 110 m, zero at 180 m), so lamps enter and leave the halo pass at zero. Cranes carry two halo lamps each instead of four.

**Checked**
- `dev/trackcheck.js harbor` passes (min leg separation 111 m).
- In-game centre-line drive of the whole course: 0 wall hits, finished, no console errors.
- Shots after the container and water change: `td_harbor2_lane.jpg`, `td_harbor2_water.jpg`, `td_harbor2_quay.jpg`, `td_harbor2_cont.jpg`.

**Not done / not checked**
- `load_harbor.jpg`, `sky_harbor.jpg`, `backdrop_harbor.png` were still missing, so the look is not matched to them.
- No frames after the last tweak (puddles smaller, more teal ambient, lights at 3,000 instead of 3,800): the shot endpoint stopped answering.
- The Lot was not checked for light pops; its lamps do not move, but it has more than eight halo lamps and they are not distance-faded.
- No cargo ship or quay model exists in the library (`Boats` has yachts, trawlers and navy ships; `Docks` is wooden piers), so the ship and quay stay procedural.
- Frame cost not measured.

## Night City (`city`, HARD) (track design)

**Layout:** point-to-point, 2.69 km, 10 corners, about 16 m of road (20 m in the square corners), concrete blocks 1.4 m off the edge, curbs on the corners.
- Grid on Main Street, then four square corners through the downtown grid (right, left, right, left).
- On-Ramp: a climbing 240 degree loop (R48, +8 m).
- The river viaduct: 520 m straight with lamp standards on the parapets.
- Embankment: fast left off the bridge, into the tunnel (280 m, curving right, orange lamps).
- Portal: square left out of the tunnel onto Palm Boulevard (370 m with a kink), then right, left, finish.

**Assets**
- New props from the library: `tower_dark` (Building 14), `tower_ribbed` (22), `tower_slim` (10), `tower_glass` (24), `tower_blue` (25), `palm_coconut` (Palm Tree 2). Six towers stand 95 m+ behind the street; 110 palms are instanced.
- Street walls are 124 instanced boxes with a lit-window texture (procedural), not library buildings.
- 144 lamps feed the halo / wet-mirror system; six real lights fade from lamp to lamp. Rain is 1,600 instanced streaks that follow the camera.
- New shared file `src/drift/dress_kit.js` (instancing, lamp pool, particles) used by this and the later maps.

**Checked:** `trackcheck` passes (min leg separation 74 m); a braking centre-line drive finished the course in-game with 0 wall hits; no console errors, no bad shaders. Shots: `td_city_start.jpg`, `td_city_tunnel.jpg`, `td_city_palms.jpg`, `td_city_viaduct.jpg`, plan `td_plan_city.png`.

**Not done**
- No fan palms (the HD ones are 100+ textures each): the coconut palm stands in. No traffic lights, bus shelters, hydrants, storefront or parking-deck models, no manhole steam.
- The "viaduct" is a straight on raised ground with parapet lamps and pier blocks; there are no real arches or river under it (the terrain cannot be cut away under the road).
- The towers are unlit silhouettes; only the procedural street walls have lit windows.
- Medal targets are red rock's scaled by length, not calibrated. Frame cost not measured.

## Volcano Island (`island`, EXTREME) (track design)

**Layout:** closed lap, clockwise, 3.90 km, 11 corners, 12.4 m of road between guardrails, flat at sea level.
- Harbor straight, Windward (long R220 right), Lava Field (left, long right, left), Black Sand sweeper onto the beach straight.
- Reef, then the Jungle Switchbacks: four R24 hairpins 90 m apart.
- The lee shore straight with a flat-out wiggle, Leeward (R180), a 490 m straight, Home Bay (R150) back onto the harbor straight.

**Assets:** new props `palm_green` (Palm Tree 9) and `banyan` (Banyan Tree 1), plus `palm_coconut`, `fern` and `boulder_a`: 876 palms, 14 banyans, 494 ferns, 63 dark boulders, instanced in distance-culled chunks. The volcano is a procedural cone (180 m high) with a steam plume of 14 sprites. The sea is the engine's water in a channel on the outside of the lap, turquoise, with the existing surf line.

**Checked:** `trackcheck` passes (join error 1.0 m, min leg separation 55 m); a full lap in-game with 0 wall hits; no console errors, no bad shaders. Shots: `td_island_coast.jpg`, `td_island_switch.jpg`, `td_island_over.jpg`, `td_island_start.jpg`.

**Not done**
- The island is flat. The terrain cannot be lower on one side of the road than the other, so there are no sea cliffs and the switchbacks do not climb; the volcano is a separate mesh in the middle, smaller than the concept (it has to fit inside the switchbacks).
- The sea channel is about 100 m wide with a sand bar beyond it, then the photo backdrop's ocean. From the car it reads as a lagoon.
- The volcano is plain dark rock (the green lower slopes did not come through) and the interior ground is bare grass.
- No Jungle Tree, Foliage Set, Hibiscus or Fan Palm props; no black-sand texture (the shoulder is the valley sand tinted dark).
- The 490 m straight before Home Bay is longer than it should be: it is one of the two straights the engine sizes to close the lap.
- Targets are the ring's, not calibrated. Frame cost not measured.

## Coastal Cliffs (`coast`, MEDIUM) (track design)

**Layout:** point-to-point, 2.27 km, 13 corners, 14 m of road, guardrails, flat. Medium-radius corners (R45 to R120) that link in pairs, no hairpins: Tide Line, Cypress Point, Sea Lion Cove, the bridge (160 m), Whale Rock, Golden Hour, Lighthouse Bend.

**Assets:** no new models. 173 oaks (`oak_big`, which is the library's Oak Tree 3, tinted darker) all turned the same way, 629 dry tufts (`bush_dry`), 160 boulders, instanced. The bridge parapets and piers and the lighthouse (white tower, red band, lit lantern, keeper's house) are procedural boxes. Sea is the engine's water on the left.

**Checked:** `trackcheck` passes (min leg separation 109 m); a full in-game run with 0 wall hits; no console errors, no bad shaders. Shots: `td_coast_start.jpg`, `td_coast_bridge.jpg`, `td_coast_light.jpg`, plan `td_plan_coast.png`.

**Not done**
- No cliffs and no height above the sea: the road runs along the shore at water level, for the same terrain reason as the island. The name fits the art better than the map.
- The bridge is a straight with parapets and piers; there is no canyon or arch under it.
- No Grass Clump model (dry bushes instead); the oaks are tinted, not re-shaped, so "wind-bent" is only their shared facing.
- Shorter than planned (2.3 km). Targets are the heights' scaled by length, not calibrated. Frame cost not measured.

## Sakura Pass (`sakura`, EXTREME) (track design)

**Layout:** point-to-point, 4.29 km (the longest map), 25 corners, 10 of them hairpins, 261 m of descent at up to 10 %, 13.5 m of road, guardrails.
- Summit Esses, the First Ladder (three hairpins) with the torii straight between the second and third.
- Balcony (long cambered left), Cornice flick, the first gallery tunnel (110 m, steep), Halfway hairpin.
- Petal Esses, the Twins (two hairpins), Lake Bend (150 degree cambered right).
- The second tunnel (200 m, curving left), the Last Ladder (three hairpins), Valley Esses, the gorge bridge (140 m, vermilion rails), Riverside, finish.

**Assets (the user's downloads, extracted to `source-models/`, zips moved there too)**
- `sakura_tree` from `sakura-tree-01-low-poly-model.zip` (6,000 triangles): 383 instanced, in distance-culled chunks.
- `torii` from `japanese-torii-gate.zip` (1,252 triangles), scaled to span the road; its posts are solid.
- `stone_lantern` from `japanese-stone-lantern.zip` (1,500 triangles): ten along the torii straight, lit.
- 842 pines (`pine_a`) up the slopes. Tunnels and bridge rails are procedural boxes. Petals are 900 drifting points that follow the camera.

**Checked:** `trackcheck` passes (min leg separation 51 m); a full in-game run with 0 wall hits; no console errors, no bad shaders. Shots: `td_sakura_torii.jpg`, `td_sakura_start.jpg`, `td_sakura_tunnel.jpg`, `td_sakura_bridge.jpg`, plan `td_plan_sakura.png`.

**Not done**
- `cherry-blossom-trees.zip` was not usable: its blossom is not real mesh in the .blend, so the export is bare branches. Dropped.
- `japanese-torii-gate-game-asset.zip` (77 MB) was extracted but not converted; the smaller torii is in use.
- The two "tunnels" are open-air concrete galleries (roof and walls over the road), not bores through rock. The bridge has no gorge under it. No stone retaining walls.
- The run with 0 hits was before the cherry trees were swapped in; they are not solid, so the result stands, but it was not re-run.
- Tunnel and bridge frames were captured but not looked at. Targets are the heights' scaled by length, not calibrated. Frame cost not measured.

## Lone Star oaks and Harbor Yard look (track design)

- **Lone Star Circuit:** the valley's conifers and autumn trees are off (`NATURE.cota` forest set to zero). 88 live oaks stand outside the venue instead: `oak_big` (the library's Oak Tree 3) and `oak` (Oak Tree 4), tinted olive, 46 to 170 m from the road. Oak Tree 1 is not converted, so it is not used. One frame checked (`td_cota_oaks.jpg`): the oaks are sparse and far; the infield has none.
- **Harbor Yard look** matched to `load_harbor.jpg`: the fog is now cool blue-grey instead of sepia, orange stays near the lamps, the centre line is yellow, the real lights are dimmer (2,200). Frame: `td_harbor3_quay.jpg`. `sky_harbor.jpg` and `backdrop_harbor.png` were still absent.
- **All 13 maps** were loaded in one session at the end with no console errors and no unrunnable shaders (the seven older maps after the last change; city, island, coast, sakura, harbor and cota when each was finished).

## Polish pass: Night City, Sakura Pass, Volcano Island, Coastal Cliffs (track design)

Frame cost is one physics step plus one render, averaged over 120 frames in a hidden dev tab at its default size. Treat the numbers as relative, not as in-game frame times.

**Night City** (5.9 ms)
- Look is now a dark night: blue-black sky, thin fog, lower ambient, sodium pools under the lamps with fading halos.
- Street walls have a storefront band: lit shop windows of varied brightness, awnings, recessed doors, unlettered lit signs and blade signs, and setback top blocks of varied height.
- Library towers glow from their windows and have lit crowns. Traffic lights at the tight square corners. Steam from manholes.
- Not done: no fan palms, no library `Storefronts/`, `Office Buildings/` or `Parking Decks/` models (the storefronts are procedural boxes), no red aviation lights. Rain was not changed. Towers are lit by a glow on their albedo, not per-window.

**Sakura Pass** (6.5 ms)
- The pink haze is gone: low golden sun, clear air, light warm fog, more contrast. Pink now comes only from the trees and the petals (1,400, up from 900).
- Tunnels have a dark lining, an earth and rock shell over the roof and orange lamps inside. Tunnel and bridge frames were looked at.
- Not done: the earth shell is stepped boxes and reads blocky from outside. The bridge still has no gorge under it.

**Volcano Island** (5.3 ms)
- Volcano is taller and broader (height 1.2 x radius) with a crater, gullies, dark lava slopes over a green skirt, glowing lava threads and a two-column steam plume.
- The 490 m north straight is now the Mangrove esses (R110, 32/64/32 degrees). Lap 3.91 km, 14 corners; `trackcheck` passes, driven with 0 hits.
- Denser planting: 1,326 palms, 799 ferns, 14 banyans.
- Not done: from above the sea is still a channel about 100 m wide with a sand bar beyond it (the terrain's water is a river channel); from the car it reads as sea to the horizon. No Foliage Set, Hibiscus or new fern conversions. The volcano surface is still plain.

**Coastal Cliffs** (3.7 ms)
- Sea stacks stand in the water, a broken rock band lines the land side, and oak groves and dry scrub now run 250 m inland (286 oaks, 927 tufts, 348 rocks).
- The bridge has piers and stepped arch ribs on both sides.
- Not done: the terrain is flat and symmetric about the road, so there is no drop to the sea: the water is still 1.3 m below the road, and the bridge piers and arches are buried in flat ground with nothing to span. The lighthouse and dry-grass colors are unchanged.

**Checked:** `node --check` on every file touched; `trackcheck` passes on all 11 non-free maps; each of the four maps loaded with no console errors after its last change; city, island (esses) and coast driven with 0 hits. Nothing measured was heavy. Shots: `td_coast2_road.jpg`, `td_coast2_bridge.jpg`, `td_island2_over.jpg` and the `td_city2_*` / `td_sakura2_*` frames in `dev/shots/`.

## One-sided terrain: cliffs, canyons and an open sea (track design)

**Engine (opt-in per segment, default off)**
- `src/run/track.js`: four new channels, smoothed along the track like the others. `dropL` / `dropR` (m the ground falls beyond the left / right shoulder), `cliffW` (width of the face, default 24 m), `gap` (0..1: the ground under the road drops too, for a bridge).
- `src/run/terrain.js`: the channels ride in a fourth row of the parameter texture. In `heightOf`, when the drop on a texel's side is above 0.01 m, the ground stays flat to 4.5 m past the road edge, then falls by the drop over `cliffW` with a wandering edge and crags, and the sea bed shelves a further 6 m. The existing slope-based cliff mask puts rock on the face with no shader change.
- `src/run/water.js`: `biome.sea = { level }` swaps the river ribbon for one flat sheet over the whole map and 6 km beyond. `biome.water.surf` adds wide rolling foam where the water is shallow. The sea sheet skips the valley-wall reflection march.
- `src/drift/world.js`: `level.waterY` knows the sea level, so ground scatter stays out of the water.
- `src/drift/dress_kit.js`: `mist(level, opts)` lays soft sheets part-way down every drop.

**Other maps are bit-identical.** A hash of the full terrain height grid was taken before the change and compared after it on valley, heights, redrock, circuit, cota, lot, airfield, ring, harbor and city: all ten match. Valley's river shader still compiles (234 programs, none unrunnable).

**Coastal Cliffs**
- The whole sea side drops 31 m to the water (`dropL: 31`, `cliffW: 24`): a rock face with surf at its foot and sea stacks standing off it.
- The bridge now spans a flooded canyon 120 m wide (`gap: 1`, both sides dropped), with a deck slab, cross beams and piers down to the canyon floor. 20 m abutments at each end stay on solid ground.
- The lighthouse stands on a rock islet. The path field is widened (`fieldR: 800`) so the sea runs to the map edge.

**Sakura Pass**
- The outside of five corners now falls away 30 to 45 m with mist below: First Ladder I and III, the end of the Balcony through the Cornice flick, the Halfway hairpin, Lake Bend, and Last Ladder II. Sides were chosen from the track data: only where no other leg lies within about 100 m.
- The bridge crosses a real gorge 36 m deep with piers to the floor and mist in it.
- Cherry trees and pines are kept off the faces.

**Volcano Island**
- The seaward side drops 9.5 m to sea level round the whole lap except the jungle switchbacks and the straight after them, where other legs lie to the left. The beach section uses a 42 m slope instead of a bank.
- The sea is one open sheet to the horizon. The channel and sand bar are gone.

**Checked**
- `node --check` on all nine files; `trackcheck` passes on all 11 non-free maps; all 13 maps load with no console errors.
- Centre-line bot, 0 hits, no stalls: coast start to results, sakura start to results, island a full lap plus 490 m.
- Frame cost (step plus render, best of three, 1920x1080, car parked 300 m in, same session): coast 7.5 ms, island 7.7, sakura 9.8, against valley 9.0 and city 11.3 unchanged. These are not comparable with the earlier numbers in this log (different canvas size). Hiding the sea sheet on island changed nothing measurable.
- Shots in `dev/shots/`: `td_cliff_coast_a/b/c.jpg`, `td_cliff_sak_bridge.jpg`, `td_cliff_sak_bridge2.jpg`, `td_cliff_sak_h4.jpg`, `td_cliff_isl_over.jpg`, `td_cliff_isl_sw.jpg`, `td_cliff_isl_car.jpg`.

**Not done / known limits**
- A drop only reaches as far as the nearest other leg of the track. Where one is close, the result is a slot rather than a view, so Sakura's drops are limited to the open sides. From the Balcony the far side of the hollow rises again after about 90 m.
- The mist is flat translucent sheets: where they meet the rock the edge is visible, and from inside the gorge the view goes milky.
- Volcano Island: the bank is grass down to the water, not black sand. The switchback headland runs out to the map edge as flat land. The sea sheet meets the painted backdrop sea at a visible seam from high up.
- Coastal Cliffs: the concrete parapet sits outside the standard guardrail on the bridge, so there are two rails. The land side is still flat.
- Sea sheet reflections show sky only, not the cliffs.
- Run targets on the three maps are still uncalibrated.


## Realism pass on the newer maps: Volcano Island first, then Coastal Cliffs, Sakura Pass, Airfield, Lone Star [isl]

**Why the early maps look real and the new ones did not.** Valley, Glacier Pass and Red Rock (and the circuit) get their look from three things the newer maps skipped: (1) the six-layer photo ground (`GROUND.<id>` in ground.js) with layer sets chosen for the place, tints, height-blended transitions, triplanar rock and car-scale rock shaping (`shape`); (2) the nature planting in dress.js (`NATURE.<id>`): forests as real meshes near the camera that hand over to baked impostors, wind and translucency, LOD fades, scanned grass cards, bushes, half-buried boulders; (3) a sky photo plus a drifting cloud layer, with the sun placed where the photo has it. The newer maps copied the valley's ground with tints, planted trees as plain instanced props (no fade, no impostors, no grass), built scenery from boxes and a vertex-coloured cone, and put painted backdrop strips (sea, islands, trees) in front of the real geometry.

**Volcano Island**
- The volcano is now part of the baked terrain (`biome.volcano`, `src/run/terrain.js`, compiled in only with `TG_VOLC`). Its shape is the real Sakurajima elevation model (SRTM, from the user's download; `tools/env/scripts/build_dem.py` -> `public/drift/tex/volcano_dem.bin`, 512 KB). Only the heights are used, never the model's photo texture (smoke painted in). The foot follows the road on every bearing (64-bin polar table, kept 34 m inside), procedural gullies are added on top, and the ground `shape` pass cuts lava-flow ledges and chutes. Being terrain, it blends into the road-side ground with no seam and gets the same photo layers, shadows and AO.
- Ground: new layer sets `basalt` (vesicular, near-black) and `cinder` (scoria/ash), built by `tools/env/scripts/build_volcanic.py`; lush turf, red-brown volcanic earth, sand, jungle litter. Island-only shader additions behind `TG_BEACH`: sand from the waterline up the gentle shore, black-sand stretches, a wet swash band that moves with the waves, bare ash above ~175 m streaked down the fall line with rust patches, moss on the lower lava faces.
- Shore: beach sections (`dropL 7`, `cliffW 34-36`) give a real strand with surf; lava-cliff sections keep the steep drop, with basalt shelves (Poly Haven coast_rocks scan) and lava-rock boulders at the waterline. Lava fields from a scanned pahoehoe slab and the vesicular lava-rock scan on the land side.
- Planting through `NATURE.island`: palm groves and dark broadleaf rainforest (impostors far), tropical scrub, ferns, grass cards; the forest stops at 150 m. Palm fronds are now double-sided and matte (they were single-sided and glossy, which made them shimmer).
- No backdrop strip; real sea to the horizon. Look: sun at 32 deg where the photo has it, haze matched to the photo's horizon band, a slow cloud layer, and the photo itself swinging a few degrees (`panoDrift`, a new optional key in sky.js). Steam plume from the model's own crater (billowing puffs).
- Real street furniture from the library: reflector posts, chevrons, curve signs, timber power poles with their lines.

**Coastal Cliffs**: backdrop removed (its painted sea and headlands sat in front of the real sea); rolling hills on the land side (`run 240`); `NATURE.coast` (live-oak groves with impostors, dry grass cards, coyote brush, the mossy boulder scan); sea stacks and rock bands from the boulder and coast-rock scans instead of scaled-up moss boulders; posts, signs and power lines; sun on the photo's sun; lifted shadows, thinner fog.
**Sakura Pass**: backdrop removed (painted foreground trees); `NATURE.sakura` (pine forest and cherry stands with impostors, grass, ferns, mossy boulders, logs) replaces the instanced cherries and pines; arm lamps on the bends, posts and signs; sun on the photo's sun.
**Airfield**: painted backdrop removed; the 3D tree line and hangars form the horizon. Sun on the photo's sun, slow clouds.
**Lone Star**: oaks through the nature planting (impostors, fade) instead of plain instanced props; slow clouds.

**New assets (committed)**: `public/drift/tex/basalt_{col,nrm,arm,h}.jpg`, `cinder_{col,nrm,arm,h}.jpg`, `volcano_dem.bin`; `public/drift/props/basalt_a.glb`, `basalt_b.glb`, `basalt_c.glb`, `basalt_shore.glb`, `lavarock.glb`, `lavaflow.glb`, `boulder_moss.glb` (+ manifest.json and assets.js entries). Specs in `tools/env/scripts/prop_specs.py`.

**Checked**: `node dev/td_drive.mjs` island, coast, sakura, cota pass (0 wall hits); trackcheck passes; `npx vite build` ok; island, coast, sakura, airfield, cota load with no new console errors. Frame cost (step + render, GPU-synced, 1280x720 viewport, high tier, five or six points per map, against the previous commit served side by side): island 6.7-9.2 ms vs 6.7-8.9; sakura 5.7-6.4 vs 5.0-6.3; coast 5.3-5.5 vs 4.0-4.8.
**Known / not done**: the WebGL "feedback loop" warnings appear on the unchanged build too when frames are stepped by script in a hidden tab. Airfield fails `td_drive` the same way before and after (the free pad has no finish). The DEM is 90 m SRTM, so the volcano's big forms are real but the fine erosion is procedural. Coast hills are bare dry grass between the groves.
## Harbor Yard and Night City rework (real library models)

**Harbor Yard** (`maps.js`, `dress_harbor.js`, `looks.js`, `backdrop.js`)
- Time of day is now a grey sea-fog day: soft overcast light, pale fog swallowing the stacks past ~200 m, no sun disc. The "moon" was the procedural sun disc sitting 2.5 deg up in the dawn fog: `sky.js` has a new `sunDisc` look key (0 = glow only). The far shore is a drawn ridge strip (no missing `backdrop_harbor.png`).
- Containers: the library's real 20 ft box (Industrial Props Pack 1, Container_01, ~8.8k tris of corrugation and door gear) is baked onto a 12-triangle box with albedo, tangent normal, AO and roughness maps (`tools/env/scripts/bake_container.py` → `public/drift/props/container_20.glb`, 0.85 MB). The old shipped `container_a/b` had been decimated to 1k tris and had lost the corrugation. About 12,000 boxes in 140 m chunks (frustum and distance culled), weathered livery per instance, stacks 1-6 high.
- The stacks are now the edge of the road: the barrier is an invisible wall (`road.barrierShow: []`, new in `road.js`) with row 0 of every block standing on it; rows follow their own offset lines so nothing interpenetrates on the inside of a bend. Barrier bounce is `metal`.
- Turn 3 is THE STACK: a 180 deg sweep round a ring-stacked container pyramid. All corners are widened (rw 13.5) for Easy.
- Quay: red-and-white striped Jersey barriers (Fence 1) on the wall line, the scanned cast-iron dock bollard (Bollard 1) along the cope, mooring lines to the ship, quay wall face down to the water. Yard light poles are the library's cobra-head street light (`lamp_arm`) instead of the procedural masts. Cranes and the ship are still procedural steelwork (nothing in the library).
- Shaking fixed: the 6.5 m concrete apron counted as off-road, so every wide slide buzzed the chase camera (game.js off-road shake). The whole width between the walls is now paved road (`railOffset 0.35`, `shoulder: 'road'`). Centre-line bot: full run, 0 wall hits, 0 shake frames.
- Glitches fixed: lamp faces were unfogged (bright dots through fog); the wet planar mirror and puddles are off; containers no longer overlap at bends (exact arc-length walking).

**Night City** (`maps.js`, `dress_city.js`, `looks.js`, `road.js`, `art/sky_city.jpg`)
- Dry clear night: no rain, no puddles, no planar mirror (`wet: 0`, `roadWet 0`, `wetReflect 0`, `driftfx` map entries for city and harbor). New `sky_city.jpg`: dark clear sky, faint stars, light-polluted horizon, no moon.
- Streets: concrete gutters, 15 cm curbs and 4.6 m sidewalks (Poly Haven `concrete_pavement` as tex set `sidewalk`); four lanes with white dashed dividers and a double yellow centre (`road.lanes`, `edgeLine`); crosswalks and stop lines at intersections, manholes (Manhole 4) in the lanes.
- Edges: invisible wall at the curb face; concrete parapets only on the on-ramp and viaduct (`barrierShow: ['ramp','viaduct']`). Side streets open off the route every block or so and are closed with Type III barricades (Sign Set 7), striped Jersey barriers, cones and a parked car (Southline web cars, LOD2 body + wheels, `make_parked_car.py`). The seven square corners are real intersections: the cross street carries on past the corner, closed along the outside of the turn.
- Buildings: library office blocks and storefronts facing the street (Office Buildings 4, 5, 6, 7, 9, Building 28, Storefront 6), towers behind (Office Building 11, Building 18 and the earlier tower props). Night windows: a world-space room grid lights about 30% of the panes (only texels darker than the surrounding wall), shop floors glow warm.
- Street furniture is all library models: ornamental street lamps (Street Lamp Set 1), cobra-heads on the viaduct (`lamp_arm`), signal poles (Traffic Light 1), hydrants, parking meters, bus shelters, STOP / DO NOT ENTER / NO U-TURN / ONE WAY / NO PARKING / speed limit signs (Sign Set 6), fan palms on the boulevard.
- Ends of both routes: `road.closureProps: false` + `dress_kit.closureProps()` stand real barrier models instead of the procedural blocks.

**Reusable props added** (in `assets.js` PROPS, built by `tools/env/scripts/build_maps2.py`): `st_lamp`, `st_lamp2`, `st_signal`, `st_hydrant`, `st_meter`, `st_shelter`, `st_manhole`, `st_barricade`, `st_dockbollard`, `sg_stop`, `sg_speed`, `sg_oneway`, `sg_noparking`, `sg_donotenter`, `sg_nouturn`, `sg_signal`, `sg_pedestrian`, `sg_slow`, `sg_chevron`, `car_sedan`, `car_sedan2`, `car_suv`, `car_hatch`, `car_van`, `container_20`, `bld_*`.

**Measured** (same session, 1280x720, `gl.info` summed over 5 renders at 4-5 points): Harbor before 317-365 calls / 2.0-2.8 M tris, after 306-315 calls / 1.35-1.65 M tris. City before 353-402 calls / 1.0-1.2 M tris plus the wet mirror pass, after 366-421 calls / ~2.0 M tris (the mirror pass and rain are gone; city props cast no shadows at night and are cell-culled). Both maps: `npx vite build` passes, centre-line bot drives start to results with 0 hits, no console errors.

**Known limits**: the dev server answers the missing `sky_harbor.*` with index.html (a 404 in the build; it comes from `game.js` loading a panorama per map). The drift bot (`dev/driftbot.js`, decent/expert) spins at Harbor Turn 1 as it did on the old layout. Building facades at street level are model textures only (no interiors); the window grid does not line up with each model's own mullions. Cranes and the ship are procedural boxes.

### Night City: real street (follow-up)
- More library buildings in the street wall: Building 23 (green stucco apartment with an orange base) and runs of 3-6 small shops (Storefront 1 bookshop front, Storefront 6) with plain back buildings behind the shallow fronts. Service alleys with a dumpster (Street Props Pack 1).
- Sidewalk furniture, all from the library: trash cans (Street Props Pack 1 TrashCanCap and TrashCommercial), benches (ParkBenchLong, Street Props Pack 2 bench_double), grey drop mailboxes (Mailbox 3), information kiosks and PUBLIC PARKING signs (Pack 2), curb storm drains in the gutter (Pack 1 StormDrain), plus the existing hydrants, meters, bus shelters (now with a bench and a trash can), lamps and signs.
- Side streets: more of them (9), each with its own sidewalks, a wooden utility-pole line (Utility Pole 1) and cars parked at the curb behind the closure. Intersection stubs have sidewalks. Inside-corner plazas get a street clock or kiosk, planters, a bench, and on some corners a Metro entrance (Pack 2 subway).
- Not in the library, so not placed: newspaper boxes and phone booths. Dropped as unusable: Hotel 1 (does not decimate below 120k tris), Parking Deck 1 (single open level), Storefronts 2/3/4/5 (too many materials or broken when reduced), the USPS-branded post box and the WM-branded wheeled bin (real brands).
- Measured (same method as above): 418-469 draw calls, 2.4-2.7 M tris. Centre-line bot start to results, 0 hits; no 404s.

## Cinematic look pass (all maps) [cine]

**Pipeline** (`src/core/photoreal.js`, `src/core/renderer.js`)
- New tone curve `tone: 'cine'` (now the default for every map through `NEUTRAL` in looks.js): AgX with a look (Wrensch's minimal AgX, `lookPower` deepens the midtones, `lookSat` restores the colour the base curve drains), then `vibrance` (dull colours gain, saturated ones stay) and a soft shadow `toe`. The plain AgX base curve was the main reason the maps read flat and grey. looks.js scales each map's exposure by `cineGain` (default 1.18) so the tuned brightness holds.
- Sun shafts: the volumetric march (`SHAFTS`, sun shadow maps) now spends its steps on the first `shaftFar` metres (default 320) plus two coarse far steps, instead of spreading them over 2.6 km; it now also runs on medium (haze 6 -> 3 near + 2 far steps, same cost). New screen-space crepuscular rays in the same half-res pass (`RAY_N`, high 14 / ultra 20 taps, medium 0): march toward the sun on screen counting open sky in the depth buffer, distance-weighted, only while the sun is on or near the screen. Strength per map `sunRays`, air `rayAir`.
- Ambient grading: `envTint` [r,g,b] / `envSat` grade the environment map (the sky captured for image-based fill) apart from the visible sky (`sky.js` uGrade, set only during `level.buildEnvironmentMap`). The sunset photos had been lighting every shadow magenta; now the shade is a cool skylight and the sun stays warm (the teal/orange split).
- Sky: the panorama's left/right seam is crossfaded (a hard vertical seam showed on Lone Star and others) and its dirty edge columns are not read.
- Fixed a long-standing `GL_INVALID_OPERATION: Feedback loop` (src/drift/fx/stage.js): the car-glass pass of the soft-particle stage read the texture it was blending into, so the draw was dropped every frame (smoke was never dimmed behind the car glass). It now reads the main depth buffer. The "feedback loop" warnings noted earlier in this log are gone.

**Per map** (`src/drift/looks.js`)
- Valley, Coastal Cliffs, Sakura Pass, Lone Star, Airfield (low sun): cool desaturated skylight fill, blue-grey air away from the sun, gold toward it, sun rays 1.2-1.5, teal shadow / warm highlight split, a touch of road sheen. Airfield: much less dust veil, more contrast.
- Glacier Pass, Red Rock, Circuit, Volcano Island (high sun): lighter versions of the same; Red Rock and Circuit get the drifting cloud layer and panorama drift.
- Harbor Yard: the fog is layered (denser at the quay, thinning with height: `fogFalloff` 0.004 -> 0.03), brighter and slightly warm toward the veiled sun, cool away; the scene light was lowered and the exposure raised so the fog glows against a darker, crisper foreground; containers keep their colour (vibrance). Lamp glow on.
- Night City: deep blue night air and shade (`hemiSky`, fog, white balance, shadow tint), warm sodium highlights, neon kept saturated; lamp halos tightened to a glow round each head (the old setting veiled the whole frame orange on the viaduct).
- The Lot: panorama drift, vibrance, blue shadows.
- Clouds: every daytime map now has a moving cloud layer and/or panorama drift (`cloudOver`, `panoDrift`).

**Library props on the older maps**
- Valley, Glacier Pass, Red Rock (and Volcano Island, Coastal Cliffs, Sakura Pass): bend chevrons are the library's Sign Set 6 chevron (`sg_chevron`, mirrored geometry for left bends) one per post, instead of the generated three-chevron boards; SLOW warnings are `sg_slow`; on the open roads (not the island) both road closures stand the real striped Jersey row, Type III ROAD CLOSED barricades and cones (`road.closureProps: false` + `dress_kit.closureProps`).
- The Lot: the container yard and loose containers are the full-detail `container_20` (as Harbor Yard); the pit wall water barriers (generated) are the striped Jersey barrier (Fence 1).
- Skyreach Circuit / Lone Star paddock: `container_20` instead of the decimated `container_a/b`.
- Not replaced (no library equivalent): flood masts at the Lot (`light_mast`), reflector posts / snow poles, curve-warning signs, guardrails, tire stacks, the circuit's modelled venue.

**Measured** (`dev/rp_bench.js`, GPU ms per frame, median of 3 chase points, 1024x768 window at DPR 2, A/B back to back): Valley medium 2.20 -> 2.15, high 2.94 -> 2.90; Night City low 1.67 -> 1.67, medium 2.92 -> 2.89, high 3.59 -> 3.61, ultra 5.20 -> 5.36; Harbor low 0.59 -> 0.61, medium 1.42 -> 1.43, high 2.08 -> 2.09, ultra 3.51 -> 3.58. Looking into the sun on Valley (free camera, `dev/cine_shots.js` sunStages, 4 runs each): medium 3.79 -> 3.82 ms whole frame; high adds about 0.1-0.15 ms in the haze pass for the screen-space rays (only with the sun in view). All 12 maps compile at low / medium / high / ultra with no console errors and no GL errors; `npx vite build` passes.

**Tools**: `dev/cine_shots.js` (chase stills at fixed points, sun-facing stills, per-stage GPU timing, tier compile check, prop close-ups; saves through this server's `/__shot`).

**Known / not done**: the chase camera rarely faces a low sun, so the rays are mostly seen on bends toward it. Medium has the volumetric shafts but not the screen-space rays (cost). Night City's lamps read as glows round the heads rather than visible cones in the air (the beam term was the orange veil). Valley's shaded road is slightly cool-violet (the asphalt texture). The chevron model's back face is the plain sign back; flying the camera behind a bend shows it.

## Sakura Pass rework: a touge on the edge of the mountain [sak]

User feedback: background mountains huge and weird, a big wall either side, pink "snow", cherries through pines, trees through a generic tunnel, guardrails everywhere, US SLOW signs. Wanted: a real mountain-edge road you can look down from, cliffs, some open edges, respawn when you go off.

**Landscape** (`src/run/terrain.js` `TG_SIDE`, `biome.side` in maps.js): the valley walls and the 560 m mountain field are gone on this map. `Terrain._sideSurface` solves a slope surface on the CPU (8 m grid): every cell takes its nearest course station's height plus the regional slope across it (up to the north-east, saturating ~170 m above the road like a ridge line; down at 0.85 the other way to a coastal plain at 115 m), blurred at three scales away from the road so there are no facets or creases, dipped under the sea at the edge of the bake, with spurs raised over the tunnels. The height shader benches the road into it: flat shoulder, cut bank up, fill bank or rock face down, ridges and gullies on the open slope. `dropL/dropR` force a sheer face on the outside of nine bends and the finish straight; `gap` still makes the gorge under the bridge. Bake margin 560 m; a sea sheet (112 m) fills the bay to the horizon. Other maps never compile `TG_SIDE` (new `bore` channel defaults to 0).
**Edges** (`road.js`): `opts.railMode(side, s, fall, track)` returns `open` (no barrier, no collision), `hide` (invisible wall) or a barrier; `railPaint` gives white Japanese guardrails; `fallOff` lets the car follow the ground down past the shoulder. Sakura: rails only where the ground falls > 2.2 m, with open stretches along the Balcony, after the Halfway hairpin, Lake Bend's exit and the finish straight (low concrete curb on the open drop edge); hidden in tunnels and on the bridge. No red/white kerbs.
**Respawn** (`game.js` `watchOffTrack` + public `respawnToTrack(s?)`): any map, more than 8 m below the road; maps with `respawnOff` (sakura) also past the edge and 2.5 m down, or > 16 m beyond it for 1.4 s. Fades to black within ~0.35 s, puts the car on the nearest point facing along the course, stopped, chain lost. Tested: off the open finish-straight edge at 65 km/h -> fell 17 m, faded, back on the road at the same metre.
**Tunnels** (`dress_sakura.js`): weathered rain-streaked concrete headwalls with a projecting collar, cornice and wing walls (new tex set `concrete_streak` from the library's Concrete 1 scan), painted lower wall panels (`concrete_wall`), shotcrete arch (`shotcrete` from Concrete 3 PBR), raised walkways, gutter grates, cable tray, sodium lamp rows and a lamp pool, jet fans, an outer shell (no light at the shoulders), a forest-floor cap over the trench. Built by `tools/env/scripts/build_sakura_tex.py`.
**Trees** (`dress.js` NATURE.sakura): pure stands with crisp edges (`standJitter`), `spacing` per species so different kinds never share a crown, `avoid` keeps trees, bushes, grass and marker posts out of and over the tunnels.
**Snow / atmosphere**: the pink point "petals" are gone. Light snowfall: soft round flakes 2-4.6 cm, 0.7-1.3 m/s with integrated gusting wind and flutter, sized by true distance, faded near the lens and past ~20 m, off inside tunnels. Fog height falloff 0.012 -> 0.0016 (no white-out in the valley), more distance haze, slightly lower sun, colder shade. Snow on the distant peaks (ranges mesh vertex colour above ~1450 m).
**Furniture**: no US chevrons, curve diamonds or SLOW signs on sakura; curve mirrors (orange pole, convex mirror) at the 10 tightest hairpins; delineator posts kept; bridge parapets moved onto the barrier line. Mist sheets removed. A town of ~30-700 houses (dark tiled roofs, some lit windows) on the coastal plain where it is flat; a ring of distant land 8-34 km out.
**Measured** (high tier, 2048x1536 canvas, background pane, same session, HEAD served from a temporary worktree; calls / triangles / `pipe.gpuMs` at road 300, 1100, 1390, 2400, 3600 m): before 402/2.70M/13.7, 423/2.99M/14.4, 421/3.30M/11.2, 395/2.52M/11.8, 412/3.75M/11.7; after 373/2.36M/12.7, 412/2.39M/10.7, 423/1.84M/12.0, 389/2.44M/9.3, 387/2.66M/10.0. Centre-line bot start to results, 0 respawns; no console or GL errors; `trackcheck` passes on all maps; build to a scratch dir passes.
**Shots**: `dev/shots/sk_f_*.jpg` (chase, 8 points incl. tunnel), `sk_t5_*` (portals and interiors), `sk_v_*`, `sk_v2_*`, `sk_g_*` (views down the mountain, bridge), `sk_fall_*` (going over the edge), `sk_t2_*` (first pass, before tuning).
**Known / not done**: the distant ranges sit below eye level and mostly vanish in the haze (the sea reads as a flat band at the horizon). The chase camera stays fenced to the road while the car goes over the edge (hidden by the fade). The sakura_tree model is still the low-poly one. Lamp-arm street lights (library cobra heads) remain on the bends. Tunnel interiors are lit by the ambient fill too (no local darkening).

## Coastal Cliffs: golden-hour Pacific rework [cc]

**Why it looked wrong.** The sky photo's horizon sat 15.8 deg below the image centre, so the game showed its haze band as an orange smear and its sun below the real horizon; the sun light came from the land side (az -95), so no sun or glitter was ever in view; beyond the path field (fieldR) the field background is "right side" land, which raised a flat 50 m plateau across the bay (the grey wall on the left horizon); the land side was flat lawn with generic oaks.

**Changed**
- Terrain (`maps.js` coast only): the road is benched into a coastal hillside through the existing `biome.side` (TG_SIDE) slope surface: rises inland to the north-west (`up [-0.83,-0.55]`, crest 160 m), falls to a deep sea bed on the sea side (no more offshore spit or plateau), `edge: 700` sinks the baked area's far edge into the sea. Kerbs off.
- Sky: `public/drift/art/sky_coast.jpg` is rebuilt by `tools/env/scripts/build_coast_sky.py` from the airfield photo: re-projected onto the real horizon, the photo's sun removed, colour replaced by a gradient tuned through the look curve to the mockup (gold at the horizon, peach, muted lavender-blue by 20 deg), the photo's clouds kept as detail. `sky.js` new optional `sunOverPano` / `sunOverGlow` / `sunOverSize`: draws the sun disc and halo over a panorama that has none (off unless a map sets it).
- Look (`looks.js` coast): sun at az 12 / 4.5 deg (ahead-left over the sea for most of the run), warm key 7.2, cool violet fill, blue-violet aerial fog with weak warm in-scatter (`fogSunAmt` 0.4: higher values wash the whole sky orange), moving lit clouds, stronger bloom, no flare ghosts, road sheen `roadGloss 0.7` (no `roadWet`: it puts mirror puddles on the road).
- Sea (`water.js`, opt-in `biome.sea.glitter`, define TD_GLIT): an open-ocean swell whose slopes hold with distance, roughness rising with distance, and a sparkle term, so the sun lays a wide glitter path on the water.
- Props (library, `tools/env/scripts/prop_specs.py`): `palm_fan` (Fan Palm 7, Washingtonia robusta at its LOD3, 30.9k -> 4.8k tris, 13 materials merged to 4 with the new `conv.py` `mergemat`), `house_coast` (Building 26, siding recoloured cream, 7k tris).
- Planting (`dress.js` NATURE.coast): palm/oak stands, sage-scrub bush tints, less tall grass, fewer and paler boulders. `dress_coast.js`: fan palms along the road and on the cliff edge, five houses on levelled pads with palms, 2.9k sage-scrub mounds in drifts up the bank and a low hedge on the cliff edge, wash rocks and stacks set by the water line, lighthouse islet no longer a 75 m box, four far headlands (one draw) receding across the bay.

**Measured** (1280x720 at DPR 2, chase cam at 19 %, `dev/coast_shots.js` `perf()`): ultra before 407 calls / 3.01 M tris / ~10.5 ms GPU; after 520 calls / 2.72 M tris / 8.1-8.6 ms. High after: 518 calls, 4.97 ms.

**Checked**: centre-line bot start to results; no console errors on a fresh load. Shots: `dev/shots/cc_compare_19.jpg` (before / after / mockup), `cc_after_points.jpg` (5 / 45 / 70 / 90 %), `cc_bridge*.jpg`, `cc_air5.jpg`.

**Not done / gaps vs the mockup**: palm crowns are slimmer than the mockup's; the 19 % frame has no house in view (they stand further along); the hillside to the right is back-lit and darker than the mockup's sunlit bank; the road sheen is drier than the mockup's damp gloss; from high above the land reads as a big island (the baked area ends in the sea); impostor vs mesh hand-over of the new palm was not checked in motion.

## High-speed cornering and grip-state stability (keyboard, tilt, touch) [hs]

User feedback: still can't make some turns at speed on the keyboard; a tight turn with no drift inputs should not drift.

**Measured first** (`dev/gripturn.mjs`, `dev/hsradius.mjs`, every car, full key held through the game's keyRamp, assist off = the game default). On flat ground a held key already reached 1.4-2.1 g, so the problem was not lock or grip in a steady corner. What broke:
- **Braking while turning** (what you do arriving fast at a corner): a keyboard brake is always 100%, the fronts used their whole circle for braking (no steering left) and the rears locked. Brake 1.2 s mid-corner: rear slides of 15-50 deg at 80-120 km/h on every car; brake + key from a straight at 100-120 km/h: 40-75 deg (spins).
- **Phantom load**: lateral load transfer kept piling onto the outside wheels after the inside ones reached zero, so above ~1.5 g the car weighed up to 20% more than it does, mostly on the front axle. With the fronts working properly that swung the tail out on a held corner (spindle spun on a held key at 100 km/h already before; rival slid at 120).
- **Fronts over-slipped**: the speed-based key lock left the fronts at ~2x their peak slip at 100 km/h; they scrubbed, the drag needed full throttle to hold speed, and the rears ran out of grip.
- **Traction control let go of any slide** on the drift cars (and backed off with steering input), so flooring a corner exit in 3rd-5th stepped the tail out 15-33 deg (kaiju, missile, rival, sturm), spindle spun.

**Changes** (`src/drift/vehicle.js` only):
- Load transfer: each axle moves at most its own load; the rest of the roll moment goes to the other axle; total load = the car's weight.
- Steering grip limiter (all inputs, all assist levels): toward the turn the road wheels go no further than the fronts' peak slip angle (x1.1 keys, x1.2 analog/tilt/touch) relative to where the front axle is actually travelling (yaw taken from what the tires carry, |ay|/u). Lock winds on as the car rotates; opposite lock never limited. Countersteer is judged by the rear axle's slide, not body slip (at city speed a plain turn shows an inside body slip that was being read as opposite lock and gave full 41 deg lock that plowed).
- ABS: front braking keeps up to 40% of the circle for cornering when the tire is turning; the rear pedal share is capped at what the rear tires can take after cornering and the forward weight shift (handbrake unaffected).
- Stability: drifts start only from deliberate inputs: handbrake, clutch kick, a feint (lift + lock one way then the other within 0.5 s), or on the drift cars (tcBase < 1) the throttle in 1st/2nd. Otherwise traction control runs at full strength and cuts power when the rear axle passes its peak slip angle. (A first version counted any quick left-right as a feint; keyboard corrections triggered it and turned the help off mid-corner, measured on the corner test.)

**Before -> after** (assist off, keys; rear-axle slip angle deg; radius at constant speed):
- Held key, radius 40 / 60 / 80 / 100 / 120 km/h: kaiju 10/19/31/39/50 -> 9/18/28/41/56 m; sturm 11/22/33/36/44 -> 6/13/26/39/55; veloce 15/23/34/48/57 -> 11/21/32/44/56; skoll 13/21/32/43/55 -> 9/18/28/40/54. Lateral g at 60 km/h 1.17-1.46 -> 1.31-2.06. Spindle 100/120: spun -> 38/52 m, 5.6/7 deg. Rival 120: 13 deg -> 5.
- Brake 1.2 s mid-corner, peak rear slip at 80/100/120: kaiju 16/32/48 -> 4/4/4, missile 14/30/51 -> 4/4/4, sturm 16/32/43 -> 5/4/4, skoll 7/18/25 -> 4/3/4; degrees turned while braking up (e.g. 40 km/h 8 -> 38, 80 km/h 27 -> 48).
- Brake + key from a straight at 100/120: kaiju 55/73 -> 5/6, rival 40/47 -> 4/5, skoll 24/29 -> 4/6, all cars <= 7.
- Floor through the corner (3rd and up): kaiju 100 km/h 33 -> 7, rival 120 21 -> 8, sturm 100 18 -> 3, skoll 7 -> 7, spindle 60-120 43-80 -> 6-7. Low-gear power-over on drift cars still breaks loose (spindle/kaiju at 40 km/h).
- Lift mid-corner: unchanged, small (2-5 deg) on all cars; spindle 100/120 no longer spins.
- Low speed radius (`dev/radius.mjs`) 30/50/70 km/h: e.g. veloce 7.9/17.9/28.0 -> 6.1/15.3/25.8 m, sturm 5.3/16.0/25.2 -> 4.4/8.8/18.3; 15 km/h unchanged.
- Analog (tilt/touch/phone, same physics path): held full input 60/80 km/h 19-24/26-35 m -> 16-21/26-32 m; spindle 100/120 spun -> 38/53 m.

**Corners** (`dev/cornercheck.mjs`: keyboard bot, no brakes, fastest entry km/h that clears the tightest 3 bends of each map): the hairpins (R20-26 on heights, redrock, sakura, island, circuit, ring) are the same or 5-10 km/h faster for every car (e.g. heights s2264 sturm 70 -> 80, redrock s928 sturm 65 -> 75). Valley's fast bends much better for the drift cars (s1600 kaiju 110 -> 170, rival 115 -> 170). Some 100+ km/h sweepers lost 5-40 km/h (coast s2016 rival 150 -> 110, sturm 155 -> 125; circuit s592 kaiju 145 -> 125): that is the phantom-load fix (above 1.8 g there is now no extra weight on the tires). No corner became unmakeable.
- Drift bot over every map/car/skill (`node dev/driftrig.mjs maps`, assist 0.65): finished 432 -> 453 of 520 runs, spins 4137 -> 3141, offs 3655 -> 2996, wall hits 13416 -> 10869, total score +15%. `init`: handbrake / clutch kick / feint entries all still start drifts (clutch kicks now start on cars where they did not: missile, ronin, rival 60 km/h); a plain power-on at 90-120 km/h no longer spins.

**Not changed**: tire grip (gripK 1.7) is still far above a real car's (~1.9 g at 100 km/h held, a real sports car does ~1.0 g, so radius at 100 km/h is ~40 m instead of 70-90 m). Lowering it to real numbers would double the turning radius at speed, which is the opposite of the feedback; it is a feel decision left to the user. `pad.js` unchanged (phone steering goes through the analog path and gets the limiter).

**Tools**: `dev/gripturn.mjs` (hold / floor / lift / brake / trail table per car; `--analog`, `--assist`, `--set=key:val`), `dev/hsradius.mjs` (radius and g at 40-160 km/h), `dev/cornercheck.mjs` (each map's tightest corners on the keys).

### Follow-up: tail over-swing, and the gas in a drift [hs2]

User: "the back kind of over-swings when not doing anything" and "when drifting it slows down a lot while I'm still holding the gas". Measured against the published build (before `1414d9a`) and `1414d9a`.

**Over-swing** (`dev/swing.mjs`: full key 1.5 s then release; and a keyboard slalom L/R/L/R 0.6 s each, throttle holding speed, assist off):
- Cause 1: the rule "opposite lock is never limited" fired on every quick left-right (the second key read as countersteer because the tail was still out from the first) and gave up to 41 deg of lock at 120 km/h, a yaw kick that swung the car past the turn. Now opposite lock follows the same grip rule as steering into the turn (wheels down the slide plus the tires' peak, from the axle's real path, so a real slide can still always be caught); the yaw used for the into-the-turn limit is signed and capped at what the tires are carrying.
- Cause 2: nothing stopped a growing swing. Added stability control (no drift input asked for, rear past its grip angle and the slide turning the car further in → the outside front wheel is braked, which yaws the nose back out; let go as the rear hooks up).
- The key now winds lock on over ~0.15 s at 120 km/h instead of ~0.07 s (keyEase 5/speed, min 0.15; was 9/speed, min 0.3); full lock at city speed unchanged.
- Slalom at 120 km/h, peak rear slip: published kaiju 82 (spun) / brawler 44 / missile 83 / spindle 84 / ronin 45 / rival 81 (spun) → now 7.8 / 7.4 / 11.6 / 7.1 / 8.1 / 6.7, none spin; grip cars 3-5 deg as before. Yaw overshoot against the held-key rate at 90 km/h: 0-51% → 0-50%, at 120 km/h grip cars 0-53% → 19-58%, drift coupes 86-231% (spinning) → 75-148% (settling). Exit after a held corner: no swing past straight on any car (≤ 1 deg/s), peak rear slip 3-7 deg (published: spindle 80 at 90 km/h, rival 78 at 120).

**Gas in a drift** (`dev/driftspeed.mjs`: expert drift bot steering on a 45 m circle, gas forced flat; measured only while 25-45 deg sideways):
- Cause: after the first 0.5 s of a handbrake / clutch drift the traction control's wheelspin cap came back and took 27-63% of the engine's torque for the rest of the drift. A drift you started deliberately now has no traction control or wheelspin cap until the car is straight again (|beta| < 7 deg).
- Speed change while sideways, km/h per s (published → now): kaiju -6.7 → -1.2, brawler -6.1 → -3.1, missile -2.3 → +3.6, spindle -12.3 → +0.4, ronin -5.7 → +3.2, rival -5.5 → +4.4, sturm -15.0 → -11.3, veloce -8.9 → -5.2, tempesta -9.6 → +3.4, skoll -12.8 → -0.7; power cut in the drift 27-63% → 0%. Lifting still scrubs speed off fast. Sturm (rear engine, steep tire fall-off) and veloce (boost lag) still bleed some speed sideways.

**Checks**: grip-turn tables (`dev/gripturn.mjs`) unchanged or better (floor at 120 km/h rear slip e.g. missile 8.4 → 6.8, rival 7.6 → 6.0). `init` at assist 0.65: unchanged, no spins; at assist 0 (hands off the wheel, gas flat after the entry) drifts now carry on to a spin more often, as they should without countersteer. Drift bot over all maps vs published: finished 432 → 447 runs of 520, spins 4137 → 3180, hits 13416 → 10925; beginner/decent/naive scores +30-70%, the expert bot's total -24% (mostly on the Lot and Airfield, where it chained drifts on the old wheelspin cap). Corners (`dev/cornercheck.mjs`) within ±10 km/h of `1414d9a`.

## Red Rock: real canyon country off the road [rr]

User feedback (frame at 53 %, ~130 km/h): beyond the road the ground rose as smooth sand bowls with a striped sand / orange texture, blob-like red patches, cartoon rock lumps, flat scrub cards. Target: a Utah / Arizona sandstone canyon road (Valley of Fire, Moab).

**Why it looked wrong.** The open sections' walls are gentle (rim 20 m over 150 m), below the shaping pass's `steepLo`, so they stayed the smooth valley profile; the 2b smoothing pass blurs anything sharper; slopes under ~40 deg took the base layer (Poly Haven coast sand), so every talus slope was beach sand; the shaping bands (bench grade 0.35, half the width) laid alternating sand benches and orange faces = the stripes; the rock layer was a grey cliff recoloured orange; the strata tint ran in even horizontal stripes.

**Changed (redrock only)**
- Landform (`maps.js`): mesa steps through the existing stepped-strata term: `terraceH 34`, `terraceLedge 0.72`, `terrace 0.85` on open and mid sections (0.35 in the slots). The ground now runs as near-level treads ending in ~25-45 m escarpments, so the bowls are a flat desert floor with cliff walls and buttes.
- Car-scale shaping (`terrain.js` SHAPE_FS, new `TG_LEDGE`, compiled only when `GROUND.<id>.shape.ledge` is set): each bed is a level tread and a sheer riser; broad treads on gentle ground, mostly face on steep walls; about a third of the beds are slope-formers with no ledge; a talus wedge at the foot of each riser; the riser line jogs along two sets of vertical joints (~12 m) and the joints notch the faces. Edge rounding is tighter than the shared mode.
- Ground (`ground.js` GROUND.redrock): new photo layer sets from Poly Haven scans found in the user's other projects (CC0), built by `tools/env/scripts/build_redrock_tex.py`: `navajo_cliff` (cliff_side: layered sedimentary cliff, recoloured to Navajo / Wingate orange), `desert_pave` (dry_ground_rocks), `mud_cracked` (mud_cracked_dry_03), `desert_gravel` (rock_04); scree_red and sand_ripple kept. Rock from ~37 deg (rockLo 0.2).
- Ground shader (`terrain.js`, `TG_KIND == 2` = redrock only): red talus over every bench and slope above ~15 deg; clay pans only in the hollows of the flats; slickrock sheets breaking through the floor (the rock layer, top-projected), kept off the shoulder; sandstone colouring by height in wandering units (red-brown siltstone below, Navajo orange, bleached caprock), cross-bedded laminae, desert-varnish curtains hanging down the faces, thin dark vertical joints. The generic strata / streak tint is bypassed for this kind.
- Planting (`dress.js`, redrock blocks): saguaros and the procedural cacti removed (Sonoran, not sandstone country); grey-green sagebrush, dark blackbrush, pale dead brush (bush_dry tints), Mormon tea (new `rr_sage` / `rr_sage_lo`: Poly Haven wild_rooibos_bush LODs d and e with a cut-out mask made from the JPEG atlas, `tools/env/scripts/build_redrock_props.py`), yucca rosettes (agave tinted), out to ~65 m; small pinyon / juniper (pine_c at 0.24-0.4 scale, squat, olive) on level treads to 150 m; talus fans of fallen blocks found by walking out from the road to the foot of each riser (redrock_a large, the boulder scans tinted red small, small ones not shadow-casting and faded by 230 m); buttes only on level ground (no more boulders hung on a slope); bunchgrass sparser and straw-coloured.
- Props registered in `src/drift/assets.js` in a separate `[rr]` block after the generated tables (`Object.assign(TEX_SETS, ...)`, `PROPS.push(...)`).

**Measured** (dev server, 1024x768 at DPR 2, chase cam at 8 / 30 / 53 / 75 / 90 %, `dev/coast_shots.js` perf, same session as the other agents' work, so GPU times are noisy)
- Ultra before: 438 / 372 / 389 / 360 / 358 calls, 1.27 / 1.41 / 1.40 / 1.40 / 1.33 M tris, `pipe.gpuMs` 10.4 / 10.1 / 10.0 / 12.3 / 19.0.
- Ultra after: 452 / 382 / 399 / 369 / 367 calls, 1.55 / 1.74 / 1.84 / 1.87 / 1.76 M tris, gpuMs 9.4-10.3 / 7.9-8.4 / 6.8-8.4 / 9.3-12.4 / 14-27 (two runs each; the 90 % point swings the same way before).
- High after (the desktop default): 365-445 calls, same tris, gpuMs 6.3-7.0 / 6.4-7.0 / 7.1-9.5 / 6.1-6.2 / 7.7-10.5. Medium at 53 %: 394 calls, 1.52 M, 4.1 ms. Low at 53 %: 251 calls, 0.89 M, 1.8 ms.
- A first version planted 2.7-3.4 M tris (shadow-casting talus and Mormon tea); talus thinned and small rocks / thin shrubs made non-casting.

**Checked**: no console errors on redrock (checked on the ultra and low loads; medium and high loaded and rendered) or valley (the shared shader paths are define-gated); `node dev/td_drive.mjs run --map=redrock --car=sturm` passes (lap finished, 0 wall hits, 536 wall impacts held, ends and kerbs pass): road and corners unchanged; build to a scratch dir passes.
**Shots** (`dev/shots/`): `redrock_before_{8,30,53,75,90}.jpg`, `redrock_after_*.jpg`, side by side `redrock_compare_{8,30,53,75,90}.jpg`, aerial `redrock_after_air53.jpg`.

**Not done / gaps**: no arches, fins or hoodoos (the height field cannot overhang; the spire props redrock_b/c are the only free-standing rock); the risers are sheer but smooth at car scale beyond the photo texture's own relief (no per-block geometry); the treads are very level and read a little like terraces from the air; there is no real juniper or sagebrush scan in the libraries (pine_c and tinted Shrub 1 stand in); no tire marks or gravel spill on the shoulder (the concrete barrier hides it); the painted backdrop strip (`backdrop_redrock.png`) and the look / haze are unchanged (other owners); slot-canyon walls are mostly unchanged.

## Atmosphere pass on every map, realistic snow, motion blur, Volcano Island to the mockup [atmo] [mb]

**Atmosphere (all maps)** (`src/run/atmos.js`, `src/core/photoreal.js`, `src/world/sky.js`, `src/drift/looks.js` ATMO / PHOTO blocks)
- Low mist layer: a second exponential height fog with its own base, falloff and colour (`mist`, `mistFall`, `mistBase` m above the road's lowest point, `mistColor`, `mistMax`), integrated along the ray in the material fog (all tiers, analytic, no extra pass) and fed into the volumetric haze march, so sun shafts light the valley mist and sea fog.
- High / ultra only (`HZ_NOISE`, haze steps >= 8): drifting fog density in the shaft march (two octaves of 3D value noise advected by an integrated wind, `hazeNoise`, `hazeNoiseScale`, `hazeWind`). Jitter stays the per-pixel gradient noise TAA resolves: no banding, no layered steps. Low / medium unchanged apart from the analytic mist term.
- Sky: `panoGain` / `panoSat` tone a sky photo per map; `skyAureole` / `skyAureoleW` add the wide Mie glow round the sun; `skyPhoto` (game.js) lets a map borrow another photo.
- Shadows stay as bright as the [lead] pass made them; no grain added.
- Per map (heavy / medium / light):
  - Glacier Pass, heavy: a snow squall. Weaker key, more sky fill, visibility down to a few hundred metres in a cold white-blue veil (uniform fog term, not only height fog), low cloud below the road (mist base 40 m under the lowest road point), shafts through the falling snow, thicker clouds, falling snow, road snow, spindrift (below).
  - Harbor Yard, heavy: sea-fog banks drifting through the stacks (hazeNoise 0.9), mist on the quay and water.
  - Valley, heavy: sunset mist on the river and low road, gold toward the sun, banks in the shafts, wide sun glow.
  - Sakura Pass, medium: light snow, rose mist on the coastal plain below the road, shafts, glow round the sun, snow dusting on the upper slopes.
  - The Lot, medium: a thin damp layer over the wet tarmac, stronger lamp halos and cones.
  - Airfield, medium: warm dust low over the apron, wider sun glow, more rays.
  - Lone Star, medium: warm low haze and long shafts.
  - Volcano Island, medium (reworked, below).
  - Coastal Cliffs, light: a faint marine layer under the cliffs; its photo look is kept (and the sky photo fix in 568198d).
  - Red Rock, Skyreach Circuit, Night City, light: low dust; summer glow; a little damp ground haze downtown.
- Photographic pass (the two mockups as the bar): weathered tarmac on the open roads (`roadWear`: sun-bleached binder, coarse aggregate grain, crisp-edged repair patches, oil and rubber down each lane), less blue in the asphalt shade (shadow tints and skylight fill pulled toward neutral on Valley, Red Rock, Circuit, Lone Star, Airfield, Coastal Cliffs, Glacier Pass), greens and autumn colours a step quieter (vibrance / saturation) on Valley, Red Rock, Circuit, Lone Star. Anisotropic filtering 16x on the terrain layer arrays (high / ultra; medium 8x) and on the road textures.

**Snow (Glacier Pass heavy, Sakura Pass light)** (`src/drift/fx/snowfall.js`, replaces weather.js 'snow' and Sakura's point snow)
- Two instanced layers in boxes pushed ahead of the camera. Near: aggregate flakes 1-5 cm (most small), falling 0.75-1.4 m/s (bigger ones faster), sliding down a helix, turning edge-on as they tumble, soft and out of focus within ~1.5 m of the lens. Far (to ~28 m): 6-16 mm flakes that go fainter below a pixel instead of bigger, so the distance reads as a fine veil and the fog takes over.
- Wind: gusting base wind with a slow veer, integrated (no jumps), plus a moving eddy field; fine flakes ride the air more than heavy ones.
- Motion: world-space positions (exact parallax as the car drives through), each flake drawn as a streak of one shutter time of its velocity relative to the camera: parked they fall, at 90 km/h they stream past. A cut (respawn) resets the camera velocity.
- Light: sun through the terrain shadow with a Henyey-Greenstein forward lobe (the fall glows toward the sun), glints from plate crystals as they tumble through the mirror angle, sky fill, the car's headlight cone (stronger at night), fog.
- Cover: none falls in tunnel segments (track tags, 8 m capsules, nearest 24 sent each frame); road snow fades out over the first 14 m inside a bore.
- Road (`road.js`, `roadSnow` [banks, dusting, powder]): ploughed banks of grit-grey packed snow along both edges, wet slush and melt water inside them, a fresh dusting everywhere except the two wheel tracks per lane, wind-blown powder snakes moving across with the snowfall's wind.
- Ground: Glacier Pass keeps its snow cover and glints; Sakura gets a dusting (`TG_DUST`, `GROUND.sakura.dust`) on gentle up-facing ground above ~300 m, filling hollows first, tufts and rock poking through, with crystal glints near the camera.
- Spindrift (`src/drift/fx/spindrift.js`, Glacier Pass, high / ultra): 11 crests found from the baked heights (local maxima well above and 220 m-2.2 km from the road), banners of streamed noise blown downwind off each, gusting per crest, backlit glow (forward scatter), fogged.
- Tiers (near / far share): low 0.3 / 0, medium 0.5 / 0.3, high and ultra full.

**Motion blur** (`photoreal.js` GEO_FS / MOTION_FS, `renderer.js`, `game.js`)
- Real shutter: 1/120 s (180 deg at 60 fps). The previous view for the blur keeps the true previous position but moves 75 % of the way to the current orientation (`mbRot` 0.25): a chase camera swinging through a drift no longer smears the whole frame and the sky.
- Forza-like strength: the world's streaks scale with the car's speed (smoothstep 25 -> 150 km/h), below ~2 px of motion a pixel stays crisp, so the horizon, the middle of the frame and the car stay sharp while the road and roadside streak.
- Taps centred on the pixel, count from the streak length (one per ~4 px, medium 6 / high 10 / ultra 12), per-pixel gradient-noise jitter, a soft tent, nearer slower surfaces not pulled over farther ones, the car masked.
- Wheels: `pipe.setWheels(model.wheels, veh.spin, dt)`: wheel pixels move by the wheel's own rotation (axle and radius from the model), so rims and tread blur by their spin.
- None in menus, garage or photo mode. Garage depth of field capped at 16 taps (photo mode keeps the tier's count); the lead's garage aperture change is in.
- Shots: `dev/shots/mb_b_redrock.jpg` (124 km/h, off | on), `mb_slow_redrock.jpg` (75 km/h), `mb_valley.jpg`, `mb_drift_redrock.jpg` (rim blur in a drift), `garage_ultra.jpg`.

**Volcano Island** (looks.js): sun low ahead-left behind the palms (az 58, 8 deg) with long palm shadows across the road, the island's own sky photo turned so its sun is behind the camera and the drawn disc / aureole low ahead, muted greens, neutral asphalt, warm glow toward the sun, weathered road with sheen. `dev/shots/island_match.jpg` (game | mockup at 12 % of lap 1).

**Measured** (heights, high/ultra, A/B in the same frames, car parked mid-course: snowfall + spindrift + haze noise on vs off): medium 3.05 vs 2.92 ms (+0.1), high 4.83 vs 4.73 (+0.1), ultra 8.18 vs 8.18 (in the noise). Whole-frame numbers before -> after (gpuMs / draw calls; 2048x1536 canvas; NOTE the GPU was shared with other sessions and the calibration pass ran 1.3-2.5 ms before and 2.4-5.2 ms after, so absolute ms are not comparable): heights medium 2.17/368 -> 3.45/369, high 3.25/370 -> 5.38/372, ultra 5.78/372 -> 9.94/374; valley medium 1.98/418 -> 2.28/418, high 2.77/420 -> 5.52/420, ultra 5.18/422 -> 8.76/422; city medium 2.81/461 -> 3.89/543 (the +82 calls are the uncommitted Night City dressing in the working copy, not this pass). Motion blur at 115-125 km/h costs about as much as the TAA resolve (it only does work where things move fast).

**Checked**: all 12 maps load and compile at low / medium / high / ultra with no console or GL errors (`dev/atmo_shots.js` allMaps); build to a scratch dir passes; centre-line bot 15 s on Glacier Pass and Sakura Pass; Sakura tunnel: no snow falling or lying inside.
**Shots**: before / after per map `dev/shots/atmo_<map>.jpg` (rows = 22 / 58 / 85 % of the course; the before set has two points), single frames `atmo_before_<map>_<i>.jpg`, `atmo_photo_<map>_<i>.jpg`; `atmo_roll_heights.jpg`, `atmo_roll_sakura.jpg` (snow at speed), `atmo_spin_a.jpg`, `atmo_sak_cover.jpg` (portal | inside), `atmo_sak_view.jpg`.

**Honest critique against the mockups (what still reads "game")**
- The Lot: the painted neon skyline backdrop; the lot itself is fine.
- Airfield: the apron and horizon are empty and flat; the concrete lacks breakup at distance.
- Harbor Yard: the container walls are repetitive slabs; fog helps.
- Valley: in the canyon shade the frame goes flat and grey (one ambient level, no bounce variation); the cliff faces read painted.
- Glacier Pass: in mountain shade the tarmac still turns blue (sky fill on snow is right, on the road it reads as a cast).
- Coastal Cliffs: the sea horizon is a hard line against the photo's glowing haze.
- Red Rock: good in sun; the kerbs and the barrier tops look clean and synthetic.
- Night City: big lamp blooms; window grids do not match the facades.
- Sakura Pass: flakes in direct sun read gold-orange (physically right at sunset, but busy); the distant sea is a flat band.
- Volcano Island: lighting and grade are close to the mockup; the left side lacks the big trees that throw the mockup's dappled shade, and the patches / stains in the asphalt are subtle at chase distance.
- Skyreach Circuit: cartoon mountain backdrop and very even grass.
- Garage: GPU timing in the garage could not be measured reliably (calibration 12-18 ms, i.e. the GPU was 10x contended); the showroom boost was left as the lead set it.

## Asset upgrade: cherries, fan palms, containers, cranes, harbour water edge, city lights / tunnel / buildings [assets]

**Imported (source -> prop, all user-licensed)**
- `source-models/cherry-blossom-trees/CherryBlossoms.blend` (3 trees, 157k tris) -> `cherry_a` 9.1k, `cherry_b` 10.8k, `cherry_big` 18.8k (blossom cards rebuilt as 4-triangle bent cards and grown 1.3x by `prep_cherry.py`, bark decimated, 1K textures, alpha-tested double-sided foliage).
- `realistic-hd-california-fan-palm-2025 / -2525`, `realistic-hd-mexican-fan-palm-810 / -1010` (LOD3) -> `palm_cal`, `palm_cal_b` 7.5k, `palm_mex`, `palm_mex_tall` 8.8k (materials merged to 4-5), plus `*_lod` 1.4-1.6k.
- `shipping-containers` (Crates.fbx + Red/Green/White/Blue 4K PBR) -> `container_q` (12 tris, 2x2 livery atlas 3072 px, `build_container_quad.py`) + derived `container_qg/qw/qb`. The Green/Blue/White sets carried real shipping-line names (CHINA SHIPPING, YANG MING): painted out by `clean_container_tex.py`.
- `harbor-crane` (mobile harbour crane, 255k tris, fictional "MRHTECH" livery) -> `crane_mhc` 53k (`prep_decimate.py` per part: wheel sets 93k -> 3.5k; one UV map name so the joined mesh keeps its UVs; baked transmission / emission maps dropped with conv.py `clear_sockets`).
- `harbor-navigation-buoy` -> `nav_buoy` 3.5k. `lighthouse` -> `lighthouse` 12k (40 m, on its rock). `the-wharf-fishing-harbor-wood` -> `wharf` 14k. `harbor-breakfast-building` (COLLADA -> GLB with assimp) -> `bld_cafe` 16k (street boxes with real postal / newspaper logos dropped).
- Library: `Hibiscus 1` (HD) -> card atlas (`render_card.py`, `bloom_card.py`) -> `flower_bush` (8 tris crossed cards). pages-gta6 web set (Draco GLBs) -> `bld_gridtower` 16k, `bld_redband` 12k, `bld_podium` 8.9k, `bld_oldbrick` 6.8k, `bld_concrete` 0.8k, `bld_diner` 3.4k, `bld_motel` 9k, `bld_gas` 6.7k (FUEL 24, interior dropped, 51 -> 14 materials), `bld_hotel` 20k, `bld_duplex` 4.8k.
- Library search (other game): no crane, cargo ship, multi-level parking deck or bank exterior exists; Hotel 1 is usable via its web build (45k).

**Where used**
- Sakura Pass: cherry groves (NATURE.sakura stands, wider band), impostors far. Saplings stay the low-poly sakura_tree.
- Coastal Cliffs: palms are `palm_mex_tall` / `palm_mex` (same layout, fuller crowns), lighthouse model with lamp glow and two slow sweeping beams.
- Volcano Island: forest thinned (base 0.3 -> 0.09, mask 0.5 -> 0.3); coconut palms keep the full mesh range (`heavyAt`, `treeBudget`; they turned into impostors ~47 m from the road = the pop-in); red hibiscus band along both guardrails (~10k cards); fan palm pairs / rows on the land side (LOD swap at 320 m). Match: `dev/shots/island_veg_match.jpg`.
- Night City: LA cobra-head lights on both curbs (17 m stagger) and at every intersection, additive light pools on the road, exposure 0.95 -> 1.12 / ambient 0.34 -> 0.5 (looks.js city line); mid-block route crosswalks removed, stop lines at the intersection crosswalks, 15 poles / signs that stood on the asphalt dropped (`put` filter); tunnel rebuilt as a tiled LA underpass (tile walls, LED strips, walkways, railings, fire cabinets, exit signs, portals with the street above); new library buildings in the street wall and skyline; procedural parking decks; LA street palms.
- Harbor Yard: six liveries (two meshes per 140 m chunk); three mobile harbour cranes on the apron; open quay edge (`quayedge`, 150 m before THE STACK: no wall, `fallOff`, `waterFall.below 1.0`; tested: splash, sinks ~2 s, respawn on the road at the same metre); nine buoys bobbing / rolling with a flashing lantern; cafe at the gate; fishing pier at the near end of the berth.
- The Lot / Circuit / Lone Star paddock: `container_q*` liveries mixed in with container_20 / 20b.

**Measured** (gl.info, chase points, same session unless noted; quality tier varied between loads)
- City before 399-463 calls / 2.17-2.75 M tris (ultra) -> after 448-553 / 2.42-3.46 M (ultra), 429-549 / 2.2-2.9 M (high).
- Harbor (log, high) 306-315 / 1.35-1.65 M -> 335 / 1.70 M (high), 358 / 1.72 M (ultra).
- Sakura (log, high) 373-423 / 1.84-3.30 M -> 391-435 / 1.82-2.49 M (ultra); full-detail range 95 m, heavy (cherries) 48 m, impostors beyond.
- Coast (log, high) 518 / 2.72 M -> 340 / 2.94 M (high).
- Island 402-448 / 4.4-5.1 M -> 425-462 / 5.6-6.1 M (high/medium): mostly the lava / basalt rock scans (~3.2 M in view), not the trees.

**Checked**: no console errors on harbor, sakura, island, coast, city, lot, circuit; `vite build` to a scratch dir passes. Shots: `dev/shots/assets_*`.

**Not done / issues**: the moored ship is still procedural boxes (no ship model); water at the quay edge is 1.3 m below the road (WATER_DROP is global); the island's flowers read olive when back-lit; city palms have no LOD (8.8k each); the hotel (24 materials) and motel (13) cost a draw per material; the wharf / cafe were checked in one frame each; the Night City tunnel ceiling uses the concrete_streak scan (a bit coarse up close). The commit 793df57 (Red Rock) reverted 92c900a through a stale index entry left by my plumbing commit; 3476f24 restores it.

### Lighting model to the user's Red Rock mockup (key:fill) [atmo]
- Red Rock: sun lowered to 36 deg (cliffs model in light and shade, the car throws a crisp shadow beside itself), key up (7.6) and sky fill / ambient / environment fill down (~5:1), auto-exposure strength 0.25 so the frame is not lifted back to flat, less mid-distance haze, mist off, a deeper sky photo (panoSat 1.15), neutral shade (no blue in the shadow tint or skylight), darker tarmac through the new `roadTone` (road albedo, road.js uRoadTone), less bleaching. `dev/shots/redrock_light_match.jpg` (33.webp | game | 34.webp), `atmo_key_redrock_<i>.jpg`.
- The same model on the other clear-day maps: Skyreach Circuit, Lone Star, Airfield, Valley get a higher key:fill, less auto-exposure lift and darker tarmac (`atmo_key_<map>_<i>.jpg`). Night maps unchanged in this step (their lamps are already the key light).
- Not done: terrain normal strength / cliff self-shadowing (ground.js belongs to the Red Rock rework), sun shadow resolution (cascade) near the car, contact-hardening shadows; deep shade in Red Rock's canyon still reads a little blue on the tarmac.

### No electronic aids: handling from the tires [hs3]

User: "remove traction control; just have the tires be a bit more realistically grippy to take turns better."

**Removed** (`vehicle.js`): traction control (tcBase, the per-car strength, the wheelspin cap, the "deliberate drift" detection and feint detection), the stability power cut and the outside-front ESC braking. The engine's torque now reaches the rears as the pedal asks, limited only by the fixed per-gear engine map (`gearCap`, not reactive) and, at assist levels above 0, the steering-assist drift limiter (a user setting, off by default).
**Kept**: the steering limit near the fronts' peak slip (steering geometry), the no-phantom-weight load transfer, and ABS as plain brake behavior (a keyboard brake is always 100%; without it the rears lock and swap ends, which is not something a modern car does).
**Tires instead** (`cars.js`): rears grip 12% more than the fronts relative to their load (x1.04 x1.12), so the nose runs wide first at the limit; once sliding the rears keep 72% of peak (was 87%; per-car rear slide characters kept relative), so a drift doesn't scrub the speed away; clutch kick gain 4 -> 7 so a kick still breaks the stickier rears loose; sturm's rear brake share follows its cornering load (absLatR 0.8). Locked diff kept on every car (an open diff/LSD model was not needed for stability and would blunt power drifts).

**c868085 (aids) -> now (no aids)**, keys, assist off:
- Held corner, peak rear slip 60/100/120 km/h: kaiju 4.0/5.0/5.5 -> 3.4/4.0/4.3, missile 4.4/6.2/6.6 -> 3.5/4.8/5.0, rival 3.8/4.7/4.9 -> 3.2/3.6/3.8, skoll 1.8/3.0/3.4 -> 1.4/2.4/2.8. Radius unchanged (100 km/h 38-45 m, 160 km/h 87-95 m).
- Slalom 120 km/h, peak rear slip: kaiju 7.8 -> 4.9, brawler 7.4 -> 4.7, missile 11.6 -> 7.3, spindle 7.1 -> 5.0, ronin 8.1 -> 5.0, rival 6.7 -> 4.5, grip cars 3-5 -> 2.5-3.4. Yaw overshoot 75-148% -> 46-82% on the coupes. Assist 0.65 the same.
- Brake / trail-brake mid-corner: rear slip ≤ 6 deg on all cars at 40-120 km/h (sturm 12.7 before its rear-brake fix, 4.1 after).
- Gas in a drift (km/h per s while 25-45 deg sideways): kaiju -1.2 -> +1.9, brawler -3.1 -> -0.8, missile +3.6 -> +4.5, spindle +0.4 -> +0.1, ronin +3.2 -> +3.5, rival +4.4 -> +3.7, sturm -11.3 -> -8.0, veloce -5.2 -> -2.2, tempesta +3.4 -> +6.0, skoll -0.7 -> +22.6.
- Floor through a corner: 3rd gear and up stays at 3-5 deg on every car except skoll (1600 hp: spins up to 100 km/h, as it would without TC); 1st/2nd at 40 km/h breaks the drift cars and rival loose (power-over).
- Drift entries (init, assist 0, 60/90/120 km/h): handbrake on every car; clutch kick on kaiju, missile, spindle, ronin, rival, skoll at 60 km/h (weaker at speed in higher gears); flick at 120 on missile/spindle. Assist 0.65: no spins.
- Corners (`cornercheck`): within ±5 km/h except skoll on the hairpins (-5 to -10 km/h, wheelspin out of them) and some fast valley/coast bends (kaiju coast s1234 110 -> 150, missile valley s2862 160 -> 125).
- Drift bot, all maps: beginner / decent / naive finish 128 / 104 / 130 -> 128 / 113 / 130 of 130, scores +40-70%, spins 488 / 1019 / 15 -> 397 / 894 / 11; the expert bot (tuned to drive with the wheelspin cap) finishes 85 -> 70 and spins more (1658 -> 2347), mostly rival, missile, skoll.
- Braking 100-0 unchanged (21.8-27.0 m).

### Glacier Pass to the user's description (91 %, "MEDIUM LEFT") [atmo]
- The permanent squall is gone: late afternoon after the snow, sun at az 48 / 37 deg (behind-right of the run's last straight; checked against the baked heights so the road at 91 % is in sun, a lower or more side-on sun puts the whole road in the hill's shadow), warm key 7.2 over a cool sky fill (~5:1), long hard tree shadows dappling the road, sunlit snow warm, shade cool blue, the massif ahead crisp (fog 0.0003 -> 0.00011, uniform veil 0.00034 -> 0.000025), low cloud only in the valley bottoms (mist base 70 m under the lowest road), drifting fog banks and shafts kept light.
- Snowfall 'flurry' (snowfall.js): a few big flakes in a breeze, less forward glow; the 'blizzard' kind stays available. Road: dark tarmac with sheen (roadTone 0.7, roadGloss 0.5), slush banks at the edges, little dusting.
- Snow on the pines (scatter.js fx.snow): clumped on the up-facing tops of the boughs (15 cm clump pattern on the world normal), the needles between deep green-black, instead of a uniform white wash.
- `dev/shots/heights_match.jpg` (before | after at 91 %), `atmo_heights.jpg`. No target image was saved to disk; matched to the written description. Not done: no sky shows above the ridge at that spot from the chase camera (the massif fills the frame); impostor (far) trees keep the old snow wash.

### Sturm turn-in, skoll power, and off-road banks [hs4]

**Sturm** ("not turning sometimes, the fronts aren't getting grip"): with the rear-engine split and its track rears (muR 1.55, x1.04 x1.12) the car was front-limited with the rear tires only half used (rear slip 2.4 deg at the limit). Front grip muF 1.2 -> 1.35: lateral g at 0.3 s of turn-in at 70/100/140 km/h 1.29/1.48/1.75 -> 1.47/1.68/1.97 g, steady 1.98/1.94/2.02 -> 2.23/2.17/2.26 g, radius at 100 km/h 39 -> 35 m; slalom peak rear slip at 120 km/h 2.5 -> 3.2 deg; corners (`cornercheck`) +5-15 km/h everywhere. (`dev/turnin.mjs`: lateral g at 0.3 / 0.6 s / steady and front slip vs peak for every car, keys or analog, any assist; the other cars turn in the same way and were not changed. The steering limit holds the fronts at 1.1x peak at all speeds.)
**Skoll** (1600 hp, spun under power up to 100 km/h with no TC): road-car per-gear torque limit (gearGrip 1.12 -> 0.8) and a limited-slip diff (torque bias 2.5; also on veloce and tempesta; `diffTBR`, none = locked as before). Floored through a corner: 84 deg spins at 40-100 km/h -> 3 deg; plain power-on at 60 km/h no longer spins; hairpins +5-10 km/h. The drift bot drifts it less (score down).
**"Over-spinning"**: in held corners, lifts, braking and slaloms the rears stay at 3-5 deg on every car. What remains is catching a big slide with the gas held flat on the keys (`driftrig recover`): without traction control the rears spin up as the car comes back and it swings the other way (assist 0: mean swing-back 47 deg vs 6 with the old TC; assist 0.65: 11 vs 5). Lifting while catching it, or the MEDIUM steering assist, handles it; tire changes alone (fall-off, slide grip, gear torque limits) did not move it.
**Off-road banks** (`game.js`): ground steeper than 38 deg within the car's footprint, or ground rising through the body's underside at the corners, bumpers, sides or wheels, is now a wall: the car is pushed back out downhill with little bounce and barrier-like scrub. Sakura's open-edge cut slopes, driven into at 40/70/100 km/h at 15-60 deg (in-browser, the game's own simulate): climb up the slope 9-54 m -> 0 (one 0.7 m), body corners inside the bank 4-13 m -> ≤ 0.28 m, height above the ground 0.6-4.4 m -> ≤ 0.15 m. Glacier Pass, Red Rock and Volcano Island: barriers on both sides (or no bank steeper than 24 deg) keep the car off their slopes, unchanged.

### Sakura Pass fixes: horizon seam, car reflections, cherry trees [atmo]
- Horizon: the far fog now takes the sky photo's own horizon colour in each direction (`atmos.js` tAtSky / uAtSky, `env.fogFromSky`, sampled at 1.7 deg above the photo's horizon with the photo's rotation, lift and gain; level.update keeps it in step, off until the photo has loaded). The pale lavender band where the plain and the sea met the saturated sunset is gone; the land and sea fade into the sky's colours. On Sakura (0.85, fogMax 0.82) and Coastal Cliffs (0.7, the sea horizon).
- Car reflections: the sky seen in the car probe is graded toward neutral (`env.probeSat`, default 0.7 on every map, Sakura 0.4 with probeGain 0.8; reflect.js sets the sky's grade while the probe faces render). Paint keeps its colour instead of turning purple / orange.
- Cherry trees: they kept their real mesh only to ~46 m (heavy 9-19k-tri scans) and showed flat impostors from ~30 m: Sakura now treats them as normal trees with a larger triangle budget (`heavyAt`, `treeBudget` 900k): real meshes out to ~80 m (3.5 M tris in view at high, ~4 ms GPU in this session). Crown shading for tree leaves in scatter.js: normals bent toward a spherized crown (a lit and a shaded side), darker inside and under the crown, clusters varying from white to deeper pink, blossom warmed from lavender to pale pink; impostors of blossom trees get the same warmth, cluster variation and a darker crown bottom. `dev/shots/sakura_fix.jpg` (over the edge / car paint / cherries, before | after).
- Not done: the flat green card in the pines the user saw was not found at the checked spots; the impostor crowns beyond ~80 m are still brighter and flatter than the meshes.

### Sakura Pass: far cherries lit like the near ones, pale pink blossom, the green card [atmo]
- Impostors (`dress_util.bakeImpostors`, every nature map): the bake now renders two atlases from the same front view: colour, with the crown's ambient occlusion and the blossom grade of the real leaf shader (shared `CROWN_GLSL` in scatter.js, so near and far use one formula; the trunk inside the crown takes the occlusion too), and the crown normals in card space. The impostor shader (`fx.nmap`, replaces the old `fx.round` camera-facing normal) turns them into world normals through the card's own axis (new `natU` attribute from `quadCards`) and lights them per pixel with the scene's sun, sky and env like the mesh; leaves on the side away from the sun lose direct and through-light (the crown's own shadow on the mesh); a card turning edge-on fades out (it was a bright sliver of the whole tree, the "trunk line"). The brightness fudge (x1.25, pines x1.44) is gone; cherries x0.9 to match their open crowns. Snow in the bake uses the mesh's clump formula. The existing dithered hand-over between mesh and impostor is unchanged.
- 3D crowns: the crown-normal bend now happens per pixel after the double-sided flip (half the leaf cards had their crown normal pointing inward and shaded dark), and the blossom grade / AO actually runs: since 6cd99ef it sat on the first `alphatest_fragment`, inside the unused alpha-to-coverage branch, so the meshes showed the raw texture (the "dusky mauve"). Blossom: per cluster near white, pale pink, deeper pink, keeping the texture's light and dark; light inside the crown is tinted by the petals (sky fill reads cool pink instead of lavender, the low sun a touch less orange).
- The flat green card among the pines: the oak_big impostors of the mixed stand (bright, flat lit, or seen edge-on as a sliver). Now shaded and darker, slivers fade out.
- Sakura at 22/24 %, high: draw calls 389 -> 389, triangles 3.65 M -> 3.65 M (GPU ms too noisy in this session to compare: 7-12.5 ms either way). All four tiers compile, no console errors. `dev/shots/cherry_far.jpg` (before | after: hillside 40-150 m, cherries in front of pines, close mesh, pines 100-250 m).
- Not done: single front view (no octahedral/multi-angle frames); impostors on the sunlit side still read slightly paler than the meshes at 100 m+.

## Volcano Island: an Extreme lap, the Fumarole Climb and the jetty [isl2]

User: the island drove like a medium map; wanted an inlet that goes up the volcano, runs along the edge and comes back down, and a bridge/dock turn out over the water with no guardrail.

**Layout** (`maps.js` MAPS.island, closed lap, clockwise, 4.65 km, 21 corners, 4 hairpins; was 3.91 km / 14). Grid and start line unchanged (harbor straight, 63 m in).
- 1-2 Windward: fast R170 right that closes into an R36 right (fast into slow). 3-5 Lava Field: fast left kink, R36 right, short chute, R40 left flick.
- 6-8 **The Jetty**: left off the coast road onto a pier, 100 m out over the sea, a 180-degree R36 right on the deck (Pier Head), 100 m back, left onto the coast. The road dips to 4.3 m (3.4 m above the sea) for it. No rails either side (`railMode` 'open', track tag `bridge`), no kerbs (`road.kerbSkip`), deep water under and round it (`gap: 1`, `dropL/dropR: 12`).
- 9 Black Sand, the beach, 10 Reef.
- 11-14 **The Fumarole Climb** round a new sea inlet: two R34 rights up the flank at 8-10 %, the R25 Fumarole hairpin on the cinder, a long climb, then the cliff top (track tag `rim`, ~200 m at 49.8 m, the highest point of the lap): nothing on the inlet side but a 50 m drop to the sea (left rail 'open'); the volcano wall on the right. 14 Crater Drop: an off-camber (bank +0.035) descending left over the inlet, 140 m at -10 %, 15 Lava Foot R40 right at the bottom.
- 16 Leeward (fast right closing to R48), 17-18 **Banyan Hairpins** (R26 right then R26 left, linked by a 60 m chute), two flat-out kinks on the lee shore, 19-21 Mangrove (tighter: R48/R36/R48, linked), Home Bay R38 onto the straight.
- Respawn: `respawnOff` (off the cliff top: fade, back on the road where you went over). `waterFall: { below: 3.2, where }` (new optional `where(s, track)` in game.js `watchOffTrack`, one line): the splash / sink / respawn only over the jetty, so a fall from the cliff top is a fall, not a splash on rock.

**Terrain** (`terrain.js`, island only, `biome.volcano.smoothRoad` -> `TG_VOLC_E`)
- `_roadSurface`: a smooth surface through the road heights (IDW ~1/d^4 over stations every 6 m, 8 m grid). Beyond 12 m from the road the ground follows it instead of the nearest station's height, so legs at different heights (the climb's switchbacks) have a slope between them instead of a step on the halfway line. Sea cliffs still drop from the road's own height (`fRoad`). Volcano centre moved 115 m north (`shift`) so the cone is not squashed against the climb.
- Smoothing pass keeps the high sea-cliff faces (`uKeepCliff`, drops over 18-36 m).
- Ground: dark cinder / basalt round the climb above coast height (`uGG`: climb centre, radius, height band; computed from the lap stations more than 7 m above the mean).
- Planting: `NATURE.island.avoid = islandAvoid` (dress.js, one line): no trees / bushes / grass on the climb's cinder behind the road edge, nothing on or round the jetty, no marker posts on the open cliff edge. No hibiscus there either; basalt blocks (900-tri scans) on the cinder; three steaming vents beside the Fumarole hairpin (the crater plume as before).

**The jetty** (`dress_island.js` buildJetty, built from the track): cast concrete deck over the road (`pier_conc` = Poly Haven brushed_concrete, CC0, from the library) with steel finger joints every 18 m, curb step, 2 m timber walkways (`pier_plank` = Poly Haven weathered_planks) with a bolted timber wheel guard at the edge, fascia and soffit, bents every 9 m (pile cap, three girder lines, four round concrete piles to the sea bed), steel ladders to the water, mooring bollards (`st_dockbollard`), concrete abutments with basalt armour rock. Piles and caps share a wet-concrete shader by world height: weed and slime below the tide line, a barnacle band, damp spray zone, salt run-off streaks. Foam rings work round every pile (instanced, animated). 152 piles, 1 draw call each for piles / foam / caps / steel.

**Checked**
- `trackcheck`: all maps pass (island: join 1.06 m, min leg separation 55 m, throat margin 15.6 m; warns: the Crater Drop's off-camber, the crest at the top of the climb goes light at 174 km/h).
- `cornercheck` island (8 tightest, 5 cars, keys, no brakes): Fumarole R25 70-75 km/h, Banyan R26 75-95, Pier Head R36 90-100, Jetty/Quay R36-40 95-135, Ascent R35 95-125. All makeable.
- `td_drive` island (kaiju, missile, sturm): two laps each, 0 wall hits, 0 resets, join continuous. WALLS reports 50 escapes: the open edges by design (first at the jetty).
- In-game centre-line bot: a full lap, 0 respawns, 0 splashes. Falls: off the pier straight, the Pier Head outside and the inside -> splash, sinks ~2 s, back on the deck at the same metre; off the cliff top -> falls ~7 m, fades, back on the rim; no splash. Coast road and the rim's volcano side still hold (rails).
- Targets: `driftrig.mjs targets` (run on HEAD physics in a worktree: the working tree's in-progress handling makes every rig bot spin out, on heights too): new lap 14/20 rig runs finish (18/20 before), suggestion 2000/3000/6000 vs 1500/2500/4500 before; targets set to the old ones x1.3 = 5000 / 10500 / 22000.
- No console errors on load (only the existing PCFSoftShadowMap warnings); `vite build` to a scratch dir passes.
- Perf (high tier, car at road 300 / 760 / 1900 / 2100 / 3500 m; draw calls / triangles incl. shadow passes): before (HEAD served from a worktree) 447/6.23M, 412/4.99M, 467/7.56M, 502/6.86M, 437/6.61M; after 503/6.96M, 430/5.05M, 558/7.93M, 536/7.35M, 507/11.53M. GPU ms were not comparable (other agents loading the GPU; 5.9-8.8 ms before vs 5.9-8.6 ms in the first after-run). At 3500 m (west side, looking across the island) the lava-rock scan (6k tris per block, shore and lava-field boulders, pre-existing) is ~3.4M and the trees ~4.5M of the total; shore blocks per station cut 3 -> 2 for the longer cliff coast.
- Shots: `dev/shots/island_route_top.jpg` (overview), `_climb.jpg`, `_rim.jpg`, `_rim_chase.jpg`, `_pier.jpg`, `_pier_piles.jpg`, `_pier_deck.jpg`, `_fall_pier_a/b.jpg`, `_fall_rim.jpg`, plan `td_plan_island.png`. Helper: `dev/island_route.js` (look / chase / fall / perf from the page).

**Not done / issues**
- The volcano flank beside the cliff-top run is a smooth, plain slope up close (the DEM is 90 m; no rock shaping on this map).
- The jetty deck reads brownish against the low sun; no lamps on the pier; bollards are not solid (they stand on the walkway, past the drivable edge).
- Patches of far land at the corners of the overview (beyond the bake) were not investigated.
- The rig's drift bots get stuck for a while at Windward II (fast into slow) on the new lap; humans and the keyboard corner bot get through.

## Glacier Pass polish: snow on every bough, real mountain faces, clear billboards, wind-blown powder [gp]

User feedback on the winter map (four points), fixed in that order.

**1. Snow on the pines only at the top.** Cause: the pine boughs are near-vertical alpha cards (their normals point sideways), and the snow mask (scatter.js `fx.snow`, 8d9d80c) read the normal *after* the crown bend (normal mixed 62 % toward a sphere round the crown). Only the top of that sphere faces up, so only the top of each tree got snow; the impostor bake did the same and came out almost all white, so near and far trees did not match.
- New shared `SNOW_GLSL` (scatter.js, used by the leaf shader and by `dress_util.bakeImpostors`): `natSnowCap` carries world-up into the card's uv space with screen derivatives and samples the card's own alpha 4.5 / 11 / 24 cm straight above each texel. Open sky above = the top edge of a bough, so every bough carries a cap of snow all the way down the tree and the undersides stay green. `natSnowEx`: exposure in a cone-shaped crown (outer branch tips and the top more, near the trunk and the lower crown less). `natSnowMask`: caps + truly horizontal faces (per-card normal before the crown bend), 35 cm and 14 cm clumps (value noise), a little dusting on the exposed tips. `natSnowCol`: sunlit white outside, a cooler darker blue-white in the lower and inner crown (with the crown AO). Snowy texels bend the normal toward the sky so they light like snow.
- The impostor bake runs the same functions (object space), so the far forest now matches the meshes (was a white wash).

**2. Flat, repetitive mountain faces.** The worst were the 50-100 m walls 90-250 m from the road (s 1200, 1440, 1880, 1960, 0): smooth planar faces with one dark rock photo and a level brow.
- Geometry (`terrain.js` shape pass, compiled in only with `TG_RIBS`, `GROUND.heights.shape.ribs [5, 46, 9, 1.6]`): buttresses and couloirs from domain-warped ridged noise ~46 m apart with ~5 m of horizontal relief, crags (9 m, 1.6 m), offsets scaled by the grade so a 70 deg wall gets as much relief as a 40 deg one; the brows now wander. Calmer beyond ~400 m from the road. A first version that turned the noise frame with the local slope swirled into marbling on the far domes (dev/shots/gp_wall_zoom*.jpg) and was dropped. Flutes 2.2 -> 3 m, gullies 9 -> 11 m, rough 0.45 -> 0.7 m.
- Shading (`TG_KIND == 1` only): rock hue and tone drift at two big scales (warm gneiss / cool limestone, bleached / lichen-dark), dipping beds of darker and paler rock (up close only), dark seep lines below the brows, rock tint 0.62 -> 0.74, more run-off streak (0.35 -> 0.55) and normal detail (1.05 -> 1.25).
- Snow on the faces: on every ledge and crack where the rock's own relief faces up, and in broken lines along the beds near the camera; none on the sheerest walls. Far off, the snow edge on stepped ground is softened into patches (no contour rings).
- Air: Glacier Pass fog 0.00011 -> 0.00014, uniform veil 0.000025 -> 0.00007 (looks.js PHOTO.heights): far faces now sit back in a little haze.

**3. Billboards blocked by trees.** The three boards (dress.js, valley / redrock / heights) were placed after all the planting with no keep-out. Now: each board faces the road point 60 m before its apex (was the road heading plus a fixed toe-in), tries 13 / 17 / 22 m off the rail before giving up, and after planting `Scatter.cull` (new) removes trees, impostors, tall cut-outs, saplings, bushes and logs inside 9 m of the board and in a 7 m corridor along the sight lines from 30-110 m before the apex (plus the flora kit's trees and their tree-grid collisions, and the matching tree solids). A small self-light (emissive 0.16 of the banner) keeps the face readable in shade. Heights removed 62 plants, valley 15, redrock 26. Glacier Pass places 2 boards (the third corner has no level ground within 22 m), Valley 1, Red Rock 3; all clear from the approach.

**4. Ground drift on the road** (road.js snow block): the powder "snakes" were one stretched noise band (a set of straight stripes). Now thin wisps from a domain-warped ridged noise whose width varies along and between ribbons (exponent 3-9), torn apart and feathered, with a faint veil between them, carried downwind with the snowfall's wind, mostly inside passing gusts (a gust field moving with the wind plus a slow global gust level), thicker in the lee of the ploughed banks, faded out by 75 m. Opacity 0.8 -> 0.55, roughness share 0.7 -> 0.45.

**Checked**
- Low / medium / high / ultra compile with no console or GL errors (`cine_shots.tiers`); `vite build` to a scratch dir passes.
- Perf (heights, chase at 18 / 62 / 91 %, 2048x1536, GPU shared with other sessions, so ms are noisy: the calibration pass ran 0.75-2.5 ms before and 2.1-4.2 after): before medium 3.98 ms / 380 calls / 2.05 M tris, high 5.83 / 383 / 2.06 M, ultra 11.41 / 385 / 2.06 M; after medium 2.93 / 378 / 2.01 M, high 4.45 / 381 / 2.02 M, ultra 8.38 / 383 / 2.02 M. Draw calls and triangles unchanged within noise (13 550 -> 12 987 trees: the relief moved some slopes past the tree limits).
- Shots (`dev/shots/`, before | after with the same cameras, helper `dev/heights_polish.js`): `heights_polish_{before,after}_{chase18,chase40,chase62,chase91,treesnear,treesnear2,treesfar,face1880,face1200,face1960,face1440,face0,board0,board1,drift}.jpg`, `heights_polish_other_valley_board0.jpg`, `gp_other_redrock_board2.jpg` (the other two Red Rock frames have the parked car in front of the lens).

**Not done / issues**
- No rock-scan props against the faces (Red Rock style): the relief is in the height field only.
- The wall at s 1880 is still dark: it is back-lit by the late sun, and the haze helps only a little at 150 m.
- Some snow caps on bough cards near the camera have a crisp, cut-out edge (alpha-tested cards); the pine textures have no separate snow layer.
- Valley has a single billboard (its other big corners have no level ground 13-22 m off the rail); not changed.

## December downloads: ships, bollards, saguaros, juniper, sagebrush, Japanese signs [imp]

**Imported (source -> prop; built by `tools/env/scripts/build_import_props.py`, registered by `register_import_props.py` into the `[imp]` block of `assets.js` and `manifest.json`)**
- `cargo-ship-09` (OBJ, 2.9 M tris) -> `ship_container` 60k / `ship_container_lod` 20k: 180 m feeder, beam narrowed to 29 m and hull depth to 22 m (the model is stubby), its modelled deck cargo (12 container materials with stencilled codes) dropped, 33 materials merged to 8, double sided (half the source hull plates face inward). No brands or logos on the remaining textures. Bow +Z, origin at the keel.
- `cargo-ship-v2-pbr` (7.4k tris, 2K PBR; its FBX pointed at missing .psd files, the PNGs are linked by hand) -> `ship_coaster` 95 m rusty general-cargo coaster, 512 px maps.
- `industrial-traffic-barrier-pole-game-ready` -> `bollard_steel` (2.5k tris, 1K PBR). It is a 1.2 m galvanised safety bollard, not a boom-barrier arm, so the boom arms at the gate are drawn boxes.
- `realistic-hd-saguaro-cactus-{530,2030,2930,1930,1430,2730,730}` -> `sag_a`..`sag_g`: the LOD2 meshes (0.4-3.6k tris; LOD0/1 are 0.1-1.6 M), real heights 2.4-8 m, flowers dropped, bark colour + normal 1K.
- `cactus` (30k) -> `cactus_young` 2.6k, 2.6 m two-armed young saguaro. `realistic-saguaro-cactus-1-3d-model-free` (Meshy AI, 22k) -> `cactus_organ` 2.5k, 2.3 m (root ball sunk in game).
- `juniper` (Tree IT ASCII FBX 6.1, refused by Blender and assimp) -> read by the new `fbx6_to_obj.py` -> `juniper` 2.6k tris, crown widened to a broad 2.3 x 3.8 m Utah-juniper shape, alpha-tested branch cards (`leaves_*` so the leaf shader / impostor crown shading apply).
- `dried-sagebrush` (one 280-tri sprig) -> `rr_sagebrush`: four sprigs leaned and turned into a 1 m clump, 1.1k tris.
- `japanese-road-signs-28-road-signs-and-more` -> `jp_speed40/50/60`, `jp_noentry`, `jp_stop`, `jp_slow` (~1.25-1.5k tris each with the 2.5 m pole, 2 materials; plates planar-dissolved from 7.4k; the plates' second alpha link made the faces punch through and is dropped). Committed in 27f89a7 but **not placed**: Sakura Pass moved to its own agent. The pack has no yellow curve-warning diamonds; its two curve mirrors (`Mirroir_3` / `_6` on `Poteau_superieur`) were not extracted.
- `lighthouse/` skipped (already on Coastal Cliffs).

**Where used**
- Harbor Yard (`dress_harbor.js`): the box-built moored ship is replaced by `ship_container` (THREE.LOD, 20k version past 420 m) along the quay at mid-berth, 10 m draft, its open holds filled with the yard's own container liveries (two tiers in the hold, 0-4 on deck, 40 ft bays, ~560 boxes); mooring lines re-hung to the new rail height; night-only deck floods, mast-head, side lights and lit cabin windows (lamp() no-ops by day, like the rest of the yard). `ship_coaster` rides at anchor ~130 m out in the channel among the buoys (fog swallows it most of the time). Steel bollards round every yard light pole and crane base and along the cafe frontage; the cafe lot entry gets two boom barriers (yellow housing, red-and-white 4.2 m arm, fork rest). The old procedural ship remains as the fallback.
- Red Rock (`dress.js` NATURE.redrock + the [rr] block): saguaros and junipers planted through the nature tree system (stands: juniper patches where the stand noise is low, mixed saguaros elsewhere; `minNy 0.9 / steepNy 0.88` keeps them on the floor and lower slopes, never on the risers; meshes to 170 m, baked lit impostors beyond; 1,160 trees). Sagebrush clumps replace most of the tinted `bush_dry` (silver-green tint; the dead-brush kind uses the clump as it comes), visible to 150 m; a share stays the cheap card bush to the old 250 m. A few young cacti (`cactus_young`, `cactus_organ`) a step back from the barrier. Pinyons (pine_c) thinned from 0.3 to 0.12 per 9 m. The 793df57 note said saguaros are Sonoran, not sandstone country; the user asked for cacti in the desert, so they are back, sparse and on the flats.
- Airfield and Lone Star: no cacti (dry grassland / Texas hill country, they do not read as cactus desert). Night City road closures unchanged (the bollard is not a closure barrier).

**Measured** (dev server, high, chase points; other agents' perf work landed in the same tree during the session, so draw calls moved for reasons outside this change)
- Red Rock at 8/30/53/75/90 %: before 446/368/377/363/369 calls, 1.54/1.73/1.80/1.86/1.77 M tris; after 340/262/273/257/265 calls, 1.50/1.93/2.18/1.92/1.84 M tris. A first version with 6-sprig sagebrush to 250 m added ~1 M tris; clumps cut to 4 sprigs and 150 m.
- Harbor at 15/40/60/85 %: before 348/343/375/316 calls, 1.88/1.78/1.96/1.27 M; after 203/200/238/167 calls, 1.85/1.79/1.98/1.08 M (the ship model in view replaces ~2,000 deck boxes of the old ship).
- No console errors on redrock or harbor; `vite build` to a scratch dir passes.

**Shots** (`dev/shots/`): `imp_before_{harbor,redrock,sakura}_*.jpg`, `new_redrock_{8,30,53,75,90}.jpg`, `new_redrock_look30/look53/close42/air75.jpg`, `new_harbor_{15,40,60,85}.jpg`, `new_harbor_ship_deck/ship_water/ship_quay/ship_bow/coaster_near/gate/quaychase.jpg`.

**Not done / issues**: the saguaros read darker green than real ones in the low Red Rock sun (bark material, no per-species tint in the stands system); the juniper is a stretched columnar tree, not a gnarled multi-trunk Utah juniper; the container ship's textures are low-res photo crops (fine at quay distance, soft from the deck); the ship has no collision (it is in the water beyond the quay); the boom barriers are boxes; Japanese signs are built but placement is left to the Sakura agent.

### Front grip, less back-heavy, softer brakes, drift assist, off-road traps [hs5]

**Physics** (`0942b0e`, vehicle.js / cars.js):
- Fronts x1.07 grip on every car (rears x1.04 to keep the balance; missile's rears more). Held key, radius at 100 km/h 38-45 -> 31-39 m; repeatability over 10 entries with small differences (a key tap first, leftover yaw, throttle ±10%; `dev/repeat.mjs`): spread ≤ 0.38 m -> ≤ 0.26 m sd at 40/70/100 km/h. At the limit the fronts sit at their peak (1.1x by the steering limit) with the rears at 55-62% of their peak slip angle (~85% of their force).
- In the browser (Skyreach Valley straight, real key events through DriveInput, every car, 30/60/100 km/h): yaw rate 22-36 deg/s 0.1 s after the key and 37-60 at 0.2 s, rising without a dip to steady state (radius 4-6 / 11-20 / 31-39 m).
- Less back-heavy: sliding rears keep 78% of peak (was 72%). Drift-holding bot (`driftrig hold`, decent+expert, assist off): spins 17/80 -> 3/80. Slalom 120 km/h peak rear slip 2.8-7.3 -> 3.2-5.8 deg.
- Brakes ~1 g: 100-0 in 36-42.5 m (was 21.8-27.0), the pedal ramps in over 0.25 s, engine braking (0.06+0.1x -> 0.04+0.06x of torque; sturm 2.4 -> 1.4). Braking mid-corner now turns 41-102 deg in 1.2 s (was 24-79), rear slip ≤ 3.9 deg.
- Steering assist is a drift helper. In grip it steers as before (input relative to the axle's travel). Once sideways (> 15 deg) it holds the angle the car is at (key into the turn a little more, opposite lock less) instead of capping it near 40 deg with a 92% power cut; past ~43 deg (or heading there fast) it countersteers and trims the throttle; a slide carrying the car into the outside edge of the road (`edgeRisk`, game.js and the rig) asks for more angle. Scripted entries (`driftrig init`): angle still held 2.5 s after a handbrake entry ~0 -> 33 deg at MEDIUM, no spins at MEDIUM or HIGH. Drift bot over all maps: at HIGH finishes 129/127/129 -> 129/129/127 of 130, angle 23-25 -> 25-29 deg, spins +10-50%; at MEDIUM the bots (tuned to the old limiter) spin more (beginner 717 -> 1510, decent 1015 -> 1358, expert 683 -> 830) and finish less (120/112/121 -> 94/100/117).

**Off-road** (`3194ea8`, game.js): banks block from 48 deg (38 made ditch sides walls); a step blocks only if taller than ~32 cm on a steep face (kerbs, ledge lips, the road/terrain seam are driven over; a ditch floor under a pitched nose is not a wall); only a face the car moves into stops it (leaving a ledge never snags). Sakura, in-browser, 64 runs each way over ledges, ditches and steps (15/40 km/h, 30/70 deg): stuck going off 12 (no contact at all: 12), stuck before reaching the road coming back 8 (no contact: 4); cut slopes: climb 62.7 m without contact -> 0, worst body overlap 1.88 m (one wheel pair resting on a 68 deg face at walking pace). Stuck off the road ~3 s with the pedal down on any map → short fade and back on the course (R resets any time).

## Performance pass for average laptops [perf]

**Goal**: a steady 60 FPS on an integrated laptop GPU (Iris Xe / Radeon Vega-680M class, ~6-8x slower than the M3 Max this was measured on) at medium or better; no hitches.

**Measured** with `dev/perf_bench.js` (new): car rolling at 22 m/s from 10/30/50/70/90 % of the course, chase camera, 10 stepped frames per point, forced pixel ratio 1 at 1920x1080 (a 1080p laptop), `?dev`. Before = main at 27cc2fc served from a clean worktree, after = this commit, same session, alternating. Calls / triangles: the heaviest frame of the five points, every pass (shadow maps, probe faces, mirror, post). CPU = JS ms of `game.step()` (median), GPU = whole-frame timer query (median). The Mac was shared with other agents (Blender, other tabs): CPU / GPU ms swing +-30 % between runs; draw calls and triangles are exact.

| map | tier | calls before -> after | tris (M) | CPU ms | GPU ms |
|---|---|---|---|---|---|
| lot | medium / high | 1063 -> 757 / 1291 -> 865 | 2.88 -> 2.23 / 3.59 -> 2.87 | 4.5 -> 3.3 / 5.0 -> 4.7 | 3.0 -> 2.3 / 3.6 -> 3.3 |
| airfield | medium / high | 439 -> 352 / 481 -> 405 | 1.33 -> 1.29 / 1.82 -> 1.35 | 1.7 -> 1.6 / 2.2 -> 2.0 | 1.2 -> 1.1 / 1.5 -> 1.4 |
| harbor | medium / high | 404 -> 269 / 440 -> 316 | 2.91 -> 2.24 / 3.94 -> 2.95 | 1.6 -> 1.8 / 2.1 -> 1.8 | 1.6 -> 1.8 / 2.1 -> (noisy) |
| valley | medium / high | 557 -> 458 / 683 -> 455 | 4.14 -> 2.70 / 5.64 -> 3.06 | 3.6 -> 2.1 / 4.0 -> 2.7 | 2.3 -> 1.9 / 3.0 -> 2.3 |
| heights | medium / high | 469 -> 357 / 542 -> 383 | 2.98 -> 2.56 / 4.12 -> 2.79 | 1.8 -> 1.7 / 2.0 -> 1.6 | 2.3 -> 1.9 / 2.8 -> 2.3 |
| coast | medium / high | 777 -> 410 / 940 -> 471 | 4.96 -> 2.55 / 6.65 -> 2.81 | 4.4 -> 2.0 / (noisy) -> 3.4 | 2.6 -> 1.8 / (noisy) -> 2.0 |
| redrock | medium / high | 500 -> 350 / 555 -> 459 | 3.08 -> 2.31 / 4.26 -> 2.45 | 1.8 -> 1.5 / 2.2 -> 1.9 | 2.0 -> 1.7 / 2.6 -> 2.0 |
| city | medium / high | 930 -> 566 / 1002 -> 756 | 6.37 -> 4.45 / 9.12 -> 6.73 | 5.0 -> 3.2 / 6.6 -> 5.4 | 3.7 -> 2.8 / 5.1 -> 3.9 |
| sakura | medium / high | 666 -> 393 / 785 -> 499 | 6.47 -> 4.24 / 8.41 -> 4.83 | 3.6 -> 2.0 / 4.0 -> 3.5 | 3.3 -> 2.5 / 4.2 -> 3.0 |
| island | medium / high | 731 -> 488 / 918 -> 500 | 15.36 -> 5.51 / 20.53 -> 6.84 | 4.3 -> 2.0 / 4.8 -> 4.0 | 5.3 -> 2.5 / 7.0 -> 3.1 |
| circuit | medium / high | 604 -> 442 / 660 -> 455 | 1.96 -> 1.51 / 2.66 -> 1.63 | 2.2 -> 2.0 / 2.9 -> 2.0 | 1.6 -> 1.4 / 2.0 -> 1.7 |
| cota | medium / high | 527 -> 520 / 635 -> 527 | 1.55 -> 1.53 / 2.14 -> 1.53 | 2.1 -> 1.8 / 3.1 -> 2.0 | 1.5 -> 1.4 / 2.1 -> 1.6 |
| ring | medium / high | 903 -> 605 / 1058 -> 979 | 2.57 -> 1.70 / 3.22 -> 2.77 | 2.6 -> 2.0 / 3.0 -> 2.3 | 1.9 -> 1.6 / 3.0 -> 2.1 |

Low is unchanged within noise (no probe / mirror / shadows there); ultra falls like high (island 1020 -> 576 calls, 25.8 -> 8.9 M tris; city 1430 -> 929; coast 1153 -> 545). Volcano Island at ~3500 m, high: main view 6.15 -> 2.85 M triangles, shadow maps 5.4 -> 2.2 M, probe 11.6 -> 2.2 M, 445 calls for the whole frame (main 245).

**Changed**
- Reflections (`reflect.js`). Map content is sorted into layers once per level (and again 2 s / 6 s later): alpha-cut foliage cards (grass, flowers, ferns) are left out of the car probe and the wet-road mirror; props under ~4 m are left out of the probe below high (`reflectSmall: false`, medium), the mirror keeps them (the barrier reflections on the wet lot). The lamp halo sprites the reflections use are one instanced billboard instead of a Sprite per lamp (Night City: 128 draw calls per probe frame). Probe faces: high 2 -> 1 per frame (whole cube in 6 frames), ultra 3 -> 2, medium one face every other frame (`probeEvery: 2`); the medium mirror is redrawn every other frame (`planarEvery: 2`, on the frames the probe skips; in between the last image is shown through the projection it was drawn with).
- Car shadows: one merged depth-only copy per rigid part (body, each wheel, knuckle, hub), on a layer only the shadow maps see. Was ~50 meshes in every shadow map (sun, far sun, floodlight) every frame: lot shadow passes 267 -> 171 calls.
- `instProp` (`dress_kit.js`, used by the island, city, coast, sakura sets): chunked props are re-sorted around the camera every 0.25 s / 6 m into a near and a far instanced mesh per part (was: whole 300 m chunks, every rock of a chunk near the car at full detail, a draw call per chunk). Props over ~800 triangles without their own `lod` get a clustered far copy at ~12 % (`src/core/lod.js clusterLod`, vertex clustering) beyond 130 m, which still casts. The probe sees the near ones through the far copy too.
- `Scatter` (`scatter.js`): heavy single-LOD pieces (the roadside lava-rock scans, 6k tris) get the same clustered far copy beyond 150 m ahead / 60 m behind; distance-picked keys (nature trees, bushes, impostors) only take instances within 45 m of the camera, inside +-75 deg of the view, or whose shadow (70 m away from the sun) reaches into it (re-picked after 20 deg of camera turn). Trees behind the camera were drawn in every pass.
- Tier selection (`Renderer.benchmarkTier`): times the frame with the reflection passes from a chase view behind the grid (`reflect.benchView`; at boot the camera was wherever it was left and the probe / mirror were not counted); without timer queries (Safari, Firefox) it times frames by the wall clock up to a 1-pixel read-back instead of returning null (which kept those browsers on high); medium is accepted when it fits at the 0.8 render scale dynamic resolution may use before a tier drop. Checked with `pick()` on the lot at devicePixelRatio 2 (high = 2880x1620): x1 (M3 Max, shared) picks medium, x4 and slower low. On a 1080p Iris Xe (~7x) the lot at high would read ~35-40 ms: medium projects to ~18 ms at 0.8 scale, so it still lands on low with dynamic resolution; medium needs about a third less GPU than it has now for that class.
- A tier change held over from a run (dynamic resolution asked for one mid-race) is still applied only at the loading card / menus; on RETRY it now also compiles the new shader variants behind the loading card (`game.restart`), as `start()` did.
- Per-frame allocations: the shadow camera follow (`level.updateShadowCamera`: 2 matrices, 4 vectors per frame), `sunScreen`, the car lamp glow sprites (a vector per sprite per pass).
- `dev/perf_bench.js`: `run()` (table above), `passes()` / `tally()` (draw calls and triangles per pass with the heaviest objects), `ab()` (cost of each feature at a tier), `pick()` (what `benchmarkTier` chooses at a pretend slower GPU), `start()` / `done()`, `shot()`. Waits on a MessageChannel, so a background tab does not crawl.

**Loading** (decoded bytes of everything but JS, dev server): menu boot 30 MB (the lot behind the menu 25 MB incl. the default car 4.4 MB, menu art ~3 MB); a map 14 (ring) to 49 MB (city, circuit); JS ~2.6 MB built. Only the selected map's props and textures load (checked per map). No texture over 2048 px. GLBs carry no mesh compression: 214 MB of GLB in public/drift, half of it uncompressed float geometry (cars 4-15 MB each). Duplicate requests: the menu art (btn.png, banner_1..6.jpg) is fetched twice (CSS and an Image).

**Not done**
- Mesh compression (meshopt / quantization) of the GLBs: needs gltfpack, which is not installed (and code that reads `.array` of positions must be checked for normalized int attributes). Would cut ~100 MB of the dist and 30-60 % of a map's first load.
- Night City buildings are still a draw call per material (bld_b23 ~20, sf1 ~12, sf6 ~11) in the main view and the probe: needs texture atlases.
- GPU ms per pass from `pipe.profile()` are unreliable on Apple GPUs (a timer per render pass includes resolves); costs were taken by switching features off (`ab()`).
- Not measured on a real Iris Xe; the tier choice there is reasoned from the ~6-8x scale.

### Showroom garage: the cars are shown in a real garage, not on the last map [garage]

User: "Rather than having the cars sit on the last map, have them in an actual super-realistic garage. Design and model it, and use some models too."

**What it is** (`src/drift/garage.js`, new): a 24 x 20 x 5.6 m premium tuner / detailing garage in its own `THREE.Scene`, swapped into the renderer while the garage page is open (`game.syncGarage`; `showroom(on)` drives it). The map stays loaded underneath, so DRIVE goes straight back to it as before (no reload); leaving restores the map's look, bloom, grade, vignette, lamps, effects stage, ATMOS fog / mist / shadow uniforms and the reflection probe's level. It loads in the background ~0.4 s after boot (props, textures, room environment map, shaders compiled with `compileAsync` for the shown car); until it is ready the garage page shows the old map showroom. Neighbouring cars are warmed against the garage's lights (`warmCtx` scene).
- Room: sealed, polished concrete floor (the `concrete` set darkened, roughness 0.07-0.26, a world-space wear map: tire marks from the roller doors, oil stains under the lifts, drips, dust at the skirting) with a planar mirror of the room and the car (high / ultra; low / medium use the room's environment map), board-formed charcoal walls with a diamond-plate wainscot (dirtier toward the floor), black roof deck with steel portal frames and purlins, two roller doors with vision panels and push-button boxes, air line and conduit with drops / outlet boxes, breaker panel, three extinguishers, an air-hose reel, yellow safety lines around both lift bays. No signage.
- Display: a satin-black turntable with a brushed rim and a faint light ring; slow orbit camera (`garage.orbit`, r 5.9-6.7 m, crouching height, lens widens to keep the car).
- Light: one 7.6 x 5.6 m RectAreaLight over the turntable (key + soft top light on the paint), a hexagon LED grid above it (one emissive mesh: its reflections are the stripes in the paint and the floor), the user's fluorescent fixtures elsewhere (one instanced draw, emission map), one shadow spot for the car (drawn once: the scene is static; redrawn when the car changes), three point fills, and an environment map rendered from the room itself (PMREM, 256) for ambient and fallback reflections. The car's live probe reflects the garage, not a map sky.
- Models: from the user's new downloads (`source-models/incoming`, converted by `tools/env/scripts/garage_props.py` through `conv.py`, <= 1-2K textures): two-post lift (carLift, x2: one in the lift bay, a free one in the back bay), red roll cab + open top chest (tool-chest, metal-tool-chest), rusty tire rack with tires, worn tire pile (x2), fluorescent fixtures, the cloth-covered sedan scan (its outdoor ground / plants painted out of the texture, bottom clipped). From the Southline library: Poly Haven covered car (second covered car), Industrial Props Pack shelving (x3, stocked with procedural cardboard boxes and jugs), workbench, lockers, hand truck, gas bottle, compressor, drums, wall vents; Interior 4 tire (racks, shelf), jack stands, trash cans; gas can, step ladder. Procedural: black + red roll cabinets with drawers and pulls, pegboard with wrenches / screwdrivers / pliers / hammer, tire rack frame, lines, pipes, extinguishers, hose reel. `public/drift/garage/` 11 MB (22 GLBs + emission map + manifest with credits).
- Costs (this Mac, garage page full-res 2048 x 1536, Tempesta shown, GPU timer median): low 1.9-2.5 ms / ~117 draws, medium 3.0 ms / ~130, high 4.0-5.1 ms / ~228 (mirror pass doubles the draws), ultra 3.3-4.7 ms. Small props are on their own layer (main view only, not in the mirror). Room alone ~70 draws.
- All four tiers compile and draw with no GL / console errors, also switching tiers inside the garage (fixed: level.setupShadows sets PCFSoftShadowMap, which three only swaps to PCF inside its shadow pass, so the probe / mirror compiled the other shadow sampler variant first: one INVALID_OPERATION per change; garage.update settles the type up front). Garage -> drive (lot) -> menu -> garage checked: car back in the right scene, ATMOS fog restored, no GL errors.
- Shots: `dev/shots/garage_kaiju.jpg`, `garage_ronin.jpg`, `garage_veloce.jpg`, `garage_tempesta.jpg`, `garage_room.jpg`, `garage_sheet.jpg`, tiers `garage_tier_<tier>.jpg`. Helpers: `dev/garage_shots.js` (open / at / cars / perf / tiers).

**Car trim** (`carmodel.js` `split`, per car in `tools/cars/cfg/extra.json` -> manifest; `mkmanifest.py` copies `split`): faces of a source material inside a box (car metres) move to a renamed clone, so its role prefix picks the runtime material. Kaiju: the front lip / lower splitter and side skirts (part of `plastic:plastic`, below 0.33 m) are now `paint:` (follow the chosen paint); the rest of that trim (window surrounds, wipers) satin black instead of white. Missile: the vented hood (`misc:h`, light grey whatever the paint) follows the paint; the pale carbon aero (lip, canards, mirrors) is dark carbon. The other eight cars checked in a dark blue paint from front and rear: no other odd white trim.

**Not done / notes**: the garage downloads `hydraulic-car-lift` (scissor lift, textures not mapped to its materials), `two--pole--lift` (1.3 M tris, untextured), `ceiling-light` (28k-tri fixture), `tire.blend` and the Yokohama drift tire (brand on the sidewall) are not used. No baked lightmaps (AO comes from the SSAO pass on medium+, ambient from the room's environment map). The garage page has no loading hint during the first ~2 s after boot (falls back to the map showroom). I reloaded another agent's tab (harbor) by mistake once while the browser pane switched tabs.
- Library check: `GTA 6/Southline/Models` was the main source (above); `Southline/public/assets` and `pages-gta6/assets` only have exterior garage rows, street / utility cabinets and a metal shelf, nothing better for the interior. Tests ran under `?dev` (muted from boot).

### Sakura Pass polish: horizon everywhere, tunnels rebuilt, rail ends, Japanese mirrors and signs [sak]

**Sky / horizon (user: "you didn't fix the sky issue")**: from 40 m up in 8 directions at 14 / 47 / 82 % and from the road over both edges, the land and sea below the horizon were a flat salmon wall with vertical streaks and a hard line under the photo. Cause: the far fog took the photo's colour from one texel row 1.7 deg above its horizon (the photo has no mipmaps), so every cloud edge at that row became a vertical streak, the fog never reached full (fogMax 0.82) while the sea sheet and the far plane stop at 9 km, and the photo kept its own hot horizon band. Now (`fogStrip`, sakura only): `atmos.js horizonStrip` bakes a 512 x 1 strip of the photo's horizon (mean of 0.3-3.5 deg, blurred ~4 deg round the circle, the sun's own columns clamped, the photo's saturation grade baked in); the far fog uses it (`fogFromSky` 1.0) and thickens to opaque between 4.2 and 8.6 km (`fogSkyFar`, new uniform `uAtSkyFar`), and the sky dome dissolves its photo into the same strip over the last 2.4 deg above the horizon and below it (`sky.js tHz / uHz`, `skyHazeBand`). The sea gets the swell and broad sun path (`glitter`) instead of the mirror "pillar" under the sun. `dev/shots/sakura_polish_sky_1.jpg`, `_2.jpg` (before | after, 16 views).

**Tunnels (user: "terrible, redo it")**, `dress_sakura.js buildTunnels` rewritten: NATM lining profile (battered lower walls, 3-centre arch to 7 m) in a new `tunnel_lining` scan set (Southline `Concrete 2` gallery concrete, its scanned normal, 3 m tile, 2048 px; `build_sakura_tunnel_tex.py`); in the shader, following the real geometry: ring joints every 10.5 m, form seams, soot over the lanes, leak stains and white efflorescence down from some joints, a painted lower band with tyre-spray grime. Fittings: the user's caged fluorescent light (`Ceiling Lamp 1 - Caged Fluorescent`, its own PBR set wired into a material, tube emissive: `sak_cagelamp`, 2k tris) on both shoulders at 5.2 m, every 3 m in the first / last 20 m, staggered 8 m inside (129 in all, one instanced set per tunnel). Their light is baked per vertex into the lining, walkways, drains and conduit, laid on the road as pools (additive strip) with the sky light fading out over the first ~10 m (multiply strip; sky / sun scaled per vertex in the materials); 4 real point lights follow the car; inside, the hemisphere / environment fill and the look's blue shadow tint fade with the depth (the car darkens on entry, the exit reads bright). Side drains with steel grates, 25 cm kerb and inspection walkways, cable tray with brackets and cables, conduit, yellow no-overtaking centre lines from 40 m before each portal, emergency phones (非常電話) every 100 m, extinguisher / hydrant cabinets with push buttons (消火器 / 消火栓 / 非常用押ボタン) every 50 m, the blue トンネル内 追越し禁止 ライト点灯 board before each entrance (decal atlas `sak_tunnel_col.jpg`, `sakura_tunnel_atlas.py`, Hiragino; no brands). Portals: headwall of the rain-streaked concrete scan whose top follows the hillside, projecting arch ring, coping, carved granite name plate (桜峠トンネル / 夕陽トンネル); the trench cap is now a hillside mound (grass with snow lying in patches) carrying pines, a few cherries and shrubs. Jet fans, the cornice box and the wing-wall boxes (the "generic beams") are gone. `dev/shots/sakura_polish_tunnel.jpg` (before | after), `sakura_polish_mirrors_signs.jpg` (cabinet, name plate).

**Cut-off rail**: the rail / open decision is per 2 m sample, so where the drop hovers at the 2.2 m threshold the road drew 2-18 m stubs ending in mid-air (L 1003, 1445, 3061; R 1501, 1701; both sides 2 m stubs after the bridge at 3953). New `road.railTidy` (sakura: minRun 32, fillGap 26, end 6): open gaps under 26 m between rails or a rail and a tunnel / bridge are closed, runs under 32 m are lengthened, and every free end flares 0.7 m away from the road and turns down into the ground over its last 6 m; `railOpen` follows, so the collision matches. Runs now: shortest 30 m, all ends terminated or meeting a structure. `dev/shots/sakura_polish_rail.jpg`.

**Curve mirrors and Japanese signs** (user's Japanese Road Signs Pack, `bl_sakura_signs.py`): both curve mirrors extracted (`sak_mirror`, `sak_mirror_b`: orange pole and hood, 注意 plate, real mirror glass; bolts dropped, plates re-tessellated 14k -> 6-8k tris), a pair on every blind hairpin (10), each looking back down one approach. Yellow JIS warning diamonds on the pack's pole and clamps (`sak_warn_r/l/w`: curve right / left, つづら折り winding road ahead of hairpin ladders; faces generated, `sakura_sign_tex.py`), curve arrow boards (矢印板, `sak_arrow_r/l`, 91 along the outside of the bends), and the assets agent's `jp_speed40` (start, after both tunnels), `jp_speed50` (torii straight), `jp_slow` (the three tightest hairpins), `jp_noentry` (the closure past the finish). Signs stand on the left (Japan), the right where the left is a drop. The bridge parapet boxes are now a concrete deck edge with a vermilion handrail (posts every 2 m, two rails) and a deck soffit.

**Perf** (high, chase, same session, headless Metal; baseline = HEAD before this work on a second dev server): GPU ms / calls / M tris at 10, 32 (tunnel 1), 50, 66.5 (tunnel 2), 90 %: before 2.53/316/2.11, 2.47/401/1.95, 3.29/334/2.87, 2.24/379/2.18, 2.36/302/2.27 -> after 2.63/396/2.35, 2.76/466/2.46, 3.40/399/3.06, 2.78/449/2.76, 2.38/320/2.29. (The cap cherries first cost 0.75 M tris inside tunnel 2: now 3.5 % of the cap trees and no shadow.) All four tiers compile, no console errors, `vite build` to a scratch dir passes.

**Not done / notes**: the closure past the finish still uses the library's US Type III ROAD CLOSED barricade and striped Jersey row (now with Japanese no-entry signs beside it); the coastal town is still ~6 procedural boxes (the plain is mostly under the sea haze); no Japanese-style retaining walls (法枠 crib frames) on the cut slopes; mirror reflections are the static probe, not a live view.

### Showroom garage round 2: lighting, hanging fixtures, turntable, new props [garage]

User feedback: lighting must look really good (top lights too bright and not hanging on anything), turntable has no texture, no weird glare, realistic car look; the covered car read like a boulder; bright-blue lift posts.
- **Hanging**: every fluorescent fixture now hangs under a portal beam (x = -10 ... 10, flange 5.1 m) on two thin steel cables with ferrules and a drooping black power cord; tubes at 3.3 m (fixture 1.46 m long, checked against the 3.7 m lifts, 4 m roller doors, 1.05 m roll cab). The hexagon grid is suspended at 3.6 m (was 4.45) on steel drops to the purlins.
- **Light**: fixtures' emission 14 -> 5, hex tubes 11 -> 4.2 (bright diffusers, no clipped blobs), soft key from a 7.6 x 5.6 m area light at the grid (3.4), shadow spot from just above it, fills moved under the fixture rows and lowered (room edges darker than the turntable), hemisphere 0.25 -> 0.12, environment 0.85 -> 0.75, bloom 0.2 -> 0.08 with a higher threshold (no halos), no flare, fixed exposure 0.92 (auto exposure off, so paint shows its true colour).
- **Turntable**: dark anodised fine tread-plate deck (`deck` set at 1.4 m, normal 0.7) with duller tire scuffs where the cars stand and a lighter worn edge, brushed alloy edge band (`metal_rail`), rounded lip, a faint light line at the floor.
- **Covered cars**: the scan is now dark charcoal fabric (MeshPhysical with sheen, the folds catch the light); the Poly Haven black-tarp car was never placed in round 1 (a comment swallowed the call) and is now in.
- **Lift posts**: graphite (texture hue pass in the conversion), arms a muted yellow.
- **New props** (user downloads, `garage_props.py`): turbocharger on the workbench, battery charger by the cabinets (maker label painted out), air compressor (maker name / label painted out; replaces the Industrial Pack generator), parts shelf (1950s rust toned to a worn grey-green enamel) on the left wall, roller shop door on the front wall (shop name, phone numbers and every lettering painted out to plain graphite paint). Library re-check: nothing better in `GTA 6/` for the interior.
- Costs (2048 x 1536, Tempesta): low 2.4 ms / 113 draws, medium 4.4 / 126, high 5.4 / 205, ultra 5.3 / 208. All tiers: no GL or console errors. Tested under `?dev&mute`.
- Shots: `dev/shots/garage2_kaiju.jpg`, `garage2_ronin.jpg`, `garage2_veloce.jpg`, `garage2_tempesta.jpg`, `garage2_missile.jpg`, `garage2_paint.jpg` (paint close-up), `garage2_turntable.jpg`, `garage2_hanging.jpg`, `garage2_sheet.jpg`. `dev/garage_shots.js` has `look(name, pos, target, fov)` for fixed close-ups.

## Newest map models: parked jets on the Airfield apron, sandstone arches at Red Rock, neon and street trees in Night City [new2]

**Imported** (`tools/env/scripts/build_new2_props.py`, marks painted out first by `clean_new2_tex.py`, registered by `register_new2_props.py` into the `[new2]` block of `assets.js` / `manifest.json`; conv.py gained `dropbox` and an emission map in `texmat`)
- `embraer-phenom-300-private-jet-full-interior` (79k) -> `jet_phenom` 32k / `jet_phenom_lod` 8k: cabin dropped (seats, armrests, pillows, galley, cockpit seats, lav, table), real size (15.4 m span x 16.2 m; the source was 1.2x), nose +Z, its plain colours baked to vertex colours (one material). Its wheeled airstair is kept beside the door.
- `eclipse-550-se` (920k) -> `jet_eclipse` 24k / `jet_eclipse_lod` 13k (small parts stop the decimator there): the white carpaint shell is a second skin under the livery shell (whose faces point inward: drawn double sided), so it, the cabin seats and the panel go; the registration (N...AD, both sides) painted out; 14 materials -> 6.
- `plane` (single-engine high-wing, 24k) -> `plane_light` 14k / `plane_light_lod` 3k: textures linked by hand, cabin and seats dropped, opaque tinted glass. No registration on the livery.
- Library (GTA 6 / Southline Models): `Airport Truck 1` catering hi-lift truck -> `gse_catering` 12k (grille badge, refrigeration-unit maker label and body-builder stickers painted out, cab interior dropped); `Baggage Cart 1` -> `gse_bagcart` 2k. The library has no tug, fuel truck or GPU (searched catalog.csv: tug / tow / tanker / refuel / stairs / chock / ground power); the Phenom's own airstair, the existing `cone` and the airfield's fuel tanks cover it.
- `longbow-arch` (180k scan with its slickrock slope, 119 x 79 m, 49 m high) -> `arch_longbow` 45k (2K) / `_lod` 9k. `arsenic-arch` (30k, a one-sided 26 m cliff face with an arch window) -> `arch_arsenic` 24k / `_lod` 6k, double sided.
- `neon-sign` (12k, OPEN on a chili pepper, generic) -> `neon_open` 2.6k, 1.7 m blade sign with its emission map.
- `city-pack-trees-props-and-containers` (672k showcase grid, 3 LODs per item): the four broadleaf street trees at their medium LOD -> `city_lime`, `city_lime_b`, `city_oak`, `city_oak_b` (0.9-1.1k tris, alpha-cut leaf cards). The pack's containers are 300-tri boxes with stencilled labels: Harbor Yard keeps its six liveries. Its props (bus stop, vending machine with a Cyrillic brand, graves, pumpkins) are not used.

**Where**
- Airfield (`dress_airfield.js`, `parkedAircraft`): the Phenom in front of the arched hangar (s 560, nose to the runway) with the catering truck drawn up beside it and a baggage-dolly train behind (s 590-607); the Eclipse in front of the first barrel hangar (s 378); two light planes in front of the hangar at s 700, tied down (rope from each wing ring and the tail to a ground anchor). Chocks fore and aft of every wheel, cones at the jets' wingtips / nose / tail. THREE.LOD near/far at 140 m. Collision: a fuselage box and a wing box per aircraft, a box per vehicle. Clear of the figure-eight markers and the cone layouts.
- Red Rock (`dress.js`, `redrockArches`, after the [rr] spires): a search along the course for the foot of a riser (both sides, every 20 m) that no other leg comes within 60 m of, whose front footprint is level enough, and that the driver sees (terrain under the eye-to-arch line from 90 m before). Longbow at s 2660 right, 215 m off the edge (seen side-on from the road; sides frayed by a dithered edge fade); Arsenic at s 140 left, 92 m off, leaned back along the riser (85 % of its slope), edges frayed on the sides and top, no shadow (it lies flush). Both tinted toward the canyon's red sandstone, sunk into the floor, plants / boulders / impostors in their footprint culled. LOD 240 m / 170 m.
- Night City (`dress_city.js`): the SHOPS runs record their fronts; 14 get a made-up neon name over the door (LUCKY 8 NOODLES, TACO LUNA, VOLT KARAOKE, NEON KOI, CAFE MIRAGE, PAWN & GOLD, OPEN 24 HRS, STARLITE LAUNDRY, BAR TOKYO NIGHTS, ROSA BEAUTY: canvas atlas, glow + hot core + border tube, one additive un-tone-mapped draw at 3.6x so it blooms, dark backing board), 6 the blade sign (one instanced draw, emissive 3.2). One sign buzzes (drops out in bursts every ~6 s). Street trees in tree wells on the non-palm blocks (~27, 15 % of the 14 m sidewalk slots), behind the curb filter like the poles.

**Measured** (dev server, `?mute&dev`, `perf_bench` medium / high, calls / M tris over the whole frame incl. shadow / probe passes, max of 5 chase points; the probe schedule makes calls swing ~±50 between runs)
- Airfield: medium 241 / 1.28 -> 281 / 1.28, high 263 / 1.39 -> 308 / 1.47.
- Red Rock: medium 314 / 2.53 -> 287 / 2.48, high 357 / 2.93 -> 392 / 2.90 (noise); at the arches, my objects on vs off: main view +0-9k tris, all passes +50k / +145k.
- Night City: medium 476 / 4.36 -> 504-536 / 4.59-4.72, high 639 / 6.53 -> 655-657 / 6.55-6.61. Main view with my objects on vs off at the 5 points (high): +26-43k tris (2.86-3.45 M main view), a dozen draws (trees 8, neon 2, blades 1).
- No console errors on airfield, redrock, city; `vite build` to a scratch dir passes.

**Shots** (`dev/shots/`): `new2_airfield_before_apron`, `new2_airfield_{apron,phenom,close,eclipse,lights}`, `new2_redrock_{longbow,arsenic}_{road,tele}`, `new2_redrock_longbow_chase`, `new2_city_neon_{0,5,9,flicker}`, `new2_city_chase_{0,3,7,10}`.

**Not done / issues**: the Phenom is a flat-colour model (its window band and livery are faceted up close); the Eclipse's livery stripes barely show (white on white); its far LOD stays at 13k. No tug / fuel truck / GPU in either library. The Longbow scan's ground is lighter than the canyon floor where they meet; it is seen from one stretch of road (s ~2570-2660). Neon signs throw no light on the sidewalk (no extra lights: the city is already heavy). The city pack's trees are game-style low-poly (fine at night, under the street lights).

## Road signs per country: curve warnings, plaques, chevrons, airfield and circuit boards [sign]

**What**: a new module `src/drift/dress_signs.js` replaces the old generic US diamonds / Sign Set chevrons / SLOW signs on the road maps with sign systems chosen per map and placed by the real rules. Faces are one canvas atlas painted at load (true proportions, light grime, rain streaks and speckle; Red Rock's sheeting sun-bleached) on one instanced alpha-cut quad mesh (aluminium back on the reverse face, a custom depth material so the shadows have the sign's shape, a retro-reflective term toward the camera that is strong only on night maps: `level.signRetro.value`). Posts are one instanced mesh per post type stretched to the ground (galvanized U-channel and perforated square tube with their punched holes, 4x4 timber, 60 mm round tube). 2-3 draw calls and 1-4k triangles per map. Trees, bushes, cacti and boulders on a sign or in the last 45 m of the driver's sight line to it are culled (scatter.cull, as for the billboards). Signs avoid delineators / snow poles, other legs of the course, bridges and tunnels; where the ground drops away they are bolted on the guardrail line. Every sign mesh, post list (`userData.posts`) and solid carries `breakaway: true` for the bendable-post collision work.

**Per map**
- Glacier Pass: US mountain pass (double yellow centre line: North American), MUTCD, 45 mph posted, galvanized U-channel. Winding Road W1-5 + NEXT 2 MILES at the top, Hairpin W1-11 / Turn W1-1 with 15-30 MPH plaques, ~68 chevrons.
- Red Rock: Arizona / Utah, MUTCD, 55 mph, perforated square tube, faded sheeting. ~19 warnings, ~105 chevrons.
- Coastal Cliffs: California, MUTCD + Caltrans 4x4 timber posts. The SLOW sign is gone (not an MUTCD curve sign; Caltrans uses SLOW as a pavement legend, which is road paint, not done here).
- Volcano Island: Hawaii, MUTCD (no separate HDOT curve-sign style found), U-channel; Reverse Turn W1-3 where two opposite bends are under 600 ft apart.
- Skyreach Valley: Austria (white dashed centre line: European), StVO 1960. Triangles 2a/2b (curve) and 2c/2d (double curve) with white field and red border, a Zusatztafel with the length of the bendy stretch where bends are under 240 m apart, red Leitwinkel boards with the white angle on the outside of sharp bends (47 x 70 cm, lower edge 80 cm), round tube posts. No US signs left on it.
- Airfield: FAA taxiway signs in low box housings on frangible legs: red 09-27 runway-holding sign with the A1/A2/A3 location sign outboard at each connector, and a "<- A1 | A" direction / location array on the taxiway before each turn-off.
- Harbor Yard: one R2-1 SPEED LIMIT 15 at the terminal gate; a container yard has no curve warnings. Further along the stacks line the road edge, so no more there.
- Skyreach Circuit / Lone Star: braking boards 300 / 200 / 100 after straights over 420 m (150 / 100 / 50 otherwise), and a TURN n board at each turn-in (numbered from the start line), raised above the barrier blocks. No road signs.
- Sakura and Night City untouched (their own signs).

**Rules used**: advisory speed from the ball-bank criteria (16 deg below 20 mph, 14 deg at 25-30, 12 deg at 35+; V^2 = 15 R (e + f), e = 0.04). Sign choice by Table 2C-5 (5 mph under the limit: sign + plaque; 10: chevrons too; Turn when advisory 30 mph or less, Hairpin from 135 deg, 270-degree Loop from about 230 deg). Advance distance by Table 2C-4 condition B; chevron spacing by Table 2C-6 (40 / 80 / 120 / 160 ft) from the PC, at least three per curve; sizes from Table 2C-2 (30 in diamond, 18 x 24 in chevron, 18 x 18 in plaque); bottom of the warning sign 5 ft over the road edge, the plaque 1 ft lower, chevrons 4 ft. Warnings for the other direction too (we see their aluminium backs on the left). Austria: one sign for the first of several bends under 240 m apart with the stretch length (StVO 50), the sharp ones repeated; signs on the right (StVO 48); 150 m advance.

**Sources**: MUTCD 2009 Chapter 2C (https://mutcd.fhwa.dot.gov/htm/2009/part2/part2c.htm); Caltrans post selection guide (wood 4x4 / 4x6 for single-post signs, https://dot.ca.gov/-/media/dot-media/programs/engineering/documents/standardplanuserguides/signsohstructures/201810-ug-spsectrsappxa-roadsidesigns-posttypeselection-a11y.pdf); Arizona: wood posts temporary only (ADOT S-16a); Austrian StVO 48 / 50 (https://www.jusline.at/gesetz/stvo/paragraf/50); Leitwinkel colours, sizes, height (https://www.zvoe.at/infos/); Austrian warning signs white field / red border (Wikipedia, Road signs in Austria); FAA AC 150/5340-18 sign sizes (size 2: 15 in legend, 24 in panel). Not confirmed by a source: the Austrian triangle side (900 mm used), Hawaii-specific post type, the FAA sign setback (placed by eye), F1 board design (300 / 200 / 100 is common, not an FIA rule).

**Checked**: heights, valley, redrock, coast, island, airfield, harbor, circuit, cota load with no console errors (`?mute&dev`, one tab, closed after); `vite build` to a scratch dir passes. Shots: `dev/shots/signs_<map>_*.jpg` (helper `dev/signs_shots.js`: `bends`, `at`, `close`).

**Not done / issues**: the retro-reflective boost could not be judged at night (none of these maps is a night map). On some hairpins a few chevrons are skipped where the outside is another leg of the road or a cut wall (Glacier Pass ~17 of ~85). The tall verge grass still hides the foot of some posts. Canvas fonts fall back to DIN Alternate / Arial Narrow (no FHWA or Tern font on the machine). The unused `chevronVariants` helper is left in dress.js.

## Rendering fixes from play feedback: black car with a green outline, crispy image, Red Rock dust and arches, car-door cross-hatch, lights popping on, motion blur [nan] [aa] [rr] [lights] [mb]

**1. The car flashing black with a green outline (NaN in the HDR buffers)**
- Found with a new dev helper `dev/nanscan.js` (`hook()` checks the output of every pipeline pass for NaN / Inf / > 30 000, `probe()` reads the six faces of the car probe, `selftest()` checks the detector). Main view clean on every map; the car probe was not: on Coastal Cliffs 3-18 NaN texels per refresh.
- Cause: zero-length vertex normals in some library models (`house_coast` foundation 2, `lighthouse` 4, Sakura Pass 44, Night City 6). `normalize(0)` is NaN in every lit shader. In a probe face one NaN texel goes through the box-filtered mip chain, the paint reads the rough mips, so the whole car shaded NaN: black, with the TAA variance clip leaving a green fringe, and it stayed in the history. Reproduced: `dev/shots/fix_nan_before_coast.jpg` (black car), `fix_nan_after_coast.jpg`.
- Fix at the source: `repairNormals()` in reflect.js. On level set, on the late reclassify passes, on every car and once per garage visit, each geometry is checked once. A bad normal gets the mean of its triangles' face normals.
- Guards:
  - The probe faces are drawn into a 2D scratch target, then copied into the cube through a sanitize pass (NaN / Inf to 0, clamped to 8000; the sun disc was written at the half-float limit, 65 504, and sparkled on the clear coat).
  - Env samples on the car are read back finite (`rpSafe`). The probe parallax no longer normalizes a zero vector (t clamped to >= 0, guarded length).
  - TAA: the current frame, its neighbours, the AO / haze buffer and the history are sanitized on read. A bad pixel takes its neighbours' mean. The cut path (`mix(NaN, c, 1)` is NaN) and every write are sanitized, so the history can never keep a bad value.
  - Also sanitized: the composite's scene read (low tier, no TAA), the motion-blur output and its velocity (`GEO_FS`, broken velocity = no motion). `setCar` ignores a non-finite or collapsed car matrix.
  - The existing bloom prefilter and exposure guards stay.
  - `SAN_GLSL` / `HDR_MAX` 30 000 in photoreal.js.
- Scan after the fix (`dev/nanscan.js` on valley, heights, harbor, airfield, sakura, island, circuit, cota, ring, lot, city, redrock, coast, garage with 5 cars; all 10 cars on redrock, city, lot): 0 NaN / Inf in any pass or probe face.

**2. Crispy look -> smoother, steadier**
- Sharpening: default 0.06, cap 0.08 (was 0.12 / cap 0.14, base 0.22 in the pipeline). With the Catmull-Rom history it was sharpened twice.
- Dynamic resolution: the sharpening was multiplied by 1.5 below scale 1, so every step of the governor showed as a jump in crispness. It now grows smoothly with the upscale: x(1 + 1.2 (1 - scale)).
- TAA clip box: 1.65 sigma where the image is still, 1.2 sigma where it moves. Sub-pixel crawl, thin highlights and foliage edges settle; no ghost trails in motion.
- Probe clamp (above) removes the clear-coat glints that flickered from frame to frame.
- Shots: `fix_crisp_{before,after}_{heights,redrock,city}_{0,1}.jpg`.

**3. Car-door cross-hatch (coordinator follow-up)**
- A/B on a parked car: AO off removed it; probe, flakes and orange peel made no difference.
- Cause: the half-res AO rebuilds a smooth panel's normal from a stepped depth buffer, and its IGN sample pattern showed as a diagonal lattice.
- Fix:
  - Angular bias 0.09 -> 0.17.
  - The noise offset moves each frame (TAA averages it).
  - On the car's own panels (its box, the same test as TAA) AO is kept at 30 %; the ground round the car keeps all of it.
- The car shadow caster now renders back faces (`shadowSide: BackSide`), against self-shadow acne on panels grazing the sun.
- Shots: `fix_car_before_*`, `fix_ab_{base,noao,nopeel,noflake,noprobe,fixed1,fixed16,noao2}.jpg`.

**4. Red Rock air: the flying flat pieces are gone, fine orange dust instead**
- The pieces were the `sand` air preset (weather.js): 1 800 small streak quads blowing past at 8 m/s, read as flat flakes. Red Rock's `air` is now null.
- New `src/drift/fx/dust.js` (wired in driftfx.js, `MAPFX.redrock.dust`), GPU-only like weather.js:
  - 110 large soft wisps on the FX stage, soft against the scene depth: no card ever cuts into the ground or the car.
  - They keep to the ground layer under the car, wrapped round the camera, and are re-seeded every 7-15 s life while invisible.
  - Long axis along the on-screen wind, flattened toward the horizon.
  - Mottled, streaky noise inside a radial falloff that reaches zero well inside the quad: no card edge can show.
  - Lit by the sun through the baked terrain shadow, with mild forward scatter, plus sky fill.
  - A gust every 10-25 s thickens them and pulls them into thin haze streaks along gust fronts.
  - Off on low; 0.5x on medium; full on high / ultra.
- Shots: `fix_before_rr_{chase1,chase2,low,arch1}` vs `fix_after_rr_*`, `fix_dusttest_{calm,gust,dbg}.jpg` (dbg = 2.4x alpha to show the shapes).

**5. Red Rock arches removed**
- Both scans were open-backed shells that read as slabs floating in front of the risers (`fix_before_rr_arch1/2.jpg`). `redrockArches` / `ARCHES` / `edgeFade` were removed from dress.js.
- The props stay registered in assets.js / manifest.json, unused.
- The [rr] fallen blocks, spires and buttes are unchanged (`fix_after_rr_arch1/2.jpg`).

**6. Lights popping on as you drive (coordinator follow-up)**
- Three causes:
  - The post halo pass lit only the 8 nearest lamps, and a lamp entering the 8 popped on.
  - `lampPool` (dress_kit.js, Sakura tunnel, city streets) faded a light out and back in over 0.7 s every time it moved to a nearer fixture, so a lamp just ahead blinked.
  - Nothing showed a lamp beyond those.
- Fixes:
  - Halos: weighted by how far inside the nearest 8 each lamp is (zero at the 9th lamp's distance), so the set can change every frame without a pop. The lens flare does the same with its 2 lamps.
  - lampPool: intensity follows the same rank weight with a short low-pass. A light is only moved while it is dark.
  - Far glow: new `FarLampGlow` in reflect.js. One instanced additive quad per fixture, main view and mirror, at any distance, never under ~2.5 px. It fades in from 6 to 18 m, where the halo and the real lights take over.
- Shots: `fix_lights_{before,after}_{sakura,city}_{160,100,60,30}.jpg`, `fix_lights_after_city_tele.jpg`. The far street lamps were dark before and glow after.

**7. Motion blur (coordinator follow-up)**
- The existing per-pixel depth-reprojection blur already does what was asked:
  - previous camera matrices, the car masked out;
  - the sky has no translation motion and the camera's own turning is mostly stabilised;
  - streak length scales with speed (smoothstep 25-150 km/h) and closeness;
  - 6-12 jittered taps, clamped.
- Max streak raised from 4.5 % to 6 % of the frame height for longer road-edge streaks at speed.
- Shots taken mid-step (a still re-render has no motion): `fix_mb_{before,after}_circuit_{50,150}.jpg`, `fix_mb_after_heights_{50,150}.jpg`. At 150 km/h the road and the rails streak and the trees and sky stay sharp; at 50 km/h it is barely visible (gain 0.1).

**Checks**
- Low / medium / high / ultra compile with no console errors on redrock, city, sakura, coast, lot (`cine_shots.tiers()`).
- Live path (no `?dev`, dynamic resolution on, scale steps 0.8 / 0.9): no NaN.
- Perf (headless Metal, shared GPU, very noisy): in-page A/B of the stage with the dust on / off, `fx` stage 1.2-2.1 ms either way. Whole-frame medium / high draw calls and triangles unchanged.

**Not done / issues**
- One non-dev Sakura run logged `AudioParam value non-finite` (audio.js, not this pass).
- Foliage under TAA still relies on the jittered alpha test (no hashed alpha).
- The Sakura tunnel's baked light pools were already constant. The pops there were the halos and the pool lights.
- Test harness: headless Playwright (`--use-angle=metal`), because the built-in pane stops `requestAnimationFrame` when hidden.

## Car roster: real names, eight new street cars, real specs, plates, credits [roster]

**Names** (ids unchanged, so saves and leaderboards keep working): ae86 Toyota Sprinter Trueno GT-APEX (AE86), s13 Nissan 180SX Type X (RPS13), e30 BMW M3 (E30), fc3s Mazda RX-7 GT-X (FC3S), gr86 Toyota GR86 RZ (ZN8, aero kit), brz Subaru BRZ tS, s14 Nissan Silvia K's Aero (S14 Kouki), missile Nissan Silvia Spec-R (S15), z33 Nissan 350Z (Z33), spindle Mazda RX-7 Type RS (FD3S), kaiju Toyota Supra RZ (A80), ronin Nissan Skyline GT-R V-spec II (R34), brawler Ford Mustang Dark Horse, rival BMW M3 GTR (E46), sturm Porsche 911 GT3 RS (992), veloce Ferrari F40 (LB-Works), tempesta Lamborghini Aventador SVJ 63 Roadster, skoll Koenigsegg Jesko Attack. Classes street / sports / super / hyper; garage order by class, then price. New players start in the AE86.
**New cars** (`tools/cars/cfg/<id>.json`, `extra.json`; `roster.py` holds names, specs, paints, plate numbers, the garage info card): wheels / hubs / steer nodes, role materials (paint follows the chosen colour), badges dropped, interiors and wheels decimated: 8k (FC3S, a low-poly game-style model) to 285k tris, textures <= 1K JPEG (`glbtex.py`, the AE86 went 46 -> 9 MB). Pipeline additions in `prep.py`: `texStem`, `zeroRotZ` (E30's wheels were posed steered 29 deg), `islandWheels` (FC3S wheels welded into one OBJ mesh), `uvRole` (FC3S body / lamp atlas). `carpoints.py` suggests exhaust / plate / driver points. The 180SX livery and brand stickers are dropped (paint without the livery texture); the FC3S emblems are painted out of a copy of its texture (`source-models/incoming/1992-mazda-rx-7-fc3s/clean/`).
**Badges on the original ten** (`glbkill.py`, small islands in a box): Supra front / rear Toyota emblems and lettering, M3 GTR roundels front / rear / fenders and boot lettering. Left: a blank black shield shape on the Aventador and Jesko noses (no logo visible), a faint pony shape in the Mustang grille mesh.
**Specs** (docs/car_specs.json, stock cars; M3 GTR on the Strassenversion figures; Jesko on E85): power, torque, weight and split, redline, real gear ratios and final drive, torque-curve shape and turbo onset; R34 and SVJ rear-biased AWD. 0-100 measured in the rig within 10% of the real figure on all 18 (driveK 0.84-0.96 on the six that ran quick: s13, s14, z33, brawler, tempesta, missile, ae86). Garage ratings (STATS) re-set for the 18.
**Handling** (`dev/swing.mjs`, `gripturn.mjs`, `driftspeed.mjs`, `turnin.mjs`, `driftrig init`): no spins in the slalom (peak rear slip <= 7.6 deg at 120 km/h; AE86 11.7 -> 5.9 after +4% rear grip), held corners 1.6-2.2 g, handbrake entries 33-47 deg on every car. Clutch-kick and power-over entries do not start a slide on any car with the current global physics (old cars included). S13 / S14 / GR86 lose a little rear grip so the stock-power cars still hold a slide (Lot, decent bot, drift share 0 -> 8-11%).
**Lot with the drift bot** (`driftrig maps --map=lot --skill=decent`): all 18 finish, 0 spins, 0 resets.
**Plates**: `plates.py` renders `<id>/plate.jpg` (12 x 6 in plate, DRIFT WORLD logo header band, embossed 7-character number, sticker, bolts, grime); no car names on plates.
**Credits**: `CREDITS.md` (repo root) and `public/credits.txt`. No archive carries a license file; the 180SX readme credits game studios (EA / Firemonkeys), several models use racing-game material names, and the Southline 'Super Car 1' (tempesta) is catalogued as extracted from a racing game, personal use only: all kept for this private family game, badges removed.
**Checked**: garage renders, paint swatches change the paint on every new car, no console errors (`?mute&dev`), build to a scratch dir passes. Shots: `dev/shots/roster_sheet.jpg`, `roster_<id>.jpg`, `qa_*.jpg`, `lg_*.jpg`.

## Cars, batch 2: eleven more cars, an electric drivetrain and motor sound [b2]
**Cars** (`tools/cars/scripts/roster_b2.py`, merged into roster.py's R / INFO / ORDER by a marked `[b2]` block; prep configs `tools/cars/cfg/<id>.json`, points `tools/cars/cfg/extra_b2.json`; built with `mkmanifest.py <work> <root> --merge <ids>` — never `--no-spec` now that the roster's specs are in). Real 0-100 vs the game's measured (`node dev/b2rig.mjs`):
- street: `laurel` Nissan Laurel Medalist Club S (C33), 202 hp / 1380 kg, 7.5 / 7.0 s; `altezza` Toyota Altezza RS200 (SXE10, TRD), 207 hp / 1340 kg, 7.3 / 6.8; `s14rb` Nissan Silvia S14 Rocket Bunny (body-kit variant of the S14), 247 hp / 1250 kg, 6.2 / 5.6; `s2000` Honda S2000 (AP1, Pandem), 236 hp / 1260 kg, 6.0 / 6.4.
- sports: `r32` Nissan Skyline GT-R (R32), 276 hp / 1430 kg, AWD, 5.6 / 5.2; `r33` Skyline GT-R V-spec (R33, Pandem), 276 hp / 1540 kg, AWD, 5.4 / 5.2 (5-speed FS5R30A, as the R32; docs/car_specs.json corrected); `a90` Toyota GR Supra 3.0 (A90, HKS), 335 hp / 1541 kg, 8-speed auto, 4.3 / 4.0; `rtr` Ford Mustang RTR (S550), 434 hp / 1690 kg, 4.7 / 4.2.
- super: `c6` Chevrolet Corvette ZR1 (C6), 638 hp / 1519 kg, 3.6 / 3.3; `r35` Nissan GT-R (R35, LB-Works), 544 hp / 1740 kg, AWD (rear split 0.85), 3.0 / 3.2; `tesla` Tesla Model S Plaid, 1019 hp / 2162 kg, tri-motor AWD (rear 0.68), 2.3 / 2.4.
**Duplicates**: Altezza and Lexus IS300 are one car: the Altezza TRD model (FBX 6.1 via `fbx2blend.py`, 405k -> 248k tris) is kept, the IS300 (Collada, no Blender 5 importer, less detailed) is not used. Brian's R34 (2 Fast 2 Furious) vs `ronin`: `ronin` kept (cleaner; Brian's model has placeholder-coloured wheels and lamps and the movie livery). S14: both kept (`s14` K's aero stock-ish; `s14rb` Rocket Bunny Boss as a separate wide-body variant / future body kit).
**Electric drive** (`spec.electric`): Vehicle.torqueAt gives full motor torque from 0 rpm to the base speed, then constant power, fading at the motor's top speed; single-speed (7.56:1), no clutch, kick, launch slip or rev limiter; the handbrake cuts the motors so the rears lock; reverse torque-limited; a gear asked for past the box is its top gear (a rig forcing 3rd no longer NaNs). No traction control (none in the game). HUD shows D. No exhaust pops on lift. Audio (`audio.js _evVoice`): engine voice muted, a synthesized motor/inverter whine on the motor's electrical order plus a reduction-gear hum, a faint gear-mesh order, inverter hiss under load and a regen tone off the throttle.
**Models**: logos/badges/plates dropped (`roleOn: mat` where object names carry misleading material names, e.g. the RTR); Laurel's drift livery replaced by solid paint (`uvRole` lamps out of the body atlas, then `glbstrip.py '^paint:'`, stickers and LAUREL lettering painted out of the detail atlas); C6 calipers turn with the wheels (wheel and caliper are one mesh in the source). Plates by `plates.py`. Credits in CREDITS.md / public/credits.txt.
**Checked**: rig — no spins in hold / lift / brake / trail at 40-120 km/h (`gripturn.mjs`), handbrake initiates on every car (`driftrig init`), the drift bot finishes the Lot with 0 spins / 0 offs on all eleven (`driftrig maps --map=lot`); browser (`?mute&dev`) — garage renders (`dev/shots/garage_<id>.jpg`), a run on the Lot per car, no NaN / GL errors.

## Night City: the city round the route, flat urban ground, tunnel luminaires, MUTCD curve signs [city2]

User: "The city map is still terrible. Lots of generic places and lots of flat areas: there's the building images in the background, but then lots of flat concrete area before that. Fill that in with the best buildings you can. And get the textures right: right now it's weird curved concrete everywhere." Coordinator additions: real light fittings in the tunnel; US / California (MUTCD) curve warnings, chevrons and street name blades.

**Survey (before)**: from the road and from 18 m up at 22 standard points (`dev/city2.js` `survey()`), everything past the route's one-building-deep street wall was the bare terrain layer (stained / cracked lot concrete) on a surface that followed the nearest road leg: rising to the viaduct (21.8 m) and the tunnel, a 16.9 m far plateau above the 12 m grid, creases where legs at different heights met. A few random towers stood in it. Shots `dev/shots/city2_before_*.jpg`.

**The ground** (`maps.js` city, `terrain.js`, `ground.js`)
- The terrain is pushed under the city: `dropL / dropR` 1.6 m beyond every sidewalk, 11 m along the on-ramp, the viaduct and the curve off it (`gap: 1`: they are bridges now, streets pass under), the tunnel; `rim` 0; new `biome.baseY` (terrain.js: a map can pin the far ground level, the old mid-road-height default put the far ground 5 m above the grid). The route, its grades, closures, barriers and tunnel are unchanged (`trackcheck` passes as before); the curve between viaduct and tunnel carries the `viaduct` tag now (parapets and lamps on it, it is a bridge).
- `city_district.js` lays the ground itself, flat and in proper materials: one smooth height field U(x, z) that equals the route wherever it runs at street level (12 m grid, 14.7 m palm boulevard) and blends between; every slab is tilted to it (curbs stay 15 cm). Asphalt streets (world-UV scan), concrete block pads to the curb with their sidewalks (scored slab scan, the pad sides are the curbs), surface lots (worn asphalt, stall striping), lawns (grass scan + the photo grass cards as crossed tufts near the route), gravel strips, terraced concrete on the hill. What terrain still shows by the road is plain cast concrete in the pads' tone (`GROUND.city`).

**The district** (`src/drift/city_district.js`, new; called from `dress_city.js`)
- A downtown LA grid lined up on the route's own square corners: the route's straights are grid lines (26 x 20 lines, LA spacing 96-140 m between them), streets 11-19 m with sidewalks, some palm-median boulevards. 475 blocks out to ~760 m past the route. The route's side streets are now the grid streets where they cross it (same Type III / water-barrier / car closures); streets that end at the street wall get a barricade.
- Blocks are built to their edges: library buildings fitting the parcels near the route (bld_off4/5/6/7/9, b28, oldbrick; landmark towers tower_slim / glass / dark, off11, concrete on whole blocks in the downtown cores), procedural buildings everywhere else (~3,700: podium + set-back tower for the tall ones, styles curtain wall / punched concrete / 1920s brick and terracotta / ribbon windows / stucco low-rise / art-deco piers; the facade is drawn in the shader in metres: windows, mullions, spandrels, sills, floor lines, parapet, shopfronts or roll shutters on the street floor, grime; at night a share of rooms lit warm or cool, blinds, whole floors in some towers, street light washing the lower floors), roof plant (AC units, penthouses, 1920s water tanks on legs, antennas with blinking red lights, helipads with edge lights). Inside the blocks: surface lots with cars and lamp masts, back buildings, gardens; ~6 % whole-block parks (lawn, cross paths, trees, palms, benches, lamps).
- Along every grid curb: cobra-head lamps (models near the route, glowing heads everywhere, pools of light on the asphalt), street trees in wells, parked cars, meters / hydrants near the route; crosswalks and stop bars at the crossings.
- Bunker Hill over the tunnel: terraced blocks of retained ground at the tunnel roof's level (1 m steps down the grade, board-formed walls round both portals), plazas and lawns with trees, towers and plaza lamps on top, a planted lid over the shell. The old "street above" slabs at the portals are gone.
- The on-ramp stands on retained fill: concrete walls down both sides to the street, a planted verge on top, a concrete apron at the foot, the loop's inside landscaped (grass, oaks, palms). The viaduct and the curve off it: a deck with fascia beams under the road and column bents with cap beams every 30 m; streets run underneath.
- Beyond the district: ~900 distant towers out to ~1.7 km so the skyline runs down to the ground in front of the backdrop, and a freeway on piers across the far side (sodium heads, streams of head- and tail-lights).

**Tunnel** (`dress_city.js tunnelShell`): the user's linear LED overhead luminaire (`source-models/incoming/ceiling-light`, 28k tris of heat-sink fins -> `city_tunlum` 9k tris, `tools/env/scripts/build_city2_props.py`, registered in the `[city2]` block of `assets.js` / manifest) in a row along each haunch, one every 12 m, hung on drop rods from a galvanised conduit run, each with a lit opal diffuser (unlit, bloomed); three per side per instanced group with a clustered far copy past 40 m. Replaces the continuous emissive LED strips; the road light pools stay.

**Signs** (`src/drift/city_signs.js`, new): drawn MUTCD faces in one canvas atlas (no brands): W1-1 turn / W1-2 curve diamonds with W13-1P advisory speed plates (15-35 MPH from the radius) on the right ahead of each sharp bend (8), W1-8 chevrons round the outside of the tight ones (58, turned to the approaching driver), D3-1 green street name blades with block numbers on the corners of every crossing on the route (21, LA street names: numbered streets one way, Broadway / Hill / Olive / Grand / Hope / Figueroa ... the other). Galvanised posts. One instanced draw for all faces (aluminium backs), one for the posts.

**Cost** (headless Chromium, Apple M3 Max via ANGLE Metal, 1600x900 at pixel ratio 1, `perf_bench.run`, max over five chase points; before = HEAD served from a clean worktree, after = this change on the same HEAD, alternating): draw calls low 377 -> 366, medium 529 -> 469, high 581 -> 613, ultra 797 -> 848; triangles (M) low 3.58 -> 3.82, medium 4.89 -> 5.60, high 6.66 -> 6.81, ultra 9.56 -> 9.02. To pay for the city: the route's parked cars and palms now go through `instProp` near / far bands (were full detail everywhere), building / prop lists in 900 m cells instead of 520, district cells far off the route out of the car's reflection probe (`noProbe`), only the cheaper library models in the district, cars / trees / lamp models only near the route (glowing heads beyond). GPU ms could not be compared absolutely (the GPU was shared with other sessions: the same build read 3-20 ms at low between runs); an A/B in one session with the district's meshes hidden vs shown at high: +0.4-1.2 ms per frame (~8 ms frames). Load (headless, warm cache): 6-12 s. No console errors; low / medium / high / ultra compile and draw clean (`cine_shots.tiers`); `vite build` to a scratch dir passes.

**Shots** (`dev/shots/`): `city2_before_*` / `city2_after_*` (chase_0-11, raised_0-9, same cameras), side by side in `city2_compare_chase_a/b.jpg`, `city2_compare_raised_a/b.jpg`; details `city2_after_{tunnel,tunnelfix,portal,hill,underviaduct,ramp,street,signs,signclose,sign,sign2,blade}.jpg`. Helper: `dev/city2.js` (survey, view, plan, details, rasterPng, weigh, calls, bench).

**Not done / notes**: the procedural facades are a shader on boxes (convincing at night from the road and the ramp, plain up close in daylight); no traffic moves on the grid streets (parked cars only, moving lights only on the far freeway); the hill's terrace walls are plain concrete (no stairs, no planting on the faces); the library's heavier storefront / hotel models stay on the route's own street (each is a draw per material). Testing was headless only (the user asked to keep off the shared browser pane).

## Lamps tested in motion (a lamp looks the same lit-on from 300 m as from 20 m) and the sharp box behind the car in the motion blur [lights] [mb]

**Lamps: measured in motion, not in stills**
- Harness: headless Chromium only (muted), no Browser pane. Each of 860-1 200 frames is rendered with the camera flown along the road at 25 m/s: Sakura Pass s 1000-1440 (the tunnel approach and inside), Night City s 300-800.
- Each frame is rendered twice, once with the lamp extras on (real pool lights, ground splats, far glow, halos) and once with them off. The difference is what the lamps add.
- That contribution is sampled every frame at a ground point 2 m from each fixture toward the road, only where the point is unoccluded. `dev/lampdepth.js` reads the scene depth at given pixels.

**Remaining cause: the ground light was real light only, with nothing standing in for it**
- The real lights (4 in Sakura, 6 in the city) are handed between fixtures by distance rank. The ground under a lamp only lit up once that lamp was among the nearest few, so the road ahead brightened as you drove in.
- In the tunnel, the floor beyond the nearest four lamps was dark. Compare frame 600 of `fix_drive_before_sakura_*` with `fix_drive_after_sakura_*`.

**Fix: an always-on ground splat per fixture (`lampSplats` in dress_kit.js, used by every `lampPool`)**
- One additive instanced quad per fixture on the ground under it, at road height (in tunnels the terrain is the hill above).
- It is shaded with three's physical point-light falloff: inverse power `decay`, smooth cut at `reach`, cosine on a level floor, on a 0.2 albedo ground.
- Its weight is 1 minus that fixture's real-light share. As a real light fades in, the splat fades out by the same amount, so the sum stays constant.
- Radius capped at 3.5 x the mount height (under 3 % of the center light beyond), with a soft round edge.

**Results**
- Calibration, one fixture, real light alone vs splat alone, mean floor luminance under it (8-bit): Night City 86 vs 81, Sakura 52 vs 55.
- Drive, median lamp contribution on the ground, mid (50-120 m) vs near (12-50 m):
  - Sakura: 44 / 26 vs 39 / 29 per lamp before, e.g. 54 / 68, 53 / 56, 43 / 44 after (balanced).
  - Night City: still noisy because of lane paint and overlapping heads at the sample point. The floor calibration matches.
- Frame sequences: `fix_drive_{before,after}_{sakura,city}_{0,120,240,360,480,600}.jpg`.

**Still open**
- The real lights still light the tunnel walls near the camera only: the splats cover floors, not walls.
- Coastal Cliffs has no real lamp lights (glow and halos only). Harbor Yard's own six-light pool runs only at night, and Harbor is a day map, so it was left alone.

**Motion blur: the sharp box round the car (Volcano Island, ~150 km/h)**
- Cause: the car exclusion in the velocity buffer (`GEO_FS`), in TAA and in the AO car rule was the car's oriented box (+0.22 m at the sides, +0.3 m at the ends, from 5 cm above its floor). Road inside that box (slopes, banks, pitch) was treated as car: no blur, and TAA reprojected it with the car's motion.
- Fix: a per-pixel car mask.
  - The car's merged shadow casters (reflect.js `buildCaster`) are drawn each frame into a full-res 8-bit target, with this frame's jitter, depth-tested in the shader against the scene depth.
  - `carAt()` = inside the box AND (mask, or more than 0.45 m above the car's floor, which keeps the glass and cabin that the casters lack).
  - The velocity pass reads the mask at the half-res texel center (2x2 average: a 1-2 px soft edge). TAA and the AO car rule use the same test.
  - Falls back to the box when no mask is available.
- Shots: `fix_mbcar_{before,after}_{island_600,circuit_300}.jpg`, plus `fix_mbcar_after_redrock_1500.jpg`. On Island the yellow line right behind the car was sharp before and is blurred after.

**Checks**
- All four tiers compile with no console errors on island, city and sakura.
- NaN scan: no NaN / Inf (only the sun disc above 30 000).

### Garage pass: swap stalls, driver, plates, badges, ratings, card [roster2]

- **Swap stalls** (headless Chromium, all 29 cars, garage open): the turntable car is swapped only when its GLB is warmed for the garage and the new instance's own shader variants are compiled (old car stays shown meanwhile); swapped-out cars park their materials so programs stay linked. Second lap through all cars: worst frame after each swap 2-7 ms, 0 new programs (before: 20-690 ms and a recompile on many cars every visit). First lap: frames after a swap median 4 ms, worst 76 ms; one ~0.95 s frame while the garage's background preload starts. The car appears 0.15-1.3 s after the click while it is prepared (no frozen frame).
- **Driver**: `src/drift/driver.js`, an MPFB2/MakeHuman (CC0) human from the Southline library, seated and posed per car (IK hands on the rim), baked static. Shots `dev/shots/drv_*.jpg`, `drvf_*.jpg`.
- **Plates**: plain white plates with the logo centred on all 29 cars; recesses fixed on 6 cars (Tesla trunk-lid recess, tilted). Sheets `dev/shots/plates_rear_sheet.jpg`, `plates_front_sheet.jpg`.
- **Badges**: `tools/cars/cfg/badges.json` + `glbtexedit.py` (23 cars' textures), `glbkill.py` emblem geometry on 12 cars. Interior / engine-bay labels (gauges, under-hood stickers) left.
- **Ratings** for all 29 on the full 1-10 range (see cars.js STATS). Rating vs in-game feel, for the physics agent: Tesla (drift 1.5) and C6 drift a lot with the Lot bot (51% / 52% of the lap sideways); R35 (2.5) 29%; F40 rated control 3.5 but has no ABS model and handles like the others.
- **UI**: RATING / SPECS card fixed at 380 x 512 in both states, quiet tabs, specs sheet without the basics, electric drivetrain text, class tabs not clipped, grid cards picture + name only at half saturation. Shots `dev/shots/ui_toggle_rating.jpg`, `ui_toggle_specs_nohover.jpg`, `ui_grid_all.jpg`, `ui_grid_hyper.jpg`.

## Lamps on the walls and facades, sprite halos, the car's lamp flicker, garage floor `vAtW`, shadow-sampler GL error [lights] [dmg] [shader]

**Walls, ceilings, facades and rails: an analytic stand-in for every fixture (dress_kit.js `lampPool` / `poolStandIns`)**
- The ground splats of 60dbfa7 are replaced by a term in the map's own lit materials:
  - It is patched into every MeshStandard material under `level.root` when `reflect.setLevel` runs, before the shader warm-up.
  - It adds the diffuse of a physical point light (inverse power 1.8, smooth cut at `reach`, the material's albedo and normal) from each fixture whose reach covers the fragment.
  - The fixtures come from a grid texture: cell = half the reach, up to 6 fixtures per cell, nearest first, plus a row of fixture positions and colours. One float texture, at most 2048 px wide.
  - It applies to the road, walls, ceilings, facades and rails at any distance: nothing in a fixture's light on the static world depends on the camera.
- The few real PointLights of a pool carry a marker decay (`POOL_DECAY`). The patched materials ignore them, so they light only the car and particles. Their rank-weighted fade stays, so the car sees no pop.
- `poolCheck`: a material the extra sampler would push past the GPU's texture units goes without the stand-in. None did: the most is 15 of 16 on Sakura.
- Sprite halos (reflect.js `MainHaloSprites`): every lamp gets the reflections' halo sprite in the main view, weighted 1 - its weight in the post halo pass (`pipe.pickLamps` sets `l._hw`), so a lamp's glow is the same whichever draws it.
- Wall / facade check: anchors are world points picked from the depth buffer every 120 frames and tracked while the camera flies at 25 m/s, frame pairs with all lamp extras on / off. Median added light far (> 60 m) vs near (< 30 m):
  - Sakura tunnel: 11.7 / 14.8, 8.2 / 9.9, 15.4 / 16.1.
  - Night City: 18 anchors with lamp light, 2 still brighter near: lamp heads, 44 vs 73. The post halo is still a little stronger than its sprite.

**Car lamp flicker**
- An undamaged car at night (Night City), dusk (Sakura) and day (Red Rock), chase camera at 45-60 km/h, 240 frames. Frame-to-frame jitter of the tail lamps and the beam on the road (median / 95th percentile, 8-bit):
  - city 0.2 / 2.1
  - Red Rock 0.1 / 0.5
  - Sakura 0.2 / 3-5 (single spikes at tunnel-light changes)
- So no flicker without damage.
- The flicker the user saw was lamp damage. cardamage.js added a crack for every front / rear contact over 3.2 m/s (11.5 km/h), so a few wall kisses in a drift summed to a loose-contact flicker.
  - Now a lens cracks only in a hit of at least 6.9 m/s (25 km/h) on that corner, and takes the worst hit so far, not a sum.
  - Measured: twenty 16 km/h and five 23 km/h hits leave it whole; one 31 km/h hit makes it flicker; 54 km/h puts it out. The reset clears it as before.

**Garage floor `vAtW` [shader]**
- The garage's floor / wall / turntable patches read `vAtW` from the atmosphere injection. The garage loads its materials through a second copy of three.js (the 'Multiple instances' warning), which the prototype hook does not reach.
- The three patches now call `atmosInject(sh)` themselves (a no-op when it already ran). The garage renders: `fix_garage_floor.jpg`.

**`GL_INVALID_OPERATION: Two textures of different types use the same sampler location` (Sakura)**
- The atmosphere's `tAtFar` / `tAtLamp` are `sampler2DShadow`. Until the first far / lamp shadow map existed they were null, and three bound its plain 2D placeholder to them, so the draw was dropped.
- level.js now binds a 1x1 depth texture with a compare function (`Level.shadowPlaceholder`).

**Console scan (dev, high)**
- lot, airfield, harbor, valley, heights, coast, redrock, city, island, circuit, cota, ring and the garage: no shader errors.
- Remaining warnings, not from this work:
  - `Image in DataTexture is too big (2107-2413 x 4)` on redrock / sakura / island / cota: terrain.js' track texture against the new 2048-px upload cap in renderer.js [stab].
  - `Texture has been resized` on lot / harbor / circuit / cota: the same cap.
  - The `Multiple instances of Three.js` warning.
