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

## The end of a drift (why it used to swing into the other side)

`dev/exitswing.mjs` traces a drift exit the way a player does it (keys and stick; countersteer let go, unwound, or held
until the car is straight and let go after a 0.2 s reaction; gas kept, eased or lifted) and logs, every 25 ms, rear and
body slip, yaw rate, wheel angle, input, both axles' lateral forces and their yaw accelerations, and the slide damper's
(`--trace`; `vehicle.dbg` holds them when a rig sets it).

What the trace showed (S13, 65 km/h, 35 deg, countersteer key held until straight): the rears stay on their sliding
plateau (-7.9 kN) from 34 deg down to ~5 deg of rear slip and turn the car back out at ~240 deg/s^2; that part is the tires
and is right. At ~20 deg of rear slip the wheel then wound from -24 to -35 deg in 50 ms **with no change of input**: the
countersteer law (`vehicle.js [cnt]`: in a slide the input sets the wheels against the front axle's path, the hands and the
front wheels' self-aligning torque pointing them down the slide) handed over to the plain rack at a fixed 15-22 deg of rear
slip, where the rears were still at ~3x their peak slip, fully sliding. Below it the held countersteer meant the
grip-limited opposite lock of a gripping car (the front path plus 1.6x the fronts' peak slip), so the fronts swung from
-1 to +11 kN, added ~280 deg/s^2 the other way and the car came out at ~105 deg/s of yaw, 5-10 deg of rear slip the other
way (the GT500 into a drift the other way), its path swinging 20-30 deg past straight. Tire relaxation (longer is worse:
0.4 m gave 46 deg of swing on the GT500), the peak shape, the slide damper and the steering rate move it by little.

The fix keeps the law in charge for as long as the slide physically lasts: **while the car rotates back out of the slide,
the law reaches down to this car's rear peak slip angle** (`slipPeakA x rearPeakK`, ~6 deg on a street radial: in charge
from 1.25x, out by 0.5x; `cntGateOut`, `cntFromOut`, `cntFromWOut` in `cars.js`). Growing slides, holds and quick changes of
direction (the car still turning into the old way) keep the old hand-over. A deliberate flick keeps it too, so feints still
swing the car: a stick in its last 20% (the catch zone) or, on the all-or-nothing keys, a countersteer key held with the gas
lifted (the lift-and-flick). Nothing adds force or yaw; the change is only what a held input means to the rack.

On the keys the intent shows over time (`vehicle.js [lift2]`). A countersteer key that was **already down when the gas came
off** (held for at least `cntKeyHoldT`, 0.25 s) is a driver holding the wheel steady through the end of the drift while the
caster self-centers it down the slide, so the slide's mapping carries on to the rear regrip as on the gas. A countersteer
press that comes **with or after** the lift (a fresh press, a re-press, a press after a tap of the other key) is the
lift-and-flick and keeps the old hand-over. When the slide's mapping lets go at the end of a slide it does so over the
steering system's time constant (`rackTau`, 0.05 s), not in one step. Check with `dev/exitswing.mjs` (`kk:` = the keys
drift with the countersteer key held, its exits and scripted feints) and `node dev/realrig.mjs switch --dev=keys`.

## Off the road (`vehicle.js SOFT`, `rollover.js`)

**Loose ground in absolute terms.** Grass, dirt / gravel, sand and snow carry a road tire's real friction and rolling
resistance (`SOFT`: mu, crr, crrV per m/s, the share of the peak a sliding tire keeps, and the soil's plowing), not a share
of the game's tarmac grip, which is scaled up ~2x for steering (as a share, grass came out at ~1 g of absolute friction: a car
braked on it as on tarmac and held a 35 deg dirt slope on its brakes). The tarmac steering boosts (`midGrip`, the high-speed
bite, `lowFront`) do not apply there; load sensitivity does. References: peak friction dry grass 0.4-0.55, gravel and dry
dirt 0.55-0.7, sand 0.4-0.5, packed snow 0.2-0.35; rolling resistance gravel / unpaved 0.02-0.06, turf 0.06-0.10 (long grass
~0.15), loose sand 0.15-0.3, snow 0.03-0.05. A stopped car stays put on a slope only while the slope is under its rolling
resistance (free) or its friction (braked), so it rolls back down a grass bank and slides down one steeper than ~27 deg.

**Plowing.** A tire sliding sideways over loose ground pushes a berm of soil: `plow x (v - 2)^2` of its load past 2 m/s of
sideways slip (at most 2x). Rolling straight it is nothing; sliding sideways it slows the car hard and loads the leading side.

**Rollover.** `rollover.js` adds the degree of freedom the planar model leaves out: the body rolling about one side's tire
contact line, from the overturning and restoring moments (center of mass height, track, roll inertia about the line), the
ground rolling under the car (a ridge crossed at an angle lifts one side when the ground falls away faster than gravity),
and curb trips (a side's wheels sliding sideways into a step a tire cannot roll up, 12 cm: the rim stops that side, the
impulse spins the body). The tires can overturn the car only with what a real tire has on that ground (tarmac ~1 g, under
every car's static stability factor of 1.2-1.7, so no car rolls on flat tarmac on its tires alone; the game's extra tarmac
grip never lifts a wheel); soil plowing and trips are not capped. Past `atan(track / 2 cgH)` the car goes over and becomes a
rigid box (its mass and inertia, eight corners on the ground with sliding friction) that tumbles and comes to rest; still
for 1 s (6 s at most) the game puts it back on the course (`respawn.js`). Check with `node dev/offroad.mjs`.

**Height and pitch** (`game.js axleAir`, terrain maps without a jump model of their own): the body on its two axles, the
height under its center of mass and its pitch (with the pitch inertia of a box of the car's length), under gravity, each
axle held out of the ground by a contact that can only push. Over a crest the ground falls away under an axle faster than
gravity can follow and the tires go light or leave it; off a ledge the front axle goes first and the body pivots nose-down
about the rear axle under its own weight, then flies at the pitch rate it left with and lands on the axle that meets the
ground first (or, past ~57 deg off the ground, on its nose or tail, and goes over). An axle in the air has no grip. Check in
the built game with `dev/ledgecheck.mjs` (ledges, `--bumps` for off-road crests; a frame sequence per run) and
`dev/roadair.mjs` (normal laps: the axles stay on the road).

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
| `node dev/exitswing.mjs run [--trace]` | The end of a drift the way a player does it: overshoot, yaw the other way, path swing, flicks; full trace |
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
