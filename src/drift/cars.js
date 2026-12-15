// Turns a car's manifest entry (dimensions + real-world spec) into the full physics spec the Vehicle uses,
// and into the 0..10 garage ratings. The ratings are MEASURED: measure() drives the real Vehicle model through a short
// test programme (launch, top speed, braking, skidpad, handbrake and power slides on the default assist, and a
// raw-steering handbrake entry) and ratings() scores the results. Change a tire or a torque curve and the bars move with it.
// `node dev/driftrig.mjs ratings` prints the whole table.
import { Vehicle } from './vehicle.js';
import { CAR_REAL } from './carspecs.js';
// [specs] tire grip factor from width per kilo and compound, relative to the roster's mean (so the fleet's average grip,
// which the handling was tuned on, is unchanged; the cars spread around it)
const tireK = (R, wf) => { const kg = R.kg || 1400, perF = 2 * R.wF / (kg * wf), perR = 2 * R.wR / (kg * (1 - wf)); return (R.cmp === 'track' ? 1.05 : R.cmp === 'old' ? 0.95 : 1) * Math.pow(Math.sqrt(perF * perR), 0.15); };
const TIRE_MEAN = (() => { const v = Object.values(CAR_REAL).filter((R) => R.wF && R.wR && R.wf).map((R) => tireK(R, R.wf)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 1; })();
const G = 9.81, TAU = Math.PI * 2;
// [phys] the rear differential's real hardware (carspecs diff) -> [torque-bias ratio, the light wheel's floor share (clutch
// preload / viscous hump), preload Nm] for the LSD in vehicle.js. Lock % (lsdNN) -> TBR = (1 + L) / (1 - L). 'motors': one
// motor per wheel, no differential: each wheel gets half the axle's torque whatever the other does (vehicle.js diffMotors).
// A stock viscous (little lock until it heats) or Torsen (no preload) lets an unloaded inside wheel spin up and loses the
// drive in a slide; the drift builds (carspecs kit) run the scene's clutch-type 2-way instead.
// [pw] the 500 hp+ RWD cars (GT500, A90, C6 ZR1, Viper) keep only a little extra low-speed rear grip (TUNE midGripR 0.1, the
// rest 0.2): floored they break loose, as without traction control, but not at the first touch of throttle
const DIFF = { open: [1, 0, 0], visc: [1.6, 0.05, 20], torsen: [2.5, 0.04, 0], clutch: [3.5, 0.25, 150], '2way': [5, 0.3, 200], active: [4, 0.25, 150], activeLock: [8, 0.35, 250], torsenP: [2.5, 0.4, 150] };   // (torsenP: a preloaded Torsen, T-2R type: GT500, LC 500)   // (activeLock: BMW's Active M Differential, a clutch pack that locks 0-100%)
// [phys] tire compound -> [rear sliding share of peak, fall-off rate past the peak]: bias-ply and period radials let go slowly
// and keep more in a slide, track tires (Cup / Corsa / Trofeo / R888) and slicks peak hard and drop away (snappy). Street
// radials ('old', 'summer') are the base every drift car was tuned on.
const TIRES = { bias: [0.75, 0.6], old: [0.71, 0.9], summer: [0.71, 0.9], uhp: [0.7, 1.05], track: [0.67, 1.35], slick: [0.6, 2.4] };   // (slicks: a narrow peak and a cliff past it: they grip, then let go all at once)
// [phys] the slide damper (vehicle.js [hold]) stands for the tires' aligning torque and relaxation, which a planar model
// leaves out: tall soft sidewalls (bias-ply, period and street radials) steady a slide, stiff low-profile max-performance
// tires less, track tires and slicks hardly (they grip, then let go). As a torque it acts against the car's own yaw inertia
// (/ yawInertia / wheelbase^2, relative to an S13). A drift build runs street radials whatever the car left the factory on (kit cars count as 'summer').
// [char] the steering geometry's share of that steadying moment: a drift build (angle kit, high caster, drift-spec Ackermann:
// carspecs kit, or TUNE driftGeo) self-steers into the slide and keeps all of it; a stock road car (~4-6 deg of caster, its
// stock rack) about three quarters; with driven front wheels (AWD, an EV's front motor) the drive torque cancels part of the
// fronts' aligning moment again: about half. So a stock car is held only by its own chassis, diff and power, and each one lets
// go in its own way.
const GEO_DAMP = (S, RL) => (S.driftGeo || (RL && RL.kit) ? 1 : S.drivetrain === 'AWD' || S.electric ? 0.5 : 0.75);
const SLIDE_DAMP = { bias: 1.15, old: 1, summer: 1, uhp: 0.75, track: 0.55, slick: 0.4 };
// [phys] yaw inertia from how the mass is laid out, relative to the plain wheelbase / track formula of vehicle.js setSpec:
// body shell over its real length (overhangs), the engine lump where it sits (ahead of / behind the axles), the battery
// spread through the wheelbase on an EV, unsprung mass at the axles. Normalized so the drift chassis (S13, S14, S15, AE86,
// FC, FD) average 1; applied as ^0.6 on top of each car's TUNE yawInertia (a body kit's length is light, so not all of it).
function izShape(d, sp, R) {
  const wb = d.wheelbase || 2.6, tr = ((d.trackF || 1.55) + (d.trackR || 1.55)) / 2, wid = d.width || 1.8, xf = Math.min(wb / 2 + 1.0, d.front != null ? -d.front : (d.length || 4.5) / 2), xr = Math.max(-wb / 2 - 1.05, d.rear != null ? -d.rear : -(d.length || 4.5) / 2);   // (the shell's mass to ~1 m past each axle: a wide-body kit's long bumpers are light)
  const L0 = String(sp.layout || '').toLowerCase(), ev = !!sp.electric;
  const xe = ev ? 0 : R && R.eng === 'fm' ? wb / 2 - 0.55 : L0 === 'rear' ? -wb / 2 - 0.35 : L0 === 'mid' ? -wb / 2 + 0.65 : wb / 2 - 0.2;
  const parts = [[0.5, (xf + xr) / 2, xf - xr, wid], [ev ? 0 : 0.2, xe, 0.6, 0.6], [ev ? 0.25 : 0.05, 0, wb * 0.8, tr], [0.075, wb / 2, 0.3, tr], [0.075, -wb / 2, 0.3, tr], [0.1, 0, 0.8, 1]];
  const M = parts.reduce((a, q) => a + q[0], 0), xc = parts.reduce((a, q) => a + q[0] * q[1], 0) / M;
  return parts.reduce((a, q) => a + q[0] * ((q[2] ** 2 + q[3] ** 2) / 12 + (q[1] - xc) ** 2), 0) / M / (wb * wb * 0.3 + tr * tr * 0.12) / 0.6898;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// [tc] turning circle <-> lock. A real car with Ackermann steering and inner-wheel lock d turns its outer front tire on a
// circle of 2 (hypot(L / tan d + T, L) + tire/2) (curb to curb). The model steers both fronts to one angle and drives the
// rears on one shaft, and at full lock that scrub widens its circle to TC_SCRUB x the plain one-angle circle,
// 2 (hypot(L / tan d + T / 2, L) + tire/2) (dev/turncircle.mjs, 51 cars at 7 km/h: 1.166 +- 0.027). lockForCircle gives
// the model's lock that drives a given real circle, so every car turns as tight as its real counterpart at walking pace.
const TC_SCRUB = 1.166, TC_TIRE = 0.23;
const circleOf = (L, T, lockDeg) => 2 * (Math.hypot(L / Math.tan(lockDeg * Math.PI / 180) + T, L) + TC_TIRE / 2);
const lockForCircle = (L, T, D) => { const h = D / TC_SCRUB / 2 - TC_TIRE / 2, x = Math.sqrt(Math.max(h * h - L * L, 0.01)) - T / 2; return Math.atan2(L, Math.max(x, 0.05)); };
const map = (v, a, b, c, d) => c + (d - c) * clamp((v - a) / (b - a), 0, 1);

// per-car character overrides (keyed by manifest id); anything here wins over the derived defaults
export const TUNE = {
  // [car] drift icons added Dec 3 (starting points: tune by feel)
  missile: { rearGripK: 1.21, muF: 1.06, muR: 1.1, slipPeakA: 0.155, tireSlide: 0.9, steerLock: 0.657, steerRate: 6.6, driftLimit: 0.7, driveK: 0.95 },   // light wide-body turbo four: big lock, eager
  spindle: { muF: 1.1, muR: 1.14, slipPeakA: 0.14, steerLock: 0.592, steerRate: 6.4, yawInertia: 0.9, spool: 1.2 },          // rotary: featherweight, rotates fast, peaky
  ronin: { awd: 'attesa', awdRate: 9, awdMaxFront: 0.5,   /* [char] ATTESA E-TS Pro: up to 50:50, as on the R32 / R33 (was 0.35) */ muF: 1.08, muR: 1.1, slipPeakA: 0.15, steerLock: 0.577, yawInertia: 1.05, spool: 1.4, tireSlide: 0.9 },                          // twin-turbo six: stable, torquey
  kaiju: { muF: 1.06, muR: 1.15, slipPeakA: 0.15, steerLock: 0.585, yawInertia: 1.08, spool: 1.9 },                          // big single turbo: lazy, then a lot
  rival: { midGripR: 0.35, muF: 1.16, muR: 1.22, slipPeakA: 0.13, steerLock: 0.614, steerRate: 6, cdA: 0.74, clA: 0.8 },                     // race V8 coupe: sharp, grippy, linear
  // forgiving: progressive tires that break away early and gently, quick steering
  // 1980s flat-twelve wedge: long, wide-tailed and mid-engined, smooth power. Slow to rotate, slow to stop rotating: big stable arcs
  // modern muscle: torque everywhere, long wheelbase feel, heavy nose
  // rear engine, big wing, track tires: huge grip and traction, a sharp peak, and a tail that keeps swinging once it goes
  sturm: { midGripR: 0.45, absLatR: 0.8, lowFront: 0.35, assistDamp: 0.24, muF: 1.35, muR: 1.55, slipPeakA: 0.12, slideR: 0.8, tireFall: 1.5, brakeBias: 0.54, engBrakeK: 1.4, steerLock: 0.591, steerRate: 6.5, loadRate: 18, yawInertia: 1.08, cdA: 0.78, clA: 1.3, aeroBal: 0.22, cgH: 0.44, driftLimit: 0.6 },
  // 1980s twin-turbo: light, quick to rotate, nothing below the boost threshold and then all of it
  // [f40] no ABS (vehicle.js [abs]: brake hard while turning and the fronts lock and plow; the rears' brake keeps no share for the turn), strong engine braking, quick load
  // transfer and 3% less rear grip than the rest: a lift or a brake at the limit steps the tail out
  veloce: { noAbs: true, brakeForceK: 0.9, engBrakeK: 2.5, loadRate: 22, rearGripK: 1.13, muF: 1.08, muR: 1.17, slipPeakA: 0.135, steerLock: 0.533, steerRate: 6, spool: 1.5, boostLow: 0.4, boostAt: 0.4, boostBand: 0.18, boostExp: 1.7, cdA: 0.62, clA: 0.5, cgH: 0.4, yawInertia: 0.9, driftLimit: 0.6 },
  // modern V12 flagship: wide, heavy, sticky, and the power keeps building all the way to 8700
  tempesta: { assistDamp: 0.24, muF: 1.2, muR: 1.3, slipPeakA: 0.13, slideR: 0.85, steerLock: 0.562, yawInertia: 1.06, cdA: 0.74, clA: 2.1, aeroBal: 0.34, cgH: 0.42, torqueLow: 0.55, torquePeak: 0.66, powerPeak: 0.92, driftLimit: 0.62, driveK: 0.84 },
  // 1600 hp: downforce and sticky tires hide it until the turbos wake up
  // ---- [roster] the street cars added Dec 3 (real specs in the manifest; character here; checked with dev/driftrig.mjs + gripturn/swing/driftspeed/turnin)
  ae86: { muF: 1.0, muR: 1.07, slipPeakA: 0.16, tireSlide: 0.9, steerLock: 0.622, steerRate: 6.6, yawInertia: 0.95, cgH: 0.5, driveK: 0.96 },       // 940 kg on 185/60R14: little grip, nimble, a momentum car
  s13: { muF: 1.04, muR: 1.04, slipPeakA: 0.15, steerLock: 0.68, steerRate: 6.4, yawInertia: 0.9, boostLow: 0.6, driveK: 0.87, tireSlide: 0.92 },                                    // the benchmark: neutral, predictable once loose
  e30: { muF: 1.06, muR: 1.12, slipPeakA: 0.145, steerLock: 0.571, steerRate: 6.4, yawInertia: 0.92, cgH: 0.48 },                       // balanced, talkative, gentle slides
  fc3s: { muF: 1.04, muR: 1.1, slipPeakA: 0.15, steerLock: 0.626, steerRate: 6.3, yawInertia: 0.9 },                                    // near 50:50, progressive
  gr86: { muF: 1.05, muR: 1.03, slipPeakA: 0.15, steerLock: 0.591, steerRate: 6.5, yawInertia: 0.92, cgH: 0.44, tireSlide: 0.92 },                        // low CG, modest rear grip: playful
  brz: { muF: 1.06, muR: 1.14, slipPeakA: 0.145, steerLock: 0.591, steerRate: 6.4, yawInertia: 0.95, cgH: 0.44 },                        // tS: more rear grip, calmer at the limit
  s14: { muF: 1.05, muR: 1.05, slipPeakA: 0.15, steerLock: 0.675, steerRate: 6.3, yawInertia: 0.95, boostLow: 0.6, driveK: 0.88, tireSlide: 0.92 },                                     // longer wheelbase: wide calm slides
  z33: { muF: 1.07, muR: 1.15, slipPeakA: 0.145, steerLock: 0.634, steerRate: 6.0, yawInertia: 1.05, cgH: 0.49, driveK: 0.84 },                       // heavy-ish, torquey: steady power slides
  // ---- [roster] end
  // ---- [b2] second batch (Dec 3; real specs in the manifest via tools/cars/scripts/roster_b2.py; character here; measured with dev/b2rig.mjs)
  laurel: { muF: 1.02, muR: 1.07, slipPeakA: 0.16, steerLock: 0.9, steerRate: 5.8, yawInertia: 1.1, cgH: 0.5, shiftTime: 0.28 },                         // long soft sedan: lazy, long, predictable slides
  altezza: { muF: 1.04, muR: 1.06, slipPeakA: 0.15, steerLock: 0.9, steerRate: 6.4, yawInertia: 0.93 },                                 // neutral, revvy, short on torque
  s14rb: { muF: 1.06, muR: 1.11, slipPeakA: 0.15, steerLock: 0.92, steerRate: 6.3, yawInertia: 1.0, shiftTime: 0.28 },                                 // the S14 on wider rears: a touch calmer
  s2000: { muF: 1.08, muR: 1.08, slipPeakA: 0.14, tireSlide: 0.86, steerLock: 0.88, steerRate: 7.0, yawInertia: 0.85, cgH: 0.44, launchRpm: 6500 },   // short, quick steering, snappy tail
  r32: { awd: 'attesa', awdRate: 8, muF: 1.08, muR: 1.14, slipPeakA: 0.15, steerLock: 0.86, yawInertia: 1.02, spool: 1.6, shiftTime: 0.28 },                                     // ATTESA: rear-driven until the rears slip
  r33: { awd: 'attesa', awdRate: 8, muF: 1.08, muR: 1.16, slipPeakA: 0.15, steerLock: 0.85, yawInertia: 1.08, spool: 1.5 },                                       // longer, heavier, more stable than the R32
  a90: { midGripR: 0.1, muF: 1.08, muR: 1.08, slipPeakA: 0.145, steerLock: 0.88, steerRate: 6.6, yawInertia: 0.92, gearGrip: 0.9 },                  // short wheelbase, active diff, torque everywhere: playful
  rtr: { midGripR: 0.3, muF: 1.05, muR: 1.12, slipPeakA: 0.15, steerLock: 0.88, yawInertia: 1.06, driftLimit: 0.68, shiftTime: 0.3, driveK: 0.95 },                    // heavy nose, big torque: lazy power slides
  c6: { midGripR: 0.1, muF: 1.12, muR: 1.12, slipPeakA: 0.135, steerLock: 0.84, steerRate: 6.2, yawInertia: 0.98, cgH: 0.44, clA: 0.4, shiftTime: 0.3, driveK: 0.93 }, // 819 Nm: traction-limited, steps out on demand
  r35: { muF: 1.14, muR: 1.12, slipPeakA: 0.14, steerLock: 0.82, yawInertia: 1.05, cgH: 0.46, rearSplit: 0.85, awd: 'attesa', awdSlip0: 0.03, awdRate: 16 },                          // heavy, grippy, rear-biased AWD
  tesla: { midGripR: 0.3, rearSplit: 0.68, /* [tc] one front motor, two rear (was a fixed 50:50: the front motor took the fronts past their grip on the gas and the wheels stopped at ~22 deg of lock) */ muF: 1.17, /* [tc] 1.1 -> 1.17: grips like the M4 / R35 it matches on the skidpad (0.98 g) */ muR: 1.21, slipPeakA: 0.145, steerLock: 0.82, steerRate: 5.8, yawInertia: 1.15, cgH: 0.42, gearGrip: 1.9 },       // 2.2 t, low CG, tri-motor AWD, no traction control
  // ---- [b2] end
  // ---- [f1] the 2011 Formula 1 car (and the two LMP1s): no handbrake at all (handbrakeT 0: the lever does nothing but open
  // the clutch), a stiff car (loadRate 30: the load moves at once), slicks (~1.5x a road tire's grip), 4.5 m2 of downforce area (clA: ~1.3 t at 250 km/h,
  // through the same load path as every car's aero), 5 g of brake, a 10:1 rack, a 0.28 m center of gravity, seamless shifts
  // and a light 18,000 rpm V8. The rears hold: more rear grip than any car (rearGripK), a short slip peak and a slide that
  // keeps little of it (tireSlide), so it grips, it does not drift. Measured with dev/driftrig.mjs bench and a lap of circuit.
  f1: { handbrakeT: 0, loadRate: 30, muF: 1.6, muR: 1.7, rearGripK: 1.3,   /* [f1] 1.7 -> 1.3: less understeer at 90-130 km/h, turns tighter */ slipPeakA: 0.11, tireSlide: 0.75, steerLock: 0.5, steerRate: 8, steerHigh: 0.5, yawInertia: 0.85, cgH: 0.28,
    clA: 4.5, aeroBal: 0.45, brakeForceK: 4.5, brakeBias: 0.58, gearGrip: 0.85, shiftTime: 0.03, launchRpm: 11000, engineInertia: 0.05, reverse: 7, pitchGain: 0.0015, rollGain: 0.0015 },
  // ---- [f1] end
  // ---- [evrace] EVs, the LC 500, rally / one-off cars, GT race cars and Le Mans prototypes (Dec 3; real specs in the manifest via
  // tools/cars/scripts/roster_evrace.py, character here). Their tire sizes are written out in docs/car_specs.json, so they stay out of
  // the road-car tire mean (TIRE_MEAN) and the tire grip is set here. Race cars use the same aero path as every car (clA, aeroBal;
  // as TUNE.f1): GT3 ~2.6 m2 (~0.8 t at 250 km/h), GT4 1.0, LMP1 4.3-4.8; slicks (rearGripK, a short slip peak, a slide that keeps
  // little grip) so they grip and barely drift; GT3 / GT4 brakes 1.5 / 1.3x a road car's with ABS, the prototypes 2.6-2.7x without.
  // Measured with dev/evrace_rig.mjs (the cars.js test programme next to the real figures).
  ioniq5n: { rearSplit: 0.5,   /* [phys] N Torque Distribution's middle (50:50) setting: the front motor pulls it out of a slide */ eShift: { gears: 8, redline: 7000, idle: 1000, v1: 58, shiftTime: 0.14, tkd: 0 }, muF: 1.05, muR: 1.05,   /* [tc] 0.95 -> 1.05 both axles: the heavy-car grip calibration (see tesla) */ slipPeakA: 0.15, steerRate: 6.2, yawInertia: 1.08, cgH: 0.56, gearGrip: 2.2 },   // [phys] a 2.2 t crossover: CG ~0.56 m, the motors' real 166 / 282 kW split (0.63 rear), rear e-LSD; no Drift Optimizer torque kick or drift-mode split
  taycan: { midGripR: 0.35, rearSplit: 0.65, muF: 1.25, muR: 1.32,   /* [tc] 1.12 / 1.18 -> 1.25 / 1.32: the heavy-car grip calibration (see tesla) */ slipPeakA: 0.14, steerRate: 6.2, yawInertia: 1.12, cgH: 0.4, gearGrip: 1.3, clA: 0.6, aeroBal: 0.42 },   // planted: low CG, rear steer, Trofeo RS tires
  nevera: { midGripR: 0.3, rearSplit: 0.6, muF: 1.36, muR: 1.42,   /* [tc] 1.2 / 1.26 -> 1.36 / 1.42: the heavy-car grip calibration (see tesla) */ slipPeakA: 0.135, steerRate: 6.0, yawInertia: 1.1, cgH: 0.38, gearGrip: 1.8, clA: 1.0, aeroBal: 0.4 },   // four motors, 2107 hp: grip until a lift or a stab
  lc500: { muF: 1.02, muR: 1.07,   /* [tc] 0.93 / 0.97 -> 1.02 / 1.07: the heavy-car grip calibration (see tesla) */ slipPeakA: 0.15, steerRate: 6.0, yawInertia: 1.1, cgH: 0.47, shiftTime: 0.12, driveK: 0.95, driftLimit: 0.68 },   // heavy, long, Torsen rear: wide lazy slides
  delta: { rearSplit: 0.53, muF: 0.92, muR: 0.93, slipPeakA: 0.155, tireSlide: 0.9, steerRate: 6.4, yawInertia: 0.92, cgH: 0.5, shiftTime: 0.18, gearGrip: 1.5, boostLow: 0.72, launchRpm: 5000 },   // short, nose-heavy, lift-off oversteer
  sti: { rearSplit: 0.59, muF: 1.0, muR: 1.03,   /* [tc] 0.98 / 1.01 -> 1.0 / 1.03 (see tesla) */ slipPeakA: 0.15, steerRate: 6.4, yawInertia: 1.0, cgH: 0.48, shiftTime: 0.2, gearGrip: 1.4 },   // DCCD 41:59: grippy, swings on a lift or a handbrake
  hoonicorn: { driftGeo: true, hsFront: 0, hsRear: 0, /* [hs4] its drifts run past 80 km/h: kept as they were */ rearSplit: 0.65, muF: 1.28, muR: 1.3, slipPeakA: 0.145, tireSlide: 0.92, steerLock: 0.95, steerRate: 7.0, yawInertia: 0.95, cgH: 0.45, gearGrip: 2.2, clA: 0.4, shiftTime: 0.06, driftLimit: 0.75 },   // 1400 hp on R888R: the power overwhelms the rears in any gear
  // [char] GT3 / GT4 race cars have no handbrake (handbrakeT 0): no handbrake turn
  zgt4: { handbrakeT: 0, midGripR: 0.4, muF: 1.32, muR: 1.38, rearGripK: 1.32, slipPeakA: 0.12, tireSlide: 0.8, steerRate: 7.0, steerHigh: 0.55, yawInertia: 1.0, cgH: 0.38, clA: 1.0, aeroBal: 0.42, brakeForceK: 1.3, brakeBias: 0.58, gearGrip: 0.62, shiftTime: 0.07, launchRpm: 5500 },
  m4gt3: { handbrakeT: 0, midGripR: 0.45, muF: 1.42, muR: 1.48, rearGripK: 1.45, slipPeakA: 0.115, tireSlide: 0.78, steerRate: 7.2, steerHigh: 0.55, yawInertia: 1.04, cgH: 0.34, clA: 2.6, aeroBal: 0.42, brakeForceK: 1.5, brakeBias: 0.58, gearGrip: 0.5, shiftTime: 0.05, launchRpm: 6000 },
  amggt3: { handbrakeT: 0, midGripR: 0.45, muF: 1.42, muR: 1.48, rearGripK: 1.42, slipPeakA: 0.115, tireSlide: 0.78, steerRate: 7.4, steerHigh: 0.55, yawInertia: 0.98, cgH: 0.35, clA: 2.6, aeroBal: 0.43, brakeForceK: 1.5, brakeBias: 0.57, gearGrip: 0.5, shiftTime: 0.05, launchRpm: 6000 },
  lc70: { handbrakeT: 0, muF: 1.45, muR: 1.5, rearGripK: 1.5, slipPeakA: 0.11, tireSlide: 0.76, steerLock: 0.52, steerRate: 7.6, steerHigh: 0.5, yawInertia: 0.92, cgH: 0.3, clA: 4.0, aeroBal: 0.43, brakeForceK: 2.6, brakeBias: 0.57, noAbs: true,
    gearGrip: 0.43, shiftTime: 0.04, launchRpm: 7000, engineInertia: 0.08, pitchGain: 0.002, rollGain: 0.002 },
  r18: { handbrakeT: 0, muF: 1.48, muR: 1.54, rearGripK: 1.55, slipPeakA: 0.11, tireSlide: 0.75, steerLock: 0.52, steerRate: 7.6, steerHigh: 0.5, yawInertia: 0.98, cgH: 0.3, clA: 4.3, aeroBal: 0.44, brakeForceK: 2.7, brakeBias: 0.56, noAbs: true,
    gearGrip: 0.39, shiftTime: 0.04, launchRpm: 3000, engineInertia: 0.12, pitchGain: 0.002, rollGain: 0.002, noPops: true },   // diesel: no overrun pops or flames
  // ---- [evrace] end
  // ---- [cA] car batch A (Dec 3; real specs in the manifest via tools/cars/scripts/roster_ca.py; character here; measured with dev/b2rig.mjs)
  mx5: { muF: 1.0, muR: 1.05, slipPeakA: 0.155, tireSlide: 0.9, steerRate: 6.8, yawInertia: 0.86, cgH: 0.46, driveK: 1.0 },                          // 960 kg, little power: a momentum car, gentle on a lift
  z432: { muF: 0.97, muR: 1.06, slipPeakA: 0.17, tireSlide: 0.9, steerRate: 6.0, yawInertia: 0.9, cgH: 0.5, driveK: 0.95 },                           // bias-ply tires and an LSD: floats out early, easy to catch
  markii: { muF: 1.04, muR: 1.03, slipPeakA: 0.15, tireSlide: 0.92, steerRate: 6.3, yawInertia: 1.1, cgH: 0.5, spool: 2.2, boostLow: 0.5, driveK: 0.82 },   // long sedan, big single turbo, 2-way diff
  e36: { muF: 1.06, muR: 1.12, slipPeakA: 0.145, steerRate: 6.2, yawInertia: 1.0, cgH: 0.48, driveK: 0.95 },                                          // balanced, grippy, a long progressive slide
  p930: { muF: 1.0, muR: 1.12, slipPeakA: 0.15, tireSlide: 0.85, tireFall: 1.4, lowFront: 0.3, noAbs: true, engBrakeK: 1.3, loadRate: 20, yawInertia: 1.08, cgH: 0.5, spool: 2.2, launchRpm: 5000, driftLimit: 0.6 },   // rear engine, lag, lift-off oversteer
  gt500: { midGripR: 0.1, muF: 1.08, muR: 1.12, slipPeakA: 0.145, yawInertia: 1.1, cgH: 0.47, clA: 0.35, driftLimit: 0.68, gearGrip: 0.75, driveK: 0.85 },   // 1.9 t, 847 Nm: traction-limited, pushes in, smokes out
  viper: { midGripR: 0.1, muF: 1.14, muR: 1.16, slipPeakA: 0.13, tireSlide: 0.84, steerRate: 6.0, yawInertia: 1.0, cgH: 0.43, clA: 1.2, aeroBal: 0.4, shiftTime: 0.3, gearGrip: 0.95, driveK: 0.93 },   // Cup tires and downforce, no ESC: grips hard, lets go suddenly
  // ---- [cA] end
  // ---- [c3] car batch 3 (Dec 4; real specs in the manifest via tools/cars/scripts/roster_c3.py; only the CG height here)
  m4: { cgH: 0.48 },      // 1.7 t coupe on 275 / 285 Pilot Sport 4S, Active M Differential
  z32: { cgH: 0.46 },     // low, wide 2-seater; viscous LSD; Super HICAS from carspecs (rs)
  chaser: { cgH: 0.5, driftGeo: true },   // tall four-door sedan, long wheelbase, Torsen
  // ---- [c3] end
  // ---- [fun] the FUN class (roster_fun.py has the real specs; here the hardware as it really is, all of it physical: where the
  // mass sits (cgH; the kart and quad with their driver aboard), what spins (wheelInertia per wheel, engineInertia: a 125 cc
  // crank is ~0.004 kg m2, a 13 L diesel's flywheel 0.6; the default 1.3 / 0.16 of a road car made the kart's driveline weigh
  // three times the kart), what the tires really grip on tarmac (gripK against a road radial's 1.5; tireMu: their real peak
  // friction, which is what can tip the car, rollover.js), the brakes (brakeForceK x ~1 g; brakeBias 0 = rear brakes only),
  // and drag where the top speed is a governor, not the air (realDrag, vGov). The kart's and quad's slide damper (the tires'
  // aligning torque, cars.js [hold]) is set for their small tires: the derived one grows as 1 / wheelbase^2 and would hold a
  // 1.06 m kart's slide 5x harder than an S13's, where a small tire's shorter trail makes it about the same. The Cybertruck's
  // all-terrain tires peak late (slipPeakA ~11 deg) and slide on less (rearSlide): it pushes in, then the tail goes, and its
  // 41 deg front lock (the default) with 10 deg of counter-phase rear steer is the real 11.3 m curb to curb on its 3.81 m
  // wheelbase (kinematic); at walking pace the grip limiter, not the rack, sets the sim's circle. Measured with dev/funrig.mjs.
  // [roll] the suspension the rollover reads (rollover.js): rollGain the roll gradient (rad per m/s^2: 0.012 = 6.7 deg/g, a kei
  // truck on soft leaves; 0.016 a 1986 motorhome; 0.0075 the Cybertruck's air springs; the kart has none), rollArm the center
  // of mass over the roll center (solid axles carry it high), rollZeta the roll damping ratio (worn or cheap dampers 0.25-0.3),
  // riderLean the quad rider hanging off the inside. The golf cart's center of mass is its driver's: 0.6 m with them aboard
  // (SSF ~0.85, as measured on carts), on turf tires that grip ~0.8 on tarmac.
  keitruck: { rollGain: 0.012, rollArm: 0.42, rollZeta: 0.3, cgH: 0.6, wheelInertia: 0.45, engineInertia: 0.05, gripK: 1.2, tireMu: 0.85, brakeForceK: 0.84, loadSens: 0.1 },   // 145R12 LT on 700 kg, tall cab, empty bed
  golfcart: { rollGain: 0.009, rollArm: 0.38, rollZeta: 0.25, cgH: 0.6, wheelInertia: 0.2, engineInertia: 0.01, vGov: 40 / 3.6, gripK: 1.15, tireMu: 0.8, brakeBias: 0, brakeForceK: 0.32, loadSens: 0.1 },   // turf tires, rear mechanical drums only
  gokart: { slideDamp: 6, rollGain: 0.001, cgH: 0.22, wheelInertia: 0.03, engineInertia: 0.004, final: 6.4, realDrag: true, cdA: 0.5, gripK: 1.9, tireMu: 1.5, brakeBias: 0, brakeForceK: 0.82, launchRpm: 9000 },   // slicks, rear disc only, the driver is 45% of it
  quad: { slideDamp: 6, mass: 264, rollGain: 0.006, rollArm: 0.4, riderLean: 0.08, cgH: 0.55, wheelInertia: 0.25, engineInertia: 0.012, realDrag: true, cdA: 0.75, gripK: 1.25, tireMu: 0.85, brakeForceK: 0.82, loadSens: 0.1 },   // 184 kg + an 80 kg rider sitting high over a 0.8 m track
  slingshot: { rollGain: 0.004, rollZeta: 0.5, cgH: 0.45, track: 1.0, tireMu: 1.0, brakeForceK: 1.0 },   // tadpole trike: roll track = the front-wheel-to-rear-wheel line at the CG (0.87 x 0.58 x 2)
  cybertruck: { rollGain: 0.0075, rollArm: 0.5, rollZeta: 0.45, cgH: 0.68, gripK: 1.32, slipPeakA: 0.19, rearSlide: 0.68, tireFall: 0.6, loadSens: 0.12, frontGripK: 1.0, awdMotors: true, diffMotors: true, tireMu: 0.8, brakeForceK: 0.88, wheelInertia: 3.5, engineInertia: 0.05, realDrag: true, cdA: 1.1, vGov: 209 / 3.6 },   // 35-inch all-terrain tires on 3.1 t: skidpad 0.75 g, 70-0 mph in 176 ft
  // (rv final 3.3: the P30's 4.56 axle on its real 8R19.5 tires, r 0.42 m, carried over to the model's 0.30 m wheels)
  rv: { rollGain: 0.016, rollArm: 0.65, rollZeta: 0.25, final: 3.3, cgH: 1.1, track: 1.65, gripK: 1.1, tireMu: 0.75, brakeForceK: 0.58, noAbs: true, wheelInertia: 5, engineInertia: 0.35, loadSens: 0.12, realDrag: true, cdA: 4.0 },   // a house on a P30 chassis: front discs, rear drums, no ABS (1986)
  ct680: { rollGain: 0.011, rollArm: 0.5, rollZeta: 0.3, cgH: 1.05, gripK: 1.12, tireMu: 0.75, brakeForceK: 0.52, wheelInertia: 15, loadSens: 0.1, realDrag: true, cdA: 5.5, vGov: 120 / 3.6 },   // bobtail on 11R22.5 truck tires, air drums, governed at 75 mph
  // ---- [fun] end
  skoll: { gearGrip: 0.8, assistDamp: 0.24, muF: 1.25, muR: 1.35, slipPeakA: 0.125, slideR: 0.84, steerLock: 0.599, spool: 2.4, boostLow: 0.48, boostAt: 0.3, boostBand: 0.22, boostExp: 1.3, cdA: 0.72, clA: 3.0, aeroBal: 0.34, cgH: 0.41, driftLimit: 0.6 },
};

// [career] mods (career.js modSpec): { spec: manifest-spec overrides (power, torque, mass, turbo, tune), real: CAR_REAL
// overrides (tire compound, diff, angle kit, lock), tune: trims applied after TUNE, grip(S): after the tire pipeline (before
// the brakes, handbrake and gear caps are sized from the grip), post(S, cdA0): after the drag is sized, so aero and power
// mods move the top speed instead of the drag being re-fitted to the book top speed }. No mods = the car as it was.
export function buildSpec(car, mods = null) {
  const sp = mods && mods.spec ? { ...(car.spec || {}), ...mods.spec, tune: { ...((car.spec || {}).tune || {}), ...(mods.spec.tune || {}) } } : car.spec || {}, d = car.dims || {};
  const L0 = String(sp.layout || '').toLowerCase(), layout = L0 === 'mid' || L0 === 'mr' ? 'MR' : L0 === 'rear' || L0 === 'rr' ? 'RR' : L0 ? 'FR' : (car.class === 'super' || car.class === 'hyper' ? 'MR' : 'FR');
  const S = {
    id: car.id, mass: sp.massKg || 1350, powerKW: sp.powerKW || 220, torqueNm: sp.torqueNm || 360, redline: sp.redline || 7200, idle: sp.electric ? 0 : sp.idle || 900, electric: !!sp.electric,   // [ev] electric: no idle, see Vehicle.torqueAt
    drivetrain: sp.drivetrain === 'AWD' ? 'AWD' : 'RWD', rearSplit: 0.72, turbo: !!sp.turbo, engine: sp.engine || 'i4', cylinders: sp.cylinders || 4,
    wheelbase: d.wheelbase || 2.6, track: ((d.trackF || 1.55) + (d.trackR || 1.55)) / 2, wheelR: d.wheelRadius || 0.33, length: d.length || 4.5, width: Math.min(d.width || 1.8, ((d.trackF || 1.55) + (d.trackR || 1.55)) / 2 + 0.34),
    frontBias: sp.weightFront || (layout === 'MR' ? 0.43 : layout === 'RR' ? 0.39 : 0.53), cgH: 0.47, layout,
    muF: 1.06, muR: 1.14, muLong: 1.08, tireSlide: 0.87, slipPeakA: 0.145, slipPeakK: 0.115, loadSens: 0.07,
    steerLock: 0.84, steerHigh: 0.6, brakeBias: 0.62, driveK: 1.0,   // driveK: every car pulls 10% harder than its book figures (asked for by the driver; the order between cars is unchanged)
    cdA: 0.66, clA: 0.25, aeroBal: 0.42, rollF: 0.57, crr: 0.014,
    torquePeak: 0.58, powerPeak: 0.87, launchRpm: 4300, spool: 3.4, shiftTime: 0.13, reverse: 3.3, final: 3.9,
    pitchGain: 0.0058, rollGain: 0.0068, yawInertia: 1, engineInertia: 0.16,
    ...(sp.tune || {}), ...(TUNE[car.id] || {}), ...((mods && mods.tune) || {}),
  };
  // GRIP: every tire grips 30% harder than the wave-2 tuning (20% on the two bias-ply classics). This is the steering
  // fix: the driver could not get round corners, and the rig showed the limit was tire grip, not steering angle
  // (kite at 80 km/h on a held key: 0.98 g and a 39 m radius before, 1.2 g and 25 m now).
  // [lead] raised again to 1.5 (front a touch more than the rear, so a held corner turns in hard); the sliding share comes
  // down to match, so once the rear is loose a drift carries the same force as before: grip driving gets better,
  // drifting does not get harder, and breaking traction is a clearer step (easier to commit to a slide)
  // [phys] grip base 1.7 -> 1.5 (1.4 played "a bit icy": hard to change the car's momentum; still ~2.0-2.4 g, sticky): at 1.7 the sliding drag needed ~1.7x a real
  // car's power, so the stock-power drift chassis bogged to ~30 km/h in 1st and wobbled, while only the 500+ kW cars could
  // hold a slide. At 1.4 a lagged human (dev/rate.mjs human) holds the S13 / S14 / S15 / AE86 / FD / GR86 at 0.7-1.1 deg
  // spread and ~40 km/h; the EVs can no longer keep the angle (their fronts pull them straight: 23-25 deg asked 35)
  const gk = S.gripK ?? 1.5; S.muF *= gk; S.muR *= gk; S.tireSlide = S.tireSlide ?? 0.87;   // [lead] sliding keeps ~87% of peak grip, as real tires do: steerable slides, no runaway rotation after a handbrake pull
  S.steerLock = Math.min(0.72, S.steerLock * 1.14);   // [lead] about 41 deg at the wheels, like a real car: more is past what the fronts can use and only plows
  // [cyb] active rear steer from the spec (roster: rearSteer { max deg, fadeKmh }): counter-phase only, fading out with speed (vehicle.js)
  if (sp.rearSteer && S.rearSteer == null) { S.rearSteer = (sp.rearSteer.max || 0) * Math.PI / 180; S.rearSteerFade = (sp.rearSteer.fadeKmh || 70) / 3.6; }
  // [specs] the real car where it is known (docs/car_specs.json -> carspecs.js): road-wheel lock, steering ratio (how quick
  // the wheels follow the input), weight split, and the tires: width per kilo on each axle and the compound move grip
  // (mildly: x^0.15 and at most +-6%, both axles, the front/rear width split moving the balance by at most 2%; the per-car
  // TUNE above keeps the character)
  // [fun2] the FUN class has no carspecs entry: its differentials (kart and quad: a solid axle, the default locked spool;
  // the Slingshot's one rear wheel needs none; the Cybertruck's are motors, TUNE)
  const FUN_DIFF = { keitruck: 'open', golfcart: 'open', rv: 'open', ct680: 'open' }[car.id];
  const RL0 = FUN_DIFF ? { diff: FUN_DIFF, ...(CAR_REAL[car.id] || {}) } : CAR_REAL[car.id];
  const RL = mods && mods.real ? { ...(RL0 || {}), ...mods.real } : RL0;   // [career] tires / diff / angle kit
  if (RL && !S.noReal) {
    if (RL.lock && !S.noRealLock) {
      // [tc] the lock that gives the car's real turning circle (the published circle, tc; or, for a mod's angle kit or a car
      // without one, the circle its real lock gives). Before, the real inner-wheel angle went in as is and the model's scrub
      // left every car ~0.5 m wide of its real circle (the P930, LC 500, STI, F40 and Ioniq 5 N 1-1.9 m); the mod shop's
      // angle-kit lock (48 / 52 deg) was cut to 45.8 deg. Opposite lock in a slide keeps the rack's real angle (rackLock,
      // vehicle.js [tc]; or the angle kit's cntLock), so the drifts and their countersteer are as they were.
      const modLock = !!(mods && mods.real && mods.real.lock), D = RL.tc && !modLock ? RL.tc : circleOf(S.wheelbase, S.track, RL.lock);
      S.rackLock = clamp(RL.lock * Math.PI / 180, 0.55, modLock ? 0.96 : 0.8);
      S.steerLock = clamp(lockForCircle(S.wheelbase, S.track, D), 0.55, modLock || RL.kit ? 0.96 : 0.85);
    }
    if (RL.ratio && !S.noRealRate) S.steerRate = (S.steerRate || 5.5) * clamp(15 / RL.ratio, 0.85, 1.25);
    if (RL.wf && !S.noRealBias) S.frontBias = RL.wf;
    if (RL.rs && S.rearSteer == null) S.rearSteer = RL.rs * Math.PI / 180;
    if (RL.noclutch && S.noClutch == null) S.noClutch = true;   // [phys] no clutch pedal (auto, DCT, PDK, paddle sequential, EV): no clutch kick
  }
  // [phys] each car's real hardware (carspecs.js): compound, differential, AWD centre, mass layout, roll stiffness split
  const T0 = { ...(TUNE[car.id] || {}), ...((mods && mods.tune) || {}) }, cmp = TIRES[(RL && RL.cmp) || 'summer'] || TIRES.summer;
  if (S.rearSlide == null) S.rearSlide = cmp[0];
  if (S.tireFall == null) S.tireFall = cmp[1];
  if (T0.tireSlide == null && !(sp.tune && sp.tune.tireSlide != null)) S.tireSlide *= cmp[0] / 0.71;
  if (RL && RL.diff && T0.diffTBR == null) {
    const L = /^lsd(\d+)/.exec(RL.diff), q = L ? [(1 + L[1] / 100) / (1 - L[1] / 100), 0.2, 120] : DIFF[RL.diff];
    if (RL.diff === 'motors') S.diffMotors = true; else if (q) { S.diffTBR = q[0]; S.diffMinShare = S.diffMinShare ?? q[1]; S.diffPreload = S.diffPreload ?? q[2]; }
  }
  if (RL && RL.ctr && S.drivetrain === 'AWD' && T0.awd == null) {
    if (RL.ctr === 'coupled') Object.assign(S, { awd: 'coupled', awdBase: RL.ctrF ?? 0.4, awdMaxFront: 0.6, awdRate: 4, awdSlip0: 0.02, awdSlipK: 0.15 });   // viscous / DCCD centre: the base split, then the coupling locks toward the axle that grips
    else if (RL.ctr === 'haldex') Object.assign(S, { awd: 'coupled', awdBase: 0.3, awdMaxFront: 0.6, awdRate: 8 });                                     // Haldex: rear-biased, clutches the fronts in on slip
    else if (RL.ctr === 'motors') S.awdMotors = true;                                                                                                    // EV: each axle's motor turns at its own wheels' speed
  }
  S.yawInertia *= Math.pow(izShape(d, sp, RL), 0.6);   // [steer3] the x0.82 is gone again: with it every car rotated too much on a normal turn-in or entry (S13 entry 57 -> 64 deg/s, S15 46 -> 60)
  // [phys] how fast the load moves across (vehicle.js loadRate, the body's roll / pitch response): a taller body rolls more
  // slowly (roll inertia ~ m h^2 on similar springs), so a crossover's weight arrives late and then all at once
  if (S.loadRate == null) S.loadRate = 14 * Math.pow(0.47 / S.cgH, 2);
  // [phys] load sensitivity against the TIRE's own nominal load (vehicle.js: was each car's own static load, so a 2.2 t car
  // lost nothing for its weight): ~3.07 kN for a 205 section, in proportion to the section width. A heavy car on tires that
  // are not proportionally wider grips less per kilo, and more so on the loaded outside wheels.
  { const wOf = (t) => { const q = /(\d{3})\s*(\/|mm)/.exec(String(t || '')); return q ? +q[1] : null; }, wf2 = (RL && RL.wF) || wOf(sp.tireF), wr2 = (RL && RL.wR) || wOf(sp.tireR) || wf2;
    if (wf2 && S.fz0 == null) S.fz0 = 3065 * ((wf2 + wr2) / 2) / 205; }
  if (T0.rollF == null) S.rollF = clamp(0.57 + (S.frontBias - 0.534), 0.46, 0.64);   // roll stiffness tracks the weight split (front share + a fixed understeer margin, as set on the drift chassis)
  S.tyreSlide = S.tireSlide; if (S.tireFall) S.tyreFall = S.tireFall;   // the vehicle model's own names
  // [soft] the rears lose their grip past the peak 7% more gradually than the fronts (tyreFallR): a stepping-out tail builds
  // its angle over a moment instead of snapping, so the countersteer is needed later and softer; each tire keeps its own
  // character (slicks and track tires still drop faster than street radials)
  if (S.tyreFallR == null) S.tyreFallR = (S.tyreFall ?? 0.9) * 0.93;
  // [hs3] no traction or stability control: the balance comes from the tires. The rears grip 12% more than the fronts
  // relative to their load (x1.04 x1.12), so at the limit of a normal corner the nose runs wide first (understeer) and the
  // tail stays behind the car through a slalom; once they ARE sliding (handbrake, clutch kick, power in a low gear) they
  // keep 78% of their peak (was 87%; 72% let a held drift spin out), so a slide does not scrub the speed away and the gas keeps driving it.
  // Measured (dev/gripturn.mjs, dev/swing.mjs, dev/driftspeed.mjs) against the old electronic aids, see OVERNIGHT_LOG [hs3].
  S.muR *= 1.04 * (S.rearGripK ?? 1.165);
  S.muF *= S.frontGripK ?? 1.07;   // [hs] fronts 7% grippier (and the rears 4% to keep the balance): the front axle set the limit of every normal turn
  if (RL && !S.noReal && !S.noRealTire && RL.wF && RL.wR) {
    const kT = clamp(tireK(RL, S.frontBias) / TIRE_MEAN, 0.94, 1.06), kg = RL.kg || S.mass, perF = 2 * RL.wF / (kg * S.frontBias), perR = 2 * RL.wR / (kg * (1 - S.frontBias)), kB = clamp(Math.pow(perR / perF, 0.05), 0.98, 1.02);   // grip from the tires; the balance moves at most 2% (the TUNE balance is kept)
    S.muF *= kT / kB; S.muR *= kT * kB;
  }
  // [tt] tighter turns at low-medium speed ("make the front tires stick a little better so the car takes tighter turns"):
  // fronts +18%, rears +10% (midGrip / midGripR) up to ~65 km/h, fading out by 100 km/h, and only while the car grips: it
  // fades out as the rears slide past 8-18 deg (midGripSlide), so a drift's balance is what it was (with it on in the slide
  // too, the keyboard drift bot holding the key in a slide spun and hit more). Held key at 60 km/h: radius ~15%
  // tighter, rears still at <= 75% of their peak slip at the limit (nose-limited as before); above 100 km/h unchanged. The
  // rears get less so a low-gear power-over still breaks them loose at 40 km/h (+18% stopped it on six cars). The LSD cars
  // (diffTBR) keep 8% of the axle's drive when the inside rear goes light (diffMinShare): with the extra grip the inside
  // wheel unloaded at ~2 g and the diff cut the drive, so a held corner bogged from 60 to 40 km/h. dev/tightturn.mjs.
  // [plant] six cars whose rears stepped out on full throttle in a 50-70% corner at 35-60 km/h (1-2 shift included) keep
  // more of their rear grip while gripping (TUNE midGripR: a90/sturm 0.45, rival 0.35, c6/tesla/rtr 0.3): peak rear slip
  // 10-57 deg -> 3-9 deg, 0-100 unchanged, the slide's grip (and so the drift) unchanged. dev/feelrig.mjs power.
  S.midGrip = S.midGrip ?? 0.25; S.midGripR = S.midGripR ?? 0.2; S.midGripSlide = S.midGripSlide ?? 1; S.diffMinShare = S.diffMinShare ?? 0.08;
  S.midGripHi = S.midGripHi ?? 0.8;   // [steer] 60% of that boost stays above 100 km/h ("can't steer the Jesko on the circuit"): skoll 120 km/h 48.7 -> 43.7 m
  // [cnt] countersteer in a slide sets the front wheels against the front axle's real path (vehicle.js [cnt]: more input =
  // less angle; with the assist on, a catch blends in past ~55 deg of rear slip and still growing, or a runaway yaw); opposite lock reaches 52 deg (cntLock, a drift car's angle kit; turning lock stays at the car's own).
  // Measured with dev/countersteer.mjs, dev/drifthold.mjs, dev/feel.mjs.
  // [steer] full input may turn the wheels past the fronts' peak slip: a held key winds to 1.3x after ~0.3 s (keyOver /
  // keyPeakHeld), a stick, mouse or tilt at the end of its travel 1.35x (padOver / padPeak; was 1.15 / 1.2). The fronts scrub
  // a little: the steady radius is the same within ~0.5 m (grip sets it), the wheels show the lock you ask for.
  // [steer2] a held key winds on, after ~0.5 s (keyHoldT), to where the front tires make the most turning force: past their
  // slip peak as far as the tire keeps its grip there (street radials, slow fall-off: ~1.5-1.6x the peak slip), only to the
  // peak on a peaky tire (slicks: 1.0x). Was a flat 1.3x after 0.3 s: short of the best on street tires, past it on slicks.
  { const kh = clamp(1 + ((S.tyreSlide ?? 0.87) - 0.75) * 3.5, 1, 1.6); S.keyOver = S.keyOver ?? kh; S.keyPeakHeld = S.keyPeakHeld ?? kh; S.keyHoldT = S.keyHoldT ?? 0.5; } S.padOver = S.padOver ?? 1.35; S.padPeak = S.padPeak ?? 1.35;
  // [phys] opposite lock is the car's real rack: a stock road car countersteers only as far as it turns (~33-44 deg at the
  // wheel), so a big slide runs out of countersteer and gets away; the drift builds carry an angle kit (carspecs kit, ~52 deg)
  S.cntLock = S.cntLock ?? (RL && RL.kit ? RL.kit * Math.PI / 180 : S.rackLock ?? S.steerLock);   // [tc] (the rack, not the circle-calibrated turning lock)
  S.slideR = (S.rearSlide ?? 0.71) * (S.slideR ? S.slideR / S.tireSlide : 1);   // (a car with its own rear slide keeps its character relative to the rest)
  // [hold] holding a drift: the slide angle's rate of change is damped past ~20 deg of rear slip (slideDamp, see vehicle.js;
  // not during the entry), and countersteer sets the front wheels against the front axle's real path (vehicle.js [cnt]).
  // dev/drifthold.mjs (30 deg / 70 km/h, asks 30-45-20-35 deg): held 5 s+ on 5/5 cars, analog and keys, OFF and MEDIUM
  // (was 0/5 and 1/5); dev/countersteer.mjs: more countersteer = less angle over the whole input range.
  // (muLongSlide, the rears' drive grip in a slide, stays available but is off: with the countersteer fixed it was not needed
  // and it cost the catch on the gas.)
  // [exit] slideDamp 16 -> 7 and a held countersteer key 0.75 -> 0.6 of the range ("drift lock": at 16 the damping held the
  // angle so hard that full countersteer took 1.5-3 s to end a drift; dev/exitrig.mjs). Full countersteer now ends a
  // 35 deg drift in ~0.7 s on a stick and ~1.3 s on a held key; letting go settles straight with no swing the other way.
  S.cntKeyMax = S.cntKeyMax ?? 0.6; S.slideDamp = S.slideDamp ?? GEO_DAMP(S, RL) * 4.5 * SLIDE_DAMP[RL && RL.kit && /uhp|track/.test(RL.cmp) ? 'summer' : (RL && RL.cmp) || 'summer'] * 0.92 / S.yawInertia * Math.pow(2.46 / S.wheelbase, 2);   // [phys] see SLIDE_DAMP (a torque from the tires: / the car's yaw radius of gyration squared, ~ yawInertia x wheelbase^2) S.slideDampW = S.slideDampW ?? 0.3; S.muLongSlide = S.muLongSlide ?? 0.9; S.slideDampGrow = S.slideDampGrow ?? 1.15;   // (while the angle grows it keeps its old 8: a handbrake tap swings out as before) S.slideDampA = S.slideDampA ?? 0.35;   // (half of it while the angle grows: a handbrake tap still swings the car out)
  // [lock] the drift answers a LIGHT countersteer (vehicle.js [lock] and [cnt]): ~15-20% opposite input holds the angle on
  // the gas, ~30% straightens it over a few seconds, 40%+ ends it in ~1 s; less than the hold (or the wheel straight)
  // keeps it rotating (~5 deg/s), the turn-in held spins it in ~2-3 s. cntIn 1.5 -> 1.0 (the countersteer that held it
  // was 50-60%), slideBal the input at which the slide damper asks for no change of angle. dev/feelrig.mjs.
  // [feel2] small trims after a play test ("comes out by itself early, needs too much countersteer late, snaps"): slide
  // damper 7 -> 4.5 and its fade-in widened (slideDampW 0.17 -> 0.3 rad, so it lets go progressively as the slide ends), the
  // rears' drive grip in a slide 1.08 -> 0.9 (muLongSlide: the gas spins them a little more, so the throttle carves),
  // cntIn 1.0 -> 0.85 (~15% countersteer holds on the gas; none and it keeps rotating from the start).
  S.cntIn = S.cntIn ?? 0.85; S.slideBal = S.slideBal ?? 0.1; S.slideTurn = S.slideTurn ?? 0.18;
  // [swing2] the countersteer law (vehicle.js [cnt]: in a slide the input sets the wheels against the front axle's path, the
  // hands and the front wheels' self-aligning torque pointing them down the slide) is for the time the REAR tires slide, and a
  // rear tire slides while its slip angle is past its peak (slipPeakA x rearPeakK, ~6 deg on a street radial). It handed over
  // to the plain rack at a fixed 15-22 deg of rear slip, with the rears still at ~3x their peak, fully sliding: the held
  // countersteer then meant the grip-limited opposite lock of a gripping car, so the wheels wound ~10 deg further into opposite
  // lock with no change of input (S13: -24 -> -35 deg in 50 ms), the fronts swung to +11 kN the other way and the car
  // came out of the drift at ~100 deg/s of yaw, into the other side ("at the very end it launches the other way"). The
  // law now stays in charge, while the car rotates back out of the slide, down to where this car's rear tires grip again:
  // from 1.25x their peak slip, out by 0.5x (vehicle.js [swing2]; growing slides, holds and quick direction changes as before).
  { const aR = S.slipPeakA * (S.rearPeakK ?? 0.72); S.cntGateOut = S.cntGateOut ?? aR * 0.5; S.cntFromOut = S.cntFromOut ?? aR * 0.5; S.cntFromWOut = S.cntFromWOut ?? aR * 0.75; }
  // [feel4] mid-drift on part throttle a held ~20% countersteer let go (the S15 at 60-80% gas: 25 -> 0 deg in ~1 s, the
  // jolt back to the middle): the rears slide on 71% of their peak (was 74%), and the into-rotation of the slide damper is
  // trimmed to keep the turn-in-held spin where it was (slideTurn 0.25 -> 0.18). dev/feelrig.mjs hold --thr=0.6/0.8.
  // [feel3] the rears slide on 74% of their peak (rearSlide, was 78%) and a tail still swinging out is only damped once you
  // countersteer (slideGrowFree 0.4 of the damping, vehicle.js [swing]): right after an entry the car keeps rotating until
  // it is caught, further for a harder entry. MEDIUM's angle hold fades in from ~9 deg over 20 deg instead of from 15 deg
  // over 11 (assistHoldA / assistHoldW) and holds the angle where it is (no 26 deg floor, assistHoldFloor), so it lets go
  // smoothly. dev/feelrig.mjs kick / into / hold / regrip / wiggle.
  S.slideGrowFree = S.slideGrowFree ?? 0.4; S.assistHoldFloor = S.assistHoldFloor ?? 0.2; S.assistHoldA = S.assistHoldA ?? 0.15; S.assistHoldW = S.assistHoldW ?? 0.35;
  // [clutch] the clutch slips while it re-engages (vehicle.js [clutch]): the engine keeps its revs and spins the rears up through
  // a plate good for 1.6x its peak torque, instead of the road having to spin a locked axle and the engine back up (that
  // braked the car ~8 km/h after every handbrake tap and left the revs at ~1300). A locked tire skids on 75% of what a rolling
  // one slides on (lockMu: the same patch of rubber drags and overheats; why a locked wheel stops longer than ABS).
  S.clutchSlip = S.clutchSlip ?? 1; S.clutchCap = S.clutchCap ?? 1.6; S.lockMu = S.lockMu ?? 0.75;
  S.kickGain = S.kickGain ?? 14; S.kickGripK = S.kickGripK ?? 0.25;   // [drift] with the cars on stock power a clutch kick no longer broke the rears loose (0 of 28 entries): a stronger dump, and the rears' drive grip drops to 25% for the moment of the kick (no change to power-over or traction otherwise)                                     // clutch kick: the dumped revs must still break the stickier rears loose
  // [hs] brakes: about 1 g at full pedal, as a road car on good tires (40 m from 100 km/h). They used to be sized with the
  // tire grip (up to 1.8 g, 22-27 m) and stopped the car dead.
  if (mods && mods.grip) mods.grip(S);   // [career] tire compound grip, ride height, weight: before the brakes and gear caps read the grip
  S.brakeForce = S.brakeForce || S.mass * G * 0.98 * (S.brakeForceK || 1);
  // [brk] the brake in a drift ("the brake does too much, the second I press it mid-drift it loses traction"): sideways, a
  // full pedal is a soft 70% (brakeSideCap), the sliding rears' brake fades to ~10% off the gas (rearSlideBrake; with
  // the gas down most of it stays, where it only trims the wheelspin: rearSlideThr), and under braking all
  // of the pitch moment reaches the axles in a grip corner (diveK 1), 60% once the rears are near their limit (diveK / diveSlideK,
  // anti-dive geometry): a brake tap trims speed and adds a few degrees, a held brake slows the slide without spinning it,
  // and a brake at turn-in loads the nose without snapping the tail. Straight-line stops unchanged (36-42 m from 100 km/h).
  // Measured with dev/brakedrift.mjs (held / entry / mid; --nobrk = without these).
  // [brk2] and now the other way ("braking in a drift should rotate it"): with the rears sliding the full pedal reaches the
  // tires (brakeSideCap 1), the sliding rears keep their brake (rearSlideBrake 1), 80% of it goes to the rear (slideBrakeRear,
  // vehicle.js [brk2]) and all of the pitch reaches the axles (diveSlideK 1): a 40% brake holds the angle where a lift loses
  // ~10 deg in 1 s, 70% adds ~9 deg, a full pedal ~20 deg. Grip braking (rears not sliding) unchanged. dev/feelrig.mjs brakeD / brake.
  // [brk3] ABS / EBD: a rear tire already at its cornering limit gets almost no brake (absLatR 0.9 of its share kept for the turn,
  // was 0.6): a full pedal in a fast held corner loaded the nose and the rears let go (S13 at 150 km/h: 40 deg of rear slip).
  // Cars without ABS (noAbs) keep locking as before.
  S.absLatR = S.absLatR ?? 0.9;
  S.muLongR = S.muLongR ?? (S.muLong ?? 1.08) * 1.05;   // [trac] the rears' drive grip 5% above the fronts' (user: the rears let go a touch too easily on the gas)
  S.slideBrakeRear = S.slideBrakeRear ?? 0.8; S.brakeSideCap = S.brakeSideCap ?? 1; S.rearSlideBrake = S.rearSlideBrake ?? 1; S.rearSlideThr = S.rearSlideThr ?? 0.6; S.diveK = S.diveK ?? 1; S.diveSlideK = S.diveSlideK ?? 1;   // [drift] full weight transfer on the brakes in a grip corner again: braking into the turn is how a drift starts (the countersteer key now holds what comes)
  // the handbrake must lock the rear axle on any surface, at any speed (downforce included)
  S.handbrakeT = S.handbrakeT ?? 1.0 *   // [hb2] 1.9 -> 1.0x the rears' grip: still locks them, ~10% less yaw kick on the pull (user: the e-brake throws it too loose)
    S.muR * (S.muLong || 1.08) * S.mass * G * (1 - S.frontBias) * S.wheelR;
  // gearbox: six ratios spread geometrically from a first gear good for ~0.2 of top speed up to top speed at the redline
  S.topSpeed = sp.topKmh ? sp.topKmh / 3.6 : topSpeed(S);
  if (sp.topKmh && !S.realDrag) S.cdA = dragFor(S, S.topSpeed);       // drag sized so the car really tops out where its spec says ([fun] realDrag: its real drag, the top speed a governor's)
  if (!S.gears) {
    const wRed = S.redline * TAU / 60, n = clamp(Math.round(+sp.gears || 6), 4, 7), v1 = clamp(S.topSpeed * (n <= 4 ? 0.3 : 0.2), 14, 27), k = Math.pow(S.topSpeed * 1.07 / v1, 1 / (n - 1));   // top gear reaches top speed just past the power peak
    S.gears = []; for (let i = 0; i < n; i++) S.gears.push(wRed * S.wheelR / (v1 * Math.pow(k, i)) / S.final);
  }
  if (mods && mods.post) mods.post(S);   // [career] after the gearbox is laid out (a power mod keeps the stock ratios): the stock drag + aero parts, final drive, shift time
  // engine map: in each gear the torque is held to what the rear tires can put down in a straight line (plus a margin
  // that still lets a deliberate boot of throttle mid-corner break them loose). Fixed per gear, not a reaction to slip.
  { const put = (S.gearGrip ?? 1.12) * S.muR * (S.muLong || 1.08) * S.mass * G * (1 - S.frontBias + 0.08) * S.wheelR;
    S.gearCap = S.gears.map((g) => Math.min(1, put / (S.torqueNm * (S.driveK || 1) * g * S.final * 0.9))); }
  S.zeroTo100 = sp.zeroTo100 || zeroTo100(S);
  // [fun] rollover.js: the game's tarmac grip is ~1.5x a real tire's (for steering); the tires' sideways load is scaled back
  // to the car's real tire friction (rollK), so a slide (past the peak) loads it less than a gripping corner. [roll] Every
  // car: tireMu (the FUN class sets its own) from the compound, a real tire's peak on dry tarmac (bias-ply ~0.85, a period
  // radial 0.95, summer 1.0, max-performance 1.05, Cup / R888 class 1.15, slicks 1.5 before downforce). The rollover also
  // reads the body's box (height, ground clearance), the roll gradient (rollGain), the roll arm (rollArm: the center of
  // mass over the roll center, default 0.8 cgH) and the roll damping ratio (rollZeta, default 0.5).
  if (S.tireMu == null) S.tireMu = { bias: 0.85, old: 0.95, summer: 1.0, uhp: 1.05, track: 1.15, slick: 1.5 }[(RL && RL.cmp) || 'summer'] ?? 1.0;
  S.rollK = S.tireMu / Math.min(S.muF, S.muR);
  if (S.height == null) S.height = d.height || 1.35;
  if (S.clear == null) S.clear = d.groundClearance ?? 0.12;
  return S;
}

function dragFor(S, v) { return clamp((S.powerKW * 868 * (1 + ((S.driveK || 1) - 1) * 0.7) - S.crr * S.mass * G * v) / (0.5 * 1.2 * v * v * v), 0.36, 1.1); }
function topSpeed(S) { let v = 60; for (let i = 0; i < 40; i++) { const need = 0.5 * 1.2 * S.cdA * v * v * v + S.crr * S.mass * G * v; v *= Math.cbrt((S.powerKW * 880) / need); } return v; }
function zeroTo100(S) {
  let v = 0, t = 0; const dt = 0.01, driven = S.drivetrain === 'AWD' ? 1 : (1 - S.frontBias) + 0.12;
  while (v < 27.78 && t < 20) { const trac = S.muR * G * Math.min(1, driven), pw = (S.powerKW * 880 * 0.9) / (S.mass * Math.max(v, 4)); v += Math.min(trac, pw) * dt; t += dt; }
  return t + 0.25;
}

// ---------------------------------------------------------------------------------------------- measured behavior
const H = 1 / 240, DEG = Math.PI / 180;
const IN = () => ({ steer: 0, digital: false, throttle: 0, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false });
function run(v, secs, opt, fn) { const inp = IN(), n = Math.round(secs / H); for (let i = 0; i < n; i++) { if (fn(i * H, inp) === false) break; v.step(H, inp, null, opt); } }

// Drives the car through the test programme. ~25,000 physics steps, a few tens of milliseconds.
export function measure(S) {
  const auto = { auto: true, assist: 0.65 }, raw = { auto: true, assist: 0 }, M = {};
  // launch → top speed: throttle to the floor, the default assist doing the launch (what a player gets)
  let v = new Vehicle(S); v.reset(0, 0, 0, 0); let t = 0, vPrev = 0, tPrev = 0;
  run(v, 70, auto, (tt, i) => { i.throttle = 1; t = tt; const k = v.speed * 3.6; if (!M.t30 && k >= 30) M.t30 = tt; if (!M.t100 && k >= 100) M.t100 = tt; if (!M.t200 && k >= 200) M.t200 = tt; if (!M.qm && Math.hypot(v.x, v.z) >= 402.3) M.qm = tt; if (tt - tPrev >= 2) { if (v.speed - vPrev < 0.12 && tt > 8) return false; vPrev = v.speed; tPrev = tt; } });
  M.top = v.speed * 3.6; M.t30 = M.t30 || 99; M.t100 = M.t100 || 99; M.t200 = M.t200 || 99; M.qm = M.qm || 99;
  // braking 100 → 0 ([fun] a car that cannot reach 100 brakes from 85% of its top speed; brakeG: the mean deceleration, g)
  const vb = Math.min(100, 0.85 * M.top) / 3.6;
  v = new Vehicle(S); v.reset(0, 0, 0, vb); run(v, 8, auto, (tt, i) => { i.brake = 1; if (Math.hypot(v.vx, v.vz) < 0.3) return false; }); M.brake = Math.hypot(v.x, v.z); M.brakeG = vb * vb / (2 * Math.max(M.brake, 0.1)) / G;
  // skidpad: hold a 40 m circle while the speed creeps up; best lateral g kept on line without sliding
  { const R = 40; v = new Vehicle(S); let target = Math.sqrt(0.7 * Math.min(S.muF, S.muR) * G * R), best = 0, lost = 0; v.reset(R, 0, Math.PI, target);
    run(v, 22, raw, (tt, i) => { target += H * 0.5; const rad = Math.hypot(v.x, v.z), he = Math.atan2(Math.sin(Math.atan2(v.z, -v.x) - v.h), Math.cos(Math.atan2(v.z, -v.x) - v.h)), lock = S.steerLock * (1 + (S.steerHigh - 1) * clamp((v.speed - 12) / 45, 0, 1));
      i.steer = clamp(-(Math.atan(S.wheelbase / R) + he * 1.6 + (rad - R) * 0.12) / lock, -1, 1); i.throttle = clamp((target - v.speed) * 0.5 + 0.12 + v.speed * 0.006, 0, 1);
      if (Math.abs(rad - R) < 1.2 && Math.abs(v.beta) < 9 * DEG) { const g = v.speed * v.speed / R / G; if (g > best) best = g; lost = 0; } else if ((lost += H) > 1.2) return false; });
    M.g = best; }
  // on the keys with the default assist, from 85 km/h: (a) Space for a third of a second, then the key held with the gas down
  // until 3.5 s, then let go; (b) no handbrake, just turn in and floor it
  const vs = Math.min(85, 0.8 * M.top) / 3.6;   // ([fun] a golf cart tops out at 31 km/h: its slides start from 80% of that)
  const slide = (hb) => { v = new Vehicle(S); v.reset(0, 0, 0, vs); let ks = 0, peak = 0, at = 0, kmh = 0, rec = null, snap = 0, sg = 1;
    run(v, 7.5, auto, (tt, i) => { const key = tt < 3.5 ? -1 : 0; ks += clamp(key - ks, -(key ? 9 : 12) * H, (key ? 9 : 12) * H); i.steer = ks; i.digital = true; i.throttle = 1; i.handbrake = hb && tt > 0.15 && tt < 0.5 ? 1 : 0;
      const b = v.beta / DEG; if (tt < 1.6 && Math.abs(b) > peak) peak = Math.abs(b); if (tt > 3.4 && tt < 3.5) { at = Math.abs(b); kmh = v.speed * 3.6; sg = Math.sign(b); } if (tt > 3.5) { if (rec === null && Math.abs(b) < 8) rec = tt - 3.5; if (-b * sg > snap) snap = -b * sg; } });
    return { peak, at, kmh, rec: rec === null ? 4 : rec, snap }; };
  const hb = slide(true), pw = slide(false);
  M.hbPeak = hb.peak; M.hold = hb.at; M.holdKmh = hb.kmh; M.rec = hb.rec; M.snap = hb.snap; M.powerPeak = pw.peak; M.powerHold = pw.at;
  // raw steering (assist 0): the same handbrake entry, then a driver who only keeps the front wheels a little inside the
  // direction of travel (0.12 s late) on a steady 60% throttle. How far does the tail swing in the next two seconds?
  // A forgiving car settles around 45 degrees; a snappy one is past 70 and still going.
  { v = new Vehicle(S); v.reset(0, 0, 0, vs); const q = []; let pk = 0;
    run(v, 2.4, raw, (tt, i) => { const lock = S.steerLock * (1 + (S.steerHigh - 1) * clamp((v.speed - 12) / 45, 0, 1)), al = Math.atan2(v.vlat - v.r * v.lf, Math.abs(v.u) + 1.5);
      q.push(clamp((al + v.betaDot * 0.12 - (tt < 0.6 ? 1.3 : 0.6) * S.slipPeakA) / lock, -1, 1)); i.steer = q.length > 29 ? q.shift() : q[0]; i.handbrake = tt > 0.15 && tt < 0.55 ? 1 : 0; i.throttle = 0.6;
      const b = Math.abs(v.beta) / DEG; if (b > pk) pk = b; });
    M.rawSwing = pk; }
  return M;
}

const memo = new Map();
export function measured(S) { const k = S.id || S; if (!memo.has(k)) memo.set(k, measure(S)); return memo.get(k); }

// 0..10 garage bars from the measurements. The scales are absolute (not relative to the current car list), so a new
// car slots in without moving the others.
// [lead] garage ratings as set by the designer (0-10), shown as-is; the measured numbers stay in .real / .measured
// [rate] speed, acceleration, control, drift, braking on decimals, 0.5 .. 9.8 (no perfect 0 or 10: headroom both ends).
// SPEED: real top speed (180 km/h 1.5 .. 480 km/h 9.8). ACCEL: real 0-100 on a log scale (1.8 s 9.8 .. 10 s 0.8, ^1.75 so
// the top is spread: Nevera R 9.8, Model S Plaid 9.5, the F1 car 9.2). BRAKING: measured 100-0 (cars.js measure). CONTROL and
// DRIFT: each car's real-world drift reputation (the scene, reviews: the drift chassis high, AWD / EVs / slicks low, the 930,
// F40 and Viper hard to keep), 1..10 mapped onto 0.6..9.6, blended with the measured side (dev/rate.mjs at grip 1.4: a lagged
// human's angle spread and reach, lift-off, raw swing, spins; entry rate, power-over): control 60/40, drift 70/30 on road
// tires (on slicks and track tires the quick light chassis read as eager on entry, which is not drifting: reputation only).
export const STATS = {
  // [tc] after the heavy-car grip calibration (and the Plaid's split): CONTROL and DRIFT moved by the measured change times its
  // weight (control 0.4, drift 0.75): tesla control 8.0 -> 8.6, drift 4.3 -> 4.9; nevera drift 6.0 -> 7.0 (sti control kept at 7.3: its measured drop is rig noise at a threshold)
  // [uiv2] s13 hand-adjusted for the stock starter (140 kW, no angle kit, 1.5-way): was [3.0, 4.0, 6.8, 8.9, 2.1]; dev/rate.mjs
  // measured speed 2.8 -> 2.6, accel 2.6 -> 2.2, control 9.7 / drift 4.2 unchanged on its raw scale (see the commit)
  // [char] DRIFT (4th) = 3/4 measured, 1/4 reputation: dev/rate.mjs feel (best of handbrake / clutch kick / power / lift entry, a
  // driver reacting 0.15-0.25 s late on stick and keys: seconds held at 20-55 deg of 6, the spread, spins, the angle reached)
  p930: [3.4, 5.5, 3.0, 6.0, 2.6], z432: [2.3, 2.7, 6.3, 8.1, 1.9], mx5: [2.0, 1.9, 7.8, 8.0, 1.8], laurel: [2.3, 3.3, 6.4, 8.0, 2.3],
  delta: [2.6, 5.3, 7.1, 7.3, 2.2], altezza: [2.9, 3.5, 7.0, 6.8, 2.1], r33: [3.4, 5.7, 7.5, 1.0, 2.6], ae86: [1.8, 2.2, 7.6, 8.7, 1.8],
  r32: [3.4, 5.4, 8.3, 3.8, 2.6], s2000: [3.2, 5.0, 5.8, 8.7, 2.3], veloce: [5.5, 7.3, 3.4, 7.0, 2.7], sti: [3.6, 6.2, 7.3, 3.6, 2.5],
  fc3s: [3.0, 4.1, 7.3, 7.9, 2.4], s13: [2.9, 3.6, 6.6, 8.3, 2.1], ronin: [3.9, 6.2, 8.4, 7.1, 2.6], e30: [3.0, 3.9, 8.4, 8.1, 2.3],
  z33: [3.4, 5.2, 7.3, 5.7, 2.8], brz: [2.8, 4.6, 8.4, 7.5, 2.4], kaiju: [3.4, 6.0, 7.0, 5.9, 2.9], s14rb: [3.0, 4.7, 7.2, 8.6, 2.7],
  viper: [5.0, 8.0, 5.4, 6.0, 3.5], e36: [3.4, 5.0, 7.8, 7.6, 2.7], s14: [3.2, 4.7, 7.1, 8.8, 2.3], ioniq5n: [3.7, 8.2, 6.6, 5.9, 2.4],
  gr86: [2.8, 4.6, 7.2, 8.9, 2.5], lc500: [4.0, 6.5, 6.7, 7.9, 3.0], spindle: [3.6, 5.9, 6.8, 9.0, 2.6], zgt4: [3.7, 7.6, 8.6, 0.9, 5.3],
  markii: [3.2, 6.3, 6.3, 8.6, 2.3], tesla: [5.4, 9.5, 8.6, 4.9, 3.4], rtr: [3.4, 6.5, 6.2, 7.8, 3.2], taycan: [5.0, 9.6, 6.9, 0.9, 2.7],
  a90: [3.4, 7.1, 7.0, 8.2, 3.0], r35: [5.2, 8.7, 8.4, 6.7, 3.1], missile: [3.3, 5.2, 7.8, 8.5, 2.4],
  gt500: [4.5, 8.0, 6.5, 7.6, 3.0], c6: [5.7, 8.0, 5.8, 7.9, 3.4], amggt3: [4.4, 8.2, 8.9, 0.8, 6.5], tempesta: [6.2, 8.8, 8.2, 4.2, 3.6],
  m4gt3: [4.5, 8.5, 9.0, 0.7, 6.6], sturm: [4.7, 8.5, 8.2, 4.6, 3.9], hoonicorn: [4.0, 9.7, 4.8, 7.6, 3.7], rival: [4.4, 8.4, 8.0, 6.8, 3.1],
  nevera: [7.9, 9.8, 7.7, 7.0, 4.0], lc70: [5.4, 8.7, 8.8, 0.5, 8.6], skoll: [9.8, 9.3, 7.6, 5.3, 4.1], r18: [5.7, 8.8, 7.3, 0.5, 8.9],
  f1: [5.7, 9.2, 8.8, 0.5, 9.8],
  // [c3] batch 3 (same scales): m4 traction-limited, hard to hold once loose; z32 a heavy GT, a moderate drifter; chaser an easy, stable drift sedan
  m4: [3.4, 7.6, 6.0, 7.3, 3.2], z32: [3.4, 5.4, 7.2, 8.4, 2.6], chaser: [3.3, 4.7, 7.6, 8.4, 2.8],
};
// [fun] cars without hand-set bars (the FUN class) are rated on absolute real-world scales that run on below the fleet's
// (STATS above: the same scales, read off the 50 hand-rated cars), so a 30 km/h golf cart and a 30 s motorhome are near the
// bottom and every bar rises with the real number: SPEED 1.5 at 180 km/h, + 8.3 per 300 km/h (Jesko 9.8), linear to 0 at
// 20 km/h below it. ACCEL from the measured 0-100: the fleet's log scale (1.8 s 9.8, 3 s ~8.2, 5 s ~6.2, 9 s 2.6), then
// 14 s 1.3, 20 s 0.9, 30 s 0.55, 60 s 0.2. [cart] A vehicle that never reaches 100 (the golf cart, governed at 40 km/h) is
// rated on its 0-30 km/h, read as the 0-100 a car with that launch makes (x4: the road fleet's median 0-100 / 0-30), not as
// none at all. BRAKING from the measured deceleration
// (from 100 km/h, or 85% of the top speed): 0.98 g (an S13 on its 205s) 2.1, + 5.2 per g above (F1 ~9.8), falling as g^2.5
// below. CONTROL / DRIFT: the measured scores (below) blended with each vehicle's real reputation (FUN_REP, 1-10 -> 0.6-9.6),
// 60/40 and 70/30 as the fleet's were.
const FUN_REP = { keitruck: [6, 6], golfcart: [6, 3], gokart: [8, 7.5], quad: [2.5, 6], slingshot: [4, 6], cybertruck: [3.5, 3], rv: [2.5, 2], ct680: [3, 2] };
export const speedBar = (kmh) => kmh >= 180 ? 1.5 + 8.3 * (kmh - 180) / 300 : 1.5 * clamp((kmh - 20) / 160, 0, 1);
export function accelBar(t) {
  if (!(t > 0) || t >= 98) return 0.1;
  if (t <= 9) return 0.8 + 9 * Math.pow(clamp((Math.log(10) - Math.log(t)) / (Math.log(10) - Math.log(1.8)), 0, 1), 1 / 1.75);
  const A = [[9, 2.63], [14, 1.3], [20, 0.9], [30, 0.55], [60, 0.2]];
  for (let i = 1; i < A.length; i++) if (t <= A[i][0]) { const k = Math.log(t / A[i - 1][0]) / Math.log(A[i][0] / A[i - 1][0]); return A[i - 1][1] + (A[i][1] - A[i - 1][1]) * k; }
  return 0.2;
}
export const brakeBar = (g) => g >= 0.98 ? 2.1 + 5.2 * (g - 0.98) : 2.1 * Math.pow(Math.max(g, 0) / 0.98, 2.5);
export function ratings(S) {
  const M = measured(S), r1 = (x) => Math.round(x * 10) / 10;
  const speed = map(M.top, 180, 470, 3, 10);
  // acceleration: 0-100 (launch, traction) and 100-200 (power)
  const accel = clamp(0.55 * map(M.t100, 6.5, 2.2, 2.5, 10) + 0.45 * map(Math.min(M.t200 - M.t100, 30), 18, 2.3, 2.5, 10), 2, 10);
  // control: how forgiving the car is. How far the tail swings on raw steering after a handbrake entry, how quickly it
  // straightens when you let go, how little it snaps back the other way, how much it grips, and whether it stays planted
  // when you simply turn in and floor it
  const control = clamp(2.2 + map(M.rawSwing, 92, 55, 0, 3.4) + map(M.rec, 3.2, 1.0, 0, 1.6) + map(M.g, 0.9, 1.6, 0, 1.8) - map(M.snap, 3, 25, 0, 1.2) - map(M.powerPeak, 12, 45, 0, 1.4) + map(M.brake, 40, 27, 0, 0.8), 2, 10);
  // drift: how readily it goes sideways and how well it stays there. Angle from a handbrake tap, angle and speed still
  // carried three seconds later on the throttle, and whether power alone will break it loose
  const drift0 = clamp(1.2 + map(M.hbPeak, 25, 55, 0, 2.2) + map(M.hold, 15, 48, 0, 2.6) + map(M.holdKmh, 40, 75, 0, 1.6) + map(M.powerPeak, 8, 40, 0, 1.6) + map(M.powerHold, 10, 45, 0, 0.8), 2, 10);
  // [fun2] what the timed runs cannot see but a driver uses to start and hold a drift: how hard the clutch can be kicked
  // (clutchCap, a clutch pedal only) and how much the differential locks (diffTBR; none = a spool, kart and quad). Without
  // these a drivetrain part (LSD, clutch) left every bar where it was on hover
  const drift = drift0 + (S.noClutch ? 0 : map(S.clutchCap ?? 1.6, 1.6, 2.32, 0, 0.45)) + (S.diffMotors ? 0 : map(S.diffTBR ?? 6, 1, 6, 0, 0.5));
  const braking = map(M.brake, 41, 26, 3.5, 10);
  const F = STATS[S.id], base = String(S.id || '').split('#')[0], rep = !STATS[base] && FUN_REP[base];
  const lim = (x) => r1(clamp(x, 0.1, 9.8));
  const stats = F ? { speed: F[0], accel: F[1], control: F[2], drift: F[3], braking: F[4] }
    : rep ? { speed: lim(speedBar(M.top)), accel: lim(accelBar(M.t100 < 98 ? M.t100 : 4 * M.t30)), control: lim(0.6 * control + 0.4 * (rep[0] - 0.4)), drift: lim(0.7 * drift + 0.3 * (rep[1] - 0.4)), braking: lim(brakeBar(M.brakeG)) }
    : { speed: r1(speed), accel: r1(accel), control: r1(control), drift: r1(drift), braking: r1(braking) };
  return { stats,
    real: { hp: Math.round(S.powerKW * 1.341), kg: Math.round(S.mass), topKmh: Math.round(M.top), zeroTo100: M.t100 >= 98 ? null : Math.round(M.t100 * 10) / 10, zeroTo200: Math.round(M.t200 * 10) / 10, quarterMile: Math.round(M.qm * 10) / 10, brake100m: Math.round(M.brake * 10) / 10, skidpadG: Math.round(M.g * 100) / 100 },
    measured: M };
}

// placeholder used until the real manifest is available
export const FALLBACK_CAR = { id: 'proto', name: 'PROTOTYPE', class: 'coupe', resembles: '', dims: { length: 4.45, width: 1.78, height: 1.28, wheelbase: 2.55, trackF: 1.52, trackR: 1.5, wheelRadius: 0.32, wheelWidth: 0.24 }, wheels: [[-0.76, 0.32, -1.3], [0.76, 0.32, -1.3], [-0.75, 0.32, 1.25], [0.75, 0.32, 1.25]], exhausts: [[0.4, 0.3, 2.25]], headlights: [[-0.6, 0.65, -2.1], [0.6, 0.65, -2.1]], taillights: [[-0.6, 0.75, 2.2], [0.6, 0.75, 2.2]], paints: [0xc8102e, 0xf2f2f2, 0x1b1d22, 0x1f6fd0, 0xf2b20c, 0x2e7d4f], spec: { drivetrain: 'RWD', powerKW: 184, torqueNm: 275, massKg: 1240, redline: 7200, cylinders: 4, turbo: true, engine: 'i4' } };
