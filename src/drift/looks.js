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
import { volLooks } from './looks_vol.js';   // [vol2]
import * as THREE from 'three';
import { karstLook } from './looks_karst.js';   // [karst]
import { VINE_LOOK } from './maps_vine.js';   // [vine]
import { PG_LOOK } from './maps_pg.js';   // [pg]
import { cloudLooks } from './looks_clouds.js';   // [clouds]
import { hdrLooks } from './looks_hdr.js';   // [pr2]
const sun = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
// [cine] every map goes through AgX with a look (deeper midtones, the colour the base curve drains brought back), vibrance
// and a soft shadow toe; the exposure is scaled at the bottom of this file to keep the brightness each map was tuned for.
// envTint / envSat grade the ambient fill apart from the visible sky (cool skylight in the shade, the sun stays warm);
// sunRays (0..2) are the screen-space crepuscular rays of the haze pass (medium and up), rayAir their metres of air.
const NEUTRAL = { shadowTint: [0, 0, 0], highTint: [0, 0, 0], contrast: 1.0, saturation: 1.0, tone: 'cine', lookPower: 1.2, lookSat: 1.22, vibrance: 0.22, toe: 0.012 };
const legacy = typeof location !== 'undefined' && /[?&]legacyfx\b/.test(location.search);   // old pipeline keeps the old look

export const LOOKS = legacy ? {} : {
  // rain-wet night pad: floodlight pools and neon mirrored in the asphalt, halos in the damp air, deep but readable shadows
  lot: { ...NEUTRAL, sunIntensity: 0.45, sunColor: 0xa9c0ff, ambient: 0.22, hemiSky: 0x4c4c80, hemiGround: 0x1c1820, envIntensity: 0.7, exposure: 0.85,
    fogColor: 0x100e1a, fogSun: 0x2a2440, fogDensity: 0.00022, fogFalloff: 0.01, fogUniform: 0.0001, fogSunAmt: 0.3, fogMax: 0.85, haze: 0.85,
    halo: 0.5, haloFall: 0.07, haloBeam: 0.7, bloom: [0.22, 0.7, 0.9], bloomClamp: 24, saturation: 1.1, contrast: 1.1, roadWet: 0.85, wetReflect: 1,
    ae: 0.7, aeRef: 0.045, aeMin: 0.45, aeMax: 2.0, flare: 0, flareLamps: 0.7, lampShadow: 1,
    panoDrift: 0.0003, shadowTint: [0.0, 0.004, 0.016], highTint: [0.012, 0.0, 0.01], vibrance: 0.3, toe: 0.016, shadowTintFlat: 1 },   // [shade] the blue night air stays a lift over the blacks (Night City inherits it)
  // sunset in a river canyon, the sun where the sky photo has it (19 deg up, down the valley): the road runs mostly in open
  // shade lit by the orange sky, the rims and treetops burn gold, the air glows toward the sun and throws shafts through
  // the trees and the gaps in the canyon. The exposure follows the driver between the lit bends and the deep shade.
  // [cine] the sunset photo's pink no longer lights the shade magenta: cool skylight fill (envTint), blue-grey air away from the
  // sun, gold toward it, rays through the ridge-line trees
  valley: { ...NEUTRAL, sunDir: sun(-25, 19), sunIntensity: 9.0, sunColor: 0xffb872, ambient: 1.25, hemiSky: 0x96a8c4, hemiGround: 0x5a4a38, envIntensity: 0.62,
    envTint: [0.88, 0.98, 1.08], envSat: 0.45, sunRays: 1.4, rayAir: 140, panoDrift: 0.0003,
    fogColor: 0x8ea0b4, fogSun: 0xffa550, fogDensity: 0.00024, fogFalloff: 0.012, fogUniform: 0.00005, fogSunAmt: 1.9, fogSunPow: 5, fogMax: 0.8, haze: 2.9, hazeIso: 0.2,
    skyCloudLit: 0xffd0a0, skyCloudDark: 0x8a5a6e, cloudOver: 0.45, cloudOverScale: 1.2, cloudOverSpeed: 0.005,
    bloom: [0.2, 0.7, 0.95], bloomClamp: 14, exposure: 1.0, ae: 0.55, aeRef: 0.1, aeMin: 0.55, aeMax: 1.7, flare: 0.9, flareStreak: 0.5, aoPower: 2.0, roadGloss: 0.25,
    saturation: 1.08, contrast: 1.12, shadowTint: [-0.008, 0.002, 0.01], highTint: [0.028, 0.012, -0.016], whiteBalance: [0.99, 1.0, 1.0], farShadowExtent: 360 },
  // clear alpine morning: hard white sun on snow, blue sky fill in the shade, thin cold haze in the valleys
  heights: { ...NEUTRAL, sunDir: sun(15, 38), panoLift: -12, sunIntensity: 6.0, sunColor: 0xfff3e2, ambient: 1.2, hemiSky: 0xa6c2f2, hemiGround: 0xb9c2d0, envIntensity: 0.5,
    fogColor: 0xc3d3ea, fogSun: 0xfff1dc, fogDensity: 0.00016, fogFalloff: 0.01, fogUniform: 0.00003, fogSunAmt: 1.05, fogSunPow: 9, fogMax: 0.75, haze: 2.0, hazeIso: 0.14,
    bloom: [0.1, 0.6, 1.15], exposure: 0.66, saturation: 1.06, contrast: 1.1, ae: 0.5, aeRef: 0.12, aeMin: 0.6, aeMax: 1.8, flare: 0.8,
    skyCloudLit: 0xffffff, skyCloudDark: 0x93a4c0, cloudOver: 0.3, cloudOverSpeed: 0.004, panoDrift: 0.0003,
    envTint: [0.92, 0.98, 1.08], sunRays: 0.9, rayAir: 160, shadowTint: [-0.004, 0.002, 0.012], highTint: [0.014, 0.008, -0.006] },
  // desert noon: high hard sun, saturated sandstone, deep blue-filled shadows, a little warm dust in the distance
  redrock: { ...NEUTRAL, sunDir: sun(-95, 50), panoLift: -10, sunIntensity: 6.5, sunColor: 0xfff0dc, ambient: 1.3, hemiSky: 0xa4bdea, hemiGround: 0x9a5c3c, envIntensity: 0.55,
    fogColor: 0xd6c4b4, fogSun: 0xffe4c4, fogDensity: 0.00012, fogFalloff: 0.008, fogUniform: 0.00003, fogSunAmt: 1.0, fogSunPow: 8, fogMax: 0.72, haze: 1.9, hazeIso: 0.14,
    bloom: [0.08, 0.6, 1.2], exposure: 0.8, saturation: 1.08, contrast: 1.12, ae: 0.5, aeRef: 0.2, aeMin: 0.6, aeMax: 1.6, flare: 0.9,
    cloudOver: 0.22, cloudOverScale: 1.1, cloudOverSpeed: 0.0025, panoDrift: 0.0003, skyCloudLit: 0xfffaf2, skyCloudDark: 0xa8b0c0,
    envTint: [0.9, 0.97, 1.08], envSat: 0.8, sunRays: 0.8, rayAir: 160, roadGloss: 0.2, shadowTint: [-0.006, 0.002, 0.012], highTint: [0.02, 0.01, -0.01] },
  // [ringv2] the far side kept legible: thinner, greyer air (0.0005 / max 0.9 washed the arch overhead to a flat pale band)
  // [ring2] inside the ring station: the light keeps one local direction all round the ring (ringbend.js turns it per fragment),
  // in through the open rim at 36 deg; the air in the ring hazes the far side blue-grey; the sky is space (no flare off a sun that is not there)
  // (visual pass) a harder, warmer sun and a dimmer, neutral fill for contrast; the haze thickens with distance so the far
  // side of the ring, 1-2.4 km away and overhead, fades into pale blue air like O'Neill-cylinder concept art
  ring: { ...NEUTRAL, sunDir: sun(25, 36), sunIntensity: 6.6, sunColor: 0xffeedc, ambient: 0.62, hemiSky: 0x97a0b2, hemiGround: 0x56524c, /* [ringv3] less fill: the sun through the glass carries the light, shade reads as shade */ envIntensity: 0.4,
    fogColor: 0x8794aa, fogSun: 0xe8e2d4, fogDensity: 0, fogFalloff: 0.00001, fogUniform: 0.00022, fogSunAmt: 0.35, fogSunPow: 5, fogMax: 0.7, haze: 0.55, hazeIso: 0.2, hazeFar: 380, hazeSky: 0.05, panoFull: 1, skyTop: 0x010208, skyHorizon: 0x02030a, skyBottom: 0x010208, sunGlow: 0, /* [ring5] space through the glass stays crisp black-blue: no sunlit air in front of the sky, and the star photo all round (the warm procedural lower sky showed below its 'horizon', which means nothing in a ring that turns) */ rays: 0,
    bloom: [0.32, 0.6, 1.0], bloomClamp: 24, exposure: 0.9, saturation: 1.1, contrast: 1.18, shadowTint: [0, 0, 0], /* [tells] neutral blacks (the warm lift turned space beside the far wall's top brown-black, rgb 19/13/1) */ highTint: [0.015, 0.008, -0.005], wetReflect: 0, roadWet: 0, roadGloss: 0.15, roadTone: 0.62,
    ae: 0.45, aeRef: 0.07, aeMin: 0.6, aeMax: 1.6, flare: 0, flareStreak: 0, flareLamps: 0.5 },
  // race day at the circuit (shares the valley's terrain): a clear bright afternoon, high sun, crisp shadows, blue sky fill,
  // light summer haze. No sky photo exists for it, so the procedural sky is set here too.
  circuit: { ...NEUTRAL, sunDir: sun(35, 52), sunIntensity: 6.2, sunColor: 0xfff1dc, ambient: 1.2, hemiSky: 0xa9c4ee, hemiGround: 0x6d6a58, envIntensity: 0.55,
    skyTop: 0x2c68c6, skyHorizon: 0xb9d6f2, skyBottom: 0x8d9aa2, skyClouds: 0.4, skyCloudLit: 0xffffff, skyCloudDark: 0x8fa2be, skyBands: 0.25, sunGlow: 0.7, stars: 0,
    fogColor: 0xbfd2ea, fogSun: 0xfff0d8, fogDensity: 0.00014, fogFalloff: 0.01, fogUniform: 0.00003, fogSunAmt: 1.05, fogSunPow: 8, fogMax: 0.75, haze: 1.9, hazeIso: 0.14,
    bloom: [0.08, 0.6, 1.2], exposure: 0.74, ae: 0.5, aeRef: 0.2, aeMin: 0.6, aeMax: 1.7, flare: 0.8, saturation: 1.06, contrast: 1.1,
    cloudOver: 0.22, cloudOverSpeed: 0.0025, panoDrift: 0.0003, envTint: [0.92, 0.98, 1.08], sunRays: 0.8, rayAir: 160, roadGloss: 0.22,
    shadowTint: [-0.004, 0.002, 0.01], highTint: [0.014, 0.008, -0.006] },
};
// [td] Airfield: golden hour. The sun low down the runway, long shadows, warm dust in the air, shafts between the hangars.
if (LOOKS.circuit) LOOKS.airfield = { ...LOOKS.circuit, sunDir: sun(-25, 6.5), cloudOver: 0.25, cloudOverSpeed: 0.0022, panoDrift: 0.0003,   // [isl] sun where the sky photo has it; clouds drift slowly
  sunIntensity: 5.6, sunColor: 0xffb86a, ambient: 0.95, hemiSky: 0xbfb2a4, hemiGround: 0x7c6842, skyTop: 0x3f6fb4, skyHorizon: 0xf8cf96, skyBottom: 0xb89c72, skyCloudLit: 0xffd8a4, skyCloudDark: 0x9c8684, skyClouds: 0.3,
  fogColor: 0xb8b8b4, fogSun: 0xffc47c, fogDensity: 0.00013, fogUniform: 0.00004, fogSunAmt: 1.25, fogSunPow: 6, haze: 2.4, hazeIso: 0.16, exposure: 0.8, saturation: 1.08, contrast: 1.14,
  envTint: [0.84, 0.96, 1.16], envSat: 0.6, sunRays: 1.3, rayAir: 140, roadGloss: 0.3, shadowTint: [-0.008, 0.002, 0.012], highTint: [0.03, 0.012, -0.016] };   // [cine] less dust veil, cool shade, rays between the hangars
// [isl] Volcano Island: a clear tropical morning under the sky photo (sun 32 deg up, where the photo has it). Sea haze at the
// horizon matches the photo's horizon band, a thin layer of cumulus drifts slowly over the photo and the photo itself turns
// very slowly (panoDrift, rad/s), blue sky fill in the shade, warm sun on the black rock.
if (LOOKS.circuit) LOOKS.island = { ...LOOKS.circuit, sunDir: sun(70, 32), sunIntensity: 6.4, sunColor: 0xfff0dc, ambient: 1.45, hemiSky: 0x9cc6ee, hemiGround: 0x4c5a3e, envIntensity: 0.55,
  skyTop: 0x1f6fd0, skyHorizon: 0xc8d4e2, skyCloudLit: 0xffffff, skyCloudDark: 0x9aa8bc, cloudOver: 0.32, cloudOverScale: 1.1, cloudOverSpeed: 0.0025, panoDrift: 0.0004,
  fogColor: 0xc4d0de, fogSun: 0xfff2dc, fogDensity: 0.00011, fogFalloff: 0.009, fogUniform: 0.000035, fogSunAmt: 1.1, fogSunPow: 8, fogMax: 0.78, haze: 1.7, hazeIso: 0.15,
  exposure: 0.78, saturation: 1.06, contrast: 1.12, shadowTint: [-0.006, 0.002, 0.012], highTint: [0.016, 0.008, -0.008], flare: 0.8,
  envTint: [0.94, 1.0, 1.06], sunRays: 0.9, rayAir: 150, vibrance: 0.28 };
// [td] Coastal Cliffs: sunset. The sun 7 degrees up over the water, everything gold and long-shadowed, warm haze on the sea.
// [cc] golden hour on the Pacific: the sun 4.5 deg up over the sea ahead-left of the road for most of the run (sky_coast.jpg is
// re-projected so its horizon is the real one and its own sun is out; sky.js draws the disc where the light is: sunOverPano),
// a low warm key raking across the hillside and rim-lighting rails, poles and car, cool violet skylight in the shade,
// aerial perspective that turns the headlands blue-violet with distance and warm toward the sun, a glossy road sheen.
// [atmo] the sky is now the user's golden-hour photo (sky_coast.jpg: horizon on the middle row, its own sun at the image centre
// ~0.9 deg up): the drawn disc is off, the light sits at the photo's sun (same azimuth, 1.8 deg up) and the photo no longer
// swings (panoDrift 0, it would move the photo's sun off the light); the air takes the photo's horizon colours
if (LOOKS.circuit) LOOKS.coast = { ...LOOKS.circuit, sunDir: sun(12, 1.8), sunOverPano: 0, sunOverGlow: 0, sunDisc: 0, panoLift: 0, panoDrift: 0,
  cloudOver: 0.14, cloudOverScale: 1.15, cloudOverSpeed: 0.0016, skyCloudLit: 0xffb48a, skyCloudDark: 0x6c5c7c, panoGain: 0.66, panoSat: 0.74,
  sunIntensity: 7.2, sunColor: 0xffae62, ambient: 1.25, hemiSky: 0x9aa4c8, hemiGround: 0x6a5238, envIntensity: 0.6,
  skyTop: 0x4a5a9c, skyHorizon: 0xffb878, skyBottom: 0x6a6070,
  fogColor: 0x9c8a9e, fogSun: 0xffa45a, fogDensity: 0.00018, fogFalloff: 0.006, fogUniform: 0.00006, fogSunAmt: 0.7, fogSunPow: 5, fogMax: 0.6, haze: 1.0, hazeIso: 0.16,
  bloom: [0.24, 0.76, 0.9], bloomClamp: 30, exposure: 0.68, ae: 0.3, aeRef: 0.14, aeMin: 0.75, aeMax: 1.3, flare: 1.0, flareStreak: 0.6, flareGhosts: 0,
  saturation: 1.08, contrast: 1.12, envTint: [0.86, 0.96, 1.14], envSat: 0.5, sunRays: 1.0, rayAir: 160, roadGloss: 0.7,
  shadowTint: [-0.006, 0.0, 0.016], highTint: [0.03, 0.012, -0.016], vibrance: 0.26 };
// [td] Sakura Pass: sunset in the mountains. Low pink-gold sun, rose haze, mist lying in the valley below.
if (LOOKS.circuit) LOOKS.sakura = { ...LOOKS.circuit, sunDir: sun(-110, 8.5), cloudOver: 0.28, cloudOverSpeed: 0.0022, panoDrift: 0.0003,   // [isl] sun where the sky photo has it; clouds drift slowly
  sunIntensity: 6.0, sunColor: 0xffc080, ambient: 1.05, hemiSky: 0xb8c0d8, hemiGround: 0x6a5a40, skyTop: 0x3a62a8, skyHorizon: 0xffc890, skyBottom: 0xb8a080, skyCloudLit: 0xffd8a8, skyCloudDark: 0x8a7a88,
  fogColor: 0xa8b0bc, fogSun: 0xffc888, fogDensity: 0.00016, fogFalloff: 0.012, fogUniform: 0.00003, fogSunAmt: 1.3, haze: 2.2, hazeIso: 0.16, exposure: 0.8, saturation: 1.06, contrast: 1.12,
  hemiSky: 0xa4b0c4, envTint: [0.9, 1.02, 1.1], envSat: 0.3, sunRays: 1.5, rayAir: 120, roadGloss: 0.25, cineGain: 1.3,
  shadowTint: [-0.008, 0.002, 0.012], highTint: [0.028, 0.01, -0.012] };   // [cine] rays through the pines, cool shade under the cherries
// [sak] the mountain edge in light snow: the air is cold and clear near, layered with distance (no white-out in the valley:
// the fog thins with height far less, so ridge behind ridge fades into blue-grey), the sun lower in strength, colder shade
if (LOOKS.sakura) Object.assign(LOOKS.sakura, { fogColor: 0x98a4b6, fogSun: 0xf4c49a, fogDensity: 0.00009, fogFalloff: 0.0016, fogUniform: 0.00007, fogSunAmt: 1.1, fogMax: 0.9,
  sunIntensity: 5.0, ambient: 1.0, haze: 1.8, saturation: 0.98, contrast: 1.1, envTint: [0.88, 1.0, 1.12], shadowTint: [-0.01, 0.0, 0.016], highTint: [0.022, 0.008, -0.01] });
// [sak2] the user: "too much orange, it looks fake". The sunset photo regraded to a natural dusk (sky_sakura.jpg: blue-grey overhead, warm only at the horizon), a paler sun and sun-side fog, neutral highlights
if (LOOKS.sakura) Object.assign(LOOKS.sakura, { panoSat: 1.0, panoGain: 1.05, sunColor: 0xffdcc0, fogSun: 0xe6d2c2, skyHorizon: 0xe8d0b8, skyCloudLit: 0xf0dccc, highTint: [0.008, 0.004, -0.002] });
// [td] Night City: a clear, dry night after midnight. No moon; a few stars over the light-polluted dome (sky_city.jpg); the
// streets lit by the lamps, the shop windows and the office floors still burning. Dry tarmac with a faint sheen, no mirror.
// [cine] deep blue night air and shade, warm sodium / LED pools under the lamps with a soft glow in the air around each head,
// neon and windows kept saturated (vibrance), crisp contrast with a toe that holds the blacks just off black
// [cjump] Detail in the dark: the shade was a flat navy silhouette (on a shaded street the red channel was ~0 and the asphalt's
// texture all but gone). The fill was a deep blue hemisphere at half strength, and then the grade pushed it further: a shadow
// tint that subtracted red and added blue at the toe, a cool white balance, a hard toe. Now the fill is the city's own sky glow,
// a dim warm grey dome (sodium / LED light pollution), with a warm bounce up off the lit streets, the IBL at full strength and
// near neutral, a cool but gentle shadow tint and a softer toe: walls, roofs and props in the shade keep their albedo, their
// normal maps and their edges, still dark and still night (the lamp pools stay several stops brighter than the shade).
if (LOOKS.lot) LOOKS.city = { ...LOOKS.lot, sunDir: sun(140, 34), sunIntensity: 0.14, sunColor: 0x7890c8, sunDisc: 0, ambient: 1.1, hemiSky: 0x403c4c, hemiGround: 0x3a2c1e, envIntensity: 1.0, exposure: 1.12,
  skyTop: 0x03050c, skyHorizon: 0x2a2430, skyBottom: 0x0e0c10, skyClouds: 0, stars: 0, cloudOver: 0, sunGlow: 0, panoDrift: 0,
  fogColor: 0x141a28, fogSun: 0x141a28, fogDensity: 0.00016, fogFalloff: 0.006, fogUniform: 0.00012, fogSunAmt: 0.0, fogMax: 0.7, haze: 0.2, hazeIso: 0.2,
  halo: 0.32, haloFall: 0.38, haloBeam: 0.55, bloom: [0.24, 0.7, 0.9], bloomClamp: 22, saturation: 1.06, contrast: 1.1, roadWet: 0, wetReflect: 0, roadGloss: 0.22,
  shadowTint: [0.0, 0.002, 0.008], highTint: [0.03, 0.01, -0.016], vibrance: 0.35, lookSat: 1.28, toe: 0.01, envTint: [1.0, 0.97, 1.0],
  ae: 0.5, aeRef: 0.04, aeMin: 0.5, aeMax: 1.5, flare: 0, flareLamps: 0.35, lampShadow: 0, whiteBalance: [0.95, 0.99, 1.05] };
// [td] Harbor Yard: a hazy marine morning. A low sun veiled in high overcast, the air full of sea moisture: a cinematic marine
// haze instead of a grey wall. [fog] Physically: a height fog with a ~22 m scale height (dense along the quay and the water,
// thin at crane-top height, so the booms and the far cranes stand out against a bright sky while the stacks fade from the
// ground up), a thin wet layer lying on the water (mist, base at the water level, ~2 m thick: the far basin melts into it),
// and very little uniform extinction. Near field crisp (~14 % at 100 m, ~37 % at 300 m, ~70 % at 800 m, the horizon fully in
// it). Aerial perspective tints with the light: warm toward the sun (broad forward scattering), cool blue-grey away from it.
// Sun shafts break between the cranes and the container walls (sunRays), and the haze pass scatters the veiled sun.
if (LOOKS.lot) LOOKS.harbor = { ...NEUTRAL, sunDir: sun(150, 15), sunIntensity: 4.0, sunColor: 0xffd8ae, sunDisc: 0, sunGlow: 0.75, ambient: 1.0, hemiSky: 0xb6c4d2, hemiGround: 0x5e5a52, envIntensity: 0.7,
  skyTop: 0x8a9fb4, skyHorizon: 0xdcdad4, skyBottom: 0xb8bcbe, skyClouds: 0.75, skyCloudScale: 0.7, skyCloudLit: 0xf4ece0, skyCloudDark: 0x8e98a2, skyBands: 0.0, stars: 0, cloudOver: 0.55, cloudOverScale: 0.9, cloudOverSpeed: 0.003, horizonSharp: 1.2,
  fogColor: 0xa6b3c0, fogSun: 0xffd6a6, fogDensity: 0.00085, fogFalloff: 0.045, fogUniform: 0.0002, fogSunAmt: 1.15, fogSunPow: 3.0, fogMax: 0.97, haze: 1.2, hazeIso: 0.35,
  halo: 0.25, haloFall: 0.09, haloBeam: 0.4, bloom: [0.12, 0.68, 1.0], bloomClamp: 14, exposure: 0.9, saturation: 1.04, contrast: 1.14, toe: 0.018, roadWet: 0, wetReflect: 0, roadGloss: 0.32,
  shadowTint: [-0.004, 0.002, 0.012], highTint: [0.022, 0.01, -0.008], whiteBalance: [1.0, 1.0, 1.0], vibrance: 0.28, envTint: [0.92, 0.98, 1.06], aoPower: 2.0,
  ae: 0.5, aeRef: 0.16, aeMin: 0.6, aeMax: 1.6, flare: 0.3, flareLamps: 0, lampShadow: 0, farShadowExtent: 320 };
// [td] Lone Star: the circuit's race-day look moved to a golden late afternoon (low warm sun, long shadows, amber haze)
if (LOOKS.circuit) LOOKS.circuit.sunDisc = 0;   // [lead] the user's circuit sky photo has its own sun (centred on the light's azimuth): no second, drawn sun
if (LOOKS.circuit) LOOKS.cota = { ...LOOKS.circuit, sunDir: sun(-70, 17), cloudOver: 0.25, cloudOverSpeed: 0.0022, panoDrift: 0.0003,   // [isl] clouds drift slowly over the photo
  sunIntensity: 5.4, sunColor: 0xffc98a, ambient: 1.0, hemiSky: 0xcdbba6, hemiGround: 0x7a6a48, skyTop: 0x4676bc, skyHorizon: 0xf6d2a0, skyBottom: 0xb09a7c, skyCloudLit: 0xffe2b8, skyCloudDark: 0xa08a86, fogColor: 0xb4b8bc, fogSun: 0xffcc90, haze: 2.4, exposure: 0.8,
  envTint: [0.86, 0.97, 1.12], envSat: 0.7, sunRays: 1.2, rayAir: 150, roadGloss: 0.28, contrast: 1.12, saturation: 1.06,
  shadowTint: [-0.006, 0.002, 0.012], highTint: [0.026, 0.01, -0.014] };
// [outback] Mount Koora: a clear late afternoon in the Australian bush. The sun 21 deg up where the sky photo has it (Poly Haven
// qwantani_late_afternoon_puresky), a hard warm key with long shadows of the gums across the road, a deep blue sky fill, red
// earth bouncing warm light into the shade, and a dry dusty haze that turns the plain below the mountain into blue-gold layers.
if (LOOKS.circuit) LOOKS.outback = { ...LOOKS.circuit, sunDir: sun(-60, 21), sunDisc: 0, panoYaw: 0, panoLift: 0, panoSat: 1.0, panoGain: 1.0, panoDrift: 0,
  cloudOver: 0.08, cloudOverScale: 1.1, cloudOverSpeed: 0.0015, skyCloudLit: 0xfff0dc, skyCloudDark: 0xa8b0c0,
  sunIntensity: 7.4, sunColor: 0xffe0bc, ambient: 0.66, hemiSky: 0x9fb4d6, hemiGround: 0x7a6450, envIntensity: 0.4, envTint: [0.94, 0.98, 1.05], envSat: 0.7,
  fogColor: 0xc9c2b4, fogSun: 0xffd29a, fogDensity: 0.00009, fogFalloff: 0.006, fogUniform: 0.000022, fogSunAmt: 0.95, fogSunPow: 7, fogMax: 0.66, haze: 1.4, hazeIso: 0.13,
  mist: 0.0002, mistFall: 0.03, mistBase: -40, mistColor: 0xd6c2a6, hazeNoise: 0.35, hazeNoiseScale: 30, sunRays: 1.3, rayAir: 150, skyAureole: 0.35, skyAureoleW: 7,   // [bgv2] mist halved: the plain below read as a pale band under the escarpment
  bloom: [0.1, 0.62, 1.1], exposure: 0.8, ae: 0.3, aeRef: 0.16, aeMin: 0.6, aeMax: 1.6, flare: 0.75, flareStreak: 0.4,
  contrast: 1.12, saturation: 0.97, vibrance: 0.06, lookSat: 1.1, roadTone: 0.76, roadWear: 0.4, roadGloss: 0.3,
  shadowTint: [-0.002, 0.001, 0.005], highTint: [0.014, 0.006, -0.006], farShadowExtent: 380 };
// [koora2] the user: "Things are very light. They don't look rich and realistic." Richer late-afternoon light: a stronger, warmer
// key and a much weaker sky / bounce fill (deep shadows under the gums and on the shaded faces), a clearer, less milky dry air
// (half the uniform haze and the isotropic veil, a lower cap), a deeper sky photo, a touch less exposure, and a look curve
// with more contrast and colour (warm highlights, cool shadows)
if (LOOKS.outback) Object.assign(LOOKS.outback, {
  sunIntensity: 8.4, sunColor: 0xffd2a0, ambient: 0.4, hemiSky: 0x7d96c4, hemiGround: 0x6a4a36, envIntensity: 0.28, envTint: [0.92, 0.97, 1.08], envSat: 0.85,
  fogColor: 0xb8ab94, fogSun: 0xffc884, fogDensity: 0.00007, fogUniform: 0.00001, fogMax: 0.5, haze: 0.85, hazeIso: 0.07, mist: 0.00015, mistColor: 0xcdb08c,
  panoSat: 1.18, panoGain: 0.9, skyAureole: 0.3, exposure: 0.74, aeMax: 1.35,
  contrast: 1.22, saturation: 1.08, vibrance: 0.16, lookSat: 1.16, shadowTint: [-0.008, -0.001, 0.012], highTint: [0.03, 0.012, -0.016] });
// [koora-gum] the shade under the gums read nearly black (the leaf litter lost in it): a little more sky and warm red-earth bounce
// fill, as in the map's card art (open, warm shade), the key and the look curve unchanged
if (LOOKS.outback) Object.assign(LOOKS.outback, { ambient: 1.5, hemiGround: 0x84583c, envIntensity: 0.5 });   // (was 0.4 / 0.28: the shade at ~6 % of the sunlit ground, now ~11 %)
// [atmo] Atmosphere pass, every map. The volumetric haze pass (photoreal.js) now also scatters sunlight in a low mist layer
// (atmos.js mist / mistFall / mistBase / mistColor: valley mist, sea fog, low cloud lying below the road) and, on high / ultra,
// through drifting density (hazeNoise, hazeNoiseScale m, hazeWind m/s): shafts break into banks and wisps instead of an even
// veil. skyAureole / skyAureoleW: the glow of the air around the sun in the sky (sky.js). Heavy on Glacier Pass (snowfall),
// Harbor Yard (sea fog), Valley (sunset mist); medium on Sakura Pass, The Lot, Airfield, Lone Star, Volcano Island; light
// on Coastal Cliffs, Red Rock, Night City, Skyreach Circuit.
const ATMO = {
  // Glacier Pass: a snow squall crossing the pass in a cold wind. The sun comes and goes through it (weaker key, more sky),
  // visibility down to a few hundred metres in a cold white-blue veil, low cloud lying in the valleys below the road,
  // shafts through the falling snow and the firs, the clouds thicker over the sky photo
  heights: { sunIntensity: 4.3, ambient: 1.4, envIntensity: 0.58, fogColor: 0xc6d2e2, fogSun: 0xfff4e6, fogDensity: 0.0003, fogFalloff: 0.004, fogUniform: 0.00034, fogSunAmt: 0.9, fogSunPow: 6, fogMax: 0.92,
    mist: 0.006, mistFall: 0.024, mistBase: -40, mistColor: 0xdfe6ef, haze: 2.6, hazeIso: 0.22, hazeNoise: 0.75, hazeNoiseScale: 28, hazeWind: [3.4, 1.4], sunRays: 1.15, rayAir: 110,
    cloudOver: 0.72, cloudOverScale: 0.9, cloudOverSpeed: 0.012, skyCloudLit: 0xf4f7fb, skyCloudDark: 0x8e9cb2, panoSat: 0.72, panoGain: 0.92, skyAureole: 0.5, skyAureoleW: 7,
    bloom: [0.14, 0.66, 1.05], exposure: 0.7, contrast: 1.06, shadowTint: [-0.006, 0.0, 0.016], roadSnow: [1.0, 0.45, 0.6] },
  // Sakura Pass: light snow at sunset. Rose-gold air toward the low sun, mist lying on the coastal plain below the road
  // (lit pink from the side), shafts through the pines and the snowfall, a wide glow round the sun; thin banks of old
  // snow at the road edges, a little powder in the wind
  // Valley: autumn sunset in the river canyon. Mist lying on the river and the low road, glowing gold toward the sun and
  // blue-grey away from it, drifting banks in the shafts through the trees, a wide warm glow round the sun
  valley: { mist: 0.0018, mistFall: 0.035, mistBase: -12, mistColor: 0xb4b2b8, hazeNoise: 0.7, hazeNoiseScale: 24, hazeWind: [0.8, 0.3], sunRays: 1.6,
    skyAureole: 0.5, skyAureoleW: 7, bloom: [0.22, 0.72, 0.92] },
  // Harbor Yard: marine haze. A thin wet layer on the water, patchy banks in the shaft march, shafts between the
  // cranes and the container walls, a wide glow round the veiled sun
  harbor: { mist: 0.0025, mistFall: 0.45, mistBase: -1.3, mistMax: 0.9, mistColor: 0xc6ced4, hazeNoise: 0.6, hazeNoiseScale: 40, hazeWind: [1.6, 0.6], sunRays: 1.0, rayAir: 150, skyAureole: 0.55, skyAureoleW: 9 },   // [fog] a thin wet layer on the water (base at the water level, ~2 m thick), banks drifting in the shaft march
  // The Lot: a wet night. A thin layer of damp air over the tarmac picks up the floodlights and neon (halos and cones)
  lot: { mist: 0.003, mistFall: 0.08, mistBase: -2, mistColor: 0x1e1a2e, halo: 0.6, haloBeam: 0.75, bloom: [0.26, 0.72, 0.88] },
  // Airfield: golden hour. Warm dust low over the apron, shafts between the hangars, the sun's glow wide in the sky
  airfield: { mist: 0.0014, mistFall: 0.04, mistBase: -4, mistColor: 0xd2bea2, hazeNoise: 0.5, hazeNoiseScale: 30, hazeWind: [1.2, 0.4], sunRays: 1.5, skyAureole: 0.5, skyAureoleW: 8 },
  // Lone Star: late golden afternoon, a little warm haze in the low ground and long shafts through the trees
  cota: { mist: 0.001, mistFall: 0.04, mistBase: -5, mistColor: 0xd0b8a0, hazeNoise: 0.5, hazeNoiseScale: 30, sunRays: 1.4, skyAureole: 0.45, skyAureoleW: 8 },
  // [gapB] Volcano Island: clear late-morning tropical light, so the two EXTREME maps no longer share a low sun (Sakura keeps
  // its sunset). The sun high (64 deg) in a deep blue sky with fair-weather cumulus (the circuit's summer photo, its own
  // sun on the light), a hard white key with crisp short shadows under the palms, a blue skylight fill, saturated turquoise
  // and cobalt sea, clean air: the far islands and the volcano read at 5-12 km under a light blue veil (the lessened haze
  // of [isl4] kept: fog 0.00004 / 0.00001, a thin sea mist), no golden glow, no low-sun flare or shafts
  island: { skyPhoto: 'circuit', sunDir: sun(150, 64), panoYaw: 0, panoLift: 0, panoSat: 0.95, panoGain: 0.92, sunOverPano: 0, sunOverGlow: 0, panoDrift: 0.0002, cloudOver: 0.1, cloudOverScale: 1.1, cloudOverSpeed: 0.002, skyCloudLit: 0xffffff, skyCloudDark: 0xa0aec4,
    sunIntensity: 7.2, sunColor: 0xfff4e4, ambient: 0.82, hemiSky: 0x9cc2ee, hemiGround: 0x56603e, envIntensity: 0.48, envTint: [0.93, 0.99, 1.07], envSat: 0.75,
    fogColor: 0xb4c8e0, fogSun: 0xeef0ea, fogDensity: 0.00004, fogFalloff: 0.009, fogUniform: 0.00001, fogSunAmt: 0.3, fogSunPow: 8, fogMax: 0.55, haze: 0.75, hazeIso: 0.1, sunRays: 0.25, rayAir: 140,
    mist: 0.00012, mistFall: 0.05, mistBase: -20, mistColor: 0xd2deea, hazeNoise: 0.3, hazeNoiseScale: 28, skyAureole: 0.25, skyAureoleW: 7,
    saturation: 1.0, vibrance: 0.1, lookSat: 1.08, contrast: 1.14, shadowTint: [-0.003, 0.0, 0.007], highTint: [0.008, 0.004, -0.004], whiteBalance: [1.0, 1.0, 1.0],
    bloom: [0.14, 0.75, 0.95], flare: 0.4, flareGhosts: 0, roadGloss: 0.3, roadWear: 1, roadTone: 0.74, ae: 0.3, exposure: 0.52 },
  // light touch: a faint marine layer under the cliffs (Coastal Cliffs keeps its photo look), a little low dust in the
  // desert, a clean summer glow at the circuit, damp ground haze that catches the street lamps downtown
  coast: { mist: 0.0012, mistFall: 0.03, mistBase: -40, mistColor: 0xb89a98, hazeNoise: 0.3, hazeNoiseScale: 30 },
  redrock: { mist: 0.0006, mistFall: 0.03, mistBase: -4, mistColor: 0xd8c2a6, hazeNoise: 0.3, hazeNoiseScale: 30, skyAureole: 0.25, skyAureoleW: 6 },
  circuit: { hazeNoise: 0.3, hazeNoiseScale: 30, skyAureole: 0.3, skyAureoleW: 6, sunRays: 0.9 },
  city: { mist: 0.0012, mistFall: 0.06, mistBase: 0, mistColor: 0x141c30, halo: 0.38 },
  sakura: { mist: 0.004, mistFall: 0.022, mistBase: -55, mistColor: 0xd4c6cc, haze: 2.0, hazeIso: 0.18, hazeNoise: 0.5, hazeNoiseScale: 26, hazeWind: [1.1, 0.45],
    skyAureole: 0.35, skyAureoleW: 8, roadSnow: [0, 0, 0] },   // [gapB] no snow banks or dusting on the tarmac: bare edges, gravel shoulders
};
for (const k in ATMO) if (LOOKS[k]) Object.assign(LOOKS[k], ATMO[k]);
// [atmo] photographic pass (the mockups as the bar for every map): weathered tarmac with a grazing sheen, no blue cast in the
// asphalt shade (shadow tints and skylight fill pulled toward neutral), greens and autumn colours less loud (vibrance and
// saturation down a step where they read neon), filmic roll-off kept
// key:fill: the user's Red Rock mockup is the lighting model for every clear day: the sun carries the frame (~4-6:1 over
// the sky fill), crisp dark cast shadows that still hold detail, darker richer tarmac (roadTone), less auto-exposure lift
const PHOTO = {
  valley: { ambient: 0.92, envIntensity: 0.48, roadTone: 0.82, roadWear: 0.7, vibrance: 0.14, saturation: 1.02, shadowTint: [-0.004, 0.001, 0.005], envTint: [0.94, 0.99, 1.04] },
  // Glacier Pass to the user's description (91 %, "MEDIUM LEFT"): late afternoon, the squall has passed. A low warm sun from
  // the right / behind-right rakes through the pines (long hard tree shadows striping the road, warm patches between,
  // sunlit snow warm white against cool blue shade), clear air so the massif ahead shows its ridges, gullies and rock bands
  // with sky above, a few flakes still falling (snowfall 'flurry'), low cloud only in the valley bottoms, dark damp tarmac
  // with sheen, slush at the edges; contrasty with a warm / cool split
  heights: { sunDir: sun(48, 37), sunIntensity: 7.2, sunColor: 0xffd6a6, ambient: 0.85, hemiSky: 0x9fb4d8, hemiGround: 0x8a8c96, envIntensity: 0.4, envTint: [0.92, 0.98, 1.06], envSat: 0.8,
    fogColor: 0xb4c2d6, fogSun: 0xffd8a8, fogDensity: 0.00014, fogFalloff: 0.005, fogUniform: 0.00007,   /* [gp] a little more air in front of the far faces */ fogSunAmt: 1.0, fogSunPow: 6, fogMax: 0.7,
    mist: 0.004, mistFall: 0.03, mistBase: -70, mistColor: 0xd6dde8, haze: 1.6, hazeIso: 0.14, hazeNoise: 0.4, sunRays: 1.3, rayAir: 120,
    cloudOver: 0.3, cloudOverSpeed: 0.006, skyCloudLit: 0xfff0dc, skyCloudDark: 0x8e9cb2, panoSat: 0.95, panoGain: 1.0, skyAureole: 0.35,
    exposure: 0.76, ae: 0.3, contrast: 1.14, saturation: 1.04, shadowTint: [-0.004, 0.0, 0.01], highTint: [0.03, 0.014, -0.012],
    roadWear: 0.4, roadTone: 0.7, roadGloss: 0.5, roadSnow: [1.0, 0.25, 0.3], bloom: [0.14, 0.66, 1.05] },
  // Red Rock to the user's lighting mockup: a hard desert sun with a real key:fill ratio (~5:1: sun up, sky fill and ambient
  // down), the sun lower (36 deg) so cliffs model in light and shade and the car throws a crisp shadow beside itself, less
  // mid-distance haze, a deeper sky, darker richer tarmac (less bleaching), micro-contrast in the grade
  redrock: { sunDir: sun(-95, 36), sunIntensity: 7.6, ambient: 0.62, envIntensity: 0.32, hemiSky: 0xa8b2c6, hemiGround: 0x6a4030, ae: 0.25, roadTone: 0.68,
    fogDensity: 0.00007, fogUniform: 0.000018, haze: 1.2, mist: 0, skyAureole: 0.15, panoSat: 1.15, panoGain: 0.95, cloudOver: 0.3,
    roadWear: 0.45, roadGloss: 0.35, vibrance: 0.14, saturation: 1.02, contrast: 1.16, shadowTint: [0, 0, 0.002], envTint: [0.99, 1.0, 1.01], exposure: 0.84 },
  coast: { fogFromSky: 0.7, roadWear: 0.6, hemiSky: 0xa6a5a8, envTint: [0.97, 1.0, 0.97], shadowTint: [-0.002, 0.001, 0.003] },   // the violet shade kept, a step less blue on the road
  circuit: { sunIntensity: 7.4, ambient: 0.72, envIntensity: 0.36, hemiSky: 0xa8b6cc, ae: 0.3, roadTone: 0.74, fogDensity: 0.0001, roadWear: 0.25, vibrance: 0.06, saturation: 0.92, shadowTint: [-0.002, 0.001, 0.005], envTint: [0.95, 0.99, 1.03] },
  cota: { sunIntensity: 6.2, ambient: 0.74, envIntensity: 0.4, ae: 0.3, roadTone: 0.8, roadWear: 0.35, vibrance: 0.12, saturation: 1.0, shadowTint: [-0.003, 0.001, 0.006], envTint: [0.92, 0.98, 1.05] },
  airfield: { sunIntensity: 6.2, ambient: 0.72, envIntensity: 0.4, ae: 0.3, roadTone: 0.85, roadWear: 0.5, shadowTint: [-0.004, 0.001, 0.006], envTint: [0.92, 0.98, 1.06] },
  // [gapB] crisp and cinematic like Glacier Pass: a stronger key and less sky fill (harder, sharper tree shadows on the road),
  // less soft haze and a tighter bloom (it read smoothed over), shafts through the pines, auto-exposure that holds the
  // contrast, clearer air down into the valley (thinner valley mist, a lower far-fog cap); the sunset and the sky photo stay
  sakura: { sunIntensity: 6.4, ambient: 0.8, envIntensity: 0.42, envSat: 0.42, haze: 1.0, hazeIso: 0.12, hazeNoise: 0.35, sunRays: 1.7, rayAir: 120,
    bloom: [0.08, 0.7, 1.0], ae: 0.3, aeRef: 0.14, contrast: 1.16, saturation: 1.02, mist: 0.0018, roadGloss: 0.4, sharpen: 0.16, flare: 0.45,
    roadWear: 0.18, fogFromSky: 1.0, probeSat: 0.4, probeGain: 0.8, fogMax: 0.72,
    fogStrip: true, fogSkyFar: [4200, 8600], skyHazeBand: 2.4 },   // [sak] far fog and the sky's horizon from one blurred strip of the photo's horizon; full haze at the far clip   // the far plain and sea fade into the photo's own horizon colours; car paint keeps its colour
  harbor: { roadWear: 0.6 },
  city: { roadWear: 0.5, mist: 0.0004, halo: 0.26, haloSprite: [10, 0.55], panoGain: 0.72, panoSat: 0.6 },   // [cityv2] the light-pollution band duller and browner (it read as a red sunset over downtown)
};
for (const k in PHOTO) if (LOOKS[k]) Object.assign(LOOKS[k], PHOTO[k]);
// [gapC] shade that keeps its color. Skyreach Valley: the canyon shade went flat gray (sky fill desaturated, gray mist, weak
// ground term): a warm bounce off the sunlit rock walls (hemiGround, the light coming up and across from the lit canyon side),
// blue skylight from above (hemiSky, envTint), the sky's color kept in the fill (envSat) and the mist a touch warmer, so the
// shaded walls read ochre and gray-blue with their detail, not one gray. Glacier Pass: the shaded asphalt went saturated blue
// (a strongly blue sky fill on a dark, low-albedo surface, then a blue shadow grade on top): the skylight keeps its cool
// direction but much less of its saturation, the shadow grade nearly neutral, so wet shaded tarmac reads neutral-cool gray.
const SHADE = {
  valley: { hemiSky: 0x9cb2cf, hemiGround: 0x8c7454, ambient: 1.0, envIntensity: 0.52, envSat: 0.62, envTint: [0.93, 0.98, 1.05], mistColor: 0xbab4ac, shadowTint: [-0.002, 0.0, 0.004], aoPower: 1.7 },
  heights: { hemiSky: 0xa8b2c2, hemiGround: 0x8e8c8a, envSat: 0.42, envTint: [0.97, 0.99, 1.02], shadowTint: [-0.001, 0.0, 0.003] },
};
for (const k in SHADE) if (LOOKS[k]) Object.assign(LOOKS[k], SHADE[k]);
// [polishU] older-map polish. Harbor Yard ("foggy container port") gets a real marine fog: denser height fog, a thicker wet
// layer rolling off the water (~8 m deep instead of ~2) in drifting banks, a few puddles on the quay (visual only). Night City:
// a damp sheen after midnight (visual only; grip is the map's) that catches every street lamp (the pooled fixtures now light
// specular too, dress_kit.js), a few puddles in the low spots.
const POLISH = {
  harbor: { fogDensity: 0.0011, fogFalloff: 0.05, mist: 0.0045, mistFall: 0.14, mistMax: 0.8, roadTone: 0.72, contrast: 1.16, hazeNoise: 0.85, hazeNoiseScale: 34, roadWet: 0.045 },
  city: { roadWet: 0, roadGloss: 0.42, roadTone: 0.8, shadowMinSize: 2048 },   // (no puddles: under the orange sky glow they read as red smears across the lanes)
  lot: { shadowMinSize: 2048 },   // [polishU] perf: no moonlight shadow map on low / medium (the floods and lamps carry these maps; AO keeps the contact shade)   // (roadWet stays under 0.05: above it the tires throw spray and less smoke, fx/driftfx.js)
};
for (const k in POLISH) if (LOOKS[k]) Object.assign(LOOKS[k], POLISH[k]);
// [polishN] graded a step toward the new maps' photographic bar (Highland's muted moor, Mount Koora's neutral late light):
// Skyreach Valley's autumn reds and the sunset haze a little less loud; Red Rock's sandstone less orange-saturated, a touch
// more contrast so the walls model instead of glowing
const POLISH_GRADE = {
  valley: { saturation: 0.96, vibrance: 0.08, contrast: 1.1 },
  redrock: { saturation: 0.95, vibrance: 0.08, contrast: 1.2 },
};
for (const k in POLISH_GRADE) if (LOOKS[k]) Object.assign(LOOKS[k], POLISH_GRADE[k]);
// [highland] Highland Pass: a moody autumn afternoon in the West Highlands. A heavy slate cloud deck torn open round the sun
// (sky_highland.jpg), the sun low in the south over the loch so it throws shafts through the gaps and down the glen, cool
// grey-blue air with real depth, mist hanging on the high ground, a damp sheen on the tarmac (visual only), muted colour
if (!legacy) LOOKS.highland = { ...NEUTRAL, sunDir: sun(8, 27), sunIntensity: 5.6, sunColor: 0xffe4c0, ambient: 0.95, hemiSky: 0x93a2b6, hemiGround: 0x5a4a3e, envIntensity: 0.5,
  envTint: [0.93, 0.98, 1.05], envSat: 0.5, panoYaw: 0, panoLift: 0, panoSat: 0.95, panoGain: 0.78, panoDrift: 0.0002, sunOverPano: 0.5, sunOverGlow: 0.6,
  cloudOver: 0.5, cloudOverScale: 1.3, cloudOverSpeed: 0.006, skyCloudLit: 0xf2ece4, skyCloudDark: 0x5c6472, skyAureole: 0.4, skyAureoleW: 9,
  // [bgv2] thinner air over the loch: the far shore 2-3 km across was ~60 % fog (a flat beige glaze; even a black hill read as
  // sand toward the sun), now ~30 %; the sun's haze neutral grey-white like the sky round the sun (it was cream, the sky is not)
  fogColor: 0x76859a, fogSun: 0xd4d3cd, fogDensity: 0.00007, fogFalloff: 0.006, fogUniform: 0.00003, fogSunAmt: 1.0, fogSunPow: 7, fogMax: 0.7,
  mist: 0.00015, mistFall: 0.03, mistBase: -30, mistColor: 0x949fab,
  haze: 0.8, hazeIso: 0.12, hazeNoise: 0.5, hazeNoiseScale: 30, hazeWind: [1.4, 0.5],   // [hlpolish2] haze 1.5 -> 0.8: its in-scatter washed everything past ~2.6 km (the far shore) to the same warm tan as the sky
  sunRays: 1.9, rayAir: 220, bloom: [0.1, 0.7, 1.0], bloomClamp: 14, flare: 0.5, flareStreak: 0.4,
  // [hlpolish] the grade toward the card art (load_highland.jpg): deeper contrast, the heather and bracken colour back, warm
  // light on the hills against cool slate shadows
  exposure: 0.8, ae: 0.35, aeRef: 0.12, aeMin: 0.6, aeMax: 1.7, contrast: 1.22, saturation: 1.03, vibrance: 0.15, lookSat: 1.14,
  shadowTint: [-0.004, 0.0, 0.011], highTint: [0.018, 0.009, -0.006], whiteBalance: [0.97, 0.99, 1.04], roadWear: 0.45, roadTone: 0.66, roadGloss: 0.42, roadWet: 0.24,   // [hlpolish2] a little drier (0.55 / 0.4): the puddles in the dips read against it
  sharpen: 0.14,
  fogFromSky: 0.8, probeSat: 0.5, probeGain: 0.85, farShadowExtent: 380 };
export { sun as sunDirection };
if (!legacy) karstLook(LOOKS, sun);   // [karst] Karst Peaks: misty overcast (looks_karst.js)
if (!legacy) LOOKS.pg = { ...NEUTRAL, ...PG_LOOK, sunDir: sun(40, 50) };   // [pg] Proving Ground (maps_pg.js)
if (!legacy) LOOKS.vine = { ...NEUTRAL, ...VINE_LOOK, sunDir: sun(-62, 17) };   // [vine] Vineyard Hills (maps_vine.js)
if (!legacy) cloudLooks(LOOKS);   // [clouds] volumetric clouds in place of the flat layer over the sky photo
if (!legacy) volLooks(LOOKS);   // [vol2] ground-hugging haze and fog banks for the volumetric pass (looks_vol.js)
if (!legacy) hdrLooks(LOOKS, sun);   // [pr2] real HDRI skies: the visible sky, the image-based light and the sun's elevation / colour (looks_hdr.js)
// [cine] the look curve darkens the midtones: lift each map's exposure so its tuned brightness holds
for (const k in LOOKS) if (LOOKS[k].tone === 'cine') LOOKS[k].exposure = (LOOKS[k].exposure ?? 1) * (LOOKS[k].cineGain ?? 1.18);
