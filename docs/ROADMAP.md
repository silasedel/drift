# Roadmap: state, open items and known issues

Last updated Dec 4, 2026. This is the first file to read when picking the project up. Then read `CONVENTIONS.md` (the
standing rules) and `TESTING_AND_PUBLISHING.md` (how to test and deploy). `docs/archive/REQUESTS.md` is an older full audit
of every request (Dec 3). Many of its items are done now, so check the code and `git log` before acting on one.

## State at handoff

`main` is clean, and everything on it is published to https://silasedel.github.io/drift/. The last work round (Dec 4)
delivered:

- **Scoring** (`src/drift/scoring.js`, `af1c8bb`):
  - Points = drift time × speed × angle tier. Normal is 14–35° (×1), GOOD is 35–62° (×1.5) and INSANE is 62°+ (×2.5). The
    multipliers are never shown.
  - A drift banks 1.0 s after it ends.
  - The only named ×2 multipliers are TRANSITION (a direction change inside one drift), DOCK DRIFT and DAM DRIFT. They stack.
  - Flat bonuses come from outside the scorer: LOOP BRIDGE, the Sakura switchback tiers and PERFECT/CLEAN landings (Volcano
    Island fissure jump, Night City Broken Joint gap).
  - Wall taps count only for rear-corner or rear-edge contact.
- **HUD** (`27f2719`, `24d60f0`):
  - The drift score and bar sit under the angle gauge, which has an INSANE band at its edge.
  - The popups are small.
  - The lobby badge is hidden unless you are really in a lobby.
- **Volcano Island:** the Chasm is now a corner (18 m pit, lanes bent out around it, 3.6 m at the outside).
- **Night City:**
  - The Broken Joint gap is 42 m, and its landings are scored.
  - Floodlights light the START gantry.
  - No palm grows through the viaduct.
- **Sakura Pass:**
  - The dam is reworked: a viewpoint pull-off, a 1 m drop onto a curved, barrier-less arch crest, and a 1 m drop off it.
  - The reservoir sits only in its basin, over a dirt bed with no trees under the water. The waves are bigger, and the water
    is real: you splash, sink and reset.
  - Akabashi red arch bridge on the early straight.
  - Switchback combo links across the legs.
  - Real guardrails at the start.
  - Blue arrow boards cut from 241 to 77, plus 9 yellow curve diamonds at the hardest corners.
  - Distant mountains meet the shore.
  - An organic town.
  - The broken half-shell boulder scans are gone, here and on Pacific Coast.
  - The end of the course has been lifted out of the sea and has a sea wall.

## Known issues / follow-ups

- **THE RING** (`[ring2]`, Dec 5) is rebuilt as a HARD 9.7 km lap once round the inside of a ring station (R = 1200 m),
  drawn bent onto the cylinder (`src/drift/ringbend.js`). Open items: its medal targets are only partly calibrated (the rig's
  bots finish few runs of a lap this long); TAA and motion blur do not know about the ring's own turn under the camera
  (about 1 px per frame of error on the far side at 200 km/h); the planet is a painted impostor; small props use flat-frame
  distance culling. A new shader material is bent only if its vertex shader ends in `gl_Position = projectionMatrix * ...`
  (`patchMaterial` in ringbend.js), and the sky and anything marked `userData.noBend` are left flat on purpose.
- **Medal targets may need re-tuning** after the scoring rebuild. The rate constant was estimated, because the drift bot no
  longer finishes every map. Play each map and adjust `targets` in `src/drift/maps.js`.
- **The Sakura course grades changed** (`b41eb49`: the Loop Bridge is 5% instead of 6%, and the run to the finish is level).
  The course length is unchanged at 9,632 m.
- **Performance on laptop tiers** (Dec 5 `[perf]`): all 18 maps measured on medium and mhigh at 1280x720 and 1600x900, the
  safety nets checked, and the changes, in [PERF.md](PERF.md). Heaviest relative to Skyreach Valley: Night City, Karst Peaks,
  Sakura Pass, The Lot; Vineyard and THE RING are the draw-call heavy ones. Open items per map are listed there.
- **Leaderboard backend.** The live board is the shared object on `api.restful-api.dev`, which allows only about 50 requests a
  day per IP. Moving to Supabase needs the owner to sign in and create the project; see `docs/LEADERBOARD_SETUP.md`.
  Use only the anon key (see CONVENTIONS.md).
- **The Sakura Pass 29° grass bank:** a stopped car can still stay put on it *across* the slope (Dec 5 `[hitbox]` check: across
  a 29° grass bank a car creeps 0.3 m in 4 s, nose-down it rolls away at 30+ km/h). That is the tires' grass grip (road.js
  `GRIP.grass` 0.6, about 0.66 against tan 29° = 0.55): real for dry grass, so it was left. Lower `GRIP.grass` only as a
  measured physics change if the user wants it to slide.
- **Volcano Island cliff "float":** reported, but not reproduced. See `airStep` in `game.js`.
- **Branch `wip/stab-gpu-recovery`:** untested WebGL context-loss recovery (`recoverGPU()`), plus trimming the garage's warm
  cars before a map loads. Test it with `WEBGL_lose_context`, then merge it or delete it. It is not on `main`.
- **Night City:** road-side plants and furniture now collide where drawn (Dec 5 `[hitbox]`: palms, street trees, lamp posts,
  hydrants, bins, barricades, Jersey rows, cones; the curbs meet the tires). Visual clipping of plants into buildings was not
  audited.

- **Drift exit tuning** (`9027c7f`): the slide damper fades out over about 10–20° of rear slip while the angle is falling. If the
  end of a drift still feels sticky, raise `slideDampOutA` toward 0.22. The cost: shallow holds die (the R35 settles at about
  20° instead of 26°, and the S15's keyboard handbrake-tap drift drops out). Check with `dev/exitend.mjs`, `dev/exitrig.mjs`
  and `dev/countersteer.mjs`.
- **Bridges** (`16ec26b`): their edges are walls now (`road.wallLine`, `road.deckEdge`), so you can no longer fall off the
  island jetty or the trestles. The island's 10 cm concrete lip along ordinary road edges can still be hopped at speed.
  Test with `dev/brgtest.js`.
- **Sakura dam** (`cfbaa35`): beside one end of the crest, on the reservoir side, there is a dark cut-out in the water surface.
  Near that same end, a crawling car can roll onto the real rock beside the crest. Test with `dev/damtest.js`, run through
  `dev/run_page.mjs`.

- **Karst Peaks** (`[karst]`, Dec 5): new EXTREME map, 7.98 km (`maps_karst.js`, `dress_karst.js`, `karst_*.js`,
  `looks_karst.js`; cloud bands in `src/run/atmos.js`, env.bands; `road.drains`). Open items: the massif's steepest
  height-field faces still stretch the rock texture where no column stands in front of them; mid-distance columns are
  still smoother than real Zhangjiajie towers; medal targets from the drift rig (6 of 16 bot runs finish); only one HD
  Southline plant processed (the fern; the jungle tree's scale needs a look, the banyan / moss sets are .blend only). No song.
  Checks: `dev/brgtest.js` (karst branch), `dev/karst_cutcheck.mjs` (rock in the road's clearance), stills and GPU timing
  with `dev/karst_shots.mjs` (KARST_Q=medium loads the map at that tier), plan view `dev/karst_plan.mjs` + `.py`.
- **Mount Koora Circuit** (`[outback]`, Dec 5): the third circuit (Australian mountain circuit, `maps_outback.js`,
  `dress_outback.js`). Medal targets are scaled from the drift bot's ratio against Skyreach; `lapRef` (reference lap
  times for lap-paid circuits) is estimated from the tidy-driver rig. Gum trees are procedural (`bl_gum_trees.py`): a
  real scanned eucalypt would look better close up if one turns up.
  Refinement (Dec 5): a massif with drops beside the climb and descent, a summit and an escarpment over the top
  (terrain.js side.flanks / side.peaks / rough channel), irregular woodland (dress.js F.patch, N.treeScale, N.lean, N.stag),
  camps, spinifex. Not done from the review: painted run-off, crowds, a footbridge on the top section.
- **Hitboxes** (Dec 5, `[hitbox]`): audit any map with `node dev/hitbox/run.mjs <map> edges,solids,objects,probes` (see
  TESTING_AND_PUBLISHING.md). Known audit noise: island fissure / chasm rubble (decor in the crack, under 10 cm on the
  shoulders), Night City's Broken Joint debris, Sakura's tunnel aprons and portal faces, probes that leave an open edge
  (Sakura, island cliffs: `tip`, `launch`, `through` there are falls by design). The island jetty's walkway can be driven
  onto and a car can stop dead against its outer wheel guard at 35°.
- **Older-map polish** (Dec 5, `[polishU]`): The Lot, Airfield, Harbor Yard and Night City. Look-dev with
  `node dev/polishu.mjs <maps> <outDir> [--views=..] [--perf] [--profile] [--cost] [--beams=1] [--eval=file]` (fixed
  viewpoints in `dev/polishu_views.js`, per-group GPU cost in `dev/polishu_cost.js`). Pass 2 fixed the head-lamp beam
  cloud (`carbeams.js`), dressed Harbor Yard's yard, added Night City street detail (`city_street.js`) and cut The Lot's
  medium cost (no moonlight shadow map below 2048, `env.shadowMinSize`). Left open: Night City is still ~10-11 ms on
  medium on an M-series Pro (fragment-bound: the district 2.2 ms, street props 2.0, library buildings 1.7, the hidden
  terrain clipmap 1.6, the lamp pool 1.2 at 16 ms total under load; next steps: a lighter clipmap under the city once
  checked against the sidewalk drops, cheaper district facades, fewer lamp-pool fixtures per cell); the big library
  facades' baked daytime textures still read flat at night (they need re-textured glass / panel atlases).

## Not built yet (the user's ideas)

- More Sakura Pass features: a torii gate run, a snow-shed tunnel and a lantern section.

## Career (branch `[career]`, Dec 5)

Built: money, car prices, parts and paint, Career / Creative. See ARCHITECTURE.md → Career. Follow-ups:
- **Tune the economy by playing.** Drift maps pay $0.15 per point × EASY 1 / MEDIUM 1.25 / HARD 1.5 / EXTREME 2,
  plus 25% for a new personal best; circuits pay per timed lap ($200 / bronze $450 / silver $800 / gold $1,300 against
  `LAP_TARGETS` in `career.js`, from `dev/laptime.mjs`). Prices are in `CAR_PRICE` and `PARTS`.
- The visible parts (wing, lip, skirts, diffuser) are procedural and fitted to each body by a vertex scan
  (`carmods.js`). Check them car by car; a car whose body already has a wing is in `WINGED` (no wing offered).
- Wheels change finish only (no new rim models yet; the Southline library has one usable rim, Rim 1).
- Multiplayer ghosts show other players' cars stock (parts and paint are not sent).
- Leaderboards stay per map and record the car id, not its parts (a modded car can top a board).

## Older open items (verify first)

- ~~The F40's tail lenses look glazed.~~ Done (`[carlook]`: its amber indicators no longer light as running lamps, `tailAmber: 0`).
- ~~The starter car's white front bumper should be body color.~~ Done (`[carlook]`: the white blocks were the AE86's turn and corner lamps, now amber lenses; the bumper is black like the real car's). Its two-tone line keeps the source's ragged triangle edge.
- The user hasn't approved the menu song.
- The crash sound plays every sample to its full length, with no fade-out.
