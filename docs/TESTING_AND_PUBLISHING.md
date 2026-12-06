# Testing and publishing

## Build

```bash
npm run build          # vite build -> dist/ (index.html and flight.html; base './' so it works under /drift/)
npm run dev            # dev server on :5173, hmr off (several tools may drive the page; reload by hand)
npx vite preview --outDir <dir> --port 5195    # serve a build for the smoke suite
```

`vite.config.js` also adds a dev-only `POST /__shot?name=x` endpoint, which saves a data-URL frame to `dev/shots/x.jpg`.
Preview pages and QA helpers live in `dev/` (`dev/qa/qa.js`, `dev/garage_shots.js`, `dev/*.html`).

## Physics checks (no browser)

Run the Node rigs in `dev/`; see [PHYSICS.md](PHYSICS.md). They are fast and silent and need nothing but `node`.

## Collision ("hitbox") audit (`dev/hitbox/`)

What is drawn against what the car collides with, per map. The page-side audit (`audit.js`) ray casts every visible opaque
mesh (three-mesh-bvh, instanced meshes per instance) and compares it with the collision geometry: the road's barrier lines,
`level.solids`, the prop bodies and terrain too steep to climb. The runner takes the headless lock itself, runs muted and
writes the full JSON to `dev/shots/hitbox/<map>_<mode>.json`. It needs the dev server on its port and `playwright-core`.

```bash
npx vite --port 5187 --host 127.0.0.1 &                              # any port; pass it with --port
node dev/hitbox/run.mjs <map|all> edges,solids,objects --port=5187   # the static audit (about 30 s a map)
node dev/hitbox/run.mjs <map> probes --port=5187                     # the driving probes (slow: a few minutes a map)
node dev/hitbox/run.mjs <map> view --opt=at:<s>:<t>:<size>+... --opt=side:true   # top-down stills with the colliders drawn on
node dev/hitbox/run.mjs lot carplan && node dev/hitbox/carplan_write.mjs        # re-measure the cars' plan outlines (new cars)
node dev/hitbox/wallrig.mjs --cars=s13,chaser --kinds=concrete,guardrail      # Node: wall impacts per car and barrier kind
node dev/hitbox/plan.mjs 'valley:scrapes:at=640:1:12:60' 'redrock:ride,ground' --port=5187   # several runs, own options each, one lock
node dev/hitbox/spots.mjs valley,coast                                        # Node: straight stretches with a drawn barrier (scrape spots)
node dev/hitbox/gantries.mjs                                                  # Node: the start / finish gantries' legs against the barrier line
```

| Mode | Reports |
|---|---|
| `inventory` | Mesh classes kept as solid or skipped (and why), solids and props by kind: a first look at a new map |
| `edges` | Every 2 m, both sides, level rays at 0.3 / 0.6 / 0.95 m: `ghost` runs (drawn inside the drivable corridor with no collider: you drive through it), `invisible` runs (a rail or solid with nothing drawn within 0.3 m), `railGap` (how far each barrier kind's drawn face stands behind its collision line; ~0 is right) |
| `solids` | Every hard solid within reach: rays from its centre at bumper height, drawn surface against collider edge (a pole with no model, a box bigger or smaller than its model, a solid under a deck) |
| `objects` | Every drawn instance inside the corridor that reaches body height (0.2-1.1 m): is its footprint covered by a collider? Grouped by mesh name |
| `probes` | Driving: the car thrown at the edge every 25 m (35 deg / 80 km/h, 70 deg / 50 km/h, 12 deg / 120 km/h) with the full game step: `through`, `fell`, `launch`, `tip`, `snag`, `stuck` |
| `scrapes` | `--opt=at:<s>:<side>:<deg>:<kmh>+...`: the car slid into the barrier, then the marks it left: the share of each mark's points on the drawn barrier face (`onSurface`, 1.0 is right), points past the contact path, the height band, and close-ups (`dev/shots/scrape_<map>_<n>{close,start,along}.jpg`) |
| `ride` | The car driven down the course in three lanes (`--opt=kmh:110`), steering itself: where it left the ground (`air`), was jolted with nothing to hit (`jolt`), slowed hard without braking (`drag`), or had a wheel on a non-road surface in its lane (`surf`) |
| `ground` | The physics' ground against the drawn ground across the drivable corridor: `sink` (drawn above it: the wheels sink in), `float`, `none` (nothing drawn under it) |
| `view` | Top-down stills (`dev/shots/hitbox_<map>_*.jpg`): rails yellow, hard solids red, breakaway solids orange, props cyan, terrain walls magenta |

For a new map: run `edges,solids,objects`, read `ghostTop`, `invisibleTop`, `byWhat` and `byName`, look at the worst spots with
`view`, then fix at the right layer (the barrier kind in `road.js`, the map's solids in its dress file) and run it again.

## Respawn (`dev/respawn/`)

Off the course, the car goes back on the center line 10 m before the last point it was on the course (`src/drift/respawn.js`).

```bash
node dev/respawn/node.mjs                              # Node, every map, every 4 m: 10 m back, center line, wheels on the surface, level, lap fold
node dev/respawn/run.mjs all --port=5187 [--n=24]      # browser (takes the headless lock, muted): off into a void, sideways, into a wall, R key
```

The browser rig drives the real game step on each map at even points and the hard places (tight corners, banking, grades,
stacked sections, bridges, tunnels, holes, the start/finish line) and checks each respawn and the 2 s after it (no second
respawn, no lap or score gained). Full rows go to `dev/shots/respawn/<map>.json`.

## Headless smoke suite (`dev/smoke/`)

| Script | Checks |
|---|---|
| `smoke.mjs [mapIds]` | Every map loads to countdown or play. Writes `shot_<id>.jpg` and prints `ERRORS <n>`. With `SMOKE_RES=<file>` it also records which files each map's load requested (for `dev/preload_check.mjs`) |
| `garage3.mjs` | Garage page, 12 car changes. Prints `showroom true` and `garage errors <n>` |
| `nextmusic.mjs` | Menu song, then the map song through results and NEXT MAP |
| `gate2.mjs [patch] [urlSuffix]` | The PRESS ANY KEY gate and the intro hit timing against the music |
| `grid.mjs` | The car grid page and its thumbnails |
| `../walltap_test.mjs [maps] --port N` | `[tap]` wall contacts on each map (rear kisses, hard tail hits, nose hits, side swipe and scrape, a wall ride): one verdict each, the HUD label to match. `--node` runs the same cases in Node (no browser) |

The rules:
- **Always muted.** Pages open with `?mute` and Chromium launches with `--mute-audio`. `nextmusic.mjs` and `gate2.mjs` leave out
  `?mute` because they inspect the music state, so `--mute-audio` is what keeps them silent. Never test with sound on.
- **Only one headless Chromium at a time**, machine-wide, because several agents share the GPU. Take the lock first:
  ```bash
  until mkdir /tmp/dw_headless.lock 2>/dev/null; do sleep 0.3; done
  trap 'rmdir /tmp/dw_headless.lock' EXIT
  ```
- The scripts import `playwright-core`, which is **not** in `package.json` or the repo's `node_modules` (on this Mac it
  only exists inside the global `playwright` 1.58.2, which ESM imports can't reach). Before the first run, install it with
  `npm i --no-save playwright-core@1.58.2` in the repo root. Its Chromium is already in `~/Library/Caches/ms-playwright`;
  otherwise run `npx playwright-core install chromium-headless-shell`. The scripts expect the game at `http://localhost:5195`. `smoke.mjs` and `garage3.mjs` take another port with
  `--port N` or the `PORT` environment variable (several agents can each serve their own build:
  `PORT=5488 node dev/smoke/smoke.mjs sakura` or `node dev/smoke/smoke.mjs --port 5488 sakura`).
- Screenshots land in the current folder. Run the scripts from a scratch folder, or delete the `.jpg` files afterwards.

Example run against a fresh build:

```bash
npx vite build --outDir /tmp/dw_out && (npx vite preview --outDir /tmp/dw_out --port 5195 --strictPort &)
until mkdir /tmp/dw_headless.lock 2>/dev/null; do sleep 0.3; done
node dev/smoke/smoke.mjs; node dev/smoke/garage3.mjs
rmdir /tmp/dw_headless.lock
```

## Publish (GitHub Pages)

The live site is https://silasedel.github.io/drift/, served from the `gh-pages` branch of https://github.com/silasedel/drift.git.
The project rule is to publish after each big change.

`dev/smoke/publish.sh` does the whole flow (`dev/smoke/publish.sh test` stops after the tests):

1. It builds `main` HEAD in a **clean folder**, a separate clone at `/tmp/dwbuild` (one-time setup:
   `git clone https://github.com/silasedel/drift.git /tmp/dwbuild && cd /tmp/dwbuild && npm ci`). This keeps other agents'
   uncommitted edits in the working tree out of the build.
2. It serves that build on port 5195 and runs `smoke.mjs`, `garage3.mjs`, `nextmusic.mjs` and `gate2.mjs` under the headless
   lock. It aborts unless the output has `ERRORS 0`, `showroom true` and `garage errors 0`. Then `dev/preload_check.mjs`
   compares what each map loaded in that smoke run with `public/drift/preload.json` (the background download's per-map lists,
   `[preload2]`) and fixes a stale list in the build being deployed; it prints one `PRELOAD ok` / `PRELOAD fixed ...` line
   and never fails the release. `node dev/preload_manifest.mjs --port <p>` (muted headless, under the lock, ~7 min) rewrites
   the repo copy completely.
3. It runs **`git push origin <HEAD>:main`**.
4. It copies the build into a fresh folder, adds **`.nojekyll`** (so GitHub serves files that start with `_`), commits it as a
   new `gh-pages` root and **force-pushes** it.
5. It **polls the live page** every 10 s (up to 10 min) until the new `index-<hash>.js` name shows up in
   `https://silasedel.github.io/drift/`.
6. It replaces the repo's local `dist/` with the published build, so `server.js` serves what is live.

Players with the old version cached should **press Cmd+Shift+R** (Ctrl+Shift+R on Windows/Linux) to reload. Mention this
when you announce a deploy.
