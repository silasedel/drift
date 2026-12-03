// [coll] Off a quay or a pier into the water (maps with `waterFall`: Harbor Yard's quay edge, Volcano Island's jetty and bridge).
// The car leaves the edge as a rigid body: it tips over the edge (slow cars tip steeply, fast ones fly flatter), falls, hits
// the water with a crown of spray, a wall of droplets, a foam ring and ripples running out, then sinks: dragged and slowed by
// the water, buoyant enough to go down at ~0.6 m/s, nose-first as the engine pulls it over, trailing bubbles. A camera under
// the surface sees it through a blue-green veil and water fog. ~3.5 s after it went in the screen fades and the game puts the car back
// where it fell (respawnToTrack). Called from game.js: startFall / stepFall (inside the physics step) / syncFall / waterFx.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Color();
const COM = 0.5;   // the body's centre of mass above the model's origin (m)
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// is the car past a water edge? (centre beyond the paved edge, real drop under it, water between)
export function overWater(game, WF) {
  const v = game.veh, L = game.level, road = L.road, tr = L.track, i = clamp(Math.round(v.hintS / road.ds), 0, road.n - 1);
  if (Math.abs(v.t || 0) - road.rw[i] < 0.35) return null;
  if (WF.where && !WF.where(v.hintS, tr)) return null;
  const yR = tr.y(v.hintS) + (road.lift ? road.lift[i] : 0), yT = L.terrain ? L.terrain.height(v.x, v.z) : -1e9;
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
// The water effects that are not the director's plumes: foam ring and ripples on the surface, rising bubbles, the underwater tint.
class WaterFX {
  constructor(game) {
    this.game = game; this.rings = []; this.time = 0;
    this.group = new THREE.Group(); this.group.name = 'waterfx';
    const foam = ringTexture(true), ripple = ringTexture(false);
    this.foamMat = new THREE.MeshBasicMaterial({ map: foam, transparent: true, depthWrite: false, color: 0xf2f6f6, polygonOffset: true, polygonOffsetFactor: -2, fog: true });
    this.rippleMat = new THREE.MeshBasicMaterial({ map: ripple, transparent: true, depthWrite: false, color: 0xdfe9ec, polygonOffset: true, polygonOffsetFactor: -2, fog: true });
    this.plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    // bubbles: a pool of points (round, bright rim) that rise and wobble
    const N = this.bN = 400, pos = new Float32Array(N * 3), sz = new Float32Array(N);
    this.bub = { pos, sz, vel: new Float32Array(N * 3), life: new Float32Array(N), top: new Float32Array(N), k: 0 };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    this.bubMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size; varying float vA; void main(){ vA = step(0.001, size); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * 600.0 / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0 || vA < 0.5) discard; float rim = smoothstep(0.55, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r)); float hi = smoothstep(0.25, 0.0, length(p - vec2(-0.35, -0.35))); gl_FragColor = vec4(vec3(0.85, 0.95, 1.0), rim * 0.75 + hi * 0.9 + 0.06); }',
    });
    this.points = new THREE.Points(g, this.bubMat); this.points.frustumCulled = false; this.group.add(this.points);
    // underwater: a full-screen layer drawn last in the scene (so it is in every frame and capture) and a dense blue-green
    // fog while the camera is under the surface; the sea's own fog comes back as it leaves
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform float uA, uT; varying vec2 vUv; void main(){ vec2 p = vUv - 0.5; float r = length(p * vec2(1.3, 1.0)); float sh = 0.5 + 0.5 * sin(vUv.x * 23.0 + uT * 1.7) * sin(vUv.y * 17.0 - uT * 1.3); vec3 c = mix(vec3(0.05, 0.30, 0.31), vec3(0.01, 0.08, 0.10), smoothstep(0.0, 0.75, r)) + vec3(0.02, 0.05, 0.04) * sh * (1.0 - vUv.y); gl_FragColor = vec4(c, uA * (0.42 + 0.45 * smoothstep(0.1, 0.8, r))); }',
    }));
    this.veil.frustumCulled = false; this.veil.renderOrder = 10000; this.veil.visible = false; this.group.add(this.veil);
    this.fogSaved = null;
  }
  _attach() { const root = this.game.scene; if (this.group.parent !== root) root.add(this.group); }
  ring(x, y, z, r0, r1, life, mat, op) {
    const m = new THREE.Mesh(this.plane, mat.clone()); m.position.set(x, y + 0.03, z); m.renderOrder = 2; m.frustumCulled = false; this.group.add(m);
    this.rings.push({ m, r0, r1, life, t: 0, op });
  }
  // the moment of entry: spray crown and sheet (the director's plume pool), droplets, foam ring, ripples
  splash(x, y, z, vx, vz, sp, vy) {
    this._attach(); const fx = this.game.fxw, k = clamp(0.4 + (sp + vy * 1.4) / 22, 0.4, 1.5);
    if (fx && fx.splash) fx.splash(x, y, z, vx, vz, sp + vy);
    if (fx && fx.plume) {
      for (let j = 0; j < 18; j++) {   // a tall white sheet thrown up round the body, highest on the impact side
        const a = (j / 18) * 6.2831853, r = 1.2 + Math.random() * 1.4;
        _v.set(x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r); _v2.set(Math.cos(a) * 2.2 * k + vx * 0.2, (4 + 6 * Math.random()) * k, Math.sin(a) * 2.2 * k + vz * 0.2);
        fx.plume.emit(_v, _v2, 1, { dt: 0.05, tint: _c.setRGB(0.93, 0.96, 0.98), opacity: 0.85, life: 1.6 + Math.random() * 0.8, size: 1.2 + 1.6 * k });
      }
      for (let j = 0; j < 10; j++) { _v.set(x + (Math.random() - 0.5) * 4, y + 0.3, z + (Math.random() - 0.5) * 4); _v2.set((Math.random() - 0.5) * 2, 0.6 + Math.random(), (Math.random() - 0.5) * 2); fx.plume.emit(_v, _v2, 1, { dt: 0.05, tint: _c.setRGB(0.9, 0.94, 0.96), opacity: 0.5, life: 3.2, size: 3 + 2 * k }); }   // low mist that hangs
    }
    if (fx && fx.bits) {
      _v.set(x, y + 0.4, z); _v2.set(vx * 0.3, 5 * k, vz * 0.3);
      fx.bits.spawn(2, _v, _v2, { n: fx.low ? 60 : 160, spread: 4.5 * k + 1.5, up: 4 * k, size: 0.025, life: 1.6, color: _c.setRGB(0.8, 0.88, 0.92), jitter: 2.2 });
    }
    this.ring(x, y, z, 2.0, 5.5 + 3 * k, 2.6, this.foamMat, 0.95);                                    // foam
    this.ring(x, y, z, 1.5, 3.2, 4.5, this.foamMat, 0.55);                                            // the churned patch left behind
    for (let i = 0; i < 4; i++) this.ring(x, y, z, 2.5 + i * 1.2, 16 + 8 * k + i * 5, 4 + i * 0.8, this.rippleMat, 0.7 - i * 0.12);   // ripples running out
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
    this.time += dt;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const R = this.rings[i]; R.t += dt; const f = R.t / R.life;
      if (f >= 1) { this.group.remove(R.m); R.m.material.dispose(); this.rings.splice(i, 1); continue; }
      const e = 1 - (1 - f) ** 2.2, r = R.r0 + (R.r1 - R.r0) * e; R.m.scale.set(r * 2, 1, r * 2); R.m.material.opacity = R.op * (1 - f) ** 1.3;
    }
    const B = this.bub; let live = 0;
    for (let i = 0; i < this.bN; i++) {
      if (B.life[i] <= 0) continue; B.life[i] -= dt; live++;
      B.pos[i * 3] += (B.vel[i * 3] + Math.sin(this.time * 9 + i) * 0.15) * dt; B.pos[i * 3 + 1] += B.vel[i * 3 + 1] * dt; B.pos[i * 3 + 2] += (B.vel[i * 3 + 2] + Math.cos(this.time * 8 + i * 1.7) * 0.15) * dt;
      B.vel[i * 3 + 1] = Math.min(1.8, B.vel[i * 3 + 1] + dt * 0.6);
      if (B.pos[i * 3 + 1] > B.top[i] || B.life[i] <= 0) { B.life[i] = 0; B.sz[i] = 0; }
    }
    if (live || this._live) { this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.size.needsUpdate = true; } this._live = live;
    // the camera under the surface: tint (the water level near the car while a fall runs)
    const F = this.game.run && this.game.run.fall, under = F && camera ? clamp((F.wY - camera.position.y) / 0.25, 0, 1) : 0;
    const fog = this.game.scene.fog;
    this.veil.visible = under > 0.01; this.veil.material.uniforms.uA.value = under; this.veil.material.uniforms.uT.value = this.time;
    if (fog && under > 0.01) { if (!this.fogSaved) this.fogSaved = { c: fog.color.clone(), d: fog.density }; fog.color.copy(this.fogSaved.c).lerp(_c.setRGB(0.03, 0.17, 0.19), under); fog.density = this.fogSaved.d + (0.2 - this.fogSaved.d) * under; }
    else if (fog && this.fogSaved) { fog.color.copy(this.fogSaved.c); fog.density = this.fogSaved.d; this.fogSaved = null; }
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
