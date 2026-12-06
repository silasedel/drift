// [gapC] Real 3D far scenery in place of the painted horizon strips (backdrop.js):
//   farMountains(level, o)  layered ranges round the map, low-poly but lit by the map's own sun: forested foothills, then rock
//                           and snow on the high ranges behind, each row fading into the air with distance (aerial perspective:
//                           the map's haze color, our own amount of it, so the ranges never vanish into the course's fog)
//   farSkyline(level, o)    a distant night skyline: instanced lit towers (windows, crowns, a few neon edges, aviation lights)
// Each is one draw call (the skyline two: towers and the aviation light points). Nothing casts or receives shadows.
import * as THREE from 'three';
import { chainCompile } from '../run/atmos.js';
import { hash } from './dress_kit.js';
import { setFarMirror } from '../run/water.js';   // [bgv2]

const glc = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };   // [bgv2] a colour as linear GLSL
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// smooth value noise (2D), and ridged fractal of it
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const h = (a, b) => hash(a * 157.31 + b * 113.97);
  const a = h(ix, iz), b = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function ridged(x, z, oct = 6) { let s = 0, a = 1, f = 1, n = 0, w = 1; for (let o = 0; o < oct; o++) { let v = 1 - Math.abs(vnoise(x * f + o * 17.3, z * f - o * 9.1) * 2 - 1); v *= v; s += v * a * w; w = Math.min(1, v * 1.6); n += a; a *= 0.5; f *= 2.07; } return s / n; }
function fbm(x, z, oct = 4) { let s = 0, a = 1, f = 1, n = 0; for (let o = 0; o < oct; o++) { s += vnoise(x * f + o * 31.7, z * f + o * 7.3) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; }

/**
 * Mountain ranges in rings round the terrain. o: { r1 (outer radius m), foot (rel height of the first foothills), peak (rel height
 * of the high ranges), snow (rel height of the snow line), tree (rel height of the tree line), clear (angle ranges [a0, a1] rad kept
 * low: valleys / open views), seed, air (m: distance at which the ranges are ~63 % into the haze), airMax }
 */
export function farMountains(level, o = {}) {
  const T = level.terrain, tr = level.track; if (!T) return null;
  const cx = T.ox + T.sx / 2, cz = T.oz + T.sz / 2, seed = o.seed ?? 3.7;
  const R0 = Math.hypot(T.sx, T.sz) / 2 * (o.inner ?? 0.92), R1 = o.r1 ?? 8600;
  const NA = o.na ?? 720;
  // [bgv2] o.rect: the ranges start at the baked ground's own rectangular edge in every direction (a circle left wedges of
  // the clipmap's clamped edge rows, a striped plain, between the terrain and the ranges at the middle of each side, and cut
  // into the terrain at its corners). Pair it with the terrain's edgeSink so the ground past the edge falls away under them.
  const Rin = new Float32Array(NA).fill(R0);
  if (o.rect) for (let i = 0; i < NA; i++) { const a = i / NA * Math.PI * 2, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); Rin[i] = Math.min(c > 1e-6 ? T.sx / 2 / c : 1e9, s > 1e-6 ? T.sz / 2 / s : 1e9) * (o.rect === true ? 0.995 : o.rect); }
  const rAt = (i, r) => Rin[i] + (r - R0) / (R1 - R0) * (R1 - Rin[i]);   // ring radius r (between R0 and R1) at angle i
  // the ground the ranges rise from: the terrain's own rim height where it ends (sampled round the edge, smoothed)
  const rim = new Float32Array(NA);
  for (let i = 0; i < NA; i++) { const a = i / NA * Math.PI * 2, r = Rin[i] * 0.98; let y = 0, k = 0; for (const f of [0.9, 0.95, 1.0]) { const x = cx + Math.cos(a) * r * f, z = cz + Math.sin(a) * r * f; const h = T.height(x, z); if (Number.isFinite(h)) { y += h; k++; } } rim[i] = k ? y / k : tr.bounds ? tr.bounds.minY : 0; }
  const rimS = new Float32Array(NA); for (let i = 0; i < NA; i++) { let s = 0; for (let k = -12; k <= 12; k++) s += rim[(i + k + NA) % NA]; rimS[i] = s / 25; }
  const base = (o.base ?? Math.min(...rimS)) - 20;
  const radii = []; for (let r = R0; r < R1; r *= (o.rstep ?? 1.026)) radii.push(r); radii.push(R1);   // [hlpolish] o.rstep: finer rows where the ranges come close to the road
  const NR = radii.length, foot = o.foot ?? 260, peak = o.peak ?? 1500, kS = 1 / 2400;
  const H = (a, r0, i) => {
    const r = rAt(i, r0), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, kx = x * kS + seed, kz = z * kS - seed;
    const d = (r0 - R0) / (R1 - R0);                                         // 0 at the terrain's edge, 1 at the far ring
    // envelope: foothills first, the high range from ~35 % out, ridges in rows (valleys between) across it
    const rz = o.rise || [0.36, 0.76];   // [hlpolish2] o.rise: where the high range climbs (share of the ring's depth)
    // [hlpolish3] o.footVar 0..1: the near shore's height varies along it (low points and coves, headlands and knolls), so the far
    // shore is never one even band ("weird perfect strips"); the first rise also comes earlier or later along it
    const fv = o.footVar ? (1 - o.footVar * 0.75) + o.footVar * 1.9 * Math.pow(fbm(x / 700 + seed, z / 700 - seed, 3), 1.6) * 1.6 : 1, fd = o.footVar ? 0.06 + 0.14 * fbm(x / 400 - seed, z / 400 + seed, 2) : 0.12;
    const env = foot * fv * sm(0.0, fd, d) + (peak - foot) * sm(rz[0], rz[1], d) * (0.55 + 0.45 * fbm(kx * 0.35 + 4, kz * 0.35));
    const row = 0.72 + 0.28 * Math.cos(d * Math.PI * 6 + fbm(kx * 0.6, kz * 0.6) * 4);
    let rel = env * row * (0.3 + 0.85 * Math.pow(ridged(kx * 1.3, kz * 1.3), 1.35) + 0.12 * fbm(kx * 2.5, kz * 2.5)) + 30 * fbm(kx * 9, kz * 9);
    if (o.clear) for (const [a0, a1, k] of o.clear) { const da = Math.abs(((a - (a0 + a1) / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI), w = (a1 - a0) / 2; rel *= 1 - (k ?? 0.6) * (1 - sm(w * 0.6, w * 1.2, da)) * (1 - sm(0.4, 0.8, d)); }
    // [hlpolish2] o.gully (m): ridges, spurs and gullies a few hundred metres across cut into the slopes (Highland hillsides:
    // ribbed, never smooth domes), strongest on the near foothills; o.cap: the summits flattened past this share of the peak
    if (o.gully) { const gx = x / 380 + seed * 3, gz = z / 380 - seed * 2; rel += o.gully * (ridged(gx, gz, 4) - 0.42) * sm(0.005, 0.06, d) * (0.6 + 0.4 * sm(0.0, 0.3, d)) + o.gully * 0.35 * (fbm(x / 140, z / 140, 3) - 0.5) * sm(0.005, 0.05, d); }
    // [hlpolish2] o.footCap (share of foot): the foothills nearest the water never stand as a lone peak over the rest (a ridged
    // high spot there was a sharp cone over the castle): soft-capped there, the cap lifting toward the high ranges behind
    if (o.footCap) { const fc = foot * o.footCap + (peak - foot * o.footCap) * sm(0.3, 0.6, d); if (rel > fc) rel = fc + (rel - fc) * 0.25; }
    const capK = o.cap ?? 0.9;
    if (rel > peak * capK) rel = peak * capK + (rel - peak * capK) * 0.5;      // the highest summits rounded off
    // the inner edge sinks to the terrain's own rim so the ranges grow out of the map's ground, no seam or step
    const y0 = (o.rect ? Math.min(rim[i], rimS[i]) - 1.2 : rimS[i] - 6) + (base - rimS[i]) * sm(0.0, 0.06, d);   // [hlpolish] rect: the first row just under the ground's own edge (6 m under it left a trench, a cut-off band, where the ground sinks past the bake)
    return y0 + rel * sm(0.0, 0.04, d);
  };
  const pos = new Float32Array(NA * NR * 3), col = new Float32Array(NA * NR * 3), idx = [], hs = new Float32Array(NA * NR);
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) hs[j * NA + i] = H(i / NA * Math.PI * 2, radii[j], i);
  // [hlpolish2] o.spire (m): no lone spikes. Any point standing more than this over the mean of its eight neighbours is pulled
  // down to it (four passes): the ridged noise left the odd sharp cone in the foothills
  if (o.spire) for (let pass = 0; pass < 4; pass++) { const t = hs.slice(); for (let j = 1; j < NR - 1; j++) for (let i = 0; i < NA; i++) { let a = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (dj || di) a += t[(j + dj) * NA + (i + di + NA) % NA]; a /= 8; if (t[j * NA + i] > a + o.spire) hs[j * NA + i] = a + o.spire; } }
  for (let pass = 0; pass < (o.smooth ?? 1); pass++) { const t = hs.slice(); for (let j = 1; j < NR - 1; j++) for (let i = 0; i < NA; i++) { let a = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) a += t[(j + dj) * NA + (i + di + NA) % NA] * (dj || di ? 1 : 4); hs[j * NA + i] = a / 12; } }   // no needles: soft passes ([hlpolish] o.smooth: more of them, no lone cones)
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = i / NA * Math.PI * 2, r = rAt(i, radii[j]); pos.set([cx + Math.cos(a) * r, hs[j * NA + i], cz + Math.sin(a) * r], (j * NA + i) * 3); if (j) { const i1 = (i + 1) % NA, A0 = (j - 1) * NA + i, B0 = (j - 1) * NA + i1, C0 = j * NA + i, D0 = j * NA + i1; idx.push(A0, B0, C0, B0, D0, C0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // vertex colors: forest below the tree line, alpine meadow above it, rock on the steep faces and the high ground, snow above
  // the snow line on the gentler slopes (it drifts lower in the gullies), scree at the foot of the rock
  const nrm = g.attributes.normal.array, c = new THREE.Color();
  const forest = new THREE.Color(o.forest ?? 0x1b2916), forest2 = new THREE.Color(o.forest2 ?? 0x283620), meadow = new THREE.Color(o.meadow ?? 0x5d6440), rock = new THREE.Color(o.rock ?? 0x5e5850), rock2 = new THREE.Color(o.rock2 ?? 0x45413c), snow = new THREE.Color(o.snowColor ?? 0xe6ebf2);
  const tree = o.tree ?? 900, snowL = o.snow ?? 1150;
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
    const v = j * NA + i, x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], rel = y - base, ny = nrm[v * 3 + 1], kx = x / 900, kz = z / 900;
    const steep = sm(0.86, 0.6, ny), n1 = fbm(kx * 3, kz * 3), n2 = fbm(kx * 11 + 5, kz * 11);
    c.copy(forest).lerp(forest2, n1 * 0.8);
    c.lerp(meadow, sm(tree - 120, tree + 80, rel + (n2 - 0.5) * 160) * 0.85);
    c.lerp(rock.clone().lerp(rock2, n2), Math.min(1, steep * 1.1 + sm(tree + 100, tree + 400, rel) * 0.8));
    const sn = sm(snowL - 80, snowL + 120, rel + (n1 - 0.5) * 260 + (ny - 0.8) * 500) * sm(0.55, 0.75, ny + 0.1 * n2);
    c.lerp(snow, Math.min(1, sn));
    col.set([c.r, c.g, c.b], v * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.35 });
  const air = o.air ?? 7000, airMax = o.airMax ?? 0.82, mistTop = base + (o.mistTop ?? 120);
  chainCompile(m, (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFW;
      float fsH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float fsN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fsH(i), fsH(i + vec2(1, 0)), f.x), mix(fsH(i + vec2(0, 1)), fsH(i + vec2(1, 1)), f.x), f.y); }`)
      // detail the low-poly faces: rock strata and gullies (darker streaks down the fall line), patchy forest
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float n = fsN(vFW.xz * 0.012) * 0.6 + fsN(vFW.xz * 0.05) * 0.4; float strata = fsN(vec2(vFW.y * 0.06, (vFW.x + vFW.z) * 0.002));
          diffuseColor.rgb *= 0.82 + 0.3 * n; diffuseColor.rgb *= ${(1 - 0.08 * (o.strata ?? 1)).toFixed(3)} + ${(0.12 * (o.strata ?? 1)).toFixed(3)} * strata;
          ${o.mottle ? `{ float m1 = fsN(vFW.xz * ${(1 / o.mottle[2]).toFixed(5)} + 11.0) * 0.65 + fsN(vFW.xz * ${(3.1 / o.mottle[2]).toFixed(5)} - 4.0) * 0.35;
            diffuseColor.rgb = mix(diffuseColor.rgb, ${glc(o.mottle[0])}, smoothstep(0.55, 0.75, m1) * 0.7);
            diffuseColor.rgb = mix(diffuseColor.rgb, ${glc(o.mottle[1])}, smoothstep(0.45, 0.25, m1) * 0.6); }` : ''} }`)   // [bgv2] o.strata 0..1 (contour bands; they read as a relief map), o.mottle [colA, colB, metres]: patchy cover
      // [polishN] o.bump: ridges, spurs and gullies lit by the sun instead of smooth low-poly blobs: a ridged height field
      // (three octaves, ~600 / 180 / 60 m) differenced in world x / z, bent into the normal and shading the crests lighter
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${o.bump ? `{ float k = ${(+o.bump).toFixed(3)};
          #define FSR(p) (1.0 - abs(fsN(p) * 2.0 - 1.0))
          #define FSH(q) (FSR((q) * 0.0017) * 1.0 + FSR((q) * 0.0055 + 7.1) * 0.45 + FSR((q) * 0.017 + 3.3) * 0.18)
          vec2 q = vFW.xz; float e = 6.0, h0 = FSH(q), hx = FSH(q + vec2(e, 0.0)), hz = FSH(q + vec2(0.0, e));
          vec3 gW = vec3(-(hx - h0) / e, 0.0, -(hz - h0) / e) * 90.0 * k;
          normal = normalize(normal + (viewMatrix * vec4(gW, 0.0)).xyz);
          diffuseColor.rgb *= 0.86 + 0.24 * h0 / 1.63; }` : ''}`)
      // [bgv2] o.shore { y, band }: a dark wet line where the ranges go into the water (weed and wet rock, a few metres tall)
      // [hlpolish2] o.shore.beach (m): a pale shingle beach above it on the gentler shore, broken by dark rocky points
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${o.shore ? `{ float sy = vFW.y - ${(+o.shore.y).toFixed(2)}; float bv = ${(o.shore.band ?? 4).toFixed(2)} * (0.35 + 1.3 * fsN(vFW.xz * 0.012 + 5.0)); float wl = (1.0 - smoothstep(0.0, bv, sy)) * step(-3.0, sy);   // [hlpolish3] the wet line's height wanders (an even band read as a painted stripe)
          ${o.shore.beach ? `{ float pt = smoothstep(0.62, 0.78, fsN(vFW.xz * 0.006 + 3.0) * 0.7 + fsN(vFW.xz * 0.03) * 0.3);
            float bh = ${(+o.shore.beach).toFixed(2)} * (0.2 + 1.6 * fsN(vFW.xz * 0.008)) * step(0.35, fsN(vFW.xz * 0.004 + 9.0)), be = (1.0 - smoothstep(bh * 0.6, bh, sy)) * smoothstep(-0.5, 0.4, sy) * (1.0 - pt);   // [hlpolish3] shingle only in the coves, never one band
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.17) * (0.85 + 0.3 * fsN(vFW.xz * 0.4)), be * 0.9);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.07, 0.07), pt * (1.0 - smoothstep(0.0, bh * 2.5, sy)) * 0.8);
            wl *= 1.0 - be * 0.6; }` : ''}
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.04, 0.03), wl * 0.85); }` : ''}`)
      // [hlpolish2] o.cover [heather, grass, rock] (hex): the near ranges up close are heather, moor grass and rock in patches
      // (two noise scales, ~40 m and ~12 m), rock and scree on the steep ground and in the gullies (the world normal), so the
      // middle distance reads as moorland and crag instead of smooth tan blobs
      .replace('float atVis = atSunVis(vAtW);', `${o.cover ? `{ vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float st = 1.0 - smoothstep(0.62, 0.88, nW.y);
          float p1 = fsN(vFW.xz * 0.025 + 7.0) * 0.6 + fsN(vFW.xz * 0.085 - 2.0) * 0.4, p2 = fsN(vFW.xz * 0.05 + 19.0);
          vec3 cv = mix(${glc(o.cover[1])}, ${glc(o.cover[0])}, smoothstep(0.42, 0.62, p1));
          cv = mix(cv, ${glc(o.cover[2])} * (0.8 + 0.4 * p2), clamp(st * 1.3 + smoothstep(0.78, 0.9, p2) * 0.6, 0.0, 1.0));
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, cv * (0.6 + 1.6 * lum / 0.05) * 0.5, ${(o.coverK ?? 0.75).toFixed(2)}); }` : ''}
        float atVis = atSunVis(vAtW);`)   // (atmos.js put the lights' first statement here: our code goes in front of it)
      // [bgv2] o.fog k: the map's own atmosphere (atmos.js atFog: height fog, mist layer, sun in-scatter, the sky photo's horizon
      // colour) at k x its amount, like every other material on the map; without it, the ranges' own haze (air / airMax / mistTop)
      // [hlpolish2] o.blue (0..1): aerial perspective toward a cool blue-grey with distance (the far ridges bluer and paler, the
      // near shore darker), not toward the warm sun-side haze alone
      .replace('gl_FragColor.rgb = mix(gl_FragColor.rgb, atF.rgb, atF.a);', o.fog ? `{ vec3 fc = atF.rgb; ${o.blue ? `float bd = smoothstep(300.0, 6000.0, length(vAtW - cameraPosition)); fc = mix(fc, vec3(dot(fc, vec3(0.3, 0.59, 0.11))) * vec3(0.78, 0.9, 1.12), ${(+o.blue).toFixed(2)} * (0.4 + 0.6 * bd));` : ''} gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, clamp(atF.a * ${(+o.fog).toFixed(3)}, 0.0, 0.97)); }` : `{ float vd = length(vAtW - cameraPosition);
          float va = (1.0 - exp(-vd / ${air.toFixed(1)})) * ${airMax.toFixed(3)}, vm = (1.0 - smoothstep(${(base - 40).toFixed(1)}, ${mistTop.toFixed(1)}, vAtW.y)) * 0.6;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, atF.rgb, clamp(max(va, vm), 0.0, 0.95)); }`);
  }, 'gapc-mtn' + (o.bump ? '-b' + o.bump : '') + (o.fog ? '-f' + o.fog : '') + (o.shore ? '-s' + o.shore.y : '') + '-st' + (o.strata ?? 1) + (o.mottle ? '-m' + o.mottle.join('.') : '') + (o.cover ? '-c' + o.cover.join('.') + (o.coverK ?? '') : '') + (o.blue ? '-bl' + o.blue : '') + (o.shore && o.shore.beach ? '-be' + o.shore.beach : '') + '-v3');
  // [bgv2] o.mirror { y }: the sea / loch at height y mirrors the ranges (water.js setFarMirror): per angle, the point of the
  // ranges that stands highest over the water as seen from the map's centre
  if (o.mirror) { const prof = []; for (let i = 0; i < NA; i++) { let bt = -1, bh = 0, br = R1; for (let j = 0; j < NR; j++) { const v = j * NA + i, r = Math.hypot(pos[v * 3] - cx, pos[v * 3 + 2] - cz), h = pos[v * 3 + 1] - o.mirror.y, t = h / r; if (t > bt) { bt = t; bh = h; br = r; } } prof.push([Math.max(0, bh), br]); }
    const mc = new THREE.Color(o.forest ?? 0x1b2916).lerp(new THREE.Color(o.meadow ?? 0x5d6440), 0.5); setFarMirror(level, { cx, cz, y: o.mirror.y, prof, col: mc }); }
  const mesh = new THREE.Mesh(g, m); mesh.name = 'far:mountains'; mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.renderOrder = -6;
  level.root.add(mesh);
  return { tris: idx.length / 3, R0: Math.round(R0), base: Math.round(base) };
}

/**
 * A distant night skyline: o: { cx, cz, y (ground height), clusters: [{ a (bearing rad, 0 = +x), d (m), spread (m), n, hMax }],
 * ring: { n, r0, r1 } (low-rise sprawl all round), neon (share of towers with a lit crown / edge strips) }
 */
export function farSkyline(level, o) {
  const B = [], lights = [];
  const add = (x, z, w, d, h, yaw, k) => {
    const r = hash(k * 3.17), style = h > 90 ? (r < 0.5 ? 0 : r < 0.8 ? 1 : 2) : (r < 0.3 ? 0 : r < 0.75 ? 1 : 3);
    B.push({ x, z, w, d, h, yaw, style, seed: hash(k * 7.91) * 100, lit: 0.2 + hash(k * 5.3) * 0.3, neon: hash(k * 9.7) < (o.neon ?? 0.25) && h > 60 ? 1 + Math.floor(hash(k * 2.9) * 3) : 0 });
    if (h > 70) lights.push(x, o.y + h + 1.5, z);
  };
  let k = 0;
  for (const C of o.clusters || []) {
    const ccx = o.cx + Math.cos(C.a) * C.d, ccz = o.cz + Math.sin(C.a) * C.d;
    for (let i = 0; i < C.n; i++, k++) {
      const u = hash(k * 1.37 + 0.3), v = hash(k * 2.71 + 0.9), rr = Math.sqrt(u) * C.spread, aa = v * Math.PI * 2;
      const x = ccx + Math.cos(aa) * rr * 1.6, z = ccz + Math.sin(aa) * rr * 0.7;   // stretched along the shore line
      const center = 1 - rr / C.spread, h = 30 + C.hMax * Math.pow(hash(k * 4.43), 1.6) * (0.35 + 0.65 * center);
      const w = 18 + hash(k * 6.1) * 26, d = 18 + hash(k * 8.3) * 26;
      add(x, z, w, d, h, (hash(k * 9.1) - 0.5) * 0.3 + (C.yaw || 0), k);
    }
  }
  if (o.ring) for (let i = 0; i < o.ring.n; i++, k++) {
    const aa = hash(k * 1.91) * Math.PI * 2, rr = o.ring.r0 + hash(k * 3.33) * (o.ring.r1 - o.ring.r0);
    add(o.cx + Math.cos(aa) * rr, o.cz + Math.sin(aa) * rr, 20 + hash(k * 5.5) * 40, 20 + hash(k * 6.6) * 40, 12 + Math.pow(hash(k * 7.7), 3) * 70, aa, k);
  }
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const n = B.length, aS = new Float32Array(n * 4), aN = new Float32Array(n * 2);
  const im = new THREE.InstancedMesh(geo, null, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  B.forEach((b, i) => { M.compose(V.set(b.x, o.y - 2, b.z), Q.setFromAxisAngle(UP, b.yaw), S.set(b.w, b.h + 2, b.d)); im.setMatrixAt(i, M); aS.set([b.style, b.seed, b.lit, 3.4 + hash(i * 1.3) * 0.8], i * 4); aN.set([b.neon, hash(i * 4.7)], i * 2); });
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4)); geo.setAttribute('aN', new THREE.InstancedBufferAttribute(aN, 2));
  const mat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.4 });
  const neonA = new THREE.Color(o.neonA ?? 0xff2fd0), neonB = new THREE.Color(o.neonB ?? 0x20e0ff), neonC = new THREE.Color(o.neonC ?? 0x8a5cff);
  chainCompile(mat, (sh) => {
    sh.uniforms.uNeon = { value: [neonA, neonB, neonC] };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; attribute vec2 aN; varying vec3 vSL; varying vec3 vSN; varying vec3 vSz; varying vec4 vS; varying vec2 vNe;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vSL = position * vSz; vSN = normal; vS = aS; vNe = aN;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSL; varying vec3 vSN; varying vec3 vSz; varying vec4 vS; varying vec2 vNe; uniform vec3 uNeon[3];
      float skH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (abs(vSN.y) < 0.5) {
          bool sx = abs(vSN.x) > 0.5; float W = sx ? vSz.z : vSz.x, fu = (sx ? vSL.z : vSL.x) + W * 0.5, y = vSL.y, H = vSz.y;
          float FH = vS.w, BW = vS.x < 0.5 ? 1.6 : vS.x < 1.5 ? 3.2 : vS.x < 2.5 ? 2.4 : 4.0;
          vec2 g = vec2(fu / BW, y / FH), cell = floor(g), f = fract(g);
          float face = sx ? (vSN.x > 0.0 ? 1.0 : 2.0) : (vSN.z > 0.0 ? 3.0 : 4.0);
          float h = skH(cell + vec2(vS.y * 13.1 + face * 7.0, vS.y)), floorOn = step(0.92, skH(vec2(cell.y + vS.y * 3.0, face)));
          float on = max(step(1.0 - vS.z, h), floorOn * step(0.3, h));
          float pane = vS.x < 0.5 ? step(0.08, f.x) * step(f.x, 0.94) * step(0.2, f.y) * step(f.y, 0.94) : vS.x > 2.5 ? step(0.32, f.y) * step(f.y, 0.86) : step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.85);
          vec3 lc = skH(cell + 5.3) < 0.35 ? vec3(0.62, 0.75, 1.0) : vec3(1.0, 0.68, 0.36);
          vec3 win = lc * on * pane * (0.4 + 0.9 * skH(cell + 3.1)) * step(2.5, y) * step(y, H - 2.0);
          // far away the grid is finer than a pixel: fade to its average so it never shimmers
          // far away the grid is finer than a pixel: draw it in blocks of 2, 4 or 8 rooms instead (still a speckle of lit and dark,
          // dimmer as the blocks grow), never a flat average glow, and never a shimmer
          vec2 fw = fwidth(g); float aa = smoothstep(0.55, 0.25, max(fw.x, fw.y));
          // [polishU] the blocks stay one floor tall while the floors can be told apart (they were 2-4 floors: a pixel-art mosaic of
          // lit squares), lit by a soft share instead of on / off (a block of rooms is partly lit), with the slab line between floors
          float L = clamp(ceil(log2(max(fw.x * 2.5, 1.0))), 1.0, 3.0); vec2 sc = vec2(exp2(L), fw.y > 0.45 ? max(1.0, exp2(L - 1.0)) : 1.0);
          vec2 gc = floor(g / sc); float hc = skH(gc + vec2(vS.y * 5.7 + face * 3.0, L));
          float share = smoothstep(0.0, 0.5, hc - (1.0 - vS.z * 0.8)) + 0.18 * skH(gc + 9.1) * step(0.5, hc);
          float slab = fw.y < 0.45 ? mix(1.0, smoothstep(0.0, 0.3, f.y) * smoothstep(1.0, 0.85, f.y), smoothstep(0.45, 0.2, fw.y)) : 1.0;
          vec3 far = (skH(gc + 5.3) < 0.35 ? vec3(0.62, 0.75, 1.0) : vec3(1.0, 0.68, 0.36)) * share * slab * (0.22 + 0.3 * skH(gc + 3.1)) * step(2.5, y) / (0.6 + 0.4 * L);
          totalEmissiveRadiance += mix(far, win, aa) * 1.6;
          // neon: a lit crown band, or strips up the corners, in the tower's color
          if (vNe.x > 0.5) { vec3 nc = uNeon[int(min(2.0, vNe.x - 1.0))];
            float crown = step(H - 4.0, y) * step(y, H - 2.6) + step(H - 9.0, y) * step(y, H - 8.4) * step(0.5, vNe.y);
            float edge = step(0.6, vNe.y) * (1.0 - smoothstep(0.0, 0.9, min(fu, W - fu)));
            totalEmissiveRadiance += nc * (crown + edge * 0.7) * 4.0; }
        } else totalEmissiveRadiance += vec3(0.02, 0.018, 0.02);`);
  }, 'gapc-skyline');
  im.material = mat; im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; im.name = 'far:skyline'; level.root.add(im);
  if (lights.length) {
    const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
    const pts = new THREE.Points(gp, new THREE.PointsMaterial({ color: new THREE.Color(0xff2a18).multiplyScalar(4), size: 3.2, sizeAttenuation: true, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false }));
    pts.frustumCulled = false; pts.name = 'far:skyline-beacons'; level.root.add(pts);
    let t0 = 0; level.updaters.push((dt, t) => { t0 = t || 0; pts.material.opacity = 0.35 + 0.6 * (Math.sin(t0 * 2.2) > 0.2 ? 1 : 0); });
  }
  return { towers: n };
}
