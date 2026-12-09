import{$t as e,Dr as t,Ft as n,Lr as r,Pt as i,Qt as a,ct as o,ft as s,or as c,st as l,w as u}from"./noise-B-5XqL9p.js";import{K as d}from"./remote-CTLw29_p.js";import{a as f,i as p,t as m}from"./stage-BMBsGq8j.js";var h=Math.PI*2,g=320,_=12,v=12,y=64,b=120,x=8,S=`
attribute vec4 aPos; attribute vec4 aMisc; attribute vec4 aCol;
uniform vec3 uFlashPos; uniform vec3 uFlashCol;
varying vec2 vUv; varying vec4 vMisc; varying vec3 vCol; varying vec2 vSoft;
#ifdef USE_FOG
  varying float vFogDepth;
#endif
void main(){
  float c = cos(aMisc.x), s = sin(aMisc.x);
  vec2 q = position.xy; vec2 rq = vec2(c*q.x - s*q.y, s*q.x + c*q.y) * aPos.w;
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  float depth = -mv.z;
  mv.xy += rq;
  gl_Position = projectionMatrix * mv;
  vUv = uv * 2.0 - 1.0;
  float nearFade = clamp((depth - 0.1) / (0.4 + aPos.w), 0.0, 1.0);
  vMisc = vec4(aMisc.y * nearFade, aMisc.z, aMisc.w, 0.0);
  vSoft = vec2(depth, 0.03 + 0.3 * aPos.w);
  vec3 d = aPos.xyz - uFlashPos;
  vCol = aCol.rgb + uFlashCol * (aCol.a / (0.08 + dot(d, d) * 4.0));
  #ifdef USE_FOG
    vFogDepth = depth;
  #endif
}`,C=`
uniform float uTime;
varying vec2 vUv; varying vec4 vMisc; varying vec3 vCol; varying vec2 vSoft;
${m}
#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
#include <common>
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
void main(){
  float r = length(vUv);
  vec2 q = vUv * 1.7 + vec2(vMisc.y * 37.0, vMisc.y * 91.0);
  float n = n2(q + uTime * 0.5) * 0.6 + n2(q * 2.3 - uTime * 0.7) * 0.4;
  float d = (1.0 - smoothstep(0.1, 0.95, r + (n - 0.5) * (0.7 + 0.5 * vMisc.z))) * (1.0 - smoothstep(0.7, 0.98, r));
  float a = min(d * d * vMisc.x * fxSoft(vSoft.x, vSoft.y), 0.95);
  if (a < 0.002) discard;
  // a little shading so puffs are not flat: brighter top, darker core underside
  vec3 col = vCol * (0.86 + 0.22 * vUv.y + 0.12 * (n - 0.5));
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogF = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col = mix(col, fogColor, fogF);
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`,w=`
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ;
void main(){
  // every hot thing is a streak from A to B, padded by its width and turned to the camera: a round blob when seen
  // end-on or when it is not moving, a tongue when it is
  vec3 a = (viewMatrix * vec4(aA.xyz, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(aB.xyz, 1.0)).xyz;
  vec2 q = position.xy;                         // -0.5..0.5
  vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
  float w = aA.w;
  vec3 p = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = uv; vC = aC; vKind = aB.w; vZ = -p.z;
}`,T=`
uniform float uTime; uniform float uGain;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ;
${m}
#include <common>
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
vec3 flameRamp(float t){
  // t: 0 cool edge → 1 core
  vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.50, 0.08), smoothstep(0.0, 0.45, t));
  c = mix(c, vec3(1.0, 0.86, 0.45), smoothstep(0.4, 0.8, t));
  return mix(c, vec3(1.0, 0.97, 0.88), smoothstep(0.78, 1.0, t));
}
void main(){
  float I = vC.x, seed = vC.y, k = vC.z;
  vec3 col; float a;
  if (vKind < 0.5) {
    // --- a parcel of burning gas. vC = (heat 1 → 0, seed, blue share, brightness)
    vec2 p = vUv * 2.0 - 1.0; float r2 = dot(p, p), T = vC.x;
    float n = n2(p * 2.3 + seed * 31.0 + vec2(uTime * 13.0, -uTime * 9.0));
    float body = exp(-r2 * (2.0 + 2.2 * (1.0 - T))) * (1.0 - smoothstep(0.55, 1.0, sqrt(r2) + (n - 0.5) * 0.7));
    vec3 c = flameRamp(clamp(T * (0.5 + 0.7 * body), 0.0, 1.0));
    c = mix(c, vec3(0.20, 0.42, 1.0) * 1.25, vC.z * smoothstep(0.5, 1.0, T) * (1.0 - 0.55 * body));
    col = c * body * vC.w * uGain;
  } else {
    // --- spark streak
    float y = vUv.y * 2.0 - 1.0;
    float s = (1.0 - smoothstep(0.0, 1.0, abs(y))) * smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
    col = mix(vec3(1.0, 0.75, 0.35), vec3(1.0, 0.25, 0.04), smoothstep(0.2, 1.0, k)) * s * I * (1.0 - k * k) * uGain * 1.2;
  }
  col *= fxSoft(vZ, 0.06);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,E={on:!1,x:0,y:0,z:0},D=new r,O=new i;function k(e){e.updateWorldMatrix(!0,!0),O.copy(e.matrixWorld).invert();let t=[],n=1e9,r=-1e9,a=1e9,o=-1e9;if(e.traverse(e=>{if(!e.isMesh||!e.geometry||!e.geometry.attributes.position||e.isInstancedMesh||e.material&&e.material.transparent&&!/glass/i.test(e.material.name||e.userData.role||``))return;let s=e.geometry.attributes.position,c=s.count,l=Math.max(1,Math.floor(c/6e3)),u=new i().multiplyMatrices(O,e.matrixWorld);for(let e=0;e<c;e+=l)D.fromBufferAttribute(s,e).applyMatrix4(u),t.push(D.x,D.y,D.z),D.x<n&&(n=D.x),D.x>r&&(r=D.x),D.z<a&&(a=D.z),D.z>o&&(o=D.z)}),t.length<30||r-n<.5||o-a<1)return null;let s=new Float32Array(432).fill(-1e9),c=new Float32Array(432).fill(1e9),l=12/(r-n),u=36/(o-a);for(let e=0;e<t.length;e+=3){let r=Math.min(11,(t[e]-n)*l|0),i=Math.min(35,(t[e+2]-a)*u|0)*12+r;t[e+1]>s[i]&&(s[i]=t[e+1]),t[e+1]<c[i]&&(c[i]=t[e+1])}let d=new Float32Array(432).fill(-1e9),f=new Float32Array(432).fill(1e9);for(let e=0;e<36;e++)for(let t=0;t<12;t++)for(let n=-1;n<=1;n++)for(let r=-1;r<=1;r++){let i=t+r,a=e+n;if(i<0||a<0||i>=12||a>=36)continue;let o=a*12+i,l=e*12+t;s[o]>d[l]&&(d[l]=s[o]),c[o]<f[l]&&(f[l]=c[o])}let p=0;for(let e=0;e<d.length;e++)d[e]>p&&(p=d[e]);return{NX:12,NZ:36,x0:n,x1:r,z0:a,z1:o,sx:l,sz:u,T:d,B:f,H:p,cx:(n+r)/2,w:r-n,len:o-a}}function A(e,t,n,r,i){return i.x=e[0]*t+e[4]*n+e[8]*r+e[12],i.y=e[1]*t+e[5]*n+e[9]*r+e[13],i.z=e[2]*t+e[6]*n+e[10]*r+e[14],i}var j={x:0,y:0,z:0};function M(e,t,n,r,i,a,o,s){let c=A(i,t.x[n],t.y[n],t.z[n],j);if(c.x<=e.x0||c.x>=e.x1||c.z<=e.z0||c.z>=e.z1)return;let l=Math.min(e.NX-1,(c.x-e.x0)*e.sx|0),u=Math.min(e.NZ-1,(c.z-e.z0)*e.sz|0),d=u*e.NX+l,f=e.T[d],p=e.B[d];if(!(f>-1e8)||c.y>=f+.06||c.y<=p-.04)return;let m=c.y>(f+p)*.5,h=m?f+.06:p-.04,g=0,_=m?1:-1,v=0;if(m){let t=(t,n)=>{t=Math.max(0,Math.min(e.NX-1,t)),n=Math.max(0,Math.min(e.NZ-1,n));let r=e.T[n*e.NX+t];return r>-1e8?r:f};g=-(t(l+1,u)-t(l-1,u))*e.sx*.5,v=-(t(l,u+1)-t(l,u-1))*e.sz*.5;let n=Math.hypot(g,1,v);g/=n,_=1/n,v/=n}let y=h-c.y;t.x[n]+=r[4]*y,t.y[n]+=r[5]*y,t.z[n]+=r[6]*y;let b=r[0]*g+r[4]*_+r[8]*v,x=r[1]*g+r[5]*_+r[9]*v,S=r[2]*g+r[6]*_+r[10]*v,C=Math.hypot(b,x,S)||1,w=t.vx[n]-a,T=t.vy[n]-o,E=t.vz[n]-s,D=(w*b+T*x+E*S)/C;D<0&&(t.vx[n]-=D*b/C,t.vy[n]-=D*x/C,t.vz[n]-=D*S/C)}function N(e,t,n,r,i,a,o,s,c,l,u){if(c<1.5)return;let d=A(i,t.x[n],t.y[n],t.z[n],j),f=e.len,p=e.w,m=d.z-e.z1,h=Math.abs(d.x-e.cx);if(m<-.3||m>f*2.5||h>p*1.1||d.y>e.H*1.8)return;let g=.62*Math.exp(-Math.max(0,m)/(.9*f))*(1-Math.min(1,Math.max(0,(h-p*.45)/(p*.65))))*(1-Math.min(1,Math.max(0,(d.y-e.H)/(e.H*.8))));if(g<=.01)return;let _=d.x>e.cx?1:-1,v=e.cx+_*p*.32,y=e.H*.55,b=d.x-v,x=d.y-y,S=b*b+x*x+.15,C=.35*c*g/S*_,w=-x*C,T=b*C,E=Math.sin(l*2.3+t.seed[n]*31)*.25*c*g;u.on=!0,u.x=u.x*(1-g)+a*g+r[0]*w+r[4]*T+r[8]*E*.3,u.y=u.y*(1-g)+o*g+r[1]*w+r[5]*T+E*.4,u.z=u.z*(1-g)+s*g+r[2]*w+r[6]*T+r[10]*E*.3}var P=class{constructor(f,m={}){this.scene=f,this.car=null,this.tips=[],this.params={gas:1,flame:1,flameLength:1,sparks:1,lightPower:m.lightPower??12,limiterRate:9.5},this.env={sunColor:new u(3,2.8,2.5),ambient:new u(.7,.85,1.1),wind:new r,night:0},this._lit=new u(1,1,1),this.light=new e(0xff9a3c,0,10,2),this.light.name=`ExhaustFlash`,this.time=0;let h=0x9e3779b9;this._rnd=()=>{h=h+0x6d2b79f5|0;let e=Math.imul(h^h>>>15,1|h);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296};let E=g,D=()=>new Float32Array(E);this.g={x:D(),y:D(),z:D(),vx:D(),vy:D(),vz:D(),age:D(),life:D(),s0:D(),s1:D(),a:D(),r:D(),g:D(),b:D(),rot:D(),rv:D(),seed:D(),lift:D()},this._gHead=0;let O=new a(1,1),k=(e,t,n)=>{let r=new l;r.setIndex(O.index),r.setAttribute(`position`,O.attributes.position),r.setAttribute(`uv`,O.attributes.uv);let i=p(new o(e,t,1));return n.forEach((e,t)=>r.setAttribute(e,new s(i,4,t*4))),r.instanceCount=0,{geo:r,ib:i}};this._gBuf=new Float32Array(E*_);let A=k(this._gBuf,_,[`aPos`,`aMisc`,`aCol`]);this._gGeo=A.geo,this._gIb=A.ib,this.gasUniforms=t.merge([d.fog,{uTime:{value:0},uFlashPos:{value:new r},uFlashCol:{value:new u(0,0,0)}}]),this.gasMaterial=new c({vertexShader:S,fragmentShader:C,uniforms:this.gasUniforms,fog:!0,transparent:!0,depthWrite:!1,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205}),this.gasMesh=new n(A.geo,this.gasMaterial),this.gasMesh.name=`ExhaustGas`,this.gasMesh.frustumCulled=!1,this.gasMesh.renderOrder=21,this.gasMesh.matrixAutoUpdate=!1,this._hBuf=new Float32Array(2208);let j=k(this._hBuf,v,[`aA`,`aB`,`aC`]);this._hGeo=j.geo,this._hIb=j.ib,this.hotUniforms={uTime:{value:0},uGain:{value:5}},this.hotMaterial=new c({vertexShader:w,fragmentShader:T,uniforms:this.hotUniforms,transparent:!0,depthWrite:!1,side:2,blending:5,blendEquation:100,blendSrc:201,blendDst:201,blendSrcAlpha:200,blendDstAlpha:201}),this.hotMesh=new n(j.geo,this.hotMaterial),this.hotMesh.name=`ExhaustFlames`,this.hotMesh.frustumCulled=!1,this.hotMesh.renderOrder=22,this.hotMesh.matrixAutoUpdate=!1,f.add(this.gasMesh,this.hotMesh);let M=()=>new Float32Array(b);this.fire={x:M(),y:M(),z:M(),vx:M(),vy:M(),vz:M(),age:M(),life:M(),size:M(),seed:M(),blue:M(),gain:M()},this._fHead=0,this._bursts=[];for(let e=0;e<x;e++)this._bursts.push({tip:0,t:0,dur:0,acc:0,I:0});this._lum=0,this._lumPos=new r,this._lumBlue=0,this.setEngine({});let N=()=>new Float32Array(y);this.sp={x:N(),y:N(),z:N(),vx:N(),vy:N(),vz:N(),age:N(),life:N(),I:N()},this._spHead=0,this._soot=[];for(let e=0;e<8;e++)this._soot.push({t:-1,tip:0,I:0});this._tipW=[],this._tipPrev=[],this._tipVel=[],this._hasPrev=!1,this._dir=new r(0,0,1),this._up=new r(0,1,0),this._inv=new i,this._body=null,this._groundY=0,this._phase=0,this._pulse=0,this._rich=0,this._prevThr=0,this._flash=0,this._limT=0,this._popTip=0,this._v=new r}attach(e,t){this.car=e,this.tips=(t||[]).map(e=>e.clone()),this._tipW=this.tips.map(()=>new r),this._tipPrev=this.tips.map(()=>new r),this._tipVel=this.tips.map(()=>new r),this._hasPrev=!1,this._body=e?k(e):null}setEnvironment(e={}){e.sunColor&&this.env.sunColor.copy(e.sunColor),e.ambient&&this.env.ambient.copy(e.ambient),e.wind&&this.env.wind.copy(e.wind),e.night!==void 0&&(this.env.night=Math.min(1,Math.max(0,e.night)))}pop(e=1,t=-1){if(!this.car||this.tips.length===0)return;let n=Math.min(1.3,Math.max(.15,e)),r=this._rnd,i=this.params,a=this.tips.length;for(let e=0;e<a;e++){if(t>=0&&e!==t)continue;let a=n*(.8+.4*r()),o=this.engine,s=null;for(let e of this._bursts)if(e.dur<=0){s=e;break}if(s&&(s.tip=e,s.t=0,s.dur=(o.dur[0]+(o.dur[1]-o.dur[0])*Math.min(1,a)*r())*i.flameLength,s.acc=1,s.I=a),o.crackle>r()){for(let t of this._bursts)if(t.dur<=0&&t!==s){t.tip=e,t.t=-(.03+.05*r()),t.dur=o.dur[0]*(.6+.5*r()),t.acc=1,t.I=a*(.4+.3*r());break}}let c=Math.round((1+5*a*r())*i.sparks*o.sparks),l=this.sp,u=this._dir,d=this._tipW[e],f=this._tipVel[e];for(let e=0;e<c;e++){let e=this._spHead;this._spHead=(e+1)%y;let t=4+9*r()*a;l.x[e]=d.x,l.y[e]=d.y,l.z[e]=d.z,l.vx[e]=f.x+u.x*t+(r()-.5)*3.2,l.vy[e]=f.y+u.y*t+(r()-.35)*2.6,l.vz[e]=f.z+u.z*t+(r()-.5)*3.2,l.age[e]=0,l.life[e]=.18+.5*r(),l.I[e]=.5+.8*r()}for(let t of this._soot)if(t.t<0){t.t=.045+.03*r(),t.tip=e,t.I=a;break}}}setStage(e){this.stage!==e&&e&&(this.stage=e,this.scene.remove(this.gasMesh,this.hotMesh),e.add(this.gasMesh,this.hotMesh),this.gasMesh.renderOrder=22,this.hotMesh.renderOrder=30,e.adopt(this.gasMaterial),e.adopt(this.hotMaterial))}get flash(){return this._lum}get flashPos(){return this._lumPos}setEngine(e={}){let t=e.cylinders||4,n=e.engine===`rotary`;this.engine=n?{dur:[.09,.16],speed:17,life:.1,blue:.45,size:.07,sparks:1,crackle:.35}:e.turbo?{dur:[.03,.06],speed:23,life:.06,blue:.6,size:.05,sparks:1.4,crackle:.6}:t>=8?{dur:[.07,.13],speed:12,life:.1,blue:.12,size:.075,sparks:.6,crackle:.15}:{dur:[.045,.085],speed:15,life:.075,blue:.25,size:.055,sparks:.9,crackle:.25}}clear(){this.g.life.fill(0),this.sp.life.fill(0),this.fire.life.fill(0);for(let e of this._bursts)e.dur=0;for(let e of this._soot)e.t=-1;this._lum=0,this.light.intensity=0,this._gGeo.instanceCount=0,this._hGeo.instanceCount=0,this._hasPrev=!1}dispose(){this.scene.remove(this.gasMesh,this.hotMesh),this.light.parent&&this.light.parent.remove(this.light),this._gGeo.dispose(),this._hGeo.dispose(),this.gasMaterial.dispose(),this.hotMaterial.dispose()}_gas(e,t,n,r,i,a,o,s,c,l,u){let d=this.g,f=this._rnd,p=this._gHead;this._gHead=(p+1)%g;let m=this._tipW[e],_=this._tipVel[e],v=this._dir;d.x[p]=m.x+v.x*.03,d.y[p]=m.y+v.y*.03,d.z[p]=m.z+v.z*.03,d.vx[p]=_.x+v.x*t+(f()-.5)*u,d.vy[p]=_.y+v.y*t+(f()-.5)*u,d.vz[p]=_.z+v.z*t+(f()-.5)*u,d.age[p]=0,d.life[p]=i,d.s0[p]=n,d.s1[p]=r,d.a[p]=a,d.r[p]=o,d.g[p]=s,d.b[p]=c,d.rot[p]=f()*h,d.rv[p]=(f()-.5)*3,d.seed[p]=f(),d.lift[p]=l}update(e,t={},n){let r=this.car;if(!r||this.tips.length===0)return;let i=this._rnd,a=this.params,o=this.env,s=this.tips.length,c=Math.min(1,Math.max(0,t.rpm01??0)),l=Math.min(1,Math.max(0,t.throttle??0)),u=Math.min(1,Math.max(0,t.load??l)),d=Math.abs(t.speed??0),f=Math.min(1,Math.max(0,t.cold??0));e>.05&&(e=.05),this.time+=e,r.updateWorldMatrix(!0,!1);let p=r.matrixWorld,m=p.elements;this._dir.set(m[8],m[9],m[10]).normalize(),this._groundY=m[13];for(let t=0;t<s;t++){let n=this._tipW[t],r=this._tipPrev[t],i=this._tipVel[t];n.copy(this.tips[t]).applyMatrix4(p),this._hasPrev&&e>0?i.copy(n).sub(r).multiplyScalar(1/e):i.set(0,0,0),i.lengthSq()>22500&&i.set(0,0,0),r.copy(n)}if(this._hasPrev=!0,e<=0){this._write();return}let h=1/Math.PI,_=o.night;this._lit.setRGB((o.sunColor.r*.45+o.ambient.r)*h,(o.sunColor.g*.45+o.ambient.g)*h,(o.sunColor.b*.45+o.ambient.b)*h);let v=.2126*this._lit.r+.7152*this._lit.g+.0722*this._lit.b;this._lit.multiplyScalar(1-_*(1-Math.min(1,.07/(v+1e-6))));let x=this._lit.r,S=this._lit.g,C=this._lit.b,w=(l-this._prevThr)/e;this._prevThr=l,w>3.5&&l>.45&&(this._rich=Math.min(1,this._rich+.6+.4*c)),this._rich*=Math.exp(-e/.22);let T=this._rich,D=9+46*c;this._phase+=D*e;let O=Math.floor(this._phase);this._phase-=O,O>3&&(O=3);let k=1/(1+d*.05),A=1.6+13*c*(.3+.7*u);for(let e=0;e<O;e++){this._pulse++;for(let e=0;e<s;e++){let t=this._pulse+e&1?1:.72;if(T>.08){let n=(.16+.3*T)*a.gas*t,r=.16-.1*T;this._gas(e,A*1.2,.07,.55+.5*T+d*.012,.55+.5*i(),n,r*x,r*S,r*1.05*C,.5,.8)}else{let n=(.045+.05*u+.03*(1-c))*a.gas*t*(.4+.6*k);this._gas(e,A,.06,.34+.25*i()+d*.012,.42+.4*i()*k,n,.5*x,.54*S,.62*C,.9,.5)}if(f>.02&&((this._pulse+e)%2==0||c<.4)){let n=(.1+.2*f)*a.gas*t;this._gas(e,A*1.3+1.2,.08,.6+.6*f+d*.015,(1+1.4*i())*(.5+.5*f),n*1.3,.92*x,.93*S,.95*C,1.3,.6)}}}if(t.limiter){if(this._limT-=e,this._limT<=0){this._limT+=1/a.limiterRate*(.8+.4*i()),this._limT<0&&(this._limT=.05);let e=!(this._popTip++&1);this.pop(e?.75+.35*i():.35+.3*i(),s>1&&!e?(this._popTip>>1)%s:-1)}}else this._limT=0;for(let t of this._soot)if(!(t.t<0)&&(t.t-=e,t.t<=0)){t.t=-1;let e=2+ +(t.I>.7);for(let n=0;n<e;n++)this._gas(t.tip,2.5+5*i(),.09,.45+.35*t.I,.5+.4*i(),(.22+.2*t.I)*a.gas,.035*x,.033*S,.032*C,.4,1.4)}let j=this.g,P=this._groundY,F=this._body,I=o.wind.x,L=o.wind.y,R=o.wind.z,z=0,B=0,V=0;for(let e=0;e<s;e++)z+=this._tipVel[e].x/s,B+=this._tipVel[e].y/s,V+=this._tipVel[e].z/s;let ee=Math.hypot(z,V),H=F?this._inv.copy(p).invert().elements:null;for(let t=0;t<g;t++){if(j.life[t]<=0)continue;let n=j.age[t]+e;if(n>=j.life[t]){j.life[t]=0;continue}j.age[t]=n,I=o.wind.x,L=o.wind.y,R=o.wind.z,E.on=!1,E.x=I,E.y=L,E.z=R,F&&N(F,j,t,m,H,z,B,V,ee,this.time,E),F&&E.on&&(I=E.x,L=E.y,R=E.z);let r=j.vx[t]-I,i=j.vy[t]-L,a=j.vz[t]-R,s=1/(1+(2.8+.5*Math.sqrt(r*r+i*i+a*a))*e),c=this.time*3.7+j.seed[t]*40,l=1.1*e*Math.min(1,n*4);j.vx[t]=I+r*s+Math.sin(c)*l,j.vy[t]=L+i*s+(j.lift[t]*(1-n/j.life[t])+Math.sin(c*1.3+2)*.5*Math.min(1,n*4))*e,j.vz[t]=R+a*s+Math.cos(c*.83)*l,j.x[t]+=j.vx[t]*e,j.y[t]+=j.vy[t]*e,j.z[t]+=j.vz[t]*e,F&&M(F,j,t,m,H,z,B,V),j.y[t]<P+.04&&(j.y[t]=P+.04,j.vy[t]<0&&(j.vy[t]=0)),j.rot[t]+=j.rv[t]*e}let U=this.sp;for(let t=0;t<y;t++){if(U.life[t]<=0)continue;let n=U.age[t]+e;if(n>=U.life[t]){U.life[t]=0;continue}U.age[t]=n;let r=1/(1+1.2*e);U.vx[t]*=r,U.vz[t]*=r,U.vy[t]=U.vy[t]*r-9.81*e,U.x[t]+=U.vx[t]*e,U.y[t]+=U.vy[t]*e,U.z[t]+=U.vz[t]*e,U.y[t]<P+.01&&(U.y[t]=P+.01,U.vy[t]=Math.abs(U.vy[t])*.35,U.vx[t]*=.7,U.vz[t]*=.7)}let W=this.fire,G=this.engine,K=this._dir;for(let t of this._bursts){if(t.dur<=0||(t.t+=e,t.t<0))continue;let n=this._tipW[t.tip],r=this._tipVel[t.tip],o=G.speed*(.55+.45*t.I);t.acc+=e*(150+110*t.I);let s=t.acc|0;t.acc-=s,s>10&&(s=10);for(let c=0;c<s;c++){let s=this._fHead;this._fHead=(s+1)%b;let c=i()*e,l=o*(.7+.5*i());W.vx[s]=r.x+K.x*l+(i()-.5)*2.4,W.vy[s]=r.y+K.y*l+(i()-.5)*2,W.vz[s]=r.z+K.z*l+(i()-.5)*2.4,W.x[s]=n.x+K.x*(.02+l*c),W.y[s]=n.y+K.y*l*c,W.z[s]=n.z+K.z*(.02+l*c),W.age[s]=c,W.life[s]=G.life*(.7+.6*i())*(.75+.35*t.I),W.size[s]=G.size*(.75+.5*i())*(.8+.35*t.I)*a.flameLength,W.seed[s]=i(),W.blue[s]=G.blue*(.6+.8*i()),W.gain[s]=.65+.5*t.I}t.t>=t.dur&&(t.dur=0)}let q=0,J=0,Y=0;for(let e=0;e<s;e++)q+=this._tipVel[e].x,J+=this._tipVel[e].y,Y+=this._tipVel[e].z;q*=.8/s,J*=.8/s,Y*=.8/s;let X=0,te=0,ne=0,re=0,ie=0,Z=1/(1+24*e);for(let t=0;t<b;t++){let n=W.life[t];if(n<=0)continue;let r=W.age[t]+e;if(r>=n){W.life[t]=0;continue}W.age[t]=r,W.vx[t]=q+(W.vx[t]-q)*Z,W.vy[t]=J+(W.vy[t]-J)*Z+9*e*(r/n),W.vz[t]=Y+(W.vz[t]-Y)*Z,W.x[t]+=W.vx[t]*e,W.y[t]+=W.vy[t]*e,W.z[t]+=W.vz[t]*e;let i=1-r/n,a=i*i*W.gain[t]*W.size[t]*W.size[t];X+=a,te+=W.x[t]*a,ne+=W.y[t]*a,re+=W.z[t]*a,ie+=W.blue[t]*a}let ae=s*7*G.size*G.size*.3,oe=X>0?Math.min(1.6,X/ae):0;this._lum=Math.max(oe,this._lum*Math.exp(-e/.018)),this._lum<.004&&(this._lum=0);let Q=this.light,$=this._v;X>0&&(this._lumPos.set(te/X,ne/X+.03,re/X),this._lumBlue=ie/X),Q.intensity=this._lum*a.lightPower*a.flame,Q.color.setRGB(1,.56+.1*this._lumBlue,.2+.5*this._lumBlue),$.copy(this._lumPos),this.gasUniforms.uFlashPos.value.copy($),this.gasUniforms.uFlashCol.value.setRGB(1,.5,.16).multiplyScalar(this._lum*.9*a.flame),Q.parent&&(Q.parent.updateWorldMatrix(!0,!1),Q.parent.worldToLocal($)),Q.position.copy($),this.gasUniforms.uTime.value=this.time,this.hotUniforms.uTime.value=this.time,this.hotUniforms.uGain.value=1.5*a.flame,this._write()}_write(){let e=this.g,t=this._gBuf,n=0,r=0;for(let i=0;i<g;i++){let a=this._gHead+i;a>=g&&(a-=g);let o=e.life[a];if(o<=0)continue;let s=e.age[a]/o,c=Math.sqrt(s)*(.6+.4*s),l=e.s0[a]+(e.s1[a]-e.s0[a])*c,u=e.a[a]*(1-s*s)*(1-s)*Math.min(1,e.age[a]/.03)*Math.min(1,.3+e.s0[a]*3/l);t[n]=e.x[a],t[n+1]=e.y[a],t[n+2]=e.z[a],t[n+3]=l,t[n+4]=e.rot[a],t[n+5]=u,t[n+6]=e.seed[a],t[n+7]=s,t[n+8]=e.r[a],t[n+9]=e.g[a],t[n+10]=e.b[a],t[n+11]=.5,n+=_,r++}this._gGeo.instanceCount=r,f(this._gIb,n);let i=this._hBuf;this._dir,n=0,r=0;let a=this.fire;for(let e=0;e<b;e++){let t=a.life[e];if(t<=0)continue;let o=a.age[e]/t,s=a.size[e]*(.7+1.5*o),c=.011,l=a.vx[e]-this._tipVel[0].x,u=a.vy[e]-this._tipVel[0].y,d=a.vz[e]-this._tipVel[0].z;i[n]=a.x[e],i[n+1]=a.y[e],i[n+2]=a.z[e],i[n+3]=s,i[n+4]=a.x[e]-l*c,i[n+5]=a.y[e]-u*c,i[n+6]=a.z[e]-d*c,i[n+7]=0,i[n+8]=1-o,i[n+9]=a.seed[e],i[n+10]=a.blue[e],i[n+11]=a.gain[e]*(1-o*o),n+=v,r++}let o=this.sp;for(let e=0;e<y;e++){if(o.life[e]<=0)continue;let t=.014;i[n]=o.x[e],i[n+1]=o.y[e],i[n+2]=o.z[e],i[n+3]=.009,i[n+4]=o.x[e]-o.vx[e]*t,i[n+5]=o.y[e]-o.vy[e]*t,i[n+6]=o.z[e]-o.vz[e]*t,i[n+7]=2,i[n+8]=o.I[e],i[n+9]=0,i[n+10]=o.age[e]/o.life[e],i[n+11]=0,n+=v,r++}this._hGeo.instanceCount=r,f(this._hIb,n)}};export{P as ExhaustFX};