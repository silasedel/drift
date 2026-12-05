import{Bn as e,Ct as t,Er as n,Fr as r,Ir as i,Jn as a,Kt as o,M as s,Nt as c,Pr as l,S as u,St as d,Tr as f,Xt as p,at as m,et as h,ir as g,ot as _,rr as v,ut as y,zr as b}from"./noise-oXskXbjS.js";import{D as x,E as S,V as C}from"./remote-DBsktNRY.js";import{a as w,i as T,t as E}from"./stage-v-GtfvUz.js";var D=Math.PI*2,O=2048,k=2047,A=O/D,j=512,M=new Float32Array(O);for(let e=0;e<O;e++)M[e]=Math.sin((e+.5)/A);var N=4,P=2,F=256,I=1.6,L=20,R=2048,z=512,B=6,V=8,H=[2,1/1.1,.5],U=[65535,32767,16383],W=null;function G(){if(W)return W;let t=new Uint8Array(221184),r=e=>{let t=e*0x9e3779b1>>>0;return()=>(t=Math.imul(t^t>>>15,0x85ebca77)+0x9e3779b9>>>0,(t>>>8)/16777216)},i=(e,t)=>{let n=r(t),i=new Float32Array(e*e*e);for(let e=0;e<i.length;e++)i[e]=n();return i},o=(e,t,n,r,i)=>{let a=Math.floor(n),o=Math.floor(r),s=Math.floor(i),c=n-a,l=r-o,u=i-s;c=c*c*(3-2*c),l=l*l*(3-2*l),u=u*u*(3-2*u);let d=a%t,f=(d+1)%t,p=o%t,m=(p+1)%t,h=s%t,g=(h+1)%t,_=(n,r,i)=>e[(i*t+r)*t+n],v=_(d,p,h)+(_(f,p,h)-_(d,p,h))*c,y=_(d,m,h)+(_(f,m,h)-_(d,m,h))*c,b=_(d,p,g)+(_(f,p,g)-_(d,p,g))*c,x=_(d,m,g)+(_(f,m,g)-_(d,m,g))*c,S=v+(y-v)*l;return S+(b+(x-b)*l-S)*u},c=(e,t)=>{let n=r(t),i=new Float32Array(e*e*e*3);for(let e=0;e<i.length;e++)i[e]=n();let a=new Float32Array(110592),o=e/48,s=0;for(let t=0;t<48;t++)for(let n=0;n<48;n++)for(let r=0;r<48;r++){let c=(r+.5)*o,l=(n+.5)*o,u=(t+.5)*o,d=Math.floor(c),f=Math.floor(l),p=Math.floor(u),m=9;for(let t=-1;t<=1;t++)for(let n=-1;n<=1;n++)for(let r=-1;r<=1;r++){let a=d+r,o=f+n,s=p+t,h=(((s+e)%e*e+(o+e)%e)*e+(a+e)%e)*3,g=a+i[h]-c,_=o+i[h+1]-l,v=s+i[h+2]-u,y=g*g+_*_+v*v;y<m&&(m=y)}a[s++]=Math.max(0,1-Math.sqrt(m))}return a},l=c(3,1),u=c(6,2),f=c(12,3),p=c(24,4),m=i(4,21),h=i(8,22),g=0,_=0;for(let e=0;e<48;e++)for(let n=0;n<48;n++)for(let r=0;r<48;r++,_++){let i=o(m,4,r/48*4,n/48*4,e/48*4)*.65+o(h,8,r/48*8,n/48*8,e/48*8)*.35,a=l[_]*.5+u[_]*.32+f[_]*.18;a=a*.78+i*.3;let s=u[_]*.42+f[_]*.36+p[_]*.22;a=(a-.46)*2.3+.5,s=(s-.36)*2.3+.5,t[g++]=Math.max(0,Math.min(255,Math.round(a*255))),t[g++]=Math.max(0,Math.min(255,Math.round(s*255)))}let v=new s(t,48,48,48);return v.format=e,v.type=n,v.minFilter=v.magFilter=d,v.wrapS=v.wrapT=v.wrapR=a,v.unpackAlignment=1,v.needsUpdate=!0,W=v}var K=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,q=`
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
}`,ee=new WeakMap;function Y(e){let r=ee.get(e);if(r)return r.texture;let i=N*F,a=P*F,s=new b(i,a,{type:h,depthBuffer:!1,minFilter:d,magFilter:d});r=new b(i,a,{type:n,depthBuffer:!1,generateMipmaps:!0,minFilter:t,magFilter:d}),r.texture.colorSpace=``;let u=new l(N,P),f=new g({vertexShader:K,fragmentShader:q,uniforms:{uGrid:{value:u}},depthTest:!1,depthWrite:!1,toneMapped:!1}),m=new g({vertexShader:K,fragmentShader:J,uniforms:{tA:{value:s.texture},uGrid:{value:u},uTexel:{value:new l(1/i,1/a)}},depthTest:!1,depthWrite:!1,toneMapped:!1}),_=new c(new p(1,1),f);_.frustumCulled=!1;let y=new v;y.add(_);let x=new o(-1,1,1,-1,0,1),S=e.getRenderTarget(),C=e.xr.enabled,w=e.shadowMap.autoUpdate,T=e.autoClear;return e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.autoClear=!0,e.setRenderTarget(s),e.render(y,x),_.material=m,e.setRenderTarget(r),e.render(y,x),e.setRenderTarget(S),e.xr.enabled=C,e.shadowMap.autoUpdate=w,e.autoClear=T,s.dispose(),f.dispose(),m.dispose(),_.geometry.dispose(),ee.set(e,r),r.texture}var te=`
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
${x}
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
}`,ne=`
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
}`,re=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,ie=`
uniform vec3 uSunCol, uAmbCol, uAlbedo, uVeilLamp; uniform float uGain, uShadeMin, uSunMin, uTime;
uniform vec4 uVeil;      // opacity, mean sun transmittance
varying vec2 vUv;
#include <common>
${x}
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
}`,ae=`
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
}`,oe=`
varying vec2 vQ; varying float vS; varying vec3 vSW; varying float vSZ;
${x}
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
}`,se=class{constructor(e,t={}){this.scene=e,this.quality=t.quality===`low`||t.quality===`medium`?t.quality:`high`;let n=this.quality===`low`,a=this.quality===`medium`,o=Math.max(64,t.max??5e3),s=this.max=n?Math.max(64,Math.round(o*.4)):a?Math.max(64,Math.round(o*.65)):o;this.stepDt=t.stepDt??1/120,this.params={minPerMeter:3.2,rate:s*.04,lifeMin:3.5,lifeMax:6.5,sizeStart:n?.5:a?.42:.36,sizeEndMin:n?3:a?2.55:2.2,sizeEndMax:n?5.2:a?4.6:4.2,opacity:n?.27:a?.24:.22,maxAlpha:.6,thinning:.95,inherit:.5,spread:.9,dragLin:1.4,dragQuad:.85,buoyancy:.75,heatTau:1.1,heatFloor:.03,turbulence:.5,wakeTurbulence:1,wakeSize:1.9,wake:1,shadow:1.7,groundShadow:.85,brightness:1,veil:.06,cameraClear:11,erosion:.58,scatter:3,fillBudget:t.fillBudget??(n?9:a?14:20)},this.env={sunDir:new r(.4,.6,.3).normalize(),sunColor:new u(3,2.8,2.5),ambient:new u(.7,.85,1.1),ground:null,wind:new r(.6,0,.2),groundY:null,night:0,ambientGain:1.2},this.time=0,this.frame=0,this.live=0,this.drawn=0,this.overdraw=0,this.stolen=0,this._rs=625341585,this._head=0,this._carry=0,this._emitted=0,this._rateEMA=0,this._lifeScale=1,this._keep=1;let l=19088743;this._rnd=()=>{l=l+0x6d2b79f5|0;let e=Math.imul(l^l>>>15,1|l);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296};let d=()=>new Float32Array(s);this.px=d(),this.py=d(),this.pz=d(),this.vx=d(),this.vy=d(),this.vz=d(),this.dx=d(),this.dy=d(),this.dz=d(),this.age=d(),this.life=d(),this.s0=d(),this.s1=d(),this.size=d(),this.alpha=d(),this.a0=d(),this.rot=d(),this.rotV=d(),this.heat=d(),this.turb=d(),this.seed=d(),this.gy=d(),this.shadeHi=d(),this.shadeLo=d(),this.tr=d(),this.tg=d(),this.tb=d(),this.jx=d(),this.jy=d(),this.jz=d(),this.shT=d(),this.sw=d(),this.fin=d(),this._depth=d(),this._cov=d(),this._near=d(),this._idx=new Uint32Array(s),this._order=new Uint32Array(s),this._free=new Uint32Array(s),this._freeN=s;for(let e=0;e<s;e++)this._free[e]=s-1-e;this._counts=new Uint32Array(Math.max(R,z)+1),this._hash=U.map(e=>new Float32Array(e+1)),this._axis=new r(0,1,0);let h=new p(1,1),v=this.geometry=new m;v.setIndex(h.index),v.setAttribute(`position`,h.attributes.position),v.setAttribute(`uv`,h.attributes.uv),this._buf=new Float32Array(s*L);let b=this._ib=T(new _(this._buf,L,1));v.setAttribute(`aPos`,new y(b,4,0)),v.setAttribute(`aMisc`,new y(b,4,4)),v.setAttribute(`aCol`,new y(b,4,8)),v.setAttribute(`aExt`,new y(b,4,12)),v.setAttribute(`aSh`,new y(b,4,16)),v.instanceCount=0,this.uniforms=f.merge([C.fog,{uAtlas:{value:null},uVol:{value:null},uSunDir:{value:new r(0,1,0)},uSunCol:{value:new u},uAmbCol:{value:new u},uGroundCol:{value:new u},uAlbedo:{value:new u(.8,.8,.8)},uLampPos:{value:Array.from({length:B},()=>new i)},uLampCol:{value:Array.from({length:B},()=>new u(0,0,0))},uSLampPos:{value:Array.from({length:V},()=>new i)},uSLampCol:{value:Array.from({length:V},()=>new u(0,0,0))},uSLampN:{value:0},uTime:{value:0},uLampOn:{value:0},uWrap:{value:.55},uScatter:{value:3},uErode:{value:.5},uNoiseScale:{value:.125},uShadeMin:{value:.07},uSunMin:{value:.3},uYoung:{value:.55},uGain:{value:1},uBillow:{value:5},uSunStep:{value:.06},uSunDirW:{value:new r(0,1,0)},uShadeAxis:{value:null}}]),this.uniforms.uVol.value=G(),this.uniforms.uShadeAxis.value=this._axis,Object.assign(this.uniforms,S.uniforms),this.material=new g({vertexShader:te,fragmentShader:ne,uniforms:this.uniforms,defines:n?{SMOKE_LOW:1}:{},transparent:!0,depthWrite:!1,depthTest:!0,fog:!1,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let x=this.uniforms;this.veilUniforms={uSunCol:x.uSunCol,uAmbCol:x.uAmbCol,uAlbedo:x.uAlbedo,uGain:x.uGain,uShadeMin:x.uShadeMin,uSunMin:x.uSunMin,uTime:x.uTime,uVeil:{value:new i(0,1,0,0)},uVeilLamp:{value:new u(0,0,0)},...S.uniforms},this.veilMaterial=new g({vertexShader:re,fragmentShader:ie,uniforms:this.veilUniforms,transparent:!0,depthWrite:!1,depthTest:!1,fog:!1,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205}),this.veilMesh=new c(h,this.veilMaterial),this.veilMesh.name=`TireSmokeVeil`,this.veilMesh.userData.fxMainOnly=!0,this.veilMesh.frustumCulled=!1,this.veilMesh.renderOrder=21,this.veilMesh.matrixAutoUpdate=!1,this.veilMesh.visible=!1,this._veil=0,this._veilShade=1,this.stage=null,this._sLamps=[],this.emitGain=1,this.emitTint=null;let w=this.mesh=new c(v,this.material);w.name=`TireSmoke`,w.frustumCulled=!1,w.renderOrder=20,w.castShadow=!1,w.receiveShadow=!1,w.matrixAutoUpdate=!1,w.onBeforeRender=e=>{this.uniforms.uAtlas.value||(this.uniforms.uAtlas.value=Y(e))},t.renderer&&this.prewarm(t.renderer),e.add(w,this.veilMesh);let E=this.shadowGeometry=new m;E.setIndex(h.index),E.setAttribute(`position`,h.attributes.position),this._sbuf=new Float32Array(s*5);let D=this._sib=T(new _(this._sbuf,5,1));E.setAttribute(`aP`,new y(D,4,0)),E.setAttribute(`aS`,new y(D,1,4)),E.instanceCount=0,this.shadowUniforms=f.merge([C.fog,{uAxis:{value:new r(1,0,1)}}]),Object.assign(this.shadowUniforms,S.uniforms),this.shadowMaterial=new g({vertexShader:ae,fragmentShader:oe,uniforms:this.shadowUniforms,fog:!0,toneMapped:!1,transparent:!0,depthWrite:!1,depthTest:!0,side:2,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-3,blending:5,blendEquation:100,blendSrc:200,blendDst:202,blendSrcAlpha:200,blendDstAlpha:201});let O=this.shadowMesh=new c(E,this.shadowMaterial);O.name=`TireSmokeShadow`,O.frustumCulled=!1,O.renderOrder=-6,O.matrixAutoUpdate=!1,e.add(O),this._applyEnv()}prewarm(e){this.uniforms.uAtlas.value=Y(e)}setEnvironment(e={}){let t=this.env;e.sunDir&&t.sunDir.copy(e.sunDir).normalize(),e.sunColor&&t.sunColor.copy(e.sunColor),e.ambient&&t.ambient.copy(e.ambient),e.ground!==void 0&&(t.ground=e.ground?(t.ground||new u).copy(e.ground):null),e.wind&&t.wind.copy(e.wind),e.groundY!==void 0&&(t.groundY=typeof e.groundY==`function`?e.groundY:null),e.night!==void 0&&(t.night=Math.min(1,Math.max(0,e.night))),this._applyEnv()}_applyEnv(){let e=this.env,t=this.uniforms,n=1/Math.PI,r=e.night,i=t.uSunCol.value,a=t.uAmbCol.value,o=t.uGroundCol.value;t.uSunDir.value.copy(e.sunDir),t.uSunDirW.value.copy(e.sunDir),i.copy(e.sunColor).multiplyScalar(n),a.copy(e.ambient).multiplyScalar(n);let s=.2126*i.r+.7152*i.g+.0722*i.b,c=1-r*(1-Math.min(1,.1/(s+1e-6)));i.multiplyScalar(c),s*=c;let l=.45;i.r+=(s-i.r)*l,i.g+=(s-i.g)*l,i.b+=(s-i.b)*l,s=.2126*a.r+.7152*a.g+.0722*a.b;let u=1-r*(1-Math.min(1,.035/(s+1e-6)));if(a.multiplyScalar(u),s*=u,l=.35,a.r+=(s-a.r)*l,a.g+=(s-a.g)*l,a.b+=(s-a.b)*l,a.multiplyScalar(e.ambientGain??1.2),e.ground)o.copy(e.ground).multiplyScalar(n*u);else{let t=Math.max(.05,e.sunDir.y)*c*n*.12,r=u*n*.12;o.setRGB(e.sunColor.r*t+e.ambient.r*r,e.sunColor.g*t+e.ambient.g*r,e.sunColor.b*t+e.ambient.b*r)}}setLight(e,t,n,r=0){if(e<0||e>=B)return;let i=this.uniforms.uLampPos.value[e],a=this.uniforms.uLampCol.value[e];t?i.set(t.x,t.y,t.z,r>0?r:0):i.w=0,n&&a.copy(n);let o=this.uniforms.uLampPos.value,s=0;for(let e=0;e<B;e++)o[e].w>0&&(s=1);this.uniforms.uLampOn.value=s}setSceneLamps(e){let t=this.uniforms,n=Math.min(V,e?e.length:0);this._sLamps=e?e.slice(0,n):[];for(let r=0;r<n;r++){let n=e[r],i=n.distance>0?n.distance:400,a=(n.intensity??1)*.7/Math.PI;t.uSLampPos.value[r].set(n.position.x,n.position.y,n.position.z,1/(i*i)),t.uSLampCol.value[r].copy(n.color).multiplyScalar(a)}t.uSLampN.value=n}setBody(e){if(!e){this.body&&(this.body.on=!1);return}let t=this.body||(this.body={on:!0,x:0,y:0,z:0,h:0,vx:0,vz:0,length:4.5,width:1.8,height:1.35,clearance:.22,c0:0});t.on=!0,t.x=e.x,t.y=e.y,t.z=e.z,t.h=e.h,t.vx=e.vx,t.vz=e.vz,e.length&&(t.length=e.length),e.width&&(t.width=e.width),e.height&&(t.height=e.height),e.clearance!==void 0&&(t.clearance=e.clearance),e.c0!==void 0&&(t.c0=e.c0)}setStage(e){if(this.stage!==e){if((this.mesh.parent||this.scene).remove(this.mesh,this.veilMesh),this.stage=e||null,e){e.add(this.mesh,this.veilMesh),e.adopt(this.material),e.adopt(this.veilMaterial),this.scene.remove(this.shadowMesh),e.add(this.shadowMesh),e.adopt(this.shadowMaterial),this.shadowMesh.renderOrder=1;let t=this.shadowMaterial;t.polygonOffset=!1,t.blendSrc=201,t.blendDst=205,t.blendSrcAlpha=201,t.blendDstAlpha=205}else{this.scene.add(this.mesh,this.veilMesh);for(let e of[this.material,this.veilMaterial])delete e.defines.FX_STAGE,e.needsUpdate=!0;this.material.depthTest=!0}}}emit(e,t,n,r){if(!(n>.01))return;n>1&&(n=1);let i=this.params,a=this._rnd,o=this.max,s=r&&r.dt||this.stepDt,c=r&&r.tint||this.emitTint,l=t?t.x:0,u=t?t.y:0,d=t?t.z:0,f=Math.sqrt(l*l+u*u+d*d),p=n**.75*i.rate*s,m=1,h=f*s*i.minPerMeter;p<h&&(m=p/h,p=h);let g=p+this._carry,_=g|0;if(this._carry=g-_,_===0)return;let v=this.env.groundY,y=v?v(e.x,e.z):0,b=r&&r.size||1,x=this._lifeScale*(.6+.4*n)*(r&&r.life||1),S=i.opacity*(.5+.5*n)*(1+.8*Math.min(1,f/40))*(r&&r.opacity||1)*this.emitGain*m,C=1/(1+f*.22),w=i.spread*(1+1.3*C)+.07*f,T=i.wakeTurbulence*Math.min(5,.9+.8*C*n+.09*f),E=1+1.7*C,O=.14/(1+f*.12);for(let t=0;t<_;t++){let t;this._freeN>0?(t=this._free[--this._freeN],this.live++):(t=this._head,this._head=(t+1)%o,this.stolen++);let r=a()*s,p=a()*D,m=Math.sqrt(a()),h=Math.cos(p)*m,g=Math.sin(p)*m,_=l*i.inherit+h*w,v=d*i.inherit+g*w,C=u*i.inherit+.6+a()*1.9+.03*f,k=i.sizeStart*(.7+.9*a()*a())*b,A=e.x-l*r+h*.1+_*r,j=e.z-d*r+g*.1+v*r;this.px[t]=A,this.pz[t]=j,this.py[t]=Math.max(e.y,y)+k*.3+a()*.06+C*r,this.vx[t]=_,this.vy[t]=C,this.vz[t]=v,this.dx[t]=0,this.dy[t]=0,this.dz[t]=0,this.age[t]=r;let M=a();this.life[t]=(i.lifeMin+(i.lifeMax-i.lifeMin)*M*Math.sqrt(M))*x,this.s0[t]=k,this.size[t]=k;let N=k+Math.min(i.wakeSize,f*.045)*(.75+.5*a());this.sw[t]=N,this.fin[t]=O,this.s1[t]=Math.max(N*1.8,(i.sizeEndMin+(i.sizeEndMax-i.sizeEndMin)*a())*(.75+.25*n)*b),this.a0[t]=Math.min(i.maxAlpha,S*(.8+.4*a())),this.alpha[t]=0,this.rot[t]=a()*D,this.rotV[t]=(a()-.5)*2.4,this.heat[t]=E*(.9+.2*a()),this.turb[t]=T*(.9+.2*a()),this.jx[t]=0,this.jy[t]=0,this.jz[t]=0,this.seed[t]=a(),this.gy[t]=y,this.shadeHi[t]=-1,this.shadeLo[t]=-1,c?(this.tr[t]=c.r,this.tg[t]=c.g,this.tb[t]=c.b):this.tr[t]=this.tg[t]=this.tb[t]=1}this._emitted+=_}clear(){this.life.fill(0),this.alpha.fill(0),this.live=0,this.drawn=0,this._carry=0,this._emitted=0,this._rateEMA=0,this._lifeScale=1,this._head=0,this._freeN=this.max;for(let e=0;e<this.max;e++)this._free[e]=this.max-1-e;this.geometry.instanceCount=0,this.shadowGeometry.instanceCount=0,this._veil=0,this.veilMesh.visible=!1}update(e,t){if(e>0){e>.05&&(e=.05),this._simulate(e);let t=this.params,n=this._emitted/e;this._emitted=0,n>this._rateEMA?this._rateEMA=n:this._rateEMA+=(n-this._rateEMA)*Math.min(1,e*1.5);let r=t.lifeMin+(t.lifeMax-t.lifeMin)*.4,i=this._rateEMA*r;this._lifeScale=i>this.max*.88?Math.max(.3,this.max*.88/i):1,this.quality!==`high`&&this.frame&1||(this._sunShade(),this._groundShadow()),this.frame++,this.uniforms.uTime.value=this.time}let n=this.uniforms,r=this.params;n.uGain.value=r.brightness,n.uErode.value=r.erosion,n.uScatter.value=r.scatter,t&&this._fill(t)}_simulate(e){let t=this.max,n=this.params,r=this.env,i=this.px,a=this.py,o=this.pz,s=this.vx,c=this.vy,l=this.vz,u=this.dx,d=this.dy,f=this.dz,p=this.age,m=this.life,h=this.s0,g=this.s1,_=this.size,v=this.alpha,y=this.a0,b=this.sw,x=this.fin,S=this.rot,C=this.rotV,w=this.heat,T=this.turb,E=this.gy,O=this.jx,N=this.jy,P=this.jz,F=this.time+=e,I=Math.exp(-e/.45),L=Math.sqrt(1-I*I)*1.732/0x80000000,R=this._rs|0,z=r.wind.x,B=r.wind.y,V=r.wind.z,H=r.groundY,U=this.frame&7,W=D/7.5,G=D/2.6,K=z*F,q=V*F,J=F*.33,ee=F*.27,Y=F*.21,te=F*.9,ne=F*.7,re=F*1.1,ie=n.turbulence,ae=n.dragLin*e,oe=n.dragQuad*e,se=n.buoyancy*e,ce=Math.exp(-e/n.heatTau),le=n.heatFloor,ue=Math.exp(-e/.8),de=Math.exp(-e/2.2),fe=n.thinning,pe=this._free,X=this._freeN,Z=this.body,me=!!(Z&&Z.on),he=0,ge=0,_e=0,ve=0,ye=1,be=0,xe=0,Q=0,Se=0,Ce=0,we=1,Te=1,Ee=1,De=5,Oe=2,ke=.9,Ae=.2,$=1.3,je=0,Me=0,Ne=0,Pe=1,Fe=1,Ie=1,Le=.7;if(me){if(he=Z.x,ge=Z.y,_e=Z.z,ve=Math.sin(Z.h),ye=Math.cos(Z.h),be=Z.vx,xe=Z.vz,Q=Math.hypot(be,xe),Oe=Z.length*.5,ke=Z.width*.5,Ae=Z.clearance,$=Z.height,je=Z.c0||0,Pe=1/(Oe*.96),Fe=1/(ke*.98),Ie=1/(.56*($-Ae)),Le=Ae+.5*($-Ae),Q>.5){Se=-be/Q,Ce=-xe/Q;let e=Math.abs(Se*ve+Ce*ye),t=ke*2*e+Oe*2*Math.sqrt(Math.max(0,1-e*e));we=.55*Math.sqrt(t*($-Ae*.5)),Te=we*we*we,Ee=.55*t+.25,De=(Z.length*1.1+.22*Q)*n.wake,Ne=Math.min(.85,.5+.012*Q)*Math.min(1,n.wake)}let e=4+Oe+De*3;Me=e*e}let Re=0;for(let n=0;n<t;n++){let t=m[n];if(t<=0)continue;let r=p[n]+e;if(r>=t){m[n]=0,v[n]=0,pe[X++]=n;continue}p[n]=r,Re++;let D=i[n],F=a[n],Z=o[n];H&&(n&7)===U&&(E[n]=H(D,Z));let Oe=E[n],$=T[n],ze=ie+.3*$,Be=.35*ie+.55*$,Ve=(D-K)*W+J,He=F*W+ee,Ue=(Z-q)*W+Y,We=M[Ve*A&k],Ge=M[Ve*A+j&k],Ke=M[He*A&k],qe=M[He*A+j&k],Je=M[Ue*A&k],Ye=M[Ue*A+j&k],Xe=(F+.6*D-.6*K)*G-te,Ze=(Z-q-.5*F)*G+ne,Qe=(D-K+.4*Z-.4*q)*G+re,$e=M[Xe*A&k],et=M[Xe*A+j&k],tt=M[Ze*A&k],nt=M[Ze*A+j&k],rt=M[Qe*A&k],it=M[Qe*A+j&k],at=z+ze*(Je+.6*qe)+Be*(.8*tt+.7*et),ot=ze*(.8*We+Ye)*.7+Be*(rt+.6*nt),st=V+ze*(.6*Ke+.8*Ge)+Be*(.7*$e+it),ct=F-Oe;ot=B+ot*(ct<1.2?.2+ct*.667:1);let lt=0,ut=0,dt=0,ft=0,pt=0;if(me){let t=D-he,r=Z-_e,i=t*t+r*r;if(i<Me){let a=F-ge;if(Q>.5){let e=a-.55,n=Math.sqrt(i+e*e),o=n<we?we:n,s=Te/(2*o*o*o),c=1/(n+1e-4),l=(be*t+xe*r)*c;at+=s*(3*l*t*c-be),ot+=s*3*l*e*c*(ct<1?ct:1),st+=s*(3*l*r*c-xe);let u=t*Se+r*Ce;if(u>-.5){let e=r*Se-t*Ce,n=Ee+.24*u,i=1.25+.13*u,o=e/n,s=Math.exp(-o*o),c=Ne*Math.exp(-(u>0?u:0)/De)*s*(a<i?1:Math.exp(-(a-i)*1.6))*(u<0?1+u*2:1);if(c>.004){at+=be*c,st+=xe*c;let e=a<i?a/i:1,t=Q*c*.42,n=-o*Math.cos(e*3.14159)*t;at+=-Ce*n,st+=Se*n,ot+=(1-2*o*o)*Math.sin(e*3.14159)*t*.55,pt=.16*Q*c}}}let o=_[n],s=o<.5?1:o>1.3?0:(1.3-o)*1.25;if(s>0&&a>Ae){let n=t*ve+r*ye-je,i=r*ve-t*ye,o=n*Pe,c=i*Fe,l=(a-Le)*Ie,u=o*o+c*c+l*l;if(u<1){let t=o*Pe,n=c*Fe,r=l*Ie;r<0&&(r=0);let i=Math.sqrt(t*t+n*n+r*r);if(i>1e-4){let a=(1-Math.sqrt(u))*ke,o=(a<2.5*e?a:2.5*e)*s/i;lt=(t*ve-n*ye)*o,ut=r*o,dt=(t*ye+n*ve)*o,ft=s}}}}}let mt=s[n]-at,ht=c[n]-ot,gt=l[n]-st,_t=Math.sqrt(mt*mt+ht*ht+gt*gt),vt=1/(1+ae+oe*_t),yt=w[n],bt=at+mt*vt,xt=ot+ht*vt+se*yt,St=st+gt*vt,Ct=bt,wt=xt,Tt=St;if(ft>0){let t=(e*4>1?1:e*4)*ft;Ct+=(be-Ct)*t,Tt+=(xe-Tt)*t,D+=lt,F+=ut,Z+=dt}s[n]=Ct,c[n]=wt,l[n]=Tt,w[n]=le+(yt-le)*ce,T[n]=($>pt?$:pt)*ue;let Et=(.45*ie+.42*$)*L;R^=R<<13,R^=R>>17,R^=R<<5;let Dt=O[n]*I+R*Et;R^=R<<13,R^=R>>17,R^=R<<5;let Ot=N[n]*I+R*Et*.7;R^=R<<13,R^=R>>17,R^=R<<5;let kt=P[n]*I+R*Et;O[n]=Dt,N[n]=Ot,P[n]=kt,D+=(Ct+Dt)*e,F+=(wt+Ot)*e,Z+=(Tt+kt)*e;let At=r/t,jt=r*11,Mt=b[n],Nt=h[n]+(Mt-h[n])*(1-1/(1+jt+.5*jt*jt))+(g[n]-Mt)*Math.sqrt(At)*(.7+.3*At);_[n]=Nt;let Pt=Oe+Nt*.3;if(F<Pt&&(F+=(Pt-F)*Math.min(1,e*12),F<Oe+Nt*.18&&(F=Oe+Nt*.18),c[n]<0&&(c[n]*=.5)),D!==D||F!==F||Z!==Z){m[n]=0,v[n]=0,pe[X++]=n,Re--;continue}i[n]=D,a[n]=F,o[n]=Z,u[n]+=(Ct-z)*e,d[n]+=wt*e,f[n]+=(Tt-V)*e,S[n]+=C[n]*e,C[n]*=de;let Ft=Nt>Mt?y[n]*(Mt/Nt)**+fe:y[n],It=x[n];if(r<It){let e=r/It;Ft*=e*e*(3-2*e)}if(At>.55){let e=(1-At)/.45;Ft*=e*e*(3-2*e)}v[n]=Ft}this.live=Re,this._rs=R,this._freeN=X}_sunShade(){let e=this.max,t=this.env.sunDir,n=this.params.shadow,r=this.px,i=this.py,a=this.pz,o=this.life,s=this.size,c=this.alpha,l=this._idx,u=this._order,d=this._depth,f=this._counts,p=0,m=1;Math.abs(t.y)>.9&&(p=1,m=0);let h=m*t.z-0*t.y,g=0*t.x-p*t.z,_=p*t.y-m*t.x,v=1/Math.hypot(h,g,_);h*=v,g*=v,_*=v;let y=t.y*_-t.z*g,b=t.z*h-t.x*_,x=t.x*g-t.y*h,S=0,C=1/0,w=-1/0;for(let n=0;n<e;n++){if(o[n]<=0)continue;let e=r[n]*t.x+i[n]*t.y+a[n]*t.z;d[S]=e,l[S++]=n,e<C&&(C=e),e>w&&(w=e)}if(S===0)return;let T=z,E=511/Math.max(.001,w-C);f.fill(0,0,513);for(let e=0;e<S;e++)f[((w-d[e])*E|0)+1]++;for(let e=0;e<T;e++)f[e+1]+=f[e];for(let e=0;e<S;e++)u[f[(w-d[e])*E|0]++]=l[e];let D=this._hash,O=H,k=U;D[0].fill(0),D[1].fill(0),D[2].fill(0);let A=D[0],j=D[1],M=D[2],N=this.shadeHi,P=this.shadeLo,F=this.shT,I=this.quality===`high`?.3:.5;this._axis.set(y,b,x);for(let e=0;e<S;e++){let t=u[e],o=r[t],l=i[t],d=a[t],f=s[t],p=o*h+l*g+d*_,m=o*y+l*b+d*x,v=f*.36,S=0,C=0;for(let e=0;e<3;e++){let t=e===0?A:e===1?j:M,n=k[e],r=O[e],i=p*r,a=Math.floor(i),o=i-a,s=Math.imul(a,73856093),c=Math.imul(a+1,73856093),l=(m+v)*r,u=Math.floor(l),d=l-u,f=Math.imul(u,19349663),h=Math.imul(u+1,19349663);S+=(t[(s^f)&n]*(1-o)+t[(c^f)&n]*o)*(1-d)+(t[(s^h)&n]*(1-o)+t[(c^h)&n]*o)*d,l=(m-v)*r,u=Math.floor(l),d=l-u,f=Math.imul(u,19349663),h=Math.imul(u+1,19349663),C+=(t[(s^f)&n]*(1-o)+t[(c^f)&n]*o)*(1-d)+(t[(s^h)&n]*(1-o)+t[(c^h)&n]*o)*d}let w=Math.exp(-S*n*.125),T=w*w,E=T*T,D=.13*w+.29*T*w+.58*E*E;w=Math.exp(-C*n*.125),T=w*w,E=T*T;let L=.13*w+.29*T*w+.58*E*E;F[t]=Math.exp(-.5*(S+C)),N[t]<0?(N[t]=D,P[t]=L):(N[t]+=(D-N[t])*I,P[t]+=(L-P[t])*I);let R=f<1.2?0:f<2.8?1:2,z=R===0?A:R===1?j:M,B=k[R],V=O[R],H=c[t]*f*f*.55*V*V,U=p*V,W=Math.floor(U),G=U-W,K=m*V,q=Math.floor(K),J=K-q,ee=Math.imul(W,73856093),Y=Math.imul(W+1,73856093),te=Math.imul(q,19349663),ne=Math.imul(q+1,19349663);z[(ee^te)&B]+=H*(1-G)*(1-J),z[(Y^te)&B]+=H*G*(1-J),z[(ee^ne)&B]+=H*(1-G)*J,z[(Y^ne)&B]+=H*G*J}}_groundShadow(){let e=this.env,t=e.sunDir,n=this.params,r=this.shadowGeometry,i=n.groundShadow*(1-e.night)*Math.min(1,Math.max(0,(t.y-.04)*8));if(!(i>.01)||this.live===0){r.instanceCount=0,this.shadowMesh.visible=!1;return}this.shadowMesh.visible=!0;let a=this.max,o=this.px,s=this.py,c=this.pz,l=this.life,u=this.size,d=this.alpha,f=this.gy,p=this.shT,m=this.shadeHi,h=e=>.2126*e.r+.7152*e.g+.0722*e.b,g=h(e.sunColor)*Math.max(.05,t.y),_=h(e.ambient),v=Math.min(.9,Math.max(.08,_/(_+g+1e-6))),y=Math.max(.12,t.y),b=Math.hypot(t.x,t.z)||1;this.shadowUniforms.uAxis.value.set(t.x/b,t.z/b,Math.min(5,1/y));let x=t.x/y,S=t.z/y,C=this._sbuf,T=0,E=0;for(let e=0;e<a;e++){if(l[e]<=0||m[e]<0)continue;let t=p[e],n=(1-v)*t/(v+(1-v)*t),r=d[e]*.55*n*i;if(r<.004)continue;let a=f[e],h=s[e]-a;C[T]=o[e]-x*h,C[T+1]=a+.02,C[T+2]=c[e]-S*h,C[T+3]=u[e]*.78,C[T+4]=r,T+=5,E++}r.instanceCount=E,w(this._sib,T)}_fill(e){e.updateWorldMatrix(!0,!1);let t=this.max,n=e.matrixWorld.elements,r=n[12],i=n[13],a=n[14],o=-n[8],s=-n[9],c=-n[10],l=this.px,u=this.py,d=this.pz,f=this.life,p=this.size,m=this.alpha,h=this._idx,g=this._order,_=this._depth,v=this._cov,y=this._counts,b=e.projectionMatrix.elements,x=e.isPerspectiveCamera?b[0]*b[5]*.25:0,S=n[0],C=n[1],T=n[2],E=n[4],D=n[5],O=n[6],k=e.isPerspectiveCamera?b[5]*.5:0,A=this._near,j=this.shadeHi,M=this.shadeLo,N=0,P=1/0,F=-1/0,z=0,B=0,V=0,H=0;for(let e=0;e<t;e++){if(f[e]<=0||m[e]<.004)continue;let t=p[e]*I,n=l[e]-r,g=u[e]-i,y=d[e]-a,b=n*o+g*s+y*c,w=b>.05?t*k/b:99,L=w<1.7?1:w>3.4?0:1-(w-1.7)/1.7;L=L*L*(3-2*L);let R=(b-.12*t-.15)/(.55*t+.25),U=L*(R<0?0:R>1?1:R);if(U<.995&&b>-.35*t){let r=Math.hypot(n*S+g*C+y*T,n*E+g*D+y*O)/(.5*t),i=(1-U)*(r<.5?1:r>1.3?0:(1.3-r)*1.25)*(b<0?1+b/(.35*t):1);if(i>0){let t=m[e]*.3*i;V+=t;let n=j[e];H+=t*(n<0?1:.5*(n+M[e]))}}if(U<.004)continue;let W=Math.min(1,x*t*t*.6/(b*b));_[N]=b,v[N]=W,A[N]=L,h[N++]=e,z+=W,W>.02&&(B+=W),b<P&&(P=b),b>F&&(F=b)}let U=this.params,W=U.veil>0?Math.min(U.veil,1-Math.exp(-V)):0;if(this._veil+=(W-this._veil)*.2,V>1e-4&&(this._veilShade+=(H/V-this._veilShade)*.2),this.veilMesh.visible=this._veil>.004,this.veilUniforms.uVeil.value.set(this._veil,this._veilShade,0,0),this.veilMesh.visible&&this._veilLamps(r,i,a),this.stage){let e=this.stage.scale*this.stage.scale;z*=e,B*=e}this.overdraw=z;let G=U.fillBudget,K=z>G&&B>0?Math.min(1,Math.max(.06,(G-(z-B))/B)):1;this._keep+=(K-this._keep)*.15;let q=this._keep,J=U.cameraClear>.9?1/(U.cameraClear-.8):0,ee=h;if(this.quality!==`low`&&N>1){let e=R,t=2047/Math.max(.001,F-P);y.fill(0,0,2049);for(let e=0;e<N;e++)y[((F-_[e])*t|0)+1]++;for(let t=0;t<e;t++)y[t+1]+=y[t];for(let e=0;e<N;e++)g[y[(F-_[e])*t|0]++]=e;ee=g}let Y=this._buf,te=this.rot,ne=this.seed,re=this.age,ie=this.shadeHi,ae=this.shadeLo,oe=this.gy,se=this.tr,ce=this.tg,le=this.tb,ue=this.dx,de=this.dy,fe=this.dz,pe=ee===g,X=0,Z=0;for(let e=0;e<N;e++){let t=pe?g[e]:e,n=h[t],r=m[n]*A[t];if(J>0){let e=(_[t]-.8)*J;e<1&&(r*=e<0?.15:.15+.85*e*e*(3-2*e))}let i=(v[t]-.02)*5,a=i<0?0:i>1?1:i;if(q<.995&&a>0){let e=1-(1-q)*a,t=(e-ne[n]*61.803%1)/.14+.5;if(t<=0)continue;r*=Math.min(1/e,1.6)*(t>1?1:t)}Y[X]=l[n],Y[X+1]=u[n],Y[X+2]=d[n],Y[X+3]=p[n],Y[X+4]=te[n],Y[X+5]=r,Y[X+6]=ne[n],Y[X+7]=re[n]/f[n],Y[X+8]=se[n],Y[X+9]=ce[n],Y[X+10]=le[n],Y[X+11]=a;let o=ie[n];Y[X+16]=o<0?1:o,Y[X+17]=o<0?1:ae[n],Y[X+18]=0,Y[X+19]=0,Y[X+12]=oe[n],Y[X+13]=ue[n],Y[X+14]=de[n],Y[X+15]=fe[n],X+=L,Z++}this.drawn=Z,this.geometry.instanceCount=Z,w(this._ib,X)}_veilLamps(e,t,n){let r=this.uniforms,i=this.veilUniforms.uVeilLamp.value,a=0,o=0,s=0;if(r.uLampOn.value>.5)for(let i=0;i<B;i++){let c=r.uLampPos.value[i];if(c.w<=0)continue;let l=(c.x-e)**2+(c.y-t)**2+(c.z-n)**2,u=Math.max(0,1-l/(c.w*c.w)),d=u*u/(.35+l),f=r.uLampCol.value[i];a+=f.r*d,o+=f.g*d,s+=f.b*d}for(let i=0;i<r.uSLampN.value;i++){let c=r.uSLampPos.value[i],l=(c.x-e)**2+(c.y-t)**2+(c.z-n)**2,u=Math.max(0,1-l*c.w),d=u*u/(1+l),f=r.uSLampCol.value[i];a+=f.r*d,o+=f.g*d,s+=f.b*d}i.setRGB(a,o,s)}dispose(){(this.mesh.parent||this.scene).remove(this.mesh,this.veilMesh),(this.shadowMesh.parent||this.scene).remove(this.shadowMesh),this.geometry.dispose(),this.material.dispose(),this.veilMaterial.dispose(),this.shadowGeometry.dispose(),this.shadowMaterial.dispose()}};export{se as TireSmoke};