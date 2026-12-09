// DRIFT WORLD — effects director. One object the game creates (three `// [fx]` lines in game.js):
//   this.fxw = new DriftFX(this);      after the smoke / skid / exhaust objects exist
//   this.fxw.setMap(id);               at the end of loadMap
//   this.fxw.update(dt, t);            once per frame, before smoke.update and the render
// It owns the FX stage (reduced-resolution soft-particle buffer, see stage.js), moves the tire smoke and the exhaust
// onto it, feeds them the map's lamps and the car's lamps, and adds everything the game itself does not emit:
//   plumes   a second smoke pool for what the surface gives up: dirt and grass dust, desert sand, snow powder,
//            spray and mist on the wet lot, dust off a dirty road edge
//   bits     rubber marbles, gravel and clods, snow clumps, water drops, sparks and paint flecks on barrier contact
//            (guardrail, concrete and station steel each answer differently), cone plastic
//   ruts     tire tracks in snow / sand / dirt shoulders (a SkidMarks instance in the surface's own color)
//   air      rain on the lot, snow on the heights, pollen in the valley's shafts, blowing sand, ice glitter (weather.js)
//   tires    a tire-temperature model that thickens and warms the rubber smoke as the rears heat up
// Everything is read from the game's state once per frame; nothing here runs inside the physics loop.
import * as THREE from 'three';
import { FxStage, setFxContext } from './stage.js';
import { TireSmoke } from './smoke.js';
import { SkidMarks } from './skid.js';
import { Bits, CHIP, SPARK, DROP } from './bits.js';
import { Weather } from './weather.js';
import { Snowfall } from './snowfall.js';
import { Spindrift } from './spindrift.js';
import { Dust } from './dust.js';
import { Puddles } from './puddles.js';
import { Trample } from './trample.js';   // [trample]

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _c = new THREE.Color(), _S = {}, _c8 = new Float32Array(8), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3();
const C = (r, g, b) => new THREE.Color(r, g, b);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// what a wheel raises from each surface kind (road.surface().kind)
const SURF = {
  grass:    { tint: C(0.64, 0.48, 0.30), op: 1.2, life: 0.75, size: 0.9, roll: 0.25, chip: C(0.20, 0.17, 0.10), chipSize: 0.016, chips: 9, rut: C(0.62, 0.56, 0.46), rutOp: 0.5 },
  dirt:     { tint: C(0.66, 0.47, 0.28), op: 1.3, life: 0.9, size: 1.0, roll: 0.35, chip: C(0.24, 0.18, 0.12), chipSize: 0.018, chips: 12, rut: C(0.6, 0.52, 0.42), rutOp: 0.55 },
  sand:     { tint: C(1.0, 0.72, 0.44), op: 1.0, life: 1.35, size: 1.1, roll: 0.4, chip: C(0.55, 0.40, 0.26), chipSize: 0.010, chips: 6, rut: C(0.70, 0.62, 0.54), rutOp: 0.6 },
  snow:     { tint: C(1.36, 1.38, 1.42), op: 1.0, life: 0.42, size: 0.85, roll: 0.5, chip: C(1.0, 1.02, 1.08), chipSize: 0.022, chips: 14, rut: C(0.66, 0.72, 0.84), rutOp: 0.7 },
  concrete: null, metal: null, road: null, kerb: null,
};
// per map: air preset, pool behaviour for the plumes, wet road
const MAPFX = {
  lot:     { air: 'rain', wet: 0.85, plume: { buoyancy: 0.25, lifeMin: 1.2, lifeMax: 3.0 } },
  valley:  { air: 'motes', plume: { buoyancy: 0.5, lifeMin: 2.5, lifeMax: 5.0 }, edge: 'grass' },
  heights: { air: null, snow: 'flurry', spindrift: 16, plume: { buoyancy: -0.25, lifeMin: 2.2, lifeMax: 4.5 }, edge: 'snow', cold: 1 },
  // [gapE] Red Rock: the user saw the dust as strong dirt smudges. Fine desert dust is a big, thin, soft veil: the wheels' plume
  // puffs grow two to three times larger at about half the opacity (capped lower), round and smooth (less noise erosion),
  // live twice as long and lift slowly, with a pale self-shadow, a faint ground shadow and a strong forward-scatter glow toward
  // the sun; the ambient wisps (dust.js) are large faint drifting sheets. `surf` overrides the shoulder's emission per map.
  redrock: { air: null, dust: { tint: [0.92, 0.6, 0.42], count: 46, alpha: 0.16, speed: 3.2 },
    plume: { buoyancy: 0.18, lifeMin: 6.0, lifeMax: 11.0, sizeStart: 0.7, sizeEndMin: 4.6, sizeEndMax: 9.0, opacity: 0.085, maxAlpha: 0.22, thinning: 1.15, erosion: 0.36, shadow: 0.7, groundShadow: 0.18, scatter: 4.5, turbulence: 0.7, spread: 1.7, inherit: 0.3 },
    surf: { sand: { tint: C(0.92, 0.62, 0.43), op: 0.6, life: 1.9, size: 1.7 } }, edge: 'sand' },
  ring:    { air: null, plume: { buoyancy: 0.6, lifeMin: 3, lifeMax: 6 } },             // vacuum: nothing hangs in it
  harbor:  { air: null, wet: 0, plume: { buoyancy: 0.2, lifeMin: 1.6, lifeMax: 3.6 } },   // damp sea fog: smoke hangs, no rain, no spray
  city:    { air: null, wet: 0, plume: { buoyancy: 0.35, lifeMin: 1.8, lifeMax: 4.0 } },  // dry night downtown
  sakura:  { air: null, snow: 'light', plume: { buoyancy: 0.3, lifeMin: 2.2, lifeMax: 4.5 }, edge: 'grass', cold: 1 },   // [atmo] light snow at sunset (snowfall.js)
  // [water2] Highland Pass and Karst Peaks are `like: 'sakura'` and so took Sakura's light SNOWFALL (snowfall.js): the short
  // white dashes falling all round the car and over the road on Highland (drive56). Neither map has snow: their own entries.
  highland: { air: null, plume: { buoyancy: 0.3, lifeMin: 2.2, lifeMax: 4.5 }, edge: 'grass', cold: 1 },
  karst:    { air: null, plume: { buoyancy: 0.3, lifeMin: 2.2, lifeMax: 4.5 }, edge: 'grass' },
};
// [wind] the air each map's smoke drifts in, m/s [x, z] at a couple of meters up, gust share and gust period (s): a squall
// on the pass, a sea breeze on the coast and harbor, still air in the vacuum ring. Gusts build and fade (two slow sines).
const WIND = {
  heights: [2.2, 0.9, 0.5, 10], highland: [2.6, 1.0, 0.45, 9], sakura: [1.1, 0.45, 0.4, 12], karst: [1.3, 0.5, 0.4, 11],
  coast: [2.4, 0.7, 0.4, 8], island: [2.2, -0.8, 0.4, 8], harbor: [1.8, -0.7, 0.35, 10], airfield: [2.0, 0.8, 0.4, 9],
  outback: [1.6, 0.6, 0.45, 9], redrock: [1.8, 0.7, 0.45, 9], vine: [1.0, 0.4, 0.35, 12], valley: [1.0, 0.4, 0.35, 12],
  city: [0.6, 0.25, 0.3, 14], lot: [0.8, 0.3, 0.3, 12], ring: [0, 0, 0, 10],
};
// per renderer tier: stage resolution (of the frame), smoke fill budget (full-res screens), share of the air particles
const TIERS = { low: { scale: 0.25, budget: 3, air: 0 }, medium: { scale: 0.333, budget: 4.5, air: 0.5 }, high: { scale: 0.4, budget: 5, air: 1 }, ultra: { scale: 0.5, budget: 9, air: 1 } };
// what a barrier gives back when the body scrapes it. sparks = how readily it throws them, tint = their color at full
// heat, h = height band of the contact above the road (m), life / speed = scale on how long and how fast they fly,
// bounce = how lively they are off the road, chunks = share of heavy long-lived grains, dust / flecks = plume and paint
const BARRIER = {
  // W-beam steel: a steady shower of fine yellow-white sparks from the beam's edge
  guardrail: { sparks: 1.0, tint: C(1.0, 0.86, 0.55), h: [0.42, 0.64], life: 1.0, speed: 1.0, bounce: 0.38, chunks: 0.035, dust: 0.0, flecks: 0.5 },
  // concrete: it mostly grinds. A few short orange sparks off the aggregate, a lot of pale dust, paint left behind
  concrete:  { sparks: 0.22, tint: C(1.0, 0.62, 0.30), h: [0.15, 0.7], life: 0.6, speed: 0.75, bounce: 0.28, chunks: 0.01, dust: 1.0, flecks: 1.0, dustTint: C(0.72, 0.70, 0.66) },
  // station steel plate: the liveliest, whiter, bouncing far across the deck
  metal:     { sparks: 1.5, tint: C(1.0, 0.93, 0.78), h: [0.15, 0.85], life: 1.15, speed: 1.1, bounce: 0.46, chunks: 0.05, dust: 0.0, flecks: 0.3 },
};

const clamp01 = (x) => Math.max(0.4, Math.min(1, x));
export class DriftFX {
  constructor(game) {
    this.game = game;
    const r = game.renderer, low = game.smoke ? game.smoke.quality === 'low' : !!game.isTouch;
    this.low = low; this.mid = !!(game.smoke && game.smoke.quality === 'medium'); this.mapId = null; this.time = 0;
    if (r && r.gl && r.gl.getContext) setFxContext(r.gl.getContext());     // dynamic buffers are streamed by us, not rewritten mid-pass by three
    this.stage = r && r.photoreal && r.pipe ? new FxStage({ scale: 0.4 }).attach(r.pipe) : null;
    const scene = game.scene, st = this.stage;
    // the second pool: dust / sand / snow / spray
    this.plume = new TireSmoke(scene, { max: low ? 1400 : 2200, quality: low ? 'low' : 'high', renderer: r && r.gl });
    Object.assign(this.plume.params, { rate: low ? 40 : 66, sizeStart: 0.42, sizeEndMin: 1.7, sizeEndMax: 3.3, opacity: 0.16, inherit: 0.4, spread: 1.3, wakeSize: 1.5, groundShadow: 0.5, erosion: 0.66, veil: 0.05 });
    this.plume.mesh.renderOrder = 19; this.plume.stepDt = 1 / 60;
    this.bits = new Bits(scene, { max: low ? 600 : 1800 });   // [spray] room for the spray's drops
    this.air = new Weather(scene, { max: low ? 2200 : 5200 });
    this.snow = new Snowfall(scene);                          // [atmo] falling snow on the snow maps (snowfall.js)
    this.spin = new Spindrift(scene);                         // [atmo] snow banners off the ridge crests (spindrift.js), high / ultra
    this.dust = new Dust();                                   // [rr] wind-blown desert dust: soft wisps on the stage (dust.js)
    if (st) { st.add(this.dust.mesh); st.adopt(this.dust.material); } else scene.add(this.dust.mesh);
    this.trample = new Trample(r && r.gl);                    // [trample] grass and shrubs pushed aside and trampled by the car (trample.js)
    this.puddles = new Puddles(game, st);                     // [pud] standing water: spray, wet tracks, ripples, puddle grip (puddles.js)
    this.ruts = new SkidMarks(scene, { max: low ? 1200 : 3000, opacity: 0.6 });
    this.ruts.mesh.renderOrder = -7;
    if (st) {
      for (const o of [game.smoke, game.exhaust, this.plume]) o && o.setStage && o.setStage(st);     // the air stays in the main scene; [spark2] so do the bits (sparks, chips, drops): crisp at full resolution, not soft blobs
    }
    this.temp = 0;                                            // rear tire temperature 0 (cold) .. 1 (cooking)
    this._gust = 1; this._gustT = 0; this._glow = 0; this._glowPos = new THREE.Vector3(); this._glowCol = new THREE.Color(1, 0.6, 0.25);
    this._wall = [0, 0, 0, 0]; this._acc = new Float32Array(16); this._cone = 0; this.lamps = [];
    this._paint = new THREE.Color(0.5, 0.5, 0.55);
    this.stats = { plume: 0, bits: 0 };
    this._plume0 = { ...this.plume.params };                  // [gapE] each map starts from these (a map's own keys must not leak into the next)
  }

  setMap(id) {
    const g = this.game, L = g.level, env = L.env || {}, like = g.level.def && g.level.def.like;
    const M = this.M = { ...(MAPFX[id] || MAPFX[like] || {}) };   // [car] a map without its own entry takes its parent's (harbor -> lot)
    M.S = {}; for (const k in SURF) M.S[k] = SURF[k] && M.surf && M.surf[k] ? { ...SURF[k], ...M.surf[k] } : SURF[k];   // [gapE] the map's own emission per surface
    { const uw = L.road && L.road.uniforms && L.road.uniforms.uWet ? L.road.uniforms.uWet.value : 0; if (M.wet === undefined && uw > 0.05) M.wet = uw; }   // [car] any wet road sprays
    this.mapId = id;
    L.fxStage = this.stage;   // [gapE] map effects that need the scene depth (the coast lighthouse beams) draw on the stage
    const road = L.road, night = !!(g.level.def && g.level.def.night) || id === 'lot';
    if (!road) this.puddles.setMap(null);   // [pud]
    this.trample.reset();   // [trample]
    if (!road) return;   // a scene with no road (nothing to dress with spray, snow or ruts)
    this.night = night;
    const sunColor = new THREE.Color(env.sunColor ?? 0xffffff).multiplyScalar(env.sunIntensity ?? 3), ambient = new THREE.Color(env.hemiSky ?? 0x8899cc).multiplyScalar(env.ambient ?? 1);
    const wind = this.wind = new THREE.Vector3(1.2, 0, 0.6);
    const groundY = (x, z) => road.surface(x, z, g.veh.hintS, _S).y;
    this.plume.clear(); this.bits.clear(); this.ruts.clear();
    const ground = new THREE.Color(env.hemiGround ?? 0x443322).multiplyScalar((env.ambient ?? 1) * 0.9);
    this.plume.setEnvironment({ sunDir: env.sunDir, sunColor, ambient, ground, wind, groundY, night: night ? 1 : 0 });
    g.smoke && g.smoke.setEnvironment({ ground });               // undersides take the map's ground bounce, like every lit surface
    Object.assign(this.plume.params, this._plume0, M.plume || {});
    this.bits.setEnvironment({ sunColor, ambient, groundY });
    // the map's lamps light the smoke, the plumes and the rain (the lot's floodlights)
    const lamps = this.lamps = (L.lamps || []).filter((l) => l && l.isPointLight).map((l) => ({ position: l.getWorldPosition(new THREE.Vector3()), color: l.color, intensity: l.intensity, distance: l.distance }));
    for (const p of [g.smoke, this.plume]) p && p.setSceneLamps && p.setSceneLamps(lamps);
    this.air.setMap(M.air, { density: 1, lamps, sunColor, ambient, wind });
    this.dust.setMap(!!M.dust && !!this.stage, { ...(M.dust || {}), sunColor, ambient, wind });   // [rr] soft only on the stage: off without it
    // [atmo] snow stops under cover: the map's tunnels as segments of the road with a half width and a roof
    { const tr = L.track, cover = [], P = (s) => new THREE.Vector3(tr.x(s), tr.y(s), tr.z(s));
      if (M.snow && tr && tr.tags) for (const tg of tr.tags) if (tg.tag === 'tunnel') for (let s = tg.s0 + 3; s < tg.s1 - 3; s += 8) { const s2 = Math.min(s + 8, tg.s1 - 3); cover.push({ a: P(s), b: P(s2), r: (tr.val ? tr.val('rw', s) : 6) + 2.5, roof: 8 }); }
      this.snow.tier = (g.renderer && g.renderer.qualityName) || 'high';
      this.snow.setMap(M.snow || null, { sunColor, ambient, cover });
      this.spin.clear(); if (M.spindrift) this.spin.build(L, { count: M.spindrift, wind: this.snow.wind, sunColor, ambient });
      const RU = road.uniforms || {}; const rs = env.roadSnow || [0, 0, 0]; if (RU.uSnow) RU.uSnow.value.set(rs[0], rs[1], rs[2], 0); if (RU.uWear) RU.uWear.value = env.roadWear || 0; if (RU.uRoadTone) RU.uRoadTone.value = env.roadTone ?? 1;
      if (RU.uSnowCov) { const tn = []; for (const t of (tr && tr.tags ? tr.tags : []).filter((x) => x.tag === 'tunnel').sort((a, b) => a.s0 - b.s0)) { const q = tn[tn.length - 1]; if (q && t.s0 <= q.s1 + 1) q.s1 = Math.max(q.s1, t.s1); else tn.push({ s0: t.s0, s1: t.s1 }); }   /* one span per bore */ RU.uSnowCov.value.forEach((v, i) => tn[i] ? v.set(tn[i].s0, tn[i].s1) : v.set(-1e9, -1e9)); } }   // [atmo] snow banks, dusting, blowing powder on the tarmac (road.js)
    this._tier = null; this._tierApply();
    this.puddles.setMap(road, { sunDir: env.sunDir, sunColor, ambient, wind, lamps, rain: M.air === 'rain', damp: M.wet || 0 });   // [pud] [water] damp: the whole road wet
    // ruts take the color of the shoulder
    const sk = SURF[road.shoulderKind];
    if (sk) { this.ruts.uniforms.uRubber.value.copy(sk.rut); this.ruts.uniforms.uOpacity.value = sk.rutOp; }
    this.barrier = BARRIER[road.opts && road.opts.barrier] || BARRIER.concrete;
    if (g.exhaust) g.exhaust.params.lightPower = night ? 7 : 2.5;
    if (g.smoke) { g.smoke.params.groundShadow = night ? 0 : 0.85; for (let i = 2; i < 6; i++) g.smoke.setLight(i, null, null, 0); }
    for (let i = 0; i < 6; i++) this.plume.setLight(i, null, null, 0);
    this.temp = 0;
  }

  // Fill is what smoke costs: stage resolution and the overdraw budget follow the renderer's quality tier.
  // budget = full-resolution screens' worth of smoke fragments per frame; scale² of it is what the stage really shades.
  _tierApply() {
    const r = this.game.renderer, tier = (r && r.qualityName) || 'high';
    // [lead] load (0.4..1, from game.frameLoad): heavy moments (crash, long drift, big smoke) shrink the smoke fill budget
    // for a moment so the frame rate holds; it recovers as soon as frames are back on time
    const load = Math.round(clamp01(this.game.frameLoad ?? 1) * 10) / 10;
    if (tier === this._tier && load === this._load) return; const tierChanged = tier !== this._tier; this._tier = tier; this._load = load;
    const T = TIERS[tier] || TIERS.high, g = this.game;
    if (this.stage && tierChanged) { this.stage.scale = T.scale; this.stage.probe = tier === 'ultra'; }
    if (g.smoke) g.smoke.params.fillBudget = (this.low ? Math.min(T.budget, 3) : this.mid ? Math.min(T.budget, 4) : T.budget) * load;
    this.plume.params.fillBudget = T.budget * 0.5 * load;
    if (!tierChanged) return;
    if (this.mapId && this.M) this.air.setDensity((this.low ? 0.45 : 1) * T.air);
    this.dust.setDensity((this.low ? 0.5 : 1) * T.air);
    this.snow.setTier(tier); this.spin.setOn(tier === 'high' || tier === 'ultra');
  }

  // [lead] a car going into the water (harbor quay): a white crown of spray around the body, a wall thrown forward,
  // and drops raining back down. Call once at the moment of entry; speed in m/s.
  splash(x, y, z, vx, vz, speed) {
    const k = Math.min(1, 0.35 + speed / 25), n = this.low ? 6 : 12;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 6.2831853, r = 1.6 + Math.random() * 0.8;
      _v.set(x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r); _v2.set(Math.cos(a) * 2.5 * k + vx * 0.25, 3.5 + 4.5 * k * Math.random(), Math.sin(a) * 2.5 * k + vz * 0.25);
      this.plume.emit(_v, _v2, 1, { dt: 0.05, tint: _c.setRGB(0.88, 0.92, 0.96), opacity: 0.7, life: 1.4, size: 1.6 + k });
    }
    _v.set(x + vx * 0.08, y + 0.4, z + vz * 0.08); _v2.set(vx * 0.5, 5 * k, vz * 0.5);
    this.plume.emit(_v, _v2, 1, { dt: 0.05, tint: _c.setRGB(0.92, 0.95, 0.98), opacity: 0.8, life: 1.8, size: 3 * k + 1.5 });
    _v.set(x, y + 0.5, z); _v2.set(vx * 0.4, 4 + 3 * k, vz * 0.4);
    this.bits.spawn(DROP, _v, _v2, { n: this.low ? 40 : 90, spread: 3.5 * k + 1.5, up: 3 * k, size: 0.02, life: 1.4, color: _c.setRGB(0.75, 0.82, 0.88), jitter: 1.4 });
  }

  update(dt, t) {
    const g = this.game, v = g.veh, L = g.level, road = L && L.road, smoke = g.smoke, ex = g.exhaust, M = this.M || {};
    this._tierApply();
    if (!road || !v || !this.mapId) return;
    { const W = WIND[this.mapId] || [1.2, 0.6, 0.3, 12], gs = 1 + W[2] * (0.6 * Math.sin(t * 6.283 / W[3]) + 0.4 * Math.sin(t * 6.283 / (W[3] * 0.37) + 1.7));   // [wind]
      for (const pool of [smoke, this.plume]) if (pool && pool.env) pool.env.wind.set(W[0] * gs, 0, W[1] * gs); }
    if (road.terrain && !road.terrain.heights) return;   // [karst] the old level is torn down while the next map loads (a slow load ran the wet lot's puddles on a disposed terrain)
    this.time += dt;
    const live = dt > 0 && (g.state === 'play' || g.state === 'countdown' || g.state === 'results');
    // car glass tints the smoke seen through it (the panes are re-collected when the model changes)
    if (this.stage && g.model && g.model.root && this._glassFor !== g.model.root) {
      this._glassFor = g.model.root; const panes = []; let op = 0.58;
      g.model.root.traverse((o) => { if (o.isMesh && o.userData.role === 'glass') { panes.push(o); if (o.material && o.material.opacity < 1) op = o.material.opacity; } });
      this.stage.setGlass(panes, 1 - op);
    }
    // afterfire character follows the car in use
    if (ex && ex.setEngine && this._engFor !== v.S) { this._engFor = v.S; ex.setEngine(v.S); }
    if (g.model && g.model.root && dt > 0 && g._wx) {
      const sh = Math.sin(v.h), ch = Math.cos(v.h), speed = v.speed, wR = v.S.wheelR, m = v.S.mass;
      // the car as an obstacle and a mover of air for both pools (wake, flow around the body, no smoke through the cabin)
      const dims = g.model.dims || {}, B = this._body || (this._body = {});
      B.x = v.x; B.y = v.y ?? v.groundY ?? 0; B.z = v.z; B.h = v.h; B.vx = v.vx; B.vz = v.vz;
      B.length = v.S.length || dims.length || 4.5; B.width = v.S.width || dims.width || 1.8; B.height = dims.height || 1.35; B.clearance = 0.2; B.c0 = ((v.lf || 0) - (v.lr || 0)) / 2;
      smoke && smoke.setBody && smoke.setBody(B); this.plume.setBody(B);
      // [smoke2] the other players' cars in a contact lobby stir and block the smoke like this one does
      if (smoke && smoke.setOthers) {
        const mp = g.mp, O = this._others || (this._others = []); O.length = 0;
        if (mp && mp.mode === 'real' && mp.code && mp.peers) for (const p of mp.peers.values()) {
          const G = p.ghost; if (!G || !G.live || !G.placed) continue; const dm = p.dm || [2.3, 0.95, 0];
          O.push({ x: G.x, y: G.y ?? B.y, z: G.z, h: G.h, vx: G.vx || 0, vz: G.vz || 0, length: dm[0] * 2, width: dm[1] * 2, height: 1.35, clearance: 0.2, c0: dm[2] });
        }
        smoke.setOthers(O); this.plume.setOthers && this.plume.setOthers(O);
      }
      let rearHeat = 0;
      for (let i = 0; i < 4; i++) {
        const px = g._wx[i], pz = g._wz[i], py = g._wy ? g._wy[i] : v.y;
        const kind = v.surf[i], sv = v.slipV[i] || 0, load = clamp(v.Fz[i] / (m * 9.81 * 0.25), 0, 1.6);
        const tar = kind === 'road' || kind === 'kerb';
        const slipAmt = clamp((sv - 1.2) / 8, 0, 1) * Math.min(1, load);
        const spin = i >= 2 ? (v.wRear * wR - v.u) : 0;
        if (i >= 2 && tar) rearHeat += clamp((sv - 2.4) / 9, 0, 1) * Math.min(1, load) * 0.5;
        // a spinning rear drags its smoke round with it: part of it leaves over the top of the tire, out of the arch
        if (i >= 2 && tar && smoke && live && spin > 3.5) {
          const a2 = clamp((sv - 2.4) / 9, 0, 1) * Math.min(1, load) * clamp((spin - 3.5) / 10, 0, 1) * 0.4;
          if (a2 > 0.03) {
            const side = i === 2 ? -1 : 1;                      // wheel order FL FR RL RR, right = (-cos h, sin h)
            _v.set(px - sh * 0.28 + side * -ch * 0.10, py + wR * 1.75, pz - ch * 0.28 + side * sh * 0.10);
            _v2.set(v.vx * 0.55 - sh * 1.5 + side * -ch * 1.6, 0.9, v.vz * 0.55 - ch * 1.5 + side * sh * 1.6);
            smoke.emit(_v, _v2, a2, { dt, size: 0.8 });
          }
        }
        const S = (M.S || SURF)[kind];   // [gapE] the map's own emission (setMap)
        if (S && speed > 1.5 && live) {
          // ---- off the tar: dust / sand / snow, clods, a rut
          const amt = clamp(speed / 26, 0, 1) * S.roll + slipAmt * 0.9;
          if (amt > 0.04) {
            _v.set(px, py + 0.1, pz); _v2.set(v.vx * 0.45 - sh * spin * 0.25, 0.6 + amt, v.vz * 0.45 - ch * spin * 0.25);
            this.plume.emit(_v, _v2, Math.min(1, amt), { dt, tint: S.tint, opacity: S.op, life: S.life, size: S.size });
            if ((this._acc[i] += dt * S.chips * (0.3 + slipAmt * 2) * Math.min(1, speed / 12)) >= 1) {
              const n = this._acc[i] | 0; this._acc[i] -= n;
              _v2.set(v.vx * 0.5 - sh * spin * 0.3, 1.2, v.vz * 0.5 - ch * spin * 0.3);
              this.bits.spawn(CHIP, _v, _v2, { n, spread: 2.2 + speed * 0.08, up: 1.6, color: S.chip, size: S.chipSize, life: 1.6 });
            }
          }
          _v.set(px, py + 0.014, pz); _n.set(v.normal[0], v.normal[1], v.normal[2]);
          this.ruts.mark(i, _v, _n, (g.model.dims.wheelWidth || 0.24) * 1.05, clamp(0.45 + slipAmt * 0.6, 0, 1), Math.atan2(v.vx, v.vz));
        } else {
          this.ruts.lift(i);
          if (tar && live) {
            if (M.wet) {
              // ---- wet pad: spray off every wheel, a mist trail behind, drops in the rooster tail
              // [water2] only a soaked road (the lot) throws any of this; a merely damp one (Highland 0.24, Karst 0.35) throws none:
              // on Highland these plume puffs were the "big soft lavender puffs" at the rear tires (drive86), the clouds the user
              // asked to be rid of. Their tint is now neutral gray-white too (it was blue, which the map grade turned lavender).
              const soak = clamp((M.wet - 0.5) / 0.3, 0, 1);
              const wetK = clamp(M.wet / 0.6, 0.5, 1.4), amt = (clamp((speed - 3) / 24, 0, 1) * 0.7 + slipAmt * 0.6) * wetK * soak;   // [car] more water with speed, slip and how wet the map is
              if (amt > 0.03) {
                // [spray] crisp water, not clouds: the user saw the old spray as "big, low-resolution, unrealistic clouds" (soft
                // plume puffs ~1 m at birth growing to 2-3 m). Now the water leaves as DROPS (bright short streaks, many of
                // them, out of the tread and up the rooster tail behind each wheel and fanned sideways from the contact patch),
                // a thin short-lived SHEET right at the tire (small puffs, ~0.25 s), and only a faint fine MIST in the wake
                // at speed. Karst Peaks and the wet lot use the same code.
                _v.set(px, py + 0.06, pz); _v2.set(v.vx * 0.5 - sh * spin * 0.3, 0.6 + amt * 1.0, v.vz * 0.5 - ch * spin * 0.3);
                this.plume.emit(_v, _v2, Math.min(1, amt * 0.8), { dt, tint: _c.setRGB(0.84, 0.85, 0.86), opacity: 0.3, life: 0.2, size: 0.28 });   // [water] fainter
                if (i >= 2 && speed > 12) { _v.set(px, py + 0.2, pz); _v2.set(v.vx * 0.3, 0.35, v.vz * 0.3); this.plume.emit(_v, _v2, Math.min(1, amt * 0.4), { dt, tint: _c.setRGB(0.8, 0.81, 0.82), opacity: 0.12, life: 0.55, size: 0.5 }); }   // a faint fine mist in the wake
                // [water] no Bits drops here any more: on the FX stage (a third of the screen's resolution on medium) they were
                // the white "confetti" over the road round the car. The drops off a wet tire are full-resolution ones from
                // fx/puddles.js (a light fling off every tire on a damp road, more just out of a puddle).
              }
            } else {
              // ---- dry tar: marbles of rubber off a hot sliding tire, dust where the edge of the road is dirty
              const hot = clamp((sv - 3.5) / 8, 0, 1) * Math.min(1, load);
              if (hot > 0.15 && (this._acc[i] += dt * 16 * hot) >= 1) {
                const n = this._acc[i] | 0; this._acc[i] -= n;
                _v.set(px, py + 0.05, pz); _v2.set(v.vx * 0.4 - sh * spin * 0.3, 0.9, v.vz * 0.4 - ch * spin * 0.3);
                this.bits.spawn(CHIP, _v, _v2, { n, spread: 2.6, up: 1.3, color: _c.setRGB(0.02, 0.02, 0.022), size: 0.011, life: 3.2 });
              }
              const E = M.edge && (M.S || SURF)[M.edge];
              if (E && slipAmt > 0.15 && speed > 5) {
                road.surface(px, pz, v.hintS, _S);
                const rw = L.track.val ? L.track.val('rw', _S.s) : 5, edge = clamp(1 - (rw - Math.abs(_S.t)) / 0.9, 0, 1);
                if (edge > 0.05) { _v.set(px, py + 0.08, pz); _v2.set(v.vx * 0.4, 0.7, v.vz * 0.4); this.plume.emit(_v, _v2, slipAmt * edge * 0.5, { dt, tint: E.tint, opacity: E.op * 0.7, life: E.life * 0.7, size: 0.8 }); }
              }
            }
          }
        }
      }
      // ---- tire temperature → rubber smoke density and color
      this.temp = clamp(this.temp + (rearHeat * 0.55 - this.temp * 0.07) * dt, 0, 1);
      if (smoke) {
        const T = this.temp, wet = M.wet ? 0.8 : 1;
        smoke.emitGain = (0.6 + 0.6 * T) * wet;
        (smoke.emitTint || (smoke.emitTint = new THREE.Color())).setRGB(1.0 - 0.02 * T, 1.0 - 0.045 * T, 1.03 - 0.11 * T);
      }
      if (live) this._barrier(dt, v, road, sh, ch); else if (this._glow > 0) { this._glow = 0; this._sparkLight(); }
      this._cones(L, v);
      this._lamps(g, v, sh, ch);
    }
    // afterfire lights the smoke around the tail
    if (smoke && ex && ex.flash !== undefined) {
      const f = ex.flash, on = f > 0.02;
      for (const p of [smoke, this.plume]) p.setLight(4, on ? ex.flashPos : null, on ? _c.setRGB(1.0, 0.5, 0.16).multiplyScalar(f * (this.night ? 0.45 : 0.3)) : null, on ? 3.2 : 0);
    }
    this.puddles.update(dt, live); this.stats.puddles = this.puddles.stats;   // [pud]
    this.trample.update(dt, g, g.state === 'play' || g.state === 'countdown' || g.state === 'results' || g.state === 'paused');   // [trample]
    this.bits.update(dt);
    this.air.update(dt, this.time);
    this.dust.update(dt, this.time, v.y ?? v.groundY);
    if (this.snow.kind) {   // [atmo] headlight cone from between the lamps, shutter from the motion blur
      const fwd = _v2.set(Math.sin(v.h), -0.06, Math.cos(v.h)), hp = _v.set(v.x, (v.y || 0) + 0.68, v.z).addScaledVector(fwd, 2.1);
      const pipe = g.renderer && g.renderer.pipe; this.snow.uShutter.value = Math.min(1 / 30, Math.max(1 / 240, (pipe && pipe.look.shutter) || 1 / 90));
      this.snow.update(dt, this.time, g.camera, { pos: hp, dir: fwd.normalize(), on: this.night ? 60 : 14 });
      this.spin.update(this.time, this.snow.wind);
      const W = this.snow.wind, O = this.snow.off, U = (road.uniforms || {}).uSnowW, wl = Math.hypot(W.x, W.z) || 1; if (U) U.value.set(W.x, W.z, wl, (O.x * W.x + O.z * W.z) / wl);   // w: integrated travel along the wind (no jumps in gusts)
    }
    g.skids && g.skids.flush && g.skids.flush(); this.ruts.flush();
    this.plume.update(dt, g.camera);
    this.stats.plume = this.plume.live; this.stats.bits = this.bits.live;
  }

  // Body against the barrier. The physics resolves a hit inside one frame (the corner is already bouncing away when
  // we look), so a hit is read from the approach speed collapsing next to the rail, and a scrape from a corner that
  // stays within a hand of it. Sparks are born along the stretch of bodywork that is actually on the barrier, at the
  // height where it bites, and leave with what the metal was doing there: mostly the car's own speed along the wall,
  // a kick out of the wall, some up, some down. No two are alike (see Bits: size, heat, life, bounce per grain), the
  // flow gusts with the contact pressure, now and then the panel catches and throws a burst with a few heavy grains.
  _barrier(dt, v, road, sh, ch) {
    const B = this.barrier, bits = this.bits, speed = v.speed, rnd = bits._rnd;
    this._glow *= Math.exp(-dt / 0.06);
    if (!B || speed < 1.5 || !road.segments) { this._pvn = 0; this._sparkLight(); return; }
    v.corners(_c8);
    let hit = -1, hd = 1.0, hnx = 0, hnz = 0, hax = 0, haz = 0;
    road.segments(Math.round(v.hintS / road.ds), (ax, az, bx, bz, nx, nz) => {
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
      for (let k = 0; k < 4; k++) {
        const px = _c8[k * 2], pz = _c8[k * 2 + 1], d = (px - ax) * nx + (pz - az) * nz;
        if (d > hd || d < -1.2) continue;
        const al = ((px - ax) * ex + (pz - az) * ez) / l2; if (al < -0.05 || al > 1.05) continue;
        hit = k; hd = d; hnx = nx; hnz = nz; hax = ax; haz = az;
      }
    });
    if (hit < 0) { this._pvn = 0; this._sparkLight(); return; }
    const vn = -(v.vx * hnx + v.vz * hnz), pvn = this._pvn || 0;
    this._pvn = vn;
    // along the wall, in the direction the car is sliding
    let tx = -hnz, tz = hnx, vt = v.vx * tx + v.vz * tz; if (vt < 0) { tx = -tx; tz = -tz; vt = -vt; }
    const impact = hd < 0.4 && pvn > 0.45 && vn < pvn * 0.5 ? pvn : 0;
    const scrape = hd < 0.1 && vt > 2.5 ? 1 : 0;
    this._wall[hit] = impact || scrape ? 1 : 0;
    if (!impact && !scrape) { this._sparkLight(); return; }
    // the stretch in contact: from the touching corner toward the next corner on the same flank; all of it when that
    // one is on the wall too, otherwise just the corner and the first few hand-widths of panel behind it
    let c2 = -1, d2 = 9;
    for (let k = 0; k < 4; k++) { if (k === hit) continue; const dk = (_c8[k * 2] - hax) * hnx + (_c8[k * 2 + 1] - haz) * hnz; if (dk < d2) { d2 = dk; c2 = k; } }
    const x0 = _c8[hit * 2] - hnx * Math.max(0, hd), z0 = _c8[hit * 2 + 1] - hnz * Math.max(0, hd);
    let ex = _c8[c2 * 2] - _c8[hit * 2], ez = _c8[c2 * 2 + 1] - _c8[hit * 2 + 1]; const el = Math.hypot(ex, ez) || 1; ex /= el; ez /= el;
    const flank = d2 < 0.18, reach = flank ? el : 0.3 + 0.25 * this._gust;
    const y0 = (v.y || 0), h0 = B.h[0], h1 = B.h[1], T = B.tint;
    // contact pressure is never steady: the flow wanders, changing its mind a few times a second
    if ((this._gustT -= dt) <= 0) { this._gustT = 0.05 + 0.2 * rnd(); const r = rnd(); this._gustTo = 0.12 + 2.6 * r * r; }
    this._gust += ((this._gustTo ?? 1) - this._gust) * Math.min(1, dt * 14);
    let want = B.sparks * (scrape * 4.2 * Math.pow(vt, 1.25) * this._gust * dt + (impact ? 14 + impact * 24 * (0.6 + 0.8 * rnd()) : 0));
    let heavy = 0;
    if (scrape && rnd() < dt * 2.2 * Math.min(1.5, vt / 12) * B.sparks) { want += 8 + 30 * rnd() * rnd(); heavy = 1 + (rnd() * 2.5 | 0); }   // the panel catches
    if (impact) heavy += 1 + (impact * (0.5 + rnd()) | 0);
    if (this.low) want *= 0.5;
    let n = (this._sp = (this._sp || 0) + want) | 0; this._sp -= n; if (n > 120) n = 120;
    for (let j = 0; j < n; j++) {
      const u = rnd(), px = x0 + ex * reach * u * u + (rnd() - 0.5) * 0.04, pz = z0 + ez * reach * u * u + (rnd() - 0.5) * 0.04, py = y0 + h0 + (h1 - h0) * rnd();
      // three sorts of grain: dust-fine (most), ordinary, and the rare heavy one that keeps glowing on the road
      const c = rnd(), big = j < heavy || c < B.chunks, mid = !big && c > 0.8;
      const size = big ? 0.011 + 0.009 * rnd() : mid ? 0.0055 + 0.005 * rnd() : 0.0022 + 0.0035 * rnd();
      const life = (big ? 1.1 + 1.5 * rnd() : mid ? 0.35 + 0.7 * rnd() : 0.08 + 0.5 * rnd() * rnd()) * B.life;
      const along = (big ? 0.2 + 0.4 * rnd() : 0.15 + 0.85 * rnd()) * vt * B.speed, out = (0.3 + 4.5 * rnd() * rnd()) * B.speed + (impact ? impact * rnd() * 1.2 : 0);
      const r2 = rnd();
      bits.add(SPARK, px, py, pz,
        tx * along + hnx * out + (rnd() - 0.5) * 1.6, (r2 * r2 * 5.5 - 1.2) * B.speed, tz * along + hnz * out + (rnd() - 0.5) * 1.6,
        size, life, T.r, T.g, T.b, B.bounce * (0.7 + 0.6 * rnd()) * (big ? 1.25 : 1), big ? 0.85 + 0.15 * rnd() : 0.7 + 0.3 * rnd());
    }
    if (n > 0) { this._glow = Math.min(1.6, this._glow + n * 0.035); this._glowPos.set(x0 + ex * reach * 0.3 + hnx * 0.5, y0, z0 + ez * reach * 0.3 + hnz * 0.5); this._glowCol.copy(T); }
    _v.set(x0 + ex * reach * 0.3, y0 + 0.5 * (h0 + h1), z0 + ez * reach * 0.3);
    if (B.dust > 0 && (impact || vt > 4)) {
      _v2.set(v.vx * 0.3 + hnx * 1.2, 0.8, v.vz * 0.3 + hnz * 1.2);
      this.plume.emit(_v, _v2, clamp((scrape * vt * 0.05 + impact * 0.3) * B.dust, 0, 1), { dt: impact ? 0.06 : dt, tint: B.dustTint, opacity: 0.8, life: 0.5, size: 0.7 });
    }
    // paint: a few flecks in the car's own color, most on the hit itself
    const fl = B.flecks * (impact ? 6 + impact * 3 : scrape * vt * 0.5 * dt * 8);
    let nf = (this._fl = (this._fl || 0) + fl) | 0; this._fl -= nf; if (nf > 16) nf = 16;
    if (nf > 0) {
      const paint = this.game.save && this.game.save.paint; if (paint != null) this._paint.set(paint);
      _v2.set(v.vx * 0.5 + hnx * 1.2, 0.8, v.vz * 0.5 + hnz * 1.2);
      bits.spawn(CHIP, _v, _v2, { n: nf, spread: 2.4, up: 1.2, color: this._paint, size: 0.008, life: 1.4, jitter: 0.2 });
    }
    this._sparkLight();
  }

  // what is burning lights the road under it and the smoke around it, for as long as it burns
  _sparkLight() {
    const L = this._glow, on = L > 0.03, g = this.game;
    // the road is dark and rough: it gives back a small, warm share of that light
    if (on) { _c.copy(this._glowCol); _c.g *= 0.72; _c.b *= 0.42; this.bits.setGlow(0, this._glowPos, 0.9 + 0.35 * L, _c, Math.min(1.2, L) * (this.night ? 0.16 : 0.09)); }
    _v2.copy(this._glowPos); _v2.y += 0.5;
    const c = on ? _c.copy(this._glowCol).multiplyScalar(L * (this.night ? 0.45 : 0.35)) : null;
    for (const p of [g.smoke, this.plume]) p && p.setLight(5, on ? _v2 : null, c, on ? 3.2 : 0);
  }

  // a cone that has just been punted: orange plastic and a puff off the ground
  _cones(L, v) {
    const cones = L.cones; if (!cones || !cones.length) return;
    let hits = 0; for (let i = 0; i < cones.length; i++) if (cones[i].hit) hits++;
    if (hits > this._cone) {
      for (let i = 0; i < cones.length; i++) {
        const c = cones[i]; if (!c.hit || c._fx) continue; c._fx = 1;
        _v.set(c.x, c.y + 0.2, c.z); _v2.set(v.vx * 0.6, 1.5, v.vz * 0.6);
        this.bits.spawn(CHIP, _v, _v2, { n: 9, spread: 3.2, up: 1.8, color: _c.setRGB(0.95, 0.30, 0.04), size: 0.014, life: 1.8, jitter: 0.2 });
        const S = SURF[v.surf[0]] || SURF[this.M.edge];
        if (S || !this.M.wet) this.plume.emit(_v, _v2.set(v.vx * 0.3, 1, v.vz * 0.3), 0.8, { dt: 0.05, tint: S ? S.tint : _c.setRGB(0.7, 0.68, 0.64), opacity: 0.6, life: 0.5, size: 0.7 });
      }
    } else if (hits < this._cone) for (const c of cones) if (!c.hit) c._fx = 0;      // cones were reset
    this._cone = hits;
  }

  // head and tail lamps light whatever hangs around the car at night
  _lamps(g, v, sh, ch) {
    if (!this.night || !g.model) return;
    const root = g.model.root, hl = g.model.headlights, tl = g.model.taillights;
    if (hl) for (let i = 0; i < 2 && i < hl.length; i++) {
      _v.copy(hl[i]); root.localToWorld(_v); _v.x += sh * 3.2; _v.z += ch * 3.2; _v.y -= 0.1;
      _c.setRGB(1.0, 0.95, 0.86).multiplyScalar(2.6);
      g.smoke && g.smoke.setLight(2 + i, _v, _c, 12); this.plume.setLight(2 + i, _v, _c, 12);
    }
    if (tl) for (let i = 0; i < 2 && i < tl.length; i++) { _v.copy(tl[i]); root.localToWorld(_v); this.plume.setLight(i, _v, _c.setRGB(1, 0.1, 0.05).multiplyScalar(0.1 + v.brake * 0.45), 3.6); }
  }

  dispose() {
    this.stage && this.stage.detach();
    for (const o of [this.plume, this.bits, this.air, this.ruts, this.snow, this.spin, this.dust, this.puddles, this.trample]) o.dispose();
    this.stage && this.stage.dispose();
  }
}
