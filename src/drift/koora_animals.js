// [koora2] Mount Koora's animals, moving. The user: "rig them and have them slowly moving or walking ... in realistic positions:
// the koala was just sitting in the middle of the tree ... they'd be hugging the tree or slowly crawling along a branch".
// The two models are static scans (no rig), so they move by a cheap procedural skeleton in the vertex shader, by body region:
//   kangaroo (props/roo.glb, 1.25 m crouched, head +Z): mobs on open grassy flats away from the track. Grazing: the body pitched
//     forward over the hind feet, forepaws to the grass, the head dipping to feed and coming up to look round (yaw), the tail
//     swaying; resting: settled low on its folded legs in the shade of a gum, breathing, a head turn now and then; hopping: one or two
//     crossing a flat in slow bounds (the path driven on the CPU, the body pitch / tuck in the shader).
//   koala (props/koala.glb, 0.72 m, arms forward, head +Z): hugging a gum's trunk 3-6 m up, chest to the bark, arms round it,
//     climbing a few centimetres now and then (an inch-worm hitch on the CPU) and turning its head slowly to look about.
// One InstancedMesh per mob / tree group (one draw), the phase per instance; the CPU work (hops, climbs) runs only within 260 m of
// the camera, and a group out of range is hidden. No colliders: everything is beyond the barriers and the run-off.
import * as THREE from 'three';
import { chainCompile } from '../run/atmos.js';
import { NAT } from '../run/scatter.js';

// object space: y up, z forward (head), x left-right. aA = (phase, mode, rate, size); mode 0 graze, 1 rest, 2 hop, 3 koala
const ANIM_GLSL = /* glsl */`
  attribute vec4 aA;
  uniform float uKT;
  mat3 rX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  mat3 rY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
  mat3 rZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
  float kSm(float a, float b, float x) { return smoothstep(a, b, x); }
  // deform p (and n): the head / neck, the tail, the body
  void kAnim(inout vec3 p, inout vec3 n) {
    float t = uKT * aA.z + aA.x * 37.0, mode = aA.y, H = aA.w;
    if (mode > 2.5) {   // koala: the head (top ~22 %) turns slowly about the neck; a slow breath
      float hw = kSm(0.74 * H, 0.84 * H, p.y);
      float yaw = (sin(t * 0.21) * 0.9 + sin(t * 0.077 + 1.3) * 0.5) * 0.55 * hw;
      vec3 piv = vec3(0.0, 0.78 * H, 0.02 * H);
      p = piv + rY(yaw) * (p - piv); n = mix(n, rY(yaw) * n, hw);
      p.xz *= 1.0 + 0.012 * sin(t * 1.6) * kSm(0.3 * H, 0.6 * H, p.y);
      return;
    }
    // kangaroo regions (model 1.25 m): head / neck forward and up, the tail behind and low
    float head = kSm(0.08, 0.3, p.z) * kSm(0.62 * H, 0.8 * H, p.y);
    float tail = kSm(-0.25, -0.5, p.z) * (1.0 - kSm(0.35 * H, 0.5 * H, p.y));
    vec3 neck = vec3(0.0, 0.74 * H, 0.12);
    float graze = 0.0, look = 0.0, body = 0.0, squash = 0.0, tuck = 0.0;
    if (mode < 0.5) {            // grazing: feed (head down) for a while, then up to look round
      float c = fract(t * 0.045), up = kSm(0.62, 0.7, c) * (1.0 - kSm(0.9, 0.98, c));
      graze = mix(0.95 + 0.08 * sin(t * 2.3), -0.1, up); look = up * sin(t * 0.6) * 0.7; body = 0.5 - 0.2 * up;
    } else if (mode < 1.5) {     // resting: settled low on its haunches in the shade (legs folded under), the head lifting and turning now and then
      float c = fract(t * 0.03), up = kSm(0.75, 0.8, c) * (1.0 - kSm(0.93, 0.98, c));
      graze = 0.3 - 0.45 * up; look = up * sin(t * 0.5) * 0.8; squash = 1.0; body = -0.06;
    } else {                     // hopping: a bound every 0.9 s, the body pitched forward in flight, the tail as counterweight
      float c = fract(t * 1.1), air = sin(3.14159 * kSm(0.15, 0.85, c));
      body = 0.35 + 0.25 * air; tuck = air; graze = -0.2;
    }
    p = neck + rX(graze) * rY(look) * (p - neck) * head + (p - neck) * (1.0 - head) + neck * 0.0;
    n = normalize(mix(n, rX(graze) * rY(look) * n, head));
    vec3 tp = vec3(0.0, 0.35 * H, -0.28);
    float sw = sin(t * 0.9 + 1.0) * 0.12 * tail + (tuck * -0.35) * tail;
    p = mix(p, tp + rY(sin(t * 0.7) * 0.18 * tail) * rX(sw) * (p - tp), tail);
    p.y *= 1.0 + 0.01 * sin(t * 1.4);                                  // breath
    if (squash > 0.0) { float yk = 0.5 * H; p.y = p.y < yk ? p.y * 0.42 : p.y - yk * 0.58; p.z *= 1.08; }   // the hind legs folded flat under the body
    vec3 feet = vec3(0.0, 0.0, -0.12);
    p = feet + rX(body) * (p - feet); n = rX(body) * n;               // pitch over the hind feet
  }`;

function animMaterial(src, key) {
  const m = src.clone(); m.userData = {}; m.name = src.name;
  chainCompile(m, (sh) => {
    sh.uniforms.uKT = KT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + ANIM_GLSL)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  vec3 kP = position, kN = objectNormal; kAnim(kP, kN); objectNormal = kN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = kP;');
  }, 'kAnim|' + key);
  return m;
}
const KT = { value: 0 };

// a group: [{ x, y, z, yaw, mode, phase, s, path? }] → one InstancedMesh with its per-instance animation attribute
function group(level, parts, list, H, name) {
  const g = new THREE.Group(); g.name = name; const meshes = [];
  for (const p of parts) {
    const mesh = new THREE.InstancedMesh(p.geometry, p.mat, list.length); mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
    const aA = new Float32Array(list.length * 4), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((a, i) => { q.setFromAxisAngle(up, a.yaw); m4.compose(new THREE.Vector3(a.x, a.y, a.z), q, new THREE.Vector3(a.s, a.s, a.s)); mesh.setMatrixAt(i, m4); aA.set([a.phase, a.mode, a.rate || 1, H], i * 4); });
    mesh.geometry = p.geometry.clone(); mesh.geometry.setAttribute('aA', new THREE.InstancedBufferAttribute(aA, 4));
    mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 4;
    g.add(mesh); meshes.push(mesh);
  }
  level.root.add(g);
  return { g, meshes, list, cx: list.reduce((s, a) => s + a.x, 0) / list.length, cz: list.reduce((s, a) => s + a.z, 0) / list.length };
}

export async function kooraAnimals(level, A, opts = {}) {
  const T = level.terrain, tr = level.track, clearance = opts.clearance || (() => Infinity), out = { roos: 0, koalas: 0 };
  let sd = 9137; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);   // own sequence
  const trees = (level.natTrees || []).filter((r) => r.name && /^(gum2_|ggum_|ggbb_)/.test(r.name));   // [koora-gum] the ghost gums
  const grid = new Map(), key = (x, z) => Math.floor(x / 20) + ',' + Math.floor(z / 20);
  for (const r of trees) { const k = key(r.x, r.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r); }
  const nearTree = (x, z, R) => { let best = null, bd = R; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of grid.get((Math.floor(x / 20) + i) + ',' + (Math.floor(z / 20) + j)) || []) { const d = Math.hypot(r.x - x, r.z - z); if (d < bd) { bd = d; best = r; } } return best ? { r: best, d: bd } : null; };
  const n = new THREE.Vector3(), groups = [];
  // ---- kangaroos: mobs on open, level, grassy flats 45-320 m off the road, clear of the trees (some resting in a gum's shade)
  const rooParts = await A.loadPropMeshes('roo');
  if (rooParts.length) {
    const parts = rooParts.map((p) => ({ geometry: p.geometry, mat: animMaterial(p.material, 'roo') }));
    const b = tr.bounds, mobs = [];
    for (let k = 0; k < 6000 && mobs.length < 6; k++) {
      const x = b.minX - 300 + rnd() * (b.maxX - b.minX + 600), z = b.minZ - 300 + rnd() * (b.maxZ - b.minZ + 600);
      const cl = clearance(x, z, 340); if (cl < 45 || cl > 320) continue;
      T.normal(x, z, n, 10); if (n.y < 0.975) continue;
      if (opts.avoid && opts.avoid(x, z)) continue;
      const nt = nearTree(x, z, 14); if (nt) continue;                           // an open flat
      if (mobs.some((m) => Math.hypot(m.x - x, m.z - z) < 220)) continue;
      mobs.push({ x, z });
    }
    for (const [mi, m] of mobs.entries()) {
      const list = [], cnt = 4 + Math.floor(rnd() * 5), face = rnd() * 6.283;
      for (let i = 0; i < cnt; i++) {
        const a = rnd() * 6.283, d = 2 + rnd() * 11, x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d;
        list.push({ x, y: T.height(x, z), z, yaw: face + (rnd() - 0.5) * 2.4, mode: 0, phase: rnd(), rate: 0.8 + rnd() * 0.4, s: 0.85 + rnd() * 0.3 });
      }
      // one or two resting in the shade of the nearest gum (on the side away from the sun), a hopper on the second and fifth mobs
      const nt = nearTree(m.x, m.z, 90), sun = level.env && level.env.sunDir;
      if (nt) for (let i = 0; i < 1 + (rnd() < 0.5); i++) {
        const sx = sun ? -sun.x : 1, sz = sun ? -sun.z : 0, sl = Math.hypot(sx, sz) || 1, d = 3 + rnd() * 4 * nt.r.sc;
        const x = nt.r.x + sx / sl * d + (rnd() - 0.5) * 3, z = nt.r.z + sz / sl * d + (rnd() - 0.5) * 3;
        if (clearance(x, z, 60) > 30) list.push({ x, y: T.height(x, z), z, yaw: rnd() * 6.283, mode: 1, phase: rnd(), rate: 1, s: 0.9 + rnd() * 0.15 });
      }
      if (mi === 1 || mi === 4) {
        const a0 = rnd() * 6.283, x = m.x + Math.cos(a0) * 30, z = m.z + Math.sin(a0) * 30;
        list.push({ x, y: T.height(x, z), z, yaw: a0 + Math.PI / 2, mode: 2, phase: 0, rate: 1, s: 1.0, path: { cx: m.x, cz: m.z, r: 30, a: a0, w: 0.045 } });
      }
      groups.push(group(level, parts, list, 1.25, 'outback:roos')); out.roos += list.length;
      (out.rest || (out.rest = [])).push(...list.filter((r) => r.mode === 1).map((r) => [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.z * 10) / 10]));
    }
    out.mobs = mobs.map((m) => [Math.round(m.x), Math.round(m.z)]);
  }
  // ---- koalas: hugging a mature gum's trunk 3-6 m up, chest to the bark, on the side the road can see
  const koParts = await A.loadPropMeshes('koala');
  if (koParts.length && opts.koalaTrees && opts.koalaTrees.length) {
    const parts = koParts.map((p) => ({ geometry: p.geometry, mat: animMaterial(p.material, 'koala') }));
    const list = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), _p = {};
    for (const r of opts.koalaTrees) {
      const info = A.propInfo(r.name), tk = info && info.trunk; if (!tk) continue;
      q.setFromAxisAngle(up, r.yaw); if (r.rot) q.multiply(r.rot);
      m4.compose(new THREE.Vector3(r.x, r.y - 0.25 * r.sc, r.z), q, new THREE.Vector3(r.sc, r.sc * (r.sy || 1), r.sc));
      const pr = tr.project(r.x, r.z, -1, _p), road = new THREE.Vector3(tr.x(pr.s) - r.x, 0, tr.z(pr.s) - r.z).normalize();
      const side = road.clone().applyAxisAngle(up, (rnd() - 0.5) * 1.4);    // the side of the trunk toward the road, give or take
      const h0 = (3 + rnd() * 3) / (r.sc * (r.sy || 1)), at = (h) => { let k = 1; while (k < tk.length - 1 && tk[k][1] < h) k++; const a = tk[k - 1], b = tk[k], t = Math.min(1, Math.max(0, (h - a[1]) / Math.max(0.01, b[1] - a[1]))); return { c: v.set(a[0] + (b[0] - a[0]) * t, h, a[2] + (b[2] - a[2]) * t).applyMatrix4(m4).clone(), rad: (a[3] + (b[3] - a[3]) * t) * r.sc }; };
      const s0 = at(h0), s1 = at(h0 + 0.9 / (r.sc * (r.sy || 1)));
      const axis = s1.c.clone().sub(s0.c).normalize();                       // up the trunk (it leans)
      list.push({ x: s0.c.x, y: s0.c.y, z: s0.c.z, yaw: 0, mode: 3, phase: rnd(), rate: 0.8 + rnd() * 0.4, s: 0.95 + rnd() * 0.15, koala: { c: s0.c, axis, side, rad: s0.rad, top: (tk[tk.length - 1][1] * r.sc * (r.sy || 1)) - 1.2 } });
    }
    if (list.length) {
      const grp = group(level, parts, list, 0.72, 'outback:koalas'); groups.push(grp); out.koalas = list.length;
      grp.koala = true; placeKoalas(grp, 0);
    }
    out.koalaAt = list.map((k) => [Math.round(k.koala.c.x), Math.round(k.koala.c.y), Math.round(k.koala.c.z), k.koala.side.x, k.koala.side.z]);
  }
  // ---- per frame: the clock, the hops and climbs near the camera; groups far away are hidden
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  level.updaters.push((dt, t, cam) => {
    KT.value = NAT.uNatTime.value || t;
    if (!cam) return;
    for (const gr of groups) {
      const d = Math.hypot(gr.cx - cam.position.x, gr.cz - cam.position.z) - 40;
      const near = d < (gr.koala ? 220 : 420); gr.g.visible = near; if (!near || d > 260) continue;
      if (gr.koala) { placeKoalas(gr, KT.value); continue; }
      let dirty = false;
      gr.list.forEach((a, i) => {
        if (!a.path) return;
        const P = a.path, ang = P.a + KT.value * P.w, x = P.cx + Math.cos(ang) * P.r, z = P.cz + Math.sin(ang) * P.r;
        const c = fract(KT.value * 1.1), hop = Math.sin(Math.PI * Math.min(1, Math.max(0, (c - 0.15) / 0.7)));
        q.setFromAxisAngle(up, -ang); m4.compose(new THREE.Vector3(x, level.terrain.height(x, z) + 0.55 * hop, z), q, new THREE.Vector3(a.s, a.s, a.s));
        for (const mesh of gr.meshes) mesh.setMatrixAt(i, m4); dirty = true;
      });
      if (dirty) for (const mesh of gr.meshes) mesh.instanceMatrix.needsUpdate = true;
    }
  });
  level.natAnimals = out;
  return out;
}
const fract = (x) => x - Math.floor(x);

// koalas: chest to the trunk, facing it; every ~40 s a slow hitch upward (0.25 m over ~3 s), sliding back to the start over the
// long pause so it never leaves its stretch of trunk
const _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
function placeKoalas(gr, t) {
  gr.list.forEach((a, i) => {
    const K = a.koala, c = fract(t * 0.025 * a.rate + a.phase), climb = Math.min(1, c / 0.08) * (1 - Math.max(0, (c - 0.6) / 0.4));
    const p = _p.copy(K.c).addScaledVector(K.axis, 0.25 * climb).addScaledVector(K.side, K.rad + 0.13);
    p.y -= 0.36;                                                              // its centre of mass at the hug height
    const face = K.side.clone().negate();                                     // looking into the bark
    _q.setFromUnitVectors(_z, new THREE.Vector3(face.x, 0, face.z).normalize());
    _q2.setFromUnitVectors(_up, K.axis); _q.premultiply(_q2);                 // leaning with the trunk
    _m.compose(p, _q, _v.set(a.s, a.s, a.s));
    for (const mesh of gr.meshes) { mesh.setMatrixAt(i, _m); mesh.instanceMatrix.needsUpdate = true; }
  });
}
