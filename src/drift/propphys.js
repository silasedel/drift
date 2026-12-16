// [props] Movable roadside props as rigid bodies: the circuits' water-filled barriers, tire stacks and loose tires, cones.
// One PropWorld per level (propsFor(level)). A small purpose-built solver, not a general physics engine:
//   - Bodies stand on the ground (planar mode: x, z, yaw, the ground carries them) until a hit lifts a light one off it
//     (flying mode: full 3D position, orientation and spin, gravity, bouncing and tumbling on the ground through impulses at
//     the lowest point of the real shape, so a tire rolls, wobbles flat like a coin and a cone tumbles). Once slow on the
//     ground a flying body settles into its nearest stable pose (a tire flat, a cone upright or on its side) and is planar again.
//   - Contacts between props in the ground plane: oriented boxes (2D SAT with face clipping, up to two points, so a barrier
//     resting against a barrier has a stable two-point contact) and circles. Sequential impulses (accumulated and clamped,
//     Coulomb friction, restitution only above 1 m/s so resting contacts never bounce), then a position pass that removes the
//     overlap: props never pass through each other.
//   - Ground friction (Coulomb: sliding decelerates at mu * g, spinning slows by the friction torque over the footprint) and
//     sleeping: a body that has been still for 0.4 s costs nothing until something touches it. Only bodies the car (or a
//     moving prop) touched are awake: everything else is a sleeping entry in a 3 m grid.
//   - The car: its outline is a box; an impulse between the two masses at each contact point (the car's mass and yaw
//     inertia, the prop's mass and inertia), so a light car is stopped more by a heavy barrier than a heavy one is, and a
//     tire stack barely slows any car. A fast hit on a light prop lifts it (bumper height is below its centre) and spins it;
//     a strapped tire stack is one body until it takes a hard hit, then it comes apart into single tires.
// Fixed walls, buildings and poles (level.solids) stay solid: props bounce off them as off an immovable body.
import * as THREE from 'three';

const G = 9.81, SLOP = 0.004, ITER = 8, CELL = 3;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _ax = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const key = (ix, iz) => ix * 131072 + iz;

export function propsFor(level) { return level.props || (level.props = new PropWorld(level)); }

// kinds: physical constants. m kg, e restitution against the car and other props, mu ground friction, muP prop-prop friction.
export const KINDS = {
  block: { m: 600, e: 0.08, mu: 0.55, muP: 0.45 },       // molded water-filled barrier, ~0.6 m^3 of water + the shell
  // [pg2] a car tire is 8-12 kg: a strapped stack of 4-6 is 40-65 kg. The user: "the tires feel like they weigh 5 pounds".
  // The mass was right; what read as paper was the bounce (e 0.3: a stack left at 1.3x the car's speed), stacks bursting at
  // ~20 km/h and loose tires leaping metres high. A stack of rubber crushes and soaks the hit (e 0.12), a strapped stack
  // holds together to a harder hit (_carHit), a loose tire mostly skids and rolls away (_launch).
  stack: { m: 10.5, e: 0.12, mu: 0.8, muP: 0.6 },        // per tire (a stack's mass is n of these); rubber on asphalt; a stack soaks up more than one tire
  tire: { m: 10.5, e: 0.32, mu: 0.8, muP: 0.6 },
  cone: { m: 3.2, e: 0.3, mu: 0.6, muP: 0.4 },           // a 70 cm cone with its weighted base
};

export class PropWorld {
  constructor(level) {
    this.level = level; this.bodies = []; this.awake = new Set(); this.grid = new Map(); this.meshes = new Set(); this.statics = null;
    this.contacts = []; this.time = 0; this.tires = null; this.stats = { awake: 0, contacts: 0, ms: 0 };
  }

  // ------------------------------------------------------------------ bodies
  // o: { kind, x, y (ground under the foot), z, yaw, shape 'box'|'circle', hx, hz | r, hh (half height), m?, sync(b), ... }
  add(o) {
    const K = KINDS[o.kind] || KINDS.block, b = Object.assign({ e: K.e, mu: K.mu, muP: K.muP, m: K.m }, o);
    b.im = 1 / b.m; b.cy = o.y + b.hh;                                    // centre of mass height
    b.vx = 0; b.vy = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
    b.q = new THREE.Quaternion().setFromAxisAngle(UP, b.yaw); b.base = new THREE.Quaternion();
    b.rest = o.rest ?? b.hh; b.shape0 = b.shape;
    b.orig = { kind: b.kind, n: b.n, slots: b.slots ? b.slots.slice() : undefined, hh: b.hh, chh: b.chh, m: b.m, shape: b.shape, r: b.r, hx: b.hx, hz: b.hz, rest: b.rest };
    b.fly = false; b.still = 0; b.gy = o.y; b.gT = 0; b.hint = this._hint(b.x, b.z); b.cell = null; b.home = { x: b.x, y: o.y, z: b.z, yaw: b.yaw };
    this._inertia(b); b.id = this.bodies.length; this.bodies.push(b); this._cell(b);
    if (b.mesh) this.meshes.add(b.mesh);
    return b;
  }
  // the course position for road lookups: a global search once (an unhinted road lookup searches near the start of the course)
  _hint(x, z) { const tr = this.level.track; try { return tr && tr.project ? tr.project(x, z, -1, {}).s : -1; } catch (e) { return -1; } }
  _inertia(b) {
    const m = b.m;
    if (b.shape === 'box') { b.Iy = m * (4 * b.hx * b.hx + 4 * b.hz * b.hz) / 12; b.arm = (b.hx + b.hz) * 0.45; }
    else { b.Iy = 0.5 * m * b.r * b.r; b.arm = b.r * 0.67; }
    // 3D principal inertias of the body's own shape (a cylinder about its axis local y, or a box), for flying
    const r = b.cr ?? b.r ?? b.hx, h = 2 * (b.chh ?? b.hh);
    b.I3 = b.cyl ? [m * (3 * r * r + h * h) / 12, 0.5 * m * r * r, m * (3 * r * r + h * h) / 12] : [m * (4 * b.hh * b.hh + 4 * b.hz * b.hz) / 12, b.Iy, m * (4 * b.hx * b.hx + 4 * b.hh * b.hh) / 12];
    b.iIy = 1 / b.Iy;
  }
  _cell(b) {
    const k = key(Math.floor(b.x / CELL) + 65536, Math.floor(b.z / CELL));
    if (k === b.cell) return;
    if (b.cell !== null) { const L = this.grid.get(b.cell); if (L) { const i = L.indexOf(b); if (i >= 0) { L[i] = L[L.length - 1]; L.pop(); } } }
    let L = this.grid.get(k); if (!L) this.grid.set(k, (L = [])); L.push(b); b.cell = k;
  }
  near(x, z, rad, out) {
    out.length = 0;
    const i0 = Math.floor((x - rad) / CELL) + 65536, i1 = Math.floor((x + rad) / CELL) + 65536, j0 = Math.floor((z - rad) / CELL), j1 = Math.floor((z + rad) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const L = this.grid.get(key(i, j)); if (L) for (const b of L) out.push(b); }
    return out;
  }
  wake(b) { if (b.dead) return; if (!this.awake.has(b)) { this.awake.add(b); b.still = 0; } }

  // fixed solids (walls, posts, buildings) from level.solids, in their own grid; the breakaway ones are not walls to a prop
  _staticGrid() {
    if (this.statics) return this.statics;
    const g = new Map(), L = this.level.solids || [];
    for (const o of L) {
      if (!o.rigid && (o.breakaway || o.pole || (o.r !== undefined && o.r <= 0.17))) continue;   // [gapB] rigid poles stop props too
      const R = o.r !== undefined ? o.r : Math.hypot(o.hx, o.hz);
      const s = { shape: o.r !== undefined ? 'circle' : 'box', x: o.x, z: o.z, r: o.r, hx: o.hx, hz: o.hz, yaw: o.yaw || 0, im: 0, iIy: 0, vx: 0, vz: 0, wy: 0, src: o, stat: true, R };
      for (let i = Math.floor((o.x - R) / CELL); i <= Math.floor((o.x + R) / CELL); i++) for (let j = Math.floor((o.z - R) / CELL); j <= Math.floor((o.z + R) / CELL); j++) {
        const k = key(i + 65536, j); let A = g.get(k); if (!A) g.set(k, (A = [])); A.push(s);
      }
    }
    return (this.statics = g);
  }
  // after building: anything that starts overlapping a fixed solid ignores that solid (it was placed against it), and props
  // that start overlapping each other are pushed apart before the first frame
  finalize() {
    const SG = this._staticGrid(), C = [], near = [];
    for (const b of this.bodies) {
      const L = SG.get(key(Math.floor(b.x / CELL) + 65536, Math.floor(b.z / CELL)));
      if (L) for (const s of L) if (manifold(b, s, C) > 0) (b.ignore || (b.ignore = new Set())).add(s.src);
    }
    for (let it = 0; it < 4; it++) for (const b of this.bodies) {
      this.near(b.x, b.z, 2, near);
      for (const o of near) if (o.id > b.id && manifold(b, o, C) > 0) for (const c of C) { const k = (c.pen + 0.002) * 0.5; b.x -= c.nx * k; b.z -= c.nz * k; o.x += c.nx * k; o.z += c.nz * k; }
    }
    for (const b of this.bodies) { this._cell(b); b.home.x = b.x; b.home.z = b.z; b.sync && b.sync(b); }
    this._flush();
  }
  _flush() { for (const m of this.meshes) if (m.userData.dirty) { m.instanceMatrix.needsUpdate = true; m.userData.dirty = false; } }

  // ------------------------------------------------------------------ the car
  // v: the Vehicle (x, z, h, vx, vz, r, S.mass, Iz), called every physics step (240 Hz) after the car moved
  collideCar(v, carY) {
    if (!this.bodies.length) return;
    const S = v.S, hl = v.ol.hl, hw = v.ol.hw, c0 = v.ol.c, sh = Math.sin(v.h), ch = Math.cos(v.h);   // [hitbox] the measured outline (a box here: a prop is light)
    const car = this._car || (this._car = { shape: 'box', x: 0, z: 0, yaw: 0, hx: 0, hz: 0 });
    car.x = v.x + sh * c0; car.z = v.z + ch * c0; car.yaw = v.h; car.hx = hw; car.hz = hl;
    const list = this.near(car.x, car.z, hl + 1.2, this._nl || (this._nl = [])), C = this._cc || (this._cc = []);
    const y0 = carY ?? (v.y || 0), mc = S.mass, iIc = 1 / v.Iz;
    for (const b of list) {
      if (b.dead) continue;
      if (b.cy - b.hh > y0 + 1.25 || b.cy + b.hh < y0 + 0.04) continue;      // over the roof, or flat under the floor
      const n = manifold(car, b, C); if (!n) continue;
      const e = b.e, mu = 0.35;
      let jSum = 0;
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < n; k++) {
        const c = C[k], nx = c.nx, nz = c.nz;                              // n from the car toward the prop
        const rcx = c.px - v.x, rcz = c.pz - v.z, rbx = c.px - b.x, rbz = c.pz - b.z;
        const vcx = v.vx + v.r * rcz, vcz = v.vz - v.r * rcx, vbx = b.vx + b.wy * rbz, vbz = b.vz - b.wy * rbx;
        const vn = (vbx - vcx) * nx + (vbz - vcz) * nz;                    // < 0: closing
        if (vn >= 0) continue;
        const rnc = rcz * nx - rcx * nz, rnb = rbz * nx - rbx * nz, ib = b.fly ? 0 : b.iIy;
        const kN = 1 / mc + b.im + rnc * rnc * iIc + rnb * rnb * ib;
        const j = -(1 + (pass ? 0 : e * clamp(1 - Math.abs(vn) / 30, 0.4, 1))) * vn / kN;
        v.vx -= j * nx / mc; v.vz -= j * nz / mc; v.r -= rnc * j * iIc;
        b.vx += j * nx * b.im; b.vz += j * nz * b.im; b.wy += rnb * j * ib;
        // friction along the contact (the car's side sliding along a barrier drags it)
        const tx = -nz, tz = nx, vt = (vbx - vcx) * tx + (vbz - vcz) * tz, rtc = rcz * tx - rcx * tz, rtb = rbz * tx - rbx * tz;
        const jt = clamp(-vt / (1 / mc + b.im + rtc * rtc * iIc + rtb * rtb * ib), -mu * j, mu * j);
        v.vx -= jt * tx / mc; v.vz -= jt * tz / mc; v.r -= rtc * jt * iIc;
        b.vx += jt * tx * b.im; b.vz += jt * tz * b.im; b.wy += rtb * jt * ib;
        jSum += j;
      }
      // overlap: shared by mass (the light one moves)
      let pen = 0, pnx = 0, pnz = 0; for (let k = 0; k < n; k++) if (C[k].pen > pen) { pen = C[k].pen; pnx = C[k].nx; pnz = C[k].nz; }
      pen = Math.min(pen, 0.5); const kc = b.m / (mc + b.m);
      v.x -= pnx * pen * kc; v.z -= pnz * pen * kc; b.x += pnx * pen * (1 - kc); b.z += pnz * pen * (1 - kc);
      this.wake(b);
      if (jSum > 0) this._carHit(b, v, jSum, pnx, pnz);
      if (!b.fly && !b.dead) this._pinned(b, v, car);
    }
  }
  // a prop the car presses against a fixed solid (a pole, a wall) cannot give way: it comes out of the solid, loses its speed
  // into it, and the car is stopped by it as by the solid itself
  _pinned(b, v, car) {
    const L = this._staticGrid().get(key(Math.floor(b.x / CELL) + 65536, Math.floor(b.z / CELL))); if (!L) return;
    const C = this._pc2 || (this._pc2 = []);
    let hit = false;
    for (const s of L) {
      if (b.ignore && b.ignore.has(s.src)) continue;
      const n = manifold(b, s, C); if (!n) continue;
      let pen = 0, nx = 0, nz = 0; for (let k = 0; k < n; k++) if (C[k].pen > pen) { pen = C[k].pen; nx = C[k].nx; nz = C[k].nz; }
      b.x -= nx * pen; b.z -= nz * pen; const vn = b.vx * nx + b.vz * nz; if (vn > 0) { b.vx -= vn * nx; b.vz -= vn * nz; }
      hit = true;
    }
    if (!hit) return;
    const n = manifold(car, b, C); if (!n) return;
    let pen = 0, k0 = 0; for (let k = 0; k < n; k++) if (C[k].pen > pen) { pen = C[k].pen; k0 = k; }
    const c = C[k0]; v.cSkip = true; v.contact(c.px, c.pz, -c.nx, -c.nz, Math.min(pen, 0.5) / 0.9, 0.1, 0.3); v.cSkip = false;   // [tap] a prop is pushed, not a wall contact for scoring
  }
  _carHit(b, v, j, nx, nz) {
    const dv = j * b.im, mc = v.S.mass, hit = j / mc;
    if (b.kind === 'block') { if (hit > (v.lastImpact || 0) * 0.6) v.lastImpact = Math.max(v.lastImpact || 0, Math.min(hit, 2.5)); }   // a dull thump, never the wall's crash
    const now = this.time;
    const rubber = b.kind === 'stack' || b.kind === 'tire';
    // [pg2] tires: a thump from a walking-pace tap up (dv > 0.6), its loudness from the closing speed and the mass that was hit
    if (dv > (rubber ? 0.6 : 1.2) && (b.sndT === undefined || now - b.sndT > 0.25)) { const again = b.sndT !== undefined && now - b.sndT < 0.9 ? 0.45 : 1; b.sndT = now; this.level.onPropHit && this.level.onPropHit(b.kind, (rubber ? clamp(dv / 10 * Math.sqrt(b.m / 50), 0.08, 1) : clamp(dv / 12, 0.1, 1)) * again, b); }   // (a car still pushing the stack: softer shuffles)
    // [pg2] the car feels a heavy stack: a short jolt (the game's camera shake, read from v.propJolt) by the speed the car
    // lost to it (hit = j / car mass, m/s). The speed loss itself is the momentum the stack took: ~(1 + e) m / (M + m) of the
    // closing speed, 4-5 % for a 52 kg stack and a 1.3 t car, nothing added on top.
    if (rubber) v.propJolt = Math.max(v.propJolt || 0, clamp(0.06 + hit * 1.1 + dv * 0.012, 0, b.kind === 'stack' ? 0.5 : 0.25));
    if (b.kind === 'cone' && !b.scored) { b.scored = true; this.level.onConeHit && this.level.onConeHit(b); }
    b.onCarHit && b.onCarHit(dv, b);
    if (b.kind === 'stack' && dv > 5 + 1.25 * b.n && b.n > 1) { this._breakStack(b, dv, nx, nz); return; }   // [pg2] strapped: a 5-high stack holds to ~11 m/s (was 7.5 for any)
    if (b.canFly && (b.n || 1) <= 1 && dv > 4) this._launch(b, dv, nx, nz, 1);
  }
  // off the ground: the bumper strikes below the centre of mass, so the prop rises and spins about an axis across the push
  _launch(b, dv, nx, nz, lift) {
    if (b.fly && b.age < 0.3) return;                                      // already on its way (the car touches it over several steps)
    if (!b.fly) { b.fly = true; b.wx = b.wz = 0; } b.age = 0;
    const R = Math.random;
    // [pg2] a 10 kg tire is struck at its rim, at or above its middle: it is shoved and tips, it does not leap (a cone does)
    const heavy = b.kind === 'tire', lk = heavy ? 0.42 : 1, vyMax = heavy ? 3.2 : 7;
    b.vy = Math.max(b.vy, Math.min(vyMax, lift * lk * (0.5 + 0.1 * dv) * (0.7 + 0.6 * R())));
    const spin = Math.min(heavy ? 9 : 16, dv * (heavy ? 0.6 : 1) * (0.5 + 0.5 * R()) / Math.max(0.3, b.hh + (b.r || 0.2)));   // a few turns a second, not a blur
    b.wx += nz * spin + (R() - 0.5) * 2; b.wz += -nx * spin + (R() - 0.5) * 2; b.wy += (R() - 0.5) * 4;
    const wl = Math.hypot(b.wx, b.wy, b.wz); if (wl > 18) { b.wx *= 18 / wl; b.wy *= 18 / wl; b.wz *= 18 / wl; }
    this.wake(b);
  }
  // a hard hit undoes the strapping: every tire is its own body, the low ones take the bumper, the top ones lag and topple
  _breakStack(b, dv, nx, nz) {
    const n = b.n, H = b.tH, R = Math.random, vx = b.vx, vz = b.vz, slots = b.slots.slice();
    for (let k = 0; k < n; k++) {
      const yk = b.cy - b.hh + (k + 0.5) * H, f = 1 - 0.55 * k / Math.max(1, n - 1);
      const t = k === 0 ? b : this.add({ kind: 'tire', shape: 'circle', r: b.r, hh: H / 2, cyl: true, cr: b.r, chh: H / 2, x: b.x + (R() - 0.5) * 0.04, y: yk - H / 2, z: b.z + (R() - 0.5) * 0.04, yaw: b.yaw + R() * 6, mesh: b.mesh, slots: [slots[k]], tH: H, n: 1, canFly: true, sync: b.sync, dyn: true });
      if (k === 0) { b.kind = 'tire'; b.n = 1; b.slots = [slots[0]]; b.hh = H / 2; b.chh = H / 2; b.rest = H / 2; b.cy = yk; b.m = KINDS.tire.m; b.im = 1 / b.m; b.e = KINDS.tire.e; this._inertia(b); }
      t.q.copy(b.q); t.cy = yk; t.vx = vx * f + (R() - 0.5) * 1.5; t.vz = vz * f + (R() - 0.5) * 1.5;
      this._launch(t, dv * f, nx, nz, 0.6 + 0.5 * k / n);
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    if (!(dt > 0) || !this.awake.size) { this.stats.awake = 0; return; }
    const t0 = performance.now(); dt = Math.min(dt, 1 / 30); this.time += dt;
    const nSub = 2, h = dt / nSub;
    for (let s = 0; s < nSub; s++) this._step(h);
    for (const b of this.awake) { b.sync && b.sync(b); }
    this._flush();
    this.stats.awake = this.awake.size; this.stats.ms = performance.now() - t0;
  }
  _ground(b, force) {
    const road = this.level.road; if (!road) return b.gy;
    if (!force && Math.abs(b.x - (b.gx ?? 1e9)) < 0.25 && Math.abs(b.z - (b.gz ?? 1e9)) < 0.25) return b.gy;
    const S = this._gS || (this._gS = {}); road.surface(b.x, b.z, b.hint, S); if (Number.isFinite(S.y)) { b.gy = S.y; b.hint = S.s; } b.gx = b.x; b.gz = b.z; return b.gy;
  }
  _step(h) {
    const A = this.awake, cs = this.contacts, near = this._nb || (this._nb = []), SG = this._staticGrid();
    let nc = 0;
    // 1. forces: gravity in the air, ground friction on the ground
    for (const b of A) {
      if (b.fly) { b.vy -= G * h; continue; }
      const sp = Math.hypot(b.vx, b.vz), dec = b.mu * G * h;
      if (sp > dec) { b.vx -= b.vx / sp * dec; b.vz -= b.vz / sp * dec; } else { b.vx = 0; b.vz = 0; }
      const dw = b.mu * b.m * G * b.arm * b.iIy * h;
      b.wy = Math.abs(b.wy) > dw ? b.wy - Math.sign(b.wy) * dw : 0;
    }
    // 2. contacts: every awake body against its neighbours (waking them) and the fixed solids
    for (const b of A) {
      this.near(b.x, b.z, 2, near);
      for (const o of near) {
        if (o === b || o.dead || (A.has(o) && o.id < b.id)) continue;
        if (Math.abs(b.cy - o.cy) > b.hh + o.hh) continue;
        nc = this._pair(b, o, cs, nc, h);
      }
      const L = SG.get(key(Math.floor(b.x / CELL) + 65536, Math.floor(b.z / CELL)));
      if (L) for (const s of L) { if (b.ignore && b.ignore.has(s.src)) continue; nc = this._pair(b, s, cs, nc, h); }
    }
    // wake what the awake bodies touch
    for (let i = 0; i < nc; i++) { const c = cs[i]; if (!c.b.stat && !A.has(c.b)) { if (c.vn0 < -0.05 || c.pen > SLOP * 2) this.wake(c.b); else c.skip = true; } else c.skip = false; }
    // 3. sequential impulses
    for (let it = 0; it < ITER; it++) for (let i = 0; i < nc; i++) {
      const c = cs[i]; if (c.skip) continue; const a = c.a, b = c.b;
      const ia = a.fly ? 0 : a.iIy, ib = b.fly ? 0 : b.iIy;
      const vax = a.vx + a.wy * c.raz, vaz = a.vz - a.wy * c.rax, vbx = b.vx + b.wy * c.rbz, vbz = b.vz - b.wy * c.rbx;
      const vn = (vbx - vax) * c.nx + (vbz - vaz) * c.nz;
      let dj = (-vn + c.bias) * c.kN, j0 = c.jn; c.jn = Math.max(0, j0 + dj); dj = c.jn - j0;
      a.vx -= dj * c.nx * a.im; a.vz -= dj * c.nz * a.im; a.wy -= dj * c.rna * ia;
      b.vx += dj * c.nx * b.im; b.vz += dj * c.nz * b.im; b.wy += dj * c.rnb * ib;
      const tx = -c.nz, tz = c.nx, vax2 = a.vx + a.wy * c.raz, vaz2 = a.vz - a.wy * c.rax, vbx2 = b.vx + b.wy * c.rbz, vbz2 = b.vz - b.wy * c.rbx;
      const vt = (vbx2 - vax2) * tx + (vbz2 - vaz2) * tz, lim = c.mu * c.jn;
      let dt2 = -vt * c.kT, t0 = c.jt; c.jt = clamp(t0 + dt2, -lim, lim); dt2 = c.jt - t0;
      a.vx -= dt2 * tx * a.im; a.vz -= dt2 * tz * a.im; a.wy -= dt2 * c.rta * ia;
      b.vx += dt2 * tx * b.im; b.vz += dt2 * tz * b.im; b.wy += dt2 * c.rtb * ib;
    }
    // 4. integrate
    for (const b of A) {
      b.x += b.vx * h; b.z += b.vz * h;
      if (b.fly) { this._flyStep(b, h); }
      else {
        b.yaw += b.wy * h; _q.setFromAxisAngle(UP, b.yaw); b.q.copy(_q).multiply(b.base);
        b.cy = this._ground(b) + b.rest;
      }
      if (b.clampRoad) this._roadClamp(b);
    }
    // 5. positions: take out what overlap is left (two passes over fresh manifolds)
    const C = this._pc || (this._pc = []);
    for (let it = 0; it < 2; it++) for (let i = 0; i < nc; i++) {
      const c = cs[i]; if (c.skip) continue; const a = c.a, b = c.b, wa = a.im, wb = b.im; if (wa + wb === 0) continue;
      const n = manifold(a, b, C); let pen = 0, nx = 0, nz = 0; for (let k = 0; k < n; k++) if (C[k].pen > pen) { pen = C[k].pen; nx = C[k].nx; nz = C[k].nz; }
      pen -= SLOP; if (pen <= 0) continue; pen = Math.min(pen, 0.2) * 0.8;
      const ka = wa / (wa + wb); a.x -= nx * pen * ka; a.z -= nz * pen * ka; b.x += nx * pen * (1 - ka); b.z += nz * pen * (1 - ka);
    }
    // 6. sleep
    for (const b of A) {
      this._cell(b);
      const busy = b.tick ? b.tick(h, b) : false;
      if (!b.fly && !busy && Math.abs(b.vx) + Math.abs(b.vz) < 0.04 && Math.abs(b.wy) < 0.05) { b.still += h; if (b.still > 0.4) { b.vx = b.vz = b.wy = 0; b.still = 0; b.sync && b.sync(b); A.delete(b); } }
      else b.still = 0;
    }
    this.stats.contacts = nc;
  }
  _pair(a, b, cs, nc, h) {
    const C = this._mc || (this._mc = []), n = manifold(a, b, C); if (!n) return nc;
    for (let k = 0; k < n; k++) {
      const m = C[k], c = cs[nc] || (cs[nc] = {}); nc++;
      c.a = a; c.b = b; c.nx = m.nx; c.nz = m.nz; c.pen = m.pen; c.jn = 0; c.jt = 0; c.skip = false;
      c.rax = m.px - a.x; c.raz = m.pz - a.z; c.rbx = m.px - b.x; c.rbz = m.pz - b.z;
      c.rna = c.raz * c.nx - c.rax * c.nz; c.rnb = c.rbz * c.nx - c.rbx * c.nz;
      const tx = -c.nz, tz = c.nx; c.rta = c.raz * tx - c.rax * tz; c.rtb = c.rbz * tx - c.rbx * tz;
      const ia = a.fly ? 0 : a.iIy, ib = b.fly ? 0 : b.iIy;
      c.kN = 1 / (a.im + b.im + c.rna * c.rna * ia + c.rnb * c.rnb * ib || 1);
      c.kT = 1 / (a.im + b.im + c.rta * c.rta * ia + c.rtb * c.rtb * ib || 1);
      const vn = (b.vx + b.wy * c.rbz - a.vx - a.wy * c.raz) * c.nx + (b.vz - b.wy * c.rbx - a.vz + a.wy * c.rax) * c.nz;
      c.vn0 = vn; c.mu = Math.sqrt(a.muP * (b.muP ?? 0.6));
      const e = Math.min(a.e, b.e ?? 0.2);
      c.bias = vn < -1 ? -e * vn : 0;                                       // no bounce at resting speeds: no jitter
      c.bias += Math.max(0, c.pen - SLOP) * 0.1 / h * 0.2;                 // a gentle push-out (the position pass does the rest)
    }
    return nc;
  }
  _roadClamp(b) {
    const road = this.level.road; if (!road) return;
    const S = this._rS || (this._rS = {}), q = road.project(b.x, b.z, b.hint, S), i = clamp(Math.round(q.s / road.ds), 0, road.n - 1), lim = road.rw[i] + road.railOff - (b.shape === 'box' ? b.hz : b.r) - 0.02;
    if (Math.abs(q.t) > lim) { const P = road.pose(q.s, 0, this._sP || (this._sP = {})), dx = b.x - P.x, dz = b.z - P.z, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l; b.x = P.x + nx * lim; b.z = P.z + nz * lim; const vn = b.vx * nx + b.vz * nz; if (vn > 0) { b.vx -= vn * nx * (1 + b.e); b.vz -= vn * nz * (1 + b.e); } b.wy *= 0.5; }   // the tire wall behind
  }

  // ------------------------------------------------------------------ flying: 3D, one contact with the ground at the lowest point
  _flyStep(b, h) {
    b.cy += b.vy * h;
    const wl = Math.hypot(b.wx, b.wy, b.wz);
    if (wl > 1e-6) { _ax.set(b.wx / wl, b.wy / wl, b.wz / wl); _q.setFromAxisAngle(_ax, wl * h); b.q.premultiply(_q).normalize(); }
    const air = Math.exp(-0.15 * h); b.wx *= air; b.wy *= air; b.wz *= air;
    // lowest point of the shape (a cylinder of radius cr, half height chh about its local y; or a box)
    const gy = this._ground(b, true), low = lowest(b, _v);
    const depth = gy - low.y; b.age = (b.age || 0) + h;
    if (depth > 0) {
      const rx = low.x - b.x, ry = low.y - b.cy, rz = low.z - b.z;
      // velocity of the contact point: v + w x r
      const vpx = b.vx + b.wy * rz - b.wz * ry, vpy = b.vy + b.wz * rx - b.wx * rz, vpz = b.vz + b.wx * ry - b.wy * rx;
      if (vpy < 0) {
        const e = vpy < -1.2 ? b.e : 0;
        // n = up: k = 1/m + n.((I^-1 (r x n)) x r)
        _v2.set(-rz, 0, rx); invI(b, _v2, _v3); const kn = b.im + (_v3.z * rx - _v3.x * rz);
        const j = -(1 + e) * vpy / kn; applyImpulse(b, 0, j, 0, rx, ry, rz);
        // friction in the ground plane (one combined impulse along the slip)
        const vtx = b.vx + b.wy * rz - b.wz * ry, vtz = b.vz + b.wx * ry - b.wy * rx, vt = Math.hypot(vtx, vtz);
        if (vt > 1e-4) {
          const tx = vtx / vt, tz = vtz / vt; _v2.set(ry * tz, rz * tx - rx * tz, -ry * tx); invI(b, _v2, _v3);
          const kt = b.im + (tx * (_v3.y * rz - _v3.z * ry) + tz * (_v3.x * ry - _v3.y * rx));
          const jt = Math.min(vt / Math.max(kt, 1e-6), b.mu * j); applyImpulse(b, -tx * jt, 0, -tz * jt, rx, ry, rz);
        }
        const rr = Math.exp(-2.5 * h); b.wx *= rr; b.wz *= rr; b.wy *= Math.exp(-1.5 * h);   // rolling resistance, the tread's scrub
      }
      b.cy += depth * 0.8;
      const sp = Math.hypot(b.vx, b.vy, b.vz), w = Math.hypot(b.wx, b.wz);   // (spin about the vertical carries on as a planar body)
      if ((sp < 0.5 && w < 2) || b.age > 8) this._settle(b, gy);
    }
  }
  // back on the ground: the nearest stable pose, a planar body again
  _settle(b, gy) {
    _v.set(0, 1, 0).applyQuaternion(b.q); const ay = _v.y;
    b.fly = false; b.age = 0; b.vy = 0; b.wx = b.wz = 0;
    if (b.kind === 'cone' && Math.abs(ay) < 0.8) {                            // on its side: the axis lies flat, pointing (ax, az)
      b.yaw = Math.atan2(_v.x, _v.z); b.base.setFromAxisAngle(_ax.set(1, 0, 0), Math.PI / 2); b.shape = 'box'; b.hx = 0.17; b.hz = b.chh; b.rest = 0.13;
    } else {
      // flat (a tire on either face, a cone upright): yaw from the body's own x axis
      _v2.set(1, 0, 0).applyQuaternion(b.q); b.yaw = Math.atan2(-_v2.z, _v2.x);
      b.base.identity(); if (b.kind !== 'cone' && ay < 0) b.base.setFromAxisAngle(_ax.set(1, 0, 0), Math.PI);   // a tire upside down looks the same
      b.shape = b.shape0 || b.shape; if (b.kind === 'cone') { b.shape = 'circle'; b.r = b.cr; } b.rest = b.chh ?? b.hh;
    }
    b.hh = b.kind === 'cone' && b.shape === 'box' ? 0.17 : (b.chh ?? b.hh);
    this._inertia(b);
    _q.setFromAxisAngle(UP, b.yaw); b.q.copy(_q).multiply(b.base); b.cy = gy + b.rest;
  }

  reset() {
    for (const b of this.bodies) if (b.dyn) b.dead = true;                  // tires split off stacks go away; the stacks come back whole
    this.bodies = this.bodies.filter((b) => !b.dead); this.grid.clear();
    for (const b of this.bodies) {
      Object.assign(b, b.orig); if (b.orig.slots) b.slots = b.orig.slots.slice(); b.im = 1 / b.m; b.x = b.home.x; b.z = b.home.z; b.yaw = b.home.yaw; b.cy = b.home.y + b.hh; b.gy = b.home.y; b.gx = undefined; b.hint = this._hint(b.x, b.z);
      b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.fly = false; b.base.identity(); b.q.setFromAxisAngle(UP, b.yaw); b.scored = false; b.cell = null; b.still = 0; b.age = 0;
      this._inertia(b); this._cell(b); b.onReset && b.onReset(b); b.sync && b.sync(b);
    }
    for (let i = 0; i < this.bodies.length; i++) this.bodies[i].id = i;
    this.awake.clear(); this._flush();
  }
}

// lowest point of a body's real shape in the world (for the ground contact while flying)
function lowest(b, out) {
  if (b.cyl) {
    _ax.set(0, 1, 0).applyQuaternion(b.q); const ay = _ax.y, hh = b.chh ?? b.hh, r = b.cr ?? b.r;
    const s = ay > 0 ? -1 : 1; out.set(b.x + _ax.x * hh * s, b.cy + ay * hh * s, b.z + _ax.z * hh * s);
    // the rim point furthest down: -y with the axis part taken out
    const dx = ay * _ax.x, dy = -1 + ay * ay, dz = ay * _ax.z, l = Math.hypot(dx, dy, dz);
    if (l > 1e-5) { out.x += dx / l * r; out.y += dy / l * r; out.z += dz / l * r; }
    return out;
  }
  let best = 1e9;
  for (let k = 0; k < 8; k++) { _v2.set(k & 1 ? b.hx : -b.hx, k & 2 ? b.hh : -b.hh, k & 4 ? b.hz : -b.hz).applyQuaternion(b.q); if (_v2.y < best) { best = _v2.y; out.set(b.x + _v2.x, b.cy + _v2.y, b.z + _v2.z); } }
  return out;
}
// world inverse inertia times a vector: R diag(1/I) R^T v
function invI(b, v, out) {
  _q2.copy(b.q).invert(); out.copy(v).applyQuaternion(_q2); out.set(out.x / b.I3[0], out.y / b.I3[1], out.z / b.I3[2]).applyQuaternion(b.q); return out;
}
function applyImpulse(b, jx, jy, jz, rx, ry, rz) {
  b.vx += jx * b.im; b.vy += jy * b.im; b.vz += jz * b.im;
  _v2.set(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); invI(b, _v2, _v3); b.wx += _v3.x; b.wy += _v3.y; b.wz += _v3.z;
}

// ------------------------------------------------------------------ narrow phase in the ground plane
// manifold(a, b, out): contacts between two footprints, normal from a toward b. Returns the count (0..2); out[k] = { nx, nz, pen, px, pz }.
// Shapes: { shape: 'box', x, z, yaw, hx, hz } (local x = (cos yaw, -sin yaw), local z = (sin yaw, cos yaw)) or { shape: 'circle', x, z, r }.
// A flying body is its bounding circle.
const P = [{}, {}, {}];
function fp(b) { return b.fly ? 'circle' : b.shape; }
function rad(b) { return b.fly ? Math.max(b.cr ?? b.r ?? 0.3, b.chh ?? b.hh) : b.r; }
export function manifold(a, b, out) {
  const sa = fp(a), sb = fp(b);
  if (sa === 'circle' && sb === 'circle') return circleCircle(a.x, a.z, rad(a), b.x, b.z, rad(b), out, 1);
  if (sa === 'box' && sb === 'circle') return boxCircle(a, b.x, b.z, rad(b), out, 1);
  if (sa === 'circle' && sb === 'box') return boxCircle(b, a.x, a.z, rad(a), out, -1);
  return boxBox(a, b, out);
}
function put(out, k, nx, nz, pen, px, pz) { const c = out[k] || (out[k] = {}); c.nx = nx; c.nz = nz; c.pen = pen; c.px = px; c.pz = pz; }
function circleCircle(ax, az, ra, bx, bz, rb, out, s) {
  const dx = bx - ax, dz = bz - az, d2 = dx * dx + dz * dz, R = ra + rb; if (d2 >= R * R) return 0;
  const d = Math.sqrt(d2), nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
  put(out, 0, nx * s, nz * s, R - d, ax + nx * (ra - (R - d) / 2), az + nz * (ra - (R - d) / 2)); return 1;
}
function boxCircle(A, cx, cz, r, out, s) {
  const ux = Math.cos(A.yaw), uz = -Math.sin(A.yaw), wx = -uz, wz = ux, dx = cx - A.x, dz = cz - A.z;
  const lu = dx * ux + dz * uz, lw = dx * wx + dz * wz, qu = clamp(lu, -A.hx, A.hx), qw = clamp(lw, -A.hz, A.hz);
  const eu = lu - qu, ew = lw - qw, d2 = eu * eu + ew * ew;
  if (d2 > 1e-10) {
    if (d2 >= r * r) return 0;
    const d = Math.sqrt(d2), nu = eu / d, nw = ew / d, nx = nu * ux + nw * wx, nz = nu * uz + nw * wz;
    put(out, 0, nx * s, nz * s, r - d, A.x + qu * ux + qw * wx, A.z + qu * uz + qw * wz); return 1;
  }
  // centre inside the box: out through the nearest face
  const pu = A.hx - Math.abs(lu), pw = A.hz - Math.abs(lw); let nx, nz, pen;
  if (pu < pw) { const sg = lu >= 0 ? 1 : -1; nx = ux * sg; nz = uz * sg; pen = pu + r; } else { const sg = lw >= 0 ? 1 : -1; nx = wx * sg; nz = wz * sg; pen = pw + r; }
  put(out, 0, nx * s, nz * s, pen, cx, cz); return 1;
}
// two oriented boxes: the face of least penetration (SAT), the most anti-parallel face of the other box clipped to it
function axes(B, o) { o.ux = Math.cos(B.yaw); o.uz = -Math.sin(B.yaw); o.wx = -o.uz; o.wz = o.ux; return o; }
const _A = {}, _B = {};
function faceSep(R, Ra, I, Ia) {   // best (max) separation over R's 4 faces against I's corners: [sep, face nx, nz, half along n, half across]
  let best = -1e9, bn = null;
  for (let f = 0; f < 4; f++) {
    const sg = f & 1 ? -1 : 1, onU = f < 2, nx = (onU ? Ra.ux : Ra.wx) * sg, nz = (onU ? Ra.uz : Ra.wz) * sg, hn = onU ? R.hx : R.hz;
    // support of I along -n
    const d = Math.abs(Ia.ux * nx + Ia.uz * nz) * I.hx + Math.abs(Ia.wx * nx + Ia.wz * nz) * I.hz;
    const sep = ((I.x - R.x) * nx + (I.z - R.z) * nz) - d - hn;
    if (sep > best) { best = sep; bn = f; }
  }
  return [best, bn];
}
function boxBox(a, b, out) {
  const Aa = axes(a, _A), Ba = axes(b, _B);
  const [sA, fA] = faceSep(a, Aa, b, Ba); if (sA > 0) return 0;
  const [sB, fB] = faceSep(b, Ba, a, Aa); if (sB > 0) return 0;
  let R, Ra, I, Ia, f, flip;
  if (sB > sA * 0.95 + 0.001 * 0.95) { R = b; Ra = Ba; I = a; Ia = Aa; f = fB; flip = -1; } else { R = a; Ra = Aa; I = b; Ia = Ba; f = fA; flip = 1; }
  const sg = f & 1 ? -1 : 1, onU = f < 2, nx = (onU ? Ra.ux : Ra.wx) * sg, nz = (onU ? Ra.uz : Ra.wz) * sg, hn = onU ? R.hx : R.hz;
  const tx = -nz, tz = nx, ht = onU ? R.hz : R.hx;
  // incident face of I: the one whose normal is most against n
  let best = 1e9, inx = 0, inz = 0, ih = 0, itx = 0, itz = 0, ihT = 0;
  for (let g = 0; g < 4; g++) {
    const s2 = g & 1 ? -1 : 1, u = g < 2, mx = (u ? Ia.ux : Ia.wx) * s2, mz = (u ? Ia.uz : Ia.wz) * s2, d = mx * nx + mz * nz;
    if (d < best) { best = d; inx = mx; inz = mz; ih = u ? I.hx : I.hz; ihT = u ? I.hz : I.hx; itx = -mz; itz = mx; }
  }
  const fx = I.x + inx * ih, fz = I.z + inz * ih;   // incident face centre
  P[0].x = fx + itx * ihT; P[0].z = fz + itz * ihT; P[1].x = fx - itx * ihT; P[1].z = fz - itz * ihT;
  // clip the incident segment to the reference face's extent along t
  const cx0 = R.x, cz0 = R.z;
  let p0x = P[0].x, p0z = P[0].z, p1x = P[1].x, p1z = P[1].z;
  const t0 = (p0x - cx0) * tx + (p0z - cz0) * tz, t1 = (p1x - cx0) * tx + (p1z - cz0) * tz;
  const clipT = (lo, hi) => {
    let a0 = t0, a1 = t1, x0 = p0x, z0 = p0z, x1 = p1x, z1 = p1z;
    if (a0 > a1) { [a0, a1] = [a1, a0]; [x0, x1] = [x1, x0]; [z0, z1] = [z1, z0]; }
    if (a1 < lo || a0 > hi) return false;
    const L = a1 - a0 || 1e-9;
    if (a0 < lo) { const k = (lo - a0) / L; x0 += (x1 - x0) * k; z0 += (z1 - z0) * k; a0 = lo; }
    if (a1 > hi) { const k = (a1 - hi) / (a1 - a0 || 1e-9); x1 -= (x1 - x0) * k; z1 -= (z1 - z0) * k; }
    p0x = x0; p0z = z0; p1x = x1; p1z = z1; return true;
  };
  if (!clipT(-ht, ht)) return 0;
  let n = 0;
  for (const [px, pz] of [[p0x, p0z], [p1x, p1z]]) {
    const sep = (px - cx0) * nx + (pz - cz0) * nz - hn;
    if (sep < 0) { put(out, n++, nx * flip, nz * flip, -sep, px, pz); }
  }
  return n;
}

// ------------------------------------------------------------------ tire stacks
// addTireStack(level, { x, y (ground), z, yaw, n, part: { geometry (one tire, foot at y = 0), material }, H (one tire's height) })
// Each tire is one instance of a shared InstancedMesh built at the end of the dressing (buildTires). A stack of n tires is one
// body of n * 10.5 kg until a hit breaks it; loose single tires (n = 1) are bodies of their own from the start.
export function addTireStack(level, o) { const W = propsFor(level); (W.tireSpawns || (W.tireSpawns = [])).push(o); }
const _tq = new THREE.Quaternion(), _tp = new THREE.Vector3();
function syncTires(b) {
  const im = b.mesh;
  for (let k = 0; k < b.slots.length; k++) {
    const sl = b.slots[k]; if (!sl) continue;
    _tp.set(sl.ox, -b.hh + k * b.tH, sl.oz).applyQuaternion(b.q); _tp.x += b.x; _tp.y += b.cy; _tp.z += b.z;
    _tq.setFromAxisAngle(UP, sl.yaw); _q2.copy(b.q).multiply(_tq);
    _m.compose(_tp, _q2, _s); im.setMatrixAt(sl.i, _m);
  }
  im.userData.dirty = true;
}
export function buildTires(level) {
  const W = level.props, L = W && W.tireSpawns; if (!L || !L.length) return 0;
  const part = L[0].part, total = L.reduce((a, o) => a + o.n, 0);
  // [perf2] one mesh per 60 m cell, each skipped where a camera or shadow map does not see it (instcull.js)
  const cells = new Map(); for (const o of L) { const k = Math.floor(o.x / 60) + ',' + Math.floor(o.z / 60); (cells.get(k) || cells.set(k, []).get(k)).push(o); }
  for (const list of cells.values()) {
  const im = new THREE.InstancedMesh(part.geometry, part.material, list.reduce((a, o) => a + o.n, 0)); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'props:tires';
  level.root.add(im);
  let i = 0;
  for (const o of list) {
    const H = o.H, slots = [];
    for (let k = 0; k < o.n; k++) slots.push({ i: i++, yaw: Math.random() * 6.283, ox: (Math.random() - 0.5) * 0.03, oz: (Math.random() - 0.5) * 0.03 });
    W.add({ kind: o.n > 1 ? 'stack' : 'tire', shape: 'circle', r: o.r || 0.33, cr: o.r || 0.33, hh: o.n * H / 2, chh: o.n * H / 2, cyl: true, x: o.x, y: o.y, z: o.z, yaw: o.yaw || 0, m: KINDS.tire.m * o.n, n: o.n, tH: H, slots, mesh: im, canFly: true, sync: syncTires });
  }
  im.computeBoundingSphere();
  }
  return total;
}
