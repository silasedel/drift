import{Ft as e,Hn as t,Hr as n,I as r,Ir as i,Rr as a,X as o,ar as s,dn as c,nt as l,or as u,vr as d,w as f,wt as p}from"./noise-B-5XqL9p.js";import{k as m}from"./remote-CTLw29_p.js";var h=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,g=`
  uniform sampler2D tDepth; uniform vec4 uProj;               // tan(fovX/2), tan(fovY/2), near, far
  float linD(float d){ return uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z)); }
`,_=`
  varying vec2 vUv; ${g}
  uniform vec2 uTexel;                                         // full-resolution texel
  void main(){
    float a = linD(texture2D(tDepth, vUv + uTexel * vec2(-0.5, -0.5)).x), b = linD(texture2D(tDepth, vUv + uTexel * vec2(0.5, -0.5)).x);
    float c = linD(texture2D(tDepth, vUv + uTexel * vec2(-0.5, 0.5)).x), d = linD(texture2D(tDepth, vUv + uTexel * vec2(0.5, 0.5)).x);
    float lo = min(min(a, b), min(c, d)), hi = max(max(a, b), max(c, d));
    gl_FragColor = vec4(mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5 ? hi : lo, 6.0e4, 0.0, 1.0);   // g: nearest car glass (none yet)
  }
`,v=`varying float vZ; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,y=`
  varying float vZ; uniform vec2 uLoRes; ${g}
  void main(){
    if (vZ > linD(texture2D(tDepth, gl_FragCoord.xy / uLoRes).x) + 0.08) discard;
    gl_FragColor = vec4(6.0e4, vZ, 6.0e4, 6.0e4);
  }
`,b=`
  varying vec2 vUv; ${g}
  uniform sampler2D tLo, tLoDepth; uniform vec2 uLoRes;
  void main(){
    float zf = linD(texture2D(tDepth, vUv).x);
    // nearly every pixel sits in a flat stretch of depth: there a plain bilinear read is the right answer (3 reads, not 9)
    if (abs(texture2D(tLoDepth, vUv).x - zf) < 0.02 * zf + 0.02) { gl_FragColor = texture2D(tLo, vUv); return; }
    vec2 p = vUv * uLoRes - 0.5, f = fract(p); ivec2 i0 = ivec2(floor(p)), hi = ivec2(uLoRes) - 1;
    vec4 acc = vec4(0.0); float ws = 0.0;
    float tol = 1.0 / (0.06 * zf + 0.05);
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      ivec2 q = clamp(i0 + ivec2(i, j), ivec2(0), hi);
      float z = texelFetch(tLoDepth, q, 0).x;
      float w = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) + 0.02;
      w /= 1.0 + abs(z - zf) * tol * 12.0;
      acc += texelFetch(tLo, q, 0) * w; ws += w;
    }
    gl_FragColor = acc / ws;
  }
`,x=class d{constructor(e={}){this.scene=new s,this.scene.name=`FxStage`,this.scene.matrixWorldAutoUpdate=!0,this.scale=e.scale??.5,this.enabled=!0,this.probe=!1,this.uniforms={tFxDepth:{value:null},uFxRes:{value:new i(1,1)},uFxGlass:{value:1}},this.sets=[],this.cur=null,this._tick=0,this.glass=[],this.glassScene=null,this.mGlass=null,this.mDepth=null,this.mUp=null,this.quad=new m(null),this.w=0,this.h=0,this.pipe=null,this.stats={w:0,h:0,drawn:0},this._clear=new f}attach(e){return this.pipe=e,e&&(e.fxPass=this),this}detach(){this.pipe&&this.pipe.fxPass===this&&(this.pipe.fxPass=null),this.pipe=null}adopt(e){return e.defines=e.defines||{},e.defines.FX_STAGE=1,e.uniforms.tFxDepth=this.uniforms.tFxDepth,e.uniforms.uFxRes=this.uniforms.uFxRes,e.uniforms.uFxGlass=this.uniforms.uFxGlass,e.depthTest=!1,e.depthWrite=!1,e.fog=!1,e.needsUpdate=!0,e}add(...e){for(let t of e)this.scene.add(t)}remove(...e){for(let t of e)this.scene.remove(t)}setGlass(t,n=.42){let r=this.glassScene||(this.glassScene=new s);r.clear(),this.glass=[],this.mGlass||(this.mGlass=new u({vertexShader:v,fragmentShader:y,uniforms:{tLoDepth:{value:null},uLoRes:{value:new i(1,1)},tDepth:{value:null},uProj:{value:new a(1,1,.1,1e3)}},side:2,depthTest:!1,depthWrite:!1,toneMapped:!1,transparent:!0,blending:5,blendEquation:103,blendSrc:201,blendDst:201}));for(let n of t||[]){let t=new e(n.geometry,this.mGlass);t.matrixAutoUpdate=!1,t.matrixWorldAutoUpdate=!1,t.frustumCulled=!1,r.add(t),this.glass.push([n,t])}this.uniforms.uFxGlass.value=n}_set(e){let r=Math.max(8,Math.round(e.w*this.scale)),a=Math.max(8,Math.round(e.h*this.scale)),o=e.w+`x`+e.h+`/`+r,s=this.cur;if(!s||s.key!==o){s=null;for(let e of this.sets)e.key===o&&(s=e);if(!s){let i=(e,t,r)=>new n(e,t,{type:l,format:c,minFilter:p,magFilter:p,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1,...r});if(s={key:o,w:e.w,h:e.h,lw:r,lh:a,depth:i(r,a,{format:t}),lo:i(r,a),full:i(e.w,e.h)},this.sets.push(s),this.sets.length>3){let e=0;for(let t=1;t<this.sets.length;t++)this.sets[t].used<this.sets[e].used&&(e=t);let t=this.sets.splice(e,1)[0];t.depth.dispose(),t.lo.dispose(),t.full.dispose()}}if(!this.mDepth){let t=(e,t)=>new u({vertexShader:h,fragmentShader:e,uniforms:t,depthTest:!1,depthWrite:!1,toneMapped:!1,blending:0});this.mDepth=t(_,{tDepth:e.uDepth,uProj:e.uProj,uTexel:{value:new i}}),this.mUp=t(b,{tDepth:e.uDepth,uProj:e.uProj,tLo:{value:null},tLoDepth:{value:null},uLoRes:{value:new i}})}this.cur=s,this.w=s.w,this.h=s.h,this.stats.w=r,this.stats.h=a,this.mDepth.uniforms.uTexel.value.set(1/s.w,1/s.h);let d=this.mUp.uniforms;d.tLo.value=s.lo.texture,d.tLoDepth.value=s.depth.texture,d.uLoRes.value.set(r,a),this.uniforms.tFxDepth.value=s.depth.texture,this.uniforms.uFxRes.value.set(r,a),this.mGlass&&(this.mGlass.uniforms.tLoDepth.value=s.depth.texture,this.mGlass.uniforms.uLoRes.value.set(r,a))}return s.used=++this._tick,s}dispose(){for(let e of this.sets)e.depth.dispose(),e.lo.dispose(),e.full.dispose();this.sets.length=0,this.cur=null,this.mDepth&&(this.mDepth.dispose(),this.mUp.dispose(),this.mDepth=this.mUp=null)}active(){let e=this.scene.children;for(let t=0;t<e.length;t++){let n=e[t];if(n.visible&&(!n.geometry||n.geometry.instanceCount===void 0||n.geometry.instanceCount>0))return!0}return!1}render(e,t,n){if(!this.enabled||!this.active())return null;let r=this._set(n),i=e.autoClear,a=e.getClearAlpha(),o=e.shadowMap.autoUpdate;if(e.getClearColor(this._clear),e.autoClear=!1,e.shadowMap.autoUpdate=!1,this.quad.material=this.mDepth,e.setRenderTarget(r.depth),this.quad.render(e),this.glass.length){this.mGlass.uniforms.tLoDepth.value!==r.depth.texture&&(this.mGlass.uniforms.tLoDepth.value=r.depth.texture,this.mGlass.uniforms.uLoRes.value.set(r.lw,r.lh)),this.mGlass.uniforms.tDepth.value=n.uDepth.value,this.mGlass.uniforms.uProj.value.copy(n.uProj.value);let i=!1;for(let[e,t]of this.glass)t.visible=e.visible&&!!e.parent,t.visible&&(t.matrixWorld.copy(e.matrixWorld),i=!0);i&&e.render(this.glassScene,t)}return e.setRenderTarget(r.lo),e.setClearColor(0,0),e.clear(!0,!1,!1),e.render(this.scene,t),this.quad.material=this.mUp,e.setRenderTarget(r.full),this.quad.render(e),e.setClearColor(this._clear,a),e.autoClear=i,e.shadowMap.autoUpdate=o,r.full.texture}renderInto(e,t,n,i,a,s){if(!this.enabled||!this.probe||!this.active())return;if(!d.far){let e=new r(new Float32Array([6e4,6e4,6e4,6e4]),1,1,c,o);e.needsUpdate=!0,d.far=e}let l=this.uniforms,u=l.tFxDepth.value,f=l.uFxRes.value.x,p=l.uFxRes.value.y,m=e.autoClear,h=this._hid||(this._hid=[]);for(let e of this.scene.children)e.visible&&e.userData.fxMainOnly&&(e.visible=!1,h.push(e));l.tFxDepth.value=d.far,l.uFxRes.value.set(i,a),e.autoClear=!1,n!==void 0&&e.setRenderTarget(n,s),e.render(this.scene,t),e.autoClear=m,l.tFxDepth.value=u,l.uFxRes.value.set(f,p);for(let e of h)e.visible=!0;h.length=0}},S=`
  #ifdef FX_STAGE
    uniform sampler2D tFxDepth; uniform vec2 uFxRes; uniform float uFxGlass;
    float fxSceneZ(){ return texture2D(tFxDepth, gl_FragCoord.xy / uFxRes).x; }
    // r: scene depth, g: nearest car glass. Behind the glass a particle is seen through it: dimmed by its transmittance.
    float fxSoft(float z, float t){
      vec2 d = texture2D(tFxDepth, gl_FragCoord.xy / uFxRes).xy;
      return clamp((d.x - z) / max(t, 1e-3) * 0.5 + 0.5, 0.0, 1.0) * (z > d.y + 0.04 ? uFxGlass : 1.0);
    }
  #else
    float fxSoft(float z, float t){ return 1.0; }
  #endif
`,C=null;function w(e){C=e||null}function T(e){return e.setUsage(d),e._glHandle=null,e.onUploadCallback=function(){C&&(this._glHandle=C.getParameter(C.ARRAY_BUFFER_BINDING))},e}function E(e,t){if(!(t>0))return;let n=C,r=e._glHandle;n&&r&&!n.isContextLost()?(n.bindBuffer(n.ARRAY_BUFFER,r),n.bufferData(n.ARRAY_BUFFER,e.array,n.STREAM_DRAW,0,t)):(e.clearUpdateRanges(),e.addUpdateRange(0,t),e.needsUpdate=!0)}export{E as a,T as i,x as n,w as r,S as t};