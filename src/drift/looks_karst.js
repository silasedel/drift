// [karst] Karst Peaks' look: a soft, damp overcast morning in the sandstone pillars (Zhangjiajie in the wet season). The sun
// is a pale disc behind a high veil (the harbor's overcast photo), the light comes mostly from the whole sky: soft shadows,
// wet dark rock, saturated deep greens on the pillar tops. The valleys are full of mist: a dense layer lying on the floor
// ~300 m down that thins upward through the pillars (atmos mist), drifting banks in it (hazeNoise), cool blue-green
// aerial perspective so the far pillars stand as flat grey-green silhouettes, layer behind layer.
export function karstLook(LOOKS, sun) {
  const base = LOOKS.harbor || {};
  LOOKS.karst = { ...base, skyPhoto: 'harbor', sunDir: sun(-35, 38), panoYaw: 0, panoLift: 0, panoSat: 0.8, panoGain: 1.0, panoDrift: 0.00025,
    cloudOver: 0.45, cloudOverScale: 0.9, cloudOverSpeed: 0.003, skyCloudLit: 0xe8ecec, skyCloudDark: 0x8a9496, sunDisc: 0, sunGlow: 0.5,
    sunIntensity: 2.4, sunColor: 0xfff2e0, ambient: 1.25, hemiSky: 0xbcc8cc, hemiGround: 0x44543a, envIntensity: 0.85, envTint: [0.95, 1.0, 1.02], envSat: 0.55,
    // [karstv9] the far layers read as white cut-outs (the user: "too white, an unrealistic amount"): fog and mist a little darker
    // and greener (0xbfc9c8 / 0xdfe5e3 before), the fog never quite opaque (0.95: the far ranges keep a trace of their own color)
    fogColor: 0xb4bfbb, fogSun: 0xe2e0d6, fogDensity: 0.00042, fogFalloff: 0.0032, fogUniform: 0.00030, fogSunAmt: 0.5, fogSunPow: 4, fogMax: 0.95,
    mist: 0.02, mistFall: 0.014, mistBase: -150, mistMax: 0.99, mistColor: 0xc9d2ce,
    // [karst] cloud banks lying between the pillars at two heights (atmos.js bands; absolute altitudes): a thick soft layer
    // through the middle of the columns, a thin broken one just under the bridges, both drifting
    bands: [[0.0016, 226, 42, 1.0], [0.0008, 350, 40, 1.0]], bandScale: 0.0024, bandWarp: 44,   // [karstv2] the bands heave +-44 m over the land (no flat cloud floor); [karstv7] the lower one at 226 +- 42 m (was 262 +- 56: the roads on the lower ledges ran in its core and the mountains by them went flat)
    haze: 1.0, hazeIso: 0.3, hazeNoise: 0.85, hazeNoiseScale: 46, hazeWind: [1.4, 0.5], sunRays: 0.35, rayAir: 140, skyAureole: 0.3, skyAureoleW: 10,
    exposure: 0.84, ae: 0.6, aeRef: 0.16, aeMin: 0.7, aeMax: 4.2,   // [gi] the baked gallery is truly dark: let the eye open up like a real camera entering a tunnel
    // [gi2] aeMax 2.6 -> 4.2 and a higher floor on the baked sky light (lightmap.js giR; default [0.22, 0.55]): the gallery's
    // rock read 1/255 (a black void with the road and car floating in it), its scene luminance ~0.005 against aeRef 0.16;
    // now a dim rock tunnel lit from its windows (walls ~9/255, the vault's joints and moss visible), open road unchanged
    giRm: [0.4, 0.5],
    contrast: 1.14, saturation: 1.12, vibrance: 0.3, lookSat: 1.22, toe: 0.016,
    shadowTint: [-0.004, 0.002, 0.008], highTint: [0.008, 0.008, -0.004], whiteBalance: [0.98, 1.0, 1.01],
    bloom: [0.1, 0.7, 1.0], bloomClamp: 14, flare: 0.15, flareGhosts: 0, flareLamps: 0, halo: 0, lampShadow: 0,
    roadWet: 0.35, wetReflect: 0, roadGloss: 0.55, roadWear: 0.6, roadTone: 0.72, aoPower: 1.8, farShadowExtent: 360, fogFromSky: 0.6 };
}
