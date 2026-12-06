// FULL LOCK — tyre marks.
//
//   const skids = new SkidMarks(scene, { max: 6000 });
//   skids.mark(wheelIndex, pos, normal, width, intensity, heading);   // every physics step while a tyre slides
//   skids.lift(wheelIndex);                                           // ends the current strip
//   skids.clear();
//
// One mesh, one ring buffer of quads (`max` segments shared by all wheels). Every strip is a polyline of committed
// points plus a floating head edge that follows the tyre, so the mark always reaches the contact patch and joints
// are mitred (shared edges → no gaps or overlaps at any speed / step rate). Rubber is drawn as a MULTIPLY over
// whatever is underneath (dst × mix(1, rubber, a)), with soft shoulders, streaks along the direction of travel and
// asphalt grain showing through light marks. Marks only disappear when the ring wraps onto them.
import * as THREE from 'three';
import { streamBuffer, streamUpload } from './stage.js';

const STRIDE = 8;          // x y z | u(-1..1) v(m) alpha | width(m) seed
const VERT = /* glsl */`
attribute vec3 aData;
attribute vec2 aW;
varying vec3 vD; varying vec2 vW; varying vec2 vXZ;
#ifdef USE_FOG
  varying float vFogDepth;
#endif
void main(){
  vD = aData; vW = aW; vXZ = position.xz;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  #ifdef USE_FOG
    vFogDepth = -mv.z;
  #endif
}`;
const FRAG = /* glsl */`
uniform vec3 uRubber; uniform float uOpacity;
varying vec3 vD; varying vec2 vW; varying vec2 vXZ;
#ifdef USE_FOG
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(h1(i), h1(i + 1.0), f); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
void main(){
  float au = abs(vD.x);
  float edge = 1.0 - smoothstep(0.55, 1.0, au);
  // under slip the shoulders load up and lay a touch more rubber than the crown
  float shoulder = 0.86 + 0.22 * smoothstep(0.15, 0.7, au);
  float x = (vD.x * 0.5 + 0.5) * vW.x;                       // metres across the mark
  // [water] the seed's whole part carries how wet the tire was (0..7): a wet tire lays little rubber (the water cools and
  // lubricates the tread) and a smooth even trace, without the dry mark's ribs and grain; the dark glossy wet streak beside
  // it is the road shader's (fx/puddles.js field), and that one evaporates
  float wetS = floor(vW.y) / 7.0;
  float sd = fract(vW.y) * 37.0;
  // streaks run along the direction of travel: fast variation across, very slow along
  float wob = (n2(vec2(vD.y * 0.35, sd)) - 0.5) * 0.02;
  float ribs = n1((x + wob) * 60.0 + sd) * 0.55 + n1((x + wob) * 170.0 + sd * 3.0) * 0.45;
  float along = n2(vec2(x * 22.0 + sd, vD.y * 0.9));
  float streak = mix(0.50, 1.0, ribs) * mix(0.78, 1.0, along);
  // rubber catches on the high stones first: light marks are grainy, heavy ones fill in
  float grain = n2(vXZ * 55.0) * 0.6 + n2(vXZ * 140.0) * 0.4;
  streak = mix(streak, 0.8 + 0.2 * along, wetS);
  float a = vD.z * edge * shoulder * streak;
  a = mix(a * (0.25 + 1.5 * grain), a, max(smoothstep(0.25, 0.85, a), wetS * 0.7));
  a *= 1.0 - 0.62 * wetS;
  a = clamp(a, 0.0, 1.0) * uOpacity;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  gl_FragColor = vec4(mix(vec3(1.0), uRubber, a), 1.0);
}`;

export class SkidMarks {
  /**
   * @param {THREE.Scene} scene
   * @param {{ max?: number, wheels?: number, minStep?: number, lift?: number, patch?: number, opacity?: number, rubber?: THREE.ColorRepresentation }} opts
   *   max = segments (quads) kept in total · minStep = metres between committed points · lift = offset above the surface
   *   patch = contact-patch length (a tyre sliding sideways lays a mark this wide, not tyre-width wide)
   */
  constructor(scene, opts = {}) {
    this.scene = scene;
    const max = this.max = Math.max(16, opts.max ?? 6000);
    const nW = opts.wheels ?? 4;
    this.minStep = opts.minStep ?? 0.08; this.maxStep = opts.maxStep ?? 0.7;   // [pg2] see mark(): the longest a straight segment gets
    this.liftH = opts.lift ?? 0.012;
    this.patch = opts.patch ?? 0.17;
    this._buf = new Float32Array(max * 4 * STRIDE);
    const ib = this._ib = streamBuffer(new THREE.InterleavedBuffer(this._buf, STRIDE));
    const geo = this.geometry = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    geo.setAttribute('aData', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    geo.setAttribute('aW', new THREE.InterleavedBufferAttribute(ib, 2, 6));
    const index = max * 4 > 65535 ? new Uint32Array(max * 6) : new Uint16Array(max * 6);
    for (let s = 0, v = 0, o = 0; s < max; s++, v += 4) { index[o++] = v; index[o++] = v + 1; index[o++] = v + 2; index[o++] = v + 2; index[o++] = v + 1; index[o++] = v + 3; }
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setDrawRange(0, 0);
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      // what full-strength rubber multiplies the lit road by (linear). The scene is HDR now: 0.24 is a heavy fresh mark, passes build up
      uRubber: { value: opts.rubber && opts.rubber.isColor ? opts.rubber.clone() : new THREE.Color().setRGB(0.24, 0.24, 0.25) }, uOpacity: { value: opts.opacity ?? 0.94 },
    }]);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, fog: true, toneMapped: false,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const mesh = this.mesh = new THREE.Mesh(geo, this.material);
    mesh.name = 'SkidMarks'; mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.matrixAutoUpdate = false;
    mesh.onBeforeRender = () => this._flush();
    scene.add(mesh);
    this._next = 0; this._used = 0; this._lo = Infinity; this._hi = -1; this._all = false;
    this._w = [];
    for (let i = 0; i < nW; i++) this._w.push({ active: false, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, a: 0, wd: 0, dist: 0, seed: 0, head: -1, prev: -1, pdx: 0, pdy: 0, pdz: 0 });
    this._seed = 0.137;
    this.wet = null;   // [water] per-wheel tire wetness 0..1 (fx/puddles.js), or null
  }

  /**
   * @param wheelIndex 0..3 [FL, FR, RL, RR]   @param pos contact point (world)   @param normal surface normal (world)
   * @param width tyre width (m)   @param intensity 0..1   @param heading wheel/car yaw (Object3D.rotation.y, forward = −Z);
   *   only used to narrow the mark when the tyre slides sideways, omit it for a constant-width mark
   */
  mark(wheelIndex, pos, normal, width, intensity, heading) {
    const st = this._w[wheelIndex];
    if (!st) return;
    if (!(intensity > 0.015)) { if (st.active) this.lift(wheelIndex); return; }
    if (intensity > 1) intensity = 1;
    // [water] how wet this tire is (fx/puddles.js sets skids.wet on maps with standing water): a thinner, lighter trace
    const wq = this.wet ? Math.round(Math.min(1, this.wet[wheelIndex] || 0) * 7) : 0;
    if (wq) width *= 1 - 0.035 * wq;
    const nx = normal ? normal.x : 0, ny = normal ? normal.y : 1, nz = normal ? normal.z : 0;
    if (!st.active) {
      st.active = true; st.x = pos.x; st.y = pos.y; st.z = pos.z; st.nx = nx; st.ny = ny; st.nz = nz;
      st.a = 0; st.wd = width; st.dist = 0; st.head = -1; st.prev = -1;
      this._seed = (this._seed * 7.31 + 0.193) % 1; st.seed = this._seed;
      return;
    }
    let dx = pos.x - st.x, dy = pos.y - st.y, dz = pos.z - st.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.004) return;
    if (len > 6) { this.lift(wheelIndex); this.mark(wheelIndex, pos, normal, width, intensity, heading); return; }   // teleport
    dx /= len; dy /= len; dz /= len;
    // effective width: tyre width seen along the travel direction + contact-patch length seen across it
    let wEff = width;
    if (heading === heading && heading !== undefined && heading !== null) {
      const c = Math.abs(-Math.sin(heading) * dx - Math.cos(heading) * dz);
      wEff = width * c + this.patch * Math.sqrt(Math.max(0, 1 - c * c));
      if (wEff < width * 0.45) wEff = width * 0.45;
    }
    const buf = this._buf, lh = this.liftH;
    const fresh = st.head < 0;
    if (fresh) {
      const s = st.head = this._alloc();
      // start edge: mitre with the previous segment of this strip, or square on the first one
      let mx = dx, my = dy, mz = dz;
      if (st.prev >= 0) { mx += st.pdx; my += st.pdy; mz += st.pdz; const ml = Math.hypot(mx, my, mz); if (ml > 0.2) { mx /= ml; my /= ml; mz /= ml; } else { mx = dx; my = dy; mz = dz; } }
      let sx = st.ny * mz - st.nz * my, sy = st.nz * mx - st.nx * mz, sz = st.nx * my - st.ny * mx;
      const sl = Math.hypot(sx, sy, sz) || 1; const hw = st.wd * 0.5 / sl; sx *= hw; sy *= hw; sz *= hw;
      const bx = st.x + st.nx * lh, by = st.y + st.ny * lh, bz = st.z + st.nz * lh;
      const o = s * 4 * STRIDE;
      this._vert(o, bx - sx, by - sy, bz - sz, -1, st.dist, st.a, st.wd, st.seed + wq);
      this._vert(o + STRIDE, bx + sx, by + sy, bz + sz, 1, st.dist, st.a, st.wd, st.seed + wq);
      if (st.prev >= 0) {                                     // make the previous end edge identical (shared joint)
        const p = st.prev * 4 * STRIDE + 2 * STRIDE;
        buf[p] = bx - sx; buf[p + 1] = by - sy; buf[p + 2] = bz - sz;
        buf[p + STRIDE] = bx + sx; buf[p + STRIDE + 1] = by + sy; buf[p + STRIDE + 2] = bz + sz;
        this._touch(st.prev);
      }
    }
    // floating end edge at the tyre
    const a = st.a + (intensity - st.a) * 0.6;
    let sx = ny * dz - nz * dy, sy = nz * dx - nx * dz, sz = nx * dy - ny * dx;
    const sl = Math.hypot(sx, sy, sz) || 1; const hw = wEff * 0.5 / sl; sx *= hw; sy *= hw; sz *= hw;
    const ex = pos.x + nx * lh, ey = pos.y + ny * lh, ez = pos.z + nz * lh;
    const o = st.head * 4 * STRIDE + 2 * STRIDE;
    this._vert(o, ex - sx, ey - sy, ez - sz, -1, st.dist + len, a, wEff, st.seed + wq);
    this._vert(o + STRIDE, ex + sx, ey + sy, ez + sz, 1, st.dist + len, a, wEff, st.seed + wq);
    this._touch(st.head);
    // [pg2] adaptive spacing: a point is committed every minStep only while the mark bends (> ~2.4 deg), fades or narrows;
    // along a steady line the floating edge stretches up to maxStep first. Same look, 3-6x fewer segments, so the ring of
    // `max` segments holds minutes of doughnuts and drifting instead of ~20 s before the oldest marks are overwritten.
    let commit = len >= this.minStep;
    if (commit && st.prev >= 0 && len < this.maxStep) commit = dx * st.pdx + dy * st.pdy + dz * st.pdz < 0.99912 || Math.abs(a - st.a) > 0.08 || Math.abs(wEff - st.wd) > 0.12 * st.wd;
    if (commit) {                                             // commit this point, the next call opens a new segment
      st.x = pos.x; st.y = pos.y; st.z = pos.z; st.nx = nx; st.ny = ny; st.nz = nz;
      st.a = a; st.wd = wEff; st.dist += len; st.prev = st.head; st.head = -1; st.pdx = dx; st.pdy = dy; st.pdz = dz;
    }
  }

  /** End the strip of this wheel (fades out over its last segment). */
  lift(wheelIndex) {
    const st = this._w[wheelIndex];
    if (!st || !st.active) return;
    const s = st.head >= 0 ? st.head : st.prev;
    if (s >= 0) { const o = s * 4 * STRIDE + 2 * STRIDE; this._buf[o + 5] = 0; this._buf[o + STRIDE + 5] = 0; this._touch(s); }
    st.active = false; st.head = -1; st.prev = -1;
  }

  clear() {
    this._buf.fill(0); this._next = 0; this._used = 0; this._all = true;
    for (const st of this._w) { st.active = false; st.head = -1; st.prev = -1; }
    this.geometry.setDrawRange(0, 0);
  }

  dispose() { this.scene.remove(this.mesh); this.geometry.dispose(); this.material.dispose(); }

  _vert(o, x, y, z, u, v, a, w, seed) {
    const b = this._buf;
    b[o] = x; b[o + 1] = y; b[o + 2] = z; b[o + 3] = u; b[o + 4] = v; b[o + 5] = a; b[o + 6] = w; b[o + 7] = seed;
  }

  _alloc() {
    const max = this.max, s = this._next;
    this._next = (s + 1) % max;
    if (this._used < max) { this._used++; this.geometry.setDrawRange(0, this._used * 6); }
    else {
      // the ring has wrapped: `s` (the oldest mark) is being overwritten; taper the one that is next in line
      const nx = this._next;
      let mine = false;
      for (const st of this._w) if (st.head === nx || st.prev === nx) mine = true;
      if (!mine) { const o = nx * 4 * STRIDE; this._buf[o + 5] = 0; this._buf[o + STRIDE + 5] = 0; this._touch(nx); }
    }
    // collapse the segment until its edges are written
    const o = s * 4 * STRIDE; this._buf.fill(0, o, o + 4 * STRIDE);
    this._touch(s);
    return s;
  }

  _touch(s) { if (s < this._lo) this._lo = s; if (s > this._hi) this._hi = s; }

  /**
   * Send this frame's changes to the GPU. Called by the effects director before the frame renders (and from
   * onBeforeRender as a fallback). The used part of the buffer is re-specified whole: see streamUpload in stage.js.
   */
  flush() { this._flush(); }
  _flush() {
    if (this._hi < 0 && !this._all) return;
    streamUpload(this._ib, (this._all ? this.max : Math.max(1, this._used)) * 4 * STRIDE);
    this._lo = Infinity; this._hi = -1; this._all = false;
  }
}
