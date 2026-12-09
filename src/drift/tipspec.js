// [tips] Exhaust outlets per car, from the real car (carmods.js dressTips). The manifest's `exhausts` points are the outlet
// mouths (and the flame / vapor anchors); this table says what is at them:
//   s     outlet shape: 'round' | 'oval' | 'rect' (flat and wide) | 'trap' (trapezoid, wider at the top by taper)
//   w, h  outer width and height of one outlet in meters (h defaults to w); every outlet of a car is the same size
//   keep  the model's own tips are good: none are added, an exhaust part refinishes them (w x h sizes the refinish box)
//   stock the model has no usable tip of its own: plain steel tips of this shape are shown even with no part fitted
//   side  the outlets are in the sills and point out sideways
//   none  no exhaust at all (electric)
// Measured against each model's own tip geometry (dev rig: tips audit and probe, Dec 2026). Cars not listed: keep.
export const TIPS = {
  mx5: { s: 'round', w: 0.06, stock: true },         // NA: one 2.25-inch round tip, right, under the bumper (the model has none)
  ae86: { s: 'round', w: 0.09, keep: true },         // one round tip, left
  s13: { s: 'round', w: 0.09, keep: true },          // one round tip, left (in the model's cut-out)
  e30: { s: 'round', w: 0.08, h: 0.07, keep: true }, // two round tips side by side, left
  fc3s: { s: 'round', w: 0.09, stock: true },        // one round tip, left (the model's was painted body color)
  laurel: { s: 'round', w: 0.1, stock: true },       // one round tip, left (the model's was painted body color)
  altezza: { s: 'round', w: 0.11, keep: true },      // one large round tip, right
  z432: { s: 'round', w: 0.06, keep: true },         // one round tip, left
  brz: { s: 'round', w: 0.093, keep: true },         // two round tips, one each side
  gr86: { s: 'round', w: 0.095, keep: true },        // two round tips, one each side
  s14: { s: 'round', w: 0.07, keep: true },          // a dual round tip, left
  s2000: { s: 'round', w: 0.1, keep: true },         // two round tips, one each side
  missile: { s: 'round', w: 0.075, keep: true },     // two round tips in the middle (the kit's center exit)
  s14rb: { s: 'round', w: 0.07, keep: true },        // a dual round tip, left
  chaser: { s: 'round', w: 0.12, keep: true },       // one large round tip, right
  markii: { s: 'round', w: 0.1, stock: true },       // the build's dump pipe under the car (painted body color in the model)
  z33: { s: 'round', w: 0.097, keep: true },         // two round tips, one each side
  e36: { s: 'round', w: 0.08, keep: true },          // two round tips side by side, left
  spindle: { s: 'round', w: 0.09, keep: true },      // two round tips side by side, right
  z32: { s: 'round', w: 0.1, keep: true },           // two round tips, one each side
  r32: { s: 'round', w: 0.09, keep: true },          // one large round tip, left
  r33: { s: 'round', w: 0.096, keep: true },         // one slash-cut round tip, left
  kaiju: { s: 'round', w: 0.093, keep: true },       // one large round tip, left
  ronin: { s: 'round', w: 0.1, keep: true },         // one large round tip, left
  a90: { s: 'round', w: 0.097, keep: true },         // two large round tips, one each side
  m4: { s: 'round', w: 0.1, keep: true },            // four round tips, two each side
  p930: { s: 'round', w: 0.094, keep: true },        // one round tip, left
  lc500: { s: 'trap', w: 0.095, h: 0.068, taper: 0.18, stock: true },   // four trapezoid outlets, two each side (the model had round tips in them)
  sti: { s: 'oval', w: 0.1, h: 0.085, keep: true },  // two large tips, one each side
  delta: { s: 'round', w: 0.09, keep: true },        // one round tip, left
  rtr: { s: 'oval', w: 0.08, h: 0.085, keep: true }, // one tip each side
  gt500: { s: 'round', w: 0.1, keep: true },         // four round tips, two each side
  c6: { s: 'round', w: 0.095, keep: true },          // four round tips in the middle
  viper: { s: 'oval', w: 0.09, h: 0.08, keep: true, side: true },   // side pipes, out of the sills ahead of the rear wheels
  hoonicorn: { s: 'round', w: 0.1, keep: true },     // stacks up through the hood
  veloce: { s: 'round', w: 0.085, keep: true },      // three round tips in the middle
  r35: { s: 'round', w: 0.08, keep: true },          // four round tips, two each side
  sturm: { s: 'round', w: 0.1, keep: true },         // two round tips in the middle
  tempesta: { s: 'round', w: 0.15, keep: true },     // two hexagonal outlets high in the middle
  skoll: { s: 'round', w: 0.09, keep: true },        // two outlets high in the middle
  zgt4: { s: 'round', w: 0.1, keep: true },          // one round tip, right
  rival: { s: 'rect', w: 0.1, h: 0.06, keep: true }, // two outlets in the bumper's cut-outs, right
  amggt3: { s: 'round', w: 0.06, keep: true, side: true },   // side exits
  m4gt3: { s: 'round', w: 0.09, keep: true, side: true },    // side exits
  lc70: { s: 'round', w: 0.1, keep: true },          // two round pipes over the diffuser
  r18: { s: 'round', w: 0.1, keep: true },           // one central outlet on the engine cover
  f1: { s: 'round', w: 0.05, keep: true },           // two exits low ahead of the rear wheels (the blown diffuser)
};
const NONE = { none: true }, KEEP = { s: 'round', w: 0.09, keep: true };
export function tipSpec(car) {
  const sp = (car && car.spec) || {};
  if (!car || sp.engine === 'electric' || car.class === 'ev' || !(car.exhausts || []).length) return NONE;
  return TIPS[car.id] || KEEP;
}
