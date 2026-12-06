import{Dr as e,Ft as t,dt as n,ft as r,g as i,h as a,or as o,w as s}from"./noise-B-5XqL9p.js";import{K as c}from"./remote-DZ3ncs_P.js";import{a as l,i as u}from"./stage-D5e-u1SL.js";var d=8,f=`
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
  // [water] the seed's whole part carries how wet the tire was (0..7): a wet tire lays little rubber (the water cools and
  // lubricates the tread) and a smooth even trace, without the dry mark's ribs and grain; the dark glossy wet streak beside
  // it is the road shader's (fx/puddles.js field), and that one evaporates
  float wetS = floor(vW.y) / 7.0;
  float sd = fract(vW.y) * 37.0;
  // streaks run along the direction of travel: fast variation across, very slow along
  float wob = (n2(vec2(vD.y * 0.35, sd)) - 0.5) * 0.02;
  float ribs = n1((x + wob) * 60.0 + sd) * 0.55 + n1((x + wob) * 170.0 + sd * 3.0) * 0.45;
  float along = n2(vec2(x * 22.0 + sd, vD.y * 0.9));
  float streak = mix(0.50, 1.0, ribs) * mix(0.78, 1.0, along);
  // rubber catches on the high stones first: light marks are grainy, heavy ones fill in
  float grain = n2(vXZ * 55.0) * 0.6 + n2(vXZ * 140.0) * 0.4;
  streak = mix(streak, 0.8 + 0.2 * along, wetS);
  float a = vD.z * edge * shoulder * streak;
  a = mix(a * (0.25 + 1.5 * grain), a, max(smoothstep(0.25, 0.85, a), wetS * 0.7));
  a *= 1.0 - 0.62 * wetS;
  a = clamp(a, 0.0, 1.0) * uOpacity;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  gl_FragColor = vec4(mix(vec3(1.0), uRubber, a), 1.0);
}`,m=class{constructor(l,m={}){this.scene=l;let h=this.max=Math.max(16,m.max??6e3),g=m.wheels??4;this.minStep=m.minStep??.08,this.maxStep=m.maxStep??.7,this.liftH=m.lift??.012,this.patch=m.patch??.17,this._buf=new Float32Array(h*4*d);let _=this._ib=u(new n(this._buf,d)),v=this.geometry=new i;v.setAttribute(`position`,new r(_,3,0)),v.setAttribute(`aData`,new r(_,3,3)),v.setAttribute(`aW`,new r(_,2,6));let y=h*4>65535?new Uint32Array(h*6):new Uint16Array(h*6);for(let e=0,t=0,n=0;e<h;e++,t+=4)y[n++]=t,y[n++]=t+1,y[n++]=t+2,y[n++]=t+2,y[n++]=t+1,y[n++]=t+3;v.setIndex(new a(y,1)),v.setDrawRange(0,0),this.uniforms=e.merge([c.fog,{uRubber:{value:m.rubber&&m.rubber.isColor?m.rubber.clone():new s().setRGB(.24,.24,.25)},uOpacity:{value:m.opacity??.94}}]),this.material=new o({vertexShader:f,fragmentShader:p,uniforms:this.uniforms,fog:!0,toneMapped:!1,transparent:!0,depthWrite:!1,depthTest:!0,side:2,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-6,blending:5,blendEquation:100,blendSrc:200,blendDst:202,blendSrcAlpha:200,blendDstAlpha:201});let b=this.mesh=new t(v,this.material);b.name=`SkidMarks`,b.frustumCulled=!1,b.renderOrder=-5,b.matrixAutoUpdate=!1,b.onBeforeRender=()=>this._flush(),l.add(b),this._next=0,this._used=0,this._lo=1/0,this._hi=-1,this._all=!1,this._w=[];for(let e=0;e<g;e++)this._w.push({active:!1,x:0,y:0,z:0,nx:0,ny:1,nz:0,a:0,wd:0,dist:0,seed:0,head:-1,prev:-1,pdx:0,pdy:0,pdz:0});this._seed=.137,this.wet=null}mark(e,t,n,r,i,a){let o=this._w[e];if(!o)return;if(!(i>.015)){o.active&&this.lift(e);return}i>1&&(i=1);let s=this.wet?Math.round(Math.min(1,this.wet[e]||0)*7):0;s&&(r*=1-.035*s);let c=n?n.x:0,l=n?n.y:1,u=n?n.z:0;if(!o.active){o.active=!0,o.x=t.x,o.y=t.y,o.z=t.z,o.nx=c,o.ny=l,o.nz=u,o.a=0,o.wd=r,o.dist=0,o.head=-1,o.prev=-1,this._seed=(this._seed*7.31+.193)%1,o.seed=this._seed;return}let f=t.x-o.x,p=t.y-o.y,m=t.z-o.z,h=Math.sqrt(f*f+p*p+m*m);if(h<.004)return;if(h>6){this.lift(e),this.mark(e,t,n,r,i,a);return}f/=h,p/=h,m/=h;let g=r;if(a===a&&a!=null){let e=Math.abs(-Math.sin(a)*f-Math.cos(a)*m);g=r*e+this.patch*Math.sqrt(Math.max(0,1-e*e)),g<r*.45&&(g=r*.45)}let _=this._buf,v=this.liftH;if(o.head<0){let e=o.head=this._alloc(),t=f,n=p,r=m;if(o.prev>=0){t+=o.pdx,n+=o.pdy,r+=o.pdz;let e=Math.hypot(t,n,r);e>.2?(t/=e,n/=e,r/=e):(t=f,n=p,r=m)}let i=o.ny*r-o.nz*n,a=o.nz*t-o.nx*r,c=o.nx*n-o.ny*t,l=Math.hypot(i,a,c)||1,u=o.wd*.5/l;i*=u,a*=u,c*=u;let h=o.x+o.nx*v,g=o.y+o.ny*v,y=o.z+o.nz*v,b=e*4*d;if(this._vert(b,h-i,g-a,y-c,-1,o.dist,o.a,o.wd,o.seed+s),this._vert(b+d,h+i,g+a,y+c,1,o.dist,o.a,o.wd,o.seed+s),o.prev>=0){let e=o.prev*4*d+16;_[e]=h-i,_[e+1]=g-a,_[e+2]=y-c,_[e+d]=h+i,_[e+d+1]=g+a,_[e+d+2]=y+c,this._touch(o.prev)}}let y=o.a+(i-o.a)*.6,b=l*m-u*p,x=u*f-c*m,S=c*p-l*f,C=Math.hypot(b,x,S)||1,w=g*.5/C;b*=w,x*=w,S*=w;let T=t.x+c*v,E=t.y+l*v,D=t.z+u*v,O=o.head*4*d+16;this._vert(O,T-b,E-x,D-S,-1,o.dist+h,y,g,o.seed+s),this._vert(O+d,T+b,E+x,D+S,1,o.dist+h,y,g,o.seed+s),this._touch(o.head);let k=h>=this.minStep;k&&o.prev>=0&&h<this.maxStep&&(k=f*o.pdx+p*o.pdy+m*o.pdz<.99912||Math.abs(y-o.a)>.08||Math.abs(g-o.wd)>.12*o.wd),k&&(o.x=t.x,o.y=t.y,o.z=t.z,o.nx=c,o.ny=l,o.nz=u,o.a=y,o.wd=g,o.dist+=h,o.prev=o.head,o.head=-1,o.pdx=f,o.pdy=p,o.pdz=m)}lift(e){let t=this._w[e];if(!t||!t.active)return;let n=t.head>=0?t.head:t.prev;if(n>=0){let e=n*4*d+16;this._buf[e+5]=0,this._buf[e+d+5]=0,this._touch(n)}t.active=!1,t.head=-1,t.prev=-1}clear(){this._buf.fill(0),this._next=0,this._used=0,this._all=!0;for(let e of this._w)e.active=!1,e.head=-1,e.prev=-1;this.geometry.setDrawRange(0,0)}dispose(){this.scene.remove(this.mesh),this.geometry.dispose(),this.material.dispose()}_vert(e,t,n,r,i,a,o,s,c){let l=this._buf;l[e]=t,l[e+1]=n,l[e+2]=r,l[e+3]=i,l[e+4]=a,l[e+5]=o,l[e+6]=s,l[e+7]=c}_alloc(){let e=this.max,t=this._next;if(this._next=(t+1)%e,this._used<e)this._used++,this.geometry.setDrawRange(0,this._used*6);else{let e=this._next,t=!1;for(let n of this._w)(n.head===e||n.prev===e)&&(t=!0);if(!t){let t=e*4*d;this._buf[t+5]=0,this._buf[t+d+5]=0,this._touch(e)}}let n=t*4*d;return this._buf.fill(0,n,n+32),this._touch(t),t}_touch(e){e<this._lo&&(this._lo=e),e>this._hi&&(this._hi=e)}flush(){this._flush()}_flush(){this._hi<0&&!this._all||(l(this._ib,(this._all?this.max:Math.max(1,this._used))*4*d),this._lo=1/0,this._hi=-1,this._all=!1)}};export{m as SkidMarks};