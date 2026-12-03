import * as THREE from 'three';

// GPU procedural texture generator. Renders tileable albedo/height maps with shaders,
// then derives normal maps. All textures are seamless (periodic noise).

const COMMON = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uSeed;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031 + uSeed*0.137); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + uSeed*0.071); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
// periodic value noise, period P (in cells)
float vnoise(vec2 x, float P){
  vec2 i = floor(x), f = fract(x); vec2 u = f*f*(3.0-2.0*f);
  float a = hash12(mod(i, P)), b = hash12(mod(i+vec2(1,0), P)), c = hash12(mod(i+vec2(0,1), P)), d = hash12(mod(i+vec2(1,1), P));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float fbm(vec2 x, float P, int oct){ float s=0.0, a=0.5, n=0.0; for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*vnoise(x,P); n+=a; x*=2.0; P*=2.0; a*=0.5; } return s/n; }
float ridged(vec2 x, float P, int oct){ float s=0.0, a=0.5, n=0.0; for(int i=0;i<8;i++){ if(i>=oct) break; float v = 1.0-abs(vnoise(x,P)*2.0-1.0); s+=a*v*v; n+=a; x*=2.0; P*=2.0; a*=0.5; } return s/n; }
// periodic voronoi: returns (F1, F2, cell id)
vec3 voronoi(vec2 x, float P){
  vec2 n = floor(x), f = fract(x); float f1 = 8.0, f2 = 8.0; float id = 0.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g = vec2(float(i), float(j));
    vec2 o = hash22(mod(n+g, P));
    vec2 r = g + o - f; float d = dot(r,r);
    if(d < f1){ f2 = f1; f1 = d; id = hash12(mod(n+g,P)); } else if(d < f2) f2 = d;
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}
`;

// Each generator writes: rgb = albedo (grayscale-ish, mean ~0.75), a = height
const GEN = {
  rock: /* glsl */`
    void main(){
      vec2 p = vUv;
      vec2 w = vec2(fbm(p*3.0, 3.0, 5), fbm(p*3.0+7.3, 3.0, 5));
      float h = ridged(p*2.0 + w*0.6, 2.0, 7);
      float h2 = fbm(p*8.0 + w, 8.0, 5);
      vec3 v = voronoi(p*5.0 + w*1.2, 5.0);
      float crackMask = smoothstep(0.45, 0.7, fbm(p*4.0+3.1, 4.0, 3));
      float crack = 1.0 - (1.0 - smoothstep(0.0, 0.025, v.y - v.x)) * crackMask;
      float strata = sin((p.y + w.x*0.3) * 6.2831 * 6.0) * 0.5 + 0.5;
      strata = smoothstep(0.2, 0.8, strata);
      float grain = fbm(p*96.0, 96.0, 3);
      float height = h*0.55 + h2*0.25 + strata*0.08 + grain*0.12 - (1.0-crack)*0.25;
      float alb = 0.5 + h*0.28 + h2*0.2 + grain*0.12 + (v.z-0.5)*0.06;
      alb *= mix(0.72, 1.0, crack);
      alb *= 0.92 + strata*0.1;
      vec3 col = vec3(alb) * mix(vec3(1.03, 1.0, 0.96), vec3(0.96, 0.99, 1.03), h2);
      gl_FragColor = vec4(col, clamp(height,0.0,1.0));
    }`,
  cliff: /* glsl */`
    void main(){
      vec2 p = vUv;
      vec2 w = vec2(fbm(p*4.0, 4.0, 4), fbm(p*4.0+5.2, 4.0, 4)) - 0.5;
      // bedding planes: horizontal beds of uneven thickness, broken into blocks by vertical joints
      float yb = p.y*12.0 + w.x*1.1 + (fbm(p*vec2(3.0, 24.0), 3.0, 3) - 0.5)*0.5;
      float id = mod(floor(yb), 12.0); float fy = fract(yb);
      float thick = 0.55 + 0.45*hash12(vec2(id, 1.7));
      float bed = smoothstep(0.0, 0.06, fy) * smoothstep(1.0, 0.9, fy);
      float thin = step(0.5, hash12(vec2(id, 9.1))) * (1.0 - smoothstep(0.0, 0.03, abs(fy - 0.5*thick)));
      float xb = p.x*5.0 + hash12(vec2(id, 3.0))*7.0 + w.y*0.9;
      float jx = fract(xb); float bid = hash12(vec2(mod(floor(xb), 5.0), id));
      float joint = smoothstep(0.0, 0.03, jx) * smoothstep(1.0, 0.97, jx);
      vec3 v = voronoi(p*14.0 + w*2.0, 14.0);
      float crack = smoothstep(0.0, 0.035, v.y - v.x);
      float crackMask = smoothstep(0.4, 0.7, fbm(p*5.0+3.1, 5.0, 3));
      float pit = fbm(p*48.0, 48.0, 3);
      float grain = fbm(p*128.0, 128.0, 2);
      float rough = fbm(p*10.0 + w, 10.0, 5);
      float height = 0.5 + (bid - 0.5)*0.22 + rough*0.3 + grain*0.08 - (1.0 - bed)*0.35 - (1.0 - joint)*0.3 - (1.0 - crack)*crackMask*0.2 - thin*0.12;
      float alb = 0.74 + (bid - 0.5)*0.14 + (hash12(vec2(id, 5.5)) - 0.5)*0.12 + (rough - 0.5)*0.22 + (grain - 0.5)*0.1 - smoothstep(0.62, 0.8, pit)*0.1;
      alb *= mix(0.6, 1.0, bed) * mix(0.68, 1.0, joint) * mix(0.8, 1.0, mix(1.0, crack, crackMask)) * (1.0 - thin*0.18);
      vec3 col = vec3(alb) * mix(vec3(1.03, 1.0, 0.95), vec3(0.96, 0.99, 1.04), rough);
      gl_FragColor = vec4(col, clamp(height, 0.0, 1.0));
    }`,
  ground: /* glsl */`
    void main(){
      vec2 p = vUv;
      float big = fbm(p*3.0, 3.0, 4);
      float mid = fbm(p*16.0, 16.0, 4);
      vec3 v = voronoi(p*24.0, 24.0);
      float pebble = smoothstep(0.42, 0.18, v.x) * step(0.55, v.z);
      float grain = hash12(floor(p*1024.0));
      float height = big*0.35 + mid*0.35 + pebble*0.35 + grain*0.06;
      float alb = 0.62 + mid*0.3 + big*0.15 + pebble*0.12*(v.z-0.4) + (grain-0.5)*0.08;
      gl_FragColor = vec4(vec3(alb), clamp(height,0.0,1.0));
    }`,
  masonry: /* glsl */`
    void main(){
      // weathered ashlar: irregular courses, worn edges, staining
      vec2 uv = vUv;
      float rows = 6.0;
      float ry = uv.y * rows;
      float row = floor(ry);
      float rh = hash12(vec2(row, 1.0));
      float cols = 3.0 + floor(rh * 2.0);
      vec2 p = vec2(uv.x * cols + hash12(vec2(row, 7.0)), ry);
      vec2 cell = floor(p); vec2 f = fract(p);
      float id = hash12(vec2(mod(cell.x, cols), row) + 13.0);
      float wob = (fbm(uv*20.0, 20.0, 3)-0.5)*0.06;
      vec2 e = min(f, 1.0-f) * vec2(1.0/cols*rows*0.5, 1.0) + wob;
      float edge = min(e.x, e.y);
      float mortar = smoothstep(0.0, 0.03, edge);
      float bevel = smoothstep(0.0, 0.12, edge);
      float wear = fbm(uv*10.0, 10.0, 5);
      float pits = smoothstep(0.6, 0.75, fbm(uv*40.0 + id*3.0, 40.0, 3));
      float stain = smoothstep(0.35, 0.8, fbm(vec2(uv.x*6.0, uv.y*1.5), 6.0, 4)) ;
      float height = mortar*(0.45 + bevel*0.35 + wear*0.2) - pits*0.15;
      float alb = (0.72 + (id-0.5)*0.26 + (wear-0.5)*0.25) * mix(0.62, 1.0, mortar) * (1.0 - pits*0.2) * (1.0 - stain*0.25);
      vec3 col = vec3(alb) * mix(vec3(1.0), vec3(1.06, 1.0, 0.9), id) * mix(vec3(1.0), vec3(0.9, 0.95, 0.85), stain);
      gl_FragColor = vec4(col, clamp(height,0.0,1.0));
    }`,
  metal: /* glsl */`
    void main(){
      vec2 p = vUv * 4.0;
      vec2 cell = floor(p); vec2 f = fract(p);
      float id = hash12(mod(cell,4.0));
      if (id > 0.5) { f = fract(p*vec2(1.0,2.0)); }
      vec2 e = min(f, 1.0-f);
      float seam = smoothstep(0.0, 0.02, min(e.x, e.y));
      vec2 rv = abs(f - vec2(0.06)); float rivet = 1.0 - smoothstep(0.012, 0.02, length(f - vec2(0.05)));
      float brushed = fbm(vec2(vUv.x*256.0, vUv.y*8.0), 256.0, 2);
      float grime = fbm(vUv*6.0, 6.0, 5);
      float height = seam*0.6 + rivet*0.3 + brushed*0.05;
      float alb = (0.6 + id*0.15 + brushed*0.12) * mix(0.35, 1.0, seam) * (0.8 + grime*0.3);
      gl_FragColor = vec4(vec3(alb), clamp(height,0.0,1.0));
    }`,
  snow: /* glsl */`
    void main(){
      vec2 p = vUv;
      float drift = fbm(p*4.0 + fbm(p*2.0,2.0,3)*0.6, 4.0, 5);
      float sparkle = step(0.997, hash12(floor(p*900.0)));
      float height = drift*0.8 + fbm(p*40.0,40.0,3)*0.2;
      float alb = 0.9 + drift*0.1 + sparkle*0.4;
      gl_FragColor = vec4(vec3(alb), height);
    }`,
  sand: /* glsl */`
    void main(){
      vec2 p = vUv;
      float warp = fbm(p*3.0, 3.0, 3);
      float ripple = sin((p.x*0.6 + p.y + warp*0.35) * 6.2831 * 22.0)*0.5+0.5;
      float grain = hash12(floor(p*1024.0));
      float height = ripple*0.5 + warp*0.4 + grain*0.05;
      float alb = 0.78 + ripple*0.1 + warp*0.12 + (grain-0.5)*0.1;
      gl_FragColor = vec4(vec3(alb), height);
    }`,
};

const NORMAL_FS = /* glsl */`
precision highp float;
varying vec2 vUv; uniform sampler2D uH; uniform float uStrength; uniform float uTexel;
float H(vec2 o){ return texture2D(uH, fract(vUv + o)).a; }
void main(){
  float t = uTexel;
  float tl = H(vec2(-t, t)), l = H(vec2(-t,0.0)), bl = H(vec2(-t,-t));
  float tp = H(vec2(0.0, t)), b = H(vec2(0.0,-t));
  float tr = H(vec2(t, t)), r = H(vec2(t,0.0)), br = H(vec2(t,-t));
  float dx = (tr + 2.0*r + br) - (tl + 2.0*l + bl);
  float dy = (tl + 2.0*tp + tr) - (bl + 2.0*b + br);
  vec3 n = normalize(vec3(-dx*uStrength, -dy*uStrength, 1.0));
  gl_FragColor = vec4(n*0.5+0.5, 1.0);
}`;

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const cache = {};
let _renderer = null;
const external = {}; // name -> HTMLImageElement (optional AI-made textures in public/textures/<name>.jpg|png)

function loadImage(url) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img.naturalWidth > 0 ? img : null);
    img.onerror = () => res(null);
    img.src = url;
  });
}
// Try to load optional hand-made / AI-made textures. Missing files are ignored.
export async function preloadExternalTextures() {
  const names = Object.keys(GEN);
  await Promise.all(names.map(async (n) => {
    for (const ext of ['jpg', 'png', 'webp']) {
      const img = await loadImage(`./textures/${n}.${ext}`);
      if (img) { external[n] = img; break; }
    }
  }));
  return Object.keys(external);
}

// Converts a photo texture to a detail map: albedo normalised around 0.75 (keeps a little chroma), alpha = height
const EXT_FS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uImg; uniform vec3 uMean;
void main(){
  // seam removal: cross-fade with a half-offset copy near the edges
  vec2 e = min(vUv, 1.0 - vUv);
  float w = smoothstep(0.0, 0.18, min(e.x, e.y));
  vec3 c = mix(texture2D(uImg, fract(vUv + 0.5)).rgb, texture2D(uImg, vUv).rgb, w);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float ml = dot(uMean, vec3(0.299, 0.587, 0.114));
  vec3 detail = mix(vec3(l), c, 0.35) / max(ml, 0.05) * 0.75;
  gl_FragColor = vec4(detail, clamp(l / max(ml, 0.05) * 0.5, 0.0, 1.0));
}`;
function meanColor(img) {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gg = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4 * 255; return new THREE.Vector3(r / n, gg / n, b / n);
}
export function initTexgen(renderer) { _renderer = renderer; }

function rt(size) {
  const t = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    generateMipmaps: true, depthBuffer: false,
  });
  t.texture.anisotropy = 8;
  return t;
}

// returns { map, normal } (THREE.Texture); size defaults to 1024
export function getTexture(name, size = 1024, strength = 6) {
  const key = name + size;
  if (cache[key]) return cache[key];
  const r = _renderer;
  const scene = new THREE.Scene();
  const cam = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  scene.add(quad);
  const albedoRT = rt(size);
  if (external[name]) {
    const it = new THREE.Texture(external[name]); it.needsUpdate = true; it.wrapS = it.wrapT = THREE.RepeatWrapping;
    quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: EXT_FS, uniforms: { uImg: { value: it }, uMean: { value: meanColor(external[name]) } } });
  } else {
    quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + GEN[name], uniforms: { uSeed: { value: name.length * 3.1 } } });
  }
  const prev = r.getRenderTarget();
  const prevTM = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
  r.setRenderTarget(albedoRT); r.render(scene, cam);
  const normalRT = rt(size);
  quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: NORMAL_FS, uniforms: { uH: { value: albedoRT.texture }, uStrength: { value: strength }, uTexel: { value: 1 / size } } });
  r.setRenderTarget(normalRT); r.render(scene, cam);
  r.setRenderTarget(prev); r.toneMapping = prevTM;
  albedoRT.texture.colorSpace = THREE.NoColorSpace; // treated as linear multiplier
  cache[key] = { map: albedoRT.texture, normal: normalRT.texture };
  return cache[key];
}
