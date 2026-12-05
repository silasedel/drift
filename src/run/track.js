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
  dropL: 0,     // [td] metres the ground falls away beyond the left shoulder (0 = off: the terrain is untouched)
  dropR: 0,     // [td] the same on the right
  cliffW: 24,   // [td] horizontal width of that face (m)
  gap: 0,       // [td] 0..1: the ground under the road drops too (a bridge over a canyon)
  bore: 0,      // [sak] 0..1: a tunnel (biome.side maps only: vertical trench walls the width of the shell)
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
    if (def.loop) { this._loop(def); return; }                  // [td] closed circuit: see _loop() below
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

  // [td] Closed circuit (def.loop = true). The segments must turn through +-360 deg in total. Two straights marked
  // { fit: true } (not parallel to each other) are stretched or shortened until the lap closes; what is left over (less
  // than a sample) is spread evenly round the lap, and so is any leftover height. Smoothing wraps round the lap.
  // The arrays hold the lap PLUS an exact copy of its last `overlap` metres before s0 and of its first `overlap` metres
  // after s1, so everything that reads the path as an open line (terrain bake, scatter, look-ahead) works unchanged and
  // sees coincident geometry at the join. Lap = [s0, s1), s1 - s0 = lapLength; wrap(s) folds any distance into it.
  // [ring2] def.period = P (m): a lap that closes one period further along +x instead of on itself (THE RING, drawn bent onto a
  // cylinder of circumference P by ringbend.js): it turns through 0 deg in total, the fit straights close it onto start + (P, 0),
  // and the overlap copies are shifted by -P / +P in x.
  _loop(def) {
    const P = this.period = def.period || 0;
    const ds = this.ds, segs = def.segs.map((s) => ({ ...s })), R = Math.max(2, Math.round((def.smooth || 110) / ds));
    const fit = []; segs.forEach((s, k) => { if (s.fit && !s.turn) fit.push(k); });
    const wrapSmooth = (a, r, passes = 2) => {
      const n = a.length; let src = a, dst = new Float32Array(n);
      for (let p = 0; p < passes; p++) {
        let acc = 0; for (let i = -r; i <= r; i++) acc += src[((i % n) + n) % n];
        for (let i = 0; i < n; i++) { dst[i] = acc / (2 * r + 1); acc += src[(i + r + 1) % n] - src[(((i - r) % n) + n) % n]; }
        const t = src; src = dst; dst = (t === a) ? new Float32Array(n) : t;
      }
      return src;
    };
    let L = null;
    const lay = () => {
      const cnts = segs.map((s) => Math.max(1, Math.round(s.len / ds))); let N = 0; for (const c of cnts) N += c;
      const dh = new Float32Array(N), slope = new Float32Array(N), ch = {}, segAt = new Int32Array(N);
      for (const k of CH_NAMES) ch[k] = new Float32Array(N);
      const cur = { ...CHANNELS, ...(def.defaults || {}) }; let i = 0, turn = 0;
      segs.forEach((sg, q) => {
        for (const k of CH_NAMES) if (sg[k] !== undefined) cur[k] = sg[k];
        const d = -(sg.turn || 0) * DEG / cnts[q], sl = (sg.dy || 0) / sg.len; turn += d * cnts[q];
        for (let j = 0; j < cnts[q]; j++, i++) { dh[i] = d; slope[i] = sl; segAt[i] = q; for (const k of CH_NAMES) ch[k][i] = cur[k]; }
      });
      const lapTurn = P ? 0 : Math.sign(turn || 1) * Math.PI * 2, eh = (lapTurn - turn) / N;       // exactly one revolution
      if (Math.abs(lapTurn - turn) > 0.02) console.warn(`[track] loop turns ${(turn / DEG).toFixed(1)} deg, not ${P ? 0 : 360}: spreading the difference`);
      for (let k = 0; k < N; k++) dh[k] += eh;
      const dhs = wrapSmooth(dh, R), sls = wrapSmooth(slope, R); let ms = 0; for (let k = 0; k < N; k++) ms += sls[k]; ms /= N;
      const head = new Float32Array(N + 1), px = new Float32Array(N + 1), pz = new Float32Array(N + 1), py = new Float32Array(N + 1);
      let h = (def.start.heading || 0) * DEG, x = def.start.x || 0, z = def.start.z || 0, y = def.start.y || 0;
      for (let k = 0; k <= N; k++) { h += dhs[k % N]; head[k] = h; px[k] = x; pz[k] = z; py[k] = y; x += Math.sin(h) * ds; z += Math.cos(h) * ds; y += (sls[k % N] - ms) * ds; }
      const chs = {}; for (const k of CH_NAMES) chs[k] = wrapSmooth(ch[k], R);
      return { N, cnts, head, px, pz, py, ch: chs, lapTurn, segAt, ex: px[N] - px[0] - P, ez: pz[N] - pz[0] };
    };
    L = lay();
    if (fit.length >= 2) for (let it = 0; it < 12 && Math.hypot(L.ex, L.ez) > ds * 0.75; it++) {
      // direction of each fit straight (at its middle), then solve  dA*uA + dB*uB = -error
      const dir = fit.slice(0, 2).map((q) => { let a = 0; for (let k = 0; k < q; k++) a += L.cnts[k]; const m = a + (L.cnts[q] >> 1); return [Math.sin(L.head[m]), Math.cos(L.head[m])]; });
      const det = dir[0][0] * dir[1][1] - dir[0][1] * dir[1][0]; if (Math.abs(det) < 0.05) { console.warn('[track] loop: the two fit straights are nearly parallel'); break; }
      const dA = (-L.ex * dir[1][1] + L.ez * dir[1][0]) / det, dB = (-dir[0][0] * L.ez + dir[0][1] * L.ex) / det;
      segs[fit[0]].len = Math.max(ds * 4, segs[fit[0]].len + dA); segs[fit[1]].len = Math.max(ds * 4, segs[fit[1]].len + dB);
      L = lay();
    }
    const N = L.N, err = Math.hypot(L.ex, L.ez);
    if (err > ds * 3) console.warn(`[track] loop does not close: ${err.toFixed(1)} m left over (mark two straights { fit: true })`);
    this.closeError = err; this.fitLengths = fit.map((q) => segs[q].len);
    for (let k = 0; k <= N; k++) { L.px[k] -= L.ex * k / N; L.pz[k] -= L.ez * k / N; }
    const ov = Math.round((def.overlap ?? 160) / ds), n = this.n = N + 2 * ov + 1;
    this.loop = true; this.lapN = N; this.lapLength = N * ds; this.length = (n - 1) * ds; this.s0 = ov * ds; this.s1 = this.s0 + N * ds; this.lapTurn = L.lapTurn;
    this.head = new Float32Array(n); this.px = new Float32Array(n); this.py = new Float32Array(n); this.pz = new Float32Array(n);
    this.ch = {}; for (const k of CH_NAMES) this.ch[k] = new Float32Array(n);
    this.riverT = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const q = i - ov, lap = Math.floor(q / N), k = q - lap * N;
      this.head[i] = L.head[k] + lap * L.lapTurn; this.px[i] = L.px[k] + lap * P; this.py[i] = L.py[k]; this.pz[i] = L.pz[k];
      for (const c of CH_NAMES) this.ch[c][i] = L.ch[c][k];
      const a = k / N * Math.PI * 2;
      this.riverT[i] = (def.riverSide ?? 0) * (this.ch.w[i] + this.ch.river[i]) + (Math.sin(a * 3 + 1.3) * 0.6 + Math.sin(a * 7 + 4.1) * 0.4) * this.ch.w[i] * this.ch.meander[i];
    }
    this.tags = []; let sAcc = this.s0; segs.forEach((sg, q) => { const len = L.cnts[q] * ds; if (sg.tag) this.tags.push({ tag: sg.tag, s0: sAcc, s1: sAcc + len, seg: sg }); sAcc += len; });
    this.bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, minY: Infinity, maxY: -Infinity };
    for (let k = 0; k < n; k++) {
      const b = this.bounds;
      b.minX = Math.min(b.minX, this.px[k]); b.maxX = Math.max(b.maxX, this.px[k]);
      b.minZ = Math.min(b.minZ, this.pz[k]); b.maxZ = Math.max(b.maxZ, this.pz[k]);
      b.minY = Math.min(b.minY, this.py[k]); b.maxY = Math.max(b.maxY, this.py[k]);
    }
  }
  // [td] fold a distance into the lap [s0, s1) of a closed circuit (returns s unchanged on an open track)
  wrap(s) { if (!this.loop) return s; const L = this.lapLength; return this.s0 + ((((s - this.s0) % L) + L) % L); }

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
