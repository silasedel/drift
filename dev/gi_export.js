// [gi] Page side of the GI bake export (loaded by tools/bake/export_scene.mjs into a dev page with the map running).
// Gathers the map's static geometry in world space for Blender Cycles:
//   terrain  : the baked height grid (CPU copy of the clipmap's heights) + its origin / cell
//   road     : the swept tarmac surface (positions, aRoad = t, s, half width), rows ia..ib
//   meshes   : every other opaque lit mesh under level.root (rails, walls, bridges, tunnels, buildings, rocks), world space
//   inst     : instanced props as one local geometry + every instance's world matrix (chunked sets: all instances, near LOD)
// plus the sun, sky and per-material albedo / coverage. Writes through window.giWrite(name, base64) (playwright exposeFunction).
import * as THREE from 'three';
import { giStaticMeshes, giSkip, giCentre } from '/src/run/lightmap.js';

const _c = document.createElement('canvas'); _c.width = _c.height = 16;
const _g = _c.getContext('2d', { willReadFrequently: true });
const meanCache = new Map();
// mean linear colour (and alpha coverage) of a texture's image, null when it cannot be read (compressed, cross-origin)
function texMean(t) {
  if (!t || !t.image) return null;
  if (meanCache.has(t.uuid)) return meanCache.get(t.uuid);
  let out = null;
  try {
    const img = t.image; if (img.width && (img instanceof HTMLImageElement || img instanceof HTMLCanvasElement || (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) || (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas))) {
      _g.clearRect(0, 0, 16, 16); _g.drawImage(img, 0, 0, 16, 16);
      const d = _g.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, a = 0, w = 0;
      const lin = (v) => Math.pow(v / 255, 2.2);
      for (let i = 0; i < 256; i++) { const al = d[i * 4 + 3] / 255; a += al; if (al > 0.3) { r += lin(d[i * 4]); g += lin(d[i * 4 + 1]); b += lin(d[i * 4 + 2]); w++; } }
      out = w ? [r / w, g / w, b / w, a / 256] : [0.3, 0.3, 0.3, a / 256];
    } else if (img.data && img.width) {   // DataTexture (rgba8)
      const d = img.data, n = img.width * img.height, st = Math.max(1, Math.floor(n / 4096)); let r = 0, g = 0, b = 0, w = 0;
      if (d.length >= n * 4) { for (let i = 0; i < n; i += st) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; w++; } const k = d instanceof Uint8Array ? 255 : 1; out = [Math.pow(r / w / k, 2.2), Math.pow(g / w / k, 2.2), Math.pow(b / w / k, 2.2), 1]; }
    }
  } catch (e) { out = null; }
  meanCache.set(t.uuid, out); return out;
}
function matInfo(m) {
  const c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.5, 0.5, 0.5];
  const tm = texMean(m.map);
  // a texture that cannot be read (compressed, atlas in a worker) counts as a mid-dark surface, not as its white tint
  let alb = tm ? [c[0] * tm[0], c[1] * tm[1], c[2] * tm[2]] : m.map ? c.map((v) => v * 0.3) : c.slice();
  if (m.metalness > 0.5) alb = alb.map((v) => v * 0.4);   // metals: little diffuse bounce
  const cover = m.alphaTest > 0 ? Math.min(1, Math.max(0.2, tm ? tm[3] * 1.15 : 0.55)) : 1;
  const em = m.emissive ? (m.emissive.r + m.emissive.g + m.emissive.b) / 3 * (m.emissiveIntensity ?? 1) : 0;
  return { alb: alb.map((v) => Math.min(0.9, Math.max(0.01, v))), cover, em };
}
export async function exportScene(opts = {}) {
  const g = window.__game, L = g.level, tr = L.track, T = L.terrain, road = L.road, def = L.def;
  L.root.updateMatrixWorld(true);
  const chunks = [];  // { name, buf }
  let bytes = 0;
  const put = (name, arr) => { chunks.push({ name, arr }); bytes += arr.byteLength; return name; };
  const H = { map: def.id, v: 1, made: new Date().toISOString() };
  // ---- light
  const e = L.env;
  H.sun = { dir: e.sunDir.toArray(), color: L.sun.color.toArray(), intensity: L.sun.intensity };
  H.hemi = { sky: L.hemi.color.toArray(), ground: L.hemi.groundColor.toArray(), intensity: L.hemi.intensity };
  H.envIntensity = L.scene.environmentIntensity;
  H.night = !!def.night; H.sea = def.biome && def.biome.sea ? def.biome.sea.level : null;
  H.bounds = tr.bounds;
  // ---- terrain heights
  if (T && T.heights && !opts.staticsOnly) {   // [gi2] staticsOnly: the static meshes alone (another tier's versions, for pack.py)
    H.terrain = { ox: T.ox, oz: T.oz, cell: T.cell, nx: T.nx, nz: T.nz, baseY: T.baseY, heights: put('terrain_h', T.heights) };
    // albedo hints: the map's palette (the shader mixes photo layers by slope / height; a slope rule is enough for bounce)
    const P = T.biome && T.biome.pal || {}, col = (v, d) => { try { const c = new THREE.Color(v ?? d); return [c.r, c.g, c.b]; } catch (er) { return null; } };
    H.terrain.pal = { ground: col(P.grnd1, 0x556b3a), rock: col(P.rock1, 0x777066), cover: col(P.cover, 0xffffff) };
    const lc = T.uniforms && T.uniforms.uLC && T.uniforms.uLC.value;   // [tg] the photo layers' mean colours, when the layered ground is on
    if (lc) H.terrain.layerMean = lc.map((v) => [v.x, v.y, v.z]);
  }
  // ---- road surface
  const roadMeshes = new Set();
  if (road && !opts.staticsOnly) {
    let surf = null; road.group.traverse((o) => { if (o.isMesh && o.geometry.attributes.aRoad && !surf) surf = o; });
    if (surf) {
      roadMeshes.add(surf);
      const G = surf.geometry; const pos = G.attributes.position.array, rd = G.attributes.aRoad.array;
      H.road = { ia: road.ia, ib: road.ib, ds: tr.ds, loop: !!road.loop, lapLength: road.lapLength || 0, cols: 7, rows: road.ib - road.ia + 1,
        kq: road.loop ? Math.max(1, Math.round(road.lapLength / 12)) * 12 / road.lapLength : 1,
        pos: put('road_pos', new Float32Array(pos)), aRoad: put('road_ar', new Float32Array(rd)), idx: put('road_idx', new Uint32Array(G.index.array)) };
      const m = surf.material; H.road.alb = matInfo(m).alb;
    }
  }
  // ---- static meshes and instanced sets
  const mats = []; const matIdx = new Map();
  const mi = (m) => { if (matIdx.has(m)) return matIdx.get(m); const k = mats.length; mats.push({ name: m.name || m.type, ...matInfo(m), side: m.side }); matIdx.set(m, k); return k; };
  const meshes = [], insts = [];
  const chunkedSeen = new Set();
  const instSets = new Map(); for (const S of L.instSets || []) instSets.set('kit:' + S.name, S);
  let skipped = 0, nMesh = 0, nInst = 0, triS = 0, triI = 0;
  const geoKey = new Map();
  L.root.traverse((o) => {
    if (!o.isMesh || roadMeshes.has(o)) return;
    if (o === (T && T.mesh)) return;
    // invisible in the main view (probe-only stand-ins, hidden far bands)
    let v = true; for (let p = o; p; p = p.parent) if (p.visible === false && !(p.userData && p.userData.chunked)) { v = false; break; }
    if (o.userData && o.userData.probeOnly) return;
    if (!o.isInstancedMesh || opts.staticsOnly) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (giSkip(o)) { skipped++; return; }
    const G = o.geometry; if (!G || !G.attributes.position) return;
    if (G.attributes.position.isInterleavedBufferAttribute) { skipped++; return; }
    if (o.isSkinnedMesh) return;
    const idx = G.index ? G.index.array : null, np = G.attributes.position.count;
    const ntri = (idx ? idx.length : np) / 3;
    if (o.isInstancedMesh) {
      const grp = o.parent && o.parent.name, S = o.userData && o.userData.chunked ? instSets.get(grp) : null;
      let mats16;
      if (S) {
        // chunked set: the group holds near / far / probe bands per part; take the near band (first of its geometry) with all instances
        if (chunkedSeen.has(o.uuid)) return; chunkedSeen.add(o.uuid);
        // near band: with a far version, the near meshes carry userData.noProbe (dress_kit.js instProp); otherwise every band is near
        const sib = o.parent.children.filter((c) => c.isInstancedMesh && !(c.userData && c.userData.probeOnly));
        const anyNear = sib.some((c) => c.userData && c.userData.noProbe);
        if (anyNear && !(o.userData && o.userData.noProbe)) return;
        mats16 = new Float32Array(S.MS.subarray(0, S.n * 16));
        const pm = o.parent.matrixWorld; if (!pm.equals(new THREE.Matrix4())) { const M = new THREE.Matrix4(); for (let i = 0; i < S.n; i++) { M.fromArray(mats16, i * 16).premultiply(o.matrixWorld); M.toArray(mats16, i * 16); } }
      } else {
        if (!v) return;
        const n = o.count; if (!n) return;
        mats16 = new Float32Array(n * 16); const M = new THREE.Matrix4();
        for (let i = 0; i < n; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); M.toArray(mats16, i * 16); }
      }
      let gk = geoKey.get(G.uuid);
      if (gk === undefined) { gk = geoKey.size; geoKey.set(G.uuid, gk); put('g' + gk + '_p', new Float32Array(G.attributes.position.array)); if (idx) put('g' + gk + '_i', new Uint32Array(idx)); }
      insts.push({ name: (o.name || grp || 'inst'), geo: 'g' + gk, idx: !!idx, mat: mi(m), n: mats16.length / 16, xf: put('inst' + insts.length, mats16), tris: ntri });
      nInst += mats16.length / 16; triI += ntri * mats16.length / 16;
    }
  });
  // static meshes: the shared list (lightmap.js giStaticMeshes) so the game finds each one's baked vertices again
  giStaticMeshes(L).forEach((o, k) => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material, G = o.geometry, np = G.attributes.position.count, idx = G.index ? G.index.array : null;
    const P = G.attributes.position, wp = new Float32Array(np * 3), V3 = new THREE.Vector3();
    for (let i = 0; i < np; i++) { V3.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); wp[i * 3] = V3.x; wp[i * 3 + 1] = V3.y; wp[i * 3 + 2] = V3.z; }
    let nk = null; const N = G.attributes.normal;
    if (N && N.itemSize === 3 && !N.isInterleavedBufferAttribute) { const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), wn = new Float32Array(np * 3); for (let i = 0; i < np; i++) { V3.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); wn[i * 3] = V3.x; wn[i * 3 + 1] = V3.y; wn[i * 3 + 2] = V3.z; } nk = put('m' + k + '_n', wn); }
    meshes.push({ name: o.name || (o.parent && o.parent.name) || 'mesh', mat: mi(m), np, c: giCentre(o).toArray(), p: put('m' + k + '_p', wp), n: nk, i: idx ? put('m' + k + '_i', new Uint32Array(idx)) : null, side: m.side, groups: G.groups && G.groups.length > 1 ? G.groups.length : 0 });
    nMesh++; triS += (idx ? idx.length : np) / 3;
  });
  H.mats = mats; H.meshes = meshes; H.insts = insts;
  H.stats = { meshes: nMesh, instances: nInst, trisStatic: Math.round(triS), trisInst: Math.round(triI), skipped, MB: +(bytes / 1e6).toFixed(1) };
  // ---- pack: header + one binary with every chunk 4-byte aligned
  let off = 0; const table = {};
  for (const c of chunks) { table[c.name] = { off, len: c.arr.byteLength, type: c.arr.constructor.name }; off += Math.ceil(c.arr.byteLength / 4) * 4; }
  H.chunks = table; H.binBytes = off;
  const bin = new Uint8Array(off);
  for (const c of chunks) bin.set(new Uint8Array(c.arr.buffer, c.arr.byteOffset, c.arr.byteLength), table[c.name].off);
  // ship in 8 MB base64 pieces
  const B = 8 << 20; let parts = 0;
  for (let p = 0; p < bin.length; p += B) {
    const sub = bin.subarray(p, Math.min(bin.length, p + B)); let s = '';
    for (let i = 0; i < sub.length; i += 0x8000) s += String.fromCharCode.apply(null, sub.subarray(i, i + 0x8000));
    await window.giWrite('scene.bin', btoa(s), p === 0); parts++;
  }
  await window.giWrite('scene.json', btoa(unescape(encodeURIComponent(JSON.stringify(H)))), true);
  return H.stats;
}
