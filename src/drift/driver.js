// [roster] the driver in every car: the user's downloaded racer (source-models/_zips/race-driver.zip: a Ready Player Me
// figure, rig, racing jacket, trousers, boots and arms) made realistic: its stylized head and helmet are replaced by a real
// human head (MPFB2 / MakeHuman, CC0, the Southline library's h109: a white man in his late twenties, MakeHuman's young
// caucasian male skin at its full 1024 px, short dark brown hair; tools/driver/racer_build.py joins it to the racer's
// Head / Neck bones inside the jacket's collar); every printed graphic of the outfit is gone (plain black leather jacket,
// charcoal trousers, black boots, black leather driving gloves as material colors; the embossed lettering and badges blurred
// out of its normal maps, tools/driver/racer_textures.py); seated and posed per car from the measured cabin (src/drift/driverfit.js: seat crease and backrest angle,
// steering wheel centre / radius / rake, pedal point), then baked to a static mesh (no skinning cost).
//   - the torso is reclined to the backrest angle and translated until the clothed body touches the cushion and the
//     backrest (a little foam compression), so he sits IN the seat, back against it, whatever the car
//   - two-bone IK puts the balls of his feet on the pedal face (soles along it) and his hands on the rim at nine and
//     three (palms on the outer side of the rim, fingers wrapped round it), elbows down and out, knees up
//   - the head stays level, looking down the road
// prepareDriver(entry) loads the figure and bakes the pose ahead of time (the garage awaits it before a car swap, so the
// car and its driver appear in the same frame); buildDriverMeshes(id) then returns the meshes synchronously.
//   public/drift/driver/racer.glb (the racer + the head, Draco, ~21k triangles), racer_*_n.jpg (its normal maps), skin.jpg (the
//   head's skin tile of the library skin atlas), atlas.webp (hair, eyes, brows cut from the library clothes atlas; ATLAS below
//   maps the head's atlas UVs into it), draco/ (three's Draco decoder)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { fitOf } from './driverfit.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL ? import.meta.env.BASE_URL : './') + 'drift/driver/';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const D2R = Math.PI / 180;
const ARM_K = 1.07;
const SCALE = 0.937;           // the racer with its new head is 1.868 m: a 1.75 m driver
let srcP = null, srcV = null;
const baked = new Map();        // car id -> [{ geo, mat }]
const info = new Map();         // car id -> how far each limb had to reach (dev: fit checks)
const posing = new Map();       // car id -> pose in progress
// the outfit: the clothes are in the atlas texture; the hair is palette slot 2 (dark brown), the driving gloves are painted on
// the hands (black leather)
const GLOVE = 0x141312;
const PAL = { 2: 0x2b1d13 };
// the library atlases -> this figure's textures: the body's skin tile of the 5 x 4 skin atlas (young caucasian male), and the
// boxes of the 4096 clothes atlas kept in atlas.webp ([src x0, y0, x1, y1] px -> [dst x, y] px); FEDORA: the hat, cut off
const SKIN_TILE = [0.6, 0.0, 0.8, 0.25];
const ATLAS = [[[3100, 3332, 3845, 4093], [0, 0]], [[1934, 1906, 2582, 2552], [760, 0]], [[1810, 1511, 2207, 1898], [1420, 0]], [[3227, 798, 3623, 999], [1420, 400]], [[1054, 862, 1247, 975], [1420, 620]]];
const FEDORA = [0.29, 0.162, 0.306, 0.18];
// the jacket and shirt panels of the suit (its texels outside the jeans): loose cloth that bunches up on the cushion, so the
// seat contact below goes by the jeans and the body, not the jacket's hem
const SUIT = [3100, 3332, 3845, 4093], JEANS = [3100, 3740, 3550, 4093];
// once per source mesh: UVs into the new textures, the hat's triangles dropped
function retexture(m) {
  const g = m.geometry, uv = g.attributes.uv; if (!uv || g.userData.dwRetex) return; g.userData.dwRetex = true;
  if (!(Array.isArray(m.material) ? m.material : [m.material]).some((mm) => /^(skinS|atlasC)/.test(mm.name))) return;   // (the head only)
  const skin = (Array.isArray(m.material) ? m.material : [m.material]).some((mm) => /skin/i.test(mm.name)), out = new Float32Array(uv.count * 2), hat = new Uint8Array(uv.count);
  const jacket = g.userData.jacket = new Uint8Array(uv.count);
  for (let i = 0; i < uv.count; i++) {
    let u = uv.getX(i), v = uv.getY(i);
    if (skin) { u = (u - SKIN_TILE[0]) / (SKIN_TILE[2] - SKIN_TILE[0]); v = (v - SKIN_TILE[1]) / (SKIN_TILE[3] - SKIN_TILE[1]); }
    else {
      if (u > FEDORA[0] && u < FEDORA[2] && v > FEDORA[1] && v < FEDORA[3]) hat[i] = 1;
      const x = u * 4096, y = v * 4096, b = ATLAS.find(([r]) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
      const inR = (r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; if (inR(SUIT) && !inR(JEANS)) jacket[i] = 1;
      if (b) { u = (x - b[0][0] + b[1][0]) / 2048; v = (y - b[0][1] + b[1][1]) / 1024; } else { u = 2047.5 / 2048; v = 1023.5 / 1024; }   // (a transparent corner)
    }
    out[i * 2] = u; out[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  if (!skin && g.index && hat.some((h) => h)) { const I = g.index.array, keep = []; for (let t = 0; t < I.length; t += 3) if (!(hat[I[t]] || hat[I[t + 1]] || hat[I[t + 2]])) keep.push(I[t], I[t + 1], I[t + 2]); g.setIndex(keep); }
}

function loadSrc() {
  if (srcP) return srcP;
  const tl = new THREE.TextureLoader();
  const tex = (f, srgb = true) => new Promise((res, rej) => tl.load(BASE + f, (t) => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, rej));
  const gl = new GLTFLoader(); gl.setDRACOLoader(new DRACOLoader().setDecoderPath(BASE + 'draco/'));   // the library human is Draco-compressed
  srcP = Promise.all([gl.loadAsync(BASE + 'racer.glb'), tex('skin.jpg'), tex('atlas.webp'), ...['top', 'bottom', 'shoe', 'glove'].map((k) => tex('racer_' + k + '_n.jpg', false))]).then(([g, skin, atlas, nTop, nBottom, nShoe, nGlove]) => {
    g.scene.traverse((o) => { if (o.isSkinnedMesh) retexture(o); });
    // skin: light skin with a soft subsurface look (light wrapped round the terminator and a warm scatter at grazing angles,
    // the way a real face never shades to a hard grey edge), fine pore-scale roughness variation; the hands wear black
    // leather driving gloves (aSuit.x: the hand bones' weight), a little glossier, with the leather's own grain
    const skinM = new THREE.MeshPhysicalMaterial({ name: 'driver:skin', map: skin, roughness: 0.52, metalness: 0, ior: 1.4, specularIntensity: 0.7, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.32, 0.2, 0.16) });
    const uGlove = { value: new THREE.Color(GLOVE) };
    skinM.onBeforeCompile = (sh) => {
      sh.uniforms.uGlove = uGlove;
      sh.vertexShader = 'attribute vec2 aSuit;\nvarying vec2 vSuit;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSuit = aSuit;');
      sh.fragmentShader = 'uniform vec3 uGlove; varying vec2 vSuit;\nfloat dkHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          float dkGl = smoothstep(0.35, 0.75, vSuit.x);
          { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, uGlove * (0.85 + 0.5 * (lum - 0.45)), dkGl); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor + (dkHash(vMapUv * 1400.0) - 0.5) * 0.1, 0.38, 0.7), 0.42, dkGl);')
        .replace('#include <opaque_fragment>', `{ float dkNv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
            vec3 dkScat = diffuseColor.rgb * vec3(1.0, 0.45, 0.32) * (1.0 - dkGl);
            outgoingLight += dkScat * (0.06 + 0.16 * pow(1.0 - dkNv, 2.0)) * (reflectedLight.indirectDiffuse * 2.0 + reflectedLight.directDiffuse * 0.3); }
          #include <opaque_fragment>`);
    };
    skinM.customProgramCacheKey = () => 'dw-driver-skin2';
    // clothes, hair, shoes, eyes: the atlas as it is (the outfit is recolored in the texture, its seams, pockets and folds kept);
    // matte cotton / denim with a faint dark sheen (no glow), the shoes' leather glossier (aBoot: the foot bones' weight), the
    // hair tinted by its palette slot
    const clothM = new THREE.MeshPhysicalMaterial({ name: 'driver:atlas', map: atlas, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.86, metalness: 0,
      sheen: 0.3, sheenRoughness: 0.8, sheenColor: new THREE.Color(0.16, 0.16, 0.17) });
    const pal = []; for (let i = 0; i < 12; i++) pal.push(new THREE.Color(PAL[i] ?? 0xffffff));
    clothM.onBeforeCompile = (sh) => {
      sh.uniforms.uPal = { value: pal };
      sh.vertexShader = '#if !defined(USE_COLOR) && !defined(USE_COLOR_ALPHA)\nattribute vec4 color;\n#endif\nattribute float aBoot;\nvarying vec4 vG;\nvarying float vBoot;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = vec4(color); vBoot = aBoot;');
      sh.fragmentShader = 'uniform vec3 uPal[12]; varying vec4 vG; varying float vBoot;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
        float gSlot = floor(vG.r * 16.0 + 0.5);
        float gLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        if (gSlot > 1.5 && gSlot < 2.5) diffuseColor.rgb = uPal[2] * (0.55 + gLum * 2.2);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.48, smoothstep(0.3, 0.6, vBoot) * step(gSlot, 0.5));');
    };
    clothM.customProgramCacheKey = () => 'dw-driver-clothes2';
    // the outfit: plain colors, no prints; the shape (panels, seams' bulges, folds, the boots' soles) from the normal maps
    // (normalScale y -1: glTF UVs, tangents from derivatives). Smooth black leather jacket and gloves, cotton-twill trousers.
    const ns = (n, k = 1) => ({ normalMap: n, normalScale: new THREE.Vector2(k, -k) });
    const outfit = {
      Wolf3D_Outfit_Top: new THREE.MeshPhysicalMaterial({ name: 'driver:jacket', color: 0x121314, roughness: 0.46, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.55, ...ns(nTop) }),
      Wolf3D_Outfit_Bottom: new THREE.MeshPhysicalMaterial({ name: 'driver:trousers', color: 0x24262a, roughness: 0.88, metalness: 0, sheen: 0.3, sheenRoughness: 0.8, sheenColor: new THREE.Color(0.14, 0.14, 0.15), ...ns(nBottom) }),
      Wolf3D_Outfit_Footwear: new THREE.MeshStandardMaterial({ name: 'driver:boots', color: 0x0f0f10, roughness: 0.5, metalness: 0, ...ns(nShoe) }),
      Wolf3D_Body: new THREE.MeshPhysicalMaterial({ name: 'driver:gloves', color: 0x141312, roughness: 0.44, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.5, ...ns(nGlove, 0.8) }),
    };
    return { scene: g.scene, skinM, clothM, outfit };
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
  const grips = [['Left', -1], ['Right', 1]].map(([s, k]) => {
    const ga = (fit.grip ?? 8) * D2R;                    // a little above three / nine
    const radial = wX.clone().multiplyScalar(k * Math.cos(ga)).addScaledVector(wUp, Math.sin(ga)).normalize();
    const tang = wUp.clone().multiplyScalar(Math.cos(ga)).addScaledVector(wX, -k * Math.sin(ga)).normalize();   // up along the rim
    const G = C.clone().addScaledVector(radial, rr);
    const L = fwdW.clone().addScaledVector(radial, -0.35).addScaledVector(tang, 0.25).normalize();     // wrist -> knuckles: forward, a little in and up
    const P = radial.clone().negate(); P.addScaledVector(L, -P.dot(L)).normalize();                     // palm toward the rim
    const wrist = G.clone().addScaledVector(L, -0.085 * SCALE).addScaledVector(P, -0.03 * SCALE);
    return { s, k, L, P, wrist };
  });
  // a far wheel: the shoulders come off the backrest (the upper back leans in, the lower back stays put) until the elbows keep a bend
  const armLen = len('LeftArm', 'LeftForeArm') + len('LeftForeArm', 'LeftHand');
  const reachR = () => Math.max(...grips.map((g) => wp(B(g.s + 'Arm')).distanceTo(g.wrist))) / armLen;
  for (let i = 0; i < 8 && reachR() > (fit.armReach ?? 0.99); i++) {
    for (const n of ['Spine1', 'Spine2']) { const b = B(n); b.quaternion.premultiply(_q.setFromAxisAngle(_v3(b, V(1, 0, 0)), -0.03)); b.updateWorldMatrix(false, true); }
    I.lean = (I.lean || 0) + 3.4;
  }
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

  // ---- bake the posed LOD0 (skin + clothes) into static meshes in the car's body frame
  const out = []; out.info = I;
  const handBones = new Set(Object.entries(bones).filter(([k]) => /Hand/.test(k)).map(([, b]) => b));
  const footBones = new Set(Object.entries(bones).filter(([k]) => /Foot|ToeBase/.test(k)).map(([, b]) => b));
  const armBones = new Set(Object.entries(bones).filter(([k]) => /^(Left|Right)(Arm|ForeArm)$/.test(k)).map(([, b]) => b));
  // the head (skull, face, hair) after posing: centre, the back of the skull and the crown (dev: the fit against the headrest)
  const headBones = new Set([B('Head'), B('HeadTop_End')].filter(Boolean)), HC = Object.assign(V(), { n: 0, back: -Infinity, top: -Infinity });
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
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(P, 3));
    for (const k of ['uv', 'color']) if (g.attributes[k]) ng.setAttribute(k, g.attributes[k]);
    ng.setAttribute('aSuit', new THREE.BufferAttribute(suit, 2)); ng.setAttribute('aBoot', new THREE.BufferAttribute(boot, 1));
    ng.setIndex(g.index); for (const gr of g.groups) ng.addGroup(gr.start, gr.count, gr.materialIndex);
    ng.computeVertexNormals(); ng.computeBoundingSphere();
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mm) => src.outfit[mm.name] || (/skin/i.test(mm.name) ? src.skinM : src.clothM));
    out.push({ geo: ng, mat: mats.length > 1 ? mats : mats[0] });
  }
  if (HC.n) I.head = { c: HC.clone().divideScalar(HC.n).toArray().map((x) => +x.toFixed(3)), back: +HC.back.toFixed(3), top: +HC.top.toFixed(3) };
  if (fit.helmet) out.push(...helmet(B('Head'), B('HeadTop_End')));
  return out;
}
// [f1] fit.helmet (the open-cockpit formula car): a plain full-face helmet, no markings: a white shell open at the neck and a
// dark visor band, over the posed head (level, facing the car's nose), in the same car body frame as the baked figure
let helmetMats = null;
function helmet(head, top) {
  if (!head) return [];
  helmetMats = helmetMats || [
    new THREE.MeshPhysicalMaterial({ name: 'driver:helmet', color: 0xe6e7e4, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 }),
    new THREE.MeshPhysicalMaterial({ name: 'driver:visor', color: 0x07090c, roughness: 0.06, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.03 }),
  ];
  const h = wp(head), up = top ? wp(top).sub(h).normalize() : V(0, 1, 0);
  const back = V(0, 0, 1).addScaledVector(up, -up.z).normalize(), right = up.clone().cross(back).normalize();
  const c = h.clone().addScaledVector(up, top ? wp(top).distanceTo(h) * 0.45 : 0.09).addScaledVector(back, -0.04);   // (the face is ahead of the head bones' axis)
  const M = new THREE.Matrix4().makeBasis(right, up, back).setPosition(c), R0 = 0.136;   // (a real helmet: ~0.27 m wide, 0.29 tall, 0.31 long)
  const shell = new THREE.SphereGeometry(R0, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.86);
  shell.scale(1, 1.05, 1.13);
  const visor = new THREE.SphereGeometry(R0 * 1.012, 28, 8, Math.PI * 1.5 - 0.62, 1.24, Math.PI * 0.37, Math.PI * 0.17);
  visor.scale(1, 1.05, 1.13);
  return [[shell, 0], [visor, 1]].map(([g, k]) => { g.applyMatrix4(M); g.computeBoundingSphere(); return { geo: g, mat: helmetMats[k] }; });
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
