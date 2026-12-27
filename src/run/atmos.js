// Global atmosphere: height fog with sun in-scatter, plus terrain sun-shadows from a baked
// "shadow altitude" map. Injected into every built-in material through Material.prototype.onBeforeCompile,
// so anything placed in a level (terrain, rocks, trees, the jet) is fogged and shadowed consistently.
import * as THREE from 'three';

export const ATMOS = {
  uniforms: {
    uAtSunDir: { value: new THREE.Vector3(0.5, 0.4, 0.5).normalize() },
    uAtSunCol: { value: new THREE.Color(1.0, 0.75, 0.5) },   // fog colour looking toward the sun
    uAtFogCol: { value: new THREE.Color(0.6, 0.7, 0.8) },    // fog colour elsewhere
    uAtFog: { value: new THREE.Vector4(0.00008, 0.004, 0, 0.92) }, // density, height falloff, base altitude, max opacity
    uAtFog2: { value: new THREE.Vector4(0.00002, 6.0, 0.55, 0) },  // uniform density, sun exponent, sun amount, 1 = sun in-scatter handled in post
    // [atmo] a second, low layer: valley mist / sea fog / low cloud that lies in the hollows (exponential in height, its own colour)
    uAtMist: { value: new THREE.Vector4(0, 0.02, 0, 0.97) },   // density at the base (1/m), height falloff (1/m), base altitude, max opacity
    uAtMistCol: { value: new THREE.Color(0.8, 0.84, 0.9) },
    // [karst] up to two cloud bands lying between given heights (gaussian in height, integrated along the ray), broken into
    // banks by a slow drifting noise where the ray crosses each band; density 0 = off (every map but Karst Peaks)
    uAtBand: { value: new THREE.Vector4(0, 0, 1, 0) }, uAtBand2: { value: new THREE.Vector4(0, 0, 1, 0) },   // density (1/m), centre altitude, half-thickness (m), noise amount 0..1
    uAtBandW: { value: new THREE.Vector4(0, 0, 0.0016, 0) },   // drift offset x, z (m), noise frequency (1/m), [karstv2] heave of the band centres (m)
    // [atmo] far fog takes the sky photo's own horizon colour in each direction (no hard seam where the land or sea meets
    // the photo): the panorama, and amount, its rotation (rad), its lift (rad), gain; amount 0 = off (level.update keeps it in step)
    tAtSky: { value: null }, uAtSky: { value: new THREE.Vector4(0, 0, 0, 1) },
    // [sak] beyond x m the fog thickens to fully opaque by y m (0, 0 = off): the far sea / plain meets the far clip and the sky
    // below the horizon in one colour (env.fogSkyFar)
    uAtSkyFar: { value: new THREE.Vector2(0, 0) },
    tAtShadow: { value: null },
    uAtMap: { value: new THREE.Vector4(0, 0, 1, 1) },        // origin x, origin z, 1/size x, 1/size z
    uAtShadow: { value: new THREE.Vector4(0, 0, 4, 0) },     // enabled, base altitude, softness, strength floor
    // second, wide sun shadow map (trees and props 80-400 m out) and one floodlight shadow map: rendered by level.js, materials only
    tAtFar: { value: null }, uAtFarMat: { value: new THREE.Matrix4() },
    uAtFar: { value: new THREE.Vector4(0, 0.1, 0.0005, 0.0006) },   // on, near shadow box half size (far-map uv), texel (uv), depth bias
    uAtFarC: { value: new THREE.Vector4(0.5, 0.5, 0.001, 0.003) },  // near box centre (far-map uv), lamp map texel (uv), lamp depth bias
    tAtLamp: { value: null }, uAtLampMat: { value: new THREE.Matrix4() },
    uAtLamp: { value: new THREE.Vector4(0, 0, 0, 0) },       // world position of the point light whose shadow tAtLamp holds, strength (0 = off)
    // [isl-tube] under the sea (Volcano Island's glass tube): x on 0..1, y sea level, z time (s), w caustic strength. The tube the
    // camera is in (uAtUWa: a point on its axis, its radius; uAtUWd: the axis direction) is air: only the part of a view ray
    // beyond its glass is water. Off (x = 0) everywhere else.
    // [pr2] contact-hardening sun shadows (PCSS) in the sharp sun map, high / ultra (PCSS_GLSL below): on, depth units per metre
    // along the light, shadow-map uv per metre, the map's size (only that map is filtered this way); x: tan of the sun's
    // effective angular diameter, y: the smallest filter radius (texels), z: the largest (texels), w: filter taps
    uAtPcss: { value: new THREE.Vector4(0, 0, 0, 0) }, uAtPcss2: { value: new THREE.Vector4(0.012, 1.0, 14, 8) },
    uAtUW: { value: new THREE.Vector4(0, 0, 0, 0) }, uAtUWa: { value: new THREE.Vector4(0, -1e5, 0, 1) }, uAtUWd: { value: new THREE.Vector4(0, 0, 1, 0) },   // uAtUWd.w: the depth the sun's own colour is set for (the map dims and tints the sun to it; deeper is darker from there)
  },
};

// Shared GLSL (also used by custom ShaderMaterials such as water). Needs `cameraPosition`.
export const ATMOS_GLSL = /* glsl */`
  uniform vec3 uAtSunDir; uniform vec3 uAtSunCol; uniform vec3 uAtFogCol;
  uniform vec4 uAtFog; uniform vec4 uAtFog2; uniform vec4 uAtMist; uniform vec3 uAtMistCol; uniform vec4 uAtBand; uniform vec4 uAtBand2; uniform vec4 uAtBandW; uniform sampler2D tAtSky; uniform vec4 uAtSky; uniform vec2 uAtSkyFar; uniform sampler2D tAtShadow; uniform vec4 uAtMap; uniform vec4 uAtShadow;
  uniform vec4 uAtUW, uAtUWa, uAtUWd;
  // [isl-tube] metres of a view ray from the camera that run inside the tube (an infinite cylinder round its axis at the camera)
  float atUWAir(vec3 cam, vec3 rd) {
    vec3 o = cam - uAtUWa.xyz, a = uAtUWd.xyz; vec3 oc = o - a * dot(o, a), dc = rd - a * dot(rd, a);
    float A = max(dot(dc, dc), 1e-5), B = dot(oc, dc), C = dot(oc, oc) - uAtUWa.w * uAtUWa.w;
    if (C > 0.0) return 0.0;
    return (-B + sqrt(max(B * B - A * C, 0.0))) / A;
  }
  // [isl-tube] sunlight under water: absorbed on its way down (red first), and focused into moving caustic nets by the waves
  float atCaus(vec2 p, float t) {
    vec2 i = p; float c = 1.0;
    for (int n = 0; n < 4; n++) { float tt = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005))); }
    c = 1.17 - pow(c / 4.0, 1.4); return pow(abs(c), 7.0);
  }
  vec3 atUWSun(vec3 wp) {
    if (uAtUW.x <= 0.0 || wp.y > uAtUW.y) return vec3(1.0);
    float d = uAtUW.y - wp.y; vec2 q = wp.xz + uAtSunDir.xz / max(uAtSunDir.y, 0.2) * d;
    float cs = atCaus(mod(q * 1.45, 6.2831853) - 250.0, uAtUW.z * 0.55) * 0.6 + atCaus(mod(q * 0.8 + 1.7, 6.2831853) - 250.0, uAtUW.z * 0.4 + 3.0) * 0.4;
    vec3 att = exp(-vec3(0.25, 0.055, 0.035) * (d - uAtUWd.w) / max(uAtSunDir.y, 0.35));
    return mix(vec3(1.0), att * (0.55 + cs * uAtUW.w * smoothstep(20.0, 2.0, d)), uAtUW.x);
  }
  float atSunVis(vec3 wp) {
    if (uAtShadow.x < 0.5) return 1.0;
    vec2 uv = (wp.xz - uAtMap.xy) * uAtMap.zw;
    float S = texture2D(tAtShadow, uv).r + uAtShadow.y;
    float edge = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    float v = smoothstep(S - uAtShadow.z, S + uAtShadow.z * 1.6, wp.y);
    return mix(1.0, v, edge);
  }
  float atErf(float x){ float t = 1.0 / (1.0 + 0.47047 * abs(x)); float y = 1.0 - t * (0.3480242 + t * (-0.0958798 + t * 0.7478556)) * exp(-x * x); return sign(x) * y; }
  float atBH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float atBN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(atBH(i), atBH(i + vec2(1, 0)), u.x), mix(atBH(i + vec2(0, 1)), atBH(i + vec2(1, 1)), u.x), u.y); }
  // optical depth of one band along cam -> wp (dist m, direction rd)
  float atBand(vec4 B, vec3 cam, vec3 rd, float dist) {
    if (B.x <= 0.0) return 0.0;
    float y0 = cam.y, y1 = cam.y + rd.y * dist, dy = y1 - y0, h = B.z;
    // banks: the noise where the ray is nearest the band's centre (two octaves, drifting)
    // [karstv2] continuous across the horizon (the switch at |dy| 0.5 drew a hard line at eye level); [karstv5] softened by the
    // camera's own height off the band too: from 60 m above it the sample leapt from the far end of the ray to the near end
    // within a degree of level, and the banks' noise and heave changed there in a hard bright line across the cliffs
    float k = clamp(0.5 + ((B.y - y0) - 0.5 * dy) * dy / (dy * dy + pow(0.5 * h + 0.5 * abs(B.y - y0), 2.0)), 0.0, 1.0);
    vec2 q = (cam.xz + rd.xz * dist * k + uAtBandW.xy) * uAtBandW.z;
    float n = atBN(q) * 0.65 + atBN(q * 2.7 + 5.3) * 0.35;
    // [karstv2] the band's centre heaves up and down over the land (uAtBandW.w m): no flat cloud floor seen edge-on
    float yc = B.y + uAtBandW.w * (atBN(q * 0.43 + 2.1) * 1.4 + n * 0.6 - 1.0);
    // [karstv5] near-level rays by Simpson's rule (the erf difference over a short rise is all approximation error: the switch
    // at |dy| 0.5 m drew a bright line at eye level across the cliffs); the two agree to 0.1 % at the switch
    float a0 = (y0 - yc) / h, a1 = (y1 - yc) / h, am = 0.5 * (a0 + a1);
    float tau = abs(dy) < 0.3 * h ? B.x * dist * (exp(-a0 * a0) + 4.0 * exp(-am * am) + exp(-a1 * a1)) / 6.0
                                  : B.x * dist * 0.886227 * h / dy * (atErf(a1) - atErf(a0));
    // [karstv7] the first 200 m of every ray are clear of the bands (as if their density there were nil): from inside a band
    // the mountains 300-700 m off were flat fog-colored shapes in front of the clearer far layers (depth turned inside out);
    // now the near ranges keep their rock and forest and the bands lie over the far ones
    tau *= clamp((dist - 200.0) / max(dist, 1.0), 0.0, 1.0);
    return max(tau, 0.0) * mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, B.w);
  }
  vec4 atFog(vec3 wp, vec3 cam) {
    vec3 rd = wp - cam; float dist = length(rd); rd /= max(dist, 1e-3);
    float b = uAtFog.y;
    float ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y;
    float hf = uAtFog.x / b * exp(-(cam.y - uAtFog.z) * b) * (1.0 - exp(-dist * ry * b)) / ry;
    float f = 1.0 - exp(-(max(hf, 0.0) + uAtFog2.x * dist));
    f = min(f, uAtFog.w);
    float s = pow(max(dot(rd, uAtSunDir), 0.0), uAtFog2.y);
    vec3 c = mix(uAtFogCol, uAtSunCol, s * uAtFog2.z * (1.0 - uAtFog2.w));   // w = 1: the sun term is added (shadowed) by the post haze pass
    if (uAtMist.x > 0.0) {   // [atmo] the low mist layer, integrated along the ray like the height fog; laid over it
      float mb = uAtMist.y, hm = uAtMist.x / mb * exp(min(-(cam.y - uAtMist.z) * mb, 30.0)) * (1.0 - exp(min(-dist * ry * mb, 60.0))) / ry;
      float fm = min(1.0 - exp(-max(hm, 0.0)), uAtMist.w);
      vec3 mc = mix(uAtMistCol, uAtSunCol, s * uAtFog2.z * 0.6 * (1.0 - uAtFog2.w));
      c = (c * f + mc * fm) / max(f + fm, 1e-4); f = f + fm - f * fm;
    }
    if (uAtBand.x > 0.0) {   // [karst] the cloud bands, mixed in like the mist
      float tb = atBand(uAtBand, cam, rd, dist) + atBand(uAtBand2, cam, rd, dist), fb = 1.0 - exp(-tb);
      vec3 bc = mix(uAtMistCol, uAtSunCol, s * uAtFog2.z * 0.5 * (1.0 - uAtFog2.w));
      c = (c * f + bc * fb) / max(f + fb, 1e-4); f = f + fb - f * fb;
    }
    if (uAtSky.x > 0.0) {
      if (uAtSkyFar.y > 0.0) f = max(f, smoothstep(uAtSkyFar.x, uAtSkyFar.y, dist));
      float az = atan(rd.x, -rd.z) - uAtSky.y;
      vec2 puv = vec2(fract(az / 6.2831853 + 0.5), 0.5 + (0.03 + uAtSky.z) / 3.14159265);
      puv.x = clamp(puv.x, 0.002, 0.998);
      vec3 sk = pow(textureLod(tAtSky, puv, 0.0).rgb, vec3(2.2)) * 1.6 * uAtSky.w;
      c = mix(c, sk, uAtSky.x * smoothstep(0.15, 0.8, f));
    }
    if (uAtUW.x > 0.0 && wp.y < uAtUW.y + 0.05) {   // [isl-tube] water beyond the tube's glass: clear tropical water, ~30 m to mostly gone,
      // green-cyan close, deep blue far, brighter looking up toward the light and darker with depth
      float wl = max(dist - atUWAir(cam, rd), 0.0), fw = 1.0 - exp(-wl * 0.042);
      vec3 wc = mix(vec3(0.08, 0.38, 0.4), vec3(0.01, 0.1, 0.22), smoothstep(6.0, 55.0, wl)) * (0.38 + 1.05 * smoothstep(-0.65, 0.9, rd.y)) * (0.6 + 0.4 * smoothstep(-28.0, -3.0, wp.y - uAtUW.y));
      c = mix(c, wc, uAtUW.x); f = mix(f, fw, uAtUW.x);
    }
    return vec4(c, f);
  }
`;

// Material-only part: the two extra shadow maps (hardware-filtered depth compare, 4 taps).
const ATMOS_SHADOW_GLSL = /* glsl */`
  #define AT_PCSS 1
  uniform vec4 uAtPcss, uAtPcss2;
  #ifndef DW_FLAT
  #define DW_FLAT(w) (w)
  #endif
  uniform sampler2DShadow tAtFar; uniform mat4 uAtFarMat; uniform vec4 uAtFar; uniform vec4 uAtFarC;
  uniform sampler2DShadow tAtLamp; uniform mat4 uAtLampMat; uniform vec4 uAtLamp;
  float atTap4(sampler2DShadow m, vec3 p, float t) {
    return (texture(m, vec3(p.xy + vec2(-t, -t * 0.4), p.z)) + texture(m, vec3(p.xy + vec2(t * 0.4, -t), p.z))
          + texture(m, vec3(p.xy + vec2(t, t * 0.4), p.z)) + texture(m, vec3(p.xy + vec2(-t * 0.4, t), p.z))) * 0.25;
  }
  // sun shadows beyond the sharp map around the car: soft (texels are ~0.4 m), faded in outside the near box and out at the far edge
  float atFarVis(vec3 wp) {
    if (uAtFar.x < 0.5) return 1.0;
    vec3 p = (uAtFarMat * vec4(wp, 1.0)).xyz;
    vec2 c = abs(p.xy - 0.5), cn = abs(p.xy - uAtFarC.xy);
    float w = smoothstep(uAtFar.y * 0.78, uAtFar.y * 0.98, max(cn.x, cn.y)) * (1.0 - smoothstep(0.43, 0.495, max(c.x, c.y)));
    if (w <= 0.0 || p.z >= 1.0) return 1.0;
    return mix(1.0, atTap4(tAtFar, vec3(p.xy, p.z - uAtFar.w), uAtFar.z * 1.3), w);
  }
  // shadow of the nearest floodlight: only the point light sitting at uAtLamp.xyz is attenuated
  float atLampVis(vec3 lightView, vec3 wp) {
    if (uAtLamp.w <= 0.0) return 1.0;
    vec3 dl = lightView - (viewMatrix * vec4(uAtLamp.xyz, 1.0)).xyz;
    if (dot(dl, dl) > 0.25) return 1.0;
    vec4 sc = uAtLampMat * vec4(wp, 1.0); if (sc.w <= 0.0) return 1.0;
    vec3 p = sc.xyz / sc.w; vec2 c = abs(p.xy - 0.5); float m = max(c.x, c.y);
    if (m >= 0.5 || p.z >= 1.0) return 1.0;
    return mix(1.0, atTap4(tAtLamp, vec3(p.xy, p.z - uAtFarC.w), uAtFarC.z * 1.5), (1.0 - smoothstep(0.38, 0.5, m)) * uAtLamp.w);
  }
`;
// [lightcull] three shades every point and spot light of the scene on every pixel, also the ones that are switched off (pools
// waiting for the car, flashes) or whose reach ends short of the pixel: Volcano Island's 14 and Night City's 16 were half of the
// whole frame. A light that adds nothing here now leaves right after one distance test (getDistanceAttenuation is 0 past the
// light's distance, so the picture is the same) and its shadow lookups and BRDF are skipped.
{ const C = THREE.ShaderChunk, OUT = (n) => `{ vec3 lcV = ${n}.position - geometryPosition; if ( ${n}.color == vec3( 0.0 ) || ( ${n}.distance > 0.0 && dot( lcV, lcV ) >= ${n}.distance * ${n}.distance ) ) { light.direction = vec3( 0.0, 1.0, 0.0 ); light.color = vec3( 0.0 ); light.visible = false; return; } }\n\t\t`;
  let P = C.lights_pars_begin, F = C.lights_fragment_begin;
  for (const n of ['pointLight', 'spotLight']) { const v = `vec3 lVector = ${n}.position - geometryPosition;`; if (P.includes(v)) P = P.replace(v, OUT(n) + v); else console.warn('[lightcull] ' + n + ' info not recognized'); }
  const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  if (F.includes(RE)) F = F.split(RE).join('if ( directLight.visible ) { ' + RE + ' }'); else console.warn('[lightcull] light loop not recognized');
  C.lights_pars_begin = P; C.lights_fragment_begin = F; }

const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= atVis * atUWSun(vAtW);'
).replace(
  'getPointLightInfo( pointLight, geometryPosition, directLight );',
  'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tif ( directLight.visible ) directLight.color *= atLampVis( pointLight.position, vAtW );'
);

// [pr2] PCSS with compare samplers. three's PCF reads the shadow map through a sampler2DShadow (hardware 2x2 compare), so the
// blocker depth cannot be read directly: instead each search tap is compared at a few reference depths short of the receiver
// (0.3 / 2 / 7 / 20 m along the light) and the first one that still sees a blocker brackets how far the blocker is. The
// penumbra then follows the sun's real angular size (env.sunSoft deg, its glare included): crisp where a tire, a post or a
// kerb meets the ground, wide under a tall tree or a building. Lit pixels (no blocker in the search disc) leave after the
// 6 search taps. Only the sun's sharp map (uAtPcss.w = its size); everything else keeps three's 5-tap PCF.
const PCSS_GLSL = /* glsl */`
  #ifdef AT_PCSS
  if (uAtPcss.x > 0.5 && abs(shadowMapSize.x - uAtPcss.w) < 0.5) {
    vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
    float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
    float tpm = uAtPcss.z * shadowMapSize.x, sr = min(20.0 * uAtPcss2.x * tpm, uAtPcss2.z * 1.6) + 1.0;   // search radius (texels): a blocker 20 m up
    float dsum = 0.0, nb = 0.0;
    for (int i = 0; i < 6; i++) {
      vec2 uv = shadowCoord.xy + vogelDiskSample( i, 6, phi + 1.3 ) * sr * texelSize;
      if (texture( shadowMap, vec3( uv, shadowCoord.z ) ) > 0.5) continue;
      float dd = 0.15;
      if (texture( shadowMap, vec3( uv, shadowCoord.z - 0.3 * uAtPcss.y ) ) < 0.5) { dd = 1.0;
        if (texture( shadowMap, vec3( uv, shadowCoord.z - 2.0 * uAtPcss.y ) ) < 0.5) { dd = 4.0;
          if (texture( shadowMap, vec3( uv, shadowCoord.z - 7.0 * uAtPcss.y ) ) < 0.5) { dd = 12.0;
            if (texture( shadowMap, vec3( uv, shadowCoord.z - 20.0 * uAtPcss.y ) ) < 0.5) dd = 28.0; } } }
      dsum += dd; nb += 1.0;
    }
    if (nb < 0.5) shadow = 1.0;
    else {
      float rad = clamp(dsum / nb * uAtPcss2.x * tpm * 0.5, uAtPcss2.y, uAtPcss2.z);
      float acc = 0.0;
      for (int i = 0; i < 12; i++) { if (float(i) >= uAtPcss2.w) break; acc += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, int(uAtPcss2.w), phi ) * rad * texelSize, shadowCoord.z ) ); }
      shadow = acc / uAtPcss2.w;
    }
  } else
  #endif
`;
{ const C = THREE.ShaderChunk, src = C.shadowmap_pars_fragment, g = src.indexOf('float getShadow( sampler2DShadow');
  const i = g < 0 ? -1 : src.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;', g), j = i < 0 ? -1 : src.indexOf(') * 0.2;', i);
  if (i >= 0 && j > i) C.shadowmap_pars_fragment = src.slice(0, i) + PCSS_GLSL + '\t\t\t\t{\n' + src.slice(i, j + 8) + '\n\t\t\t\t}' + src.slice(j + 8);
  else console.warn('[pr2] PCSS: shadow chunk not recognized, plain PCF kept'); }

export function atmosInject(sh) {
  if (sh.fragmentShader.includes('uAtSunDir')) return;     // already injected (chained materials)
  Object.assign(sh.uniforms, ATMOS.uniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAtW;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\n\tvAtW = cameraPosition + mvPosition.xyz * mat3(viewMatrix);');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAtW;\n' + ATMOS_GLSL + ATMOS_SHADOW_GLSL)
    .replace('#include <lights_fragment_begin>', 'float atVis = atSunVis(vAtW);\natVis *= atFarVis(DW_FLAT(vAtW));\n' + LIGHTS)   // keep the first statement verbatim: scatter.js patches it; [ring2] the far map is looked up in THE RING's flat frame (DW_FLAT: ringbend.js defines it when installed, the identity otherwise)
    .replace('#include <fog_fragment>', /* glsl */`
      #ifdef USE_FOG
        vec4 atF = atFog(vAtW, cameraPosition);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, atF.rgb, atF.a);
      #endif
    `);
}

let installed = false;
export function installAtmos() {
  if (installed) return; installed = true;
  THREE.Material.prototype.onBeforeCompile = function (sh) {
    if (this.isShaderMaterial || this.isMeshDepthMaterial || this.isMeshDistanceMaterial || this.isSpriteMaterial || this.isPointsMaterial || this.isLineBasicMaterial) return;
    atmosInject(sh);
  };
}

// Chain helper for materials that set their own onBeforeCompile (keeps atmos + adds more).
export function chainCompile(material, fn, key) {
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); fn.call(this, sh, r); };
  material.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|' + key; };
  material.needsUpdate = true;
  return material;
}

export function setAtmosphere(env) {
  const u = ATMOS.uniforms;
  if (env.sunDir) u.uAtSunDir.value.copy(env.sunDir).normalize();
  if (env.fogSun !== undefined) u.uAtSunCol.value.set(env.fogSun);
  if (env.fogColor !== undefined) u.uAtFogCol.value.set(env.fogColor);
  u.uAtFog.value.set(env.fogDensity ?? 0.00008, env.fogFalloff ?? 0.004, env.fogBase ?? 0, env.fogMax ?? 0.92);
  u.uAtFog2.value.set(env.fogUniform ?? 0.00002, env.fogSunPow ?? 6, env.fogSunAmt ?? 0.55, 0);
  // [atmo] mist: density at its base (1/m, 0 = none), mistFall (1/m), mistBase (m above the lowest point of the road), mistMax, mistColor
  u.uAtMist.value.set(env.mist ?? 0, env.mistFall ?? 0.02, env.mistBase ?? 0, env.mistMax ?? 0.97);
  u.uAtMistCol.value.set(env.mistColor ?? env.fogColor ?? 0xc8d0dc);
  const B = env.bands || [];   // [karst] [[density, centre altitude, half-thickness, noise], ...] (altitudes absolute)
  u.uAtBand.value.set(...(B[0] || [0, 0, 1, 0])); u.uAtBand2.value.set(...(B[1] || [0, 0, 1, 0])); u.uAtBandW.value.z = env.bandScale ?? 0.0016; u.uAtBandW.value.w = env.bandWarp ?? 0;   // [karstv2] bandWarp: the bands' heave (m)
  u.uAtSky.value.x = 0;
  if (u.uAtSkyFar) u.uAtSkyFar.value.set(...(env.fogSkyFar || [0, 0]));
}

// [sak] The sky photo's horizon as a 512 x 1 strip: each column the mean of the photo 0.3-3.5 deg above its horizon, blurred
// round the circle (sigma ~4 deg), hot columns (the sun's own) clamped to 1.6x the strip's mean, the photo's saturation grade
// baked in. Used as the far fog colour (tAtSky) and the sky's horizon haze: no streaks per azimuth, no line at the horizon.
export function horizonStrip(pano, lift = 0, sat = 1) {
  const img = pano && pano.image; if (!img || !img.width) return null;
  const W = 512, H = 48, c = document.createElement('canvas'); c.width = W; c.height = H;
  const v = (e) => 0.5 + (e + lift) / Math.PI, e0 = 0.3 * Math.PI / 180, e1 = 3.5 * Math.PI / 180;   // texture v (0 = bottom row)
  const y0 = (1 - v(e1)) * img.height, y1 = (1 - v(e0)) * img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, y0, img.width, Math.max(1, y1 - y0), 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data, col = new Float32Array(W * 3), lin = (x) => Math.pow(x / 255, 2.2);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) for (let k = 0; k < 3; k++) col[x * 3 + k] += lin(px[(y * W + x) * 4 + k]) / H;
  let mean = 0; for (let x = 0; x < W; x++) mean += (col[x * 3] * 0.2126 + col[x * 3 + 1] * 0.7152 + col[x * 3 + 2] * 0.0722) / W;
  for (let x = 0; x < W; x++) { const l = col[x * 3] * 0.2126 + col[x * 3 + 1] * 0.7152 + col[x * 3 + 2] * 0.0722, k = l > mean * 1.6 ? mean * 1.6 / l : 1; for (let j = 0; j < 3; j++) col[x * 3 + j] *= k; }
  const out = new Float32Array(W * 3), sg = 6, R = sg * 3;
  for (let x = 0; x < W; x++) { let ws = 0; for (let d = -R; d <= R; d++) { const w = Math.exp(-d * d / (2 * sg * sg)), xx = (x + d + W) % W; ws += w; for (let j = 0; j < 3; j++) out[x * 3 + j] += col[xx * 3 + j] * w; } for (let j = 0; j < 3; j++) out[x * 3 + j] /= ws; }
  const data = new Uint8Array(W * 4);
  for (let x = 0; x < W; x++) { const l = out[x * 3] * 0.2126 + out[x * 3 + 1] * 0.7152 + out[x * 3 + 2] * 0.0722; for (let j = 0; j < 3; j++) data[x * 4 + j] = Math.round(255 * Math.pow(Math.max(0, Math.min(1, l + (out[x * 3 + j] - l) * sat)), 1 / 2.2)); data[x * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, W, 1); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}
