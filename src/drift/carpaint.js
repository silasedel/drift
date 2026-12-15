// [carlook] Car paint as data: a color plus a finish name -> the physically based parameters of the clear-coated paint
// material (carmodel.js patchPaint). Pure and side-effect free, so a paint shop, the garage, thumbnails and the game all get
// the same look from the same two inputs.
//
//   import { paintParams, applyPaint, PAINT_FINISHES, finishOf } from './carpaint.js';
//   const p = paintParams('#1d4a3b', 'metallic');      // { color, metalness, roughness, clearcoat, clearcoatRoughness, flake, ... }
//   applyPaint(material, p);                           // onto a paint material made by carmodel.js (any MeshPhysicalMaterial works)
//   model.setPaint('#1d4a3b', 'metallic');             // what a loaded car does with it (carmodel.js)
//   model.setPaint({ color: '#5f6366', finish: 'matte', metal: true, second: '#101010' });   // object form; `second` recolors
//                                                      // the car's paint bands (manifest paintBands: two-tone / stripes)
//   model.paint, model.finish                          // what it wears now (hex, canonical finish name)
// Without a finish, setPaint uses the manifest paintInfo finish of that color, else the finish the car already wears.
//
// Finishes (PAINT_FINISHES; aliases in finishOf):
//   solid     gloss solid color (non-metallic pigment) under a deep, glossy clear coat. Aliases: gloss, glossy, standard, plain
//   metallic  aluminum flake in the base coat: brighter face-on, darker at grazing angles (flop), fine flake grain up close
//   pearl     mica pigment: the color drifts in hue toward grazing angles and the base reads softer and deeper. Aliases: mica, tricoat
//   candy     a tinted clear over a bright metallic base: saturated and deep face-on, darkening steeply toward the edges
//   satin     a semi-gloss clear: blurred reflections, still some depth. Aliases: semigloss, eggshell
//   matte     a matte clear coat over the color: broad dull sheen, no mirror reflection. Aliases: flat, frozen, primer
//   matte-metallic / satin-metallic: a metallic base under that clear (e.g. a "Magno" frozen gray); `{ metal: true }` does the same
//   stainless bare brushed stainless steel, no paint and no clear (the Cybertruck). Aliases: steel, brushed, stainless-steel
//
// The physics behind the numbers: every finish is two layers. The clear coat is a dielectric (F0 0.04, IOR 1.5) whose
// roughness is the finish's gloss (orange peel is a separate normal ripple in the shader); the base coat under it is either a
// diffuse pigment (metalness 0) or a flake layer (metalness ~0.5-0.9 here, standing in for oriented aluminum flakes, its
// roughness the flake orientation spread). A pigment base has no gloss of its own (`specular` 0: pigment in resin under the
// clear reflects nothing at that interface; only the clear coat does), a flake base keeps some. Paint albedo is kept inside what real pigments reach: a gloss black's base is
// about 1-2 % reflective, a white's about 85 % (sRGB #0b0b0c would be 0.3 %, which renders as a hole with a reflection in it).
import * as THREE from 'three';

// flake: normal jitter of the base coat (0 = none) and its cell size (cells per meter); flop: how far the color travels toward
// `flopTo` at grazing angles ('dark' = a darker shade of itself, 'shift' = a hue-shifted, lighter pearl tone)
const FINISH = {
  solid: { specular: 0, metalness: 0.0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.045, peel: 0.012, flake: 0, flakeScale: 2200, flop: 0.1, flopTo: 'dark', flopK: 0.42 },
  metallic: { specular: 0.5, metalness: 0.6, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.05, peel: 0.012, flake: 0.2, flakeScale: 2200, flop: 0.5, flopTo: 'dark', flopK: 0.4 },
  pearl: { specular: 0.25, metalness: 0.32, roughness: 0.33, clearcoat: 1, clearcoatRoughness: 0.045, peel: 0.012, flake: 0.1, flakeScale: 2600, flop: 0.42, flopTo: 'shift', flopK: 0 },
  candy: { specular: 0.5, metalness: 0.85, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.035, peel: 0.01, flake: 0.14, flakeScale: 2600, flop: 0.62, flopTo: 'dark', flopK: 0.3 },
  satin: { specular: 0, metalness: 0.15, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.24, peel: 0.006, flake: 0.06, flakeScale: 2200, flop: 0.2, flopTo: 'dark', flopK: 0.5 },
  matte: { specular: 0, metalness: 0.0, roughness: 0.8, clearcoat: 0.5, clearcoatRoughness: 0.72, peel: 0, flake: 0.04, flakeScale: 2200, flop: 0.1, flopTo: 'dark', flopK: 0.55 },
  // [cyb] bare brushed stainless (the Cybertruck's exoskeleton): no paint, no clear coat. A metal (nearly all of its look is
  // the environment it reflects, tinted by its own F0), roughness ~0.25 (a satin mirror: the sky and the horizon read, blurred),
  // and a fine grain along the car's length (brush: carmodel.js patchPaint streaks the roughness and the normal across it).
  // The albedo is stainless's measured F0, about 0.56-0.6 linear, very slightly cool, whatever swatch color names it.
  // [cyb] brighter and cleaner: pure metal (0.95 left a 5 % flat gray diffuse that dulled every panel), the top of the measured F0
  // range, and env 1.3: brushed stainless smears its reflection along the grain (anisotropic), so a door picks up the bright sky
  // above it as well as the ground below; an isotropic lobe saw mostly the dark ground and read as a dull dark gray
  stainless: { specular: 1, metalness: 1, roughness: 0.26, clearcoat: 0, clearcoatRoughness: 0, peel: 0, flake: 0, flakeScale: 2200, flop: 0, flopTo: 'dark', flopK: 1, brush: 0.8, env: 1.3, f0: [0.61, 0.615, 0.63] },
};
// [cyb] finishes that are bare material, not paint: a car whose factory paints are all bare offers no other color or finish
// (paintLocked: the garage row, the paint shop, and an old save's paint fall back to the factory one)
export const BARE_FINISHES = new Set(['stainless']);
export function paintLocked(car) {
  const pi = car && car.paintInfo;
  return !!(pi && pi.length && pi.every((p) => { const f = finishOf(p && p.finish); return !!(f && BARE_FINISHES.has(f.finish)); }));
}
// a metallic base under a satin / matte clear (frozen / magno grays)
const METAL_BASE = { specular: 0.5, metalness: 0.5, roughness: 0.42, flake: 0.12, flop: 0.4, flopTo: 'dark', flopK: 0.45 };

export const PAINT_FINISHES = Object.keys(FINISH);
const ALIAS = {
  gloss: 'solid', glossy: 'solid', standard: 'solid', plain: 'solid', normal: 'solid', solid: 'solid',
  metal: 'metallic', metalflake: 'metallic', flake: 'metallic',
  mica: 'pearl', pearlescent: 'pearl', tricoat: 'pearl', 'tri-coat': 'pearl', 'multi-coat': 'pearl',
  candyapple: 'candy', kandy: 'candy',
  semigloss: 'satin', 'semi-gloss': 'satin', eggshell: 'satin',
  flat: 'matte', frozen: 'matte', primer: 'matte', mat: 'matte', matt: 'matte',
  'stainless-steel': 'stainless', steel: 'stainless', brushed: 'stainless', 'brushed-stainless': 'stainless',
};
/** A finish name (any case, aliases, "matte metallic") -> { finish: one of PAINT_FINISHES, metal: bool }; unknown -> null */
export function finishOf(name) {
  if (!name) return null;
  const s = String(name).toLowerCase().trim().replace(/[_\s]+/g, '-');
  const whole = FINISH[s] ? s : ALIAS[s] || ALIAS[s.replace(/-/g, '')];
  if (whole) return { finish: whole, metal: false };
  const parts = s.split('-'), isMetal = (p) => p === 'metallic' || p === 'metal';
  const metal = parts.some(isMetal);
  for (const p of parts) {
    if (isMetal(p)) continue;
    const f = FINISH[p] ? p : ALIAS[p];
    if (f) return { finish: f, metal: metal && (f === 'matte' || f === 'satin') };   // "matte metallic", "satin metal"
  }
  return metal ? { finish: 'metallic', metal: false } : null;
}

// [carlook] COAT.gain: how strongly the clear coat shows its environment (the car probe), shared by every paint material.
// The garage keeps 1 (its probe holds bright emitters in a dark room and already reads right). On a map reflect.js sets
// env.coatGain ?? TRACK_COAT_GAIN: a lit sky at 4 % Fresnel under a sunlit diffuse base all but vanished, so the paint
// read as plastic; racing-game lacquer needs the sky, the treeline and the horizon to show on the roof, bonnet and upper
// sides. Gloss finishes take the full gain, matte none (patchPaint fades it out with the clear coat's roughness).
export const TRACK_COAT_GAIN = 3.0;
export const COAT = { gain: { value: 1 } };

// paint albedo bounds (linear): pigments never reach a perfect black or white
const ALB_MIN = 0.012, ALB_MAX = 0.86;
const _hsl = { h: 0, s: 0, l: 0 };

/**
 * Color + finish -> material parameters.
 * @param {THREE.ColorRepresentation} color  the paint's color (sRGB hex like '#c8102e', a number, or a THREE.Color in linear)
 * @param {string} [finish='metallic']       a finish or alias (see the header); unknown names fall back to 'metallic'
 * @param {{ metal?: boolean }} [opts]        metal: a metallic base under a satin or matte clear
 * @returns {{ finish: string, metal: boolean, color: THREE.Color, metalness: number, roughness: number, clearcoat: number,
 *   clearcoatRoughness: number, peel: number, flake: number, flakeScale: number, flop: THREE.Vector4 }}
 *   color is linear (THREE.Color), flop is (rgb of the grazing-angle tone, amount)
 */
export function paintParams(color, finish = 'metallic', opts = {}) {
  const fo = finishOf(finish) || { finish: 'metallic', metal: false };
  const metal = !!(opts.metal || fo.metal) && (fo.finish === 'matte' || fo.finish === 'satin');
  const f = metal ? { ...FINISH[fo.finish], ...METAL_BASE } : FINISH[fo.finish];
  const c = new THREE.Color(color ?? 0x8a9099);
  if (f.f0) c.setRGB(f.f0[0], f.f0[1], f.f0[2]);   // [cyb] a bare metal is its own color
  // keep the albedo physical without changing the hue: scale a too-bright color down, lift a too-dark one evenly
  const mx = Math.max(c.r, c.g, c.b);
  if (mx > ALB_MAX) c.multiplyScalar(ALB_MAX / mx);
  c.r = Math.max(c.r, ALB_MIN); c.g = Math.max(c.g, ALB_MIN); c.b = Math.max(c.b, ALB_MIN);
  const t = c.clone();
  if (f.flopTo === 'shift') { t.getHSL(_hsl); t.setHSL((_hsl.h + 0.07) % 1, Math.min(1, _hsl.s * 1.1), Math.min(0.9, _hsl.l * 1.25 + 0.05)); } else t.multiplyScalar(f.flopK);
  return {
    finish: fo.finish, metal, color: c,
    specular: f.specular, metalness: f.metalness, roughness: f.roughness, clearcoat: f.clearcoat, clearcoatRoughness: f.clearcoatRoughness,
    peel: f.peel, flake: f.flake, flakeScale: f.flakeScale, flop: new THREE.Vector4(t.r, t.g, t.b, f.flop), brush: f.brush || 0, env: f.env || 1,
  };
}

/** Put paintParams() onto a paint material (carmodel.js paint, or any MeshPhysicalMaterial: the shader-only values are skipped there) */
export function applyPaint(mat, p) {
  mat.color.copy(p.color); mat.metalness = p.metalness; mat.roughness = p.roughness;
  mat.clearcoat = p.clearcoat; mat.clearcoatRoughness = p.clearcoatRoughness;
  if (mat.specularIntensity !== undefined) mat.specularIntensity = p.specular;   // the base coat's own gloss (inside the clear: none for a pigment)
  const u = mat.userData;
  if (u.uFlake) u.uFlake.value.set(p.flake, p.flakeScale);
  if (u.uPeel) u.uPeel.value = p.peel;
  if (u.uFlop) u.uFlop.value.copy(p.flop);
  if (u.uBrush) u.uBrush.value = p.brush || 0;   // [cyb] brushed metal grain (carmodel.js patchPaint)
  // [cyb] the finish's environment gain (stainless), on top of the probe gain reflect.js keeps in envMapIntensity / _env0
  const k = p.env || 1, k0 = u._envK || 1;
  if (k !== k0) { mat.envMapIntensity *= k / k0; if (u._env0 !== undefined) u._env0 *= k / k0; u._envK = k; }
  return mat;
}
