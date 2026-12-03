// Arcade flight: the stick steers (yaw + auto-bank) and climbs/dives; speed is always high.
// Collision is exact: six hull points against the baked heightfield, the water surface and a
// triangle BVH of every set-piece, with swept nose rays so nothing thin can be tunnelled through.
import * as THREE from 'three';
import { buildShipMesh, computeStats } from './ships.js';
import { Ribbon } from './fx.js';
import { Exhaust, Smoke } from './exhaust.js';
import { clamp, damp } from '../core/noise.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _n = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _ray = new THREE.Ray(), _hit = {};
const TAU = Math.PI * 2;
const _fa = new THREE.Vector3(), _fb = new THREE.Vector3(), _fc = new THREE.Vector3();
function faceNormal(bvh, fi, out) {
  const g = bvh.geometry, idx = g.index, p = g.attributes.position;
  const a = idx ? idx.getX(fi * 3) : fi * 3, b = idx ? idx.getX(fi * 3 + 1) : fi * 3 + 1, c = idx ? idx.getX(fi * 3 + 2) : fi * 3 + 2;
  _fa.fromBufferAttribute(p, a); _fb.fromBufferAttribute(p, b); _fc.fromBufferAttribute(p, c);
  return out.copy(_fb).sub(_fa).cross(_fc.sub(_fa)).normalize();
}

// hull sample points in ship space (x right, y up, z back — the ship flies along -Z), with radii
const HULL = [
  { p: new THREE.Vector3(0, 0.1, -6.2), r: 0.8, nose: true },
  { p: new THREE.Vector3(0, -0.5, -1.0), r: 1.1 },
  { p: new THREE.Vector3(0, 0.6, 4.6), r: 1.0 },
  { p: new THREE.Vector3(-6.6, 0.1, 3.3), r: 0.7, wing: -1 },
  { p: new THREE.Vector3(6.6, 0.1, 3.3), r: 0.7, wing: 1 },
  { p: new THREE.Vector3(0, 1.9, 4.2), r: 0.7 },
];

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.prev = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, 1);
    this.up = new THREE.Vector3(0, 1, 0);
    this.right = new THREE.Vector3(-1, 0, 0);
    this.heading = 0; this.pitch = 0; this.bank = 0;
    this.sx = 0; this.sy = 0; this.yawRate = 0; this.pitchRate = 0;
    this.speed = 180; this.boost = 1; this.hull = 100;
    this.alive = true; this.boosting = false; this.braking = false;
    this.barrel = null; this.hitCooldown = 0; this.lastHitT = -10; this.invuln = 0;
    this.gForce = 1; this.skim = 0; this.clearance = 99; this.alt = 99; this.wallSide = 0;
    this.s = 0; this.t = 0;                   // track coordinates
    this.time = 0;
    this.trails = [new Ribbon(scene, 30, 0.25, 0xdff8ff), new Ribbon(scene, 30, 0.25, 0xdff8ff)];
    this.engineTrail = new Ribbon(scene, 14, 0.7, 0x46e6ff);
    this.mesh = null;
    this.events = {};
    this.hullW = HULL.map(() => new THREE.Vector3());
    this.hullPrev = HULL.map(() => new THREE.Vector3());
  }

  setShip(id, modules, abilities) {
    if (this.mesh) this.scene.remove(this.mesh);
    this.shipId = id;
    if (this.exhaust) { this.exhaust.dispose(); this.exhaust = null; }
    this.mesh = buildShipMesh(id);
    this.exhaust = new Exhaust(this.mesh, this.scene);
    if (!this.smoke) this.smoke = new Smoke(this.scene, 700);
    this.mesh.traverse((o) => { if (o.isMesh && !o.material.transparent && o.material.isMeshStandardMaterial) o.castShadow = true; });
    this.scene.add(this.mesh);
    const S = this.stats = computeStats(id, modules);
    // arcade tuning derived from the ship sheet
    S.cruise = S.maxSpeed * 1.2;             // m/s at full throttle
    S.boostV = S.boostSpeed * 1.16;
    S.turn = 1.5 * S.bankTurn;              // rad/s
    S.climb = 1.0 * S.pitchRate;            // rad/s
    this.abilities = abilities || {};
    this.engineTrail.mat.uniforms.uColor.value.copy(this.mesh.userData.accent);
    this.hull = S.hull; this.boost = S.boostCap;
  }

  // place on the track at distance s
  spawn(level, s, { lateral = 0, speed = null } = {}) {
    const tr = level.track;
    this.s = s; this.t = lateral;
    tr.point(s, lateral, tr.val('fly', s), this.pos);
    const g = level.terrain.height(this.pos.x, this.pos.z);
    if (this.pos.y < g + 25) this.pos.y = g + 25;
    this.prev.copy(this.pos);
    this.heading = tr.heading(s); this.pitch = Math.atan(tr.grade(s)); this.bank = 0;
    this.sx = this.sy = this.yawRate = this.pitchRate = 0;
    this.speed = speed ?? this.stats.cruise * 0.9;
    this.alive = true; this.hull = this.stats.hull; this.barrel = null;
    this.boost = Math.max(this.boost, this.stats.boostCap * 0.5);
    this.invuln = 1.5; this.hitCooldown = 0;
    this.updateBasis();
    for (let i = 0; i < HULL.length; i++) this.hullPrev[i].copy(HULL[i].p).applyQuaternion(this.quat).add(this.pos);
    this.vel.copy(this.fwd).multiplyScalar(this.speed);
    for (const t of this.trails) t.reset(this.pos);
    this.engineTrail.reset(this.pos);
    if (this.smoke) this.smoke.clear();
    this.syncMesh();
  }

  updateBasis() {
    let roll = this.bank;
    if (this.barrel) { const k = this.barrel.t / this.barrel.dur; roll += this.barrel.dir * TAU * (k * k * (3 - 2 * k)); }
    _e.set(this.pitch, this.heading + Math.PI, -roll, 'YXZ');
    this.quat.setFromEuler(_e);
    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);
    this.right.set(1, 0, 0).applyQuaternion(this.quat);
  }

  update(dt, inp, level, settings = {}) {
    if (!this.alive) return;
    this.time += dt;
    const S = this.stats, tr = level.track, terrain = level.terrain;
    this.hitCooldown -= dt; this.invuln -= dt;

    // ---- input shaping
    const tx = clamp(inp.roll, -1, 1), ty = clamp(inp.pitch, -1, 1);
    this.sx = damp(this.sx, tx, 40, dt); this.sy = damp(this.sy, ty, 40, dt);   // near-instant stick
    this.boosting = inp.boost && this.boost > 0.02 && !inp.brake;
    this.braking = inp.brake;
    if (this.boosting) this.boost = Math.max(0, this.boost - dt);
    else this.boost = Math.min(S.boostCap, this.boost + S.boostRegen * dt * (0.6 + this.skim * 3.2));

    // ---- attitude
    const agile = (this.braking ? 1.4 : 1) * (this.boosting ? 0.92 : 1);
    this.yawRate = damp(this.yawRate, -this.sx * S.turn * agile, 26, dt);
    this.heading += this.yawRate * dt;
    this.pitchRate = damp(this.pitchRate, this.sy * S.climb, 26, dt);
    this.pitch += this.pitchRate * dt;
    const assist = settings.assist ?? 1;
    if (Math.abs(ty) < 0.08 && assist > 0) {
      // ease back toward the valley's own slope when the stick is centred
      const target = Math.atan(tr.grade(this.s));
      this.pitch = damp(this.pitch, target, 0.9 * assist, dt);
    }
    this.pitch = clamp(this.pitch, -1.05, 1.05);
    this.bank = damp(this.bank, this.sx * 1.08 + this.yawRate * 0.12 * -1, 13, dt);
    if (inp.barrelRoll && !this.barrel) { this.barrel = { dir: Math.sign(inp.barrelRoll), t: 0, dur: 0.52 }; this.events.roll && this.events.roll(this.barrel.dir); }
    let dodge = 0;
    if (this.barrel) {
      this.barrel.t += dt;
      const k = this.barrel.t / this.barrel.dur;
      dodge = Math.sin(Math.min(k, 1) * Math.PI) * 62 * this.barrel.dir;
      if (k >= 1) this.barrel = null;
    }
    this.updateBasis();

    // ---- speed
    const thr = clamp(inp.throttle ?? 1, 0, 1);
    let target = S.cruise * (0.72 + 0.28 * thr);
    if (this.boosting) target = S.boostV; else if (this.braking) target *= 0.6;
    target -= Math.sin(this.pitch) * 46;
    this.speed += (target - this.speed) * Math.min(1, dt * (target > this.speed ? (this.boosting ? 2.4 : 1.1) : 1.7));
    this.gForce = 1 + Math.abs(this.yawRate) * this.speed / 9.81 * 0.35 + Math.abs(this.pitchRate) * this.speed / 9.81 * 0.35;

    // ---- integrate (velocity trails the nose a little: a touch of drift)
    const grip = (S.grip || 6.5) * 2.4 * (this.braking ? 0.55 : 1);   // velocity follows the nose almost at once
    _v.set(Math.sin(this.heading) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.heading) * Math.cos(this.pitch)).multiplyScalar(this.speed);
    this.vel.x = damp(this.vel.x, _v.x, grip, dt); this.vel.y = damp(this.vel.y, _v.y, grip * 1.4, dt); this.vel.z = damp(this.vel.z, _v.z, grip, dt);
    this.prev.copy(this.pos);
    _v3.set(-Math.cos(this.heading), 0, Math.sin(this.heading));       // level right vector (dodge slides flat)
    this.pos.addScaledVector(this.vel, dt).addScaledVector(_v3, dodge * dt);
    this.collide(level, dt);
    if (!this.alive) return;
    // failsafe: never sit wedged against geometry
    if (this.pos.distanceTo(this.prev) < this.speed * dt * 0.3) { this.stuckT = (this.stuckT || 0) + dt; if (this.stuckT > 0.3) { this.stuckT = 0; this.invuln = 0; this.shieldReady = false; this.crash('rock'); return; } } else this.stuckT = 0;
    this.updateBasis();
    for (let i = 0; i < HULL.length; i++) this.hullPrev[i].copy(HULL[i].p).applyQuaternion(this.quat).add(this.pos);

    // ---- track coordinates, clearance, skim
    const pr = tr.project(this.pos.x, this.pos.z, this.s, _hit);
    this.s = pr.s; this.t = pr.t;
    const ground = terrain.height(this.pos.x, this.pos.z);
    const wy = level.waterY ? level.waterY(this.pos.x, this.pos.z, this.s) : -1e9;
    this.alt = this.pos.y - Math.max(ground, wy);
    this.overWater = wy > ground && this.alt < 14;
    let clear = this.alt;
    this.wallSide = 0;
    for (const sd of [-1, 1]) {
      for (const d of [14, 28, 44]) {
        const hx = this.pos.x + this.right.x * d * sd, hz = this.pos.z + this.right.z * d * sd;
        if (terrain.height(hx, hz) > this.pos.y + this.right.y * d * sd) { if (d < clear) { clear = d; this.wallSide = sd; } break; }
      }
    }
    if (level.bvh) {
      const c = level.bvh.closestPointToPoint(this.pos, _hit, 0, 40);
      if (c && c.distance < clear) clear = c.distance;
    }
    this.clearance = clear;
    const sk = clear < 34 ? 1 - Math.max(0, clear - 6) / 28 : 0;
    this.skim = damp(this.skim, sk, 7, dt);
    if (this.time - this.lastHitT > 4) this.hull = Math.min(S.hull, this.hull + dt * 7);
    this.syncMesh();
  }

  // ---- collision for one frame: every hull point is swept from where it was last frame to where it is
  // now (nothing thin can be skipped), then tested against the ground, the water and nearby surfaces.
  collide(level, dt) {
    const terrain = level.terrain, bvh = level.bvh;
    let worst = null;
    const consider = (pt, pen, nx, ny, nz, kind, back = 0, dir = null) => { if (!worst || pen > worst.pen) worst = { pt, pen, nx, ny, nz, kind, back, dx: dir ? dir.x : 0, dy: dir ? dir.y : 0, dz: dir ? dir.z : 0 }; };
    for (let i = 0; i < HULL.length; i++) {
      const hp = HULL[i], w = this.hullW[i].copy(hp.p).applyQuaternion(this.quat).add(this.pos);
      if (bvh) {
        const a = this.hullPrev[i];
        _ray.direction.copy(w).sub(a); const len = _ray.direction.length();
        if (len > 0.05 && len < 60) {
          _ray.direction.multiplyScalar(1 / len); _ray.origin.copy(a);
          const h = bvh.raycastFirst(_ray, THREE.DoubleSide, 0, len + hp.r * 0.5);
          if (h) {
            _n.copy(h.face.normal); if (_n.dot(_ray.direction) > 0) _n.negate();
            consider(hp, 1000 + (len - h.distance), _n.x, _n.y, _n.z, 'rock', Math.max(0, len - h.distance) + hp.r * 0.5 + 0.2, _ray.direction);
            continue;
          }
        }
        const c = bvh.closestPointToPoint(w, _hit, 0, hp.r);
        if (c) {
          _n.copy(w).sub(c.point); const d = _n.length();
          faceNormal(bvh, c.faceIndex, _v2);
          if (d < 1e-4 || _n.dot(_v2) < 0) {
            // centre is behind the surface: treat it as running into that face, back out the way we came
            _ray.direction.copy(this.vel).normalize(); _n.copy(_v2); if (_n.dot(_ray.direction) > -0.2) _n.copy(_ray.direction).negate();
            consider(hp, 900 + d, _n.x, _n.y, _n.z, 'rock', hp.r + d + 0.3, _ray.direction);
          }
          else { _n.multiplyScalar(1 / d); consider(hp, hp.r - d, _n.x, _n.y, _n.z, 'rock'); }
        }
      }
      const g = terrain.height(w.x, w.z);
      if (w.y - hp.r < g) { terrain.normal(w.x, w.z, _n); consider(hp, (g - (w.y - hp.r)) * _n.y, _n.x, _n.y, _n.z, 'ground'); }
      if (level.waterY) {
        const wy = level.waterY(w.x, w.z, this.s);
        if (wy > g && w.y - hp.r < wy) consider(hp, wy - (w.y - hp.r), 0, 1, 0, 'water');
      }
    }
    if (level.trees && this.hitCooldown <= 0 && !(worst && worst.pen > 500)) {
      const tr = level.trees.hit(this.pos, 5.5);
      if (tr) {
        if (tr.solid) consider(HULL[1], 1.5, tr.nx, 0.2, tr.nz, 'tree');
        else { this.speed *= 1 - 0.5 * dt * 4; this.events.brush && this.events.brush(tr); }
      }
    }
    if (!worst) return;
    _n.set(worst.nx, worst.ny, worst.nz).normalize();
    const into = Math.max(-this.vel.dot(_n), worst.back > 0 ? this.vel.length() * 0.08 : 0);   // closing speed
    if (worst.back > 0) this.pos.addScaledVector(_v2.set(worst.dx, worst.dy, worst.dz), -worst.back).addScaledVector(_n, 0.3);   // back to the contact point
    else this.pos.addScaledVector(_n, Math.min(worst.pen, 6) + 0.05);
    if (into <= 0) return;
    const sp = Math.max(this.vel.length(), 1), ang = into / sp;   // sin of the impact angle
    if (worst.kind === 'water') {
      // skip off the surface like a stone
      this.vel.addScaledVector(_n, into * 1.25);
      this.pitch = Math.max(this.pitch, 0.05 + ang * 0.6); this.pitchRate = Math.max(this.pitchRate, 0.5);
      this.speed *= 1 - Math.min(0.2, ang * 0.5);
      this.events.splash && this.events.splash(ang);
      if (ang > 0.5) this.damage(40 * ang, 'water');
      return;
    }
    const frontal = worst.pt.nose ? 0.34 : 0.5;
    if (this.invuln <= 0 && (ang > frontal || into > 150)) { this.crash(worst.kind); return; }
    // scrape: slide along the surface, bleed speed, take hull damage
    this.vel.addScaledVector(_n, into * 1.18 + 5);
    const vl = this.vel.length();
    this.heading = Math.atan2(this.vel.x, this.vel.z);
    this.pitch = clamp(Math.asin(clamp(this.vel.y / Math.max(vl, 1), -1, 1)), -1.05, 1.05);
    this.yawRate *= 0.3; this.pitchRate *= 0.3;
    this.speed *= 1 - Math.min(0.35, 0.05 + ang * 0.7);
    if (worst.pt.wing) this.bank += worst.pt.wing * -0.35;
    if (this.hitCooldown <= 0) {
      this.hitCooldown = 0.22;
      if (this.invuln <= 0) this.damage(9 + ang * 90, worst.kind);
      this.events.scrape && this.events.scrape(ang, worst.kind, _n);
    }
  }

  damage(amount, kind) {
    this.hull -= amount; this.lastHitT = this.time;
    if (this.hull <= 0) this.crash(kind);
  }

  crash(kind) {
    if (!this.alive) return;
    if (this.abilities.shield && this.shieldReady !== false) {
      this.shieldReady = false; this.invuln = 1.2; this.hull = Math.max(this.hull, this.stats.hull * 0.35);
      this.events.shieldHit && this.events.shieldHit();
      return;
    }
    this.alive = false;
    this.events.crash && this.events.crash(kind);
  }

  syncMesh() {
    if (!this.mesh) return;
    this.mesh.position.copy(this.pos);
    this.mesh.quaternion.copy(this.quat);
  }

  updateVisuals(dt, t, camera, inp, showShip) {
    if (!this.mesh) return;
    this.mesh.visible = showShip && this.alive;
    const ud = this.mesh.userData, S = this.stats;
    this.boostVis = (this.boostVis || 0) + ((this.boosting ? 1 : 0) - (this.boostVis || 0)) * Math.min(1, dt * (this.boosting ? 6 : 3));
    const speed01 = this.speed / S.boostV, thr = 0.55 + 0.45 * (inp.throttle ?? 1);
    if (this.exhaust) this.exhaust.update(dt, t, { throttle: thr, boost: this.boostVis, speed01, alive: this.alive, visible: showShip });
    const sup = this.alive && this.boosting && speed01 > 0.95;
    if (sup && !this.supersonic && this.events.sonicBoom) this.events.sonicBoom();
    this.supersonic = sup;
    if (ud.navs) {
      const strobeOn = (t % 1.2) < 0.06 || ((t % 1.2) > 0.14 && (t % 1.2) < 0.2);
      for (const n of ud.navs) n.sp.scale.setScalar(n.strobe ? (strobeOn ? n.base : 0.01) : n.base * (0.9 + Math.random() * 0.1));
    }
    for (const g of ud.glows) g.scale.setScalar((0.8 + thr * 0.9 + this.boostVis) * (0.92 + Math.random() * 0.16));
    for (const s2 of ud.spinners) s2.rotation.x += dt * 3 * s2.userData.spin;
    const camPos = camera.position;
    const vap = clamp((this.gForce - 1.6) / 3.2, 0, 1) * 0.9 + this.skim * 0.45 + this.boostVis * 0.2;
    for (let i = 0; i < 2; i++) {
      _v.copy(ud.wingtips[i]).applyQuaternion(this.quat).add(this.pos);
      this.trails[i].push(_v, camPos, this.alive ? clamp(vap, 0, 1) : 0);
    }
    _v.copy(ud.engines[0]).applyQuaternion(this.quat).add(this.pos);
    this.engineTrail.push(_v, camPos, this.alive && !ud.isJet ? (this.boosting ? 1 : 0.25 + thr * 0.25) * (showShip ? 1 : 0.4) : 0);
    if (this.smoke && this.alive) {
      const rate = (this.boostVis * 70 + thr * 8 + (speed01 > 0.8 ? 12 : 0)) * dt;
      this.smokeAcc = (this.smokeAcc || 0) + rate;
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1;
        const e = ud.engines[Math.floor(Math.random() * ud.engines.length)];
        _v.copy(e).applyQuaternion(this.quat).add(this.pos).addScaledVector(this.vel, -dt * Math.random());
        _v2.copy(this.vel).multiplyScalar(0.05).add(_v3.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2));
        const a = 0.1 + this.boostVis * 0.22;
        this.smoke.emit(_v, _v2, 1.2 + Math.random(), 2.2 + Math.random() * 1.6 + this.boostVis * 1.5, a, 3.5 + this.boostVis * 3);
      }
    }
    if (this.smoke) this.smoke.update(dt);
  }
}
