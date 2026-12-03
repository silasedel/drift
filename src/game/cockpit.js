import * as THREE from 'three';
import { glowTexture } from '../core/textures.js';

// 3D cockpit rendered in an overlay scene (separate depth) attached to the camera.
// Screens are live canvas textures: altimeter, speed gauge, terrain profile.

function screen(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  return { c, g: c.getContext('2d'), tex };
}

export class Cockpit {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera;
    this.root = new THREE.Group();
    scene.add(this.root);
    scene.add(camera);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.0);
    this.hemi = new THREE.HemisphereLight(0x8899aa, 0x221a1a, 0.8);
    scene.add(this.sun); scene.add(this.sun.target); scene.add(this.hemi);
    this.fill = new THREE.PointLight(0x46e6ff, 0.6, 3, 2); this.fill.position.set(0, -0.35, -0.55); scene.add(this.fill);
    this.cabin = new THREE.PointLight(0xffe2c8, 1.6, 4, 1.5); this.cabin.position.set(0, 0.5, 0.3); scene.add(this.cabin);

    const metal = new THREE.MeshStandardMaterial({ color: 0x2a2e36, metalness: 0.85, roughness: 0.42 });
    const metalDark = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.8, roughness: 0.55 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0d10, metalness: 0.1, roughness: 0.9 });
    const amber = new THREE.MeshStandardMaterial({ color: 0x220a00, emissive: 0xff8a1e, emissiveIntensity: 2.2 });
    this.amber = amber;
    this.metal = metal;
    const R = this.root;

    // --- canopy frame (tubes) ---
    const tube = (pts, r, mat = metal) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 8, false), mat); R.add(m); return m;
    };
    // A-pillars from the dash corners converging overhead
    tube([[-0.92, -0.3, -0.98], [-0.8, 0.1, -1.02], [-0.58, 0.48, -0.95], [-0.3, 0.74, -0.78]], 0.032);
    tube([[0.92, -0.3, -0.98], [0.8, 0.1, -1.02], [0.58, 0.48, -0.95], [0.3, 0.74, -0.78]], 0.032);
    tube([[-0.3, 0.74, -0.78], [0, 0.8, -0.72], [0.3, 0.74, -0.78]], 0.038);
    tube([[0, 0.8, -0.72], [0, 0.9, -0.3], [0, 0.9, 0.2]], 0.05, metalDark);
    tube([[-0.92, -0.3, -0.98], [-1.2, -0.2, -0.4], [-1.25, -0.15, 0.2]], 0.05, metalDark);
    tube([[0.92, -0.3, -0.98], [1.2, -0.2, -0.4], [1.25, -0.15, 0.2]], 0.05, metalDark);
    tube([[-1.2, -0.2, -0.4], [-1.0, 0.4, -0.55], [-0.3, 0.74, -0.78]], 0.024, metalDark);
    tube([[1.2, -0.2, -0.4], [1.0, 0.4, -0.55], [0.3, 0.74, -0.78]], 0.024, metalDark);

    // --- dashboard: hood + angled instrument panel + side consoles ---
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.28), metal);
    hood.position.set(0, -0.235, -0.92); hood.rotation.x = 0.06; R.add(hood);
    const hoodEdge = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.012, 0.012), amber);
    hoodEdge.position.set(0, -0.212, -1.058); R.add(hoodEdge);
    hoodEdge.material = new THREE.MeshStandardMaterial({ color: 0x041016, emissive: 0x46e6ff, emissiveIntensity: 0.8 });
    const panel = new THREE.Group();
    panel.position.set(0, -0.43, -0.86); panel.rotation.x = -0.38; R.add(panel);
    const face = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 0.05), metalDark); face.position.set(0, -0.24, -0.03); panel.add(face);
    const faceTrim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.012, 0.02), metal); faceTrim.position.set(0, 0.19, 0); panel.add(faceTrim);
    for (const sgn of [-1, 1]) {
      const con = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.6), metal);
      con.position.set(sgn * 0.82, -0.4, -0.66); con.rotation.set(0.5, sgn * 0.25, 0); R.add(con);
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.6), metalDark);
      side.position.set(sgn * 0.86, -0.67, -0.6); side.rotation.y = sgn * 0.25; R.add(side);
    }

    // --- screens ---
    this.scrAlt = screen(256, 160);
    this.scrSpd = screen(384, 256);
    this.scrMap = screen(256, 160);
    const scrMat = (s) => new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false });
    const place = (s, w, h, x, y, ry) => {
      const g = new THREE.Group(); g.position.set(x, y, ry ? 0.05 : 0.0); g.rotation.y = ry; panel.add(g);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.02), rubber); b.position.z = -0.005; g.add(b);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), scrMat(s)); m.position.z = 0.008; g.add(m);
      return g;
    };
    place(this.scrAlt, 0.27, 0.17, -0.4, 0.04, 0.28);
    place(this.scrSpd, 0.36, 0.24, 0, 0.02, 0);
    place(this.scrMap, 0.27, 0.17, 0.4, 0.04, -0.28);

    // --- indicator lights row under the speed screen ---
    this.lights = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.01), amber.clone());
      m.position.set(-0.17 + i * 0.048, -0.135, 0.0); panel.add(m); this.lights.push(m);
    }

    // --- airbrake knob (left console) ---
    const kb = new THREE.Group(); kb.position.set(-0.74, -0.36, -0.68); kb.rotation.x = 0.85; R.add(kb);
    kb.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.025, 24), metal));
    const knobRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.005, 6, 32), amber); knobRing.rotation.x = Math.PI / 2; knobRing.position.y = 0.014; kb.add(knobRing);
    this.knob = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.05, 18), rubber); this.knob.position.y = 0.035; kb.add(this.knob);
    const lab = screen(256, 64); lab.g.font = 'italic 700 34px Orbitron, sans-serif'; lab.g.fillStyle = '#e8e8e8'; lab.g.textAlign = 'center'; lab.g.fillText('AIRBRAKE', 128, 44); lab.tex.needsUpdate = true;
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.032), new THREE.MeshBasicMaterial({ map: lab.tex, transparent: true }));
    lm.rotation.x = -Math.PI / 2; lm.position.set(0, 0.014, 0.085); kb.add(lm);
    // side amber strips
    for (const sgn of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.01, 0.01), amber);
      st.position.set(sgn * 0.86, -0.33, -0.93); st.rotation.y = sgn * 0.2; R.add(st);
    }

    this.terrainHist = new Float32Array(64);
    this.histT = 0;
    this.drawT = 0;
    this.shake = new THREE.Vector3();
    this.baseFov = 72;
  }

  setVisible(v) { this.root.visible = v; }

  // Called each frame with flight data
  update(dt, t, data, worldCamera, env) {
    // lighting follows world sun relative to the camera
    const inv = worldCamera.quaternion.clone().invert();
    const sd = (env.sunDir || new THREE.Vector3(0, 1, 0)).clone().applyQuaternion(inv);
    this.sun.position.copy(sd); this.sun.target.position.set(0, 0, 0);
    this.sun.color.set(env.sunColor ?? 0xffffff); this.sun.intensity = (env.sunIntensity ?? 2.5) * 0.9;
    this.hemi.color.set(env.ambientSky ?? 0x8899cc); this.hemi.groundColor.set(env.ambientGround ?? 0x332222);
    this.hemi.intensity = (env.ambientIntensity ?? 1) * 0.7;
    this.fill.intensity = data.boosting ? 1.4 : 0.6;

    // knob reflects airbrake
    this.knob.rotation.y = data.braking ? 1.2 : 0;
    this.lights.forEach((l, i) => {
      const on = ((Math.floor(t * 2 + i * 0.7) % 3) !== 0) || i < 3;
      l.material.emissiveIntensity = on ? 2.2 : 0.2;
      if (data.warning && i >= 5) l.material.emissive.set(Math.floor(t * 6) % 2 ? 0xff2020 : 0x330000);
      else l.material.emissive.set(0xff8a1e);
    });

    // camera inertia: subtle head lag against g-forces
    this.camera.position.set(-data.rollRate * 0.006 + this.shake.x, -data.pitchRate * 0.01 + this.shake.y, 0);
    this.camera.rotation.set(0, 0, data.rollRate * 0.008);
    this.camera.fov = worldCamera.fov; this.camera.updateProjectionMatrix();
    const wide = this.camera.aspect > 1.85;
    this.root.position.y = wide ? -0.09 : 0;

    // terrain profile history
    this.histT += dt;
    if (this.histT > 0.12) {
      this.histT = 0;
      this.terrainHist.copyWithin(0, 1);
      this.terrainHist[63] = data.agl > 1e5 ? 600 : data.agl;
    }
    this.drawT -= dt;
    if (this.drawT <= 0) { this.drawT = 1 / 20; this.drawScreens(data, t); }
  }

  drawScreens(d, t) {
    const cyan = '#46e6ff', dim = 'rgba(70,230,255,0.25)';
    // ALT
    {
      const { g, c, tex } = this.scrAlt;
      g.fillStyle = '#04141a'; g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = dim; g.lineWidth = 2; g.strokeRect(6, 6, c.width - 12, c.height - 12);
      g.fillStyle = cyan; g.font = '600 26px Orbitron, sans-serif'; g.textAlign = 'center';
      g.fillText('ALT', c.width / 2, 44);
      g.font = '700 34px Orbitron, sans-serif'; g.fillStyle = '#e9fbff';
      g.fillText(Math.max(0, Math.round(d.alt)).toLocaleString('en-US') + ' m', c.width / 2, 104);
      // vertical speed bar
      const vs = Math.max(-1, Math.min(1, d.vspeed / 60));
      g.fillStyle = vs > 0 ? cyan : '#ff8a1e';
      g.fillRect(c.width / 2 - 70, 128, 140 * Math.abs(vs) * (vs > 0 ? 1 : 1), 8);
      g.fillStyle = 'rgba(70,230,255,0.6)'; g.font = '500 16px Orbitron'; g.fillText(d.agl > 1e5 ? 'AGL ---' : `AGL ${Math.round(d.agl)}`, c.width / 2, 152);
      tex.needsUpdate = true;
    }
    // SPEED
    {
      const { g, c, tex } = this.scrSpd;
      const W = c.width, H = c.height;
      g.fillStyle = '#04141a'; g.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.78, r = 150;
      const a0 = Math.PI * 1.1, a1 = Math.PI * 1.9;
      g.lineWidth = 16; g.strokeStyle = 'rgba(70,230,255,0.15)';
      g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
      const f = Math.min(1, d.speedKmh / 1200);
      const grd = g.createLinearGradient(cx - r, 0, cx + r, 0);
      grd.addColorStop(0, '#1a9fc0'); grd.addColorStop(1, d.boosting ? '#ffffff' : '#46e6ff');
      g.strokeStyle = grd; g.shadowColor = cyan; g.shadowBlur = 14;
      g.beginPath(); g.arc(cx, cy, r, a0, a0 + (a1 - a0) * f); g.stroke();
      g.shadowBlur = 0;
      // ticks
      g.strokeStyle = dim; g.lineWidth = 2;
      for (let i = 0; i <= 12; i++) { const a = a0 + (a1 - a0) * i / 12; g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22)); g.lineTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12)); g.stroke(); }
      g.fillStyle = '#f2fdff'; g.font = '700 76px Orbitron, sans-serif'; g.textAlign = 'center';
      g.fillText(String(Math.round(d.speedKmh)), cx, cy - 58);
      g.font = '600 20px Orbitron'; g.fillStyle = cyan; g.fillText('KM/H', cx, cy - 26);
      // boost bar
      g.fillStyle = 'rgba(70,230,255,0.15)'; g.fillRect(cx - 90, cy + 4, 180, 10);
      g.fillStyle = d.boosting ? '#ffffff' : cyan; g.fillRect(cx - 90, cy + 4, 180 * d.boostFrac, 10);
      // ship icon
      g.strokeStyle = cyan; g.lineWidth = 3; g.beginPath();
      g.moveTo(cx, cy + 22); g.lineTo(cx - 34, cy + 46); g.lineTo(cx, cy + 40); g.lineTo(cx + 34, cy + 46); g.closePath(); g.stroke();
      // throttle notch
      g.fillStyle = '#ff8a1e'; const ta = a0 + (a1 - a0) * Math.min(1, d.throttleKmh / 1200);
      g.beginPath(); g.arc(cx + Math.cos(ta) * (r + 14), cy + Math.sin(ta) * (r + 14), 5, 0, Math.PI * 2); g.fill();
      tex.needsUpdate = true;
    }
    // TERRAIN / MAP
    {
      const { g, c, tex } = this.scrMap;
      const W = c.width, H = c.height;
      g.fillStyle = '#04141a'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(70,230,255,0.12)'; g.lineWidth = 1;
      for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.strokeStyle = cyan; g.lineWidth = 3; g.shadowColor = cyan; g.shadowBlur = 8;
      g.beginPath();
      for (let i = 0; i < 64; i++) {
        const v = Math.min(1, this.terrainHist[i] / 600);
        const x = (i / 63) * W, y = 20 + v * (H - 50);
        i ? g.lineTo(x, H - y) : g.moveTo(x, H - y);
      }
      g.stroke(); g.shadowBlur = 0;
      // objective blip
      if (d.objective) {
        const ox = W / 2 + Math.max(-1, Math.min(1, d.objective.x)) * (W / 2 - 16);
        const oy = H / 2 - Math.max(-1, Math.min(1, d.objective.y)) * (H / 2 - 16);
        g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.save(); g.translate(ox, oy); g.rotate(Math.PI / 4); g.strokeRect(-7, -7, 14, 14); g.restore();
      }
      g.fillStyle = cyan; g.font = '500 14px Orbitron'; g.textAlign = 'left'; g.fillText(d.zoneShort || '', 10, 20);
      tex.needsUpdate = true;
    }
  }
}
