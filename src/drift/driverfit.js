// [driver] per-car driver fit, measured from each car's own cabin mesh (dev/driverfit.html: true cross-sections through
// the seat, the steering wheel and the footwell, then close-up stills of the posed driver in every car). Car body frame:
// metres, +X right, +Y up, -Z forward. RHD cars have the wheel at +X.
//   seat:     [x, y, z] of the crease where the backrest meets the cushion (x = the seat's centre line)
//   back:     backrest angle from vertical (deg) ; cush: cushion rise toward its front edge (deg)
//   wheel:    [x, y, z] steering wheel centre ; r: rim radius to the middle of the grip (m) ; tilt: rake of the wheel face from vertical (deg, top away from the driver)
//   pedal:    [y, z] where the ball of the right foot meets the accelerator face (left foot on the clutch / rest at the same depth unless pedalL)
//   pedalAng: pedal face angle from horizontal (deg) ; footR / footL: lateral offset of each foot from the seat centre
//   head (checked with dev/driverfit.html F.headrest / F.headSheet: the head centred on the headrest, its centre about 3 cm
//   under the headrest's top, the back of the head a few cm in front of the cushion, clear of the headliner):
//   drop: sunk deeper along the backrest (m: a seat modeled high under a low roof), raise: a headrest on posts pulled up
//   (driver.js editCabin), neck: the neck leaned back (+) or forward (-) toward the headrest; with the helmet on (every car) its
//   shell must clear the headliner: drop / back give it room where the roof is low
//   optional: sinkC / sinkB (cushion / backrest compression), grip (deg above nine and three), neck, look, armReach (default 0.99),
//             hide (bounds of a mannequin modeled into the car, cut out), slide (the seat moved along its rails): driver.js editCabin
export const DRIVER_FIT = {
  ae86: { seat: [0.36, 0.35, 0.16], back: 31, cush: 3, wheel: [0.36, 0.757, -0.277], r: 0.152, tilt: 18, pedal: [0.33, -0.79], pedalAng: 55, drop: 0.024, neck: 0.2 },
  s13: { seat: [-0.385, 0.23, 0.246], back: 30, cush: 14, wheel: [-0.345, 0.647, -0.123], r: 0.152, tilt: 18, pedal: [0.22, -0.63], pedalAng: 55, neck: 0.19 },
  laurel: { seat: [0.38, 0.33, 0.3], back: 19, cush: 4, wheel: [0.38, 0.77, -0.19], r: 0.15, tilt: 15, pedal: [0.3, -0.62], pedalAng: 55, hide: [[[0.09, 0.44, -0.26], [0.69, 1.13, 0.36]]], drop: 0.12 },
  e30: { seat: [-0.348, 0.43, 0.21], back: 22, cush: 5, wheel: [-0.315, 0.819, -0.261], r: 0.165, tilt: 28, pedal: [0.33, -0.68], pedalAng: 55, raise: { dy: 0.08, box: [[-0.481,  0.858,  0.382],  [-0.209,  1.07,  0.538]] }, drop: 0.042 },
  fc3s: { seat: [0.34, 0.35, 0.37], back: 22, cush: 5, wheel: [0.34, 0.735, -0.14], r: 0.15, tilt: 8, pedal: [0.3, -0.6], pedalAng: 55, hide: [[[0.07, 0.52, -0.2], [0.61, 1.09, 0.56]]], drop: 0.153, neck: 0.16 },
  altezza: { seat: [0.33, 0.354, 0.21], back: 26, cush: 7, wheel: [0.33, 0.787, -0.241], r: 0.152, tilt: 20, pedal: [0.3, -0.8], pedalAng: 60, neck: -0.15 },
  gr86: { seat: [-0.357, 0.28, 0.215], back: 24, cush: 15, wheel: [-0.357, 0.749, -0.202], r: 0.168, tilt: 14, pedal: [0.3, -0.76], pedalAng: 60, neck: 0.3 },
  brz: { seat: [-0.357, 0.28, 0.23], back: 26, cush: 15, wheel: [-0.357, 0.762, -0.2], r: 0.168, tilt: 15, pedal: [0.31, -0.77], pedalAng: 60 },
  s14: { seat: [0.335, 0.36, 0.33], back: 14, cush: 5, wheel: [0.335, 0.756, -0.207], r: 0.175, tilt: 17, pedal: [0.36, -0.69], pedalAng: 65, drop: 0.032 },
  s14rb: { seat: [0.356, 0.3, 0.38], back: 16, cush: 6, wheel: [0.356, 0.714, -0.184], r: 0.18, tilt: 17, pedal: [0.32, -0.69], pedalAng: 65 },
  missile: { seat: [0.358, 0.25, 0.296], back: 24, cush: 4, wheel: [0.358, 0.679, -0.144], r: 0.152, tilt: 19, pedal: [0.28, -0.78], pedalAng: 65 },
  s2000: { seat: [-0.363, 0.28, 0.54], back: 15, cush: 4, wheel: [-0.363, 0.69, 0.04], r: 0.15, tilt: 18, pedal: [0.25, -0.55], pedalAng: 50, drop: 0.014, neck: 0.15 },
  z33: { seat: [-0.348, 0.41, 0.21], back: 27, cush: 3, wheel: [-0.405, 0.844, -0.214], r: 0.168, tilt: 17, pedal: [0.38, -0.52], pedalAng: 60, slide: { dz: -0.2, box: [[-0.66, 0.28, -0.12], [-0.05, 1.2, 0.72]] }, neck: -0.2 },
  spindle: { seat: [-0.388, 0.33, 0.35], back: 21, cush: 4, wheel: [-0.388, 0.732, -0.109], r: 0.155, tilt: 22, pedal: [0.32, -0.66], pedalAng: 65, drop: 0.072, neck: 0.22 },
  kaiju: { seat: [0.402, 0.428, 0.37], back: 21, cush: 3, wheel: [0.375, 0.792, -0.115], r: 0.162, tilt: 16, pedal: [0.4, -0.48], pedalAng: 47, drop: 0.091, neck: 0.16 },
  r32: { seat: [0.369, 0.414, 0.294], back: 19, cush: 2, wheel: [0.344, 0.811, -0.266], r: 0.164, tilt: 21, pedal: [0.42, -0.72], pedalAng: 60, drop: 0.085, neck: 0.21 },
  r33: { seat: [0.38, 0.25, 0.16], back: 25, cush: 5, wheel: [0.38, 0.736, -0.278], r: 0.172, tilt: 18, pedal: [0.36, -0.82], pedalAng: 55 },
  ronin: { seat: [0.352, 0.374, 0.26], back: 15, cush: 6, wheel: [0.352, 0.829, -0.288], r: 0.162, tilt: 22, pedal: [0.5, -0.74], pedalAng: 65 },
  a90: { seat: [-0.357, 0.284, 0.39], back: 25, cush: 13, wheel: [-0.357, 0.721, -0.012], r: 0.165, tilt: 18, pedal: [0.3, -0.55], pedalAng: 55, neck: 0.2 },
  brawler: { seat: [-0.375, 0.414, 0.344], back: 20, cush: 11, wheel: [-0.375, 0.888, -0.158], r: 0.17, tilt: 22, pedal: [0.46, -0.72], pedalAng: 60, neck: 0.22 },
  rtr: { seat: [-0.38, 0.4, 0.38], back: 22, cush: 15, wheel: [-0.38, 0.874, -0.14], r: 0.175, tilt: 22, pedal: [0.31, -0.66], pedalAng: 50, neck: 0.21 },
  rival: { seat: [-0.328, 0.3, 0.314], back: 15, cush: 6, wheel: [-0.328, 0.76, -0.28], r: 0.185, tilt: 10, pedal: [0.28, -0.67], pedalAng: 65, neck: 0.3 },
  c6: { seat: [-0.384, 0.27, 0.48], back: 22, cush: 9, wheel: [-0.384, 0.729, -0.056], r: 0.17, tilt: 17, pedal: [0.3, -0.6], pedalAng: 60, neck: 0.3 },
  r35: { seat: [-0.36, 0.374, 0.266], back: 24, cush: 8, wheel: [-0.36, 0.83, -0.18], r: 0.172, tilt: 18, pedal: [0.34, -0.77], pedalAng: 60, neck: 0.3 },
  sturm: { seat: [-0.35, 0.3, 0.214], back: 24, cush: 13, wheel: [-0.35, 0.79, -0.241], r: 0.16, tilt: 16, pedal: [0.38, -0.8], pedalAng: 55, neck: 0.28 },
  veloce: { seat: [-0.323, 0.18, 0.02], back: 20, cush: 10, wheel: [-0.323, 0.627, -0.46], r: 0.165, tilt: 29, pedal: [0.22, -0.92], pedalAng: 70, drop: 0.032, neck: 0.13 },
  tempesta: { seat: [-0.381, 0.13, -0.02], back: 22, cush: 19, wheel: [-0.381, 0.7, -0.475], r: 0.17, tilt: 16, pedal: [0.32, -1.04], pedalAng: 60, neck: 0.15 },
  skoll: { seat: [-0.304, 0.19, 0.02], back: 22, cush: 17, wheel: [-0.334, 0.69, -0.5], r: 0.15, tilt: 25, pedal: [0.28, -1.08], pedalAng: 70, neck: 0.3 },
  tesla: { seat: [-0.395, 0.43, 0.194], back: 19, cush: 15, wheel: [-0.395, 0.85, -0.29], r: 0.17, tilt: 20, pedal: [0.42, -0.84], pedalAng: 60 },
  // [f1] the formula car: center seat, lying back with the feet up in the nose, a small wheel close to the chest, a helmet
  f1: { seat: [0, 0.1, -0.33], back: 40, cush: 20, wheel: [0, 0.583, -0.747], r: 0.12, tilt: 30, pedal: [0.33, -1.3], pedalAng: 70, footR: 0.09, footL: 0.09, helmet: true },
  // [cA] car batch A, measured the same way (dev/driverfit.html sections + stills)
  mx5: { seat: [-0.37, 0.31, 0.42], back: 24, cush: 8, wheel: [-0.37, 0.71, -0.1], r: 0.18, tilt: 15, pedal: [0.3, -0.72], pedalAng: 55 },
  z432: { seat: [0.36, 0.34, 0.66], back: 16, cush: 5, wheel: [0.36, 0.74, 0.16], r: 0.19, tilt: 28, pedal: [0.36, -0.38], pedalAng: 70, drop: 0.061 },
  markii: { seat: [0.36, 0.32, 0.38], back: 16, cush: 6, wheel: [0.36, 0.8, -0.12], r: 0.175, tilt: 20, pedal: [0.3, -0.65], pedalAng: 60, hide: [[[0.08, 0.25, 0.0], [0.66, 1.15, 0.75]]], drop: 0.094, neck: -0.1 },
  e36: { seat: [-0.37, 0.36, 0.28], back: 25, cush: 6, wheel: [-0.37, 0.83, -0.2], r: 0.18, tilt: 18, pedal: [0.36, -0.72], pedalAng: 60 },
  p930: { seat: [-0.306, 0.28, 0.24], back: 22, cush: 6, wheel: [-0.37, 0.78, -0.2], r: 0.19, tilt: 18, pedal: [0.25, -0.75], pedalAng: 60, slide: { dz: -0.12, box: [[-0.726,  0.05,  -0.24],  [0.03,  1.5,  0.96]] } },
  gt500: { seat: [-0.37, 0.32, 0.34], back: 16, cush: 14, wheel: [-0.37, 0.7, -0.21], r: 0.18, tilt: 22, pedal: [0.36, -0.78], pedalAng: 60 },
  viper: { seat: [-0.37, 0.22, 0.57], back: 23, cush: 9, wheel: [-0.37, 0.6, 0.08], r: 0.17, tilt: 21, pedal: [0.3, -0.5], pedalAng: 60 },
  // [evrace] measured from each car's sections (dev/driverfit.html F.sheet 'A' side slab at the driver's x, 'D' from behind);
  // race cars and the Hoonicorn get the helmet; the prototypes lie back with the feet up in the nose (RHD, seat inboard)
  ioniq5n: { seat: [-0.36, 0.47, -0.05], back: 18, cush: 12, wheel: [-0.36, 0.87, -0.58], r: 0.17, tilt: 22, pedal: [0.47, -1.08], pedalAng: 55, slide: { dz: -0.1, box: [[-0.78,  0.05,  -0.55],  [0.03,  1.5,  0.65]] } },
  taycan: { seat: [-0.375, 0.33, 0.05], back: 26, cush: 14, wheel: [-0.375, 0.84, -0.45], r: 0.155, tilt: 22, pedal: [0.4, -0.9], pedalAng: 60 },
  nevera: { seat: [-0.395, 0.22, 0.09], back: 22, cush: 12, wheel: [-0.395, 0.75, -0.43], r: 0.16, tilt: 20, pedal: [0.36, -0.95], pedalAng: 55, slide: { dz: -0.08, box: [[-0.815,  0.05,  -0.43],  [0.005,  1.5,  0.77]] } },
  lc500: { seat: [-0.375, 0.33, 0.15], back: 21, cush: 14, wheel: [-0.415, 0.81, -0.18], r: 0.165, tilt: 20, pedal: [0.42, -0.8], pedalAng: 55 },
  delta: { seat: [-0.34, 0.52, 0.0], back: 18, cush: 4, wheel: [-0.34, 0.79, -0.56], r: 0.17, tilt: 30, pedal: [0.4, -0.85], pedalAng: 55, slide: { dz: -0.12, box: [[-0.76,  0.05,  -0.48],  [0.03,  1.5,  0.72]] }, drop: 0.088 },
  sti: { seat: [-0.349, 0.47, 0.13], back: 21, cush: 4, wheel: [-0.38, 0.82, -0.42], r: 0.17, tilt: 22, pedal: [0.42, -0.83], pedalAng: 60 },
  hoonicorn: { seat: [-0.415, 0.23, 0.27], back: 21, cush: 16, wheel: [-0.415, 0.745, -0.04], r: 0.15, tilt: 25, pedal: [0.38, -0.46], pedalAng: 70, helmet: true },
  zgt4: { seat: [-0.369, 0.34, 0.18], back: 24, cush: 20, wheel: [-0.395, 0.795, -0.27], r: 0.15, tilt: 18, pedal: [0.47, -0.72], pedalAng: 60, helmet: true, slide: { dz: -0.21, box: [[-0.789,  0.05,  -0.21],  [0.03,  1.5,  0.99]] }, drop: 0.041 },
  m4gt3: { seat: [-0.32, 0.27, 0.42], back: 24, cush: 10, wheel: [-0.35, 0.73, 0.06], r: 0.15, tilt: 12, pedal: [0.36, -0.46], pedalAng: 70, helmet: true },
  amggt3: { seat: [-0.415, 0.22, 0.78], back: 22, cush: 8, wheel: [-0.415, 0.7, 0.27], r: 0.15, tilt: 15, pedal: [0.36, -0.58], pedalAng: 70, helmet: true },
  lc70: { seat: [0.21, 0.21, -0.36], back: 42, cush: 14, wheel: [0.21, 0.58, -0.67], r: 0.13, tilt: 25, pedal: [0.38, -1.2], pedalAng: 70, footR: 0.09, footL: 0.09, helmet: true, drop: 0.105 },
  r18: { seat: [0.192, 0.12, -0.47], back: 42, cush: 22, wheel: [0.23, 0.58, -0.77], r: 0.13, tilt: 25, pedal: [0.4, -1.42], pedalAng: 70, footR: 0.09, footL: 0.09, helmet: true, drop: 0.03 },
  // [c3] car batch 3, measured the same way (dev/driverfit.html sections + stills); the Chaser sits in the cabin grafted from the Altezza
  m4: { seat: [-0.4, 0.46, 0.3], back: 22, cush: 10, wheel: [-0.4, 0.9, -0.25], r: 0.17, tilt: 17, pedal: [0.4, -0.84], pedalAng: 60 },
  z32: { seat: [0.34, 0.27, 0.52], back: 18, cush: 8, wheel: [0.33, 0.74, -0.08], r: 0.14, tilt: 12, pedal: [0.2, -0.68], pedalAng: 55, drop: 0.016 },
  chaser: { seat: [0.33, 0.324, 0.15], back: 26, cush: 7, wheel: [0.33, 0.757, -0.301], r: 0.152, tilt: 20, pedal: [0.32, -0.82], pedalAng: 60, neck: -0.15 },
};

/** the fit for a manifest entry: the measured table, else a rough one from the manifest's driver points */
export function fitOf(entry) {
  if (!entry) return null;
  const f = DRIVER_FIT[entry.id]; if (f) return f;
  const d = entry.driver; if (!d || !d.hip || !d.wheel) return null;
  return { seat: [d.hip[0], d.hip[1] - 0.06, d.hip[2] + 0.12], back: 24, cush: 6, wheel: d.wheel, r: 0.17, tilt: 20, pedal: [d.hip[1] - 0.05, d.wheel[2] - 0.5], pedalAng: 55 };
}
