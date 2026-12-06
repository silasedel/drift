// [ring2] THE RING is driven on the inside of a rotating ring station. Physics, the road, collisions and the dressing all live
// in a FLAT "unrolled" frame (x runs along the circumference, period L = 2 pi R), so the car handles exactly as on every other
// map; only the drawing is bent onto the cylinder, in the vertex shaders, around the camera:
//   theta = wrap(x - cx) / R,  r = R - (y - y0),  x' = cx + r sin(theta),  y' = y0 + R - r cos(theta),  z' = z
// The ground near the camera is (almost) untouched, the floor curves up ahead and behind and closes overhead 2R up. The bend
// is periodic in x (period 2 pi R), so the lap's end, which lies one circumference further along x than its start, is drawn
// exactly on top of it.
//
// How it reaches every shader:
//  - built-in materials (and three's own shadow depth materials): the shared chunks are patched once, at import, before any
//    program exists. Everything is gated on the dwBend uniform (w = 0: off), so other maps draw exactly as before.
//      project_vertex       : the view-space position is bent (dwBendView)
//      worldpos_vertex      : the world position used for shadow lookups and env maps is bent too
//      defaultnormal_vertex : normals (and tangents) turn with the floor
//      lights_pars_begin    : the sun and the hemisphere light keep their LOCAL direction everywhere round the ring (each
//                             fragment sees them turned by its own theta), so the far side is lit like the ground at the car
//      envmap_physical_pars : the same for the image-based light
//  - ShaderMaterials (smoke, skids, exhaust, beams ...): patchScene() rewrites `gl_Position = projectionMatrix * X;` into
//    `gl_Position = projectionMatrix * dwBendView(X);` (anything marked userData.noBend, and the sky, is left alone)
//  - frustum culling: three tests bounding spheres in the flat frame; with the bend on, the sphere centre is bent first.
import * as THREE from 'three';

// x: flat x of the bend centre (the camera), y: floor height y0, z: ring radius R, w: 1 = on
export const BEND = { x: 0, y: 0, z: 1200, w: 0 };
const U = { value: BEND };   // a plain object (not a Vector4): UniformsUtils.clone() keeps it by reference, so one write reaches every program

const GLSL = /* glsl */`
uniform vec4 dwBend;
varying float vDwTh;
float dwTheta( float x ) { float L = 6.28318530718 * dwBend.z, d = x - dwBend.x; d -= L * floor( d / L + 0.5 ); return d / dwBend.z; }
vec3 dwBendW( vec3 p ) {
  if ( dwBend.w < 0.5 ) return p;
  float th = dwTheta( p.x ), r = dwBend.z - ( p.y - dwBend.y );
  return vec3( dwBend.x + r * sin( th ), dwBend.y + dwBend.z - r * cos( th ), p.z );
}
vec4 dwBendView( vec4 mv ) {
  if ( dwBend.w < 0.5 ) return mv;
  vec3 w = ( mv.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );
  return vec4( ( viewMatrix * vec4( dwBendW( w ), 1.0 ) ).xyz, 1.0 );
}
// [ring2] (r4) drawn -> flat: the inverse of dwBendW (the shadow maps are rendered and looked up in the flat frame)
vec3 dwUnbendW( vec3 w ) {
  if ( dwBend.w < 0.5 ) return w;
  float dx = w.x - dwBend.x, dy = ( dwBend.y + dwBend.z ) - w.y;
  return vec3( dwBend.x + atan( dx, dy ) * dwBend.z, dwBend.y + dwBend.z - length( vec2( dx, dy ) ), w.z );
}
vec3 dwRotW( vec3 v, float th ) { float c = cos( th ), s = sin( th ); return vec3( c * v.x - s * v.y, s * v.x + c * v.y, v.z ); }
vec3 dwRotV( vec3 v, float th ) { return mat3( viewMatrix ) * dwRotW( v * mat3( viewMatrix ), th ); }
`;

let installed = false;
function install() {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk;
  C.common = C.common + '\n' + GLSL + (typeof location !== 'undefined' && /[?&]bentshadow\b/.test(location.search) ? '' : '\n#define DW_FLAT(w) dwUnbendW(w)\n');
  C.project_vertex = C.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;',
    'mvPosition = modelViewMatrix * mvPosition;\nvDwTh = 0.0;\nif ( dwBend.w > 0.5 ) { vDwTh = dwTheta( ( ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix ) ).x ); mvPosition = dwBendView( mvPosition ); }');
  C.worldpos_vertex = C.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;', 'worldPosition = modelMatrix * worldPosition;\n\tworldPosition.xyz = dwBendW( worldPosition.xyz );');
  // [ring2] (r4) shadows in the FLAT frame. Bent round the camera, the casters and the floor moved (sank and turned) a little
  // every frame as the camera went along, so the shadow map's texels swam and the shadows on the ground flickered back and
  // forth, however the shadow camera was snapped. The flat world does not move: the shadow passes render it unbent (the
  // map's render is wrapped in dress_ring.js), and every receiver looks its shadow up at its flat position, its normal
  // offset turned back into the flat frame. The sun keeps one local direction all round (lights_pars_begin below), which is
  // exactly a flat world under a fixed sun: the shadows agree with the lighting, and the texel snapping holds them still.
  const bentShadows = typeof location !== 'undefined' && /[?&]bentshadow\b/.test(location.search);   // ?bentshadow: the old way, to compare
  if (!bentShadows) C.shadowmap_vertex = C.shadowmap_vertex
    .replace('vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );', 'vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );\n\t\tif ( dwBend.w > 0.5 ) shadowWorldNormal = dwRotW( shadowWorldNormal, - vDwTh );')
    .split('worldPosition + vec4( shadowWorldNormal').join('vec4( dwUnbendW( worldPosition.xyz ), 1.0 ) + vec4( shadowWorldNormal')
    .replace('shadowWorldPosition = worldPosition;', 'shadowWorldPosition = vec4( dwUnbendW( worldPosition.xyz ), 1.0 );')
    .replace('vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );', 'vSunShadowWorldPosition = vec4( dwUnbendW( worldPosition.xyz ), - mvPosition.z );');
  C.defaultnormal_vertex = C.defaultnormal_vertex + `
if ( dwBend.w > 0.5 ) {
  vec4 dwP = vec4( position, 1.0 );
  #ifdef USE_BATCHING
    dwP = batchingMatrix * dwP;
  #endif
  #ifdef USE_INSTANCING
    dwP = instanceMatrix * dwP;
  #endif
  float dwT = dwTheta( ( modelMatrix * dwP ).x );
  transformedNormal = dwRotV( transformedNormal, dwT );
  #ifdef USE_TANGENT
    transformedTangent = dwRotV( transformedTangent, dwT );
  #endif
}`;
  C.lights_pars_begin = C.lights_pars_begin
    .replace('light.direction = directionalLight.direction;', 'light.direction = dwBend.w > 0.5 ? dwRotV( directionalLight.direction, vDwTh ) : directionalLight.direction;')
    .replace('float dotNL = dot( normal, hemiLight.direction );', 'float dotNL = dot( normal, dwBend.w > 0.5 ? dwRotV( hemiLight.direction, vDwTh ) : hemiLight.direction );');
  C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment
    .replace('vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );', 'vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );\n\t\t\tif ( dwBend.w > 0.5 ) worldNormal = dwRotW( worldNormal, - vDwTh );')
    .replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );\n\t\t\tif ( dwBend.w > 0.5 ) reflectVec = dwRotW( reflectVec, - vDwTh );');
  for (const k in THREE.ShaderLib) { const S = THREE.ShaderLib[k]; if (S && S.uniforms) S.uniforms.dwBend = U; }
  // frustum culling: bend the bounding sphere's centre (huge spheres always pass)
  const _s = new THREE.Sphere(), F = THREE.Frustum.prototype, oObj = F.intersectsObject, oSpr = F.intersectsSprite;
  F.intersectsObject = function (object) {
    if (BEND.w < 0.5) return oObj.call(this, object);
    if (object.boundingSphere !== undefined) { if (object.boundingSphere === null) object.computeBoundingSphere(); _s.copy(object.boundingSphere).applyMatrix4(object.matrixWorld); }
    else { const g = object.geometry; if (g.boundingSphere === null) g.computeBoundingSphere(); _s.copy(g.boundingSphere).applyMatrix4(object.matrixWorld); }
    return bendSphere(_s) ? true : this.intersectsSphere(_s);
  };
  F.intersectsSprite = function (sprite) {
    if (BEND.w < 0.5) return oSpr.call(this, sprite);
    _s.center.set(0, 0, 0); _s.radius = 0.7071067811865476 * Math.max(sprite.scale.x, sprite.scale.y) + 0.5; _s.applyMatrix4(sprite.matrixWorld);
    return bendSphere(_s) ? true : this.intersectsSphere(_s);
  };
}
// bends a sphere in place; true = too big to tell (draw it)
function bendSphere(s) {
  const R = BEND.z; if (s.radius > R * 0.6) return true;
  const c = s.center; bendPoint(c, c); s.radius += 1; return false;
}
const TAU = Math.PI * 2;
export function theta(x) { const R = BEND.z, L = TAU * R; let d = x - BEND.x; d -= L * Math.floor(d / L + 0.5); return d / R; }
// flat → drawn position (CPU twin of dwBendW)
export function bendPoint(p, out = new THREE.Vector3()) {
  if (BEND.w < 0.5) return out.copy(p);
  const th = theta(p.x), r = BEND.z - (p.y - BEND.y), z = p.z;
  return out.set(BEND.x + r * Math.sin(th), BEND.y + BEND.z - r * Math.cos(th), z);
}
install();

// ShaderMaterials: bend their final projection. Returns true if the material was changed.
const VIEW_RE = /gl_Position\s*=\s*projectionMatrix\s*\*\s*([^;]+);/g;
export function patchMaterial(m) {
  if (!m || !m.isShaderMaterial || m.isRawShaderMaterial || m._dwBend || (m.userData && m.userData.noBend)) return false;
  m._dwBend = true;
  const vs = m.vertexShader || '';
  if (!VIEW_RE.test(vs)) return false; VIEW_RE.lastIndex = 0;
  let out = vs.replace(VIEW_RE, 'gl_Position = projectionMatrix * dwBendView( vec4( $1 ) );');
  if (!vs.includes('#include <common>')) out = GLSL.replace('varying float vDwTh;', '') + '\n' + out;
  m.vertexShader = out; m.uniforms = m.uniforms || {}; m.uniforms.dwBend = U; m.needsUpdate = true;
  return true;
}
export function patchScene(root) {
  let n = 0;
  root.traverse((o) => {
    if (o.userData && o.userData.noBend) return;
    for (const k of ['material', 'customDepthMaterial', 'customDistanceMaterial']) {
      const m = o[k]; if (!m) continue;
      for (const mm of Array.isArray(m) ? m : [m]) if (patchMaterial(mm)) n++;
    }
  });
  return n;
}
export function setBend(on, R, y0) { BEND.w = on ? 1 : 0; if (R) BEND.z = R; if (y0 !== undefined) BEND.y = y0; }
