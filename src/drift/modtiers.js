// [modshop] The MOD SHOP's structure, as a real tuning shop sells it: a few systems per car, each in a handful of clear
// steps (stock, then street, sport, race; the pro stage for engine swaps and the biggest power adders), and the looks as
// whole visual choices. A step is a BUNDLE of career.js PARTS (the physics, sound and looks pipeline stays as it was): fitting
// a step replaces whatever that row's slots held. Only steps that make sense on this car are offered (career.js ok(I),
// one power adder: an NA car is offered a turbo OR a supercharger, a turbo car a bigger turbo, a swap only from the car's
// own family, deduplicated when two steps end up the same).
//
// Saves keep their parts exactly as fitted: a row whose parts match no step shows them as YOUR BUILD (nothing is rewritten),
// the closest step is highlighted.
import { PART, SWAP, infoFor } from './career.js';

// tier: 0 stock, 1 street, 2 sport, 3 race, 4 pro (what REP level unlocks it; see career.js PROGRESSION_ON)
export const TIER_NAMES = ['STOCK', 'STREET', 'SPORT', 'RACE', 'PRO'];

const pick = (J, ids) => ids.filter((p) => PART[p] && PART[p].ok(J));
// engine swaps that belong to the car's make (the scene's classic swaps), the universal LS for the rest
const FAMILY = [[/nissan|infiniti|datsun/i, ['sr20', 'rb26']], [/toyota|lexus|subaru/i, ['1jz', '2jz']], [/mazda/i, ['13b', '20b']], [/honda|acura/i, ['k24']]];
function swapsFor(car, J) {
  const nm = String(car.name || ''), fam = (FAMILY.find(([re]) => re.test(nm)) || [null, ['ls3', '2jz']])[1];
  return fam.filter((w) => SWAP[w] && w !== J.orig).slice(0, 3);
}

// row: id, name, icon, slots (career.js slots it owns), cam (where the garage camera looks), opts(J, car) -> [{ id, name, sub, icon, tier, parts }]
export const ROWS = {
  swap: { name: 'ENGINE SWAP', icon: 'swap', slots: ['swap'], cam: 'front',
    opts: (J, car, I) => swapsFor(car, I).filter((w) => PART['sw_' + w] && PART['sw_' + w].ok(I)).map((w) => ({ id: 'sw_' + w, name: SWAP[w].name, sub: SWAP[w].full, icon: 'swap', tier: 4, parts: ['sw_' + w] })) },
  engine: { name: 'ENGINE', icon: 'engine', slots: ['intake', 'exhaust', 'ecu', 'cams', 'build'], cam: 'front', sound: true,
    opts: (J) => J.ev ? [{ id: 'e1', name: 'PERFORMANCE SOFTWARE', sub: 'More current to the motors', icon: 'chip', tier: 1, parts: pick(J, ['evsoft']) }] : [
      { id: 'e1', name: 'STAGE 1', sub: 'Intake, cat-back exhaust, ECU tune', icon: 'engine', pips: 1, tier: 1, parts: pick(J, ['intake', 'catback', 'ecu']) },
      { id: 'e2', name: 'STAGE 2', sub: 'Plus cams and forged internals', icon: 'engine', pips: 2, tier: 2, parts: pick(J, ['intake', 'catback', 'ecu', J.rotary ? 'port' : 'cams', 'build1']) },
      { id: 'e3', name: 'STAGE 3', sub: 'Stroker build, straight pipe', icon: 'engine', pips: 3, tier: 3, parts: pick(J, ['intake', 'straight', 'ecu', J.rotary ? 'port' : 'cams', J.rotary ? 'build1' : 'build2']) }] },
  power: { name: 'POWER ADDER', icon: 'turbo2', slots: ['fi', 'fmic'], cam: 'front', sound: true,
    opts: (J) => J.turbo ? [
      { id: 'p1', name: 'HYBRID TURBO', sub: 'Bigger compressor, front-mount intercooler', icon: 'turbo2', tier: 2, parts: pick(J, ['hybrid', 'fmic']) },
      { id: 'p2', name: 'BIG SINGLE', sub: 'Lag, then a lot of boost', icon: 'turbo3', tier: 4, parts: pick(J, ['bigturbo', 'fmic']) }]
      : J.sc ? [{ id: 'p1', name: 'PULLEY & TUNE', sub: 'The blower spun faster', icon: 'blower', tier: 2, parts: pick(J, ['pulley']) }]
      : [
      { id: 'p1', name: 'SMALL TURBO', sub: 'Quick spool, +40%', icon: 'turbo1', tier: 2, parts: pick(J, ['turboS']) },
      { id: 'p2', name: 'SUPERCHARGER', sub: 'Instant boost, a rising whine', icon: 'blower', tier: 3, parts: pick(J, ['super']) },
      { id: 'p3', name: 'BIG TURBO', sub: 'Lag, then +75% at once', icon: 'turbo3', tier: 4, parts: pick(J, ['turboL']) }] },
  drive: { name: 'DRIVETRAIN', icon: 'diff', slots: ['lsd', 'clutch', 'shifter', 'final'], cam: 'side',
    opts: (J) => [
      { id: 'd1', name: 'STREET', sub: '1.5-way LSD, sport clutch', icon: 'diff', pips: 1, tier: 1, parts: pick(J, ['lsd15', 'clutch1']) },
      { id: 'd2', name: 'SPORT', sub: '2-way LSD, short shifter', icon: 'diff', pips: 2, tier: 2, parts: pick(J, ['lsd2', 'clutch1', 'shifter']) },
      { id: 'd3', name: 'RACE', sub: 'Twin-plate clutch, short final drive', icon: 'diff', pips: 3, tier: 3, parts: pick(J, ['lsd2', 'clutch2', 'shifter', 'final']) }] },
  susp: { name: 'SUSPENSION', icon: 'spring', slots: ['susp', 'angle'], cam: 'wheel',
    opts: (J) => [
      { id: 's1', name: 'STREET', sub: 'Coilovers, 30 mm lower', icon: 'spring', pips: 1, tier: 1, parts: pick(J, ['coilS']) },
      { id: 's2', name: 'SPORT', sub: 'Coilovers and an angle kit', icon: 'spring', pips: 2, tier: 2, parts: pick(J, ['coilS', 'angle1']) },
      { id: 's3', name: 'RACE', sub: 'Track coilovers, pro angle kit', icon: 'spring', pips: 3, tier: 3, parts: pick(J, ['coilT', 'angle2']) }] },
  brakes: { name: 'BRAKES', icon: 'brake', slots: ['brakes'], cam: 'wheel',
    opts: (J) => [
      { id: 'b1', name: 'SPORT', sub: 'Four-piston calipers, bigger rotors', icon: 'brake', pips: 2, tier: 2, parts: pick(J, ['brk1']) },
      { id: 'b2', name: 'RACE', sub: 'Six-piston calipers, race pads', icon: 'brake', pips: 3, tier: 3, parts: pick(J, ['brk2']) }] },
  tires: { name: 'TIRES', icon: 'tire', slots: ['tires'], cam: 'wheel',
    opts: (J) => [
      { id: 't1', name: 'SPORT', sub: 'More grip, a sharper limit', icon: 'tire', pips: 1, tier: 1, parts: pick(J, ['tSport']) },
      { id: 't2', name: 'DRIFT', sub: 'Keeps its bite deep into a slide', icon: 'tireDrift', pips: 2, tier: 2, parts: pick(J, ['tDrift']) },
      { id: 't3', name: 'SEMI-SLICK', sub: 'The most grip, hard to slide', icon: 'tireSlick', pips: 3, tier: 3, parts: pick(J, ['tSemi']) }] },
  weight: { name: 'WEIGHT', icon: 'weight', slots: ['weight'], cam: 'side',
    opts: (J) => [
      { id: 'w1', name: '-4%', sub: 'Interior stripped', icon: 'weight', pips: 1, tier: 1, parts: pick(J, ['w1']) },
      { id: 'w2', name: '-8%', sub: 'Carbon hood and trunk', icon: 'weight', pips: 2, tier: 2, parts: pick(J, ['w2']) },
      { id: 'w3', name: '-12%', sub: 'Full race diet', icon: 'weight', pips: 3, tier: 3, parts: pick(J, ['w3']) }] },
  // ---- looks
  wing: { name: 'REAR WING', icon: 'wingGT', slots: ['wing', 'roof'], cam: 'rear', look: true,
    opts: (J) => [
      { id: 'roof', name: 'ROOF SPOILER', sub: 'A blade over the rear window', icon: 'wingRoof', tier: 1, parts: pick(J, ['roofwing']) },
      { id: 'street', name: 'DUCKBILL', sub: 'A low wing on short stands', icon: 'wingStreet', tier: 1, parts: pick(J, ['streetwing']) },
      { id: 'gt', name: 'GT WING', sub: 'Carbon blade on uprights', icon: 'wingGT', tier: 2, parts: pick(J, ['gtwing']) },
      { id: 'swan', name: 'SWAN NECK', sub: 'Hung from the top', icon: 'wingSwan', tier: 3, parts: pick(J, ['swan']) }] },
  kit: { name: 'BODY KIT', icon: 'lip', slots: ['lip', 'skirts', 'diffuser'], cam: 'front', look: true,
    opts: (J) => [
      { id: 'k1', name: 'FRONT LIP', sub: 'A splitter under the bumper', icon: 'lip', tier: 1, parts: pick(J, ['lip']) },
      { id: 'k2', name: 'LIP & SKIRTS', sub: 'Plus side skirts', icon: 'skirts', tier: 1, parts: pick(J, ['lip', 'skirts']) },
      { id: 'k3', name: 'FULL KIT', sub: 'Plus a rear diffuser', icon: 'diffuser', tier: 2, parts: pick(J, ['lip', 'skirts', 'diff']) }] },
  hood: { name: 'HOOD', icon: 'hood', slots: ['hood'], cam: 'top', look: true,
    opts: (J) => [{ id: 'h1', name: 'VENTED', sub: 'A carbon louver panel', icon: 'hood', tier: 1, parts: pick(J, ['vent']) }] },
  wheels: { name: 'WHEELS', icon: 'wheel', slots: ['rims'], cam: 'wheel', look: true,
    opts: (J) => [['r5Chrome', '5-SPOKE CHROME', 1], ['r5Black', '5-SPOKE BLACK', 1], ['r5Bronze', '5-SPOKE BRONZE', 1],
      ['rBlack', 'GLOSS BLACK', 1], ['rBronze', 'BRONZE', 1], ['rGun', 'GUNMETAL', 1], ['rWhite', 'WHITE', 1], ['rGold', 'GOLD', 1], ['rChrome', 'CHROME', 1]]
      .map(([p, n, t]) => ({ id: p, name: n, sub: PART[p] && PART[p].fx.rimModel ? 'New wheels' : 'Your wheels, refinished', icon: PART[p] && PART[p].fx.rimModel ? 'wheel5' : 'wheel', color: PART[p] && PART[p].fx.rim[0], tier: t, parts: pick(J, [p]) })) },
  tips: { name: 'EXHAUST TIPS', icon: 'tips', slots: ['tip'], cam: 'rear', look: true,
    opts: (J) => [['tipTi', 'BURNT TITANIUM', '#6a5fd0'], ['tipBlack', 'BLACK CERAMIC', '#222'], ['tipBig', 'POLISHED', '#d8dadd']].map(([p, n, c]) => ({ id: p, name: n, sub: '', icon: 'tips', color: c, tier: 1, parts: pick(J, [p]) })) },
  extras: { name: 'EXTRAS', icon: 'hooks', slots: ['hooks', 'flaps'], cam: 'side', look: true,
    opts: (J) => [
      { id: 'x1', name: 'TOW HOOKS', sub: 'Red straps front and rear', icon: 'hooks', tier: 1, parts: pick(J, ['hooks']) },
      { id: 'x2', name: 'MUD FLAPS', sub: 'Rally-style flaps', icon: 'flaps', tier: 1, parts: pick(J, ['flaps']) },
      { id: 'x3', name: 'BOTH', sub: 'Hooks and flaps', icon: 'flaps', tier: 1, parts: pick(J, ['hooks', 'flaps']) }] },
  tails: { name: 'TAIL LIGHTS', icon: 'tails', slots: ['tails'], cam: 'rear', look: true,
    opts: (J) => [{ id: 'smoked', name: 'SMOKED', sub: 'Dark tinted lenses', icon: 'tails', tier: 1, parts: pick(J, ['smoked']) }] },
  tint: { name: 'WINDOW TINT', icon: 'tint', slots: ['tint'], cam: 'side', look: true,
    opts: (J) => [
      { id: 'tint20', name: 'LIGHT 20%', sub: 'Smoke on the side and rear glass', icon: 'tint', tier: 1, parts: pick(J, ['tint20']) },
      { id: 'tint5', name: 'LIMO 5%', sub: 'Near-black glass', icon: 'tint', tier: 1, parts: pick(J, ['tint5']) }] },
  glow: { name: 'UNDERGLOW', icon: 'glow', slots: ['glow'], cam: 'side', look: true,
    opts: (J) => [['glowBlue', 'ICE BLUE', '#3fa8ff'], ['glowPink', 'HOT PINK', '#ff2f8e'], ['glowGreen', 'TOXIC GREEN', '#5cff6e']].map(([p, n, c]) => ({ id: p, name: n, sub: '', icon: 'glow', color: c, tier: 1, parts: pick(J, [p]) })) },
};
export const GROUPS = [
  { id: 'perf', name: 'PERFORMANCE', sections: [['ENGINE', ['engine', 'power', 'swap']], ['CHASSIS', ['drive', 'susp', 'brakes', 'tires', 'weight']]] },
  { id: 'looks', name: 'LOOKS', sections: [['AERO', ['wing', 'kit', 'hood']], ['WHEELS', ['wheels', 'tips']], ['DETAILS', ['extras', 'tails', 'tint', 'glow']]] },
];

const key = (ids) => [...ids].sort().join('+');
/** the steps of a row on this car (stock first), given the installed parts; [] = the row is not offered */
export function rowOptions(rowId, car, I, inst) {
  const R = ROWS[rowId], J = infoFor(I, inst);
  if (rowId === 'power' && (J.ev || J.race || J.diesel)) return [];
  const seen = new Set(), out = [];
  for (const o of R.opts(J, car, I)) {
    if (!o.parts.length) continue;
    const k = key(o.parts); if (seen.has(k)) continue; seen.add(k); out.push(o);
  }
  if (!out.length) return [];
  return [{ id: 'stock', name: rowId === 'wing' || rowId === 'kit' || rowId === 'hood' ? 'STOCK' : rowId === 'swap' ? 'ORIGINAL' : 'STOCK', sub: rowId === 'swap' ? 'The engine it left the factory with' : 'As the car left the factory', icon: R.icon, stock: true, tier: 0, parts: [] }, ...out];
}
/** which step is fitted: { opt, exact, mine } (mine = the fitted part ids of this row when they match no step) */
export function rowCurrent(rowId, opts, inst) {
  const R = ROWS[rowId], mine = R.slots.map((s) => inst[s]).filter(Boolean), k = key(mine);
  const ex = opts.find((o) => key(o.parts) === k); if (ex) return { opt: ex, exact: true, mine: [] };
  let best = opts[0], bs = -1;
  for (const o of opts) { const s = o.parts.filter((p) => mine.includes(p)).length - 0.01 * o.parts.length; if (s > bs) { bs = s; best = o; } }
  return { opt: best, exact: false, mine };
}
/** the installed set with this step fitted in the row (its slots cleared first) */
export function withOption(rowId, inst, opt) {
  const out = { ...inst }; for (const s of ROWS[rowId].slots) delete out[s];
  for (const p of opt.parts) out[PART[p].slot] = p;
  return out;
}

// ---------------------------------------------------------------------------------------------------- performance class
// [modshop] one number per build from the five garage bars (accel and speed weigh most), and its class letter
export function perfIndex(stats) {
  const s = stats || {}, v = (k) => +s[k] || 0;
  return Math.round(100 + 90 * (v('accel') * 0.3 + v('speed') * 0.25 + v('control') * 0.15 + v('braking') * 0.15 + v('drift') * 0.15));
}
export const CLASSES = [['D', 0, '#8fa3b8'], ['C', 420, '#4fc3a1'], ['B', 500, '#4f9cff'], ['A', 580, '#b06cff'], ['S', 660, '#ff9f2e'], ['X', 760, '#ff2d55']];
export function perfClass(pi) { let c = CLASSES[0]; for (const k of CLASSES) if (pi >= k[1]) c = k; return { letter: c[0], color: c[2] }; }
