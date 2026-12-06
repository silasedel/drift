# Architecture

This doc replaces `docs/archive/DRIFT_ARCH.md`. That file is kept as a historical record: its API contracts for the car model,
FX, HUD and menus are still broadly right, but its maps list and working rules are out of date.

Stack: Three.js r0.187, Vite, ES modules and a plain-DOM UI. There is no framework. The entry point is `index.html`, which loads
`src/drift/main.js` and then `Game` (`src/drift/game.js`), exposed as `window.__game` for tests. The older flight game is
`flight.html`, which loads `src/main.js`. It shares `src/core`, `src/run` and `src/game/link.js`.

## Conventions in the code

- Units are meters, kilograms, seconds and radians. Y is up.
- In the car frame, forward is **-Z**, right is +X and up is +Y. The origin sits on the ground midway between the axles.
- Wheel order everywhere is `[FL, FR, RL, RR]`.
- Physics runs at a fixed step of 1/240 s (`H` in `game.js`). The same `Vehicle` code runs headless in Node for the rigs in `dev/`.
- Comments carry bracketed tags such as `[stab]`, `[isl4]`, `[gapB]` and `[phys]`. Each tag names the work stream that wrote the
  line, so `grep -rn '\[tag\]' src` finds every piece of one feature.

## Game loop and state: `src/drift/game.js`

`Game` owns everything. `boot()` loads cars and settings, picks the quality tier and shows the title intro. `state` is one of
`boot | title | menu | loading | countdown | play | paused | results | halted`. `loop()` (rAF) drives `step(dt)`, which
runs `simulate()` at the fixed 1/240 s step: input, `Vehicle.step`, collisions against road rails and solids, props, and
scoring. Then come `syncCar`, `updateCamera` and `pushHUD`. `start(mapId)` puts up the loading card, runs `loadMap`, waits for
assets (`settleLoads`), warms shaders and then runs the countdown. The current run lives in `this.run` (time, laps, falls,
off-track timers, `finished`). `finish()` and `finishLaps()` end it and show results.
- `respawnToTrack(s)` is a fair restart. It puts the car a few meters before where it left the tarmac, back on a straighter
  piece if that point is in a corner, facing along the road and stopped. Off-track, stuck, water, lava and pit falls all
  use it. It is public because multiplayer reuses it.
- `airStep(v, road)` is the vertical model for maps with `air` (Volcano Island jumps) and for the edge of any terrain map.
  The car follows the ground while the ground holds it and goes ballistic when the ground falls away. In the air the tires
  have no grip. `airPost`, `airFrame` and `landingScore` handle the landing and the jump bonuses.
- `recoverGPU()` (`[stab]`, **uncommitted, in the working tree**) reloads the scene after a WebGL context loss.

## Physics

- **`vehicle.js`**: the single vehicle model. It is a planar rigid body (x, z, yaw) on the road surface with per-wheel
  combined-slip tires (a friction ellipse, a round peak and a gradual fall-off), load transfer with suspension lag,
  load-sensitive grip, an engine torque curve, gearbox and LSD (AWD centers too), turbo lag, clutch kick, ABS, a handbrake that
  locks the rears, and impulse collisions. There is no traction or stability control. Driver aids only move controls a
  person has. See [PHYSICS.md](PHYSICS.md).
- **`cars.js`**: `buildSpec(car)` turns a manifest entry plus `CAR_REAL` into the physics spec. It holds `TUNE` (per-car trims),
  `DIFF` (diff class to torque bias, floor share and preload), `TIRES` (compound to slide share and fall-off), `measure()` (the
  test programme), and the `STATS` ratings table (speed, accel, control, drift, braking) read by `ratings()`.
- **`carspecs.js`**: `CAR_REAL`, the compact real hardware for each car (lock, ratio, weight split, tire widths, compound, diff,
  AWD center, angle kit, `noclutch`). **Generated** from `docs/car_specs.json` by `node dev/carspecs.mjs`, so don't edit it by hand.
- **`scoring.js`**: drift scoring (`[score2]`). Points count up at a steady rate (speed-scaled, nothing below 25 km/h) set
  by the angle tier: normal x1, GOOD (35-62 degrees, the gauge's highlighted band) x1.5, INSANE (62+, the hot band at the
  gauge's edge) x2.5. Named multipliers only, each a popup: TRANSITION x2 (a slide linked into the opposite one), DOCK DRIFT
  x2, DAM DRIFT x2. WALL TAP and the map bonuses are flat. A clean exit banks the drift after 1.0 s,
  while a crash, spin or leaving the road loses it.
  **Wall contact** (`[tap]`): `vehicle.contact()` logs each physics step's body contacts in `vehicle.cl` (which part of the
  outline touched: rear / side / front 30 %, the touching point's speed into the wall, the speed and yaw rate the contact
  took). Touches less than 0.25 s apart are one contact event, and each event gets exactly one verdict (`scoring.js TAP`):
  **CRASH** (front over 1.0 m/s, any part over 2.25 m/s, over 30 % of the speed lost, a yaw kick over 2.8 rad/s, or a spin
  before it closes: the drift is lost, the HUD says why), **WALL TAP** (rear only, drifting at 18+ degrees and 9+ m/s when it
  touched, 0.15-2.25 m/s, at most 0.45 s in contact, under 10 % speed loss and 1.8 rad/s yaw kick: +400 / n, the drift goes
  on) or **SCRAPE** (anything else: no bonus, no crash, no drift points while the body is on the wall). Tires on a curb and
  movable props are not wall contacts. `node dev/walltap_test.mjs` checks the cases. **New-ground rule** (`[prog]`):
  a slide only scores while it carries the car past its furthest point along the track this run, so donuts and redone corners pay nothing.

## Maps and scenery

- **`maps.js`**: `MAPS` (13 maps: track geometry, road style, biome or environment, song, targets, flags such as `air`,
  `loop`, `free`) and `MAP_ORDER` (menu order, also the NEXT MAP order): lot, airfield, circuit, cota, harbor, valley, heights,
  coast, redrock, city, ring, island, sakura. (Its header comment still says "five drift maps".)
- **`road.js`**: the paved road along a `Track` (`src/run/track.js`). It builds the surface mesh, markings, kerbs and barriers,
  plus the exact analytic surface and rail segments the physics drives on.
- **`world.js`**: `prepareMap` builds a map on top of the shared `Level` (`src/run/level.js`: sky, sun, baked terrain).
  `looks.js` holds per-map image, exposure and lens settings.
- **`dress.js`** and the **`dress_*.js`** files: scenery for each map from the prop library, streamed through instanced
  scatter. There is one file per map set: `dress_lot`, `dress_airfield`, `dress_circuit`, `dress_harbor`, `dress_city`,
  `dress_coast`, `dress_redrock`, `dress_ring`, `dress_island`, `dress_sakura`. The shared helpers are `dress_kit.js`
  (procedural sets, lamp pool), `dress_util.js` and `dress_signs.js` (road signs to each country's real standard).
- **`island_*.js`** (Volcano Island): `island_jump` (Fissure Jump), `island_chasm` (the lava rift on the final straight),
  `island_trestle` (the timber trestle over the bay), `island_overpass` (decks where the course crosses itself),
  `island_near` / `island_far` (image impostor islands on the horizon).
- **`sakura_*.js`** (Sakura Pass): `sakura_extras` (gutter hairpins, the Staircase, the dam crossing, cherry petals,
  per-step hook) and `sakura_town` (the Japanese coastal town).
- **PROVING GROUND** (`[pg]`, `[pg2]`): `maps_pg.js` (the pad's drills as data in (s, t): the R40 skidpad, figure-eight,
  slaloms, the two drift slaloms `PG.zig` with `zigPath` / `zigCones`, the knock-over cones `PG_CONES`), `dress_pg.js` (paint,
  rubber and wear decals, all at renderOrder -9 so tire marks draw over them, the venue) and `pg_kit.js` (set pieces built in
  code: LED floodlight masts, race control, the timing gantry, pit garages and canopy, marshal posts, light bars; a `Kit`
  merges parts per material and places them once or instanced). Stills: `node dev/pg2_shots.mjs --tag x [--map pg,lot]`.
- **THE RING** (`[ring2]`): `maps_ring.js` (the map), `ring_course.js` (the lap), `dress_ring.js` (the station) and
  `ringbend.js`. Physics, road and scenery live in a flat unrolled frame (x along the circumference, `track.period` =
  2πR, a closed lap that ends one period along x); `ringbend.js` bends the drawing onto the cylinder around the camera in
  the vertex shaders (three's chunks patched once at import behind a uniform gate, ShaderMaterials rewritten, culling
  spheres bent), and keeps the sun and sky light local all round the ring. `game.ringWrap()` moves the car back one
  period at the line. Check the layout with `node dev/ring_layout.mjs -v`, shots and perf with `dev/ring_shot.mjs`.
- `assets.js` loads texture sets, props (`public/drift/props/manifest.json`) and skies. Its `PROPS.push` blocks are written
  by the tools in `tools/env/scripts`.

## Rendering: `src/core/renderer.js`, `src/core/photoreal.js`

- `renderer.js` defines `QUALITY` tiers in the order `TIERS = low, medium, mhigh, high, ultra` (mhigh is picked only by Auto).
  `autoTier()` sets a range from the GPU class (Apple base M-series and Intel/AMD iGPUs start on mhigh, Pro/Max on high or
  above), and the boot benchmark (`benchmarkTier`) moves the tier within that range. Dynamic resolution (down to 0.7) holds 60 fps. If
  that is not enough, `onSlow` drops one tier, and mid-run the drop is deferred to the next loading screen.
- `photoreal.js` (`PhotoPipeline`) renders the scene to an HDR target. Then come half-res AO and volumetric haze, depth of field
  (menus, garage), TAA, **motion blur** while driving (`[mblur]`: a real 1/60 s shutter, full-res velocity with the car by its
  own rigid motion from its exact silhouette, wheels along their spin arc, tile / neighbour max and a depth-aware
  reconstruction gather after McGuire et al. 2012; in linear HDR before bloom and tone mapping), auto exposure, bloom,
  lens flare, tone mapping (AgX, ACES or Neutral), grade, sharpen or FXAA, and grain.
  `[render]` switches per tier (`photo` keys in `renderer.js`, all on from medium up): the AO / haze buffer is upsampled
  depth-aware (`ahUp`); AO only removes sky light, so it is lifted where the sun reaches (`aoSun`, the sun's share from the
  map's key : fill); screen-space contact shadows toward the sun (`contact`); the sharp sun shadow box sits ahead of the car
  along the view (`shadowAhead`, `level.updateShadowCamera`); on Retina screens the final pass resamples to the screen's own
  pixels (`upscale`: the canvas is devicePixelRatio-sized, three and every render target keep the tier's ratio).
  `dev/render_bench.mjs` + `dev/render_ab.js` measure them (interleaved A/B, isolated pass costs, stills).
- `src/drift/reflect.js` (car probe, planar reflections) and `src/drift/fx/` (smoke, exhaust, skids, dust, weather) plug into it.
- Water (`[water]`, `src/drift/fx/puddles.js`): live on every map whose road draws puddles (road `uWet` > 0.01: the lot,
  Harbor Yard, Highland, Karst). Full-resolution drops and torn sheet in the main scene, a faint mist on the FX stage, a GPU
  water field round the car (bow wave, rings, rain rings, wet tire tracks that evaporate), per-tire wetness (`wet`, `film`)
  and grip (`veh.wetGrip[i]`, `waterGrip()`: 0.65-0.74 of dry in 1.5-9 mm of standing water, partial hydroplaning from
  ~42 km/h to full at the NASA speed, 94 km/h at 32 psi, floor 0.22; up to -10% on a tire still wet after; dry roads never touch it), wet skid traces (`skids.wet`) and the splash sound (`audio.setWater`).
  `node dev/water_run.mjs harbor,lot <outDir> <port>` drives through the deepest puddles and logs grip and wetness.
- Plants and the car (`[trample]`, `src/drift/fx/trample.js`): grass, ferns, shrubs, heather and sage bend away from the
  car's outline and lie flattened (a little darker) where a wheel ran off the tarmac, standing back up over ~10-25 s; a
  brushed shrub thrashes. A 256 px trail texture over 64 m round the car plus an oriented-box test in the vegetation vertex
  shader (`trampleInject`; scatter keys opt in with `fx.trample`). `DW_SCRIPT=./trample_drive.js node dev/water_run.mjs <maps>
  <outDir> <port>` drives through the densest roadside plants and grabs each frame with the interaction on and off.

## Audio: `src/drift/audio.js`

`DriftAudio` provides:
- **Engine synthesis.** One cycle oscillator per exhaust bank, with formants and per-car `VOICES`. Recorded loops and samples
  for some cars come from `CAR_SMP` and `public/drift/audio/`. Tires, wind, road and ambience beds are per map.
- **Music.** `MUSIC_LISTS` has the playlists for `menu`, `garage` and one per map id; the circuits are silent by design. Each
  song has its loop points. `SONG_DB` holds per-song dB trims from loudness measurement.
- **UI sfx.** `play('ui' | 'uiSelect' | 'uiBack' | 'uiTick' | ...)`. `uiTick` is the mechanical tick when changing cars in the garage.

## Garage, menus and the intro

- **`garage.js`**: the 3D showroom with its own scene, swapped into the renderer while the garage page is open. The map stays loaded underneath.
- **`ui/menus.js`**: title, main menu, garage (car select), car grid with class tabs (`CLASS_ORDER`), map select, pause,
  results, settings, phone pairing and the loading card. A `[data-nav]` focus model is shared by keyboard, gamepad and touch.
- **`ui/intro.js`**: the title drop. After PRESS ANY KEY (which also unlocks audio), the first downbeat of the menu song
  (`hitOffset`/`bpm` in `MUSIC_LISTS.menu`) triggers the punch-in, flash and streak, and the logo and menu swoop in.
  `syncMusicHit()` is the single place the visual hit is tied to the music.

## Career (`[career]`)

- **`career.js`**: data and pure functions. `CAR_PRICE` (rough market values), the `PARTS` catalog by slot (`SLOTS`,
  `CATS`; each part has `ok(carInfo)` for which cars it fits), `modSpec()` (parts -> the mods object for
  `cars.js buildSpec(car, mods)`), `voiceMod()` (parts -> `audio.setCar({ mod })`), `looks()` (parts -> `carmods.js`),
  the paint shop (`FINISHES`, `PALETTE`, `paintCost`), payouts (`driftPay`, `lapPay`, `LAP_TARGETS`) and the `Career`
  save wrapper. Save: `settings.mode` ('career' | 'creative'), `save.career` { money, owned, car, cars: { id: { mods,
  parts, paint, paints } } }, `save.creative` { cars } (kept apart so toggling never touches career progress). An old
  save starts in career with the 180SX and $5,000 plus one payout for every personal best it already had.
- **`cars.js buildSpec(car, mods)`**: parts change only the real-spec inputs (manifest power / torque / boost curve /
  redline / mass, `CAR_REAL` compound / diff / angle kit) and relative trims in two hooks (`grip`, `post`). The stock
  drag and gear ratios are kept, so more power means a higher top speed. Rigs: `DW_MODS=s13:turboL+tSemi node dev/rate.mjs`.
- **`carmods.js`**: ride height (capped by the measured gap over each tire), wings / lip / skirts / diffuser fitted to
  the body's own contours, rim finish, exhaust tips. `game.dress(model, car)` runs before a car is compiled.
- **`audio.js modVoice()`**: exhaust gain and rasp, crackle, intake, cam lope, turbo whistle and blow-off, blower whine.
  `dev/modsound.js` measures it offline. [sfx] A fitted turbo has one whistle (the recorded compressor line pitched onto
  the synth's `wf`, rising with boost, lower for a bigger turbo) and on a lift a recorded compressor-surge flutter
  (`flutter_0*.ogg`) chopped at 22 -> 11 Hz next to a quieter blow-off; a fitted blower adds a harmonic + air-noise whine
  linear in rpm; an open pipe adds rasp (+2.5 dB at 1.2 kHz), a 110 Hz pipe boom and louder, lower pops. Levels:
  `SC_FIT`, `SC_X`, `FIT_TW`, `FLUTTER_LVL`. [scwhine] A fitted blower is detected by `mod.induction === 'sc'` (career.js
  `voiceMod` sets it from the part's `fx.kit 'sc'` / blower voice, never from a part id), and then the turbo voice is off
  (never both). Roots / twin-screw (default, `mod.blower` 'screw'): lobe-pass whine at `SCW.mult` (11.6) x crank rev/s
  with 2nd-5th partials and gear-mesh noise, brighter with load, softer but present off throttle; centrifugal
  (`blower: 'centri'`): a turbine whistle at 36 x crank, rising with rpm². Level `SCW.on` / `SCW.off`. In-game check:
  `node dev/sc_trace.mjs <car> <part|none> <out> [port] [chase|hood] [map]` (muted; logs the blower nodes, records the
  mix before the mute gain) and `tools/audio/sc_lines.py` (how far the whine stands over the mix). Listening set: `node dev/modsound_render.mjs <dir> <label>` (muted headless,
  writes WAVs + metrics, `fiPull` = forced-induction layers vs the engine), then `tools/audio/spec_sheet.py` (spectrograms).
- **Exhaust levels** [exhaust]: `career.js exhaustOf(installed)` reads the build's `exhaust` (a level name, or the id of the
  part in the exhaust slot; a part can declare `fx.exhaust`) as 'stock' | 'catback' | 'ti' | 'straight', and `EXHAUST`
  gives each its voice (gain dB, raw rasp, crackle / pops, deep low end, titanium ring, straight-pipe edge). audio.js keeps
  the engine's own recording dry and adds: rasp EQ, a 110 Hz pipe boom, two narrow metallic resonances for titanium, a
  parallel saturation "rasp" layer (high-passed, so only the grit is added; driven harder near the redline on a straight
  pipe: `EXH`). Listening set: `FN=renderExh node dev/modsound_render.mjs <dir> <label>`.
- **Pops and crackle** [pops]: `POP_POLICY` per class (stock / burble / tuned / race; none for EVs and the diesel).
  Overrun pops only after a hard lift (throttle > 0.7 within 0.35 s, then closed, at the class's minimum revs) that wins
  the class's roll, for a short window, then a cooldown; never on part throttle. The class is the higher of the car's
  factory one (`FACTORY_POPS`: burble maps such as the M4 / GT500, aftermarket builds, race cars, anti-lag) and the
  build's (`voiceMod` popClass: an ECU tune or cat-back / titanium 'tuned', a straight pipe 'race', a part's
  `fx.popClass`). The game's flame + bang asks `audio.popAllow('shift' | 'lift')`. Rates: `FN=renderPops`.
- **`ui/shop.js`**: money chip, buying cars, MOD SHOP, PAINT SHOP, TUNING, results earnings, Settings → GAME MODE.
- **Engine swaps** (`career.js SWAPS`): SR20DET, K24, 1JZ-GTE, 13B-REW, LS3, 2JZ-GTE, RB26DETT, 20B-REW, each with book
  figures, its torque curve, dressed weight (the difference moves the weight split) and the voice of a car that has that
  engine (`game.voiceFor`: the audio id becomes the donor's, e.g. `kaiju` for the 2JZ). `infoFor()` re-reads what fits
  after a swap; `Career.install(.., I)` takes off parts that no longer fit (they stay owned).
- **Tuning** (`career.js TUNES`, saved per car as `cars[id].tune`): final drive and gear spacing (final-drive part),
  boost (ECU on a turbo engine), LSD lock / preload (LSD), camber / toe / ride / springs (coilovers), steering lock
  (angle kit), brake bias (brakes), tire pressures. Camber, toe and pressure are small grip / steer-rate factors (the
  planar tire model has no camber or toe of its own). Rigs: `DW_TUNE=r32:boost=1.2;camberF=-6`.
- **Sound preview**: `game.previewRev(inst)` plays `career.js revCurve` (3.4 s) on a click only; `dev/modsound.js runSwap`
  renders it offline. **Economy**: `node dev/economy.mjs` (time to the first parts, a $40k car, an R35, an F40).

## Online

- **`leaderboard.js`** + **`leaderboard.config.js`**: `top(mapId, n)` and `submit(...)`. With `supabaseUrl` and
  `supabaseAnonKey` filled in, it uses Supabase REST. Otherwise it uses the shared object on `api.restful-api.dev` (currently
  live), and with no config at all it keeps a per-device board. Names pass through `namefilter.js`. See `docs/LEADERBOARD_SETUP.md`.
- `mp.js` runs lobbies over public MQTT brokers. `remote.js` and `pad.js` are the phone controller; `server/relay.js` is the local relay.

## Cars on screen

- **`carmodel.js`**: loads `public/drift/cars/<id>/car.glb` and upgrades materials for IBL (clear-coat paint, glass,
  chrome, lamps). It also handles `setPaint`, lights, plates (`addPlates` from manifest `plates`), warm-car caching
  (`preloadCar`, `trimCars`) and damage (`cardamage.js`, `carbeams.js`). Per-car material switches in the manifest:
  `materials` (overrides by name), `split` (move faces in a box to another role), `roleMap`, `paintBands` (two-tone /
  stripe boxes drawn by the paint shader), `tailAmber` (how much amber tail texels light with the reds), `tailLens`.
- **`carpaint.js`**: paint as data. `paintParams(color, finish)` turns a color and a finish (solid, metallic, pearl, candy,
  satin, matte; aliases such as gloss, frozen, "matte metallic") into the clear-coated paint's parameters, and
  `applyPaint` puts them on a material. A loaded car calls it from `setPaint(hex, finish)` or
  `setPaint({ color, finish, metal, second })`.
- **`driver.js`** + **`driverfit.js`**: the downloaded racer figure, used as is, with its helmet on in every car. It is seated
  and posed per car from `DRIVER_FIT` (seat crease, backrest angle, wheel center, radius and rake, pedal point) and then baked
  to a static mesh. (The `driver.js` header still says the helmet is only for the formula car; commit `2cfd587` put it on in every car.)

## Roadside physics

- **`propphys.js`**: movable props as rigid bodies (water barriers, tire stacks, cones, Sakura closure boards). Bodies are
  planar until hit, then fly and tumble in 3D and settle.
- **`impacts.js`**: what the car does to the roadside. Breakaway posts fold, light poles fall, and solids resist.
