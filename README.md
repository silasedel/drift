# DRIFT WORLD

A photoreal drifting game for the browser, built with Three.js and Vite. It has 52 real cars (real names, no logos or
badges) and 13 maps, from practice pads and two circuits up to the extreme touge and volcano roads. One shared,
realistic vehicle model is fed each car's real hardware. Scoring rewards carrying speed sideways through new ground.
Music, procedural engine audio, an online leaderboard, lobbies, and a phone that can act as the steering wheel round it out.

**Play it:** https://silasedel.github.io/drift/ (deployed from the `gh-pages` branch of
https://github.com/silasedel/drift.git). After a new deploy, players may need **Cmd+Shift+R** (Ctrl+Shift+R on
Windows/Linux) to get the new build.

## Quick start

```bash
npm install
npm run dev            # Vite dev server, http://localhost:5173 (hmr is off on purpose: reload by hand)
```

Built game with the local server (phone controller relay, LAN HTTPS, optional Cloudflare tunnel):

```bash
npm run play           # = vite build && node server.js
npm start              # node server.js, serves ./dist (build first)
```

`server.js` serves `dist/` on http://localhost:8080 (`PORT=` to change it) and https on 8443 (`HTTPS_PORT=`).
`NO_TUNNEL=1` keeps it off the internet. On a Mac, double-click **`Play Drift World.command`**. It installs if needed,
builds, starts the server and opens Chrome with anti-throttling flags. `DW_PLAIN=1` opens your default browser instead.

Useful URL flags: `?mute` (silent from the first frame, for tests), `?dev` (no auto-pause, muted, fast loads),
`?gate` / `?nogate` (force the PRESS ANY KEY gate on or off).

## Repo map

| Path | What it is |
|---|---|
| `src/drift/` | The game: loop and states (`game.js`), physics (`vehicle.js`), cars (`cars.js`, `carspecs.js`), maps (`maps.js`, `road.js`, `world.js`, `dress_*.js`, `island_*.js`, `sakura_*.js`), audio, garage, leaderboard, multiplayer, FX (`fx/`) |
| `src/drift/ui/` | Plain-DOM UI: menus, title intro, HUD, touch pedals, leaderboard UI, styles |
| `src/core/` | Shared engine: renderer and quality tiers (`renderer.js`), photoreal post pipeline (`photoreal.js`), materials, textures, noise |
| `src/run/` | Shared world engine from the older flight game: level, GPU-baked terrain, atmosphere, water, scatter, track |
| `src/main.js`, `src/game/`, `src/ui/`, `src/world/`, `src/controller/` | The older canyon-flying game (`flight.html`); `src/game/link.js` is shared with the phone controller |
| `public/drift/` | Game assets: `cars/` (GLBs, `manifest.json`, thumbnails), `props/`, `tex/`, `art/`, `audio/`, `driver/`, `garage/` |
| `dev/` | Node physics rigs (`rate.mjs`, `feelrig.mjs`, ...), preview pages, QA helpers; `dev/smoke/` holds the headless smoke suite and `publish.sh` |
| `tools/` | Asset pipeline (Blender and Python): `cars/`, `env/` (props, textures), `audio/` (music prep), `driver/` |
| `docs/` | Documentation (below), plus `car_specs.json`, the researched real-car specs the physics reads |
| `source-models/` | The user's licensed source downloads (cars, props). **Gitignored** |
| `server/` | `relay.js` (phone-controller relay, `/api/info`) and `cert.js` (self-signed cert for LAN HTTPS) |
| `dist/` | Build output served by `server.js`. **Gitignored** |
| `dist_prev/`, `dist_stable/`, `dist_next/`, `dist_broken/` | Old or spare builds kept by hand. **Gitignored** |
| `.cert/` | Generated local HTTPS certificate. **Gitignored** |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): module map of `src/`, and conventions such as units and the car frame
- [docs/PHYSICS.md](docs/PHYSICS.md): the physics philosophy, per-car hardware, ratings, dev rigs, recent history
- [docs/CONTENT.md](docs/CONTENT.md): adding a car, a map, a song or props
- [docs/TESTING_AND_PUBLISHING.md](docs/TESTING_AND_PUBLISHING.md): build, muted headless smoke tests, deploy to GitHub Pages
- [docs/CONVENTIONS.md](docs/CONVENTIONS.md): the project's standing rules (read this before changing anything)
- [docs/ROADMAP.md](docs/ROADMAP.md): open items and known issues
- [docs/LEADERBOARD_SETUP.md](docs/LEADERBOARD_SETUP.md): moving the leaderboard to Supabase
- [docs/archive/REQUESTS.md](docs/archive/REQUESTS.md): audit of every user request (as of Dec 3)
- `docs/archive/`: historical notes, kept for reference only (`DRIFT_ARCH`, `OVERNIGHT_LOG`, `WAVE2_BRIEF`, `LEVEL_PLAN`,
  `PROGRESSION_PLAN`, `CHATGPT_PROMPTS`, `DRIFT_CHATGPT_PROMPTS`). They may be out of date: trust the code and `git log` first.

## Controls

| | Keyboard | Gamepad | Phone |
|---|---|---|---|
| Steer | A / D or Left / Right | Left stick | Tilt like a wheel, or drag the wheel |
| Throttle | W or Up | RT | Gas pedal |
| Brake / reverse | S or Down | LT | Brake pedal |
| Handbrake | Space | A or RB | Handbrake lever |
| Clutch kick | Shift | LB | (none) |
| Shift up / down (manual) | E / Q (or X / Z) | B / X | UP / DOWN |
| Camera | C | Y | CAM |
| Reset to track | R | Back | RESET |
| Pause | Esc or P | Start | PAUSE |

## Credits

Model and asset sources are listed in `CREDITS.md` and `public/credits.txt` (there is no credits screen in the game).
All downloaded models are the user's licensed downloads.
