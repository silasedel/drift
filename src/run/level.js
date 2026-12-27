// One loaded run: scene, sky, lighting, baked terrain, water, scatter, set-pieces, gates and collision.
import * as THREE from 'three';
import { tick } from './tick.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../game/fx.js';
import { Track } from './track.js';
import { Terrain } from './terrain.js';
import { ATMOS, ATMOS_GLSL, installAtmos, setAtmosphere, horizonStrip } from './atmos.js';
import { buildContent } from './content.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector4(), _up = new THREE.Vector3(0, 1, 0), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();

export const LEVEL_QUALITY = {
  low:    { maxTexels: 3.0e6, clipN: 80,  clipLevels: 6, scatter: 0.35, treeDist: 900, lodK: 0.6 },
  medium: { maxTexels: 6.0e6, clipN: 104, clipLevels: 6, scatter: 0.65, treeDist: 1300, lodK: 0.7 },   // [gapE] lodK: full-detail meshes (trees, LOD props) out to 0.7x the distance
  mhigh:  { maxTexels: 1.0e7, clipN: 128, clipLevels: 6, scatter: 1.0,  treeDist: 1800, lodK: 0.8 },   // [gapE] high's level with mhigh's laptop LOD (the renderer's mhigh tier)
  high:   { maxTexels: 1.0e7, clipN: 128, clipLevels: 6, scatter: 1.0,  treeDist: 1800 },
  ultra:  { maxTexels: 1.3e7, clipN: 160, clipLevels: 6, scatter: 1.3,  treeDist: 2400 },
};

export class Level {
  constructor(renderer) {
    installAtmos();
    this.renderer = renderer;
    renderer.setAtmosphere && renderer.setAtmosphere(ATMOS, ATMOS_GLSL);   // photoreal pipeline: volumetric haze shares the fog + baked shadow
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9a8aa0, 0.0001);   // enables USE_FOG; colour/density come from ATMOS uniforms
    this.sky = new Sky();
    this.scene.add(this.sky.mesh);
    // [pr2] HDRI skies: the light map arriving rebuilds the environment map; a 4k display photo is uploaded past the 2048 px
    // texture cap (renderer.js [stab]) on the tiers that load it (sky.hiRes)
    this.sky.onHdrLight = () => { if (this.terrain) { this.buildEnvironmentMap(); this._envFor = undefined; } };
    this.sky.onPano = (tex) => { const g = renderer.gl, c = g && g.capabilities; if (!c || !tex.image || tex.image.width <= c.maxTextureSize) return; const m = c.maxTextureSize; c.maxTextureSize = Math.min(c.maxTextureSizeHW || m, 4096); try { g.initTexture(tex); } finally { c.maxTextureSize = m; } };
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    // the extra shadow maps (updateExtraShadows) need three's render state: they are drawn at the tail of the frame's first
    // render of this scene (normally a reflection probe face, so the main view already sees them)
    this.scene.onAfterRender = () => {
      const x = this._xs; if (!x || !x.due || this._xsHold) return; x.due = false;
      // never let an optional shadow pass take the frame down (materials stream in at any time): on any failure it switches itself off
      try { this.updateExtraShadows(x.focus, x.camera); }
      catch (e) { this.farOn = this.lampOn = false; ATMOS.uniforms.uAtFar.value.x = 0; ATMOS.uniforms.uAtLamp.value.w = 0; if (!this._xsWarned) { this._xsWarned = true; console.warn('[level] extra shadow maps disabled', e); } }
    };
    renderer.setSun && renderer.setSun(this.sun);                          // photoreal: god rays march through this light's shadow map
    if (renderer.pipe && renderer.pipe.clouds) renderer.pipe.clouds.sky = this.sky;   // [clouds] the sky photo lights the clouds' shade
    this.hemi = new THREE.HemisphereLight(0x8899cc, 0x332222, 1.0);
    this.scene.add(this.hemi);
    this.weather = new Weather(this.scene);
    this.root = null; this.def = null; this.env = {};
    this.updaters = [];
  }

  dispose() {
    if (this.terrain) { this.terrain.dispose(); this.terrain = null; if (this.renderer.setGround) this.renderer.setGround(null); }
    if (this.root) {
      this.scene.remove(this.root);
      const mats = new Set(), texs = new Set();
      const grab = (v) => { if (v && v.isTexture && !v.isRenderTargetTexture) texs.add(v); };
      this.root.traverse((o) => {
        if (o.geometry) { o.geometry.dispose(); if (o.geometry.attributes.aGIp) o.geometry.deleteAttribute('aGIp'); }   // [gi] a prop's geometry is kept for the next map: this one's baked light per instance is not
        if ((o.isInstancedMesh || o.isBatchedMesh) && o.dispose) o.dispose();   // [stab] instanceMatrix / instanceColor buffers (geometry.dispose() leaves them: ~576 GL buffers leaked per map load)
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
      });
      // everything the map put on the GPU goes with it, textures included (canvas textures, backdrop strips, impostor atlases,
      // photo sets). Cached asset textures are only released on the GPU side: three uploads them again on next use.
      mats.forEach((m) => {
        for (const k in m) grab(m[k]);
        if (m.uniforms) for (const k in m.uniforms) { const u = m.uniforms[k]; if (u && u.value) { if (Array.isArray(u.value)) u.value.forEach(grab); else grab(u.value); } }
        m.dispose();
      });
      texs.forEach((t) => t.dispose());
      this.root = null;
    }
    this.setupExtraShadows(null, 0);                              // the wide sun map and the floodlight map
    this.lamps = []; this.lampHeads = [];
    this.updaters = [];
  }

  async load(def, qualityName, renderQuality, progress = () => {}) {
    this.dispose();
    this.def = def;
    const Q = this.q = (this.renderer && this.renderer.qualityName === 'mhigh' && qualityName === 'high' ? LEVEL_QUALITY.mhigh : LEVEL_QUALITY[qualityName]) || LEVEL_QUALITY.high;   // [gapE] the game loads mhigh as 'high'
    this.root = new THREE.Group(); this.scene.add(this.root);
    progress(0.05, 'Charting the line'); await tick();
    this.track = new Track(def.track);
    if (def.track.post) def.track.post(this.track);   // [isl4] a map's own reshaping of the line before the terrain is baked from it (Volcano Island's fissure jump)
    this.sky.hiRes = !!this.renderer.photoreal && ['high', 'ultra'].includes(this.renderer.qualityName);   // [pr2] 4k sky photo (32 MB) only where the tier has the memory
    this.setEnvironment(def.env);
    progress(0.15, 'Raising the mountains'); await tick();
    this.terrain = new Terrain(this.renderer.gl, this.track, def.biome, { sunDir: this.env.sunDir, maxTexels: Q.maxTexels, clipN: Q.clipN, clipLevels: Q.clipLevels, ...(def.terrain || {}) }).bake();
    this.root.add(this.terrain.mesh); if (this.renderer.setGround) this.renderer.setGround(this.terrain);   // [vol2]
    if (this.env.hdrSky && this.terrain.material) this.terrain.material.envMapIntensity = 1;   // [pr2] the HDRI sky is the whole fill (no hemisphere light on top): the ground takes all of it
    progress(0.5, 'Filling the valley'); await tick();
    await (def.buildContent || buildContent)(this, progress);
    this.setupShadows(renderQuality);
    this.buildEnvironmentMap();
    progress(1, 'Ready');
  }

  // Photoreal pipeline housekeeping (safe to call again, e.g. after a car is added or the quality changes):
  //  - alpha-tested foliage / cut-outs resolve through MSAA coverage instead of a hard, crawling discard
  //  - lamp fixtures feed the airlight halo pass: level.lampHeads [{ position, color?, intensity? }] if the map provides
  //    them, else the PointLights in level.lamps
  polish(q = this.renderer.q) {
    const r = this.renderer; if (!r.photoreal) return;
    const a2c = !!(q && q.photo && q.photo.msaa && !q.photo.taa);   // with TAA the jittered alpha test is resolved over time instead
    this.scene.traverse((o) => {
      const m = o.material; if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) if (mm.alphaTest > 0 && !mm.transparent && mm.alphaToCoverage !== a2c) { mm.alphaToCoverage = a2c; mm.needsUpdate = true; }
      // grass cards shadowing each other at shadow-map texel size reads as dark blocky noise: contact shading comes from the AO pass
      if (o.castShadow && !Array.isArray(m) && m.name === 'grasscards') o.castShadow = false;
    });
    const k = this.env.haloGain ?? 1;
    let src = this.lampHeads && this.lampHeads.length ? this.lampHeads : null;
    if (!src) {
      // no fixture list: glow from the mast nearest to each light (posts in level.solids), else from the light itself
      const posts = (this.solids || []).filter((o) => o.r !== undefined);
      src = (this.lamps || []).map((l) => {
        let best = null, bd = 30 * 30;
        for (const o of posts) { const d = (o.x - l.position.x) ** 2 + (o.z - l.position.z) ** 2; if (d < bd) { bd = d; best = o; } }
        return { position: best ? new THREE.Vector3(best.x, l.position.y + 1, best.z) : l.position, color: l.color };
      });
    }
    r.setLamps(src.map((l) => ({ position: l.position, radius: l.radius || 0.45, dir: l.dir || null, kind: l.kind, color: new THREE.Color(l.color ?? 0xfff0d4).multiplyScalar(k) })));
  }

  setEnvironment(env) {
    const e = this.env = { ...env };
    e.sunDir = e.sunDir.clone().normalize();
    this.sky.set(e);
    this.sun.color.set(e.sunColor ?? 0xffffff); this.sun.intensity = e.sunIntensity ?? 3;
    this.hemi.color.set(e.hemiSky ?? 0x8899cc); this.hemi.groundColor.set(e.hemiGround ?? 0x443322); this.hemi.intensity = e.hdrSky ? 0 : e.ambient ?? 1;   // [pr2] an HDRI sky's environment map is the whole fill
    setAtmosphere(e);
    ATMOS.uniforms.uAtFog.value.z = this.track ? this.track.bounds.minY : 0;
    ATMOS.uniforms.uAtMist.value.z = (this.track ? this.track.bounds.minY : 0) + (e.mistBase ?? 0);   // [atmo] mist base relative to the road's lowest point
    const r = this.renderer;
    r.fx.uRayStr.value = e.rays ?? 0.8; r.fx.uRayColor.value.set(e.rayColor ?? 0xffffff);
    r.grade.uContrast.value = e.contrast ?? 1.08; r.grade.uSaturation.value = e.saturation ?? 1.1;
    if (e.shadowTint) r.grade.uShadowTint.value.setRGB(...e.shadowTint);
    if (e.highTint) r.grade.uHighTint.value.setRGB(...e.highTint);
    if (e.bloom) r.setBloom(...e.bloom);
    r.setLook && r.setLook(e);
    this.weather.set(e.weather && e.weather !== 'none' ? e.weather : null, e.weatherColor);
  }

  buildEnvironmentMap() {
    const gl = this.renderer.gl;
    if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(gl);
    if (this.env.hdrSky && this.sky.hdrLight) { this.buildHdrEnvironment(); return; }   // [pr2]
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(this.sky.mesh.geometry, this.sky.mesh.material));
    const prevTM = gl.toneMapping;
    if (this.envRT) this.envRT.dispose();
    // [cine] the ambient fill can be graded apart from the visible sky: a sunset photo's pink lights the shade magenta,
    // envTint [r,g,b] / envSat (0..1) push it toward a cool skylight while the sun stays warm
    const G = this.sky.uniforms.uGrade && this.sky.uniforms.uGrade.value, et = this.env.envTint || [1, 1, 1];
    if (G) G.set(et[0], et[1], et[2], this.env.envSat ?? 1);
    const hz = this.sky.uniforms.uHz, hz0 = hz ? hz.value.x : 0; if (hz) hz.value.x = 0;   // not the horizon haze: its strip is still the last map's here (Volcano Island after the Vineyard was lit orange)
    this.envRT = this.pmrem.fromScene(envScene, 0.03, 0.1, 5000);
    if (G) G.set(1, 1, 1, 1); if (hz) hz.value.x = hz0;
    gl.toneMapping = prevTM;
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = this.env.envIntensity ?? 0.5;
  }

  // [pr2] image-based light from the HDRI (sky.hdrLight: log2-encoded per channel over [lo, hi], zenith to light.elMin deg,
  // the sun disc taken out: the directional light is the sun). Turned like the visible photo (its sun on env.sunDir) and scaled
  // by S (looks_hdr.js), so sky, fill and sun share one unit. Below the horizon: a ground of the map's albedo (env.hemiGround)
  // lit by that sky and sun (the pure-sky HDRIs mirror the sky there, which would light every underside blue).
  buildHdrEnvironment() {
    const gl = this.renderer.gl, H = this.env.hdrSky, e = this.env, d = e.sunDir, I = H.light;
    const mat = this._hdrEnvMat || (this._hdrEnvMat = new THREE.ShaderMaterial({
      uniforms: { tL: { value: null }, uL: { value: new THREE.Vector4() }, uRot: { value: 0 }, uLift: { value: 0 }, uSat: { value: 1 }, uGround: { value: new THREE.Color() } },
      side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tL; uniform vec4 uL; uniform float uRot, uLift, uSat; uniform vec3 uGround; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float az = atan(d.x, -d.z) - uRot, el0 = degrees(asin(clamp(d.y, -1.0, 1.0))), el = el0 + uLift * cos(radians(el0)); if (el0 >= 0.0) el = max(el, 0.3);
          vec2 uv = vec2(fract(az / 6.2831853 + 0.5), 1.0 - (90.0 - max(el, uL.z + 0.5)) / (90.0 - uL.z));
          vec3 c = exp2(uL.x + texture2D(tL, uv).rgb * (uL.y - uL.x)) * uL.w; c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat), vec3(0.0));
          gl_FragColor = vec4(mix(c, uGround, smoothstep(0.0, -4.0, el0)), 1.0);
        }`,
    }));
    const U = mat.uniforms; U.tL.value = this.sky.hdrLight; U.uL.value.set(I.lo, I.hi, I.elMin, H.S);
    U.uRot.value = Math.atan2(d.x, -d.z) + (e.panoYaw ?? 0) * Math.PI / 180; U.uLift.value = e.panoLift ?? 0; U.uSat.value = e.envSat ?? 1;   // the photo tilted as the visible sky (its sun on env.sunDir)
    { const a = new THREE.Color(e.hemiGround ?? 0x5a5048), l = a.r * 0.2126 + a.g * 0.7152 + a.b * 0.0722, k = l > 0 ? Math.min(Math.max(l, 0.06), 0.3) / l : 1, s = Math.max(d.y, 0);
      U.uGround.value.setRGB(...[0, 1, 2].map((i) => a.toArray()[i] * k * (H.EskyH[i] + H.Esun[i] * s) * H.S / Math.PI)); }
    const envScene = this._hdrEnvScene || (this._hdrEnvScene = new THREE.Scene());
    if (!envScene.children.length) envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), mat));
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(envScene, 0.0, 0.1, 1000, { size: 256 });
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = e.envIntensity ?? 1;
  }

  setupShadows(q) {
    this.polish(q);
    // [polishU] env.shadowMinSize: a night map lit by its own lamps (the 'sun' is weak moonlight) drops the sun's shadow map below
    // that map size (The Lot, Night City: 2048, so off on low / medium, where it cost ~3 ms on the wet lot for shadows nobody sees)
    const on = !!(q && q.shadows) && !((this.env && this.env.shadowMinSize || 0) > (q && q.shadowSize || 0)), gl = this.renderer.gl;
    gl.shadowMap.enabled = on; gl.shadowMap.type = THREE.PCFShadowMap;   // [qa] three r18x dropped PCFSoft (it swapped to PCF inside its shadow pass with a warning every level load)
    this.sun.castShadow = on;
    ATMOS.uniforms.uAtPcss.value.x = 0;   // [pr2]
    if (!on) { this.setupExtraShadows(null, 0); return; }
    const S = this.sun.shadow, size = q.shadowSize || 2048;
    S.mapSize.set(size, size);
    if (S.map) { S.map.dispose(); S.map = null; }
    const e = this.shadowExtent = this.def && this.def.shadowExtent ? this.def.shadowExtent : Math.min(q.shadowExtent || 500, 420);
    S.camera.left = -e; S.camera.right = e; S.camera.top = e; S.camera.bottom = -e;
    const fine = !!(this.def && this.def.shadowExtent);
    // photoreal + car-scale maps: a tight depth range. Only props, trees and cars cast into this map (the terrain shadow is
    // baked), and with 5 km of range the depth bias alone was 1.2 m: light leaked under the car and at the foot of barriers.
    const tight = fine && this.renderer.photoreal;
    this.shadowDist = tight ? 450 : 2500;
    S.camera.near = tight ? 1 : 10; S.camera.far = tight ? 900 : 5000; S.camera.updateProjectionMatrix();
    this.setupExtraShadows(q, e);
    S.bias = tight ? -0.00006 : fine ? -0.00025 : -0.0004; S.normalBias = tight ? 0.045 : fine ? 0.06 : 1.0; S.radius = fine ? (this.renderer.photoreal ? 2.2 * size / 2048 : 1.6) : 2.5;   // photoreal: ~15 cm penumbra whatever the map size
    // [pr2] contact-hardening penumbrae (atmos.js PCSS) on the tiers that ask for it (q.photo.pcss: high, ultra) in the tight car-scale
    // map: depth per metre along the light, uv per metre, the map size (the key the shader picks this map by). The sun's width:
    // 0.53 deg, widened by its glare and the air (env.sunSoft, deg: hazy / misty skies blur their shadows more)
    { const P = this.renderer.q && this.renderer.q.photo, A = ATMOS.uniforms, on2 = tight && !!(P && P.pcss);
      A.uAtPcss.value.set(on2 ? 1 : 0, 1 / (S.camera.far - S.camera.near), 1 / (2 * e), size);
      A.uAtPcss2.value.set(Math.tan((this.env.sunSoft ?? 0.8) * Math.PI / 180), 1.0, 14 * size / 2048, size >= 4096 ? 12 : 8); }
  }
  // Two more shadow maps for the photoreal pipeline, rendered through three's own shadow pass (alpha-tested, castShadow only)
  // from lights that are NOT in the scene, and sampled in atmos.js:
  //  - far: a wide box of the sun (env.farShadowExtent, default 400 m half size) so trees and props beyond the sharp map still
  //    cast; re-rendered only when the car has moved ~16 m, so it costs nothing on most frames
  //  - lamp: the nearest floodlight (level.lamps PointLights) as a tight spot on the car, every frame
  // a 1x1 depth texture with a compare function (a shadow sampler's type), drawn once so it exists on the GPU
  shadowPlaceholder() {
    if (Level._shPh) return Level._shPh.depthTexture;
    const dt = new THREE.DepthTexture(1, 1); dt.compareFunction = THREE.LessEqualCompare;
    const rt = Level._shPh = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, depthTexture: dt });
    const gl = this.renderer && this.renderer.gl; if (gl) { const prev = gl.getRenderTarget(); gl.setRenderTarget(rt); gl.clear(true, true, false); gl.setRenderTarget(prev); }
    return dt;
  }
  setupExtraShadows(q, nearExtent) {
    const A = ATMOS.uniforms, P = (q && q.photo) || {};
    for (const k of ['farSun', 'lampSpot']) { const L = this[k]; if (L && L.shadow.map) { L.shadow.map.depthTexture && L.shadow.map.depthTexture.dispose(); L.shadow.map.dispose(); L.shadow.map = null; } }
    // [shader] the two shadow samplers are sampler2DShadow: left null, three binds its plain 2D placeholder to them and ANGLE drops the
    // draw (GL_INVALID_OPERATION 'two textures of different types use the same sampler location') until the first lamp / far map exists
    const ph = this.shadowPlaceholder();
    A.uAtFar.value.x = 0; A.tAtFar.value = ph; A.uAtLamp.value.w = 0; A.tAtLamp.value = ph;
    this.farOn = false; this.lampOn = false;
    if (!q || !this.renderer.photoreal || !(this.def && this.def.shadowExtent)) return;
    if ((P.farShadow | 0) > 0 && (this.env.farShadow ?? 1) > 0 && (this.env.sunIntensity ?? 3) > 1) {
      const L = this.farSun || (this.farSun = new THREE.DirectionalLight()), S = L.shadow, E = this.farExtent = this.env.farShadowExtent ?? 400;
      L.castShadow = true; S.mapSize.set(P.farShadow, P.farShadow); S.autoUpdate = false; S.needsUpdate = true;
      S.camera.left = -E; S.camera.right = E; S.camera.top = E; S.camera.bottom = -E; S.camera.near = 1; S.camera.far = 1400; S.camera.updateProjectionMatrix();
      A.uAtFar.value.set(0, nearExtent / (2 * E), 1 / P.farShadow, 0.0009); this.farOn = true; this.farC = null;
    }
    if ((P.lampShadow | 0) > 0 && this.lamps && this.lamps.length && (this.env.lampShadow ?? 1) > 0) {
      const L = this.lampSpot || (this.lampSpot = new THREE.SpotLight()), S = L.shadow;
      L.castShadow = true; S.mapSize.set(P.lampShadow, P.lampShadow);
      A.uAtFarC.value.z = 1 / P.lampShadow; A.uAtFarC.value.w = 0.004; this.lampOn = true;
    }
  }
  updateExtraShadows(focus, camera) {
    const gl = this.renderer.gl, A = ATMOS.uniforms;
    if (!gl.shadowMap.enabled || !(this.sun.shadow && this.sun.shadow.map)) return;   // after the main view's first frame
    if (this.farOn) {
      const L = this.farSun, S = L.shadow, E = this.farExtent, dir = this.env.sunDir, step = (2 * E / S.mapSize.x) * (this.renderer.q.photo && this.renderer.q.photo.farStep || 41);   // re-centre in whole texels (~16 m; [gapE] photo.farStep: laptop tiers ~25 m)
      const rot = _m1.lookAt(_v.set(0, 0, 0), _v2.copy(dir).negate(), _up), inv = _m2.copy(rot).invert();
      // look ahead: most of the box lies in front of the camera
      const c = _v3.copy(focus); camera.getWorldDirection(_v2); _v2.y = 0; if (_v2.lengthSq() > 1e-4) c.addScaledVector(_v2.normalize(), E * 0.45);
      c.applyMatrix4(inv); c.x = Math.round(c.x / step) * step; c.y = Math.round(c.y / step) * step;
      if (!this.farC || Math.abs(c.x - this.farC.x) > 1e-3 || Math.abs(c.y - this.farC.y) > 1e-3 || S.needsUpdate) {
        this.farC = this.farC || new THREE.Vector3(); this.farC.copy(c);
        c.applyMatrix4(rot);
        L.target.position.copy(c); L.position.copy(c).addScaledVector(dir, 700); L.updateMatrixWorld(); L.target.updateMatrixWorld();
        S.needsUpdate = true; gl.shadowMap.needsUpdate = true;      // (reflection passes switch the global auto update off)
        gl.shadowMap.render([L], this.scene, camera);
        S.needsUpdate = false;
        A.tAtFar.value = S.map ? S.map.depthTexture : this.shadowPlaceholder(); A.uAtFarMat.value.copy(S.matrix); A.uAtFar.value.x = S.map ? 1 : 0;
        this.farRenders = (this.farRenders || 0) + 1;
      }
      // where the sharp map sits inside the wide one
      _v4.set(this.sun.target.position.x, this.sun.target.position.y, this.sun.target.position.z, 1).applyMatrix4(S.matrix);
      A.uAtFarC.value.x = _v4.x; A.uAtFarC.value.y = _v4.y;
    }
    if (this.lampOn) {
      let a = null, da = 1e18, db = 1e18;
      for (const l of this.lamps) { if (!l.isPointLight || !l.visible || l.intensity <= 0) continue; const d = l.position.distanceToSquared(focus); if (d < da) { db = da; da = d; a = l; } else if (d < db) db = d; }
      da = Math.sqrt(da); db = Math.sqrt(db);
      // strength fades to nothing half way between two masts, so the shadow can change sides without a pop
      const k = a ? Math.min(1, Math.max(0, (db - da) / 14)) * Math.min(1, Math.max(0, (170 - da) / 40)) : 0;
      if (k > 0.01) {
        const L = this.lampSpot, S = L.shadow;
        L.position.copy(a.position); L.target.position.copy(focus); L.target.position.y += 0.5;
        L.angle = Math.atan(8 / Math.max(da, 9)); L.distance = da + 30; S.camera.near = Math.max(0.5, da - 30);
        S.camera.updateProjectionMatrix(); L.updateMatrixWorld(); L.target.updateMatrixWorld();
        gl.shadowMap.needsUpdate = true; gl.shadowMap.render([L], this.scene, camera);
        A.tAtLamp.value = S.map ? S.map.depthTexture : this.shadowPlaceholder(); A.uAtLampMat.value.copy(S.matrix);
        A.uAtLamp.value.set(a.position.x, a.position.y, a.position.z, S.map ? k * (this.env.lampShadow ?? 1) : 0);
      } else A.uAtLamp.value.w = 0;
    }
  }
  // [render] camera: the sharp map's box is pushed ahead along the view (photo.shadowAhead x its half size). Centred on the
  // car, half of its texels covered the road behind the chase camera; ahead, the same map reaches further up the road
  // before the soft far map takes over. Casters behind the camera still reach in (the box only bounds the receivers; its
  // depth range along the sun is unchanged), the texel snapping below keeps it stable while it slides.
  updateShadowCamera(focus, camera = null) {
    const dir = this.env.sunDir;
    if (!this.sun.castShadow) { this.sun.position.copy(focus).addScaledVector(dir, 1000); this.sun.target.position.copy(focus); this.sun.target.updateMatrixWorld(); return; }
    const S = this.sun.shadow, texel = (this.shadowExtent * 2) / S.mapSize.x;
    const rot = _m1.lookAt(_v.set(0, 0, 0), _v2.copy(dir).negate(), _up), inv = _m2.copy(rot).invert();   // [perf] scratch objects: this runs every frame
    const c = _v3.copy(focus);
    const ahead = camera && this.renderer.photoreal ? ((this.renderer.q.photo && this.renderer.q.photo.shadowAhead) || 0) : 0;
    if (ahead > 0) { camera.getWorldDirection(_v); _v.y = 0; if (_v.lengthSq() > 1e-4) c.addScaledVector(_v.normalize(), this.shadowExtent * ahead); }
    c.applyMatrix4(inv);
    c.x = Math.floor(c.x / texel) * texel; c.y = Math.floor(c.y / texel) * texel;
    c.applyMatrix4(rot);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(dir, this.shadowDist || 2500);
    this.sun.target.updateMatrixWorld();
  }

  update(dt, t, camera, focus) {
    this.sky.update(camera, t);
    { const su = this.sky.uniforms, A = ATMOS.uniforms.uAtSky, k = (this.env && this.env.fogFromSky) || 0, on = k > 0 && su.uPano.value && su.uPanoMix.value > 0.5;   // [atmo] far fog in the sky photo's horizon colours
      let tex = on ? su.uPano.value : null;
      if (on && this.env.fogStrip) {   // [sak] a blurred strip of the photo's horizon (atmos.js horizonStrip), shared with the sky's horizon haze
        const key = tex.uuid + ':' + su.uPanoLift.value + ':' + su.uPanoGrade.value.y;
        if (this._hzKey !== key) { const st = horizonStrip(tex, this.env.hdrSky ? Math.max(su.uPanoLift.value, 0) : su.uPanoLift.value, su.uPanoGrade.value.y); /* [pr2] an HDRI's strip from its own horizon (a tilted one shows it above the true horizon) */ if (st) { if (this._hzTex) this._hzTex.dispose(); this._hzTex = st; this._hzKey = key; } }
        if (this._hzTex && this._hzKey === key) { tex = this._hzTex; su.tHz.value = tex; su.uHz.value.x = 1; }
      } else if (su.uHz) su.uHz.value.x = 0;
      ATMOS.uniforms.tAtSky.value = tex; A.value.set(on ? k : 0, su.uPanoRot.value, su.uPanoLift.value, su.uPanoGrade ? su.uPanoGrade.value.x : 1); }
    this.weather.update(dt, camera);
    if (this.terrain) this.terrain.update(camera, t);
    this.updateShadowCamera(focus || camera.position, camera);
    if (this.farOn || this.lampOn) { const x = this._xs || (this._xs = { focus: new THREE.Vector3(), camera: null, due: false }); x.focus.copy(focus || camera.position); x.camera = camera; x.due = true; }
    for (const fn of this.updaters) fn(dt, t, camera);
  }

  // sun position on screen for god rays: returns {x, y, vis}
  sunScreen(camera, out = {}) {
    _v.copy(camera.position).addScaledVector(this.env.sunDir, 1000).project(camera);
    const fwd = _v2.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const facing = fwd.dot(this.env.sunDir);
    out.x = _v.x * 0.5 + 0.5; out.y = _v.y * 0.5 + 0.5;
    let vis = facing > 0 ? THREE.MathUtils.smoothstep(facing, 0.1, 0.6) : 0;
    if (vis > 0 && this.terrain && this.terrain.raycast(camera.position, this.env.sunDir, 3000, 24) > 0) vis *= 0.25;
    out.vis = vis;
    return out;
  }
}
