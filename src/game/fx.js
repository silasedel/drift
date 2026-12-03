import * as THREE from 'three';
import { glowTexture } from '../core/textures.js';

// ---------- Pooled particle system (additive points) ----------
export class Particles {
  constructor(scene, max = 3000) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTexture() }, uScale: { value: 600 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = clamp(size * uScale / -mv.z, 0.0, 256.0); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vC * t.a * vA, 1.0); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
    this.mat = mat;
  }
  setViewportHeight(h) { this.mat.uniforms.uScale.value = h * 0.9; }
  emit(p, v, color, size, life, { drag = 0.5, grav = 0 } = {}) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    const c = color.isColor ? color : _c.set(color);
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.drag[i] = drag; this.grav[i] = grav;
  }
  burst(p, count, color, { speed = 40, size = 3, life = 1.2, drag = 1.5, grav = 0, baseVel = null, spread = 1 } = {}) {
    for (let k = 0; k < count; k++) {
      _d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random() * 0.7) * spread);
      if (baseVel) _d.add(baseVel);
      this.emit(p, _d, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), { drag, grav });
    }
  }
  update(dt) {
    const n = this.max;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt; this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = Math.max(0, t) * Math.min(1, (1 - t) * 8);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
}
const _c = new THREE.Color();
const _d = new THREE.Vector3();

// ---------- Ribbon trail ----------
export class Ribbon {
  constructor(scene, length = 40, width = 0.6, color = 0xffffff) {
    this.n = length;
    this.points = Array.from({ length }, () => new THREE.Vector3());
    this.widths = new Float32Array(length);
    const pos = new Float32Array(length * 2 * 3);
    const alpha = new Float32Array(length * 2);
    const idx = [];
    for (let i = 0; i < length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute float alpha; varying float vA; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vA = alpha * smoothstep(10.0, 34.0, -mv.z); gl_Position = projectionMatrix*mv;} `,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * uOpacity, 1.0);} `,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.width = width;
    this.intensity = 0;
    scene.add(this.mesh);
    this.initd = false;
  }
  reset(p) { for (const q of this.points) q.copy(p); this.initd = true; }
  push(p, camPos, intensity) {
    if (!this.initd) this.reset(p);
    for (let i = this.n - 1; i > 0; i--) { this.points[i].copy(this.points[i - 1]); this.widths[i] = this.widths[i - 1]; }
    this.points[0].copy(p); this.widths[0] = intensity;
    const pos = this.mesh.geometry.attributes.position.array, al = this.mesh.geometry.attributes.alpha.array;
    for (let i = 0; i < this.n; i++) {
      const a = this.points[i], b = this.points[Math.min(i + 1, this.n - 1)];
      _t.subVectors(i === this.n - 1 ? this.points[i - 1] : a, i === this.n - 1 ? a : b);
      _t2.subVectors(camPos, a);
      _side.crossVectors(_t, _t2).normalize().multiplyScalar(this.width * (1 - i / this.n * 0.6));
      pos[i * 6] = a.x + _side.x; pos[i * 6 + 1] = a.y + _side.y; pos[i * 6 + 2] = a.z + _side.z;
      pos[i * 6 + 3] = a.x - _side.x; pos[i * 6 + 4] = a.y - _side.y; pos[i * 6 + 5] = a.z - _side.z;
      const f = (1 - i / (this.n - 1)) * this.widths[i];
      al[i * 2] = f; al[i * 2 + 1] = f;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
  }
}
const _t = new THREE.Vector3(), _t2 = new THREE.Vector3(), _side = new THREE.Vector3();

// ---------- Speed lines (camera-relative streaks) ----------
export class SpeedLines {
  constructor(scene, count = 160) {
    this.count = count;
    this.offsets = [];
    const pos = new Float32Array(count * 2 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const al = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) { al[i * 2] = 1; al[i * 2 + 1] = 0; }
    g.setAttribute('alpha', new THREE.BufferAttribute(al, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0xcff6ff) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float alpha; varying float vA; void main(){ vA=alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor*vA*uOpacity,1.0);} `,
    });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    scene.add(this.lines);
    for (let i = 0; i < count; i++) this.offsets.push(this._rand(new THREE.Vector3(), true));
  }
  _rand(v, anyZ) {
    const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 30;
    v.set(Math.cos(a) * r, Math.sin(a) * r * 0.7, anyZ ? -Math.random() * 160 : -160);
    return v;
  }
  update(dt, camera, vel, intensity) {
    this.mat.uniforms.uOpacity.value = intensity;
    this.lines.visible = intensity > 0.01;
    if (!this.lines.visible) return;
    const pos = this.lines.geometry.attributes.position.array;
    const speed = vel.length();
    const invQ = _q.copy(camera.quaternion).invert();
    const lv = _lv.copy(vel).applyQuaternion(invQ);
    const len = Math.min(30, speed * 0.06);
    const dir = _dir.copy(lv).normalize();
    for (let i = 0; i < this.count; i++) {
      const o = this.offsets[i];
      o.addScaledVector(lv, -dt);
      if (o.z > 2 || o.lengthSq() > 200 * 200) this._rand(o, false);
      _a.copy(o).applyQuaternion(camera.quaternion).add(camera.position);
      _b.copy(o).addScaledVector(dir, -len).applyQuaternion(camera.quaternion).add(camera.position);
      pos[i * 6] = _a.x; pos[i * 6 + 1] = _a.y; pos[i * 6 + 2] = _a.z;
      pos[i * 6 + 3] = _b.x; pos[i * 6 + 4] = _b.y; pos[i * 6 + 5] = _b.z;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
const _q = new THREE.Quaternion(), _lv = new THREE.Vector3(), _dir = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

// ---------- Weather volume (snow / rain / dust / motes) ----------
export class Weather {
  constructor(scene) {
    this.scene = scene;
    this.N = 2600;
    this.box = 220;
    const pos = new Float32Array(this.N * 3);
    for (let i = 0; i < this.N * 3; i++) pos[i] = (Math.random() - 0.5) * this.box * 2;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.uniforms = {
      uCam: { value: new THREE.Vector3() }, uBox: { value: this.box }, uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffffff) }, uSize: { value: 1.5 }, uFall: { value: new THREE.Vector3(0, -8, 0) },
      uOpacity: { value: 0.8 }, uScale: { value: 600 }, uStretch: { value: 0 },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform vec3 uCam, uFall; uniform float uBox, uTime, uSize, uScale; varying float vA;
        void main(){
          vec3 p = position + uFall * uTime;
          p = mod(p - uCam + uBox, uBox*2.0) - uBox + uCam;
          vec4 mv = viewMatrix * vec4(p,1.0);
          float d = -mv.z;
          vA = smoothstep(uBox, uBox*0.4, length(p-uCam)) * smoothstep(1.0, 6.0, d);
          gl_PointSize = clamp(uSize * uScale / d, 1.0, 40.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main(){ vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5,0.1,length(c)); gl_FragColor = vec4(uColor*a*vA*uOpacity,1.0); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    this.t = 0;
  }
  set(type, color) {
    this.type = type;
    const u = this.uniforms;
    this.points.visible = !!type;
    if (!type) return;
    const presets = {
      snow: { color: 0xffffff, size: 1.3, fall: [3, -9, 1], opacity: 0.9 },
      rain: { color: 0x9fc8ff, size: 0.9, fall: [0, -70, 4], opacity: 0.5 },
      dust: { color: 0xffb070, size: 1.1, fall: [22, -1, 6], opacity: 0.45 },
      embers: { color: 0xff8040, size: 1.0, fall: [2, 6, 1], opacity: 0.8 },
      motes: { color: 0xbfe8ff, size: 0.8, fall: [0, 0.5, 0], opacity: 0.5 },
      petals: { color: 0xffc0e0, size: 1.4, fall: [6, -3, 2], opacity: 0.7 },
    };
    const p = presets[type] || presets.motes;
    u.uColor.value.set(color ?? p.color); u.uSize.value = p.size; u.uFall.value.set(...p.fall); u.uOpacity.value = p.opacity;
  }
  setViewportHeight(h) { this.uniforms.uScale.value = h * 0.9; }
  update(dt, camera) { this.t += dt; this.uniforms.uTime.value = this.t; this.uniforms.uCam.value.copy(camera.position); }
}

// ---------- Expanding shockwave ring ----------
export class Shockwaves {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.geo = new THREE.RingGeometry(0.9, 1, 64);
  }
  spawn(pos, quat, color = 0x46e6ff, maxR = 120, dur = 1.2) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); if (quat) m.quaternion.copy(quat);
    this.scene.add(m); this.list.push({ m, t: 0, dur, maxR });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]; s.t += dt;
      const k = s.t / s.dur;
      s.m.scale.setScalar(1 + k * s.maxR);
      s.m.material.opacity = (1 - k) * 0.9;
      if (k >= 1) { this.scene.remove(s.m); s.m.material.dispose(); this.list.splice(i, 1); }
    }
  }
}
