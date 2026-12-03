// Per-map look: overrides merged over each map's `env` (maps.js) in prepareMap. Same keys as level.setEnvironment, plus
//   image (renderer.setLook): exposure, tone ('agx' | 'aces' | 'neutral' | 'filmic'), whiteBalance [r,g,b], grain, vignette, sharpen,
//                             bloom [strength, scatter, threshold], bloomClamp, bloomKnee, shadowTint / highTint (grade), contrast, saturation
//   exposure:    ae (auto-exposure strength 0..1; 0 = fixed), aeRef (scene luminance at which `exposure` applies as tuned),
//                aeMin / aeMax (limits of the multiplier), aeUp / aeDown (adaptation speed 1/s toward brighter / darker scenes)
//   lens:        flare (sun glare), flareStreak, flareGhosts, flareLamps, shutter (s, motion blur while driving; 0 = off)
//   occlusion:   ao (blend 0..1), aoPower, aoRadius (m), aoDist (m)
//   atmosphere:  haze (sun shaft strength, 0 = off), hazeIso, hazeFar, halo (lamp glow), haloFall (1/m), haloBeam (0..1 downward cone), haloGain,
//                cloudOver (moving cloud layer over the sky photo 0..1), cloudOverScale, cloudOverSpeed, panoLift (deg)
//   shadows:     farShadow (0 = no wide sun map), farShadowExtent (m, default 400), lampShadow (floodlight shadow strength)
//   reflections (reflect.js): probeGain, wetReflect (1 = planar road mirror), roadWet (visual wetness 0..1), roadGloss (dry sheen 0..1), haloMirror
// sunDir also drives the baked terrain shadow.
import * as THREE from 'three';
const sun = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
const NEUTRAL = { shadowTint: [0, 0, 0], highTint: [0, 0, 0], contrast: 1.0, saturation: 1.0, tone: 'agx' };
const legacy = typeof location !== 'undefined' && /[?&]legacyfx\b/.test(location.search);   // old pipeline keeps the old look

export const LOOKS = legacy ? {} : {
  // rain-wet night pad: floodlight pools and neon mirrored in the asphalt, halos in the damp air, deep but readable shadows
  lot: { ...NEUTRAL, sunIntensity: 0.45, sunColor: 0xa9c0ff, ambient: 0.22, hemiSky: 0x4c4c80, hemiGround: 0x1c1820, envIntensity: 0.7, exposure: 0.85,
    fogColor: 0x100e1a, fogSun: 0x2a2440, fogDensity: 0.00022, fogFalloff: 0.01, fogUniform: 0.0001, fogSunAmt: 0.3, fogMax: 0.85, haze: 0.85,
    halo: 0.5, haloFall: 0.07, haloBeam: 0.7, bloom: [0.22, 0.7, 0.9], bloomClamp: 24, saturation: 1.1, contrast: 1.1, roadWet: 0.85, wetReflect: 1,
    ae: 0.7, aeRef: 0.045, aeMin: 0.45, aeMax: 2.0, flare: 0, flareLamps: 0.7, lampShadow: 1 },
  // sunset in a river canyon, the sun where the sky photo has it (19 deg up, down the valley): the road runs mostly in open
  // shade lit by the orange sky, the rims and treetops burn gold, the air glows toward the sun and throws shafts through
  // the trees and the gaps in the canyon. The exposure follows the driver between the lit bends and the deep shade.
  valley: { ...NEUTRAL, sunDir: sun(-25, 19), sunIntensity: 9.0, sunColor: 0xffb872, ambient: 1.25, hemiSky: 0x9ea6cc, hemiGround: 0x5a4a40, envIntensity: 0.62,
    fogColor: 0x8f8ea2, fogSun: 0xffa550, fogDensity: 0.00024, fogFalloff: 0.012, fogUniform: 0.00005, fogSunAmt: 1.9, fogSunPow: 5, fogMax: 0.8, haze: 2.9, hazeIso: 0.2,
    skyCloudLit: 0xffd0a0, skyCloudDark: 0x8a5a6e, cloudOver: 0.45, cloudOverScale: 1.2, cloudOverSpeed: 0.005,
    bloom: [0.2, 0.7, 0.95], bloomClamp: 14, exposure: 1.0, ae: 0.55, aeRef: 0.1, aeMin: 0.55, aeMax: 1.7, flare: 0.9, flareStreak: 0.5, aoPower: 2.0, roadGloss: 0.25,
    saturation: 1.2, contrast: 1.16, shadowTint: [-0.006, 0.0, 0.012], highTint: [0.022, 0.008, -0.014], whiteBalance: [0.98, 1.0, 1.04], farShadowExtent: 360 },
  // clear alpine morning: hard white sun on snow, blue sky fill in the shade, thin cold haze in the valleys
  heights: { ...NEUTRAL, sunDir: sun(15, 38), panoLift: -12, sunIntensity: 6.0, sunColor: 0xfff3e2, ambient: 1.2, hemiSky: 0xa6c2f2, hemiGround: 0xb9c2d0, envIntensity: 0.5,
    fogColor: 0xc3d3ea, fogSun: 0xfff1dc, fogDensity: 0.00016, fogFalloff: 0.01, fogUniform: 0.00003, fogSunAmt: 1.05, fogSunPow: 9, fogMax: 0.75, haze: 2.0, hazeIso: 0.14,
    bloom: [0.1, 0.6, 1.15], exposure: 0.66, saturation: 1.12, contrast: 1.08, ae: 0.5, aeRef: 0.12, aeMin: 0.6, aeMax: 1.8, flare: 0.8,
    skyCloudLit: 0xffffff, skyCloudDark: 0x93a4c0, cloudOver: 0.3, cloudOverSpeed: 0.004 },
  // desert noon: high hard sun, saturated sandstone, deep blue-filled shadows, a little warm dust in the distance
  redrock: { ...NEUTRAL, sunDir: sun(-95, 50), panoLift: -10, sunIntensity: 6.5, sunColor: 0xfff0dc, ambient: 1.3, hemiSky: 0xa4bdea, hemiGround: 0x9a5c3c, envIntensity: 0.55,
    fogColor: 0xd6c4b4, fogSun: 0xffe4c4, fogDensity: 0.00012, fogFalloff: 0.008, fogUniform: 0.00003, fogSunAmt: 1.0, fogSunPow: 8, fogMax: 0.72, haze: 1.9, hazeIso: 0.14,
    bloom: [0.08, 0.6, 1.2], exposure: 0.8, saturation: 1.15, contrast: 1.1, ae: 0.5, aeRef: 0.2, aeMin: 0.6, aeMax: 1.6, flare: 0.9 },
  // orbital station: one hard white sun, no air (no haze), shadows only lifted by starlight and hull bounce, glossy deck
  ring: { ...NEUTRAL, sunDir: sun(52, 38), panoLift: 22, sunIntensity: 5.6, sunColor: 0xfff6ec, ambient: 0.6, hemiSky: 0x8c9cc8, hemiGround: 0x6a707e, envIntensity: 0.7,
    fogDensity: 0.00003, fogUniform: 0, haze: 0.55, bloom: [0.2, 0.62, 1.0], bloomClamp: 20, exposure: 0.8, saturation: 1.08, contrast: 1.14, wetReflect: 1, roadWet: 0, roadGloss: 0.5,
    ae: 0.4, aeRef: 0.06, aeMin: 0.6, aeMax: 1.8, flare: 1.2, flareStreak: 1.0, flareLamps: 0.5 },
  // race day at the circuit (shares the valley's terrain): a clear bright afternoon, high sun, crisp shadows, blue sky fill,
  // light summer haze. No sky photo exists for it, so the procedural sky is set here too.
  circuit: { ...NEUTRAL, sunDir: sun(35, 52), sunIntensity: 6.2, sunColor: 0xfff1dc, ambient: 1.2, hemiSky: 0xa9c4ee, hemiGround: 0x6d6a58, envIntensity: 0.55,
    skyTop: 0x2c68c6, skyHorizon: 0xb9d6f2, skyBottom: 0x8d9aa2, skyClouds: 0.4, skyCloudLit: 0xffffff, skyCloudDark: 0x8fa2be, skyBands: 0.25, sunGlow: 0.7, stars: 0, cloudOver: 0,
    fogColor: 0xbfd2ea, fogSun: 0xfff0d8, fogDensity: 0.00014, fogFalloff: 0.01, fogUniform: 0.00003, fogSunAmt: 1.05, fogSunPow: 8, fogMax: 0.75, haze: 1.9, hazeIso: 0.14,
    bloom: [0.08, 0.6, 1.2], exposure: 0.74, ae: 0.5, aeRef: 0.2, aeMin: 0.6, aeMax: 1.7, flare: 0.8, saturation: 1.14, contrast: 1.1 },
};
// [td] Airfield: golden hour. The sun low down the runway, long shadows, warm dust in the air, shafts between the hangars.
if (LOOKS.circuit) LOOKS.airfield = { ...LOOKS.circuit, sunDir: sun(-25, 6.5), cloudOver: 0.25, cloudOverSpeed: 0.0022, panoDrift: 0.0003,   // [isl] sun where the sky photo has it; clouds drift slowly
  sunIntensity: 5.6, sunColor: 0xffb86a, ambient: 0.95, hemiSky: 0xbfb2a4, hemiGround: 0x7c6842, skyTop: 0x3f6fb4, skyHorizon: 0xf8cf96, skyBottom: 0xb89c72, skyCloudLit: 0xffd8a4, skyCloudDark: 0x9c8684, skyClouds: 0.3,
  fogColor: 0xe4c79a, fogSun: 0xffcf8c, fogDensity: 0.0002, fogUniform: 0.00006, fogSunAmt: 1.2, haze: 2.6, hazeIso: 0.2, exposure: 0.82, saturation: 1.12, contrast: 1.08 };
// [isl] Volcano Island: a clear tropical morning under the sky photo (sun 32 deg up, where the photo has it). Sea haze at the
// horizon matches the photo's horizon band, a thin layer of cumulus drifts slowly over the photo and the photo itself turns
// very slowly (panoDrift, rad/s), blue sky fill in the shade, warm sun on the black rock.
if (LOOKS.circuit) LOOKS.island = { ...LOOKS.circuit, sunDir: sun(70, 32), sunIntensity: 6.4, sunColor: 0xfff0dc, ambient: 1.45, hemiSky: 0x9cc6ee, hemiGround: 0x4c5a3e, envIntensity: 0.55,
  skyTop: 0x1f6fd0, skyHorizon: 0xc8d4e2, skyCloudLit: 0xffffff, skyCloudDark: 0x9aa8bc, cloudOver: 0.32, cloudOverScale: 1.1, cloudOverSpeed: 0.0025, panoDrift: 0.0004,
  fogColor: 0xc4d0de, fogSun: 0xfff2dc, fogDensity: 0.00011, fogFalloff: 0.009, fogUniform: 0.000035, fogSunAmt: 1.1, fogSunPow: 8, fogMax: 0.78, haze: 1.7, hazeIso: 0.15,
  exposure: 0.78, saturation: 1.12, contrast: 1.1, shadowTint: [-0.004, 0.0, 0.01], highTint: [0.012, 0.006, -0.008], flare: 0.8 };
// [td] Coastal Cliffs: sunset. The sun 7 degrees up over the water, everything gold and long-shadowed, warm haze on the sea.
if (LOOKS.circuit) LOOKS.coast = { ...LOOKS.circuit, sunDir: sun(-95, 5), cloudOver: 0.28, cloudOverSpeed: 0.0022, panoDrift: 0.0003,   // [isl] sun where the sky photo has it; clouds drift slowly
  sunIntensity: 5.6, sunColor: 0xffa860, ambient: 1.25, hemiSky: 0xc8a8a0, hemiGround: 0x7a6040, skyTop: 0x3a5a9c, skyHorizon: 0xffb878, skyBottom: 0xc09068, skyCloudLit: 0xffc890, skyCloudDark: 0x8a6a78,
  fogColor: 0xe8b890, fogSun: 0xffc080, fogDensity: 0.00017, fogUniform: 0.00005, fogSunAmt: 1.3, haze: 2.8, hazeIso: 0.2, exposure: 0.84, saturation: 1.14 };
// [td] Sakura Pass: sunset in the mountains. Low pink-gold sun, rose haze, mist lying in the valley below.
if (LOOKS.circuit) LOOKS.sakura = { ...LOOKS.circuit, sunDir: sun(-110, 8.5), cloudOver: 0.28, cloudOverSpeed: 0.0022, panoDrift: 0.0003,   // [isl] sun where the sky photo has it; clouds drift slowly
  sunIntensity: 6.0, sunColor: 0xffc080, ambient: 1.05, hemiSky: 0xb8c0d8, hemiGround: 0x6a5a40, skyTop: 0x3a62a8, skyHorizon: 0xffc890, skyBottom: 0xb8a080, skyCloudLit: 0xffd8a8, skyCloudDark: 0x8a7a88,
  fogColor: 0xe8cfa8, fogSun: 0xffd090, fogDensity: 0.00016, fogFalloff: 0.012, fogUniform: 0.00003, fogSunAmt: 1.1, haze: 1.5, hazeIso: 0.16, exposure: 0.8, saturation: 1.16, contrast: 1.12 };
// [td] Night City: a clear, dry night after midnight. No moon; a few stars over the light-polluted dome (sky_city.jpg); the
// streets lit by the lamps, the shop windows and the office floors still burning. Dry tarmac with a faint sheen, no mirror.
if (LOOKS.lot) LOOKS.city = { ...LOOKS.lot, sunDir: sun(140, 34), sunIntensity: 0.12, sunColor: 0x8a9cc8, sunDisc: 0, ambient: 0.32, hemiSky: 0x2c3654, hemiGround: 0x1c1814, envIntensity: 0.6, exposure: 0.95,
  skyTop: 0x03050c, skyHorizon: 0x2a2430, skyBottom: 0x0e0c10, skyClouds: 0, stars: 0, cloudOver: 0, sunGlow: 0,
  fogColor: 0x101218, fogSun: 0x141418, fogDensity: 0.00016, fogFalloff: 0.006, fogUniform: 0.00012, fogSunAmt: 0.0, fogMax: 0.7, haze: 0.2, hazeIso: 0.2,
  halo: 0.12, haloFall: 0.16, haloBeam: 0.5, bloom: [0.2, 0.66, 0.95], bloomClamp: 20, saturation: 1.04, contrast: 1.14, roadWet: 0, wetReflect: 0, roadGloss: 0.16,
  shadowTint: [0.0, 0.004, 0.012], highTint: [0.012, 0.004, -0.008],
  ae: 0.5, aeRef: 0.04, aeMin: 0.5, aeMax: 1.5, flare: 0, flareLamps: 0.35, lampShadow: 0, whiteBalance: [0.97, 1.0, 1.05] };
// [td] Harbor Yard: a grey sea-fog day. Overcast: soft, nearly shadowless daylight from a bright white sky, the fog
// thick enough that the far stacks, cranes and the ship fade to pale silhouettes past ~200 m. No sun disc, no moon.
if (LOOKS.lot) LOOKS.harbor = { ...NEUTRAL, sunDir: sun(150, 32), sunIntensity: 1.6, sunColor: 0xeef0f2, sunDisc: 0, sunGlow: 0.15, ambient: 2.1, hemiSky: 0xc9d0d6, hemiGround: 0x6c6a64, envIntensity: 0.75,
  skyTop: 0x8f9ba4, skyHorizon: 0xd4d8da, skyBottom: 0xb6babb, skyClouds: 0.9, skyCloudScale: 0.7, skyCloudLit: 0xe6e8e8, skyCloudDark: 0x939ba2, skyBands: 0.0, stars: 0, cloudOver: 0.7, cloudOverScale: 0.9, cloudOverSpeed: 0.002, horizonSharp: 1.6,
  fogColor: 0xc3c9cc, fogSun: 0xdcdcd6, fogDensity: 0.0036, fogFalloff: 0.004, fogUniform: 0.0029, fogSunAmt: 0.12, fogSunPow: 4, fogMax: 0.93, haze: 0.55, hazeIso: 0.3,
  halo: 0, bloom: [0.07, 0.6, 1.15], bloomClamp: 14, exposure: 0.74, saturation: 0.98, contrast: 1.06, roadWet: 0, wetReflect: 0, roadGloss: 0.22,
  shadowTint: [0.002, 0.004, 0.008], highTint: [0.0, 0.0, 0.0], whiteBalance: [0.99, 1.0, 1.02],
  ae: 0.5, aeRef: 0.16, aeMin: 0.6, aeMax: 1.6, flare: 0, flareLamps: 0, lampShadow: 0, farShadowExtent: 300 };
// [td] Lone Star: the circuit's race-day look moved to a golden late afternoon (low warm sun, long shadows, amber haze)
if (LOOKS.circuit) LOOKS.cota = { ...LOOKS.circuit, sunDir: sun(-70, 17), cloudOver: 0.25, cloudOverSpeed: 0.0022, panoDrift: 0.0003,   // [isl] clouds drift slowly over the photo
  sunIntensity: 5.4, sunColor: 0xffc98a, ambient: 1.0, hemiSky: 0xcdbba6, hemiGround: 0x7a6a48, skyTop: 0x4676bc, skyHorizon: 0xf6d2a0, skyBottom: 0xb09a7c, skyCloudLit: 0xffe2b8, skyCloudDark: 0xa08a86, fogColor: 0xe6cfa8, fogSun: 0xffd6a0, haze: 2.2, exposure: 0.8 };
export { sun as sunDirection };
