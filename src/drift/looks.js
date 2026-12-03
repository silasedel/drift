// Per-map look: overrides merged over each map's `env` (maps.js) in prepareMap. Same keys as level.setEnvironment, plus
//   image (renderer.setLook): exposure, tone ('agx' | 'aces' | 'neutral' | 'filmic'), whiteBalance [r,g,b], grain, vignette,
//                             bloom [strength, scatter, threshold], bloomClamp, bloomKnee
//   occlusion:   ao (blend 0..1), aoPower, aoRadius (m), aoDist (m)
//   atmosphere:  haze (sun shaft strength, 0 = off), hazeIso, hazeFar, halo (lamp glow strength), haloFall (1/m), haloGain
//   reflections (reflect.js): probeGain (car reflection intensity), wetReflect (1 = planar road mirror), roadWet (visual wetness 0..1)
// sunDir also drives the baked terrain shadow. Day maps keep the driving line mostly sunlit (valley 60 %, heights 75 %, redrock 80 %).
import * as THREE from 'three';
const sun = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
const NEUTRAL = { shadowTint: [0, 0, 0], highTint: [0, 0, 0], contrast: 1.0, saturation: 1.0, tone: 'agx' };
const legacy = typeof location !== 'undefined' && /[?&]legacyfx\b/.test(location.search);   // old pipeline keeps the old look

export const LOOKS = legacy ? {} : {
  // rain-wet night pad: floodlight pools and neon mirrored in the asphalt, halos in the damp air, deep but readable shadows
  lot: { ...NEUTRAL, sunIntensity: 0.45, sunColor: 0xa9c0ff, ambient: 0.22, hemiSky: 0x4c4c80, hemiGround: 0x1c1820, envIntensity: 0.7, exposure: 0.85,
    fogColor: 0x100e1a, fogSun: 0x2a2440, fogDensity: 0.0004, fogFalloff: 0.01, fogUniform: 0.0002, fogSunAmt: 0.3, fogMax: 0.85, haze: 0.5,
    halo: 0.5, haloFall: 0.07, bloom: [0.22, 0.7, 0.9], bloomClamp: 24, saturation: 1.1, contrast: 1.1, roadWet: 0.85, wetReflect: 1 },
  // golden hour in a river canyon: low warm sun down the valley, cool sky fill, haze that glows toward the sun
  valley: { ...NEUTRAL, sunDir: sun(4, 36), sunIntensity: 7.0, sunColor: 0xffd6aa, ambient: 1.7, hemiSky: 0x9fb2dc, hemiGround: 0x5c5448, envIntensity: 0.7,
    fogColor: 0xaebbd0, fogSun: 0xffc994, fogDensity: 0.0003, fogFalloff: 0.014, fogUniform: 0.00003, fogSunAmt: 1.0, fogSunPow: 10, fogMax: 0.88, haze: 1.6, hazeIso: 0.06,
    bloom: [0.12, 0.65, 1.1], exposure: 0.9, saturation: 1.2, contrast: 1.08, whiteBalance: [1.0, 1.0, 1.04] },
  // clear alpine morning: hard white sun on snow, blue sky fill in the shade, thin cold haze in the valleys
  heights: { ...NEUTRAL, sunDir: sun(15, 48), sunIntensity: 6.0, sunColor: 0xfff3e2, ambient: 1.2, hemiSky: 0xa6c2f2, hemiGround: 0xb9c2d0, envIntensity: 0.5,
    fogColor: 0xc3d3ea, fogSun: 0xfff1dc, fogDensity: 0.00024, fogFalloff: 0.01, fogUniform: 0.00002, fogSunAmt: 0.9, fogSunPow: 9, fogMax: 0.85, haze: 1.2, hazeIso: 0.1,
    bloom: [0.08, 0.6, 1.2], exposure: 0.66, saturation: 1.12, contrast: 1.08 },
  // desert noon: high hard sun, saturated sandstone, deep blue-filled shadows, a little warm dust in the distance
  redrock: { ...NEUTRAL, sunDir: sun(-95, 52), sunIntensity: 6.5, sunColor: 0xfff0dc, ambient: 1.3, hemiSky: 0xa4bdea, hemiGround: 0x9a5c3c, envIntensity: 0.55,
    fogColor: 0xd6c4b4, fogSun: 0xffe4c4, fogDensity: 0.00016, fogFalloff: 0.008, fogUniform: 0.00002, fogSunAmt: 0.8, fogSunPow: 8, fogMax: 0.8, haze: 1.0, hazeIso: 0.1,
    bloom: [0.08, 0.6, 1.2], exposure: 0.8, saturation: 1.15, contrast: 1.1 },
  // orbital station: one hard white sun, no air (no haze), shadows only lifted by starlight and hull bounce, glossy deck
  ring: { ...NEUTRAL, sunIntensity: 5.6, sunColor: 0xfff6ec, ambient: 0.6, hemiSky: 0x8c9cc8, hemiGround: 0x6a707e, envIntensity: 0.7,
    fogDensity: 0.000001, fogUniform: 0, haze: 0, bloom: [0.2, 0.62, 1.0], bloomClamp: 20, exposure: 0.8, saturation: 1.08, contrast: 1.14, wetReflect: 1, roadWet: 0 },
};
export { sun as sunDirection };
