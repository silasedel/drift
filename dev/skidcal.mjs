// [grip] Each car's tire grip against its real steady-state skidpad (period road tests; the newer cars from published
// figures, est). The drift builds (angle-kit cars) set the scale (the game's grip base, cars.js gripK): every other car's
// grip is brought to the same multiple of its real figure, so a Nevera on Cup 2 R grips as much more than an AE86 as it
// really does. Prints the GRIP_CAL lines for cars.js (run it twice: load sensitivity makes it slightly non-linear).
//   node dev/skidcal.mjs
const _argv = process.argv; process.argv = [_argv[0], _argv[1], 'none'];
const { R } = await import('./realrig.mjs'); const C = await import('../src/drift/cars.js'); process.argv = _argv;
export const REAL_SKID = { ae86: 0.8, s13: 0.83, laurel: 0.8, e30: 0.86, fc3s: 0.84, altezza: 0.86, gr86: 0.98, brz: 1.0, s14: 0.85, s14rb: 0.88, missile: 0.9,
  s2000: 0.94, z33: 0.9, spindle: 0.9, kaiju: 0.9, r32: 0.88, r33: 0.9, ronin: 0.93, a90: 0.99, brawler: 1.02, rtr: 0.95, rival: 1.25, c6: 1.02, r35: 0.99,
  sturm: 1.15, veloce: 0.96, tempesta: 1.1, skoll: 1.2, tesla: 0.98, mx5: 0.84, z432: 0.75, markii: 0.85, e36: 0.88, p930: 0.85, gt500: 1.0, viper: 1.13,
  ioniq5n: 0.93, taycan: 1.1, nevera: 1.15, lc500: 0.9, delta: 0.85, sti: 0.9,
  m4: 1.0, z32: 0.88, chaser: 0.85 };   // [c3] road tests: M4 Competition 1.0 g on Pilot Sport 4S; period tests of the 300ZX TT and the JZX100
const KIT = ['ae86', 's13', 's14', 's14rb', 'missile', 'spindle', 'fc3s', 'markii', 'laurel', 'gr86'];
const g = (id) => +R.skid(id).match(/[0-9.]+/)[0];
const ratio = Object.fromEntries(Object.keys(REAL_SKID).map((id) => [id, g(id) / REAL_SKID[id]]));
const ref = KIT.reduce((a, id) => a + ratio[id], 0) / KIT.length, cal = {};
for (const id in REAL_SKID) if (!KIT.includes(id)) { const cur = (C.TUNE[id] && C.TUNE[id].gripCal) || C.GRIP_CAL[id] || 1; cal[id] = +Math.min(1.25, Math.max(0.9, cur * ref / ratio[id])).toFixed(3); }
console.log('drift-build scale', ref.toFixed(2)); console.log('GRIP_CAL = ' + JSON.stringify(cal).replace(/"(\w+)":/g, '$1: '));
