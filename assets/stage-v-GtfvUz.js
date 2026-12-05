import{Bn as e,Ir as t,J as n,Nt as r,P as i,Pr as a,S as o,St as s,et as c,gr as l,ir as u,ln as d,rr as f,zr as p}from"./noise-oXskXbjS.js";import{b as m}from"./remote-DBsktNRY.js";var h=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,g=`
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
`,x=class l{constructor(e={}){this.scene=new f,this.scene.name=`FxStage`,this.scene.matrixWorldAutoUpdate=!0,this.scale=e.scale??.5,this.enabled=!0,this.probe=!1,this.uniforms={tFxDepth:{value:null},uFxRes:{value:new a(1,1)},uFxGlass:{value:1}},this.sets=[],this.cur=null,this._tick=0,this.glass=[],this.glassScene=null,this.mGlass=null,this.mDepth=null,this.mUp=null,this.quad=new m(null),this.w=0,this.h=0,this.pipe=null,this.stats={w:0,h:0,drawn:0},this._clear=new o}attach(e){return this.pipe=e,e&&(e.fxPass=this),this}detach(){this.pipe&&this.pipe.fxPass===this&&(this.pipe.fxPass=null),this.pipe=null}adopt(e){return e.defines=e.defines||{},e.defines.FX_STAGE=1,e.uniforms.tFxDepth=this.uniforms.tFxDepth,e.uniforms.uFxRes=this.uniforms.uFxRes,e.uniforms.uFxGlass=this.uniforms.uFxGlass,e.depthTest=!1,e.depthWrite=!1,e.fog=!1,e.needsUpdate=!0,e}add(...e){for(let t of e)this.scene.add(t)}remove(...e){for(let t of e)this.scene.remove(t)}setGlass(e,n=.42){let i=this.glassScene||(this.glassScene=new f);i.clear(),this.glass=[],this.mGlass||(this.mGlass=new u({vertexShader:v,fragmentShader:y,uniforms:{tLoDepth:{value:null},uLoRes:{value:new a(1,1)},tDepth:{value:null},uProj:{value:new t(1,1,.1,1e3)}},side:2,depthTest:!1,depthWrite:!1,toneMapped:!1,transparent:!0,blending:5,blendEquation:103,blendSrc:201,blendDst:201}));for(let t of e||[]){let e=new r(t.geometry,this.mGlass);e.matrixAutoUpdate=!1,e.matrixWorldAutoUpdate=!1,e.frustumCulled=!1,i.add(e),this.glass.push([t,e])}this.uniforms.uFxGlass.value=n}_set(t){let n=Math.max(8,Math.round(t.w*this.scale)),r=Math.max(8,Math.round(t.h*this.scale)),i=t.w+`x`+t.h+`/`+n,o=this.cur;if(!o||o.key!==i){o=null;for(let e of this.sets)e.key===i&&(o=e);if(!o){let a=(e,t,n)=>new p(e,t,{type:c,format:d,minFilter:s,magFilter:s,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1,...n});if(o={key:i,w:t.w,h:t.h,lw:n,lh:r,depth:a(n,r,{format:e}),lo:a(n,r),full:a(t.w,t.h)},this.sets.push(o),this.sets.length>3){let e=0;for(let t=1;t<this.sets.length;t++)this.sets[t].used<this.sets[e].used&&(e=t);let t=this.sets.splice(e,1)[0];t.depth.dispose(),t.lo.dispose(),t.full.dispose()}}if(!this.mDepth){let e=(e,t)=>new u({vertexShader:h,fragmentShader:e,uniforms:t,depthTest:!1,depthWrite:!1,toneMapped:!1,blending:0});this.mDepth=e(_,{tDepth:t.uDepth,uProj:t.uProj,uTexel:{value:new a}}),this.mUp=e(b,{tDepth:t.uDepth,uProj:t.uProj,tLo:{value:null},tLoDepth:{value:null},uLoRes:{value:new a}})}this.cur=o,this.w=o.w,this.h=o.h,this.stats.w=n,this.stats.h=r,this.mDepth.uniforms.uTexel.value.set(1/o.w,1/o.h);let l=this.mUp.uniforms;l.tLo.value=o.lo.texture,l.tLoDepth.value=o.depth.texture,l.uLoRes.value.set(n,r),this.uniforms.tFxDepth.value=o.depth.texture,this.uniforms.uFxRes.value.set(n,r),this.mGlass&&(this.mGlass.uniforms.tLoDepth.value=o.depth.texture,this.mGlass.uniforms.uLoRes.value.set(n,r))}return o.used=++this._tick,o}dispose(){for(let e of this.sets)e.depth.dispose(),e.lo.dispose(),e.full.dispose();this.sets.length=0,this.cur=null,this.mDepth&&(this.mDepth.dispose(),this.mUp.dispose(),this.mDepth=this.mUp=null)}active(){let e=this.scene.children;for(let t=0;t<e.length;t++){let n=e[t];if(n.visible&&(!n.geometry||n.geometry.instanceCount===void 0||n.geometry.instanceCount>0))return!0}return!1}render(e,t,n){if(!this.enabled||!this.active())return null;let r=this._set(n),i=e.autoClear,a=e.getClearAlpha(),o=e.shadowMap.autoUpdate;if(e.getClearColor(this._clear),e.autoClear=!1,e.shadowMap.autoUpdate=!1,this.quad.material=this.mDepth,e.setRenderTarget(r.depth),this.quad.render(e),this.glass.length){this.mGlass.uniforms.tLoDepth.value!==r.depth.texture&&(this.mGlass.uniforms.tLoDepth.value=r.depth.texture,this.mGlass.uniforms.uLoRes.value.set(r.lw,r.lh)),this.mGlass.uniforms.tDepth.value=n.uDepth.value,this.mGlass.uniforms.uProj.value.copy(n.uProj.value);let i=!1;for(let[e,t]of this.glass)t.visible=e.visible&&!!e.parent,t.visible&&(t.matrixWorld.copy(e.matrixWorld),i=!0);i&&e.render(this.glassScene,t)}return e.setRenderTarget(r.lo),e.setClearColor(0,0),e.clear(!0,!1,!1),e.render(this.scene,t),this.quad.material=this.mUp,e.setRenderTarget(r.full),this.quad.render(e),e.setClearColor(this._clear,a),e.autoClear=i,e.shadowMap.autoUpdate=o,r.full.texture}renderInto(e,t,r,a,o,s){if(!this.enabled||!this.probe||!this.active())return;if(!l.far){let e=new i(new Float32Array([6e4,6e4,6e4,6e4]),1,1,d,n);e.needsUpdate=!0,l.far=e}let c=this.uniforms,u=c.tFxDepth.value,f=c.uFxRes.value.x,p=c.uFxRes.value.y,m=e.autoClear,h=this._hid||(this._hid=[]);for(let e of this.scene.children)e.visible&&e.userData.fxMainOnly&&(e.visible=!1,h.push(e));c.tFxDepth.value=l.far,c.uFxRes.value.set(a,o),e.autoClear=!1,r!==void 0&&e.setRenderTarget(r,s),e.render(this.scene,t),e.autoClear=m,c.tFxDepth.value=u,c.uFxRes.value.set(f,p);for(let e of h)e.visible=!0;h.length=0}},S=`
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
`,C=null;function w(e){C=e||null}function T(e){return e.setUsage(l),e._glHandle=null,e.onUploadCallback=function(){C&&(this._glHandle=C.getParameter(C.ARRAY_BUFFER_BINDING))},e}function E(e,t){if(!(t>0))return;let n=C,r=e._glHandle;n&&r&&!n.isContextLost()?(n.bindBuffer(n.ARRAY_BUFFER,r),n.bufferData(n.ARRAY_BUFFER,e.array,n.STREAM_DRAW,0,t)):(e.clearUpdateRanges(),e.addUpdateRange(0,t),e.needsUpdate=!0)}export{E as a,T as i,x as n,w as r,S as t};