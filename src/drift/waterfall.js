// [coll] Off a quay or a pier into the water (maps with `waterFall`: Harbor Yard's quay edge, Volcano Island's jetty and bridge).
// The car leaves the edge as a rigid body: it tips over the edge (slow cars tip steeply, fast ones fly flatter), falls, hits
// the water with a crown of spray, a wall of droplets, a foam ring and ripples running out, then sinks: dragged and slowed by
// the water, buoyant enough to go down at ~0.6 m/s, nose-first as the engine pulls it over, trailing bubbles. A camera under
// the surface sees it through a blue-green veil and water fog. ~3.5 s after it went in the screen fades and the game puts the car back
// where it fell (respawnToTrack). Called from game.js: startFall / stepFall (inside the physics step) / syncFall / waterFx.
import * as THREE from 'three';
import { ATMOS } from '../run/atmos.js';   // [isl4] water fog under the surface

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Color();
const COM = 0.5;   // the body's centre of mass above the model's origin (m)
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// is the car past a water edge? (centre beyond the paved edge, real drop under it, water between)
export function overWater(game, WF) {
  const w = overEdge(game, WF); if (w !== null) return w;
  // [res2] driven or slid into a lake from its shore (Sakura Pass's reservoir and the pool under its dam: level.waterAt, the
  // flooded basin): the car is in once its wheels are under the surface; it splashes, is dragged and floats a moment, sinks
  const L = game.level, v = game.veh; if (!L.waterAt) return null;
  { const rd = L.road, i = clamp(Math.round(v.hintS / rd.ds), 0, rd.n - 1); if (Math.abs(v.t || 0) < rd.rw[i] + 0.3) return null; }   // never on the tarmac
  const wa = L.waterAt(v.x, v.z); return wa != null && (v.y ?? 1e9) < wa + 0.05 ? wa : null;
}
function overEdge(game, WF) {
  const v = game.veh, L = game.level, road = L.road, tr = L.track, i = clamp(Math.round(v.hintS / road.ds), 0, road.n - 1);
  const efa = road.opts.edgeFallAt; if (Math.abs(v.t || 0) - road.rw[i] < (typeof efa === 'function' ? efa(tr.wrap(v.hintS)) : efa ?? 0.35)) return null;   // [isl4] per place   // [isl4] edgeFallAt: a walkway / lip between the road and the drop (the jetty)
  if (WF.where && !WF.where(v.hintS, tr)) return null;
  const yR = tr.y(v.hintS) + (road.lift ? road.lift[i] : 0), yT = L.terrain ? L.terrain.height(v.x, v.z) : -1e9;
  if (L.edgeFall) { const f = L.edgeFall(v.hintS, v.t || 0, v.x, v.z, yR); if (f !== undefined) return f; }   // [damfix] a map's own edge (Sakura's dam crest: off it is always a fall)
  const wY = L.waterY ? L.waterY(v.x, v.z, v.hintS) : yR - (WF.below ?? 1.3);
  if (!(wY > -1e8) || yT > yR - 1.0 || wY < yT || wY > yR - 0.2) return null;
  return wY;
}

export function startFall(game, wY) {
  const v = game.veh, R = game.run, M = game.model, road = game.level.road, sp = Math.hypot(v.vx, v.vz);
  const q = M ? M.root.quaternion.clone() : new THREE.Quaternion(), com = new THREE.Vector3(0, COM, 0).applyQuaternion(q).add(M ? M.root.position : _v.set(v.x, v.y || 0, v.z));
  // tip axis: the car goes over the edge outward (and along its own travel): the far side drops first
  const h = game.level.track.heading(v.hintS), sd = Math.sign(v.t || 1), ox = sd * -Math.cos(h), oz = sd * Math.sin(h);
  let dx = ox + (sp > 1 ? v.vx / sp : 0) * 0.5, dz = oz + (sp > 1 ? v.vz / sp : 0) * 0.5; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  const tip = clamp(2.0 - sp * 0.05, 0.5, 1.8) * (0.85 + Math.random() * 0.3);   // rad/s off the edge
  const w = new THREE.Vector3(dz, 0, -dx).multiplyScalar(tip).addScaledVector(new THREE.Vector3(dx, 0, dz), (Math.random() - 0.5) * 0.8 + v.r * 0.3);
  R.fall = { t: 0, tw: -1, s: v.hintS, wY, com, vel: new THREE.Vector3(v.vx, Math.min(0, 0), v.vz), q, w, bub: 0 };
  R.offT = 0;
  if (game.scoring && !R.free) game.scoring.lose('SPLASH');
}

// one physics step of the falling / sinking body (h = step length)
export function stepFall(game, h) {
  const F = game.run.fall, v = game.veh, g = 9.81;
  if (F.tw < 0) {                                           // in the air
    F.vel.y -= g * h; F.w.multiplyScalar(Math.exp(-0.15 * h));
    if (F.com.y - COM * 0.8 < F.wY) {                       // hits the water
      F.tw = 0; const vy = -F.vel.y, sp = Math.hypot(F.vel.x, F.vel.z);
      waterFx(game).splash(F.com.x, F.wY, F.com.z, F.vel.x, F.vel.z, sp, vy);
      game.audio && game.audio.play && game.audio.play('crash', { intensity: clamp(0.35 + vy / 12, 0.3, 0.9), pos: { x: F.com.x, y: F.wY, z: F.com.z } });
      game.shake = Math.max(game.shake || 0, clamp(0.2 + vy / 14, 0.2, 0.7));
      F.vel.y *= 0.3; F.vel.x *= 0.55; F.vel.z *= 0.55; F.w.multiplyScalar(0.55);
    }
  } else {                                                   // in the water: drag, buoyancy, nose-down
    F.tw += h;
    const k = Math.exp(-2.0 * h); F.vel.x *= k; F.vel.z *= k;
    const depth = F.wY - F.com.y, sink = depth < 0.3 ? -0.3 : -0.75;   // hangs a moment at the surface, then goes
    F.vel.y += (sink - F.vel.y) * (1 - Math.exp(-2.2 * h));
    const f = _v.set(0, 0, -1).applyQuaternion(F.q), fh = Math.hypot(f.x, f.z) || 1;   // model front is -Z (root yaw = heading + PI)
    const want = _v2.set(f.x / fh * Math.cos(0.7), -Math.sin(0.7), f.z / fh * Math.cos(0.7));   // ~40 degrees nose down
    const ax = f.clone().cross(want); F.w.addScaledVector(ax, 2.2 * h);
    const up = _v.set(0, 1, 0).applyQuaternion(F.q), side = up.clone().cross(_v2.set(0, 1, 0)); const along = f.clone().multiplyScalar(side.dot(f)); side.sub(along); F.w.addScaledVector(side, 1.2 * h);   // rolls back toward wheels-down
    F.w.multiplyScalar(Math.exp(-1.4 * h));
  }
  F.com.addScaledVector(F.vel, h);
  if (game.level && game.level.fallCollide) game.level.fallCollide(F, h);   // [damfix] solid things the body meets on the way down (Sakura's dam faces, the gorge rock)
  if (F.tw >= 0 && game.level && game.level.terrain) {   // [isl5] it settles on the seabed, never through it
    const bed = game.level.terrain.height(F.com.x, F.com.z) + COM * 0.85;
    if (F.com.y < bed) { F.com.y = bed; if (F.vel.y < 0) F.vel.y = 0; F.vel.x *= 0.9; F.vel.z *= 0.9; F.w.multiplyScalar(0.85); }
  }
  const a = F.w.length(); if (a > 1e-6) { _q.setFromAxisAngle(_v.copy(F.w).divideScalar(a), a * h); F.q.premultiply(_q).normalize(); }
  v.x = F.com.x; v.z = F.com.z; v.y = F.com.y - COM; v.vx = F.vel.x; v.vz = F.vel.z; v.r = 0;
  v.speed = Math.hypot(F.vel.x, F.vel.z); v.throttle = 0; v.brake = 0; v.rpm = v.S.idle;
}

// the drawn car follows the body
export function syncFall(game) {
  const F = game.run && game.run.fall, M = game.model; if (!F || !M) return;
  M.root.quaternion.copy(F.q); M.root.position.copy(F.com).add(_v.set(0, -COM, 0).applyQuaternion(F.q));
  if (M.body) M.body.rotation.set(0, 0, 0);
}

// per frame: bubbles while under, fade and respawn when it has been down long enough. Returns true while the fall runs.
export function watchFall(game, dt) {
  const R = game.run, F = R && R.fall; if (!F) return false;
  F.t += dt;
  const W = waterFx(game);
  if (F.tw >= 0) {
    F.bub -= dt; if (F.bub <= 0) { F.bub = 0.03; W.bubbles(F.com, F.q, F.wY, F.tw); }
    if (F.tw > 3.0) game.fade = Math.max(game.fade, Math.min(1, (F.tw - 3.0) / 0.6));
    if (F.tw > 3.7) { const s = F.s; R.fall = null; game.respawnToTrack(s); }
  } else if (F.t > 6) { const s = F.s; R.fall = null; game.respawnToTrack(s); }   // never reached the water (a ledge): back anyway
  return true;
}

// the camera while it falls: it lets go of the road and holds a point beside the car; once the car is under it follows it down
// below the surface (the tint and the bubbles take over). Returns true when it has placed the camera.
export function fallCamera(game, dt) {
  const F = game.run && game.run.fall, cam = game.camera; if (!F) return false;
  if (!F.cam) { const dx = cam.position.x - F.com.x, dz = cam.position.z - F.com.z, l = Math.hypot(dx, dz) || 1; F.cam = { dx: dx / l, dz: dz / l, p: cam.position.clone() }; }
  const C = F.cam, under = F.tw > 1.0, dist = under ? 4.2 : 6.5;
  const y = under ? Math.min(F.wY - 0.7, F.com.y + 0.6) : Math.max(F.wY + 1.6, F.com.y + 1.4);
  _v.set(F.com.x + C.dx * dist, y, F.com.z + C.dz * dist);
  C.p.lerp(_v, 1 - Math.exp(-dt * (under ? 2.2 : 3.5)));
  cam.position.copy(C.p); cam.up.set(0, 1, 0); cam.lookAt(F.com.x, F.com.y + (under ? 0 : 0.2), F.com.z);
  return true;
}

export function waterFx(game) { return game._waterFx || (game._waterFx = new WaterFX(game)); }

// ---------------------------------------------------------------------------------------------------------------------------
// The water effects that are not the director's plumes. [isl4] Rebuilt to read as a heavy body going in, all on the GPU and
// in a handful of draw calls:
//  - the CROWN: two animated sheets of white water (open cylinders displaced in the vertex shader) thrown up and out round
//    the body, highest on the side it was travelling, their rims torn into fingers, rising, spreading and collapsing in ~1 s;
//    height and spread scale with the impact energy (mass, speed, fall speed)
//  - DROPLETS: up to 1400 analytic ballistic points (position from launch state and age in the shader), clipped at the
//    surface; a share of them leave small rings where they fall back
//  - RINGS (one instanced mesh each for foam and ripples, animated in the shader): the foam ring and the churned patch at
//    the entry, ripples running out and fading, droplet rings, the boils of air coming up as the car sinks
//  - the car UNDER the surface: a dark, blue-green shape on the water over the body (the opaque sea cannot show it), darker
//    and softer and wobbling as it goes down; a foam collar round the body at the waterline while it is still afloat
//  - BUBBLES (points rising from the body) and, with the camera under, the veil and water fog, darker with depth
const RING_VS = `attribute vec4 iC; attribute vec4 iT; attribute vec2 iO; uniform float uTime; varying vec2 vUv; varying float vA;
  void main(){ vUv = uv; float age = (uTime - iT.x) / iT.y; float f = clamp(age, 0.0, 1.0);
    float e = 1.0 - pow(1.0 - f, 2.2), r = mix(iT.z, iT.w, e);
    vA = (age < 0.0 || age > 1.0) ? 0.0 : iO.x * pow(1.0 - f, 1.3) * smoothstep(0.0, 0.06, f);
    vec3 p = vec3(position.x * r * 2.0, 0.0, position.y * r * 2.0);
    float c = cos(iO.y), s = sin(iO.y); p.xz = mat2(c, -s, s, c) * p.xz;
    gl_Position = projectionMatrix * viewMatrix * vec4(iC.xyz + p, 1.0); }`;
const RING_FS = `uniform sampler2D tMap; uniform vec3 uCol; varying vec2 vUv; varying float vA;
  void main(){ if (vA < 0.003) discard; vec4 t = texture2D(tMap, vUv); gl_FragColor = vec4(uCol * t.rgb, t.a * vA); }`;
class RingPool {
  constructor(tex, color, N = 160) {
    this.N = N; this.k = 0;
    const g = new THREE.InstancedBufferGeometry(); const pl = new THREE.PlaneGeometry(1, 1); g.index = pl.index; g.attributes.position = pl.attributes.position; g.attributes.uv = pl.attributes.uv;
    this.iC = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.iT = new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(-1e6), 4); this.iO = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
    for (const a of [this.iC, this.iT, this.iO]) a.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N; i++) this.iT.array[i * 4 + 1] = 1;
    g.setAttribute('iC', this.iC); g.setAttribute('iT', this.iT); g.setAttribute('iO', this.iO); g.instanceCount = N;
    this.mat = new THREE.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { uTime: { value: 0 }, tMap: { value: tex }, uCol: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  add(x, y, z, r0, r1, life, op, t, delay = 0) {
    const i = this.k++ % this.N;
    this.iC.array.set([x, y + 0.03, z, 0], i * 4); this.iT.array.set([t + delay, life, r0, r1], i * 4); this.iO.array.set([op, Math.random() * 6.283], i * 2);
    this.iC.needsUpdate = this.iT.needsUpdate = this.iO.needsUpdate = true;
  }
}
const CROWN_VS = `uniform float uAge, uR0, uR1, uH, uSeed; uniform vec2 uDir; varying float vHf; varying float vAng; varying vec3 vW; varying vec3 vRad;
  float h1(float x){ return fract(sin(x * 127.1 + uSeed * 31.7) * 43758.5453); }
  float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  void main(){
    float a = atan(position.z, position.x), hf = position.y; vHf = hf; vAng = a;
    vec2 d = vec2(cos(a), sin(a)); float asym = 1.0 + 0.55 * dot(d, uDir);
    float jag = n1(a * 4.0) * 0.6 + n1(a * 13.0 + 7.0) * 0.4;
    float t = clamp(uAge, 0.0, 1.0), rise = 4.0 * t * (1.0 - t) * 1.05;          // up fast, then the sheet falls back
    float r = mix(uR0, uR1, 1.0 - pow(1.0 - t, 2.0)) * (1.0 + hf * (0.35 + 0.5 * t) * asym);   // and leans outward as it climbs
    float y = hf * uH * asym * rise * (0.55 + 0.75 * jag);
    vec4 w = modelMatrix * vec4(d.x * r, y, d.y * r, 1.0); vW = w.xyz; vRad = vec3(d.x, 0.0, d.y);
    gl_Position = projectionMatrix * viewMatrix * w; }`;
const CROWN_FS = `uniform float uAge, uSeed, uOp; uniform vec3 uSun, uAmb, uSunDir; varying float vHf; varying float vAng; varying vec3 vW; varying vec3 vRad;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
  float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  void main(){
    float t = clamp(uAge, 0.0, 1.0);
    // [isl4] a continuous sheet of water low down that thins and tears as it climbs: whole near the base, holes opening in it
    // higher up, the rim breaking into jets; the sheet is clear water (dim, with the sky in it), white only where it is aerated
    float body = n2(vec2(vAng * 9.0, vHf * 2.6 - t * 1.5)) * 0.6 + n2(vec2(vAng * 23.0, vHf * 6.0 + t)) * 0.4;
    float jets = n2(vec2(vAng * 38.0, vHf * 1.4 - t * 2.5));
    float sheet = smoothstep(0.18 + vHf * 0.55 + t * 0.25, 0.42 + vHf * 0.4, body);
    float rim = smoothstep(0.55, 0.85, vHf) * smoothstep(0.55, 0.7, jets);
    float a = max(sheet * (1.0 - smoothstep(0.65, 1.0, vHf)), rim * (1.0 - smoothstep(0.92, 1.0, vHf))) * (0.4 + 0.6 * smoothstep(0.0, 0.1, vHf)) * pow(1.0 - t, 1.25) * uOp;
    if (a < 0.01) discard;
    vec3 V = normalize(cameraPosition - vW); float face = abs(dot(V, vRad)), fres = 0.06 + 0.94 * pow(1.0 - face, 4.0);
    float foam = clamp(0.35 + vHf * 0.6 + (1.0 - body) * 0.5, 0.0, 1.0);               // aerated (white) higher up and where it tears
    float back = pow(max(dot(-V, normalize(uSunDir)), 0.0), 6.0);                         // the sun shining through the sheet
    vec3 clear = uAmb * vec3(0.55, 0.75, 0.8) * (0.4 + 0.8 * fres) + uSun * back * vec3(0.5, 0.75, 0.7);
    vec3 white = uAmb * 1.05 + uSun * (0.45 + 0.4 * max(dot(vRad, normalize(uSunDir)), 0.0));
    gl_FragColor = vec4(mix(clear, white, foam), a * mix(0.55 + 0.45 * fres, 1.0, foam)); }`;
const DROP_VS = `attribute vec3 aV; attribute vec2 aT; uniform float uTime, uSea, uScale; varying float vA;
  void main(){ float t = uTime - aT.x; vec3 p = position + aV * t + vec3(0.0, -4.905, 0.0) * t * t;
    float live = step(0.0, t) * step(t, aT.y) * step(uSea - 0.03, p.y);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = live * (1.0 - smoothstep(aT.y * 0.7, aT.y, t));
    gl_PointSize = live * clamp(uScale * (0.012 + fract(aT.x * 91.7 + position.x * 7.3) * 0.03) / max(0.4, -mv.z), 1.2, 6.0);
    gl_Position = projectionMatrix * mv; }`;
const DROP_FS = `varying float vA; uniform vec3 uCol; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0 || vA < 0.01) discard; float hi = smoothstep(0.5, 0.0, length(p - vec2(-0.3, -0.3))); gl_FragColor = vec4(uCol * (0.75 + 0.6 * hi), vA * (1.0 - r * r) * 0.95); }`;
// [isl4] spray: soft clouds of fine drops thrown up with the crown, slowed by the air (drag), drifting and spreading as they
// fall back; analytic on the GPU like the droplets, lit by the scene's sun and sky
const SPRAY_VS = `attribute vec3 aV; attribute vec3 aT; uniform float uTime, uSea, uScale; varying float vA; varying float vS;
  void main(){ float t = uTime - aT.x, k = 1.6; float e = (1.0 - exp(-k * t)) / k;
    vec3 p = position + aV * e + vec3(0.0, -9.81, 0.0) * (t - e) / k;                            // linear drag: x = v(1-e^-kt)/k, gravity's terminal fall
    float live = step(0.0, t) * step(t, aT.y) * step(uSea - 0.2, p.y);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); float grow = 1.0 + t * 1.4;
    vA = live * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(aT.y * 0.45, aT.y, t)) * aT.z; vS = fract(aT.x * 13.7 + position.z);
    gl_PointSize = live * min(220.0, uScale * (0.35 + vS * 0.5) * grow / max(0.5, -mv.z));
    gl_Position = projectionMatrix * mv; }`;
const SPRAY_FS = `varying float vA; varying float vS; uniform vec3 uCol;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (r > 1.0 || vA < 0.005) discard;
    float c = n(gl_PointCoord * 5.0 + vS * 17.0) * 0.6 + n(gl_PointCoord * 13.0 - vS * 9.0) * 0.4;
    float a = (1.0 - smoothstep(0.25, 1.0, r)) * smoothstep(0.25, 0.75, c + (1.0 - r) * 0.35) * vA;
    gl_FragColor = vec4(uCol * (0.85 + 0.3 * (1.0 - p.y) * 0.5), a * 0.55); }`;
const SHADE_FS = `uniform float uDepth, uOp, uT; uniform vec3 uCol; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){ vec2 p = (vUv - 0.5) * 2.0; p += (vec2(n(vUv * 6.0 + uT * 0.7), n(vUv * 6.0 - uT * 0.6 + 3.0)) - 0.5) * (0.1 + uDepth * 0.04);   // refracted: the outline wobbles with the surface
    vec2 q = abs(p) - vec2(0.62, 0.78); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.2;         // a rounded box the car's size
    float soft = 0.08 + uDepth * 0.12, a = (1.0 - smoothstep(-soft, soft, d)) * uOp;
    gl_FragColor = vec4(uCol, a); }`;
class WaterFX {
  constructor(game) {
    this.game = game; this.time = 0; this.sched = []; this.boilT = 0;
    this.group = new THREE.Group(); this.group.name = 'waterfx';
    this.foam = new RingPool(ringTexture(true), 0xf2f6f6, 96); this.ripple = new RingPool(ringTexture(false), 0xdfe9ec, 200);
    this.group.add(this.foam.mesh, this.ripple.mesh);
    // crowns: two sheets (a tall inner one, a low wide outer one); each is one mesh reused per splash
    this.crowns = [0, 1].map(() => { const g = new THREE.CylinderGeometry(1, 1, 1, 72, 10, true); g.translate(0, 0.5, 0);
      const m = new THREE.ShaderMaterial({ vertexShader: CROWN_VS, fragmentShader: CROWN_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uAge: { value: 2 }, uR0: { value: 1 }, uR1: { value: 2 }, uH: { value: 2 }, uSeed: { value: 0 }, uDir: { value: new THREE.Vector2() }, uOp: { value: 0.9 }, uSun: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.6, 0.65, 0.7) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } } });
      const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.visible = false; me.renderOrder = 3; this.group.add(me); return { me, m, t: 0, dur: 1 }; });
    // droplets
    const N = this.dN = 1400, dp = new Float32Array(N * 3), dv = new Float32Array(N * 3), dt = new Float32Array(N * 2); for (let i = 0; i < N; i++) dt[i * 2] = -1e6;
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('aV', new THREE.BufferAttribute(dv, 3)); dg.setAttribute('aT', new THREE.BufferAttribute(dt, 2));
    this.drop = { p: dp, v: dv, t: dt, k: 0, g: dg };
    this.dropMat = new THREE.ShaderMaterial({ vertexShader: DROP_VS, fragmentShader: DROP_FS, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uSea: { value: -1e6 }, uScale: { value: 1000 }, uCol: { value: new THREE.Color(0.86, 0.92, 0.95) } } });
    this.drops = new THREE.Points(dg, this.dropMat); this.drops.frustumCulled = false; this.drops.renderOrder = 4; this.group.add(this.drops);
    { const N2 = this.sN = 360, sp = new Float32Array(N2 * 3), sv = new Float32Array(N2 * 3), st = new Float32Array(N2 * 3); for (let i = 0; i < N2; i++) st[i * 3] = -1e6;   // [isl4] spray clouds
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aV', new THREE.BufferAttribute(sv, 3)); sg.setAttribute('aT', new THREE.BufferAttribute(st, 3));
      this.spray = { p: sp, v: sv, t: st, k: 0, g: sg };
      this.sprayMat = new THREE.ShaderMaterial({ vertexShader: SPRAY_VS, fragmentShader: SPRAY_FS, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uSea: { value: -1e6 }, uScale: { value: 700 }, uCol: { value: new THREE.Color(1, 1, 1) } } });
      const pts = new THREE.Points(sg, this.sprayMat); pts.frustumCulled = false; pts.renderOrder = 5; this.group.add(pts); }
    // the body seen through the surface, and the foam collar round it at the waterline
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SHADE_FS,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uDepth: { value: 0 }, uOp: { value: 0 }, uT: { value: 0 }, uCol: { value: new THREE.Color(0.01, 0.07, 0.08) } } }));
    this.shade.visible = false; this.shade.frustumCulled = false; this.shade.renderOrder = 1; this.group.add(this.shade);
    this.collar = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTexture(true), transparent: true, depthWrite: false, color: 0xf0f4f4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    this.collar.visible = false; this.collar.frustumCulled = false; this.collar.renderOrder = 2; this.group.add(this.collar);
    // bubbles: a pool of points (round, bright rim) that rise and wobble
    const BN = this.bN = 400, pos = new Float32Array(BN * 3), sz = new Float32Array(BN);
    this.bub = { pos, sz, vel: new Float32Array(BN * 3), life: new Float32Array(BN), top: new Float32Array(BN), k: 0 };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    this.bubMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size; varying float vA; void main(){ vA = step(0.001, size); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * 600.0 / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0 || vA < 0.5) discard; float rim = smoothstep(0.55, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r)); float hi = smoothstep(0.25, 0.0, length(p - vec2(-0.35, -0.35))); gl_FragColor = vec4(vec3(0.85, 0.95, 1.0), rim * 0.75 + hi * 0.9 + 0.06); }',
    });
    this.points = new THREE.Points(g, this.bubMat); this.points.frustumCulled = false; this.group.add(this.points);
    // underwater: a full-screen layer drawn last in the scene (so it is in every frame and capture) and a dense blue-green
    // fog while the camera is under the surface, both deeper and darker with the camera's depth
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { uA: { value: 0 }, uT: { value: 0 }, uD: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform float uA, uT, uD; varying vec2 vUv; void main(){ vec2 p = vUv - 0.5; float r = length(p * vec2(1.3, 1.0)); float sh = 0.5 + 0.5 * sin(vUv.x * 23.0 + uT * 1.7) * sin(vUv.y * 17.0 - uT * 1.3); float ab = exp(-uD * 0.22); vec3 c = mix(vec3(0.05, 0.30, 0.31) * ab, vec3(0.01, 0.08, 0.10) * ab, smoothstep(0.0, 0.75, r)) + vec3(0.02, 0.05, 0.04) * sh * (1.0 - vUv.y) * ab; gl_FragColor = vec4(c, uA * (0.42 + 0.45 * smoothstep(0.1, 0.8, r) + 0.12 * (1.0 - ab))); }',
    }));
    this.veil.frustumCulled = false; this.veil.renderOrder = 10000; this.veil.visible = false; this.group.add(this.veil);
    // the surface seen from below (the sea sheet is one-sided): bright and rippled overhead, the light coming down through it;
    // a sphere round the camera, so nothing beyond it (the sky between far-clipped planes) shows through at the horizon
    this.lid = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, transparent: true, uniforms: { uT: { value: 0 }, uFog: { value: new THREE.Color() }, uSea: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT, uSea; uniform vec3 uFog; varying vec3 vW; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ vec3 V = normalize(vW - cameraPosition); vec3 c = uFog;
          if (V.y > 0.0) { float d = max(uSea - cameraPosition.y, 0.0) / max(V.y, 0.02); vec2 hp = cameraPosition.xz + V.xz * d;   // where the ray meets the surface overhead
            float rp = n(hp * 0.6 + uT * 0.4) * 0.6 + n(hp * 1.7 - uT * 0.7) * 0.4, win = smoothstep(0.55, 0.8, V.y);         // Snell's window straight up, mirror-dark outside it
            c = mix(mix(vec3(0.02, 0.12, 0.13), vec3(0.35, 0.62, 0.6) + rp * 0.25, win), uFog, smoothstep(4.0, 30.0, d)); }   // the water itself swallows it with distance
          gl_FragColor = vec4(c, 1.0); }` }));
    this.lid.frustumCulled = false; this.lid.visible = false; this.lid.renderOrder = 5; this.group.add(this.lid);
    this.atSaved = null;
    this.fogSaved = null;
  }
  _attach() { const root = this.game.scene; if (this.group.parent !== root) root.add(this.group); }
  // compatibility: one ring of the old kind (foam or ripple material picked by its texture)
  ring(x, y, z, r0, r1, life, mat, op) { (mat === 'foam' ? this.foam : this.ripple).add(x, y, z, r0, r1, life, op, this.time); }
  _drops(x, y, z, n, spread, up, vx, vz, life = 2.2, ringEvery = 9) {
    const D = this.drop, N = this.dN;
    for (let j = 0; j < n; j++) {
      const i = D.k++ % N, a = Math.random() * 6.2831853, rr = Math.sqrt(Math.random()), ox = Math.cos(a) * rr * spread * 0.45, oz = Math.sin(a) * rr * spread * 0.45;
      const vy = up * (0.45 + Math.random() * 0.8), out = 0.8 + Math.random() * 1.8;
      const px = x + ox, py = y + 0.1 + Math.random() * 0.4, pz = z + oz, wx = Math.cos(a) * out * (0.6 + spread * 0.18) + vx * (0.15 + Math.random() * 0.25), wz = Math.sin(a) * out * (0.6 + spread * 0.18) + vz * (0.15 + Math.random() * 0.25);
      D.p.set([px, py, pz], i * 3); D.v.set([wx, vy, wz], i * 3); D.t.set([this.time, life], i * 2);
      if (j % ringEvery === 0) { const tl = (vy + Math.sqrt(vy * vy + 19.62 * Math.max(0, py - y))) / 9.81; if (tl < life) this.sched.push({ t: this.time + tl, x: px + wx * tl, z: pz + wz * tl, y }); }   // where it comes down: a small ring
    }
    D.g.attributes.position.needsUpdate = D.g.attributes.aV.needsUpdate = D.g.attributes.aT.needsUpdate = true;
  }
  // the moment of entry: crown sheets, droplets, foam ring, ripples (scaled by the impact energy), plus the director's plumes
  splash(x, y, z, vx, vz, sp, vy) {
    this._attach(); const G = this.game, fx = G.fxw, m = (G.veh && G.veh.S && G.veh.S.mass) || 1300, low = fx && fx.low;
    vy = vy || 0; const E = 0.5 * m * (sp * sp * 0.35 + vy * vy) / 1000, k = clamp(0.45 + Math.sqrt(E) / 9, 0.45, 1.7);   // ~0.6 at a crawl off the jetty, ~1.4 flat out
    this.dropMat.uniforms.uSea.value = y;
    if (fx && fx.splash) fx.splash(x, y, z, vx, vz, sp + vy);
    if (fx && fx.plume) {
      const nS = low ? 10 : 22;
      for (let j = 0; j < nS; j++) {   // white spray thrown up and out over the crown, densest on the side it came in moving
        const a = (j / nS) * 6.2831853 + Math.random() * 0.3, r = 0.8 + Math.random() * 1.4, fw = Math.max(0, Math.cos(a) * vx + Math.sin(a) * vz) / Math.max(1, Math.hypot(vx, vz));
        _v.set(x + Math.cos(a) * r, y + 0.3, z + Math.sin(a) * r); _v2.set(Math.cos(a) * (1.6 + fw * 2) * k + vx * 0.25, (3.5 + 5 * Math.random()) * k * (0.8 + fw * 0.5), Math.sin(a) * (1.6 + fw * 2) * k + vz * 0.25);
        fx.plume.emit(_v, _v2, 1, { dt: 0.05, tint: _c.setRGB(0.95, 0.97, 0.99), opacity: 0.85, life: 1.2 + Math.random() * 0.9, size: 1.1 + 1.6 * k });
      }
      for (let j = 0; j < 8; j++) { _v.set(x + (Math.random() - 0.5) * 4, y + 0.3, z + (Math.random() - 0.5) * 4); _v2.set((Math.random() - 0.5) * 2, 0.5 + Math.random(), (Math.random() - 0.5) * 2); fx.plume.emit(_v, _v2, 1, { dt: 0.05, tint: _c.setRGB(0.9, 0.94, 0.96), opacity: 0.4, life: 3.2, size: 3 + 2 * k }); }   // low mist that hangs
    }
    const sl = Math.hypot(vx, vz) || 1, dx = vx / sl * Math.min(1, sp / 8), dz = vz / sl * Math.min(1, sp / 8);
    const C = this.crowns, env = G.level && G.level.env, sun = new THREE.Color(env ? env.sunColor : 0xffffff).multiplyScalar(((env && env.sunIntensity) || 3) / 6), amb = new THREE.Color(env ? env.hemiSky : 0x9cb0c8).multiplyScalar(((env && env.ambient) || 1) * 0.55);
    [[1.2, 2.2 + 1.2 * k, 2.0 + 3.0 * k, 0.8 + 0.25 * k, 0.9], [1.9, 3.4 + 2.2 * k, 0.6 + 0.9 * k, 1.1 + 0.3 * k, 0.45]].forEach(([r0, r1, h, dur, op], j) => {
      const c = C[j]; c.me.position.set(x + dx * 0.6, y - 0.05, z + dz * 0.6); c.t = 0; c.dur = dur; c.me.visible = true;
      Object.assign(c.m.uniforms.uR0, { value: r0 }); c.m.uniforms.uR1.value = r1; c.m.uniforms.uH.value = h; c.m.uniforms.uSeed.value = Math.random() * 10; c.m.uniforms.uDir.value.set(dx, dz); c.m.uniforms.uOp.value = op; c.m.uniforms.uAge.value = 0;
      c.m.uniforms.uSun.value.copy(sun); c.m.uniforms.uAmb.value.copy(amb); if (env && env.sunDir) c.m.uniforms.uSunDir.value.copy(env.sunDir);
    });
    { // [isl4] the spray: clouds of fine drops round the crown, thrown highest on the side the car came in moving
      const S2 = this.spray, N2 = this.sN, n2 = low ? 70 : 150, lit = this.dropMat.uniforms.uCol.value;
      lit.copy(amb).multiplyScalar(1.15).add(_c.copy(sun).multiplyScalar(0.55)); lit.r = Math.min(lit.r, 1.4); lit.g = Math.min(lit.g, 1.4); lit.b = Math.min(lit.b, 1.45);
      this.sprayMat.uniforms.uCol.value.copy(lit); this.sprayMat.uniforms.uSea.value = y;
      for (let j = 0; j < n2; j++) {
        const i = S2.k++ % N2, a = Math.random() * 6.2831853, rr = (0.8 + Math.random() * 1.6) * (0.7 + 0.3 * k), fw = Math.max(0, Math.cos(a) * dx + Math.sin(a) * dz);
        const up = (2.5 + Math.random() * 6.5) * k * (0.8 + 0.6 * fw), out = (1.5 + Math.random() * 3.5) * k;
        S2.p.set([x + Math.cos(a) * rr, y + 0.2 + Math.random() * 0.6, z + Math.sin(a) * rr], i * 3); S2.v.set([Math.cos(a) * out + vx * 0.3, up, Math.sin(a) * out + vz * 0.3], i * 3);
        S2.t.set([this.time + Math.random() * 0.12, 1.6 + Math.random() * 1.6 * k, 0.6 + Math.random() * 0.4], i * 3);
      }
      S2.g.attributes.position.needsUpdate = S2.g.attributes.aV.needsUpdate = S2.g.attributes.aT.needsUpdate = true;
    }
    this._drops(x + dx, y, z + dz, low ? 260 : 620, 2.6 + 1.6 * k, 4.5 * k + 1.5, vx * 0.6, vz * 0.6, 2.4, low ? 14 : 8);
    const t = this.time;
    this.foam.add(x, y, z, 1.8, 5 + 3.2 * k, 3.2, 0.95, t);                                  // foam thrown out
    this.foam.add(x, y, z, 1.4, 3.4, 7.5, 0.6, t, 0.3);                                       // the churned patch left behind
    for (let i = 0; i < 5; i++) this.ripple.add(x, y, z, 2.2 + i * 1.1, 15 + 9 * k + i * 6, 4.5 + i * 0.9, 0.75 - i * 0.12, t, i * 0.18);   // ripples running out
  }
  bubbles(com, q, wY, tw) {
    this._attach(); const B = this.bub, N = this.bN, n = tw < 1.5 ? 6 : 3;
    for (let j = 0; j < n; j++) {
      const i = B.k++ % N; _v.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.2) * 0.9, (Math.random() - 0.5) * 3.6).applyQuaternion(q).add(com);
      if (_v.y > wY - 0.05) continue;
      B.pos[i * 3] = _v.x; B.pos[i * 3 + 1] = _v.y; B.pos[i * 3 + 2] = _v.z; B.sz[i] = 0.012 + Math.random() * (tw < 1.5 ? 0.05 : 0.03);
      B.vel[i * 3] = (Math.random() - 0.5) * 0.3; B.vel[i * 3 + 1] = 0.6 + Math.random() * 0.9; B.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.3; B.life[i] = 4; B.top[i] = wY;
    }
  }
  update(dt, camera) {
    this.time += dt; const t = this.time;
    this.foam.mat.uniforms.uTime.value = this.ripple.mat.uniforms.uTime.value = this.dropMat.uniforms.uTime.value = this.sprayMat.uniforms.uTime.value = t;
    for (const c of this.crowns) if (c.me.visible) { c.t += dt; const a = c.t / c.dur; c.m.uniforms.uAge.value = a; if (a >= 1) c.me.visible = false; }
    for (let i = this.sched.length - 1; i >= 0; i--) { const S = this.sched[i]; if (S.t <= t) { this.ripple.add(S.x, S.y, S.z, 0.05, 0.5 + Math.random() * 0.6, 0.9 + Math.random() * 0.5, 0.55, t); this.sched.splice(i, 1); } }
    const B = this.bub; let live = 0;
    for (let i = 0; i < this.bN; i++) {
      if (B.life[i] <= 0) continue; B.life[i] -= dt; live++;
      B.pos[i * 3] += (B.vel[i * 3] + Math.sin(t * 9 + i) * 0.15) * dt; B.pos[i * 3 + 1] += B.vel[i * 3 + 1] * dt; B.pos[i * 3 + 2] += (B.vel[i * 3 + 2] + Math.cos(t * 8 + i * 1.7) * 0.15) * dt;
      B.vel[i * 3 + 1] = Math.min(1.8, B.vel[i * 3 + 1] + dt * 0.6);
      if (B.pos[i * 3 + 1] > B.top[i] || B.life[i] <= 0) { B.life[i] = 0; B.sz[i] = 0; }
    }
    if (live || this._live) { this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.size.needsUpdate = true; } this._live = live;
    // the sinking body: its shape through the surface, the foam collar while it floats, air boiling up as it goes down
    const G = this.game, F = G.run && G.run.fall, M = G.model;
    if (F && F.tw >= 0 && M) {
      const dims = M.dims || {}, Lc = (G.veh.S.length || dims.length || 4.5), Wc = (G.veh.S.width || dims.width || 1.8), depth = Math.max(0, F.wY - F.com.y), fw = _v.set(0, 0, -1).applyQuaternion(F.q), yaw = Math.atan2(fw.x, fw.z);
      this.shade.visible = true; this.shade.position.set(F.com.x, F.wY + 0.02, F.com.z); this.shade.rotation.set(0, yaw, 0); this.shade.scale.set(Wc * (1.15 + depth * 0.12), 1, Lc * (1.05 + depth * 0.1));
      const U = this.shade.material.uniforms; U.uDepth.value = depth; U.uT.value = t; U.uOp.value = 0.62 * Math.min(1, F.tw * 3) * Math.exp(-depth * 0.32) * clamp(1.2 - F.tw / 4, 0, 1);
      const afloat = clamp(1 - depth / 1.2, 0, 1) * Math.min(1, F.tw * 4);
      this.collar.visible = afloat > 0.02; this.collar.position.set(F.com.x, F.wY + 0.035, F.com.z); this.collar.rotation.set(0, yaw, 0); this.collar.scale.set(Wc * 1.25, 1, Lc * 1.05); this.collar.material.opacity = 0.85 * afloat;
      this.boilT -= dt;
      if (this.boilT <= 0 && F.tw > 0.25 && F.tw < 3.6) {   // pockets of air from the cabin and the engine bay breaking the surface
        this.boilT = 0.18 + Math.random() * (F.tw < 1.5 ? 0.25 : 0.6);
        const bx = F.com.x + (Math.random() - 0.5) * Wc, bz = F.com.z + (Math.random() - 0.5) * Lc * 0.8, big = F.tw < 1.6 ? 1 : 0.6;
        this.foam.add(bx, F.wY, bz, 0.15, (0.6 + Math.random() * 0.9) * big, 1.4 + Math.random(), 0.8, t);
        this.ripple.add(bx, F.wY, bz, 0.3, (2 + Math.random() * 2.5) * big, 2.2, 0.5, t);
        this._drops(bx, F.wY, bz, 10 + Math.floor(14 * big), 0.5, 1.2 * big, 0, 0, 0.9, 99);
      }
    } else { this.shade.visible = false; this.collar.visible = false; }
    // the camera under the surface: tint (the water level near the car while a fall runs)
    const under = F && camera ? clamp((F.wY - camera.position.y) / 0.25, 0, 1) : 0, cd = F && camera ? Math.max(0, F.wY - camera.position.y) : 0;
    const fog = this.game.scene.fog;
    this.veil.visible = under > 0.01; this.veil.material.uniforms.uA.value = under; this.veil.material.uniforms.uT.value = t; this.veil.material.uniforms.uD.value = cd;
    if (fog && under > 0.01) { if (!this.fogSaved) this.fogSaved = { c: fog.color.clone(), d: fog.density }; fog.color.copy(this.fogSaved.c).lerp(_c.setRGB(0.03, 0.17, 0.19).multiplyScalar(Math.exp(-cd * 0.2)), under); fog.density = this.fogSaved.d + (0.2 + cd * 0.03 - this.fogSaved.d) * under; }
    else if (fog && this.fogSaved) { fog.color.copy(this.fogSaved.c); fog.density = this.fogSaved.d; this.fogSaved = null; }
    // [isl4] the scene's own atmosphere becomes water while the camera is under: a few metres of visibility, blue-green,
    // darker with depth (every material is fogged through ATMOS); the surface overhead from below
    const AU = ATMOS.uniforms;
    if (under > 0.01) {
      if (!this.atSaved) this.atSaved = { f: AU.uAtFog.value.clone(), f2: AU.uAtFog2.value.clone(), c: AU.uAtFogCol.value.clone(), s: AU.uAtSunCol.value.clone(), m: AU.uAtMist.value.clone(), k: AU.uAtSky.value.clone() };
      const S = this.atSaved, ab = Math.exp(-cd * 0.18);
      AU.uAtFog.value.set(S.f.x, S.f.y, S.f.z, 1.0); AU.uAtFog2.value.set(S.f2.x + (0.14 - S.f2.x) * under, S.f2.y, 0, S.f2.w); AU.uAtMist.value.x = S.m.x * (1 - under); AU.uAtSky.value.x = S.k.x * (1 - under);
      AU.uAtFogCol.value.copy(S.c).lerp(_c.setRGB(0.02 * ab, 0.13 * ab, 0.14 * ab), under); AU.uAtSunCol.value.copy(AU.uAtFogCol.value);
      this.lid.visible = true; this.lid.position.copy(camera.position); this.lid.material.uniforms.uT.value = t; this.lid.material.uniforms.uSea.value = F.wY; this.lid.material.uniforms.uFog.value.copy(AU.uAtFogCol.value);
    } else {
      if (this.atSaved) { const S = this.atSaved; AU.uAtFog.value.copy(S.f); AU.uAtFog2.value.copy(S.f2); AU.uAtFogCol.value.copy(S.c); AU.uAtSunCol.value.copy(S.s); AU.uAtMist.value.copy(S.m); AU.uAtSky.value.copy(S.k); this.atSaved = null; }
      this.lid.visible = false;
    }
  }
  dispose() { if (this.group.parent) this.group.parent.remove(this.group); }
}

// soft white foam ring (broken, frothy) or a thin ripple ring, on a transparent canvas
function ringTexture(foam) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), C = 128;
  if (foam) {
    for (let k = 0; k < 2600; k++) {
      const a = Math.random() * 6.2831853, rr = (0.55 + (Math.random() - 0.5) * 0.5 * Math.random()) * C, s = 1 + Math.random() * 4;
      g.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.25})`; g.beginPath(); g.arc(C + Math.cos(a) * rr, C + Math.sin(a) * rr, s, 0, 7); g.fill();
    }
    for (let k = 0; k < 500; k++) { const a = Math.random() * 6.2831853, rr = Math.random() * 0.45 * C; g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; g.beginPath(); g.arc(C + Math.cos(a) * rr, C + Math.sin(a) * rr, 2 + Math.random() * 5, 0, 7); g.fill(); }
  } else {
    const gr = g.createRadialGradient(C, C, C * 0.86, C, C, C * 0.99); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
