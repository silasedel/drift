import{Fr as e,Ir as t,Nt as n,Pr as r,S as i,St as a,Xt as o,at as s,et as c,ir as l,it as u,ln as d,ot as f,ut as p,x as m,zr as h}from"./noise-oXskXbjS.js";import{a as g,i as _,n as v,r as y,t as b}from"./stage-v-GtfvUz.js";import{TireSmoke as x}from"./smoke-CH1k__UE.js";import{SkidMarks as S}from"./skid-9r1Mrv38.js";import{D as C,E as w,_ as T,b as E}from"./remote-DBsktNRY.js";var D=3,O=4,k=12,A=`
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
uniform vec2 uPx;                    // 1.3 px in view units at 1 m
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
void main(){
  vUv = uv * 2.0 - 1.0; vC = aC; vKind = aB.w; vW = aA.xyz;
  vec2 q = position.xy;                                   // -0.5..0.5
  if (aB.w > 2.5) {
    // light pooled on the road: a disc lying on the ground
    vec4 mv = viewMatrix * vec4(aA.xyz + vec3(q.x * 2.0 * aA.w, 0.0, q.y * 2.0 * aA.w), 1.0);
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
}`,j=`
uniform vec3 uSunCol, uAmbCol; uniform float uGain;
varying vec2 vUv; varying vec4 vC; varying float vKind; varying float vZ; varying vec3 vW;
#include <common>
${C}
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
    float core = exp(-vUv.y * vUv.y * 5.0) * (1.0 - smoothstep(0.6, 1.0, abs(vUv.x)));
    col = vC.rgb * core * (0.45 + 0.55 * smoothstep(1.0, -0.6, vUv.x)) * uGain * vC.a; a = 0.0;          // additive
  } else {
    float core = exp(-vUv.y * vUv.y * 4.0) * (1.0 - smoothstep(0.5, 1.0, abs(vUv.x)));
    // a drop is a tiny lens: it shows the brightest thing around (sun or lamps), faintly the sky
    col = (uSunCol * atSunVis(vW) * 0.55 + uAmbCol * 0.9 + vC.rgb) * core;
    a = vC.a * core * 0.55; col *= a;
    gl_FragColor = vec4(col, a); return;
  }
  gl_FragColor = vec4(col * (vKind < 0.5 ? a : 1.0), a);
}`,M=class{constructor(e,t={}){this.scene=e,this.stage=null;let a=this.max=t.max??800,c=()=>new Float32Array(a);this.x=c(),this.y=c(),this.z=c(),this.vx=c(),this.vy=c(),this.vz=c(),this.age=c(),this.life=c(),this.size=c(),this.r=c(),this.g=c(),this.b=c(),this.bnc=c(),this.tmp=c(),this.kind=new Uint8Array(a),this.rest=new Uint8Array(a),this.hops=new Uint8Array(a),this._head=0,this.live=0,this.frame=0,this.groundY=null,this.gravity=9.81,this.glow=[];for(let e=0;e<O;e++)this.glow.push({on:0,x:0,y:0,z:0,r:1,cr:0,cg:0,cb:0});let u=0x51ed270b;this._rnd=()=>{u=u+0x6d2b79f5|0;let e=Math.imul(u^u>>>15,1|u);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296};let d=new o(1,1),m=this.geometry=new s;m.setIndex(d.index),m.setAttribute(`position`,d.attributes.position),m.setAttribute(`uv`,d.attributes.uv),this._buf=new Float32Array((a+O)*k);let h=this._ib=_(new f(this._buf,k,1));m.setAttribute(`aA`,new p(h,4,0)),m.setAttribute(`aB`,new p(h,4,4)),m.setAttribute(`aC`,new p(h,4,8)),m.instanceCount=0,this.uniforms={uSunCol:{value:new i(1,1,1)},uAmbCol:{value:new i(.3,.3,.3)},uGain:{value:18},uPx:{value:new r(.002,0)},...w.uniforms},this.material=new l({vertexShader:A,fragmentShader:j,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let g=this.mesh=new n(m,this.material);g.name=`FxBits`,g.frustumCulled=!1,g.renderOrder=28,g.matrixAutoUpdate=!1,g.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget()?e.getRenderTarget().height:e.domElement.height;this.uniforms.uPx.value.x=2.6/r/n.projectionMatrix.elements[5]},e.add(g)}setStage(e){e&&this.stage!==e&&(this.stage=e,this.scene.remove(this.mesh),e.add(this.mesh),e.adopt(this.material))}setEnvironment(e={}){let t=1/Math.PI;e.sunColor&&this.uniforms.uSunCol.value.copy(e.sunColor).multiplyScalar(t),e.ambient&&this.uniforms.uAmbCol.value.copy(e.ambient).multiplyScalar(t),e.groundY!==void 0&&(this.groundY=e.groundY)}add(e,t,n,r,i,a,o,s,c,l,u,d,f,p){let m=this._head;return this._head=(m+1)%this.max,this.x[m]=t,this.y[m]=n,this.z[m]=r,this.vx[m]=i,this.vy[m]=a,this.vz[m]=o,this.age[m]=0,this.life[m]=c,this.size[m]=s,this.r[m]=l,this.g[m]=u,this.b[m]=d,this.kind[m]=e,this.rest[m]=0,this.hops[m]=0,this.bnc[m]=f??(e===1?.38:.28),this.tmp[m]=p??1,m}spawn(e,t,n,r={}){let i=this._rnd,a=r.n??1,o=r.spread??1,s=r.up??1,c=r.color,l=r.size??.015,u=r.life??.8,d=r.jitter??.05;for(let r=0;r<a;r++){let r=i()*6.2831853,a=i()*2-1,f=Math.sqrt(1-a*a),p=o*(.35+.65*i()),m=.8+.4*i();this.add(e,t.x+(i()-.5)*d,t.y+i()*d*.5,t.z+(i()-.5)*d,(n?n.x:0)+Math.cos(r)*f*p,(n?n.y:0)+Math.abs(a)*p*.7+s*(.4+.6*i()),(n?n.z:0)+Math.sin(r)*f*p,l*(.6+.8*i()),u*(.6+.8*i()),(c?c.r:1)*m,(c?c.g:1)*m,(c?c.b:1)*m)}}setGlow(e,t,n,r,i){let a=this.glow[e];a&&(!(i>.003)||!t?a.on=0:(a.on=1,a.x=t.x,a.y=t.y,a.z=t.z,a.r=n,a.cr=r.r*i,a.cg=r.g*i,a.cb=r.b*i))}clear(){this.life.fill(0),this.live=0,this.geometry.instanceCount=0;for(let e of this.glow)e.on=0}update(e){let t=this.max,n=this.x,r=this.y,i=this.z,a=this.vx,o=this.vy,s=this.vz,c=this.age,l=this.life,u=this.kind,d=this.rest,f=this.gravity*e,p=this.groundY,m=this._buf,h=this.size,_=this.bnc,v=this.tmp,y=this.hops,b=this._rnd,x=++this.frame,S=0,C=0;for(let e of this.glow)e.on&&(m[S]=e.x,m[S+1]=e.y+.03,m[S+2]=e.z,m[S+3]=e.r,m[S+4]=0,m[S+5]=0,m[S+6]=0,m[S+7]=D,m[S+8]=e.cr,m[S+9]=e.cg,m[S+10]=e.cb,m[S+11]=1,S+=k,C++,e.on=0);let w=0;for(let g=0;g<t;g++){let t=l[g];if(t<=0)continue;let T=c[g]+e;if(T>=t){l[g]=0;continue}c[g]=T;let E=u[g],D=h[g];if(!d[g]&&e>0){let t=1/(1+(E===2?1.6:E===1?.35+.0045/D:.35)*e);a[g]*=t,s[g]*=t,o[g]=o[g]*t-f,n[g]+=a[g]*e,r[g]+=o[g]*e,i[g]+=s[g]*e;let c=(p?p(n[g],i[g]):0)+D*.4;if(r[g]<c){if(r[g]=c,E===2){l[g]=0;continue}let e=-o[g],t=a[g]*a[g]+s[g]*s[g];if(e<.7&&t<.5)d[g]=1,a[g]=o[g]=s[g]=0;else{let t=_[g]*(.75+.5*b());o[g]=e*t;let r=.5+.3*b();if(a[g]*=r,s[g]*=r,E===1&&(v[g]*=.9,D>.009&&y[g]<2&&e>2.2&&b()<.55)){let t=1+(b()*2|0);for(let r=0;r<t;r++)this.add(1,n[g],c,i[g],a[g]*(.5+b())+(b()-.5)*2.5,e*(.25+.5*b()),s[g]*(.5+b())+(b()-.5)*2.5,.0025+.003*b(),.12+.3*b(),this.r[g],this.g[g],this.b[g],.3,v[g]*.85)}y[g]<255&&y[g]++}}}let O=T/t,A,j,M,N,P=this.r[g],F=this.g[g],I=this.b[g];if(E===1){let e=v[g]*(1-O)*(1-.35*O),t,n,r;if(e>.75){let i=(e-.75)*4;t=1,n=.86+.12*i,r=.5+.38*i}else if(e>.45){let i=(e-.45)/.3;t=1,n=.5+.36*i,r=.1+.4*i}else if(e>.2){let i=(e-.2)/.25;t=.85+.15*i,n=.18+.32*i,r=.02+.08*i}else{let i=e/.2;t=.3+.55*i,n=.03+.15*i,r=.02*i}let i=.72+.56*((Math.imul(g,0x9e3779b1)+Math.imul(x,40503)>>>24)/255);A=(.05+1.15*e*e)*i*(O>.9?(1-O)*10:1),P*=t,F*=n,I*=r;let c=.03;j=a[g]*c,M=o[g]*c,N=s[g]*c}else if(E===2){A=1-O*O;let e=.02;j=a[g]*e,M=o[g]*e,N=s[g]*e}else A=O>.8?(1-O)*5:1,j=M=N=0;m[S]=n[g],m[S+1]=r[g],m[S+2]=i[g],m[S+3]=D,m[S+4]=n[g]-j,m[S+5]=r[g]-M,m[S+6]=i[g]-N,m[S+7]=E,m[S+8]=P,m[S+9]=F,m[S+10]=I,m[S+11]=A,S+=k,C++,w++}this.live=w,this.geometry.instanceCount=C,g(this._ib,S)}dispose(){(this.mesh.parent||this.scene).remove(this.mesh),this.geometry.dispose(),this.material.dispose()}},N=8,P=`
attribute vec4 aSeed;                 // xyz position seed 0..1, w random
uniform vec3 uBox, uVel, uCam; uniform vec4 uShape;   // size m, streak s, wobble m, speed jitter
uniform float uTime; uniform vec2 uPx;
uniform vec4 uLampPos[${N}]; uniform vec3 uLampCol[${N}]; uniform int uLampN;
uniform vec3 uSunCol, uAmbCol, uTint; uniform vec4 uLook;   // sun weight, ambient weight, forward-scatter weight, twinkle
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA;
${C}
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
  for (int i = 0; i < ${N}; i++) {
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
}`,F=`
uniform float uAlpha, uCover;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA;
${b}
void main(){
  float core = exp(-vUv.y * vUv.y * 3.5) * (1.0 - smoothstep(0.55, 1.0, abs(vUv.x)));
  float a = core * vA * uAlpha * fxSoft(vZ, 0.05);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * a, min(a * uCover, 0.95));                  // rain adds light and hides next to nothing; snow and sand cover
}`,I={rain:{box:[44,26,44],vel:[1.6,-9.5,.8],shape:[.008,.03,0,.5],tint:[.9,.95,1],look:[.1,.04,.5,0],alpha:.13,cover:.03,count:5200},snow:{box:[36,20,36],vel:[1.1,-1,.5],shape:[.022,0,.5,.6],tint:[1,1,1],look:[.8,.9,1.2,0],alpha:.85,cover:.85,count:2600},motes:{box:[26,12,26],vel:[.25,.04,.12],shape:[.008,0,.35,.8],tint:[1,.95,.8],look:[1.6,.15,5,.35],alpha:.9,cover:.15,count:900},sand:{box:[40,6,40],vel:[6.5,-.15,2.5],shape:[.007,.02,.12,.7],tint:[.62,.46,.32],look:[.8,.7,.6,0],alpha:.2,cover:.7,count:1800},glitter:{box:[60,30,60],vel:[.12,.02,-.08],shape:[.012,0,.1,.9],tint:[.9,.95,1],look:[.9,.05,4,.85],alpha:.9,cover:.1,count:700}},L=class{constructor(a,c={}){this.scene=a,this.stage=null,this.kind=null;let d=this.max=c.max??5200,f=new o(1,1),p=this.geometry=new s;p.setIndex(f.index),p.setAttribute(`position`,f.attributes.position),p.setAttribute(`uv`,f.attributes.uv);let m=new Float32Array(d*4),h=0x7f4a7c15;for(let e=0;e<m.length;e++)h=Math.imul(h^h>>>15,0x85ebca77)+0x9e3779b9>>>0,m[e]=(h>>>8)/16777216;p.setAttribute(`aSeed`,new u(m,4)),p.instanceCount=0,this.uniforms={uBox:{value:new e(40,20,40)},uVel:{value:new e(0,-1,0)},uCam:{value:new e},uShape:{value:new t(.01,0,0,0)},uTime:{value:0},uPx:{value:new r(.002,0)},uAlpha:{value:1},uCover:{value:.5},uLampPos:{value:Array.from({length:N},()=>new t)},uLampCol:{value:Array.from({length:N},()=>new i(0,0,0))},uLampN:{value:0},uSunCol:{value:new i(1,1,1)},uAmbCol:{value:new i(.3,.3,.3)},uTint:{value:new i(1,1,1)},uLook:{value:new t(1,1,0,0)},...w.uniforms},this.material=new l({vertexShader:P,fragmentShader:F,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let g=this.mesh=new n(p,this.material);g.name=`FxWeather`,g.userData.fxMainOnly=!0,g.frustumCulled=!1,g.renderOrder=26,g.matrixAutoUpdate=!1,g.visible=!1,g.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget(),i=r?r.height:e.domElement.height;this.uniforms.uPx.value.x=2.4/i/n.projectionMatrix.elements[5],this.uniforms.uCam.value.setFromMatrixPosition(n.matrixWorld)},a.add(g)}setStage(e){e&&this.stage!==e&&(this.stage=e,this.scene.remove(this.mesh),e.add(this.mesh),e.adopt(this.material))}setMap(e,t={}){let n=I[e];if(this.kind=n?e:null,!n){this.mesh.visible=!1,this.geometry.instanceCount=0;return}let r=this.uniforms,i=1/Math.PI;r.uBox.value.fromArray(n.box),r.uVel.value.fromArray(n.vel),t.wind&&(r.uVel.value.x+=t.wind.x,r.uVel.value.z+=t.wind.z),r.uShape.value.fromArray(n.shape),r.uTint.value.fromArray(n.tint),r.uLook.value.fromArray(n.look),r.uAlpha.value=n.alpha,r.uCover.value=n.cover,t.sunColor&&r.uSunCol.value.copy(t.sunColor).multiplyScalar(i),t.ambient&&r.uAmbCol.value.copy(t.ambient).multiplyScalar(i);let a=t.lamps||[],o=Math.min(N,a.length);for(let e=0;e<o;e++){let t=a[e],n=t.distance>0?t.distance:400;r.uLampPos.value[e].set(t.position.x,t.position.y,t.position.z,1/(n*n)),r.uLampCol.value[e].copy(t.color).multiplyScalar((t.intensity??1)*i)}r.uLampN.value=o,this.geometry.instanceCount=Math.min(this.max,Math.round(n.count*(t.density??1))),this.mesh.visible=this.geometry.instanceCount>0}setDensity(e){let t=I[this.kind];t&&(this.geometry.instanceCount=Math.min(this.max,Math.round(t.count*Math.max(0,e))),this.mesh.visible=this.geometry.instanceCount>0)}update(e,t){this.uniforms.uTime.value=t}dispose(){(this.mesh.parent||this.scene).remove(this.mesh),this.geometry.dispose(),this.material.dispose()}},R=24,z=`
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
${C}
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
}`,ee=`
uniform float uAlpha;
varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vK;
void main(){
  float dx = max(abs(vUv.x) - vK, 0.0) / max(1.0 - vK, 1e-3);
  float d2 = dx * dx + vUv.y * vUv.y;
  float a = exp(-d2 * 2.2) * (1.0 - smoothstep(0.75, 1.0, d2)) * vA * uAlpha;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, a * 0.9);
}`,te={blizzard:{near:{box:[14,10,17],count:12e3,size:[.01,.05],fall:[.75,1.4],sway:[.22,.45,2.2,.35],fade:[.2,.7,8,10.5]},far:{box:[46,24,52],count:3e4,size:[.006,.016],fall:[.8,1.35],sway:[.16,.5,1.5,.5],fade:[7,10,22,28]},wind:[3.4,0,1.4],gust:.55,gustT:9,look:[.7,1,1.6,24],alpha:.9,softNear:1.6},flurry:{near:{box:[14,10,17],count:9500,size:[.0028,.012],fall:[.6,1.1],sway:[.24,.42,2,.3],fade:[.2,.7,8,10.5]},far:{box:[46,24,52],count:22e3,size:[.0021,.0056],fall:[.7,1.15],sway:[.16,.5,1.5,.4],fade:[7,10,22,28]},wind:[2.2,0,.9],gust:.5,gustT:10,look:[.45,1.1,.9,18],alpha:.75,softNear:1.5},light:{near:{box:[14,10,17],count:15e3,size:[.0035,.014],fall:[.5,.95],sway:[.28,.35,1.6,.25],fade:[.2,.7,8,10.5]},far:{box:[44,22,50],count:3e4,size:[.0021,.0056],fall:[.6,1],sway:[.18,.45,1.2,.35],fade:[7,10,20,26]},wind:[1.1,0,.45],gust:.4,gustT:12,look:[.5,1.4,1.4,18],alpha:.85,softNear:1.4}},ne={low:[.3,0],medium:[.5,.3],high:[1,1],ultra:[1,1]};function re(e,t){let n=new o(1,1),r=new s;r.setIndex(n.index),r.setAttribute(`position`,n.attributes.position);let i=new Float32Array(e*4),a=new Float32Array(e*4),c=t>>>0,l=()=>(c=Math.imul(c^c>>>15,0x85ebca77)+0x9e3779b9>>>0,(c>>>8)/16777216);for(let t=0;t<e*4;t++)i[t]=l(),a[t]=l();return r.setAttribute(`aSeed`,new u(i,4)),r.setAttribute(`aSeed2`,new u(a,4)),r.instanceCount=0,r}var ie=class{constructor(r,a={}){this.scene=r,this.kind=null,this.K=null,this.off=new e,this.wind=new e,this.camVel=new e,this._camPrev=new e,this._camHave=!1,this.cover=[],this.tier=`high`,this.inside=0,this.layers=[`near`,`far`].map((a,o)=>{let s=o===0?15e3:3e4,c=re(s,o?0x51ed270b:739982445),u={uBox:{value:new e(30,16,30)},uCenter:{value:new e},uOff:this.uOff||(this.uOff={value:this.off}),uWind:this.uWind||(this.uWind={value:this.wind}),uCamVel:this.uCamVel||(this.uCamVel={value:this.camVel}),uSize:{value:new t},uSway:{value:new t},uFade:{value:new t},uLook:{value:new t},uSunCol:this.uSunCol||(this.uSunCol={value:new i(1,1,1)}),uAmbCol:this.uAmbCol||(this.uAmbCol={value:new i(.3,.3,.3)}),uHeadCol:this.uHeadCol||(this.uHeadCol={value:new i(1,.95,.85)}),uHead:this.uHead||(this.uHead={value:new t}),uHeadDir:this.uHeadDir||(this.uHeadDir={value:new t(0,0,1,.9)}),uCovA:this.uCovA||(this.uCovA={value:Array.from({length:R},()=>new t)}),uCovB:this.uCovB||(this.uCovB={value:Array.from({length:R},()=>new t)}),uCovN:this.uCovN||(this.uCovN={value:0}),uTime:this.uTime||(this.uTime={value:0}),uShutter:this.uShutter||(this.uShutter={value:1/90}),uPx:{value:.002},uSoftNear:{value:1.5},uAlpha:{value:1},...w.uniforms},d=new l({vertexShader:z,fragmentShader:ee,uniforms:u,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205}),f=new n(c,d);return f.name=`FxSnow_`+a,f.userData.fxMainOnly=!0,f.frustumCulled=!1,f.renderOrder=26-o,f.matrixAutoUpdate=!1,f.visible=!1,f.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget(),i=r?r.height:e.domElement.height;u.uPx.value=2.4/Math.max(i,1)/n.projectionMatrix.elements[5]},r.add(f),{name:a,mesh:f,geo:c,U:u,max:s}})}setMap(e,t={}){let n=this.K=te[e]||null;this.kind=n?e:null;for(let e of this.layers)e.mesh.visible=!1;if(!n)return;let r=1/Math.PI;t.sunColor&&this.uSunCol.value.copy(t.sunColor).multiplyScalar(r),t.ambient&&this.uAmbCol.value.copy(t.ambient).multiplyScalar(r),this.cover=t.cover||[];for(let e of this.layers){let t=n[e.name],r=e.U;r.uBox.value.fromArray(t.box),r.uSize.value.set(t.size[0],t.size[1],t.fall[0],t.fall[1]),r.uSway.value.fromArray(t.sway),r.uFade.value.fromArray(t.fade),r.uLook.value.fromArray(n.look),r.uAlpha.value=n.alpha,r.uSoftNear.value=n.softNear}this.off.set(0,0,0),this._camHave=!1,this.inside=0,this.setTier(this.tier)}setTier(e){this.tier=e;let t=ne[e]||ne.high,n=this.K;for(let e=0;e<2;e++){let r=this.layers[e],i=n?Math.min(r.max,Math.round(n[r.name].count*t[e])):0;r.geo.instanceCount=i,r.mesh.visible=i>0}}update(e,t,n,r){let i=this.K;if(!i||!n)return;e=Math.min(e||0,.1),this.uTime.value=t||0;let a=i.gustT,o=1+i.gust*(.6*Math.sin(t*6.283/a)+.4*Math.sin(t*6.283/(a*.43)+1.7)),s=.25*Math.sin(t*6.283/(a*2.7)),c=i.wind[0]*o,l=i.wind[2]*o,u=Math.cos(s),d=Math.sin(s);this.wind.set(c*u-l*d,0,c*d+l*u),this.off.addScaledVector(this.wind,e),n.updateMatrixWorld();let f=ae.setFromMatrixPosition(n.matrixWorld);this._camHave&&e>0&&(B.subVectors(f,this._camPrev).divideScalar(e),B.lengthSq()>8100?this.camVel.set(0,0,0):this.camVel.lerp(B,Math.min(1,e*12))),this._camPrev.copy(f),this._camHave=!0;let p=n.getWorldDirection(oe);p.y=0,p.lengthSq()>1e-6&&p.normalize();for(let e of this.layers){let t=e.U.uBox.value;e.U.uCenter.value.copy(f).addScaledVector(p,t.z*.32),e.U.uCenter.value.y+=t.y*.12}let m=0;if(this.cover.length){let e=this.cover.map(e=>[Math.min(e.a.distanceToSquared(f),e.b.distanceToSquared(f)),e]).filter(e=>e[0]<25600).sort((e,t)=>e[0]-t[0]);for(;m<Math.min(R,e.length);m++){let t=e[m][1];this.uCovA.value[m].set(t.a.x,t.a.y,t.a.z,t.r),this.uCovB.value[m].set(t.b.x,t.b.y,t.b.z,t.roof)}}this.uCovN.value=m,r&&r.pos?(this.uHead.value.set(r.pos.x,r.pos.y,r.pos.z,r.on??1),this.uHeadDir.value.set(r.dir.x,r.dir.y,r.dir.z,.88)):this.uHead.value.w=0}dispose(){for(let e of this.layers)e.mesh.removeFromParent(),e.geo.dispose(),e.mesh.material.dispose()}},ae=new e,B=new e,oe=new e,V=`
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
}`,se=`
uniform sampler2D tNoise; uniform float uTime, uSpeed, uOn; uniform vec3 uSunCol, uAmbCol;
varying vec2 vUv; varying vec4 vQ; varying vec3 vW; varying float vSeed;
${C}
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
}`,ce=class{constructor(t){this.scene=t,this.mesh=null,this.on=!0,this.uniforms={tNoise:{value:T()},uTime:{value:0},uSpeed:{value:14},uOn:{value:1},uWindDir:{value:new e(1,0,0)},uSunCol:{value:new i(1,1,1)},uAmbCol:{value:new i(.3,.3,.3)},...w.uniforms}}clear(){this.mesh&&(this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.mesh=null)}build(e,t={}){this.clear();let r=e.terrain,i=e.track;if(!r||!r.heights||!i)return 0;let a=i.bounds.minY,c=r.ox,d=r.oz,f=Math.floor(r.nx*r.cell/40),p=Math.floor(r.nz*r.cell/40),m=new Float32Array(f*p);for(let e=0;e<p;e++)for(let t=0;t<f;t++)m[e*f+t]=r.height(c+(t+.5)*40,d+(e+.5)*40);let h=[];for(let e=i.s0;e<i.s1;e+=60)h.push([i.x(e),i.y(e),i.z(e)]);let g=[];for(let e=0;e<p;e++)for(let t=0;t<f;t++){let n=m[e*f+t],r=!0;for(let i=-2;i<=2&&r;i++)for(let a=-2;a<=2;a++){let o=t+a,s=e+i;if((a||i)&&o>=0&&s>=0&&o<f&&s<p&&m[s*f+o]>n){r=!1;break}}if(!r)continue;let i=c+(t+.5)*40,o=d+(e+.5)*40,s=1e9,l=a;for(let e of h){let t=Math.hypot(e[0]-i,e[2]-o);t<s&&(s=t,l=e[1])}s<220||s>2200||n-l<140||g.push({x:i,y:n,z:o,k:n-l-s*.05})}g.sort((e,t)=>t.k-e.k);let _=[];for(let e of g){if(_.length>=(t.count||16))break;_.every(t=>Math.hypot(t.x-e.x,t.z-e.z)>240)&&_.push(e)}if(!_.length)return 0;let v=new o(1,1),y=new s;y.setIndex(v.index),y.setAttribute(`position`,v.attributes.position);let b=new Float32Array(_.length*4),x=new Float32Array(_.length*4);_.forEach((e,t)=>{let n=t*.6180339%1;b.set([e.x,e.y+2,e.z,n],t*4),x.set([260+220*n,70+50*(n*7.3%1),.75+.5*(n*3.1%1),0],t*4)}),y.setAttribute(`aP`,new u(b,4)),y.setAttribute(`aQ`,new u(x,4)),y.instanceCount=_.length;let S=1/Math.PI;t.sunColor&&this.uniforms.uSunCol.value.copy(t.sunColor).multiplyScalar(S),t.ambient&&this.uniforms.uAmbCol.value.copy(t.ambient).multiplyScalar(S);let C=new l({vertexShader:V,fragmentShader:se,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});return this.mesh=new n(y,C),this.mesh.name=`FxSpindrift`,this.mesh.frustumCulled=!1,this.mesh.renderOrder=4,this.mesh.matrixAutoUpdate=!1,this.mesh.userData.fxMainOnly=!0,this.mesh.visible=this.on,this.scene.add(this.mesh),t.wind&&this.update(0,t.wind),_.length}setOn(e){this.on=!!e,this.mesh&&(this.mesh.visible=this.on)}update(e,t){if(this.mesh&&(this.uniforms.uTime.value=e,t)){let e=Math.hypot(t.x,t.z)||1;this.uniforms.uWindDir.value.set(t.x/e,0,t.z/e),this.uniforms.uSpeed.value=4+e*3.2}}dispose(){this.clear()}},le=`
attribute vec4 aSeed;                 // xyz position seed 0..1, w random
attribute vec4 aSeed2;                // size, life, phase, turn
uniform vec3 uCam, uBox, uWind; uniform float uTime, uGust, uBase, uLift;
uniform vec3 uSunCol, uAmbCol, uTint;
varying vec2 vUv; varying vec3 vCol; varying float vZ; varying float vA; varying vec2 vSeed;
${C}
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
}`,ue=`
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
}`,de=class{constructor(t={}){let r=this.max=t.max??140,a=new o(1,1),c=this.geometry=new s;c.setIndex(a.index),c.setAttribute(`position`,a.attributes.position);let d=new Float32Array(r*4),f=new Float32Array(r*4),p=739982445,m=()=>(p=Math.imul(p^p>>>15,0x85ebca77)+0x9e3779b9>>>0,(p>>>8)/16777216);for(let e=0;e<r*4;e++)d[e]=m(),f[e]=m();c.setAttribute(`aSeed`,new u(d,4)),c.setAttribute(`aSeed2`,new u(f,4)),c.instanceCount=0,this.uniforms={uCam:{value:new e},uBox:{value:new e(150,5,150)},uWind:{value:new e(4,0,2)},uTime:{value:0},uGust:{value:0},uBase:{value:0},uLift:{value:1.6},uAlpha:{value:.2},uSunCol:{value:new i(1,1,1)},uAmbCol:{value:new i(.3,.3,.3)},uTint:{value:new i(.95,.6,.36)},...w.uniforms},this.material=new l({vertexShader:le,fragmentShader:ue,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let h=this.mesh=new n(c,this.material);h.name=`FxDust`,h.userData.fxMainOnly=!0,h.frustumCulled=!1,h.renderOrder=25,h.matrixAutoUpdate=!1,h.visible=!1,h.onBeforeRender=(e,t,n)=>{this.uniforms.uCam.value.setFromMatrixPosition(n.matrixWorld)},this.on=!1,this.count=0,this.density=1}setMap(e,t={}){this.on=!!e;let n=this.uniforms,r=1/Math.PI;if(t.sunColor&&n.uSunCol.value.copy(t.sunColor).multiplyScalar(r),t.ambient&&n.uAmbCol.value.copy(t.ambient).multiplyScalar(r),t.wind){let e=t.wind,r=Math.hypot(e.x,e.z)||1,i=t.speed??4.5;n.uWind.value.set(e.x/r*i,0,e.z/r*i)}t.tint&&n.uTint.value.fromArray(t.tint),t.alpha!==void 0&&(n.uAlpha.value=t.alpha),this.count=t.count??100,this._apply()}setDensity(e){this.density=Math.max(0,e),this._apply()}_apply(){let e=this.on?Math.min(this.max,Math.round(this.count*this.density)):0;this.geometry.instanceCount=e,this.mesh.visible=e>0}update(e,t,n){if(!this.mesh.visible)return;let r=this.uniforms;r.uTime.value=t,Number.isFinite(n)&&(r.uBase.value+=(n-r.uBase.value)*(Math.abs(n-r.uBase.value)>25?1:Math.min(1,e*1.5)));let i=.5+.5*Math.sin(t*.21)*Math.sin(t*.53+1.3),a=Math.max(0,(i-.45)/.55);r.uGust.value=a*a*(3-2*a)}dispose(){this.mesh.removeFromParent(),this.geometry.dispose(),this.material.dispose()}},H=(e,t,n)=>e<t?t:e>n?n:e,fe=(e,t,n)=>{let r=H((n-e)/(t-e),0,1);return r*r*(3-2*r)},pe=e=>e-Math.floor(e);function me(e,t){let n=pe(e*.1031),r=pe(t*.1031),i=n*(r+33.33)+r*(n+33.33)+n*(n+33.33);return pe((n+i+r+i)*(n+i))}function he(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r;i=i*i*(3-2*i),a=a*a*(3-2*a);let o=me(n,r),s=me(n+1,r),c=me(n,r+1),l=me(n+1,r+1),u=o+(s-o)*i;return u+(c+(l-c)*i-u)*a}var U={};function ge(e,t,n,r,i,a={}){if(a.mask=0,a.depth=0,a.water=0,!(t>.01)||!e||(e.surface(n,r,i,U),a.y=U.y,a.s=U.s,U.kind!==`road`||U.hole))return a;let o=U.s,s=U.t;if(e.loop&&e.lapLength){let t=Math.max(1,Math.round(e.lapLength/12))*12/e.lapLength,n=(e.ia||0)*e.ds;o=n+(o-n)*t}let c=he(s*.11,o*.11),l=he(s*3,o*.7),u=c*.75+he(s*.035,o*.035)*.6+(he(s*.9,o*.9)-.5)*.08,d=.93-.24*t,f=u+(l-.5)*.05;return a.mask=fe(d,d+.1,f),a.depth=H((f-d)/.24,0,1),a.water=a.mask*(.3+.7*a.depth),a}var _e=16,ve=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,ye=`
  precision highp float;
  uniform sampler2D tPrev; uniform vec2 uShift; uniform float uTexel, uK, uKeep, uDecay;
  uniform vec4 uWin;                       // centre x, centre z, size (m)
  uniform vec4 uImp[${_e}]; uniform int uImpN;   // x, z, radius, push (- = down)
  uniform vec4 uSegA[4]; uniform vec4 uSegB[4];   // (ax, az, bx, bz), (half width, wet at a, wet at b, on)
  varying vec2 vUv;
  vec4 rd(vec2 uv) { uv += uShift; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0); return texture2D(tPrev, uv); }
  void main() {
    vec4 c = rd(vUv);
    float h = c.r, hp = c.g;
    float lap = rd(vUv + vec2(uTexel, 0.0)).r + rd(vUv - vec2(uTexel, 0.0)).r + rd(vUv + vec2(0.0, uTexel)).r + rd(vUv - vec2(0.0, uTexel)).r - 4.0 * h;
    float hn = (h + (h - hp) * uKeep + uK * lap) * 0.996;
    vec2 wp = uWin.xy + (vUv - 0.5) * uWin.z;
    for (int i = 0; i < ${_e}; i++) { if (i >= uImpN) break; vec4 I = uImp[i]; vec2 d = wp - I.xy; hn += I.w * exp(-dot(d, d) / (I.z * I.z)); }
    float wet = c.b * uDecay;
    for (int i = 0; i < 4; i++) {
      vec4 A = uSegA[i], B = uSegB[i]; if (B.w < 0.5) continue;
      vec2 pa = wp - A.xy, ba = A.zw - A.xy; float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
      float d = length(pa - ba * t);
      wet = max(wet, mix(B.y, B.z, t) * (1.0 - smoothstep(B.x * 0.6, B.x + 0.02, d)));
    }
    gl_FragColor = vec4(clamp(hn, -1.0, 1.0), h, wet, 1.0);
  }`,be=class{constructor(e,n,i){this.r=e,this.res=n,this.size=i,this.texel=i/n;let o={type:c,format:d,minFilter:a,magFilter:a,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1,wrapS:m,wrapT:m};this.rt=[new h(n,n,o),new h(n,n,o)],this.cur=0;for(let e of this.rt)e.texture.name=`WetField`;this.uniforms={tPrev:{value:null},uShift:{value:new r},uTexel:{value:1/n},uK:{value:.03},uKeep:{value:.99},uDecay:{value:1},uWin:{value:new t(0,0,i,0)},uImpN:{value:0},uImp:{value:Array.from({length:_e},()=>new t)},uSegA:{value:Array.from({length:4},()=>new t)},uSegB:{value:Array.from({length:4},()=>new t)}},this.quad=new E(new l({vertexShader:ve,fragmentShader:ye,uniforms:this.uniforms,depthTest:!1,depthWrite:!1,toneMapped:!1})),this.cx=0,this.cz=0,this.nImp=0,this.nSeg=0,this._fresh=!0}get texture(){return this.rt[this.cur].texture}follow(e,t){let n=this.texel,r=this.size*.16;if(!this._fresh&&Math.abs(e-this.cx)<r&&Math.abs(t-this.cz)<r){this.uniforms.uShift.value.set(0,0);return}let i=Math.round(e/n)*n,a=Math.round(t/n)*n;this.uniforms.uShift.value.set(this._fresh?9:(i-this.cx)/this.size,this._fresh?9:(a-this.cz)/this.size),this.cx=i,this.cz=a,this._fresh=!1}impulse(e,t,n,r){if(this.nImp>=_e)return;let i=Math.max(n,this.texel*.8);Math.abs(e-this.cx)>this.size*.5||Math.abs(t-this.cz)>this.size*.5||this.uniforms.uImp.value[this.nImp++].set(e,t,i,r)}track(e,t,n,r,i,a,o){if(this.nSeg>=4)return;let s=this.nSeg++;this.uniforms.uSegA.value[s].set(e,t,n,r),this.uniforms.uSegB.value[s].set(Math.max(i,this.texel*.75),a,o,1)}step(e){let t=this.uniforms,n=Math.min(Math.max(e,1/240),1/30);t.uK.value=Math.min(.45,(.75*n/this.texel)**2),t.uKeep.value=Math.exp(-n*2.4),t.uDecay.value=Math.exp(-n/4.2),t.uWin.value.set(this.cx,this.cz,this.size,0),t.uImpN.value=this.nImp;for(let e=this.nSeg;e<4;e++)t.uSegB.value[e].w=0;t.tPrev.value=this.rt[this.cur].texture;let r=this.r,i=r.getRenderTarget(),a=r.autoClear;r.autoClear=!1,this.cur^=1,r.setRenderTarget(this.rt[this.cur]),this.quad.render(r),r.setRenderTarget(i),r.autoClear=a,this.nImp=0,this.nSeg=0,t.uShift.value.set(0,0)}reset(){this._fresh=!0}dispose(){for(let e of this.rt)e.dispose();this.quad.material.dispose(),this.quad.dispose()}},W=12,xe=4,G=4,Se=`
  attribute vec4 a0; attribute vec4 a1; attribute vec4 a2;
  uniform float uTime, uShutter, uGain; uniform vec2 uPx; uniform vec3 uWind;
  uniform vec3 uSunDir, uSunCol, uAmb;
  uniform vec4 uLampPos[${xe}]; uniform vec3 uLampCol[${xe}]; uniform int uLampN;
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
    float spray = step(2.5, kind), mist = step(1.5, kind) * (1.0 - spray), soft = mist + spray, sheet = step(0.5, kind) * (1.0 - soft);
    float k = a2.z, gm = mix(mix(1.0, 0.035, mist), 0.3, spray);
    vec3 vt = uWind * mix(0.3, 1.0, soft) + vec3(0.0, -9.81 * gm, 0.0) / k;           // terminal velocity
    float e = exp(-k * age);
    vec3 p = a0.xyz + vt * age + (a1.xyz - vt) * (1.0 - e) / k;
    vec3 vel = vt + (a1.xyz - vt) * e;
    float size = a2.x * (1.0 + age * (sheet * 1.0 + mist * 2.6 + spray * 1.8));
    if (soft > 0.5) p.y = max(p.y, a2.w + size * 0.3);
    else if (p.y < a2.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }   // landed
    vec3 a = (viewMatrix * vec4(p, 1.0)).xyz;
    float z = max(-a.z, 0.05);
    float w = max(size * (kind < 0.5 ? 2.2 : 1.0), uPx.x * z);                     // a drop's quad holds its soft rim
    // [perf] soft puffs are fill: none right against the lens, faded in from 2 m, and never more than ~1/10 of the view tall
    if (soft > 0.5 && z < 0.8) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    if (soft > 0.5) w = min(w, 0.07 * z);
    vec2 q = position.xy;                                                              // -0.5..0.5
    vec3 pos;
    if (soft > 0.5) {
      // round, a little drawn out along the motion while the puff is fast (spray), turned at random
      vec3 b = (viewMatrix * vec4(p - vel * 0.05 * spray, 1.0)).xyz; vec2 m = b.xy - a.xy; float l = length(m);
      float ang = seed * 6.2831; vec2 dir = l > 1e-4 ? m / l : vec2(cos(ang), sin(ang));
      vec2 qq = vec2(q.x * (1.0 + min(l / max(w, 1e-3), 1.5)), q.y) * w * 2.0;
      pos = a + vec3(dir * qq.x + vec2(-dir.y, dir.x) * qq.y, 0.0) - vec3(m * 0.5, 0.0);
    } else {
      vec3 b = (viewMatrix * vec4(p - vel * uShutter * (sheet > 0.5 ? 1.6 : 0.45), 1.0)).xyz;   // a short blur, not a spark's streak
      vec3 ax = b - a; float l = length(ax.xy); vec2 dir = l > 1e-5 ? ax.xy / l : vec2(1.0, 0.0);
      pos = a + ax * (q.x + 0.5) + vec3(dir * (q.x * w), 0.0) + vec3(vec2(-dir.y, dir.x) * (q.y * w), 0.0);
    }
    gl_Position = projectionMatrix * vec4(pos, 1.0);
    vZ = -pos.z; vSoft = 0.04 + 0.06 * sheet + 0.66 * mist + 0.35 * spray;
    // light: sky / ground fill, the sun, the nearest lamps, the head lamps; all through the water's phase function.
    // A drop is a lens: it shows the bright sky and surroundings refracted, so it reads clear-white even in shade.
    vec3 V = normalize(cameraPosition - p);
    float g = mix(0.72, 0.6, soft), iso = mix(0.35, 0.5, soft);
    vec3 L = uAmb * (1.6 + 0.4 * soft);
    L += uSunCol * (iso + (1.0 - iso) * ph(dot(-uSunDir, V), g));
    for (int i = 0; i < ${xe}; i++) {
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
    // the tail lamps only tint: a red rim at most a fifth as bright as everything else lighting the water
    float lum = dot(L, vec3(0.3, 0.5, 0.2)), lt = dot(Lt, vec3(0.3, 0.5, 0.2));
    L += Lt * min(1.0, 0.2 * lum / max(lt, 1e-4));
    vec3 alb = mix(vec3(0.95, 0.97, 1.0), vec3(0.88, 0.91, 0.95), mist);
    // alpha: a drop is nearly opaque (a lens), sheet fragments thin, mist faint, spray semi-opaque; fade in fast, out at the end
    float a0v = (0.85 * (1.0 - sheet - soft) + 0.2 * sheet + 0.05 * mist + 0.36 * spray) * (0.65 + 0.7 * seed);
    float fade = smoothstep(0.0, 0.02 + 0.16 * mist + 0.05 * spray, age) * (soft > 0.5 ? pow(1.0 - age / life, mix(1.4, 1.1, spray)) : 1.0 - smoothstep(0.6, 1.0, age / life));
    if (soft < 0.5) a0v *= min(1.0, w / (uPx.x * z) * (kind < 0.5 ? 0.6 : 1.0));         // thinner than a pixel and a bit: dimmed, not widened
    float glint = kind < 0.5 ? 1.0 + 2.0 * pow(hsh(seed * 71.3 + floor(uTime * 20.0 + seed * 7.0)), 10.0) : 1.0;   // a drop catches the light as it tumbles
    if (soft > 0.5) a0v *= smoothstep(0.8, 2.2, z);
    vCol = vec4(L * alb * glint * uGain, a0v * fade);
  }`,Ce=`
  varying vec2 vUv; varying vec4 vCol; varying float vZ; varying float vKind; varying float vSoft;
  ${b}
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0 || vCol.a <= 0.0) discard;
    float sh;
    if (vKind < 0.5) sh = exp(-(vUv.x * vUv.x * 2.2 + vUv.y * vUv.y) * 3.2) * (1.0 - r2);           // a soft round bead
    else if (vKind < 1.5) sh = exp(-vUv.y * vUv.y * 2.2) * (1.0 - smoothstep(0.15, 1.0, abs(vUv.x)));
    else if (vKind < 2.5) sh = exp(-r2 * 3.0) * (1.0 - r2);
    else { float n = fract(sin(dot(floor((vUv + 1.0) * 3.0), vec2(12.9898, 78.233))) * 43758.5453); sh = exp(-r2 * 2.4) * (1.0 - r2) * (0.8 + 0.2 * n); }   // spray: denser core, broken edge
    float a = vCol.a * sh * fxSoft(vZ, vSoft);
    if (a < 0.002) discard;
    gl_FragColor = vec4(vCol.rgb * a, a);
  }`,we=class{constructor(a,c,u){this.scene=a,this.stage=c,this.max=u,this.data=new Float32Array(u*W),this.buf=new Float32Array(u*W),this.head=0,this.tail=0,this.count=0,this.live=0;let d=new o(1,1),m=this.geometry=new s;m.setIndex(d.index),m.setAttribute(`position`,d.attributes.position),m.setAttribute(`uv`,d.attributes.uv);let h=this._ib=_(new f(this.buf,W,1));m.setAttribute(`a0`,new p(h,4,0)),m.setAttribute(`a1`,new p(h,4,4)),m.setAttribute(`a2`,new p(h,4,8)),m.instanceCount=0;let g=e=>Array.from({length:e},()=>new t),v=e=>Array.from({length:e},()=>new i(0,0,0));this.uniforms={uTime:{value:0},uShutter:{value:1/90},uGain:{value:1},uPx:{value:new r(.002,0)},uWind:{value:new e},uSunDir:{value:new e(0,1,0)},uSunCol:{value:new i(1,1,1)},uAmb:{value:new i(.2,.2,.2)},uLampPos:{value:g(xe)},uLampCol:{value:v(xe)},uLampN:{value:0},uSpotPos:{value:g(G)},uSpotDir:{value:g(G)},uSpotCol:{value:v(G)}},this.material=new l({vertexShader:Se,fragmentShader:Ce,uniforms:this.uniforms,transparent:!0,depthWrite:!1,depthTest:!0,side:2,premultipliedAlpha:!0,blending:5,blendEquation:100,blendSrc:201,blendDst:205,blendSrcAlpha:201,blendDstAlpha:205});let y=this.mesh=new n(m,this.material);y.name=`FxPuddleSpray`,y.frustumCulled=!1,y.renderOrder=27,y.matrixAutoUpdate=!1,y.onBeforeRender=(e,t,n)=>{let r=e.getRenderTarget()?e.getRenderTarget().height:e.domElement.height;this.uniforms.uPx.value.x=2.6/r/n.projectionMatrix.elements[5]},c?(c.add(y),c.adopt(this.material)):a.add(y)}add(e,t,n,r,i,a,o,s,c,l,u,d){let f=this.head,p=f*W,m=this.data;m[p]=n,m[p+1]=r,m[p+2]=i,m[p+3]=e,m[p+4]=a,m[p+5]=o,m[p+6]=s,m[p+7]=l,m[p+8]=c,m[p+9]=t,m[p+10]=u,m[p+11]=d,this.head=(f+1)%this.max,this.count<this.max?this.count++:this.tail=this.head}update(e){let t=this.data,n=this.max;for(;this.count>0;){let r=this.tail*W;if(t[r+3]+t[r+7]>e)break;this.tail=(this.tail+1)%n,this.count--}let r=this.count;if(this.live=r,this.geometry.instanceCount=r,!r)return;let i=this.tail,a=i+r;a<=n?this.buf.set(t.subarray(i*W,a*W),0):(this.buf.set(t.subarray(i*W,n*W),0),this.buf.set(t.subarray(0,(a-n)*W),(n-i)*W)),this.uniforms.uTime.value=e,g(this._ib,r*W)}clear(){this.head=this.tail=this.count=this.live=0,this.geometry.instanceCount=0}dispose(){(this.mesh.parent||this.scene).remove(this.mesh),this.geometry.dispose(),this.material.dispose()}},Te={low:{max:3e3,cap:140,q:.4,res:512,size:64},medium:{max:6e3,cap:300,q:.65,res:768,size:80},high:{max:9e3,cap:460,q:.85,res:1024,size:96},ultra:{max:11e3,cap:560,q:1,res:1024,size:96}},Ee={},De={},K=new e;new i;var Oe=class{constructor(e,t){this.game=e,this.stage=t,this.on=!1,this.time=0;let n=e.renderer,r=n&&n.gl,i=e.smoke&&e.smoke.quality;this.limit=i===`low`||e.isTouch?Te.low:i===`medium`?Te.medium:Te.ultra;let a=this._tier();this.spray=new we(e.scene,t,this.limit.max);let o=!1;try{o=!!(r&&r.capabilities&&r.capabilities.isWebGL2&&(r.extensions.has(`EXT_color_buffer_float`)||r.extensions.has(`EXT_color_buffer_half_float`)))}catch{o=!1}this.field=o?new be(r,a.res,a.size):null,this.px=new Float32Array(4),this.pz=new Float32Array(4),this.has=!1,this.wet=new Float32Array(4),this.water=new Float32Array(4),this.grip=new Float32Array(4).fill(1),this.acc=new Float32Array(32),this.stats={spray:0,water:[0,0,0,0],grip:[1,1,1,1],wet:[0,0,0,0]};let s=739982445;this.rnd=()=>{s=s+0x6d2b79f5|0;let e=Math.imul(s^s>>>15,1|s);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296},this._lampT=0}setMap(e,t={}){let n=e&&e.uniforms,r=n&&n.uWet?n.uWet.value:0;if(this.road=e,this.on=!!e&&r>.05,this.has=!1,this.spray.clear(),this.wet.fill(0),this.water.fill(0),this.grip.fill(1),this.acc.fill(0),this._resetGrip(),this.field&&this.field.reset(),n&&n.uWetField&&n.uWetField.value.set(0,0,1,0),!this.on)return;let i=1/Math.PI,a=this.spray.uniforms;t.sunDir&&a.uSunDir.value.copy(t.sunDir).normalize(),t.sunColor&&a.uSunCol.value.copy(t.sunColor).multiplyScalar(i),t.ambient&&a.uAmb.value.copy(t.ambient).multiplyScalar(i),t.wind&&a.uWind.value.copy(t.wind),this.lamps=t.lamps||[],this.rain=!!t.rain}_tier(){let e=this.game.renderer,t=e&&e.qualityName||`high`,n=Te[t]||Te.high,r=this.limit;return this._tn===t&&this.T?this.T:(this._tn=t,this.T={cap:Math.min(n.cap,r.cap),q:Math.min(n.q,r.q),res:Math.min(n.res,r.res),size:Math.min(n.size,r.size)})}_resetGrip(){let e=this.game.veh;e&&e.wetGrip&&e.wetGrip.fill(1)}_lights(e,t){let n=this.spray.uniforms,r=this.game;if((this._lampT-=t)<=0){this._lampT=.25;let t=this.lamps.map(t=>[(t.position.x-e.x)**2+(t.position.z-e.z)**2,t]).sort((e,t)=>e[0]-t[0]),r=Math.min(xe,t.length);for(let e=0;e<r;e++){let r=t[e][1],i=r.distance>0?r.distance:400;n.uLampPos.value[e].set(r.position.x,r.position.y,r.position.z,1/(i*i)),n.uLampCol.value[e].copy(r.color).multiplyScalar((r.intensity??1)*.7/Math.PI)}n.uLampN.value=r}let i=r.model,a=i&&i.root,o=i&&i.lights?i.lights:{head:1,brake:0},s=Math.sin(e.h),c=Math.cos(e.h);for(let e=0;e<G;e++)n.uSpotPos.value[e].w=0;if(!a)return;let l=this.game.fxw&&this.game.fxw.night;if(i.headlights&&(o.head??1)>0)for(let e=0;e<2&&e<i.headlights.length;e++)K.copy(i.headlights[e]),a.localToWorld(K),n.uSpotPos.value[e].set(K.x,K.y,K.z,45),n.uSpotDir.value[e].set(s*.995,-.1,c*.995,.86),n.uSpotCol.value[e].setRGB(1,.95,.86).multiplyScalar((l?900:300)*(i.lampDamage?i.lampDamage.head[e]??1:1));if(i.taillights)for(let t=0;t<2&&t<i.taillights.length;t++)K.copy(i.taillights[t]),a.localToWorld(K),n.uSpotPos.value[2+t].set(K.x,K.y,K.z,6),n.uSpotDir.value[2+t].set(-s,-.25,-c,.2),n.uSpotCol.value[2+t].setRGB(1,.06,.03).multiplyScalar((l?.9:.3)+(e.brake||0)*(l?4:1.5))}update(e,t){if(!this.on)return;let n=this.game,r=n.veh,i=this.road,a=i.uniforms,o=a.uWet.value;if(!r||!n._wx)return;this.time+=e;let s=this.time,c=this.rnd,l=this.spray,u=this.field,d=this._tier(),f=n.renderer&&n.renderer.pipe;l.uniforms.uShutter.value=Math.min(.025,Math.max(1/240,f&&f.look&&f.look.shutter||1/90)),r.wetGrip||(r.wetGrip=[1,1,1,1]),u&&u.follow(r.x,r.z),e>0&&this._lights(r,e);let p=r.S.wheelR||.32,m=n.model&&n.model.dims&&n.model.dims.wheelWidth||.24;r.speed;let h=t?d.cap:0,g=t?Math.ceil(d.cap*.35):0;for(let a=0;a<4;a++){let f=n._wx[a],_=n._wz[a],v=n._wy?n._wy[a]:r.y,y=r.vx,b=r.vz;if(this.has&&e>0){let t=f-this.px[a],n=_-this.pz[a];t*t+n*n<9&&(y=t/e,b=n/e)}let x=this.has?Math.hypot(f-this.px[a],_-this.pz[a]):0,S=x>3;ge(i,o,f,_,r.hintS,Ee);let C=Ee.water,w=Math.hypot(y,b),T=r.h+(a<2&&r.steer||0),E=Math.sin(T),D=Math.cos(T),O=-Math.cos(T),k=Math.sin(T),A=a%2?1:-1,j=y*E+b*D,M=y*O+b*k,N=a>=2?(r.wRear||0)*p:r.wFront?(r.wFront[a]||0)*p:j,P=N-j;C>.02?this.wet[a]=Math.max(this.wet[a],Math.min(1,.45+C)):S?this.wet[a]=0:this.wet[a]*=Math.exp(-x/8)*Math.exp(-e/7);let F=fe(.02,.35,C),I=1-(F*(.1+.08*Ee.depth+.07*H((w-8)/30,0,1))+(1-F)*.06*this.wet[a]);if(this.grip[a]+=(I-this.grip[a])*(I<this.grip[a]?1-Math.exp(-e*30):1-Math.exp(-e*8)),r.wetGrip[a]=this.grip[a],u&&this.has&&!S&&x>.01&&this.wet[a]>.03){let e=H(Math.abs(M)/Math.max(w,1),0,1)*.12,t=this.wetPrev?this.wetPrev[a]:this.wet[a];u.track(this.px[a],this.pz[a],f,_,m*.5+e,Math.min(1,t*.9),Math.min(1,this.wet[a]*.9))}if(this.water[a]=C,C<.02||!t||S||(u&&w>.5&&u.impulse(f+E*.15,_+D*.15,.32+.004*w,-C*Math.min(1,w/7)*.085),w<1.2&&Math.abs(P)<2))continue;let L=C*d.q,R=Math.abs(M),z=Math.sign(M)||A,ee=this.acc,te=a*8,ne=800*L*H(w/14,.12,1.7),re=(a>=2?600:200)*L*H((w-5)/22,0,1.4)+400*L*H((P-2)/10,0,1.2),ie=1900*L*H((R-1.2)/7,0,1.6),ae=55*L*H((w-12)/18,0,1.6)+35*L*H((R-4)/8,0,1),B=(t,n)=>{let r=(ee[te+t]+=n*e)|0;return ee[te+t]-=r,r>h&&(r=h),h-=r,r},oe=(t,n)=>{let r=(ee[te+t]+=n*e)|0;return ee[te+t]-=r,r>g&&(r=g),g-=r,r},V=oe(4,45*L*H(w/4,0,1)+25*L*H((w-10)/15,0,1));for(let t=0;t<V;t++){let t=c()<.75?A:-A,n=t*(.6+.12*w)*(.5+.7*c()),r=(.7+.06*w)*(.6+.8*c()),i=.35+.35*c();l.add(s-c()*e,3,f+O*t*m*.55+E*(c()-.6)*.3,v+.05,_+k*t*m*.55+D*(c()-.6)*.3,y*i+O*n,r,b*i+k*n,.08+.07*c()+.003*w,.35+.3*c(),3+1.5*c(),v)}V=oe(5,(a>=2?1:.3)*(115*L*H((w-7)/16,0,1.5)+55*L*H((P-2)/8,0,1)));for(let t=0;t<V;t++){let t=(1.4+.11*w)*(.45+.75*c())+Math.max(0,P)*.08,n=.5+.35*c(),r=Math.max(0,P)*.25*c(),i=A*(.2+.9*c())*(.6+.03*w);l.add(s-c()*e,3,f-E*p*(.5+.4*c())+O*A*m*.3,v+p*(.2+.5*c()),_-D*p*(.5+.4*c())+k*A*m*.3,y*n-E*r+O*i+(c()-.5)*.8,t,b*n-D*r+k*i+(c()-.5)*.8,.16+.14*c()+.003*w,.55+.45*c(),2+1.2*c(),v)}V=oe(6,460*L*H((R-1.5)/5,0,1.6));for(let t=0;t<V;t++){let t=R*(.7+.7*c()),n=(1.6+.3*R)*(.45+.8*c()),r=.35+.4*c();l.add(s-c()*e,3,f+O*z*m*.6+E*(c()-.5)*.5,v+.08,_+k*z*m*.6+D*(c()-.5)*.5,O*z*t+E*j*r+(c()-.5)*1.2,n,k*z*t+D*j*r+(c()-.5)*1.2,.2+.22*c(),.7+.6*c(),1.4+.8*c(),v)}V=B(0,ne);for(let t=0;t<V;t++){let t=c()<.72?A:-A,n=t*(.7+.2*w)*(.45+.8*c()),r=(.6+.11*w)*(.3+.95*c()),i=.3+.45*c(),a=(c()-.65)*.25,o=f+O*t*m*.5+E*a,u=_+k*t*m*.5+D*a,d=+(c()<.45);l.add(s-c()*e,d,o,v+.02,u,y*i+O*n+(c()-.5)*.6,r,b*i+k*n+(c()-.5)*.6,d===1?.018+.03*c():.0018+.0035*c(),d===1?.2+.25*c():.5+.5*c(),d===1?1.2+1*c():.5+.6*c(),v)}V=B(1,re);for(let t=0;t<V;t++){let t=(.12+.2*c())*Math.max(N,w)+.6,n=Math.max(0,P)*(.2+.4*c()),r=.55+.35*c(),i=f-E*p*(.25+.3*c())+O*(c()-.5)*m,a=_-D*p*(.25+.3*c())+k*(c()-.5)*m,o=.5+.05*w,u=c()<.72?0:1;l.add(s-c()*e,u,i,v+p*(.1+.35*c()),a,y*r-E*n+(c()-.5)*o+O*A*.4*c(),t,b*r-D*n+(c()-.5)*o+k*A*.4*c(),u===1?.018+.025*c():.002+.004*c(),u===1?.2+.25*c():.7+.6*c(),u===1?2+c():.35+.5*c(),v)}V=B(2,ie);for(let t=0;t<V;t++){let t=R*(.85+.55*c()),n=(.7+.16*R)*(.4+.9*c()),r=.35+.4*c(),i=f+O*z*m*.55+E*(c()-.5)*.3,a=_+k*z*m*.55+D*(c()-.5)*.3,o=+(c()<.55);l.add(s-c()*e,o,i,v+.03,a,O*z*t+E*j*r+(c()-.5)*1.2,n,k*z*t+D*j*r+(c()-.5)*1.2,o===1?.028+.04*c():.002+.004*c(),o===1?.22+.3*c():.55+.6*c(),o===1?1.8+1.4*c():.45+.5*c(),v)}V=B(3,ae);for(let t=0;t<V;t++){let t=f-E*p*.6+O*A*.2*c(),n=_-D*p*.6+k*A*.2*c();l.add(s-c()*e,2,t,v+.15+.3*c(),n,y*(.45+.3*c())+O*A*(.6+c())+O*z*R*.3,.4+.8*c(),b*(.45+.3*c())+k*A*(.6+c())+k*z*R*.3,.22+.25*c(),.9+1*c(),3.2+1.5*c(),v)}if(u)for(let e=0;e<2;e++){if(c()>Math.min(1,L*2))continue;let e=.15+.5*c(),t=A*(.7+.2*w)*.5*c(),n=f+y*e*.5+O*t*e,a=_+b*e*.5+k*t*e;ge(i,o,n,a,r.hintS,De).mask>.3&&u.impulse(n,a,.06+.06*c(),-.02-.03*c())}}if(u&&this.rain&&t)for(let e=0;e<3;e++){let e=c()*6.283,t=2+22*Math.sqrt(c()),n=r.x+Math.cos(e)*t,a=r.z+Math.sin(e)*t;ge(i,o,n,a,r.hintS,De).mask>.4&&u.impulse(n,a,.05,-.012-.012*c())}this.wetPrev=this.wetPrev||new Float32Array(4),this.wetPrev.set(this.wet);for(let e=0;e<4;e++)this.px[e]=n._wx[e],this.pz[e]=n._wz[e];this.has=!0,u&&e>0&&(u.step(e),a.tWetField&&(a.tWetField.value=u.texture,a.uWetField.value.set(u.cx,u.cz,u.size,1),a.uWetFieldP.value.set(1/u.res,12,1,0))),l.update(s);let _=this.stats;_.spray=l.live;for(let e=0;e<4;e++)_.water[e]=+this.water[e].toFixed(2),_.grip[e]=+this.grip[e].toFixed(3),_.wet[e]=+this.wet[e].toFixed(2)}dispose(){this._resetGrip();let e=this.road&&this.road.uniforms;e&&e.uWetField&&(e.uWetField.value.w=0),this.spray.dispose(),this.field&&this.field.dispose()}},q=new e,J=new e,Y=new i,ke={},X=new Float32Array(8);new e(0,1,0);var Ae=new e,Z=(e,t,n)=>new i(e,t,n),Q=(e,t,n)=>e<t?t:e>n?n:e,$={grass:{tint:Z(.64,.48,.3),op:1.2,life:.75,size:.9,roll:.25,chip:Z(.2,.17,.1),chipSize:.016,chips:9,rut:Z(.62,.56,.46),rutOp:.5},dirt:{tint:Z(.66,.47,.28),op:1.3,life:.9,size:1,roll:.35,chip:Z(.24,.18,.12),chipSize:.018,chips:12,rut:Z(.6,.52,.42),rutOp:.55},sand:{tint:Z(1,.72,.44),op:1,life:1.35,size:1.1,roll:.4,chip:Z(.55,.4,.26),chipSize:.01,chips:6,rut:Z(.7,.62,.54),rutOp:.6},snow:{tint:Z(1.36,1.38,1.42),op:1,life:.42,size:.85,roll:.5,chip:Z(1,1.02,1.08),chipSize:.022,chips:14,rut:Z(.66,.72,.84),rutOp:.7},concrete:null,metal:null,road:null,kerb:null},je={lot:{air:`rain`,wet:.85,plume:{buoyancy:.25,lifeMin:1.2,lifeMax:3}},valley:{air:`motes`,plume:{buoyancy:.5,lifeMin:2.5,lifeMax:5},edge:`grass`},heights:{air:null,snow:`flurry`,spindrift:16,plume:{buoyancy:-.25,lifeMin:2.2,lifeMax:4.5},edge:`snow`,cold:1},redrock:{air:null,dust:{tint:[.92,.6,.42],count:46,alpha:.16,speed:3.2},plume:{buoyancy:.18,lifeMin:6,lifeMax:11,sizeStart:.7,sizeEndMin:4.6,sizeEndMax:9,opacity:.085,maxAlpha:.22,thinning:1.15,erosion:.36,shadow:.7,groundShadow:.18,scatter:4.5,turbulence:.7,spread:1.7,inherit:.3},surf:{sand:{tint:Z(.92,.62,.43),op:.6,life:1.9,size:1.7}},edge:`sand`},ring:{air:null,plume:{buoyancy:.6,lifeMin:3,lifeMax:6}},harbor:{air:null,wet:0,plume:{buoyancy:.2,lifeMin:1.6,lifeMax:3.6}},city:{air:null,wet:0,plume:{buoyancy:.35,lifeMin:1.8,lifeMax:4}},sakura:{air:null,snow:`light`,plume:{buoyancy:.3,lifeMin:2.2,lifeMax:4.5},edge:`grass`,cold:1}},Me={low:{scale:.25,budget:3,air:0},medium:{scale:.333,budget:4.5,air:.5},high:{scale:.4,budget:5,air:1},ultra:{scale:.5,budget:9,air:1}},Ne={guardrail:{sparks:1,tint:Z(1,.86,.55),h:[.42,.64],life:1,speed:1,bounce:.38,chunks:.035,dust:0,flecks:.5},concrete:{sparks:.22,tint:Z(1,.62,.3),h:[.15,.7],life:.6,speed:.75,bounce:.28,chunks:.01,dust:1,flecks:1,dustTint:Z(.72,.7,.66)},metal:{sparks:1.5,tint:Z(1,.93,.78),h:[.15,.85],life:1.15,speed:1.1,bounce:.46,chunks:.05,dust:0,flecks:.3}},Pe=e=>Math.max(.4,Math.min(1,e)),Fe=class{constructor(t){this.game=t;let n=t.renderer,r=t.smoke?t.smoke.quality===`low`:!!t.isTouch;this.low=r,this.mid=!!(t.smoke&&t.smoke.quality===`medium`),this.mapId=null,this.time=0,n&&n.gl&&n.gl.getContext&&y(n.gl.getContext()),this.stage=n&&n.photoreal&&n.pipe?new v({scale:.4}).attach(n.pipe):null;let a=t.scene,o=this.stage;if(this.plume=new x(a,{max:r?1400:2200,quality:r?`low`:`high`,renderer:n&&n.gl}),Object.assign(this.plume.params,{rate:r?40:66,sizeStart:.42,sizeEndMin:1.7,sizeEndMax:3.3,opacity:.16,inherit:.4,spread:1.3,wakeSize:1.5,groundShadow:.5,erosion:.66,veil:.05}),this.plume.mesh.renderOrder=19,this.plume.stepDt=1/60,this.bits=new M(a,{max:r?350:800}),this.air=new L(a,{max:r?2200:5200}),this.snow=new ie(a),this.spin=new ce(a),this.dust=new de,o?(o.add(this.dust.mesh),o.adopt(this.dust.material)):a.add(this.dust.mesh),this.puddles=new Oe(t,o),this.ruts=new S(a,{max:r?1200:3e3,opacity:.6}),this.ruts.mesh.renderOrder=-7,o)for(let e of[t.smoke,t.exhaust,this.plume,this.bits])e&&e.setStage&&e.setStage(o);this.temp=0,this._gust=1,this._gustT=0,this._glow=0,this._glowPos=new e,this._glowCol=new i(1,.6,.25),this._wall=[0,0,0,0],this._acc=new Float32Array(16),this._cone=0,this.lamps=[],this._paint=new i(.5,.5,.55),this.stats={plume:0,bits:0},this._plume0={...this.plume.params}}setMap(t){let n=this.game,r=n.level,a=r.env||{},o=n.level.def&&n.level.def.like,s=this.M={...je[t]||je[o]||{}};s.S={};for(let e in $)s.S[e]=$[e]&&s.surf&&s.surf[e]?{...$[e],...s.surf[e]}:$[e];{let e=r.road&&r.road.uniforms&&r.road.uniforms.uWet?r.road.uniforms.uWet.value:0;s.wet===void 0&&e>.05&&(s.wet=e)}this.mapId=t,r.fxStage=this.stage;let c=r.road,l=!!(n.level.def&&n.level.def.night)||t===`lot`;if(c||this.puddles.setMap(null),!c)return;this.night=l;let u=new i(a.sunColor??0xffffff).multiplyScalar(a.sunIntensity??3),d=new i(a.hemiSky??8952268).multiplyScalar(a.ambient??1),f=this.wind=new e(1.2,0,.6),p=(e,t)=>c.surface(e,t,n.veh.hintS,ke).y;this.plume.clear(),this.bits.clear(),this.ruts.clear();let m=new i(a.hemiGround??4469538).multiplyScalar((a.ambient??1)*.9);this.plume.setEnvironment({sunDir:a.sunDir,sunColor:u,ambient:d,ground:m,wind:f,groundY:p,night:+!!l}),n.smoke&&n.smoke.setEnvironment({ground:m}),Object.assign(this.plume.params,this._plume0,s.plume||{}),this.bits.setEnvironment({sunColor:u,ambient:d,groundY:p});let h=this.lamps=(r.lamps||[]).filter(e=>e&&e.isPointLight).map(t=>({position:t.getWorldPosition(new e),color:t.color,intensity:t.intensity,distance:t.distance}));for(let e of[n.smoke,this.plume])e&&e.setSceneLamps&&e.setSceneLamps(h);this.air.setMap(s.air,{density:1,lamps:h,sunColor:u,ambient:d,wind:f}),this.dust.setMap(!!s.dust&&!!this.stage,{...s.dust||{},sunColor:u,ambient:d,wind:f});{let t=r.track,i=[],o=n=>new e(t.x(n),t.y(n),t.z(n));if(s.snow&&t&&t.tags){for(let e of t.tags)if(e.tag===`tunnel`)for(let n=e.s0+3;n<e.s1-3;n+=8){let r=Math.min(n+8,e.s1-3);i.push({a:o(n),b:o(r),r:(t.val?t.val(`rw`,n):6)+2.5,roof:8})}}this.snow.tier=n.renderer&&n.renderer.qualityName||`high`,this.snow.setMap(s.snow||null,{sunColor:u,ambient:d,cover:i}),this.spin.clear(),s.spindrift&&this.spin.build(r,{count:s.spindrift,wind:this.snow.wind,sunColor:u,ambient:d});let l=c.uniforms||{},f=a.roadSnow||[0,0,0];if(l.uSnow&&l.uSnow.value.set(f[0],f[1],f[2],0),l.uWear&&(l.uWear.value=a.roadWear||0),l.uRoadTone&&(l.uRoadTone.value=a.roadTone??1),l.uSnowCov){let e=[];for(let n of(t&&t.tags?t.tags:[]).filter(e=>e.tag===`tunnel`).sort((e,t)=>e.s0-t.s0)){let t=e[e.length-1];t&&n.s0<=t.s1+1?t.s1=Math.max(t.s1,n.s1):e.push({s0:n.s0,s1:n.s1})}l.uSnowCov.value.forEach((t,n)=>e[n]?t.set(e[n].s0,e[n].s1):t.set(-1e9,-1e9))}}this._tier=null,this._tierApply(),this.puddles.setMap(c,{sunDir:a.sunDir,sunColor:u,ambient:d,wind:f,lamps:h,rain:s.air===`rain`});let g=$[c.shoulderKind];if(g&&(this.ruts.uniforms.uRubber.value.copy(g.rut),this.ruts.uniforms.uOpacity.value=g.rutOp),this.barrier=Ne[c.opts&&c.opts.barrier]||Ne.concrete,n.exhaust&&(n.exhaust.params.lightPower=l?7:2.5),n.smoke){n.smoke.params.groundShadow=l?0:.85;for(let e=2;e<6;e++)n.smoke.setLight(e,null,null,0)}for(let e=0;e<6;e++)this.plume.setLight(e,null,null,0);this.temp=0}_tierApply(){let e=this.game.renderer,t=e&&e.qualityName||`high`,n=Math.round(Pe(this.game.frameLoad??1)*10)/10;if(t===this._tier&&n===this._load)return;let r=t!==this._tier;this._tier=t,this._load=n;let i=Me[t]||Me.high,a=this.game;this.stage&&r&&(this.stage.scale=i.scale,this.stage.probe=t===`ultra`),a.smoke&&(a.smoke.params.fillBudget=(this.low?Math.min(i.budget,3):this.mid?Math.min(i.budget,4):i.budget)*n),this.plume.params.fillBudget=i.budget*.5*n,r&&(this.mapId&&this.M&&this.air.setDensity((this.low?.45:1)*i.air),this.dust.setDensity((this.low?.5:1)*i.air),this.snow.setTier(t),this.spin.setOn(t===`high`||t===`ultra`))}splash(e,t,n,r,i,a){let o=Math.min(1,.35+a/25),s=this.low?6:12;for(let a=0;a<s;a++){let c=a/s*6.2831853,l=1.6+Math.random()*.8;q.set(e+Math.cos(c)*l,t+.2,n+Math.sin(c)*l),J.set(Math.cos(c)*2.5*o+r*.25,3.5+4.5*o*Math.random(),Math.sin(c)*2.5*o+i*.25),this.plume.emit(q,J,1,{dt:.05,tint:Y.setRGB(.88,.92,.96),opacity:.7,life:1.4,size:1.6+o})}q.set(e+r*.08,t+.4,n+i*.08),J.set(r*.5,5*o,i*.5),this.plume.emit(q,J,1,{dt:.05,tint:Y.setRGB(.92,.95,.98),opacity:.8,life:1.8,size:3*o+1.5}),q.set(e,t+.5,n),J.set(r*.4,4+3*o,i*.4),this.bits.spawn(2,q,J,{n:this.low?40:90,spread:3.5*o+1.5,up:3*o,size:.02,life:1.4,color:Y.setRGB(.75,.82,.88),jitter:1.4})}update(e,t){let n=this.game,r=n.veh,a=n.level,o=a&&a.road,s=n.smoke,c=n.exhaust,l=this.M||{};if(this._tierApply(),!o||!r||!this.mapId||o.terrain&&!o.terrain.heights)return;this.time+=e;let u=e>0&&(n.state===`play`||n.state===`countdown`||n.state===`results`);if(this.stage&&n.model&&n.model.root&&this._glassFor!==n.model.root){this._glassFor=n.model.root;let e=[],t=.58;n.model.root.traverse(n=>{n.isMesh&&n.userData.role===`glass`&&(e.push(n),n.material&&n.material.opacity<1&&(t=n.material.opacity))}),this.stage.setGlass(e,1-t)}if(c&&c.setEngine&&this._engFor!==r.S&&(this._engFor=r.S,c.setEngine(r.S)),n.model&&n.model.root&&e>0&&n._wx){let t=Math.sin(r.h),c=Math.cos(r.h),d=r.speed,f=r.S.wheelR,p=r.S.mass,m=n.model.dims||{},h=this._body||(this._body={});h.x=r.x,h.y=r.y??r.groundY??0,h.z=r.z,h.h=r.h,h.vx=r.vx,h.vz=r.vz,h.length=r.S.length||m.length||4.5,h.width=r.S.width||m.width||1.8,h.height=m.height||1.35,h.clearance=.2,h.c0=((r.lf||0)-(r.lr||0))/2,s&&s.setBody&&s.setBody(h),this.plume.setBody(h);let g=0;for(let i=0;i<4;i++){let m=n._wx[i],h=n._wz[i],_=n._wy?n._wy[i]:r.y,v=r.surf[i],y=r.slipV[i]||0,b=Q(r.Fz[i]/(p*9.81*.25),0,1.6),x=v===`road`||v===`kerb`,S=Q((y-1.2)/8,0,1)*Math.min(1,b),C=i>=2?r.wRear*f-r.u:0;if(i>=2&&x&&(g+=Q((y-2.4)/9,0,1)*Math.min(1,b)*.5),i>=2&&x&&s&&u&&C>3.5){let n=Q((y-2.4)/9,0,1)*Math.min(1,b)*Q((C-3.5)/10,0,1)*.4;if(n>.03){let a=i===2?-1:1;q.set(m-t*.28+a*-c*.1,_+f*1.75,h-c*.28+a*t*.1),J.set(r.vx*.55-t*1.5+a*-c*1.6,.9,r.vz*.55-c*1.5+a*t*1.6),s.emit(q,J,n,{dt:e,size:.8})}}let w=(l.S||$)[v];if(w&&d>1.5&&u){let a=Q(d/26,0,1)*w.roll+S*.9;if(a>.04&&(q.set(m,_+.1,h),J.set(r.vx*.45-t*C*.25,.6+a,r.vz*.45-c*C*.25),this.plume.emit(q,J,Math.min(1,a),{dt:e,tint:w.tint,opacity:w.op,life:w.life,size:w.size}),(this._acc[i]+=e*w.chips*(.3+S*2)*Math.min(1,d/12))>=1)){let e=this._acc[i]|0;this._acc[i]-=e,J.set(r.vx*.5-t*C*.3,1.2,r.vz*.5-c*C*.3),this.bits.spawn(0,q,J,{n:e,spread:2.2+d*.08,up:1.6,color:w.chip,size:w.chipSize,life:1.6})}q.set(m,_+.014,h),Ae.set(r.normal[0],r.normal[1],r.normal[2]),this.ruts.mark(i,q,Ae,(n.model.dims.wheelWidth||.24)*1.05,Q(.45+S*.6,0,1),Math.atan2(r.vx,r.vz))}else if(this.ruts.lift(i),x&&u){if(l.wet){let n=Q(l.wet/.6,.5,1.4),a=(Q((d-3)/24,0,1)*.7+S*.6)*n;if(a>.03){q.set(m,_+.08,h),J.set(r.vx*.55-t*C*.3,.9+a*1.6,r.vz*.55-c*C*.3),this.plume.emit(q,J,Math.min(1,a),{dt:e,tint:Y.setRGB(.78,.83,.92),opacity:.62,life:.46,size:.95});let n=(i%2?1:-1)*(2.2+d*.16+y*.25);if(J.set(r.vx*.35+c*n,.7+a*1.2,r.vz*.35-t*n),this.plume.emit(q,J,Math.min(1,a*.7),{dt:e,tint:Y.setRGB(.8,.85,.93),opacity:.5,life:.3,size:.7}),i>=2&&d>9&&(q.set(m,_+.25,h),J.set(r.vx*.25,.5,r.vz*.25),this.plume.emit(q,J,Math.min(1,a*.5),{dt:e,tint:Y.setRGB(.74,.78,.86),opacity:.26,life:.95,size:1.5}),q.set(m,_+.08,h)),(this._acc[i]+=e*(d*1.3+y*3.5)*(this.low?.5:1))>=1){let e=this._acc[i]|0;this._acc[i]-=e,J.set(r.vx*.55-t*(C*.35+d*.12),1.4+d*.05,r.vz*.55-c*(C*.35+d*.12)),this.bits.spawn(2,q,J,{n:e,spread:1.6+d*.07,up:1.2,size:.012,life:.55,color:Y.setRGB(.02,.02,.025)})}}}else{let n=Q((y-3.5)/8,0,1)*Math.min(1,b);if(n>.15&&(this._acc[i]+=e*16*n)>=1){let e=this._acc[i]|0;this._acc[i]-=e,q.set(m,_+.05,h),J.set(r.vx*.4-t*C*.3,.9,r.vz*.4-c*C*.3),this.bits.spawn(0,q,J,{n:e,spread:2.6,up:1.3,color:Y.setRGB(.02,.02,.022),size:.011,life:3.2})}let s=l.edge&&(l.S||$)[l.edge];if(s&&S>.15&&d>5){o.surface(m,h,r.hintS,ke);let t=Q(1-((a.track.val?a.track.val(`rw`,ke.s):5)-Math.abs(ke.t))/.9,0,1);t>.05&&(q.set(m,_+.08,h),J.set(r.vx*.4,.7,r.vz*.4),this.plume.emit(q,J,S*t*.5,{dt:e,tint:s.tint,opacity:s.op*.7,life:s.life*.7,size:.8}))}}}}if(this.temp=Q(this.temp+(g*.55-this.temp*.07)*e,0,1),s){let e=this.temp,t=l.wet?.8:1;s.emitGain=(.6+.6*e)*t,(s.emitTint||(s.emitTint=new i)).setRGB(1-.02*e,1-.045*e,1.03-.11*e)}u?this._barrier(e,r,o,t,c):this._glow>0&&(this._glow=0,this._sparkLight()),this._cones(a,r),this._lamps(n,r,t,c)}if(s&&c&&c.flash!==void 0){let e=c.flash,t=e>.02;for(let n of[s,this.plume])n.setLight(4,t?c.flashPos:null,t?Y.setRGB(1,.5,.16).multiplyScalar(e*(this.night?.45:.3)):null,t?3.2:0)}if(this.puddles.update(e,u),this.stats.puddles=this.puddles.stats,this.bits.update(e),this.air.update(e,this.time),this.dust.update(e,this.time,r.y??r.groundY),this.snow.kind){let t=J.set(Math.sin(r.h),-.06,Math.cos(r.h)),i=q.set(r.x,(r.y||0)+.68,r.z).addScaledVector(t,2.1),a=n.renderer&&n.renderer.pipe;this.snow.uShutter.value=Math.min(1/30,Math.max(1/240,a&&a.look.shutter||1/90)),this.snow.update(e,this.time,n.camera,{pos:i,dir:t.normalize(),on:this.night?60:14}),this.spin.update(this.time,this.snow.wind);let s=this.snow.wind,c=this.snow.off,l=(o.uniforms||{}).uSnowW,u=Math.hypot(s.x,s.z)||1;l&&l.value.set(s.x,s.z,u,(c.x*s.x+c.z*s.z)/u)}n.skids&&n.skids.flush&&n.skids.flush(),this.ruts.flush(),this.plume.update(e,n.camera),this.stats.plume=this.plume.live,this.stats.bits=this.bits.live}_barrier(e,t,n,r,i){let a=this.barrier,o=this.bits,s=t.speed,c=o._rnd;if(this._glow*=Math.exp(-e/.06),!a||s<1.5||!n.segments){this._pvn=0,this._sparkLight();return}t.corners(X);let l=-1,u=1,d=0,f=0,p=0,m=0;if(n.segments(Math.round(t.hintS/n.ds),(e,t,n,r,i,a)=>{let o=n-e,s=r-t,c=o*o+s*s;for(let n=0;n<4;n++){let r=X[n*2],h=X[n*2+1],g=(r-e)*i+(h-t)*a;if(g>u||g<-1.2)continue;let _=((r-e)*o+(h-t)*s)/c;_<-.05||_>1.05||(l=n,u=g,d=i,f=a,p=e,m=t)}}),l<0){this._pvn=0,this._sparkLight();return}let h=-(t.vx*d+t.vz*f),g=this._pvn||0;this._pvn=h;let _=-f,v=d,y=t.vx*_+t.vz*v;y<0&&(_=-_,v=-v,y=-y);let b=u<.4&&g>.45&&h<g*.5?g:0,x=+(u<.1&&y>2.5);if(this._wall[l]=b||x?1:0,!b&&!x){this._sparkLight();return}let S=-1,C=9;for(let e=0;e<4;e++){if(e===l)continue;let t=(X[e*2]-p)*d+(X[e*2+1]-m)*f;t<C&&(C=t,S=e)}let w=X[l*2]-d*Math.max(0,u),T=X[l*2+1]-f*Math.max(0,u),E=X[S*2]-X[l*2],D=X[S*2+1]-X[l*2+1],O=Math.hypot(E,D)||1;E/=O,D/=O;let k=C<.18?O:.3+.25*this._gust,A=t.y||0,j=a.h[0],M=a.h[1],N=a.tint;if((this._gustT-=e)<=0){this._gustT=.05+.2*c();let e=c();this._gustTo=.12+2.6*e*e}this._gust+=((this._gustTo??1)-this._gust)*Math.min(1,e*14);let P=a.sparks*(x*4.2*y**1.25*this._gust*e+(b?14+b*24*(.6+.8*c()):0)),F=0;x&&c()<e*2.2*Math.min(1.5,y/12)*a.sparks&&(P+=8+30*c()*c(),F=1+(c()*2.5|0)),b&&(F+=1+(b*(.5+c())|0)),this.low&&(P*=.5);let I=(this._sp=(this._sp||0)+P)|0;this._sp-=I,I>120&&(I=120);for(let e=0;e<I;e++){let t=c(),n=w+E*k*t*t+(c()-.5)*.04,r=T+D*k*t*t+(c()-.5)*.04,i=A+j+(M-j)*c(),s=c(),l=e<F||s<a.chunks,u=!l&&s>.8,p=l?.011+.009*c():u?.0055+.005*c():.0022+.0035*c(),m=(l?1.1+1.5*c():u?.35+.7*c():.08+.5*c()*c())*a.life,h=(l?.2+.4*c():.15+.85*c())*y*a.speed,g=(.3+4.5*c()*c())*a.speed+(b?b*c()*1.2:0),x=c();o.add(1,n,i,r,_*h+d*g+(c()-.5)*1.6,(x*x*5.5-1.2)*a.speed,v*h+f*g+(c()-.5)*1.6,p,m,N.r,N.g,N.b,a.bounce*(.7+.6*c())*(l?1.25:1),l?.85+.15*c():.7+.3*c())}I>0&&(this._glow=Math.min(1.6,this._glow+I*.035),this._glowPos.set(w+E*k*.3+d*.5,A,T+D*k*.3+f*.5),this._glowCol.copy(N)),q.set(w+E*k*.3,A+.5*(j+M),T+D*k*.3),a.dust>0&&(b||y>4)&&(J.set(t.vx*.3+d*1.2,.8,t.vz*.3+f*1.2),this.plume.emit(q,J,Q((x*y*.05+b*.3)*a.dust,0,1),{dt:b?.06:e,tint:a.dustTint,opacity:.8,life:.5,size:.7}));let L=a.flecks*(b?6+b*3:x*y*.5*e*8),R=(this._fl=(this._fl||0)+L)|0;if(this._fl-=R,R>16&&(R=16),R>0){let e=this.game.save&&this.game.save.paint;e!=null&&this._paint.set(e),J.set(t.vx*.5+d*1.2,.8,t.vz*.5+f*1.2),o.spawn(0,q,J,{n:R,spread:2.4,up:1.2,color:this._paint,size:.008,life:1.4,jitter:.2})}this._sparkLight()}_sparkLight(){let e=this._glow,t=e>.03,n=this.game;t&&(Y.copy(this._glowCol),Y.g*=.72,Y.b*=.42,this.bits.setGlow(0,this._glowPos,.9+.35*e,Y,Math.min(1.2,e)*(this.night?.16:.09))),J.copy(this._glowPos),J.y+=.5;let r=t?Y.copy(this._glowCol).multiplyScalar(e*(this.night?.45:.35)):null;for(let e of[n.smoke,this.plume])e&&e.setLight(5,t?J:null,r,t?3.2:0)}_cones(e,t){let n=e.cones;if(!n||!n.length)return;let r=0;for(let e=0;e<n.length;e++)n[e].hit&&r++;if(r>this._cone)for(let e=0;e<n.length;e++){let r=n[e];if(!r.hit||r._fx)continue;r._fx=1,q.set(r.x,r.y+.2,r.z),J.set(t.vx*.6,1.5,t.vz*.6),this.bits.spawn(0,q,J,{n:9,spread:3.2,up:1.8,color:Y.setRGB(.95,.3,.04),size:.014,life:1.8,jitter:.2});let i=$[t.surf[0]]||$[this.M.edge];(i||!this.M.wet)&&this.plume.emit(q,J.set(t.vx*.3,1,t.vz*.3),.8,{dt:.05,tint:i?i.tint:Y.setRGB(.7,.68,.64),opacity:.6,life:.5,size:.7})}else if(r<this._cone)for(let e of n)e.hit||(e._fx=0);this._cone=r}_lamps(e,t,n,r){if(!this.night||!e.model)return;let i=e.model.root,a=e.model.headlights,o=e.model.taillights;if(a)for(let t=0;t<2&&t<a.length;t++)q.copy(a[t]),i.localToWorld(q),q.x+=n*3.2,q.z+=r*3.2,q.y-=.1,Y.setRGB(1,.95,.86).multiplyScalar(2.6),e.smoke&&e.smoke.setLight(2+t,q,Y,12),this.plume.setLight(2+t,q,Y,12);if(o)for(let e=0;e<2&&e<o.length;e++)q.copy(o[e]),i.localToWorld(q),this.plume.setLight(e,q,Y.setRGB(1,.1,.05).multiplyScalar(.1+t.brake*.45),3.6)}dispose(){this.stage&&this.stage.detach();for(let e of[this.plume,this.bits,this.air,this.ruts,this.snow,this.spin,this.dust,this.puddles])e.dispose();this.stage&&this.stage.dispose()}};export{Fe as DriftFX};