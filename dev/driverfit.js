// [driver] dev tool for the per-car driver fit (src/drift/driverfit.js): sections through each car's cabin and close-up stills
// of the seated driver. Driven headless (see the scratchpad scripts); every call returns a JPEG data URL.
//   F.bones()                               -> the driver's rest skeleton (world positions, metres)
//   await F.section('r32', 'x', 0.36, 0.08) -> orthographic side section of the slab x = 0.36 +- 0.08 with a 10 cm grid
//   await F.still('r32', 'side'|'top'|'front'|'34') -> the posed driver in the car (near side / roof cut away)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { listCars, loadCar, setCarsBase, CarFX } from '../src/drift/carmodel.js';
import { prepareDriver, fitOf, driverInfo, editCabin } from '../src/drift/driver.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

setCarsBase('/drift/cars/');
const W = 1100, H = 800;
const canvas = document.getElementById('c');
const R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.setSize(W, H, false); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.AgXToneMapping; R.toneMappingExposure = 1.1;
R.localClippingEnabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a2d33);
const pm = new THREE.PMREMGenerator(R); { const es = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: 0x55595f, side: THREE.BackSide })); es.add(box);
  for (const [x, y, z, w, d] of [[0, 4.9, 0, 8, 4], [-9.9, 3, 0, 0.1, 6], [9.9, 3, 2, 0.1, 5]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(w || 0.1, 0.1, d), new THREE.MeshBasicMaterial({ color: 0xffffff })); p.material.color.multiplyScalar(6); p.position.set(x, y, z); es.add(p); }
  scene.environment = pm.fromScene(es, 0.03).texture; }
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 6, 2); scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, 0.6); fill.position.set(4, 2, -3); scene.add(fill);
const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
const shown = { id: null, model: null, fx: null };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

async function show(id, withDriver = true) {
  if (shown.id === id && shown.withDriver === withDriver && !shown.dirty) return shown;
  if (shown.model) { shown.fx && shown.fx.dispose(); shown.model.dispose(); }
  const cars = await listCars(), entry = cars.find((c) => c.id === id);
  if (withDriver) await prepareDriver(entry);
  const m = await loadCar(id); scene.add(m.root);
  const fx = withDriver ? new CarFX(m) : null;
  Object.assign(shown, { id, model: m, fx, entry, withDriver, dirty: false });
  m.root.updateMatrixWorld(true);
  return shown;
}
// one orthographic section panel into ctx at (ox, oy, w, h): axis 'x' = side view of the slab |x - c| < half (from outside the
// driver's side), 'z' = front view (from ahead), 'y' = top view (from above, nose up). cx/cy = panel centre in the two view axes, zoom = half height (m)
function panel(ctx, ox, oy, w, h, axis, c, half, cx, cy, zoom, label, mk = [], sideSign = 1) {
  const planes = axis === 'x' ? [new THREE.Plane(V(1, 0, 0), -(c - half)), new THREE.Plane(V(-1, 0, 0), c + half)]
    : axis === 'z' || axis === 'zb' ? [new THREE.Plane(V(0, 0, 1), -(c - half)), new THREE.Plane(V(0, 0, -1), c + half)]
    : [new THREE.Plane(V(0, 1, 0), -(c - half)), new THREE.Plane(V(0, -1, 0), c + half)];
  R.clippingPlanes = planes; scene.overrideMaterial = normalMat;
  const asp = w / h, cam = new THREE.OrthographicCamera(-zoom * asp, zoom * asp, zoom, -zoom, -10, 10);
  if (axis === 'x') { cam.position.set(5 * sideSign, cy, cx); cam.lookAt(0, cy, cx); }
  else if (axis === 'z') { cam.position.set(cx, cy, -5); cam.lookAt(cx, cy, 0); }
  else if (axis === 'zb') { cam.position.set(cx, cy, 5); cam.lookAt(cx, cy, 0); }
  else { cam.position.set(cx, 5, cy); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cy); }
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  R.setSize(w, h, false); R.render(scene, cam);
  ctx.globalAlpha = 0.45; ctx.drawImage(canvas, ox, oy); ctx.globalAlpha = 1;
  R.setSize(W, H, false); R.clippingPlanes = []; scene.overrideMaterial = null;
  // grid every 5 cm, labels every 10 cm on all four edges
  const [a, b] = axis === 'x' ? ['z', 'y'] : axis === 'z' || axis === 'zb' ? ['x', 'y'] : ['x', 'z'], v = V();
  const P = (ax, val) => { v.set(0, 0, 0); if (axis === 'x') v.x = c; if (axis === 'z' || axis === 'zb') v.z = c; if (axis === 'y') v.y = c; v[ax] = val; v.project(cam); return [ox + (v.x * 0.5 + 0.5) * w, oy + (-v.y * 0.5 + 0.5) * h]; };
  ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, w, h); ctx.clip(); ctx.font = '10px monospace';
  for (let k = -60; k <= 60; k++) {
    const val = k * 0.05, maj = k % 2 === 0, big = k % 10 === 0;
    ctx.strokeStyle = big ? 'rgba(255,255,0,0.6)' : maj ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)';
    const [px] = P(a, val), [, py] = P(b, val);
    ctx.beginPath(); ctx.moveTo(px, oy); ctx.lineTo(px, oy + h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox, py); ctx.lineTo(ox + w, py); ctx.stroke();
    if (maj) { ctx.fillStyle = big ? '#ff0' : '#ddd'; const t = val.toFixed(1); ctx.fillText(t, px + 1, oy + h - 3); ctx.fillText(t, px + 1, oy + 10); ctx.fillText(t, ox + 2, py - 1); ctx.fillText(t, ox + w - 26, py - 1); }
  }
  // true cross-section: every triangle cut by the plane through c (lines, coloured by material role)
  const ROLE = { interior: '#ffffff', paint: '#ff5050', glass: '#40e0ff', plastic: '#ffb040', chrome: '#c0c0ff', carbon: '#ffb040', misc: '#ffb040' };
  const ai = axis === 'x' ? 0 : axis === 'y' ? 1 : 2, noCut = axis === 'zb', pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), ws = [pa, pb, pc];
  ctx.lineWidth = 1.6;
  if (shown.model && !noCut) shown.model.root.traverse((o) => {
    if (!o.isMesh || !o.visible || /^wheel/.test(o.name) || o.name === 'driver_human') return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count, mw = o.matrixWorld;
    ctx.strokeStyle = ROLE[o.userData.role] || '#999'; ctx.beginPath();
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) ws[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(mw);
      const d = ws.map((q) => q.getComponent(ai) - c), cut = [];
      for (let k = 0; k < 3; k++) { const q0 = ws[k], q1 = ws[(k + 1) % 3], d0 = d[k], d1 = d[(k + 1) % 3]; if ((d0 < 0) !== (d1 < 0)) cut.push(q0.clone().lerp(q1, d0 / (d0 - d1))); }
      if (cut.length === 2) { const s0 = cut[0].project(cam), s1 = cut[1].project(cam); ctx.moveTo(ox + (s0.x * 0.5 + 0.5) * w, oy + (-s0.y * 0.5 + 0.5) * h); ctx.lineTo(ox + (s1.x * 0.5 + 0.5) * w, oy + (-s1.y * 0.5 + 0.5) * h); }
    }
    ctx.stroke();
  });
  for (const [p, col] of mk) { v.set(...p).project(cam); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ox + (v.x * 0.5 + 0.5) * w, oy + (-v.y * 0.5 + 0.5) * h, 4, 0, 7); ctx.fill(); }
  ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(label, ox + 30, oy + 26);
  ctx.restore(); ctx.strokeStyle = '#000'; ctx.strokeRect(ox, oy, w, h);
}
function snap(cam, overlay, label) {
  R.render(scene, cam);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'); ctx.drawImage(canvas, 0, 0);
  if (overlay) overlay(ctx, cam);
  if (label) { ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(label, 10, 22); }
  return c.toDataURL('image/jpeg', 0.88);
}
function marks(ctx, cam, pts) {
  for (const [p, col] of pts) { const v = p.clone().project(cam); const px = (v.x * 0.5 + 0.5) * W, py = (-v.y * 0.5 + 0.5) * H; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill(); }
}

window.F = {
  async ids() { return (await listCars()).map((c) => c.id); },
  async entry(id) { return (await listCars()).find((c) => c.id === id); },
  async bones() {
    const gl = new GLTFLoader(); gl.setDRACOLoader(new DRACOLoader().setDecoderPath('/drift/driver/draco/'));
    const g = await gl.loadAsync('/drift/driver/racer.glb'); g.scene.updateMatrixWorld(true);
    const out = {}; g.scene.traverse((o) => { if (o.isBone) { const p = o.getWorldPosition(V()); out[o.name] = [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3), o.parent && o.parent.name]; } });
    const meshes = []; g.scene.traverse((o) => { if (o.isMesh) meshes.push([o.name, o.geometry.attributes.position.count, (Array.isArray(o.material) ? o.material : [o.material]).map((m) => m.name).join(',')]); });
    return { out, meshes };
  },
  // measuring sheets: sheet 'A' = side slab at x (thick, to catch the pedals) ; 'B' = front slab at the wheel z | top slab of the footwell
  // g = { x, wheelZ, half, cz, mk: [[p, color]...], driver }
  async sheet(id, kind, g) {
    await show(id, !!g.driver);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const sg = Math.sign(g.x) || 1, mk = g.mk || [];
    if (kind === 'A') panel(ctx, 0, 0, W, H, 'x', g.x, g.half || 0.06, g.cz, g.cy ?? 0.6, g.zoom || 0.72, `${id} side x=${g.x.toFixed(2)}±${g.half || 0.06}`, mk, sg);
    else if (kind === 'B') {
      panel(ctx, 0, 0, W / 2, H, 'z', g.wheelZ, g.zhalf || 0.12, g.x, 0.6, 0.55, `${id} front z=${g.wheelZ.toFixed(2)}`, mk);
      panel(ctx, W / 2, 0, W / 2, H, 'y', g.fy ?? 0.2, g.fhalf || 0.2, g.x, g.cz - 0.2, 0.75, `${id} top y=${g.fy ?? 0.2}±${g.fhalf || 0.2}`, mk);
    } else if (kind === 'D') {   // from behind the front seats, looking forward: which side the wheel is on, its centre and size
      panel(ctx, 0, 0, W, H, 'zb', g.wheelZ - 0.25, g.dhalf || 0.45, 0, 0.6, 0.62, `${id} from behind, z ${(g.wheelZ - 0.7).toFixed(2)}..${(g.wheelZ + 0.2).toFixed(2)}`, mk);
      ctx.globalAlpha = 1;
    } else if (kind === 'C') {   // top slab at seat height (seat + wheel from above)
      panel(ctx, 0, 0, W, H, 'y', g.y ?? 0.55, g.yhalf || 0.25, g.x * 0.5, g.cz, 0.72, `${id} top y=${g.y ?? 0.55}`, mk);
    }
    return c.toDataURL('image/jpeg', 0.9);
  },
  // ray probes in the car's body frame: first hit along dir from each origin (interior meshes only unless all)
  async probe(id, rays) {
    const s = await show(id, false), rc = new THREE.Raycaster(), out = [];
    const meshes = []; s.model.root.traverse((o) => { if (o.isMesh && !/^wheel/.test(o.name)) meshes.push(o); });
    for (const [o, d] of rays) { rc.set(V(...o), V(...d).normalize()); rc.far = 3; const h = rc.intersectObjects(meshes, false).filter((x) => !['glass', 'lens'].includes(x.object.userData.role))[0]; out.push(h ? [+h.point.x.toFixed(3), +h.point.y.toFixed(3), +h.point.z.toFixed(3), h.object.name] : null); }
    return out;
  },
  // the driver in the car: 'side' = near-side door and glass cut away (section beyond the driver's outer shoulder),
  // 'top' = roof cut away, 'front' = through the windshield, '34' = high rear three-quarter with the roof off
  async still(id, view = 'side', opts = {}) {
    const s = await show(id, true); s.model.root.updateMatrixWorld(true);
    const d = (s.fx && s.fx.driver && s.fx.driver.userData.fit) || fitOf(s.entry), hip = V(d.seat[0], d.seat[1] + 0.1, d.seat[2] - 0.12), wheel = V(...d.wheel);
    const side = Math.sign(hip.x) || 1, cx = (hip.z + wheel.z) / 2;
    let cam, planes = [];
    if (view === 'side') {
      planes = [new THREE.Plane(V(-side, 0, 0), side * hip.x + (opts.cutX ?? 0.24))];
      cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 50); cam.position.set(hip.x + side * 3.2, 0.75, cx - 0.1); cam.lookAt(hip.x, 0.6, cx - 0.1);
    } else if (view === 'top') {
      planes = [new THREE.Plane(V(0, -1, 0), opts.cut ?? 0.95)];
      cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 50); cam.position.set(hip.x * 0.6, 4, cx + 0.05); cam.up.set(0, 0, -1); cam.lookAt(hip.x * 0.6, 0.5, cx + 0.05);
    } else if (view === 'front') {
      planes = [new THREE.Plane(V(0, 0, 1), -(wheel.z - 0.25))];
      cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 50); cam.position.set(hip.x * 0.7, 0.95, wheel.z - 3.2); cam.lookAt(hip.x * 0.7, 0.62, wheel.z);
    } else {
      planes = [new THREE.Plane(V(0, -1, 0), opts.cut ?? (d.helmet ? 5 : wheel.y + 0.16))];   // (an open cockpit: no roof to cut, and the cut took the helmet off)
      cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 50); cam.position.set(hip.x + side * 1.6, 2.4, hip.z + 1.9); cam.lookAt(hip.x, 0.55, cx);
    }
    R.clippingPlanes = planes; if (s.fx && s.fx.driver) s.fx.driver.visible = !opts.noDriver;
    const url = snap(cam, opts.marks ? (ctx, cm) => marks(ctx, cm, opts.marks.map(([p, col]) => [V(...p), col])) : null, `${id} ${view}`);
    R.clippingPlanes = [];
    return url;
  },
  dirty() { shown.dirty = true; },
  // connected pieces (welded by position) of every non-wheel mesh near the driver's place: find a built-in mannequin
  async pieces(id, reg) {
    const s = await show(id, false), f = fitOf(s.entry), out = [];
    s.model.root.updateMatrixWorld(true);
    s.model.root.traverse((o) => {
      if (!o.isMesh || /^wheel/.test(o.name)) return;
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : null, n = idx ? idx.length : P.count;
      const key = new Map(), par = [], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
      const vid = (i) => { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); let v = key.get(k); if (v === undefined) { v = key.size; key.set(k, v); par[v] = v; } return v; };
      const tv = []; for (let t = 0; t < n; t += 3) { const a = vid(idx ? idx[t] : t), b = vid(idx ? idx[t + 1] : t + 1), c = vid(idx ? idx[t + 2] : t + 2); tv.push(a, b, c); par[find(a)] = find(b); par[find(b)] = find(c); }
      const comp = new Map(), v = V();
      for (let t = 0; t < tv.length; t += 3) {
        const r = find(tv[t]); let c = comp.get(r); if (!c) comp.set(r, (c = { tris: 0, box: new THREE.Box3() }));
        c.tris++; for (let k = 0; k < 3; k++) c.box.expandByPoint(v.fromBufferAttribute(P, idx ? idx[t + k] : t + k).applyMatrix4(o.matrixWorld));
      }
      for (const c of comp.values()) { const ce = c.box.getCenter(V()); if (reg ? (Math.abs(ce.x - f.wheel[0]) < reg[0] && ce.z > reg[1] && ce.z < reg[2] && c.box.max.y > reg[3]) : (Math.abs(ce.x - f.wheel[0]) < 0.4 && ce.z > f.wheel[2] - 0.2 && ce.z < f.wheel[2] + 1.0 && c.box.max.y > 0.55)) out.push([o.name, o.userData.role, c.tris, c.box.min.toArray().map((x) => +x.toFixed(2)), c.box.max.toArray().map((x) => +x.toFixed(2))]); }
    });
    return out;
  },
  // two views stacked (side cut-away above, high three-quarter with the roof off below): one image per car to inspect
  async pair(id, opts = {}) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    for (const [k, v] of [[0, opts.a || 'side'], [1, opts.b || '34']]) {
      const img = new Image(); img.src = await this.still(id, v, opts); await img.decode();
      ctx.drawImage(img, 0, H * 0.12, W, H * 0.76, 0, k * H / 2, W, H / 2);
    }
    ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(id + '  ' + JSON.stringify(driverInfo(id) || {}).slice(0, 140), 10, 20);
    return c.toDataURL('image/jpeg', 0.88);
  },
  // [driver] the headrest of the driver's seat, from a grid of rays shot rearward at the seat back (no driver): its top, the
  // middle of its cushion, its lateral centre and the front face of the cushion; with the posed driver's head (driverInfo
  // head: centre, back of the skull, crown) and the differences the fit is judged by
  async headrest(id) {
    const s = await show(id, false), f = fitOf(s.entry), rc = new THREE.Raycaster(), meshes = [];
    s.model.root.updateMatrixWorld(true); editCabin(s.model, f);                  // the cabin as the driver sees it (a seat moved along its rails)
    s.model.root.traverse((o) => { if (o.isMesh && !/^wheel/.test(o.name) && !['glass', 'lens'].includes(o.userData.role)) { if (!o.geometry.boundsTree) o.geometry.computeBoundsTree = computeBoundsTree, o.geometry.computeBoundsTree(); o.raycast = acceleratedRaycast; meshes.push(o); } });
    const sx = f.seat[0], sy = f.seat[1], sz = f.seat[2], bk = f.back * Math.PI / 180, rows = [];
    // only connected pieces of seat size count (the headliner, the rear bench or shelf and the trim span the car)
    const comps = new Map(), box = new THREE.Box3(), va = V();
    const compOf = (o) => {
      if (comps.has(o)) return comps.get(o);
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : null, n = idx ? idx.length : P.count;
      const key = new Map(), par = [], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
      const vid = (i) => { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); let w = key.get(k); if (w === undefined) { w = key.size; key.set(k, w); par[w] = w; } return w; };
      const tv = new Int32Array(n); for (let t = 0; t < n; t += 3) { for (let k = 0; k < 3; k++) tv[t + k] = vid(idx ? idx[t + k] : t + k); par[find(tv[t])] = find(tv[t + 1]); par[find(tv[t + 1])] = find(tv[t + 2]); }
      const bx = new Map(); for (let t = 0; t < n; t++) { const r = find(tv[t]); let b = bx.get(r); if (!b) bx.set(r, (b = new THREE.Box3())); b.expandByPoint(va.fromBufferAttribute(P, idx ? idx[t] : t).applyMatrix4(o.matrixWorld)); }
      const tri = new Int32Array(n / 3); for (let t = 0; t < n; t += 3) tri[t / 3] = find(tv[t]);
      const c = { tri, bx }; comps.set(o, c); return c;
    };
    const seatPiece = (q) => { const c = compOf(q.object), b = c.bx.get(c.tri[q.faceIndex]); return b && b.max.x - b.min.x < 0.75 && b.max.z - b.min.z < 1.3; };
    for (let y = sy + 0.4; y <= sy + 1.1; y += 0.01) {
      const zb = sz + (y - sy) * Math.tan(bk);                       // the backrest line at this height
      const hits = [];
      for (let x = sx - 0.3; x <= sx + 0.3; x += 0.01) {
        rc.set(V(x, y, zb - 0.45), V(0, 0, 1)); rc.far = 0.75;
        const h = rc.intersectObjects(meshes, false).sort((a, b) => a.distance - b.distance).find((q) => q.point.z > zb - 0.12 && seatPiece(q));
        if (h) hits.push([x, h.point.z]);
      }
      // the run of hits through the seat's centre line (a headrest cushion, not the B pillar or the rear seats)
      const ci = hits.findIndex(([x]) => Math.abs(x - sx) < 0.006);
      if (ci < 0) { rows.push({ y, w: 0 }); continue; }
      let a = ci, b = ci; while (a > 0 && Math.abs(hits[a - 1][0] - hits[a][0]) < 0.015 && Math.abs(hits[a - 1][1] - hits[a][1]) < 0.06) a--; while (b < hits.length - 1 && Math.abs(hits[b + 1][0] - hits[b][0]) < 0.015 && Math.abs(hits[b + 1][1] - hits[b][1]) < 0.06) b++;
      const run = hits.slice(a, b + 1), zc = Math.min(...run.filter(([x]) => Math.abs(x - (run[0][0] + run[run.length - 1][0]) / 2) < 0.05).map(([, z]) => z));
      rows.push({ y, w: +(run[run.length - 1][0] - run[0][0]).toFixed(3), cx: +((run[0][0] + run[run.length - 1][0]) / 2).toFixed(3), z: +zc.toFixed(3), zb: +zb.toFixed(3) });
    }
    const on = rows.filter((r) => r.w > 0.08 && r.z - r.zb < 0.2);
    const top = on.length ? Math.max(...on.map((r) => r.y)) : null;
    let band = on.filter((r) => r.y > top - 0.2 && r.y < top - 0.02); if (!band.length) band = on.filter((r) => r.y > top - 0.25);
    const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
    const hr = top === null || !band.length ? null : { top: +top.toFixed(3), cy: +(top - 0.11).toFixed(3), cx: +mean(band.map((r) => r.cx)).toFixed(3), front: +Math.min(...band.map((r) => r.z)).toFixed(3), w: +mean(band.map((r) => r.w)).toFixed(3) };
    // the piece the headrest's middle belongs to: a separate cushion on posts (small) can be raised like the real one (fit.headrest)
    let piece = null;
    if (hr) {
      rc.set(V(hr.cx, hr.top - 0.05, sz + (hr.top - 0.05 - sy) * Math.tan(bk) - 0.45), V(0, 0, 1)); rc.far = 0.75;
      const h = rc.intersectObjects(meshes, false).sort((a, b) => a.distance - b.distance).find((q) => seatPiece(q));
      if (h) { const c = compOf(h.object), b = c.bx.get(c.tri[h.faceIndex]); piece = { mesh: h.object.name, min: b.min.toArray().map((x) => +x.toFixed(3)), max: b.max.toArray().map((x) => +x.toFixed(3)) }; piece.separate = b.max.y - b.min.y < 0.36 && b.max.x - b.min.x < 0.42; }
    }
    let head = null, roof = null;
    try { await prepareDriver(s.entry); const I = driverInfo(id); head = I && I.head; if (head && I.helmet) head = { c: I.helmet.c, back: I.helmet.back, top: I.helmet.top, helmet: true }; } catch (e) { /* no driver */ }   // (with a helmet on, the helmet is what must clear the roof and the headrest)
    if (head) {   // the headliner over the crown: the lowest hit of five rays straight up round the top of the head
      const ys = [];
      // (a roll cage's tubes do not count: pieces thinner than 8 cm in two directions; nor sun visors, the mirror, grab handles
      // and dome lights: pieces under 45 cm every way)
      const tube = (q) => { const c = compOf(q.object), b = c.bx.get(c.tri[q.faceIndex]); if (!b) return false; const d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; return d.filter((x) => x < 0.08).length >= 2 || Math.max(...d) < 0.45; };
      for (const [ox, oz] of [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05], [0.08, 0], [-0.08, 0], [0, 0.09], [0, -0.09]]) { rc.set(V(head.c[0] + ox, head.c[1], head.c[2] + oz), V(0, 1, 0)); rc.far = 1; const h = rc.intersectObjects(meshes, false).sort((a, b) => a.distance - b.distance).find((q) => !tube(q)); if (h) ys.push(h.point.y); }
      roof = ys.length ? +Math.min(...ys).toFixed(3) : null;
    }
    const d = hr && head ? { dx: +(head.c[0] - hr.cx).toFixed(3), dy: +(head.c[1] - hr.cy).toFixed(3), gap: +(hr.front - head.back).toFixed(3), crown: +(head.top - hr.top).toFixed(3), room: roof === null ? null : +(roof - head.top).toFixed(3) } : null;
    return { id, seatX: sx, hr, piece, head, roof, d, rows: rows.filter((r, i) => i % 5 === 0) };
  },
  // close-up checks of the head against the headrest: 'hside' = the near side cut away just outboard of the driver, framed on
  // the seat back and the head; 'htop' = the roof cut away just above the crown, from above; 'hfront' = through the windshield
  async headStill(id, view = 'hside', opts = {}) {
    const s = await show(id, true); s.model.root.updateMatrixWorld(true);
    const f = fitOf(s.entry), I = driverInfo(id) || {}, hd = I.head || { c: [f.seat[0], f.seat[1] + 0.75, f.seat[2] + 0.1], top: f.seat[1] + 0.9 };
    const side = Math.sign(f.seat[0]) || 1, c = V(...hd.c);
    let cam, planes = [];
    if (view === 'hside') {
      planes = [new THREE.Plane(V(-side, 0, 0), side * f.seat[0] + (opts.cutX ?? 0.3))];
      cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 50); cam.position.set(c.x + side * 2.0, c.y - 0.1, c.z + 0.05); cam.lookAt(c.x, c.y - 0.22, c.z + 0.05);
    } else if (view === 'htop') {
      planes = [new THREE.Plane(V(0, -1, 0), hd.c[1] + (opts.cut ?? 0.03))];
      cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 50); cam.position.set(c.x * 0.5, hd.top + 2.4, c.z + 0.25); cam.up.set(0, 0, -1); cam.lookAt(c.x * 0.5, 0.5, c.z + 0.25);
    } else {
      planes = [new THREE.Plane(V(0, 0, 1), -(f.wheel[2] - 0.05))];
      cam = new THREE.PerspectiveCamera(28, W / H, 0.05, 50); cam.position.set(c.x * 0.5, c.y + 0.05, f.wheel[2] - 2.4); cam.lookAt(c.x * 0.5, c.y - 0.12, c.z);
    }
    R.clippingPlanes = planes; if (s.fx && s.fx.driver) s.fx.driver.visible = !opts.noDriver;
    const url = snap(cam, opts.marks ? (ctx, cm) => marks(ctx, cm, opts.marks.map(([p, col]) => [V(...p), col])) : null, `${id} ${view}`);
    R.clippingPlanes = [];
    return url;
  },
  // all three head checks of one car in one sheet (side above, top and front below)
  async headSheet(id, opts = {}) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const views = [['hside', 0, 0, W, H / 2], ['htop', 0, H / 2, W / 2, H / 2], ['hfront', W / 2, H / 2, W / 2, H / 2]];
    for (const [v, x, y, w, h] of views) {
      const img = new Image(); img.src = await this.headStill(id, v, opts); await img.decode();
      if (w === W) ctx.drawImage(img, 0, H * 0.25, W, H * 0.5, x, y, w, h); else ctx.drawImage(img, W * 0.2, H * 0.1, W * 0.6, H * 0.8, x, y, w, h);
    }
    const r = opts.hr || null;
    ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = '#ff0'; ctx.fillText(id + (r && r.d ? '  dx ' + r.d.dx + '  dy ' + r.d.dy + '  gap ' + r.d.gap + '  crown-top ' + r.d.crown + '  headroom ' + r.d.room : ''), 10, 40);
    return c.toDataURL('image/jpeg', 0.88);
  },
  async info(ids) { const out = {}; for (const id of ids) { const e = (await listCars()).find((c) => c.id === id); const t0 = performance.now(); await prepareDriver(e); out[id] = Object.assign({ ms: Math.round(performance.now() - t0) }, driverInfo(id)); } return out; },
};
window.F.ready = true;
