// [career] DRIFT WORLD career: money, car prices, the parts catalog (engine, forced induction, drivetrain, tires,
// suspension, brakes, weight, aero, wheels), the paint shop, run payouts and how installed parts change a car.
//
// Everything here is data plus pure functions; game.js owns the save and calls in.
// - Parts change the car only through the real-spec pipeline (cars.js buildSpec(car, mods)): power / torque / boost
//   curve / redline / mass in the manifest spec, tire compound / diff / angle kit in CAR_REAL, and relative trims in the
//   grip / post hooks (grip from the compound, ride height, brakes, clutch, final drive, aero). No helpers.
// - Parts change the sound (audio.js setCar({ mod })): exhaust loudness and rasp, overrun crackle, turbo whistle and
//   blow-off, supercharger whine, a cam's lumpy idle.
// - Parts change the looks (carmods.js): ride height, wing, lip, skirts, diffuser, rim finish, exhaust tips.
// - Paint is data: { hex, finish } (finish names = carmodel.js FINISH); a car's factory colors and a custom palette.
//
// Save (game.save):
//   settings.mode  'career' (default) | 'creative' (everything unlocked, parts are fitted and removed for free)
//   career   { v, money, earned, owned: { id: 1 }, car, cars: { id: { mods: { slot: part }, parts: { part: 1 }, paint, paints: { key: 1 } } } }
//   creative { cars: { id: { mods, paint } } }      (kept apart, so toggling never touches career progress)
// Prices are US dollars, roughly what the real car or part costs (Dec 2026 market).

export const START_CAR = 's13';
export const START_MONEY = 2500;            // a new player: enough for a first couple of bolt-ons
export const WELCOME_MONEY = 5000;          // an existing save: this plus one payout for each personal best already set

// ---------------------------------------------------------------------------------------------------- cars
export const CAR_PRICE = {
  mx5: 8500, ae86: 26000, s13: 22000, e30: 78000, fc3s: 19000, laurel: 13000, altezza: 15000, z432: 285000, brz: 33000,
  gr86: 34000, s14: 31000, s2000: 46000, missile: 42000, s14rb: 44000, chaser: 29000, markii: 39000, z33: 15000, e36: 23000,
  spindle: 58000, z32: 26000, r32: 68000, r33: 82000, kaiju: 125000, ronin: 290000, a90: 64000, m4: 84000, p930: 185000,
  lc500: 108000, sti: 39000, delta: 125000, rtr: 61000, gt500: 82000, c6: 96000, viper: 112000, hoonicorn: 750000,
  veloce: 2800000, r35: 145000, sturm: 310000, tempesta: 660000, skoll: 3500000, ioniq5n: 68000, tesla: 92000,
  taycan: 238000, nevera: 2600000, zgt4: 210000, rival: 950000, amggt3: 620000, m4gt3: 680000, lc70: 1500000,
  r18: 3200000, f1: 5000000,
};
export const carPrice = (id) => CAR_PRICE[id] ?? 50000;
// parts for an expensive car cost more (a Jesko exhaust is not a 180SX exhaust): x1 up to ~$25k, x4 at the top
export const partScale = (id) => Math.min(4, Math.max(1, Math.pow(carPrice(id) / 25000, 0.33)));
const RACE = new Set(['gt', 'prototype', 'formula']);
// cars whose body already carries a wing / big spoiler (a second one would be silly)
const WINGED = new Set(['a90', 'amggt3', 'gr86', 'markii', 'm4gt3', 'missile', 'r35', 'ronin', 's13', 's2000', 'sturm', 'skoll', 'sti', 'veloce', 'viper', 'spindle', 'lc70', 'r18', 'f1', 'zgt4', 'tempesta', 'delta']);

// ---------------------------------------------------------------------------------------------------- payouts
// Drift maps: $1 per 10 points, more on the harder maps; a new personal best pays 25% on top. Practice maps: nothing.
// Circuits: no drift points. Every timed lap pays, more the closer it gets to the lap-time targets (from dev/laptime.mjs:
// a tidy driver in the stock 180SX makes bronze, silver needs a committed lap or a faster car, gold a fast car well driven).
export const PAY = { perPoint: 0.1, diff: { EASY: 1, MEDIUM: 1.25, HARD: 1.5, EXTREME: 2 }, best: 0.25 };
export const LAP_TARGETS = { circuit: { gold: 92, silver: 100, bronze: 110 }, cota: { gold: 113, silver: 123, bronze: 135 }, outback: { gold: 140, silver: 155, bronze: 175 } };   // [outback] Mount Koora: maps_outback.js lapRef
export const LAP_PAY = { lap: 150, bronze: 300, silver: 550, gold: 900 };
const round10 = (x) => Math.max(0, Math.round(x / 10) * 10);
export function lapTier(mapId, t) { const T = LAP_TARGETS[mapId]; if (!T || !(t > 0)) return null; return t <= T.gold ? 'gold' : t <= T.silver ? 'silver' : t <= T.bronze ? 'bronze' : 'lap'; }
/** a drift map's payout: { lines: [[label, $]], total } */
export function driftPay(map, score, isBest) {
  const d = String(map.difficulty || '').toUpperCase(), k = PAY.diff[d];
  if (!k || map.free || !(score > 0)) return { lines: [], total: 0 };
  const base = round10(score * PAY.perPoint * k), lines = [[`${Math.round(score).toLocaleString('en-US')} PTS${k !== 1 ? ` · ${d} ×${k}` : ''}`, base]];
  if (isBest) lines.push(['NEW PERSONAL BEST +25%', round10(base * PAY.best)]);
  return { lines, total: lines.reduce((a, l) => a + l[1], 0) };
}
/** a circuit session's payout from its lap times */
export function lapPay(mapId, times) {
  const n = { lap: 0, bronze: 0, silver: 0, gold: 0 };
  for (const t of times) { const k = lapTier(mapId, t); if (k) n[k]++; }
  const lines = ['gold', 'silver', 'bronze', 'lap'].filter((k) => n[k]).map((k) => [`${n[k]} ${k === 'lap' ? 'TIMED' : k.toUpperCase()} LAP${n[k] > 1 ? 'S' : ''} × $${LAP_PAY[k]}`, n[k] * LAP_PAY[k]]);
  return { lines, total: lines.reduce((a, l) => a + l[1], 0) };
}

// ---------------------------------------------------------------------------------------------------- the parts catalog
// slot -> label; a slot holds one part (or stock). Categories group the slots in the shop.
export const SLOTS = {
  intake: 'INTAKE', exhaust: 'EXHAUST', ecu: 'ECU', cams: 'CAMSHAFTS', build: 'ENGINE BUILD', fi: 'FORCED INDUCTION',
  lsd: 'DIFFERENTIAL', clutch: 'CLUTCH', shifter: 'SHIFTER', final: 'FINAL DRIVE', tires: 'TIRES', susp: 'SUSPENSION',
  angle: 'STEERING ANGLE', brakes: 'BRAKES', weight: 'WEIGHT', wing: 'REAR WING', lip: 'FRONT LIP', skirts: 'SIDE SKIRTS',
  diffuser: 'DIFFUSER', rims: 'WHEELS', tip: 'EXHAUST TIPS',
};
export const CATS = [
  { id: 'engine', name: 'ENGINE', slots: ['intake', 'exhaust', 'ecu', 'cams', 'build'] },
  { id: 'fi', name: 'TURBO & SUPERCHARGER', slots: ['fi'] },
  { id: 'drive', name: 'DRIVETRAIN', slots: ['lsd', 'clutch', 'shifter', 'final'] },
  { id: 'tires', name: 'TIRES', slots: ['tires'] },
  { id: 'chassis', name: 'SUSPENSION & BRAKES', slots: ['susp', 'angle', 'brakes', 'weight'] },
  { id: 'aero', name: 'AERO', slots: ['wing', 'lip', 'skirts', 'diffuser'] },
  { id: 'looks', name: 'WHEELS & TIPS', slots: ['rims', 'tip'] },
];
// What a car is, for which parts make sense on it
export function carInfo(car, real = {}) {
  const sp = car.spec || {}, ev = !!sp.electric || sp.engine === 'electric', cls = String(car.class || '').toLowerCase();
  return { id: car.id, ev, race: RACE.has(cls) || car.id === 'hoonicorn', turbo: !!sp.turbo, sc: car.id === 'c6' || car.id === 'gt500', rotary: sp.engine === 'rotary',
    diesel: car.id === 'r18', noclutch: !!real.noclutch || ev, diff: real.diff || 'open', kit: real.kit || 0, cmp: real.cmp || 'summer', awd: sp.drivetrain === 'AWD', winged: WINGED.has(car.id), cls };
}
const road = (I) => !I.race, ice = (I) => !I.race && !I.ev;
// Each part: id, slot, name, desc, price (x partScale), ok(I) = offered on this car, fx = what it does (see modSpec / voiceMod / looks)
export const PARTS = [
  // ---- engine (combustion road cars)
  { id: 'intake', slot: 'intake', name: 'Cold Air Intake', desc: 'Short-ram filter and heat shield. A little more power, a louder induction roar.', price: 350, ok: ice, fx: { p: 1.03, t: 1.02, snd: { intake: 1.4, gain: 0.5 } } },
  { id: 'catback', slot: 'exhaust', name: 'Cat-Back Exhaust', desc: 'Stainless mandrel-bent pipes and a free-flowing muffler. Deeper, louder.', price: 900, ok: ice, fx: { p: 1.04, t: 1.03, snd: { gain: 2.5, raw: 0.35, crackle: 1.35 } } },
  { id: 'straight', slot: 'exhaust', name: 'Straight Pipe', desc: 'No muffler, no resonator. The most flow and a raw, very loud note.', price: 650, ok: ice, fx: { p: 1.06, t: 1.04, snd: { gain: 4, raw: 1, crackle: 1.9 } } },
  { id: 'ecu', slot: 'ecu', name: 'ECU Tune', desc: 'A dyno tune: timing, fuel and (on a turbo car) boost. Pops and crackles on lift.', price: 700, ok: (I) => ice(I) && !I.diesel, fx: { p: 1.06, t: 1.05, pb: 1.12, tb: 1.12, snd: { crackle: 1.6, pops: 1.8 } } },
  { id: 'evsoft', slot: 'ecu', name: 'Performance Software', desc: 'The maker\'s acceleration upgrade: more current to the motors.', price: 2000, ok: (I) => I.ev && !I.race, fx: { p: 1.07, t: 1.05 } },
  { id: 'cams', slot: 'cams', name: 'Performance Camshafts', desc: 'More lift and duration: power moves up the rev range, a lumpy idle.', price: 1400, ok: (I) => ice(I) && !I.rotary, fx: { p: 1.06, t: 0.98, rl: 300, peak: 0.03, snd: { lope: 2.4, gain: 0.5 } } },
  { id: 'port', slot: 'cams', name: 'Bridge Port', desc: 'Rotary porting: big top end, the famous lumpy "brap" idle.', price: 2200, ok: (I) => ice(I) && I.rotary, fx: { p: 1.1, t: 0.97, rl: 400, peak: 0.04, snd: { lope: 2.8, gain: 1 } } },
  { id: 'build1', slot: 'build', name: 'Stage 1 Build', desc: 'Forged pistons and rods, ARP studs. Revs higher, takes more boost.', price: 4500, ok: ice, fx: { p: 1.04, t: 1.03, pb: 1.1, tb: 1.08, rl: 300, inertia: 0.92 } },
  { id: 'build2', slot: 'build', name: 'Stage 2 Stroker', desc: 'Stroker crank, ported head, race valvetrain: a lot more of everything.', price: 12000, ok: (I) => ice(I) && !I.rotary, fx: { p: 1.12, t: 1.14, pb: 1.18, tb: 1.16, rl: 500, inertia: 0.86, snd: { gain: 1 } } },
  // ---- forced induction: NA cars get a kit, turbo cars a bigger turbo, the supercharged ones a pulley and tune
  { id: 'turboS', slot: 'fi', name: 'Turbo Kit · Small', desc: 'A ball-bearing turbo on a tubular manifold. Quick to spool, +40% power.', price: 4500, ok: (I) => ice(I) && !I.turbo && !I.sc, fx: { kit: 'small', snd: { turbo: { whistle: 1.1, hiss: 1.1, bov: 1.5, flutter: 0.8, wg: 0.3, f0: 1900, f1: 5300 } } } },
  { id: 'turboL', slot: 'fi', name: 'Turbo Kit · Large', desc: 'A big single on a top-mount manifold. Lag, then +75% all at once.', price: 8000, ok: (I) => ice(I) && !I.turbo && !I.sc, fx: { kit: 'large', snd: { turbo: { whistle: 1.5, hiss: 1.4, bov: 2, flutter: 1, wg: 1, f0: 1400, f1: 4300 } } } },
  { id: 'super', slot: 'fi', name: 'Supercharger', desc: 'A twin-screw blower: +40% from idle to redline, no lag, a rising whine.', price: 6500, ok: (I) => ice(I) && !I.turbo && !I.sc, fx: { kit: 'sc', snd: { sc: [9.2, 0.06] } } },
  { id: 'hybrid', slot: 'fi', name: 'Hybrid Turbo', desc: 'The stock turbo with a bigger compressor wheel. +20%, a little more lag.', price: 2200, ok: (I) => ice(I) && I.turbo, fx: { turbo: 'hybrid', snd: { turboK: { whistle: 1.3, bov: 1.4, f0: 0.9 } } } },
  { id: 'bigturbo', slot: 'fi', name: 'Big Single Turbo', desc: 'A large single on a new manifold. +50% power, comes in late and hard.', price: 5500, ok: (I) => ice(I) && I.turbo, fx: { turbo: 'big', snd: { turboK: { whistle: 1.7, bov: 1.9, flutter: 1.5, wg: 1.5, f0: 0.75 } } } },
  { id: 'pulley', slot: 'fi', name: 'Pulley & Tune', desc: 'A smaller blower pulley spins it faster: +15%, a higher whine.', price: 1800, ok: (I) => ice(I) && I.sc, fx: { p: 1.15, t: 1.15, snd: { scK: 1.4 } } },
  // ---- drivetrain
  { id: 'lsd15', slot: 'lsd', name: '1.5-Way LSD', desc: 'A clutch-type limited slip: locks under power, gentle off it.', price: 1100, ok: (I) => road(I) && I.diff !== 'motors' && !/2way|clutch|lsd/.test(I.diff), fx: { diff: 'clutch' } },
  { id: 'lsd2', slot: 'lsd', name: '2-Way LSD', desc: 'Locks on power and on lift: the drift diff. Both rears always turn together.', price: 1300, ok: (I) => road(I) && I.diff !== 'motors' && I.diff !== '2way', fx: { diff: '2way' } },
  { id: 'clutch1', slot: 'clutch', name: 'Sport Clutch', desc: 'A stronger organic plate: holds more torque, bites harder on a kick.', price: 600, ok: (I) => road(I) && !I.noclutch, fx: { clutch: 1 } },
  { id: 'clutch2', slot: 'clutch', name: 'Twin-Plate Clutch', desc: 'Light, sharp, built for clutch kicks. Quicker shifts.', price: 1600, ok: (I) => road(I) && !I.noclutch, fx: { clutch: 2 } },
  { id: 'shifter', slot: 'shifter', name: 'Short Shifter', desc: 'A shorter throw between gears: quicker shifts.', price: 250, ok: (I) => road(I) && !I.noclutch, fx: { shift: 0.8 } },
  { id: 'final', slot: 'final', name: 'Short Final Drive', desc: 'A 10% shorter final drive: harder acceleration, a lower top speed.', price: 900, ok: (I) => road(I) && !I.ev, fx: { finalK: 1.1 } },
  // ---- tires (any road car; race cars stay on their slicks)
  { id: 'tStreet', slot: 'tires', name: 'Street Tires', desc: 'Everyday summer radials: soft sidewalls, they let go early and gently.', price: 500, ok: road, fx: { cmp: 'summer', grip: 1 } },
  { id: 'tSport', slot: 'tires', name: 'Sport Tires', desc: 'Max-performance street tires: more grip, a sharper limit.', price: 800, ok: road, fx: { cmp: 'uhp', grip: 1.04 } },
  { id: 'tSemi', slot: 'tires', name: 'Semi-Slicks', desc: 'Track tires: the most grip, but they bite hard and let go suddenly. Hard to drift.', price: 1400, ok: road, fx: { cmp: 'track', grip: 1.1 } },
  { id: 'tDrift', slot: 'tires', name: 'Drift Tires', desc: 'Drift-spec compound: good grip that keeps its bite deep into a slide.', price: 1000, ok: road, fx: { cmp: 'summer', grip: 1.06 } },
  // ---- suspension, steering, brakes, weight
  { id: 'coilS', slot: 'susp', name: 'Street Coilovers', desc: 'Adjustable dampers, stiffer springs, 30 mm lower. Less roll, a quicker response.', price: 1200, ok: road, fx: { drop: 0.03, cg: 0.015, load: 1.12, roll: 0.8 } },
  { id: 'coilT', slot: 'susp', name: 'Track Coilovers', desc: 'Two-way adjustable, stiff, 45 mm lower. Sharp and flat.', price: 2800, ok: road, fx: { drop: 0.045, cg: 0.025, load: 1.25, roll: 0.62 } },
  { id: 'angle1', slot: 'angle', name: 'Angle Kit', desc: 'Modified knuckles and lower arms: about 55° of countersteer.', price: 1800, ok: (I) => road(I) && I.kit < 55, fx: { akit: 55, lock: 48 } },
  { id: 'angle2', slot: 'angle', name: 'Pro Angle Kit', desc: 'A full competition front end: about 62° of lock. Big angle, easy catches.', price: 3800, ok: road, fx: { akit: 62, lock: 52 } },
  { id: 'brk1', slot: 'brakes', name: 'Big Brake Kit', desc: 'Four-piston calipers, bigger rotors: firmer, fade-free stops.', price: 2200, ok: road, fx: { brake: 1.06 } },
  { id: 'brk2', slot: 'brakes', name: 'Race Brakes', desc: 'Six-piston calipers, two-piece rotors, race pads.', price: 4500, ok: road, fx: { brake: 1.12 } },
  { id: 'w1', slot: 'weight', name: 'Interior Strip', desc: 'Rear seats, carpet and sound deadening out. About 4% lighter.', price: 400, ok: road, fx: { mass: 0.96 } },
  { id: 'w2', slot: 'weight', name: 'Carbon Panels', desc: 'Stripped, carbon hood and trunk, lighter seats. About 8% lighter.', price: 2500, ok: road, fx: { mass: 0.92, cg: 0.005 } },
  { id: 'w3', slot: 'weight', name: 'Full Race Diet', desc: 'Carbon doors, polycarbonate windows, no comfort at all. About 12% lighter.', price: 6000, ok: road, fx: { mass: 0.88, cg: 0.01 } },
  // ---- aero (visible on the car)
  { id: 'streetwing', slot: 'wing', name: 'Street Wing', desc: 'A small carbon wing on short stands. A touch of rear downforce.', price: 600, ok: (I) => road(I) && !I.winged, fx: { look: 'street', cl: 0.14, clR: 1, cd: 0.015 } },
  { id: 'gtwing', slot: 'wing', name: 'GT Wing', desc: 'A carbon wing on aluminum stands. Real rear downforce at speed.', price: 900, ok: (I) => road(I) && !I.winged, fx: { look: 'gt', cl: 0.3, clR: 1, cd: 0.03 } },
  { id: 'swan', slot: 'wing', name: 'Swan-Neck Wing', desc: 'A big time-attack wing hung from the top. The most downforce.', price: 1400, ok: (I) => road(I) && !I.winged, fx: { look: 'swan', cl: 0.42, clR: 1, cd: 0.04 } },
  { id: 'lip', slot: 'lip', name: 'Front Lip', desc: 'A carbon splitter under the bumper.', price: 300, ok: road, fx: { look: 'lip', cl: 0.06, clR: 0, cd: 0.005 } },
  { id: 'skirts', slot: 'skirts', name: 'Side Skirts', desc: 'Carbon extensions under the sills.', price: 400, ok: road, fx: { look: 'skirts', cl: 0.02, clR: 0.5 } },
  { id: 'diff', slot: 'diffuser', name: 'Rear Diffuser', desc: 'Carbon strakes under the rear bumper.', price: 600, ok: road, fx: { look: 'diffuser', cl: 0.08, clR: 0.7 } },
  // ---- wheels and tips (looks only)
  { id: 'rBlack', slot: 'rims', name: 'Gloss Black', desc: 'Wheels refinished in gloss black.', price: 1200, ok: () => true, fx: { rim: ['#121214', 0.4, 0.22] } },
  { id: 'rBronze', slot: 'rims', name: 'Bronze', desc: 'The classic drift-car bronze.', price: 1200, ok: () => true, fx: { rim: ['#8a5a2b', 0.85, 0.3] } },
  { id: 'rGun', slot: 'rims', name: 'Gunmetal', desc: 'Dark metallic gray.', price: 1200, ok: () => true, fx: { rim: ['#3a3d42', 0.85, 0.32] } },
  { id: 'rWhite', slot: 'rims', name: 'White', desc: 'Gloss white, very nineties.', price: 1200, ok: () => true, fx: { rim: ['#e8e8e4', 0.2, 0.3] } },
  { id: 'rGold', slot: 'rims', name: 'Gold', desc: 'Polished gold.', price: 1500, ok: () => true, fx: { rim: ['#b8902e', 1, 0.22] } },
  { id: 'rChrome', slot: 'rims', name: 'Chrome', desc: 'Mirror chrome.', price: 2000, ok: () => true, fx: { rim: ['#d8dadd', 1, 0.06] } },
  // new wheels (a real wheel model in place of the car's own rims; the tires stay)
  { id: 'r5Chrome', slot: 'rims', name: '5-Spoke Chrome Wheels', desc: 'A set of deep-dish five-spoke wheels in polished chrome.', price: 2800, ok: (I) => !I.race, fx: { rimModel: '5spoke', rim: ['#dcdfe2', 1, 0.07] } },
  { id: 'r5Black', slot: 'rims', name: '5-Spoke Black Wheels', desc: 'The same five-spoke wheels in satin black.', price: 2600, ok: (I) => !I.race, fx: { rimModel: '5spoke', rim: ['#18181b', 0.55, 0.34] } },
  { id: 'r5Bronze', slot: 'rims', name: '5-Spoke Bronze Wheels', desc: 'Five-spoke wheels in drift-car bronze.', price: 2600, ok: (I) => !I.race, fx: { rimModel: '5spoke', rim: ['#7d5427', 0.9, 0.3] } },
  { id: 'tipTi', slot: 'tip', name: 'Burnt Titanium Tips', desc: 'Blued and gold heat-tinted titanium.', price: 150, ok: (I) => !I.ev, fx: { tip: 'ti' } },
  { id: 'tipBlack', slot: 'tip', name: 'Black Ceramic Tips', desc: 'Matte black coated.', price: 150, ok: (I) => !I.ev, fx: { tip: 'black' } },
  { id: 'tipBig', slot: 'tip', name: 'Polished 4-inch Tips', desc: 'Big, bright, polished stainless.', price: 150, ok: (I) => !I.ev, fx: { tip: 'big' } },
];
export const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]));
export const partPrice = (p, carId) => Math.round(p.price * partScale(carId) / 10) * 10;
export const partsFor = (I) => PARTS.filter((p) => p.ok(I));
/** stock description of a slot on this car (what is fitted before any part) */
export function stockText(slot, I) {
  if (slot === 'tires') return { bias: 'Bias-ply', old: 'Period radials', summer: 'Summer tires', uhp: 'Max-performance tires', track: 'Track tires', slick: 'Racing slicks' }[I.cmp] || 'Stock tires';
  if (slot === 'lsd') return I.diff === '2way' ? '2-way LSD (fitted)' : I.diff === 'motors' ? 'Motor per wheel' : /clutch|lsd|active/.test(I.diff) ? 'Limited slip (stock)' : I.diff === 'open' ? 'Open differential' : I.diff === 'visc' ? 'Viscous LSD' : 'Torsen';
  if (slot === 'angle') return I.kit ? `Angle kit, ${I.kit}° (fitted)` : 'Stock steering';
  if (slot === 'fi') return I.ev ? 'Electric' : I.turbo ? 'Stock turbo' : I.sc ? 'Stock supercharger' : 'Naturally aspirated';
  return 'Stock';
}

// ---------------------------------------------------------------------------------------------------- parts -> physics
// installed = { slot: partId }; stock = buildSpec(car) (the stock spec: boost curve, drag, gears). Returns the mods object
// for cars.js buildSpec(car, mods), or null for a stock car.
export function modSpec(car, installed, stock, I) {
  const ids = Object.values(installed || {}).filter((id) => PART[id]); if (!ids.length) return null;
  const sp = car.spec || {}, fx = ids.map((id) => PART[id].fx);
  let p = 1, t = 1, pb = 1, tb = 1, rl = 0, peak = 0, inertia = 1, mass = 1, cg = 0, load = 1, roll = 1, brake = 1, shift = 1, finalK = 1, gripK = 1, cl = 0, clR = 0, cd = 0, clutch = 0;
  const spec = {}, tune = {}, real = {};
  let turbo = !!sp.turbo || fx.some((f) => f.kit === 'small' || f.kit === 'large'), boostLow = sp.turbo ? stock.boostLow ?? 0.55 : 1, kit = null, up = null;
  for (const f of fx) {
    const onB = turbo && (f.pb || f.tb);                  // a turbo car takes the part's on-boost figures (ECU: boost; build: what the internals now hold)
    if (!onB) { p *= f.p || 1; t *= f.t || 1; } rl += f.rl || 0; peak += f.peak || 0; inertia *= f.inertia || 1; mass *= f.mass || 1; cg += f.cg || 0;
    load *= f.load || 1; roll *= f.roll || 1; brake *= f.brake || 1; shift *= f.shift || 1; finalK *= f.finalK || 1; clutch = Math.max(clutch, f.clutch || 0);
    if (turbo) { pb *= f.pb || 1; tb *= f.tb || 1; }
    if (f.kit) kit = f.kit; if (f.turbo) up = f.turbo;
    if (f.cmp) { real.cmp = f.cmp; gripK *= f.grip / ({ bias: 0.93, old: 0.97, summer: 1, uhp: 1.04, track: 1.1, slick: 1.15 }[(I && I.cmp) || 'summer'] || 1); }
    if (f.diff) real.diff = f.diff;
    if (f.akit) { real.kit = f.akit; real.lock = f.lock; }
    if (f.cl) { cl += f.cl; clR += f.cl * f.clR; cd += f.cd || 0; }
  }
  // forced induction: power on boost; off boost the engine makes about what it made before (boostLow scaled down)
  if (kit === 'small') { pb *= 1.4; tb *= 1.45; Object.assign(tune, { boostAt: 0.3, boostBand: 0.22, spool: 2.6, boostExp: 1.2 }); }
  else if (kit === 'large') { pb *= 1.75; tb *= 1.7; Object.assign(tune, { boostAt: 0.44, boostBand: 0.26, spool: 1.7, boostExp: 1.4 }); }
  else if (kit === 'sc') { p *= 1.4; t *= 1.42; }
  if (up === 'hybrid') { pb *= 1.2; tb *= 1.16; tune.spool = (stock.spool || 3.4) * 0.85; tune.boostAt = (stock.boostAt ?? 0.28) + 0.03; }
  else if (up === 'big') { pb *= 1.5; tb *= 1.36; tune.spool = (stock.spool || 3.4) * 0.62; tune.boostAt = (stock.boostAt ?? 0.28) + 0.1; tune.boostBand = (stock.boostBand ?? 0.3) * 1.15; }
  if (!turbo) { p *= pb; t *= tb; pb = tb = 1; }
  if (turbo) { spec.turbo = true; tune.boostLow = Math.max(0.3, Math.min(1, boostLow / tb)); }
  const P = p * pb, T = t * tb;
  if (P !== 1) spec.powerKW = (sp.powerKW || stock.powerKW) * P;
  if (T !== 1) spec.torqueNm = (sp.torqueNm || stock.torqueNm) * T;
  if (rl) spec.redline = (sp.redline || stock.redline) + rl;
  if (peak) { tune.torquePeak = Math.min(0.8, (stock.torquePeak ?? 0.58) + peak); tune.powerPeak = Math.min(0.95, (stock.powerPeak ?? 0.87) + peak); }
  if (inertia !== 1) tune.engineInertia = (stock.engineInertia ?? 0.16) * inertia;
  if (mass !== 1) spec.massKg = (sp.massKg || stock.mass) * mass;
  const gears = stock.gears.slice(), cd0 = stock.cdA, cl0 = stock.clA ?? 0.25, bal0 = stock.aeroBal ?? 0.42;
  return {
    spec, real, tune,
    grip: (S) => {
      if (gripK !== 1) { S.muF *= gripK; S.muR *= gripK; }
      if (cg) S.cgH = Math.max(0.25, S.cgH - cg);
      if (load !== 1) S.loadRate *= load;
      if (roll !== 1) { S.rollGain *= roll; S.pitchGain *= roll; }
    },
    post: (S) => {
      S.gears = gears;                                    // the stock ratios (a power part never re-gears the car)
      S.cdA = cd0 + cd; if (cl) { S.aeroBal = (bal0 * cl0 + (cl - clR)) / (cl0 + cl); S.clA = cl0 + cl; }
      if (finalK !== 1) S.final *= finalK;
      if (brake !== 1) S.brakeForce *= brake;
      if (shift !== 1 || clutch === 2) S.shiftTime *= shift * (clutch === 2 ? 0.88 : 1);
      if (clutch) { S.clutchCap *= clutch === 2 ? 1.45 : 1.2; S.kickGain *= clutch === 2 ? 1.25 : 1.12; }
    },
  };
}

// ---------------------------------------------------------------------------------------------------- parts -> sound
/** audio.js setCar({ mod }): { gain dB, raw 0..1, crackle x, pops x, intake x, lope x, turbo {..} | turboK {..}, sc [ratio, level], scK } */
export function voiceMod(installed) {
  const out = { gain: 0, raw: 0, crackle: 1, pops: 1, intake: 1, lope: 1 };
  let any = false;
  for (const id of Object.values(installed || {})) {
    const s = PART[id] && PART[id].fx.snd; if (!s) continue; any = true;
    out.gain += s.gain || 0; out.raw = Math.max(out.raw, s.raw || 0); out.crackle *= s.crackle || 1; out.pops *= s.pops || 1; out.intake *= s.intake || 1; out.lope *= s.lope || 1;
    if (s.turbo) out.turbo = s.turbo; if (s.turboK) out.turboK = s.turboK; if (s.sc) out.sc = s.sc; if (s.scK) out.scK = s.scK;
  }
  return any ? out : null;
}
/** carmods.js: what to show on the car */
export function looks(installed) {
  const L = { drop: 0 };
  for (const id of Object.values(installed || {})) {
    const f = PART[id] && PART[id].fx; if (!f) continue;
    if (f.drop) L.drop = f.drop;
    if (f.look) L[PART[id].slot] = f.look;
    if (f.rim) L.rim = f.rim; if (f.rimModel) L.rimModel = f.rimModel;
    if (f.tip) L.tip = f.tip;
  }
  return L;
}

// ---------------------------------------------------------------------------------------------------- paint
export const FINISHES = [['solid', 'GLOSS', 0], ['metallic', 'METALLIC', 300], ['pearl', 'PEARL', 800], ['satin', 'SATIN', 1200], ['matte', 'MATTE', 1500], ['candy', 'CANDY', 2200]];
export const PALETTE = [
  ['Grand Prix White', '#f1f0ea'], ['Nardo Gray', '#7c8085'], ['Gunmetal', '#3b3f45'], ['Jet Black', '#0c0c0e'],
  ['Midnight Purple', '#2b1846'], ['Bayside Blue', '#1c4ea0'], ['Sky Blue', '#78b4e2'], ['Teal', '#127a80'],
  ['Racing Green', '#0f3d27'], ['Lime', '#7cc51a'], ['Sunburst Yellow', '#f2c41a'], ['Rocket Orange', '#ee5a17'],
  ['Brilliant Red', '#c40d1d'], ['Hot Pink', '#ff2f7e'], ['Champagne', '#c9ab70'], ['Bronze', '#7a4e2a'],
];
export const PAINT_PRICE = { factory: 600, custom: 1200 };
export const paintKey = (hex, finish) => String(hex).toLowerCase() + '/' + (finish || 'solid');
export const paintCost = (carId, kind, finish) => Math.round(((PAINT_PRICE[kind] || 1200) + ((FINISHES.find((f) => f[0] === finish) || [0, 0, 0])[2])) * Math.sqrt(partScale(carId)) / 10) * 10;
/** a car's factory paint: its first manifest color in its own finish (always owned) */
export function factoryPaint(car) {
  const hex = (car.paints && car.paints[0]) || '#8a9099', pi = (car.paintInfo || []).find((p) => String(p.hex).toLowerCase() === String(hex).toLowerCase());
  return { hex: String(hex).toLowerCase(), finish: (pi && pi.finish) || 'metallic' };
}

// ---------------------------------------------------------------------------------------------------- the save
const blank = () => ({ mods: {}, parts: {}, paint: null, paints: {} });
export class Career {
  constructor(save, carIds = []) {
    this.save = save;
    const s = save.settings || (save.settings = {});
    if (s.mode !== 'creative') s.mode = 'career';
    if (!save.creative) save.creative = { cars: {} };
    if (!save.career) {
      // [career] migration: an existing save (it has bests) starts in career with the 180SX, a welcome sum and one payout per
      // personal best already set (their earlier driving counts); a new player starts with START_MONEY
      const had = Object.keys(save.bests || {}).length || Object.keys(save.lapBests || {}).length;
      save.career = { v: 1, money: START_MONEY, earned: 0, owned: { [START_CAR]: 1 }, car: START_CAR, cars: {}, welcome: had ? 1 : 0 };
    }
    const C = save.career; if (!C.owned[START_CAR]) C.owned[START_CAR] = 1; C.cars = C.cars || {};
    if (!carIds.includes(C.car)) C.car = START_CAR;
  }
  // pays the welcome grant once the maps are known (game.js calls it after boot with its map list)
  welcome(maps) {
    const C = this.save.career; if (C.welcome !== 1) return 0;
    let sum = WELCOME_MONEY;
    for (const m of maps) {
      const b = (this.save.bests || {})[m.id]; if (b && b.score) sum += driftPay(m, b.score, false).total;
      const lb = (this.save.lapBests || {})[m.id]; if (lb && lb.time) sum += LAP_PAY[lapTier(m.id, lb.time) || 'lap'] || 0;
    }
    C.welcome = 2; C.money += sum; return sum;
  }
  get mode() { return this.save.settings.mode === 'creative' ? 'creative' : 'career'; }
  get creative() { return this.mode === 'creative'; }
  get money() { return this.save.career.money; }
  owns(id) { return this.creative || !!this.save.career.owned[id]; }
  ownsCareer(id) { return !!this.save.career.owned[id]; }
  state(id) { const B = this.creative ? this.save.creative.cars : this.save.career.cars; return B[id] || (B[id] = blank()); }
  peek(id) { const B = this.creative ? this.save.creative.cars : this.save.career.cars; return B[id] || null; }
  installed(id) { const s = this.peek(id); return (s && s.mods) || {}; }
  paint(id) { const s = this.peek(id); return (s && s.paint) || null; }
  ownsPart(id, part) { return this.creative || !!(this.save.career.cars[id] && this.save.career.cars[id].parts[part]); }
  ownsPaint(car, hex, finish) { if (this.creative) return true; const f = factoryPaint(car); if (paintKey(hex, finish) === paintKey(f.hex, f.finish)) return true; const s = this.save.career.cars[car.id]; return !!(s && s.paints[paintKey(hex, finish)]); }
  spend(n) { const C = this.save.career; if (this.creative) return true; if (!(n >= 0) || C.money < n) return false; C.money -= n; return true; }
  earn(n) { if (this.creative || !(n > 0)) return 0; const C = this.save.career; C.money += n; C.earned = (C.earned || 0) + n; return n; }
  buyCar(id) { if (this.creative || this.ownsCareer(id)) return true; if (!this.spend(carPrice(id))) return false; this.save.career.owned[id] = 1; return true; }
  buyPart(carId, part) { if (this.ownsPart(carId, part)) return true; const p = PART[part]; if (!p || !this.spend(partPrice(p, carId))) return false; this.state(carId).parts[part] = 1; return true; }
  install(carId, part) { const p = PART[part]; if (!p || !this.ownsPart(carId, part)) return false; this.state(carId).mods[p.slot] = part; return true; }
  remove(carId, slot) { const s = this.state(carId); delete s.mods[slot]; }
  buyPaint(car, hex, finish, cost) { if (this.ownsPaint(car, hex, finish)) return true; if (!this.spend(cost)) return false; this.state(car.id).paints[paintKey(hex, finish)] = 1; return true; }
  setPaint(carId, hex, finish) { this.state(carId).paint = hex == null ? null : { hex: String(hex).toLowerCase(), finish: finish || null }; }
}
