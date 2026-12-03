# DRIFT WORLD

A drifting game for your browser. Nine real car models, six maps (two of them endless circuits), a physics model where the handbrake, the
clutch kick and the throttle all matter, tire smoke and exhaust that behave like the real thing, and your
phone as the steering wheel, pedals and handbrake.

## Play

**In your browser, nothing to install:** https://silasedel.github.io/drift-world/
(The phone-as-controller pairing needs the local server below; on the website you can still play on a phone with its touch controls.)

To run it yourself:

Double-click **`Play Drift World.command`** (first run installs what it needs), or:

```bash
npm install
npm run play
```

- **On this computer:** http://localhost:8080
- **Phone as the controller:** in the game choose **CONNECT PHONE** and scan the QR code. The phone can be on any
  network (cellular is fine): the server opens a temporary internet address for it through a Cloudflare quick tunnel
  (`brew install cloudflared` once). The address changes every run and stops when the server stops. Anyone with the
  link can open the game while it runs; start with `NO_TUNNEL=1 npm run play` to keep it local only.

The earlier canyon-flying game still lives at `/flight.html`.

## Controls

| | Keyboard | Gamepad | Phone |
|---|---|---|---|
| Steer | A / D or ← / → | Left stick | Tilt like a wheel, or drag the wheel |
| Throttle | W or ↑ | RT | Gas pedal |
| Brake / reverse | S or ↓ | LT | Brake pedal |
| **Handbrake** | **Space** | A or RB | Handbrake lever |
| Clutch kick | Shift | LB | — |
| Shift up / down (manual) | E / Q | B / X | UP / DOWN |
| Camera (chase, far, hood) | C | Y | CAM |
| Reset to track | R | Back | RESET |
| Pause | Esc or P | Start | PAUSE |

## How scoring works

Points build while the car is sliding: more angle and more speed score faster. A slide that carries the car through a
real direction change is a **link** and raises the multiplier. Brushing a wall with the tail scores a **wall tap**.
Straighten up cleanly to **bank** the chain. Hit a wall hard, spin, or leave the road and the chain is lost. Each map
has bronze, silver and gold targets; on the two circuits every lap is scored on its own and your best lap counts.

New to drifting? **The Lot** runs a short lesson the first time. Real drift cars use all three of these, and so does
the game: the **handbrake** (Space) to start or extend a slide, the **foot brake** to shift weight onto the front,
and a **clutch kick** (Shift) to break the rear tires loose. Steering assist (Settings) adds countersteer for you;
below 50% the throttle alone can also kick the tail out.

## Cars

| Car | Character |
|---|---|
| Dixon Roan '65 | Light 1960s V8 hardtop. Slow, playful, easy to throw around |
| Dixon Sledge '70 | Big-block classic on tall sidewalls. Huge lazy drifts |
| Kaido Kite TR | Light turbo four. Forgiving: the starter car |
| Corsa Lama '86 | Wide 1980s flat-12 grand tourer |
| Harlan Brawler GT | Modern V8 muscle. Long slides on the throttle |
| Corsa Veloce '87 | Wide-body twin-turbo V8. All the boost at once |
| Kessler Sturm RS | Rear-engined flat-six, 9000 rpm. Precise or punishing |
| Tauro Tempesta | V12 supercar, rear-drive here |
| Valdr Skoll | 1600 hp hypercar. The fastest and the hardest to tame |

The garage bars (speed, acceleration, control, drift, braking) are measured by driving each car's real physics at
load: launch, top speed, braking, skidpad, handbrake and power slides.

## Maps

| Map | Difficulty | What it is |
|---|---|---|
| The Lot | Practice | Rain-wet harbor pad at night: donut circles, figure-eight, slalom, gate loop, container alley |
| Skyreach Valley | Easy | 3.3 km of wide sweepers along a river through an autumn forest at sunset |
| The Heights | Medium | 2.9 km snowy alpine descent with seven hairpins |
| Red Rock | Hard | 3.7 km of desert switchbacks and slot canyons lined with concrete |
| The Ring | Extreme | 3.8 km endless loop across a space-station hull, steel walls both sides |
| Skyreach Circuit | Medium | 2.5 km endless race circuit: curbs, grass, tire walls, grandstands |

## Your art

Images in `public/drift/art/` are picked up automatically by name (logo, title, loading screens, skies,
horizon backdrops, phone-controller parts, medals, banners, optional `plant_*.png` cut-outs). Maps without their
own art borrow another map's. The prompts that
made them are in `docs/DRIFT_CHATGPT_PROMPTS.md`. Replace a file and rebuild to change the look.

## Project layout

- `src/drift/` — the game: `vehicle.js` (physics), `cars.js` (specs and measured ratings), `road.js`, `maps.js`,
  `world.js` + `dress*.js` + `ground.js` + `backdrop.js` (scenery), `looks.js` + `reflect.js` (lighting), `scoring.js`, `fx/` (smoke, exhaust, skid marks),
  `audio.js`, `ui/` (HUD, menus, touch), `pad.js` (phone controller)
- `src/run/`, `src/core/` — shared engine: terrain, sky, atmosphere, renderer and the photoreal pipeline
- `dev/` — test helpers (`wave.js` capture, `driftrig.mjs` physics rig, `trackcheck.js` layout checker)
- `tools/` — the scripts that converted the source models and textures
- `public/drift/` — cars, textures, props, art
- `server.js` — local server with the phone relay
- `docs/DRIFT_ARCH.md` — how the pieces fit together

## Credits

Car and prop models come from your own Southline library and the car packs you supplied, used under the licenses
you hold for them. Poly Haven textures and rocks are CC0. Per-asset sources are listed under Credits in the game
and in `public/drift/props/manifest.json`.
