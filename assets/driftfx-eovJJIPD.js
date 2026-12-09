import{C as e,Ft as t,Hr as n,Ir as r,Lr as i,Qt as a,Rr as o,ct as s,dn as c,ft as l,nt as u,or as d,ot as f,st as p,w as m,wt as h}from"./noise-B-5XqL9p.js";import{a as g,i as _,n as v,r as y,t as b}from"./stage-BMBsGq8j.js";import{TireSmoke as x}from"./smoke-CrUxpjT-.js";import{SkidMarks as S}from"./skid-DfNDyQID.js";import{A as C,D as w,j as T,k as E,y as D}from"./remote-CTLw29_p.js";var O=3,k=4,A=12,j=`
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
uniform vec2 uPx;                    // 1.3 px in view units at 1 m
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
void main(){
  vUv = uv * 2.0 - 1.0; vC = aC; vKind = aB.w; vW = aA.xyz;
  vec2 q = position.xy;                                   // -0.5..0.5
  if (aB.w > 2.5) {
    // light pooled on the road: a disc lying on the ground
    vec4 mv = viewMatrix * vec4(aA.xyz + vec3(q.x * 2.0 * aA.w, 0.03, q.y * 2.0 * aA.w), 1.0);   // [spark2] 3 cm up: drawn in the main scene, depth tested
    gl_Position = projectionMatrix * mv; vZ = -mv.z;
    return;
  }
  vec3 a = (viewMatrix * vec4(aA.xyz, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(aB.xyz, 1.0)).xyz;
  float z = max(-a.z, 0.05);
  float w = max(aA.w, uPx.x * z);                         // never thinner than ~1.3 px
  vec3 ax = b - a; float l = length(ax.xy);
  vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
  vec3 p = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vZ = -p.z;
  // a piece narrower than the minimum width is dimmed by the same ratio (energy stays right)
  float thin = min(1.0, aA.w / (uPx.x * z));
  vC.a *= aB.w > 0.5 && aB.w < 1.5 ? max(0.45, sqrt(thin)) : thin;   // a spark is a light source far brighter than the frame can hold: it stays a bright point at any distance
}`,M=`
uniform vec3 uSunCol, uAmbCol; uniform float uGain;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
#include <common>
${T}
${b}
void main(){
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  if (vKind > 2.5) {
    float g = 1.0 - r2; g *= g * g;
    #ifdef FX_STAGE
      g *= 1.0 - smoothstep(0.15, 0.5 + 0.03 * vZ, abs(fxSceneZ() - vZ));   // only where the scene really is the road there
    #endif
    gl_FragColor = vec4(vC.rgb * vC.a * g, 0.0); return;
  }
  if (fxSoft(vZ, 0.04) < 0.2) discard;                      // hard against the scene; still there behind car glass
  vec3 col; float a;
  if (vKind < 0.5) {
    // matte chip: a lump, lit from above
    float nz = sqrt(1.0 - r2);
    float lit = 0.45 + 0.55 * clamp(vUv.y * 0.6 + nz * 0.7, 0.0, 1.0);
    col = vC.rgb * (uSunCol * lit * atSunVis(vW) + uAmbCol * (0.6 + 0.4 * vUv.y));
    a = vC.a * smoothstep(1.0, 0.7, r2);
  } else if (vKind < 1.5) {
    // hot head, cooler tail: the head of the streak is where the grain is now
    float core = exp(-vUv.y * vUv.y * 7.5) * (1.0 - smoothstep(0.7, 1.0, abs(vUv.x))) * (1.0 + 0.8 * exp(-vUv.y * vUv.y * 30.0));   // [spark2] a tighter white-hot core
    col = vC.rgb * core * (0.45 + 0.55 * smoothstep(1.0, -0.6, vUv.x)) * uGain * vC.a; a = 0.0;          // additive
  } else {
    float core = exp(-vUv.y * vUv.y * 4.0) * (1.0 - smoothstep(0.5, 1.0, abs(vUv.x)));
    // a drop is a tiny lens: it shows the brightest thing around (sun or lamps), faintly the sky
    col = (uSunCol * atSunVis(vW) * 0.55 + uAmbCol * 0.9 + vC.rgb) * core;
    a = vC.a * core * 0.55; col *= a;
    gl_FragColor = vec4(col, a); return;
  }
  gl_FragColor = vec4(col * (vKind < 0.5 ? a : 1.0), a);
}`,N=class{constructor(e,n={}){this.scene=e,this.stage=null;let i=this.max=n.max??800,o=()=>new Float32Array(i);this.x=o(),this.y=o(),this.z=o(),this.vx=o(),this.vy=o(),this.vz=o(),this.age=o(),this.life=o(),this.size=o(),this.r=o(),this.g=o(),this.b=o(),this.bnc=o(),this.tmp=o(),this.kind=new Uint8Array(i),this.rest=new Uint8Array(i),this.hops=new Uint8Array(i),this._head=0,this.live=0,this.frame=0,this.groundY=null,this.gravity=9.81,this.glow=[];for(let e=0;e<k;e++)this.glow.push({on:0,x:0,y:0,z:0,r:1,cr:0,cg:0,cb:0});let c=0x51ed270b;this._rnd=()=>{c=c+0x6d2b79f5|0;let e=Math.imul(c^c>>>15,1|c);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296};let u=new a(1,1),f=this.geometry=new p;f.setIndex(u.index),f.setAttribute(`position`,u.attributes.position),f.setAttribute(`uv`,u.attributes.uv),this._buf=new Float32Array((i+k)*A);let h=this._ib=_(new s(this._buf,A,1));f.setAttribute(`aA`,new l(h,4,0)),f.setAttribute(`aB`,new l(h,4,4)),f.setAttribute(`aC`,new l(h,4,8)),f.instanceCount=0,this.uniforms={uSunCol:{value:new m(1,1,1)},uAmbCol:{value:new m(.3,.3,.3)},uGain:{value:18},uPx:{value:new r(.002,0)},...C.uniforms},this.material=new d({vertexShader:j,fragmentShader:M,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let g=this.mesh=new t(f,this.material);g.name=`FxBits`,g.frustumCulled=!1,g.renderOrder=28,g.matrixAutoUpdate=!1,g.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget()?e.getRenderTarget().height:e.domElement.height;this.uniforms.uPx.value.x=2.6/r/n.projectionMatrix.elements[5]},e.add(g)}setStage(e){e&&this.stage!==e&&(this.stage=e,this.scene.remove(this.mesh),e.add(this.mesh),e.adopt(this.material))}setEnvironment(e={}){let t=1/Math.PI;e.sunColor&&this.uniforms.uSunCol.value.copy(e.sunColor).multiplyScalar(t),e.ambient&&this.uniforms.uAmbCol.value.copy(e.ambient).multiplyScalar(t),e.groundY!==void 0&&(this.groundY=e.groundY)}add(e,t,n,r,i,a,o,s,c,l,u,d,f,p){let m=this._head;return this._head=(m+1)%this.max,this.x[m]=t,this.y[m]=n,this.z[m]=r,this.vx[m]=i,this.vy[m]=a,this.vz[m]=o,this.age[m]=0,this.life[m]=c,this.size[m]=s,this.r[m]=l,this.g[m]=u,this.b[m]=d,this.kind[m]=e,this.rest[m]=0,this.hops[m]=0,this.bnc[m]=f??(e===1?.38:.28),this.tmp[m]=p??1,m}spawn(e,t,n,r={}){let i=this._rnd,a=r.n??1,o=r.spread??1,s=r.up??1,c=r.color,l=r.size??.015,u=r.life??.8,d=r.jitter??.05;for(let r=0;r<a;r++){let r=i()*6.2831853,a=i()*2-1,f=Math.sqrt(1-a*a),p=o*(.35+.65*i()),m=.8+.4*i();this.add(e,t.x+(i()-.5)*d,t.y+i()*d*.5,t.z+(i()-.5)*d,(n?n.x:0)+Math.cos(r)*f*p,(n?n.y:0)+Math.abs(a)*p*.7+s*(.4+.6*i()),(n?n.z:0)+Math.sin(r)*f*p,l*(.6+.8*i()),u*(.6+.8*i()),(c?c.r:1)*m,(c?c.g:1)*m,(c?c.b:1)*m)}}setGlow(e,t,n,r,i){let a=this.glow[e];a&&(!(i>.003)||!t?a.on=0:(a.on=1,a.x=t.x,a.y=t.y,a.z=t.z,a.r=n,a.cr=r.r*i,a.cg=r.g*i,a.cb=r.b*i))}clear(){this.life.fill(0),this.live=0,this.geometry.instanceCount=0;for(let e of this.glow)e.on=0}update(e){let t=this.max,n=this.x,r=this.y,i=this.z,a=this.vx,o=this.vy,s=this.vz,c=this.age,l=this.life,u=this.kind,d=this.rest,f=this.gravity*e,p=this.groundY,m=this._buf,h=this.size,_=this.bnc,v=this.tmp,y=this.hops,b=this._rnd,x=++this.frame,S=0,C=0;for(let e of this.glow)e.on&&(m[S]=e.x,m[S+1]=e.y+.03,m[S+2]=e.z,m[S+3]=e.r,m[S+4]=0,m[S+5]=0,m[S+6]=0,m[S+7]=O,m[S+8]=e.cr,m[S+9]=e.cg,m[S+10]=e.cb,m[S+11]=1,S+=A,C++,e.on=0);let w=0;for(let g=0;g<t;g++){let t=l[g];if(t<=0)continue;let T=c[g]+e;if(T>=t){l[g]=0;continue}c[g]=T;let E=u[g],D=h[g];if(!d[g]&&e>0){let t=1/(1+(E===2?1.6:E===1?.35+.0045/D:.35)*e);a[g]*=t,s[g]*=t,o[g]=o[g]*t-f,n[g]+=a[g]*e,r[g]+=o[g]*e,i[g]+=s[g]*e;let c=(p?p(n[g],i[g]):0)+D*.4;if(r[g]<c){if(r[g]=c,E===2){l[g]=0;continue}let e=-o[g],t=a[g]*a[g]+s[g]*s[g];if(e<.7&&t<.5)d[g]=1,a[g]=o[g]=s[g]=0;else{let t=_[g]*(.75+.5*b());o[g]=e*t;let r=.5+.3*b();if(a[g]*=r,s[g]*=r,E===1&&(v[g]*=.9,D>.009&&y[g]<2&&e>2.2&&b()<.55)){let t=1+(b()*2|0);for(let r=0;r<t;r++)this.add(1,n[g],c,i[g],a[g]*(.5+b())+(b()-.5)*2.5,e*(.25+.5*b()),s[g]*(.5+b())+(b()-.5)*2.5,.0025+.003*b(),.12+.3*b(),this.r[g],this.g[g],this.b[g],.3,v[g]*.85)}y[g]<255&&y[g]++}}}let O=T/t,k,j,M,N,P=this.r[g],F=this.g[g],I=this.b[g];if(E===1){let e=v[g]*(1-O)*(1-.35*O),t,n,r;if(e>.75){let i=(e-.75)*4;t=1,n=.86+.12*i,r=.5+.38*i}else if(e>.45){let i=(e-.45)/.3;t=1,n=.5+.36*i,r=.1+.4*i}else if(e>.2){let i=(e-.2)/.25;t=.85+.15*i,n=.18+.32*i,r=.02+.08*i}else{let i=e/.2;t=.3+.55*i,n=.03+.15*i,r=.02*i}let i=.72+.56*((Math.imul(g,0x9e3779b1)+Math.imul(x,40503)>>>24)/255);k=(.05+1.15*e*e)*i*(O>.9?(1-O)*10:1),P*=t,F*=n,I*=r;let c=.03;j=a[g]*c,M=o[g]*c,N=s[g]*c}else if(E===2){k=1-O*O;let e=.02;j=a[g]*e,M=o[g]*e,N=s[g]*e}else k=O>.8?(1-O)*5:1,j=M=N=0;m[S]=n[g],m[S+1]=r[g],m[S+2]=i[g],m[S+3]=D,m[S+4]=n[g]-j,m[S+5]=r[g]-M,m[S+6]=i[g]-N,m[S+7]=E,m[S+8]=P,m[S+9]=F,m[S+10]=I,m[S+11]=k,S+=A,C++,w++}this.live=w,this.geometry.instanceCount=C,g(this._ib,S)}dispose(){(this.mesh.parent||this.scene).remove(this.mesh),this.geometry.dispose(),this.material.dispose()}},P=8,F=`
attribute vec4 aSeed;                 // xyz position seed 0..1, w random
uniform vec3 uBox, uVel, uCam; uniform vec4 uShape;   // size m, streak s, wobble m, speed jitter
uniform float uTime; uniform vec2 uPx;
uniform vec4 uLampPos[${P}]; uniform vec3 uLampCol[${P}]; uniform int uLampN;
uniform vec3 uSunCol, uAmbCol, uTint; uniform vec4 uLook;   // sun weight, ambient weight, forward-scatter weight, twinkle
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA;
${T}
void main(){
  float r = aSeed.w;
  vec3 vel = uVel * (1.0 + (r - 0.5) * uShape.w);
  vec3 wob = vec3(sin(uTime * (0.7 + r) + r * 40.0), sin(uTime * (0.5 + r * 0.7) + r * 91.0) * 0.5, cos(uTime * (0.6 + r * 0.9) + r * 57.0)) * uShape.z;
  vec3 wp = aSeed.xyz * uBox + vel * uTime + wob;
  wp = uCam + (fract((wp - uCam) / uBox + 0.5) - 0.5) * uBox;         // wrap around the camera
  vec3 a = (viewMatrix * vec4(wp, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(wp - vel * uShape.y, 1.0)).xyz;         // streak = where it was a moment ago
  float z = max(-a.z, 0.05);
  float w = max(uShape.x * (0.6 + 0.8 * r), uPx.x * z);
  vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
  vec2 q = position.xy;
  vec3 p = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = uv * 2.0 - 1.0; vZ = -p.z;
  // light
  vec3 vd = normalize(wp - cameraPosition);
  float fs = pow(max(dot(vd, uAtSunDir), 0.0), 6.0);
  vec3 L = uSunCol * atSunVis(wp) * (uLook.x + uLook.z * fs) + uAmbCol * uLook.y;
  for (int i = 0; i < ${P}; i++) {
    if (i >= uLampN) break;
    vec3 dl = uLampPos[i].xyz - wp; float d2 = dot(dl, dl), f = clamp(1.0 - d2 * uLampPos[i].w, 0.0, 1.0);
    // drops scatter forward: brightest when the lamp is behind them from where we stand
    float ph = 0.35 + 0.65 * pow(max(dot(vd, normalize(dl)), 0.0), 3.0);
    L += uLampCol[i] * (f * f / (4.0 + d2)) * ph;
  }
  float tw = 1.0 - uLook.w + uLook.w * pow(0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * r) + r * 200.0), 6.0) * 3.0;
  vCol = uTint * L * tw;
  // fade at the edge of the box and right at the lens; thin streaks keep their energy when clamped to the pixel floor
  vec3 e = abs((wp - uCam) / uBox) * 2.0;
  vA = (1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(0.3, 1.5, z) * min(1.0, uShape.x * (0.6 + 0.8 * r) / (uPx.x * z));
}`,I=`
uniform float uAlpha, uCover;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA;
${b}
void main(){
  float core = exp(-vUv.y * vUv.y * 3.5) * (1.0 - smoothstep(0.55, 1.0, abs(vUv.x)));
  float a = core * vA * uAlpha * fxSoft(vZ, 0.05);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * a, min(a * uCover, 0.95));                  // rain adds light and hides next to nothing; snow and sand cover
}`,L={rain:{box:[44,26,44],vel:[1.6,-9.5,.8],shape:[.008,.03,0,.5],tint:[.9,.95,1],look:[.1,.04,.5,0],alpha:.13,cover:.03,count:5200},snow:{box:[36,20,36],vel:[1.1,-1,.5],shape:[.022,0,.5,.6],tint:[1,1,1],look:[.8,.9,1.2,0],alpha:.85,cover:.85,count:2600},motes:{box:[26,12,26],vel:[.25,.04,.12],shape:[.008,0,.35,.8],tint:[1,.95,.8],look:[1.6,.15,5,.35],alpha:.9,cover:.15,count:900},sand:{box:[40,6,40],vel:[6.5,-.15,2.5],shape:[.007,.02,.12,.7],tint:[.62,.46,.32],look:[.8,.7,.6,0],alpha:.2,cover:.7,count:1800},glitter:{box:[60,30,60],vel:[.12,.02,-.08],shape:[.012,0,.1,.9],tint:[.9,.95,1],look:[.9,.05,4,.85],alpha:.9,cover:.1,count:700}},ee=class{constructor(e,n={}){this.scene=e,this.stage=null,this.kind=null;let s=this.max=n.max??5200,c=new a(1,1),l=this.geometry=new p;l.setIndex(c.index),l.setAttribute(`position`,c.attributes.position),l.setAttribute(`uv`,c.attributes.uv);let u=new Float32Array(s*4),h=0x7f4a7c15;for(let e=0;e<u.length;e++)h=Math.imul(h^h>>>15,0x85ebca77)+0x9e3779b9>>>0,u[e]=(h>>>8)/16777216;l.setAttribute(`aSeed`,new f(u,4)),l.instanceCount=0,this.uniforms={uBox:{value:new i(40,20,40)},uVel:{value:new i(0,-1,0)},uCam:{value:new i},uShape:{value:new o(.01,0,0,0)},uTime:{value:0},uPx:{value:new r(.002,0)},uAlpha:{value:1},uCover:{value:.5},uLampPos:{value:Array.from({length:P},()=>new o)},uLampCol:{value:Array.from({length:P},()=>new m(0,0,0))},uLampN:{value:0},uSunCol:{value:new m(1,1,1)},uAmbCol:{value:new m(.3,.3,.3)},uTint:{value:new m(1,1,1)},uLook:{value:new o(1,1,0,0)},...C.uniforms},this.material=new d({vertexShader:F,fragmentShader:I,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let g=this.mesh=new t(l,this.material);g.name=`FxWeather`,g.userData.fxMainOnly=!0,g.frustumCulled=!1,g.renderOrder=26,g.matrixAutoUpdate=!1,g.visible=!1,g.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget(),i=r?r.height:e.domElement.height;this.uniforms.uPx.value.x=2.4/i/n.projectionMatrix.elements[5],this.uniforms.uCam.value.setFromMatrixPosition(n.matrixWorld)},e.add(g)}setStage(e){e&&this.stage!==e&&(this.stage=e,this.scene.remove(this.mesh),e.add(this.mesh),e.adopt(this.material))}setMap(e,t={}){let n=L[e];if(this.kind=n?e:null,!n){this.mesh.visible=!1,this.geometry.instanceCount=0;return}let r=this.uniforms,i=1/Math.PI;r.uBox.value.fromArray(n.box),r.uVel.value.fromArray(n.vel),t.wind&&(r.uVel.value.x+=t.wind.x,r.uVel.value.z+=t.wind.z),r.uShape.value.fromArray(n.shape),r.uTint.value.fromArray(n.tint),r.uLook.value.fromArray(n.look),r.uAlpha.value=n.alpha,r.uCover.value=n.cover,t.sunColor&&r.uSunCol.value.copy(t.sunColor).multiplyScalar(i),t.ambient&&r.uAmbCol.value.copy(t.ambient).multiplyScalar(i);let a=t.lamps||[],o=Math.min(P,a.length);for(let e=0;e<o;e++){let t=a[e],n=t.distance>0?t.distance:400;r.uLampPos.value[e].set(t.position.x,t.position.y,t.position.z,1/(n*n)),r.uLampCol.value[e].copy(t.color).multiplyScalar((t.intensity??1)*i)}r.uLampN.value=o,this.geometry.instanceCount=Math.min(this.max,Math.round(n.count*(t.density??1))),this.mesh.visible=this.geometry.instanceCount>0}setDensity(e){let t=L[this.kind];t&&(this.geometry.instanceCount=Math.min(this.max,Math.round(t.count*Math.max(0,e))),this.mesh.visible=this.geometry.instanceCount>0)}update(e,t){this.uniforms.uTime.value=t}dispose(){(this.mesh.parent||this.scene).remove(this.mesh),this.geometry.dispose(),this.material.dispose()}},R=24,te=`
attribute vec4 aSeed; attribute vec4 aSeed2;          // xyz position 0..1, w random | size, phase, tumble, glint
uniform vec3 uBox, uCenter, uOff, uWind, uCamVel;
uniform vec4 uSize;                                   // size min, max (m), fall min, max (m/s)
uniform vec4 uSway;                                   // helix radius (m), turns/s, tumble rate (rad/s), eddy strength (m)
uniform vec4 uFade;                                   // fade in from (m), full at, fade out from, gone at
uniform vec4 uLook;                                   // sun diffuse, ambient, forward scatter, glint
uniform vec3 uSunCol, uAmbCol, uHeadCol; uniform vec4 uHead, uHeadDir;
uniform vec4 uCovA[${R}]; uniform vec4 uCovB[${R}]; uniform int uCovN;
uniform float uTime, uShutter, uPx, uSoftNear;
varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vK;
${T}
float covered(vec3 p){
  for (int i = 0; i < ${R}; i++) {
    if (i >= uCovN) break;
    vec3 a = uCovA[i].xyz, b = uCovB[i].xyz; vec2 ab = b.xz - a.xz;
    float h = clamp(dot(p.xz - a.xz, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    vec3 c = mix(a, b, h);
    if (length(p.xz - c.xz) < uCovA[i].w && p.y < c.y + uCovB[i].w && p.y > c.y - 3.0) return 1.0;
  }
  return 0.0;
}
void main(){
  float r = aSeed.w, sr = aSeed2.x, ph = aSeed2.y * 6.2831853;
  float size = mix(uSize.x, uSize.y, sr * sr);                            // many small, few big
  float fall = mix(uSize.z, uSize.w, sqrt(sr)) * (0.85 + 0.3 * r);        // aggregates fall a little faster
  float drift = mix(1.12, 0.92, sr);                                        // fine flakes ride the air more
  float om = uSway.y * (0.6 + 0.8 * r) * 6.2831853, rad = uSway.x * (0.3 + 0.9 * sr);
  vec3 p = aSeed.xyz * uBox + uOff * drift - vec3(0.0, fall * uTime, 0.0);
  p += vec3(cos(uTime * om + ph), 0.0, sin(uTime * om + ph)) * rad;       // the flake slides down a helix
  p = uCenter + (fract((p - uCenter) / uBox + 0.5) - 0.5) * uBox;
  vec3 q = p * 0.19 + uTime * vec3(0.23, 0.11, 0.17);
  vec3 eddy = vec3(sin(q.y + 1.7 * sin(q.z)), 0.35 * sin(q.x * 1.3 + q.z), cos(q.x + 1.3 * sin(q.y)));
  p += eddy * uSway.w;
  // velocity relative to the camera: the streak of one shutter time
  vec3 vel = uWind * drift - vec3(0.0, fall, 0.0) + vec3(-sin(uTime * om + ph), 0.0, cos(uTime * om + ph)) * rad * om;
  vec3 rel = vel - uCamVel;
  vec3 a = (viewMatrix * vec4(p, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(p - rel * uShutter, 1.0)).xyz;
  float z = -a.z;
  vec3 e = abs((p - uCenter) / uBox) * 2.0;
  float A = smoothstep(uFade.x, uFade.y, z) * (1.0 - smoothstep(uFade.z, uFade.w, z)) * (1.0 - smoothstep(0.8, 1.0, max(e.x, max(e.y, e.z))));
  A *= 1.0 - covered(p);
  if (A < 0.002 || z < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
  // footprint: true size, never under ~1.2 px (then fainter instead); very near flakes open up soft (out of focus)
  float px = uPx * z, w = max(size, px);
  float soft = (1.0 - smoothstep(uSoftNear * 0.35, uSoftNear, z)) * 2.0;
  w *= 1.0 + soft; A *= min(1.0, size / px) / ((1.0 + soft) * (1.0 + soft));   // below a pixel: fainter (a perceptual 1st power, not the area: the fall must still read)
  vec2 s2 = b.xy / max(-b.z, 0.05) * z - a.xy;                             // streak, projected to this flake's depth
  float sl = length(s2);
  float k = smoothstep(0.25 * w, 1.5 * w, sl);
  float ang = ph + uTime * uSway.z * (r - 0.5) * 2.0;
  vec2 dir = normalize(mix(vec2(cos(ang), sin(ang)), sl > 1e-5 ? s2 / sl : vec2(1.0, 0.0), k) + 1e-5);
  float squash = mix(mix(0.3, 1.0, abs(cos(uTime * uSway.z * 0.7 * (0.5 + r) + ph * 2.0))), 1.0, k * 0.8 + 1.0 - smoothstep(0.006, 0.016, size));   // aggregates turn edge-on as they tumble
  vec2 pq = position.xy;                                                    // -0.5..0.5
  float len = w + sl * k;
  vec2 off = dir * (pq.x * len) + vec2(-dir.y, dir.x) * (pq.y * w * squash) + dir * (sl * k * 0.5);
  vec3 v = a + vec3(off, 0.0);
  gl_Position = projectionMatrix * vec4(v, 1.0);
  vUv = pq * 2.0; vK = sl * k / len;
  A *= w / len;                                                             // a streak spreads the same light over its length
  // ---- light
  vec3 vd = normalize(p - cameraPosition);
  float cs = dot(vd, uAtSunDir), g = 0.6;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.0796;   // Henyey-Greenstein: the fall glows toward the sun
  float sv = atSunVis(p);
  vec3 L = uSunCol * sv * (uLook.x + uLook.z * hg) + uAmbCol * uLook.y;
  vec3 n = normalize(vec3(sin(uTime * uSway.z * (0.6 + r) + ph), cos(uTime * uSway.z * 0.8 * (0.4 + aSeed2.z) + ph * 1.3), sin(uTime * uSway.z * 1.1 + aSeed2.w * 6.28)));
  float gl = pow(abs(dot(n, normalize(uAtSunDir - vd))), 600.0) * step(0.55, aSeed2.w);   // plate crystals flash as they tumble through the mirror angle
  L += uSunCol * sv * gl * uLook.w;
  if (uHead.w > 0.0) {
    vec3 dl = p - uHead.xyz; float dd = length(dl), c = dot(dl / max(dd, 1e-3), uHeadDir.xyz);
    float cone = smoothstep(uHeadDir.w, uHeadDir.w + 0.12, c) * step(0.3, dd);
    L += uHeadCol * cone * uHead.w / (1.0 + dd * dd * 0.15) * (0.4 + 0.6 * pow(max(dot(vd, -normalize(dl)), 0.0), 2.0) + 0.5 * hg);
  }
  vec4 f = atFog(p, cameraPosition);
  vCol = mix(L, f.rgb, f.a * 0.85);
  vA = A;
}`,ne=`
uniform float uAlpha;
varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vK;
void main(){
  float dx = max(abs(vUv.x) - vK, 0.0) / max(1.0 - vK, 1e-3);
  float d2 = dx * dx + vUv.y * vUv.y;
  float a = exp(-d2 * 2.2) * (1.0 - smoothstep(0.75, 1.0, d2)) * vA * uAlpha;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, a * 0.9);
}`,z={blizzard:{near:{box:[14,10,17],count:12e3,size:[.01,.05],fall:[.75,1.4],sway:[.22,.45,2.2,.35],fade:[.2,.7,8,10.5]},far:{box:[46,24,52],count:3e4,size:[.006,.016],fall:[.8,1.35],sway:[.16,.5,1.5,.5],fade:[7,10,22,28]},wind:[3.4,0,1.4],gust:.55,gustT:9,look:[.7,1,1.6,24],alpha:.9,softNear:1.6},flurry:{near:{box:[14,10,17],count:9500,size:[.0028,.012],fall:[.6,1.1],sway:[.24,.42,2,.3],fade:[.2,.7,8,10.5]},far:{box:[46,24,52],count:22e3,size:[.0021,.0056],fall:[.7,1.15],sway:[.16,.5,1.5,.4],fade:[7,10,22,28]},wind:[2.2,0,.9],gust:.5,gustT:10,look:[.45,1.1,.9,18],alpha:.75,softNear:1.5},light:{near:{box:[14,10,17],count:15e3,size:[.0035,.014],fall:[.5,.95],sway:[.28,.35,1.6,.25],fade:[.2,.7,8,10.5]},far:{box:[44,22,50],count:3e4,size:[.0021,.0056],fall:[.6,1],sway:[.18,.45,1.2,.35],fade:[7,10,20,26]},wind:[1.1,0,.45],gust:.4,gustT:12,look:[.5,1.4,1.4,18],alpha:.85,softNear:1.4}},B={low:[.3,0],medium:[.5,.3],high:[1,1],ultra:[1,1]};function re(e,t){let n=new a(1,1),r=new p;r.setIndex(n.index),r.setAttribute(`position`,n.attributes.position);let i=new Float32Array(e*4),o=new Float32Array(e*4),s=t>>>0,c=()=>(s=Math.imul(s^s>>>15,0x85ebca77)+0x9e3779b9>>>0,(s>>>8)/16777216);for(let t=0;t<e*4;t++)i[t]=c(),o[t]=c();return r.setAttribute(`aSeed`,new f(i,4)),r.setAttribute(`aSeed2`,new f(o,4)),r.instanceCount=0,r}var V=class{constructor(e,n={}){this.scene=e,this.kind=null,this.K=null,this.off=new i,this.wind=new i,this.camVel=new i,this._camPrev=new i,this._camHave=!1,this.cover=[],this.tier=`high`,this.inside=0,this.layers=[`near`,`far`].map((n,r)=>{let a=r===0?15e3:3e4,s=re(a,r?0x51ed270b:739982445),c={uBox:{value:new i(30,16,30)},uCenter:{value:new i},uOff:this.uOff||(this.uOff={value:this.off}),uWind:this.uWind||(this.uWind={value:this.wind}),uCamVel:this.uCamVel||(this.uCamVel={value:this.camVel}),uSize:{value:new o},uSway:{value:new o},uFade:{value:new o},uLook:{value:new o},uSunCol:this.uSunCol||(this.uSunCol={value:new m(1,1,1)}),uAmbCol:this.uAmbCol||(this.uAmbCol={value:new m(.3,.3,.3)}),uHeadCol:this.uHeadCol||(this.uHeadCol={value:new m(1,.95,.85)}),uHead:this.uHead||(this.uHead={value:new o}),uHeadDir:this.uHeadDir||(this.uHeadDir={value:new o(0,0,1,.9)}),uCovA:this.uCovA||(this.uCovA={value:Array.from({length:R},()=>new o)}),uCovB:this.uCovB||(this.uCovB={value:Array.from({length:R},()=>new o)}),uCovN:this.uCovN||(this.uCovN={value:0}),uTime:this.uTime||(this.uTime={value:0}),uShutter:this.uShutter||(this.uShutter={value:1/90}),uPx:{value:.002},uSoftNear:{value:1.5},uAlpha:{value:1},...C.uniforms},l=new d({vertexShader:te,fragmentShader:ne,uniforms:c,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205}),u=new t(s,l);return u.name=`FxSnow_`+n,u.userData.fxMainOnly=!0,u.frustumCulled=!1,u.renderOrder=26-r,u.matrixAutoUpdate=!1,u.visible=!1,u.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget(),i=r?r.height:e.domElement.height;c.uPx.value=2.4/Math.max(i,1)/n.projectionMatrix.elements[5]},e.add(u),{name:n,mesh:u,geo:s,U:c,max:a}})}setMap(e,t={}){let n=this.K=z[e]||null;this.kind=n?e:null;for(let e of this.layers)e.mesh.visible=!1;if(!n)return;let r=1/Math.PI;t.sunColor&&this.uSunCol.value.copy(t.sunColor).multiplyScalar(r),t.ambient&&this.uAmbCol.value.copy(t.ambient).multiplyScalar(r),this.cover=t.cover||[];for(let e of this.layers){let t=n[e.name],r=e.U;r.uBox.value.fromArray(t.box),r.uSize.value.set(t.size[0],t.size[1],t.fall[0],t.fall[1]),r.uSway.value.fromArray(t.sway),r.uFade.value.fromArray(t.fade),r.uLook.value.fromArray(n.look),r.uAlpha.value=n.alpha,r.uSoftNear.value=n.softNear}this.off.set(0,0,0),this._camHave=!1,this.inside=0,this.setTier(this.tier)}setTier(e){this.tier=e;let t=B[e]||B.high,n=this.K;for(let e=0;e<2;e++){let r=this.layers[e],i=n?Math.min(r.max,Math.round(n[r.name].count*t[e])):0;r.geo.instanceCount=i,r.mesh.visible=i>0}}update(e,t,n,r){let i=this.K;if(!i||!n)return;e=Math.min(e||0,.1),this.uTime.value=t||0;let a=i.gustT,o=1+i.gust*(.6*Math.sin(t*6.283/a)+.4*Math.sin(t*6.283/(a*.43)+1.7)),s=.25*Math.sin(t*6.283/(a*2.7)),c=i.wind[0]*o,l=i.wind[2]*o,u=Math.cos(s),d=Math.sin(s);this.wind.set(c*u-l*d,0,c*d+l*u),this.off.addScaledVector(this.wind,e),n.updateMatrixWorld();let f=ie.setFromMatrixPosition(n.matrixWorld);this._camHave&&e>0&&(ae.subVectors(f,this._camPrev).divideScalar(e),ae.lengthSq()>8100?this.camVel.set(0,0,0):this.camVel.lerp(ae,Math.min(1,e*12))),this._camPrev.copy(f),this._camHave=!0;let p=n.getWorldDirection(oe);p.y=0,p.lengthSq()>1e-6&&p.normalize();for(let e of this.layers){let t=e.U.uBox.value;e.U.uCenter.value.copy(f).addScaledVector(p,t.z*.32),e.U.uCenter.value.y+=t.y*.12}let m=0;if(this.cover.length){let e=this.cover.map(e=>[Math.min(e.a.distanceToSquared(f),e.b.distanceToSquared(f)),e]).filter(e=>e[0]<25600).sort((e,t)=>e[0]-t[0]);for(;m<Math.min(R,e.length);m++){let t=e[m][1];this.uCovA.value[m].set(t.a.x,t.a.y,t.a.z,t.r),this.uCovB.value[m].set(t.b.x,t.b.y,t.b.z,t.roof)}}this.uCovN.value=m,r&&r.pos?(this.uHead.value.set(r.pos.x,r.pos.y,r.pos.z,r.on??1),this.uHeadDir.value.set(r.dir.x,r.dir.y,r.dir.z,.88)):this.uHead.value.w=0}dispose(){for(let e of this.layers)e.mesh.removeFromParent(),e.geo.dispose(),e.mesh.material.dispose()}},ie=new i,ae=new i,oe=new i,se=`
attribute vec4 aP;                  // crest x, y, z, seed
attribute vec4 aQ;                  // length m, height m, strength, -
uniform vec3 uWindDir;
varying vec2 vUv; varying vec4 vQ; varying vec3 vW; varying float vSeed;
void main(){
  vec3 vd = normalize(aP.xyz - cameraPosition);
  vec3 R = normalize(cross(vec3(0.0, 1.0, 0.0), vd));
  float along = dot(uWindDir, R), sgn = along >= 0.0 ? 1.0 : -1.0;
  float L = aQ.x * max(abs(along), 0.35);
  vec2 q = position.xy + 0.5;                                    // 0..1
  vec3 w = aP.xyz + R * sgn * (q.x * L - L * 0.06) + vec3(0.0, q.y * aQ.y - aQ.y * 0.3, 0.0) + uWindDir * aQ.x * 0.05 * q.x;
  w.y -= q.x * q.x * aQ.y * 0.25;                                // the banner sags as it thins out over the lee
  vUv = q; vQ = aQ; vW = w; vSeed = aP.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,ce=`
uniform sampler2D tNoise; uniform float uTime, uSpeed, uOn; uniform vec3 uSunCol, uAmbCol;
varying vec2 vUv; varying vec4 vQ; varying vec3 vW; varying float vSeed;
${T}
void main(){
  float u = vUv.x, v = vUv.y;
  float mid = 0.3 + 0.28 * u, wid = 0.08 + 0.24 * u;
  float env = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.3, 1.0, u)) * exp(-pow((v - mid) / wid, 2.0));
  vec2 p = vec2(u * vQ.x / 70.0 - uTime * uSpeed / 70.0 + vSeed * 7.0, v * vQ.y / 34.0 + vSeed * 3.0);
  float n = texture2D(tNoise, p * vec2(0.35, 0.5)).r * 0.6 + texture2D(tNoise, p * vec2(1.1, 1.6) + vec2(-uTime * uSpeed / 160.0, 0.0)).g * 0.4;
  float gust = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.21 + 0.07 * fract(vSeed * 13.0)) + vSeed * 40.0 - u * 3.0), 2.0);
  float d = env * smoothstep(0.38, 0.78, n) * gust * vQ.z * uOn;
  if (d < 0.003) discard;
  vec3 vd = normalize(vW - cameraPosition); float cs = dot(vd, uAtSunDir), g = 0.7;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.0796;
  vec3 col = uSunCol * atSunVis(vW + vec3(0.0, 4.0, 0.0)) * (0.55 + 2.2 * hg) + uAmbCol;
  vec4 f = atFog(vW, cameraPosition); col = mix(col, f.rgb, f.a);
  float a = min(d * 0.75, 0.85);
  gl_FragColor = vec4(col * a, a);
}`,le=class{constructor(e){this.scene=e,this.mesh=null,this.on=!0,this.uniforms={tNoise:{value:D()},uTime:{value:0},uSpeed:{value:14},uOn:{value:1},uWindDir:{value:new i(1,0,0)},uSunCol:{value:new m(1,1,1)},uAmbCol:{value:new m(.3,.3,.3)},...C.uniforms}}clear(){this.mesh&&(this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.mesh=null)}build(e,n={}){this.clear();let r=e.terrain,i=e.track;if(!r||!r.heights||!i)return 0;let o=i.bounds.minY,s=r.ox,c=r.oz,l=Math.floor(r.nx*r.cell/40),u=Math.floor(r.nz*r.cell/40),m=new Float32Array(l*u);for(let e=0;e<u;e++)for(let t=0;t<l;t++)m[e*l+t]=r.height(s+(t+.5)*40,c+(e+.5)*40);let h=[];for(let e=i.s0;e<i.s1;e+=60)h.push([i.x(e),i.y(e),i.z(e)]);let g=[];for(let e=0;e<u;e++)for(let t=0;t<l;t++){let n=m[e*l+t],r=!0;for(let i=-2;i<=2&&r;i++)for(let a=-2;a<=2;a++){let o=t+a,s=e+i;if((a||i)&&o>=0&&s>=0&&o<l&&s<u&&m[s*l+o]>n){r=!1;break}}if(!r)continue;let i=s+(t+.5)*40,a=c+(e+.5)*40,d=1e9,f=o;for(let e of h){let t=Math.hypot(e[0]-i,e[2]-a);t<d&&(d=t,f=e[1])}d<220||d>2200||n-f<140||g.push({x:i,y:n,z:a,k:n-f-d*.05})}g.sort((e,t)=>t.k-e.k);let _=[];for(let e of g){if(_.length>=(n.count||16))break;_.every(t=>Math.hypot(t.x-e.x,t.z-e.z)>240)&&_.push(e)}if(!_.length)return 0;let v=new a(1,1),y=new p;y.setIndex(v.index),y.setAttribute(`position`,v.attributes.position);let b=new Float32Array(_.length*4),x=new Float32Array(_.length*4);_.forEach((e,t)=>{let n=t*.6180339%1;b.set([e.x,e.y+2,e.z,n],t*4),x.set([260+220*n,70+50*(n*7.3%1),.75+.5*(n*3.1%1),0],t*4)}),y.setAttribute(`aP`,new f(b,4)),y.setAttribute(`aQ`,new f(x,4)),y.instanceCount=_.length;let S=1/Math.PI;n.sunColor&&this.uniforms.uSunCol.value.copy(n.sunColor).multiplyScalar(S),n.ambient&&this.uniforms.uAmbCol.value.copy(n.ambient).multiplyScalar(S);let C=new d({vertexShader:se,fragmentShader:ce,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});return this.mesh=new t(y,C),this.mesh.name=`FxSpindrift`,this.mesh.frustumCulled=!1,this.mesh.renderOrder=4,this.mesh.matrixAutoUpdate=!1,this.mesh.userData.fxMainOnly=!0,this.mesh.visible=this.on,this.scene.add(this.mesh),n.wind&&this.update(0,n.wind),_.length}setOn(e){this.on=!!e,this.mesh&&(this.mesh.visible=this.on)}update(e,t){if(this.mesh&&(this.uniforms.uTime.value=e,t)){let e=Math.hypot(t.x,t.z)||1;this.uniforms.uWindDir.value.set(t.x/e,0,t.z/e),this.uniforms.uSpeed.value=4+e*3.2}}dispose(){this.clear()}},ue=`
attribute vec4 aSeed;                 // xyz position seed 0..1, w random
attribute vec4 aSeed2;                // size, life, phase, turn
uniform vec3 uCam, uBox, uWind; uniform float uTime, uGust, uBase, uLift;
uniform vec3 uSunCol, uAmbCol, uTint;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA; varying vec2 vSeed;
${T}
void main(){
  float life = mix(14.0, 30.0, aSeed2.y), ph = uTime / life + aSeed2.z, age = fract(ph), cyc = floor(ph);
  vec3 sd = fract(aSeed.xyz + cyc * vec3(0.61803, 0.41421, 0.73205));          // a new spot every life cycle (unseen at the wrap)
  vec3 wp = vec3(sd.x * uBox.x, 0.0, sd.z * uBox.z) + uWind * uTime;
  wp.xz = uCam.xz + (fract((wp.xz - uCam.xz) / uBox.xz + 0.5) - 0.5) * uBox.xz;   // wrapped around the camera
  wp.y = uBase - 1.0 + uBox.y * sd.y * sd.y + age * uLift;                      // most of it hugs the ground, rising a little as it goes
  float size = mix(7.0, 18.0, aSeed2.x) * (0.8 + 0.45 * age);
  // gust fronts sweep along the wind: where one passes, the wisps thicken and stretch into streaks
  vec2 wd = normalize(uWind.xz + 1e-4);
  float front = 0.5 + 0.5 * sin(dot(wp.xz, wd) * 0.045 - uTime * 0.9 + aSeed.w * 1.3);
  float gust = uGust * smoothstep(0.35, 0.95, front);
  vec3 a = (viewMatrix * vec4(wp, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(wp + vec3(wd.x, 0.0, wd.y), 1.0)).xyz;
  vec2 ax = b.xy - a.xy; float l = length(ax); ax = l > 1e-4 ? ax / l : vec2(1.0, 0.0);
  // long axis: along the wind as seen on screen, flattened toward the horizon (wisps lie along the ground), with its own
  // slow turn of a few degrees either way; gusts pull it out into a thin streak
  vec2 hz = normalize(vec2(ax.x, ax.y * 0.35) + 1e-4); hz *= sign(hz.x + 1e-4);
  float ang = (aSeed2.w - 0.5) * 0.5 + sin(uTime * 0.15 + aSeed2.w * 20.0) * 0.08;
  vec2 dir = vec2(hz.x * cos(ang) - hz.y * sin(ang), hz.x * sin(ang) + hz.y * cos(ang));
  float stretch = 1.6 + 0.8 * gust;
  vec2 q = position.xy;                                                          // -0.5 .. 0.5
  vec3 p = a + vec3(dir * q.x * size * stretch + vec2(-dir.y, dir.x) * q.y * size / sqrt(stretch), 0.0);
  gl_Position = projectionMatrix * vec4(p, 1.0);
  vUv = position.xy * 2.0; vZ = -a.z; vSeed = aSeed.xy * 17.0 + aSeed2.zw * 5.0;
  // light: sun through the baked terrain shadow, strong forward scatter toward the sun, sky fill
  vec3 vd = normalize(wp - cameraPosition);
  float cosT = dot(vd, uAtSunDir), g = 0.55, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
  vCol = uTint * (uSunCol * atSunVis(wp) * (0.3 + 0.32 * hg) + uAmbCol * 0.7);
  vec3 e = abs((wp - uCam) / vec3(uBox.x, 60.0, uBox.z)) * 2.0;
  float env = smoothstep(0.0, 0.4, age) * (1.0 - smoothstep(0.4, 1.0, age));
  vA = env * (1.0 - smoothstep(0.6, 1.0, max(e.x, e.z))) * smoothstep(3.0, 12.0, vZ) * (0.6 + 0.8 * gust);
}`,de=`
uniform float uAlpha, uTime;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA; varying vec2 vSeed;
${b}
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  float r2 = dot(vUv, vUv); if (r2 >= 1.0) discard;
  float fall = (1.0 - r2); fall *= fall * fall;                                  // zero well before the quad's edge
  vec2 p = vUv * vec2(1.1, 1.8) + vSeed + vec2(uTime * 0.05, 0.0);              // slow billows, a little longer along the wind
  float n = vn(p) * 0.55 + vn(p * 2.3 + 3.1) * 0.3 + vn(p * 5.1 + 7.7) * 0.15;
  float a = fall * (0.4 + 0.6 * smoothstep(0.2, 0.8, n)) * vA * uAlpha * fxSoft(vZ, 4.0);   // soft, no hard threshold
  if (a < 0.0008) discard;
  gl_FragColor = vec4(vCol * a, a);
}`,fe=class{constructor(e={}){let n=this.max=e.max??140,r=new a(1,1),o=this.geometry=new p;o.setIndex(r.index),o.setAttribute(`position`,r.attributes.position);let s=new Float32Array(n*4),c=new Float32Array(n*4),l=739982445,u=()=>(l=Math.imul(l^l>>>15,0x85ebca77)+0x9e3779b9>>>0,(l>>>8)/16777216);for(let e=0;e<n*4;e++)s[e]=u(),c[e]=u();o.setAttribute(`aSeed`,new f(s,4)),o.setAttribute(`aSeed2`,new f(c,4)),o.instanceCount=0,this.uniforms={uCam:{value:new i},uBox:{value:new i(150,5,150)},uWind:{value:new i(4,0,2)},uTime:{value:0},uGust:{value:0},uBase:{value:0},uLift:{value:1.6},uAlpha:{value:.2},uSunCol:{value:new m(1,1,1)},uAmbCol:{value:new m(.3,.3,.3)},uTint:{value:new m(.95,.6,.36)},...C.uniforms},this.material=new d({vertexShader:ue,fragmentShader:de,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let h=this.mesh=new t(o,this.material);h.name=`FxDust`,h.userData.fxMainOnly=!0,h.frustumCulled=!1,h.renderOrder=25,h.matrixAutoUpdate=!1,h.visible=!1,h.onBeforeRender=(e,t,n)=>{this.uniforms.uCam.value.setFromMatrixPosition(n.matrixWorld)},this.on=!1,this.count=0,this.density=1}setMap(e,t={}){this.on=!!e;let n=this.uniforms,r=1/Math.PI;if(t.sunColor&&n.uSunCol.value.copy(t.sunColor).multiplyScalar(r),t.ambient&&n.uAmbCol.value.copy(t.ambient).multiplyScalar(r),t.wind){let e=t.wind,r=Math.hypot(e.x,e.z)||1,i=t.speed??4.5;n.uWind.value.set(e.x/r*i,0,e.z/r*i)}t.tint&&n.uTint.value.fromArray(t.tint),t.alpha!==void 0&&(n.uAlpha.value=t.alpha),this.count=t.count??100,this._apply()}setDensity(e){this.density=Math.max(0,e),this._apply()}_apply(){let e=this.on?Math.min(this.max,Math.round(this.count*this.density)):0;this.geometry.instanceCount=e,this.mesh.visible=e>0}update(e,t,n){if(!this.mesh.visible)return;let r=this.uniforms;r.uTime.value=t,Number.isFinite(n)&&(r.uBase.value+=(n-r.uBase.value)*(Math.abs(n-r.uBase.value)>25?1:Math.min(1,e*1.5)));let i=.5+.5*Math.sin(t*.21)*Math.sin(t*.53+1.3),a=Math.max(0,(i-.45)/.55);r.uGust.value=a*a*(3-2*a)}dispose(){this.mesh.removeFromParent(),this.geometry.dispose(),this.material.dispose()}},H=(e,t,n)=>e<t?t:e>n?n:e,pe=(e,t,n)=>{let r=H((n-e)/(t-e),0,1);return r*r*(3-2*r)},me=e=>e-Math.floor(e);function he(e,t){let n=me(e*.1031),r=me(t*.1031),i=n*(r+33.33)+r*(n+33.33)+n*(n+33.33);return me((n+i+r+i)*(n+i))}function ge(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r;i=i*i*(3-2*i),a=a*a*(3-2*a);let o=he(n,r),s=he(n+1,r),c=he(n,r+1),l=he(n+1,r+1),u=o+(s-o)*i;return u+(c+(l-c)*i-u)*a}var _e={};function ve(e,t,n,r,i,a={}){if(a.mask=0,a.depth=0,a.water=0,!(t>.01)||!e||(e.surface(n,r,i,_e),a.y=_e.y,a.s=_e.s,_e.kind!==`road`||_e.hole))return a;let o=_e.s,s=_e.t;if(e.loop&&e.lapLength){let t=Math.max(1,Math.round(e.lapLength/12))*12/e.lapLength,n=(e.ia||0)*e.ds;o=n+(o-n)*t}let c=ge(s*.11,o*.11),l=ge(s*3,o*.7),u=c*.75+ge(s*.035,o*.035)*.6+(ge(s*.9,o*.9)-.5)*.08,d=.93-.24*t,f=u+(l-.5)*.05;return a.mask=pe(d,d+.1,f),a.depth=H((f-d)/.24,0,1)*((e.opts&&e.opts.pudDepth)??1),a.water=a.mask*(.3+.7*a.depth),a}var ye=16,be=8,xe=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,Se=`
  precision highp float;
  uniform sampler2D tPrev; uniform vec2 uShift; uniform float uTexel, uK, uKeep, uDecay;
  uniform vec4 uWin;                              // centre x, centre z, size (m)
  uniform vec4 uImpA[${ye}]; uniform vec4 uImpB[${ye}]; uniform int uImpN;   // (ax, az, bx, bz), (radius, push (- = down))
  uniform vec4 uSegA[${be}]; uniform vec4 uSegB[${be}];   // (ax, az, bx, bz), (half width, wet at a, wet at b, on)
  varying vec2 vUv;
  vec4 rd(vec2 uv) { uv += uShift; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0); return texture2D(tPrev, uv); }
  float segD(vec2 p, vec2 a, vec2 b, out float t) { vec2 pa = p - a, ba = b - a; t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); return length(pa - ba * t); }
  void main() {
    vec4 c = rd(vUv);
    float h = c.r, hp = c.g;
    // [water3] isotropic 9-point Laplacian (axes 4/6, diagonals 1/6): the 5-point one spreads rings as diamonds and leaves a
    // grid-aligned crosshatch in the wake; this one keeps them round
    float lap = (4.0 * (rd(vUv + vec2(uTexel, 0.0)).r + rd(vUv - vec2(uTexel, 0.0)).r + rd(vUv + vec2(0.0, uTexel)).r + rd(vUv - vec2(0.0, uTexel)).r)
      + rd(vUv + vec2(uTexel, uTexel)).r + rd(vUv - vec2(uTexel, uTexel)).r + rd(vUv + vec2(uTexel, -uTexel)).r + rd(vUv - vec2(uTexel, -uTexel)).r - 20.0 * h) / 6.0;
    float hn = (h + (h - hp) * uKeep + uK * lap) * 0.975;   // [water] the level itself relaxes too (~0.7 s): no standing depressions
    vec2 wp = uWin.xy + (vUv - 0.5) * uWin.z;
    float t;
    // [water] zero-mean sources: the water a tire pushes down comes up round it (the bow wave's rim). With a trough alone the
    // field filled with broad depressions whose slopes mirrored the bright sky as white bands along the tracks.
    for (int i = 0; i < ${ye}; i++) { if (i >= uImpN) break; vec4 A = uImpA[i], B = uImpB[i]; float d = segD(wp, A.xy, A.zw, t), q = d * d / (B.x * B.x); hn += B.y * (exp(-q) - 0.25 * exp(-q * 0.25)); }
    float wet = c.b * uDecay;
    for (int i = 0; i < ${be}; i++) {
      vec4 A = uSegA[i], B = uSegB[i]; if (B.w < 0.5) continue;
      float d = segD(wp, A.xy, A.zw, t);
      wet = max(wet, mix(B.y, B.z, t) * (1.0 - smoothstep(B.x * 0.65, B.x + 0.015, d)));
    }
    gl_FragColor = vec4(clamp(hn, -1.0, 1.0), h, wet, 1.0);
  }`,Ce=class{constructor(t,i,a){this.r=t,this.res=i,this.size=a,this.texel=a/i;let s={type:u,format:c,minFilter:h,magFilter:h,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1,wrapS:e,wrapT:e};this.rt=[new n(i,i,s),new n(i,i,s)],this.cur=0;for(let e of this.rt)e.texture.name=`WetField`;let l=e=>Array.from({length:e},()=>new o);this.uniforms={tPrev:{value:null},uShift:{value:new r},uTexel:{value:1/i},uK:{value:.03},uKeep:{value:.99},uDecay:{value:1},uWin:{value:new o(0,0,a,0)},uImpN:{value:0},uImpA:{value:l(ye)},uImpB:{value:l(ye)},uSegA:{value:l(be)},uSegB:{value:l(be)}},this.quad=new E(new d({vertexShader:xe,fragmentShader:Se,uniforms:this.uniforms,depthTest:!1,depthWrite:!1,toneMapped:!1})),this.cx=0,this.cz=0,this.nImp=0,this.nSeg=0,this._fresh=!0}get texture(){return this.rt[this.cur].texture}follow(e,t){let n=this.texel,r=this.size*.1;if(!this._fresh&&Math.abs(e-this.cx)<r&&Math.abs(t-this.cz)<r){this.uniforms.uShift.value.set(0,0);return}let i=Math.round(e/n)*n,a=Math.round(t/n)*n;this.uniforms.uShift.value.set(this._fresh?9:(i-this.cx)/this.size,this._fresh?9:(a-this.cz)/this.size),this.cx=i,this.cz=a,this._fresh=!1}impulse(e,t,n,r,i,a){if(this.nImp>=ye)return;let o=Math.max(i,this.texel*1.8),s=this.size*.5;if(Math.abs(n-this.cx)>s||Math.abs(r-this.cz)>s)return;let c=this.nImp++;this.uniforms.uImpA.value[c].set(e,t,n,r),this.uniforms.uImpB.value[c].set(o,a,0,0)}track(e,t,n,r,i,a,o){if(this.nSeg>=be)return;let s=this.nSeg++;this.uniforms.uSegA.value[s].set(e,t,n,r),this.uniforms.uSegB.value[s].set(Math.max(i,this.texel*.75),a,o,1)}step(e){let t=this.uniforms,n=Math.min(Math.max(e,1/240),1/30);t.uK.value=Math.min(.45,(.75*n/this.texel)**2),t.uKeep.value=Math.exp(-n*2.4),t.uDecay.value=Math.exp(-n/5.5),t.uWin.value.set(this.cx,this.cz,this.size,0),t.uImpN.value=this.nImp;for(let e=this.nSeg;e<be;e++)t.uSegB.value[e].w=0;t.tPrev.value=this.rt[this.cur].texture;let r=this.r,i=r.getRenderTarget(),a=r.autoClear;r.autoClear=!1,this.cur^=1,r.setRenderTarget(this.rt[this.cur]),this.quad.render(r),r.setRenderTarget(i),r.autoClear=a,this.nImp=0,this.nSeg=0,t.uShift.value.set(0,0)}reset(){this._fresh=!0}dispose(){for(let e of this.rt)e.dispose();this.quad.material.dispose(),this.quad.dispose()}},U=12,W=4,G=4,we=`
  attribute vec4 a0; attribute vec4 a1; attribute vec4 a2;
  uniform float uTime, uShutter, uGain; uniform vec2 uPx; uniform vec3 uWind;
  uniform vec3 uSunDir, uSunCol, uAmb;
  uniform vec4 uLampPos[${W}]; uniform vec3 uLampCol[${W}]; uniform int uLampN;
  uniform vec4 uSpotPos[${G}]; uniform vec4 uSpotDir[${G}]; uniform vec3 uSpotCol[${G}];
  varying vec2 vUv; varying vec4 vCol; varying float vZ; varying float vKind; varying float vSoft;
  // Henyey-Greenstein, x4pi (1 = isotropic): water scatters light strongly forward
  float ph(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5); }
  float hsh(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float age = uTime - a0.w, life = a1.w, kind = a2.y;
    vUv = uv * 2.0 - 1.0; vKind = kind; vZ = 1.0; vSoft = 0.1;
    if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    float seed = hsh(dot(a0.xyz, vec3(12.9898, 78.233, 37.719)) + a0.w * 91.31);
    float mist = step(1.5, kind), sheet = step(0.5, kind) * (1.0 - mist);
    float k = a2.z, gm = mix(1.0, 0.035, mist);
    vec3 vt = uWind * mix(0.3, 1.0, mist) + vec3(0.0, -9.81 * gm, 0.0) / k;           // terminal velocity
    float e = exp(-k * age);
    vec3 p = a0.xyz + vt * age + (a1.xyz - vt) * (1.0 - e) / k;
    vec3 vel = vt + (a1.xyz - vt) * e;
    float size = a2.x * (1.0 + age * (sheet * 0.8 + mist * 1.6));
    if (mist > 0.5) p.y = max(p.y, a2.w + size * 0.3);
    else if (p.y < a2.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }   // landed: gone (no specks lying on the road)
    vec3 a = (viewMatrix * vec4(p, 1.0)).xyz;
    float z = max(-a.z, 0.05);
    float w = max(size * (kind < 0.5 ? 2.2 : 1.0), uPx.x * z);                     // a drop's quad holds its soft rim
    // [perf] mist is fill: none right against the lens, and never more than ~1/14 of the view tall
    if (mist > 0.5 && z < 0.8) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    if (mist > 0.5) w = min(w, 0.05 * z);
    vec2 q = position.xy;                                                              // -0.5..0.5
    vec3 pos;
    if (mist > 0.5) {
      float ang = seed * 6.2831; vec2 dir = vec2(cos(ang), sin(ang));
      vec2 qq = q * w * 2.0;
      pos = a + vec3(dir * qq.x + vec2(-dir.y, dir.x) * qq.y, 0.0);
    } else {
      float vl = length(vel); vec3 vd = vel / max(vl, 1e-4);
      // one shutter of motion: a drop reads as a short bright streak, as in a photo; a sheet fragment is always drawn out
      // along its flight at least 3x its width ([water2]: slow ones were round flat flakes, the 'confetti')
      vec3 b = (viewMatrix * vec4(p - vd * (sheet > 0.5 ? max(vl * uShutter * 1.4, size * 3.0) : vl * uShutter * 0.9), 1.0)).xyz;
      vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
      pos = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
    }
    gl_Position = projectionMatrix * vec4(pos, 1.0);
    vZ = -pos.z; vSoft = 0.04 + 0.06 * sheet + 0.5 * mist;
    // light: sky / ground fill, the sun, the nearest lamps, the head lamps; all through the water's phase function.
    // A drop is a lens: it shows the bright sky and surroundings refracted, so it reads clear-white even in shade.
    vec3 V = normalize(cameraPosition - p);
    float g = mix(0.72, 0.6, mist), iso = mix(0.35, 0.5, mist);
    vec3 L = uAmb * (1.4 + 0.4 * mist + 0.6 * sheet);   // [water2] a water sheet shows the bright sky through and off it
    L += uSunCol * (iso + (1.0 - iso) * ph(dot(-uSunDir, V), g));
    for (int i = 0; i < ${W}; i++) {
      if (i >= uLampN) break;
      vec3 dl = uLampPos[i].xyz - p; float d2 = dot(dl, dl), f = clamp(1.0 - d2 * uLampPos[i].w, 0.0, 1.0);
      L += uLampCol[i] * (f * f / (1.0 + d2)) * (iso + (1.0 - iso) * ph(dot(-dl * inversesqrt(d2 + 1e-4), V), g));
    }
    vec3 Lt = vec3(0.0);
    for (int i = 0; i < ${G}; i++) {
      if (uSpotPos[i].w <= 0.0) continue;
      vec3 dl = p - uSpotPos[i].xyz; float d2 = dot(dl, dl), d = sqrt(d2 + 1e-4);
      float cone = smoothstep(uSpotDir[i].w, mix(uSpotDir[i].w, 1.0, 0.45), dot(dl / d, uSpotDir[i].xyz));
      float f = clamp(1.0 - d2 / (uSpotPos[i].w * uSpotPos[i].w), 0.0, 1.0);
      vec3 c = uSpotCol[i] * cone * (f * f / (0.3 + d2)) * (iso + (1.0 - iso) * ph(dot(dl / d, V), g));
      if (i < 2) L += c; else Lt += c;
    }
    // [water3] a torn sheet is a little mirror at a random tilt: now and then one flashes the sun (a specular glint, the
    // way splashes sparkle in dashcam footage), and at a grazing angle it reflects the bright sky (Fresnel)
    if (sheet > 0.5) {
      vec3 sn = normalize(vec3(hsh(seed * 13.1) - 0.5, hsh(seed * 7.7) * 0.8 + 0.2, hsh(seed * 3.3) - 0.5));
      float sp = pow(max(dot(sn, normalize(uSunDir + V)), 0.0), 90.0), fr = pow(1.0 - abs(dot(sn, V)), 4.0);
      L += uSunCol * sp * 14.0 + uAmb * fr * 2.5;
    }
    // the tail lamps only tint: a red rim at most a fifth as bright as everything else lighting the water
    float lum = dot(L, vec3(0.3, 0.5, 0.2)), lt = dot(Lt, vec3(0.3, 0.5, 0.2));
    L += Lt * min(1.0, 0.1 * lum / max(lt, 1e-4));
    vec3 alb = mix(vec3(0.92, 0.95, 1.0), vec3(0.86, 0.89, 0.93), mist);
    // alpha: a drop is nearly opaque (a lens), sheet fragments thin, mist faint; fade in fast, out at the end
    float a0v = (0.85 * (1.0 - sheet - mist) + 0.26 * sheet + 0.05 * mist) * (0.5 + 1.0 * seed);   // [water2] many thin overlapping fragments make the sheet, none reads alone
    float fade = smoothstep(0.0, 0.02 + 0.12 * mist, age) * (mist > 0.5 ? pow(1.0 - age / life, 1.3) : 1.0 - smoothstep(0.65, 1.0, age / life));
    if (mist < 0.5) a0v *= min(1.0, w / (uPx.x * z) * (kind < 0.5 ? 0.7 : 1.0));         // thinner than a pixel and a bit: dimmed, not widened
    float glint = kind < 0.5 ? 1.0 + 2.5 * pow(hsh(seed * 71.3 + floor(uTime * 20.0 + seed * 7.0)), 10.0) : 1.0;   // a drop catches the light as it tumbles
    if (mist > 0.5) a0v *= smoothstep(0.8, 2.2, z);
    vCol = vec4(L * alb * glint * uGain, a0v * fade);
  }`,Te=`
  varying vec2 vUv; varying vec4 vCol; varying float vZ; varying float vKind; varying float vSoft;
  ${b}
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0 || vCol.a <= 0.0) discard;
    float sh;
    // [pud3] round water: a drop is a crisp little lens (a clear edge, brighter rim, a hot spot up and to the side), a sheet
    // fragment a rounded blob that tapers along its motion, not a thin line (crossed lines read as cross-hatching)
    if (vKind < 0.5) { float r = sqrt(r2); sh = (1.0 - smoothstep(0.62, 0.9, r)) * (0.7 + 0.45 * smoothstep(0.3, 0.8, r)) + 0.8 * exp(-dot(vUv - vec2(-0.25, 0.3), vUv - vec2(-0.25, 0.3)) * 40.0); }
    else if (vKind < 1.5) { float ax = abs(vUv.x); sh = exp(-vUv.y * vUv.y * 2.4 / max(0.15, 1.0 - ax * ax)) * (1.0 - smoothstep(0.45, 1.0, ax)); }
    else sh = exp(-r2 * 3.0) * (1.0 - r2);
    float a = vCol.a * sh * fxSoft(vZ, vSoft);
    if (a < 0.002) discard;
    gl_FragColor = vec4(vCol.rgb * a, a);
  }`,Ee=class{constructor(e,n,c,u){this.scene=e,this.stage=n,this.max=c,this.data=new Float32Array(c*U),this.buf=new Float32Array(c*U),this.head=0,this.tail=0,this.count=0,this.live=0;let f=new a(1,1),h=this.geometry=new p;h.setIndex(f.index),h.setAttribute(`position`,f.attributes.position),h.setAttribute(`uv`,f.attributes.uv);let g=this._ib=_(new s(this.buf,U,1));h.setAttribute(`a0`,new l(g,4,0)),h.setAttribute(`a1`,new l(g,4,4)),h.setAttribute(`a2`,new l(g,4,8)),h.instanceCount=0;let v=e=>Array.from({length:e},()=>new o),y=e=>Array.from({length:e},()=>new m(0,0,0));this.uniforms={uTime:{value:0},uShutter:{value:1/90},uGain:{value:1},uPx:{value:new r(.002,0)},uWind:{value:new i},uSunDir:{value:new i(0,1,0)},uSunCol:{value:new m(1,1,1)},uAmb:{value:new m(.2,.2,.2)},uLampPos:{value:v(W)},uLampCol:{value:y(W)},uLampN:{value:0},uSpotPos:{value:v(G)},uSpotDir:{value:v(G)},uSpotCol:{value:y(G)}},this.material=new d({vertexShader:we,fragmentShader:Te,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let b=this.mesh=new t(h,this.material);b.name=u||`FxPuddleSpray`,b.frustumCulled=!1,b.renderOrder=27,b.matrixAutoUpdate=!1,b.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget()?e.getRenderTarget().height:e.domElement.height;this.uniforms.uPx.value.x=2.3/r/n.projectionMatrix.elements[5]},n?(n.add(b),n.adopt(this.material)):(b.userData.fxMainOnly=!0,e.add(b))}add(e,t,n,r,i,a,o,s,c,l,u,d){let f=this.head,p=f*U,m=this.data;m[p]=n,m[p+1]=r,m[p+2]=i,m[p+3]=e,m[p+4]=a,m[p+5]=o,m[p+6]=s,m[p+7]=l,m[p+8]=c,m[p+9]=t,m[p+10]=u,m[p+11]=d,this.head=(f+1)%this.max,this.count<this.max?this.count++:this.tail=this.head}update(e){let t=this.data,n=this.max;for(;this.count>0;){let r=this.tail*U;if(t[r+3]+t[r+7]>e)break;this.tail=(this.tail+1)%n,this.count--}let r=this.count;if(this.live=r,this.geometry.instanceCount=r,!r)return;let i=this.tail,a=i+r;a<=n?this.buf.set(t.subarray(i*U,a*U),0):(this.buf.set(t.subarray(i*U,n*U),0),this.buf.set(t.subarray(0,(a-n)*U),(n-i)*U)),this.uniforms.uTime.value=e,g(this._ib,r*U)}clear(){this.head=this.tail=this.count=this.live=0,this.geometry.instanceCount=0}dispose(){(this.mesh.parent||this.scene).remove(this.mesh),this.geometry.dispose(),this.material.dispose()}},De={low:{max:3500,mist:300,cap:180,q:.55,res:512,size:48},medium:{max:9e3,mist:500,cap:440,q:.85,res:1024,size:64},high:{max:11e3,mist:700,cap:540,q:.95,res:1024,size:64},ultra:{max:13e3,mist:900,cap:660,q:1,res:1024,size:72}},Oe={},ke={},K=new i;function Ae(e,t){let n=1.5+7.5*H(e,0,1),r=.765-.0115*(n-1.5),i=10.35*Math.sqrt(32)*.44704,a=pe(2.5,8,n),o=H((t-.45*i)/(.55*i),0,1)**1.6*(.35+.65*a);return Math.max(.25,r*(1-.77*o))}var je=e=>1-.085*H(e,0,1)**1.5,Me=class{constructor(e,t){this.game=e,this.stage=t,this.on=!1,this.time=0;let n=e.renderer,r=n&&n.gl,i=e.smoke&&e.smoke.quality;this.limit=i===`low`||e.isTouch?De.low:i===`medium`?De.medium:De.ultra;let a=this._tier();this.spray=new Ee(e.scene,null,this.limit.max,`FxPuddleDrops`),this.mist=new Ee(e.scene,t,this.limit.mist,`FxPuddleMist`);let o=!1;try{o=!!(r&&r.capabilities&&r.capabilities.isWebGL2&&(r.extensions.has(`EXT_color_buffer_float`)||r.extensions.has(`EXT_color_buffer_half_float`)))}catch{o=!1}this.field=o?new Ce(r,a.res,a.size):null,this.px=new Float32Array(4),this.pz=new Float32Array(4),this.has=!1,this.wet=new Float32Array(4),this.film=new Float32Array(4),this.filmPrev=new Float32Array(4),this.water=new Float32Array(4),this.outT=new Float32Array(4).fill(99),this.grip=new Float32Array(4).fill(1),this.depth=new Float32Array(4),this.acc=new Float32Array(32),this.budget=0,this.level=0,this.entry=0,this.stats={spray:0,mist:0,water:[0,0,0,0],grip:[1,1,1,1],wet:[0,0,0,0],film:[0,0,0,0]};let s=739982445;this.rnd=()=>{s=s+0x6d2b79f5|0;let e=Math.imul(s^s>>>15,1|s);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296},this._lampT=0,this.lamps=[],this._ld=new Float32Array(W),this._li=new Int32Array(W)}setMap(e,t={}){let n=e&&e.uniforms,r=n&&n.uWet?n.uWet.value:0;this.road=e,this.on=!!e&&r>.01,this.has=!1,this.spray.clear(),this.mist.clear(),this.wet.fill(0),this.film.fill(0),this.water.fill(0),this.grip.fill(1),this.acc.fill(0),this.outT.fill(99),this._resetGrip(),this.field&&this.field.reset(),n&&n.uWetField&&n.uWetField.value.set(0,0,1,0),n&&n.uPudRain&&(n.uPudRain.value=0);let i=this.game;if(i.skids&&(i.skids.wet=this.on?this.wet:null),i.audio&&i.audio.setWater&&i.audio.setWater(0,0,0),!this.on)return;let a=1/Math.PI;for(let e of[this.spray.uniforms,this.mist.uniforms])t.sunDir&&e.uSunDir.value.copy(t.sunDir).normalize(),t.sunColor&&e.uSunCol.value.copy(t.sunColor).multiplyScalar(a),t.ambient&&e.uAmb.value.copy(t.ambient).multiplyScalar(a),t.wind&&e.uWind.value.copy(t.wind);this.lamps=t.lamps||[],this.rain=!!t.rain,this.damp=H(t.damp||0,0,1),n&&n.uPudRain&&(n.uPudRain.value=+!!this.rain)}_tier(){let e=this.game.renderer,t=e&&e.qualityName||`high`,n=De[t]||De.high,r=this.limit;return this._tn===t&&this.T?this.T:(this._tn=t,this.T={cap:Math.min(n.cap,r.cap),q:Math.min(n.q,r.q),res:Math.min(n.res,r.res),size:Math.min(n.size,r.size)})}_resetGrip(){let e=this.game.veh;e&&e.wetGrip&&e.wetGrip.fill(1)}_lights(e,t){let n=this.game;if((this._lampT-=t)<=0){this._lampT=.25;let t=this.lamps,n=this._ld,r=this._li,i=0;for(let a=0;a<t.length;a++){let o=t[a].position,s=(o.x-e.x)**2+(o.z-e.z)**2;if(i<W){n[i]=s,r[i]=a,i++;continue}let c=0;for(let e=1;e<W;e++)n[e]>n[c]&&(c=e);s<n[c]&&(n[c]=s,r[c]=a)}for(let e of[this.spray.uniforms,this.mist.uniforms]){for(let n=0;n<i;n++){let i=t[r[n]],a=i.distance>0?i.distance:400;e.uLampPos.value[n].set(i.position.x,i.position.y,i.position.z,1/(a*a)),e.uLampCol.value[n].copy(i.color).multiplyScalar((i.intensity??1)*.7/Math.PI)}e.uLampN.value=i}}let r=this.spray.uniforms,i=this.mist.uniforms,a=n.model,o=a&&a.root,s=a&&a.lights?a.lights:{head:1,brake:0},c=Math.sin(e.h),l=Math.cos(e.h);for(let e=0;e<G;e++)r.uSpotPos.value[e].w=0;if(o){let t=this.game.fxw&&this.game.fxw.night;if(a.headlights&&(s.head??1)>0)for(let e=0;e<2&&e<a.headlights.length;e++)K.copy(a.headlights[e]),o.localToWorld(K),r.uSpotPos.value[e].set(K.x,K.y,K.z,45),r.uSpotDir.value[e].set(c*.995,-.1,l*.995,.86),r.uSpotCol.value[e].setRGB(1,.95,.86).multiplyScalar((t?900:300)*(a.lampDamage?a.lampDamage.head[e]??1:1));if(a.taillights)for(let n=0;n<2&&n<a.taillights.length;n++)K.copy(a.taillights[n]),o.localToWorld(K),r.uSpotPos.value[2+n].set(K.x,K.y,K.z,6),r.uSpotDir.value[2+n].set(-c,-.25,-l,.2),r.uSpotCol.value[2+n].setRGB(1,.06,.03).multiplyScalar((t?.9:0)+(e.brake||0)*(t?4:.3))}for(let e=0;e<G;e++)i.uSpotPos.value[e].copy(r.uSpotPos.value[e]),i.uSpotDir.value[e].copy(r.uSpotDir.value[e]),i.uSpotCol.value[e].copy(r.uSpotCol.value[e])}_take(e,t,n,r){let i=this.acc,a=e*8+t,o=(i[a]+=n*r)|0;return i[a]-=o,o>this.budget&&(o=this.budget),this.budget-=o,o}update(e,t){if(!this.on)return;let n=this.game,r=n.veh,i=this.road,a=i.uniforms,o=a.uWet.value;if(!r||!n._wx)return;this.time+=e;let s=this.time,c=this.rnd,l=this.spray,u=this.mist,d=this.field,f=this._tier(),p=n.renderer&&n.renderer.pipe,m=Math.min(.025,Math.max(1/240,p&&p.look&&p.look.shutter||1/90));if(l.uniforms.uShutter.value=m,u.uniforms.uShutter.value=m,r.wetGrip||(r.wetGrip=[1,1,1,1]),d){let e=Math.hypot(r.vx,r.vz),t=e>2?d.size*.2/e:0;d.follow(r.x-r.vx*t,r.z-r.vz*t)}e>0&&this._lights(r,e);let h=r.S.wheelR||.32,g=n.model&&n.model.dims&&n.model.dims.wheelWidth||.24,_=n.fxw&&n.fxw.temp||0;this.budget=t?f.cap:0;let v=0,y=0;for(let a=0;a<4;a++){let p=n._wx[a],m=n._wz[a],b=n._wy?n._wy[a]:r.y,x=r.vx,S=r.vz;if(this.has&&e>0){let t=p-this.px[a],n=m-this.pz[a];t*t+n*n<9&&(x=t/e,S=n/e)}let C=this.has?Math.hypot(p-this.px[a],m-this.pz[a]):0,w=C>3;ve(i,o,p,m,r.hintS,Oe);let T=Oe.water,E=Math.hypot(x,S),D=Oe.depth,O=r.h+(a<2&&r.steer||0),k=Math.sin(O),A=Math.cos(O),j=-Math.cos(O),M=Math.sin(O),N=a%2?1:-1,P=x*k+S*A,F=x*j+S*M,I=a>=2?(r.wRear||0)*h:r.wFront?(r.wFront[a]||0)*h:P,L=I-P,ee=r.slipV&&r.slipV[a]||Math.abs(F);if(w)this.wet[a]=0,this.film[a]=0,this.outT[a]=99;else if(T>.02)this.outT[a]>.4&&T>.1&&(y=Math.max(y,T*H(E/12,0,1.5))),this.wet[a]=Math.max(this.wet[a],Math.min(1,.5+1.6*T)),this.film[a]=Math.max(this.film[a],Math.min(1,.45+1.4*T)),this.outT[a]=0;else{let t=H(E/12,0,1),n=H((ee-1)/4,0,1),r=a>=2?_:_*.4;this.wet[a]=Math.max(0,this.wet[a]-(.06+.14*t)*(1+.9*n+.6*r)*e),this.film[a]*=Math.exp(-C/(6*(1+.6*n))-e*.15),this.outT[a]+=e}let R=pe(.02,.3,T),te=je(this.wet[a])*(1-R)+Ae(D,E)*R;if(this.grip[a]+=(te-this.grip[a])*(te<this.grip[a]?1-Math.exp(-e*30):1-Math.exp(-e*12)),Math.abs(te-this.grip[a])<2e-4&&(this.grip[a]=te),r.wetGrip[a]=this.grip[a],this.depth[a]=D,v+=T*H(E/20,0,1.4)*.25+this.film[a]*H((E-8)/25,0,1)*.04,d&&this.has&&!w&&C>.01&&T<.3&&this.film[a]>.03){let e=H(Math.abs(F)/Math.max(E,1),0,1)*.14;d.track(this.px[a],this.pz[a],p,m,g*.46+e,Math.min(1,this.filmPrev[a]*.95),Math.min(1,this.film[a]*.95))}if(this.water[a]=T,!t||w)continue;let ne=(this.wet[a]>.3?Math.exp(-this.outT[a]/.7)*pe(.3,.8,this.wet[a]):0)*(T>.02?0:1)+pe(.45,.85,this.damp)*.1;if(ne>.01&&E>6){let t=this._take(a,7,220*ne*f.q*H((E-6)/18,0,1.3),e);for(let n=0;n<t;n++){let t=.3+.9*c(),n=.6+.12*I*(.3+.7*c()),r=.6+.3*c();l.add(s-c()*e,0,p-k*h*Math.sin(t),b+h*(1-Math.cos(t))*.8,m-A*h*Math.sin(t),x*r-k*Math.max(0,L)*.3+j*N*.5*c(),n,S*r-A*Math.max(0,L)*.3+M*N*.5*c(),.0012+.0022*c(),.35+.35*c(),.5+.5*c(),b)}}if(T<.02||(d&&E>.4&&this.has&&d.impulse(this.px[a]+k*.12,this.pz[a]+A*.12,p+k*.12,m+A*.12,.2+.003*E,-T*Math.min(1,E/6)*.045),E<1&&Math.abs(L)<2))continue;let z=T*f.q,B=Math.abs(F),re=Math.sign(F)||N,V=this._take(a,0,1900*z*H(E/12,.1,1.8),e),ie=.6+.03*E;for(let t=0;t<V;t++){let t=c()<.75?N:-N,n=t*(.6+.2*E)*(.45+.8*c()),r=(.9+.15*E)*(.25+1*c()),i=.3+.45*c(),a=(c()-.65)*.25,o=p+j*t*g*.5+k*a,u=m+M*t*g*.5+A*a,d=+(c()<.55);l.add(s-c()*e,d,o,b+.02,u,x*i+j*n+(c()-.5)*.5,r,S*i+M*n+(c()-.5)*.5,d===1?(.025+.04*c())*ie:.002+.0045*c()*c(),d===1?.12+.16*c():.45+.45*c(),d===1?1.4+1*c():.5+.6*c(),b)}V=this._take(a,1,(a>=2?1:.45)*900*z*H((E-4)/20,0,1.4)+500*z*H((L-1.5)/8,0,1.3),e);for(let t=0;t<V;t++){let t=(.08+.13*c())*Math.max(I,E)+.4,n=Math.max(0,L)*(.2+.4*c()),r=.55+.35*c(),i=p-k*h*(.25+.3*c())+j*(c()-.5)*g,a=m-A*h*(.25+.3*c())+M*(c()-.5)*g,o=.45+.05*E,u=c()<.65?0:1;l.add(s-c()*e,u,i,b+h*(.1+.35*c()),a,x*r-k*n+(c()-.5)*o+j*N*.4*c(),t,S*r-A*n+(c()-.5)*o+M*N*.4*c(),u===1?(.02+.035*c())*ie:.0015+.0035*c(),u===1?.14+.16*c():.6+.6*c(),u===1?2+c():.35+.5*c(),b)}V=this._take(a,2,1400*z*H((B-1.2)/6,0,1.6),e);for(let t=0;t<V;t++){let t=B*(.8+.6*c()),n=(.8+.15*B)*(.35+.9*c()),r=.35+.4*c(),i=p+j*re*g*.55+k*(c()-.5)*.3,a=m+M*re*g*.55+A*(c()-.5)*.3,o=+(c()<.45);l.add(s-c()*e,o,i,b+.03,a,j*re*t+k*P*r+(c()-.5),n,M*re*t+A*P*r+(c()-.5),o===1?(.025+.04*c())*ie:.0015+.0035*c(),o===1?.14+.16*c():.5+.55*c(),o===1?1.8+1.2*c():.45+.5*c(),b)}V=this._take(a,3,26*z*H((E-12.5)/15,0,1.4)+14*z*H((B-5)/8,0,1),e);for(let t=0;t<V;t++){let t=p-k*h*.6+j*N*.2*c(),n=m-A*h*.6+M*N*.2*c();u.add(s-c()*e,2,t,b+.12+.25*c(),n,x*(.45+.3*c())+j*N*(.5+c())+j*re*B*.3,.3+.6*c(),S*(.45+.3*c())+M*N*(.5+c())+M*re*B*.3,.08+.1*c(),.35+.35*c(),3.2+1.5*c(),b)}if(d)for(let e=0;e<2;e++){if(c()>Math.min(1,z*2))continue;let e=.15+.5*c(),t=N*(.7+.2*E)*.5*c(),n=p+x*e*.5+j*t*e,a=m+S*e*.5+M*t*e;ve(i,o,n,a,r.hintS,ke).mask>.3&&d.impulse(n,a,n,a,.05+.05*c(),-.015-.025*c())}}this.filmPrev.set(this.film);for(let e=0;e<4;e++)this.px[e]=n._wx[e],this.pz[e]=n._wz[e];this.has=!0,d&&e>0?(d.step(e),a.tWetField&&(a.tWetField.value=d.texture,a.uWetField.value.set(d.cx,d.cz,d.size,1),a.uWetFieldP.value.set(1/d.res,3,1,s))):a.uWetFieldP&&(a.uWetFieldP.value.w=s),this.level=t?H(v,0,1):0,this.entry=t?H(y,0,1):0,n.audio&&n.audio.setWater&&n.audio.setWater(this.level,r.speed,this.entry),l.update(s),u.update(s);let b=this.stats;b.spray=l.live,b.mist=u.live;for(let e=0;e<4;e++)b.water[e]=Math.round(this.water[e]*100)/100,b.grip[e]=Math.round(this.grip[e]*1e3)/1e3,b.wet[e]=Math.round(this.wet[e]*100)/100,b.film[e]=Math.round(this.film[e]*100)/100}dispose(){this._resetGrip();let e=this.road&&this.road.uniforms;e&&e.uWetField&&(e.uWetField.value.w=0),this.game.skids&&this.game.skids.wet===this.wet&&(this.game.skids.wet=null),this.spray.dispose(),this.mist.dispose(),this.field&&this.field.dispose()}},q=new i,J=new i,Y=new m,Ne={},X=new Float32Array(8);new i(0,1,0);var Pe=new i,Z=(e,t,n)=>new m(e,t,n),Q=(e,t,n)=>e<t?t:e>n?n:e,$={grass:{tint:Z(.64,.48,.3),op:1.2,life:.75,size:.9,roll:.25,chip:Z(.2,.17,.1),chipSize:.016,chips:9,rut:Z(.62,.56,.46),rutOp:.5},dirt:{tint:Z(.66,.47,.28),op:1.3,life:.9,size:1,roll:.35,chip:Z(.24,.18,.12),chipSize:.018,chips:12,rut:Z(.6,.52,.42),rutOp:.55},sand:{tint:Z(1,.72,.44),op:1,life:1.35,size:1.1,roll:.4,chip:Z(.55,.4,.26),chipSize:.01,chips:6,rut:Z(.7,.62,.54),rutOp:.6},snow:{tint:Z(1.36,1.38,1.42),op:1,life:.42,size:.85,roll:.5,chip:Z(1,1.02,1.08),chipSize:.022,chips:14,rut:Z(.66,.72,.84),rutOp:.7},concrete:null,metal:null,road:null,kerb:null},Fe={lot:{air:`rain`,wet:.85,plume:{buoyancy:.25,lifeMin:1.2,lifeMax:3}},valley:{air:`motes`,plume:{buoyancy:.5,lifeMin:2.5,lifeMax:5},edge:`grass`},heights:{air:null,snow:`flurry`,spindrift:16,plume:{buoyancy:-.25,lifeMin:2.2,lifeMax:4.5},edge:`snow`,cold:1},redrock:{air:null,dust:{tint:[.92,.6,.42],count:46,alpha:.16,speed:3.2},plume:{buoyancy:.18,lifeMin:6,lifeMax:11,sizeStart:.7,sizeEndMin:4.6,sizeEndMax:9,opacity:.085,maxAlpha:.22,thinning:1.15,erosion:.36,shadow:.7,groundShadow:.18,scatter:4.5,turbulence:.7,spread:1.7,inherit:.3},surf:{sand:{tint:Z(.92,.62,.43),op:.6,life:1.9,size:1.7}},edge:`sand`},ring:{air:null,plume:{buoyancy:.6,lifeMin:3,lifeMax:6}},harbor:{air:null,wet:0,plume:{buoyancy:.2,lifeMin:1.6,lifeMax:3.6}},city:{air:null,wet:0,plume:{buoyancy:.35,lifeMin:1.8,lifeMax:4}},sakura:{air:null,snow:`light`,plume:{buoyancy:.3,lifeMin:2.2,lifeMax:4.5},edge:`grass`,cold:1},highland:{air:null,plume:{buoyancy:.3,lifeMin:2.2,lifeMax:4.5},edge:`grass`,cold:1},karst:{air:null,plume:{buoyancy:.3,lifeMin:2.2,lifeMax:4.5},edge:`grass`}},Ie={heights:[2.2,.9,.5,10],highland:[2.6,1,.45,9],sakura:[1.1,.45,.4,12],karst:[1.3,.5,.4,11],coast:[2.4,.7,.4,8],island:[2.2,-.8,.4,8],harbor:[1.8,-.7,.35,10],airfield:[2,.8,.4,9],outback:[1.6,.6,.45,9],redrock:[1.8,.7,.45,9],vine:[1,.4,.35,12],valley:[1,.4,.35,12],city:[.6,.25,.3,14],lot:[.8,.3,.3,12],ring:[0,0,0,10]},Le={low:{scale:.25,budget:3,air:0},medium:{scale:.333,budget:4.5,air:.5},high:{scale:.4,budget:5,air:1},ultra:{scale:.5,budget:9,air:1}},Re={guardrail:{sparks:1,tint:Z(1,.86,.55),h:[.42,.64],life:1,speed:1,bounce:.38,chunks:.035,dust:0,flecks:.5},concrete:{sparks:.22,tint:Z(1,.62,.3),h:[.15,.7],life:.6,speed:.75,bounce:.28,chunks:.01,dust:1,flecks:1,dustTint:Z(.72,.7,.66)},metal:{sparks:1.5,tint:Z(1,.93,.78),h:[.15,.85],life:1.15,speed:1.1,bounce:.46,chunks:.05,dust:0,flecks:.3}},ze=e=>Math.max(.4,Math.min(1,e)),Be=class{constructor(e){this.game=e;let t=e.renderer,n=e.smoke?e.smoke.quality===`low`:!!e.isTouch;this.low=n,this.mid=!!(e.smoke&&e.smoke.quality===`medium`),this.mapId=null,this.time=0,t&&t.gl&&t.gl.getContext&&y(t.gl.getContext()),this.stage=t&&t.photoreal&&t.pipe?new v({scale:.4}).attach(t.pipe):null;let r=e.scene,a=this.stage;if(this.plume=new x(r,{max:n?1400:2200,quality:n?`low`:`high`,renderer:t&&t.gl}),Object.assign(this.plume.params,{rate:n?40:66,sizeStart:.42,sizeEndMin:1.7,sizeEndMax:3.3,opacity:.16,inherit:.4,spread:1.3,wakeSize:1.5,groundShadow:.5,erosion:.66,veil:.05}),this.plume.mesh.renderOrder=19,this.plume.stepDt=1/60,this.bits=new N(r,{max:n?600:1800}),this.air=new ee(r,{max:n?2200:5200}),this.snow=new V(r),this.spin=new le(r),this.dust=new fe,a?(a.add(this.dust.mesh),a.adopt(this.dust.material)):r.add(this.dust.mesh),this.trample=new w(t&&t.gl),this.puddles=new Me(e,a),this.ruts=new S(r,{max:n?1200:3e3,opacity:.6}),this.ruts.mesh.renderOrder=-7,a)for(let t of[e.smoke,e.exhaust,this.plume])t&&t.setStage&&t.setStage(a);this.temp=0,this._gust=1,this._gustT=0,this._glow=0,this._glowPos=new i,this._glowCol=new m(1,.6,.25),this._wall=[0,0,0,0],this._acc=new Float32Array(16),this._cone=0,this.lamps=[],this._paint=new m(.5,.5,.55),this.stats={plume:0,bits:0},this._plume0={...this.plume.params}}setMap(e){let t=this.game,n=t.level,r=n.env||{},a=t.level.def&&t.level.def.like,o=this.M={...Fe[e]||Fe[a]||{}};o.S={};for(let e in $)o.S[e]=$[e]&&o.surf&&o.surf[e]?{...$[e],...o.surf[e]}:$[e];{let e=n.road&&n.road.uniforms&&n.road.uniforms.uWet?n.road.uniforms.uWet.value:0;o.wet===void 0&&e>.05&&(o.wet=e)}this.mapId=e,n.fxStage=this.stage;let s=n.road,c=!!(t.level.def&&t.level.def.night)||e===`lot`;if(s||this.puddles.setMap(null),this.trample.reset(),!s)return;this.night=c;let l=new m(r.sunColor??0xffffff).multiplyScalar(r.sunIntensity??3),u=new m(r.hemiSky??8952268).multiplyScalar(r.ambient??1),d=this.wind=new i(1.2,0,.6),f=(e,n)=>s.surface(e,n,t.veh.hintS,Ne).y;this.plume.clear(),this.bits.clear(),this.ruts.clear();let p=new m(r.hemiGround??4469538).multiplyScalar((r.ambient??1)*.9);this.plume.setEnvironment({sunDir:r.sunDir,sunColor:l,ambient:u,ground:p,wind:d,groundY:f,night:+!!c}),t.smoke&&t.smoke.setEnvironment({ground:p}),Object.assign(this.plume.params,this._plume0,o.plume||{}),this.bits.setEnvironment({sunColor:l,ambient:u,groundY:f});let h=this.lamps=(n.lamps||[]).filter(e=>e&&e.isPointLight).map(e=>({position:e.getWorldPosition(new i),color:e.color,intensity:e.intensity,distance:e.distance}));for(let e of[t.smoke,this.plume])e&&e.setSceneLamps&&e.setSceneLamps(h);this.air.setMap(o.air,{density:1,lamps:h,sunColor:l,ambient:u,wind:d}),this.dust.setMap(!!o.dust&&!!this.stage,{...o.dust||{},sunColor:l,ambient:u,wind:d});{let e=n.track,a=[],c=t=>new i(e.x(t),e.y(t),e.z(t));if(o.snow&&e&&e.tags){for(let t of e.tags)if(t.tag===`tunnel`)for(let n=t.s0+3;n<t.s1-3;n+=8){let r=Math.min(n+8,t.s1-3);a.push({a:c(n),b:c(r),r:(e.val?e.val(`rw`,n):6)+2.5,roof:8})}}this.snow.tier=t.renderer&&t.renderer.qualityName||`high`,this.snow.setMap(o.snow||null,{sunColor:l,ambient:u,cover:a}),this.spin.clear(),o.spindrift&&this.spin.build(n,{count:o.spindrift,wind:this.snow.wind,sunColor:l,ambient:u});let d=s.uniforms||{},f=r.roadSnow||[0,0,0];if(d.uSnow&&d.uSnow.value.set(f[0],f[1],f[2],0),d.uWear&&(d.uWear.value=r.roadWear||0),d.uRoadTone&&(d.uRoadTone.value=r.roadTone??1),d.uSnowCov){let t=[];for(let n of(e&&e.tags?e.tags:[]).filter(e=>e.tag===`tunnel`).sort((e,t)=>e.s0-t.s0)){let e=t[t.length-1];e&&n.s0<=e.s1+1?e.s1=Math.max(e.s1,n.s1):t.push({s0:n.s0,s1:n.s1})}d.uSnowCov.value.forEach((e,n)=>t[n]?e.set(t[n].s0,t[n].s1):e.set(-1e9,-1e9))}}this._tier=null,this._tierApply(),this.puddles.setMap(s,{sunDir:r.sunDir,sunColor:l,ambient:u,wind:d,lamps:h,rain:o.air===`rain`,damp:o.wet||0});let g=$[s.shoulderKind];if(g&&(this.ruts.uniforms.uRubber.value.copy(g.rut),this.ruts.uniforms.uOpacity.value=g.rutOp),this.barrier=Re[s.opts&&s.opts.barrier]||Re.concrete,t.exhaust&&(t.exhaust.params.lightPower=c?7:2.5),t.smoke){t.smoke.params.groundShadow=c?0:.85;for(let e=2;e<6;e++)t.smoke.setLight(e,null,null,0)}for(let e=0;e<6;e++)this.plume.setLight(e,null,null,0);this.temp=0}_tierApply(){let e=this.game.renderer,t=e&&e.qualityName||`high`,n=Math.round(ze(this.game.frameLoad??1)*10)/10;if(t===this._tier&&n===this._load)return;let r=t!==this._tier;this._tier=t,this._load=n;let i=Le[t]||Le.high,a=this.game;this.stage&&r&&(this.stage.scale=i.scale,this.stage.probe=t===`ultra`),a.smoke&&(a.smoke.params.fillBudget=(this.low?Math.min(i.budget,3):this.mid?Math.min(i.budget,4):i.budget)*n),this.plume.params.fillBudget=i.budget*.5*n,r&&(this.mapId&&this.M&&this.air.setDensity((this.low?.45:1)*i.air),this.dust.setDensity((this.low?.5:1)*i.air),this.snow.setTier(t),this.spin.setOn(t===`high`||t===`ultra`))}splash(e,t,n,r,i,a){let o=Math.min(1,.35+a/25),s=this.low?6:12;for(let a=0;a<s;a++){let c=a/s*6.2831853,l=1.6+Math.random()*.8;q.set(e+Math.cos(c)*l,t+.2,n+Math.sin(c)*l),J.set(Math.cos(c)*2.5*o+r*.25,3.5+4.5*o*Math.random(),Math.sin(c)*2.5*o+i*.25),this.plume.emit(q,J,1,{dt:.05,tint:Y.setRGB(.88,.92,.96),opacity:.7,life:1.4,size:1.6+o})}q.set(e+r*.08,t+.4,n+i*.08),J.set(r*.5,5*o,i*.5),this.plume.emit(q,J,1,{dt:.05,tint:Y.setRGB(.92,.95,.98),opacity:.8,life:1.8,size:3*o+1.5}),q.set(e,t+.5,n),J.set(r*.4,4+3*o,i*.4),this.bits.spawn(2,q,J,{n:this.low?40:90,spread:3.5*o+1.5,up:3*o,size:.02,life:1.4,color:Y.setRGB(.75,.82,.88),jitter:1.4})}update(e,t){let n=this.game,r=n.veh,i=n.level,a=i&&i.road,o=n.smoke,s=n.exhaust,c=this.M||{};if(this._tierApply(),!a||!r||!this.mapId)return;{let e=Ie[this.mapId]||[1.2,.6,.3,12],n=1+e[2]*(.6*Math.sin(t*6.283/e[3])+.4*Math.sin(t*6.283/(e[3]*.37)+1.7));for(let t of[o,this.plume])t&&t.env&&t.env.wind.set(e[0]*n,0,e[1]*n)}if(a.terrain&&!a.terrain.heights)return;this.time+=e;let l=e>0&&(n.state===`play`||n.state===`countdown`||n.state===`results`);if(this.stage&&n.model&&n.model.root&&this._glassFor!==n.model.root){this._glassFor=n.model.root;let e=[],t=.58;n.model.root.traverse(n=>{n.isMesh&&n.userData.role===`glass`&&(e.push(n),n.material&&n.material.opacity<1&&(t=n.material.opacity))}),this.stage.setGlass(e,1-t)}if(s&&s.setEngine&&this._engFor!==r.S&&(this._engFor=r.S,s.setEngine(r.S)),n.model&&n.model.root&&e>0&&n._wx){let t=Math.sin(r.h),s=Math.cos(r.h),u=r.speed,d=r.S.wheelR,f=r.S.mass,p=n.model.dims||{},h=this._body||(this._body={});if(h.x=r.x,h.y=r.y??r.groundY??0,h.z=r.z,h.h=r.h,h.vx=r.vx,h.vz=r.vz,h.length=r.S.length||p.length||4.5,h.width=r.S.width||p.width||1.8,h.height=p.height||1.35,h.clearance=.2,h.c0=((r.lf||0)-(r.lr||0))/2,o&&o.setBody&&o.setBody(h),this.plume.setBody(h),o&&o.setOthers){let e=n.mp,t=this._others||(this._others=[]);if(t.length=0,e&&e.mode===`real`&&e.code&&e.peers)for(let n of e.peers.values()){let e=n.ghost;if(!e||!e.live||!e.placed)continue;let r=n.dm||[2.3,.95,0];t.push({x:e.x,y:e.y??h.y,z:e.z,h:e.h,vx:e.vx||0,vz:e.vz||0,length:r[0]*2,width:r[1]*2,height:1.35,clearance:.2,c0:r[2]})}o.setOthers(t),this.plume.setOthers&&this.plume.setOthers(t)}let g=0;for(let p=0;p<4;p++){let m=n._wx[p],h=n._wz[p],_=n._wy?n._wy[p]:r.y,v=r.surf[p],y=r.slipV[p]||0,b=Q(r.Fz[p]/(f*9.81*.25),0,1.6),x=v===`road`||v===`kerb`,S=Q((y-1.2)/8,0,1)*Math.min(1,b),C=p>=2?r.wRear*d-r.u:0;if(p>=2&&x&&(g+=Q((y-2.4)/9,0,1)*Math.min(1,b)*.5),p>=2&&x&&o&&l&&C>3.5){let n=Q((y-2.4)/9,0,1)*Math.min(1,b)*Q((C-3.5)/10,0,1)*.4;if(n>.03){let i=p===2?-1:1;q.set(m-t*.28+i*-s*.1,_+d*1.75,h-s*.28+i*t*.1),J.set(r.vx*.55-t*1.5+i*-s*1.6,.9,r.vz*.55-s*1.5+i*t*1.6),o.emit(q,J,n,{dt:e,size:.8})}}let w=(c.S||$)[v];if(w&&u>1.5&&l){let i=Q(u/26,0,1)*w.roll+S*.9;if(i>.04&&(q.set(m,_+.1,h),J.set(r.vx*.45-t*C*.25,.6+i,r.vz*.45-s*C*.25),this.plume.emit(q,J,Math.min(1,i),{dt:e,tint:w.tint,opacity:w.op,life:w.life,size:w.size}),(this._acc[p]+=e*w.chips*(.3+S*2)*Math.min(1,u/12))>=1)){let e=this._acc[p]|0;this._acc[p]-=e,J.set(r.vx*.5-t*C*.3,1.2,r.vz*.5-s*C*.3),this.bits.spawn(0,q,J,{n:e,spread:2.2+u*.08,up:1.6,color:w.chip,size:w.chipSize,life:1.6})}q.set(m,_+.014,h),Pe.set(r.normal[0],r.normal[1],r.normal[2]),this.ruts.mark(p,q,Pe,(n.model.dims.wheelWidth||.24)*1.05,Q(.45+S*.6,0,1),Math.atan2(r.vx,r.vz))}else if(this.ruts.lift(p),x&&l){if(c.wet){let n=Q((c.wet-.5)/.3,0,1),i=Q(c.wet/.6,.5,1.4),a=(Q((u-3)/24,0,1)*.7+S*.6)*i*n;a>.03&&(q.set(m,_+.06,h),J.set(r.vx*.5-t*C*.3,.6+a*1,r.vz*.5-s*C*.3),this.plume.emit(q,J,Math.min(1,a*.8),{dt:e,tint:Y.setRGB(.84,.85,.86),opacity:.3,life:.2,size:.28}),p>=2&&u>12&&(q.set(m,_+.2,h),J.set(r.vx*.3,.35,r.vz*.3),this.plume.emit(q,J,Math.min(1,a*.4),{dt:e,tint:Y.setRGB(.8,.81,.82),opacity:.12,life:.55,size:.5})))}else{let n=Q((y-3.5)/8,0,1)*Math.min(1,b);if(n>.15&&(this._acc[p]+=e*16*n)>=1){let e=this._acc[p]|0;this._acc[p]-=e,q.set(m,_+.05,h),J.set(r.vx*.4-t*C*.3,.9,r.vz*.4-s*C*.3),this.bits.spawn(0,q,J,{n:e,spread:2.6,up:1.3,color:Y.setRGB(.02,.02,.022),size:.011,life:3.2})}let o=c.edge&&(c.S||$)[c.edge];if(o&&S>.15&&u>5){a.surface(m,h,r.hintS,Ne);let t=Q(1-((i.track.val?i.track.val(`rw`,Ne.s):5)-Math.abs(Ne.t))/.9,0,1);t>.05&&(q.set(m,_+.08,h),J.set(r.vx*.4,.7,r.vz*.4),this.plume.emit(q,J,S*t*.5,{dt:e,tint:o.tint,opacity:o.op*.7,life:o.life*.7,size:.8}))}}}}if(this.temp=Q(this.temp+(g*.55-this.temp*.07)*e,0,1),o){let e=this.temp,t=c.wet?.8:1;o.emitGain=(.6+.6*e)*t,(o.emitTint||(o.emitTint=new m)).setRGB(1-.02*e,1-.045*e,1.03-.11*e)}l?this._barrier(e,r,a,t,s):this._glow>0&&(this._glow=0,this._sparkLight()),this._cones(i,r),this._lamps(n,r,t,s)}if(o&&s&&s.flash!==void 0){let e=s.flash,t=e>.02;for(let n of[o,this.plume])n.setLight(4,t?s.flashPos:null,t?Y.setRGB(1,.5,.16).multiplyScalar(e*(this.night?.45:.3)):null,t?3.2:0)}if(this.puddles.update(e,l),this.stats.puddles=this.puddles.stats,this.trample.update(e,n,n.state===`play`||n.state===`countdown`||n.state===`results`||n.state===`paused`),this.bits.update(e),this.air.update(e,this.time),this.dust.update(e,this.time,r.y??r.groundY),this.snow.kind){let t=J.set(Math.sin(r.h),-.06,Math.cos(r.h)),i=q.set(r.x,(r.y||0)+.68,r.z).addScaledVector(t,2.1),o=n.renderer&&n.renderer.pipe;this.snow.uShutter.value=Math.min(1/30,Math.max(1/240,o&&o.look.shutter||1/90)),this.snow.update(e,this.time,n.camera,{pos:i,dir:t.normalize(),on:this.night?60:14}),this.spin.update(this.time,this.snow.wind);let s=this.snow.wind,c=this.snow.off,l=(a.uniforms||{}).uSnowW,u=Math.hypot(s.x,s.z)||1;l&&l.value.set(s.x,s.z,u,(c.x*s.x+c.z*s.z)/u)}n.skids&&n.skids.flush&&n.skids.flush(),this.ruts.flush(),this.plume.update(e,n.camera),this.stats.plume=this.plume.live,this.stats.bits=this.bits.live}_barrier(e,t,n,r,i){let a=this.barrier,o=this.bits,s=t.speed,c=o._rnd;if(this._glow*=Math.exp(-e/.06),!a||s<1.5||!n.segments){this._pvn=0,this._sparkLight();return}t.corners(X);let l=-1,u=1,d=0,f=0,p=0,m=0;if(n.segments(Math.round(t.hintS/n.ds),(e,t,n,r,i,a)=>{let o=n-e,s=r-t,c=o*o+s*s;for(let n=0;n<4;n++){let r=X[n*2],h=X[n*2+1],g=(r-e)*i+(h-t)*a;if(g>u||g<-1.2)continue;let _=((r-e)*o+(h-t)*s)/c;_<-.05||_>1.05||(l=n,u=g,d=i,f=a,p=e,m=t)}}),l<0){this._pvn=0,this._sparkLight();return}let h=-(t.vx*d+t.vz*f),g=this._pvn||0;this._pvn=h;let _=-f,v=d,y=t.vx*_+t.vz*v;y<0&&(_=-_,v=-v,y=-y);let b=u<.4&&g>.45&&h<g*.5?g:0,x=+(u<.1&&y>2.5);if(this._wall[l]=b||x?1:0,!b&&!x){this._sparkLight();return}let S=-1,C=9;for(let e=0;e<4;e++){if(e===l)continue;let t=(X[e*2]-p)*d+(X[e*2+1]-m)*f;t<C&&(C=t,S=e)}let w=X[l*2]-d*Math.max(0,u),T=X[l*2+1]-f*Math.max(0,u),E=X[S*2]-X[l*2],D=X[S*2+1]-X[l*2+1],O=Math.hypot(E,D)||1;E/=O,D/=O;let k=C<.18?O:.3+.25*this._gust,A=t.y||0,j=a.h[0],M=a.h[1],N=a.tint;if((this._gustT-=e)<=0){this._gustT=.05+.2*c();let e=c();this._gustTo=.12+2.6*e*e}this._gust+=((this._gustTo??1)-this._gust)*Math.min(1,e*14);let P=a.sparks*(x*4.2*y**1.25*this._gust*e+(b?14+b*24*(.6+.8*c()):0)),F=0;x&&c()<e*2.2*Math.min(1.5,y/12)*a.sparks&&(P+=8+30*c()*c(),F=1+(c()*2.5|0)),b&&(F+=1+(b*(.5+c())|0)),this.low&&(P*=.5);let I=(this._sp=(this._sp||0)+P)|0;this._sp-=I,I>120&&(I=120);for(let e=0;e<I;e++){let t=c(),n=w+E*k*t*t+(c()-.5)*.04,r=T+D*k*t*t+(c()-.5)*.04,i=A+j+(M-j)*c(),s=c(),l=e<F||s<a.chunks,u=!l&&s>.8,p=l?.011+.009*c():u?.0055+.005*c():.0022+.0035*c(),m=(l?1.1+1.5*c():u?.35+.7*c():.08+.5*c()*c())*a.life,h=(l?.2+.4*c():.15+.85*c())*y*a.speed,g=(.3+4.5*c()*c())*a.speed+(b?b*c()*1.2:0),x=c();o.add(1,n,i,r,_*h+d*g+(c()-.5)*1.6,(x*x*5.5-1.2)*a.speed,v*h+f*g+(c()-.5)*1.6,p,m,N.r,N.g,N.b,a.bounce*(.7+.6*c())*(l?1.25:1),l?.85+.15*c():.7+.3*c())}I>0&&(this._glow=Math.min(1.6,this._glow+I*.035),this._glowPos.set(w+E*k*.3+d*.5,A,T+D*k*.3+f*.5),this._glowCol.copy(N)),q.set(w+E*k*.3,A+.5*(j+M),T+D*k*.3),a.dust>0&&(b||y>4)&&(J.set(t.vx*.3+d*1.2,.8,t.vz*.3+f*1.2),this.plume.emit(q,J,Q((x*y*.05+b*.3)*a.dust,0,1),{dt:b?.06:e,tint:a.dustTint,opacity:.8,life:.5,size:.7}));let L=a.flecks*(b?6+b*3:x*y*.5*e*8),ee=(this._fl=(this._fl||0)+L)|0;if(this._fl-=ee,ee>16&&(ee=16),ee>0){let e=this.game.save&&this.game.save.paint;e!=null&&this._paint.set(e),J.set(t.vx*.5+d*1.2,.8,t.vz*.5+f*1.2),o.spawn(0,q,J,{n:ee,spread:2.4,up:1.2,color:this._paint,size:.008,life:1.4,jitter:.2})}this._sparkLight()}_sparkLight(){let e=this._glow,t=e>.03,n=this.game;t&&(Y.copy(this._glowCol),Y.g*=.72,Y.b*=.42,this.bits.setGlow(0,this._glowPos,.9+.35*e,Y,Math.min(1.2,e)*(this.night?.16:.09))),J.copy(this._glowPos),J.y+=.5;let r=t?Y.copy(this._glowCol).multiplyScalar(e*(this.night?.45:.35)):null;for(let e of[n.smoke,this.plume])e&&e.setLight(5,t?J:null,r,t?3.2:0)}_cones(e,t){let n=e.cones;if(!n||!n.length)return;let r=0;for(let e=0;e<n.length;e++)n[e].hit&&r++;if(r>this._cone)for(let e=0;e<n.length;e++){let r=n[e];if(!r.hit||r._fx)continue;r._fx=1,q.set(r.x,r.y+.2,r.z),J.set(t.vx*.6,1.5,t.vz*.6),this.bits.spawn(0,q,J,{n:9,spread:3.2,up:1.8,color:Y.setRGB(.95,.3,.04),size:.014,life:1.8,jitter:.2});let i=$[t.surf[0]]||$[this.M.edge];(i||!this.M.wet)&&this.plume.emit(q,J.set(t.vx*.3,1,t.vz*.3),.8,{dt:.05,tint:i?i.tint:Y.setRGB(.7,.68,.64),opacity:.6,life:.5,size:.7})}else if(r<this._cone)for(let e of n)e.hit||(e._fx=0);this._cone=r}_lamps(e,t,n,r){if(!this.night||!e.model)return;let i=e.model.root,a=e.model.headlights,o=e.model.taillights;if(a)for(let t=0;t<2&&t<a.length;t++)q.copy(a[t]),i.localToWorld(q),q.x+=n*3.2,q.z+=r*3.2,q.y-=.1,Y.setRGB(1,.95,.86).multiplyScalar(2.6),e.smoke&&e.smoke.setLight(2+t,q,Y,12),this.plume.setLight(2+t,q,Y,12);if(o)for(let e=0;e<2&&e<o.length;e++)q.copy(o[e]),i.localToWorld(q),this.plume.setLight(e,q,Y.setRGB(1,.1,.05).multiplyScalar(.1+t.brake*.45),3.6)}dispose(){this.stage&&this.stage.detach();for(let e of[this.plume,this.bits,this.air,this.ruts,this.snow,this.spin,this.dust,this.puddles,this.trample])e.dispose();this.stage&&this.stage.dispose()}};export{Be as DriftFX};