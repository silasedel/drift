# DRIFT WORLD

A drifting game for your browser. Six real car models, five maps, a physics model where the handbrake, the
clutch kick and the throttle all matter, tire smoke and exhaust that behave like the real thing, and your
phone as the steering wheel, pedals and handbrake.

## Play

Double-click **`Play Drift World.command`** (first run installs what it needs), or:

```bash
npm install
npm run play
```

- **On this computer:** http://localhost:8080
- **Phone as the controller:** in the game choose **CONNECT PHONE** and scan the QR code (same Wi-Fi).
  Your phone warns about the self-signed certificate; tap *Show details → visit this website*. HTTPS is
  what lets the phone's tilt sensor work.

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

Points build while the car is sliding: more angle and more speed score faster. A slide that changes direction
without straightening up is a **link** and raises the multiplier. Brushing a wall with the rear bumper scores a
**wall tap**; holding it close is a **wall ride**. Straighten up cleanly to **bank** the chain. Hit a wall hard,
spin, or leave the road and the chain is lost. Each map has bronze, silver and gold targets.

Steering assist (Settings) adds countersteer for you. Turn it down as you improve.

## Cars

| Car | Character |
|---|---|
| Kaido Kite TR | Light turbo four. Forgiving: easy to start a slide, easy to catch |
| Dixon Sledge '70 | Big-block classic on tall sidewalls. Huge lazy drifts |
| Harlan Brawler GT | Modern V8 muscle. Long slides on the throttle |
| Kessler Sturm RS | Rear-engined flat-six, 9000 rpm. Precise or punishing |
| Corsa Veloce '87 | Wide-body twin-turbo V8. All the boost at once |
| Valdr Skoll | 1600 hp hypercar. The fastest and the hardest to tame |

The garage bars (speed, acceleration, control, drift, braking) are computed from the same numbers the physics
uses: power, weight, weight split, tire grip, gearing and aero.

## Maps

| Map | Difficulty | What it is |
|---|---|---|
| The Lot | Practice | Rain-wet harbor pad at night: cones, containers, tire walls, no clock pressure |
| Skyreach Valley | Easy | Wide sweepers along a river at golden hour |
| The Heights | Medium | Snowy alpine descent with real hairpins |
| Red Rock | Hard | Desert switchbacks and slot canyons lined with concrete |
| The Ring | Extreme | Hairpins across a space-station hull, steel both sides |

## Your art

Images in `public/drift/art/` are picked up automatically by name (logo, title, loading screens, skies,
horizon backdrops, phone-controller parts, medals, banners, optional `plant_*.png` cut-outs). The prompts that
made them are in `docs/DRIFT_CHATGPT_PROMPTS.md`. Replace a file and rebuild to change the look.

## Project layout

- `src/drift/` — the game: `vehicle.js` (physics), `cars.js` (specs and ratings), `road.js`, `maps.js`,
  `world.js` + `dress.js` + `backdrop.js` (scenery), `scoring.js`, `fx/` (smoke, exhaust, skid marks),
  `audio.js`, `ui/` (HUD, menus, touch), `pad.js` (phone controller)
- `src/run/`, `src/core/` — shared engine: terrain, sky, atmosphere, renderer
- `public/drift/` — cars, textures, props, art
- `server.js` — local server with the phone relay
- `docs/DRIFT_ARCH.md` — how the pieces fit together

## Credits

Car and prop models come from your own Southline library and the two car packs you supplied; several have no
license recorded (listed under Credits in the game and in `public/drift/props/manifest.json`). Check those before
sharing the game publicly. Poly Haven textures and rocks are CC0.
