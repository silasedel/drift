import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { cloudTexture } from '../core/textures.js';
import { ENV4_OFF } from '../drift/env4.js';   // [env4]

// ---------- Sky dome ----------
export class Sky {
  constructor() {
    this.uniforms = {
      uTop: { value: new THREE.Color(0x1b2a5a) },
      uHorizon: { value: new THREE.Color(0xf0a080) },
      uBottom: { value: new THREE.Color(0x2a2040) },
      uSunDir: { value: new THREE.Vector3(0, 0.1, -1).normalize() },
      uSunColor: { value: new THREE.Color(1, 0.8, 0.6) },
      uSunSize: { value: 1.0 },
      uSunDisc: { value: 1.0 },   // 0 = no hard disc (a sun lost in fog or below the horizon: only its glow)
      uSunGlow: { value: 1.0 },
      uStars: { value: 0 },
      uNebula: { value: 0 },
      uNebulaA: { value: new THREE.Color(0x5a2a8a) },
      uNebulaB: { value: new THREE.Color(0x1a6a9a) },
      uHorizonSharp: { value: 3.0 },
      uTime: { value: 0 },
      uBands: { value: 0 },
      uNoise: { value: null },
      uCloud: { value: 0 },
      uCloudLit: { value: new THREE.Color(0xffffff) },
      uCloudDark: { value: new THREE.Color(0x667088) },
      uCloudScale: { value: 1.0 },
      uPano: { value: null },
      uPanoMix: { value: 0 },
      uPanoRot: { value: 0 },
      uPanoLift: { value: 0 },   // radians: lowers (+) or raises (-) the panorama so its sun meets the light direction
      uOver: { value: new THREE.Vector4(0, 1, 0.02, 0) },   // moving cloud layer over the panorama: amount, scale, speed, -
      uSunOver: { value: new THREE.Vector4(0, 0, 0, 0) },   // [cc] sun drawn over the panorama: disc, glow, size (deg), - (a photo without its own sun)
      uGrade: { value: new THREE.Vector4(1, 1, 1, 1) },   // [cine] tint rgb + saturation; only set while the environment map is captured (level.buildEnvironmentMap)
      uPanoGrade: { value: new THREE.Vector4(1, 1, 0, 0) },   // [atmo] panorama gain, saturation, Mie aureole strength around the light, its width (deg)
      tHz: { value: null }, uHz: { value: new THREE.Vector4(0, 0.035, 0, 0) },   // [sak] horizon haze: on (set by level.js with the strip), band height (rad)
      tPanoSoft: { value: null }, uPanoSoft: { value: 0 }, uHdrSky: { value: 0 },   // [pr2] uHdrSky: a seamless HDRI photo (no edge crossfade, the zenith kept)
        // [clouds] the photo's own clouds softened away above the horizon (env.panoSoft 0..1): the volumetric layer draws them
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uTop, uHorizon, uBottom, uSunDir, uSunColor, uNebulaA, uNebulaB;
        uniform float uSunSize, uSunDisc, uSunGlow, uStars, uNebula, uHorizonSharp, uTime, uBands;
        uniform sampler2D uNoise; uniform float uCloud, uCloudScale; uniform vec3 uCloudLit, uCloudDark;
        uniform sampler2D uPano; uniform float uPanoMix, uPanoRot, uPanoLift; uniform sampler2D tHz; uniform vec4 uHz; uniform vec4 uOver; uniform vec4 uGrade; uniform vec4 uSunOver; uniform vec4 uPanoGrade; uniform sampler2D tPanoSoft; uniform float uPanoSoft; uniform float uHdrSky;
        float cn(vec2 p){ return texture2D(uNoise, p).r; }
        float cfbm(vec2 p){ float s = 0.0, a = 0.55; for (int i = 0; i < 5; i++){ s += a * cn(p); p = p * 2.03 + vec2(0.31, 0.17); a *= 0.42; } return s / 0.93; }
        varying vec3 vDir;
        float hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=0.5;} return s; }
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col;
          if (h > 0.0) col = mix(uHorizon, uTop, pow(clamp(h,0.0,1.0), 1.0/uHorizonSharp) );
          else col = mix(uHorizon, uBottom, pow(clamp(-h*3.0,0.0,1.0), 0.6));
          // high cirrus bands for atmosphere
          if (uBands > 0.0 && h > 0.0) {
            float b = fbm(vec3(d.x*3.0/(h+0.2), d.z*3.0/(h+0.2), uTime*0.01));
            col = mix(col, uHorizon*1.15 + uSunColor*0.15, smoothstep(0.55,0.85,b) * uBands * smoothstep(0.0,0.25,h) * (1.0-smoothstep(0.3,0.9,h)));
          }
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          // painterly cloud layer (projected onto a high plane)
          if (uCloud > 0.0 && h > 0.0) {
            vec2 cp = d.xz / (h + 0.15) * 0.045 * uCloudScale + vec2(uTime * 0.0012, uTime * 0.0005);
            vec2 warp = vec2(cfbm(cp * 0.5 + 3.1), cfbm(cp * 0.5 + 8.7)) - 0.5;
            float dens = cfbm(cp + warp * 0.35);
            float cov = mix(0.62, 0.38, uCloud);
            float c = smoothstep(cov - 0.04, cov + 0.26, dens);
            // light: sample toward the sun
            vec3 sdir = normalize(uSunDir);
            vec2 toSun = normalize(sdir.xz + 1e-4) * 0.018;
            float dens2 = cfbm(cp + warp * 0.35 + toSun);
            float lit = clamp(0.6 + (dens - dens2) * 4.0, 0.0, 1.0) * 0.8 + (1.0 - c) * 0.2;
            vec3 ccol = mix(uCloudDark, uCloudLit, lit);
            float edge = c * (1.0 - smoothstep(0.0, 0.25, c - 0.0)) ;
            ccol += uSunColor * (pow(sd, 5.0) * 1.4 + pow(sd, 40.0) * 2.0) * (1.0 - c * 0.6);
            ccol += uSunColor * smoothstep(0.75, 0.95, sd) * (1.0 - c) * 1.5;
            float fade = smoothstep(0.0, 0.12, h);
            col = mix(col, ccol, c * fade * 0.95);
          }
          col += uSunColor * pow(sd, 6.0) * 0.35 * uSunGlow;
          col += uSunColor * pow(sd, 64.0) * 0.8 * uSunGlow;
          col += uSunColor * smoothstep(0.9994 - 0.0008*uSunSize, 0.9997 - 0.0006*uSunSize, sd) * 6.0 * uSunDisc;
          if (uPanoMix > 0.0) {
            float az = atan(d.x, -d.z) - uPanoRot;
            vec2 puv = vec2(fract(az / 6.2831853 + 0.5), clamp(0.5 + (asin(clamp(d.y, -1.0, 1.0)) + uPanoLift) / 3.14159265, 0.002, 0.998));
            // [pr2] a tilted HDRI: the photo's elevation is e + lift * cos(e), the full lift at the horizon fading to none at the
            // zenith, so its pole stays on the true zenith (a plain shift pushed it off-axis: a swirl, and the clamped top row
            // stretched into vertical streaks past it); exact at the sun (looks_hdr.js sets the lift for that)
            if (uHdrSky > 0.5) { float e = asin(clamp(d.y, -1.0, 1.0)), pe = e + uPanoLift * cos(e);
              puv = vec2(puv.x, clamp(0.5 + pe / 3.14159265, 0.0005, 0.9995)); }
            // [cine] the photos are not seamless left to right: the last 4% crossfade into a mirrored copy of the first edge (no hard
            // seam), and the edge columns themselves are never read (they are not clean). The panorama has no mipmaps.
            // [pr2] a photo tilted down (panoLift < 0) leaves a band above the true horizon that the photo's sky does not reach: it
            // takes the blurred horizon strip of the photo's own horizon (tHz), not its last row stretched upward (vertical streaks)
            float hzFill = uHdrSky > 0.5 && h >= 0.0 ? smoothstep(0.5017 + 0.02, 0.5017, puv.y) : 0.0;
            if (uHdrSky > 0.5) puv.y = max(puv.y, 0.5017);
            float sw = smoothstep(0.96, 1.0, puv.x) * (1.0 - uHdrSky); if (uHdrSky < 0.5) puv.x = clamp(puv.x, 0.0012, 0.9988);
            vec3 pc = texture2D(uPano, puv).rgb;
            // [pr2] deband the 8-bit HDRI photo: its smooth misty gradients round the sun step in 1-code rings; 6 taps on a
            // turning ring (TAA integrates) averaged where they lie within ~2 codes of the pixel (edges and clouds stay sharp)
            if (uHdrSky > 0.5) {${ENV4_OFF ? ` float ra = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime * 3.7) * 43758.5453) * 6.2831853; vec3 acc = pc; float wn = 1.0;
              for (int i = 0; i < 6; i++) { float a = ra + float(i) * 2.3999632; vec2 o = vec2(cos(a), sin(a)) * vec2(0.5, 1.0) * (0.004 * float(i / 2 + 1));
                vec3 q = texture2D(uPano, vec2(puv.x + o.x, clamp(puv.y + o.y, 0.0005, 0.9995))).rgb; float w = step(max(max(abs(q.r - pc.r), abs(q.g - pc.g)), abs(q.b - pc.b)), 3.5 / 255.0); acc += q * w; wn += w; }
              pc = acc / wn;` : `
              // [env4] the rings round the sun on the misty skies (Harbor's kloofendal_28d) are 1-code steps tens of texels apart in
              // the slow gradients: the 6 taps out to 0.012 did not span them. 12 taps on a blue-noise-rotated (interleaved
              // gradient noise, new each frame) spiral out to ~3.2 deg, each weighted down smoothly as it differs from the pixel
              // (1.5-3.5 codes: a gradient's own slope or a cloud edge drops out), so a step is averaged into a ramp; TAA sums
              // the turning spiral
              float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(5.588238, 5.588238) * mod(floor(uTime * 60.0), 64.0), vec2(0.06711056, 0.00583715))));
              float ra = ign * 6.2831853; vec3 acc = pc; float wn = 1.0;
              for (int i = 0; i < 12; i++) { float fi = float(i), a = ra + fi * 2.3999632, rr = 0.018 * sqrt((fi + 0.5) / 12.0); vec2 o = vec2(cos(a), sin(a)) * vec2(0.5, 1.0) * rr;
                vec3 q = texture2D(uPano, vec2(puv.x + o.x, clamp(puv.y + o.y, 0.0005, 0.9995))).rgb; float df = max(max(abs(q.r - pc.r), abs(q.g - pc.g)), abs(q.b - pc.b));
                float w = 1.0 - smoothstep(1.5 / 255.0, 3.5 / 255.0, df); acc += q * w; wn += w; }
              pc = acc / wn;`} }
            if (sw > 0.0) pc = mix(pc, texture2D(uPano, vec2(1.0 - puv.x, puv.y)).rgb, sw);
            if (uPanoSoft > 0.0) pc = mix(pc, texture2D(tPanoSoft, puv).rgb, uPanoSoft * smoothstep(0.02, 0.14, h) * (1.0 - smoothstep(0.9965, 0.9993, sd)));   // [clouds] the photo's sun stays
            // [coll] the photo's top rows all converge on the zenith (a pinch of radial streaks, a visible ring where the image ends):
            // from ~55 degrees up it dissolves into the mean colour of its own upper rows, so the dome has no seam or point anywhere
            float zk = smoothstep(0.80, 0.985, d.y) * (1.0 - uHdrSky);
            if (zk > 0.0) { vec3 zc = vec3(0.0); for (int i = 0; i < 12; i++) { float u = (float(i) + 0.5) / 12.0; zc += texture2D(uPano, vec2(u, min(puv.y, 0.9))).rgb + texture2D(uPano, vec2(u, min(puv.y, 0.9) - 0.03)).rgb; } pc = mix(pc, zc / 24.0, zk * zk * (3.0 - 2.0 * zk)); }
            pc = pow(pc, vec3(2.2)) * 1.6 * uPanoGrade.x; // sRGB → linear, lifted for HDR
            pc = max(mix(vec3(dot(pc, vec3(0.2126, 0.7152, 0.0722))), pc, uPanoGrade.y), vec3(0.0));   // [atmo] per-map gain / saturation of the photo
            if (hzFill > 0.0 && uHz.x > 0.0) pc = mix(pc, pow(texture2D(tHz, vec2(fract(az / 6.2831853 + 0.5), 0.5)).rgb, vec3(2.2)) * 1.6 * uPanoGrade.x, hzFill);
            col = mix(col, pc + uSunColor * pow(sd, 400.0) * 3.0, uPanoMix * max(smoothstep(-0.25, 0.02, h), uSunOver.w));   // [ring5] uSunOver.w (env.panoFull): the photo all round, no procedural lower sky (space seen from inside a station)
            // [sak] the photo dissolves into the haze colour of the far fog (the same blurred horizon strip) over the last degrees
            // above the horizon, and below it the sky is that colour: the land / sea / far clip meet the sky without a line
            if (uHz.x > 0.0) {
              vec3 hz = pow(texture2D(tHz, vec2(fract(az / 6.2831853 + 0.5), 0.5)).rgb, vec3(2.2)) * 1.6 * uPanoGrade.x;
              float w = 1.0 - smoothstep(-0.002, uHz.y, h); col = mix(col, hz, uHz.x * w * w * (3.0 - 2.0 * w));
            }
          }
          // [cc] the sun over a panorama that has none of its own: a hot disc with a soft limb, a tight bloom halo and a wide warm glow
          if (uSunOver.x + uSunOver.y > 0.0) {
            float ang = acos(clamp(sd, -1.0, 1.0)), r = ang / radians(uSunOver.z);
            float disc = (1.0 - smoothstep(0.82, 1.0, r)) * (0.75 + 0.25 * sqrt(max(1.0 - r * r, 0.0)));
            vec3 hot = mix(uSunColor, vec3(1.0, 0.96, 0.86), 0.6);   // the disc and its core burn nearly white, the halo stays gold
            col += (hot * disc * 40.0 * uSunOver.x + (hot * exp(-ang * 60.0) * 3.0 + uSunColor * (exp(-ang * 16.0) * 0.7 + exp(-ang * 6.0) * 0.18)) * uSunOver.y) * smoothstep(-0.01, 0.004, h);
          }
          // [atmo] forward-scattering glow of the air around the sun (Mie aureole): wide, soft, warm; over photo or procedural sky
          if (uPanoGrade.z > 0.0) { float ang = acos(clamp(sd, -1.0, 1.0)), w = radians(max(uPanoGrade.w, 1.0)); col += uSunColor * uPanoGrade.z * (exp(-ang / w) * 0.6 + exp(-ang / (w * 4.0)) * 0.15) * smoothstep(-0.12, 0.02, h); }
          // a thin layer of drifting cloud over the (still) panorama, lit from the sun side: the sky is alive, the photo stays the base
          if (uOver.x > 0.0 && h > 0.0) {
            vec2 op = d.xz / (h + 0.22) * 0.06 * uOver.y + vec2(uTime * uOver.z, uTime * uOver.z * 0.37);
            float od = cfbm(op + (vec2(cfbm(op * 0.6 + 2.3), cfbm(op * 0.6 + 7.1)) - 0.5) * 0.3);
            float oc = smoothstep(0.5, 0.78, od) * smoothstep(0.02, 0.2, h) * (1.0 - smoothstep(0.55, 0.95, h));
            vec3 osd = normalize(uSunDir);
            float olit = clamp(0.55 + (od - cfbm(op + normalize(osd.xz + 1e-4) * 0.02)) * 5.0, 0.0, 1.0);
            vec3 ocol = mix(uCloudDark, uCloudLit, olit) + uSunColor * (pow(sd, 4.0) * 0.9 + pow(sd, 24.0) * 1.6) * (1.0 - oc * 0.5);
            col = mix(col, ocol, oc * uOver.x);
          }
          if (uNebula > 0.0) {
            float n = fbm(d*2.2 + vec3(4.0));
            float n2 = fbm(d*4.0 - vec3(2.0));
            col += mix(uNebulaA, uNebulaB, n2) * pow(smoothstep(0.35,0.85,n),1.5) * uNebula;
          }
          if (uStars > 0.0) {
            vec3 sp = d * 380.0;
            vec3 cell = floor(sp);
            float r = hash(cell);
            vec3 f = fract(sp) - 0.5;
            float star = smoothstep(0.08, 0.0, length(f)) * step(0.985, r);
            float tw = 0.6 + 0.4*sin(uTime*2.0 + r*40.0);
            col += vec3(0.8,0.9,1.0) * star * uStars * tw * 2.5 * smoothstep(-0.1, 0.1, h + uStars*0.5);
          }
          col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uGrade.w) * uGrade.rgb;   // [cine] identity except during the env capture
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat);
    this.mesh.renderOrder = -100;
    this.mesh.frustumCulled = false;
  }
  set(env) {
    const u = this.uniforms;
    if (env.skyTop !== undefined) u.uTop.value.set(env.skyTop);
    if (env.skyHorizon !== undefined) u.uHorizon.value.set(env.skyHorizon);
    if (env.skyBottom !== undefined) u.uBottom.value.set(env.skyBottom);
    if (env.sunDir) u.uSunDir.value.copy(env.sunDir).normalize();
    if (env.sunColor !== undefined) u.uSunColor.value.set(env.sunColor);
    u.uSunSize.value = env.sunSize ?? 1;
    u.uSunDisc.value = env.sunDisc ?? 1;
    u.uSunGlow.value = env.sunGlow ?? 1;
    u.uStars.value = env.stars ?? 0;
    u.uNebula.value = env.nebula ?? 0;
    u.uBands.value = env.skyBands ?? 0.6;
    u.uNoise.value = noiseTexture();
    u.uCloud.value = env.skyClouds ?? 0;
    u.uCloudScale.value = env.skyCloudScale ?? 1;
    if (env.skyCloudLit !== undefined) u.uCloudLit.value.set(env.skyCloudLit);
    if (env.skyCloudDark !== undefined) u.uCloudDark.value.set(env.skyCloudDark);
    u.uHorizonSharp.value = env.horizonSharp ?? 2.5;
    u.uPanoLift.value = (env.panoLift ?? 0) * Math.PI / 180; this.panoYaw = (env.panoYaw ?? 0) * Math.PI / 180; this.panoDrift = env.panoDrift ?? 0;   // [isl] rad/s: the photo turns very slowly so its clouds drift
    u.uOver.value.set(env.cloudOver ?? 0, env.cloudOverScale ?? 1, env.cloudOverSpeed ?? 0.004, 0);
    u.uPanoSoft.value = env.panoSoft ?? 0;   // [clouds]
    u.uHdrSky.value = env.hdrSky ? 1 : 0;   // [pr2]
    u.uHz.value.y = (env.skyHazeBand ?? 2) * Math.PI / 180;
    u.uPanoGrade.value.set(env.panoGain ?? 1, env.panoSat ?? 1, env.skyAureole ?? 0, env.skyAureoleW ?? 6);   // [atmo]
    u.uSunOver.value.set(env.sunOverPano ?? 0, env.sunOverGlow ?? (env.sunOverPano ?? 0), env.sunOverSize ?? 0.55, env.panoFull ? 1 : 0);   // [cc] off unless a map asks
    this.hdr = env.hdrSky || null;   // [pr2] a real HDRI sky (drift/looks_hdr.js): loadPanorama takes its display photo and light map
    if (env.nebulaA !== undefined) u.uNebulaA.value.set(env.nebulaA);
    if (env.nebulaB !== undefined) u.uNebulaB.value.set(env.nebulaB);
  }
  update(camera, t) { this.mesh.position.copy(camera.position); this.uniforms.uTime.value = t; if (this.panoDrift && this._panoRot0 !== undefined) this.uniforms.uPanoRot.value = this._panoRot0 + Math.sin(t * this.panoDrift / 0.06) * 0.06; }   // swings at most 3.4 deg either way, so the photo's sun never wanders off the light
  // Optional painted panorama: public/sky/<zone>.jpg — the sun is expected at the horizontal centre of the image.
  loadPanorama(zoneId, sunDir) {
    const u = this.uniforms;
    u.uPanoMix.value = 0;
    const token = (this._panoToken = (this._panoToken || 0) + 1);
    // [pr2] HDRI sky: the display photo at 4k on the tiers that can hold it (this.hiRes, set by the level), else 2k; the light
    // map (log-encoded, sun removed) for the environment map. onPano / onHdrLight: the level uploads / rebuilds its IBL.
    if (this.hdr) {
      const H = this.hdr, base = './drift/sky/' + H.name;
      if (this.hdrLight) { this.hdrLight.dispose(); this.hdrLight = null; }
      new THREE.TextureLoader().load(base + '_light.jpg', (t) => {
        if (token !== this._panoToken) { t.dispose(); return; }
        t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
        this.hdrLight = t; this.onHdrLight && this.onHdrLight(t);
      });
      this._panoAt(token, base + (this.hiRes ? '_4k.jpg' : '_2k.jpg'), sunDir, null);
      return;
    }

    const tryExt = (exts) => { if (exts.length) this._panoAt(token, `./sky/${zoneId}.${exts[0]}`, sunDir, () => tryExt(exts.slice(1))); };
    tryExt(['jpg', 'png', 'webp']);
  }
  _panoAt(token, url, sunDir, onFail) {
    const u = this.uniforms;
    {
      new THREE.TextureLoader().load(url, (tex) => {
        if (token !== this._panoToken) return;
        tex.colorSpace = THREE.NoColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
        const old = u.uPano.value; u.uPano.value = tex; u.uPanoMix.value = 1;
        if (!this.hdr) { const os = u.tPanoSoft.value; u.tPanoSoft.value = softPano(tex) || os; if (os && os !== u.tPanoSoft.value) os.dispose(); }   // [clouds]
        if (old && old !== tex && old.isTexture && old.image && old.image.width > 4) old.dispose();   // the previous map's panorama
        u.uPanoRot.value = Math.atan2(sunDir.x, -sunDir.z) + (this.panoYaw || 0); this._panoRot0 = u.uPanoRot.value;   // panoYaw: where the photo's sun sits off its centre
        this.onPano && this.onPano(tex);   // [pr2]
      }, undefined, () => onFail && onFail());
    }
  }
}

// [clouds] a very soft copy of the sky photo (its colour and light without its clouds' detail): 2048 px -> 64 x 32 in halving steps
function softPano(tex) {
  try {
    const im = tex.image; if (!im || !im.width) return null;
    let c = document.createElement('canvas'), w = im.width, h = im.height; c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0);
    while (w > 64) { const n = document.createElement('canvas'); n.width = Math.max(64, w >> 1); n.height = Math.max(32, h >> 1); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height); c = n; w = n.width; h = n.height; }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  } catch (e) { return null; }
}

// ---------- Tileable noise texture for clouds ----------
let _noiseTex = null;
export function noiseTexture() {
  if (_noiseTex) return _noiseTex;
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  const n = new Simplex(77);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2;
    const R = 1.2;
    const v = n.fbm3(Math.cos(a) * R + 5, Math.sin(a) * R + Math.cos(b) * R, Math.sin(b) * R, 5) * 0.5 + 0.5;
    const v2 = n.fbm3(Math.cos(a) * R * 2 + 9, Math.sin(a) * R * 2 + Math.cos(b) * R * 2, Math.sin(b) * R * 2, 4) * 0.5 + 0.5;
    const i = (y * S + x) * 4;
    data[i] = v * 255; data[i + 1] = v2 * 255; data[i + 2] = 0; data[i + 3] = 255;
  }
  _noiseTex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  _noiseTex.wrapS = _noiseTex.wrapT = THREE.RepeatWrapping;
  _noiseTex.magFilter = THREE.LinearFilter; _noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  _noiseTex.generateMipmaps = true;
  _noiseTex.needsUpdate = true;
  return _noiseTex;
}

// ---------- Cloud sea (infinite layer following camera) ----------
export class CloudSea {
  constructor() {
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uNoise: { value: null },
      uTime: { value: 0 },
      uLit: { value: new THREE.Color(0xffd0c0) },
      uShadow: { value: new THREE.Color(0x6a5a8a) },
      uSunDir: { value: new THREE.Vector3(0, 0.2, -1) },
      uSunColor: { value: new THREE.Color(0xffa070) },
      uScale: { value: 1.0 },
      uOpacity: { value: 1.0 },
      uCam: { value: new THREE.Vector3() },
    }]);
    this.uniforms.uNoise.value = noiseTexture();
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, fog: true, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        varying vec3 vWorld;
        void main(){
          vec4 wp = modelMatrix * vec4(position,1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        uniform sampler2D uNoise; uniform float uTime, uScale, uOpacity;
        uniform vec3 uLit, uShadow, uSunDir, uSunColor, uCam;
        varying vec3 vWorld;
        void main(){
          vec2 p = vWorld.xz * 0.00022 * uScale;
          float n1 = texture2D(uNoise, p + vec2(uTime*0.0015, uTime*0.0007)).r;
          float n2 = texture2D(uNoise, p*3.1 - vec2(uTime*0.003, -uTime*0.002)).g;
          float n3 = texture2D(uNoise, p*9.0 + vec2(uTime*0.006, 0.0)).r;
          float n = n1*0.6 + n2*0.3 + n3*0.1;
          // fake lighting from gradient
          float e = 0.004;
          float nx = texture2D(uNoise, p + vec2(e,0.0) + vec2(uTime*0.0015, uTime*0.0007)).r - n1;
          float nz = texture2D(uNoise, p + vec2(0.0,e) + vec2(uTime*0.0015, uTime*0.0007)).r - n1;
          vec3 nrm = normalize(vec3(-nx*14.0, 1.0, -nz*14.0));
          vec3 sd = normalize(uSunDir);
          float diff = clamp(dot(nrm, normalize(vec3(sd.x, max(sd.y,0.15), sd.z))), 0.0, 1.0);
          vec3 col = mix(uShadow, uLit, smoothstep(0.25, 0.85, n) * 0.6 + diff * 0.5);
          vec3 vd = normalize(vWorld - uCam);
          float sunAmt = pow(max(dot(vd, sd), 0.0), 6.0);
          col += uSunColor * sunAmt * (0.4 + n*0.8);
          // rim brightening at cloud edges
          col += uLit * smoothstep(0.55, 0.75, n) * 0.15;
          gl_FragColor = vec4(col, uOpacity);
          #include <fog_fragment>
        }
      `,
    });
    const g = new THREE.PlaneGeometry(60000, 60000, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }
  set(cs, env) {
    const u = this.uniforms;
    this.mesh.position.y = cs.height ?? 0;
    u.uLit.value.set(cs.lit ?? 0xffd8c8);
    u.uShadow.value.set(cs.shadow ?? 0x6a5a8a);
    u.uSunColor.value.set(cs.sunColor ?? env.sunColor ?? 0xffa070);
    if (env.sunDir) u.uSunDir.value.copy(env.sunDir);
    u.uScale.value = cs.scale ?? 1;
    u.uOpacity.value = cs.opacity ?? 1;
  }
  update(camera, t) {
    this.mesh.position.x = camera.position.x; this.mesh.position.z = camera.position.z;
    this.uniforms.uTime.value = t; this.uniforms.uCam.value.copy(camera.position);
  }
}

// ---------- Billboard cloud puffs (instanced) ----------
export class CloudPuffs {
  constructor(list, opts = {}) {
    // list: [{x,y,z,s}]
    const n = list.length;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
    const iPos = new Float32Array(n * 4), iRot = new Float32Array(n);
    list.forEach((c, i) => { iPos[i * 4] = c.x; iPos[i * 4 + 1] = c.y; iPos[i * 4 + 2] = c.z; iPos[i * 4 + 3] = c.s; iRot[i] = c.r ?? (i * 2.399) % 6.28; });
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 4));
    g.setAttribute('iRot', new THREE.InstancedBufferAttribute(iRot, 1));
    g.instanceCount = n;
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uMap: { value: cloudTexture(opts.seed ?? 3) },
      uLit: { value: new THREE.Color(opts.lit ?? 0xffe0d0) },
      uShadow: { value: new THREE.Color(opts.shadow ?? 0x7a6a9a) },
      uOpacity: { value: opts.opacity ?? 0.9 },
      uSunDir: { value: new THREE.Vector3(0, 0.2, -1) },
      uSunColor: { value: new THREE.Color(opts.sunColor ?? 0xffa070) },
    }]);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, fog: true,
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        attribute vec4 iPos; attribute float iRot;
        varying vec2 vUv; varying float vShade; varying float vSun; varying float vNear;
        uniform vec3 uSunDir;
        void main(){
          vUv = uv;
          vec4 mvPosition = modelViewMatrix * vec4(iPos.xyz, 1.0);
          float c = cos(iRot), s = sin(iRot);
          vec2 p = position.xy * iPos.w;
          vec2 pr = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
          mvPosition.xy += pr;
          vShade = clamp(position.y + 0.5, 0.0, 1.0);
          vec3 wdir = normalize((modelMatrix * vec4(iPos.xyz,1.0)).xyz - cameraPosition);
          vSun = pow(max(dot(wdir, normalize(uSunDir)), 0.0), 5.0);
          vNear = smoothstep(iPos.w*0.15, iPos.w*0.6, -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        uniform sampler2D uMap; uniform vec3 uLit, uShadow, uSunColor; uniform float uOpacity;
        varying vec2 vUv; varying float vShade; varying float vSun; varying float vNear;
        void main(){
          vec4 t = texture2D(uMap, vUv);
          vec3 col = mix(uShadow, uLit, vShade * 0.8 + t.r * 0.2);
          col += uSunColor * vSun * 0.6;
          gl_FragColor = vec4(col, t.a * uOpacity * vNear);
          if (gl_FragColor.a < 0.01) discard;
          #include <fog_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  setSun(dir, color) { this.uniforms.uSunDir.value.copy(dir); if (color !== undefined) this.uniforms.uSunColor.value.set(color); }
}
