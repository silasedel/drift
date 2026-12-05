import{Nt as e,S as t,Tr as n,ir as r,lt as i,m as a,p as o,ut as s}from"./noise-oXskXbjS.js";import{V as c}from"./remote-DBsktNRY.js";import{a as l,i as u}from"./stage-v-GtfvUz.js";var d=8,f=`
attribute vec3 aData;
attribute vec2 aW;
varying vec3 vD; varying vec2 vW; varying vec2 vXZ;
#ifdef USE_FOG
  varying float vFogDepth;
#endif
void main(){
  vD = aData; vW = aW; vXZ = position.xz;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  #ifdef USE_FOG
    vFogDepth = -mv.z;
  #endif
}`,p=`
uniform vec3 uRubber; uniform float uOpacity;
varying vec3 vD; varying vec2 vW; varying vec2 vXZ;
#ifdef USE_FOG
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(h1(i), h1(i + 1.0), f); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
void main(){
  float au = abs(vD.x);
  float edge = 1.0 - smoothstep(0.55, 1.0, au);
  // under slip the shoulders load up and lay a touch more rubber than the crown
  float shoulder = 0.86 + 0.22 * smoothstep(0.15, 0.7, au);
  float x = (vD.x * 0.5 + 0.5) * vW.x;                       // metres across the mark
  float sd = vW.y * 37.0;
  // streaks run along the direction of travel: fast variation across, very slow along
  float wob = (n2(vec2(vD.y * 0.35, sd)) - 0.5) * 0.02;
  float ribs = n1((x + wob) * 60.0 + sd) * 0.55 + n1((x + wob) * 170.0 + sd * 3.0) * 0.45;
  float along = n2(vec2(x * 22.0 + sd, vD.y * 0.9));
  float streak = mix(0.50, 1.0, ribs) * mix(0.78, 1.0, along);
  // rubber catches on the high stones first: light marks are grainy, heavy ones fill in
  float grain = n2(vXZ * 55.0) * 0.6 + n2(vXZ * 140.0) * 0.4;
  float a = vD.z * edge * shoulder * streak;
  a = mix(a * (0.25 + 1.5 * grain), a, smoothstep(0.25, 0.85, a));
  a = clamp(a, 0.0, 1.0) * uOpacity;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  gl_FragColor = vec4(mix(vec3(1.0), uRubber, a), 1.0);
}`,m=class{constructor(l,m={}){this.scene=l;let h=this.max=Math.max(16,m.max??6e3),g=m.wheels??4;this.minStep=m.minStep??.08,this.liftH=m.lift??.012,this.patch=m.patch??.17,this._buf=new Float32Array(h*4*d);let _=this._ib=u(new i(this._buf,d)),v=this.geometry=new a;v.setAttribute(`position`,new s(_,3,0)),v.setAttribute(`aData`,new s(_,3,3)),v.setAttribute(`aW`,new s(_,2,6));let y=h*4>65535?new Uint32Array(h*6):new Uint16Array(h*6);for(let e=0,t=0,n=0;e<h;e++,t+=4)y[n++]=t,y[n++]=t+1,y[n++]=t+2,y[n++]=t+2,y[n++]=t+1,y[n++]=t+3;v.setIndex(new o(y,1)),v.setDrawRange(0,0),this.uniforms=n.merge([c.fog,{uRubber:{value:m.rubber&&m.rubber.isColor?m.rubber.clone():new t().setRGB(.24,.24,.25)},uOpacity:{value:m.opacity??.94}}]),this.material=new r({vertexShader:f,fragmentShader:p,uniforms:this.uniforms,fog:!0,toneMapped:!1,transparent:!0,depthWrite:!1,depthTest:!0,side:2,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-6,blending:5,blendEquation:100,blendSrc:200,blendDst:202,blendSrcAlpha:200,blendDstAlpha:201});let b=this.mesh=new e(v,this.material);b.name=`SkidMarks`,b.frustumCulled=!1,b.renderOrder=-5,b.matrixAutoUpdate=!1,b.onBeforeRender=()=>this._flush(),l.add(b),this._next=0,this._used=0,this._lo=1/0,this._hi=-1,this._all=!1,this._w=[];for(let e=0;e<g;e++)this._w.push({active:!1,x:0,y:0,z:0,nx:0,ny:1,nz:0,a:0,wd:0,dist:0,seed:0,head:-1,prev:-1,pdx:0,pdy:0,pdz:0});this._seed=.137}mark(e,t,n,r,i,a){let o=this._w[e];if(!o)return;if(!(i>.015)){o.active&&this.lift(e);return}i>1&&(i=1);let s=n?n.x:0,c=n?n.y:1,l=n?n.z:0;if(!o.active){o.active=!0,o.x=t.x,o.y=t.y,o.z=t.z,o.nx=s,o.ny=c,o.nz=l,o.a=0,o.wd=r,o.dist=0,o.head=-1,o.prev=-1,this._seed=(this._seed*7.31+.193)%1,o.seed=this._seed;return}let u=t.x-o.x,f=t.y-o.y,p=t.z-o.z,m=Math.sqrt(u*u+f*f+p*p);if(m<.004)return;if(m>6){this.lift(e),this.mark(e,t,n,r,i,a);return}u/=m,f/=m,p/=m;let h=r;if(a===a&&a!=null){let e=Math.abs(-Math.sin(a)*u-Math.cos(a)*p);h=r*e+this.patch*Math.sqrt(Math.max(0,1-e*e)),h<r*.45&&(h=r*.45)}let g=this._buf,_=this.liftH;if(o.head<0){let e=o.head=this._alloc(),t=u,n=f,r=p;if(o.prev>=0){t+=o.pdx,n+=o.pdy,r+=o.pdz;let e=Math.hypot(t,n,r);e>.2?(t/=e,n/=e,r/=e):(t=u,n=f,r=p)}let i=o.ny*r-o.nz*n,a=o.nz*t-o.nx*r,s=o.nx*n-o.ny*t,c=Math.hypot(i,a,s)||1,l=o.wd*.5/c;i*=l,a*=l,s*=l;let m=o.x+o.nx*_,h=o.y+o.ny*_,v=o.z+o.nz*_,y=e*4*d;if(this._vert(y,m-i,h-a,v-s,-1,o.dist,o.a,o.wd,o.seed),this._vert(y+d,m+i,h+a,v+s,1,o.dist,o.a,o.wd,o.seed),o.prev>=0){let e=o.prev*4*d+16;g[e]=m-i,g[e+1]=h-a,g[e+2]=v-s,g[e+d]=m+i,g[e+d+1]=h+a,g[e+d+2]=v+s,this._touch(o.prev)}}let v=o.a+(i-o.a)*.6,y=c*p-l*f,b=l*u-s*p,x=s*f-c*u,S=Math.hypot(y,b,x)||1,C=h*.5/S;y*=C,b*=C,x*=C;let w=t.x+s*_,T=t.y+c*_,E=t.z+l*_,D=o.head*4*d+16;this._vert(D,w-y,T-b,E-x,-1,o.dist+m,v,h,o.seed),this._vert(D+d,w+y,T+b,E+x,1,o.dist+m,v,h,o.seed),this._touch(o.head),m>=this.minStep&&(o.x=t.x,o.y=t.y,o.z=t.z,o.nx=s,o.ny=c,o.nz=l,o.a=v,o.wd=h,o.dist+=m,o.prev=o.head,o.head=-1,o.pdx=u,o.pdy=f,o.pdz=p)}lift(e){let t=this._w[e];if(!t||!t.active)return;let n=t.head>=0?t.head:t.prev;if(n>=0){let e=n*4*d+16;this._buf[e+5]=0,this._buf[e+d+5]=0,this._touch(n)}t.active=!1,t.head=-1,t.prev=-1}clear(){this._buf.fill(0),this._next=0,this._used=0,this._all=!0;for(let e of this._w)e.active=!1,e.head=-1,e.prev=-1;this.geometry.setDrawRange(0,0)}dispose(){this.scene.remove(this.mesh),this.geometry.dispose(),this.material.dispose()}_vert(e,t,n,r,i,a,o,s,c){let l=this._buf;l[e]=t,l[e+1]=n,l[e+2]=r,l[e+3]=i,l[e+4]=a,l[e+5]=o,l[e+6]=s,l[e+7]=c}_alloc(){let e=this.max,t=this._next;if(this._next=(t+1)%e,this._used<e)this._used++,this.geometry.setDrawRange(0,this._used*6);else{let e=this._next,t=!1;for(let n of this._w)(n.head===e||n.prev===e)&&(t=!0);if(!t){let t=e*4*d;this._buf[t+5]=0,this._buf[t+d+5]=0,this._touch(e)}}let n=t*4*d;return this._buf.fill(0,n,n+32),this._touch(t),t}_touch(e){e<this._lo&&(this._lo=e),e>this._hi&&(this._hi=e)}flush(){this._flush()}_flush(){this._hi<0&&!this._all||(l(this._ib,(this._all?this.max:Math.max(1,this._used))*4*d),this._lo=1/0,this._hi=-1,this._all=!1)}};export{m as SkidMarks};