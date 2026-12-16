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
// - Paint is data: { hex, finish } (finish names = carpaint.js PAINT_FINISHES: solid, metallic, pearl, candy, satin, matte; model.setPaint routes through carpaint.js paintParams / applyPaint); a car's factory colors and a custom palette.
//
// Save (game.save):
//   settings.mode  'career' (default) | 'creative' (everything unlocked, parts are fitted and removed for free)
//   career   { v, money, earned, owned: { id: 1 }, car, cars: { id: { mods: { slot: part }, parts: { part: 1 }, paint, paints: { key: 1 } } } }
//   creative { cars: { id: { mods, paint } } }      (kept apart, so toggling never touches career progress)
// Prices are US dollars, roughly what the real car or part costs (Dec 2026 market).

// [uiv2] THE MONEY SWITCH. The user (Dec 5): "for now, actually remove the money system ... Just make you not have to buy it.
// Make sure all the cars are just unlocked." false = no money anywhere: every car owned, every part / tune / paint free to fit,
// swap and remove (the creative bucket is the only one), and the UI hides the balance, prices, BUY buttons, the earnings
// card, the mode toggle and the cheat box. true brings the whole career economy back exactly as it was (the career save
// bucket, money and owned parts are kept untouched while it is off).
export const ECONOMY_ON = false;
// [modshop] THE PROGRESSION SWITCH. true: driving earns REP (drift points, medals, personal bests, timed laps) and REP levels
// unlock the MOD SHOP's steps (modtiers.js tier: 1 street from the start, 2 sport, 3 race, 4 pro = engine swaps and the
// biggest power adders). No money is involved. false: every step is open, and no REP / level is shown anywhere (the user:
// "go back to being able to do any mods you want"). REP is still counted in the save; true shows the results' REP card again
// (the mod shop's level locks and REP chip were removed with the switch off, modshop.js).
export const PROGRESSION_ON = false;
// REP to reach level 1..4 (STREET, SPORT, RACE, PRO). A drift run pays about its money payout / 10 plus 15 per medal star:
// ~60-200 a run on the easy maps (dev/economy.mjs: a typical hour is ~100k points), so SPORT after a few runs, RACE after a
// solid session, PRO after a few hours.
export const REP_LEVELS = [0, 300, 1500, 4000];
export const LEVEL_NAMES = ['STREET', 'SPORT', 'RACE', 'PRO'];
export function repLevel(rep) {
  rep = Math.max(0, rep || 0); let lv = 1; for (let i = 0; i < REP_LEVELS.length; i++) if (rep >= REP_LEVELS[i]) lv = i + 1;
  const lo = REP_LEVELS[lv - 1], hi = REP_LEVELS[lv] ?? null;
  return { level: lv, name: LEVEL_NAMES[lv - 1], rep, lo, hi, frac: hi === null ? 1 : (rep - lo) / (hi - lo) };
}
/** REP for a finished run: its payout (money mode or not) / 10, 15 per medal star */
export const runRep = (pay, stars = 0) => Math.round(((pay && pay.total) || 0) / 10 + 15 * Math.max(0, stars || 0));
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
  keitruck: 6000, golfcart: 11000, gokart: 9000, quad: 12000, cybertruck: 100000, rv: 30000, slingshot: 28000, ct680: 140000,   // [fun]
};
export const carPrice = (id) => CAR_PRICE[id] ?? 50000;
// parts for an expensive car cost more (a Jesko exhaust is not a 180SX exhaust): x1 up to ~$25k, x4 at the top
export const partScale = (id) => Math.min(4, Math.max(1, Math.pow(carPrice(id) / 25000, 0.33)));
const RACE = new Set(['gt', 'prototype', 'formula']);
// cars whose body already carries a wing / big spoiler (a second one would be silly)
// [uiv2] not the s13 any more: the starter is a stock street 180SX, its model's GT wing is hidden (carmods.js BAKED) and the
// wing parts fit it like any other road car
const WINGED = new Set(['a90', 'amggt3', 'gr86', 'markii', 'm4gt3', 'missile', 'r35', 'ronin', 's2000', 'sturm', 'skoll', 'sti', 'veloce', 'viper', 'spindle', 'lc70', 'r18', 'f1', 'zgt4', 'tempesta', 'delta']);
// [modshop] a factory spoiler or wing the body-colored spoilers cannot replace: the P930's whale tail (body work: a lip spoiler or
// ducktail on it changes nothing), the E30 M3's mid-lid spoiler, the RTR's carbon lip and the factory carbon wings of the LC500,
// GT500, Taycan, Nevera and Rival (a ducktail lands on top of them, floating). Lip spoiler and ducktail are not offered on these.
const TAILED = new Set(['p930', 'e30', 'rtr', 'lc500', 'gt500', 'taycan', 'nevera', 'rival']);

// ---------------------------------------------------------------------------------------------------- payouts
// Drift maps: $0.15 per point (dev/economy.mjs: a typical player earns ~$20k an hour, a mid-tier car in ~1.7 h), more on the harder maps; a new personal best pays 25% on top. Practice maps: nothing.
// Circuits: no drift points. Every timed lap pays, more the closer it gets to the lap-time targets (from dev/laptime.mjs:
// a tidy driver in the stock 180SX makes bronze, silver needs a committed lap or a faster car, gold a fast car well driven).
export const PAY = { perPoint: 0.15, diff: { EASY: 1, MEDIUM: 1.25, HARD: 1.5, EXTREME: 2 }, best: 0.25 };
export const LAP_TARGETS = { circuit: { gold: 92, silver: 100, bronze: 110 }, cota: { gold: 113, silver: 123, bronze: 135 }, outback: { gold: 161, silver: 177, bronze: 200 } };   // [outback] Mount Koora: maps_outback.js lapRef   // [koora2] the v2 layout
export const LAP_PAY = { lap: 200, bronze: 450, silver: 800, gold: 1300 };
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
  swap: 'ENGINE SWAP', fmic: 'INTERCOOLER',
  intake: 'INTAKE', exhaust: 'EXHAUST', ecu: 'ECU', cams: 'CAMSHAFTS', build: 'ENGINE BUILD', fi: 'FORCED INDUCTION',
  lsd: 'DIFFERENTIAL', clutch: 'CLUTCH', shifter: 'SHIFTER', final: 'FINAL DRIVE', tires: 'TIRES', susp: 'SUSPENSION',
  angle: 'STEERING ANGLE', brakes: 'BRAKES', weight: 'WEIGHT', wing: 'REAR WING', lip: 'FRONT LIP', skirts: 'SIDE SKIRTS',
  diffuser: 'DIFFUSER', rims: 'WHEELS', tip: 'EXHAUST TIPS', roof: 'ROOF', tint: 'WINDOW TINT', tails: 'TAIL LIGHTS', hooks: 'TOW HOOKS',
  flaps: 'MUD FLAPS', glow: 'UNDERGLOW', hood: 'HOOD',
};
export const CATS = [
  { id: 'swap', name: 'ENGINE SWAP', slots: ['swap'] },
  { id: 'engine', name: 'ENGINE', slots: ['intake', 'exhaust', 'ecu', 'cams', 'build'] },
  { id: 'fi', name: 'TURBO & SUPERCHARGER', slots: ['fi', 'fmic'] },
  { id: 'drive', name: 'DRIVETRAIN', slots: ['lsd', 'clutch', 'shifter', 'final'] },
  { id: 'tires', name: 'TIRES', slots: ['tires'] },
  { id: 'chassis', name: 'SUSPENSION & BRAKES', slots: ['susp', 'angle', 'brakes', 'weight'] },
  { id: 'aero', name: 'AERO & BODY', slots: ['wing', 'roof', 'hood', 'lip', 'skirts', 'diffuser'] },
  { id: 'looks', name: 'WHEELS & STYLE', slots: ['rims', 'tip', 'tint', 'tails', 'hooks', 'flaps', 'glow'] },
];
// ---------------------------------------------------------------------------------------------------- engine swaps
// [career] the drift scene's classic swaps, as real engines: book power / torque / redline, the torque curve's shape, the
// engine's dressed weight (kg, with its turbo and manifold), the voice it brings along (an audio.js profile of a car that
// has that engine: the A80 for the 2JZ, the R34 for the RB26, the S15 for the SR20, the JZX100 for the 1JZ, the FD for the
// 13B / 20B, the S2000's VTEC four for the K24, a Coyote-family V8 for the LS3) and a price for the engine, the mounts,
// the wiring and the labor.
export const SWAPS = [
  { id: 'sr20', name: 'SR20DET', full: 'Nissan SR20DET 2.0 turbo four (S15 spec)', engine: 'i4', cyl: 4, turbo: true, kw: 184, nm: 275, rl: 7600, idle: 850, kg: 150, sound: 'missile',
    tune: { torquePeak: 0.53, powerPeak: 0.84, torqueLow: 0.55, boostAt: 0.3, boostBand: 0.22, boostLow: 0.6, spool: 2.6 }, price: 6500, pr: [6400, 4800] },
  { id: 'k24', name: 'K24 BUILT', full: 'Honda K24 2.4 twin-cam four, i-VTEC, individual throttle bodies', engine: 'i4', cyl: 4, turbo: false, kw: 179, nm: 255, rl: 8400, idle: 900, kg: 130, sound: 's2000',
    tune: { torquePeak: 0.62, powerPeak: 0.9, torqueLow: 0.7 }, price: 8500, pr: [7800, 6200] },
  { id: '1jz', name: '1JZ-GTE', full: 'Toyota 1JZ-GTE VVT-i 2.5 turbo six', engine: 'i6', cyl: 6, turbo: true, kw: 206, nm: 379, rl: 7200, idle: 750, kg: 210, sound: 'markii',
    tune: { torquePeak: 0.5, powerPeak: 0.85, torqueLow: 0.55, boostAt: 0.3, boostBand: 0.24, boostLow: 0.55, spool: 2.4 }, price: 9500, pr: [6200, 2400] },
  { id: '13b', name: '13B-REW', full: 'Mazda 13B-REW twin-rotor, sequential twin turbo', engine: 'rotary', cyl: 2, turbo: true, kw: 206, nm: 294, rl: 8000, idle: 900, kg: 125, sound: 'spindle',
    tune: { torquePeak: 0.6, powerPeak: 0.86, torqueLow: 0.55, boostAt: 0.28, boostBand: 0.24, boostLow: 0.55, spool: 2.4 }, price: 9800, pr: [6500, 5000] },
  { id: 'ls3', name: 'LS3 V8', full: 'GM LS3 6.2 V8, all-aluminum, a mild cam', engine: 'v8', cyl: 8, turbo: false, kw: 321, nm: 575, rl: 6600, idle: 700, kg: 190, sound: 'rtr',
    tune: { torquePeak: 0.67, powerPeak: 0.89, torqueLow: 0.75 }, price: 12500, pr: [5900, 4600] },
  { id: '2jz', name: '2JZ-GTE', full: 'Toyota 2JZ-GTE 3.0 turbo six, single-turbo conversion', engine: 'i6', cyl: 6, turbo: true, kw: 276, nm: 510, rl: 7200, idle: 750, kg: 230, sound: 'kaiju',
    tune: { torquePeak: 0.56, powerPeak: 0.86, torqueLow: 0.5, boostAt: 0.36, boostBand: 0.24, boostLow: 0.5, spool: 2.0 }, price: 19500, pr: [6200, 4800] },
  { id: 'rb26', name: 'RB26DETT', full: 'Nissan RB26DETT 2.6 twin-turbo six (R34 N1 spec)', engine: 'i6', cyl: 6, turbo: true, kw: 239, nm: 392, rl: 8000, idle: 900, kg: 260, sound: 'ronin',
    tune: { torquePeak: 0.55, powerPeak: 0.85, torqueLow: 0.55, boostAt: 0.32, boostBand: 0.22, boostLow: 0.55, spool: 2.2 }, price: 24000, pr: [6800, 4400] },
  { id: '20b', name: '20B-REW', full: 'Mazda 20B-REW three-rotor, twin turbo', engine: 'rotary', cyl: 3, turbo: true, kw: 239, nm: 403, rl: 8500, idle: 1000, kg: 165, sound: 'spindle',
    tune: { torquePeak: 0.58, powerPeak: 0.88, torqueLow: 0.55, boostAt: 0.3, boostBand: 0.24, boostLow: 0.55, spool: 2.2 }, price: 32000, pr: [6500, 5000] },
];
export const SWAP = Object.fromEntries(SWAPS.map((w) => [w.id, w]));
const ENG_KG = { i4: 140, flat4: 135, rotary: 125, i6: 220, v6: 185, v8: 215, v10: 250, v12: 270, flat6: 200 };
const ORIG = [[/2JZ/i, '2jz'], [/RB26/i, 'rb26'], [/SR20/i, 'sr20'], [/1JZ/i, '1jz'], [/13B/i, '13b'], [/20B/i, '20b'], [/K2[04]/i, 'k24'], [/\bLS[0-9]\b/i, 'ls3']];
export const swapOf = (inst) => (inst && inst.swap && PART[inst.swap] ? SWAP[PART[inst.swap].fx.swap] : null);
/** the car as its fitted engine makes it: a swapped car is turbo / rotary / NA as its new engine is */
export function infoFor(I, inst) {
  const w = swapOf(inst); if (!w) return I;
  return { ...I, turbo: w.turbo, sc: false, rotary: w.engine === 'rotary', diesel: false, orig: I.orig, swapped: w.id };
}

// [fun2] stock tires that are not road radials (no carspecs entry): the Cybertruck's 35-inch all-terrains
const STOCK_CMP = { cybertruck: 'at' };
// What a car is, for which parts make sense on it
export function carInfo(car, real = {}) {
  const sp = car.spec || {}, ev = !!sp.electric || sp.engine === 'electric', cls = String(car.class || '').toLowerCase();
  const txt = `${car.resembles || ''} ${(car.info && car.info.engine) || ''}`, orig = (ORIG.find(([re]) => re.test(txt)) || [])[1] || null;
  const front = !/mid|rear/i.test(String(sp.layout || '')) && !/super|hyper/.test(cls);
  return { id: car.id, ev, race: RACE.has(cls) || car.id === 'hoonicorn', turbo: !!sp.turbo, sc: car.id === 'c6' || car.id === 'gt500', rotary: sp.engine === 'rotary', orig, front, layout: sp.layout || 'front', wf: real.wf,
    diesel: car.id === 'r18', noclutch: !!real.noclutch || ev, diff: real.diff || 'open', kit: real.kit || 0, cmp: real.cmp || STOCK_CMP[car.id] || 'summer', awd: sp.drivetrain === 'AWD', winged: WINGED.has(car.id), tailed: TAILED.has(car.id), cls };
}
const road = (I) => !I.race, ice = (I) => !I.race && !I.ev;
// Each part: id, slot, name, desc, price (x partScale), ok(I) = offered on this car, fx = what it does (see modSpec / voiceMod / looks)
export const PARTS = [
  // ---- engine (combustion road cars)
  { id: 'intake', slot: 'intake', name: 'Cold Air Intake', desc: 'Short-ram filter and heat shield. A little more power, a louder induction roar.', price: 350, ok: ice, fx: { p: 1.03, t: 1.02, snd: { intake: 1.4, gain: 0.5 } } },
  // [modshop] the exhaust is its own choice (EXHAUST row): fx.exhaust is what the audio reads per car (exhaustOf / voiceMod
  // .exhaust: 'stock' | 'catback' | 'ti' | 'straight'), fx.tip the tips it brings (carmods.js buildTips)
  { id: 'catback', slot: 'exhaust', name: 'Cat-Back Exhaust', desc: 'Stainless mandrel-bent pipes and a free-flowing muffler. Deeper, louder.', price: 900, ok: ice, fx: { p: 1.04, t: 1.03, exhaust: 'catback', tip: 'polished', snd: { gain: 2.5, raw: 0.35, crackle: 1.35 } } },
  { id: 'catbackTi', slot: 'exhaust', name: 'Titanium Cat-Back', desc: 'A lighter titanium cat-back with blued, heat-tinted tips. Raspier.', price: 1600, ok: ice, fx: { p: 1.045, t: 1.03, exhaust: 'ti', tip: 'ti', snd: { gain: 3, raw: 0.5, crackle: 1.6 } } },
  { id: 'straight', slot: 'exhaust', name: 'Straight Pipe', desc: 'No muffler, no resonator. The most flow and a raw, very loud note.', price: 650, ok: ice, fx: { p: 1.06, t: 1.04, exhaust: 'straight', tip: 'straight', snd: { gain: 4, raw: 1, crackle: 1.9 } } },
  { id: 'ecu', slot: 'ecu', name: 'ECU Tune', desc: 'A dyno tune: timing, fuel and (on a turbo car) boost. Pops and crackles on lift.', price: 700, ok: (I) => ice(I) && !I.diesel, fx: { p: 1.06, t: 1.05, pb: 1.12, tb: 1.12, snd: { crackle: 1.6, pops: 1.8 } } },
  { id: 'evsoft', slot: 'ecu', name: 'Performance Software', desc: 'The maker\'s acceleration upgrade: more current to the motors.', price: 2000, ok: (I) => I.ev && !I.race, fx: { p: 1.07, t: 1.05 } },
  { id: 'cams', slot: 'cams', name: 'Performance Camshafts', desc: 'More lift and duration: power moves up the rev range, a lumpy idle.', price: 1400, ok: (I) => ice(I) && !I.rotary, fx: { p: 1.06, t: 0.98, rl: 300, peak: 0.03, snd: { lope: 2.4, gain: 0.5 } } },
  { id: 'port', slot: 'cams', name: 'Bridge Port', desc: 'Rotary porting: big top end, the famous lumpy "brap" idle.', price: 2200, ok: (I) => ice(I) && I.rotary, fx: { p: 1.1, t: 0.97, rl: 400, peak: 0.04, snd: { lope: 2.8, gain: 1 } } },
  { id: 'build1', slot: 'build', name: 'Stage 1 Build', desc: 'Forged pistons and rods, ARP studs. Revs higher, takes more boost.', price: 4500, ok: ice, fx: { p: 1.04, t: 1.03, pb: 1.1, tb: 1.08, rl: 300, inertia: 0.92 } },
  { id: 'build2', slot: 'build', name: 'Stage 2 Stroker', desc: 'Stroker crank, ported head, race valvetrain: a lot more of everything.', price: 12000, ok: (I) => ice(I) && !I.rotary, fx: { p: 1.12, t: 1.14, pb: 1.18, tb: 1.16, rl: 500, inertia: 0.86, snd: { gain: 1 } } },
  // ---- forced induction: NA cars get a kit, turbo cars a bigger turbo, the supercharged ones a pulley and tune
  { id: 'turboS', slot: 'fi', name: 'T28 Turbo Kit', desc: 'A ball-bearing turbo on a tubular manifold. Quick to spool, +40% power.', price: 4500, ok: (I) => ice(I) && !I.turbo && !I.sc, fx: { kit: 'small', snd: { turbo: { whistle: 1.1, hiss: 1.1, bov: 1.5, flutter: 0.8, wg: 0.3, f0: 1900, f1: 5300 } } } },
  { id: 'turboL', slot: 'fi', name: 'T3/T4 Turbo Kit', desc: 'A big single on a top-mount manifold. Lag, then +75% all at once.', price: 8000, ok: (I) => ice(I) && !I.turbo && !I.sc, fx: { kit: 'large', snd: { turbo: { whistle: 1.5, hiss: 1.4, bov: 2, flutter: 1, wg: 1, f0: 1400, f1: 4300 } } } },
  { id: 'super', slot: 'fi', name: 'Twin-Screw Supercharger', desc: 'A twin-screw blower: +40% from idle to redline, no lag, a rising whine.', price: 6500, ok: (I) => ice(I) && !I.turbo && !I.sc, fx: { kit: 'sc', snd: { sc: [9.2, 0.06] } } },
  { id: 'hybrid', slot: 'fi', name: 'Hybrid Turbo', desc: 'The stock turbo with a bigger compressor wheel. +20%, a little more lag.', price: 2200, ok: (I) => ice(I) && I.turbo, fx: { turbo: 'hybrid', snd: { turboK: { whistle: 1.3, bov: 1.4, f0: 0.9 } } } },
  { id: 'bigturbo', slot: 'fi', name: 'Big Single Turbo', desc: 'A large single on a new manifold. +50% power, comes in late and hard.', price: 5500, ok: (I) => ice(I) && I.turbo, fx: { turbo: 'big', snd: { turboK: { whistle: 1.7, bov: 1.9, flutter: 1.5, wg: 1.5, f0: 0.75 } } } },
  { id: 'pulley', slot: 'fi', name: 'Smaller Pulley', desc: 'A smaller blower pulley spins it faster: +15%, a higher whine.', price: 1800, ok: (I) => ice(I) && I.sc, fx: { p: 1.15, t: 1.15, snd: { scK: 1.4 } } },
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
  { id: 'streetwing', slot: 'wing', name: 'Lip Spoiler', desc: 'A subtle body-colored lip along the trunk lid\'s edge.', price: 600, ok: (I) => road(I) && !I.winged && !I.tailed, fx: { look: 'street', cl: 0.05, clR: 1, cd: 0.004 } },
  { id: 'ducktail', slot: 'wing', name: 'Ducktail', desc: 'A sculpted body-colored ducktail grown out of the trunk lid.', price: 800, ok: (I) => road(I) && !I.winged && !I.tailed, fx: { look: 'duck', cl: 0.1, clR: 1, cd: 0.01 } },
  { id: 'gtwing', slot: 'wing', name: 'GT Wing', desc: 'A carbon wing on aluminum stands. Real rear downforce at speed.', price: 900, ok: (I) => road(I) && !I.winged, fx: { look: 'gt', cl: 0.3, clR: 1, cd: 0.03 } },
  { id: 'swan', slot: 'wing', name: 'Swan-Neck Wing', desc: 'A big time-attack wing hung from the top. The most downforce.', price: 1400, ok: (I) => road(I) && !I.winged, fx: { look: 'swan', cl: 0.42, clR: 1, cd: 0.04 } },
  { id: 'twinwing', slot: 'wing', name: 'Time-Attack Wing', desc: 'A dual-element wing on swan necks: a flap over the main plane. The most downforce.', price: 2200, ok: (I) => road(I) && !I.winged, fx: { look: 'twin', cl: 0.5, clR: 1, cd: 0.05 } },
  { id: 'lip', slot: 'lip', name: 'Front Lip', desc: 'A carbon splitter under the bumper.', price: 300, ok: road, fx: { look: 'lip', cl: 0.06, clR: 0, cd: 0.005 } },
  { id: 'skirts', slot: 'skirts', name: 'Side Skirts', desc: 'Carbon extensions under the sills.', price: 400, ok: road, fx: { look: 'skirts', cl: 0.02, clR: 0.5 } },
  { id: 'diff', slot: 'diffuser', name: 'Rear Diffuser', desc: 'Carbon strakes under the rear bumper.', price: 600, ok: road, fx: { look: 'diffuser', cl: 0.08, clR: 0.7 } },
  // ---- wheels and tips (looks only)
  { id: 'rBlack', slot: 'rims', name: 'Gloss Black', desc: 'Wheels refinished in gloss black.', price: 1200, ok: () => true, fx: { rim: ['#121214', 0.4, 0.22] } },
  { id: 'rBronze', slot: 'rims', name: 'Bronze', desc: 'The classic drift-car bronze.', price: 1200, ok: () => true, fx: { rim: ['#8a5a2b', 0.85, 0.3] } },
  { id: 'rGun', slot: 'rims', name: 'Gunmetal', desc: 'Dark metallic gray.', price: 1200, ok: () => true, fx: { rim: ['#666b73', 0.7, 0.34] } },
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
// ---- more looks (visible on the car; carmods.js)
PARTS.push(
  { id: 'vortex', slot: 'roof', name: 'Vortex Generators', desc: 'A row of carbon fins on the roof\'s trailing edge: cleaner air to the wing.', price: 350, ok: road, fx: { look: 'vortex', cl: 0.02, clR: 1 } },
  { id: 'roofwing', slot: 'roof', name: 'Roof Spoiler', desc: 'A carbon blade over the rear window.', price: 450, ok: road, fx: { look: 'roofwing', cl: 0.04, clR: 1, cd: 0.005 } },
  { id: 'vent', slot: 'hood', name: 'Vented Hood Panel', desc: 'A carbon louver set into the hood: hot air out of the engine bay.', price: 650, ok: (I) => road(I) && I.front, fx: { look: 'vent' } },
  { id: 'tint20', slot: 'tint', name: 'Window Tint 20%', desc: 'Light smoke on the side and rear glass.', price: 250, ok: road, fx: { tint: 0.45 } },
  { id: 'tint5', slot: 'tint', name: 'Limo Tint 5%', desc: 'Near-black glass all round (not the windshield).', price: 300, ok: road, fx: { tint: 0.85 } },
  { id: 'smoked', slot: 'tails', name: 'Smoked Tail Lights', desc: 'A dark tint over the tail-light lenses.', price: 220, ok: (I) => !I.race, fx: { tails: 'smoked' } },
  { id: 'hooks', slot: 'hooks', name: 'Tow Hooks', desc: 'Red nylon tow straps, front and rear: required at most drift events.', price: 120, ok: () => true, fx: { look: 'hooks' } },
  { id: 'flaps', slot: 'flaps', name: 'Mud Flaps', desc: 'Rally-style flaps behind each wheel.', price: 180, ok: road, fx: { look: 'flaps' } },
  { id: 'glowBlue', slot: 'glow', name: 'Underglow · Ice Blue', desc: 'Soft neon under the car. Subtle by day, loud at night.', price: 400, ok: road, fx: { glow: '#3fa8ff' } },
  { id: 'glowPink', slot: 'glow', name: 'Underglow · Hot Pink', desc: 'Soft neon under the car.', price: 400, ok: road, fx: { glow: '#ff2f8e' } },
  { id: 'glowGreen', slot: 'glow', name: 'Underglow · Toxic Green', desc: 'Soft neon under the car.', price: 400, ok: road, fx: { glow: '#5cff6e' } },
);
for (const w of SWAPS) PARTS.push({ id: 'sw_' + w.id, slot: 'swap', name: w.name + ' Swap', desc: `${w.full}. ${Math.round(w.kw * 1.341)} hp, ${w.nm} Nm, ${w.rl.toLocaleString('en-US')} rpm; ${w.kg} kg dressed.`, price: w.price,
  ok: (I) => !I.race && !I.ev && I.front && I.orig !== w.id, fx: { swap: w.id, snd: {} } });
PARTS.push({ id: 'fmic', slot: 'fmic', name: 'Front-Mount Intercooler', desc: 'A big bar-and-plate core behind the bumper: cooler intake air, +4% on boost. Visible through the grille.', price: 1100, ok: (I) => !I.race && !I.ev && I.turbo, fx: { pb: 1.04, tb: 1.03, look: 'fmic' } });
export const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]));
// [modshop] parts taken out of the shop (the user: "remove all the useless stuff like tow hooks..."): an old save that still
// lists one keeps the entry, harmlessly ignored (no look, no physics, never shown)
export const RETIRED = new Set(['hooks', 'flaps', 'vortex', 'glowBlue', 'glowPink', 'glowGreen', 'tint20', 'tint5', 'smoked', 'tipTi', 'tipBlack', 'tipBig']);   // [modshop] the tips come with the exhaust now
export const partPrice = (p, carId) => Math.round(p.price * partScale(carId) / 10) * 10;
// [fun] the FUN class gets only what an owner could really fit to it (no wings or body kits on a golf cart)
const FUN_OK = {
  // [fun2] each part here changes the stats or the looks on that vehicle (dev/funmods.mjs); none that mean nothing on it: no LSD on
  // a solid axle (kart, quad) or a single rear wheel (Slingshot), no street tires on cars whose stock tire already is one (the
  // compound would not change), no wings, kits or body parts; no wheel refinish where the model's wheel is one textured piece
  // with its tire (kei truck, quad, CT680, kart: a new color would paint the tire too) or would look the same (RV chrome)
  keitruck: 'intake catback ecu cams build1 lsd15 lsd2 clutch1 shifter final tSport tDrift coilS brk1 w1',
  golfcart: 'evsoft rBlack rGun rChrome',
  gokart: 'final',
  quad: 'intake catback straight ecu cams final coilS',
  cybertruck: 'tSport rGun rChrome',
  rv: 'intake catback ecu final brk1 rBlack rWhite',
  slingshot: 'intake catback ecu cams turboS clutch1 shifter final tDrift coilS brk1 rBlack rGun rChrome',
  ct680: 'intake straight ecu final brk1',
};
const FUN_SET = Object.fromEntries(Object.entries(FUN_OK).map(([k, v]) => [k, new Set(v.split(' '))]));
export const funOk = (I, id) => !FUN_SET[I && I.id] || FUN_SET[I.id].has(id);   // [fun2] the mod shop's rows (modtiers.js) ask this too
export const partsFor = (I) => PARTS.filter((p) => p.ok(I) && funOk(I, p.id));
/** stock description of a slot on this car (what is fitted before any part) */
export function stockText(slot, I) {
  if (slot === 'tires') return { bias: 'Bias-ply', old: 'Period radials', summer: 'Summer tires', uhp: 'Max-performance tires', track: 'Track tires', slick: 'Racing slicks' }[I.cmp] || 'Stock tires';
  if (slot === 'lsd') return I.diff === '2way' ? '2-way LSD (fitted)' : I.diff === 'motors' ? 'Motor per wheel' : /clutch|lsd|active/.test(I.diff) ? 'Limited slip (stock)' : I.diff === 'open' ? 'Open differential' : I.diff === 'visc' ? 'Viscous LSD' : 'Torsen';
  if (slot === 'angle') return I.kit ? `Angle kit, ${I.kit}° (fitted)` : 'Stock steering';
  if (slot === 'fi') return I.ev ? 'Electric' : I.turbo ? (I.swapped ? 'The swap\'s turbo' : 'Stock turbo') : I.sc ? 'Stock supercharger' : 'Naturally aspirated';
  if (slot === 'swap') return I.swapped ? 'Swapped' : 'Original engine';
  if (slot === 'fmic') return I.turbo ? 'Stock intercooler' : '–';
  return 'Stock';
}

// ---------------------------------------------------------------------------------------------------- parts -> physics
// installed = { slot: partId }; stock = buildSpec(car) (the stock spec: boost curve, drag, gears). Returns the mods object
// for cars.js buildSpec(car, mods), or null for a stock car.
export function modSpec(car, installed, stock, I, tv = null) {
  const ids = Object.values(installed || {}).filter((id) => PART[id] && !RETIRED.has(id)); if (!ids.length) return null;
  const w = swapOf(installed), sp0 = car.spec || {}, fx = ids.map((id) => PART[id].fx);
  // [career] an engine swap: the new engine's book figures, curve and voice; the car gains or sheds the difference in
  // engine weight, over the front axle (front-engine cars only)
  const dKg = w ? w.kg - (ENG_KG[sp0.engine] || 160) + (sp0.turbo ? -15 : 0) : 0;
  const sp = w ? { ...sp0, engine: w.engine, cylinders: w.cyl, turbo: w.turbo, powerKW: w.kw, torqueNm: w.nm, redline: w.rl, idle: w.idle, massKg: (sp0.massKg || stock.mass) + dKg } : sp0;
  if (w) stock = { ...stock, ...w.tune, boostLow: w.tune.boostLow ?? 1 };
  const T0 = tv || {};
  let p = 1, t = 1, pb = 1, tb = 1, rl = 0, peak = 0, inertia = 1, mass = 1, cg = 0, load = 1, roll = 1, brake = 1, shift = 1, finalK = 1, gripK = 1, cl = 0, clR = 0, cd = 0, clutch = 0;
  const spec = {}, tune = {}, real = {}, has = (slot) => !!installed[slot];
  let turbo = !!sp.turbo || fx.some((f) => f.kit === 'small' || f.kit === 'large'), boostLow = sp.turbo ? stock.boostLow ?? 0.55 : 1, kit = null, up = null;
  if (w) { Object.assign(spec, { engine: w.engine, cylinders: w.cyl, turbo: w.turbo, idle: w.idle, powerKW: w.kw, torqueNm: w.nm, redline: w.rl, massKg: sp.massKg }); Object.assign(tune, w.tune);
    const wf0 = ((I && I.wf) || sp0.weightFront || 0.53), m0 = sp0.massKg || stock.mass; real.wf = Math.min(0.62, Math.max(0.42, (wf0 * m0 + dKg * 0.9) / (m0 + dKg))); }
  for (const f of fx) {
    const onB = turbo && (f.pb || f.tb);                  // a turbo car takes the part's on-boost figures (ECU: boost; build: what the internals now hold)
    if (!onB) { p *= f.p || 1; t *= f.t || 1; } rl += f.rl || 0; peak += f.peak || 0; inertia *= f.inertia || 1; mass *= f.mass || 1; cg += f.cg || 0;
    load *= f.load || 1; roll *= f.roll || 1; brake *= f.brake || 1; shift *= f.shift || 1; finalK *= f.finalK || 1; clutch = Math.max(clutch, f.clutch || 0);
    if (turbo) { pb *= f.pb || 1; tb *= f.tb || 1; }
    if (f.kit) kit = f.kit; if (f.turbo) up = f.turbo;
    if (f.cmp) { real.cmp = f.cmp; gripK *= f.grip / ({ bias: 0.93, old: 0.97, summer: 1, uhp: 1.04, track: 1.1, slick: 1.15, at: 0.88 }[(I && I.cmp) || 'summer'] || 1);
      if (I && I.cmp === 'at') Object.assign(tune, { slipPeakA: 0.145, rearSlide: 0.71, tireFall: 0.9 }); }   // [fun2] road radials in place of all-terrains: a road tire's peak and slide (cars.js TUNE.cybertruck)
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
  // [career] the TUNING page's settings (each only with the part that makes it adjustable; see TUNES)
  if (has('final') && T0.final) finalK = T0.final;
  if (turbo && has('ecu') && T0.boost) { pb *= T0.boost; tb *= T0.boost; }
  if (has('susp') && T0.ride != null) cg = cg - (Math.abs(fx.find((f) => f.drop)?.drop || 0) * 0.5) + Math.abs(T0.ride) * 0.5;
  if (has('susp') && T0.spring) { load *= T0.spring; roll /= T0.spring; }
  if (has('angle') && T0.steer) { real.kit = T0.steer; real.lock = Math.min(55, T0.steer - 8); }
  if (!turbo) { p *= pb; t *= tb; pb = tb = 1; }
  if (turbo) { spec.turbo = true; tune.boostLow = Math.max(0.3, Math.min(1, boostLow / tb)); }
  let P = p * pb, T = t * tb;
  // [modshop] diminishing returns on power (balance: a fully built car stays itself): the total gain over the car's own stock
  // power, swap included, eases into a ceiling that is lower for an already strong car (+90% for a 140 kW car, +65% at
  // 300 kW, +35% at 500 kW, +8% from 700 kW). Power and torque scale together, so the curve's shape (lag, peak) is kept.
  { const kw0 = sp0.powerKW || stock.powerKW || 150, G = (sp.powerKW || stock.powerKW || kw0) * P / kw0 - 1;
    if (G > 0) { const cap = Math.min(0.9, Math.max(0.08, 1.1 - 0.0015 * kw0)), k = (1 + cap * Math.tanh(G / cap)) / (1 + G); P *= k; T *= k; } }   // [modshop] hypercars (700 kW+) gain ~8%: they are traction-limited already, more only spins the tires
  if (P !== 1) spec.powerKW = (sp.powerKW || stock.powerKW) * P;
  if (T !== 1) spec.torqueNm = (sp.torqueNm || stock.torqueNm) * T;
  if (rl) spec.redline = (sp.redline || stock.redline) + rl;
  const camF = has('susp') ? +T0.camberF || 0 : 0, camR = has('susp') ? +T0.camberR || 0 : 0, toeF = has('susp') ? +T0.toeF || 0 : 0, toeR = has('susp') ? +T0.toeR || 0 : 0;
  const prF = +T0.pressF || 2.2, prR = +T0.pressR || 2.2;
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
      // alignment and pressures (the planar tire model has no camber or toe of its own: their known effects on the axle's
      // grip, as small factors): negative camber adds cornering grip up to ~3.5 deg in front / ~2 deg at the rear, then
      // costs; it always costs a little drive / braking grip; front toe-out sharpens the turn-in and scrubs; rear toe-in
      // steadies the tail; a harder tire grips less and peaks at a smaller slip angle
      const cf = -camF, cr = -camR;
      S.muF *= (1 + 0.012 * Math.min(cf, 3.5) - 0.02 * Math.max(0, cf - 3.5)) * (1 - 0.006 * Math.abs(toeF)) * (1 - 0.06 * (prF - 2.2));
      S.muR *= (1 + 0.012 * Math.min(cr, 2) - 0.025 * Math.max(0, cr - 2)) * (1 + 0.012 * Math.max(0, toeR)) * (1 - 0.06 * (prR - 2.2));
      if (cr) S.muLongR = (S.muLongR ?? 1.13) * (1 - 0.012 * cr);
      if (toeF) S.steerRate = (S.steerRate || 5.5) * (1 - 0.08 * toeF);
      if (prF !== 2.2 || prR !== 2.2) S.slipPeakA *= 1 - 0.04 * ((prF + prR) / 2 - 2.2);
    },
    post: (S) => {
      S.gears = gears;                                    // the stock ratios (a power part never re-gears the car)
      S.cdA = cd0 + cd; if (cl) { S.aeroBal = (bal0 * cl0 + (cl - clR)) / (cl0 + cl); S.clA = cl0 + cl; }
      if (finalK !== 1) S.final *= finalK;
      if (has('final') && T0.spread && T0.spread !== 1) { const ref = gears[Math.min(3, gears.length - 1)]; S.gears = gears.map((g) => ref * Math.pow(g / ref, T0.spread)); }   // close / wide ratios around 4th
      if (has('lsd') && T0.lock) S.diffTBR = T0.lock;
      if (has('lsd') && T0.preload != null) S.diffPreload = T0.preload;
      if (has('brakes') && T0.bias) S.brakeBias = T0.bias;
      if (brake !== 1) S.brakeForce *= brake;
      if (has('ecu') && S.vGov && I && I.ev) S.vGov *= 1.25;   // [fun2] a golf cart's speed code: the controller's 19 mph cap lifted to ~24
      if (shift !== 1 || clutch === 2) S.shiftTime *= shift * (clutch === 2 ? 0.88 : 1);
      if (clutch) { S.clutchCap *= clutch === 2 ? 1.45 : 1.2; S.kickGain *= clutch === 2 ? 1.25 : 1.12; }
    },
  };
}

// ---------------------------------------------------------------------------------------------------- parts -> sound
// [exhaust] the exhaust level and what it does to the voice. The level is read by exhaustOf() from the build's `exhaust`
// (a level name, or the id of the part fitted in the exhaust slot), so the mod shop's storage / part ids can change
// without touching the sound: wire a new part by giving it fx.exhaust ('catback' | 'ti' | 'straight') or an id below.
//   gain dB, raw 0..1 (rasp: upper-mid EQ, the saturation layer), crackle / pops x (overrun crackle, shift bangs),
//   deep (cat-back: a fuller low end), ring (titanium: a thin-wall metallic ring), edge (straight pipe: hard
//   saturation that grows with the revs, overrun backfires)
export const EXHAUST = {
  stock: null,
  catback: { gain: 2.5, raw: 0.3, crackle: 1.3, pops: 1.15, deep: 1 },
  ti: { gain: 4, raw: 0.6, crackle: 1.5, pops: 1.3, ring: 1 },
  straight: { gain: 4, raw: 1, crackle: 2.2, pops: 1.6, edge: 1 },
};
const EXH_ID = { stock: 'stock', catback: 'catback', straight: 'straight', ti: 'ti', titanium: 'ti', tiCatback: 'ti', ticatback: 'ti', catbackTi: 'ti', tiback: 'ti', straightpipe: 'straight', straightPipe: 'straight' };
/** the exhaust level of a build: 'stock' | 'catback' | 'ti' | 'straight' (installed: the build's slot -> part map) */
export function exhaustOf(installed) {
  const v = installed && installed.exhaust; if (!v) return 'stock';
  const p = PART[v], fx = p && p.fx;
  if (fx && EXHAUST[fx.exhaust] !== undefined) return fx.exhaust;
  if (EXH_ID[v]) return EXH_ID[v];
  const n = p ? p.name + ' ' + p.id : String(v);   // an unknown exhaust part: read its name
  return /straight|open|decat/i.test(n) ? 'straight' : /titan|\bti\b/i.test(n) ? 'ti' : p && p.slot === 'exhaust' ? 'catback' : 'stock';
}
/** audio.js setCar({ mod }): { gain dB, raw 0..1, crackle x, pops x, intake x, lope x, turbo {..} | turboK {..}, sc [ratio, level], scK,
 *  induction 'sc' | 'turbo', blower 'screw' | 'centri', exhaust level, deep / ring / edge 0..1, popClass } */
export function voiceMod(installed) {
  const out = { gain: 0, raw: 0, crackle: 1, pops: 1, intake: 1, lope: 1 };
  let any = false;
  for (const id of Object.values(installed || {})) {
    if (PART[id] && PART[id].fx.swap) { const w = SWAP[PART[id].fx.swap]; out.swap = { sound: w.sound, engine: w.engine, cylinders: w.cyl, idle: w.idle, turbo: w.turbo, name: w.full }; any = true; }
    // [scwhine] the induction type, keyed on what the part IS (fx.kit / its voice), not on its id, so renamed or tiered
    // parts keep their sound: 'sc' = a blower (fx.kit 'sc', a blower voice or a pulley), 'turbo' = a turbo kit or upgrade;
    // blower: 'screw' (roots / twin-screw, the default) or 'centri' (centrifugal) from fx.blower or the voice's blower
    const fx = PART[id] && PART[id].fx, sn = fx && fx.snd;
    if (fx && (fx.kit === 'sc' || (sn && (sn.sc || sn.scK)))) { out.induction = 'sc'; out.blower = fx.blower || (sn && sn.blower) || out.blower || 'screw'; any = true; }
    else if (fx && (fx.kit === 'small' || fx.kit === 'large' || fx.turbo || (sn && (sn.turbo || sn.turboK))) && out.induction !== 'sc') { out.induction = 'turbo'; any = true; }
    if (PART[id] && PART[id].slot === 'exhaust') { any = true; continue; }   // [exhaust] the level's voice (EXHAUST), below
    const s = PART[id] && PART[id].fx.snd; if (!s) continue; any = true;
    out.gain += s.gain || 0; out.raw = Math.max(out.raw, s.raw || 0); out.crackle *= s.crackle || 1; out.pops *= s.pops || 1; out.intake *= s.intake || 1; out.lope *= s.lope || 1;
    if (s.turbo) out.turbo = s.turbo; if (s.turboK) out.turboK = s.turboK; if (s.sc) out.sc = s.sc; if (s.scK) out.scK = s.scK;
  }
  // [exhaust] the exhaust level's voice (a stock exhaust adds nothing)
  const ex = exhaustOf(installed), X = EXHAUST[ex];
  if (X) { out.exhaust = ex; out.gain += X.gain; out.raw = Math.max(out.raw, X.raw); out.crackle *= X.crackle; out.pops *= X.pops; out.deep = X.deep || 0; out.ring = X.ring || 0; out.edge = X.edge || 0; any = true; }
  // [pops] the build's pop class (audio.js POP_POLICY): a straight pipe or a part marked fx.popClass 'race' (a race ECU,
  // anti-lag) crackles and bangs on the overrun; an ECU tune, a cat-back or titanium system pops now and then on a hard
  // lift. Nothing fitted: the car's own (factory) class.
  const RANK = { stock: 1, burble: 2, tuned: 3, race: 4 }; let pc = X ? (ex === 'straight' ? 'race' : 'tuned') : null;
  for (const id of Object.values(installed || {})) {
    const P = PART[id], f = P && P.fx; if (!f) continue;
    const c = f.popClass || (P.slot === 'ecu' && f.snd && f.snd.pops ? 'tuned' : null);
    if (c && (!pc || RANK[c] > RANK[pc])) pc = c;
  }
  if (pc) { out.popClass = pc; any = true; }
  return any ? out : null;
}
/** carmods.js: what to show on the car */
export function looks(installed) {
  const L = { drop: 0 };
  for (const id of Object.values(installed || {})) {
    if (RETIRED.has(id)) continue;
    const f = PART[id] && PART[id].fx; if (!f) continue;
    if (f.drop) L.drop = f.drop;
    // [modshop] what the tires and the suspension look like: the compound's profile and tread, coilovers' camber
    if (id === 'tSport') L.tire = 'sport'; if (id === 'tDrift') L.tire = 'drift'; if (id === 'tSemi') L.tire = 'semi'; if (id === 'tStreet') L.tire = 'street';
    if (id === 'coilS') L.camber = Math.max(L.camber || 0, 1.2); if (id === 'coilT') L.camber = Math.max(L.camber || 0, 2.6); if (id === 'angle2') L.camber = Math.max(L.camber || 0, 3);
    if (f.look) L[PART[id].slot] = f.look;
    if (f.rim) L.rim = f.rim; if (f.rimModel) L.rimModel = f.rimModel;
    if (f.tip) L.tip = f.tip;
    if (f.tint) L.tint = f.tint; if (f.tails) L.tails = f.tails; if (f.glow) L.glow = f.glow;
    if (id === 'brk1') L.caliper = '#c41e2a'; if (id === 'brk2') L.caliper = '#d9a21b';   // [modshop] big brakes: red, race brakes: gold calipers
    if (f.kit === 'small' || f.kit === 'large') L.fmic = 'fmic';   // a turbo kit comes with its front-mount intercooler
  }
  return L;
}

// ---------------------------------------------------------------------------------------------------- tuning
// [career] the TUNING page: each setting only exists with the part that makes it adjustable (need), saved per car (and
// per mode) as { key: value }; modSpec(.., tv) turns it into the spec. def = the part's own setting (no change).
export const TUNES = [
  { k: 'final', g: 'GEARBOX', label: 'Final drive', need: (i) => i.final, min: 0.85, max: 1.25, step: 0.01, def: 1.1, fmt: (v) => `${v.toFixed(2)}× stock`, hint: 'Shorter = harder acceleration, lower top speed' },
  { k: 'spread', g: 'GEARBOX', label: 'Gear spacing', need: (i) => i.final, min: 0.8, max: 1.15, step: 0.01, def: 1, fmt: (v) => (v < 0.995 ? 'CLOSE ' : v > 1.005 ? 'WIDE ' : '') + v.toFixed(2) },
  // [modshop] boost pressure as a tuner sets it: psi over or under the stock wastegate (1 bar ~ 14.5 psi of the multiplier)
  { k: 'boost', g: 'ENGINE', label: 'Boost pressure', need: (i, J) => J.turbo && i.ecu, min: 0.8, max: 1.2, step: 0.01, def: 1, fmt: (v) => (Math.abs(v - 1) < 0.005 ? 'STOCK' : `${v > 1 ? '+' : '−'}${Math.abs((v - 1) * 14.5).toFixed(1)} PSI`), maxBuilt: 1.3 },
  { k: 'lock', g: 'DIFFERENTIAL', label: 'LSD lock', need: (i) => i.lsd, min: 2, max: 8, step: 0.1, def: 0, fmt: (v) => `${v.toFixed(1)} TBR`, hint: 'Higher = both rears turn together harder' },
  { k: 'preload', g: 'DIFFERENTIAL', label: 'LSD preload', need: (i) => i.lsd, min: 40, max: 300, step: 5, def: 0, fmt: (v) => `${Math.round(v)} Nm` },
  { k: 'camberF', g: 'ALIGNMENT', label: 'Front camber', need: (i) => i.susp, min: -6, max: 0, step: 0.1, def: 0, fmt: (v) => `${v.toFixed(1)}°` },
  { k: 'camberR', g: 'ALIGNMENT', label: 'Rear camber', need: (i) => i.susp, min: -3, max: 0, step: 0.1, def: 0, fmt: (v) => `${v.toFixed(1)}°` },
  { k: 'toeF', g: 'ALIGNMENT', label: 'Front toe', need: (i) => i.susp, min: -0.6, max: 0.4, step: 0.05, def: 0, fmt: (v) => (v < 0 ? 'OUT ' : v > 0 ? 'IN ' : '') + Math.abs(v).toFixed(2) + '°' },
  { k: 'toeR', g: 'ALIGNMENT', label: 'Rear toe', need: (i) => i.susp, min: -0.2, max: 0.6, step: 0.05, def: 0, fmt: (v) => (v < 0 ? 'OUT ' : v > 0 ? 'IN ' : '') + Math.abs(v).toFixed(2) + '°' },
  { k: 'ride', g: 'SUSPENSION', label: 'Ride height', need: (i) => i.susp, min: -0.06, max: 0, step: 0.005, def: null, fmt: (v) => `${Math.round(v * 1000)} mm` },
  { k: 'spring', g: 'SUSPENSION', label: 'Springs & dampers', need: (i) => i.susp, min: 0.7, max: 1.4, step: 0.05, def: 1, fmt: (v) => (v < 0.97 ? 'SOFT ' : v > 1.03 ? 'STIFF ' : '') + v.toFixed(2) },
  { k: 'steer', g: 'STEERING', label: 'Steering lock', need: (i) => i.angle, min: 45, max: 68, step: 1, def: null, fmt: (v) => `${Math.round(v)}°` },
  { k: 'bias', g: 'BRAKES', label: 'Brake bias', need: (i) => i.brakes, min: 0.5, max: 0.75, step: 0.01, def: null, fmt: (v) => `${Math.round(v * 100)}% FRONT` },
  { k: 'pressF', g: 'TIRES', label: 'Front pressure', need: () => true, min: 1.6, max: 3.0, step: 0.05, def: 2.2, fmt: (v) => `${v.toFixed(2)} bar` },
  { k: 'pressR', g: 'TIRES', label: 'Rear pressure', need: () => true, min: 1.6, max: 3.0, step: 0.05, def: 2.2, fmt: (v) => `${v.toFixed(2)} bar`, hint: 'Drifters run the rears harder: less grip, easier to slide' },
];
/** the defaults a car starts its tune from (the fitted parts' own values) */
export function tuneDefaults(inst, S0) {
  const d = {};
  for (const T of TUNES) {
    let v = T.def;
    if (T.k === 'final') v = PART[inst.final] ? PART[inst.final].fx.finalK : 1;
    if (T.k === 'ride') v = -((PART[inst.susp] && PART[inst.susp].fx.drop) || 0);
    if (T.k === 'steer') v = (PART[inst.angle] && PART[inst.angle].fx.akit) || 55;
    if (T.k === 'lock') v = (S0 && S0.diffTBR) || 5;
    if (T.k === 'preload') v = (S0 && S0.diffPreload) || 200;
    if (T.k === 'bias') v = (S0 && S0.brakeBias) || 0.62;
    d[T.k] = v;
  }
  return d;
}
/** a short scripted rev for the shop's sound preview (and its offline check): idle, a blip, a pull to near the limiter, a lift */
export function revCurve(t, idle, redline) {
  const top = redline * 0.94;
  if (t < 0.35) return { rpm: idle, throttle: 0, boost: 0 };
  if (t < 0.75) { const k = (t - 0.35) / 0.4; return { rpm: idle + (redline * 0.55 - idle) * Math.sin(k * Math.PI), throttle: k < 0.4 ? 1 : 0, boost: 0 }; }
  if (t < 1.0) return { rpm: idle * 1.15, throttle: 0, boost: 0 };
  if (t < 2.4) { const k = (t - 1.0) / 1.4; return { rpm: idle + (top - idle) * Math.pow(k, 0.8), throttle: 1, boost: Math.min(1, k * 1.6) }; }
  const k = Math.min(1, (t - 2.4) / 0.9); return { rpm: top - (top - idle) * (1 - Math.pow(1 - k, 2)), throttle: 0, boost: Math.max(0, 1 - k * 3) };
}
export const REV_SECONDS = 3.4;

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
    const existed = !!save.career || Object.keys(save.bests || {}).length > 0 || Object.keys(save.lapBests || {}).length > 0;
    if (!save.creative) save.creative = { cars: {} };
    if (!save.career) {
      // [career] migration: an existing save (it has bests) starts in career with the 180SX, a welcome sum and one payout per
      // personal best already set (their earlier driving counts); a new player starts with START_MONEY
      const had = Object.keys(save.bests || {}).length || Object.keys(save.lapBests || {}).length;
      save.career = { v: 1, money: START_MONEY, earned: 0, owned: { [START_CAR]: 1 }, car: START_CAR, cars: {}, welcome: had ? 1 : 0 };
    }
    const C = save.career; if (!C.owned[START_CAR]) C.owned[START_CAR] = 1; C.cars = C.cars || {};
    if (!carIds.includes(C.car)) C.car = START_CAR;
    if (existed) this.starterV2(); else save.starterV2 = 1;   // a new player starts in the stock starter
    if (!ECONOMY_ON) this.mergeFree();
    if (save.rep == null) save.rep = 0;
  }
  // [modshop] REP: kept whatever the switches say; an existing player is credited once with what their records would have
  // earned (each personal best's run and medals, each circuit's best lap), so nobody starts over
  backfillRep(maps) {
    const save = this.save; if (save.repV) return 0; save.repV = 1;
    let n = 0;
    for (const m of maps) {
      const b = (save.bests || {})[m.id]; if (b && b.score) n += runRep(driftPay(m, b.score, false), b.stars);
      const lb = (save.lapBests || {})[m.id]; if (lb && lb.time) n += Math.round((LAP_PAY[lapTier(m.id, lb.time) || 'lap'] || 0) / 10);
    }
    save.rep = (save.rep || 0) + n; return n;
  }
  get rep() { return this.save.rep || 0; }
  get level() { return repLevel(this.rep); }
  addRep(n) { n = Math.max(0, Math.round(n || 0)); const before = this.level.level; this.save.rep = this.rep + n; return { n, up: this.level.level > before }; }
  /** can a step of this tier be fitted (modtiers.js); a step already fitted stays fitted whatever the level */
  unlocked(tier) { return !PROGRESSION_ON || (tier || 0) <= this.level.level; }
  // [uiv2] the starter used to be a built drift car (2-way LSD, a 52 deg angle kit, a GT wing on the model). It is a stock
  // street 180SX now and those became parts: a player who already had it gets them fitted (and, in career, owned), once,
  // in both save buckets, so their car keeps its wing and drift hardware. A slot they had already filled is left alone.
  starterV2() {
    const save = this.save; if (save.starterV2) return;
    const GIVE = { lsd: 'lsd2', angle: 'angle1', wing: 'gtwing' };
    for (const B of [save.career.cars, save.creative.cars]) {
      const st = B[START_CAR] || (B[START_CAR] = blank()); st.mods = st.mods || {}; st.parts = st.parts || {};
      for (const [slot, id] of Object.entries(GIVE)) { if (!st.mods[slot]) st.mods[slot] = id; if (B === save.career.cars) st.parts[id] = 1; }
    }
    save.starterV2 = 1;
  }
  // [uiv2] economy off: everything runs on the creative bucket. Once per save, every build from the career bucket that the
  // creative one does not have is copied over (copied, not moved: career progress stays for when money comes back), so a
  // career player keeps every part, tune and paint they had fitted. A car built in both: the mode the player was last in
  // wins (career was the default), and the other bucket only fills in what it lacks.
  mergeFree() {
    const save = this.save; if (save.freeMerged) return;
    const K = save.career.cars || {}, R = save.creative.cars || (save.creative.cars = {}), wasCareer = save.settings.mode !== 'creative';
    const copy = (x) => JSON.parse(JSON.stringify(x || {}));
    for (const [id, k] of Object.entries(K)) {
      const r = R[id], km = (k && k.mods) || {}, has = (x) => x && (Object.keys(x.mods || {}).length || x.paint || Object.keys(x.tune || {}).length);
      if (!has(k)) continue;
      if (!has(r)) { R[id] = { mods: copy(km), parts: {}, paint: k.paint ? copy(k.paint) : null, paints: {}, ...(k.tune ? { tune: copy(k.tune) } : {}) }; continue; }
      const [win, other] = wasCareer ? [copy(k), r] : [r, copy(k)];
      R[id] = { ...other, ...win, mods: { ...(other.mods || {}), ...(win.mods || {}) }, tune: { ...(other.tune || {}), ...(win.tune || {}) }, paint: win.paint || other.paint || null, parts: {}, paints: {} };
    }
    save.freeMerged = 1;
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
  get mode() { return !ECONOMY_ON || this.save.settings.mode === 'creative' ? 'creative' : 'career'; }
  get creative() { return this.mode === 'creative'; }
  get money() { return this.save.career.money; }
  owns(id) { return this.creative || !!this.save.career.owned[id]; }
  ownsCareer(id) { return !!this.save.career.owned[id]; }
  state(id) { const B = this.creative ? this.save.creative.cars : this.save.career.cars; return B[id] || (B[id] = blank()); }
  peek(id) { const B = this.creative ? this.save.creative.cars : this.save.career.cars; return B[id] || null; }
  installed(id) { const s = this.peek(id); return (s && s.mods) || {}; }
  /** [lbcar] any part fitted, or a tuning value changed: the leaderboard says (modded). Paint alone does not count */
  modded(id) { const s = this.peek(id); return !!s && (Object.values(s.mods || {}).some(Boolean) || Object.values(s.tune || {}).some((v) => v != null)); }
  paint(id) { const s = this.peek(id); return (s && s.paint) || null; }
  ownsPart(id, part) { return this.creative || !!(this.save.career.cars[id] && this.save.career.cars[id].parts[part]); }
  ownsPaint(car, hex, finish) { if (this.creative) return true; const f = factoryPaint(car); if (paintKey(hex, finish) === paintKey(f.hex, f.finish)) return true; const s = this.save.career.cars[car.id]; return !!(s && s.paints[paintKey(hex, finish)]); }
  spend(n) { const C = this.save.career; if (this.creative) return true; if (!(n >= 0) || C.money < n) return false; C.money -= n; return true; }
  earn(n) { if (this.creative || !(n > 0)) return 0; const C = this.save.career; C.money += n; C.earned = (C.earned || 0) + n; return n; }
  buyCar(id) { if (this.creative || this.ownsCareer(id)) return true; if (!this.spend(carPrice(id))) return false; this.save.career.owned[id] = 1; return true; }
  buyPart(carId, part) { if (this.ownsPart(carId, part)) return true; const p = PART[part]; if (!p || !this.spend(partPrice(p, carId))) return false; this.state(carId).parts[part] = 1; return true; }
  install(carId, part, I) {
    const p = PART[part]; if (!p || !this.ownsPart(carId, part)) return false;
    const m = this.state(carId).mods; m[p.slot] = part;
    // [career] a swap changes what fits: a turbo kit on a now-turbo engine, a rotary port on a piston engine... come off (still owned)
    if (I) { const J = infoFor(I, m); for (const [slot, id] of Object.entries(m)) if (PART[id] && !PART[id].ok(J)) delete m[slot]; }
    return true;
  }
  tuneOf(carId) { const s = this.peek(carId); return (s && s.tune) || {}; }
  setTune(carId, k, v) { const s = this.state(carId); (s.tune || (s.tune = {}))[k] = v; }
  resetTune(carId) { const s = this.state(carId); s.tune = {}; }
  spentOn(carId) { if (this.creative) return 0; const s = this.save.career.cars[carId]; if (!s) return 0; let n = 0; for (const id of Object.keys(s.parts || {})) if (PART[id]) n += partPrice(PART[id], carId); return n + (s.spentPaint || 0); }
  remove(carId, slot) { const s = this.state(carId); delete s.mods[slot]; }
  buyPaint(car, hex, finish, cost) { if (this.ownsPaint(car, hex, finish)) return true; if (!this.spend(cost)) return false; const st = this.state(car.id); st.paints[paintKey(hex, finish)] = 1; st.spentPaint = (st.spentPaint || 0) + cost; return true; }
  setPaint(carId, hex, finish) { this.state(carId).paint = hex == null ? null : { hex: String(hex).toLowerCase(), finish: finish || null }; }
}
