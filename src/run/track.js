// A run's flight line: built "turtle style" from segments (length + turn + channel values), resampled
// every DS metres. Channels (floor half-width, rim height, river width, ...) are smoothed along the path
// and drive the terrain bake, water, scatter, gates and guidance.
import * as THREE from 'three';

export const CHANNELS = {
  w: 70,        // valley floor half-width (m)
  rim: 260,     // minimum wall height above the floor (m)
  run: 170,     // horizontal distance over which the walls rise to the rim (m)
  river: 14,    // river half-width (0 = dry)
  spires: 0,    // 0..1 density of rock towers standing on the valley floor
  terrace: 0,   // 0..1 strength of stepped strata on the walls
  mamp: 1,      // mountain amplitude multiplier beyond the rim
  fly: 55,      // ideal flight height above the floor (m)
  meander: 0.35,// river wander as a fraction of w
  rough: 1,     // wall roughness multiplier
  rw: 0,        // paved road half-width (0 = no road; drift maps)
  bank: 0,      // road camber, radians (+ = right side lower)
};
const CH_NAMES = Object.keys(CHANNELS);
const DEG = Math.PI / 180;

function boxSmooth(a, r, passes = 2) {
  const n = a.length; let src = a, dst = new Float32Array(n);
  for (let p = 0; p < passes; p++) {
    let acc = 0;
    for (let i = -r; i <= r; i++) acc += src[Math.min(n - 1, Math.max(0, i))];
    for (let i = 0; i < n; i++) {
      dst[i] = acc / (2 * r + 1);
      acc += src[Math.min(n - 1, i + r + 1)] - src[Math.max(0, i - r)];
    }
    const t = src; src = dst; dst = (t === a) ? new Float32Array(n) : t;
  }
  return src;
}

export class Track {
  // def: { start: {x, z, y, heading(deg)}, segs: [{ len, turn(deg, +right), dy, ...channels, tag }], ds }
  constructor(def) {
    const ds = this.ds = def.ds || 8;
    const lead = def.lead ?? 900, tail = def.tail ?? 900;      // straight run-in / run-out beyond the course
    const segs = [{ len: lead, turn: 0, dy: 0, _pad: true }, ...def.segs, { len: tail, turn: 0, dy: 0, _pad: true }];
    let total = 0; for (const s of segs) total += s.len;
    const n = this.n = Math.ceil(total / ds) + 1;
    this.length = (n - 1) * ds;
    this.s0 = lead; this.s1 = this.length - tail;              // playable range
    const head = new Float32Array(n), slope = new Float32Array(n);
    const ch = {}; for (const k of CH_NAMES) ch[k] = new Float32Array(n);
    this.tags = [];
    const cur = { ...CHANNELS, ...(def.defaults || {}) };
    let i = 0, sAcc = 0, h = (def.start.heading || 0) * DEG;
    for (const sg of segs) {
      for (const k of CH_NAMES) if (sg[k] !== undefined) cur[k] = sg[k];
      const cnt = Math.max(1, Math.round(sg.len / ds));
      const dh = -(sg.turn || 0) * DEG / cnt, sl = (sg.dy || 0) / sg.len;
      if (sg.tag) this.tags.push({ tag: sg.tag, s0: sAcc, s1: sAcc + sg.len, seg: sg });
      for (let j = 0; j < cnt && i < n; j++, i++) {
        h += dh; head[i] = h; slope[i] = sl;
        for (const k of CH_NAMES) ch[k][i] = cur[k];
      }
      sAcc += sg.len;
    }
    for (; i < n; i++) { head[i] = h; slope[i] = 0; for (const k of CH_NAMES) ch[k][i] = cur[k]; }
    const R = Math.max(2, Math.round((def.smooth || 110) / ds));
    this.head = boxSmooth(head, R);
    const sl = boxSmooth(slope, R);
    this.ch = {}; for (const k of CH_NAMES) this.ch[k] = boxSmooth(ch[k], R);
    this.px = new Float32Array(n); this.py = new Float32Array(n); this.pz = new Float32Array(n);
    let x = def.start.x || 0, y = def.start.y || 0, z = def.start.z || 0;
    for (let k = 0; k < n; k++) {
      this.px[k] = x; this.py[k] = y; this.pz[k] = z;
      x += Math.sin(this.head[k]) * ds; z += Math.cos(this.head[k]) * ds; y += sl[k] * ds;
    }
    // river centre offset (signed lateral metres)
    this.riverT = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const s = k * ds;
      this.riverT[k] = (def.riverSide ?? 0) * (this.ch.w[k] + this.ch.river[k]) + (Math.sin(s * 0.0041 + 1.3) * 0.6 + Math.sin(s * 0.0093 + 4.1) * 0.4) * this.ch.w[k] * this.ch.meander[k];
    }
    this.bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, minY: Infinity, maxY: -Infinity };
    for (let k = 0; k < n; k++) {
      const b = this.bounds;
      b.minX = Math.min(b.minX, this.px[k]); b.maxX = Math.max(b.maxX, this.px[k]);
      b.minZ = Math.min(b.minZ, this.pz[k]); b.maxZ = Math.max(b.maxZ, this.pz[k]);
      b.minY = Math.min(b.minY, this.py[k]); b.maxY = Math.max(b.maxY, this.py[k]);
    }
  }

  _idx(s) { const f = Math.min(this.n - 1.001, Math.max(0, s / this.ds)); const i = Math.floor(f); return [i, f - i]; }
  x(s) { const [i, f] = this._idx(s); return this.px[i] + (this.px[i + 1] - this.px[i]) * f; }
  y(s) { const [i, f] = this._idx(s); return this.py[i] + (this.py[i + 1] - this.py[i]) * f; }
  z(s) { const [i, f] = this._idx(s); return this.pz[i] + (this.pz[i + 1] - this.pz[i]) * f; }
  heading(s) { const [i, f] = this._idx(s); return this.head[i] + (this.head[i + 1] - this.head[i]) * f; }
  val(name, s) { const a = name === 'riverT' ? this.riverT : this.ch[name]; const [i, f] = this._idx(s); return a[i] + (a[i + 1] - a[i]) * f; }
  // slope of the floor (dy/ds)
  grade(s) { const [i] = this._idx(s); return (this.py[i + 1] - this.py[i]) / this.ds; }
  curvature(s) { const [i] = this._idx(s); return (this.head[i + 1] - this.head[i]) / this.ds; }

  // world position at distance s, lateral offset t (+ = right of travel), height above the floor
  point(s, t = 0, up = 0, out = new THREE.Vector3()) {
    const h = this.heading(s);
    return out.set(this.x(s) - Math.cos(h) * t, this.y(s) + up, this.z(s) + Math.sin(h) * t);
  }
  tangent(s, out = new THREE.Vector3()) {
    const h = this.heading(s), g = this.grade(s);
    return out.set(Math.sin(h), g, Math.cos(h)).normalize();
  }
  right(s, out = new THREE.Vector3()) { const h = this.heading(s); return out.set(-Math.cos(h), 0, Math.sin(h)); }
  quat(s, out = new THREE.Quaternion()) {     // orientation with +Z along travel
    const h = this.heading(s), g = Math.atan(this.grade(s));
    return out.setFromEuler(new THREE.Euler(-g, h, 0, 'YXZ'));
  }

  // nearest path distance to (x,z). hint = previous s (local search); returns { s, t, d }
  project(x, z, hint = -1, out = {}) {
    const n = this.n, ds = this.ds;
    let i0 = 0, i1 = n - 2;
    if (hint >= 0) { const c = Math.floor(hint / ds); i0 = Math.max(0, c - 40); i1 = Math.min(n - 2, c + 60); }
    let best = Infinity, bi = i0;
    const step = hint >= 0 ? 1 : 4;
    for (let i = i0; i <= i1; i += step) {
      const dx = x - this.px[i], dz = z - this.pz[i], d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    if (step > 1) {
      for (let i = Math.max(0, bi - 4); i <= Math.min(n - 2, bi + 4); i++) {
        const dx = x - this.px[i], dz = z - this.pz[i], d = dx * dx + dz * dz;
        if (d < best) { best = d; bi = i; }
      }
    }
    // refine on the two adjacent segments
    let bs = bi * ds, bt = 0, bd = Infinity;
    for (let i = Math.max(0, bi - 1); i <= Math.min(n - 2, bi); i++) {
      const ax = this.px[i], az = this.pz[i], bx = this.px[i + 1] - ax, bz = this.pz[i + 1] - az;
      let f = ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz); f = Math.min(1, Math.max(0, f));
      const cx = ax + bx * f, cz = az + bz * f, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; bs = (i + f) * ds; bt = (dx * -bz + dz * bx) > 0 ? d : -d; }
    }
    out.s = bs; out.t = bt; out.d = bd;
    return out;
  }
}
