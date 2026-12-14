// [roster] the driver in every car: the user's downloaded racer (source-models/_zips/race-driver.zip: a Ready Player Me
// figure) exactly as it came: its own head, racing suit, colors, markings and textures (tools/driver/racer_build.py leaves out
// only the helmet, which the formula car's driver wears: racer_helmet.py); seated and posed per car from the measured cabin (src/drift/driverfit.js: seat crease and backrest angle,
// steering wheel centre / radius / rake, pedal point), then baked to a static mesh (no skinning cost).
//   - the torso is reclined to the backrest angle and translated until the clothed body touches the cushion and the
//     backrest (a little foam compression), so he sits IN the seat, back against it, whatever the car
//   - two-bone IK puts the balls of his feet on the pedal face (soles along it) and his hands on the rim at nine and
//     three (palms on the outer side of the rim, fingers wrapped round it), elbows down and out, knees up
//   - the head stays level, looking down the road
// prepareDriver(entry) loads the figure and bakes the pose ahead of time (the garage awaits it before a car swap, so the
// car and its driver appear in the same frame); buildDriverMeshes(id) then returns the meshes synchronously.
//   public/drift/driver/racer.glb (the racer with its own textures, Draco), racer_helmet.glb, draco/ (three's Draco decoder)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { fitOf } from './driverfit.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL ? import.meta.env.BASE_URL : './') + 'drift/driver/';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const D2R = Math.PI / 180;
const ARM_K = 1.07;
export const SW_POSES = [60, 120, -60, -120];   // [swheel] wheel angles (deg, + = right turn) the arms are baked at as morph targets
export const SW_MAX = 120;
const SCALE = 0.937;           // the racer is 1.83 m: a 1.72 m driver
let srcP = null, srcV = null;
const baked = new Map();        // car id -> [{ geo, mat }]
const info = new Map();         // car id -> how far each limb had to reach (dev: fit checks)
const posing = new Map();       // car id -> pose in progress
function loadSrc() {
  if (srcP) return srcP;
  const gl = new GLTFLoader(); gl.setDRACOLoader(new DRACOLoader().setDecoderPath(BASE + 'draco/'));   // the racer is Draco-compressed
  // the racer exactly as downloaded: its own head, suit, colors, markings and textures (the GLB's materials, used as they are)
  srcP = gl.loadAsync(BASE + 'racer.glb').then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) { for (const k of ['map', 'normalMap']) if (m[k]) m[k].anisotropy = 4; } });
    return { scene: g.scene };
  });
  srcP.then((s) => { srcV = s; }, () => { srcP = null; });
  return srcP;
}

// ------------------------------------------------------------------------------------------------ posing helpers
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function basis(a, b, out) {          // orthonormal frame: x = a, y = b made orthogonal to a, z = x cross y
  const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(), z = x.clone().cross(y);
  return out.makeBasis(x, y, z);
}
// set `bone`'s world orientation so that the rest-pose world vectors restA / restB (as they were with the whole figure in
// its rest pose) become tgtA / tgtB (tgtB only fixes the twist about tgtA)
function orient(bone, restA, restB, tgtA, tgtB) {
  const R = _q.setFromRotationMatrix(basis(tgtA, tgtB, _m).multiply(_m2.copy(basis(restA, restB, _m2)).transpose()));
  const wq = R.multiply(bone.userData.q0);                 // the desired world quaternion
  const pq = bone.parent.getWorldQuaternion(_q2);
  bone.quaternion.copy(pq.invert().multiply(wq));
  bone.updateWorldMatrix(false, true);
}
// two-bone chain (root a, mid b, end c): the joint position bending toward `pole`, both lengths kept; returns the joint
function solve2(A, a, b, T, pole) {
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, A.distanceTo(T)));
  const st = T.clone().sub(A).normalize(), x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  const up = pole.clone().addScaledVector(st, -pole.dot(st)).normalize();
  return { joint: A.clone().addScaledVector(st, x).addScaledVector(up, h), end: A.clone().addScaledVector(st, d) };
}
const wp = (b) => b.getWorldPosition(V());
const slice = () => new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 100 }) : setTimeout(r, 0)));

// async: a yield between the heavy phases (two seat-contact passes, the limbs, the bake of each mesh) keeps every slice short
async function pose(src, fit) {
  const root = skClone(src.scene);      // skinned meshes rebound to the cloned bones
  const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o; });
  const sk = []; root.traverse((o) => { if (o.isSkinnedMesh && !/LOD[12]/.test(o.name + ' ' + (o.parent && o.parent.name))) sk.push(o); });
  const B = (n) => bones[n];
  root.rotation.y = Math.PI; root.scale.setScalar(SCALE);      // the model faces +Z, the car faces -Z
  // the racer's arms are short for its height (a stylized figure): upper arm and forearm 7 % longer (the hands keep their size),
  // so he reaches the wheel with his back on the backrest
  for (const sd of ['Left', 'Right']) { const a = B(sd + 'Arm'), h = B(sd + 'Hand'); if (a && h) { a.scale.setScalar(ARM_K); h.scale.setScalar(1 / ARM_K); } }
  root.updateMatrixWorld(true);
  // rest pose: world quaternions and the rest vectors the targets are expressed against
  for (const b of Object.values(bones)) b.userData.q0 = b.getWorldQuaternion(new THREE.Quaternion());
  const helmetRest = fit.helmet !== false && B('Head') ? B('Head').matrixWorld.clone().invert().multiply(root.matrixWorld) : null;   // [f1] scene -> Head bone (rest)
  const rest = {}; for (const [k, b] of Object.entries(bones)) rest[k] = wp(b);
  const UP = V(0, 1, 0), FWD = V(0, 0, -1), BACK = V(0, 0, 1);
  const len = (a, b) => rest[a].distanceTo(rest[b]);

  const side = Math.sign(fit.wheel[0]) || 1, I = { leg: [], arm: [] };
  const bk = fit.back * D2R, cu = (fit.cush || 0) * D2R;
  // ---- torso: pelvis rolled back, spine along the backrest (a little rounding toward the shoulders), head level
  const pelvis = bk * 0.85 + 0.12;
  orient(B('Hips'), UP, FWD, V(0, Math.cos(pelvis), Math.sin(pelvis)), V(0, Math.sin(pelvis), -Math.cos(pelvis)));
  const spineA = [['Spine', 'Spine1', bk + 0.03], ['Spine1', 'Spine2', bk], ['Spine2', 'Neck', bk - 0.1]];
  for (const [n, c, a] of spineA) orient(B(n), rest[c].clone().sub(rest[n]), FWD, V(0, Math.cos(a), Math.sin(a)), V(0, Math.sin(a), -Math.cos(a)));
  orient(B('Neck'), rest.Head.clone().sub(rest.Neck), FWD, V(0, 1, -0.06 + (fit.neck || 0)), FWD);
  orient(B('Head'), UP, FWD, V(0, 1, 0.03), V(0, -0.06 - (fit.look || 0), -1));

  // ---- seat contact: translate the figure until the clothed torso / seat of the trousers touch the cushion and the backrest
  const Q = V(side * Math.abs(fit.seat[0]), fit.seat[1], fit.seat[2]);
  const nC = V(0, Math.cos(cu), Math.sin(cu)), nB = V(0, Math.sin(bk), -Math.cos(bk));
  const legsRough = () => {
    for (const s of ['Left', 'Right']) {
      orient(B(s + 'UpLeg'), rest[s + 'Leg'].clone().sub(rest[s + 'UpLeg']), BACK, V(0, 0.25, -1), V(0, 1, 0.25));
      orient(B(s + 'Leg'), rest[s + 'Foot'].clone().sub(rest[s + 'Leg']), BACK, V(0, -0.8, -0.6), V(0, -0.6, 0.8));
    }
  };
  legsRough();
  const torsoIdx = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'LeftUpLeg', 'RightUpLeg'].map((n) => B(n)));
  const contact = () => {
    root.updateMatrixWorld(true);
    let mC = Infinity, mB = Infinity; const v = V();
    for (const m of sk) {
      m.skeleton.update();
      const pos = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, bl = m.skeleton.bones, jk = m.geometry.userData.jacket;
      for (let i = 0; i < pos.count; i++) {
        let best = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
        const bone = bl[best]; if (!torsoIdx.has(bone)) continue;
        v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld);
        // the upper leg counts for the cushion only near the hip (the seat of the trousers), not along the thigh
        const up = bone === B('LeftUpLeg') || bone === B('RightUpLeg');
        if (up && v.distanceTo(wp(bone)) > 0.2) continue;
        v.sub(Q); if (!(jk && jk[i])) mC = Math.min(mC, v.dot(nC)); if (!up) mB = Math.min(mB, v.dot(nB));
      }
    }
    return [mC, mB];
  };
  const sinkC = fit.sinkC ?? 0.03, sinkB = fit.sinkB ?? 0.015;
  for (let it = 0; it < 2; it++) {
    await slice();
    const [mC, mB] = contact();
    // t . nC = -sinkC - mC, t . nB = -sinkB - mB, t = (0, ty, tz)
    const r1 = -sinkC - mC, r2 = -sinkB - mB, det = nC.y * nB.z - nC.z * nB.y;
    const ty = (r1 * nB.z - nC.z * r2) / det, tz = (nC.y * r2 - r1 * nB.y) / det;
    root.position.y += ty; root.position.z += tz;
    root.position.x += Q.x - wp(B('Hips')).x;
    root.updateMatrixWorld(true);
  }
  // fit.drop: sunk deeper into the seat along the backrest (m), for a seat modeled high under a low roof: the head comes down to
  // the headrest and clear of the headliner, the back stays on the backrest (the cushion's foam takes it)
  if (fit.drop) { root.position.addScaledVector(V(0, Math.cos(bk), Math.sin(bk)), -fit.drop); root.updateMatrixWorld(true); }

  await slice();
  // ---- legs: balls of the feet on the pedal face, soles along it, heels toward the floor; knees up and a little apart
  const pa = (fit.pedalAng ?? 55) * D2R, fP = V(0, Math.sin(pa), -Math.cos(pa)), nP = V(0, Math.cos(pa), Math.sin(pa));
  for (const [s, k] of [['Left', -1], ['Right', 1]]) {
    const hip = wp(B(s + 'UpLeg'));
    const ped = fit[s === 'Right' ? 'pedalR' : 'pedalL'] || fit.pedal;
    const ball = V(Q.x + k * (s === 'Right' ? (fit.footR ?? 0.1) : (fit.footL ?? 0.12)), ped[0], ped[1]);
    const toeV = rest[s + 'ToeBase'].clone().sub(rest[s + 'Foot']), footLen = toeV.length();
    const ankle = ball.clone().addScaledVector(nP, 0.07 * SCALE).addScaledVector(fP, -footLen * 0.95);
    const a = len(s + 'UpLeg', s + 'Leg'), b = len(s + 'Leg', s + 'Foot');
    // out of reach (a long pedal box): the foot comes back toward the seat at the pedal's height until the knee keeps a little
    // bend (never down through the floor)
    const maxD = (a + b) * (fit.legReach ?? 0.95), dv = ankle.clone().sub(hip), dyz = Math.hypot(dv.x, dv.y);
    if (dv.length() > maxD && maxD > dyz) { const back = -dv.z - Math.sqrt(maxD * maxD - dyz * dyz); if (back > 0) { ankle.z += back; ball.z += back; I.slide = +back.toFixed(3); } }
    const { joint: knee, end } = solve2(hip, a, b, ankle, V(k * 0.18, 1, -0.35));
    I.leg.push(+(hip.distanceTo(ankle) / (a + b)).toFixed(3)); I.hip = hip.toArray().map((x) => +x.toFixed(3));
    const restTh = rest[s + 'Leg'].clone().sub(rest[s + 'UpLeg']), restSh = rest[s + 'Foot'].clone().sub(rest[s + 'Leg']);
    const th = knee.clone().sub(hip), shn = end.clone().sub(knee), hinge = th.clone().cross(shn).normalize();
    const rh = restTh.clone().cross(BACK).normalize();
    orient(B(s + 'UpLeg'), restTh, rh, th, hinge);
    orient(B(s + 'Leg'), restSh, rh, shn, hinge);
    // foot: toes along the pedal (a little toed out), sole on it
    orient(B(s + 'Foot'), toeV, UP, fP.clone().add(V(k * 0.12, 0, 0)), nP);
  }

  // ---- arms: hands on the rim at nine and three; palms on the outer side of the rim, fingers wrapped round the front
  const C = V(...fit.wheel), tl = (fit.tilt ?? 20) * D2R, rr = fit.r;
  const wUp = V(0, Math.cos(tl), -Math.sin(tl)), wX = V(1, 0, 0);      // up the wheel's face (its top leans away from the driver)
  const fwdW = V(0, -Math.sin(tl), -Math.cos(tl));     // the wheel's axis, away from the driver
  // [swheel] the grips at wheel angle phi (rad, + = clockwise as the driver sees it, a right turn): rotated about the column
  const gripsAt = (phi) => { const q = new THREE.Quaternion().setFromAxisAngle(fwdW, phi); return [['Left', -1], ['Right', 1]].map(([s, k]) => {
    const ga = (fit.grip ?? 8) * D2R;                    // a little above three / nine
    const radial = wX.clone().multiplyScalar(k * Math.cos(ga)).addScaledVector(wUp, Math.sin(ga)).normalize();
    const tang = wUp.clone().multiplyScalar(Math.cos(ga)).addScaledVector(wX, -k * Math.sin(ga)).normalize();   // up along the rim
    const G = C.clone().addScaledVector(radial, rr);
    const L = fwdW.clone().addScaledVector(radial, -0.35).addScaledVector(tang, 0.25).normalize();     // wrist -> knuckles: forward, a little in and up
    const P = radial.clone().negate(); P.addScaledVector(L, -P.dot(L)).normalize();                     // palm toward the rim
    const wrist = G.clone().addScaledVector(L, -0.085 * SCALE).addScaledVector(P, -0.03 * SCALE);
    return { s, k, L: L.applyQuaternion(q), P: P.applyQuaternion(q), wrist: wrist.sub(C).applyQuaternion(q).add(C) };
  }); };
  const grips = gripsAt(0);
  // a far wheel: the shoulders come off the backrest (the upper back leans in, the lower back stays put) until the elbows keep a bend
  const armLen = len('LeftArm', 'LeftForeArm') + len('LeftForeArm', 'LeftHand');
  const reachR = () => Math.max(...grips.map((g) => wp(B(g.s + 'Arm')).distanceTo(g.wrist))) / armLen;
  for (let i = 0; i < 8 && reachR() > (fit.armReach ?? 0.99); i++) {
    for (const n of ['Spine1', 'Spine2']) { const b = B(n); b.quaternion.premultiply(_q.setFromAxisAngle(_v3(b, V(1, 0, 0)), -0.03)); b.updateWorldMatrix(false, true); }
    I.lean = (I.lean || 0) + 3.4;
  }
  const armB = Object.entries(bones).filter(([k]) => /^(Left|Right)(Arm|ForeArm|Hand)/.test(k)).map(([, b]) => b), armQ = armB.map((b) => b.quaternion.clone());
  const solveArms = (grips) => {
  armB.forEach((b, i) => b.quaternion.copy(armQ[i])); root.updateMatrixWorld(true);
  for (const { s, k, L, P, wrist } of grips) {
    const sh = wp(B(s + 'Arm')), a = len(s + 'Arm', s + 'ForeArm'), b = len(s + 'ForeArm', s + 'Hand');
    const { joint: elbow, end } = solve2(sh, a, b, wrist, V(k * 0.55, -1, 0.25));
    I.arm.push(+(sh.distanceTo(wrist) / (a + b)).toFixed(3)); I.sh = sh.toArray().map((x) => +x.toFixed(3));
    const restU = rest[s + 'ForeArm'].clone().sub(rest[s + 'Arm']), restF = rest[s + 'Hand'].clone().sub(rest[s + 'ForeArm']);
    const rh = restU.clone().cross(restF).normalize();
    const u = elbow.clone().sub(sh), f = end.clone().sub(elbow), hinge = u.clone().cross(f).normalize();
    orient(B(s + 'Arm'), restU, rh, u, hinge);
    orient(B(s + 'ForeArm'), restF, rh, f, hinge);
    // hand: rest long axis (wrist -> middle knuckle) and rest palm normal (toward the body in the A pose)
    const restL = rest[s + 'HandMiddle1'].clone().sub(rest[s + 'Hand']);
    let restP = restL.clone().cross(rest[s + 'HandIndex1'].clone().sub(rest[s + 'HandPinky1'])).normalize();
    if (restP.x * (0 - rest[s + 'Hand'].x) < 0) restP.negate();
    orient(B(s + 'Hand'), restL, restP, L, P);
    // fingers curl round the rim (about the knuckle line), the thumb wraps the inside
    const axis = L.clone().cross(P).normalize();
    for (const fn of ['Index', 'Middle', 'Ring', 'Pinky']) {
      const curl = [1.05, 1.25, 0.9];
      for (let j = 1; j <= 3; j++) { const fb = B(s + 'Hand' + fn + j); if (!fb) continue; fb.updateWorldMatrix(true, false); fb.quaternion.premultiply(_q.setFromAxisAngle(_v3(fb, axis), curl[j - 1])); fb.updateWorldMatrix(false, true); }
    }
    for (let j = 1; j <= 3; j++) { const fb = B(s + 'HandThumb' + j); if (!fb) continue; fb.quaternion.premultiply(_q.setFromAxisAngle(_v3(fb, L.clone().negate()), 0.35 * (j === 1 ? 1 : 0.8))); fb.updateWorldMatrix(false, true); }
  }
  root.updateMatrixWorld(true);
  };
  solveArms(grips);

  // ---- bake the posed LOD0 (skin + clothes) into static meshes in the car's body frame
  const out = []; out.info = I;
  const handBones = new Set(Object.entries(bones).filter(([k]) => /Hand/.test(k)).map(([, b]) => b));
  const footBones = new Set(Object.entries(bones).filter(([k]) => /Foot|ToeBase/.test(k)).map(([, b]) => b));
  const armBones = new Set(Object.entries(bones).filter(([k]) => /^(Left|Right)(Arm|ForeArm)$/.test(k)).map(([, b]) => b));
  // the head (skull, face, hair) after posing: centre, the back of the skull and the crown (dev: the fit against the headrest)
  const headBones = new Set([B('Head'), B('HeadTop_End')].filter(Boolean)), HC = Object.assign(V(), { n: 0, back: -Infinity, top: -Infinity });
  const ngs = [];
  for (const m of sk) {
    await slice();
    m.skeleton.update();
    const g = m.geometry, pos = g.attributes.position, n = pos.count, P = new Float32Array(n * 3), v = V();
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bl = m.skeleton.bones, suit = new Float32Array(n * 2), boot = new Float32Array(n);
    const used = new Uint8Array(n); if (g.index) for (const k of g.index.array) used[k] = 1; else used.fill(1);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      let hw = 0, fw = 0, aw = 0, headW = 0; for (let k = 0; k < 4; k++) { const bo = bl[si.getComponent(i, k)], w = sw.getComponent(i, k); if (handBones.has(bo)) hw += w; if (footBones.has(bo)) fw += w; if (armBones.has(bo)) aw += w; if (headBones.has(bo)) headW += w; }
      suit[i * 2] = hw; suit[i * 2 + 1] = aw + hw; boot[i] = fw;
      if (headW > 0.5 && used[i]) { HC.add(v); HC.n++; HC.back = Math.max(HC.back, v.z); HC.top = Math.max(HC.top, v.y); }
    }
    const ng = new THREE.BufferGeometry(); ngs.push([m, ng, P]);
    ng.setAttribute('position', new THREE.BufferAttribute(P, 3));
    for (const k of ['uv', 'color']) if (g.attributes[k]) ng.setAttribute(k, g.attributes[k]);
    ng.setAttribute('aSuit', new THREE.BufferAttribute(suit, 2)); ng.setAttribute('aBoot', new THREE.BufferAttribute(boot, 1));
    ng.setIndex(g.index); for (const gr of g.groups) ng.addGroup(gr.start, gr.count, gr.materialIndex);
    ng.computeVertexNormals(); ng.computeBoundingSphere();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    out.push({ geo: ng, mat: mats.length > 1 ? mats : mats[0] });
  }
  // [swheel] the arms baked again with the wheel turned 60 and 120 degrees each way: morph targets (relative), blended live
  // from the steering angle (carfx.js), so the hands stay on the rim while the wheel turns
  const morphs = ngs.map(() => []), v2 = V();
  for (const deg of SW_POSES) {
    await slice();
    solveArms(gripsAt(deg * D2R));
    ngs.forEach(([m, ng, P0], j) => {
      m.skeleton.update(); const pos = m.geometry.attributes.position, n = pos.count, d = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v2.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v2); v2.applyMatrix4(m.matrixWorld); d[i * 3] = v2.x - P0[i * 3]; d[i * 3 + 1] = v2.y - P0[i * 3 + 1]; d[i * 3 + 2] = v2.z - P0[i * 3 + 2]; }
      morphs[j].push(new THREE.BufferAttribute(d, 3));
    });
  }
  ngs.forEach(([, ng], j) => { ng.morphAttributes.position = morphs[j]; ng.morphTargetsRelative = true; ng.computeBoundingSphere(); ng.boundingSphere.radius += 0.3; });
  solveArms(grips); root.updateMatrixWorld(true);
  if (HC.n) I.head = { c: HC.clone().divideScalar(HC.n).toArray().map((x) => +x.toFixed(3)), back: +HC.back.toFixed(3), top: +HC.top.toFixed(3) };
  if (helmetRest) {
    B('Head').updateWorldMatrix(true, false);
    const hp = await helmetParts(B('Head').matrixWorld.clone().multiply(helmetRest)); out.push(...hp);
    const hb = new THREE.Box3(); for (const p of hp) { p.geo.computeBoundingBox(); hb.union(p.geo.boundingBox); }   // (dev: the helmet against the roof)
    if (!hb.isEmpty()) I.helmet = { c: hb.getCenter(V()).toArray().map((x) => +x.toFixed(3)), top: +hb.max.y.toFixed(3), back: +hb.max.z.toFixed(3), min: hb.min.toArray().map((x) => +x.toFixed(3)), max: hb.max.toArray().map((x) => +x.toFixed(3)) };
  }
  return out;
}
// [f1] fit.helmet (the open-cockpit formula car): the racer's own full-face helmet (public/drift/driver/racer_helmet.glb, built
// by tools/driver/racer_helmet.py from the same download: plain charcoal and white, no logos, the visor black), carried rigidly
// by the posed Head bone, in the same car body frame as the baked figure. Loaded only for a car that asks for it.
let helmetP = null;
function helmetParts(M) {
  helmetP = helmetP || new GLTFLoader().loadAsync(BASE + 'racer_helmet.glb').then((g) => {
    g.scene.updateMatrixWorld(true); const parts = [];
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m0 = o.material, mat = new THREE.MeshPhysicalMaterial({ name: 'driver:helmet', map: m0.map || null, normalMap: m0.normalMap || null, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05 });
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      parts.push({ geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat });
    });
    return parts;
  }).catch((e) => { console.warn('[driver] no helmet', e); return []; });
  return helmetP.then((parts) => parts.map((p) => { const g = p.geo.clone().applyMatrix4(M); g.computeBoundingSphere(); return { geo: g, mat: p.mat }; }));
}
// a world-space axis in a bone's parent frame is what premultiply needs on its local quaternion
function _v3(bone, axisW) {
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  return axisW.clone().applyQuaternion(pq).normalize();
}

/** [driver] cabin edits, once per car model (the geometry is shared by every instance):
 *  - fit.hide: two of the old low-poly cars (laurel, fc3s) came with a mannequin modeled into the body; the connected pieces
 *    whose bounds match ([[min], [max]] in the car's body frame, 2 cm tolerance) are cut out
 *  - fit.slide = { dz, box: [min, max] }: a seat modeled on the last notch of its rails comes forward like the real one would;
 *    every connected piece lying wholly inside the box moves dz along the car (fit.seat is already where it ends up)
 *  - fit.raise = { dy, box: [min, max] }: a headrest on posts left at its lowest notch is pulled up like a driver would set it
 *    (the cushion, a piece wholly inside the box, moves dy up its posts; the posts stay) */
export function editCabin(model, fit) {
  if (!fit || !(fit.hide || fit.slide || fit.raise) || !model || !model.body) return;
  const v = V(), hits = (fit.hide || []).map(([a, b]) => new THREE.Box3(V(...a), V(...b)));
  const sb = fit.slide ? new THREE.Box3(V(...fit.slide.box[0]), V(...fit.slide.box[1])) : null;
  const rb = fit.raise ? new THREE.Box3(V(...fit.raise.box[0]), V(...fit.raise.box[1])) : null;
  model.body.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(model.body.matrixWorld).invert(), M = new THREE.Matrix4(), Mi = new THREE.Matrix4();
  model.body.traverse((o) => {
    if (!o.isMesh || o.geometry.userData.dwCabin || /^wheel/.test(o.name)) return;
    const g = o.geometry, P = g.attributes.position; g.userData.dwCabin = true; if (g.groups.length > 1) return;
    const idx = g.index ? g.index.array : null, n = idx ? idx.length : P.count; M.multiplyMatrices(inv, o.matrixWorld); Mi.copy(M).invert();
    const key = new Map(), par = [], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    const vid = (i) => { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); let w = key.get(k); if (w === undefined) { w = key.size; key.set(k, w); par[w] = w; } return w; };
    const tv = new Int32Array(n);
    for (let t = 0; t < n; t += 3) { for (let k = 0; k < 3; k++) tv[t + k] = vid(idx ? idx[t + k] : t + k); par[find(tv[t])] = find(tv[t + 1]); par[find(tv[t + 1])] = find(tv[t + 2]); }
    const boxes = new Map();
    for (let t = 0; t < n; t++) { const r = find(tv[t]); let b = boxes.get(r); if (!b) boxes.set(r, (b = new THREE.Box3())); b.expandByPoint(v.fromBufferAttribute(P, idx ? idx[t] : t).applyMatrix4(M)); }
    const kill = new Set(), move = new Set(), lift = new Set();
    for (const [r, b] of boxes) {
      if (hits.some((h) => h.min.distanceTo(b.min) < 0.02 && h.max.distanceTo(b.max) < 0.02)) kill.add(r);
      else if (sb && sb.containsBox(b)) move.add(r);
      if (rb && rb.containsBox(b)) lift.add(r);
    }
    if (move.size || lift.size) {
      const done = new Uint8Array(P.count), a = V(), d = V();
      for (let t = 0; t < n; t++) {
        const i = idx ? idx[t] : t, r = find(tv[t]); if (done[i] || !(move.has(r) || lift.has(r))) continue; done[i] = 1;
        a.fromBufferAttribute(P, i).applyMatrix4(M); if (move.has(r)) a.z += fit.slide.dz; if (lift.has(r)) a.y += fit.raise.dy; d.copy(a).applyMatrix4(Mi); P.setXYZ(i, d.x, d.y, d.z);
      }
      P.needsUpdate = true;
    }
    if (kill.size) { const keep = []; for (let t = 0; t < n; t += 3) if (!kill.has(find(tv[t]))) keep.push(idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2); g.setIndex(keep); g.clearGroups(); }
    if (kill.size || move.size || lift.size) { g.computeBoundingSphere(); g.computeBoundingBox(); }
  });
}

// [swheel] the steering wheel as its own part: every connected piece of the cabin that lies wholly inside the wheel's disc
// (rim, spokes, hub, buttons: within 1.3 rim radii of the column axis and a few centimeters of the wheel's face) is moved
// out of the cabin mesh into a mesh on a pivot at the wheel centre; carfx.js turns the pivot about the column with the
// steering. A wheel modeled as one piece with the dash or column stays put (nothing to cut cleanly).
export function splitWheel(model, fit) {
  if (!fit || !fit.wheel || !fit.r || !model || !model.body) return null;
  const C = V(...fit.wheel), tl = (fit.tilt ?? 20) * D2R, ax = V(0, -Math.sin(tl), -Math.cos(tl)), rMax = fit.r * 1.3;
  const pivot = new THREE.Group(); pivot.name = 'steering_pivot'; pivot.position.copy(C); pivot.quaternion.setFromUnitVectors(V(0, 0, 1), ax);
  const spin = new THREE.Group(); spin.name = 'steering_spin'; pivot.add(spin);
  const toW = new THREE.Matrix4().compose(C, pivot.quaternion, V(1, 1, 1)).invert();   // body frame -> wheel frame (z along the column)
  model.body.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(model.body.matrixWorld).invert(), M = new THREE.Matrix4(), v = V();
  const [z0, z1] = fit.depth || [-0.09, 0.1];   // [car4] handlebars (risers, grips) reach further along the stem than a wheel's dish
  const inDisc = (p) => { const r = Math.hypot(p.x, p.y); return r <= rMax && p.z > z0 && p.z < z1; };
  const meshes = []; model.body.traverse((o) => { if (o.isMesh && !/^wheel/.test(o.name) && o.name !== 'driver_human') meshes.push(o); });
  let found = 0;
  for (const o of meshes) {
    const g = o.geometry; M.multiplyMatrices(toW, M.multiplyMatrices(inv, o.matrixWorld));
    if (!g.userData.dwWheel && !g.userData.dwWheelTried) {
      g.userData.dwWheelTried = true;
      // [car4] a mesh with material groups (splitParts cuts the exhaust tips out of the paint / chrome / misc into their own
      // group; markii, z32, p930, delta and rtr had their wheel in such a mesh and it never turned): the triangles keep their
      // group, on both sides of the cut (a single group on a material array, too: cleared, the mesh drew nothing)
      const slotOf = g.groups.length ? (t) => { for (const gr of g.groups) if (t >= gr.start && t < gr.start + gr.count) return gr.materialIndex || 0; return 0; } : null;
      const P = g.attributes.position, idx = g.index ? g.index.array : null, n = idx ? idx.length : P.count;
      g.computeBoundingBox(); const bb = g.boundingBox.clone().applyMatrix4(M); if (bb.min.z > z1 || bb.max.z < z0 || Math.min(Math.abs(bb.min.x), Math.abs(bb.max.x)) > rMax && bb.min.x * bb.max.x > 0) continue;
      const key = new Map(), par = [], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
      const vid = (i) => { const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4); let w = key.get(k); if (w === undefined) { w = key.size; key.set(k, w); par[w] = w; } return w; };
      const tv = new Int32Array(n);
      for (let t = 0; t < n; t += 3) { for (let k = 0; k < 3; k++) tv[t + k] = vid(idx ? idx[t + k] : t + k); par[find(tv[t])] = find(tv[t + 1]); par[find(tv[t + 1])] = find(tv[t + 2]); }
      const out = new Map();   // component -> still all inside the disc?
      for (let t = 0; t < n; t++) { const r = find(tv[t]); if (out.get(r) === false) continue; out.set(r, inDisc(v.fromBufferAttribute(P, idx ? idx[t] : t).applyMatrix4(M))); }
      // [car4] fit.cut 'tri': a wheel welded to its column / dash (one connected piece): the triangles wholly inside the disc go
      // (keep the depth tight to the rim and spokes)
      const inT = fit.cut === 'tri' ? (t) => { for (let k = 0; k < 3; k++) if (!inDisc(v.fromBufferAttribute(P, idx ? idx[t + k] : t + k).applyMatrix4(M))) return false; return true; } : null;
      const inW = (t) => inT ? inT(t) : out.get(find(tv[t]));
      let take = [], keep = []; const takeG = [], keepG = [];
      if (!slotOf) for (let t = 0; t < n; t += 3) (inW(t) ? take : keep).push(idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2);
      else {   // [car4] per group, in group order (each side's groups rebuilt over its own index)
        const slots = [...new Set(g.groups.map((gr) => gr.materialIndex || 0))];
        for (const sl of slots) {
          const t0 = take.length, k0 = keep.length;
          for (let t = 0; t < n; t += 3) if (slotOf(t) === sl) (inW(t) ? take : keep).push(idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2);
          if (take.length > t0) takeG.push([t0, take.length - t0, sl]); if (keep.length > k0) keepG.push([k0, keep.length - k0, sl]);
        }
      }
      if (!take.length) continue;
      // the wheel's own geometry, in the wheel frame (non-indexed copy of the taken triangles, every attribute)
      const wg = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(g.attributes)) {
        const sz = at.itemSize, arr = new Float32Array(take.length * sz);
        for (let j = 0; j < take.length; j++) for (let c = 0; c < sz; c++) arr[j * sz + c] = at.getComponent(take[j], c);
        wg.setAttribute(name, new THREE.BufferAttribute(arr, sz, at.normalized));
      }
      for (const [st, c, sl] of takeG) wg.addGroup(st, c, sl);   // [car4] (non-indexed: the taken triangles in order)
      wg.applyMatrix4(M); wg.computeBoundingSphere();
      g.setIndex(keep); g.clearGroups(); for (const [st, c, sl] of keepG) g.addGroup(st, c, sl); g.computeBoundingSphere(); g.computeBoundingBox();
      g.userData.dwWheel = wg;
    }
    const wg = g.userData.dwWheel; if (!wg) continue;
    const wm = new THREE.Mesh(wg, o.material); wm.name = 'steering_wheel'; wm.userData.role = o.userData.role; wm.userData.noShadow = true; wm.raycast = () => {};
    spin.add(wm); found++;
  }
  if (!found) return null;
  model.body.add(pivot);
  return spin;
}

/** [driver] load the figure and bake its pose for this car ahead of time (the garage awaits it before a swap) */
export function prepareDriver(entry) {
  const fit = entry && fitOf(entry);
  if (!fit) return Promise.resolve(false);
  if (baked.has(entry.id)) return Promise.resolve(true);
  if (posing.has(entry.id)) return posing.get(entry.id);
  const p = loadSrc().then(async (src) => { if (!baked.has(entry.id)) { const parts = await pose(src, fit); baked.set(entry.id, parts); info.set(entry.id, parts.info); } return true; })
    .catch((e) => { console.warn('[driver] not posed', e); return false; }).finally(() => posing.delete(entry.id));
  posing.set(entry.id, p);
  return p;
}
/** [preload] free a car's baked pose (its own geometry) when the car itself is unloaded (carmodel.js unloadCar): kept for
 *  every car ever shown, it grew the GPU geometry count by ~5 a car through a garage cycle */
export function releaseDriver(id) {
  const parts = baked.get(id); if (!parts || posing.has(id)) return;
  baked.delete(id); info.delete(id);
  const geos = new Set(parts.map((p) => p.geo)); for (const g of geos) if (g && g.dispose) g.dispose();
}
/** the posed driver meshes for a car, or null if prepareDriver has not finished for it */
export function driverMeshes(id) {
  const parts = baked.get(id); if (!parts || !srcV) return null;
  return parts.map((p) => { const m = new THREE.Mesh(p.geo, p.mat); m.name = 'driver_human'; m.castShadow = false; m.receiveShadow = true; m.raycast = () => {}; m.userData.noShadow = true; return m; });
}
/** dev: how far each limb had to reach when posed for this car (1 = straight) */
export function driverInfo(id) { return info.get(id) || null; }
/** the fit the driver was posed with (dev tools, stand-in) */
export { fitOf };

/** swap the stand-in in `group` for the posed human once it is ready (async; no-op if the model fails to load) */
export function dressDriver(group, entry) {
  prepareDriver(entry).then((ok) => {
    if (!ok || group.userData.gone || group.userData.dressed) return;
    const ms = driverMeshes(entry.id); if (!ms) return;
    for (const c of [...group.children]) { if (c.isMesh && c.userData.standIn) { group.remove(c); c.geometry.dispose(); } }
    for (const m of ms) group.add(m);
    group.userData.dressed = true;
  });
}
