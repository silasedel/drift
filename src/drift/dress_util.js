// Small helpers shared by the dressing modules.
import * as THREE from 'three';
import { CROWN_GLSL, SNOW_GLSL } from '../run/scatter.js';

// weighted pick: list of [value, weight], r in 0..1
export const pick = (list, r) => { let t = 0; for (const [, w] of list) t += w; let x = r * t; for (const [n, w] of list) { x -= w; if (x <= 0) return n; } return list[0][0]; };

// [nat] ---------------------------------------------------------------------------------------------------------
// Tree impostors baked at load time from the real prop meshes, so the far forest has exactly the colours of the near trees.
// entries: [{ name, parts: [{ geometry, material }], tints: [THREE.Color | null per part], crown: Vector4 | null, leaf: [bool per part] }]
// → { texture, normal, cells: { name: { uv: [u0, v0, u1, v1], w, h } } }   (w, h = metres the cell covers; the trunk stands at the cell's centre)
// [atmo] Two atlases from the same front view: colour (with the crown's ambient occlusion and blossom grading of the real
// leaf shader, CROWN_GLSL) and the crown's normals in card space (x along the card, y up, z out of it), so the impostor is
// lit per pixel by the scene's sun and sky like the mesh it stands for instead of shading as one flat card. The trunk and
// boughs inside the crown take its occlusion too (the mesh has them in the crown's shadow).
const BAKE_VS = `uniform vec4 crown; uniform float leaf; varying vec2 vUv; varying vec3 vN, vSN, vP, vCol; varying float vAO, vVar;
  ${CROWN_GLSL}
  void main() { vUv = uv; vP = position; vN = normalize(mat3(modelMatrix) * normal);
    #if defined( USE_COLOR_ALPHA )
      vCol = color.rgb;
    #elif defined( USE_COLOR )
      vCol = color;
    #else
      vCol = vec3(1.0);
    #endif   // [gum] per-spray vertex colours (the eucalypts) reach the impostor as on the mesh
    vSN = vN; vAO = 1.0; vVar = 0.5;
    if (crown.w > 0.0) { vAO = natCrownAO(position, crown); if (leaf > 0.5) { vSN = natCrownN(position, crown); vVar = natCrownVar(position, crown); } else vAO *= vAO; }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BAKE_FS = `uniform sampler2D map; uniform vec3 tint; uniform vec4 crown; uniform float cut, snow, mode, leaf; varying vec2 vUv; varying vec3 vN, vSN, vP, vCol; varying float vAO, vVar;
  ${CROWN_GLSL}
  ${SNOW_GLSL}
  void main() { vec4 c = texture2D(map, vUv); if (c.a < cut) discard; vec3 n = normalize(gl_FrontFacing ? vN : -vN), n0 = n;
    if (crown.w > 0.0 && leaf > 0.5) n = normalize(mix(n, normalize(vSN), 0.62));
    float sn = 0.0, ex = 0.75;
    if (snow > 0.0) {   // [gp] as the mesh's fx.snow (SNOW_GLSL): every bough's top edge, exposure, clumps
      ex = leaf > 0.5 ? natSnowEx(vP, crown) : 0.75;
      sn = natSnowMask(cut > 0.0 ? natSnowCap(map, vUv, vP, max(cut, 0.42)) : 0.0, n0.y, ex, vP) * snow * (leaf > 0.5 ? 1.0 : 0.5);
      n = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.55 * sn)); }
    if (mode > 0.5) { gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); return; }
    vec3 col = c.rgb * tint * vCol;
    if (crown.w > 0.0) col = (leaf > 0.5 ? natBlossom(col, vVar) : col) * vAO;
    if (snow > 0.0) col = mix(col * 0.82, natSnowCol(ex, vAO), sn);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;
export function bakeImpostors(gl, entries, { snow = 0, width = 2048, height = 1024 } = {}) {
  const n = entries.length; if (!n) return null;
  const cols = Math.ceil(n / 2), rows = n > cols ? 2 : 1, cw = Math.floor(width / cols), ch = Math.floor(height / rows);
  const mkRT = (cs) => { const t = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, format: THREE.RGBAFormat, type: THREE.UnsignedByteType }); t.texture.colorSpace = cs; return t; };
  const rtC = mkRT(THREE.SRGBColorSpace), rtN = mkRT(THREE.NoColorSpace);
  const prevRT = gl.getRenderTarget(), prevAuto = gl.autoClear, cc = gl.getClearColor(new THREE.Color()), ca = gl.getClearAlpha(), prevShadow = gl.shadowMap.enabled;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), cells = {}, box = new THREE.Box3(), made = [];
  gl.shadowMap.enabled = false; gl.autoClear = false; gl.setClearColor(0x000000, 0);
  for (const rt of [rtC, rtN]) { rt.scissorTest = false; gl.setRenderTarget(rt); gl.clear(true, true, true); }
  entries.forEach((e, i) => {
    scene.clear(); box.makeEmpty();
    const mats = [];
    e.parts.forEach((p, k) => {
      if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox);
      const m = p.material, mat = new THREE.ShaderMaterial({ vertexShader: BAKE_VS, fragmentShader: BAKE_FS, side: THREE.DoubleSide, vertexColors: !!(m.vertexColors && p.geometry.attributes.color),   // [gum]
        uniforms: { map: { value: m.map || white }, tint: { value: (e.tints && e.tints[k]) || new THREE.Color(m.color ? m.color.getHex() : 0xffffff) }, cut: { value: m.alphaTest > 0 ? Math.max(m.alphaTest, 0.3) : 0 }, snow: { value: snow },
          crown: { value: e.crown || new THREE.Vector4(0, 0, 0, 0) }, leaf: { value: e.leaf && e.leaf[k] ? 1 : 0 }, mode: { value: 0 } } });
      scene.add(new THREE.Mesh(p.geometry, mat)); made.push(mat); mats.push(mat);
    });
    const r = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)) * 1.02, h = box.max.y * 1.02, w = r * 2;
    const vw = Math.floor(Math.min(cw - 4, (ch - 4) * w / h)), vh = Math.floor(vw * h / w), x0 = (i % cols) * cw + 2, y0 = Math.floor(i / cols) * ch + 2;
    cam.left = -r; cam.right = r; cam.bottom = 0; cam.top = h; cam.near = 0.1; cam.far = r * 4 + 10; cam.position.set(0, 0, r * 2 + 5); cam.lookAt(0, 0, 0); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    [rtC, rtN].forEach((rt, mode) => {
      mats.forEach((m) => { m.uniforms.mode.value = mode; });
      rt.viewport.set(x0, y0, vw, vh); rt.scissor.set(x0, y0, vw, vh); rt.scissorTest = true;
      gl.setRenderTarget(rt); gl.render(scene, cam);
    });
    cells[e.name] = { uv: [(x0 + 1) / width, (y0 + 1) / height, (x0 + vw - 1) / width, (y0 + vh - 1) / height], w, h, px: [x0, y0, vw, vh] };
  });
  const buf = new Uint8Array(width * height * 4), nbuf = new Uint8Array(width * height * 4);
  for (const [rt, b] of [[rtC, buf], [rtN, nbuf]]) { rt.scissorTest = false; rt.viewport.set(0, 0, width, height); gl.setRenderTarget(rt); gl.readRenderTargetPixels(rt, 0, 0, width, height, b); }
  gl.setRenderTarget(prevRT); gl.autoClear = prevAuto; gl.setClearColor(cc, ca); gl.shadowMap.enabled = prevShadow;
  // empty texels take the mean colour of their tree (and a card-facing normal), so mip-mapping never pulls a dark halo around the crowns
  for (const c of Object.values(cells)) {
    const [x0, y0, vw, vh] = c.px; let r = 0, g = 0, b = 0, m = 0;
    for (let y = y0; y < y0 + vh; y++) for (let x = x0; x < x0 + vw; x++) { const o = (y * width + x) * 4; if (buf[o + 3] > 127) { r += buf[o]; g += buf[o + 1]; b += buf[o + 2]; m++; } }
    if (!m) continue; r = Math.round(r / m); g = Math.round(g / m); b = Math.round(b / m);
    for (let y = y0 - 2; y < y0 + vh + 2; y++) for (let x = x0 - 2; x < x0 + vw + 2; x++) {
      const o = (y * width + x) * 4;
      if (buf[o + 3] <= 127) { buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = 0; nbuf[o] = 128; nbuf[o + 1] = 150; nbuf[o + 2] = 240; } else buf[o + 3] = 255;
      nbuf[o + 3] = 255;
    }
    delete c.px;
  }
  rtC.dispose(); rtN.dispose(); made.forEach((m) => m.dispose());
  const tex = (data, cs) => { const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat); t.colorSpace = cs;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { texture: tex(buf, THREE.SRGBColorSpace), normal: tex(nbuf, THREE.NoColorSpace), cells };
}

// Card geometry helpers. Cards carry both windings and soft "canopy" normals (FrontSide material): a DoubleSide card flips its
// normal on the back face, which lights one side of every plant like a ceiling.
export function quadCards(list) {   // list: [{ a:[x,y,z], b, c, d (counter-clockwise from bottom-left), uv:[u0,v0,u1,v1], nb:[x,y,z] bottom normal, nt: top normal }]
  const pos = [], uv = [], nor = [], idx = [], ua = [];
  for (const q of list) {
    const o = pos.length / 3, [u0, v0, u1, v1] = q.uv, nb = q.nb || [0, 1, 0], nt = q.nt || nb;
    pos.push(...q.a, ...q.b, ...q.c, ...q.d); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); nor.push(...nb, ...nb, ...nt, ...nt);
    const ux = q.b[0] - q.a[0], uy = q.b[1] - q.a[1], uz = q.b[2] - q.a[2], ul = Math.hypot(ux, uy, uz) || 1;   // [atmo] the card's u axis (impostor normal atlas)
    for (let k = 0; k < 4; k++) ua.push(ux / ul, uy / ul, uz / ul);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('natU', new THREE.Float32BufferAttribute(ua, 3));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
// two crossed upright quads for a baked tree impostor cell
export function crossGeo(cell, planes = 2) {
  const list = [], w = cell.w / 2, h = cell.h;
  for (let i = 0; i < planes; i++) {
    const a = i * Math.PI / planes + 0.3, dx = Math.cos(a) * w, dz = Math.sin(a) * w;
    list.push({ a: [-dx, 0, -dz], b: [dx, 0, dz], c: [dx, h, dz], d: [-dx, h, -dz], uv: cell.uv, nb: [0.0, 0.85, 0.0], nt: [0, 1, 0] });
  }
  return quadCards(list);
}

// hanging cables between successive points (pole tops): one merged mesh of thin three-sided tubes
export function cableGeo(spans, { sag = 0.9, seg = 10, radius = 0.014 } = {}) {   // spans: [[Vector3 a, Vector3 b], ...]
  const pos = [], idx = [], nor = [], p = new THREE.Vector3(), q = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3();
  for (const [a, b] of spans) {
    const len = a.distanceTo(b), drop = sag * (len / 60) ** 2, base = pos.length / 3;
    t.subVectors(b, a).normalize(); side.crossVectors(t, up).normalize();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg; p.lerpVectors(a, b, u); p.y -= drop * 4 * u * (1 - u);
      for (let k = 0; k < 3; k++) { const ang = k * 2.094, cx = Math.cos(ang), cy = Math.sin(ang); q.copy(p).addScaledVector(side, cx * radius).addScaledVector(up, cy * radius); pos.push(q.x, q.y, q.z); nor.push(side.x * cx, cy, side.z * cx); }
      if (i < seg) for (let k = 0; k < 3; k++) { const a0 = base + i * 3 + k, a1 = base + i * 3 + (k + 1) % 3, b0 = a0 + 3, b1 = a1 + 3; idx.push(a0, b0, a1, a1, b0, b1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

// [nat] Whole-course clearance. Props are placed in course coordinates (s metres along, t metres to the side), but the road
// doubles back on itself (hairpins, loops), so "20 m to the left" can be the middle of the next leg. This hashes the whole
// centre line once; the returned function gives, for any world position, the smallest (distance to the centre line minus the
// road half-width there) over every part of the course: > 0 is off the tarmac, > rail offset is beyond the barrier.
export function makeClearance(tr, step = 4, cell = 20, extra = null) {   // extra(s): metres added to the half-width (curbs)
  const n = Math.max(2, Math.ceil(tr.length / step) + 1), X = new Float32Array(n), Z = new Float32Array(n), RW = new Float32Array(n);
  for (let i = 0; i < n; i++) { const s = Math.min(i * step, tr.length); X[i] = tr.x(s); Z[i] = tr.z(s); RW[i] = tr.val('rw', s) + (extra ? Math.max(extra(s), extra(Math.max(0, s - step / 2)), extra(Math.min(tr.length, s + step / 2))) : 0); }
  const closed = Math.hypot(X[0] - X[n - 1], Z[0] - Z[n - 1]) < step * 3, segs = closed ? n : n - 1, grid = new Map();
  const key = (cx, cz) => (cx + 8192) * 16384 + (cz + 8192);
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n, x0 = Math.floor(Math.min(X[i], X[j]) / cell), x1 = Math.floor(Math.max(X[i], X[j]) / cell), z0 = Math.floor(Math.min(Z[i], Z[j]) / cell), z1 = Math.floor(Math.max(Z[i], Z[j]) / cell);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = key(cx, cz); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); }
  }
  return (x, z, reach = 30) => {
    let best = Infinity;
    const x0 = Math.floor((x - reach) / cell), x1 = Math.floor((x + reach) / cell), z0 = Math.floor((z - reach) / cell), z1 = Math.floor((z + reach) / cell);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const a = grid.get(key(cx, cz)); if (!a) continue;
      for (let m = 0; m < a.length; m++) {
        const i = a[m], j = (i + 1) % n, ax = X[i], az = Z[i], bx = X[j] - ax, bz = Z[j] - az, L2 = bx * bx + bz * bz;
        let u = L2 > 0 ? ((x - ax) * bx + (z - az) * bz) / L2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = x - ax - bx * u, dz = z - az - bz * u, v = Math.sqrt(dx * dx + dz * dz) - Math.max(RW[i], RW[j]);
        if (v < best) best = v;
      }
    }
    return best;
  };
}

// [nat] Pale / dark fringes on leaf cards come from the colour stored under transparent texels (it leaks in through bilinear
// and mip filtering). Push-pull fill: every transparent or nearly transparent texel takes the colour of the nearest leaves,
// alpha is left untouched. Returns a DataTexture with the source texture's settings, or the source if it cannot be read.
export function bleedTexture(tex, cut = 56) {
  try {
    const img = tex.image, w = img.width, h = img.height; if (!w || !h) return tex;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, w, h).data, N = w * h;
    let L = { w, h, c: new Float32Array(N * 3), k: new Float32Array(N) }; const levels = [L];
    for (let i = 0; i < N; i++) if (d[i * 4 + 3] > cut) { L.k[i] = 1; L.c[i * 3] = d[i * 4]; L.c[i * 3 + 1] = d[i * 4 + 1]; L.c[i * 3 + 2] = d[i * 4 + 2]; }
    while (L.w > 1 || L.h > 1) {                                     // pull: average only the known texels
      const W2 = Math.max(1, L.w >> 1), H2 = Math.max(1, L.h >> 1), M = { w: W2, h: H2, c: new Float32Array(W2 * H2 * 3), k: new Float32Array(W2 * H2) };
      for (let y = 0; y < L.h; y++) { const y2 = Math.min(H2 - 1, y >> 1); for (let x = 0; x < L.w; x++) { const i = y * L.w + x; if (!L.k[i]) continue; const o = y2 * W2 + Math.min(W2 - 1, x >> 1); M.k[o] += 1; M.c[o * 3] += L.c[i * 3]; M.c[o * 3 + 1] += L.c[i * 3 + 1]; M.c[o * 3 + 2] += L.c[i * 3 + 2]; } }
      for (let o = 0; o < W2 * H2; o++) if (M.k[o]) { M.c[o * 3] /= M.k[o]; M.c[o * 3 + 1] /= M.k[o]; M.c[o * 3 + 2] /= M.k[o]; M.k[o] = 1; }
      levels.push(M); L = M;
    }
    for (let l = levels.length - 2; l >= 0; l--) {                   // push: unknown texels inherit from the coarser level
      const A = levels[l], B = levels[l + 1];
      for (let y = 0; y < A.h; y++) { const y2 = Math.min(B.h - 1, y >> 1); for (let x = 0; x < A.w; x++) { const i = y * A.w + x; if (A.k[i]) continue; const o = y2 * B.w + Math.min(B.w - 1, x >> 1); A.c[i * 3] = B.c[o * 3]; A.c[i * 3 + 1] = B.c[o * 3 + 1]; A.c[i * 3 + 2] = B.c[o * 3 + 2]; A.k[i] = B.k[o]; } }
    }
    const out = new Uint8Array(N * 4), C = levels[0].c;
    for (let i = 0; i < N; i++) { const a = d[i * 4 + 3]; if (a > cut) { out[i * 4] = d[i * 4]; out[i * 4 + 1] = d[i * 4 + 1]; out[i * 4 + 2] = d[i * 4 + 2]; } else { out[i * 4] = C[i * 3]; out[i * 4 + 1] = C[i * 3 + 1]; out[i * 4 + 2] = C[i * 3 + 2]; } out[i * 4 + 3] = a; }
    const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
    t.colorSpace = tex.colorSpace; t.flipY = false; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.repeat.copy(tex.repeat); t.offset.copy(tex.offset); t.channel = tex.channel;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.max(tex.anisotropy || 1, 8); t.name = (tex.name || 'tex') + ':bled'; t.needsUpdate = true;
    return t;
  } catch (e) { return tex; }
}

// [nat] closed circuits: is a world position inside the lap (the infield)? Ray-cast against the centre line of one lap.
export function makeInside(tr, step = 6) {
  if (!tr.loop) return () => false;
  const X = [], Z = []; for (let s = tr.s0; s < tr.s1; s += step) { X.push(tr.x(s)); Z.push(tr.z(s)); }
  const n = X.length;
  return (x, z) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) if ((Z[i] > z) !== (Z[j] > z) && x < (X[j] - X[i]) * (z - Z[i]) / (Z[j] - Z[i]) + X[i]) c = !c; return c; };
}

// [polishN] Alpha-coverage-preserving mip chain for an alpha-tested foliage texture (generalized from Mount Koora's
// kooraLeafMips, dress_outback.js). Box-filtered alpha averages down the chain until most of a card falls under the cut-off and a
// plant thins into dots with distance; here every level's alpha is scaled until the share of texels that pass the test matches
// the full-size texture's, so a bush or a crown keeps its body at every distance without the shader's per-pixel alpha gain on
// top (that gain amplified the noisy mips into grain: fx.solid can drop to ~0.06). Returns a clone carrying the chain (the
// source is left as it is: maps that do not opt in keep their look), or the texture itself if it cannot be read. Cached.
const COVER = new Map();
export function coverageMips(tex, cut = 0.4) {
  if (!tex || !tex.image) return tex;
  const key = tex.uuid + '|' + cut; if (COVER.has(key)) return COVER.get(key);
  const tc0 = performance.now();
  try {
    const im = tex.image, W = im.width, H = im.height; if (!W || !H) return tex;
    let base;
    if (im.data && im.data.length === W * H * 4) base = { width: W, height: H, data: im.data };
    else { if (typeof document === 'undefined') return tex; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); if (tex.flipY) { g.translate(0, H); g.scale(1, -1); }   /* [grass2] a texture loaded with flipY (the grass atlas): its chain is handed over unflipped, so the rows are turned here. Without this every map's roadside grass sampled the atlas upside down: single giant blades, cards standing on their tips */ g.drawImage(im, 0, 0); base = g.getImageData(0, 0, W, H); }
    const C = Math.round(cut * 255); let n0 = 0; for (let i = 3; i < base.data.length; i += 4) if (base.data[i] > C) n0++;
    const target = n0 / (W * H), levels = [{ width: W, height: H, data: new Uint8Array(base.data.buffer, base.data.byteOffset, base.data.length) }];
    let cur = base;
    while (cur.width > 1 || cur.height > 1) {
      const w = Math.max(1, cur.width >> 1), h = Math.max(1, cur.height >> 1), s = cur.data, sw = cur.width, sh = cur.height, d = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const x0 = Math.min(sw - 1, x * 2), x1 = Math.min(sw - 1, x * 2 + 1), y0 = Math.min(sh - 1, y * 2), y1 = Math.min(sh - 1, y * 2 + 1);
        const a = (y0 * sw + x0) * 4, b = (y0 * sw + x1) * 4, e = (y1 * sw + x0) * 4, f = (y1 * sw + x1) * 4, o = (y * w + x) * 4;
        for (let k = 0; k < 4; k++) d[o + k] = (s[a + k] + s[b + k] + s[e + k] + s[f + k] + 2) >> 2;
      }
      const hist = new Uint32Array(256); for (let i = 3; i < d.length; i += 4) hist[d[i]]++;
      const cov = (k) => { let n = 0; for (let v = 0; v < 256; v++) if (v * k > C) n += hist[v]; return n / (w * h); };
      let lo = 0.5, hi = 6; for (let it = 0; it < 18; it++) { const mid = (lo + hi) / 2; if (cov(mid) < target) lo = mid; else hi = mid; }
      const k = (lo + hi) / 2; for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, Math.round(d[i] * k));
      cur = { width: w, height: h, data: d }; levels.push(cur);
    }
    const t = new THREE.DataTexture(levels[0].data, W, H, THREE.RGBAFormat);
    t.mipmaps = levels; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.colorSpace = tex.colorSpace; t.flipY = tex.isDataTexture ? tex.flipY : false; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.repeat.copy(tex.repeat); t.offset.copy(tex.offset); t.channel = tex.channel;
    t.anisotropy = Math.max(tex.anisotropy || 1, 8); t.name = (tex.name || 'tex') + ':cover'; t.userData.cover = +target.toFixed(3); t.needsUpdate = true;
    COVER.set(key, t); COVER_STATS.n++; COVER_STATS.ms += performance.now() - tc0; return t;
  } catch (e) { return tex; }
}
export const COVER_STATS = { n: 0, ms: 0 };   // [polishN] how many textures got coverage mips this session, and the CPU time it took
