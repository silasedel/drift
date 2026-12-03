import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Simplex, RNG, clamp, lerp, smoothstep } from '../core/noise.js';
import { glowTexture, detailTexture, stripeTexture } from '../core/textures.js';
import { triplanarMaterial, applyTriplanar } from '../core/materials.js';

export { THREE, Simplex, RNG, clamp, lerp, smoothstep };

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

// ============ Geometry batching ============
// Collect many small geometries with per-vertex colour and merge them into few draw calls.
export class GeoBatch {
  constructor() { this.groups = new Map(); }
  // geo: BufferGeometry (will be cloned & transformed). color: THREE.Color|number|function(pos, normal)->Color
  add(geo, { pos = null, rot = null, quat = null, scale = null, matrix = null, color = 0xffffff, key = 'default', jitter = 0, rng = null } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    const keep = color === 'vertex' && g.attributes.color ? g.attributes.color.array.slice() : null;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (matrix) g.applyMatrix4(matrix);
    else {
      _q.identity();
      if (quat) _q.copy(quat);
      else if (rot) _q.setFromEuler(rot instanceof THREE.Euler ? rot : new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0));
      if (typeof scale === 'number') _s.setScalar(scale); else if (scale) _s.set(scale[0] ?? scale.x, scale[1] ?? scale.y, scale[2] ?? scale.z); else _s.set(1, 1, 1);
      if (pos) _p.set(pos[0] ?? pos.x, pos[1] ?? pos.y, pos[2] ?? pos.z); else _p.set(0, 0, 0);
      _m.compose(_p, _q, _s); g.applyMatrix4(_m);
    }
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    const P = g.attributes.position, N = g.attributes.normal;
    const pv = new THREE.Vector3(), nv = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (keep) _c.setRGB(keep[i * 3], keep[i * 3 + 1], keep[i * 3 + 2]);
      else if (typeof color === 'function') { pv.fromBufferAttribute(P, i); nv.fromBufferAttribute(N, i); _c.copy(color(pv, nv)); }
      else _c.set(color);
      if (jitter && rng) { const j = 1 + (rng.next() - 0.5) * jitter; _c.multiplyScalar(j); }
      cols[i * 3] = _c.r; cols[i * 3 + 1] = _c.g; cols[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    if (!this.groups.has(key)) this.groups.set(key, []);
    this.groups.get(key).push(g);
    return g;
  }
  // materials: {key: Material}. Returns array of meshes added to parent.
  build(parent, materials = {}) {
    const out = [];
    for (const [key, list] of this.groups) {
      // split into chunks of ~400k verts to keep buffers reasonable
      let chunk = [], count = 0;
      const flush = () => {
        if (!chunk.length) return;
        const merged = mergeGeometries(chunk, false);
        merged.computeBoundingSphere(); merged.computeBoundingBox();
        const mat = materials[key] || materials.default || defaultMaterial();
        const mesh = new THREE.Mesh(merged, mat);
        mesh.matrixAutoUpdate = false; mesh.updateMatrix();
        parent.add(mesh); out.push(mesh);
        chunk = []; count = 0;
      };
      for (const g of list) { chunk.push(g); count += g.attributes.position.count; if (count > 400000) flush(); }
      flush();
    }
    this.groups.clear();
    return out;
  }
}

let _defMat = null;
export function defaultMaterial() {
  if (!_defMat) _defMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, flatShading: false });
  return _defMat;
}
export function stdMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, ...opts });
  return m;
}
// Triplanar, normal-mapped detail material. kind: terrain | snowfield | desert | rock | stone | metal | concrete
export function detailMaterial(opts = {}, repeat = 0.02, kind = 'terrain') {
  return triplanarMaterial(kind, opts);
}
export { triplanarMaterial, applyTriplanar };

// ============ Primitive builders ============

// Displaced rock blob
export function rockGeometry(rng, radius = 10, detail = 2, amp = 0.35, squash = [1, 1, 1]) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const n = new Simplex(rng.int(1, 99999));
  const P = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const d = v.clone().normalize();
    const k = 1 + amp * n.fbm3(d.x * 1.7, d.y * 1.7, d.z * 1.7, 4);
    v.multiplyScalar(k); v.x *= squash[0]; v.y *= squash[1]; v.z *= squash[2];
    P.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Floating island: flat-ish grassy top, jagged inverted cone underside.
export function islandGeometry(rng, radius = 80, depth = 140, topColor = 0x5f8a3a, rockColor = 0x6b5f58, opts = {}) {
  const segs = opts.segs ?? Math.max(24, Math.min(56, Math.round(radius / 3.2)));
  const T = opts.topRings ?? 6;          // rings across the grassy top
  const U = opts.rings ?? 12;            // rings down the rocky underside
  const n = new Simplex(rng.int(1, 99999));
  const pos = [], col = [];
  const top = new THREE.Color(topColor), rock = new THREE.Color(rockColor), dark = new THREE.Color(rockColor).multiplyScalar(0.5);
  const dirt = new THREE.Color(rockColor).lerp(new THREE.Color(0x6a5236), 0.6);
  const edgeNoise = (a) => 1 + 0.2 * n.noise2(Math.cos(a) * 1.3, Math.sin(a) * 1.3) + 0.08 * n.noise2(Math.cos(a) * 4, Math.sin(a) * 4) + 0.03 * n.noise2(Math.cos(a) * 11, Math.sin(a) * 11);
  const hill = (x, z) => n.fbm2(x / (radius * 0.6), z / (radius * 0.6), 3) * radius * 0.06;
  const rows = []; const kinds = [];
  // top surface
  for (let r = 0; r <= T; r++) {
    const t = r / T; const row = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2; const e = edgeNoise(a);
      const rad = radius * e * t;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const y = 3 + hill(x, z) * (1 - t * t) - t * t * 1.5;
      row.push(new THREE.Vector3(x, y, z));
    }
    rows.push(row); kinds.push(r === T ? 'rim' : 'top');
  }
  // lip and underside
  for (let r = 1; r <= U; r++) {
    const u = r / U; const row = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2; const e = edgeNoise(a);
      const jag = 0.82 + 0.36 * (n.noise2(a * 2.3, u * 5) * 0.5 + 0.5);
      const ledge = 1 + 0.08 * Math.sin(u * 18 + n.noise2(a, u) * 2);
      const rad = r === 1 ? radius * e * 1.01 : radius * e * Math.pow(1 - u, 1.15) * jag * ledge + (u > 0.99 ? 0 : 1.5);
      const y = r === 1 ? -4 - Math.abs(n.noise2(Math.cos(a) * 3, Math.sin(a) * 3)) * 4 : -depth * Math.pow(u, 0.9) * (0.88 + 0.24 * n.noise2(Math.cos(a), Math.sin(a) + u * 3));
      row.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
    rows.push(row); kinds.push('under');
  }
  const push = (v, c) => { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); };
  const colorFor = (ri, v) => {
    const k = kinds[ri];
    if (k === 'top') {
      const m = n.noise2(v.x * 0.03, v.z * 0.03) * 0.5 + 0.5, m2 = n.noise2(v.x * 0.11 + 9, v.z * 0.11) * 0.5 + 0.5;
      return top.clone().multiplyScalar(0.78 + m * 0.32 + m2 * 0.12).lerp(dirt, Math.max(0, (Math.hypot(v.x, v.z) / radius - 0.82) * 2.5));
    }
    if (k === 'rim') return dirt.clone();
    const u = (ri - T) / U;
    _c.copy(rock).lerp(dark, u * 0.85);
    _c.multiplyScalar(0.8 + 0.4 * (n.noise2(v.x * 0.04, v.y * 0.04) * 0.5 + 0.5));
    return _c.clone();
  };
  for (let r = 0; r < rows.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const s2 = (s + 1) % segs;
      const a = rows[r][s], b = rows[r][s2], c = rows[r + 1][s], d = rows[r + 1][s2];
      const ca = colorFor(r, a), cb = colorFor(r, b), cc = colorFor(r + 1, c), cd = colorFor(r + 1, d);
      if (r === 0) { push(a, ca); push(d, cd); push(c, cc); }
      else { push(a, ca); push(b, cb); push(c, cc); push(b, cb); push(d, cd); push(c, cc); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // smooth the normals of the grassy top (shared positions) for a softer look
  const merged = mergeVertices(g.deleteAttribute('normal') && g, 0.01);
  merged.computeVertexNormals();
  return merged;
}

// Semicircular arch (bridge/aqueduct element). Returns geometry spanning X, standing on y=0, depth along Z.
export function archGeometry(span = 40, height = 50, thickness = 8, depth = 10, opts = {}) {
  const hw = span / 2 + thickness;
  const sh = new THREE.Shape();
  sh.moveTo(-hw, 0); sh.lineTo(-span / 2, 0);
  const springY = Math.max(0, height - span / 2 - thickness);
  sh.lineTo(-span / 2, springY);
  sh.absarc(0, springY, span / 2, Math.PI, 0, true);
  sh.lineTo(span / 2, 0); sh.lineTo(hw, 0); sh.lineTo(hw, height); sh.lineTo(-hw, height); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: opts.curveSegments ?? 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

// A row of arches (viaduct). Returns {geometry, colliders:[{type:'box',...}]}, centered at origin along X.
export function viaductGeometry(count = 5, span = 40, pierW = 10, height = 80, deck = 8, depth = 14, tiers = 1) {
  const geos = [];
  const total = count * (span + pierW) + pierW;
  const boxes = [];
  for (let t = 0; t < tiers; t++) {
    const th = height / tiers;
    const y0 = t * th;
    for (let i = 0; i < count; i++) {
      const cx = -total / 2 + pierW + span / 2 + i * (span + pierW);
      const a = archGeometry(span, th, pierW / 2, depth - t * 1.5, {});
      a.translate(cx, y0, 0);
      geos.push(a);
    }
  }
  const deckG = new THREE.BoxGeometry(total, deck, depth + 2);
  deckG.translate(0, height + deck / 2, 0);
  geos.push(deckG);
  // piers colliders
  for (let i = 0; i <= count; i++) {
    const px = -total / 2 + pierW / 2 + i * (span + pierW);
    boxes.push({ x: px, y: height / 2, z: 0, hx: pierW / 2 + 1, hy: height / 2, hz: depth / 2 });
  }
  // deck + arch tops collider
  boxes.push({ x: 0, y: height + deck / 2 - 6, z: 0, hx: total / 2, hy: deck / 2 + 6, hz: depth / 2 + 1 });
  const merged = mergeGeometries(geos.map((g) => g.index ? g.toNonIndexed() : g).map(stripExtra), false);
  return { geometry: merged, boxes, length: total };
}
function stripExtra(g) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }

// Gothic spire: square shaft + pinnacles + pointed cone
export function spireGeometry(rng, height = 120, width = 14) {
  const geos = [];
  let y = 0, w = width;
  const levels = rng.int(3, 5);
  for (let i = 0; i < levels; i++) {
    const h = (height * 0.7) / levels * rng.range(0.8, 1.2);
    const b = new THREE.BoxGeometry(w, h, w); b.translate(0, y + h / 2, 0); geos.push(b);
    // corner pinnacles
    if (i < levels - 1) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const p = new THREE.ConeGeometry(w * 0.12, h * 0.5, 4); p.rotateY(Math.PI / 4);
      p.translate(sx * w * 0.48, y + h + h * 0.22, sz * w * 0.48); geos.push(p);
    }
    // window slits as recesses (just darker banding achieved via colour later)
    y += h; w *= rng.range(0.68, 0.82);
  }
  const cone = new THREE.ConeGeometry(w * 0.75, height * 0.3, 4); cone.rotateY(Math.PI / 4); cone.translate(0, y + height * 0.15, 0); geos.push(cone);
  return mergeGeometries(geos.map((g) => stripExtra(g.toNonIndexed())), false);
}

export function coniferGeometry(h = 18, r = 5) {
  const geos = [];
  const trunk = new THREE.CylinderGeometry(r * 0.12, r * 0.15, h * 0.25, 5); trunk.translate(0, h * 0.12, 0); geos.push(trunk);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.ConeGeometry(r * (1 - i * 0.25), h * 0.45, 7); c.translate(0, h * 0.3 + i * h * 0.22, 0); geos.push(c);
  }
  return mergeGeometries(geos.map((g) => stripExtra(g.toNonIndexed())), false);
}
export function broadleafGeometry(h = 14, r = 7, rng = new RNG(1)) {
  const geos = [];
  const trunk = new THREE.CylinderGeometry(r * 0.1, r * 0.16, h * 0.5, 5); trunk.translate(0, h * 0.25, 0); geos.push(trunk);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.IcosahedronGeometry(r * rng.range(0.55, 0.8), 0);
    b.translate(rng.range(-r * 0.4, r * 0.4), h * 0.55 + rng.range(0, h * 0.3), rng.range(-r * 0.4, r * 0.4)); geos.push(b);
  }
  return mergeGeometries(geos.map((g) => stripExtra(g.toNonIndexed())), false);
}

// ============ Terrain ============
// heightFn(x,z) → y; colorFn(x,y,z,slope) → THREE.Color. Builds chunked meshes for culling.
export function buildTerrain(parent, { size = 8000, res = 256, chunks = 4, heightFn, colorFn, material, center = [0, 0] }) {
  const meshes = [];
  const per = Math.floor(res / chunks);
  const step = size / res;
  const x0 = center[0] - size / 2, z0 = center[1] - size / 2;
  const mat = material || detailMaterial({}, 0.015);
  const c = new THREE.Color();
  for (let cz = 0; cz < chunks; cz++) for (let cx = 0; cx < chunks; cx++) {
    const vx = per + 1, vz = per + 1;
    const positions = new Float32Array(vx * vz * 3), colors = new Float32Array(vx * vz * 3), normals = new Float32Array(vx * vz * 3);
    for (let j = 0; j < vz; j++) for (let i = 0; i < vx; i++) {
      const x = x0 + (cx * per + i) * step, z = z0 + (cz * per + j) * step;
      const y = heightFn(x, z);
      const k = (j * vx + i) * 3;
      positions[k] = x; positions[k + 1] = y; positions[k + 2] = z;
      const e = step * 0.5;
      const nx = heightFn(x - e, z) - heightFn(x + e, z), nz = heightFn(x, z - e) - heightFn(x, z + e);
      const nl = Math.hypot(nx, 2 * e, nz);
      normals[k] = nx / nl; normals[k + 1] = (2 * e) / nl; normals[k + 2] = nz / nl;
      const slope = 1 - normals[k + 1];
      c.copy(colorFn(x, y, z, slope));
      colors[k] = c.r; colors[k + 1] = c.g; colors[k + 2] = c.b;
    }
    const idx = [];
    for (let j = 0; j < vz - 1; j++) for (let i = 0; i < vx - 1; i++) {
      const a = j * vx + i, b = a + 1, d = a + vx, e2 = d + 1;
      idx.push(a, d, b, b, d, e2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setIndex(idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    parent.add(m); meshes.push(m);
  }
  return meshes;
}

// ============ Instanced scatter ============
export function scatterInstanced(parent, geometry, material, transforms) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  transforms.forEach((t, i) => {
    p.set(t.x, t.y, t.z); e.set(t.rx || 0, t.ry || 0, t.rz || 0); q.setFromEuler(e);
    if (typeof t.s === 'number') s.setScalar(t.s); else s.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    m.compose(p, q, s); mesh.setMatrixAt(i, m);
    if (t.color !== undefined) mesh.setColorAt(i, _c.set(t.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  parent.add(mesh);
  return mesh;
}

// ============ Waterfall ============
const waterfallMats = new Map();
export function waterfallMaterial(color = 0xdff4ff) {
  const key = String(color);
  if (waterfallMats.has(key)) return waterfallMats.get(key);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } }]),
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      varying vec2 vUv;
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float y = vUv.y;
        float s = n(vec2(vUv.x*14.0, y*3.0 + uTime*2.6)) * 0.6 + n(vec2(vUv.x*40.0, y*9.0 + uTime*4.0))*0.4;
        float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float fade = smoothstep(0.0, 0.35, y) * smoothstep(1.0, 0.97, y);
        float a = edge * fade * (0.35 + 0.65*s);
        vec3 col = uColor * (0.85 + s*0.5);
        gl_FragColor = vec4(col, a * 0.85);
        #include <fog_fragment>
      }`,
  });
  waterfallMats.set(key, mat);
  return mat;
}
export function waterfallMesh(width, height, color) {
  const g = new THREE.PlaneGeometry(width, height, 1, 8);
  g.translate(0, -height / 2, 0);
  // curve outwards at the top
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); const t = -y / height; P.setZ(i, Math.sin(Math.min(t, 0.15) / 0.15 * Math.PI / 2) * width * 0.25 * (1 - t * 0.5)); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, waterfallMaterial(color));
  m.renderOrder = 4;
  return m;
}
export function tickWaterfalls(t) { for (const m of waterfallMats.values()) m.uniforms.uTime.value = t; }

// ============ Gameplay set pieces ============

const beamMat = () => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(0x46e6ff) }, uTime: { value: 0 }, uIntensity: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `uniform vec3 uColor; uniform float uTime, uIntensity; varying vec2 vUv;
    void main(){ float e = pow(1.0 - abs(vUv.x*2.0-1.0), 2.0);
      float p = 0.75 + 0.25*sin(vUv.y*60.0 - uTime*12.0);
      float f = smoothstep(1.0, 0.6, vUv.y) * smoothstep(0.0, 0.02, vUv.y);
      gl_FragColor = vec4(uColor * e * p * f * uIntensity * 2.0, 1.0); }`,
});

// Relay tower: dormant until activated. Ring the player flies through is at `ringY` above base.
export function buildRelay(opts = {}) {
  const group = new THREE.Group();
  const ringY = opts.ringY ?? 70, ringR = opts.ringR ?? 24;
  const stone = new THREE.MeshStandardMaterial({ color: opts.stone ?? 0x3b3f4a, roughness: 0.8, metalness: 0.3 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.45, metalness: 0.85 });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x334, emissive: 0xff5a2a, emissiveIntensity: 1.5, roughness: 0.3 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x223, emissive: 0xff5a2a, emissiveIntensity: 0.8, roughness: 0.4, metalness: 0.6 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(16, 22, 10, 8), stone); base.position.y = 5; group.add(base);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(4, 7, ringY - ringR - 4, 8), stone); pillar.position.y = (ringY - ringR - 4) / 2 + 8; group.add(pillar);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2, ringY * 0.55, 10), metal);
    fin.position.set(Math.cos(i * Math.PI / 2) * 8, ringY * 0.28, Math.sin(i * Math.PI / 2) * 8);
    fin.rotation.y = -i * Math.PI / 2; group.add(fin);
  }
  const cradle = new THREE.Mesh(new THREE.TorusGeometry(ringR + 3, 2.2, 8, 40, Math.PI), metal);
  cradle.position.y = ringY; cradle.rotation.z = Math.PI; group.add(cradle);
  const ringPivot = new THREE.Group(); ringPivot.position.y = ringY; group.add(ringPivot);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 1.4, 10, 64), ringMat); ringPivot.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(ringR * 0.72, 0.8, 8, 48), ringMat); ringPivot.add(ring2);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(4.5, 0), coreMat); core.position.y = ringY; group.add(core);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff6a3a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.setScalar(40); glow.position.y = ringY; group.add(glow);
  const bm = beamMat();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 2400, 16, 1, true), bm);
  beam.position.y = ringY + 1200; beam.visible = false; beam.frustumCulled = false; group.add(beam);
  const beamOuter = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 2400, 16, 1, true), bm);
  beamOuter.position.y = ringY + 1200; beamOuter.visible = false; beamOuter.frustumCulled = false; group.add(beamOuter);
  if (opts.yaw) group.rotation.y = opts.yaw;

  const state = { active: false, t: 0, pulse: 0 };
  const cyan = new THREE.Color(0x46e6ff), orange = new THREE.Color(0xff5a2a);
  return {
    group, ringY, ringR, ringPivot,
    setActive(on, instant = false) {
      state.active = on; state.pulse = instant ? 0 : 1;
      const c = on ? cyan : orange;
      coreMat.emissive.copy(c); ringMat.emissive.copy(c); glow.material.color.copy(c);
      beam.visible = beamOuter.visible = on;
      ringMat.emissiveIntensity = on ? 2.4 : 0.8;
      if (on) bm.uniforms.uIntensity.value = instant ? 1 : 0;
    },
    update(dt, t) {
      ringPivot.rotation.y += dt * (state.active ? 1.6 : 0.25);
      ring2.rotation.x += dt * (state.active ? 2.2 : 0.3);
      core.rotation.y += dt * 0.8;
      core.position.y = ringY + Math.sin(t * 1.5) * 1.2;
      bm.uniforms.uTime.value = t;
      if (state.active) {
        bm.uniforms.uIntensity.value = Math.min(1, bm.uniforms.uIntensity.value + dt * 0.8);
        if (state.pulse > 0) { state.pulse -= dt * 0.7; glow.scale.setScalar(40 + Math.max(0, state.pulse) * 160); }
      } else {
        glow.scale.setScalar(36 + Math.sin(t * 2.5) * 6);
      }
    },
  };
}

// Drift gate: large portal ring with swirling membrane
export function buildGate(opts = {}) {
  const R = opts.radius ?? 60;
  const group = new THREE.Group();
  const color = new THREE.Color(opts.color ?? 0x46e6ff);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1d2129, roughness: 0.4, metalness: 0.85 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x111, emissive: color, emissiveIntensity: 2.5 });
  const frame = new THREE.Mesh(new THREE.TorusGeometry(R, 5, 12, 72), frameMat); group.add(frame);
  const strip = new THREE.Mesh(new THREE.TorusGeometry(R - 4.6, 0.9, 6, 72), lightMat); group.add(strip);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(9, 14, 12), frameMat);
    b.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); b.rotation.z = a; group.add(b);
    const l = new THREE.Mesh(new THREE.BoxGeometry(2, 6, 12.4), lightMat);
    l.position.set(Math.cos(a) * (R + 4.6), Math.sin(a) * (R + 4.6), 0); l.rotation.z = a; group.add(l);
  }
  const memU = { uTime: { value: 0 }, uColor: { value: color.clone() }, uOpen: { value: 1 } };
  const mem = new THREE.Mesh(new THREE.CircleGeometry(R - 5, 64), new THREE.ShaderMaterial({
    uniforms: memU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `uniform float uTime, uOpen; uniform vec3 uColor; varying vec2 vUv;
      void main(){ vec2 c = vUv-0.5; float r = length(c)*2.0; float a = atan(c.y,c.x);
        float sw = sin(a*6.0 + r*10.0 - uTime*3.0)*0.5+0.5;
        float rings = sin(r*30.0 - uTime*6.0)*0.5+0.5;
        float edge = smoothstep(0.6, 1.0, r);
        float v = (sw*0.5 + rings*0.3)*mix(0.25,1.0,edge) + edge*0.8;
        vec3 col = mix(uColor, vec3(1.0), pow(edge,4.0)*0.6);
        gl_FragColor = vec4(col * v * 0.7 * uOpen, 1.0); }`,
  }));
  group.add(mem);
  // base pylons downward if requested
  if (opts.pylon) {
    const py = new THREE.Mesh(new THREE.CylinderGeometry(6, 12, opts.pylon, 8), frameMat);
    py.position.y = -R - opts.pylon / 2; group.add(py);
  }
  // label sprite
  if (opts.label) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
    const g = c.getContext('2d');
    g.font = '700 82px Orbitron, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#' + color.getHexString(); g.shadowBlur = 24; g.fillStyle = '#ffffff';
    g.fillText(opts.label, 512, 80);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.8, R * 1.8 * 160 / 1024), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    sp.position.y = R + 22; group.add(sp);
    group.userData.label = sp;
  }
  group.position.set(...(opts.pos ? [opts.pos.x, opts.pos.y, opts.pos.z] : [0, 0, 0]));
  group.rotation.y = opts.yaw ?? 0;
  return {
    group, radius: R, color,
    setLocked(locked) {
      const c = locked ? new THREE.Color(0xff3344) : color;
      lightMat.emissive.copy(c); memU.uColor.value.copy(c); memU.uOpen.value = locked ? 0.35 : 1;
    },
    update(dt, t) { memU.uTime.value = t; strip.rotation.z += dt * 0.2; },
  };
}

// Race checkpoint ring
export function buildCheckpoint(radius = 30) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x46e6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.1, 8, 64), mat); group.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.9, 0.35, 6, 64), mat); group.add(inner);
  const chev = [];
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.5, 6, 3), mat);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    c.position.set(Math.cos(a) * (radius + 6), Math.sin(a) * (radius + 6), 0);
    c.rotation.z = a + Math.PI / 2; group.add(c); chev.push(c);
  }
  return { group, mat, ring, radius };
}

// Instanced field of collectible shards
export class ShardField {
  constructor(parent, positions, color = 0x7af6ff) {
    this.positions = positions.map((p) => p.clone());
    this.alive = positions.map(() => true);
    const geo = new THREE.OctahedronGeometry(2.6, 0); geo.scale(0.7, 1.4, 0.7);
    this.mat = new THREE.MeshStandardMaterial({ color: 0x0b2a35, emissive: color, emissiveIntensity: 2.6, roughness: 0.2, metalness: 0.5 });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, Math.max(1, positions.length));
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    this.glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 });
    this.glows = new THREE.Group(); parent.add(this.glows);
    this.sprites = positions.map((p) => { const s = new THREE.Sprite(this.glowMat); s.position.copy(p); s.scale.setScalar(16); this.glows.add(s); return s; });
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._s = new THREE.Vector3(1, 1, 1);
    if (!positions.length) this.mesh.count = 0;
  }
  setAlive(i, a) { this.alive[i] = a; this.sprites[i].visible = a; }
  update(t) {
    for (let i = 0; i < this.positions.length; i++) {
      const p = this.positions[i];
      if (!this.alive[i]) { this._m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this._m); continue; }
      this._e.set(0, t * 1.6 + i, 0.3); this._q.setFromEuler(this._e);
      _p.set(p.x, p.y + Math.sin(t * 2 + i) * 1.2, p.z);
      this._m.compose(_p, this._q, this._s); this.mesh.setMatrixAt(i, this._m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Utility: sample a smooth path and return Vector3s
export function curvePoints(points, samples) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => p.clone ? p.clone() : new THREE.Vector3(...p)), false, 'centripetal');
  return c.getSpacedPoints(samples);
}

export { mergeGeometries, mergeVertices };
