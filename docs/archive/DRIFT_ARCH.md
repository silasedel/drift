> **Historical.** Superseded by [ARCHITECTURE.md](ARCHITECTURE.md); kept for its original contracts. Start from the [README](../README.md).

# DRIFT WORLD — drift game: shared contracts

A photoreal drifting game (Three.js r0.187, Vite, ES modules, plain DOM UI). Entry: `index.html` → `src/drift/main.js`.
The older flight game lives on at `flight.html` (`src/main.js`) and shares `src/core`, `src/run`, `src/game/link.js`.
Cars and textures come from the user's own game "Southline" at
`/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline` (READ-ONLY: copy out of it, never write into it).

Player brief (verbatim priorities): real car models, pick the best 5, stats (control, speed, acceleration…) that
actually apply; PRIORITISE PHOTO-REAL GRAPHICS; 5 maps (practice, easy, medium, hard, extreme); points; really
realistic exhaust and tyre-smoke physics and graphics; phone as controller with a handbrake; super detailed and polished.

## Conventions
- Metres, kilograms, seconds, radians. Y up.
- **Car local frame:** forward = **−Z**, right = +X, up = +Y. Origin on the ground under the midpoint between the
  axles; y = 0 is the tyre contact plane.
- Wheel order everywhere: `[FL, FR, RL, RR]`.
- Maps (each a different biome, re-using the flight game's terrain engine and its five looks):
  `lot` — PRACTICE, a floodlit waterfront lot in the neon megacity at night;
  `valley` — EASY, the sunset river valley (autumn forest, cliffs, river);
  `heights` — MEDIUM, a snowy alpine pass in clear daylight;
  `redrock` — HARD, a red sandstone desert canyon;
  `ring` — EXTREME, a road in the trench of an orbital station (metal walls both sides, space sky).
- No network downloads. Everything comes from the Southline library, this repo, or is generated in code.
  Optional user-supplied art goes in `public/drift/art/` (see `docs/archive/DRIFT_CHATGPT_PROMPTS.md`); always fall back
  gracefully when a file is missing.

## Working rules for agents
- Own only the files your brief names. Don't edit `src/core`, `src/run`, `vite.config.js`, `package.json`.
- A Vite dev server runs at http://localhost:5173 (project root = web root). Don't restart it, don't run `vite build`.
- **The app window is closed, so normal screenshots fail and requestAnimationFrame does not run.** Review visually
  like this: make a standalone preview page under `dev/` that renders ONE frame synchronously on demand
  (`renderer.render(...)` inside a function you call from `mcp__Claude_Browser__javascript_tool`), then save the
  frame through the dev server and look at the file:
  ```js
  // in the page, right after rendering (same task, before any await):
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
  c.getContext('2d').drawImage(renderer.domElement, 0, 0, c.width, c.height);
  await fetch('/__shot?name=myshot', { method: 'POST', body: c.toDataURL('image/jpeg', 0.85) });
  ```
  → file appears at `dev/shots/myshot.jpg`; open it with the Read tool. Use your own browser tab
  (`tabs_create`, pass its tabId everywhere; never touch other tabs; never call preview_start/preview_stop).
  Background-tab timers are throttled to ~1/s: don't wait with setTimeout, drive everything explicitly.
- **Never play sound while testing** (keep AudioContext suspended / muted).
- Run `node --check` on your JS. Report concisely: API as built, deviations, weak spots. Don't paste code.

## Contracts

### Cars — `public/drift/cars/`, `src/drift/carmodel.js`
`public/drift/cars/manifest.json`:
```json
{ "cars": [ { "id": "s15", "name": "display name", "class": "coupe", "source": "Southline path", "credit": "author/licence from CREDITS.md",
  "resembles": "what real car it reads as", "tris": 180000,
  "dims": { "length": 4.5, "width": 1.8, "height": 1.3, "wheelbase": 2.6, "trackF": 1.5, "trackR": 1.5, "wheelRadius": 0.33, "wheelWidth": 0.24 },
  "wheels": [[x,y,z],[x,y,z],[x,y,z],[x,y,z]],
  "exhausts": [[x,y,z]], "headlights": [[x,y,z],[x,y,z]], "taillights": [[x,y,z],[x,y,z]],
  "spec": { "drivetrain": "RWD", "powerKW": 184, "torqueNm": 275, "massKg": 1240, "redline": 7200, "cylinders": 4, "turbo": true, "engine": "i4" } } ] }
```
`src/drift/carmodel.js`:
```js
export async function listCars()                       // → manifest.cars
export async function loadCar(id, { paint } = {})      // → CarModel
// CarModel = {
//   root: THREE.Group,            // place/rotate this (car frame as above)
//   body: THREE.Object3D,         // everything sprung (shell, glass, lights): game applies pitch/roll/heave here
//   wheels: [Object3D x4],        // spin about local X (rotation.x)
//   steer: [Object3D x2],         // front-wheel steering pivots: rotation.y
//   hubs: [Object3D x4],          // suspension travel: position.y offset
//   dims, exhausts: Vector3[], headlights: Vector3[], taillights: Vector3[],   // car-local
//   setPaint(hex), setLights({ head, brake, reverse }),   // brake 0..1; emissive materials/sprites
//   dispose() }
```
Materials must be photoreal under image-based lighting: clear-coated metallic paint, real glass (dark tinted,
reflective, see-through), chrome, rubber, emissive lamps. `scene.environment` is set by the game.

### Environment assets — `public/drift/tex/`, `public/drift/props/`, `src/drift/assets.js`
```js
export async function loadTexSet(name, { repeat = 1, aniso = 8 } = {})  // → { map, normalMap, armMap } (AO/rough/metal packed R/G/B), RepeatWrapping
// names (at least): asphalt, asphalt_worn, asphalt_patch, concrete, curb, grass, grass_dry, dirt, gravel, sand, rock, rock_red, snow?, metal_rail, rust
export async function loadProp(name)       // → { scene: Object3D (clone per use via .clone()), size: Vector3, tris }
export function listProps()                // → names + sizes from public/drift/props/manifest.json
export async function loadSky(mapId)       // → { texture (equirect, sRGB) } or null when no panorama exists (public/drift/art/sky_<map>.jpg)
```

### FX — `src/drift/fx/smoke.js`, `exhaust.js`, `skid.js`
```js
const smoke = new TireSmoke(scene, { max: 5000 });
smoke.setEnvironment({ sunDir, sunColor, ambient, wind /*Vector3 m/s*/, groundY: (x, z) => y, night: 0..1 });
smoke.emit(pos, vel, amount /*0..1*/, { tint } = {});   // per slipping wheel, each physics step
smoke.setLight(i /*0..3*/, pos, color, range);           // head/tail lamps that light the smoke at night (range 0 = off)
smoke.update(dt, camera); smoke.clear();
const ex = new ExhaustFX(scene);
ex.attach(carRoot, tipsLocal /*Vector3[]*/);
ex.update(dt, { rpm01, throttle, load, speed, limiter, cold /*0..1 visible vapour*/ }, camera);
ex.pop(intensity);                                       // afterfire: flame burst + sparks + light flash
const skids = new SkidMarks(scene, { max: 6000 });
skids.mark(wheelIndex, pos, normal, width, intensity /*0..1*/, heading /*rad*/);  // every physics step while a tyre slides
skids.lift(wheelIndex);                                  // ends the current strip
skids.clear();
```

### Audio — `src/drift/audio.js`
```js
const audio = new DriftAudio(); audio.init() /* after a user gesture */; audio.setMuted(b); audio.setVolumes({ master, engine, tires, sfx });
audio.setCar({ engine: 'i4'|'i6'|'v6'|'v8'|'rotary'|'v10'|'v12'|'flat6', cylinders, idle, redline, turbo });
audio.update(dt, { rpm, throttle, load, speed, slip: [fl, fr, rl, rr] /*0..1*/, surface: 'road'|'grass'|'gravel'|'sand', limiter, boost /*0..1*/, inside });
audio.play('shift'|'pop'|'crash'|'scrape'|'cone'|'ui'|'uiSelect'|'uiBack'|'count'|'go'|'bank'|'combo'|'fail', { intensity });
audio.suspend(b);
```

### UI — `src/drift/ui/hud.js`, `menus.js`, `style.css`, `touch.js`; phone controller `src/drift/pad.js`
```js
const hud = new DriftHUD(uiRoot); hud.show(b); hud.reset();
hud.update(d, dt);
// d: speed (km/h or mph already converted), unit 'KM/H'|'MPH', rpm01 (0..1 of redline), gear ('R','N','1'..'6'), limiter bool,
//    throttle, brake, handbrake (0..1), steer (-1..1),
//    angle (deg, signed, body slip), drifting bool, grade ('', 'GOOD', 'GREAT', 'INSANE'),
//    score (banked int), chain (unbanked int), mult (1..), chainT (0..1 until the chain drops),
//    progress (0..1) | null for practice, time (s), best (int|null), targets { bronze, silver, gold },
//    offRoad bool, wrongWay bool, touch bool
hud.popup(text, kind)      // kind: 'bank' | 'link' | 'clip' | 'wall' | 'speed' | 'fail' | 'info'
hud.countdown(text); hud.banner(title, sub); hud.toast(title, sub, dur); hud.setWarning(text | null);
```
Game object used by Menus (`new Menus(uiRoot, game)`); the game calls `menus.loading(on, msg, tip, progress)`,
`menus.showTitle()`, `menus.showMain()`, `menus.showPause()`, `menus.showResults(results)`, `menus.hideAll()`:
```js
game.state            // 'boot' | 'title' | 'menu' | 'loading' | 'countdown' | 'play' | 'paused' | 'results'
game.cars()           // [{ id, name, class, resembles, drivetrain, stats: { speed, accel, control, drift, braking } (each 0..10),
                      //    real: { hp, kg, topKmh, zeroTo100 }, paints: [hex...] }]
game.maps()           // [{ id, name, sub, difficulty: 'PRACTICE'|'EASY'|'MEDIUM'|'HARD'|'EXTREME', lengthKm, corners, best: { score, stars } | null, targets: { bronze, silver, gold } }]
game.save             // { car, paint, map, bests: { [mapId]: { score, stars, time } }, settings }
game.settings         // { quality 'auto'|'low'|'medium'|'high'|'ultra', transmission 'auto'|'manual', steerAssist 0..1, camera 'chase'|'hood'|'far',
                      //   units 'kmh'|'mph', master, engine, tires, sfx, gyroSens, shake, smoke 'low'|'high' }
game.selectCar(id); game.setPaint(hex);       // update the save and the 3D showroom car behind the menus
game.showroom(on)                             // true while car-select is open: the game shows the selected car on a slow turntable
game.start(mapId)     // async → loading → countdown → play
game.restart(); game.pause(); game.resume(); game.toMenu(); game.applySettings(); game.saveSoon();
game.results          // { map, mapName, car, score, best, isBest, stars (0..3), targets, time, longestChain, bestAngle, topSpeedKmh, hits, drifts }
game.audio.play(name) // UI sounds
game.input            // .enableGyro() → Promise<bool>, .calibrate(), .mode ('keys'|'gamepad'|'touch'|'gyro'|'remote')
game.remote           // phone link host: .available, .kind ('ws'|'room'), .code, .connected, .padUrl(), .on(fn)  (same idea as src/game/remote.js)
game.isTouch; game.halt()
```
Touch layer for playing ON a phone (`src/drift/ui/touch.js`): `new TouchDrive(uiRoot, input)`; `show(b, { gyro })`.
It writes `input.touch = { steer (-1..1, only when not gyro), throttle 0..1, brake 0..1, handbrake bool }` and calls
`input.trigger('shiftUp'|'shiftDown'|'camera'|'pause'|'reset')`.

Phone controller (`src/drift/pad.js`, loaded when the URL has `?pad=CODE`): uses `probeTransport`/`openLink` from
`src/game/link.js` exactly like `src/controller/pad.js` does. It streams
`link.setState({ st, th, br, hb, seq })` (steer −1..1 from tilting the phone like a wheel, throttle 0..1, brake 0..1,
handbrake 0/1) and sends events `link.send({ t: 'ev', e: 'up'|'down'|'cam'|'pause'|'reset' })`. The game streams back
`{ spd, gear, rpm01, score, mult, slip }` (use `slip` for haptic rumble).

### Game-side modules (lead): `src/drift/game.js`, `vehicle.js`, `cars.js`, `road.js`, `world.js`, `maps.js`, `input.js`, `remote.js`, `scoring.js`
