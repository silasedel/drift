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
    // [atmo] far fog takes the sky photo's own horizon colour in each direction (no hard seam where the land or sea meets
    // the photo): the panorama, and amount, its rotation (rad), its lift (rad), gain; amount 0 = off (level.update keeps it in step)
    tAtSky: { value: null }, uAtSky: { value: new THREE.Vector4(0, 0, 0, 1) },
    tAtShadow: { value: null },
    uAtMap: { value: new THREE.Vector4(0, 0, 1, 1) },        // origin x, origin z, 1/size x, 1/size z
    uAtShadow: { value: new THREE.Vector4(0, 0, 4, 0) },     // enabled, base altitude, softness, strength floor
    // second, wide sun shadow map (trees and props 80-400 m out) and one floodlight shadow map: rendered by level.js, materials only
    tAtFar: { value: null }, uAtFarMat: { value: new THREE.Matrix4() },
    uAtFar: { value: new THREE.Vector4(0, 0.1, 0.0005, 0.0006) },   // on, near shadow box half size (far-map uv), texel (uv), depth bias
    uAtFarC: { value: new THREE.Vector4(0.5, 0.5, 0.001, 0.003) },  // near box centre (far-map uv), lamp map texel (uv), lamp depth bias
    tAtLamp: { value: null }, uAtLampMat: { value: new THREE.Matrix4() },
    uAtLamp: { value: new THREE.Vector4(0, 0, 0, 0) },       // world position of the point light whose shadow tAtLamp holds, strength (0 = off)
  },
};

// Shared GLSL (also used by custom ShaderMaterials such as water). Needs `cameraPosition`.
export const ATMOS_GLSL = /* glsl */`
  uniform vec3 uAtSunDir; uniform vec3 uAtSunCol; uniform vec3 uAtFogCol;
  uniform vec4 uAtFog; uniform vec4 uAtFog2; uniform vec4 uAtMist; uniform vec3 uAtMistCol; uniform sampler2D tAtSky; uniform vec4 uAtSky; uniform sampler2D tAtShadow; uniform vec4 uAtMap; uniform vec4 uAtShadow;
  float atSunVis(vec3 wp) {
    if (uAtShadow.x < 0.5) return 1.0;
    vec2 uv = (wp.xz - uAtMap.xy) * uAtMap.zw;
    float S = texture2D(tAtShadow, uv).r + uAtShadow.y;
    float edge = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    float v = smoothstep(S - uAtShadow.z, S + uAtShadow.z * 1.6, wp.y);
    return mix(1.0, v, edge);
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
    if (uAtSky.x > 0.0) {
      float az = atan(rd.x, -rd.z) - uAtSky.y;
      vec2 puv = vec2(fract(az / 6.2831853 + 0.5), 0.5 + (0.03 + uAtSky.z) / 3.14159265);
      puv.x = clamp(puv.x, 0.002, 0.998);
      vec3 sk = pow(textureLod(tAtSky, puv, 0.0).rgb, vec3(2.2)) * 1.6 * uAtSky.w;
      c = mix(c, sk, uAtSky.x * smoothstep(0.15, 0.8, f));
    }
    return vec4(c, f);
  }
`;

// Material-only part: the two extra shadow maps (hardware-filtered depth compare, 4 taps).
const ATMOS_SHADOW_GLSL = /* glsl */`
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
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= atVis;'
).replace(
  'getPointLightInfo( pointLight, geometryPosition, directLight );',
  'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= atLampVis( pointLight.position, vAtW );'
);

export function atmosInject(sh) {
  if (sh.fragmentShader.includes('uAtSunDir')) return;     // already injected (chained materials)
  Object.assign(sh.uniforms, ATMOS.uniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAtW;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\n\tvAtW = cameraPosition + mvPosition.xyz * mat3(viewMatrix);');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAtW;\n' + ATMOS_GLSL + ATMOS_SHADOW_GLSL)
    .replace('#include <lights_fragment_begin>', 'float atVis = atSunVis(vAtW);\natVis *= atFarVis(vAtW);\n' + LIGHTS)   // keep the first statement verbatim: scatter.js patches it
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
  u.uAtSky.value.x = 0;
}
