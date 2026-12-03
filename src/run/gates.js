// Gates (fly-through rings), the racing line through them and the chevron guide that shows where to go.
import * as THREE from 'three';
import { RNG, clamp } from '../core/noise.js';

const KIND = {
  gate:       { radius: 24, color: 0x46e6ff },
  boost:      { radius: 21, color: 0xffa238 },
  checkpoint: { radius: 30, color: 0xffe07a },
  finish:     { radius: 44, color: 0xffffff },
};
const STATE = { idle: 0.28, after: 0.5, next: 1.0, passed: 0.06, missed: 0.12 };

let _frameGeo = null, _finGeo = null, _glowGeo = null, _discGeo = null;
function geos() {
  if (_frameGeo) return;
  _frameGeo = new THREE.TorusGeometry(1, 0.045, 8, 72);
  _glowGeo = new THREE.TorusGeometry(0.93, 0.016, 6, 72);
  _finGeo = new THREE.BoxGeometry(0.07, 0.26, 0.16);
  _discGeo = new THREE.RingGeometry(0.0, 0.93, 48, 1);
}
const frameMat = new THREE.MeshStandardMaterial({ color: 0x20262e, metalness: 0.85, roughness: 0.35 });

function buildGate(kind, radius) {
  geos();
  const K = KIND[kind], R = radius || K.radius;
  const group = new THREE.Group();
  const frame = new THREE.Mesh(_frameGeo, frameMat); frame.scale.setScalar(R); frame.castShadow = true; group.add(frame);
  const n = kind === 'finish' ? 12 : kind === 'checkpoint' ? 8 : 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    const fin = new THREE.Mesh(_finGeo, frameMat); fin.scale.setScalar(R);
    fin.position.set(Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08, 0); fin.rotation.z = a - Math.PI / 2; fin.castShadow = true;
    group.add(fin);
  }
  const col = new THREE.Color(K.color);
  const glowMat = new THREE.MeshBasicMaterial({ color: col.clone(), fog: false, toneMapped: false });
  const glow = new THREE.Mesh(_glowGeo, glowMat); glow.scale.setScalar(R); group.add(glow);
  const discMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: col.clone() }, uTime: { value: 0 }, uAmt: { value: 0.3 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 vP; uniform vec3 uColor; uniform float uTime, uAmt;
      void main(){ float r = length(vP) / 0.93; float a = atan(vP.y, vP.x);
        float rim = smoothstep(0.55, 1.0, r); float pulse = 0.5 + 0.5 * sin(r * 26.0 - uTime * 7.0);
        float spokes = smoothstep(0.92, 1.0, sin(a * 12.0 + uTime * 1.5) * 0.5 + 0.5) * smoothstep(0.35, 1.0, r);
        float al = (rim * rim * (0.35 + 0.5 * pulse) + spokes * 0.35 + 0.035) * uAmt;
        gl_FragColor = vec4(uColor * al * 2.2, al); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const disc = new THREE.Mesh(_discGeo, discMat); disc.scale.setScalar(R); disc.renderOrder = 5; group.add(disc);
  const g = { group, kind, radius: R, color: K.color, glowMat, discMat, base: col, level: 0.3, want: 0.3, state: 'idle', passed: false };
  g.setState = (st) => { g.state = st; g.want = STATE[st] ?? 0.3; if (st === 'missed') g.tint = 0xff4030; else g.tint = null; };
  g.update = (dt, t) => {
    g.level += (g.want - g.level) * Math.min(1, dt * 6);
    const k = g.level * (g.state === 'next' ? 1.0 + 0.25 * Math.sin(t * 6) : 1);
    glowMat.color.copy(g.tint ? _c.set(g.tint) : g.base).multiplyScalar(0.25 + k * 3.2);
    discMat.uniforms.uTime.value = t; discMat.uniforms.uAmt.value = g.state === 'next' ? 1.0 : g.state === 'after' ? 0.4 : g.state === 'idle' ? 0.18 : 0.0;
    disc.visible = discMat.uniforms.uAmt.value > 0.01;
  };
  return g;
}
const _c = new THREE.Color();

// Lays gates along the track. `blocked(pos, radius)` → true if scenery intrudes.
export function buildGates(level, opts = {}) {
  const { track: tr, terrain } = level;
  const rng = new RNG((opts.seed || 7) * 131 + 5);
  const spacing = opts.spacing || 340;
  const gates = [], group = new THREE.Group();
  const fits = (p, R) => {
    const h = tr.heading(tr.project(p.x, p.z, -1).s);
    for (const rr of [1.15, 0.6]) for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = p.x - Math.cos(h) * Math.cos(a) * R * rr, z = p.z + Math.sin(h) * Math.cos(a) * R * rr, y = p.y + Math.sin(a) * R * rr;
      if (terrain.height(x, z) > y - 3) return false;
      // keep the approach and exit clear too
      for (const d of [-60, 60]) if (rr > 1 && terrain.height(x + Math.sin(h) * d, z + Math.cos(h) * d) > y - 3) return false;
    }
    if (terrain.height(p.x, p.z) > p.y - R * 0.5) return false;
    return !(level.bvh && level.blocked && level.blocked(p, R * 0.8));
  };
  // is the straight flight from a to b free of terrain and set-pieces (with some room for the wings)?
  const ray = new THREE.Ray(), dv = new THREE.Vector3();
  const clearLine = (a, b) => {
    dv.copy(b).sub(a); const len = dv.length(); if (len < 1) return true; dv.multiplyScalar(1 / len);
    for (let d = 20; d < len - 10; d += 14) {
      const x = a.x + dv.x * d, y = a.y + dv.y * d, z = a.z + dv.z * d;
      if (terrain.height(x, z) > y - 14) return false;
      const hh = tr.heading(tr.project(x, z, -1).s);
      for (const sd of [-13, 13]) if (terrain.height(x - Math.cos(hh) * sd, z + Math.sin(hh) * sd) > y - 6) return false;
    }
    if (level.bvh) {
      for (const off of [[0, 0], [0, 7], [0, -7]]) {
        ray.origin.copy(a); ray.origin.y += off[1]; ray.direction.copy(dv);
        if (level.bvh.raycastFirst(ray, THREE.DoubleSide, 0, len - 6)) return false;
      }
      const hh = tr.heading(tr.project(a.x, a.z, -1).s);
      for (const sd of [-11, 11]) { ray.origin.set(a.x - Math.cos(hh) * sd, a.y, a.z + Math.sin(hh) * sd); ray.direction.copy(dv); if (level.bvh.raycastFirst(ray, THREE.DoubleSide, 0, len - 6)) return false; }
    }
    return true;
  };
  // forced gates sit in the openings of set-pieces; the rest weave between them
  const plan = [];
  // a forced gate must be genuinely flyable: nothing inside it, and a clear run through along the track
  const through = (pos, s, r) => {
    if (!level.bvh) return true;
    if (level.blocked(pos, r * 0.7)) return false;
    const f = tr.tangent(s), rt = tr.right(s);
    for (const [a, b] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.55], [0, -0.55]]) {
      ray.origin.copy(pos).addScaledVector(rt, a * r).addScaledVector(f, -90); ray.origin.y += b * r; ray.direction.copy(f);
      if (level.bvh.raycastFirst(ray, THREE.DoubleSide, 0, 180)) return false;
    }
    return true;
  };
  for (const p of (level.setpieces && level.setpieces.passages) || []) {
    if (p.s <= tr.s0 + 120 || p.s >= tr.s1 - 150) continue;
    const pick = [p, ...(p.alts || [])].find((c) => through(c.pos, c.s, Math.min(c.r || 24, 26)));
    if (pick) plan.push({ s: pick.s, pos: pick.pos, lat: pick.t, r: pick.r });
  }
  plan.sort((a, b) => a.s - b.s);
  for (let i = plan.length - 1; i > 0; i--) if (plan[i].s - plan[i - 1].s < 110) plan.splice(i, 1);
  const forced = plan.slice();
  const total = Math.floor((tr.s1 - tr.s0 - 260) / spacing);
  for (let i = 0; i < total; i++) {
    const s = tr.s0 + 260 + i * spacing + rng.range(-40, 40);
    if (forced.every((f) => Math.abs(f.s - s) > 175)) plan.push({ s });
  }
  plan.sort((a, b) => a.s - b.s);
  plan.push({ s: tr.s1, last: true });
  let lat = 0, n = 0, phase = rng.range(0, 6), prevS = tr.s0, prevPos = tr.point(tr.s0 - 200, 0, tr.val('fly', tr.s0));
  for (let i = 0; i < plan.length; i++) {
    const pl = plan[i], last = !!pl.last, s = pl.s;
    let kind = last ? 'finish' : (i % 6 === 5 ? 'checkpoint' : (i % 7 === 3 ? 'boost' : 'gate'));
    if (pl.pos && kind === 'checkpoint' && pl.r && pl.r < 26) kind = 'gate';
    const R = pl.pos && pl.r ? clamp(pl.r, 17, KIND[kind].radius) : KIND[kind].radius, w = tr.val('w', s), fly = tr.val('fly', s);
    let placed = null;
    if (pl.pos) { placed = pl.pos.clone(); lat = pl.lat ?? 0; }
    else {
      const span = Math.max(0, w * 0.62 - R * 0.5), reach = Math.max(60, (s - prevS) * 0.3);
      const want = last ? 0 : clamp(Math.sin(i * 0.9 + phase) * span * 0.8 + rng.range(-1, 1) * span * 0.35, -span, span);
      const l0 = clamp(want, lat - reach, lat + reach);
      const up = last ? fly + 10 : fly + Math.sin(i * 0.63 + phase * 2) * 16 + rng.range(-8, 8);
      const cands = [[0, 0], [0, 18], [-l0 * 0.5, 10], [-l0, 10], [-l0, 30], [40, 20], [-40, 20], [0, 45], [0, -20], [80, 15], [-80, 15], [-l0 + 60, 40], [-l0 - 60, 40], [120, 30], [-120, 30]];
      let fallback = null;
      for (const [dl, du] of cands) {
        if (Math.abs(l0 + dl) > w * 0.9) continue;
        const p = tr.point(s, l0 + dl, Math.max(up + du, R + 14));
        if (!fits(p, R)) continue;
        if (!fallback) fallback = [p, l0 + dl];
        if (clearLine(prevPos, p)) { placed = p; lat = l0 + dl; break; }
      }
      if (!placed && fallback && !last) { /* nothing with a clean approach here: skip rather than point the line at a wall */ }
      if (last) { const gy = terrain.height(tr.x(s), tr.z(s)); placed = tr.point(s, 0, 0); placed.y = Math.max(tr.y(s) + fly + 10, gy + 50 * 1.45); lat = 0; }
      if (!placed) continue;
    }
    prevS = s; prevPos = placed;
    const g = buildGate(kind, R);
    g.s = s; g.pos = placed; g.index = n++;
    g.fwd = tr.tangent(s); g.fwd.y *= 0.5; g.fwd.normalize();
    g.group.position.copy(placed);
    g.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), g.fwd);
    group.add(g.group); gates.push(g);
  }
  // ---- chevron guide along the racing line through the gates
  const pts = [tr.point(tr.s0 - 500, 0, tr.val('fly', tr.s0 - 500))];
  for (const g of gates) pts.push(g.pos.clone());
  pts.push(tr.point(tr.s1 + 400, 0, tr.val('fly', tr.s1) + 60));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength(), step = 42, count = Math.floor(len / step);
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.6); shape.lineTo(2.4, -0.8); shape.lineTo(2.4, -1.9); shape.lineTo(0, 0.5); shape.lineTo(-2.4, -1.9); shape.lineTo(-2.4, -0.8); shape.closePath();
  const chevGeo = new THREE.ShapeGeometry(shape); chevGeo.rotateX(-Math.PI / 2);   // lies flat, points along -Z → flipped below
  chevGeo.rotateY(Math.PI);
  const aS = new Float32Array(count);
  const chevMat = new THREE.ShaderMaterial({
    uniforms: { uS: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(0x7af2ff) } },
    vertexShader: /* glsl */`attribute float aS; varying float vA; uniform float uS, uTime;
      void main(){ float ds = aS - uS;
        vA = smoothstep(20.0, 90.0, ds) * (1.0 - smoothstep(700.0, 1300.0, ds)) * (0.45 + 0.55 * (0.5 + 0.5 * sin(aS * 0.05 - uTime * 6.0)));
        vec4 wp = modelMatrix * instanceMatrix * vec4(position * (1.0 + 0.0009 * clamp(ds, 0.0, 1300.0) * 1.6), 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: 'varying float vA; uniform vec3 uColor; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uColor * vA * 1.6, vA); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const chev = new THREE.InstancedMesh(chevGeo, chevMat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tan = new THREE.Vector3(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    curve.getPointAt(u, p); curve.getTangentAt(u, tan);
    const yaw = Math.atan2(tan.x, tan.z), pitch = Math.asin(clamp(tan.y, -1, 1));
    q.setFromEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ'));
    m.compose(p, q, one); chev.setMatrixAt(i, m);
    aS[i] = tr.project(p.x, p.z, -1).s;
  }
  chevGeo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 1));
  chev.frustumCulled = false; chev.renderOrder = 4;
  group.add(chev);
  level.root.add(group);
  level.gates = gates; level.line = curve;
  level.updaters.push((dt, t) => {
    for (const g of gates) g.update(dt, t);
    chevMat.uniforms.uTime.value = t; chevMat.uniforms.uS.value = level.focusS || 0;
  });
  return gates;
}
