// FULL LOCK — everything that moves or changes on the car besides the rigid body: body roll / pitch / squat per car,
// wheels following the road under each corner, head-lamp beams and tail / brake / reverse light on the road at night,
// brake discs that glow after hard use, a soft blur over fast-spinning spokes, road dust on the lower body, a driver.
//
//   const fx = new CarFX(model);                       // model from loadCar() (carmodel.js)
//   fx.update(dt, vehicle, { night, wy, map, showroom, camera });   // after the game has posed the model for this frame
//   fx.dispose();
//
// vehicle = src/drift/vehicle.js state (pitch, roll, spin[], Fz[], brake, speed, surf[], gear, steer, throttle).
// ctx.wy = world height of the road under each wheel (FL, FR, RL, RR) or null; ctx.map = map id (dust color).
import * as THREE from 'three';
import { dressDriver, driverMeshes, fitOf, editCabin, splitWheel, SW_MAX } from './driver.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// how much of the physics body motion each car shows (soft classic → stiff hypercar), aero squat at speed (m at 60 m/s)
const BODY = {
  sledge: { roll: 1.55, pitch: 1.6, squat: 0.0, heaveK: 0.9 }, kite: { roll: 1.1, pitch: 1.1, squat: 0.004, heaveK: 0.7 },
  sturm: { roll: 0.62, pitch: 0.7, squat: 0.016, heaveK: 0.5 },
  veloce: { roll: 0.7, pitch: 0.75, squat: 0.008, heaveK: 0.45 }, skoll: { roll: 0.5, pitch: 0.55, squat: 0.022, heaveK: 0.45 },
  missile: { roll: 0.8, pitch: 0.85, squat: 0.006, heaveK: 0.55 }, spindle: { roll: 0.75, pitch: 0.8, squat: 0.008, heaveK: 0.5 }, ronin: { roll: 0.9, pitch: 0.95, squat: 0.008, heaveK: 0.6 },
  kaiju: { roll: 1.0, pitch: 1.05, squat: 0.004, heaveK: 0.65 }, rival: { roll: 0.6, pitch: 0.65, squat: 0.014, heaveK: 0.5 },
  roan: { roll: 1.6, pitch: 1.6, squat: 0.0, heaveK: 0.9 }, lama: { roll: 0.85, pitch: 0.9, squat: 0.006, heaveK: 0.55 }, tempesta: { roll: 0.55, pitch: 0.6, squat: 0.02, heaveK: 0.45 },
};
const DUST = { valley: 0x7a6650, redrock: 0x9a5a3c, heights: 0x8e8c88, lot: 0x3a3a40, ring: 0x6a6c72 };   // [grime] heights: gray road slush, not white snow over the paint

// ---------------------------------------------------------------------------------------------------- textures
let _cookie = null, _ring = null, _smear = null;
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t;
}
// low-beam pattern: bright kink below a sharp horizontal cutoff, wide soft spill, dark above the cutoff
function cookieTexture() {
  return _cookie || (_cookie = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const spill = g.createRadialGradient(w / 2, h * 0.6, 4, w / 2, h * 0.6, w * 0.52);
    spill.addColorStop(0, 'rgba(255,255,255,0.55)'); spill.addColorStop(0.5, 'rgba(255,255,255,0.2)'); spill.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = spill; g.fillRect(0, 0, w, h);
    const hot = g.createRadialGradient(w / 2, h * 0.56, 2, w / 2, h * 0.56, w * 0.2);
    hot.addColorStop(0, 'rgba(255,255,255,1)'); hot.addColorStop(0.6, 'rgba(255,255,255,0.4)'); hot.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(w / 2, h * 0.56); g.scale(2.1, 0.6); g.translate(-w / 2, -h * 0.56); g.fillStyle = hot; g.fillRect(-w, 0, w * 3, h); g.restore();
    // cutoff: nothing above the horizon line (texture v runs down = beam up), softened over a few texels
    const cut = g.createLinearGradient(0, h * 0.4, 0, h * 0.5); cut.addColorStop(0, 'rgba(0,0,0,1)'); cut.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h * 0.4); g.fillStyle = cut; g.fillRect(0, h * 0.4, w, h * 0.1);
  }));
}
function ringTexture() {     // hot brake disc: bright band across the friction face
  return _ring || (_ring = canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(255,80,10,0.55)'); gr.addColorStop(0.8, 'rgba(255,150,40,1)');
    gr.addColorStop(0.94, 'rgba(255,90,15,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }));
}
function smearTexture() {    // spinning spokes: soft concentric streaks, clear in the middle of the dish (used as an alpha map: green channel)
  return _smear || (_smear = canvasTex(128, 128, (g, w) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, w);
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.9, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.98, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    for (let r = 10; r < 62; r += 5) { g.strokeStyle = `rgba(0,0,0,${0.1 + 0.12 * Math.abs(Math.sin(r * 1.7))})`; g.lineWidth = 1.5; g.beginPath(); g.arc(w / 2, w / 2, r, 0, Math.PI * 2); g.stroke(); }
  }, false));
}

// ---------------------------------------------------------------------------------------------------- driver
// A seated figure built from a few primitives: helmet with a dark visor, shoulders, arms to the wheel. Only a stand-in for
// the first moments of a session (driver.js poses the real human; once it is ready every new car gets it straight away).
function buildDriver(fit, g) {
  const suit = new THREE.MeshStandardMaterial({ color: 0xdcdcd8, roughness: 0.85, metalness: 0 });
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xe8e8e4, roughness: 0.25, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.08, metalness: 0.9 });
  const glove = new THREE.MeshStandardMaterial({ color: 0xe0e0dc, roughness: 0.6 });
  const hip = new THREE.Vector3(fit.seat[0], fit.seat[1] + 0.09, fit.seat[2] - 0.12), wheel = new THREE.Vector3().fromArray(fit.wheel);
  const lean = 0.36;                                                   // seat back angle from vertical (rad)
  const sh = new THREE.Vector3(hip.x, hip.y + 0.46 * Math.cos(lean), hip.z + 0.46 * Math.sin(lean));   // shoulder line
  const head = new THREE.Vector3(sh.x, sh.y + 0.21, sh.z - 0.02);
  const add = (geo, mat, pos, rot, scale) => { const m = new THREE.Mesh(geo, mat); m.position.copy(pos); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); if (scale) m.scale.set(scale[0], scale[1], scale[2]); m.castShadow = false; m.receiveShadow = true; g.add(m); return m; };
  const limb = (a, b, r, mat) => { const dir = new THREE.Vector3().subVectors(b, a), len = dir.length(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, len - r * 2), 3, 8), mat); m.position.copy(a).addScaledVector(dir, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); m.castShadow = false; m.receiveShadow = true; g.add(m); return m; };
  // torso (hips to shoulders), shoulders, neck
  limb(new THREE.Vector3(hip.x, hip.y + 0.06, hip.z + 0.03), new THREE.Vector3(sh.x, sh.y - 0.04, sh.z), 0.15, suit).scale.set(1.15, 1, 0.8);
  add(new THREE.CapsuleGeometry(0.075, 0.26, 3, 8), suit, sh, [0, 0, Math.PI / 2]);
  limb(new THREE.Vector3(sh.x, sh.y + 0.03, sh.z), new THREE.Vector3(head.x, head.y - 0.08, head.z), 0.055, suit);
  // helmet + visor band
  add(new THREE.SphereGeometry(0.135, 20, 14), shell, head, null, [1, 1.04, 1.12]);
  add(new THREE.SphereGeometry(0.137, 20, 8, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.22), visor, new THREE.Vector3(head.x, head.y + 0.005, head.z - 0.012), [0.18, 0, 0], [1.0, 1.0, 1.1]);
  add(new THREE.SphereGeometry(0.139, 16, 6, Math.PI * 1.0, Math.PI, Math.PI * 0.62, Math.PI * 0.3), suit, head, null, [1.0, 1.04, 1.1]);   // chin bar / neck roll, rear half
  // arms: shoulder → elbow → hand on the wheel rim at ten and two
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Vector3(sh.x + s * 0.2, sh.y - 0.02, sh.z - 0.02);
    const hand = new THREE.Vector3(wheel.x + s * 0.15, wheel.y + 0.07, wheel.z + 0.03);
    const elbow = new THREE.Vector3().addVectors(shoulder, hand).multiplyScalar(0.5); elbow.y -= 0.12; elbow.x += s * 0.05;
    limb(shoulder, elbow, 0.05, suit); limb(elbow, hand, 0.042, suit);
    add(new THREE.SphereGeometry(0.05, 10, 8), glove, hand);
  }
  // thighs toward the pedals (mostly hidden below the belt line)
  for (const s of [-1, 1]) limb(new THREE.Vector3(hip.x + s * 0.1, hip.y + 0.06, hip.z), new THREE.Vector3(hip.x + s * 0.12, hip.y + 0.12, hip.z - 0.42), 0.075, suit);
  g.userData.mats = [suit, shell, visor, glove];
  return g;
}

// ---------------------------------------------------------------------------------------------------- CarFX
const METRICS = new Map();      // car id -> per-wheel { side, rimR, xOut, xDisc } (ray-measured once per car)
// per wheel: rim radius, outer face and disc plane, measured from the meshes in the non-spinning wheel carrier frame (rays
// along the axle find the brake disc). [driver] split out so a car being warmed can measure one wheel per idle slice
const _inv = new THREE.Matrix4();
function measureWheel(model, i) {
  const wheel = model.wheels[i], carrier = wheel && wheel.parent, root = model.root; if (!carrier) return null;
  root.updateMatrixWorld(true);
  const inv = _inv; let side, rimR, xOut, xDisc;
  inv.copy(carrier.matrixWorld).invert();
  const box = new THREE.Box3(), rimBox = new THREE.Box3(), tmp = new THREE.Box3(); let rimColor = null; const meshes = [];
  wheel.traverse((o) => {
    if (!o.isMesh) return; meshes.push(o);
    o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    box.union(tmp); const role = o.material.userData.role;
    if (role !== 'tire') { rimBox.union(tmp); if (role === 'rim' || role === 'carbon') rimColor = rimColor || o.material.color; }
  });
  if (rimBox.isEmpty()) return null;
  side = Math.sign(carrier.getWorldPosition(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert()).x) || (i % 2 ? 1 : -1);
  rimR = Math.max(rimBox.max.y - rimBox.min.y, rimBox.max.z - rimBox.min.z) / 2;
  xOut = side > 0 ? rimBox.max.x : rimBox.min.x;
  // brake disc plane: rays along the axle at mid-disc radius; the most inboard consistent first hit is the friction face
  const rc = new THREE.Raycaster(), o = new THREE.Vector3(), dir = new THREE.Vector3(-side, 0, 0), hits = [];
  const cw = new THREE.Matrix4().copy(carrier.matrixWorld);
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2 + 0.13, r = rimR * 0.66;
    o.set(xOut + side * 0.3, Math.sin(a) * r, Math.cos(a) * r).applyMatrix4(cw); rc.set(o, dir.clone().transformDirection(cw));
    const h = rc.intersectObjects(meshes, false)[0]; if (h) hits.push(side * h.point.applyMatrix4(inv).x);      // outboard positive
  }
  hits.sort((p, q) => p - q);
  xDisc = hits.length ? side * hits[Math.floor(hits.length * 0.2)] : side * 0.02;                           // the inboard cluster
  return { side, rimR, xOut, xDisc };
}
/** [driver] measure one wheel of a car ahead of time (cached per car id for every later CarFX of it) */
export function premeasureWheel(model, i) {
  const id = model.entry && model.entry.id; if (!id) return;
  const c = METRICS.get(id) || []; if (c[i]) return; c[i] = measureWheel(model, i) || undefined; METRICS.set(id, c);
}
// [plate] the rear plate lamps (carmodel.js plateMaterial): 0 off, 1 on; one level for every car (the night is the map's)
export const PLATE_LAMP = { value: 0 };

export class CarFX {
  constructor(model, opts = {}) {
    this.model = model; this.entry = model.entry || {}; this.id = this.entry.id;
    this.body = BODY[this.id] || { roll: 1, pitch: 1, squat: 0.005, heaveK: 0.6 };
    this.own = []; this.geos = [];
    this.heat = [0, 0, 0, 0]; this.ang = [0, 0, 0, 0]; this.hub = [0, 0, 0, 0]; this.heave = 0; this.dust = 0; this.night = null; this.lights = null;
    this.rings = []; this.smears = [];
    this.t = 0;
    const root = model.root; root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4();
    // per wheel: rim radius, outer face and disc plane (measured from the meshes, in the non-spinning wheel carrier frame)
    const cached = METRICS.get(this.id), measured = [];
    model.wheels.forEach((wheel, i) => {
      const carrier = wheel.parent; if (!carrier) return;
      const m = (cached && cached[i]) || measureWheel(model, i); if (!m) return;
      const { side, rimR, xOut, xDisc } = m;
      measured[i] = { side, rimR, xOut, xDisc };
      // glow ring just outboard of the friction face (additive: invisible when cold; spokes and caliper hide it by depth)
      const rm = new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide, toneMapped: true, fog: false });
      const ring = new THREE.Mesh(new THREE.CircleGeometry(rimR * 0.8, 40), rm); ring.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; ring.position.set(xDisc + side * 0.006, 0, 0);
      ring.visible = false; ring.raycast = () => {}; ring.renderOrder = 4; carrier.add(ring); this.rings[i] = ring; this.own.push(rm); this.geos.push(ring.geometry);
      // spoke smear over the dish
      // lit and dark: what a long exposure sees through spinning spokes is mostly the shadowed barrel, caliper and tire
      const sm = new THREE.MeshStandardMaterial({ alphaMap: smearTexture(), color: 0x151517, roughness: 0.55, metalness: 0.35, transparent: true, depthWrite: false, opacity: 0, envMapIntensity: 0.5 });
      const smear = new THREE.Mesh(new THREE.CircleGeometry(rimR * 0.985, 40), sm); smear.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; smear.position.set(xOut - side * 0.012, 0, 0);
      smear.visible = false; smear.raycast = () => {}; smear.renderOrder = 4; carrier.add(smear); this.smears[i] = smear; this.own.push(sm); this.geos.push(smear.geometry);
    });
    if (!(cached && cached.length === 4 && cached.every(Boolean)) && this.id) METRICS.set(this.id, measured);
    // driver
    // [driver] the posed human (driver.js) when it is ready for this car (the garage awaits prepareDriver before a swap, so the
    // car never shows up without him or he without it); otherwise a primitive stand-in that the human replaces once posed
    const fit = opts.driver !== false && this.entry.driver ? fitOf(this.entry) : null;
    if (fit) {
      editCabin(model, fit);                                          // a modeled-in mannequin goes, a seat on its last notch comes forward
      this.swheel = splitWheel(model, fit);                            // [swheel] the steering wheel on its own pivot (null: modeled in one piece with the dash)
      this.driver = new THREE.Group(); this.driver.name = 'driver'; this.driver.userData.fit = fit;
      const human = driverMeshes(this.id);
      if (human) { for (const m of human) this.driver.add(m); this.driver.userData.dressed = true; }
      else {
        buildDriver(fit, this.driver);
        this.driver.traverse((o) => { if (o.isMesh) { o.userData.standIn = true; this.geos.push(o.geometry); o.raycast = () => {}; o.userData.noShadow = true; } });
        for (const m of this.driver.userData.mats) this.own.push(m);
        dressDriver(this.driver, this.entry);
      }
      model.body.add(this.driver);
    } else if (this.entry.steerWheel) {
      // [car4] a vehicle with no driver seated (the FUN class) still turns its steering wheel / handlebars: manifest steerWheel
      // { wheel: [x, y, z] center, r: rim radius, tilt: rake from vertical (deg; ~70-90 for a bar on a near-vertical stem),
      // max: degrees at full lock (default SW_MAX) }, split off the same way (driver.js splitWheel)
      this.swheel = splitWheel(model, this.entry.steerWheel); this.swMax = this.entry.steerWheel.max || SW_MAX;
    }
    // meshes that never need to cast shadows (inside the shell, or flat helpers): the game may honor userData.noShadow
    root.traverse((o) => { if (o.isMesh && ['interior', 'engine', 'glass', 'lens', 'glass_red', 'glass_amber'].includes(o.userData.role)) o.userData.noShadow = true; });
  }

  // ---- night lighting: two beams with a low-beam cookie and one tail light that also carries brake and reverse
  setNight(on) {
    if (this.night === on) return; this.night = on;
    PLATE_LAMP.value = on ? 1 : 0;
    const M = this.model, root = M.root;
    if (this.lights) { for (const l of this.lights.all) { l.target && l.target.removeFromParent(); l.removeFromParent(); l.dispose && l.dispose(); } this.lights = null; }
    if (!on) return;
    const all = [], head = [];
    const hp = (M.lampSpots && M.lampSpots.head.filter(Boolean).length === 2 ? M.lampSpots.head.map((p) => new THREE.Vector3(p[0], p[1], p[2])) : M.headlights) || [];
    for (const p of hp.slice(0, 2)) {
      const L = new THREE.SpotLight(new THREE.Color(this.entry.lampGlow?.headColor || '#fff3e0'), 0, 130, 0.62, 0.55, 1.5);
      L.map = cookieTexture(); L.position.set(p.x, p.y, p.z - 0.05); L.target.position.set(p.x * 0.82, p.y - 1.25, p.z - 30); L.castShadow = false;
      root.add(L); root.add(L.target); head.push(L); all.push(L);       // on the root: the reflection probe hides every non-light child of it
    }
    const tl = M.taillights || [], d = M.dims || {};
    // [car4] the tail lamps' red on the road and the smoke: a spot just behind the rearmost point of the car, aimed down and back,
    // so nothing of the car itself is inside its cone. It was a point light 1.2 m behind the tail: it lit the rear license plate
    // (white, facing it, a hand's width from it) pink-white under braking, so the plate's text washed out to a blank glare
    const z0 = Math.max(d.rear || 0, tl[0] ? tl[0].z : 0, tl[1] ? tl[1].z : 0) || 2.2;
    // [car4] a point light again, low and further back (a SpotLight here added a light type to every lit shader and drew black
    // screen blocks round the car on the wet lot): 1.7 m behind the tail and 0.14 m up, it lights the road and the smoke, and
    // reaches the plate at a grazing angle with about half the old strength, so the plate stays readable under braking
    const tail = new THREE.PointLight(0xff2a12, 0, 9, 1.8);
    tail.position.set(0, 0.14, z0 + 1.7); root.add(tail); all.push(tail);
    this.lights = { head, tail, all };
  }

  update(dt, v, ctx = {}) {
    const M = this.model, B = this.body; if (!M || !v) return;
    this.t += dt;
    const show = !!ctx.showroom, night = !!ctx.night;
    this.setNight(night);

    // ---- body: per-car roll / pitch gain over the physics springs, aero squat, heave following the wheels
    const body = M.body, speed = v.speed || 0;
    if (body) {
      body.rotation.x = -(v.pitch || 0) * B.pitch; body.rotation.z = (v.roll || 0) * B.roll;
      const squat = -B.squat * Math.min(1.4, (speed / 60) ** 2);
      // ---- wheels follow the road under each corner (kerbs, crests): residual of the four contact heights against the body plane
      let mean = 0;
      if (ctx.wy && M.hubs.length === 4) {
        const wy = ctx.wy, avg = (wy[0] + wy[1] + wy[2] + wy[3]) / 4;
        const sF = ((wy[0] + wy[1]) - (wy[2] + wy[3])) / 4, sR = ((wy[1] + wy[3]) - (wy[0] + wy[2])) / 4;
        for (let i = 0; i < 4; i++) {
          const plane = avg + (i < 2 ? sF : -sF) + (i % 2 ? sR : -sR);
          const want = clamp(wy[i] - plane, -0.07, 0.07);
          this.hub[i] = damp(this.hub[i], want, 30, dt); mean += this.hub[i] / 4;
        }
      } else for (let i = 0; i < 4; i++) this.hub[i] = damp(this.hub[i], 0, 10, dt);
      for (let i = 0; i < 4; i++) { const h = M.hubs[i]; if (h && h.userData.rest) h.position.y = h.userData.rest.y + this.hub[i]; }
      this.heave = damp(this.heave, squat + mean * B.heaveK, 12, dt);
      body.position.y = this.heave - (M.rideDrop || 0);   // [career] coilovers: the body sits lower over the wheels
    }

    // ---- [swheel] the steering wheel turns with the front wheels (a quick drift rack: full lock is SW_MAX degrees at the rim) and
    // the driver's arms follow it (morph targets baked at 60 and 120 degrees each way, driver.js)
    {
      const sw0 = M.steer && M.steer[0], lock = (v.S && (v.S.rackLock ?? v.S.steerLock)) || 0.6;
      const fa = sw0 ? -sw0.rotation.y : -(v.steer || 0), ph = clamp(fa / lock, -1, 1) * (this.swMax || SW_MAX);   // degrees, + = right
      if (this.swheel) this.swheel.rotation.z = ph * Math.PI / 180;
      if (this.driver) for (const m of this.driver.children) {
        const w = m.morphTargetInfluences; if (!w || w.length < 4) continue;
        const a = Math.abs(ph) / 60, lo = a <= 1 ? a : 2 - a, hi = a <= 1 ? 0 : a - 1, o = ph >= 0 ? 0 : 2;
        w[0] = w[1] = w[2] = w[3] = 0; w[o] = lo; w[o + 1] = hi;
      }
    }

    // ---- brakes: heat in with braking power, out with airflow; glow above a threshold
    const brake = clamp(v.brake || 0, 0, 1), hb = v.handbrake > 0.5 ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, share = front ? 0.68 : 0.32;
      const input = (brake * share * 2 + (front ? 0 : hb * 0.25)) * Math.min(1, speed / 28) * 0.42;
      this.heat[i] = clamp(this.heat[i] + (input - this.heat[i] * (0.05 + speed * 0.0022)) * dt, 0, 1.3);
      const ring = this.rings[i]; if (!ring) continue;
      const glow = clamp((this.heat[i] - 0.42) / 0.6, 0, 1), k = glow * glow * (night ? 1.0 : 0.55);
      ring.visible = k > 0.01; ring.material.opacity = Math.min(1, k * 1.2); ring.material.color.setRGB(1 + k * 3, 1 + k * 1.2, 1);
    }

    // ---- spokes: fade a smear over the dish as the wheel outruns the frame rate
    for (let i = 0; i < 4; i++) {
      const sm = this.smears[i]; if (!sm) continue;
      const sp = v.spin ? v.spin[i] : 0, w = Math.abs(sp), a = ctx.spinBlur ? 0 : THREE.MathUtils.smoothstep(w, 24, 80) * 0.5;   // [cam] not with the photoreal motion blur: it blurs the spokes by their real spin
      sm.visible = a > 0.02; sm.material.opacity = a;
      // past ~25 rad/s a 60 Hz frame strobes the spokes (they stall or run backwards): show a capped forward step instead
      const wheel = M.wheels[i];
      if (wheel && dt > 0) {
        const step = sp * dt, cap = 0.34 + 0.05 * Math.sin(this.t * 7.3 + i * 1.9);
        this.ang[i] -= Math.abs(step) > cap ? Math.sign(step) * cap : step;
        if (Math.abs(step) > cap * 0.7) wheel.rotation.x = this.ang[i]; else this.ang[i] = wheel.rotation.x;
      }
    }

    // ---- dust: picked up off the tarmac, stays for the run (the map's own color)
    const fxu = M.fx;
    if (fxu) {
      let off = 0; if (v.surf) for (let i = 0; i < 4; i++) if (v.surf[i] && v.surf[i] !== 'road' && v.surf[i] !== 'kerb') off++;
      // [grime] the user: the film over the whole body read as faded and artificial. Dust now only comes from driving off the
      // tarmac, stays low (sills, arches, bumper bottoms) and tops out light; nothing builds up on the road in a single run
      const rate = (off / 4) * Math.min(1, speed / 12) * 0.12;
      this.dust = clamp(this.dust + rate * dt, 0, ctx.map === 'lot' || ctx.map === 'ring' ? 0.08 : 0.45);
      if (ctx.resetDust) this.dust = 0;
      fxu.uGrime.value.x = show ? 0 : this.dust; fxu.uGrime.value.y = 0.26 + this.dust * 0.12;
      if (ctx.map && this._map !== ctx.map) { this._map = ctx.map; fxu.uDust.value.set(DUST[ctx.map] || 0x6b5a48); }
    }

    // ---- lights
    const rev = v.gear === -1 ? 1 : 0, brk = clamp(brake * 2 + hb * 0.4, 0, 1);
    if (!show) M.setLights({ head: 1, brake: brk, reverse: rev });   // lamps are always on: lit lenses by day, beams as well when the map is dark
    if (show) {       // garage: wheels turned toward the camera side, lamps on
      M.setLights({ head: 1, brake: 0, reverse: 0 });
      if (M.steer) for (const s of M.steer) if (s) s.rotation.y = 0.42;
    }
    if (this.lights) {
      const D = M.lampDamage, tg = D ? (D.tail[0] + D.tail[1]) / 2 : 1;      // [dmg] a broken lamp throws no beam
      for (const L of this.lights.head) L.intensity = 1500 * (D ? D.head[L.position.x < 0 ? 0 : 1] : 1);
      const T = this.lights.tail;
      T.intensity = (0.6 + brk * 4 + rev * 6) * tg; T.color.setRGB(1, 0.14 + rev * 0.72, 0.06 + rev * 0.78);
    }
    if (this.driver) this.driver.rotation.z = -(v.roll || 0) * B.roll * 0.5;          // the driver leans against the roll a little
  }

  resetWear() { this.dust = 0; this.heat.fill(0); }

  dispose() {
    this.setNight(false);
    for (const r of [...this.rings, ...this.smears]) r && r.removeFromParent();
    if (this.driver) { this.driver.userData.gone = true; this.driver.removeFromParent(); }
    for (const m of this.own) m.dispose(); for (const g of this.geos) g.dispose();
    if (this.model && this.model.fx) this.model.fx.uGrime.value.x = 0;
    this.model = null;
  }
}
