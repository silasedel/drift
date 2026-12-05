> **Historical.** This is a record from an earlier work session and may be out of date. Current docs start at the [README](../README.md).

# DRIFT WORLD — shared brief for builders (read this first)

**Wave 3 (current):** the user has now played it by hand on a Mac and on a phone. Their words: "This is actually really good... the graphics are overall good", "this one also looks insanely good". Everything below still applies. Their Mac is the same machine we test on and they may be playing while you work: keep exactly ONE browser tab, stop its game loop whenever you are not capturing (W.ready() does), and close it when done.

Browser drifting game: Three.js r0.187 + Vite, plain JS modules. Project root (paths have spaces, quote them):
`/Users/silasedel/Downloads/Apps_Games/Drift World` (THE PROJECT MOVED HERE: never edit the old scratch-workspace copy)

The user's standing demand, in their words: "piroitize photo real graphics", "the current plants look terrible, i want
PHOTOREAL", "have REALLY good atmosphere and shaders", "Don't stop until it is literally like photorealistic graphics",
"make it photorealistic and then like insanely good". Icons/UI art may be stylized; the 3D game must look like a photo.
Reference art for what each map should feel like: `public/drift/art/load_{lot,valley,heights,redrock,ring}.jpg`, `title.jpg`.
Look at the reference for your area before you start, and compare your captures against it honestly.

Read: `README.md` (what the game is), `docs/archive/DRIFT_ARCH.md` (module contracts; partly outdated, the code wins).

## What exists
- Six cars (`public/drift/cars`, `src/drift/carmodel.js`, physics `vehicle.js`, specs/ratings `cars.js`).
- Five maps (`src/drift/maps.js`): lot (wet night harbor pad), valley (golden-hour river canyon), heights (snowy alpine pass),
  redrock (desert), ring (space-station hull in hard sunlight). Shared engine in `src/run/` (terrain bake + clipmap, track,
  scatter instancing, atmosphere), `src/core/` (renderer, photoreal pipeline).
- Scenery: `world.js` (map build), `dress.js` (trees, grass cards, rocks, signs for the nature maps), `dress_lot.js`,
  `dress_ring.js`, `backdrop.js` (photo horizon strips), `ground.js` (terrain texture layers/tints), `road.js`.
- Rendering: `src/core/photoreal.js` (MSAA HDR, AO, haze, bloom, AgX), `src/drift/reflect.js` (car probe, wet-road mirror),
  `src/drift/looks.js` (per-map light/exposure), `src/run/atmos.js`, `src/run/level.js`.
- FX `src/drift/fx/` (smoke, exhaust, skid), audio `audio.js`, UI `src/drift/ui/`, phone pad `pad.js`.
- Asset libraries you may READ and convert from (never modify): the user's Southline library at
  `/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline` (Models/, public/assets/...). Converted assets live in
  `public/drift/{cars,props,tex,art}`. Old pipeline scripts: `tools/`. Blender is installed (see tools/ scripts for how it was called).

## Ownership (do not edit files outside your area; if you need a hook elsewhere, see "Shared files")
| Area | Files |
|---|---|
| Terrain and ground | `src/run/terrain.js`, `src/drift/ground.js`, `src/run/water.js`, `public/drift/tex/*`, `TEX_SETS` in `assets.js` |
| Nature dressing | `src/drift/dress.js`, `dress_util.js`, `src/run/scatter.js`, `public/drift/props/*`, `PROPS` table in `assets.js` |
| Lot set | `src/drift/dress_lot.js`, `SETUP.lot` in `backdrop.js` |
| Ring set | `src/drift/dress_ring.js`, `SETUP.ring` in `backdrop.js` |
| Cars (visual) | `src/drift/carmodel.js`, `public/drift/cars/*`, new `src/drift/carfx.js` |
| Handling and scoring | `src/drift/vehicle.js`, `cars.js`, `scoring.js`, `input.js`, camera code in `game.js` `updateCamera()` |
| Effects | `src/drift/fx/*` |
| Rendering | `src/core/renderer.js`, `photoreal.js`, `src/drift/reflect.js`, `looks.js`, `src/run/atmos.js`, `level.js`, sky, the surface shader in `road.js` |
| Interface | `src/drift/ui/*`, `pad.js` |
| Track design | track/road blocks in `src/drift/maps.js` (not `env`), road geometry (kerbs, barriers, markings layout) in `road.js` |
| Audio | `src/drift/audio.js` |
| Lead (me) | `game.js`, `world.js`, `main.js`, builds, final integration |

## Shared files
- Use the Edit tool only (never overwrite a whole file you do not own). Keep hooks minimal and mark them `// [yourtag]`.
- Other agents are editing at the same time. Re-read a file right before editing it. Never revert or "clean up" someone else's
  change; if something of theirs breaks you, work around it and tell me in your report.
- Do not run `vite build`, do not start or stop servers, do not touch `dist/`. Do not delete anything outside the project.

## Looking at the game (the app window is hidden: use exactly this)
- Dev server: http://localhost:5173 (already running from the new folder, hot reload is OFF: reload your tab yourself after you edit). The user plays the production build on http://localhost:8090; never touch dist/ or that server.
- Open your OWN tab (`mcp__Claude_Browser__tabs_create`, then `navigate` it). Never touch the tab named `seed` or another agent's tab.
- URL: `http://localhost:5173/?map=<lot|valley|heights|redrock|ring>&dev&car=<kite|sledge|brawler|sturm|veloce|skoll>`.
  `?dev` mutes audio and skips menus; ALWAYS use it. Never play sound. Without `map=` you get the title/menus (still muted with `?dev`).
- In the page: `const W = (await import('/dev/wave.js')).W; await W.ready();` then `W.at(s)`, `W.slide(s)`, `W.bot(secs)`,
  `await W.look(name, ...)`, `await W.shot(name)`: see the header of `dev/wave.js`. Shots land in `dev/shots/<name>.jpg`; Read them.
  Prefix every shot name with your tag. Keep each javascript call under ~20 s. `window.__game` is the game object.
- `mcp__Claude_Browser__computer` screenshots also work and include the HTML HUD/menus.
- `read_console_messages` can be huge: use `limit: 3` and `onlyErrors`.
- The GPU and browser are shared by a dozen agents: captures can be slow; retry rather than conclude something is broken.
- `node --check <file>` every JS file you touch. Make sure `?map=valley&dev` and `?map=lot&dev` still boot before you report.

## Standards
- American spelling in anything user-visible (tire, color, center).
- Performance matters: target 60 fps at 1440p on an Apple-silicon laptop at "high". Say what your additions cost
  (triangles, draw calls, texture memory, ms) and give cheaper paths for medium/low where relevant.
- No real brand names in user-visible text.
- Verify with captured frames (or measured numbers) and report only what you actually checked. Say plainly what still looks fake.

## Report (final message)
(a) what changed per file, (b) hooks you added or need from me, (c) cost, (d) the 3–6 best frame names to look at,
(e) what is still weak and why.
