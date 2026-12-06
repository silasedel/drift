// [karstv2] Karst Peaks' handmade stonework and road furniture (karst_bridges.js places it):
//  - carvedMaterial: dressed / carved stone and weathered cast concrete in world-space triplanar (instanced posts, panels,
//    caps, lanterns and swept copings all share one look, no UV stretching on any size of block): a scanned surface, broad
//    tone drift between blocks, black rain streaks down every vertical face, moss and lichen on everything facing up,
//    green-black damp at the foot; optional voussoir joints (an elliptic arch ring and its vault, from the sweep's u = s)
//  - balustrade: a Chinese stone balustrade (wang zhu posts with lotus-bud caps, lan ban panels with a sunk field, a
//    rounded hand rail on vase blocks) or a mountain-road concrete railing (square posts, two rails), as instanced parts
//  - stoneLantern: a stone lantern (plinth, shaft, firebox with its four openings, a hipped cap, a finial)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { chainCompile } from '../run/atmos.js';
import { KN } from './karst_pillars.js';

const UP = new THREE.Vector3(0, 1, 0);
// T: a texture set (assets.loadTexSet). o: { tile (m), tint, name, vouss: { sm, half, rise, ySpring, uvS, n } (joints), rough, mossK, streakK }
export function carvedMaterial(T, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: !!o.vertexColors, envMapIntensity: 0.8 });
  m.name = o.name || 'karst:carved';
  const V = o.vouss || null;
  const U = { tCv: { value: T.map }, tCvN: { value: T.normalMap }, tCvA: { value: T.armMap }, uCv: { value: new THREE.Vector4(1 / (o.tile ?? 1.6), o.mossK ?? 1, o.streakK ?? 1, o.rough ?? 1) }, uCvTint: { value: new THREE.Color(o.tint ?? 0xffffff) },
    uCvV: { value: new THREE.Vector4(V ? V.sm : 0, V ? V.half : 1, V ? V.rise : 1, V ? V.ySpring : 0) }, uCvV2: { value: new THREE.Vector4(V ? V.uvS : 1, V ? V.n : 100, 0, 0) } };
  chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; varying vec3 vCN;' + (V ? '\nvarying vec2 vCU; attribute vec2 kUv;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 p = vec4(transformed, 1.0); vec3 n = objectNormal;
          #ifdef USE_INSTANCING
          vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          p = instanceMatrix * p; n = mat3(instanceMatrix) * (n / max(isc * isc, vec3(1e-4)));
          #endif
          vCW = (modelMatrix * p).xyz; vCN = normalize(mat3(modelMatrix) * n); }` + (V ? '\nvCU = kUv;' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vCW; varying vec3 vCN; ${V ? 'varying vec2 vCU;' : ''}
        uniform sampler2D tCv, tCvN, tCvA; uniform vec4 uCv, uCvV, uCvV2; uniform vec3 uCvTint;
        ${KN}
        float cRough; vec3 cWN;`)
      .replace('#include <map_fragment>', `
        vec3 cNw = normalize(vCN), cA = abs(cNw), cw = cA * cA; cw *= cw; cw /= (cw.x + cw.y + cw.z);
        vec2 ux = vCW.zy * uCv.x, uy = vCW.xz * uCv.x, uz = vCW.xy * uCv.x;
        vec3 cc = texture2D(tCv, ux).rgb * cw.x + texture2D(tCv, uy).rgb * cw.y + texture2D(tCv, uz).rgb * cw.z;
        float cr = texture2D(tCvA, ux).g * cw.x + texture2D(tCvA, uy).g * cw.y + texture2D(tCvA, uz).g * cw.z;
        vec3 tX = texture2D(tCvN, ux).xyz * 2.0 - 1.0, tY = texture2D(tCvN, uy).xyz * 2.0 - 1.0, tZ = texture2D(tCvN, uz).xyz * 2.0 - 1.0;
        tX = vec3(tX.xy + cNw.zy, abs(tX.z) * cNw.x); tY = vec3(tY.xy + cNw.xz, abs(tY.z) * cNw.y); tZ = vec3(tZ.xy + cNw.xy, abs(tZ.z) * cNw.z);
        cWN = normalize(tX.zyx * cw.x + tY.xzy * cw.y + tZ.xyz * cw.z);
        cc = cc / 0.2 * uCvTint;
        // block-to-block tone drift (every stone a little different), a slow broad drift over the structure
        vec3 bc = floor(vCW * vec3(1.1, 2.2, 1.1));
        cc *= 0.9 + 0.2 * kH(bc.xz + bc.y * 7.3) ; cc *= mix(0.88, 1.08, kF(vCW.xz * 0.05 + vCW.y * 0.03));
        float jnt = 0.0;
        ${V ? `
        // voussoirs: radial joints at equal angles round the ellipse (u = s along the road); the ring's stones the full depth
        { float s = vCU.x / uCvV2.x, u = (s - uCvV.x) / uCvV.y; float q = sqrt(max(1.0 - u * u, 1e-4));
          float yI = uCvV.w + uCvV.z * q, fp = -uCvV.z * u / (uCvV.y * q), d = vCW.y - yI;
          float s0 = s + fp * max(d, 0.0), u0 = clamp((s0 - uCvV.x) / uCvV.y, -1.0, 1.0), th = acos(u0);
          float stp = 3.14159265 / uCvV2.y, ix = th / stp, arcStep = length(vec2(uCvV.y * sin(th), uCvV.z * cos(th))) * stp;
          float jw = 0.035 / max(arcStep, 0.05), f = abs(fract(ix) - 0.5) * 2.0;
          jnt = smoothstep(1.0 - jw * 2.0, 1.0 - jw * 0.6, f);
          // the vault's soffit: staggered courses across the barrel every 0.7 m
          float idv = floor(ix), sx = fract((vCU.y / uCvV2.x) / 0.7 + 0.5 * mod(idv, 2.0));
          jnt = max(jnt, cA.y > 0.6 ? smoothstep(0.94, 0.985, abs(sx - 0.5) * 2.0) : 0.0);
          cc *= 0.72 + 0.5 * kH(vec2(idv, floor((vCU.y / uCvV2.x) / 0.7 + 0.5 * mod(idv, 2.0)) + 3.0));
          // the keystone at the crown, a shade paler
          cc *= 1.0 + 0.12 * (1.0 - step(0.5, abs(idv - floor(uCvV2.y * 0.5))));
        }` : ''}
        cc *= 1.0 - 0.6 * jnt;
        // rain: black streaks down every vertical face, heaviest under edges; green-black damp at the foot of things
        float hz = vCW.x * cA.z + vCW.z * cA.x;
        float st = kF(vec2(hz * 3.1, vCW.y * 0.35)) * (1.0 - cA.y);
        cc *= mix(1.0, 0.48, smoothstep(0.5, 0.75, st) * uCv.z);
        // moss and lichen on what faces up, in the joints and low down
        float mo = clamp(smoothstep(0.45, 0.85, cNw.y) * smoothstep(0.35, 0.7, kF(vCW.xz * 2.3 + vCW.y)) + jnt * 0.4 * kF(vCW.xz * 3.0 + vCW.y * 2.0), 0.0, 1.0) * uCv.y;
        cc = mix(cc, vec3(0.07, 0.1, 0.035) * (0.7 + 0.6 * kF(vCW.xz * 6.0 + vCW.y * 3.0)), mo * 0.8);
        float li = smoothstep(0.66, 0.74, kF(vCW.xz * 3.7 + vCW.y * 2.9 + 11.0));
        cc = mix(cc, vec3(0.42, 0.44, 0.38), li * 0.35 * (1.0 - mo));
        // [karstv9] the tops (the user: "the colors are flat on the top"): every block's top its own tone, damp dark patches where
        // the rain stands, pale lichen rosettes, moss and grime gathered along the edges and in the hollows
        { float up = smoothstep(0.55, 0.9, cNw.y); vec3 b2 = floor(vCW * vec3(1.9, 3.0, 1.9));
          cc *= mix(1.0, 0.8 + 0.4 * kH(b2.xz * 1.7 + b2.y * 3.1), up);
          float dmp = smoothstep(0.45, 0.75, kF(vCW.xz * 1.6 + 2.0)); cc *= mix(1.0, 0.72, dmp * up * 0.7);
          float lr = smoothstep(0.64, 0.7, kF(vCW.xz * 11.0 + 5.0)); cc = mix(cc, vec3(0.66, 0.64, 0.55), lr * 0.5 * up * (1.0 - mo));
          float ed = 1.0 - smoothstep(0.6, 0.85, cNw.y);   // the bevels and sides just under the top
          cc = mix(cc, vec3(0.09, 0.11, 0.06) * (0.7 + 0.6 * kF(vCW.xz * 7.0)), ed * up * 0.25 + smoothstep(0.6, 0.8, kF(vCW.xz * 4.3 + vCW.y * 5.0)) * up * 0.3 * uCv.y); }
        diffuseColor.rgb *= cc;
        cRough = clamp(cr * uCv.w + jnt * 0.1, 0.35, 1.0) * mix(1.0, 0.85, smoothstep(0.5, 0.75, st));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * cRough;')
      .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix * vec4(cWN, 0.0)).xyz);`);
  }, 'karst-carved' + (V ? '-v' : ''));
  return m;
}

// ---------------------------------------------------------------- parts (unit geometries, metres)
// [karstv9] every block's edges rounded (a 1-2.5 cm bevel: the light catches the arrises; the user found the walls' tops flat)
const box = (sx, sy, sz, x = 0, y = 0, z = 0) => { const r = Math.min(0.025, 0.2 * Math.min(sx, sy, sz)); return (r > 0.004 ? new RoundedBoxGeometry(sx, sy, sz, 2, r) : new THREE.BoxGeometry(sx, sy, sz)).translate(x, y, z); };
const lathe = (pts, seg = 10, y = 0) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).translate(0, y, 0);
export function mergeParts(list) {
  const geos = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; });
  let nv = 0; for (const g of geos) nv += g.attributes.position.count;
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3); let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nrm.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.computeBoundingSphere(); return g;
}
// a balustrade post (wang zhu): base on y = 0, the shaft, a moulded collar, a lotus-bud cap; h: shaft height
export function postGeo(h = 0.95, w = 0.26) {
  return mergeParts([box(w + 0.04, 0.08, w + 0.04, 0, 0.04), box(w, h, w, 0, 0.08 + h / 2), box(w + 0.05, 0.05, w + 0.05, 0, h + 0.1), box(w - 0.04, 0.05, w - 0.04, 0, h + 0.15),
    lathe([[0.001, 0], [w * 0.42, 0.01], [w * 0.5, 0.06], [w * 0.47, 0.12], [w * 0.36, 0.19], [w * 0.2, 0.24], [w * 0.08, 0.28], [0.001, 0.3]], 12, h + 0.175)]);
}
// a panel (lan ban) between two posts, length L along x: a raised frame round a sunk field, a rounded hand rail on two
// vase blocks over it (the field's front and back 3 cm behind the frame)
export function panelGeo(L = 1.74, h = 0.6, t = 0.13) {
  const f = 0.09, vase = [[0.001, 0], [0.05, 0.0], [0.07, 0.05], [0.05, 0.11], [0.035, 0.15], [0.06, 0.2], [0.001, 0.21]];
  const list = [box(L, f, t, 0, f / 2), box(L, f, t, 0, h - f / 2), box(f, h, t, -L / 2 + f / 2, h / 2), box(f, h, t, L / 2 - f / 2, h / 2), box(L - 2 * f, h - 2 * f, t - 0.06, 0, h / 2)];
  for (const x of [-L * 0.25, L * 0.25]) list.push(lathe(vase, 8, h).translate(x, 0, 0));
  list.push(box(L + 0.02, 0.06, 0.11, 0, h + 0.22), new THREE.CylinderGeometry(0.065, 0.065, L + 0.02, 10).rotateZ(Math.PI / 2).translate(0, h + 0.27, 0));
  return mergeParts(list);
}
// [karstv4] the concrete railing in the Chinese style (the post-and-two-bars version read as a ranch fence): a square post with
// a moulded collar and a pyramid cap with a ball; between posts a bottom rail, vase balusters, a rounded hand rail
export function cPostGeo(h = 0.82, w = 0.22) {
  return mergeParts([box(w, h, w, 0, h / 2), box(w + 0.05, 0.05, w + 0.05, 0, h + 0.025), lathe([[w * 0.62, 0], [w * 0.5, 0.06], [0.001, 0.16]], 4, h + 0.05).rotateY(Math.PI / 4), lathe([[0.001, 0], [0.045, 0.02], [0.05, 0.06], [0.001, 0.1]], 8, h + 0.18)]);
}
export function cRailGeo(L = 2.3) {
  const vase = [[0.045, 0], [0.065, 0.2], [0.032, 0.42], [0.05, 0.5]], list = [box(L, 0.1, 0.13, 0, 0.05), box(L, 0.08, 0.15, 0, 0.6)];
  const n = Math.max(3, Math.round(L / 0.26)); for (let k = 0; k < n; k++) list.push(lathe(vase, 4, 0.1).rotateY(Math.PI / 4).translate(-L / 2 + (k + 0.5) * L / n, 0, 0));
  list.push(new THREE.CylinderGeometry(0.06, 0.06, L, 8).rotateZ(Math.PI / 2).translate(0, 0.68, 0));
  return mergeParts(list);
}
// a stone lantern (shi deng): plinth, octagonal shaft, a firebox with its four windows, a hipped roof, the bud finial
export function lanternGeo() {
  const list = [box(0.62, 0.18, 0.62, 0, 0.09), box(0.5, 0.1, 0.5, 0, 0.23), new THREE.CylinderGeometry(0.15, 0.17, 1.1, 8).translate(0, 0.83, 0), box(0.46, 0.08, 0.46, 0, 1.42)];
  // the firebox: four corner pillars, sills and lintels (the windows open)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) list.push(box(0.09, 0.36, 0.09, x * 0.17, 1.64, z * 0.17));
  list.push(box(0.44, 0.05, 0.44, 0, 1.485), box(0.44, 0.05, 0.44, 0, 1.845), box(0.2, 0.3, 0.2, 0, 1.66));   // (a dark lamp chamber inside)
  list.push(lathe([[0.42, 0], [0.4, 0.05], [0.24, 0.17], [0.12, 0.26], [0.06, 0.3], [0.0001, 0.31]], 4, 1.87).rotateY(Math.PI / 4));
  list.push(lathe([[0.001, 0], [0.06, 0.01], [0.075, 0.07], [0.04, 0.14], [0.001, 0.18]], 8, 2.17));
  return mergeParts(list);
}

// ---------------------------------------------------------------- along the road
// posts and panels along one side of the road from s0 to s1: the inner face at t = sd * (a(s)) (a: the wall line), y from
// yAt(s). kind 'stone' (balustrade) or 'conc' (railing). Returns instance lists { post: [M...], panel: [M...] } and the
// post stations (for lanterns).
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), QP = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), ZA = new THREE.Vector3(0, 0, 1);
export function railRun(tr, road, s0, s1, sd, a, yAt, { step = 2.0, kind = 'stone', base = 0.24, pw = 0.26, L0 = 1.74 } = {}) {
  const out = { post: [], panel: [], stations: [] }, n = Math.max(1, Math.round((s1 - s0) / step)), ds = (s1 - s0) / n, t = (s) => sd * (a(s) + pw / 2 + 0.01);
  const P = []; for (let k = 0; k <= n; k++) { const s = s0 + k * ds, p = road.pose(s, t(s)); P.push([p.x, yAt(s) + base, p.z, p.h, s]); }
  for (const [x, y, z, h, s] of P) { M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, h), S.set(1, 1, 1)); out.post.push(M.clone()); out.stations.push([x, y, z, h, s]); }
  for (let k = 0; k < n; k++) {
    const A = P[k], B = P[k + 1], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz, dx);   // local +x along the run
    Q.setFromAxisAngle(UP, yaw).multiply(QP.setFromAxisAngle(ZA, Math.atan2(dy, L)));   // then pitched with the grade
    M.compose(V.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2), Q, S.set(Math.max(0.2, (L - pw) / L0), 1, 1)); out.panel.push(M.clone());
  }
  return out;
}
// [kperf] cheaper stand-ins of the parts for distance (instanced() lods): plain boxes (the 1-2.5 cm rounded arrises are far
// below a pixel past ~60 m; a rounded box is 300 triangles, a plain one 12) and 4-sided lathes; lo2 drops the balusters
const pbox = (sx, sy, sz, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
export function postGeoLo(h = 0.95, w = 0.26) {
  return mergeParts([pbox(w + 0.04, 0.08, w + 0.04, 0, 0.04), pbox(w, h, w, 0, 0.08 + h / 2), pbox(w + 0.05, 0.05, w + 0.05, 0, h + 0.1), pbox(w - 0.04, 0.05, w - 0.04, 0, h + 0.15),
    lathe([[0.001, 0], [w * 0.5, 0.06], [w * 0.36, 0.19], [0.001, 0.3]], 4, h + 0.175).rotateY(Math.PI / 4)]);
}
export function panelGeoLo(L = 1.74, h = 0.6, t = 0.13) {
  const list = [pbox(L, h, t, 0, h / 2), pbox(L + 0.02, 0.06, 0.11, 0, h + 0.22), pbox(L + 0.02, 0.12, 0.12, 0, h + 0.27)];
  for (const x of [-L * 0.25, L * 0.25]) list.push(pbox(0.1, 0.21, 0.1, x, h + 0.105));
  return mergeParts(list);
}
export function cPostGeoLo(h = 0.82, w = 0.22) {
  return mergeParts([pbox(w, h, w, 0, h / 2), pbox(w + 0.05, 0.05, w + 0.05, 0, h + 0.025), lathe([[w * 0.62, 0], [w * 0.5, 0.06], [0.001, 0.16]], 4, h + 0.05).rotateY(Math.PI / 4), pbox(0.08, 0.08, 0.08, 0, h + 0.27)]);
}
export function cRailGeoLo(L = 2.3, balusters = true) {
  const list = [pbox(L, 0.1, 0.13, 0, 0.05), pbox(L, 0.08, 0.15, 0, 0.6), pbox(L, 0.12, 0.12, 0, 0.68)];
  if (balusters) { const n = Math.max(3, Math.round(L / 0.26)); for (let k = 0; k < n; k++) list.push(pbox(0.09, 0.5, 0.09, -L / 2 + (k + 0.5) * L / n, 0.35)); }
  return mergeParts(list);
}
// [kperf] instanced parts in spatial chunks (CELL m squares): each chunk is its own InstancedMesh with its own bounding sphere,
// so the main view and the sun's 70 m shadow box draw only the chunks they see (as one mesh per kind over the whole course,
// every rail post of every bridge went through the vertex shader twice a frame: 2.4 M triangles in the main view and as
// many in the shadow map). lods: [[geometry, metres], ...] cheaper stand-ins from that distance to the chunk's sphere.
const CELL = 120;
export function instanced(level, geo, mat, mats, name, cast = true, far = 0, lods = null) {
  if (!mats.length) return null;
  if (lods || mats.length > 48) {
    const cells = new Map(), V = new THREE.Vector3();
    for (const m of mats) { V.setFromMatrixPosition(m); const k = Math.floor(V.x / CELL) * 100003 + Math.floor(V.z / CELL); let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(m); }
    const L = [[geo, 0], ...(lods || [])], chunks = [];
    for (const list of cells.values()) {
      const ms = L.map(([g], li) => { const im = new THREE.InstancedMesh(g, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = cast; im.receiveShadow = true; im.name = li ? name + ':lo' + li : name; im.computeBoundingSphere(); im.visible = li === 0; level.root.add(im); return im; });
      chunks.push({ ms, c: ms[0].boundingSphere.center.clone(), r: ms[0].boundingSphere.radius, li: 0 });
    }
    let acc = 1;
    level.updaters.push((dt, t, cam) => {
      if (!cam || (acc += dt || 0.016) < 0.1) return; acc = 0;
      for (const C of chunks) {
        const d = Math.max(0, cam.position.distanceTo(C.c) - C.r); let li = 0; while (li + 1 < L.length && d >= L[li + 1][1]) li++;
        const show = !far || d < far; for (let i = 0; i < C.ms.length; i++) C.ms[i].visible = show && i === li;
      }
    });
    return chunks[0].ms[0];
  }
  const im = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = cast; im.receiveShadow = true; im.name = name; im.computeBoundingSphere(); level.root.add(im);
  if (far) {   // [karstv4] a chunk of small parts (balusters, posts) is not drawn past `far` m: they are sub-pixel there
    const c = im.boundingSphere.center.clone(), r = im.boundingSphere.radius, f2 = (far + r) ** 2; let acc = 1;
    level.updaters.push((dt, t, cam) => { if (!cam || (acc += dt || 0.016) < 0.25) return; acc = 0; im.visible = cam.position.distanceToSquared(c) < f2; });
  }
  return im;
}
