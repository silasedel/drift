import{Dr as e,Ft as t,Hn as n,Hr as r,Ir as i,Jt as a,Lr as o,Or as s,P as c,Qt as l,Rr as u,Tt as d,Xn as f,ar as p,ct as m,ft as h,nt as g,or as _,st as v,w as y,wt as b}from"./noise-B-5XqL9p.js";import{A as x,K as S,j as C}from"./remote-CTLw29_p.js";import{a as w,i as T,t as E}from"./stage-BMBsGq8j.js";var D=Math.PI*2,O=2048,k=2047,A=O/D,j=512,M=new Float32Array(O);for(let e=0;e<O;e++)M[e]=Math.sin((e+.5)/A);var N=4,P=2,F=256,I=1.6,L=20,R=2048,z=512,B=6,V=8,H=[2,1/1.1,.5],U=[65535,32767,16383],W=null;function G(){if(W)return W;let e=new Uint8Array(221184),t=e=>{let t=e*0x9e3779b1>>>0;return()=>(t=Math.imul(t^t>>>15,0x85ebca77)+0x9e3779b9>>>0,(t>>>8)/16777216)},r=(e,n)=>{let r=t(n),i=new Float32Array(e*e*e);for(let e=0;e<i.length;e++)i[e]=r();return i},i=(e,t,n,r,i)=>{let a=Math.floor(n),o=Math.floor(r),s=Math.floor(i),c=n-a,l=r-o,u=i-s;c=c*c*(3-2*c),l=l*l*(3-2*l),u=u*u*(3-2*u);let d=a%t,f=(d+1)%t,p=o%t,m=(p+1)%t,h=s%t,g=(h+1)%t,_=(n,r,i)=>e[(i*t+r)*t+n],v=_(d,p,h)+(_(f,p,h)-_(d,p,h))*c,y=_(d,m,h)+(_(f,m,h)-_(d,m,h))*c,b=_(d,p,g)+(_(f,p,g)-_(d,p,g))*c,x=_(d,m,g)+(_(f,m,g)-_(d,m,g))*c,S=v+(y-v)*l;return S+(b+(x-b)*l-S)*u},a=(e,n)=>{let r=t(n),i=new Float32Array(e*e*e*3);for(let e=0;e<i.length;e++)i[e]=r();let a=new Float32Array(110592),o=e/48,s=0;for(let t=0;t<48;t++)for(let n=0;n<48;n++)for(let r=0;r<48;r++){let c=(r+.5)*o,l=(n+.5)*o,u=(t+.5)*o,d=Math.floor(c),f=Math.floor(l),p=Math.floor(u),m=9;for(let t=-1;t<=1;t++)for(let n=-1;n<=1;n++)for(let r=-1;r<=1;r++){let a=d+r,o=f+n,s=p+t,h=(((s+e)%e*e+(o+e)%e)*e+(a+e)%e)*3,g=a+i[h]-c,_=o+i[h+1]-l,v=s+i[h+2]-u,y=g*g+_*_+v*v;y<m&&(m=y)}a[s++]=Math.max(0,1-Math.sqrt(m))}return a},o=a(3,1),l=a(6,2),u=a(12,3),d=a(24,4),p=r(4,21),m=r(8,22),h=0,g=0;for(let t=0;t<48;t++)for(let n=0;n<48;n++)for(let r=0;r<48;r++,g++){let a=i(p,4,r/48*4,n/48*4,t/48*4)*.65+i(m,8,r/48*8,n/48*8,t/48*8)*.35,s=o[g]*.5+l[g]*.32+u[g]*.18;s=s*.78+a*.3;let c=l[g]*.42+u[g]*.36+d[g]*.22;s=(s-.46)*2.3+.5,c=(c-.36)*2.3+.5,e[h++]=Math.max(0,Math.min(255,Math.round(s*255))),e[h++]=Math.max(0,Math.min(255,Math.round(c*255)))}let _=new c(e,48,48,48);return _.format=n,_.type=s,_.minFilter=_.magFilter=b,_.wrapS=_.wrapT=_.wrapR=f,_.unpackAlignment=1,_.needsUpdate=!0,W=_}var K=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,q=`
precision highp float;
varying vec2 vUv;
uniform vec2 uGrid;
vec3 hash33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float worley(vec3 p){
  vec3 ip = floor(p), fp = fract(p); float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + hash33(ip + g) - fp; d = min(d, dot(r, r));
  }
  return sqrt(d);
}
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5*(b-a)/k, 0.0, 1.0); return mix(b, a, h) - k*h*(1.0-h); }
vec3 bc[5]; float br[5];
float density(vec3 p, vec3 off){
  vec3 q = p + 0.26 * (vec3(vnoise(p*2.1 + off), vnoise(p*2.1 + off + 31.7), vnoise(p*2.1 + off + 57.3)) - 0.5);
  float sd = 1e3;
  for (int i = 0; i < 5; i++) sd = smin(sd, length(q - bc[i]) - br[i], 0.16);
  float w1 = 1.0 - worley(q * 3.4 + off);
  float w2 = 1.0 - worley(q * 7.3 + off * 1.7);
  float n3 = vnoise(q * 16.0 + off);
  float b = -sd + 0.20 * (w1 - 0.58) + 0.08 * (w2 - 0.5) + 0.03 * (n3 - 0.5);
  float rim = 1.0 - smoothstep(0.55, 0.96, length(p.xy));
  return smoothstep(0.0, 0.14, b) * rim * (1.0 - smoothstep(0.7, 0.98, abs(p.z)));
}
void main(){
  vec2 g = vUv * uGrid; vec2 cell = floor(g); vec2 uv = fract(g);
  float v = cell.x + cell.y * uGrid.x;
  vec3 off = vec3(v * 7.13 + 1.7, v * 3.71 + 9.2, v * 11.9 + 4.4);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec3 h = hash33(vec3(v * 3.1 + fi * 1.7, fi * 5.3 + v * 0.7, 9.1 + fi));
    bc[i] = (h - 0.5) * vec3(0.56, 0.52, 0.45);
    br[i] = 0.13 + 0.17 * hash13(vec3(v * 13.0, fi * 7.0, 2.0));
  }
  bc[0] *= 0.4; br[0] = 0.26;
  vec2 p2 = uv * 2.0 - 1.0;
  float T = 1.0, zs = 0.0, as = 0.0, tau = 0.0;
  const int STEPS = 40; float ds = 1.96 / float(STEPS);
  if (length(p2) < 0.98) for (int i = 0; i < STEPS; i++) {
    float z = 0.98 - (float(i) + 0.5) * ds;
    float rho = density(vec3(p2, z), off);
    if (rho > 0.001) { float a = 1.0 - exp(-rho * 6.5 * ds); zs += T * a * z; as += T * a; T *= 1.0 - a; tau += rho * ds; }
    if (T < 0.01) break;
  }
  float alpha = 1.0 - T;
  gl_FragColor = vec4(as > 1e-4 ? zs / as : -1.0, alpha, tau, 1.0);
}`,J=`
precision highp float;
varying vec2 vUv;
uniform sampler2D tA; uniform vec2 uGrid; uniform vec2 uTexel;
float H(vec2 uv, vec2 lo, vec2 hi){ vec4 s = texture2D(tA, clamp(uv, lo, hi)); return mix(-0.55, s.r, smoothstep(0.0, 0.35, s.g)); }
void main(){
  vec2 cell = floor(vUv * uGrid), lo = cell / uGrid + uTexel, hi = (cell + 1.0) / uGrid - uTexel;
  vec4 c = texture2D(tA, vUv);
  vec3 n = vec3(0.0); float cav = 0.0; float h0 = H(vUv, lo, hi);
  for (int k = 0; k < 3; k++) {
    float r = k == 0 ? 1.5 : (k == 1 ? 4.0 : 9.0); vec2 e = uTexel * r;
    float hx1 = H(vUv + vec2(e.x, 0.0), lo, hi), hx0 = H(vUv - vec2(e.x, 0.0), lo, hi);
    float hy1 = H(vUv + vec2(0.0, e.y), lo, hi), hy0 = H(vUv - vec2(0.0, e.y), lo, hi);
    float w = k == 0 ? 0.30 : (k == 1 ? 0.40 : 0.30);
    // one cell spans 2 units of puff space over ATLAS_CELL texels
    float sc = 1.0 / (2.0 * r * uTexel.x * uGrid.x * 2.0);
    n += w * normalize(vec3(-(hx1 - hx0) * sc, -(hy1 - hy0) * sc, 1.0));
    cav += w * ((hx1 + hx0 + hy1 + hy0) * 0.25 - h0);
  }
  vec2 p2 = fract(vUv * uGrid) * 2.0 - 1.0; float r2 = min(dot(p2, p2) * 1.6, 0.98);
  vec3 ns = normalize(vec3(p2 * 1.26, sqrt(1.0 - r2)));
  n = normalize(mix(normalize(n), ns, 0.18));
  float ao = clamp(1.0 - cav * 5.5, 0.0, 1.0);
  ao *= mix(1.0, 0.82 + 0.18 * exp(-c.b * 1.5), 0.5);
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, ao, c.g);
}`,Y=new WeakMap;function X(e){let n=Y.get(e);if(n)return n.texture;let o=N*F,c=P*F,u=new r(o,c,{type:g,depthBuffer:!1,minFilter:b,magFilter:b});n=new r(o,c,{type:s,depthBuffer:!1,generateMipmaps:!0,minFilter:d,magFilter:b}),n.texture.colorSpace=``;let f=new i(N,P),m=new _({vertexShader:K,fragmentShader:q,uniforms:{uGrid:{value:f}},depthTest:!1,depthWrite:!1,toneMapped:!1}),h=new _({vertexShader:K,fragmentShader:J,uniforms:{tA:{value:u.texture},uGrid:{value:f},uTexel:{value:new i(1/o,1/c)}},depthTest:!1,depthWrite:!1,toneMapped:!1}),v=new t(new l(1,1),m);v.frustumCulled=!1;let y=new p;y.add(v);let x=new a(-1,1,1,-1,0,1),S=e.getRenderTarget(),C=e.xr.enabled,w=e.shadowMap.autoUpdate,T=e.autoClear;return e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.autoClear=!0,e.setRenderTarget(u),e.render(y,x),v.material=h,e.setRenderTarget(n),e.render(y,x),e.setRenderTarget(S),e.xr.enabled=C,e.shadowMap.autoUpdate=w,e.autoClear=T,u.dispose(),m.dispose(),h.dispose(),v.geometry.dispose(),Y.set(e,n),n.texture}var ee=`
attribute vec4 aPos;   // xyz, size
attribute vec4 aMisc;  // rotation, alpha, seed, age01
attribute vec4 aCol;   // tint rgb, softness
attribute vec4 aExt;   // groundY, displacement since birth xyz
attribute vec4 aSh;    // sun transmittance at the upper / lower part of the puff
uniform vec3 uShadeAxis;
varying vec3 vShade;   // hi, lo, position along the shade axis (-0.5..0.5 of the puff)
uniform vec3 uSunDir;
varying vec2 vUv;
varying vec4 vPar;     // alpha, age01, variant, softness (puff is huge on screen)
varying vec4 vRot;     // cos, sin, flip, ground softness
varying vec3 vTint;
varying vec3 vView;
varying vec3 vSunV;
varying vec3 vUpV;
varying vec3 vWorld;
varying vec3 vNoiseP;
varying float vH;
varying vec2 vSoft;    // view depth, half thickness of the puff (soft test against the scene depth)
varying vec3 vSLamp;   // light from the map's lamps (floodlights)
varying vec4 vFog;     // atmosphere fog color, amount (per vertex: both vary slowly)
varying float vTV;     // baked terrain shadow at this corner
${C}
uniform vec4 uSLampPos[${V}];   // xyz, 1 / range²
uniform vec3 uSLampCol[${V}];
uniform int uSLampN;
void main(){
  float sz = aPos.w * ${I.toFixed(2)};
  float c = cos(aMisc.x), s = sin(aMisc.x);
  vec2 q = position.xy;
  vec2 rq = vec2(c*q.x - s*q.y, s*q.x + c*q.y) * sz;
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  float depth = -mv.z;
  mv.xy += rq;
  gl_Position = projectionMatrix * mv;
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = aPos.xyz + camR * rq.x + camU * rq.y;
  float seed = aMisc.z;
  float var8 = seed * 8.0;
  float flip = fract(var8) > 0.5 ? -1.0 : 1.0;
  vUv = uv; if (flip < 0.0) vUv.x = 1.0 - vUv.x;
  // fade out as the camera enters the puff (no popping through the near plane)
  float nearFade = clamp((depth - 0.12 * sz - 0.15) / (0.55 * sz + 0.25), 0.0, 1.0);
  vPar = vec4(aMisc.y * nearFade, aMisc.w, floor(var8), aCol.a);
  vShade = vec3(aSh.x, aSh.y, dot(camR * rq.x + camU * rq.y, uShadeAxis) / max(aPos.w, 1e-3));
  vRot = vec4(c, s, flip, 0.06 + 0.25 * aPos.w);
  vTint = aCol.rgb;
  vView = mv.xyz;
  vSunV = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
  vUpV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vWorld = wp;
  vNoiseP = wp - aExt.yzw + vec3(seed * 0.9, seed * 2.3, seed * 1.7);
  vH = wp.y - aExt.x;
  vSoft = vec2(depth, 0.32 * aPos.w + 0.05);
  vec3 sl = vec3(0.0);
  for (int i = 0; i < ${V}; i++) {
    if (i >= uSLampN) break;
    vec3 dl = uSLampPos[i].xyz - wp; float d2 = dot(dl, dl), f = clamp(1.0 - d2 * uSLampPos[i].w, 0.0, 1.0);
    sl += uSLampCol[i] * (f * f / (1.0 + d2));
  }
  vSLamp = sl;
  vFog = atFog(wp, cameraPosition);
  vTV = atSunVis(wp);
}`,Z=`
precision highp sampler3D;
uniform sampler2D uAtlas;
uniform sampler3D uVol;
uniform vec3 uSunCol, uAmbCol, uGroundCol, uAlbedo; uniform float uGain;
uniform vec4 uLampPos[${B}];   // xyz, range
uniform vec3 uLampCol[${B}];
uniform float uTime, uLampOn, uWrap, uScatter, uErode, uNoiseScale, uShadeMin, uSunMin, uYoung, uBillow, uSunStep;
uniform vec3 uSunDirW;
varying vec2 vUv;
varying vec4 vPar;
varying vec4 vRot;
varying vec3 vTint;
varying vec3 vView;
varying vec3 vSunV;
varying vec3 vUpV;
varying vec3 vWorld;
varying vec3 vNoiseP;
varying vec3 vShade;
varying float vH;
varying vec2 vSoft;
varying vec3 vSLamp;
varying vec4 vFog;
varying float vTV;
#include <common>
${E}
void main(){
  // the puff never reaches the corners of its quad: a third of the fragments leave before any texture is read
  vec2 pc = vUv * 2.0 - 1.0; if (dot(pc, pc) > 0.86) discard;
  float age = vPar.y;
  // plume-coherent 3D noise, anchored to the birth position, slowly churning
  vec3 np = vNoiseP * uNoiseScale + vec3(0.0, -uTime * 0.030, uTime * 0.018);
  vec2 vol = texture(uVol, np).rg;
  vec2 warp = (vol - 0.5) * (0.07 + 0.09 * age);
  vec2 cuv = clamp(vUv + warp, 0.004, 0.996);
  float variant = floor(vPar.z + 0.5);                      // interpolation may hand back 3.99999 for 4.0
  vec2 cell = vec2(mod(variant, ${N}.0), floor((variant + 0.5) / ${N}.0));
  vec4 t = texture2D(uAtlas, (cell + cuv) / vec2(${N}.0, ${P}.0));
  // erosion: young smoke is dense with firm billows, old smoke breaks into wisps
  // the sprite itself stays soft (so no single quad can be picked out); the crisp billow edges come from the
  // shared noise used as a threshold on it
  float er = uErode * (0.55 + 0.45 * smoothstep(0.0, 0.7, age));
  float bil = vol.r * 0.66 + vol.g * 0.34;
  float d = clamp((t.a * (1.0 + 0.5 * er) - er * (1.0 - bil)) / (mix(uYoung, 0.75, smoothstep(0.0, 0.5, age)) * (1.0 + 2.5 * vPar.w)), 0.0, 1.0);
  #ifdef FX_STAGE
    float gf = fxSoft(vSoft.x, vSoft.y);                    // true soft particle: fades into whatever it meets
  #else
    float gf = smoothstep(0.0, vRot.w, vH);
  #endif
  float a = min(d * vPar.x * gf, 0.96);                     // never above 1: a negative transmittance turns bright things behind it inside out
  if (a < 0.0015) discard;

  // the same field a step toward the sun: more smoke that way = this spot sits in a crevice
  #ifdef SMOKE_LOW
    float occ = 0.0;
  #else
    vec2 volS = texture(uVol, np + uSunDirW * uSunStep).rg;
    float occ = (volS.r * 0.66 + volS.g * 0.34) - bil;
  #endif
  vec3 n; n.xy = t.rg * 2.0 - 1.0; n.x *= vRot.z;
  n.xy = vec2(vRot.x * n.x - vRot.y * n.y, vRot.y * n.x + vRot.x * n.y);
  n.z = sqrt(max(0.04, 1.0 - dot(n.xy, n.xy)));
  n = normalize(n);

  float shade = mix(vShade.y, vShade.x, smoothstep(-0.42, 0.42, vShade.z)), ao = t.b;
  vec3 sunV = normalize(vSunV);
  float ndl = dot(n, sunV);
  float wrap = clamp((ndl + uWrap) / (1.0 + uWrap), 0.0, 1.0);
  // multiple scattering keeps shadowed smoke from going black
  float tv = vTV;                                            // baked terrain shadow: smoke in a canyon's shade is only sky-lit
  float sunVis = (uShadeMin + (1.0 - uShadeMin) * shade) * tv;
  float billow = clamp(1.0 - occ * uBillow, 0.25, 1.6);
  vec3 light = uSunCol * mix(uSunMin, 1.0, wrap) * sunVis * mix(1.0, ao, 0.6) * billow;
  float up = dot(n, normalize(vUpV)) * 0.5 + 0.5;
  vec3 amb = mix(uGroundCol, uAmbCol, smoothstep(0.1, 0.9, up)) * (0.68 + 0.32 * shade) * mix(0.6, 1.0, ao);
  light += amb;
  // forward scattering: thin smoke between the camera and the sun glows
  float cosT = max(dot(normalize(vView), sunV), 0.0);
  float c2 = cosT * cosT;
  float thin = 1.0 - d;
  float c8 = c2 * c2 * c2 * c2;
  light += uSunCol * uScatter * (c8 * c8 * 1.6 + c8 * 0.5 + c2 * 0.08) * (0.35 + 0.65 * thin) * shade * tv;
  light += vSLamp * mix(0.8, 1.0, ao) * (0.75 + 0.5 * up);
  if (uLampOn > 0.5) {
    for (int i = 0; i < ${B}; i++) {
      float r = uLampPos[i].w;
      if (r > 0.0) {
        vec3 dl = uLampPos[i].xyz - vWorld; float d2 = dot(dl, dl);
        float f = clamp(1.0 - d2 / (r * r), 0.0, 1.0);
        light += uLampCol[i] * (f * f / (0.35 + d2)) * mix(0.75, 1.0, ao);
      }
    }
  }
  // thin smoke scatters a touch blue, dense smoke is neutral-warm
  vec3 alb = uAlbedo * mix(vec3(0.92, 0.95, 1.0), vec3(1.0, 0.985, 0.96), smoothstep(0.0, 0.7, d)) * vTint;
  vec3 col = alb * light * uGain;
  col = mix(col, vFog.rgb, vFog.a);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`,te=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,ne=`
uniform vec3 uSunCol, uAmbCol, uAlbedo, uVeilLamp; uniform float uGain, uShadeMin, uSunMin, uTime;
uniform vec4 uVeil;      // opacity, mean sun transmittance
varying vec2 vUv;
#include <common>
${C}
${E}
float vh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(vh(i), vh(i + vec2(1,0)), f.x), mix(vh(i + vec2(0,1)), vh(i + vec2(1,1)), f.x), f.y); }
void main(){
  float n = vn(vUv * vec2(2.6, 1.8) + vec2(uTime * 0.11, -uTime * 0.07)) * 0.65 + vn(vUv * vec2(6.1, 4.3) - vec2(uTime * 0.17, uTime * 0.05)) * 0.35;
  float a = uVeil.x * (0.7 + 0.6 * n);
  #ifdef FX_STAGE
    a *= smoothstep(0.2, 1.8, fxSceneZ());                   // not over things right at the lens
  #endif
  if (a < 0.002) discard;
  vec3 light = uSunCol * mix(uSunMin, 1.0, 0.6) * (uShadeMin + (1.0 - uShadeMin) * uVeil.y) * atSunVis(cameraPosition) + uAmbCol * 0.85 + uVeilLamp;
  gl_FragColor = vec4(uAlbedo * light * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`,re=`
attribute vec4 aP;     // shadow centre on the ground xyz, radius
attribute float aS;    // strength
uniform vec3 uAxis;    // sun azimuth (x, z), stretch along it
varying vec2 vQ; varying float vS; varying vec3 vSW; varying float vSZ;
#ifdef USE_FOG
  varying float vFogDepth;
#endif
void main(){
  vec2 q = position.xy * 2.0; vQ = q; vS = aS; vSW = aP.xyz;
  vec2 a = uAxis.xy, b = vec2(-a.y, a.x);
  vec2 off = a * (q.x * aP.w * uAxis.z) + b * (q.y * aP.w);
  vec4 mv = viewMatrix * vec4(aP.x + off.x, aP.y, aP.z + off.y, 1.0);
  gl_Position = projectionMatrix * mv;
  vSZ = -mv.z;
  #ifdef USE_FOG
    vFogDepth = -mv.z;
  #endif
}`,ie=`
varying vec2 vQ; varying float vS; varying vec3 vSW; varying float vSZ;
${C}
${E}
#ifdef USE_FOG
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
void main(){
  float g = max(0.0, 1.0 - dot(vQ, vQ)); g *= g;
  float a = vS * g * atSunVis(vSW + vec3(0.0, 0.3, 0.0));   // no sun shadow where the terrain already shades the road
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  #ifdef FX_STAGE
    // on the stage the blobs are black "over" layers that only land where the scene really is the ground under them
    // (hundreds of multiply layers straight into the scene's packed 11/11/10-bit target drift toward green)
    a *= 1.0 - smoothstep(0.12, 0.4 + 0.02 * vSZ, abs(fxSceneZ() - vSZ));
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
  #else
    gl_FragColor = vec4(vec3(1.0 - a), 1.0);
  #endif
}`,ae=class{constructor(n,r={}){this.scene=n,this.quality=r.quality===`low`||r.quality===`medium`?r.quality:`high`;let i=this.quality===`low`,a=this.quality===`medium`,s=Math.max(64,r.max??5e3),c=this.max=i?Math.max(64,Math.round(s*.4)):a?Math.max(64,Math.round(s*.65)):s;this.stepDt=r.stepDt??1/120,this.params={minPerMeter:3.2,rate:c*.04,lifeMin:3.5,lifeMax:6.5,sizeStart:i?.5:a?.42:.36,sizeEndMin:i?3:a?2.55:2.2,sizeEndMax:i?5.2:a?4.6:4.2,opacity:i?.27:a?.24:.22,maxAlpha:.6,thinning:.95,inherit:.5,spread:.9,dragLin:1.4,dragQuad:.85,buoyancy:.75,heatTau:1.1,heatFloor:.03,turbulence:.5,wakeTurbulence:1,wakeSize:1.9,wake:1,shadow:1.7,groundShadow:.85,brightness:1,veil:.06,cameraClear:11,erosion:.58,scatter:3,fillBudget:r.fillBudget??(i?9:a?14:20)},this.env={sunDir:new o(.4,.6,.3).normalize(),sunColor:new y(3,2.8,2.5),ambient:new y(.7,.85,1.1),ground:null,wind:new o(.6,0,.2),groundY:null,night:0,ambientGain:1.2},this.time=0,this.frame=0,this.live=0,this.drawn=0,this.overdraw=0,this.stolen=0,this._rs=625341585,this._head=0,this._carry=0,this._emitted=0,this._rateEMA=0,this._lifeScale=1,this._keep=1;let d=19088743;this._rnd=()=>{d=d+0x6d2b79f5|0;let e=Math.imul(d^d>>>15,1|d);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296};let f=()=>new Float32Array(c);this.px=f(),this.py=f(),this.pz=f(),this.vx=f(),this.vy=f(),this.vz=f(),this.dx=f(),this.dy=f(),this.dz=f(),this.age=f(),this.life=f(),this.s0=f(),this.s1=f(),this.size=f(),this.alpha=f(),this.a0=f(),this.rot=f(),this.rotV=f(),this.heat=f(),this.turb=f(),this.seed=f(),this.gy=f(),this.shadeHi=f(),this.shadeLo=f(),this.tr=f(),this.tg=f(),this.tb=f(),this.jx=f(),this.jy=f(),this.jz=f(),this.shT=f(),this.sw=f(),this.fin=f(),this._depth=f(),this._cov=f(),this._near=f(),this._idx=new Uint32Array(c),this._order=new Uint32Array(c),this._free=new Uint32Array(c),this._freeN=c;for(let e=0;e<c;e++)this._free[e]=c-1-e;this._counts=new Uint32Array(Math.max(R,z)+1),this._hash=U.map(e=>new Float32Array(e+1)),this._axis=new o(0,1,0);let p=new l(1,1),g=this.geometry=new v;g.setIndex(p.index),g.setAttribute(`position`,p.attributes.position),g.setAttribute(`uv`,p.attributes.uv),this._buf=new Float32Array(c*L);let b=this._ib=T(new m(this._buf,L,1));g.setAttribute(`aPos`,new h(b,4,0)),g.setAttribute(`aMisc`,new h(b,4,4)),g.setAttribute(`aCol`,new h(b,4,8)),g.setAttribute(`aExt`,new h(b,4,12)),g.setAttribute(`aSh`,new h(b,4,16)),g.instanceCount=0,this.uniforms=e.merge([S.fog,{uAtlas:{value:null},uVol:{value:null},uSunDir:{value:new o(0,1,0)},uSunCol:{value:new y},uAmbCol:{value:new y},uGroundCol:{value:new y},uAlbedo:{value:new y(.8,.8,.8)},uLampPos:{value:Array.from({length:B},()=>new u)},uLampCol:{value:Array.from({length:B},()=>new y(0,0,0))},uSLampPos:{value:Array.from({length:V},()=>new u)},uSLampCol:{value:Array.from({length:V},()=>new y(0,0,0))},uSLampN:{value:0},uTime:{value:0},uLampOn:{value:0},uWrap:{value:.55},uScatter:{value:3},uErode:{value:.5},uNoiseScale:{value:.125},uShadeMin:{value:.07},uSunMin:{value:.3},uYoung:{value:.55},uGain:{value:1},uBillow:{value:5},uSunStep:{value:.06},uSunDirW:{value:new o(0,1,0)},uShadeAxis:{value:null}}]),this.uniforms.uVol.value=G(),this.uniforms.uShadeAxis.value=this._axis,Object.assign(this.uniforms,x.uniforms),this.material=new _({vertexShader:ee,fragmentShader:Z,uniforms:this.uniforms,defines:i?{SMOKE_LOW:1}:{},transparent:!0,depthWrite:!1,depthTest:!0,fog:!1,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let C=this.uniforms;this.veilUniforms={uSunCol:C.uSunCol,uAmbCol:C.uAmbCol,uAlbedo:C.uAlbedo,uGain:C.uGain,uShadeMin:C.uShadeMin,uSunMin:C.uSunMin,uTime:C.uTime,uVeil:{value:new u(0,1,0,0)},uVeilLamp:{value:new y(0,0,0)},...x.uniforms},this.veilMaterial=new _({vertexShader:te,fragmentShader:ne,uniforms:this.veilUniforms,transparent:!0,depthWrite:!1,depthTest:!1,fog:!1,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205}),this.veilMesh=new t(p,this.veilMaterial),this.veilMesh.name=`TireSmokeVeil`,this.veilMesh.userData.fxMainOnly=!0,this.veilMesh.frustumCulled=!1,this.veilMesh.renderOrder=21,this.veilMesh.matrixAutoUpdate=!1,this.veilMesh.visible=!1,this._veil=0,this._veilShade=1,this.stage=null,this._sLamps=[],this.emitGain=1,this.emitTint=null;let w=this.mesh=new t(g,this.material);w.name=`TireSmoke`,w.frustumCulled=!1,w.renderOrder=20,w.castShadow=!1,w.receiveShadow=!1,w.matrixAutoUpdate=!1,w.onBeforeRender=e=>{this.uniforms.uAtlas.value||(this.uniforms.uAtlas.value=X(e))},r.renderer&&this.prewarm(r.renderer),n.add(w,this.veilMesh);let E=this.shadowGeometry=new v;E.setIndex(p.index),E.setAttribute(`position`,p.attributes.position),this._sbuf=new Float32Array(c*5);let D=this._sib=T(new m(this._sbuf,5,1));E.setAttribute(`aP`,new h(D,4,0)),E.setAttribute(`aS`,new h(D,1,4)),E.instanceCount=0,this.shadowUniforms=e.merge([S.fog,{uAxis:{value:new o(1,0,1)}}]),Object.assign(this.shadowUniforms,x.uniforms),this.shadowMaterial=new _({vertexShader:re,fragmentShader:ie,uniforms:this.shadowUniforms,fog:!0,toneMapped:!1,transparent:!0,depthWrite:!1,depthTest:!0,side:2,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-3,blending:5,blendEquation:100,blendSrc:200,blendDst:202,blendSrcAlpha:200,blendDstAlpha:201});let O=this.shadowMesh=new t(E,this.shadowMaterial);O.name=`TireSmokeShadow`,O.frustumCulled=!1,O.renderOrder=-6,O.matrixAutoUpdate=!1,n.add(O),this._applyEnv()}prewarm(e){this.uniforms.uAtlas.value=X(e)}setEnvironment(e={}){let t=this.env;e.sunDir&&t.sunDir.copy(e.sunDir).normalize(),e.sunColor&&t.sunColor.copy(e.sunColor),e.ambient&&t.ambient.copy(e.ambient),e.ground!==void 0&&(t.ground=e.ground?(t.ground||new y).copy(e.ground):null),e.wind&&t.wind.copy(e.wind),e.groundY!==void 0&&(t.groundY=typeof e.groundY==`function`?e.groundY:null),e.night!==void 0&&(t.night=Math.min(1,Math.max(0,e.night))),this._applyEnv()}_applyEnv(){let e=this.env,t=this.uniforms,n=1/Math.PI,r=e.night,i=t.uSunCol.value,a=t.uAmbCol.value,o=t.uGroundCol.value;t.uSunDir.value.copy(e.sunDir),t.uSunDirW.value.copy(e.sunDir),i.copy(e.sunColor).multiplyScalar(n),a.copy(e.ambient).multiplyScalar(n);let s=.2126*i.r+.7152*i.g+.0722*i.b,c=1-r*(1-Math.min(1,.1/(s+1e-6)));i.multiplyScalar(c),s*=c;let l=.45;i.r+=(s-i.r)*l,i.g+=(s-i.g)*l,i.b+=(s-i.b)*l,s=.2126*a.r+.7152*a.g+.0722*a.b;let u=1-r*(1-Math.min(1,.035/(s+1e-6)));if(a.multiplyScalar(u),s*=u,l=.35,a.r+=(s-a.r)*l,a.g+=(s-a.g)*l,a.b+=(s-a.b)*l,a.multiplyScalar(e.ambientGain??1.2),e.ground)o.copy(e.ground).multiplyScalar(n*u);else{let t=Math.max(.05,e.sunDir.y)*c*n*.12,r=u*n*.12;o.setRGB(e.sunColor.r*t+e.ambient.r*r,e.sunColor.g*t+e.ambient.g*r,e.sunColor.b*t+e.ambient.b*r)}}setLight(e,t,n,r=0){if(e<0||e>=B)return;let i=this.uniforms.uLampPos.value[e],a=this.uniforms.uLampCol.value[e];t?i.set(t.x,t.y,t.z,r>0?r:0):i.w=0,n&&a.copy(n);let o=this.uniforms.uLampPos.value,s=0;for(let e=0;e<B;e++)o[e].w>0&&(s=1);this.uniforms.uLampOn.value=s}setSceneLamps(e){let t=this.uniforms,n=Math.min(V,e?e.length:0);this._sLamps=e?e.slice(0,n):[];for(let r=0;r<n;r++){let n=e[r],i=n.distance>0?n.distance:400,a=(n.intensity??1)*.7/Math.PI;t.uSLampPos.value[r].set(n.position.x,n.position.y,n.position.z,1/(i*i)),t.uSLampCol.value[r].copy(n.color).multiplyScalar(a)}t.uSLampN.value=n}setBody(e){if(!e){this.body&&(this.body.on=!1);return}let t=this.body||(this.body={on:!0,x:0,y:0,z:0,h:0,vx:0,vz:0,length:4.5,width:1.8,height:1.35,clearance:.22,c0:0});t.on=!0,t.x=e.x,t.y=e.y,t.z=e.z,t.h=e.h,t.vx=e.vx,t.vz=e.vz,e.length&&(t.length=e.length),e.width&&(t.width=e.width),e.height&&(t.height=e.height),e.clearance!==void 0&&(t.clearance=e.clearance),e.c0!==void 0&&(t.c0=e.c0)}setOthers(e){this.others=e&&e.length?e:null}setStage(e){if(this.stage!==e){if((this.mesh.parent||this.scene).remove(this.mesh,this.veilMesh),this.stage=e||null,e){e.add(this.mesh,this.veilMesh),e.adopt(this.material),e.adopt(this.veilMaterial),this.scene.remove(this.shadowMesh),e.add(this.shadowMesh),e.adopt(this.shadowMaterial),this.shadowMesh.renderOrder=1;let t=this.shadowMaterial;t.polygonOffset=!1,t.blendSrc=201,t.blendDst=205,t.blendSrcAlpha=201,t.blendDstAlpha=205}else{this.scene.add(this.mesh,this.veilMesh);for(let e of[this.material,this.veilMaterial])delete e.defines.FX_STAGE,e.needsUpdate=!0;this.material.depthTest=!0}}}emit(e,t,n,r){if(!(n>.01))return;n>1&&(n=1);let i=this.params,a=this._rnd,o=this.max,s=r&&r.dt||this.stepDt,c=r&&r.tint||this.emitTint,l=t?t.x:0,u=t?t.y:0,d=t?t.z:0,f=Math.sqrt(l*l+u*u+d*d),p=n**.75*i.rate*s,m=1,h=f*s*i.minPerMeter;p<h&&(m=p/h,p=h);let g=p+this._carry,_=g|0;if(this._carry=g-_,_===0)return;let v=this.env.groundY,y=v?v(e.x,e.z):0,b=r&&r.size||1,x=this._lifeScale*(.6+.4*n)*(r&&r.life||1),S=i.opacity*(.5+.5*n)*(1+.8*Math.min(1,f/40))*(r&&r.opacity||1)*this.emitGain*m,C=1/(1+f*.22),w=i.spread*(1+1.3*C)+.07*f,T=i.wakeTurbulence*Math.min(5,.9+.8*C*n+.09*f),E=1+1.7*C,O=.14/(1+f*.12);for(let t=0;t<_;t++){let t;this._freeN>0?(t=this._free[--this._freeN],this.live++):(t=this._head,this._head=(t+1)%o,this.stolen++);let r=a()*s,p=a()*D,m=Math.sqrt(a()),h=Math.cos(p)*m,g=Math.sin(p)*m,_=l*i.inherit+h*w,v=d*i.inherit+g*w,C=u*i.inherit+.6+a()*1.9+.03*f,k=i.sizeStart*(.7+.9*a()*a())*b,A=e.x-l*r+h*.1+_*r,j=e.z-d*r+g*.1+v*r;this.px[t]=A,this.pz[t]=j,this.py[t]=Math.max(e.y,y)+k*.3+a()*.06+C*r,this.vx[t]=_,this.vy[t]=C,this.vz[t]=v,this.dx[t]=0,this.dy[t]=0,this.dz[t]=0,this.age[t]=r;let M=a();this.life[t]=(i.lifeMin+(i.lifeMax-i.lifeMin)*M*Math.sqrt(M))*x,this.s0[t]=k,this.size[t]=k;let N=k+Math.min(i.wakeSize,f*.045)*(.75+.5*a());this.sw[t]=N,this.fin[t]=O,this.s1[t]=Math.max(N*1.8,(i.sizeEndMin+(i.sizeEndMax-i.sizeEndMin)*a())*(.75+.25*n)*b),this.a0[t]=Math.min(i.maxAlpha,S*(.8+.4*a())),this.alpha[t]=0,this.rot[t]=a()*D,this.rotV[t]=(a()-.5)*2.4,this.heat[t]=E*(.9+.2*a()),this.turb[t]=T*(.9+.2*a()),this.jx[t]=0,this.jy[t]=0,this.jz[t]=0,this.seed[t]=a(),this.gy[t]=y,this.shadeHi[t]=-1,this.shadeLo[t]=-1,c?(this.tr[t]=c.r,this.tg[t]=c.g,this.tb[t]=c.b):this.tr[t]=this.tg[t]=this.tb[t]=1}this._emitted+=_}clear(){this.life.fill(0),this.alpha.fill(0),this.live=0,this.drawn=0,this._carry=0,this._emitted=0,this._rateEMA=0,this._lifeScale=1,this._head=0,this._freeN=this.max;for(let e=0;e<this.max;e++)this._free[e]=this.max-1-e;this.geometry.instanceCount=0,this.shadowGeometry.instanceCount=0,this._veil=0,this.veilMesh.visible=!1}update(e,t){if(e>0){e>.05&&(e=.05),this._simulate(e);let t=this.params,n=this._emitted/e;this._emitted=0,n>this._rateEMA?this._rateEMA=n:this._rateEMA+=(n-this._rateEMA)*Math.min(1,e*1.5);let r=t.lifeMin+(t.lifeMax-t.lifeMin)*.4,i=this._rateEMA*r;this._lifeScale=i>this.max*.88?Math.max(.3,this.max*.88/i):1,this.quality!==`high`&&this.frame&1||(this._sunShade(),this._groundShadow()),this.frame++,this.uniforms.uTime.value=this.time}let n=this.uniforms,r=this.params;n.uGain.value=r.brightness,n.uErode.value=r.erosion,n.uScatter.value=r.scatter,t&&this._fill(t)}_simulate(e){let t=this.max,n=this.params,r=this.env,i=this.px,a=this.py,o=this.pz,s=this.vx,c=this.vy,l=this.vz,u=this.dx,d=this.dy,f=this.dz,p=this.age,m=this.life,h=this.s0,g=this.s1,_=this.size,v=this.alpha,y=this.a0,b=this.sw,x=this.fin,S=this.rot,C=this.rotV,w=this.heat,T=this.turb,E=this.gy,O=this.jx,N=this.jy,P=this.jz,F=this.time+=e,I=Math.exp(-e/.45),L=Math.sqrt(1-I*I)*1.732/0x80000000,R=this._rs|0,z=r.wind.x,B=r.wind.y,V=r.wind.z,H=r.groundY,U=this.frame&7,W=D/7.5,G=D/2.6,K=z*F,q=V*F,J=F*.33,Y=F*.27,X=F*.21,ee=F*.9,Z=F*.7,te=F*1.1,ne=n.turbulence,re=n.dragLin*e,ie=n.dragQuad*e,ae=n.buoyancy*e,oe=Math.exp(-e/n.heatTau),se=n.heatFloor,ce=Math.exp(-e/.8),le=Math.exp(-e/2.2),ue=n.thinning,de=this._free,Q=this._freeN,fe=this._QS||(this._QS=[]),pe=0,$=e=>{let t=0,r=0,i=0,a=0,o=1,s=0,c=0,l=0,u=0,d=0,f=1,p=1,m=1,h=5,g=2,_=.9,v=.2,y=1.3,b=0,x=0,S=0,C=1,w=1,T=1,E=.7;{if(t=e.x,r=e.y,i=e.z,a=Math.sin(e.h),o=Math.cos(e.h),s=e.vx,c=e.vz,l=Math.hypot(s,c),g=e.length*.5,_=e.width*.5,v=e.clearance,y=e.height,b=e.c0||0,C=1/(g*.96),w=1/(_*.98),T=1/(.56*(y-v)),E=v+.5*(y-v),l>.5){u=-s/l,d=-c/l;let t=Math.abs(u*a+d*o),r=_*2*t+g*2*Math.sqrt(Math.max(0,1-t*t));f=.55*Math.sqrt(r*(y-v*.5)),p=f*f*f,m=.55*r+.25,h=(e.length*1.1+.22*l)*n.wake,S=Math.min(.85,.5+.012*l)*Math.min(1,n.wake)}let D=4+g+h*3;x=D*D}let D=fe[pe]||(fe[pe]={});pe++,Object.assign(D,{bX:t,bY:r,bZ:i,bSh:a,bCh:o,bVx:s,bVz:c,bU:l,bDx:u,bDz:d,bR:f,bR3:p,bW:m,bLen:h,bHL:g,bHW:_,bClr:v,bTop:y,bC0:b,bRange2:x,bWake:S,bIA:C,bIB:w,bIC:T,bMidY:E})};if(this.body&&this.body.on&&$(this.body),this.others)for(let e of this.others)e&&e.on!==!1&&$(e);let me=0;for(let n=0;n<t;n++){let t=m[n];if(t<=0)continue;let r=p[n]+e;if(r>=t){m[n]=0,v[n]=0,de[Q++]=n;continue}p[n]=r,me++;let D=i[n],F=a[n],$=o[n];H&&(n&7)===U&&(E[n]=H(D,$));let he=E[n],ge=T[n],_e=ne+.3*ge,ve=.35*ne+.55*ge,ye=(D-K)*W+J,be=F*W+Y,xe=($-q)*W+X,Se=M[ye*A&k],Ce=M[ye*A+j&k],we=M[be*A&k],Te=M[be*A+j&k],Ee=M[xe*A&k],De=M[xe*A+j&k],Oe=(F+.6*D-.6*K)*G-ee,ke=($-q-.5*F)*G+Z,Ae=(D-K+.4*$-.4*q)*G+te,je=M[Oe*A&k],Me=M[Oe*A+j&k],Ne=M[ke*A&k],Pe=M[ke*A+j&k],Fe=M[Ae*A&k],Ie=M[Ae*A+j&k],Le=z+_e*(Ee+.6*Te)+ve*(.8*Ne+.7*Me),Re=_e*(.8*Se+De)*.7+ve*(Fe+.6*Pe),ze=V+_e*(.6*we+.8*Ce)+ve*(.7*je+Ie),Be=F-he;Re=B+Re*(Be<1.2?.2+Be*.667:1);let Ve=0,He=0,Ue=0,We=0,Ge=0,Ke=0,qe=0;for(let t=0;t<pe;t++){let{bX:r,bY:i,bZ:a,bSh:o,bCh:s,bVx:c,bVz:l,bU:u,bDx:d,bDz:f,bR:p,bR3:m,bW:h,bLen:g,bHL:v,bHW:y,bClr:b,bTop:x,bC0:S,bRange2:C,bWake:w,bIA:T,bIB:E,bIC:O,bMidY:k}=fe[t],A=D-r,j=$-a,M=A*A+j*j;if(M<C){let t=F-i;if(u>.5){let e=t-.55,n=Math.sqrt(M+e*e),r=n<p?p:n,i=m/(2*r*r*r),a=1/(n+1e-4),o=(c*A+l*j)*a;Le+=i*(3*o*A*a-c),Re+=i*3*o*e*a*(Be<1?Be:1),ze+=i*(3*o*j*a-l);let s=A*d+j*f;if(s>-.5){let e=j*d-A*f,n=h+.24*s,r=1.25+.13*s,i=e/n,a=Math.exp(-i*i),o=w*Math.exp(-(s>0?s:0)/g)*a*(t<r?1:Math.exp(-(t-r)*1.6))*(s<0?1+s*2:1);if(o>.004){Le+=c*o,ze+=l*o;let e=t<r?t/r:1,n=u*o*.42,a=-i*Math.cos(e*3.14159)*n;Le+=-f*a,ze+=d*a,Re+=(1-2*i*i)*Math.sin(e*3.14159)*n*.55;let s=.16*u*o;s>Ge&&(Ge=s)}}}let r=_[n],a=r<.5?1:r>1.3?0:(1.3-r)*1.25;if(a>0&&t>b){let n=A*o+j*s-S,r=j*o-A*s,i=n*T,u=r*E,d=(t-k)*O,f=i*i+u*u+d*d;if(f<1){let t=i*T,n=u*E,r=d*O;r<0&&(r=0);let p=Math.sqrt(t*t+n*n+r*r);if(p>1e-4){let i=(1-Math.sqrt(f))*y,u=(i<2.5*e?i:2.5*e)*a/p;Ve+=(t*o-n*s)*u,He+=r*u,Ue+=(t*s+n*o)*u,a>We&&(We=a,Ke=c,qe=l)}}}}}let Je=s[n]-Le,Ye=c[n]-Re,Xe=l[n]-ze,Ze=Math.sqrt(Je*Je+Ye*Ye+Xe*Xe),Qe=1/(1+re+ie*Ze),$e=w[n],et=Le+Je*Qe,tt=Re+Ye*Qe+ae*$e,nt=ze+Xe*Qe,rt=et,it=tt,at=nt;if(We>0){let t=(e*4>1?1:e*4)*We;rt+=(Ke-rt)*t,at+=(qe-at)*t,D+=Ve,F+=He,$+=Ue}s[n]=rt,c[n]=it,l[n]=at,w[n]=se+($e-se)*oe,T[n]=(ge>Ge?ge:Ge)*ce;let ot=(.45*ne+.42*ge)*L;R^=R<<13,R^=R>>17,R^=R<<5;let st=O[n]*I+R*ot;R^=R<<13,R^=R>>17,R^=R<<5;let ct=N[n]*I+R*ot*.7;R^=R<<13,R^=R>>17,R^=R<<5;let lt=P[n]*I+R*ot;O[n]=st,N[n]=ct,P[n]=lt,D+=(rt+st)*e,F+=(it+ct)*e,$+=(at+lt)*e;let ut=r/t,dt=r*11,ft=b[n],pt=h[n]+(ft-h[n])*(1-1/(1+dt+.5*dt*dt))+(g[n]-ft)*Math.sqrt(ut)*(.7+.3*ut);_[n]=pt;let mt=he+pt*.3;if(F<mt&&(F+=(mt-F)*Math.min(1,e*12),F<he+pt*.18&&(F=he+pt*.18),c[n]<0&&(c[n]*=.5)),D!==D||F!==F||$!==$){m[n]=0,v[n]=0,de[Q++]=n,me--;continue}i[n]=D,a[n]=F,o[n]=$,u[n]+=(rt-z)*e,d[n]+=it*e,f[n]+=(at-V)*e,S[n]+=C[n]*e,C[n]*=le;let ht=pt>ft?y[n]*(ft/pt)**+ue:y[n],gt=x[n];if(r<gt){let e=r/gt;ht*=e*e*(3-2*e)}if(ut>.55){let e=(1-ut)/.45;ht*=e*e*(3-2*e)}v[n]=ht}this.live=me,this._rs=R,this._freeN=Q}_sunShade(){let e=this.max,t=this.env.sunDir,n=this.params.shadow,r=this.px,i=this.py,a=this.pz,o=this.life,s=this.size,c=this.alpha,l=this._idx,u=this._order,d=this._depth,f=this._counts,p=0,m=1;Math.abs(t.y)>.9&&(p=1,m=0);let h=m*t.z-0*t.y,g=0*t.x-p*t.z,_=p*t.y-m*t.x,v=1/Math.hypot(h,g,_);h*=v,g*=v,_*=v;let y=t.y*_-t.z*g,b=t.z*h-t.x*_,x=t.x*g-t.y*h,S=0,C=1/0,w=-1/0;for(let n=0;n<e;n++){if(o[n]<=0)continue;let e=r[n]*t.x+i[n]*t.y+a[n]*t.z;d[S]=e,l[S++]=n,e<C&&(C=e),e>w&&(w=e)}if(S===0)return;let T=z,E=511/Math.max(.001,w-C);f.fill(0,0,513);for(let e=0;e<S;e++)f[((w-d[e])*E|0)+1]++;for(let e=0;e<T;e++)f[e+1]+=f[e];for(let e=0;e<S;e++)u[f[(w-d[e])*E|0]++]=l[e];let D=this._hash,O=H,k=U;D[0].fill(0),D[1].fill(0),D[2].fill(0);let A=D[0],j=D[1],M=D[2],N=this.shadeHi,P=this.shadeLo,F=this.shT,I=this.quality===`high`?.3:.5;this._axis.set(y,b,x);for(let e=0;e<S;e++){let t=u[e],o=r[t],l=i[t],d=a[t],f=s[t],p=o*h+l*g+d*_,m=o*y+l*b+d*x,v=f*.36,S=0,C=0;for(let e=0;e<3;e++){let t=e===0?A:e===1?j:M,n=k[e],r=O[e],i=p*r,a=Math.floor(i),o=i-a,s=Math.imul(a,73856093),c=Math.imul(a+1,73856093),l=(m+v)*r,u=Math.floor(l),d=l-u,f=Math.imul(u,19349663),h=Math.imul(u+1,19349663);S+=(t[(s^f)&n]*(1-o)+t[(c^f)&n]*o)*(1-d)+(t[(s^h)&n]*(1-o)+t[(c^h)&n]*o)*d,l=(m-v)*r,u=Math.floor(l),d=l-u,f=Math.imul(u,19349663),h=Math.imul(u+1,19349663),C+=(t[(s^f)&n]*(1-o)+t[(c^f)&n]*o)*(1-d)+(t[(s^h)&n]*(1-o)+t[(c^h)&n]*o)*d}let w=Math.exp(-S*n*.125),T=w*w,E=T*T,D=.13*w+.29*T*w+.58*E*E;w=Math.exp(-C*n*.125),T=w*w,E=T*T;let L=.13*w+.29*T*w+.58*E*E;F[t]=Math.exp(-.5*(S+C)),N[t]<0?(N[t]=D,P[t]=L):(N[t]+=(D-N[t])*I,P[t]+=(L-P[t])*I);let R=f<1.2?0:f<2.8?1:2,z=R===0?A:R===1?j:M,B=k[R],V=O[R],H=c[t]*f*f*.55*V*V,U=p*V,W=Math.floor(U),G=U-W,K=m*V,q=Math.floor(K),J=K-q,Y=Math.imul(W,73856093),X=Math.imul(W+1,73856093),ee=Math.imul(q,19349663),Z=Math.imul(q+1,19349663);z[(Y^ee)&B]+=H*(1-G)*(1-J),z[(X^ee)&B]+=H*G*(1-J),z[(Y^Z)&B]+=H*(1-G)*J,z[(X^Z)&B]+=H*G*J}}_groundShadow(){let e=this.env,t=e.sunDir,n=this.params,r=this.shadowGeometry,i=n.groundShadow*(1-e.night)*Math.min(1,Math.max(0,(t.y-.04)*8));if(!(i>.01)||this.live===0){r.instanceCount=0,this.shadowMesh.visible=!1;return}this.shadowMesh.visible=!0;let a=this.max,o=this.px,s=this.py,c=this.pz,l=this.life,u=this.size,d=this.alpha,f=this.gy,p=this.shT,m=this.shadeHi,h=e=>.2126*e.r+.7152*e.g+.0722*e.b,g=h(e.sunColor)*Math.max(.05,t.y),_=h(e.ambient),v=Math.min(.9,Math.max(.08,_/(_+g+1e-6))),y=Math.max(.12,t.y),b=Math.hypot(t.x,t.z)||1;this.shadowUniforms.uAxis.value.set(t.x/b,t.z/b,Math.min(5,1/y));let x=t.x/y,S=t.z/y,C=this._sbuf,T=0,E=0;for(let e=0;e<a;e++){if(l[e]<=0||m[e]<0)continue;let t=p[e],n=(1-v)*t/(v+(1-v)*t),r=d[e]*.55*n*i;if(r<.004)continue;let a=f[e],h=s[e]-a;C[T]=o[e]-x*h,C[T+1]=a+.02,C[T+2]=c[e]-S*h,C[T+3]=u[e]*.78,C[T+4]=r,T+=5,E++}r.instanceCount=E,w(this._sib,T)}_fill(e){e.updateWorldMatrix(!0,!1);let t=this.max,n=e.matrixWorld.elements,r=n[12],i=n[13],a=n[14],o=-n[8],s=-n[9],c=-n[10],l=this.px,u=this.py,d=this.pz,f=this.life,p=this.size,m=this.alpha,h=this._idx,g=this._order,_=this._depth,v=this._cov,y=this._counts,b=e.projectionMatrix.elements,x=e.isPerspectiveCamera?b[0]*b[5]*.25:0,S=n[0],C=n[1],T=n[2],E=n[4],D=n[5],O=n[6],k=e.isPerspectiveCamera?b[5]*.5:0,A=this._near,j=this.shadeHi,M=this.shadeLo,N=0,P=1/0,F=-1/0,z=0,B=0,V=0,H=0;for(let e=0;e<t;e++){if(f[e]<=0||m[e]<.004)continue;let t=p[e]*I,n=l[e]-r,g=u[e]-i,y=d[e]-a,b=n*o+g*s+y*c,w=b>.05?t*k/b:99,L=w<1.7?1:w>3.4?0:1-(w-1.7)/1.7;L=L*L*(3-2*L);let R=(b-.12*t-.15)/(.55*t+.25),U=L*(R<0?0:R>1?1:R);if(U<.995&&b>-.35*t){let r=Math.hypot(n*S+g*C+y*T,n*E+g*D+y*O)/(.5*t),i=(1-U)*(r<.5?1:r>1.3?0:(1.3-r)*1.25)*(b<0?1+b/(.35*t):1);if(i>0){let t=m[e]*.3*i;V+=t;let n=j[e];H+=t*(n<0?1:.5*(n+M[e]))}}if(U<.004)continue;let W=Math.min(1,x*t*t*.6/(b*b));_[N]=b,v[N]=W,A[N]=L,h[N++]=e,z+=W,W>.02&&(B+=W),b<P&&(P=b),b>F&&(F=b)}let U=this.params,W=U.veil>0?Math.min(U.veil,1-Math.exp(-V)):0;if(this._veil+=(W-this._veil)*.2,V>1e-4&&(this._veilShade+=(H/V-this._veilShade)*.2),this.veilMesh.visible=this._veil>.004,this.veilUniforms.uVeil.value.set(this._veil,this._veilShade,0,0),this.veilMesh.visible&&this._veilLamps(r,i,a),this.stage){let e=this.stage.scale*this.stage.scale;z*=e,B*=e}this.overdraw=z;let G=U.fillBudget,K=z>G&&B>0?Math.min(1,Math.max(.06,(G-(z-B))/B)):1;this._keep+=(K-this._keep)*.15;let q=this._keep,J=U.cameraClear>.9?1/(U.cameraClear-.8):0,Y=h;if(this.quality!==`low`&&N>1){let e=R,t=2047/Math.max(.001,F-P);y.fill(0,0,2049);for(let e=0;e<N;e++)y[((F-_[e])*t|0)+1]++;for(let t=0;t<e;t++)y[t+1]+=y[t];for(let e=0;e<N;e++)g[y[(F-_[e])*t|0]++]=e;Y=g}let X=this._buf,ee=this.rot,Z=this.seed,te=this.age,ne=this.shadeHi,re=this.shadeLo,ie=this.gy,ae=this.tr,oe=this.tg,se=this.tb,ce=this.dx,le=this.dy,ue=this.dz,de=Y===g,Q=0,fe=0;for(let e=0;e<N;e++){let t=de?g[e]:e,n=h[t],r=m[n]*A[t];if(J>0){let e=(_[t]-.8)*J;e<1&&(r*=e<0?.15:.15+.85*e*e*(3-2*e))}let i=(v[t]-.02)*5,a=i<0?0:i>1?1:i;if(q<.995&&a>0){let e=1-(1-q)*a,t=(e-Z[n]*61.803%1)/.14+.5;if(t<=0)continue;r*=Math.min(1/e,1.6)*(t>1?1:t)}X[Q]=l[n],X[Q+1]=u[n],X[Q+2]=d[n],X[Q+3]=p[n],X[Q+4]=ee[n],X[Q+5]=r,X[Q+6]=Z[n],X[Q+7]=te[n]/f[n],X[Q+8]=ae[n],X[Q+9]=oe[n],X[Q+10]=se[n],X[Q+11]=a;let o=ne[n];X[Q+16]=o<0?1:o,X[Q+17]=o<0?1:re[n],X[Q+18]=0,X[Q+19]=0,X[Q+12]=ie[n],X[Q+13]=ce[n],X[Q+14]=le[n],X[Q+15]=ue[n],Q+=L,fe++}this.drawn=fe,this.geometry.instanceCount=fe,w(this._ib,Q)}_veilLamps(e,t,n){let r=this.uniforms,i=this.veilUniforms.uVeilLamp.value,a=0,o=0,s=0;if(r.uLampOn.value>.5)for(let i=0;i<B;i++){let c=r.uLampPos.value[i];if(c.w<=0)continue;let l=(c.x-e)**2+(c.y-t)**2+(c.z-n)**2,u=Math.max(0,1-l/(c.w*c.w)),d=u*u/(.35+l),f=r.uLampCol.value[i];a+=f.r*d,o+=f.g*d,s+=f.b*d}for(let i=0;i<r.uSLampN.value;i++){let c=r.uSLampPos.value[i],l=(c.x-e)**2+(c.y-t)**2+(c.z-n)**2,u=Math.max(0,1-l*c.w),d=u*u/(1+l),f=r.uSLampCol.value[i];a+=f.r*d,o+=f.g*d,s+=f.b*d}i.setRGB(a,o,s)}dispose(){(this.mesh.parent||this.scene).remove(this.mesh,this.veilMesh),(this.shadowMesh.parent||this.scene).remove(this.shadowMesh),this.geometry.dispose(),this.material.dispose(),this.veilMaterial.dispose(),this.shadowGeometry.dispose(),this.shadowMaterial.dispose()}};export{ae as TireSmoke};