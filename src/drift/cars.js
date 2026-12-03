// Turns a car's manifest entry (dimensions + real-world spec) into the full physics spec the Vehicle uses,
// and into the 0..10 garage ratings. Everything shown in the garage is computed from the numbers that drive the car.
const G = 9.81, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const map = (v, a, b, c, d) => c + (d - c) * clamp((v - a) / (b - a), 0, 1);

// per-car character overrides (keyed by manifest id); anything here wins over the derived defaults
export const TUNE = {
  kite: { muF: 1.1, muR: 0.98, steerLock: 0.9, slipPeakA: 0.155 },                                  // forgiving: breaks away early and gently
  sledge: { muF: 0.98, muR: 0.9, slipPeakA: 0.19, slipPeakK: 0.14, tireSlide: 0.9, steerLock: 0.8, rollGain: 0.0105, pitchGain: 0.009, cgH: 0.55, brakeForceK: 0.95, cdA: 0.86, clA: 0.02 },   // tall sidewalls, drum brakes, lots of body roll
  brawler: { muF: 1.12, muR: 1.02, steerLock: 0.86, cdA: 0.74, clA: 0.18 },
  sturm: { muF: 1.2, muR: 1.2, slipPeakA: 0.125, steerLock: 0.8, cdA: 0.78, clA: 1.3, aeroBal: 0.38, yawInertia: 0.92, cgH: 0.44 },   // big wing, rear engine: grip, then a pendulum
  veloce: { muF: 1.12, muR: 1.1, slipPeakA: 0.135, steerLock: 0.82, spool: 1.9, cdA: 0.62, clA: 0.5, cgH: 0.4, yawInertia: 0.9 },   // old-school turbo lag
  skoll: { muF: 1.22, muR: 1.2, slipPeakA: 0.125, steerLock: 0.8, spool: 2.6, cdA: 0.72, clA: 2.2, aeroBal: 0.4, cgH: 0.41 },
};

export function buildSpec(car) {
  const sp = car.spec || {}, d = car.dims || {};
  const L0 = String(sp.layout || '').toLowerCase(), layout = L0 === 'mid' || L0 === 'mr' ? 'MR' : L0 === 'rear' || L0 === 'rr' ? 'RR' : L0 ? 'FR' : (car.class === 'super' || car.class === 'hyper' ? 'MR' : 'FR');
  const S = {
    id: car.id, mass: sp.massKg || 1350, powerKW: sp.powerKW || 220, torqueNm: sp.torqueNm || 360, redline: sp.redline || 7200, idle: sp.idle || 900,
    drivetrain: sp.drivetrain === 'AWD' ? 'AWD' : 'RWD', rearSplit: 0.72, turbo: !!sp.turbo, engine: sp.engine || 'i4', cylinders: sp.cylinders || 4,
    wheelbase: d.wheelbase || 2.6, track: ((d.trackF || 1.55) + (d.trackR || 1.55)) / 2, wheelR: d.wheelRadius || 0.33, length: d.length || 4.5, width: Math.min(d.width || 1.8, ((d.trackF || 1.55) + (d.trackR || 1.55)) / 2 + 0.34),
    frontBias: sp.weightFront || (layout === 'MR' ? 0.43 : layout === 'RR' ? 0.39 : 0.53), cgH: 0.47, layout,
    muF: 1.14, muR: 1.04, tireSlide: 0.87, slipPeakA: 0.145, slipPeakK: 0.115, loadSens: 0.07,
    steerLock: 0.84, steerHigh: 0.5, brakeBias: 0.62,
    cdA: 0.66, clA: 0.25, aeroBal: 0.42, rollF: 0.57, crr: 0.014,
    torquePeak: 0.58, powerPeak: 0.87, launchRpm: 4300, spool: 3.4, shiftTime: 0.13, reverse: 3.3, final: 3.9,
    pitchGain: 0.0058, rollGain: 0.0068, yawInertia: 1, engineInertia: 0.16,
    ...(sp.tune || {}), ...(TUNE[car.id] || {}),
  };
  S.tyreSlide = S.tireSlide;                                        // the vehicle model's own name for it
  S.brakeForce = S.brakeForce || S.mass * G * 1.22 * (S.brakeForceK || 1);
  // the handbrake must lock the rear axle on any surface, at any speed (downforce included)
  S.handbrakeT = S.handbrakeT || 1.9 * S.muR * (S.muLong || 1.08) * S.mass * G * (1 - S.frontBias) * S.wheelR;
  // gearbox: six ratios spread geometrically from a first gear good for ~0.2 of top speed up to top speed at the redline
  S.topSpeed = sp.topKmh ? sp.topKmh / 3.6 : topSpeed(S);
  if (sp.topKmh) S.cdA = dragFor(S, S.topSpeed);                      // drag sized so the car really tops out where its spec says
  if (!S.gears) {
    const wRed = S.redline * TAU / 60, n = clamp(Math.round(+sp.gears || 6), 4, 7), v1 = clamp(S.topSpeed * (n <= 4 ? 0.3 : 0.2), 14, 27), k = Math.pow(S.topSpeed * 1.03 / v1, 1 / (n - 1));
    S.gears = []; for (let i = 0; i < n; i++) S.gears.push(wRed * S.wheelR / (v1 * Math.pow(k, i)) / S.final);
  }
  S.zeroTo100 = sp.zeroTo100 || zeroTo100(S);
  return S;
}

function dragFor(S, v) { return clamp((S.powerKW * 880 - S.crr * S.mass * G * v) / (0.5 * 1.2 * v * v * v), 0.42, 1.1); }
function topSpeed(S) { let v = 60; for (let i = 0; i < 40; i++) { const need = 0.5 * 1.2 * S.cdA * v * v * v + S.crr * S.mass * G * v; v *= Math.cbrt((S.powerKW * 880) / need); } return v; }
function zeroTo100(S) {
  let v = 0, t = 0; const dt = 0.01, driven = S.drivetrain === 'AWD' ? 1 : (1 - S.frontBias) + 0.12;
  while (v < 27.78 && t < 20) { const trac = S.muR * G * Math.min(1, driven), pw = (S.powerKW * 880 * 0.9) / (S.mass * Math.max(v, 4)); v += Math.min(trac, pw) * dt; t += dt; }
  return t + 0.25;
}

export function ratings(S) {
  const pw = S.powerKW / S.mass * 1000;                               // W/kg
  const rearGrip = S.muR * (1 - S.frontBias);
  const speed = map(S.topSpeed * 3.6, 190, 470, 3.5, 10);
  // acceleration follows power-to-weight (launches are traction-limited for every rear-drive car)
  const accel = clamp(3 + 7 * (1 - Math.exp(-(pw - 100) / 260)), 2, 10);
  // control: grip and balance help; power, weight, a far-off weight split, body roll and turbo lag all hurt
  const control = clamp(10.4 - pw / 120 - (S.mass - 1100) / 380 - Math.abs(S.frontBias - 0.52) * 9 + (S.muF + S.muR - 2.1) * 8 - (S.rollGain - 0.0068) * 400 - (S.turbo ? (3.4 - S.spool) * 0.6 : 0), 2, 10);
  const drift = clamp(3.6 + (pw / rearGrip) / 105 + (S.steerLock - 0.7) * 9 - (S.drivetrain === 'AWD' ? 1.6 : 0) - Math.abs(S.wheelbase - 2.62) * 2.2, 2, 10);
  const braking = clamp(8.6 - (S.mass - 1250) / 260 + (S.muF - 1.1) * 8 + S.clA * 1.2, 2, 10);
  const r1 = (x) => Math.round(x * 10) / 10;
  return { stats: { speed: r1(speed), accel: r1(accel), control: r1(control), drift: r1(drift), braking: r1(braking) }, real: { hp: Math.round(S.powerKW * 1.341), kg: Math.round(S.mass), topKmh: Math.round(S.topSpeed * 3.6), zeroTo100: Math.round(S.zeroTo100 * 10) / 10 } };
}

// placeholder used until the real manifest is available
export const FALLBACK_CAR = { id: 'proto', name: 'PROTOTYPE', class: 'coupe', resembles: '', dims: { length: 4.45, width: 1.78, height: 1.28, wheelbase: 2.55, trackF: 1.52, trackR: 1.5, wheelRadius: 0.32, wheelWidth: 0.24 }, wheels: [[-0.76, 0.32, -1.3], [0.76, 0.32, -1.3], [-0.75, 0.32, 1.25], [0.75, 0.32, 1.25]], exhausts: [[0.4, 0.3, 2.25]], headlights: [[-0.6, 0.65, -2.1], [0.6, 0.65, -2.1]], taillights: [[-0.6, 0.75, 2.2], [0.6, 0.75, 2.2]], paints: [0xc8102e, 0xf2f2f2, 0x1b1d22, 0x1f6fd0, 0xf2b20c, 0x2e7d4f], spec: { drivetrain: 'RWD', powerKW: 184, torqueNm: 275, massKg: 1240, redline: 7200, cylinders: 4, turbo: true, engine: 'i4' } };
