// [vine2] Vineyard Hills masonry: the PONTE VECCHIO modelled as a real Tuscan stone bridge, the arch kit the aqueduct shares,
// and a weathered-stone material.
// The user, of the old bridge: "a very generic shape ... the repetitive texture on a generic curved shape". Now: rubble
// masonry spandrels and piers (Poly Haven old_stone_wall, 2K) with mortar joints, semicircular arches of individually
// dressed voussoirs (long and short, a proud keystone) on both faces, an ashlar barrel vault under every arch, pointed
// cutwaters with sloped caps on the river piers, pilasters on the bank piers, a string course along both faces, rubble
// parapets (the road's barrier walls, drawn by dress_vine.js on the collision line) with dressed coping stones, ivy hanging
// from the string course, and weathering in the shader: large-scale colour drift so the texture never reads as a tile,
// rain streaks under every ledge, a dark damp band with algae above the water line, moss on what faces up.
// Everything the car can reach is the parapet, which is the barrier wall: the bridge collides exactly where it is drawn.
import * as THREE from 'three';
import { Mesher } from './vine_geo.js';
import { atmosInject } from '../run/atmos.js';
import { hash } from './dress_kit.js';

const NOISE = /* glsl */`
  float vbH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vbN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(vbH(i), vbH(i + vec3(1, 0, 0)), f.x), mix(vbH(i + vec3(0, 1, 0)), vbH(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(vbH(i + vec3(0, 0, 1)), vbH(i + vec3(1, 0, 1)), f.x), mix(vbH(i + vec3(0, 1, 1)), vbH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float vbF(vec3 p){ return vbN(p) * 0.5 + vbN(p * 2.03 + 7.1) * 0.3 + vbN(p * 4.1 + 3.3) * 0.2; }`;

/** weathered stone: macro colour drift, rain streaks below `top`, a damp algae band above `waterY`, moss on upward faces.
 *  Keeps the global atmosphere (atmosInject). Works on any MeshStandardMaterial (pbr() in dress_vine.js). */
export function weatheredStone(m, { waterY = -1e4, top = 1e4, moss = 1, streak = 1, macro = 1 } = {}) {
  const U = { uWx: { value: new THREE.Vector4(waterY, top, moss, streak) }, uWm: { value: macro } };
  m.onBeforeCompile = (sh) => {
    atmosInject(sh); Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uWx; uniform float uWm;' + NOISE)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
      { vec3 wp = vAtW; vec3 wn = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
        float mac = vbF(wp * 0.06 + 3.0);                                            // big soft patches: warmer and paler, greyer and darker
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.8, 0.79, 0.77), vec3(1.12, 1.05, 0.94), mac), uWm);
        float hv = 1.0 - abs(wn.y);
        float st = smoothstep(0.5, 0.9, vbN(vec3((wp.x + wp.z) * 1.9, wp.y * 0.07, 1.7))) * hv * smoothstep(0.0, 2.5, uWx.y - wp.y);
        diffuseColor.rgb *= 1.0 - 0.34 * st * uWx.w;                                // rain streaks under the ledges
        float damp = 1.0 - smoothstep(uWx.x + 0.1, uWx.x + 2.2 + 1.4 * vbN(wp * 0.35), wp.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.52, 0.38), damp * 0.85);   // the damp algae band
        float mo = smoothstep(0.42, 0.78, vbF(wp * 0.8)) * (smoothstep(0.35, 0.85, wn.y) * 0.95 + damp * 0.55 + hv * 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.19, 0.075), clamp(mo * uWx.z, 0.0, 0.8));    // moss
      }`);
  };
  m.customProgramCacheKey = () => 'vinestone2';
  return m;
}

// ---------------------------------------------------------------- geometry helpers (local frame: x along, y up, z across)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** a quad wound and lit to face away from `ref` (a point inside the solid) */
function qOut(M, a, b, c, d, uv, col, ref) {
  let n = norm(cross(sub(b, a), sub(c, a))); const ctr = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
  if (dot(n, sub(ctr, ref)) < 0) { M.quad(a, d, c, b, [uv[0], uv[3], uv[2], uv[1]], col, [-n[0], -n[1], -n[2]]); return; }
  M.quad(a, b, c, d, uv, col, n);
}
/** a six-sided block from 8 corners: bottom face a0..a3, top face b0..b3 (same order); UVs in metres / tile from a random offset */
export function block(M, A, Bv, tile, col, seed) {
  const ref = [0, 0, 0]; for (const p of [...A, ...Bv]) { ref[0] += p[0] / 8; ref[1] += p[1] / 8; ref[2] += p[2] / 8; }
  const o = [hash(seed * 3.1) * 7, hash(seed * 5.7) * 7], L = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / tile;
  const face = (p0, p1, p2, p3) => { const w = L(p0, p1), h = L(p0, p3); qOut(M, p0, p1, p2, p3, [[o[0], o[1]], [o[0] + w, o[1]], [o[0] + w, o[1] + h], [o[0], o[1] + h]], col, ref); };
  face(A[0], A[1], A[2], A[3]); face(Bv[0], Bv[1], Bv[2], Bv[3]);
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; face(A[k], A[j], Bv[j], Bv[k]); }
}
export const tone = (seed, base = [1, 1, 1], spread = 0.16) => { const f = 1 - spread / 2 + spread * hash(seed), w = (hash(seed * 7.3) - 0.5) * 0.06; return [base[0] * f * (1 + w), base[1] * f, base[2] * f * (1 - w)]; };

/** dressed voussoirs round one face of a semicircular arch: centre (cx, cy), intrados radius r, ring depth t, face plane z = zf,
 *  the solid on the side -side (side = +1: the face looks toward +z). Long and short stones alternate; a proud keystone. */
export function archRing(M, cx, cy, r, t, zf, side, tile, seed) {
  const n = Math.max(9, Math.round(Math.PI * r / 0.58) | 1), gap = 0.012 / r, back = 0.32, proud = 0.05;
  for (let k = 0; k < n; k++) {
    const a0 = Math.PI - k * Math.PI / n - (k ? gap : 0), a1 = Math.PI - (k + 1) * Math.PI / n + (k < n - 1 ? gap : 0), key = k === (n - 1) / 2;
    const T = t * (key ? 1.22 : k % 2 ? 0.86 : 1.06), ri = r - 0.03, ro = r + T, pz = key ? proud + 0.06 : proud;
    const P = (rr, a, z) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z];
    const zi = zf - side * back, zo = zf + side * pz;
    block(M, [P(ri, a0, zi), P(ri, a1, zi), P(ro, a1, zi), P(ro, a0, zi)], [P(ri, a0, zo), P(ri, a1, zo), P(ro, a1, zo), P(ro, a0, zo)], tile, tone(seed + k * 1.7, [1.02, 0.98, 0.9]), seed + k);
  }
}
/** the barrel vault under an arch: ashlar courses at radius r from z0 to z1, facing the arch's centre */
export function archSoffit(M, cx, cy, r, z0, z1, tile, seed, springLow = 0) {
  const n = Math.max(10, Math.round(Math.PI * r / 0.45)), rr = r - 0.015, courses = Math.max(1, Math.round((z1 - z0) / 0.9));
  for (let k = 0; k < n; k++) for (let j = 0; j < courses; j++) {
    const a0 = Math.PI - k * Math.PI / n, a1 = Math.PI - (k + 1) * Math.PI / n, za = z0 + (z1 - z0) * j / courses, zb = z0 + (z1 - z0) * (j + 1) / courses;
    const p = (a, z) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z], o = hash(seed + k * 3.3 + j * 7.1) * 5, w = (a1 - a0) * rr / tile;
    qOut(M, p(a0, za), p(a1, za), p(a1, zb), p(a0, zb), [[o, za / tile], [o + Math.abs(w), za / tile], [o + Math.abs(w), zb / tile], [o, zb / tile]], tone(seed + k * 0.37 + j * 1.9, [0.94, 0.9, 0.84], 0.2), [cx, cy, (za + zb) / 2]);
  }
  // the jambs below the springing (the pier faces inside the arch)
  if (springLow < cy) for (const e of [-1, 1]) { const x = cx + e * rr; qOut(M, [x, springLow, z0], [x, cy, z0], [x, cy, z1], [x, springLow, z1], [[0, springLow / tile], [0, cy / tile], [(z1 - z0) / tile, cy / tile], [(z1 - z0) / tile, springLow / tile]], tone(seed + e, [0.92, 0.88, 0.82]), [cx, cy, (z0 + z1) / 2]); }
}
/** a straight ashlar band (string course / coping) from x0 to x1, y0..y1, z0..z1, cut into stones ~len long */
export function band(M, x0, x1, y0, y1, z0, z1, len, tile, seed, base = [0.98, 0.94, 0.86]) {
  const n = Math.max(1, Math.round((x1 - x0) / len)), g = 0.012;
  for (let k = 0; k < n; k++) {
    const a = x0 + (x1 - x0) * k / n + (k ? g : 0), b = x0 + (x1 - x0) * (k + 1) / n - (k < n - 1 ? g : 0);
    block(M, [[a, y0, z0], [b, y0, z0], [b, y0, z1], [a, y0, z1]], [[a, y1, z0], [b, y1, z0], [b, y1, z1], [a, y1, z1]], tile, tone(seed + k * 2.9, base), seed + k);
  }
}
/** rubble mass: a rectangle (x0..x1, y0..y1) minus semicircular arch openings, extruded z0..z1, UVs in metres / tile */
export function archedMass(x0, x1, y0, y1, z0, z1, arches, tile) {
  const sh = new THREE.Shape(); sh.moveTo(x0, y0); sh.lineTo(x1, y0); sh.lineTo(x1, y1); sh.lineTo(x0, y1); sh.lineTo(x0, y0);
  for (const a of arches) { const h = new THREE.Path(), yb = a.floor ?? y0 + 0.5; h.moveTo(a.x - a.r, yb); h.lineTo(a.x + a.r, yb); h.lineTo(a.x + a.r, a.spring); h.absarc(a.x, a.spring, a.r, 0, Math.PI, false); h.lineTo(a.x - a.r, yb); sh.holes.push(h); }
  const bv = 0.12, g = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0 - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: 28 }); g.translate(0, 0, z0 + bv); g.computeVertexNormals();   // [vine3] worn, rounded arrises
  const uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { const nz = Math.abs(N.getZ(i)), ny = Math.abs(N.getY(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i); uv.setXY(i, (nz > 0.5 ? x : ny > 0.5 ? x : z + x * 0.37) / tile, (ny > 0.5 ? z : y) / tile); }
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).fill(1), 3));
  return g;
}

/** PONTE VECCHIO. c: the road pose at the bridge's middle (deck top = c.y), half: half length of the masonry, wd: width face
 *  to face (the outer faces of the parapet walls), drop: the river's depth under the deck, waterY: the water surface (world y).
 *  Returns a Group in the bridge's local frame (x along the road, z across), placed and turned onto the road. */
export function buildBridge({ c, half, wd, drop, waterY, deckLen, rubbleM, ashlarM, leafM }) {
  const G = new THREE.Group(); G.name = 'vine:bridge'; G.position.set(c.x, c.y, c.z); G.rotation.y = c.h - Math.PI / 2;
  const zf = wd / 2, yTop = -0.9, yBed = -drop - 9, sp = -drop + 1.2, wl = waterY - c.y;
  // the river arches (one 16 m span and two 10.5 m), then a land arch over each bank step; piers between
  const arches = [{ x: 0, r: 8, spring: sp }, { x: -16.75, r: 5.25, spring: sp }, { x: 16.75, r: 5.25, spring: sp },
    { x: -29, r: 4, spring: -drop + 5.4, floor: -drop + 2 }, { x: 29, r: 4, spring: -drop + 5.4, floor: -drop + 2 }];
  const mass = new THREE.Mesh(archedMass(-half, half, yBed, yTop, -zf, zf, arches, 3.0), rubbleM); mass.castShadow = true; mass.receiveShadow = true; mass.name = 'vine:bridge'; G.add(mass);
  const D = new Mesher(), T = 2.6;
  arches.forEach((a, k) => {
    const t = 0.5 + 0.045 * a.r;
    for (const e of [-1, 1]) archRing(D, a.x, a.spring, a.r, t, e * zf, e, T, 11 + k * 31 + e * 5);
    archSoffit(D, a.x, a.spring, a.r, -zf + 0.02, zf - 0.02, T, 7 + k * 13, Math.max(a.floor ?? yBed, wl - 0.5));
    // impost: a projecting moulded stone at each springing, on both faces
    for (const e of [-1, 1]) for (const sx of [-1, 1]) { const x = a.x + sx * (a.r + t * 0.5); band(D, x - t * 0.62, x + t * 0.62, a.spring - 0.32, a.spring, e * zf - e * 0.2, e * zf + e * 0.14, 2, T, k * 9 + sx + e * 3, [0.95, 0.92, 0.85]); }
  });
  // cutwaters on the river piers (both faces: pointed upstream and down), a sloped stone cap; pilasters on the bank piers
  for (const [x0, x1] of [[-11.5, -8], [8, 11.5]]) for (const e of [-1, 1]) {
    const xc = (x0 + x1) / 2, w = (x1 - x0) / 2, out = w * 1.5, yc = sp + 1.0, z0 = e * zf, za = e * (zf + out);
    const nC = 8;   // courses
    for (let j = 0; j < nC; j++) {
      const ya = yBed + (yc - yBed) * (j / nC) ** 0.35, yb = yBed + (yc - yBed) * ((j + 1) / nC) ** 0.35, col = tone(x0 * 3 + j * 1.3 + e, [0.98, 0.94, 0.88]);
      const ref = [xc, (ya + yb) / 2, e * (zf + out * 0.3)];
      qOut(D, [x0, ya, z0], [xc, ya, za], [xc, yb, za], [x0, yb, z0], [[0, ya / T], [w * 1.8 / T, ya / T], [w * 1.8 / T, yb / T], [0, yb / T]], col, ref);
      qOut(D, [xc, ya, za], [x1, ya, z0], [x1, yb, z0], [xc, yb, za], [[0, ya / T], [w * 1.8 / T, ya / T], [w * 1.8 / T, yb / T], [0, yb / T]], col, ref);
    }
    // the cap: two sloped faces from the cutwater's top up to the face of the spandrel
    const cap = [xc, yc + out * 0.9, z0], cc = tone(x0 + e * 2, [0.92, 0.9, 0.84]);
    D.tri([x0, yc, z0], [xc, yc, za], cap, [[0, 0], [1.2, 0], [0.6, 1]], cc); D.tri([xc, yc, za], [x1, yc, z0], cap, [[0, 0], [1.2, 0], [0.6, 1]], cc);
    D.tri(cap, [xc, yc, za], [x0, yc, z0], [[0.6, 1], [1.2, 0], [0, 0]], cc); D.tri(cap, [x1, yc, z0], [xc, yc, za], [[0.6, 1], [1.2, 0], [0, 0]], cc);   // both windings: seen from any side
  }
  for (const xc of [-23.5, 23.5]) for (const e of [-1, 1]) band(D, xc - 1.2, xc + 1.2, -drop + 3, yTop - 0.3, e * zf - e * 0.05, e * zf + e * 0.42, 9, T, xc + e, [0.96, 0.92, 0.86]);
  // the string course along both faces, and the coping stones on the parapets (the barrier walls) the length of the deck
  for (const e of [-1, 1]) band(D, -half, half, yTop - 0.42, yTop - 0.06, e * zf - e * 0.08, e * zf + e * 0.24, 1.35, T, 400 + e * 50, [1.0, 0.96, 0.88]);
  if (deckLen > 0) for (const e of [-1, 1]) band(D, -deckLen / 2, deckLen / 2, 0.97, 1.16, e * (zf - 0.55), e * (zf + 0.07), 1.05, T, 600 + e * 70, [1.02, 0.98, 0.9]);   // (dress_vine lays the coping on the barrier line itself: deckLen 0)
  const det = new THREE.Mesh(D.geometry(), ashlarM); det.castShadow = true; det.receiveShadow = true; det.name = 'vine:bridge-stone'; G.add(det);
  // ivy: curtains of small leaf cards hanging from the string course over the spandrels and down the piers
  if (leafM) {
    const I = new Mesher(), V0 = 0.46, V1 = 0.99;
    // each patch: a few stems wandering down from the string course (random walks), leaves bunched along them, thinning
    // toward the tips; some climb from the river bank up a pier instead
    for (let k = 0; k < 12; k++) {
      const e = hash(k * 3.7) < 0.5 ? -1 : 1, up = k % 4 === 3, x0 = (hash(k * 1.3) - 0.5) * 2 * (half - 8), stems = 2 + Math.floor(hash(k * 2.1) * 4), len = 2.5 + hash(k * 2.9) * (up ? 5 : 7);
      for (let st = 0; st < stems; st++) {
        let x = x0 + (hash(k * 5 + st) - 0.5) * 2.2, y = up ? wl + 0.6 : yTop - 0.35, dx = (hash(k * 9 + st) - 0.5) * 0.5; const L = len * (0.5 + 0.6 * hash(k * 7 + st * 3)), n = Math.floor(L / 0.12);
        for (let j = 0; j < n; j++) {
          dx += (hash(k * 31 + st * 17 + j * 1.7) - 0.5) * 0.25; dx *= 0.9; x += dx * 0.12; y += (up ? 1 : -1) * 0.12;
          const tip = j / n, cnt = tip > 0.85 ? 1 : 2 + (hash(j * 3.1 + k) < 0.5 ? 1 : 0);
          for (let c = 0; c < cnt; c++) {
            const s0 = (0.22 + 0.22 * hash(j * 5.1 + k + c)) * (1 - 0.5 * tip), xx = x + (hash(j * 7.7 + c + st) - 0.5) * 0.5 * (1 - 0.5 * tip), yy = y + (hash(j * 8.3 + c) - 0.5) * 0.3;
            const z = e * (zf + 0.04 + 0.14 * hash(j * 1.1 + k * 9 + c)), u0 = hash(j * 2.2 + k + c) * 0.8, v0 = V0 + hash(j * 3.3 + k + c * 2) * (V1 - V0 - 0.16);
            const tilt = (hash(j * 4.4 + c) - 0.5) * 1.6, cx = Math.cos(tilt) * s0 / 2, cy = Math.sin(tilt) * s0 / 2, sh = 0.6 + 0.4 * hash(j * 6.6 + k + c), gr = 0.62 + 0.25 * hash(k * 1.9);
            I.quad([xx - cx, yy - cy - s0 * 0.45, z], [xx + cx, yy + cy - s0 * 0.45, z], [xx + cx, yy + cy + s0 * 0.45, z + e * 0.05], [xx - cx, yy - cy + s0 * 0.45, z + e * 0.05], [[u0, v0], [u0 + 0.2, v0], [u0 + 0.2, v0 + 0.16], [u0, v0 + 0.16]], [sh * 0.5, sh * gr + 0.05, sh * 0.36], [0, 0.25, e]);
          }
        }
      }
    }
    const ivy = new THREE.Mesh(I.geometry(), leafM); ivy.castShadow = true; ivy.receiveShadow = true; ivy.name = 'vine:bridge-ivy'; G.add(ivy);
  }
  return G;
}

/** [vine2] the river under the bridge: was a flat glossy plane that mirrored the pale sky (a white sheet from the road).
 *  Now dark olive-green water, slow ripples in the normal (world space, drifting), a rougher sheen, fogged. */
export function riverMaterial(time) {
  const m = new THREE.MeshStandardMaterial({ color: 0x1c271c, roughness: 0.16, metalness: 0, envMapIntensity: 0.55 });
  const U = { uRt: time || { value: 0 } };
  m.onBeforeCompile = (sh) => {
    atmosInject(sh); Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRt;' + NOISE)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
      { vec2 p = vAtW.xz; float t = uRt; vec2 gr = vec2(0.0); float e = 0.06;
        for (int k = 0; k < 3; k++) { float f = 0.35 * pow(2.1, float(k)), a = 0.09 / pow(1.9, float(k)); vec3 q = vec3(p * f, t * 0.25 * f);
          gr += a * vec2(vbN(q + vec3(e, 0.0, 0.0)) - vbN(q - vec3(e, 0.0, 0.0)), vbN(q + vec3(0.0, e, 0.0)) - vbN(q - vec3(0.0, e, 0.0))) / (2.0 * e) * f; }
        normal = normalize(mat3(viewMatrix) * normalize(vec3(-gr.x, 1.0, -gr.y))); }`);
  };
  m.customProgramCacheKey = () => 'vineriver';
  return m;
}

/** [vine2] bark for the olive and cypress trunks (they were a flat beige-grey plastic: the trunks have no UVs): deep
 *  vertical fissures and lichen-grey ridges from world-space noise, the normal tipped across the fissures. */
export function barkMaterial(color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    atmosInject(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
      { vec3 wp = vAtW; vec3 q = vec3(wp.x * 7.0, wp.y * 0.9, wp.z * 7.0);
        float f = vbF(q), fis = smoothstep(0.42, 0.62, f), lich = smoothstep(0.62, 0.8, vbN(wp * 3.1));
        diffuseColor.rgb *= mix(0.42, 1.08, fis);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.62, 0.54), lich * 0.35);
        vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float e = 0.05; vec3 g = vec3(vbF(q + vec3(e, 0.0, 0.0)) - vbF(q - vec3(e, 0.0, 0.0)), 0.0, vbF(q + vec3(0.0, 0.0, e)) - vbF(q - vec3(0.0, 0.0, e))) / (2.0 * e);
        wn = normalize(wn - 0.35 * (g - wn * dot(g, wn))); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'vinebark';
  return m;
}
