// DRIFT WORLD — game orchestration: garage, map loading, fixed-step vehicle physics on the road, barrier
// collisions, tire smoke / skid / exhaust hooks, drift scoring, cameras, HUD and menus.
import * as THREE from 'three';
import { Renderer, QUALITY } from '../core/renderer.js';
import { BootScreen } from './bootscreen.js';
import { TitleIntro } from './ui/intro.js';
import { initTexgen } from '../core/texgen.js';
import { MAT_QUALITY } from '../core/materials.js';
import { clamp, damp } from '../core/noise.js';
import './ringbend.js';   // [ring2] patches three's shader chunks for THE RING's bend before any program is compiled (off elsewhere)
import { Level, LEVEL_QUALITY } from '../run/level.js';
import { tick } from '../run/tick.js';
// [lead] wait until the browser has actually drawn a frame (a setTimeout(0) can run before the paint, so the loading card never showed)
// [ui] every three.js loader that is not given a manager (TextureLoader, GLTFLoader and the textures inside a GLB, the sky
// panorama, banners, plants, props) reports to DefaultLoadingManager: count what is still in flight so the loading card can
// wait for it (start() → settleLoads)
const LOADS = { started: 0, done: 0 };
{ const M = THREE.DefaultLoadingManager, s0 = M.itemStart.bind(M), e0 = M.itemEnd.bind(M); M.itemStart = (u) => { LOADS.started++; s0(u); }; M.itemEnd = (u) => { LOADS.done++; e0(u); }; }
const painted = () => (typeof document !== 'undefined' && document.hidden ? Promise.resolve() : new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))));
import { Multiplayer } from './mp.js';
import { MAPS, MAP_ORDER } from './maps.js';
import { isLapMap, fmtLap } from './leaderboard.js';   // [lap] circuits are timed by the lap
import { prepareMap, updateCones, resetCones, collideSolids } from './world.js';
import { impactsFor } from './impacts.js';   // [coll]
import { overWater, startFall, stepFall, syncFall, watchFall, fallCamera } from './waterfall.js';
import { startTip, stepTip, syncTip, tipCamera } from './lava_tip.js';   // [lava2] over the chasm's broken edge: the car tips about it and falls in   // [coll] off the quay / jetty into the water
import { Vehicle, edgeRisk } from './vehicle.js';
import { buildSpec, ratings, FALLBACK_CAR } from './cars.js';
import { Scoring } from './scoring.js';
import { DriveInput, isTouchDevice, setDevicePref, onDeviceChange } from './input.js';
import { DriftRemote } from './remote.js';
import { Reflections } from './reflect.js';
import { paintLocked } from './carpaint.js';   // [cyb] bare-metal cars (the Cybertruck): the factory finish only, whatever an old save holds
import { START_CAR, runRep, Career, carInfo, modSpec, voiceMod, looks, carPrice, driftPay, lapPay, factoryPaint, swapOf } from './career.js';   // [career]
import { RevDemo } from './revdemo.js';   // [revdemo]
import REV_GAIN from './revdemo_gain.json';   // [level] each car's sample trimmed to -16 LUFS (dev/revdemo_sound.js renderDemo measures it)
import { CAR_REAL } from './carspecs.js';
import { dressCar, loadRim, rimReady } from './carmods.js';
import * as RO from './rollover.js';   // [offroad] the body rolling onto two wheels, over, and the tumble
import { trackLastOn, respawnS, placeOnRoad } from './respawn.js';   // [respawn] 10 m before the last point on the course
import { hoodEye, bodyToWorld, insideGlass } from './hoodcam.js';   // [cam]

// [preload7] compileAsync of one object for a scene it already sits in. three gathers the lights of the target scene AND of
// the object compiled, so an object inside the scene had its own lamps counted twice (the shown car in the garage: 5 point /
// 5 spot lights instead of 4 / 3) and every program built for it was a variant no frame draws: 24 of the garage's opening
// programs (dev/preload_trace.mjs --gprog ownLights), and likewise every top-level group with lights in warmShaders. The
// object leaves its parent for the synchronous part of the compile only (no events, same place in the children afterwards).
function compileIn(gl, obj, camera, scene) {
  let inside = false; for (let q = obj.parent; q; q = q.parent) if (q === scene) { inside = true; break; }
  if (!inside) return gl.compileAsync(obj, camera, scene);
  const par = obj.parent, i = par.children.indexOf(obj);
  par.children.splice(i, 1); obj.parent = null;
  try { return gl.compileAsync(obj, camera, scene); } finally { par.children.splice(i, 0, obj); obj.parent = par; }
}
const H = 1 / 240;                                  // physics step
const OFF_DIST = 8, OFF_TIME = 1.0;                  // [off] metres from the drivable surface, seconds sustained: back on the road
const KEY = 'driftworld.save.v1';   // [modshop] (restored: it had run into the comment above, so no save was ever written or read)
const DEFAULT_SETTINGS = { quality: 'auto', transmission: 'auto', steerAssist: 0, camera: 'chase', units: 'mph', master: 0.8, engine: 0.8, tires: 0.8, sfx: 0.9, gyroSens: 1, shake: 1, smoke: 'high' };
const TIPS = [
  'Flick the car in, then hold the slide on the throttle — steering sets the angle, throttle holds it.',
  'Tap the handbrake to start a drift or to tighten the line mid-corner.',
  'Link one drift straight into the next: every direction change raises your multiplier.',
  'A clean exit banks the chain. Touch a wall hard and it is gone.',
  'Rear bumper close to the wall while sliding scores a wall ride.',
  'Steering assist (Settings) adds countersteer for you — turn it down as you improve.',
];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _S = {}, _c8 = new Float32Array(8), _ci8 = new Float32Array(8), _T = [], _TO = [], _VH = {};
const _SR = {}, _m4r = new THREE.Matrix4(), _v3a = new THREE.Vector3(), _v3b = new THREE.Vector3(), _v3c = new THREE.Vector3();   // [offroad] rollover scratch
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const noop = () => {};
const stubHud = new Proxy({}, { get: () => noop });

// steering assist is off by default; older saves are reset to off once (assistV2)
function loadSave() {
  const d = { car: null, paint: null, map: 'lot', bests: {}, settings: { ...DEFAULT_SETTINGS } };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) { const st = { ...d.settings, ...(s.settings || {}) }; if (!s.assistV3) { st.steerAssist = 0; s.assistV2 = s.assistV3 = 1; } return { ...d, ...s, settings: st }; } } catch (e) { /* private mode */ }   // [assist] OFF by default (the user's call); one-time reset of the old MEDIUM default
  return d;
}

// [lead] how each barrier gives the car back: [restitution, sliding friction]. Concrete barely bounces and scrapes hard,
// W-beam steel flexes a little, tire walls spring, station steel plate is stiff and slick
// [hs] off-road ground that is too steep to drive up is a wall. Checked at the car's body outline (corners, bumper and
// side midpoints) and its wheels: a point whose ground stands higher above the ground under the car's middle than a
// 48-degree rise over that distance (plus a little body clearance) is inside a bank or rock cut, so the car is pushed
// back out downhill (the slope's own horizontal normal) with little bounce and a good deal of scrub, like hitting a
// barrier. Gentle slopes are still climbed, with gravity along the incline (vehicle.normal). Before: only the four
// wheel points' heights were followed, so a car that ran wide drove straight up a cut slope and flew off it, or sank
// its nose into the rock and stuck there.
const SLOPE_WALL = Math.tan(48 * Math.PI / 180), STEP_UP = 0.32, _GT = [], _GO = [], _gS = {}, _gP = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
function terrainContact(road, v, c8) {
  road.surface(v.x, v.z, v.hintS, _gS); const y0 = _gS.y;
  const P = _gP; let n = 0;
  for (let k = 0; k < 4; k++) { P[n++] = c8[k * 2]; P[n++] = c8[k * 2 + 1]; }
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; P[n++] = (c8[k * 2] + c8[j * 2]) / 2; P[n++] = (c8[k * 2 + 1] + c8[j * 2 + 1]) / 2; }   // front, right, rear, left midpoints
  const sh = Math.sin(v.h), ch = Math.cos(v.h), wp = v.wp;
  for (let i = 0; i < 4; i++) { P[n++] = v.x + wp[i][0] * sh - wp[i][1] * ch; P[n++] = v.z + wp[i][0] * ch + wp[i][1] * sh; }
  // the underside of the body, as a plane through the wheels' ground (the attitude the model is drawn with)
  const yb = v.groundY ?? y0, sF = v.slopeF || 0, sR = v.slopeR || 0;
  let hit = 0;
  for (let k = 0; k < n; k += 2) {
    const px = P[k], pz = P[k + 1];
    road.surface(px, pz, v.hintS, _gS); if (_gS.onRoad) continue;
    const dx = px - v.x, dz = pz - v.z, d = Math.hypot(dx, dz);
    const yP = _gS.y, steep = yP - (y0 + SLOPE_WALL * d + 0.18);                            // too steep to drive up
    // ground up through the body's underside: only a real face counts (a step taller than the wheels can climb, ~30 cm,
    // with a steep side). A flat ditch bottom or a gentle bank under a pitched nose is the wheels' business.
    const under = k < 16 ? yP - (yb + sF * (dx * sh + dz * ch) + sR * (-dx * ch + dz * sh) + STEP_UP) : 0;
    if (steep <= 0 && under <= 0) continue;
    const e = 1.0;   // [coll] the face's slope over a metre: rock-scale noise is not a wall (0.6 m before)
    const gx = (road.surface(px + e, pz, v.hintS, _gS).y - yP) / e, gz = (road.surface(px, pz + e, v.hintS, _gS).y - yP) / e, g = Math.hypot(gx, gz);
    const over = Math.max(steep, g > SLOPE_WALL ? under : 0);
    if (over <= 0) continue;
    let nx, nz;
    if (g > 0.15) { nx = -gx / g; nz = -gz / g; } else { nx = v.x - px; nz = v.z - pz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }   // (a lip with no clear slope: straight back toward the car's middle)
    // only a face the car is moving INTO stops it: driving away from it (off a ledge, down a bank, the rear wheels leaving
    // a lip) never snags
    if ((v.vx + v.r * dz) * nx + (v.vz - v.r * dx) * nz > 0.3) continue;
    hit = v.touch(_GT, hit, k, -Math.min(0.5, over / Math.max(g, SLOPE_WALL)), px, pz, nx, nz);
  }
  // [offbank] one contact per face at the middle of its touches, as a barrier does (each of up to 12 points used to take its own
  // 0.6 friction bite in the same step: a glancing run along a bank stopped the car dead). Sheet metal over earth and rock
  // scrapes at ~0.35, with a little give in the turf and the panels.
  if (hit) v.resolveTouches(_GT, hit, 0.14, 0.35, _GO);
  return hit;
}
// [offbank] the ground's downhill direction at a point (a horizontal unit normal out of a face), or null on the flat
const _gN = [0, 0];
function faceNormal(road, v, x, z) {
  const e = 0.6, h = (a, b) => road.surface(a, b, v.hintS, _gS).y, gx = h(x + e, z) - h(x - e, z), gz = h(x, z + e) - h(x, z - e), g = Math.hypot(gx, gz);
  if (g < 0.4) return null; _gN[0] = -gx / g; _gN[1] = -gz / g; return _gN;
}
// [hitbox] a 15 cm kerbstone (road.railCurb: Night City's curbs) meets the tires, not the body: each tire is a footprint as long
// as the arc a wheel of its radius cuts at curb height (a 0.33 m wheel meets a 15 cm curb 0.28 m either side of the axle) and
// as wide as the tire, and its outer corner nearest the curb is pushed back out with a tire sidewall's give (restitution 0.3)
// and a low scrub (0.25: the turning wheel's sidewall rolls along the curb face at about half the car's speed; 0.55 yanked
// the nose round into the curb and stopped a 35 deg / 80 km/h strike dead, 0.25 keeps it running along at 49 km/h). The
// bumper overhangs the curb the way a parked car's does; the sidewalk's posts, palms and bins are solids of their own.
const CURB_H = 0.15;
function curbTires(v, ax, az, ex, ez, l2, nx, nz, deep, game) {
  const S = v.S, sh = Math.sin(v.h), ch = Math.cos(v.h), wp = v.wp, R = S.wheelR || 0.32, hl = Math.sqrt(Math.max(0.01, R * R - (R - CURB_H) * (R - CURB_H))), hw = (S.tireW || 0.25) / 2;
  const fn = sh * nx + ch * nz, rn = -ch * nx + sh * nz;   // the car's forward and right axes along the curb's normal
  for (let i = 0; i < 4; i++) {
    const cx = v.x + wp[i][0] * sh - wp[i][1] * ch, cz = v.z + wp[i][0] * ch + wp[i][1] * sh;
    const ef = fn > 0 ? -hl : hl, er = rn > 0 ? -hw : hw, px = cx + ef * sh - er * ch, pz = cz + ef * ch + er * sh;   // the tire's corner deepest toward the curb
    const d = (px - ax) * nx + (pz - az) * nz; if (d >= 0 || d < deep) continue;
    const al = ((px - ax) * ex + (pz - az) * ez) / l2; if (al < -0.06 || al > 1.06) continue;
    v.cSkip = true; const dvW = v.contact(px, pz, nx, nz, -d, 0.3, 0.25); v.cSkip = false; game._hitX = px; game._hitZ = pz;   // [tap] tires, not a wall contact
    if (dvW > 0.6) v.lastImpact = Math.max(v.lastImpact || 0, Math.min(dvW, 2.5));   // a curb strike thumps; it is not a wall crash
  }
}
// [snd2] what the solid the car just hit is made of, for its crash / grind sound: the nearest of level.solids to the car's
// outline (a map may set o.mat); a tree trunk or a free-standing post under 1 m that is not set rigid: wood; a box (a
// building, a wall, a parked vehicle): concrete, a harbor machine: metal; a thin rigid post (under 16 cm: lamp, sign, rail
// post): a steel bollard, a stouter one (a stone, a pole, a bollard) concrete; anything bigger: rock. Nothing solid within reach: the circuits' plastic water barriers (level.props). Only on a frame with a hit.
function hitSolidMat(level, v) {
  const G = level._solG, reach = (v.ol ? v.ol.hl : 2.3) + 0.6; let best = null, bd = 1e9;
  if (G) for (const o of G.near(v.x, v.z, reach + 2.5)) {
    if (o.down) continue;
    const d = Math.hypot(o.x - v.x, o.z - v.z) - (o.r !== undefined ? o.r : Math.min(o.hx, o.hz));
    if (d < bd) { bd = d; best = o; }
  }
  if (!best || bd > reach) return level.props ? 'plastic' : null;
  const o = best;
  return o.mat || (o.tree || o.sound === 'bamboo' ? 'wood' : o.hx !== undefined ? (o.harbor ? 'metal' : 'concrete') : o.rigid ? (o.r <= 0.16 ? 'bollard' : o.r <= 0.3 ? 'concrete' : 'rock') : o.r < 1 ? 'wood' : 'rock');
}
const WALL_BOUNCE = { circuit: [0.14, 0.34], concrete: [0.12, 0.34], guardrail: [0.18, 0.27], tire: [0.3, 0.5], tirewall: [0.3, 0.5], metal: [0.2, 0.26] };
// [vapor] how cold and damp each map's air is (0 warm and dry .. 1 freezing): the exhaust's water vapor condenses into a
// white plume in cold air (a long one below freezing) and is all but invisible on a warm dry day
const AIR_COLD = { heights: 1.0, sakura: 0.75, highland: 0.6, harbor: 0.4, karst: 0.35, lot: 0.35, city: 0.25, pg: 0.2, coast: 0.2, valley: 0.15, airfield: 0.1, circuit: 0.1, cota: 0.08, vine: 0.05, island: 0, outback: 0, redrock: 0, ring: 0 };

export class Game {
  constructor() {
    this.save = loadSave(); this.settings = this.save.settings;
    setDevicePref(this.settings.device);   // [device] Settings → Device (auto / computer / phone-tablet): g.isTouch always reads the live decision
    Object.defineProperty(this, 'isTouch', { get: () => isTouchDevice(), configurable: true });
    onDeviceChange((touch) => this.deviceChanged(touch));
    const q = this.settings.quality === 'auto' ? (this.isTouch ? 'medium' : 'high') : this.settings.quality;
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas, q, { photoreal: true });   // [render] HDR pipeline: see src/core/photoreal.js
    // [tier] 'auto': the GPU's class sets the starting tier before the map loads (Intel / AMD integrated: medium-high, Apple
    // Silicon: high); the boot benchmark below only moves it within that class's range (renderer.autoTier)
    if (this.settings.quality === 'auto' && !new URLSearchParams(location.search).has('dev')) { const t0 = this.renderer.autoTier(null, this.isTouch); if (t0 !== q) this.renderer.applyQuality(t0); }
    initTexgen(this.renderer.gl); MAT_QUALITY.normals = this.renderer.qualityName !== 'low';
    this.level = new Level(this.renderer); this.scene = this.level.scene;
    this.reflect = new Reflections(this.renderer, this.level);                   // [render] car reflection probe + wet-road mirror
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.12, 9000);
    this.scene.add(this.camera); this.renderer.setWorld(this.scene, this.camera);
    this.input = new DriveInput(this.settings);
    this.remote = new DriftRemote(); this.input.remote = this.remote;
    this.scoring = new Scoring();
    this.state = 'boot'; this.time = 0; this.acc = 0; this.shake = 0; this.fade = 1;
    this.cam = { yaw: 0, init: false, mode: this.settings.camera || 'chase' };
    this.wheelAng = [0, 0, 0, 0]; this.carList = []; this.mapId = null; this.run = null; this.results = null;
    this.hud = stubHud; this.menus = stubHud; this.touch = stubHud; this.audio = stubHud; this.smoke = null; this.skids = null; this.exhaust = null;
    this.headL = [];
    document.addEventListener('visibilitychange', () => { if (document.hidden && (this.state === 'play' || this.state === 'countdown') && !this.noAutoPause) this.pause(); });
    this.remote.probe().then((t) => { if (t && t.kind !== 'net') this.remote.connect(); });
    this.remote.on((ev) => { if (ev === 'join') { this.hud.toast('PHONE CONNECTED', 'TILT TO STEER', 2.4); this.audio.play('uiSelect'); } if (ev === 'leave') this.hud.toast('PHONE DISCONNECTED', '', 2); this.menus.refreshConnect && this.menus.refreshConnect(); });
  }

  // ------------------------------------------------------------------ boot
  // [boot] start() while boot() is still loading its first map used to run a second level.load() on the same Level beside
  // the boot's own: the two map builds interleaved (TypeError "reading 'height' of null" while dressing, the terrain swapped
  // out from under it), and the boot then put the title intro over the run (state 'title' / 'menu' instead of 'countdown').
  // Now a start() during boot waits for it (bootDone), and a boot with a start pending ends without the title intro.
  async boot() {
    this.bootDone = new Promise((r) => { this._bootR = r; });
    try { return await this.bootMain(); } finally { this._booted = true; this._bootR(); }
  }
  async bootMain() {
    const P = new URLSearchParams(location.search);
    if (P.has('dev')) { this.noAutoPause = true; this.muted = true; globalThis.__DL_FAST = true; }
    if (P.has('mute')) this.muted = true;   // [lead] ?mute: silent from the first frame (testing)
    const ui = document.getElementById('ui');
    const opt = async (f) => { try { return await f(); } catch (e) { console.warn('[drift] optional module failed', e); return null; } };
    const [mCar, mSmoke, mEx, mSkid, mAudio, mHud, mMenus, mTouch] = await Promise.all([
      opt(() => import('./carmodel.js')), opt(() => import('./fx/smoke.js')), opt(() => import('./fx/exhaust.js')), opt(() => import('./fx/skid.js')),
      opt(() => import('./audio.js')), opt(() => import('./ui/hud.js')), opt(() => import('./ui/menus.js')), opt(() => import('./ui/touch.js')),
    ]);
    this.mCar = mCar;
    if (mAudio) { this.audioCredits = (mAudio.AUDIO_CREDITS || []).map(String); this.audio = new mAudio.DriftAudio(); if (this.muted) this.audio.setMuted(true); this.audio.prepare && this.audio.prepare(); }   // [init] context + graph built during loading: the first key press only resumes it
    if (mHud) this.hud = new mHud.DriftHUD(ui);
    if (mTouch) this.touch = new mTouch.TouchDrive(ui, this.input);
    if (mMenus) this.menus = new mMenus.Menus(ui, this);
    try { this.mp = new Multiplayer(this); } catch (e) { console.warn('[mp] off', e); this.mp = null; }   // online lobbies + ghost cars
    this.boot_ = new BootScreen(ui); this.booting = true; this.boot_.set(0.04, 'Starting engines', TIPS[Math.floor(Math.random() * TIPS.length)]);
    if (mSmoke) this.smoke = new mSmoke.TireSmoke(this.scene, { max: this.isTouch ? 2200 : 5000, quality: this.settings.smoke === 'low' || this.isTouch ? 'low' : this.settings.smoke === 'medium' ? 'medium' : 'high', renderer: this.renderer.gl });
    if (mSkid) this.skids = new mSkid.SkidMarks(this.scene, { max: 6000 });
    if (mEx) { this.exhaust = new mEx.ExhaustFX(this.scene); if (this.exhaust.light) this.scene.add(this.exhaust.light); }
    { const mFx = await opt(() => import('./fx/driftfx.js')); if (mFx) this.fxw = new mFx.DriftFX(this); }   // [fx] effects director: soft-particle stage, surface plumes, sparks, weather
    // cars
    try { this.carList = mCar ? await mCar.listCars() : []; } catch (e) { this.carList = []; }
    if (!this.carList.length) this.carList = [FALLBACK_CAR];
    // [uiv2] the starter (career START_CAR, the 180SX) leads the garage and the ALL CARS list (the user: "make it the first one in the list")
    { const i = this.carList.findIndex((c) => c.id === START_CAR); if (i > 0) this.carList.unshift(...this.carList.splice(i, 1)); }
    for (const c of this.carList) { c._spec = c._spec0 = buildSpec(c); c._rate = ratings(c._spec); c._info = carInfo(c, CAR_REAL[c.id] || {}); }
    // [career] money, owned cars and fitted parts (career.js); every car's spec is rebuilt with the parts fitted in this mode
    this.career = new Career(this.save, this.carList.map((c) => c.id));
    this.career.welcome(MAP_ORDER.map((id) => MAPS[id]).filter(Boolean));
    this.career.backfillRep(MAP_ORDER.map((id) => MAPS[id]).filter(Boolean));   // [modshop]
    for (const c of this.carList) this.refitCar(c.id, false);
    const devCar = P.get('car'), devMap = P.get('map');
    if (!this.carList.find((c) => c.id === this.save.car)) this.save.car = (this.carList.find((c) => c.id === START_CAR) || this.carList.find((c) => c.id === (this.carStarter || 'ae86')) || this.carList.find((c) => c.id === 'missile') || this.carList[0]).id;   // [roster] new players start in the starter ([uiv2] career START_CAR, the 180SX, also with the economy off)
    if (!this.career.owns(this.save.car)) this.save.car = this.save.career.car;   // [career] the car you drive is one you own (a new player: the 180SX)
    if (devCar && this.carList.find((c) => c.id === devCar)) this.save.car = devCar;
    this.veh = new Vehicle(this.carOf(this.save.car)._spec);
    { const v = this.veh, c0 = v.contact; v.contact = (px, pz, nx, nz, pen, e, f) => { const h = c0.call(v, px, pz, nx, nz, pen, e, f); if (h > 0.12 && this.damage && this.state === 'play') this.damage.hit(px, pz, nx, nz, h, v); return h; }; }   // [dmg] every wall / prop / bank / car contact can mark the body
    this.veh.events.shift = (d) => { this.audio.play('shift', { dir: d }); if (this.veh.rpm > this.veh.S.redline * 0.7 && !this.veh.S.noPops && this.exhaust && (this.audio.popAllow ? d > 0 && this.audio.popAllow('shift') : Math.random() < Math.min(0.95, 0.6 * (this._popK || 1)))) { this.exhaust.pop(0.5); this.audio.play('pop', { intensity: 0.5 }); } };   // [pops] the car's pop class decides (audio.popAllow)
    await this.loadMap(devMap && MAPS[devMap] ? devMap : (MAPS[this.save.map] ? this.save.map : 'lot'));
    this.boot_.set(0.9, 'Rolling the car out');
    await this.loadCarModel(this.save.car);
    // [rp] 'auto' quality: a ~0.2 s GPU benchmark of the loaded scene picks the tier (null when it cannot measure, e.g. a hidden tab); dynamic resolution covers the rest
    // [lead] auto quality keeps 60 FPS: when the lowest render scale still misses it, drop one tier (never below medium)
    // [perf] a tier change rebuilds shaders, shadow maps and render buffers (a freeze of up to seconds, and on some GPUs a
    // driver reset): never while driving. Mid-run it is only noted ('defer') and applied at the next loading screen or menu.
    this.renderer.onSlow = (last) => { if (this.settings.quality !== 'auto') return false; const n = last ? ['ultra', 'high', 'mhigh', 'medium', 'low'] : ['ultra', 'high', 'mhigh', 'medium'], k = n.indexOf(this.renderer.qualityName); if (k < 0 || k >= n.length - 1) return false; if (this.state !== 'menu' && this.state !== 'title' && this.state !== 'loading') { this._tierDue = n[k + 1]; return 'defer'; } this.applyTier(n[k + 1]); return true; };
    this.renderer.onLost = () => { this.pause(); };
    this.renderer.onRestored = () => { this.level && this.level.setupShadows(this.renderer.q); };
    if (this.settings.quality === 'auto' && !P.has('dev')) { try { const b = await this.renderer.benchmarkTier(), t = this.renderer.autoTier(b, this.isTouch); this.autoTier = { ...(b || {}), bench: b && b.tier, tier: t, gpu: this.renderer.gpuInfo().name }; if (t !== this.renderer.qualityName) { this.renderer.applyQuality(t); this.level.setupShadows(this.renderer.q); } } catch (e) { /* keep the default tier */ } }
    this.booting = false; this.menus.loading(false);
    if (devMap) { this.boot_.el && this.boot_.el.remove(); this.boot_.el = null; }   // [intro] otherwise the title intro ends the boot screen (below)
    // sound needs a first tap or key press; after that the menus and the engine can be heard
    const wake = () => { this._woke = true; removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); try { this.audio.init && this.audio.init(); this.applySettings(); } catch (e) { /* later */ } };
    addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    if (this._startPending) { if (this.boot_.el) { this.boot_.el.remove(); this.boot_.el = null; } return; }   // [boot] a start() is waiting: it takes over
    if (devMap) { this.start(this.mapId); return; }
    // [intro] PRESS ANY KEY when there is sound to unlock, then the title drop lands on the menu song's first hit (ui/intro.js)
    this.state = 'title'; this.parkCar(); this.intro = new TitleIntro(this);
    this.intro.first(this.boot_, () => { if (this.state === 'title') this.state = 'menu'; this.menus.showMain(); });
    setTimeout(() => this.loadGarage(), 400);   // [garage] the showroom garage loads in the background, ready before the garage page is opened
  }

  carOf(id) { return this.carList.find((c) => c.id === id) || this.carList[0]; }
  // [cargrid] the garage shows the REAL figures (manifest spec: book power, curb weight, 0-100, top speed) where they exist,
  // the measured ones otherwise; spec + info feed the specs card (engine, gearbox, years, rpm of peak power / torque, fact)
  cars() {
    return this.carList.map((c) => {
      const sp = c.spec || {}, m = c._rate.real || {}, real = { ...m };
      if (sp.powerKW) real.hp = Math.round(sp.powerKW * 1.341);
      if (sp.massKg) real.kg = Math.round(sp.massKg);
      if (sp.zeroTo100) real.zeroTo100 = sp.zeroTo100;
      if (sp.topKmh) real.topKmh = sp.topKmh;
      if (sp.torqueNm) real.nm = sp.torqueNm;
      const md = this.modRate(c);   // [career] with parts fitted: the bars and figures move by what the test programme measures
      if (md) Object.assign(real, md.real);
      const sw = this.career && swapOf(this.career.installed(c.id));   // [career] an engine swap shows as the car's engine
      const info = sw ? { ...(c.info || {}), engine: sw.full, powerRpm: Math.round(sw.rl * (sw.tune.powerPeak || 0.86) / 100) * 100, torqueRpm: Math.round(sw.rl * (sw.tune.torquePeak || 0.56) / 100) * 100 } : c.info || null;
      const spX = md ? { ...sp, torqueNm: Math.round(c._spec.torqueNm), topKmh: real.topKmh || sp.topKmh } : sp;
      return { id: c.id, name: c.name, class: c.class, resembles: '', blurb: c.blurb || '', drivetrain: c._spec.drivetrain, stats: md ? md.stats : c._rate.stats, stats0: c._rate.stats, real, measured: m, modded: !!md,
        spec: spX, info, layout: c._spec.layout, gears: (c._spec.gears || []).length, paints: c.paints || [], paintInfo: c.paintInfo || [], locked: !this.career.owns(c.id), owned: this.career.owns(c.id), price: carPrice(c.id) };
    });
  }
  // [cargrid] a fixed 3/4-front photo of a car on the garage turntable (car grid thumbnails that have no thumb.webp yet).
  // Only while the garage is showing (the grid page covers it); the selected car and paint are put back afterwards.
  async carThumb(id, { w = 640, h = 400 } = {}) {
    if (!this.garage || !this.garageOn || !this.renderer || !this.carList.find((c) => c.id === id)) return null;
    const prev = this.save.car, prevPaint = this.save.paint, R = this.renderer;
    try {
      if (id !== this.save.car || !this.model) await this.selectCar(id);
      this.cam.pose = { a: -0.72, r: 6.2, y: 1.05, fill: 0.86 }; this.cam.init = false;
      for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 50));   // (timers, not frames: a hidden tab gets no frames)
      for (let i = 0; i < 24; i++) this.step(1 / 600);
      R.render(0.016, this.time);
      const src = R.gl.domElement, sw = src.width, sh = src.height, k = Math.min(sw / w, sh / h), cw = w * k, ch = h * k;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
      return c.toDataURL('image/jpeg', 0.86);
    } catch (e) { console.warn('carThumb', id, e); return null; } finally {
      this.cam.pose = null; this.cam.init = false;
      if (prev && prev !== this.save.car) { try { await this.selectCar(prev); } catch (e) { /* keep going */ } }
      if (prevPaint !== this.save.paint) { this.save.paint = prevPaint; this.saveSoon(); }   // [career] the car reloads in its own saved paint (paintOf)
    }
  }
  maps() { return MAP_ORDER.map((id) => { const m = MAPS[id], st = m.track.stats; let L = 0; for (const s of m.track.segs) L += s.len || 0; return { id, name: m.name, sub: m.sub, difficulty: m.difficulty, like: m.like || null, loop: !!m.track.loop, laps: m.laps || 0, lengthKm: st ? +(+st.km).toFixed(2) : +(L / 1000).toFixed(2), corners: st ? st.corners : m.track.segs.filter((s) => Math.abs(s.turn) > 30).length, best: m.free || m.difficulty === 'PRACTICE' ? null : this.save.bests[id] || null, practice: !!(m.free || m.difficulty === 'PRACTICE'), targets: null }; }); }   // [ui] practice maps: no scores anywhere
  credits() { return this.carList.filter((c) => c.credit).map((c) => `${c.name}: ${c.credit}`).concat(this.audioCredits || []); }
  saveSoon() { clearTimeout(this._st); this._st = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch (e) { /* ignore */ } }, 500); }
  applySettings() {
    const s = this.settings;
    this.audio.setVolumes({ master: this.muted ? 0 : s.master, engine: s.engine, tires: s.tires, sfx: s.sfx, music: s.music ?? 0.7 });   // [music] music 0 = off (nothing loads)
    this.cam.mode = s.camera || 'chase';
    if (s.quality !== 'auto' && s.quality !== this.renderer.qualityName) { this.renderer.applyQuality(s.quality); this.level.setupShadows(this.renderer.q); }
    else if (s.quality === 'auto' && this._lastQ && this._lastQ !== 'auto') { const t = (this.autoTier && this.autoTier.tier) || this.renderer.autoTier(null, this.isTouch); if (t !== this.renderer.qualityName) { this.renderer.applyQuality(t); this.level.setupShadows(this.renderer.q); } }   // [qa] back to AUTO from a fixed preset: return to the tier picked for this device
    this._lastQ = s.quality;
    // Settings > Graphics rows, on top of the quality tier ('auto' leaves the tier's choice)
    if (this.renderer.setOverrides) { const key = [s.gfxScale, s.gfxAA, s.gfxShadows, s.gfxReflections, s.gfxMotionBlur].join('|'); if (key !== this._gfxKey) { this._gfxKey = key; const sc = s.gfxScale; this.renderer.setOverrides({ scale: sc === undefined || sc === 'auto' ? 'auto' : +sc, aa: s.gfxAA || 'auto', shadows: s.gfxShadows || 'auto', reflections: s.gfxReflections || 'auto', motionBlur: s.gfxMotionBlur || 'auto' }); this.level.setupShadows(this.renderer.q); } }
    this.touch.setManual && this.touch.setManual(s.transmission === 'manual');
    this.saveSoon();
  }

  // [garage] resolves true once `id` is the car on show, false when a newer pick superseded it (nothing changed); throws when
  // the car could not be loaded or built in the garage (the old car stays on show). opts.paint: the paint to load it in.
  async loadCarModel(id, opts = {}) {
    const car = this.carOf(id), token = (this._carTok = (this._carTok || 0) + 1);
    const cp = this.paintOf(id), paint = 'paint' in opts && opts.paint != null ? opts.paint : cp.hex;   // [career] each car keeps its own paint
    let model = null, loadErr = null;
    // [roster] in the garage the car on the turntable is swapped only once its GLB is parsed, uploaded and compiled for the
    // garage's lights (in idle slices, the old car stays on show meanwhile): an unwarmed car used to stall one frame 0.3-1.3 s
    if (this.garageOn && this.mCar && this.mCar.preloadCar && car !== FALLBACK_CAR) { const ctx = this.warmCtx(); ctx.sceneKey = 'garage'; try { await this.mCar.preloadCar(id, ctx); } catch (e) { /* the swap still works, with a hitch */ } if (token !== this._carTok) return false; }
    if (this.mCar && car !== FALLBACK_CAR) { try { model = await this.mCar.loadCar(id, { paint: paint ?? undefined }); } catch (e) { loadErr = e; console.warn('[drift] car model failed', e); } }
    if (token !== this._carTok) { model && model.dispose && model.dispose(); return false; }
    if (!model && loadErr && this.garageOn) throw loadErr;                       // [garage] a failed pick keeps the shown car (the garage offers a retry); elsewhere the stand-in drives
    if (!model) model = this.protoModel(car);
    try { this.dress(model, car); } catch (e) { console.warn('[career] dress', e); }   // [career] paint finish, ride height, aero, rims, tips (before anything is compiled)
    let fx = null, damage = null, beams = null;
    try {
    // [driver] the driver posed for this car before anything is built: CarFX puts him in the car in the same step as the car
    if (model.entry && this.mCar && this.mCar.prepareDriver) { try { await this.mCar.prepareDriver(model.entry); } catch (e) { /* the stand-in */ } if (token !== this._carTok) { model.dispose && model.dispose(); return false; } }
    fx = this.mCar && this.mCar.CarFX && model.entry ? new this.mCar.CarFX(model) : null;   // [car] suspension, beams, driver, brake heat, dust
    if (this.mCar && this.mCar.CarDamage && model.entry) { try { damage = new this.mCar.CarDamage(model); beams = new this.mCar.CarBeams(model); } catch (e) { console.warn('[dmg] off', e); } }   // [dmg] cosmetic damage, [beams] light shafts
    model.root.traverse((o) => { if (o.isMesh) { o.castShadow = !(fx && o.userData.noShadow); o.receiveShadow = true; } });
    } catch (e) {                                                                 // [garage] never half a car: drop it, keep the shown one
      fx && fx.dispose(); damage && damage.dispose && damage.dispose(); beams && beams.dispose && beams.dispose(); model.dispose && model.dispose(); throw e;
    }
    // [driver] garage: the new car (driver and all) is built, wrapped and compiled for the garage's lights while the old one
    // stays on the turntable; then both are swapped in one synchronous step, so no frame ever shows half of either
    const old = this.model, swapG = this.garageOn && this.garage && this.renderer.gl.compileAsync && model.entry && old ? old : null;
    if (swapG) {
      const r = this.renderer.gl, G = this.garage.scene, lay = [], R = this.reflect;
      try { R.setCar(model); } catch (e) { R.setCar(swapG); fx && fx.dispose(); damage && damage.dispose && damage.dispose(); beams && beams.dispose && beams.dispose(); model.dispose && model.dispose(); throw e; }                                                             // material wrapping + its shadow caster (built once per car)
      if (R.probe && R.probe.env) R.bind(R.probe.env);                             // compiled with the probe bound, as it will be drawn
      model.root.traverse((o) => { if (o !== R.contact) { lay.push([o, o.layers.mask]); o.layers.set(31); } });   // in the scene (lights, probe) but not drawn yet
      G.add(model.root); this.garage.placeCar(model);
      let done = null; try { done = compileIn(r, model.root, this.camera, G); } catch (e) { /* shown anyway */ }   // [preload7] lamps counted once
      R.setCar(swapG);                                                             // the shown car keeps its contact shadow and mask meanwhile
      try { await done; } catch (e) { /* shown anyway */ }
      for (const [o, m] of lay) o.layers.mask = m;
      if (token !== this._carTok || this.model !== swapG) {                        // a newer pick (or a scene change) got there first
        model.root.removeFromParent(); fx && fx.dispose(); damage && damage.dispose && damage.dispose(); beams && beams.dispose && beams.dispose();
        model.dispose && model.dispose({ keepPrograms: true }); return false;
      }
    }
    // ---- commit (synchronous): from here to the end nothing awaits
    const inG = !!(swapG && this.garageOn && this.garage);                        // [garage] left mid-compile: the car goes to the map scene instead
    if (old) { old.root.removeFromParent(); old.dispose && old.dispose(swapG ? { keepPrograms: true } : undefined); }
    this.model = model; this.modelId = id; if (!inG) this.scene.add(model.root);
    this.veh.setSpec(car._spec); this.fitBody();   // [hitbox]
    if (this.exhaust) this.exhaust.attach(model.body || model.root, model.exhausts || []);   // [car] on the sprung body: tips roll / pitch / squat with it
    this.voiceCar(car);
    // headlights for night maps (carfx.js replaces them with cookie beams + a tail light on every manifest car)
    for (const l of this.headL) { l.parent && l.parent.remove(l); l.target.parent && l.target.parent.remove(l.target); }
    this.headL = fx ? [] : (model.headlights || []).slice(0, 2).map((p) => { const L = new THREE.SpotLight(0xfff4e0, 0, 110, 0.5, 0.65, 1.6); L.position.copy(p); L.target.position.set(p.x * 0.6, p.y - 0.9, p.z - 30); model.root.add(L); model.root.add(L.target); return L; });
    if (this.carfx) this.carfx.dispose(); this.carfx = fx;
    if (this.damage) this.damage.dispose(); this.damage = damage;
    if (this.beams) this.beams.dispose(); this.beams = beams;
    this.syncCar(0);
    this.reflect.setCar(model);                                                   // [render]
    if (inG) { this.garage.attach(model); this.garage.placeCar(model); }
    return true;
  }
  protoModel(car) {
    const d = car.dims, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(d.width, d.height * 0.55, d.length), new THREE.MeshPhysicalMaterial({ color: 0xc8102e, metalness: 0.6, roughness: 0.35, clearcoat: 1 })); shell.position.y = d.height * 0.5; body.add(shell);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(d.width * 0.82, d.height * 0.4, d.length * 0.45), new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.1, metalness: 0.6 })); cab.position.set(0, d.height * 0.92, d.length * 0.05); body.add(cab);
    const wheels = [], steer = [], hubs = [], wg = new THREE.CylinderGeometry(d.wheelRadius, d.wheelRadius, d.wheelWidth, 20); wg.rotateZ(Math.PI / 2);
    const wm = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.85 });
    car.wheels.forEach((p, i) => { const hub = new THREE.Group(); hub.position.set(p[0], p[1], p[2]); const st = new THREE.Group(); const w = new THREE.Mesh(wg, wm); st.add(w); hub.add(st); root.add(hub); wheels.push(w); hubs.push(hub); if (i < 2) steer.push(st); });
    const V = (a) => (a || []).map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    return { root, body, wheels, steer, hubs, dims: d, exhausts: V(car.exhausts), headlights: V(car.headlights), taillights: V(car.taillights), setPaint: (h) => shell.material.color.set(h), setLights: noop, dispose: noop };
  }
  // [garage] save.car is the car on show, never a pick still loading: it changes in the step that swaps the model, so the
  // name, the card and the car always agree (and a failed or superseded pick leaves nothing half-changed, saved or shown).
  // Only the latest pick wins (loadCarModel's token). Resolves true once `id` is on show, false when a newer pick took over;
  // rejects when it failed (the old car stays; picking it again retries). menus.onCarShown(id) runs after every swap.
  async selectCar(id) {
    this._carWant = id;
    if (this.model && id === this.modelId && (this.model.entry || this.carOf(id) === FALLBACK_CAR)) {                                         // back to the car on show: cancel the pending pick
      if (this._carPend) this._carTok = (this._carTok || 0) + 1;
      this._carPend = null; if (this.save.car !== id) { this.save.car = id; this.saveSoon(); }
      return true;
    }
    if (this.mCar && this.mCar.hurryCar) this.mCar.hurryCar(id);                 // the picked car's preload goes first, ahead of the neighbours
    const ld = (this._carLoad = this._carPend = this.loadCarModel(id, { paint: null }));
    this.warmCars();                                                              // [car] re-centre the warm window on the pick now (rapid presses)
    let ok = false;
    try { ok = await ld; } finally { if (this._carPend === ld) { this._carPend = null; if (this.mCar && this.mCar.hurryCar) this.mCar.hurryCar(null); } }
    if (!ok) return false;
    this.save.car = id; this.save.paint = this.paintOf(id).hex; if (this.career && this.career.ownsCareer(id) && !this.career.creative) this.save.career.car = id; this.saveSoon();
    if (this.state === 'menu' || this.state === 'title') this.parkCar();         // [qa] a slow car load must not re-park the car mid-run
    this.warmCars();
    this.prefetch && this.prefetch.hintCar();   // [preload] the cars around this one download first
    if (this.garageOn) this.prewarmModsSoon();   // [preload] the mod shop's part previews for this car
    try { this.menus && this.menus.onCarShown && this.menus.onCarShown(id); } catch (e) { console.warn(e); }
    if (!this.garageOn) setTimeout(() => this.prewarmGarage(), 300);   // [uiv2] a car picked outside the garage: its garage programs now
    return true;
  }
  // [career] paint is kept per car (and per mode): { hex, finish }; null = the factory paint
  setPaint(hex, finish, sweep = false) {   // [modshop] sweep: the paint shop's spray animation (carmodel.js paintSweep)
    const id = this.modelId || this.save.car, car = this.carOf(id), f = factoryPaint(car);
    if (!finish) { const pi = (car.paintInfo || []).find((p) => String(p.hex).toLowerCase() === String(hex).toLowerCase()); finish = (pi && pi.finish) || f.finish; }
    this.career && this.career.setPaint(id, hex, finish); this.save.paint = hex; this.saveSoon();
    if (!this.model) return;
    if (sweep && this.model.paintSweep) this.model.paintSweep(hex, finish); else if (this.model.setPaint) this.model.setPaint(hex, finish);
  }
  paintOf(id) { const car = this.carOf(id), p = !paintLocked(car) && this.career && this.career.paint(id); return p && p.hex ? { hex: p.hex, finish: p.finish || factoryPaint(car).finish } : factoryPaint(car); }
  // [career] a preview paint on the shown car (paint shop): not saved
  previewPaint(hex, finish) { if (!this.model || !this.model.setPaint) return; if (hex == null) { const p = this.paintOf(this.modelId); this.model.setPaint(p.hex, p.finish); } else this.model.setPaint(hex, finish); }
  // ---------------------------------------------------------------------------------------------- [career]
  // spec with the parts fitted in the current mode (career / creative); refitCar rebuilds one car (and the driven car's
  // physics, sound and looks when it is the one on show)
  specFor(c, inst, tv) { return Object.keys(inst || {}).length ? buildSpec(c, modSpec(c, inst, c._spec0, c._info, tv || (this.career && this.career.tuneOf(c.id)) || null)) : c._spec0; }
  refitCar(id, live = true) {
    const c = this.carOf(id); if (!c || c === FALLBACK_CAR || !c._spec0) return;
    c._spec = this.specFor(c, this.career.installed(id));
    if (live && this.modelId === id && this.model) { this.veh.setSpec(c._spec); this.fitBody(); this.voiceCar(c); try { this.dress(this.model, c); } catch (e) { console.warn('[career] dress', e); } }
  }
  refitAll() { for (const c of this.carList) this.refitCar(c.id, false); if (this.model && this.modelId) this.refitCar(this.modelId, true); }
  dress(model, car, inst) {
    const p = this.paintOf(car.id); model.setPaint && model.setPaint(p.hex, p.finish);
    const L = looks(inst || this.career.installed(car.id));
    const tv = this.career.tuneOf(car.id); if (L.drop && tv.ride != null) L.drop = Math.abs(tv.ride);   // [career] the tuned ride height
    dressCar(model, car, L);
    // [hitbox] the parts change what the car meets: a front lip stands 5 cm past the bumper (the outline grows to it), and a
    // lowered nose or tail under the curb's 15 cm meets Night City's kerbstones with the bumper, not only the tires (curbBody)
    { const d = car.dims || {}, drop = model.rideDrop || 0, nose = (d.noseClearance ?? 0.2) - drop - (L.lip ? 0.03 : 0), tail = (d.tailClearance ?? 0.25) - drop - (L.diffuser ? 0.02 : 0);
      // (the clearances are the nose's and tail's lowest points, under the middle of the bumper: its corners, where a car alongside
      // a curb overhangs it, stand ~5 cm higher, so a corner meets the 15 cm kerbstone when that lowest point is under 10 cm)
      const lo = CURB_H - 0.05; (model.userData || (model.userData = {})).hitbox = { ext: { f: L.lip ? 0.05 : 0, r: 0 }, curb: [nose < lo, nose < lo, tail < lo, tail < lo] }; }
    if (this.veh && model === this.model) this.fitBody();
    // a wheel model still loading: fitted once it is in, if the same car (and the same choice) is still on show
    if (L.rimModel && !rimReady(L.rimModel)) loadRim(L.rimModel).then(() => { if (this.model === model && (!inst || this._lastDress === inst)) { try { dressCar(model, car, inst ? looks(inst) : looks(this.career.installed(car.id))); } catch (e) { /* */ } } });
    this._lastDress = inst || null;
  }
  // [hitbox] the driven car's outline and curb contact from its fitted parts (dress: model.userData.hitbox)
  fitBody() { const v = this.veh, H = this.model && this.model.userData && this.model.userData.hitbox; if (!v) return; v.bodyExt = H ? H.ext : null; v.curbBody = H ? H.curb : null; v.setSpec(v.S); }
  voiceCar(car) {
    this.voiceFor(car, car._spec, voiceMod(this.career ? this.career.installed(car.id) : null));
  }
  // [career] the engine voice for a spec and its parts (an engine swap brings the voice of a car that has that engine)
  voiceFor(car, S, vm) {
    this._popK = vm ? Math.min(1.6, vm.pops * vm.crackle) : 1;   // [career] a tune / open pipe: more bangs on the upshift
    const w = vm && vm.swap;
    this.audio.setCar && this.audio.setCar({ id: w ? w.sound : car.id, engine: S.engine, cylinders: S.cylinders, idle: S.idle, redline: S.redline, turbo: S.turbo, resembles: w ? w.name : car.resembles, name: w ? w.name : car.name, sound: w ? w.sound : car.sound || (car.spec && car.spec.sound), eShift: S.eShift || null, mod: vm });
  }
  // [career] the shop's sound preview: a short scripted rev of the car as it would be with `inst` fitted. Only on a click;
  // the world gate opens for it (garage and menus are otherwise silent), then the car's own voice is put back.
  previewRev(inst) {
    const id = this.modelId || this.save.car, car = this.carOf(id); if (!car || !this.audio.update) return;
    const S = inst ? this.specFor(car, inst) : car._spec;
    const vm = voiceMod(inst || this.career.installed(id)); this._revMod = vm;   // [modshop] (qa_career reads which exhaust level the preview played)
    this.voiceFor(car, S, vm);
    this._rev = { t: 0, S, car, demo: new RevDemo(S) }; try { this.audio.init && this.audio.init(); } catch (e) { /* later */ }
    if (this.audio.setPreviewGain) this.audio.setPreviewGain(REV_GAIN[id] || 0);   // [level]
  }
  // [revdemo] blip, pull through the gears, flat out near the top, lift (src/drift/revdemo.js: the real physics drive it)
  revStep(dt) {
    const R = this._rev; R.t += dt;
    if (R.t > R.demo.dur) { this._rev = null; this.voiceCar(R.car); if (this.audio.setPreviewGain) this.audio.setPreviewGain(0); return; }
    const q = R.demo.step(dt);
    for (const d of R.demo.shifts) this.audio.play('shift', { dir: d });
    this.audio.update(dt, { ...q, slip: [0, 0, 0, 0], surface: 'road', surfaces: ['road', 'road', 'road', 'road'], inside: false });   // [eng] resembles/name/sound: engine profile for cars without their own; [career] mod: exhaust, turbo, blower, tune
  }
  // the garage bars and headline figures with parts fitted: the car's own bars + what the test programme measures changed
  modRate(c, inst = this.career && this.career.installed(c.id), tv = this.career && this.career.tuneOf(c.id)) {
    const keys = Object.keys(inst || {}); if (!keys.length || !c._spec0) return null;
    const key = keys.sort().map((k) => inst[k]).join('+') + JSON.stringify(tv || {}), memo = c._mr || (c._mr = {});
    if (memo[key]) return memo[key];
    const S = this.specFor(c, inst, tv);
    const r0 = c._r0 || (c._r0 = ratings({ ...c._spec0, id: c.id + '#stock' })), r1 = ratings({ ...S, id: c.id + '#' + key }), b = c._rate.stats, out = {};
    // [modshop] a gain eases into a ceiling: about +2 points on a weak bar, +1 on a strong one (losses count in full: trade-offs)
    // [modshop] upgrades never make a car slower in a straight line (acceleration, top speed): what a part trades away shows in
    // control and drift; a launch lost to wheelspin or a shorter final drive's top end is not shown as a loss
    for (const k of Object.keys(b)) { let d = r1.stats[k] - r0.stats[k]; if ((k === 'accel' || k === 'speed') && d < 0) d = 0; const M = Math.min(2, Math.max(0.6, 2.2 - 0.15 * b[k])); out[k] = Math.round(Math.min(9.8, Math.max(Math.min(0.5, b[k]), b[k] + (d > 0 ? M * Math.tanh(d / M) : d))) * 10) / 10; }
    const sp = c.spec || {}, real = { hp: Math.round(S.powerKW * 1.341), kg: Math.round(S.mass), nm: Math.round(S.torqueNm) };
    if (sp.zeroTo100 && r0.real.zeroTo100 && r1.real.zeroTo100) real.zeroTo100 = Math.round(sp.zeroTo100 * Math.min(1, r1.real.zeroTo100 / r0.real.zeroTo100) * 10) / 10;   // [modshop] (never slower)
    if (sp.topKmh) real.topKmh = Math.round(sp.topKmh * Math.max(1, r1.real.topKmh / r0.real.topKmh));
    return (memo[key] = { stats: out, real });
  }
  // the parts / mode changed from the shop or settings
  modsChanged(id) { this.refitCar(id, true); this.saveSoon(); }
  setMode(mode) {
    this.settings.mode = mode === 'creative' ? 'creative' : 'career'; this.refitAll(); this.saveSoon();
    if (!this.career.owns(this.save.car)) { const pr = this.selectCar(this.save.career.car); if (pr && pr.catch) pr.catch((e) => console.warn(e)); }
    else if (this.model && this.modelId) { try { this.dress(this.model, this.carOf(this.modelId)); } catch (e) { /* stand-in */ } }
  }
  // garage exit / a run start: never drive a car you do not own (career)
  async ensureOwned() { if (this.career && !this.career.owns(this.save.car)) { try { await this.selectCar(this.save.career.car); } catch (e) { console.warn(e); } } }
  showroom(on) { this.showroomOn = !!on; this.cam.init = false; this.syncGarage(); if (on) this.warmCars(); }
  // [garage] the cars are shown in their own garage scene (src/drift/garage.js), not on the last map. It loads in the
  // background after boot (props, textures, room environment map, shaders compiled for the shown car); until it is ready
  // the garage page falls back to the car parked on the map. The map stays loaded underneath, so driving needs no reload.
  loadGarage() {
    if (this._garageP) return this._garageP;
    return (this._garageP = (async () => {
      const m = await import('./garage.js'), G = new m.Garage(this.renderer);
      await G.load(); await G.warm(this.camera, this.model);
      this.garage = G; this.syncGarage(); if (this.garageOn) this.warmCars();
      else this.prewarmGarage();   // [uiv2]
      return G;
    })().catch((e) => { console.warn('[garage] unavailable', e); return null; }));
  }
  // [uiv2] garage speed (the user: "when you just click on garage, it usually takes a bit to load"). dev/garage_perf.mjs: the
  // garage scene was loaded, but its FIRST frame froze the page for 0.8 s (warm GPU cache) to 11 s (cold): ~50 shader programs
  // were compiled in it, because Garage.warm() compiled for the screen (sRGB output) before the garage's state was set (the
  // car under the garage's lights and probe, the HDR target the pipeline draws into: linear output). Here the garage's state
  // is entered for one synchronous step, every program the first frame needs is queued with compileAsync (parallel, off
  // the main thread where the GPU driver allows) into a half-float target like the real one, and the state is left again
  // before anything is drawn. Once after the garage loads, and again for each car shown on the menu (a new car, new programs).
  prewarmGarage() {
    const G = this.garage, gl = this.renderer && this.renderer.gl;
    if (!G || !G.ready || this.garageOn || !this.model || !gl || !gl.compileAsync || this.state === 'play' || this.state === 'countdown') return null;
    const Q0 = (this.renderer.q && this.renderer.q.photo) || {};
    const key = [this.modelId, this.renderer.qualityName, Q0.probe | 0, Q0.probeSize, this.renderer.gl.shadowMap.enabled].join('|'); if (this._gwKey === key) return this._gwP; this._gwKey = key;
    const rt = this._gwRT || (this._gwRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    // the shown car reflects the live car probe (reflect.js bind): its programs see a prefiltered cube with the tier's mip
    // count, whether or not a probe exists on this screen yet; a stand-in cube with the same flags stands for it here
    // (the tier's probeSize, as reflect.js update() will use it: a probe made under an earlier tier can be stale, e.g. 256 on
    // the menu while the garage rebuilds it at the tier's 512)
    const R = this.reflect, env = this.garageEnv();
    const mats = env && R && R.mats ? R.mats.filter((m) => m && m.isMeshStandardMaterial) : [], was = mats.map((m) => m.envMap);
    const prev = gl.getRenderTarget(); let p = null;
    try { G.enter(this); gl.setRenderTarget(rt); for (const m of mats) m.envMap = env; p = gl.compileAsync(G.scene, this.camera);
      // [preload5] and without the probe: the garage's floor mirror draws the car with its own env map, not the probe (dev/preload_trace.mjs
      // --gprog: 11 of the ~40 programs at the opening were that variant, the nearest earlier one differed only in the target)
      mats.forEach((m, i) => { m.envMap = was[i]; }); p = Promise.all([p, gl.compileAsync(G.scene, this.camera)]); }
    catch (e) { console.warn('[garage] prewarm', e); }
    finally { mats.forEach((m, i) => { m.envMap = was[i]; }); gl.setRenderTarget(prev); G.leave(this); }
    return (this._gwP = Promise.resolve(p).catch(() => {}));
  }
  // [preload] prewarm.js: the part previews compiled once the garage has been idle a moment (the warm window goes first)
  prewarmModsSoon(ms = 1500) { clearTimeout(this._pmT); this._pmT = setTimeout(() => { import('./prewarm.js').then((W) => W.prewarmMods(this)).catch((e) => console.warn('[preload] mods', e)); }, ms); }
  // [preload] prefetch.js: every car's files and the likely next maps into the HTTP cache while the player is on the menus
  startPrefetch() {
    this._pfOn = true;
    import('./prefetch.js').then((m) => {
      this.prefetch = new m.Prefetcher(this);
      if (this.mCar && this.mCar.setByteSource && this.prefetch.mode !== 'off') this.mCar.setByteSource((u) => this.prefetch.bytes(u));
      return this.prefetch.start();
    }).catch((e) => console.warn('[preload] off', e));
  }
  // [uiv2] the car probe as the garage will have it (the tier's probeSize; one made under an earlier tier can be stale), or a
  // stand-in cube with the same flags: programs compiled against it match the garage's real frames
  // [preload] also used for the warm window's compiles in the garage (warmCtx): against the stale probe every neighbor was
  // compiled for the wrong mip count and recompiled when shown (5-9 programs, 0.6-1.6 s, on the first presses)
  garageEnv() {
    const R = this.reflect, Q = (this.renderer.q && this.renderer.q.photo) || {}, lod = Q.probeSize || 256;
    let env = R && R.probe && R.probe.lodRef === lod ? R.probe.env : null;
    if (!env && (Q.probe | 0) > 0) {
      env = this._gwEnv && this._gwEnv.userData.lod === lod ? this._gwEnv : (this._gwEnv = new THREE.CubeTexture());
      env.userData.lod = lod; env.isRenderTargetTexture = true; env.isPMREMTexture = true; env.mapping = THREE.CubeReflectionMapping; env.type = THREE.HalfFloatType; env.generateMipmaps = false;
      if (!env.mipmaps.length) for (let w = lod; w >= 1; w >>= 1) env.mipmaps.push({ width: w, height: w });
    }
    return env;
  }
  syncGarage() {
    const want = this.state === 'menu' && !!this.showroomOn, G = this.garage;
    if (want && !G) this.loadGarage();
    const on = want && !!G && G.ready;
    if (on !== !!this.garageOn) { this.garageOn = on; if (on) G.enter(this); else G.leave(this); this.cam.init = false; if (this.renderer.pipe) this.renderer.pipe.resetHistory(); if (on) { this.warmCars(); this.prewarmModsSoon(); } }   // [preload] prewarmModsSoon
    if (on && this.model) G.attach(this.model);
  }
  syncShowroomRes() { const want = this.state === 'menu' && !!this.showroomOn; if (want !== this._srRes) { this._srRes = want; this.renderer.setShowroom && this.renderer.setShowroom(want); } }   // [lead] full-res garage
  // [car] parse, upload and compile the previous / next car in idle time so swapping in the garage does not hitch
  warmCars() {
    const m = this.mCar; if (!m || !m.preloadNeighbors || !this.showroomOn) return;
    // [lead] in the garage every car is warmed against the garage's own lights (that compile was the 1.5-2 s swap stall)
    if (this.garageOn && m.preloadAll) { const ctx = this.warmCtx(); ctx.sceneKey = 'garage'; ctx.stop = () => !this.garageOn; m.preloadAll(this._carPend && this._carWant ? this._carWant : this.save.car, ctx); }   // [garage] centred on a pick still loading
    else m.preloadNeighbors(this._carPend && this._carWant ? this._carWant : this.save.car, this.warmCtx());
  }
  // [car] ctx.prepare runs the hidden copy through the same material wrapping as a shown car (reflect.setCar + level.polish), then hands the probe back
  warmCtx() { return { renderer: this.renderer.gl, scene: this.garageOn && this.garage ? this.garage.scene : this.scene, camera: this.camera, envMap: this.garageOn ? this.garageEnv() : this.reflect && this.reflect.probe ? this.reflect.probe.env : null,   // [preload] garageEnv
    prepare: (inst) => { const cur = this.model; if (!this.reflect || !cur) return; inst.root.visible = false; this.scene.add(inst.root); try { this.reflect.setCar(inst); } finally { this.scene.remove(inst.root); inst.root.visible = true; this.reflect.setCar(cur); } } }; }

  async loadMap(id) {
    const names = ['low', 'medium', 'high', 'ultra'], qn = names.includes(this.renderer.qualityName) ? this.renderer.qualityName : 'high';
    // [perf] the same map again is kept as built, unless the tier changed what the level builds (scatter density, LOD reach:
    // run/level.js LEVEL_QUALITY), e.g. Auto's deferred step down from mhigh to medium after a slow run: then it is rebuilt
    // here, behind the loading card that start() already shows, so the lighter level arrives with the lighter tier
    const wantQ = (this.renderer.qualityName === 'mhigh' && qn === 'high' ? LEVEL_QUALITY.mhigh : LEVEL_QUALITY[qn]) || LEVEL_QUALITY.high;
    if (this.mapId === id && this.level.terrain && (!this.level.q || this.level.q === wantQ)) return;
    try { (await import('./assets.js')).setTexQuality(this.renderer.qualityName); } catch (e) { /* the default */ }   // [texres] surface anisotropy for this tier
    const def = await prepareMap(MAPS[id]);
    await this.level.load(def, qn, this.renderer.q, (p, msg) => (this.booting ? this.boot_.set(0.06 + p * 0.82, msg || 'Loading') : this.menus.loading(true, (msg || 'LOADING').toUpperCase(), this.tip || TIPS[0], p * (this._loadScale ?? 1))));
    this.mapId = id;
    this.audio.setMap && this.audio.setMap(id, MAPS[id].audioLike ? { like: MAPS[id].audioLike } : undefined);   // per-map acoustics and ambience
    this.camera.far = this.level.farPlane || 9000; this.camera.updateProjectionMatrix();
    const env = this.level.env, L = this.level;
    L.sky.loadPanorama('../drift/art/sky_' + (env.skyPhoto || id), env.sunDir);   // [atmo] env.skyPhoto: borrow another map's sky photo
    setTimeout(() => { if (L.sky.uniforms.uPanoMix.value > 0.5 && this.mapId === id && L._envFor !== id) L.buildEnvironmentMap(); }, 2500);   // [ui] start() builds it behind the loading card
    const road = L.road;
    if (this.smoke) { this.smoke.clear(); this.smoke.setEnvironment({ sunDir: env.sunDir, sunColor: new THREE.Color(env.sunColor).multiplyScalar(env.sunIntensity || 3), ambient: new THREE.Color(env.hemiSky).multiplyScalar(env.ambient || 1), wind: new THREE.Vector3(1.2, 0, 0.6), groundY: (x, z) => road.surface(x, z, this.veh.hintS, _S).y, night: def.night ? 1 : 0 }); }
    if (this.exhaust && this.exhaust.setEnvironment) this.exhaust.setEnvironment({ sunColor: new THREE.Color(env.sunColor).multiplyScalar(env.sunIntensity || 3), ambient: new THREE.Color(env.hemiSky).multiplyScalar(env.ambient || 1), wind: new THREE.Vector3(1.2, 0, 0.6), night: def.night ? 1 : 0 });
    this.skids && this.skids.clear();
    this.renderer.fx.uVignette.value = env.vignette ?? 0.85;
    try { const D = await import('./detail.js'), A = await import('./assets.js'); await D.applyMapDetail(L, id, A); } catch (e) { console.warn('[detail]', e); }   // [texres2] fine grain on thinly textured surfaces (before the lamp-pool patch below counts samplers)
    this.reflect.setLevel(L, def);                                                // [render]
    this.fxw && this.fxw.setMap(id);                                              // [fx]
  }

  // ------------------------------------------------------------------ flow
  async start(mapId) {
    if (!MAPS[mapId]) mapId = 'lot';
    if (this.bootDone && !this._booted) { this._startPending = true; await this.bootDone; this._startPending = false; }   // [boot] see boot()
    this.prefetch && this.prefetch.pause();   // [preload] the map gets the whole connection: background downloads stop (resumed on the menus)
    this.audio.init && this.audio.init(); this.applySettings();
    this.state = 'loading'; this.hud.show(false); this.touch.show(false); this.menus.hideAll(); this.showroomOn = false;
    this.tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    this.save.map = mapId;   // the loading card reads the current map: set it before showing the card
    this.menus.loading(true, 'LOADING ' + MAPS[mapId].name, this.tip, 0); await painted();   // the card is on screen before any heavy work
    if (this.menus.loadingArt) { await this.menus.loadingArt(800); await painted(); }   // [ui] with the map's art in it
    this.syncGarage && this.syncGarage(); this.syncShowroomRes && this.syncShowroomRes();   // the car leaves the garage now, so its map shaders are warmed below
    this.applyDueTier();
    if (this.mp && this.mp.host) this.mp.hostGroup(mapId);   // [mp] the host takes the whole lobby along
    this._loadScale = 0.7;   // [ui] map load fills the bar to 70%; then streaming (70-80), shaders (80-96), first frames (96-99.5): 100% means ready
    try { await this.loadMap(mapId); } catch (e) { this._loadScale = 1; console.error(e); this.menus.loading(false); this.state = 'menu'; this.menus.showMain(); this.menus.toastModal && this.menus.toastModal('Could not load that map.'); return; }
    if (this._carLoad) { try { await this._carLoad; } catch (e) { /* falls back to the current model */ } }   // [qa] wait for a car picked in the garage that is still loading
    await this.ensureOwned();   // [career] a car only looked at in the garage is put back for the one you own
    this._loadScale = 1;
    // [ui] the card stays up until everything is in: queued texture / model loads, the sky panorama and the environment
    // map lit from it, every texture uploaded to the GPU, shaders compiled, then a few steady frames from the start line
    try { await this.settleLoads((f) => this.menus.loading(true, 'STREAMING TEXTURES', this.tip, 0.7 + 0.1 * f)); } catch (e) { console.warn('[load] settle', e); }
    try { await this.warmShaders((f) => this.menus.loading(true, 'PREPARING GRAPHICS', this.tip, 0.8 + 0.16 * f)); } catch (e) { /* first frames compile instead */ }
    // leave the garage view and settle the render size behind the card too, then show one finished frame at 100%
    this.syncGarage && this.syncGarage(); this.syncShowroomRes && this.syncShowroomRes();
    try { await this.firstFrames((f) => this.menus.loading(true, 'FINAL TOUCHES', this.tip, 0.96 + 0.035 * f)); } catch (e) { console.warn('[load] first frames', e); }
    try { await (await import('./prewarm.js')).warmHidden(this); } catch (e) { /* first use compiles */ }   // [preload] hidden parts in their final (probe-bound) state
    // [ui] 100% only now: the bar runs the last 3%, the run begins under the card, and the card is cut on the first frame
    // the world has been drawn (no fade, so neither the menu nor the title art can show through)
    await this.menus.loadingCut(() => { this.save.map = mapId; this.saveSoon(); this.begin(); }, () => !this.covered);
  }
  // [ui] behind the loading card: wait until no loader has anything in flight (checked over a few frames, since a model's
  // textures start after the model itself), build the environment map from the loaded sky, then upload every texture
  async settleLoads(progress, maxMs = 30000) {
    const t0 = performance.now(), base = LOADS.done;
    let calm = 0;
    while (performance.now() - t0 < maxMs) {
      const open = LOADS.started - LOADS.done, got = LOADS.done - base;
      progress && progress(open > 0 ? got / (got + open) : 1);
      calm = open > 0 ? 0 : calm + 1;
      if (calm >= 3) break;
      await new Promise((r) => (document.hidden ? setTimeout(r, 30) : requestAnimationFrame(() => setTimeout(r, 0))));
    }
    if (LOADS.started > LOADS.done) console.warn('[load] still waiting on', LOADS.started - LOADS.done, 'loads after', maxMs, 'ms: starting anyway');
    const L = this.level;
    if (L && L.sky && L.sky.uniforms.uPanoMix.value > 0.5 && L._envFor !== this.mapId) { L.buildEnvironmentMap(); L._envFor = this.mapId; }
    const gl = this.renderer.gl, seen = new Set();
    if (gl.initTexture) this.scene.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) for (const k in m) { const t = m[k]; if (t && t.isTexture && !seen.has(t) && t.image) { seen.add(t); try { gl.initTexture(t); } catch (e) { /* drawn on first use instead */ } } }
      if (o.material && o.material.uniforms) for (const k in o.material.uniforms) { const t = o.material.uniforms[k] && o.material.uniforms[k].value; if (t && t.isTexture && !seen.has(t) && t.image) { seen.add(t); try { gl.initTexture(t); } catch (e) { /* later */ } } }
    });
    progress && progress(1);
  }
  // [ui] the last step behind the card: the car on the grid, the camera where the run starts, and frames drawn until a few
  // in a row come in on time with nothing new loading (car reflections, shadows and LOD settle here, not on screen)
  async firstFrames(progress, need = 4, max = 40) {
    const road = this.level && this.level.road; if (!road || document.hidden) { progress && progress(1); return; }
    this.parkCar();
    const v = this.veh, cam = this.camera, fx = Math.sin(v.h || 0), fz = Math.cos(v.h || 0);
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone();
    cam.position.set(v.x - fx * 6.5, (v.y || 0) + 2.4, v.z - fz * 6.5); cam.lookAt(v.x + fx * 8, (v.y || 0) + 1, v.z + fz * 8); cam.updateMatrixWorld();
    let ok = 0, last = performance.now(), loads = LOADS.started;
    for (let i = 0; i < max && ok < need; i++) {
      try { this.reflect && this.reflect.update(1 / 60, cam, { menu: false }); } catch (e) { /* reflections settle in play */ }
      this.renderer.render(1 / 60, this.time);
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now(), dt = now - last; last = now;
      ok = dt < 70 && LOADS.started === loads && LOADS.started === LOADS.done ? ok + 1 : 0; loads = LOADS.started;
      progress && progress(Math.min(1, (i + 1) / max + ok / need));
    }
    cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(); this.renderer.pipe && this.renderer.pipe.resetHistory && this.renderer.pipe.resetHistory(); this.cam.init = false;
    progress && progress(1);
  }
  // [perf] three.js compiles a shader the first time its object is drawn, which freezes the game for up to seconds the
  // first time a new kind of object comes into view mid-drive. Behind the loading card: compile every material in the
  // scene (hidden ones too, in parallel where the GPU allows), then draw frames from points along the whole road so the
  // shadow, depth and post-processing variants are built as well.
  async warmShaders(progress) {
    const r = this.renderer, gl = r.gl, sc = this.scene, cam = this.camera, tr = this.level && this.level.track;
    let W = null; try { W = await import('./prewarm.js'); W.prepareFirsts(this); } catch (e) { /* built on first use */ }   // [preload] the wall-scuff decals
    // [preload] hidden meshes made visible to compile, the lights left as they are (prewarm.js unhide: a hidden light made
    // visible compiled every lit material with an extra shadow map, a variant never drawn)
    const show = W ? W.unhide(sc) : (() => { const h = []; sc.traverse((o) => { if (!o.visible) { h.push(o); o.visible = true; } }); return () => { for (const o of h) o.visible = false; }; })();
    progress && progress(0); await painted();
    // compile in slices (one top-level group at a time, a painted frame between) so the bar keeps moving
    try {
      const parts = sc.children.slice(), n = parts.length || 1;
      for (let i = 0; i < parts.length; i++) {
        const o = parts[i];
        if (gl.compileAsync) await compileIn(gl, o, cam, sc); else gl.compile(o, cam, sc);   // [preload7] compileIn: the group's own lamps counted once
        if (i % 3 === 2 || i === parts.length - 1) { progress && progress(0.4 * (i + 1) / n); await tick(); }
      }
    } finally { show(); }
    try { if (W) await W.warmStage(this, cam); } catch (e) { /* first particles compile instead */ }   // [preload] smoke, sparks, plumes
    progress && progress(0.4);
    if (!tr) { progress && progress(1); return; }
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone(), N = 12, a = tr.s0 ?? 0, b = tr.s1 ?? tr.length;
    const st = this.fxw && this.fxw.stage; if (st) st.active = () => true;   // [preload] the particle stage draws (empty) in these frames: its passes compile here, not at the first puff of smoke
    const pp = r.pipe, sp0 = pp ? pp.carSpeed : 0; if (pp) pp.carSpeed = 30;   // [preload] and the driving-only motion blur passes (they compiled ~1 s after GO)
    // [preload3] and a frame inside every tagged section of the road (tunnels, the island's glass tube, THE RING's void, Karst's
    // gallery ...), with the level's per-frame update run for that camera first: what those sections show only when the camera
    // is in them (the tube's sea, the void's sky, lights, LOD) is switched on, compiled and uploaded here, not on arrival
    const ss = []; for (let k = 0; k < N; k++) ss.push(a + (b - a) * (k + 0.5) / N);
    for (const t of (tr.tags || []).slice(0, 40)) { const m = (t.s0 + t.s1) / 2; if (m > a && m < b && !ss.some((x) => Math.abs(x - m) < 40)) ss.push(m); }
    const L = this.level;
    try {
      for (let k = 0; k < ss.length; k++) {
        const s = ss[k], x = tr.x(s), z = tr.z(s), y = tr.y(s);
        cam.position.set(x, y + 2.5, z); cam.lookAt(tr.x(s + 10), y + 1.2, tr.z(s + 10)); cam.updateMatrixWorld();
        if (k >= N && L && L.update) { try { L.update(0, this.time, cam, cam.position); } catch (e) { /* drawn as it is */ } }
        r.render(1 / 60, this.time); progress && progress(0.4 + 0.6 * (k + 1) / ss.length); await tick();
      }
    } finally { if (st) delete st.active; if (pp) pp.carSpeed = sp0; }
    if (L && L.update && ss.length > N) { try { const v = this.veh; cam.position.copy(p0); cam.updateMatrixWorld(); L.update(0, this.time, cam, v ? new THREE.Vector3(v.x, v.y || 0, v.z) : p0); } catch (e) { /* the first frame sets it */ } }
    try { if (W) await W.warmPasses(this); } catch (e) { /* first use compiles */ }   // [preload] passes not drawn above (motion blur), after these frames: they apply a tier change's new pass defines
    cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(); r.pipe && r.pipe.resetHistory(); this.cam.init = false;
  }
  // [perf] a tier change held over from the last run lands here: its new shader variants are compiled behind the loading card
  // (as start() does), not on the first frames of the run
  async restart() { this.menus.hideAll(); this.audio.pauseMusic && this.audio.pauseMusic(false);   // [pause] a retry keeps the song going
    if (this.applyDueTier()) { this.state = 'loading'; this.menus.loading(true, 'LOADING', this.tip || TIPS[0], 0.9); try { await this.warmShaders(); } catch (e) { /* first frames compile instead */ } try { await this.firstFrames(); } catch (e) { /* settles in play */ } if (this.mp && this.mp.host) this.mp.hostGroup(this.mapId); await this.menus.loadingCut(() => this.begin(), () => !this.covered); return; } if (this.mp && this.mp.host) this.mp.hostGroup(this.mapId); this.begin(); }   // [ui] a tier change: the same cut as start()
  applyTier(name) { this.renderer.applyQuality(name); this.level && this.level.setupShadows(this.renderer.q); const D = this.renderer.drs; if (D) { D.tierFloor = false; D.stuck = 0; } this.renderer.pipe && this.renderer.pipe.setScale(1); }
  applyDueTier() { const t = this._tierDue; this._tierDue = null; if (t && this.settings.quality === 'auto' && t !== this.renderer.qualityName) { this.applyTier(t); return true; } return false; }
  begin() {
    const def = MAPS[this.mapId];
    this.parkCar();
    this.scoring.reset(); this.skids && this.skids.clear(); this.smoke && this.smoke.clear(); resetCones(this.level);
    this.damage && this.damage.reset();   // [dmg]
    this.run = { countdown: 3.4, last: 4, time: 0, finished: false, finishT: 0, wrongT: 0, limit: def.timeLimit || 0, free: !!def.free, loop: !!(this.level.road && this.level.road.loop), lap: 1, laps: [], cross: 0, lapScore0: 0, lapTime0: 0, best0: this.save.bests[this.mapId] || null, circuit: isLapMap(def), lapBest0: (this.save.lapBests || {})[this.mapId] || null };   // [lap] circuit: best lap time instead of score   // [lb] best0: the best before this run (loop maps update bests lap by lap)
    this.state = 'countdown'; this.fade = 1; this.cam.init = false; this.acc = 0;
    if (this.mp && this.mp.holdFor && this.mp.holdFor(this.mapId)) { this.run.hold = true; this.run.holdT = 0; }   // [mp] wait on the grid until everyone has loaded
    document.body.classList.add('ingame');
    this.hud.reset(); this.hud.show(true);   // [lead] no map title / description at the start: just the countdown
    if (this.input.gyroActive) this.input.calibrate();
    this.updateTouch(); this.last = performance.now();
  }
  parkCar() {
    const road = this.level.road; if (!road) return;
    const p = road.startPose(_S);
    const slot = this.mp && this.state !== 'menu' && this.mp.gridSlot ? this.mp.gridSlot(this.mapId) : null;   // [mp] realistic mode: side by side on the grid
    if (slot) { const fx = Math.sin(p.h), fz = Math.cos(p.h), rx = -Math.cos(p.h), rz = Math.sin(p.h); p.x += rx * slot.side - fx * slot.back; p.z += rz * slot.side - fz * slot.back; }
    this.veh.reset(p.x, p.z, p.h, 0); this.veh.hintS = p.s; this.veh.y = road.surface(p.x, p.z, p.s, _S).y; this.syncCar(0);
  }
  // [device] touch UI <-> computer UI without a reload: input mode, on-screen pedals, and the menu on screen rebuilt
  deviceChanged(touch) {
    const inp = this.input;
    if (inp && !touch && (inp.mode === 'touch' || inp.mode === 'gyro')) { if (inp.gyroActive && inp.disableGyro) inp.disableGyro(); inp.mode = 'keys'; }
    else if (inp && touch && inp.mode === 'keys') inp.mode = 'touch';
    if (this.touch && this.updateTouch) this.updateTouch();
    if (this.menus && this.menus.deviceRefresh) this.menus.deviceRefresh();
  }
  updateTouch() { const on = (this.state === 'play' || this.state === 'countdown') && this.isTouch && !this.remote.active; this.touch.show(on, { gyro: this.input.mode === 'gyro' }); if (this.input.touch) this.input.touch.active = on; }
  pause() { if (this.state !== 'play' && this.state !== 'countdown') return; this.pausedFrom = this.state; this.state = 'paused'; this.touch.show(false); this.audio.suspend && this.audio.suspend(true); this.audio.pauseMusic && this.audio.pauseMusic(true); this.menus.showPause(); }   // [pause] the song holds its spot
  resume() { this.menus.hideAll(); this.input.trig && Object.keys(this.input.trig).forEach((k) => { this.input.trig[k] = false; }); this.state = this.pausedFrom || 'play'; this.audio.suspend && this.audio.suspend(false); this.audio.pauseMusic && this.audio.pauseMusic(false); if (this.input.gyroActive) this.input.calibrate(); this.updateTouch(); this.last = performance.now(); }
  toMenu() { this.applyDueTier(); this.state = 'menu'; this.run = null; this.hud.show(false); this.touch.show(false); document.body.classList.remove('ingame'); this.audio.suspend && this.audio.suspend(false); this.audio.pauseMusic && this.audio.pauseMusic(false); this.parkCar(); this.cam.init = false; this.saveSoon(); this.menus.showMain(); this.intro && this.intro.play('light'); }   // [intro] the light version
  halt() { this.halted = true; this.state = 'halted'; this.audio.suspend && this.audio.suspend(true); this.hud.show(false); this.touch.show(false); this.canvas.style.display = 'none'; }
  // [fin] after the finish: no throttle, clutch in, a light drag of the brake, the wheel left where it was at the line
  isModded() { return !!(this.career && this.career.modded(this.save.car)); }   // [lbcar]
  coastDrive(R, inp) { if (R.finSteer == null) R.finSteer = clamp(inp.steer || 0, -1, 1) * 0.6; return { steer: R.finSteer, throttle: 0, brake: 0.12, handbrake: 0, clutch: true }; }
  finish() {
    const def = MAPS[this.mapId], sc = this.scoring, R = this.run; if (R.finished) return;
    R.finished = true; sc.finish();
    if (R.circuit) { this.finishLaps(def, sc, R); return; }   // [lap]
    const lapBest = R.loop && !def.laps && R.laps.length ? Math.max(...R.laps.map((l) => l.score)) : null, score = lapBest ?? sc.score, t = def.targets || {};   // [lb] loop maps (ended from pause) score their best lap, like bests and the per-lap targets
    const stars = lapBest !== null ? (score >= t.gold ? 3 : score >= t.silver ? 2 : score >= t.bronze ? 1 : 0) : sc.stars(def.targets), prev = R.loop ? R.best0 : this.save.bests[this.mapId], isBest = !prev || score > prev.score;   // [lb]
    if (isBest && !R.free && (!R.loop || def.laps)) this.save.bests[this.mapId] = { score: sc.score, stars, time: +sc.stats.time.toFixed(2), car: this.save.car, modded: this.isModded() };   // [lb] loop bests are saved in lapDone()
    this.saveSoon();
    const i = MAP_ORDER.indexOf(this.mapId);
    this.results = { practice: !!R.free, map: this.mapId, mapName: def.name, car: this.save.car, modded: this.isModded(), score, laps: R.loop ? R.laps.slice() : undefined, best: prev ? prev.score : null, isBest, stars, targets: def.targets, time: sc.stats.time, longestChain: sc.stats.longestChain, bestAngle: Math.round(sc.stats.bestAngle), topSpeedKmh: Math.round(sc.stats.topSpeed), hits: sc.stats.hits, drifts: sc.stats.drifts, wallTaps: sc.stats.wallTaps, links: sc.stats.links, next: MAP_ORDER[i + 1] || null };   // [lb] score + laps
    this.payRun(R.free ? null : driftPay(def, score, isBest));   // [career]
    this.audio.play('bank', { intensity: 1 }); this.hud.toast(R.free ? 'SESSION OVER' : 'RUN COMPLETE', R.free ? '' : score.toLocaleString('en-US') + ' PTS', 2.2);   // [lb] score ([ui] none on practice maps)
  }

  // [lap] a circuit session ends from pause (END SESSION): the results rank its best lap time (lower is better); no drift score
  finishLaps(def, sc, R) {
    const times = R.laps.map((l) => l.time).filter((t) => t > 0), best = times.length ? Math.min(...times) : null, prev = R.lapBest0 ? R.lapBest0.time : null;
    const isBest = best !== null && (prev === null || best < prev), i = MAP_ORDER.indexOf(this.mapId);
    this.saveSoon();
    this.results = { lapMode: true, practice: false, map: this.mapId, mapName: def.name, car: this.save.car, modded: this.isModded(), score: 0, bestLap: best, lastLap: times.length ? times[times.length - 1] : null, prevBestLap: prev, laps: R.laps.slice(), isBest, stars: 0, time: sc.stats.time, longestChain: sc.stats.longestChain, bestAngle: Math.round(sc.stats.bestAngle), topSpeedKmh: Math.round(sc.stats.topSpeed), hits: sc.stats.hits, drifts: sc.stats.drifts, wallTaps: sc.stats.wallTaps, links: sc.stats.links, next: MAP_ORDER[i + 1] || null };
    this.payRun(lapPay(this.mapId, times));   // [career] circuits pay by lap time against the targets, not by drift points
    this.audio.play('bank', { intensity: 1 }); this.hud.toast('SESSION OVER', best !== null ? 'BEST LAP ' + fmtLap(best) : '', 2.2);
  }

  // [career] money for the run (career mode only): results.pay = { lines, total, money } for the results card
  payRun(p) {
    if (!this.results || !this.career) return;
    // [modshop] REP for the run (money or not): the MOD SHOP's steps unlock by REP level
    { const r = this.results, n = r.practice ? 0 : runRep(p, r.stars); const g = this.career.addRep(n); r.rep = { n: g.n, up: g.up, ...this.career.level }; this.saveSoon(); }
    if (this.career.creative) { this.results.pay = { creative: true }; return; }
    if (!p) { this.results.pay = null; return; }
    this.career.earn(p.total); this.saveSoon();
    this.results.pay = { lines: p.lines, total: p.total, money: this.career.money };
  }
  // a lap of a closed circuit: there is no finish, every lap is scored on its own and the best one is kept
  lapDone() {
    const R = this.run, sc = this.scoring, def = MAPS[this.mapId], total = sc.score + Math.round(sc.chain);
    const lap = { score: total - R.lapScore0, time: +(R.time - R.lapTime0).toFixed(2) }; R.laps.push(lap); R.lap = R.laps.length + 1; R.lapScore0 = total; R.lapTime0 = R.time;
    if (R.circuit) {   // [lap] circuits keep the fastest lap per map (save.lapBests) and announce the time
      const lb = this.save.lapBests || (this.save.lapBests = {}), pb = lb[this.mapId], best = !pb || lap.time < pb.time;
      if (best) { lb[this.mapId] = { time: lap.time, car: this.save.car }; this.saveSoon(); }
      this.hud.toast('LAP ' + R.laps.length + (best ? ' · NEW BEST' : ''), fmtLap(lap.time), 2.4); this.audio.play('bank', { intensity: best ? 1 : 0.6 });
      return;
    }
    const t = def.targets || {}, stars = lap.score >= t.gold ? 3 : lap.score >= t.silver ? 2 : lap.score >= t.bronze ? 1 : 0, prev = this.save.bests[this.mapId];
    const best = !def.laps && (!prev || lap.score > prev.score); if (best) { this.save.bests[this.mapId] = { score: lap.score, stars, time: lap.time }; this.saveSoon(); }
    this.hud.toast('LAP ' + R.laps.length + (def.laps ? ' / ' + def.laps : '') + (best ? ' · NEW BEST' : ''), lap.score.toLocaleString('en-US') + ' PTS', 2.4); this.audio.play('bank', { intensity: best ? 1 : 0.6 });
    if (def.laps && R.laps.length >= def.laps && !R.finished) this.finish();   // [lead] fixed-lap race: done after the last lap
  }

  // ------------------------------------------------------------------ loop
  // [rp] the frame-rate governor now lives in the renderer (Renderer.autoScale: dynamic resolution from the frame interval and
  // GPU timer queries, no target reallocation hitch); it gets the true frame interval here, the physics step stays clamped.
  // [prio] Screen Wake Lock while a run is on (countdown, driving): the display never dims or sleeps mid-run, and so the OS
  // never hides the page (a hidden page has its frames throttled and the game pauses). Released in menus, pause and results;
  // the browser drops it by itself when the tab is hidden, and it is asked for again once the run is on screen. A refusal
  // (no user gesture yet, battery saver) is retried after 5 s. Unsupported browsers: nothing happens.
  keepAwake() {
    const want = (this.state === 'play' || this.state === 'countdown') && !document.hidden, wl = navigator.wakeLock;
    if (want && wl && !this._wl && !this._wlP && performance.now() > (this._wlNo || 0)) {
      try { this._wlP = wl.request('screen').then((w) => { this._wl = w; w.addEventListener('release', () => { if (this._wl === w) this._wl = null; }); }, () => { this._wlNo = performance.now() + 5000; }).finally(() => { this._wlP = null; }); } catch (e) { this._wlNo = performance.now() + 5000; }
    } else if (!want && this._wl) { const w = this._wl; this._wl = null; w.release().catch(() => {}); }
  }
  loop(now) { if (this.halted) return; requestAnimationFrame((t) => this.loop(t)); let dt = (now - this.last) / 1000; this.last = now; if (!(dt > 0)) dt = 0.016; this.renderer.frameDt = dt; this.trackLoad(dt); this.keepAwake(); this.step(Math.min(dt, 0.05)); if (this.mp) { try { this.mp.update(Math.min(dt, 0.1)); } catch (e) { /* never stop the game for the lobby */ } } }
  // [lead] fast frame-time watch (~0.25 s): frameLoad drops toward 0.4 when frames run long (a crash, a big smoke cloud) and
  // climbs back to 1 once they are on time; the effects scale their smoke budget by it, so spikes do not cost the 60
  trackLoad(dt) { if (!(dt > 0) || dt > 0.25) return; const hz = (this.renderer.drs && this.renderer.drs.hz) || 60, fm = 1 / hz; this._ema = this._ema ? this._ema + (dt - this._ema) * Math.min(1, dt / 0.25) : dt; const want = this._ema > fm * 1.08 ? Math.max(0.4, (this.frameLoad ?? 1) - dt * 2.5) : Math.min(1, (this.frameLoad ?? 1) + dt * 0.4); this.frameLoad = want; }
  step(dt) {
    this.time += dt; const t = this.time;
    this.remote.poll();
    // [lead] outside a race, keep the phone's dash alive (twice a second) so a paired phone reads CONNECTED in the menus too
    if (this.state !== 'play' && this.state !== 'countdown' && this.remote.connected && (this._idleHud = (this._idleHud || 0) - dt) <= 0) { this._idleHud = 0.5; this.remote.hudT = 0; this.remote.hud(0, { spd: 0, gear: 0, rpm01: 0, score: 0, mult: 1, slip: 0, ang: 0, drift: 0, grade: '', unit: this.settings.units === 'mph' ? 'mph' : 'kmh' }); }
    const inp = this.input.update(dt), R = this.run, v = this.veh;
    if (this.input.trig && this.input.trig.transmission) { this.input.trig.transmission = false; this.saveSoon(); }   // touch layer flipped auto/manual
    // the engine is heard only while driving. [garage] the garage is silent but for the menu song and the UI ticks (the
    // world gate stays shut: no idle, no revs, no engine start on a car swap)
    const aud = this.state === 'play' || this.state === 'countdown' || !!this._rev;   // [career] or a shop sound preview
    if (this._rev && this.state !== 'play' && this.state !== 'countdown') this.revStep(dt);
    else if (this._rev) { const R = this._rev; this._rev = null; this.voiceCar(R.car); if (this.audio.setPreviewGain) this.audio.setPreviewGain(0); }   // [level] a run started mid-sample: the car's own voice at its normal level
    if (aud !== this._aud) { this._aud = aud; this.audio.suspend && this.audio.suspend(!aud); }
    // [intro] nothing while the title waits for PRESS ANY KEY: the intro starts the menu song itself, on the press
    // [music] three slots: menu (title, map select), garage (car select), drive (countdown → the finish; the results fade it out); loading keeps what plays
    if (this.audio.setMusic) { const st = this.state; if (st !== 'loading' && st !== 'title') this.audio.setMusic(st === 'menu' && this.showroomOn ? 'garage' : st === 'countdown' || st === 'play' || st === 'paused' ? 'drive' : st === 'results' || st === 'halted' ? null : 'menu'); }   // [music] a finished run's song fades out over the results
    else if (this.audio.setGarage) this.audio.setGarage(this.state === 'menu' && !!this.showroomOn);
    this.syncShowroomRes();   // full-resolution garage
    this.syncGarage();        // [garage] the garage scene while the garage page is open
    // [uiv2] off the garage on a menu: keep its first frame compiled for the car and tier now on show (Auto may change the
    // tier a few seconds after boot; prewarmGarage returns at once while nothing changed)
    if (!this.garageOn && (this.state === 'menu' || this.state === 'title') && this.garage && this.time - (this._gwT || 0) > 1) { this._gwT = this.time; this.prewarmGarage(); }
    if (this.state === 'menu' && !this._pfOn) this.startPrefetch();   // [preload] past the title: the background download starts
    // menu pages that sit on the title art need no 3D frame at all
    const covered = ((this.state === 'menu' || this.state === 'title' || this.state === 'boot') && !this.showroomOn) || this.state === 'loading';   // [lead] nothing to draw behind the loading card: the load gets the whole frame
    if (covered !== this.covered) { this.covered = covered; this.boot_ && this.boot_.setArt(covered); if (!covered) this.cam.init = false; }
    if (covered) return;
    if (this.state === 'play' || this.state === 'countdown') {
      if (inp.pause) { this.pause(); }
      if (inp.camera) { const m = ['chase', 'far', 'hood']; this.cam.mode = m[(m.indexOf(this.cam.mode) + 1) % 3]; this.settings.camera = this.cam.mode; this.saveSoon(); this.audio.play('ui'); }
    }
    if (this.audio.horn && v) { const o = this._hornO || (this._hornO = { id: '', pos: { x: 0, y: 0, z: 0 }, inside: false, dist: 6 }), cp = this.camera.position; o.id = this.modelId || this.save.car; o.pos.x = v.x; o.pos.y = (v.y || 0) + 0.6; o.pos.z = v.z; o.inside = this.cam.mode === 'hood'; o.dist = Math.hypot(cp.x - o.pos.x, cp.y - o.pos.y, cp.z - o.pos.z) || 6; if (this.audio.horn((this.state === 'play' || this.state === 'countdown') && !!inp.horn, o) === false) this.hud.popup('NO HORN', 'info'); }   // [horn] H / L3 while driving (src/drift/horn.js: each car's real horn, or none)
    if (this.state === 'countdown') {
      if (R.hold) { if ((R.holdT = (R.holdT || 0) - dt) <= 0) { R.holdT = 1; const w = this.mp ? this.mp.waitingNames() : ''; this.hud.banner('WAITING FOR PLAYERS', w ? 'Loading: ' + w : 'Starting…', 1.4); } } else
      {
        R.countdown -= dt; const n = Math.ceil(R.countdown - 0.4);
        if (n !== R.last && n <= 3) { R.last = n; if (n >= 1) { this.hud.countdown(String(n)); this.audio.play('count'); } }
        if (R.countdown <= 0.4) { this.state = 'play'; this.hud.countdown('GO'); this.audio.play('go'); }
      }
      this.simulate(dt, { steer: inp.steer, throttle: inp.throttle, brake: 0, handbrake: 1, clutch: true }, false);
    } else if (this.state === 'play') {
      if (inp.reset) this.resetCar();
      const drive = R.finished ? this.coastDrive(R, inp) : inp;   // [fin] past the line the driver lets go: the car coasts on, wheel held, into the barriers
      this.simulate(dt, drive, !R.finished);
      R.time += dt;
      if (!R.finished) {
        const road = this.level.road, tr = this.level.track;
        if (R.loop) { while (R.cross > R.laps.length) this.lapDone(); const bl = R.laps.reduce((m, l) => (m === null || l.time < m ? l.time : m), null); this.level.lapInfo = { lap: R.lap, time: R.time - R.lapTime0, best: bl }; }   // live timing board on loop maps
        else if (!R.free && v.hintS >= road.sFinish) this.finish();
        if (R.limit && R.time >= R.limit) this.finish();
        const along = v.vx * Math.sin(tr.heading(v.hintS)) + v.vz * Math.cos(tr.heading(v.hintS));
        R.wrongT = !R.free && along < -4 ? R.wrongT + dt : 0;
        this.hud.setWarning(R.wrongT > 1.2 ? 'WRONG WAY' : null);
        this.watchOffTrack(dt);   // [sak] off-track respawn
      } else { R.finishT += dt; if (R.finishT > 2.2) { this.state = 'results'; this.hud.show(false); this.touch.show(false); document.body.classList.remove('ingame'); this.menus.showResults(this.results); } }
    } else if (this.state !== 'paused' && this.state !== 'loading') {
      this.simulate(dt, this.state === 'results' && R && R.finished ? this.coastDrive(R, inp) : { steer: 0, throttle: 0, brake: 0, handbrake: 1, clutch: false }, false);   // [fin] still coasting behind the results
      if (this.garageOn) this.garage.placeCar(this.model);   // [garage] on the turntable (the physics stays parked on the map)
      // [roster] garage: the phone (tilt), keys or mouse steer the turntable car's front wheels live, to the car's real lock
      // (carspecs via buildSpec), damped, back to centre on release
      if (this.garageOn && this.model && this.model.steer && this.model.steer.length) {
        const sp = this.carOf(this.save.car)._spec || {}, tgt0 = -clamp(inp.steer || 0, -1, 1) * (sp.steerLock || 0.6);
        const tgt = this.previewSteer != null ? this.previewSteer : this.garage.spin && this.garage.spin.drag ? (this._gSteer || 0) : tgt0;   // [garage] spinning the car by mouse does not steer it; [modshop] an angle kit previews at its lock
        this._gSteer = (this._gSteer || 0) + (tgt - (this._gSteer || 0)) * Math.min(1, dt * 7);
        for (const s of this.model.steer) s.rotation.y = this._gSteer;
      } else this._gSteer = 0;
    }
    this.updateCamera(dt, t);
    this.level.focusS = v.hintS;
    if (!this.garageOn) this.level.update(dt, t, this.camera, _v.set(v.x, v.y, v.z));   // [garage] the map sleeps while the garage is shown
    this.fxw && this.fxw.update(this.state === 'paused' ? 0 : dt, t);
    this._waterFx && this._waterFx.update(this.state === 'paused' ? 0 : dt, this.camera);   // [coll] foam, ripples, bubbles, underwater tint             // [fx] before smoke.update (it emits into the pools)
    if (this.smoke) this.smoke.update(this.state === 'paused' ? 0 : dt, this.camera);
    this.fade = Math.max(0, this.fade - dt * 1.4); this.shake = Math.max(0, this.shake - dt * 3);
    const fx = this.renderer.fx, live = this.state === 'play';
    fx.uFade.value = this.fade; fx.uFlash.value = 0; fx.uDamage.value = 0;
    fx.uRadial.value = live ? clamp((v.speed - 30) / 60, 0, 0.35) : 0; fx.uAberration.value = 0.0008 + (live ? clamp(v.speed / 90, 0, 1) * 0.0012 : 0);
    const sp = this.level.sunScreen(this.camera, this._sun || (this._sun = {}));
    fx.uSunPos.value.set(sp.x, sp.y); fx.uSunVis.value = damp(fx.uSunVis.value, sp.vis, 5, dt);
    if (this.garageOn) this.garage.update(dt, t, this.camera, this.renderer.q);   // [garage] floor mirror, no sun / fog
    this.reflect.update(dt, this.camera, { menu: this.state === 'title' || this.state === 'menu' || this.state === 'results' || this.state === 'boot', showroom: !!this.showroomOn, photo: this.photo || null });   // [rp] before the main render; menus get depth of field, driving gets motion blur (this.photo = { aperture, focus } is the photo-mode hook)
    if (this.renderer.pipe && this.renderer.pipe.setWheels) this.renderer.pipe.setWheels(this.model && this.model.wheels, this.veh && this.veh.spin, this.state === 'paused' ? 0 : dt);   // [mb] rim blur by the wheels' spin
    if (this.renderer.pipe) this.renderer.pipe.shake = this.state === 'play' ? this.shake * (this.settings.shake ?? 1) : 0;   // [mb2] crash shake blurs the whole view
    this.renderer.render(dt, t);
    if (this.state === 'play' || this.state === 'countdown') this.pushHUD(dt);
  }

  resetCar() {
    // [respawn] the R key: the same rule as an off-track respawn (respawnS: 10 m before the last point on the course)
    const R = this.run; if (R) { R.sink = null; R.fall = null; R.tip = null; R.roll = null; R.offT = 0; R.stuckT = 0; R.near = null; R.stk = null; R.lava = null; R.onJump = null; }   // [qa] R while sinking / fading off the edge: the pending respawn must not drag the car back down
    this.placeOnRoad(this.respawnS()); this.scoring.lose('RESET'); this.cam.init = false; this.fade = 0.6;
    this.skids && [0, 1, 2, 3].forEach((i) => this.skids.lift(i));
    this.damage && this.damage.reset();   // [dmg] R: a fresh car
  }
  // [respawn] respawn.js: the last on-course point (lap-unrolled, the level the car is on), the course distance 10 m before it,
  // the car put on the center line there; here the game's own per-car state (vertical model, wheel ride, swept guard) starts over
  trackLastOn(dt) { return trackLastOn(this.level.road, this.run, this.veh, this._air, dt, this._lo || (this._lo = {})); }
  respawnS(s) { return respawnS(this.level.road, this.run, this.veh, s, this.level.solids); }
  placeOnRoad(S) {
    placeOnRoad(this.level.road, this.veh, S);
    if (this._air) this._air.live = false; this._ride = null; this._sw = null; if (this._wh) this._wh.fill(0); this._wallT = 9;
    return S;
  }

  // [sak] Off-track respawn. Any map: the car more than 8 m below the road (fell off a drop). Maps with `respawnOff`
  // (open edges, e.g. Sakura Pass): also 2.5 m below the road past the edge, or more than respawnOff.far metres (default 14)
  // beyond it, for respawnOff.time seconds (default 1.5). The screen fades out while it counts, then the car is put back on
  // the course 10 m before the last point it was on it, facing along it, stopped ([respawn] respawnToTrack, public).
  watchOffTrack(dt) {
    const R = this.run, road = this.level.road, v = this.veh; if (!R || !road || R.finished) return;   // [off] practice maps too (no points to lose)
    const def = MAPS[this.mapId] || {}, O = def.respawnOff || null, i = Math.max(0, Math.min(road.n - 1, Math.round(v.hintS / road.ds)));
    const below = (this.level.track.y(v.hintS) + (road.lift ? road.lift[i] : 0)) - (v.y ?? 0), beyond = Math.abs(v.t || 0) - (road.rw[i] + road.railOff);
    if (!Number.isFinite(v.x + v.z + (v.y ?? 0))) { this.respawnToTrack(); return; }   // [respawn] never lost to a bad number
    this.trackLastOn(dt);   // [respawn] the last point the car was on the course
    // [lead] into the water (maps with `waterFall: { below }`, e.g. the harbor quay edge): past the edge and `below` metres
    // under the road = the water surface. A splash, the car sinks nose-first for ~2 s, then it is put back where it went in.
    const WF = def.waterFall;
    // [coll] now a rigid-body fall: over the edge it tips, falls, splashes and sinks (waterfall.js); the old sink below stays for safety
    if (watchFall(this, dt)) return;
    if (R.tip && R.sink == null) { if (R.tip.t > 6) this.respawnToTrack(R.tip.H.back); return; }   // [lava2] on its way into the chasm (it sets R.sink in the melt); never stuck there
    // [offroad] rolled over: once it has come to rest (still 1 s, or 6 s at most) a short fade and back on the course
    if (R.roll && R.roll.tumble) { const T = R.roll.tumble; this.fade = Math.max(this.fade, Math.min(1, Math.max((T.still - 0.5) / 0.5, (T.t - 5.5) / 0.5))); if (R.roll.done) this.respawnToTrack(); return; }
    if (WF && R.sink == null) { const wY = overWater(this, WF); if (wY !== null) { startFall(this, wY); return; } }
    if (WF && R.sink == null && beyond > 0 && below > (WF.below ?? 2.4) && (!WF.where || WF.where(v.hintS, this.level.track))) {   // [isl2] where(s, track): only over water there (Volcano Island: the jetty, not the cliff top)
      R.sink = 0; R.sinkS = v.hintS; R.sinkY = v.y ?? 0; R.offT = 0;
      this.fxw && this.fxw.splash && this.fxw.splash(v.x, R.sinkY, v.z, v.vx, v.vz, Math.hypot(v.vx, v.vz));
      this.audio && this.audio.play && this.audio.play('crash', { intensity: 0.5 });
      if (this.scoring && !R.free) this.scoring.lose('SPLASH');
    }
    if (R.sink != null) {
      R.sink += dt;
      if (R.sink > 1.3) this.fade = Math.max(this.fade, Math.min(1, (R.sink - 1.3) / 0.5));
      if (R.sink > 2.0) { R.sink = null; this.respawnToTrack(R.sinkS); }
      return;
    }
    // [off] any map: the car's real 3D distance to the drivable surface (road.nearest: the whole course, so it cannot lose the
    // car after a jump, a fall or a cut across a hairpin), ten times a second. More than OFF_DIST metres from it for ~1 s = lost:
    // back on the road. Falling (far under the surface past its edge) fades within half a second. Circuits and the airfield
    // count their runoff (up to the barrier line) as surface; a map can set respawnOff.edge.
    const N = this.nearRoad(dt), dOff = N ? N.d : 0;
    const gBeyond = N ? N.beyond + this._offEdge - road.railOff : beyond, gBelow = N ? -N.dy : below;   // past the rail line / under the surface
    const Air = this._air, aloft = !!(Air && Air.live && Air.on && Air.t < 4 && N && N.dy > 0);   // [isl4] a long flight off a jump, high over a road that drops away under it, is not lost: only once it comes down
    // [respawn] also into a void (THE RING's open edges): 25 m under the nearest surface anywhere, or 3 s in the air away from it
    const voidFall = gBelow > 25 || !!(Air && Air.live && Air.on && Air.t > 3 && dOff > 4);
    const falling = (N && N.beyond > 0.5 && gBelow > 8) || (!!O && gBeyond > 0 && gBelow > 2.5) || voidFall, off = falling || (dOff > OFF_DIST && !aloft);
    R.offT = off ? (R.offT || 0) + dt : 0;
    const wait = falling ? 0.45 : OFF_TIME;
    if (R.offT > 0) this.fade = Math.max(this.fade, Math.min(1, (R.offT - (wait - Math.min(wait, 0.35))) / Math.min(wait, 0.35)) + dt * 1.4);   // black over the last 0.35 s only: a wide slide that comes back stays clear
    if (R.offT > wait) { R.offT = 0; this.respawnToTrack(); }
    // [hs] stuck off the road on any map (a ditch, a hollow, the nose in a bank), or [stuck] pinned against a barrier, a post or a
    // rock anywhere (on the tarmac too: city and harbor walls stand right at the road's edge) → a short fade and back on the
    // course a few metres behind, facing along it (respawnToTrack). The R key does the same at any time (resetCar).
    const offTar = (N ? N.beyond > 0.05 : beyond > -0.6) || (v.surf && v.surf.some((k) => k !== 'road' && k !== 'kerb'));
    this.watchStuck(dt, off, offTar);
  }
  // [stuck] Measured as the car's NET displacement over a window, never as path length or speed: wheels spinning against a
  // wall, or a car shoved back and forth by the contact solver every step, cover ground on paper but stay where they are.
  // While a pedal is held in one direction, the position is sampled every 0.25 s; stuck = every sample of the last T seconds
  // within D metres of where the car is now. Two cases:
  //   off the tarmac (ditch, bank, rock): throttle or brake held, T 3 s, D 3 m (as before);
  //   pushing into something (a barrier, wall, post or rock touched in the last 0.5 s) anywhere, with the throttle held and
  //   under 2 m/s in the direction the gearbox drives: T 2.5 s, D 1.5 m.
  // The window restarts when the pedal is let go (over 0.6 s) or the drive direction flips (into reverse, back to first), so a player
  // backing out of a wall is never reset: by the time the new window is full the car has moved away. A deliberate burnout
  // on the open road touches nothing and stays on the tarmac, so it never counts.
  watchStuck(dt, off, offTar) {
    const R = this.run, v = this.veh, K = R.stk || (R.stk = { p: [], acc: 0, dir: 0, idle: 0 });
    this._wallT = (this._wallT ?? 9) + dt;
    const dir = v.gear === -1 ? -1 : v.gear >= 1 ? 1 : 0, drive = dir !== 0 && v.throttle > 0.3;
    const wall = drive && this._wallT < 0.5 && dir * (v.u || 0) < 2, rough = offTar && (drive || v.brake > 0.3);
    const T = wall ? 2.5 : 3, D = wall ? 1.5 : 3;
    K.idle = wall || rough ? 0 : K.idle + dt;   // a pedal lifted for a moment (pumping the gas against the wall) keeps the window
    if (off || K.idle > 0.6 || dir !== K.dir) { K.p.length = 0; K.acc = 0; K.dir = dir; R.stuckT = 0; return; }
    K.acc -= dt; if (K.acc <= 0 || !K.p.length) { K.acc = 0.25; K.p.push(v.x, v.z); if (K.p.length > 2 * (T / 0.25 + 1)) K.p.splice(0, 2); }
    let far = 0; for (let i = 0; i < K.p.length; i += 2) far = Math.max(far, Math.hypot(v.x - K.p[i], v.z - K.p[i + 1]));
    const span = (K.p.length / 2 - 1) * 0.25;
    if (far > D) { K.p.splice(0, K.p.length - 2); R.stuckT = 0; return; }   // moving: start over from the latest sample
    R.stuckT = span + (0.25 - K.acc);
    if (R.stuckT > T - 0.4) this.fade = Math.max(this.fade, Math.min(1, (R.stuckT - (T - 0.4)) / 0.4) + dt * 1.4);
    if (R.stuckT > T) { R.stuckT = 0; K.p.length = 0; this.respawnToTrack(); }
  }
  // [off] the closest point of the drivable surface (road.nearest over the whole course), refreshed ten times a second (and at
  // once after a respawn). When the physics' local lookup has lost the road (it searches 18 m round v.hintS: a cut across a
  // hairpin, a jump, a fall onto the leg below), v.hintS is moved to the true nearest point so grip and height follow again.
  nearRoad(dt) {
    const road = this.level.road, v = this.veh, R = this.run; if (!road || !R) return null;
    if (this._offRoad !== road) { const def = MAPS[this.mapId] || {}, o = road.opts || {}; this._offRoad = road; this._offEdge = (def.respawnOff && def.respawnOff.edge) ?? (o.barrier === 'circuit' || o.style === 'pad' ? road.railOff : 0); R.near = null; }
    R.nearT = (R.nearT ?? 0) - (dt || 0);
    if (R.near && R.nearT > 0) return R.near;
    R.nearT = 0.1; const N = R.near || (R.near = {}); road.nearest(v.x, v.y ?? 0, v.z, this._offEdge, N);
    const local = Math.abs(v.t || 0) - (road.rw[Math.max(0, Math.min(road.n - 1, Math.round(v.hintS / road.ds)))] + this._offEdge), dS = Math.abs(N.s - v.hintS);
    if (dS > 12 && local > N.beyond + 3 && (!road.loop || dS < 150) && Math.abs(N.dy) < 6) { v.hintS = N.s; road.surface(v.x, v.z, v.hintS, _S); v.s = _S.s; v.t = _S.t; }
    return N;
  }
  // ---------------------------------------------------------------- [isl4] vertical model (maps with `air`: Volcano Island)
  // [edge] Also on every map with terrain: off a mountain road's edge the car leaves the ground and falls, instead of being held
  // to the cliff face and pushed down and out along its slope. There only a real drop (6 cm under the ballistic path in one
  // step) lifts the car, never road or wheel-height noise, and a (re)start begins moving along the ground's slope.
  // The car's height is no longer glued to the ground: it follows the ground while the ground holds it, and is ballistic when
  // the ground falls away faster than gravity can pull it down (off the fissure ramp's lip; a hop off the edge lip at speed).
  // In the air the tires have no grip and the attitude it left with is held, easing toward the flight path; it lands with a
  // thump scaled by the closing speed. Called once per physics step, before v.step; airPost after it.
  airStep(v, road) {
    const def = MAPS[this.mapId]; if (!def || !(def.air || (def.air !== false && this.level.terrain)) || (this.run && (this.run.fall || this.run.tip || this.run.sink != null))) { if (this._air) this._air.live = false; return null; }   // [lava2] run.tip
    // a car half over the crack stands on the wheels that are still on the slab (the others hang): the slab's plane, not a
    // nose-dive into the crack, until the last wheel leaves the edge
    const wy = this._wy, wh = this._wh || [0, 0, 0, 0], nh = wh[0] + wh[1] + wh[2] + wh[3], A0 = this._air;
    if (nh > 0 && nh < 4) {   // a hanging wheel sits where the car's own attitude puts it (its partner on the other axle, along the pitch it had)
      let a = 0; for (let i = 0; i < 4; i++) if (!wh[i]) a += wy[i]; a /= 4 - nh; const pF = A0 && A0.live && A0.pF != null ? clamp(A0.pF, -0.3, 0.3) : 0;   // [isl5] up to the 15 deg kicker's slope (0.27)
      for (let i = 0; i < 4; i++) if (wh[i]) { const o = i < 2 ? i + 2 : i - 2; wy[i] = wh[o] ? a : wy[o] + (i < 2 && pF > 0 ? pF * v.S.wheelbase : 0); }   // front wheels over the lip carry on up the ramp's line; a hanging rear sits level with its front
      v.slopeF = ((wy[0] + wy[1]) - (wy[2] + wy[3])) / 2 / v.S.wheelbase; v.slopeR = ((wy[1] + wy[3]) - (wy[0] + wy[2])) / 2 / v.S.track; v.groundY = (wy[0] + wy[1] + wy[2] + wy[3]) / 4;
    }
    const g = v.groundY, A = this._air || (this._air = {});
    if (!A.live || Math.hypot(v.x - A.x, v.z - A.z) > 3 || !Number.isFinite(A.y)) Object.assign(A, { live: true, y: g, vy: (v.slopeF || 0) * (v.u || 0), gv: 0, gPrev: g, on: false, t: 0, sF: v.slopeF, sR: v.slopeR, land: 0, ax: false });
    A.x = v.x; A.z = v.z;
    if (!def.air) return this.axleAir(v, A);   // [ledge] terrain maps: the body on its two axles (the jump maps keep their tuned model below)
    const PIT = road.holes ? road.inHole(v.hintS, v.t || 0) : null; A.pit = !!(PIT && PIT.pit); A.pitNear = A.pit || this.inPit(v.hintS, v.t || 0, 1.8);   // [isl5] over the chasm: nothing holds the car up (no hanging wheels, no touchdown on the lanes' plane)
    if (A.pit && this.run) { startTip(this, PIT, A); return null; }   // [lava2] its centre of mass past the broken edge: it tips over the lip and falls in (lava_tip.js), never a flat drop
    if (A.pit && !A.on) { A.on = true; A.t = 0; A.sF = v.slopeF; A.sR = v.slopeR; A.vy = Math.min(A.vy, 0); }
    // the ground's vertical speed under the car: differenced, except across a step in it (the edge of the crack, a wheel
    // dropping over the slab's end), where it is the slope ahead along the car's path
    const gvRaw = (g - A.gPrev) / H; A.gPrev = g;
    const gvAhead = () => { const y0 = road.surface(v.x, v.z, v.hintS, _S).y, y1 = road.surface(v.x + v.vx * 0.06, v.z + v.vz * 0.06, v.hintS, _S).y; return Math.abs(y1 - y0) < 2 ? (y1 - y0) / 0.06 : 0; };
    if (Math.abs(gvRaw) < 12) A.gv += (gvRaw - A.gv) * 0.3; else A.gv = A.on ? 0 : gvAhead();
    if (A.on) {
      A.vy -= 9.81 * H; A.y += A.vy * H; A.t += H;
      if (!A.pit && A.y <= g && g - A.y < 0.7) { A.gv = Math.min(gvAhead(), 1.0); A.land = Math.max(A.land, A.gv - A.vy); A.on = false; A.y = g; A.vy = A.gv; A.pF = v.slopeF; A.pR = v.slopeR; }   // touchdown (a face higher than that is a wall: airPost); the ground never throws the car up as it lands
    } else {
      const yb = A.y + A.vy * H - 4.905 * H * H;
      if (g < yb - (def.air ? 0.003 : 0.06)) { A.on = true; A.t = 0; A.sF = A.pF ?? v.slopeF; A.sR = A.pR ?? v.slopeR; A.vy = Math.max(A.vy, v.speed * clamp(A.sF, -0.6, 0.6) * Math.cos(v.beta || 0)); A.y = yb; A.vy -= 9.81 * H; }   // the ground fell away: off it, leaving along the line it was on
      else { A.y = g; A.vy = A.gv; if (!nh) { A.pF = v.slopeF; A.pR = v.slopeR; } }
    }
    if (A.on && A.y > g + 0.05) {
      for (let i = 0; i < 4; i++) { v.wheelGrip[i] = 0.02; v.surf[i] = 'road'; }   // no grip, no rolling drag off a surface that is not there
      if (v.normal) { v.normal[0] = 0; v.normal[1] = 1; v.normal[2] = 0; }   // [edge] in the air gravity pulls straight down: no slope under it to push the car sideways
      const sp = Math.max(4, v.speed), path = clamp(A.vy / sp, -0.6, 0.6); A.sF += (path * 0.6 - A.sF) * Math.min(1, H * 1.2); A.sR *= 1 - H * 0.8;   // the nose eases down the flight path
      v.slopeF = A.sF; v.slopeR = A.sR;
    }
    return A;
  }
  // [ledge] The body on its two axles, on every terrain map without its own jump model: two degrees of freedom the planar
  // model leaves out, the height (A.y, under the center of mass) and the pitch (A.pa, + nose up, A.pw its rate), under
  // gravity, with each axle held out of the ground by a contact that can only push (an impulse that stops the axle sinking
  // into the ground, at most the ground's own vertical speed under it). Over a crest the ground falls away under an axle
  // faster than gravity can follow: the tires go light and leave it. Off a ledge the front axle leaves first and the body
  // pivots nose-down about the rear axle under its own weight (m g lr against the pitch inertia about that axle), then
  // flies at the pitch rate it left with; it lands on whichever axle meets the ground first, the impulse there pitching it
  // back (a thump scaled by the closing speed), or, landing on its nose or tail past ~57 deg off the ground, it goes over
  // (rollover.js tumble). The wheels of an axle in the air have no grip. Before, the height was the ground's (a car drove
  // down a 45 deg face glued to it at 20 km/h and never left a crest) unless the ground fell 6 cm under the ballistic path
  // in one step, and in the air the nose eased toward the flight path.
  axleAir(v, A) {
    const S = v.S, L = S.wheelbase, lf = v.lf, lr = v.lr, m = S.mass, kP2 = ((S.length || 4.4) ** 2 + 1.2 ** 2) / 12 * 0.9;   // pitch radius of gyration^2 (a box of the car's length, mass toward the middle)
    const wy = this._wy; let gF = (wy[0] + wy[1]) / 2, gR = (wy[2] + wy[3]) / 2;
    // [axlefix] ground more than 0.5 m above an axle is a wall face (a barrier's base, a parapet, a cliff the car is pressed against),
    // not ground to lift the car onto: that axle keeps the ground it was on (the walls themselves are colliders and push the car back)
    if (A.ax) { const sp = Math.sin(A.pa); if (gF - (A.y + v.lf * sp) > 0.5) gF = Math.min(gF, A.gF); if (gR - (A.y - v.lr * sp) > 0.5) gR = Math.min(gR, A.gR); }
    const gP = Math.atan((gF - gR) / L);
    if (!A.ax) { const vy0 = Math.tan(gP) * (v.u || 0); Object.assign(A, { ax: true, pa: gP, pw: 0, vy: vy0, y: gR + (gF - gR) * lr / L, gF, gR, vF: vy0, vR: vy0, cF: true, cR: true }); }   // [axlefix] (re)started moving along the ground: a car put down on a slope at speed carries the slope's vertical speed (it started at 0 and flew off every downhill teleport)
    // [axlefix] a hit on a wall, post or trunk (the last step's impact, m/s): the body slides on it, and that contact's friction
    // (0.5, the body's) takes up to half the hit off its vertical speed too, so a car climbing a bank into a wall stops climbing
    // with its forward speed instead of carrying 2.5 m/s up off the bank
    if (v.lastImpact > 0.3 && A.vy > 0) { const dv = Math.min(A.vy, 0.5 * v.lastImpact); A.vy -= dv; }
    const vgF = (gF - A.gF) / H, vgR = (gR - A.gR) / H; A.gF = gF; A.gR = gR;   // the ground's vertical speed under each axle (low-passed: no kicks from wheel-height noise)
    A.vF += ((Math.abs(vgF) < 12 ? vgF : A.vF) - A.vF) * 0.3; A.vR += ((Math.abs(vgR) < 12 ? vgR : A.vR) - A.vR) * 0.3;
    // [axlefix] what a contact hands the body is at most the speed a tire rolling up a slope gives (2.5 m/s, and half the road
    // speed): a step crossed sideways (a curb's face, a barrier's foot) is taken by the suspension and the position projection
    // below, never as a vertical launch (with the raw rate a 30 cm face met at 80 km/h threw the car 2 m up)
    const upCap = Math.min(2.5, 0.5 * v.speed), tvF = Math.min(A.vF, upCap), tvR = Math.min(A.vR, upCap);
    A.vy -= 9.81 * H;
    const cs = Math.cos(A.pa), sn = Math.sin(A.pa), dF = lf * cs, dR = -lr * cs, iM = 1 / m, iI = 1 / (m * kP2);
    const meF = 1 / (iM + dF * dF * iI), meR = 1 / (iM + dR * dR * iI);
    let lF = 0, lR = 0;
    for (let it = 0; it < 4; it++) {   // the contacts: each axle may not sink into the ground (sequential impulses, push only)
      const vF = A.vy + dF * A.pw, vR = A.vy + dR * A.pw;
      if (A.y + lf * sn + vF * H <= gF + tvF * H + 0.005 && vF < tvF) { const d = (tvF - vF) * meF; lF += d; A.vy += d * iM; A.pw += dF * d * iI; }
      const vR2 = A.vy + dR * A.pw;
      if (A.y - lr * sn + vR2 * H <= gR + tvR * H + 0.005 && vR2 < tvR) { const d = (tvR - vR2) * meR; lR += d; A.vy += d * iM; A.pw += dR * d * iI; }
    }
    A.y += A.vy * H; A.pa += A.pw * H;
    for (const [d, gq, me, arm] of [[dF, gF, meF, lf], [dR, gR, meR, -lr]]) {   // and no sinking in by position either (the same split)
      const pen = gq - (A.y + arm * Math.sin(A.pa)); if (pen > 0) { const s = pen * me; A.y += s * iM; A.pa += d * s * iI; }
    }
    const sepF = A.y + lf * Math.sin(A.pa) - gF, sepR = A.y - lr * Math.sin(A.pa) - gR;
    A.cF = sepF < 0.04; A.cR = sepR < 0.04;
    const wasOn = A.on; A.on = !A.cF && !A.cR; A.t = A.on ? (wasOn ? A.t + H : 0) : 0;
    const dvL = (lF + lR) * iM - 9.81 * H; if (dvL > 0.5) A.land = Math.max(A.land, dvL);   // a landing (beyond the steady support)
    // [offroll] (or standing on its nose, however slowly it got there: a car creeping off a ledge pivoted right over in the axle model)
    // landing on its nose or tail: the bumper meets the ground before the wheels can take it, and it goes over
    if (((dvL > 1.5 && Math.abs(A.pa - gP) > 1.0) || ((A.cF || A.cR) && Math.abs(A.pa - gP) > 1.3)) && this.run) { const R = this.run.roll || (this.run.roll = RO.makeRoll()); if (!R.tumble) RO.startTumble(R, v, { pitch: A.pa, pw: A.pw, vy: A.vy, y: A.y }); }
    for (let i = 0; i < 4; i++) if (i < 2 ? !A.cF : !A.cR) { v.wheelGrip[i] = 0.02; v.surf[i] = 'road'; }   // no grip, no rolling drag on the wheels of an axle in the air
    if (A.on && v.normal) { v.normal[0] = 0; v.normal[1] = 1; v.normal[2] = 0; }                               // in the air gravity pulls straight down
    if (!(A.cF && A.cR)) { v.slopeF = Math.tan(clamp(A.pa, -1.45, 1.45)); if (A.on) v.slopeR = A.sR = (A.sR ?? v.slopeR) * (1 - H * 0.8); }
    A.sF = v.slopeF; A.pF = v.slopeF; A.pR = v.slopeR;
    return A;
  }
  airPost(v, road, A, x0, z0) {
    // under the edge of the crack (fell short): its face is a wall, not a step to be lifted onto
    road.surface(v.x, v.z, v.hintS, _S);
    if (_S.y > A.y + 0.7 && A.y < this.level.track.y(v.hintS) - 1.0) { v.x = x0; v.z = z0; v.vx *= -0.1; v.vz *= -0.1; v.r *= 0.5; v.hardHit(2); }   // [tap] hardHit: a raw hit for the contact judge
    else if (A.pit && A.on) {   // [isl5] the chasm's far wall: the car's leading edge (half a length ahead along its path) meets the lane's broken edge above it: it stops dead and drops
      const sp = Math.hypot(v.vx, v.vz) || 1, hl = (v.S.wheelbase || 2.5) * 0.5 + 0.8, fx = v.x + v.vx / sp * hl, fz = v.z + v.vz / sp * hl; road.surface(fx, fz, v.hintS, _S);
      if (!_S.hole && _S.y > A.y + 0.12) { v.x = x0; v.z = z0; v.vx *= -0.12; v.vz *= -0.12; v.r *= 0.4; v.hardHit(clamp(sp * 0.25, 2, 8)); this.shake = Math.max(this.shake || 0, 0.5); this.audio.play && this.audio.play('crash', { intensity: clamp(sp / 25, 0.3, 0.9), pos: { x: fx, y: A.y, z: fz } }); }
    }
    // the edge lip: a wheel on its rising face. At a crawl it holds the wheel (the car cannot creep over it); faster, the car
    // rides up it with a jolt (a share of the wheel's outward speed lost once per crossing) and rolls over it on its own ground [hop].
    const L = road.lip; if (!L || A.on) return;
    const sh = Math.sin(v.h), ch = Math.cos(v.h), wp = v.wp, m = v.S.mass, st = this._lipSt || (this._lipSt = [0, 0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const px = v.x + wp[i][0] * sh - wp[i][1] * ch, pz = v.z + wp[i][0] * ch + wp[i][1] * sh;
      road.project(px, pz, v.hintS, _S); const j = _S.i, sd = _S.t < 0 ? 0 : 1, d = Math.abs(_S.t) - road.rw[j], u = road.lipU(_S.s, j, sd, d);
      if (!(u > 0 && u < 0.55)) { st[i] = 0; continue; }
      const hh = this.level.track.head[j], sg = sd ? 1 : -1, nx = -Math.cos(hh) * sg, nz = Math.sin(hh) * sg;   // outward
      const rxp = px - v.x, rzp = pz - v.z, vpx = v.vx + v.r * rzp, vpz = v.vz - v.r * rxp, vn = vpx * nx + vpz * nz;
      if (vn <= 0) continue;
      const rn = rzp * -nx - rxp * -nz, k = 1 / (1 / m + rn * rn / v.Iz);
      let dv = 0;
      const deck = !!(road.opts.edgeLipU && road.opts.edgeLipU(_S.s, d) !== null);   // [isl4] the jetty's timber wheel guard: it shakes where it is hit
      if (deck && !st[i] && road.opts.onEdgeHit) { road.opts.onEdgeHit(px, pz, vn); if (v.speed < 3.2 && this.audio.play) this.audio.play('wood', { intensity: clamp(0.15 + vn * 0.15, 0.1, 0.4), pos: { x: px, y: v.y || 0, z: pz } }); }
      if (v.speed < 3.2) dv = vn;                                                  // a crawl: the lip stops the wheel
      else if (!st[i]) { dv = Math.min(vn, 0.35 + 0.08 * vn); this.shake = Math.max(this.shake || 0, clamp(0.08 + vn * 0.03, 0, 0.35)); this.audio.play && this.audio.play(deck ? 'wood' : 'scrape', { intensity: clamp(0.08 + vn * (deck ? 0.08 : 0.02), 0.05, deck ? 0.9 : 0.3), pos: { x: px, y: v.y || 0, z: pz } }); }   // over it: a jolt; [isl4] on the jetty a timber thud. [hop] no vertical kick: the lip is in the wheel's ground (road.surface), so the tire rolls up and over it and the body rises only as far as the ground under it does; the kick (A.on, up to 1.4 m/s up, once per wheel per crossing) threw the car off all four wheels (8-16 cm, no grip for 0.2-0.5 s) even at 20 km/h
      st[i] = 1;
      if (dv > 0) { const J = dv * k; v.vx -= J * nx / m; v.vz -= J * nz / m; v.r += rn * J / v.Iz; }
    }
  }
  // [isl-tube] a low curb along a deck's edge (road.wallLine hop: the timber curb of Volcano Island's trestle, the jetty's wheel guard)
  // is a wall to a car that meets it gently: at a crawl, or grazing it. Hit hard (the car's outline closing on it at 4 m/s or more,
  // over 30 km/h) the tires climb it and the car goes over with a jolt and a hop (airPost edge lip), and off the deck beyond it is
  // the sea (waterfall.js). Once over, it stays over (0.8 s): no wall half way across the curb.
  hopOver(v, ax, az, nx, nz) {
    const H = this._hop || (this._hop = { until: -1 }), now = this.time || 0;
    if (now < H.until) return true;
    const dc = (v.x - ax) * nx + (v.z - az) * nz; if (dc > 2.6) return false;   // only when the car is right at it
    const vn = -(v.vx * nx + v.vz * nz);
    if (vn > 4 && v.speed > 8.3) { H.until = now + 0.8; this.shake = Math.max(this.shake || 0, Math.min(0.45, 0.12 + vn * 0.03)); return true; }
    return false;
  }
  // per frame, after the physics: the landing thump and the fall into the crack
  airFrame(dt, v) {
    const A = this._air, road = this.level.road;
    this.landingScore(dt, v, A);   // [isl5] PERFECT / CLEAN LANDING off the fissure jump
    if (A.land > 0.8) { this.shake = Math.max(this.shake || 0, clamp(A.land / 9, 0.1, 0.8)); this.audio.play && this.audio.play(A.land > 4 ? 'crash' : 'scrape', { intensity: clamp(A.land / 10, 0.15, 0.85), pos: { x: v.x, y: A.y, z: v.z } }); this.remote && this.remote.haptic && this.remote.haptic(A.land > 4 ? 160 : 50); }
    A.land = 0;
    const w = this.level.track.wrap(v.hintS), hole = road.holes && road.holes.find((h) => !h.pit && w > h.s0 - 3 && w < h.s1 + 14), R = this.run;   // [isl5] (the chasm: pitFall)
    this.pitFall(v);
    if (!hole && !A.pitNear && A.on && A.y < v.groundY - 0.7) { A.on = false; A.y = v.groundY; A.vy = 0; }   // never inside the ground: anywhere else it is put back on it
    if (hole && R && (A.y < this.level.track.y(v.hintS) - 1.6 || A.y < v.groundY - 0.7)) {   // in the crack, or into its far face
      R.holeT = (R.holeT || 0) + dt; this.fade = Math.max(this.fade, Math.min(1, R.holeT / 0.45));
      if (R.holeT > 0.5) {   // into the crack: back on the approach, rolling, for another go
        R.holeT = 0; this.respawnToTrack(hole.sR - 6);
        const p = road.pose(hole.sR - 14, 0, {}); v.reset(p.x, p.z, p.h, hole.roll ?? 20);   // [ring2] hole.roll: the speed it is put back at (THE RING's bite: stopped)   // [isl4] rolling at 72 km/h: the run-up to the wider crack must still reach clearing speed
        v.hintS = p.s; v.y = road.surface(p.x, p.z, p.s, _S).y; A.live = false; this.cam.init = false;
        R.lastOnU = p.s + (road.loop ? road.lapLength * (R.cross || 0) : 0);   // [respawn] the run-up is the car's new on-course point
      }
    } else if (R) R.holeT = 0;
  }
  // [isl5] Volcano Island's fissure jump: a bonus for putting the car down on the landing ramp. Armed when the car leaves the
  // ground at the lip; at first contact the touchdown point along the road, the closing speed and the heading error are
  // read, then 0.15 s later whether it stayed down on all four, and 0.4 s later whether it is still running clean (no
  // crack, fall, off-track fade or respawn). [isl5] round 5: PERFECT +1100 when first contact is on the top half of the landing
  // slope (the first 24 m past the crack), CLEAN +550 anywhere else on it; onto the flat beyond: nothing. Once per jump, and
  // only on new ground (scoring [prog]).
  landingScore(dt, v, A) {
    const D2R = Math.PI / 180;
    const tr = this.level.track, J = tr.jump, sc = this.scoring, R = this.run; if (!J || !sc || !R || R.free) { this._jls = null; return; }
    const rel = tr.wrap(v.hintS) - tr.wrap(J.sT), L = this._jls;
    if (!L) { if (A.on && A.t < 0.25 && rel > -6 && rel < 5) this._jls = { air: 0, td: null }; return; }
    if (R.holeT > 0 || R.fall || R.sink != null || R.offT > 0.2 || this.fade > 0.6 || rel < -20) { this._jls = null; return; }   // in the crack, off the edge, fading or put back: no bonus
    if (!L.td) {
      if (A.on) { L.air += dt; if (L.air > 6) this._jls = null; return; }
      const err = Math.abs(Math.atan2(Math.sin(v.h - tr.heading(v.hintS)), Math.cos(v.h - tr.heading(v.hintS))));
      L.td = { rel, hit: A.land, err, t: 0, settled: null };
      return;
    }
    const T = L.td; T.t += dt; T.hit = Math.max(T.hit, A.land);
    if (A.on && A.y > v.groundY + 0.15) T.bounce = true;
    if (T.settled === null && T.t >= 0.15) { const wh = this._wh || [0, 0, 0, 0]; T.settled = !T.bounce && !(wh[0] || wh[1] || wh[2] || wh[3]); }
    if (T.t < 0.4) return;
    this._jls = null;
    const us = sc.lastS != null ? sc.lastS + sc.sOff : null; if (us == null || us < sc.maxS - 3 || (this._jlsAt != null && us < this._jlsAt + 150)) return;   // new ground only, once per jump
    const sL = J.sL - J.sT, LL = J.landLen || 48, ramp = T.rel > sL - 1 && T.rel < sL + LL + 4;   // [isl5] the landing slope (Volcano Island 48 m, Night City's broken overpass 36 m), then the flat
    let pts = 0, text = '';
    const top = T.rel > sL - 1 && T.rel < sL + LL / 2;   // [isl5] round 5: PERFECT = first contact on the top half of the landing slope (32 + 16 m), CLEAN = anywhere else on the ramp; no crash or reset either way
    if (top) { pts = 1100; text = 'PERFECT LANDING'; } else if (ramp) { pts = 550; text = 'CLEAN LANDING'; }
    this.lastLanding = { rel: +T.rel.toFixed(1), hit: +T.hit.toFixed(2), err: +(T.err / D2R).toFixed(1), settled: T.settled, pts };   // (dev rigs read it)
    if (!pts) return;
    this._jlsAt = us; sc.score += pts; sc.push(text + ' +' + pts.toLocaleString('en-US'), 'bank');
  }
  // [isl5] the chasm's hole at (s, t), its band widened by pad metres; null elsewhere
  inPit(s, t, pad = 0) {
    const road = this.level.road; if (!road || !road.holes) return null; const w = this.level.track.wrap(s);
    for (const h of road.holes) if (h.pit && w > h.s0 - pad && w < h.s1 + pad && (h.half || h.t0 == null ? Math.abs(t) < (h.edge ? h.edge(Math.min(h.s1 - 0.5, Math.max(h.s0 + 0.5, w)), t < 0 ? -1 : 1) : h.half ? h.half(Math.min(h.s1 - 0.5, Math.max(h.s0 + 0.5, w))) : h.t1) + pad : t > h.t0 - pad && t < h.t1 + pad)) return h;   // [ring2] a one-sided pit (t0..t1, no half): THE RING's bite
    return null;
  }
  // [score2] the scoring zones, each a x2 drift: DOCK DRIFT on a timber deck (Volcano Island's 'bridge2' run: the Needle),
  // [isl-tube] TUBE DRIFT through the glass tube's long curve (track.tube.c0..c1), DAM DRIFT on Sakura Pass's dam crest (tag 'dam'), with the car on the deck / crest. null elsewhere.
  scoreZone(v) {
    const tr = this.level.track, road = this.level.road; if (!tr || !tr.tags || !road) return null;
    if (this.mapId === 'ring') { const V = this.level.ringVoid; return V && V.inVoid(v.hintS) ? 'void' : null; }   // [void2] over the Breach: VOID DRIFT x2
    const want = this.mapId === 'island' ? 'bridge2' : this.mapId === 'sakura' ? 'dam' : null; if (!want) return null;
    if (!this._zones || this._zones.tr !== tr) this._zones = { tr, list: tr.tags.filter((g) => g.tag === 'bridge2' || g.tag === 'dam') };
    const w = tr.wrap(v.hintS), Zt = tr.tube, tube = !!(Zt && Zt.c0 != null && w > Zt.c0 - 2 && w < Zt.c1 + 2), on = tube || this._zones.list.some((g) => g.tag === want && w > g.s0 - 2 && w < g.s1 + 2);   // [isl-tube] TUBE DRIFT: the glass tube's long curve
    if (!on || Math.abs(v.t || 0) > road.rw[Math.max(0, Math.min(road.n - 1, Math.round(v.hintS / road.ds)))] + 0.4) return null;
    if (want === 'dam' && road.opts.extrasState) road.opts.extrasState.damDone = true;   // [score2] the x2 replaces the extras' old flat DAM DRIFT +1,500 (it skips a crossing already marked done)
    return want === 'dam' ? 'dam' : tube ? 'tube' : 'dock';
  }
  // [isl5] the chasm on Volcano Island's final straight: in the pit between the lanes and a metre under the road (or down in
  // the melt) counts like going into the sea: the chain is lost, the screen fades while it sinks, and the car is put back
  // on the road before the split (the same R.sink path as waterFall in watchOffTrack).
  pitFall(v) {
    const road = this.level.road, R = this.run; if (!R || R.sink != null || R.fall || R.tip || !road.holes) return;   // [lava2] R.tip: the tip takes it in
    const H = this.inPit(v.hintS, v.t || 0, 1.8); if (!H) return;   // the pit, or down against its walls (the torn edge is wider than the smooth lens)
    if ((v.y ?? 0) > this.level.track.y(v.hintS) - 1.0) return;
    R.sink = 0; R.sinkS = H.back; R.sinkY = v.y ?? 0; R.offT = 0; R.lava = { y: v.y ?? 0, vy: this._air ? Math.min(0, this._air.vy) : 0, top: this.level.track.y(v.hintS) - (H.lavaDepth || 5), hit: false };
    this.audio && this.audio.play && this.audio.play('crash', { intensity: 0.6 });
    if (this.scoring && !R.free) this.scoring.lose(H.lose || 'LAVA');   // [ring2] H.lose: THE RING's bite
  }
  // [respawn] Off the course (a fall, lost, stuck, into the water or the melt): back on the center line RESPAWN_BACK (10 m)
  // before the last point the car was on the course (respawnS / trackLastOn), facing along the road, stopped (placeOnRoad).
  // It used to go back to the start of the nearest straight (up to 300 m behind). `s` is only a fallback (see respawnS).
  // Public: dev rigs and the island crack reuse it.
  respawnToTrack(s) {
    const road = this.level.road, R = this.run; if (!road) return;
    if (R) { R.fall = null; R.tip = null; R.near = null; R.lava = null; R.sink = null; R.offT = 0; R.stuckT = 0; R.stk = null; R.onJump = null; R.roll = null; }   // [offroad] R.roll; [coll] [off]; [isl5] out of the chasm's melt; [respawn] every pending trigger starts over
    const S = this.placeOnRoad(this.respawnS(s));
    if (this.scoring && R && !R.free) this.scoring.lose('OFF TRACK');
    this.skids && [0, 1, 2, 3].forEach((k) => this.skids.lift(k)); this.cam.init = false; this.fade = 1; this.damage && this.damage.reset(); this.syncCar(0);   // [dmg] respawned clean
    return S;
  }

  // [coll] Off the tarmac (rock, scree, lava, ledges) the raw ground under a wheel changes in steps from one 120 Hz step to the
  // next: the drawn car popped up 20-50 cm in a frame and its roll rattled. Each wheel now rides its tire footprint (the highest
  // of three points over 0.6 m of travel, so a bump lifts it before the contact point gets there) through an alpha-beta tracker:
  // steady slopes are followed without lag, steps and rock noise are smoothed over ~80 ms, and it never sinks more than 6 cm
  // into the ground. On the road it is the raw surface (the tracker resets there).
  wheelRide(i, y, onRoad, road, px, pz, v, sh, ch) {
    const W = this._ride || (this._ride = { y: [0, 0, 0, 0], d: [0, 0, 0, 0], on: [false, false, false, false], S: {} });
    if (onRoad) { W.on[i] = false; return y; }
    const S = W.S; let top = y;
    for (const f of [-0.3, 0.3]) { road.surface(px + sh * f, pz + ch * f, v.hintS, S); if (!S.onRoad && S.y > top) top = S.y; }
    if (!W.on[i] || !Number.isFinite(W.y[i]) || Math.abs(top - W.y[i]) > 3) { W.on[i] = true; W.y[i] = top; W.d[i] = 0; return top; }
    const pred = W.y[i] + W.d[i] * H, err = top - pred;
    W.y[i] = pred + 0.05 * err; W.d[i] = clamp(W.d[i] + 0.0013 * err / H, -12, 12);   // critically damped alpha-beta at 240 Hz (~80 ms)
    if (W.y[i] < top - 0.06) { W.y[i] = top - 0.06; if (W.d[i] < 0) W.d[i] *= 0.5; }
    return W.y[i];
  }

  // [ring2] THE RING (track.period): crossing the line moves the car, the camera and what follows them one circumference along x.
  // The drawn picture does not change (ringbend.js draws x and x + period at the same place); skid strips are lifted so none spans the jump.
  ringWrap(dx) {
    const v = this.veh; v.x += dx; this.camera.position.x += dx; this.camera.updateMatrixWorld();
    if (this._sw) this._sw.x += dx;
    this.skids && [0, 1, 2, 3].forEach((k) => this.skids.lift(k));
    if (this.level && this.level.onRingWrap) this.level.onRingWrap(dx);
  }

  // fixed-step physics + everything that hangs off it
  // [lead] what the audio needs for panning and echo: camera position/right, car right, and how far the nearest
  // cliff or wall is on each side (terrain marched outward every 0.25 s, 4..72 m; 0 = open)
  earProbe(dt, v) {
    const E = this._ear || (this._ear = { t: 0, L: 0, R: 0, camPos: {}, camRight: {}, carRight: {} }), cam = this.camera;
    const e = cam.matrixWorld.elements, sh = Math.sin(v.h), ch = Math.cos(v.h);
    E.camPos.x = e[12]; E.camPos.y = e[13]; E.camPos.z = e[14]; E.camRight.x = e[0]; E.camRight.y = e[1]; E.camRight.z = e[2];
    E.carRight.x = -ch; E.carRight.y = 0; E.carRight.z = sh;
    if ((E.t -= dt) <= 0 && this.level.terrain) {
      E.t = 0.25; const T = this.level.terrain, y0 = (v.y || T.height(v.x, v.z)) + 5;
      for (const side of [-1, 1]) {
        let hit = 0;
        for (let d = 4; d <= 72; d += 4) { if (T.height(v.x - ch * side * d, v.z + sh * side * d) > y0 + d * 0.35) { hit = d; break; } }
        if (side < 0) E.L = hit; else E.R = hit;
      }
    }
    // lr in the car frame grows along (-cos h, sin h), which is what carRight reports; L/R follow the same sign
    return { camPos: E.camPos, camRight: E.camRight, carRight: E.carRight, wallDistL: E.L, wallDistR: E.R };
  }

  simulate(dt, inp, scoring) {
    const v = this.veh, road = this.level.road, sc = this.scoring; if (!road) return;
    const opt = this._opt || (this._opt = {}); opt.auto = this.settings.transmission !== 'manual'; opt.assist = this.settings.steerAssist;
    this.acc = Math.min(this.acc + dt, 0.1);
    let impactMax = 0, popped = false, impactMat = 0;
    const m = v.S.mass, wR = v.S.wheelR, wp = v.wp;
    while (this.acc >= H) {
      this.acc -= H;
      if (this.run && this.run.fall) { stepFall(this, H); continue; }   // [coll] over the edge: a falling / sinking body
      if (this.run && this.run.tip) { stepTip(this, H); if (this.run.tip) continue; }   // [lava2] tipping over the chasm's lip, falling, sinking in the melt (null again: it came back onto the lane)
      if (this.run && this.run.sink != null) {   // [lead] sinking: no driving, the water slows the car and pulls it down nose-first
        const R = this.run, k = R.sink, dr = Math.exp(-2.6 * H);
        v.vx *= dr; v.vz *= dr; v.r *= dr; v.x += v.vx * H; v.z += v.vz * H;
        v.y = R.sinkY - Math.min(2.2, 0.35 + 1.1 * k * k); v.slopeF = -Math.min(0.55, 0.45 * k); v.slopeR = 0.08 * Math.sin(k * 2.1);
        v.throttle = 0; v.brake = 0; v.speed = Math.hypot(v.vx, v.vz); v.rpm = v.S.idle;
        continue;
      }
      const RL = this.run ? (this.run.roll || (this.run.roll = RO.makeRoll())) : null, gAt = this._gAt || (this._gAt = (x, z) => this.level.road.surface(x, z, this.veh.hintS, _SR).y);
      if (RL && RL.px != null && Math.hypot(v.x - RL.px, v.z - RL.pz) > 2) Object.assign(RL, RO.makeRoll());   // [axlefix] the car was moved further than a step can carry it (a respawn, a test teleport): its roll and any tumble start over; was put somewhere else (a respawn, a test teleport): an old tumble must not carry it off
      if (RL && RL.tumble) { RO.postStep(RL, v, gAt, H); RL.px = v.x; RL.pz = v.z; continue; }   // [offroad] rolled over: a rigid body on the ground until it rests (watchOffTrack puts it back)
      const sh = Math.sin(v.h), ch = Math.cos(v.h);
      road.surface(v.x, v.z, v.hintS, _S); v.hintS = _S.s; v.s = _S.s; v.t = _S.t;
      if (road.loop) { const w = road.wrapS(v.hintS); if (w !== v.hintS) { if (this.run) this.run.cross += w < v.hintS ? 1 : -1; if (road.track.period) this.ringWrap(w < v.hintS ? -road.track.period : road.track.period); v.hintS = w; } }   // [ring2] THE RING: the lap closes one circumference along x, so the car is moved back by it   // closed circuit: fold past the line
      let onRoad = 0; const wy = this._wy || (this._wy = [0, 0, 0, 0]);
      for (let i = 0; i < 4; i++) {
        const px = v.x + wp[i][0] * sh - wp[i][1] * ch, pz = v.z + wp[i][0] * ch + wp[i][1] * sh;
        road.surface(px, pz, v.hintS, _S); wy[i] = _S.y; v.wheelGrip[i] = _S.grip; v.surf[i] = _S.kind; if (_S.onRoad) onRoad++;
        (this._wh || (this._wh = [0, 0, 0, 0]))[i] = _S.hole ? 1 : 0;   // [isl4] over a break in the road
        wy[i] = this.wheelRide(i, wy[i], _S.onRoad, road, px, pz, v, sh, ch);   // [coll] tire footprint + suspension off the tarmac
        this._wx = this._wx || []; this._wx[i] = px; this._wz = this._wz || []; this._wz[i] = pz;
      }
      const sF = ((wy[0] + wy[1]) - (wy[2] + wy[3])) / 2 / v.S.wheelbase, sR = ((wy[1] + wy[3]) - (wy[0] + wy[2])) / 2 / v.S.track;
      const nx = -(sF * sh + sR * -ch), nz = -(sF * ch + sR * sh), nl = 1 / Math.hypot(nx, 1, nz);
      v.normal = v.normal || [0, 1, 0]; v.normal[0] = nx * nl; v.normal[1] = nl; v.normal[2] = nz * nl;
      v.slopeF = sF; v.slopeR = sR; v.groundY = (wy[0] + wy[1] + wy[2] + wy[3]) / 4;
      const AIR = this.airStep ? this.airStep(v, road) : null, x0 = v.x, z0 = v.z;
      if (RL) RO.preStep(RL, v, wy, H);   // [offroad] the ground's roll under the wheels   // [isl4] maps with `air`: the body can leave the ground (jumps, the edge lip)
      const thr0 = v.throttle;
      v.lastImpact = 0; v.clearContacts();   // [tap] this step's body contacts (scoring's contact judge)
      if (opt.assist > 0) edgeRisk(v, road, this.level.track, opt); else opt.edgeRisk = 0;   // [hs] the drift assist keeps a wide slide on the road
      v.step(H, inp, null, opt);
      if (RL) { RO.postStep(RL, v, gAt, H, AIR && AIR.on ? AIR : false); RL.px = v.x; RL.pz = v.z; if (RL.land > 1.2) { this.shake = Math.max(this.shake || 0, Math.min(0.6, RL.land * 0.15)); this.audio.play && this.audio.play('crash', { intensity: Math.min(0.8, RL.land * 0.2), pos: { x: v.x, y: v.y || 0, z: v.z } }); } RL.land = 0; }   // [offroad] two wheels, a trip, over
      const cx0 = v.x, cz0 = v.z;   // [stuck] any push-back below = touching a wall, post or rock
      // barriers
      v.corners(_c8); v.cornersIn(_ci8); const rcK = v.ol.rc; let nT = 0;   // [hitbox] the rounded outline: arc centres + radius
      // [karstv3] the rail's own points against the car's outline. The corner test below only sees a corner crossing a
      // segment's line within the segment: a rail that is convex toward the road (the inside of a bend, a parapet's corner)
      // and the free end of a run poke into the car's FLANK between its corners with no corner ever crossing, so a car sliding
      // sideways into them went through (the user T-boned a rail in a drift). Each convex joint and each run end is a point
      // obstacle for the rounded outline (circleHit), resolved with the other touches.
      let pvA = null; const vtx = (x, z, nx3, nz3, minPen = 0.005, end = false) => {
        if (this.noRailVtx) return;   // [karstv4] A/B from the hitbox runner (--opt=novtx:1)
        if ((v.x - x) * nx3 + (v.z - z) * nz3 < -0.5) return;   // the car's middle beyond it: the swept test's business
        const h = v.circleHit(x, z, 0.02, _VH); if (!h || h.pen < minPen) return;
        let nx = h.nx, nz = h.nz;
        // [offroll] a run's free end is a flared terminal: a car whose middle is on the road side of it is turned back onto the
        // road (at most 30 deg of the push along the rail), not stopped dead on the end of a rail it overlaps by a headlight
        if (end && (v.x - x) * nx3 + (v.z - z) * nz3 > 0 && nx * nx3 + nz * nz3 < 0.866) { const sg = Math.sign(-nx * nz3 + nz * nx3) || 1; nx = 0.866 * nx3 - 0.5 * sg * nz3; nz = 0.866 * nz3 + 0.5 * sg * nx3; }
        nT = v.touch(_T, nT, 8 + (nT % 8), -h.pen, h.px, h.pz, nx, nz);
      };
      road.segments(Math.round(v.hintS / road.ds), (ax, az, bx, bz, nx2, nz2, curb, hop) => {
        if (hop && this.hopOver(v, ax, az, nx2, nz2)) { pvA = null; return; }   // [isl-tube] a low deck curb taken hard and fast: over it (the curb is in the car's ground)
        if (!curb) {
          const cont = pvA && Math.abs(pvA[2] - ax) < 1e-3 && Math.abs(pvA[3] - az) < 1e-3;
          if (pvA && !cont) vtx(pvA[2], pvA[3], pvA[4], pvA[5], 0.005, true);                      // the previous run's free end
          if (!cont) vtx(ax, az, nx2, nz2, 0.005, true);                                             // this run's start
          else if ((pvA[0] - ax) * nx2 + (pvA[1] - az) * nz2 < -0.004 && pvA[4] * nx2 + pvA[5] * nz2 < 0.99966) vtx(ax, az, (nx2 + pvA[4]) * 0.5, (nz2 + pvA[5]) * 0.5, 0.05);   // a joint convex toward the road: [karstv4] only a real bend (over 1.5 deg) and only a real penetration (5 cm: a car pressed flat on a wall is the corner test's; the joint pushed it a second time and redrock's sideways slides stopped dead more often)
          pvA = [ax, az, bx, bz, nx2, nz2];
        } else pvA = null;
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        // [rail] swept and deep: the car's middle on the road side (now, or a step ago when it has just crossed) means any corner
        // past the rail is pushed back however deep it went (it used to be ignored past 1.8 m: a fast or dropping car's tail went
        // through and wedged); a middle that crossed in this step is put back on the road side first
        const dc = (v.x - ax) * nx2 + (v.z - az) * nz2, dc0 = (x0 - ax) * nx2 + (z0 - az) * nz2, ac = ((v.x - ax) * ex + (v.z - az) * ez) / l2;
        if (dc < 0.3 && dc0 >= 0.3 && ac > -0.02 && ac < 1.02) { const back = 0.3 - dc; v.x += nx2 * back; v.z += nz2 * back; v.corners(_c8); v.cornersIn(_ci8); const vn = v.vx * nx2 + v.vz * nz2; if (vn < 0) { v.vx -= vn * nx2 * 1.2; v.vz -= vn * nz2 * 1.2; } v.hardHit(Math.abs(vn) * 0.5); }
        const deep = (v.x - ax) * nx2 + (v.z - az) * nz2 > 0 ? -6 : -1.8;
        for (let k = 0; k < 4; k++) {
          // [hitbox] the corner arc's nearest point to the rail: its centre less the radius along the rail's normal
          const px = _ci8[k * 2] - nx2 * rcK[k], pz = _ci8[k * 2 + 1] - nz2 * rcK[k], d = (px - ax) * nx2 + (pz - az) * nz2;
          if (d > 1.6 || d < deep) continue;
          const al = ((px - ax) * ex + (pz - az) * ez) / l2; if (al < -0.06 || al > 1.06) continue;
          if (curb && !(v.curbBody && v.curbBody[k])) continue;   // [hitbox] a kerbstone: the body passes over it, the tires meet it (below); a lowered nose or tail meets it too
          if (d < 0) nT = v.touch(_T, nT, k, d, px, pz, nx2, nz2);   // [hitbox] gathered, resolved once per face below
        }
        if (curb) curbTires(v, ax, az, ex, ez, l2, nx2, nz2, deep, this);
      });
      if (pvA) vtx(pvA[2], pvA[3], pvA[4], pvA[5], 0.005, true);   // [karstv3] the last run's end
      if (nT) {   // [hitbox] the barrier touches of this step: one contact per face at the middle of its touches
        const bk = (MAPS[this.mapId].road || {}).barrier, wb = WALL_BOUNCE[bk] || WALL_BOUNCE.guardrail, m = v.resolveTouches(_T, nT, wb[0], wb[1], _TO);
        for (let j = 0; j < m; j++) { const o = _TO[j]; this._hitX = o.px; this._hitZ = o.pz; this._hitNx = o.nx; this._hitNz = o.nz; if (this.level.impacts || bk) impactsFor(this.level).wall(o.px, o.pz, o.nx, o.nz, o.dv, v, bk, this.model); }   // [coll] dents and scrape marks
      }
      let hl = v.lastImpact, hm = 0;   // [snd2] what the step's hardest hit was against (the crash / scrape sound's material): 0 the barrier, 1 rock, 2 a solid, 3 a car
      if (onRoad < 4 && this.level.terrain && !this.noSlopeWalls && !(AIR && AIR.on)) terrainContact(road, v, _c8);   // [hs] banks and rock cuts are walls (noSlopeWalls: A/B testing from the console)
      if (v.lastImpact > hl) { hl = v.lastImpact; hm = 1; }
      collideSolids(this.level, v, _c8);                                                 // [coll] posts break away, barriers shove (impacts.js)
      if (v.lastImpact > hl) { hl = v.lastImpact; hm = 2; }
      { // [coll] swept guard: off the tarmac the ground under the car's middle cannot rise more than 0.9 m in one 4 ms step (a rock
        // face or cut the outline checks missed at speed, a gap in the height lookup): the step is undone and the car stopped there
        const W = this._sw || (this._sw = { x: v.x, z: v.z, y: 0, ok: false }); road.surface(v.x, v.z, v.hintS, _S);
        if (W.ok && !_S.onRoad && _S.y - W.y > 0.9 && Math.hypot(v.x - W.x, v.z - W.z) < 2 && !(AIR && AIR.y > _S.y - 0.3)) {
          // [offbank] only the speed INTO the face goes (12 % comes back), and the face scrubs the rest by friction: a glancing hit
          // slides on along it. (It threw the whole velocity back at 15 %: every such hit was a dead stop, whatever its angle.)
          const n = faceNormal(road, v, v.x, v.z), sp = Math.hypot(v.vx, v.vz) || 1, nx = n ? n[0] : -v.vx / sp, nz = n ? n[1] : -v.vz / sp, vn = v.vx * nx + v.vz * nz;
          v.x = W.x; v.z = W.z;
          if (vn < 0) {
            const tx = -nz, tz = nx, vt = v.vx * tx + v.vz * tz, vt2 = Math.sign(vt) * Math.max(0, Math.abs(vt) + 0.35 * vn), out = -0.12 * vn;
            v.vx = nx * out + tx * vt2; v.vz = nz * out + tz * vt2; v.r *= 0.8; v.hardHit(-vn * 0.6);
          } else { v.vx *= 0.9; v.vz *= 0.9; }
        }
        else { W.x = v.x; W.z = v.z; W.y = _S.y; W.ok = true; }
      }
      if (AIR) this.airPost(v, road, AIR, x0, z0);   // [isl4] faces of the crack are walls to a car below them; the edge lip
      if (v.lastImpact > hl) { hl = v.lastImpact; hm = 1; }   // [snd2] the swept guard and the crack's faces: rock
      if (road.opts.stepHook) road.opts.stepHook(this, v, road, AIR);   // [gapB] a map's own per-step rules (Sakura: the gutter rail, its bonuses)
      if (v.lastImpact > hl) { hl = v.lastImpact; hm = 0; }
      if (this.mp && this.mp.mode === 'real') this.mp.collide(v, _c8, H);   // [mp] realistic mode: solid opponents ([mpfix] rigid-body impulse against their predicted pose)
      if (v.lastImpact > hl) { hl = v.lastImpact; hm = 3; }
      if (v.x !== cx0 || v.z !== cz0) this._wallT = 0;
      if (v.lastImpact > impactMax) { impactMax = v.lastImpact; impactMat = hm; }
      // smoke + skid marks
      for (let i = 0; i < 4; i++) {
        const sv = v.slipV[i], load = clamp(v.Fz[i] / (m * 9.81 * 0.25), 0, 1.6), tar = v.surf[i] === 'road' || v.surf[i] === 'kerb';
        const amt = clamp((sv - (i < 2 ? 4.5 : 2.4)) / 9, 0, 1) * Math.min(1, load) * (tar ? 1 : 0.15);
        if (amt > 0.03 && v.speed + Math.abs(v.wRear * wR) > 3) {
          if (this.smoke && (this._smk = ((this._smk || 0) + 1) % 2) === 0) {
            const spin = i >= 2 ? (v.wRear * wR - v.u) : 0;
            _v.set(this._wx[i], wy[i] + 0.12, this._wz[i]); _v2.set(v.vx * 0.3 - sh * spin * 0.22, 0.5 + amt * 1.2, v.vz * 0.3 - ch * spin * 0.22);
            this.smoke.emit(_v, _v2, amt * (tar ? 1 : 0.5));
          }
          if (this.skids && tar) { _v.set(this._wx[i], wy[i] + 0.012, this._wz[i]); _v2.set(v.normal[0], v.normal[1], v.normal[2]); this.skids.mark(i, _v, _v2, (this.model.dims.wheelWidth || 0.24) * 0.95, clamp(amt * 1.3 + 0.15, 0, 1), Math.atan2(v.vx, v.vz)); }
        } else if (this.skids) this.skids.lift(i);
      }
      if (scoring) sc.update(H, v, { onRoad, contact: v.cl, active: true, s: v.s, lapLen: road.loop ? road.lapLength : 0, zone: this.scoreZone(v) });   // [prog] track position: points only on new ground
      // lift-off overrun pops
      if (!popped && !v.S.electric && !v.S.noPops && inp.throttle < 0.15 && (this.audio.popAllow ? this.audio.popAllow('lift') : thr0 > 0.75 && (v.S.eShift ? (v.vRpm || 0) / (v.S.eShift.redline || 7000) : v.rpm / v.S.redline) > 0.62 && Math.random() < 0.02)) {   // [pops] a flame once per overrun window the audio opened on a hard lift
        popped = true; if (this.exhaust) this.exhaust.pop(0.4 + Math.random() * 0.5); this.audio.play('pop', { intensity: 0.7 }); }
    }
    v.updateBody(dt);
    const LP = this.run && this.run.lava;   // [isl5] into the chasm: it drops to the melt, splashes, and sinks slowly into it glowing
    if (LP && this.run.sink != null) { LP.vy = LP.y > LP.top ? LP.vy - 9.81 * dt : -0.45; LP.y += LP.vy * dt; if (!LP.hit && LP.y <= LP.top) { LP.hit = true; this.level._chasmFx && this.level._chasmFx.splash(v.x, LP.top, v.z); this.audio.play && this.audio.play('crash', { intensity: 0.7 }); } v.y = LP.y; v.vx *= Math.exp(-3 * dt); v.vz *= Math.exp(-3 * dt); }
    else if (!(this.run && (this.run.fall || this.run.tip || (this.run.roll && this.run.roll.tumble)))) v.y = this._air && this._air.live ? this._air.y : damp(v.y ?? v.groundY, v.groundY ?? 0, 30, dt);   // [coll] (the fall sets its own height); [isl4] the vertical model's height on `air` maps   [axlefix] a tumble sets its own height (the body's): the air model's, frozen, held the car up
    if (this._air && this._air.live) this.airFrame(dt, v);
    // feedback
    if (v.propJolt) { this.shake = Math.max(this.shake, v.propJolt); if (v.propJolt > 0.2 && this.remote && this.remote.haptic) this.remote.haptic(Math.round(30 + v.propJolt * 160)); v.propJolt = 0; }   // [pg2] a heavy tire stack hit (propphys.js _carHit): a short jolt
    if (impactMax > 0.5) { this.shake = Math.max(this.shake, clamp(impactMax / 6, 0.15, 1));
      // [snd2] the material it hit (the map's barrier, rock, the nearest solid, another car) and the speed along the wall (the grind's pitch)
      const wall = impactMat === 1 ? 'rock' : impactMat === 2 ? hitSolidMat(this.level, v) || (MAPS[this.mapId].road || {}).barrier : impactMat === 3 ? 'car' : (MAPS[this.mapId].road || {}).barrier || 'guardrail';
      const slide = impactMat === 0 && this._hitNx !== undefined ? Math.abs(v.vx * -this._hitNz + v.vz * this._hitNx) : v.speed;
      this.audio.play(impactMax > 3 ? 'crash' : 'scrape', { intensity: clamp(impactMax / 8, 0.1, 1), wall, slide, pos: { x: this._hitX ?? v.x, y: (v.y || 0) + 0.4, z: this._hitZ ?? v.z } }); this._hitX = this._hitZ = this._hitNx = this._hitNz = undefined; this._woke && navigator.vibrate && navigator.vibrate(impactMax > 3 ? 80 : 20); }
    { // [hx] the phone controller: a hit is one jolt sized by the impact (at most 4 a second unless a harder one comes); a wall
      // scrape is a grind (wl) and wheels on a kerb a patter (kb), both streamed with the dash below
      const now = performance.now();
      if (impactMax > 1.2 && (now - (this._hxT || 0) > 250 || impactMax > (this._hxI || 0) * 1.6)) { this._hxT = now; this._hxI = impactMax; this.remote.haptic(Math.round(clamp(30 + impactMax * 30, 30, 220))); }
      this._hxW = Math.max((this._hxW || 0) - dt * 4, clamp((impactMax - 0.4) / 2.6, 0, 1));
    }
    for (const e of sc.events) { if (!this.run.free) this.hud.popup(e.text, e.kind); if (e.kind !== 'info' && e.kind !== 'crash') this.audio.play(e.kind === 'bank' || e.kind === 'bonus' ? 'bank' : e.kind === 'fail' ? 'fail' : 'combo', { intensity: clamp(sc.mult / 4, 0.25, 1) }); }   // [tap] SCRAPE ('info') is silent
    sc.events.length = 0;
    this.level.onSoftHit = (k, broke, kind) => this.audio.play(kind || 'cone', {   // [kveg] kind: a breakable's own sound
       intensity: broke ? 0.75 : 0.22 + 0.3 * k, pos: { x: v.x, y: (v.y || 0) + 0.3, z: v.z } });
    this.level.onPropHit = (kind, k, b) => { if (kind === 'stack' || kind === 'tire') this.audio.play('tirewall', { intensity: kind === 'stack' ? 0.22 + 0.78 * k : 0.12 + 0.55 * k, pos: { x: b.x, y: b.cy, z: b.z } }); };   // [pg2] heavier for a stack; [props] a tire stack's rubbery thump (cones: the cone callback below; barriers: the car's impact thud)
    updateCones(this.level, dt, v, () => { this.audio.play('cone', { intensity: 0.7 }); });   // [score2] no CONE bonus popup: only named bonuses and multipliers pop up
    this.syncCar(dt);
    // exhaust + audio
    const rpm01 = v.rpm / v.S.redline, load = v.throttle * (v.limiter ? 0.3 : 1);
    if (this.exhaust) this.exhaust.update(dt, { rpm01, throttle: v.throttle, load, speed: v.speed, limiter: v.limiter, cold: AIR_COLD[this.mapId] ?? 0.1 }, this.camera);
    if (this.smoke && this.model.taillights && MAPS[this.mapId].night) { const tl = this.model.taillights; for (let i = 0; i < 2 && i < tl.length; i++) { _v.copy(tl[i]); this.model.root.localToWorld(_v); this.smoke.setLight(i, _v, (this._tlc || (this._tlc = new THREE.Color())).setRGB(1, 0.1, 0.05).multiplyScalar(0.1 + v.brake * 0.45), 3.6); } }
    this.audio.update && this.audio.update(dt, { rpm: v.S.eShift ? v.vRpm || 0 : v.rpm, motorRpm: v.rpm, throttle: v.throttle, load, speed: v.speed, slip: this._slipN || (this._slipN = [0, 0, 0, 0]), surface: v.surf[2] === 'road' || v.surf[2] === 'kerb' ? 'road' : v.surf[2] === 'sand' ? 'sand' : 'grass', limiter: v.limiter, boost: v.S.turbo ? v.boost : 0, inside: this.cam.mode === 'hood', surfaces: v.surf, wet: (MAPS[this.mapId].road || {}).wet || 0, handbrake: v.handbrake, clutch: !!inp.clutch, ...this.earProbe(dt, v), water: road.track && road.track.val('river', v.hintS) > 0.5 ? clamp(1 - Math.abs((v.t || 0) - road.track.val('riverT', v.hintS)) / 60, 0, 1) : 0 });
    for (let i = 0; i < 4; i++) this._slipN[i] = clamp((v.slipV[i] - 1.5) / 10, 0, 1) * clamp(v.Fz[i] / 800, 0, 1);   // [snd] a wheel in the air (no load) makes no tire sound, whatever it spins or locks at
    const kerbN = (v.surf[0] === 'kerb') + (v.surf[1] === 'kerb') + (v.surf[2] === 'kerb') + (v.surf[3] === 'kerb');
    this.remote.hud(dt, { kb: v.speed > 2 ? +(kerbN / 4 * clamp(v.speed / 25, 0.25, 1)).toFixed(2) : 0, wl: +(this._hxW || 0).toFixed(2), spd: Math.round(v.speed * 3.6), gear: v.gear, rpm01: +rpm01.toFixed(2), score: sc.score + Math.round(sc.chain), mult: sc.mult, pr: this.run && (this.run.free || this.run.circuit) ? 1 : 0, slip: +Math.max(this._slipN[2], this._slipN[3]).toFixed(2), ang: Math.round(sc.angle || 0), drift: sc.drifting ? 1 : 0, grade: sc.grade || '', man: this.settings.transmission === 'manual' ? 1 : 0, lim: v.limiter ? 1 : 0, red: v.S.redline, unit: this.settings.units === 'mph' ? 'mph' : 'kmh' });
  }

  // put the 3D model where the physics says
  syncCar(dt) {
    const v = this.veh, M = this.model; if (!M) return;
    const pitch = Math.atan(v.slopeF || 0), roll = Math.atan(v.slopeR || 0);
    const RL = this.run && this.run.roll, ph = RL && !RL.tumble ? RL.phi : 0;   // [offroad] + = the left side up
    M.root.position.set(v.x, (v.y ?? 0) + (ph ? v.S.track / 2 * Math.abs(Math.sin(ph)) : 0), v.z);
    _e.set(pitch, v.h + Math.PI, roll - ph, 'YXZ'); M.root.quaternion.setFromEuler(_e);
    if (RL && RL.tumble) { const [f, up, r] = RL.tumble.M, c = RL.tumble.c, h = v.S.cgH ?? 0.47; _m4r.makeBasis(_v3a.set(r[0], r[1], r[2]), _v3b.set(up[0], up[1], up[2]), _v3c.set(-f[0], -f[1], -f[2])); M.root.quaternion.setFromRotationMatrix(_m4r); M.root.position.set(c[0] - up[0] * h, c[1] - up[1] * h, c[2] - up[2] * h); }
    if (M.body) { M.body.rotation.x = -v.pitch; M.body.rotation.z = v.roll; }
    if (this.run && this.run.fall) syncFall(this);   // [coll] tumbling / sinking attitude
    if (this.run && this.run.tip) syncTip(this);   // [lava2] tipping over the chasm's lip
    for (let i = 0; i < 4; i++) { this.wheelAng[i] -= v.spin[i] * dt; if (M.wheels[i]) M.wheels[i].rotation.x = this.wheelAng[i]; }
    if (M.steer) for (const s of M.steer) s.rotation.y = this.garageOn && this._gSteer != null ? this._gSteer : v.steer;
    if (M.steerR) for (const s of M.steerR) s.rotation.y = this.garageOn ? 0 : v.rearSteerA || 0;   // [cyb] active rear steer (the Cybertruck)   // [modshop] on the turntable the garage's steer (and an angle kit's preview lock) wins
    const night = MAPS[this.mapId] && MAPS[this.mapId].night;
    M.setLights && M.setLights({ head: !!night, brake: clamp(v.brake * 2 + (v.handbrake > 0.5 ? 0.4 : 0), 0, 1), reverse: v.gear === -1 });
    for (const l of this.headL) l.intensity = night ? 900 : 0;
    this.carfx && this.carfx.update(dt, v, { night: !!night, wy: this._wy, map: this.mapId, showroom: this.showroomOn && this.state !== 'play', camera: this.camera, spinBlur: !!(this.renderer.pipe && ((this.renderer.q && this.renderer.q.photo) || {}).mb > 0) });   // [car]   // [cam] spinBlur
    const shown = this.garageOn || (this.showroomOn && this.state !== 'play');
    if (this.damage) { if (shown) this.damage.reset(); this.damage.update(dt); }   // [dmg] the garage always shows the car clean
    if (this.beams) this.beams.update(dt, { env: this.level.env, camera: this.camera, show: shown, night: !!night });   // [beams]
  }

  // [hd] cameras (whole function rewritten in wave 2):
  //  chase / far : sits most of the way round toward the direction of TRAVEL, so the road ahead stays in frame and the
  //                car's slide angle reads on screen; looks a little toward the nose (the inside of the corner); pulls
  //                back under power and in under braking; a touch of roll with lateral g; smooth impact shake.
  //  hood        : on the scuttle ahead of the windshield, rides the body, glances into the slide.
  //  menu/garage : orbit that flattens against the barriers on narrow roads and widens its lens to keep the whole car
  //                in frame at any aspect ratio.
  //  Every camera position is kept inside the barriers (nothing outside them is solid to the camera) and above the ground.
  updateCamera(dt, t) {
    { const st = this.state, h = this.cam.mode === 'hood' && this.model && !this.garageOn && st !== 'title' && st !== 'menu' && st !== 'results' && st !== 'boot' && !(this.run && this.run.fall); if (this.model) insideGlass(this.model, h && !hoodEye(this.model).open); }   // [cam] the cabin glass thinned while the camera sits behind it
    if (this.run && this.run.fall && fallCamera(this, dt)) return;   // [coll] over the edge: the camera follows the fall and the sinking
    if (this.run && this.run.tip && this.run.tip.t > 0.25 && tipCamera(this, dt)) return;   // [lava2] into the chasm: the camera holds above the lip and watches it go in
    const v = this.veh, cam = this.camera, C = this.cam, terrain = this.level.terrain, road = this.level.road, track = this.level.track;
    const D = (this.model && this.model.dims) || {}, hl = (D.length || 4.6) / 2, hw = (D.width || 1.9) / 2, hh = D.height || 1.3;
    // pull a point back inside the barriers (margin metres clear of them); returns how far it had to move
    const fence = (p, margin) => {
      if (!road || !track || !road.rails || !road.rails[0]) return 0;
      road.project(p.x, p.z, v.hintS, _S); const i = _S.i, tt = _S.t, lim = Math.max(1.2, road.rw[i] + Math.min(road.railOff - margin, 0.35)); if (!(Math.abs(tt) > lim)) return 0;   // (the verge between tarmac and rail is full of grass and posts: stay over the road)
      const h = track.head[i], ex = Math.abs(tt) - lim, sg = Math.sign(tt); p.x += Math.cos(h) * sg * ex; p.z -= Math.sin(h) * sg * ex; return ex;
    };
    const ground = (x, z, y, clear) => { const g = terrain ? terrain.height(x, z) + clear : y; return y < g ? g : y; };
    const menu = this.state === 'title' || this.state === 'menu' || this.state === 'results' || this.state === 'boot';
    if (menu && this.garageOn) { this.garage.orbit(cam, dt, t, C, D); return; }   // [garage] slow orbit around the turntable
    if (menu) {
      // slow orbit around the parked car (the garage turntable)
      const show = this.showroomOn, fin = this.state === 'results' && this.run && this.run.finished && !show;
      if (fin && C.finT == null) { C.finT = 0; C.finA = Math.atan2(cam.position.x - v.x, cam.position.z - v.z); C.finR = clamp(Math.hypot(cam.position.x - v.x, cam.position.z - v.z), 6, 10); }   // [fin] the orbit starts where the chase camera was
      if (!fin) C.finT = null; else C.finT += dt;
      const a = fin ? C.finA + C.finT * 0.16 : t * (show ? 0.28 : 0.12) + 0.6, r = fin ? Math.min(C.finR + C.finT * 0.22, 24) : show ? 7.4 : 8.8;   // [fin] slow circle round the car, drifting a little farther out each turn
      _v.set(v.x + Math.sin(a) * r, 0, v.z + Math.cos(a) * r);
      const squeezed = fence(_v, 1.0);
      _v.y = ground(_v.x, _v.z, v.y + (show ? 1.3 : 1.9 + (fin ? (r - 8.8) * 0.12 : 0)) - Math.min(0.3, squeezed * 0.08), 0.45);     // close in beside the car: a little lower, like a photographer crouching
      if (!C.init) { cam.position.copy(_v); C.init = true; }
      cam.position.lerp(_v, 1 - Math.exp(-dt * 4)); cam.up.set(0, 1, 0); cam.lookAt(_v2.set(v.x, v.y + 0.62, v.z));
      // lens: wide enough for the car's silhouette from here (side-on and close needs far more than nose-on and far)
      const dx = v.x - cam.position.x, dz = v.z - cam.position.z, d = Math.hypot(dx, dz), ph = angDiff(Math.atan2(dx, dz), v.h), sp = Math.abs(Math.sin(ph)), cp = Math.abs(Math.cos(ph));
      const dEff = Math.max(1.6, d - (hl * cp + hw * sp) * 0.55), aspect = cam.aspect || 1.78;
      const needH = 2 * Math.atan(Math.tan(Math.atan((hl * sp + hw * cp) * 1.2 / dEff)) / aspect), needV = 2 * Math.atan(hh * 0.95 / dEff);
      cam.fov = damp(cam.fov, clamp(Math.max(needH, needV) * 180 / Math.PI, show ? 38 : 46, 78), 4, dt); cam.updateProjectionMatrix();
      return;
    }
    const sp = v.speed, velYaw = sp > 4 ? Math.atan2(v.vx, v.vz) : v.h;
    const slip = clamp(angDiff(velYaw, v.h), -1.1, 1.1) * clamp((sp - 4) / 6, 0, 1);      // + = travelling to the left of the nose
    const want = v.h + slip * 0.62;
    if (!C.init) { C.yaw = want; C.init = true; C.pull = 0; C.roll = 0; C.hy = v.y; C.side = 0; C.lift = 0; C.cy = null; }
    C.yaw += angDiff(want, C.yaw) * (1 - Math.exp(-dt * (5 + Math.min(sp, 30) * 0.12)));
    C.pull = damp(C.pull || 0, clamp(v.axF * 0.045, -0.55, 0.6), 3, dt);
    C.roll = damp(C.roll || 0, clamp(v.ayF * 0.0032, -0.045, 0.045), 4, dt);
    C.hy = damp(C.hy ?? v.y, v.y, 7, dt);   // [isl5] softer (was 12): a bump, the edge lip or rough dirt no longer jerks the view
    C.hy = clamp(C.hy, v.y - 0.3, v.y + 0.6);   // [cam] but never far behind: up a fast climb or over a crest the lag sank the camera toward the road
    // shake: impacts (this.shake decays in step()), plus a faint buzz off the tarmac and at very high speed
    const offRoad = v.surf[2] !== 'road' && v.surf[2] !== 'kerb' && v.surf[3] !== 'road' && v.surf[3] !== 'kerb';
    const sk = (this.shake * 0.11 + (offRoad ? 0.018 : 0) * clamp(sp / 15, 0, 1) + clamp((sp - 55) / 60, 0, 1) * 0.006) * (this.settings.shake ?? 1);
    const sx = Math.sin(t * 61.3) * Math.cos(t * 37.1) * sk, sy = Math.sin(t * 53.7 + 1.3) * Math.cos(t * 29.9) * sk, sr = Math.sin(t * 47.9 + 2.1) * sk * 0.12;
    const hood = C.mode === 'hood' && this.model ? hoodEye(this.model) : null;   // [cam] behind the windshield (src/drift/hoodcam.js)
    if (hood) {
      bodyToWorld(this.model, hood.p, _v); cam.position.set(_v.x + sx, _v.y + sy * 1.4, _v.z);
      _e.set(Math.atan(v.slopeF || 0) - 0.035 + (hood.pitch || 0) - v.pitch * 0.5, v.h + slip * 0.3 + Math.PI, Math.atan(v.slopeR || 0) + v.roll * 0.6 + sr, 'YXZ'); cam.quaternion.setFromEuler(_e);
      cam.fov = damp(cam.fov, hood.fov + clamp(sp * 0.08, 0, 6), 5, dt);   // [lead] windshield view, wider   // [cam] from behind the glass: per car, to just past the dashboard's edge
    } else {
      // [cam] a little higher (2.05 -> 2.3 m; far 4.1 -> 4.3 m), taller cars lift it with them (Hoonicorn, Delta, Ioniq 5 N); the
      // look point scales with the car's height. Speed pulls the camera back and widens the lens; the look-down angle is kept
      // to at least 85 % of the standstill one, and the camera never comes lower than the car's roof + 0.8 m over the road.
      const far = C.mode === 'far', tall = Math.max(0, hh - 1.25), lookH = 0.66 + 0.34 * hh, d0 = (far ? 9.5 : 5.7) + 2.3;
      const dist = (far ? 9.5 : 5.7) + sp * 0.022 + C.pull, h0 = (far ? 4.3 : 2.3) + tall * 0.8 + Math.abs(slip) * (far ? 0.3 : 0.22);   // [lead] a little higher on both chase views
      const hgt = Math.max(h0, lookH + (h0 - lookH) * 0.85 * (dist + 2.3) / d0, hh + 0.8);
      _v.set(v.x - Math.sin(C.yaw) * dist, 0, v.z - Math.cos(C.yaw) * dist);
      const ex = fence(_v, 0.6); C.lift = damp(C.lift || 0, Math.min(1.1, ex * 0.45), 6, dt);       // squeezed against a barrier: rise a little instead
      { const gy = terrain ? (road && road.opts.camGround ? road.opts.camGround(_v.x, _v.z, terrain) : terrain.height(_v.x, _v.z)) : -1e9, want = Math.max(C.hy + hgt + C.lift, gy + 0.5); C.cy = C.cy == null || !Number.isFinite(C.cy) ? want : damp(C.cy, want, 6, dt); _v.y = Math.max(C.cy, gy + 0.2, v.y + hh + 0.8); }   // [isl5] the camera's clearance over the ground eases instead of stepping with every bump under it   // [cam] floor: over the car's roof   // [isl-tube] road.opts.camGround: a map's own ground for the camera (under a tunnel roof it is the road, not the hill over it)
      cam.position.set(_v.x + sx, _v.y + sy, _v.z);
      const cr = Math.cos(C.yaw), sn = Math.sin(C.yaw); cam.up.set(-cr * Math.sin(C.roll + sr), Math.cos(C.roll + sr), sn * Math.sin(C.roll + sr));
      // look just ahead of the car along the camera line, leaning toward where the nose points as the angle grows
      const ns = Math.abs(slip) * 1.3;
      const MV = MAPS[this.mapId] || {};   // [ring2] camLook / camFov: a map can lift the chase view a little (THE RING: the arch overhead)
      cam.lookAt(_v2.set(v.x + sn * 2.3 + Math.sin(v.h) * ns, C.hy + lookH + (MV.camLook || 0), v.z + cr * 2.3 + Math.cos(v.h) * ns));   // [cam] lookH (was 1.05)
      cam.fov = damp(cam.fov, (far ? 52 : 56) + (MV.camFov || 0) + clamp(sp * 0.24, 0, 17) + Math.abs(slip) * 3, 4, dt);
    }
    cam.near = hood ? hood.near : 0.3;   // [cam] behind the glass the A-pillars and the roof's edge are centimeters away   // [isl4] the chase views are metres from anything: a 0.3 m near plane gives the depth buffer 2.5x the precision far out (shorelines, far islands)
    cam.updateProjectionMatrix();
  }

  pushHUD(dt) {
    const v = this.veh, sc = this.scoring, R = this.run, def = MAPS[this.mapId], road = this.level.road;
    const d = this._hud || (this._hud = {}), mph = this.settings.units === 'mph';
    const es = v.S.electric && v.S.eShift;   // [eshift] the Ioniq 5 N: N e-shift's virtual gear and tach on the dash
    d.redline = es ? es.redline || 7000 : v.S.redline; d.speed = v.speed * (mph ? 2.237 : 3.6); d.unit = mph ? 'MPH' : 'KM/H'; d.rpm01 = es ? (v.vRpm || 0) / d.redline : v.rpm / v.S.redline; d.gear = v.gear === -1 ? 'R' : v.gear === 0 ? 'N' : v.S.electric ? (es ? String(v.vGear || 1) : 'D') : String(v.gear);   // [ev] electric: D
    d.limiter = v.limiter;
    d.throttle = v.throttle; d.brake = v.brake; d.handbrake = v.handbrake; d.steer = this.input.state.steer;
    d.angle = sc.angle; d.drifting = sc.drifting; d.grade = sc.grade; d.score = sc.score; d.chain = Math.round(sc.chain); d.mult = sc.mult; d.chainT = sc.chainT;
    d.progress = R.loop ? clamp(road.lapS(v.hintS) / road.lapLength, 0, 1) : R.free ? (R.limit ? clamp(R.time / R.limit, 0, 1) : null) : clamp((v.hintS - road.sStart) / (road.sFinish - road.sStart), 0, 1);
    if (R.loop) { d.lap = Math.min(R.lap, def.laps || R.lap); d.laps = def.laps || 0; d.lapScore = sc.score + Math.round(sc.chain) - R.lapScore0; }
    d.lapMode = !!R.circuit;   // [lap] the top right shows this lap's time, the best lap and the last lap instead of the score
    if (R.circuit) { const pb = (this.save.lapBests || {})[this.mapId]; d.lapTime = R.time - R.lapTime0; d.bestLap = pb ? pb.time : null; d.lastLap = R.laps.length ? R.laps[R.laps.length - 1].time : null; }
    d.practice = R.free; d.time = R.limit ? Math.max(0, R.limit - R.time) : R.time; d.best = R.free ? null : (this.save.bests[this.mapId] || {}).score ?? null; d.targets = null;   // [lead] no bronze / silver / gold on the HUD
    d.offRoad = v.surf[0] !== 'road' && v.surf[1] !== 'road' && v.surf[2] !== 'road' && v.surf[3] !== 'road' && v.surf[2] !== 'kerb'; d.wrongWay = R.wrongT > 1.2; d.touch = this.isTouch && !this.remote.active;
    this.hud.update(d, dt);
  }

  // dev: save the current frame through the dev server (dev/shots/<name>.jpg)
  async shot(name, w = 1280) {
    this.renderer.render(0.016, this.time);
    const src = this.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    const r = await fetch('http://localhost:5173/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.85) }); return r.ok ? name : 'fail';
  }
}
