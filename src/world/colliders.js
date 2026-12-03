import * as THREE from 'three';

// Simple collision world: spheres, vertical cylinders, yaw-rotated boxes, and a height field.
// All shapes are static. Query with a sphere; returns the deepest contact.

const CELL = 160;

export class Colliders {
  constructor() {
    this.grid = new Map();
    this.heightFn = null;
    this.shapes = [];
    this._stamp = 0;
    this._res = { hit: false, normal: new THREE.Vector3(), depth: 0, kind: '' };
  }
  setHeightField(fn) { this.heightFn = fn; }

  _insert(shape, minX, minZ, maxX, maxZ) {
    shape._s = 0;
    this.shapes.push(shape);
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = x * 73856093 ^ z * 19349663;
      let arr = this.grid.get(k);
      if (!arr) { arr = []; this.grid.set(k, arr); }
      arr.push(shape);
    }
  }
  addSphere(x, y, z, r) {
    this._insert({ t: 0, x, y, z, r }, x - r, z - r, x + r, z + r);
  }
  // vertical cylinder from y0 to y1
  addCylinder(x, z, r, y0, y1) {
    this._insert({ t: 1, x, z, r, y0, y1 }, x - r, z - r, x + r, z + r);
  }
  // box with center (x,y,z), half extents (hx,hy,hz) rotated by yaw around Y
  addBox(x, y, z, hx, hy, hz, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ex = Math.abs(c * hx) + Math.abs(s * hz), ez = Math.abs(s * hx) + Math.abs(c * hz);
    this._insert({ t: 2, x, y, z, hx, hy, hz, c, s }, x - ex, z - ez, x + ex, z + ez);
  }
  // Generic oriented box with full quaternion (used for tilted beams). Stored as matrix inverse.
  addOBB(center, half, quat) {
    const m = new THREE.Matrix4().compose(center, quat, new THREE.Vector3(1, 1, 1));
    const inv = m.clone().invert();
    const r = half.length();
    this._insert({ t: 3, center: center.clone(), half: half.clone(), quat: quat.clone(), inv }, center.x - r, center.z - r, center.x + r, center.z + r);
  }
  // Sphere chain along a list of points
  addChain(points, r) { for (const p of points) this.addSphere(p.x, p.y, p.z, r); }

  query(p, radius) {
    const res = this._res;
    res.hit = false; res.depth = 0; res.kind = '';
    let best = 0;
    // height field
    if (this.heightFn) {
      const h = this.heightFn(p.x, p.z);
      if (h > -1e8) {
        const d = h + radius - p.y;
        if (d > best) {
          best = d;
          // normal via finite difference
          const e = 2.0;
          const hx = this.heightFn(p.x + e, p.z) - this.heightFn(p.x - e, p.z);
          const hz = this.heightFn(p.x, p.z + e) - this.heightFn(p.x, p.z - e);
          res.normal.set(-hx, 2 * e, -hz).normalize();
          res.kind = 'ground';
        }
      }
    }
    this._stamp++;
    const x0 = Math.floor((p.x - radius) / CELL), x1 = Math.floor((p.x + radius) / CELL);
    const z0 = Math.floor((p.z - radius) / CELL), z1 = Math.floor((p.z + radius) / CELL);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const arr = this.grid.get(gx * 73856093 ^ gz * 19349663);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (s._s === this._stamp) continue;
        s._s = this._stamp;
        let d = 0, nx = 0, ny = 0, nz = 0;
        if (s.t === 0) {
          const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z;
          const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
          d = s.r + radius - l;
          if (d > best) { const il = 1 / (l || 1); nx = dx * il; ny = dy * il; nz = dz * il; }
        } else if (s.t === 1) {
          if (p.y < s.y0 - radius || p.y > s.y1 + radius) continue;
          const dx = p.x - s.x, dz = p.z - s.z;
          const l = Math.sqrt(dx * dx + dz * dz);
          const side = s.r + radius - l;
          const top = s.y1 + radius - p.y;
          const bot = p.y - (s.y0 - radius);
          if (side <= 0) continue;
          if (top < side && top < bot) { d = top; ny = 1; }
          else if (bot < side) { d = bot; ny = -1; }
          else { d = side; const il = 1 / (l || 1); nx = dx * il; nz = dz * il; }
        } else if (s.t === 2) {
          const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z;
          const lx = s.c * dx - s.s * dz, lz = s.s * dx + s.c * dz;
          const qx = Math.max(-s.hx, Math.min(s.hx, lx));
          const qy = Math.max(-s.hy, Math.min(s.hy, dy));
          const qz = Math.max(-s.hz, Math.min(s.hz, lz));
          let ox = lx - qx, oy = dy - qy, oz = lz - qz;
          const l = Math.sqrt(ox * ox + oy * oy + oz * oz);
          if (l > 0) {
            d = radius - l;
            if (d > best) { ox /= l; oy /= l; oz /= l; }
          } else {
            // inside: push out along min axis
            const px = s.hx - Math.abs(lx), py = s.hy - Math.abs(dy), pz = s.hz - Math.abs(lz);
            if (px < py && px < pz) { d = px + radius; ox = Math.sign(lx); oy = 0; oz = 0; }
            else if (py < pz) { d = py + radius; ox = 0; oy = Math.sign(dy); oz = 0; }
            else { d = pz + radius; ox = 0; oy = 0; oz = Math.sign(lz); }
          }
          if (d > best) {
            // rotate normal back to world (inverse of yaw rotation)
            nx = s.c * ox + s.s * oz; ny = oy; nz = -s.s * ox + s.c * oz;
          }
        } else if (s.t === 3) {
          const lp = _v.copy(p).applyMatrix4(s.inv);
          const q = _v2.set(
            Math.max(-s.half.x, Math.min(s.half.x, lp.x)),
            Math.max(-s.half.y, Math.min(s.half.y, lp.y)),
            Math.max(-s.half.z, Math.min(s.half.z, lp.z)));
          const o = _v3.copy(lp).sub(q);
          const l = o.length();
          if (l > 0) { d = radius - l; o.divideScalar(l); }
          else {
            const px = s.half.x - Math.abs(lp.x), py = s.half.y - Math.abs(lp.y), pz = s.half.z - Math.abs(lp.z);
            if (px < py && px < pz) { d = px + radius; o.set(Math.sign(lp.x), 0, 0); }
            else if (py < pz) { d = py + radius; o.set(0, Math.sign(lp.y), 0); }
            else { d = pz + radius; o.set(0, 0, Math.sign(lp.z)); }
          }
          if (d > best) { o.applyQuaternion(s.quat); nx = o.x; ny = o.y; nz = o.z; }
        }
        if (d > best) { best = d; res.normal.set(nx, ny, nz); res.kind = 'struct'; }
      }
    }
    if (best > 0) { res.hit = true; res.depth = best; }
    return res;
  }

  // Distance probe: returns approximate clearance (for proximity/skim + ground warnings)
  clearance(p, maxR = 40) {
    for (const r of [6, 12, 20, 30, maxR]) {
      const q = this.query(p, r);
      if (q.hit) return r - q.depth;
    }
    return maxR;
  }
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
