# Physics

## Philosophy

There is **one shared vehicle model** (`src/drift/vehicle.js`). Cars differ only through their real mechanical numbers,
which reach the model from three places:

- `docs/car_specs.json` holds the researched real specs, with sources. `node dev/carspecs.mjs` compiles it into
  `src/drift/carspecs.js` (`CAR_REAL`).
- `src/drift/cars.js` `buildSpec()` combines the manifest `spec` (power, torque, mass, gearbox, torque curve) with `CAR_REAL`.
- `src/drift/cars.js` `TUNE` holds per-car trims for what the spec sheets do not give (grip factors, steering rate, spool,
  yaw inertia, low-speed rear grip `midGripR`, ...).

The user's rules for any physics change:

- **Realistic only, no artificial helpers.** Nothing may add force or yaw to the body. Driver aids may only move controls
  a person has (the steering self-aligning, an eased throttle). A helper that was added (`d272543`) was reverted (`652a253`).
- **Small changes.** Change one thing, measure it, and say the before and after numbers in the commit.
- **Never loosen the rears on normal throttle, braking or shifting.** A car must stay planted when you simply drive it.
  Check this with the `grip`, `shift` and `brake` tests of `dev/feelrig.mjs` and with `dev/brakedrift.mjs`.
- Drift builds must keep their feel: after any change, `dev/rate.mjs` hold and spread for the drift builds should be unchanged.

## Where each car's feel comes from (real hardware)

- **Differentials** (`CAR_REAL.diff` mapped through `DIFF` in `cars.js`): open, viscous, Torsen, preloaded Torsen (`torsenP`, T-2R
  type), clutch, `lsdNN` (NN% lock), 2-way, active, `activeLock` (BMW Active M Diff), and `motors` (one motor per wheel). A stock
  viscous or Torsen loses drive to an unloaded inside wheel. The drift builds run a clutch-type 2-way.
- **AWD** (`ctr`, `ctrF`): ATTESA E-TS (R32/R33/R34/R35), viscous/DCCD couplings and Haldex take their real base split. EVs use
  one motor per axle or wheel. The Ioniq 5 N runs a 50:50 split.
- **Steering lock and turning circle** (`CAR_REAL.tc`, the published curb-to-curb circle in meters): `cars.js` sets the
  turning lock (`steerLock`) that drives the car's real circle in this model (`lockForCircle`; the model scrubs at full
  lock, so it is a few degrees past the rack). Opposite lock in a slide keeps the rack's real angle (`rackLock`) or the
  angle kit's. Check with `node dev/turncircle.mjs run` after a tire-model change (`TC_SCRUB` may move).
- **Angle kits** (`CAR_REAL.kit`, degrees): only the drift builds can countersteer past a stock rack. These are `ae86, s14,
  s14rb, missile, spindle, fc3s, markii, laurel, gr86`, plus `TUNE.driftGeo` on the `chaser` and `hoonicorn`. The `s13` is the
  career starter, a stock street car (stock rack, a 1.5-way clutch LSD): the angle kits and the 2-way are mod-shop parts. Stock geometry keeps
  less of the slide damper (`GEO_DAMP`: 0.75, or 0.5 with driven front wheels).
- **Tire compounds** (`cmp` through `TIRES` and `SLIDE_DAMP`): bias, old, summer, uhp, track, slick. Track tires and slicks peak
  hard and drop off sharply. Grip scales with tire width per kilo (`tireK`).
- **Yaw inertia** comes from the real mass layout (overhangs, engine position, EV battery) at real values (`9b4de24`).
- **Flags**: `noclutch` (automatic, DCT, PDK, EV: no clutch kick) and `electric` (motor torque, EV front motor at the front
  wheels' speed). `noAbs` cars lock up. GT3/GT4 race cars and the F1 have no handbrake.

## Ratings

The garage bars are **speed, accel, control, drift and braking**, each from 0.5 to 9.8, read from the `STATS` table in
`cars.js`. `dev/rate.mjs` measures every car the same way (launch, top speed, braking, skidpad, entries, holds, spins with a
driver reacting late) and prints new `STATS` lines. Drift is 3/4 measured and 1/4 real-world reputation. Re-run it after a
physics change that moves a car's feel, and paste the lines in. Garage order is the manifest order (see CONTENT.md).

## Dev rigs (Node, headless, no browser)

Run them from the repo root. Every rig takes `--cars=a,b`, and most take `--set=key:val` to try a spec value without editing
code. Read each file's header before relying on its numbers.

| Rig | What it measures |
|---|---|
| `node dev/rate.mjs [--cars=..] [--json=out.json]` | Garage ratings and the `STATS` lines for `cars.js` |
| `node dev/feelrig.mjs [grip power shift brake into hold exit free]` | Acceptance: planted grip plus drift that answers the countersteer |
| `node dev/exitrig.mjs [--exits=lift,ease,cnt] [--dev=pad,keys]` | The end of a drift, step by step (yaw, rear slip, overshoot) |
| `node dev/driftrig.mjs bench \| init \| hold \| exploit \| maps \| ...` | The base rig (Sim over the real Vehicle, Road and Scoring); the other rigs import it |
| `node dev/skidcal.mjs` | Each car's grip against its real skidpad figure |
| `node dev/brakedrift.mjs held \| entry` | What the brake does to a drift |
| `node dev/countersteer.mjs run` | The user's countersteer test: a 35 deg drift plus a constant countersteer |
| `node dev/realrig.mjs all` | Closed-loop "hands" on pad and keys: entries, holds, transitions |
| `node dev/character.mjs run`, `dev/sideways.mjs` | How each car drifts (start, hold, power, lift), with the bot on real maps |
| `node dev/gripturn.mjs run`, `tightturn.mjs`, `hsradius.mjs`, `turnin.mjs`, `repeat.mjs` | Grip cornering: radius, lateral g, consistency |
| `node dev/turncircle.mjs run [--cars=..] [--dev=key\|pad]` | Turning circle at walking pace (vs real) and the full-input radius at 30 / 60 / 100 km/h |
| `node dev/cornercheck.mjs run`, `td_drive.mjs run` | Can the keyboard make each map's tightest corners; headless road tests on maps |
| `node dev/carspecs.mjs` | Rebuild `src/drift/carspecs.js` from `docs/car_specs.json` |

Typical loop: change a number, then run `node dev/feelrig.mjs --cars=s13,ae86,a90,gt500`, `node dev/exitrig.mjs` and
`node dev/rate.mjs`. Compare before and after, and put the numbers in the commit message.

## Recent history (`git log -- src/drift/vehicle.js src/drift/cars.js`)

- **`844c13d` is the base the user liked**: the Ioniq 5 N as a 2.2 t crossover, plus tire load sensitivity against each tire's
  nominal load, load-transfer rate from CG height, and the slide damper against real yaw inertia. After a detour
  (`8379564` removed the low-speed grip helpers, then `f78681d` and `3ceb5a5` brought in electronic parking brakes and per-car
  skidpad calibration), **`fab2bf9` put the physics back on 844c13d**. Everything since is a small, measured tweak on top of it.
- Steering: sharper held turns at speed (`2075c43`, the user's ask), then taps and turn-in returned to 844c13d (`445811c`).
  The held key winds on to the tire's best slip (`7b40757`).
- Slides build instead of snapping. The rears' past-peak fall-off went to 0.7x the fronts' (`ee50e6d`), was eased to 0.85x
  (`c2bb169`), and settled at **0.93x** (`df9decc`, "barely change it").
- Character from steering hardware: the full slide damper only on angle-kit cars (`627e97c`), with drift ratings re-measured (`1171930`).
- Brakes and handbrake: ABS keeps 90% of a cornering rear's grip (`a8a017f`); the handbrake torque went from 1.9x to 1.0x rear grip (`d153ab3`).
- Countersteer: the stick's countersteer curve fades in (`bec2b8a`). The exit helpers built after it are **all gone** in
  `64ca46b`, "no exit smoothing, all up to the driver". That commit removed the held-key "keep countersteering" mode (`81a0f44`,
  `8087246`), the pendulum swing (`55eed40`) and the key's wind-on state (`bec2b8a` / `d5e60ad`). The stick curve stays, because
  it is a stateless function of the stick's position.
- High-power RWD cars enter on the throttle again (`41dcfe7`, preloaded Torsen on the GT500 and LC 500). The rears get 5% more
  drive grip, and the GT500, A90, C6 and Viper `midGripR` went to 0.1 (`090d750`, "the rears let go a little too easily accelerating").
- Off-road slopes: a car left on steep ground slides down instead of sticking (`0990e1f`).

Physics work is ongoing. Check `git log -5 -- src/drift/vehicle.js` and `git diff` for uncommitted edits before you start.
