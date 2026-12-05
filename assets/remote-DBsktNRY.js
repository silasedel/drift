import{n as e}from"./rolldown-runtime-BLXQ4ufn.js";import{$ as t,$t as n,A as r,Ar as i,At as a,B as o,Bn as s,Br as c,Bt as l,C as u,Cr as d,Ct as f,Dr as p,Dt as m,Er as h,Et as g,F as _,Fr as v,Ft as y,Gr as b,Gt as x,H as S,Hn as C,Hr as w,Ht as T,Ir as E,It as D,J as O,Jn as k,Jr as A,Jt as j,K as M,Kn as N,Kr as P,Kt as F,L as I,Lr as L,M as ee,Mn as te,Mr as R,Mt as z,N as B,Nr as ne,Nt as V,O as re,Or as ie,Ot as ae,P as oe,Pr as H,Pt as se,Qr as ce,Qt as le,R as ue,Rr as de,Rt as fe,S as U,St as pe,Tr as me,Tt as he,U as ge,Un as _e,Ur as ve,Ut as ye,V as be,Vn as xe,Vr as Se,Vt as Ce,W as we,Wr as Te,Wt as Ee,X as De,Xn as Oe,Xr as ke,Xt as Ae,Y as je,Yn as Me,Yr as W,Yt as Ne,Z as Pe,Zr as Fe,Zt as Ie,_ as Le,_r as G,_t as Re,a as K,an as ze,ar as Be,br as Ve,bt as He,c as Ue,d as We,dr as Ge,dt as Ke,en as qe,et as Je,f as Ye,fr as Xe,ft as Ze,g as Qe,gt as $e,ir as et,it as tt,jr as nt,jt as rt,k as it,kt as at,l as ot,ln as st,lr as ct,lt,m as ut,n as dt,nn as ft,nr as pt,o as q,or as mt,p as ht,pr as gt,pt as _t,q as vt,qn as yt,qr as bt,r as J,rn as xt,rr as St,rt as Ct,sr as wt,st as Tt,t as Et,tr as Dt,tt as Ot,u as kt,un as At,ur as jt,ut as Mt,vr as Nt,vt as Pt,wr as Ft,wt as It,x as Lt,xr as Rt,xt as zt,y as Bt,yr as Vt,yt as Ht,z as Ut,zr as Wt,zt as Gt}from"./noise-oXskXbjS.js";import{n as Kt,r as qt,t as Jt}from"./link-y-ec386z.js";function Yt(){let e=null,t=!1,n=null,r=null;function i(t,a){r=e.requestAnimationFrame(i),n(t,a)}return{start:function(){t!==!0&&n!==null&&e!==null&&(r=e.requestAnimationFrame(i),t=!0)},stop:function(){e!==null&&e.cancelAnimationFrame(r),t=!1},setAnimationLoop:function(e){n=e},setContext:function(t){e=t}}}function Xt(e){let t=new WeakMap;function n(t,n){let r=t.array,i=t.usage,a=r.byteLength,o=e.createBuffer();e.bindBuffer(n,o),e.bufferData(n,r,i),t.onUploadCallback();let s;if(r instanceof Float32Array)s=e.FLOAT;else if(typeof Float16Array<`u`&&r instanceof Float16Array)s=e.HALF_FLOAT;else if(r instanceof Uint16Array)s=t.isFloat16BufferAttribute?e.HALF_FLOAT:e.UNSIGNED_SHORT;else if(r instanceof Int16Array)s=e.SHORT;else if(r instanceof Uint32Array)s=e.UNSIGNED_INT;else if(r instanceof Int32Array)s=e.INT;else if(r instanceof Int8Array)s=e.BYTE;else if(r instanceof Uint8Array)s=e.UNSIGNED_BYTE;else if(r instanceof Uint8ClampedArray)s=e.UNSIGNED_BYTE;else throw Error(`THREE.WebGLAttributes: Unsupported buffer data format: `+r);return{buffer:o,type:s,bytesPerElement:r.BYTES_PER_ELEMENT,version:t.version,size:a}}function r(t,n,r){let i=n.array,a=n.updateRanges;if(e.bindBuffer(r,t),a.length===0)e.bufferSubData(r,0,i);else{a.sort((e,t)=>e.start-t.start);let t=0;for(let e=1;e<a.length;e++){let n=a[t],r=a[e];r.start<=n.start+n.count+1?n.count=Math.max(n.count,r.start+r.count-n.start):(++t,a[t]=r)}a.length=t+1;for(let t=0,n=a.length;t<n;t++){let n=a[t];e.bufferSubData(r,n.start*i.BYTES_PER_ELEMENT,i,n.start,n.count)}n.clearUpdateRanges()}n.onUploadCallback()}function i(e){return e.isInterleavedBufferAttribute&&(e=e.data),t.get(e)}function a(n){n.isInterleavedBufferAttribute&&(n=n.data);let r=t.get(n);r&&(e.deleteBuffer(r.buffer),t.delete(n))}function o(e,i){if(e.isInterleavedBufferAttribute&&(e=e.data),e.isGLBufferAttribute){let n=t.get(e);(!n||n.version<e.version)&&t.set(e,{buffer:e.buffer,type:e.type,bytesPerElement:e.elementSize,version:e.version});return}let a=t.get(e);if(a===void 0)t.set(e,n(e,i));else if(a.version<e.version){if(a.size!==e.array.byteLength)throw Error(`THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.`);r(a.buffer,e,i),a.version=e.version}}return{get:i,remove:a,update:o}}var Zt={alphahash_fragment:`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,alphahash_pars_fragment:`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,alphamap_fragment:`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,alphamap_pars_fragment:`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,alphatest_fragment:`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,alphatest_pars_fragment:`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,aomap_fragment:`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,aomap_pars_fragment:`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,batching_pars_vertex:`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,batching_vertex:`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,begin_vertex:`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,beginnormal_vertex:`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,bsdfs:`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,iridescence_fragment:`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,bumpmap_pars_fragment:`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,clipping_planes_fragment:`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,clipping_planes_pars_fragment:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,clipping_planes_pars_vertex:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,clipping_planes_vertex:`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,color_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,color_pars_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,color_pars_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,color_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,common:`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,defaultnormal_vertex:`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,displacementmap_pars_vertex:`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,displacementmap_vertex:`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,emissivemap_fragment:`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,emissivemap_pars_fragment:`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,colorspace_fragment:`gl_FragColor = linearToOutputTexel( gl_FragColor );`,colorspace_pars_fragment:`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,envmap_fragment:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,envmap_common_pars_fragment:`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,envmap_pars_fragment:`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,envmap_pars_vertex:`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,envmap_physical_pars_fragment:`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,envmap_vertex:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,fog_vertex:`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,fog_pars_vertex:`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,fog_fragment:`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,fog_pars_fragment:`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,gradientmap_pars_fragment:`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,lightmap_pars_fragment:`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,lights_lambert_fragment:`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,lights_lambert_pars_fragment:`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,lights_pars_begin:`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,lights_toon_fragment:`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,lights_toon_pars_fragment:`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,lights_phong_fragment:`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,lights_phong_pars_fragment:`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,lights_physical_fragment:`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,lights_physical_pars_fragment:`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuse = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness ) * ( 1.0 - totalScatteringDielectric );
	#else
		vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	#endif
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,lights_fragment_begin:`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,lights_fragment_maps:`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,lights_fragment_end:`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,lightprobes_pars_fragment:`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5;
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,logdepthbuf_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,logdepthbuf_pars_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_pars_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,map_fragment:`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,map_pars_fragment:`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,map_particle_fragment:`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,map_particle_pars_fragment:`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,metalnessmap_fragment:`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,metalnessmap_pars_fragment:`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,morphinstance_vertex:`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,morphcolor_vertex:`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,morphnormal_vertex:`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,morphtarget_pars_vertex:`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,morphtarget_vertex:`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,normal_fragment_begin:`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,normal_fragment_maps:`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,normal_pars_fragment:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_pars_vertex:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_vertex:`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,normalmap_pars_fragment:`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,clearcoat_normal_fragment_begin:`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,clearcoat_normal_fragment_maps:`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,clearcoat_pars_fragment:`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,iridescence_pars_fragment:`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,opaque_fragment:`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,packing:`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,premultiplied_alpha_fragment:`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,project_vertex:`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,dithering_fragment:`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,dithering_pars_fragment:`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,roughnessmap_fragment:`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,roughnessmap_pars_fragment:`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,shadowmap_pars_fragment:`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,shadowmap_pars_vertex:`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,shadowmap_vertex:`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,shadowmask_pars_fragment:`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,skinbase_vertex:`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,skinning_pars_vertex:`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,skinning_vertex:`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,skinnormal_vertex:`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,specularmap_fragment:`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,specularmap_pars_fragment:`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,tonemapping_fragment:`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,tonemapping_pars_fragment:`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,transmission_fragment:`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,transmission_pars_fragment:`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,uv_pars_fragment:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_pars_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,worldpos_vertex:`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,background_vert:`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,background_frag:`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,backgroundCube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,backgroundCube_frag:`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,cube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,cube_frag:`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,depth_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,depth_frag:`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,distance_vert:`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,distance_frag:`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,equirect_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,equirect_frag:`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,linedashed_vert:`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,linedashed_frag:`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,meshbasic_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,meshbasic_frag:`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshlambert_vert:`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshlambert_frag:`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshmatcap_vert:`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,meshmatcap_frag:`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshnormal_vert:`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,meshnormal_frag:`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,meshphong_vert:`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshphong_frag:`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshphysical_vert:`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,meshphysical_frag:`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshtoon_vert:`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshtoon_frag:`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,points_vert:`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,points_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,shadow_vert:`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,shadow_frag:`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,sprite_vert:`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,sprite_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`},Y={common:{diffuse:{value:new U(0xffffff)},opacity:{value:1},map:{value:null},mapTransform:{value:new rt},alphaMap:{value:null},alphaMapTransform:{value:new rt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new rt}},envmap:{envMap:{value:null},envMapRotation:{value:new rt},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new rt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new rt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new rt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new rt},normalScale:{value:new H(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new rt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new rt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new rt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new rt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new U(0xffffff)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new U(0xffffff)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new rt},alphaTest:{value:0},uvTransform:{value:new rt}},sprite:{diffuse:{value:new U(0xffffff)},opacity:{value:1},center:{value:new H(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new rt},alphaMap:{value:null},alphaMapTransform:{value:new rt},alphaTest:{value:0}}},Qt={basic:{uniforms:W([Y.common,Y.specularmap,Y.envmap,Y.aomap,Y.lightmap,Y.fog]),vertexShader:Zt.meshbasic_vert,fragmentShader:Zt.meshbasic_frag},lambert:{uniforms:W([Y.common,Y.specularmap,Y.envmap,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.fog,Y.lights,{emissive:{value:new U(0)},envMapIntensity:{value:1}}]),vertexShader:Zt.meshlambert_vert,fragmentShader:Zt.meshlambert_frag},phong:{uniforms:W([Y.common,Y.specularmap,Y.envmap,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.fog,Y.lights,{emissive:{value:new U(0)},specular:{value:new U(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:Zt.meshphong_vert,fragmentShader:Zt.meshphong_frag},standard:{uniforms:W([Y.common,Y.envmap,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.roughnessmap,Y.metalnessmap,Y.fog,Y.lights,{emissive:{value:new U(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Zt.meshphysical_vert,fragmentShader:Zt.meshphysical_frag},toon:{uniforms:W([Y.common,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.gradientmap,Y.fog,Y.lights,{emissive:{value:new U(0)}}]),vertexShader:Zt.meshtoon_vert,fragmentShader:Zt.meshtoon_frag},matcap:{uniforms:W([Y.common,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.fog,{matcap:{value:null}}]),vertexShader:Zt.meshmatcap_vert,fragmentShader:Zt.meshmatcap_frag},points:{uniforms:W([Y.points,Y.fog]),vertexShader:Zt.points_vert,fragmentShader:Zt.points_frag},dashed:{uniforms:W([Y.common,Y.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Zt.linedashed_vert,fragmentShader:Zt.linedashed_frag},depth:{uniforms:W([Y.common,Y.displacementmap]),vertexShader:Zt.depth_vert,fragmentShader:Zt.depth_frag},normal:{uniforms:W([Y.common,Y.bumpmap,Y.normalmap,Y.displacementmap,{opacity:{value:1}}]),vertexShader:Zt.meshnormal_vert,fragmentShader:Zt.meshnormal_frag},sprite:{uniforms:W([Y.sprite,Y.fog]),vertexShader:Zt.sprite_vert,fragmentShader:Zt.sprite_frag},background:{uniforms:{uvTransform:{value:new rt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Zt.background_vert,fragmentShader:Zt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new rt}},vertexShader:Zt.backgroundCube_vert,fragmentShader:Zt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Zt.cube_vert,fragmentShader:Zt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Zt.equirect_vert,fragmentShader:Zt.equirect_frag},distance:{uniforms:W([Y.common,Y.displacementmap,{referencePosition:{value:new v},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Zt.distance_vert,fragmentShader:Zt.distance_frag},shadow:{uniforms:W([Y.lights,Y.fog,{color:{value:new U(0)},opacity:{value:1}}]),vertexShader:Zt.shadow_vert,fragmentShader:Zt.shadow_frag}};Qt.physical={uniforms:W([Qt.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new rt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new rt},clearcoatNormalScale:{value:new H(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new rt},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new rt},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new rt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new rt},sheen:{value:0},sheenColor:{value:new U(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new rt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new rt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new rt},transmissionSamplerSize:{value:new H},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new rt},attenuationDistance:{value:0},attenuationColor:{value:new U(0)},specularColor:{value:new U(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new rt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new rt},anisotropyVector:{value:new H},anisotropyMap:{value:null},anisotropyMapTransform:{value:new rt}}]),vertexShader:Zt.meshphysical_vert,fragmentShader:Zt.meshphysical_frag};var $t={r:0,b:0,g:0},en=new z,tn=new rt;tn.set(-1,0,0,0,1,0,0,0,1);function nn(e,t,n,r,i,a){let o=new U(0),s=i===!0?0:1,c,l,d=null,f=0,p=null;function m(e){let n=e.isScene===!0?e.background:null;if(n&&n.isTexture){let r=e.backgroundBlurriness>0;n=t.get(n,r)}return n}function h(t){let r=!1,i=m(t);i===null?_(o,s):i&&i.isColor&&(_(i,1),r=!0);let c=e.xr.getEnvironmentBlendMode();c===`additive`?n.buffers.color.setClear(0,0,0,1,a):c===`alpha-blend`&&n.buffers.color.setClear(0,0,0,0,a),(e.autoClear||r)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil))}function g(t,n){let i=m(n);i&&i.isCubeTexture?(l===void 0&&(l=new V(new Ye(1,1,1),new et({name:`BackgroundCubeMaterial`,uniforms:Se(Qt.backgroundCube.uniforms),vertexShader:Qt.backgroundCube.vertexShader,fragmentShader:Qt.backgroundCube.fragmentShader,side:1,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute(`normal`),l.geometry.deleteAttribute(`uv`),l.onBeforeRender=function(e,t,n){this.matrixWorld.copyPosition(n.matrixWorld)},Object.defineProperty(l.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),r.update(l)),l.material.uniforms.envMap.value=i,l.material.uniforms.backgroundBlurriness.value=n.backgroundBlurriness,l.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,l.material.uniforms.backgroundRotation.value.setFromMatrix4(en.makeRotationFromEuler(n.backgroundRotation)).transpose(),i.isRenderTargetTexture===!1&&l.material.uniforms.backgroundRotation.value.premultiply(tn),l.material.toneMapped=u.getTransfer(i.colorSpace)!==pt,(d!==i||f!==i.version||p!==e.toneMapping)&&(l.material.needsUpdate=!0,d=i,f=i.version,p=e.toneMapping),l.layers.enableAll(),t.unshift(l,l.geometry,l.material,0,0,null)):i&&i.isTexture&&(c===void 0&&(c=new V(new Ae(2,2),new et({name:`BackgroundMaterial`,uniforms:Se(Qt.background.uniforms),vertexShader:Qt.background.vertexShader,fragmentShader:Qt.background.fragmentShader,side:0,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute(`normal`),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),r.update(c)),c.material.uniforms.t2D.value=i,c.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,c.material.toneMapped=u.getTransfer(i.colorSpace)!==pt,i.matrixAutoUpdate===!0&&i.updateMatrix(),c.material.uniforms.uvTransform.value.copy(i.matrix),(d!==i||f!==i.version||p!==e.toneMapping)&&(c.material.needsUpdate=!0,d=i,f=i.version,p=e.toneMapping),c.layers.enableAll(),t.unshift(c,c.geometry,c.material,0,0,null))}function _(t,r){t.getRGB($t,bt(e)),n.buffers.color.setClear($t.r,$t.g,$t.b,r,a)}function v(){l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0)}return{getClearColor:function(){return o},setClearColor:function(e,t=1){o.set(e),s=t,_(o,s)},getClearAlpha:function(){return s},setClearAlpha:function(e){s=e,_(o,s)},render:h,addToRenderList:g,dispose:v}}function rn(e,t){let n=e.getParameter(e.MAX_VERTEX_ATTRIBS),r={},i=f(null),a=i,o=!1;function s(n,r,i,s,c){let u=!1,f=d(n,s,i,r);a!==f&&(a=f,l(a.object)),u=p(n,s,i,c),u&&m(n,s,i,c),c!==null&&t.update(c,e.ELEMENT_ARRAY_BUFFER),(u||o)&&(o=!1,b(n,r,i,s),c!==null&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,t.get(c).buffer))}function c(){return e.createVertexArray()}function l(t){return e.bindVertexArray(t)}function u(t){return e.deleteVertexArray(t)}function d(e,t,n,i){let a=i.wireframe===!0,o=r[t.id];o===void 0&&(o={},r[t.id]=o);let s=e.isInstancedMesh===!0?e.id:0,l=o[s];l===void 0&&(l={},o[s]=l);let u=l[n.id];u===void 0&&(u={},l[n.id]=u);let d=u[a];return d===void 0&&(d=f(c()),u[a]=d),d}function f(e){let t=[],r=[],i=[];for(let e=0;e<n;e++)t[e]=0,r[e]=0,i[e]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:t,enabledAttributes:r,attributeDivisors:i,object:e,attributes:{},index:null}}function p(e,t,n,r){let i=a.attributes,o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=i[t],r=o[t];if(r===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(r=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(r=e.instanceColor)),n===void 0||n.attribute!==r||r&&n.data!==r.data)return!0;s++}return a.attributesNum!==s||a.index!==r}function m(e,t,n,r){let i={},o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=o[t];n===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(n=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(n=e.instanceColor));let r={};r.attribute=n,n&&n.data&&(r.data=n.data),i[t]=r,s++}a.attributes=i,a.attributesNum=s,a.index=r}function h(){let e=a.newAttributes;for(let t=0,n=e.length;t<n;t++)e[t]=0}function g(e){_(e,0)}function _(t,n){let r=a.newAttributes,i=a.enabledAttributes,o=a.attributeDivisors;r[t]=1,i[t]===0&&(e.enableVertexAttribArray(t),i[t]=1),o[t]!==n&&(e.vertexAttribDivisor(t,n),o[t]=n)}function v(){let t=a.newAttributes,n=a.enabledAttributes;for(let r=0,i=n.length;r<i;r++)n[r]!==t[r]&&(e.disableVertexAttribArray(r),n[r]=0)}function y(t,n,r,i,a,o,s){s===!0?e.vertexAttribIPointer(t,n,r,a,o):e.vertexAttribPointer(t,n,r,i,a,o)}function b(n,r,i,a){h();let o=a.attributes,s=i.getAttributes(),c=r.defaultAttributeValues;for(let r in s){let i=s[r];if(i.location>=0){let s=o[r];if(s===void 0&&(r===`instanceMatrix`&&n.instanceMatrix&&(s=n.instanceMatrix),r===`instanceColor`&&n.instanceColor&&(s=n.instanceColor)),s!==void 0){let r=s.normalized,o=s.itemSize,c=t.get(s);if(c===void 0)continue;let l=c.buffer,u=c.type,d=c.bytesPerElement,f=u===e.INT||u===e.UNSIGNED_INT||s.gpuType===1013;if(s.isInterleavedBufferAttribute){let t=s.data,c=t.isInterleavedBuffer===!0?t.stride:t.itemSize,p=s.offset;if(t.isInstancedInterleavedBuffer||t.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)_(i.location+e,t.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=t.meshPerAttribute*t.count)}else for(let e=0;e<i.locationSize;e++)g(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)y(i.location+e,o/i.locationSize,u,r,c*d,(p+o/i.locationSize*e)*d,f)}else{if(s.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)_(i.location+e,s.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=s.meshPerAttribute*s.count)}else for(let e=0;e<i.locationSize;e++)g(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)y(i.location+e,o/i.locationSize,u,r,o*d,o/i.locationSize*e*d,f)}}else if(c!==void 0){let t=c[r];if(t!==void 0)switch(t.length){case 2:e.vertexAttrib2fv(i.location,t);break;case 3:e.vertexAttrib3fv(i.location,t);break;case 4:e.vertexAttrib4fv(i.location,t);break;default:e.vertexAttrib1fv(i.location,t)}}}}v()}function x(){T();for(let e in r){let t=r[e];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)u(t[e].object),delete t[e];delete n[e]}}delete r[e]}}function S(e){if(r[e.id]===void 0)return;let t=r[e.id];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)u(t[e].object),delete t[e];delete n[e]}}delete r[e.id]}function C(e){for(let t in r){let n=r[t];for(let t in n){let r=n[t];if(r[e.id]===void 0)continue;let i=r[e.id];for(let e in i)u(i[e].object),delete i[e];delete r[e.id]}}}function w(e){for(let t in r){let n=r[t],i=e.isInstancedMesh===!0?e.id:0,a=n[i];if(a!==void 0){for(let e in a){let t=a[e];for(let e in t)u(t[e].object),delete t[e];delete a[e]}delete n[i],Object.keys(n).length===0&&delete r[t]}}}function T(){E(),o=!0,a!==i&&(a=i,l(a.object))}function E(){i.geometry=null,i.program=null,i.wireframe=!1}return{setup:s,reset:T,resetDefaultState:E,dispose:x,releaseStatesOfGeometry:S,releaseStatesOfObject:w,releaseStatesOfProgram:C,initAttributes:h,enableAttribute:g,disableUnusedAttributes:v}}function an(e,t,n){let r;this.setMode=function(e){r=e},this.render=function(t,i){e.drawArrays(r,t,i),n.update(i,r,1)},this.renderInstances=function(t,i,a){a!==0&&(e.drawArraysInstanced(r,t,i,a),n.update(i,r,a))},this.renderMultiDraw=function(e,i,a){if(a===0)return;t.get(`WEBGL_multi_draw`).multiDrawArraysWEBGL(r,e,0,i,0,a);let o=0;for(let e=0;e<a;e++)o+=i[e];n.update(o,r,1)}}function on(e,t,n,r){let i;function a(){if(i!==void 0)return i;if(t.has(`EXT_texture_filter_anisotropic`)===!0){let n=t.get(`EXT_texture_filter_anisotropic`);i=e.getParameter(n.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function o(t){return t===1023||r.convert(t)===e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT)}function s(n){let i=n===1016&&(t.has(`EXT_color_buffer_half_float`)||t.has(`EXT_color_buffer_float`));return!(n!==1009&&n!==1015&&!i&&r.convert(n)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE))}function c(t){if(t===`highp`){if(e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT).precision>0)return`highp`;t=`mediump`}return t===`mediump`&&e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.MEDIUM_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT).precision>0?`mediump`:`lowp`}let l=n.precision===void 0?`highp`:n.precision,u=c(l);u!==l&&(Fe(`WebGLRenderer:`,l,`not supported, using`,u,`instead.`),l=u);let d=n.reversedDepthBuffer===!0&&t.has(`EXT_clip_control`),f=n.logarithmicDepthBuffer===!0&&d===!1;n.reversedDepthBuffer===!0&&d===!1&&Fe(`WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.`),n.logarithmicDepthBuffer===!0&&d===!0&&Fe(`WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.`);let p=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS),m=e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS),h=e.getParameter(e.MAX_TEXTURE_SIZE),g=e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE),_=e.getParameter(e.MAX_VERTEX_ATTRIBS),v=e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS),y=e.getParameter(e.MAX_VARYING_VECTORS),b=e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS),x=e.getParameter(e.MAX_SAMPLES),S=e.getParameter(e.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:a,getMaxPrecision:c,textureFormatReadable:o,textureTypeReadable:s,precision:l,logarithmicDepthBuffer:f,reversedDepthBuffer:d,maxTextures:p,maxVertexTextures:m,maxTextureSize:h,maxCubemapSize:g,maxAttributes:_,maxVertexUniforms:v,maxVaryings:y,maxFragmentUniforms:b,maxSamples:x,samples:S}}function sn(e){let t=this,n=null,r=0,i=!1,a=!1,o=new Ne,s=new rt,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(e,t){let n=e.length!==0||t||r!==0||i;return i=t,r=e.length,n},this.beginShadows=function(){a=!0,u(null)},this.endShadows=function(){a=!1},this.setGlobalState=function(e,t){n=u(e,t,0)},this.setState=function(t,o,s){let d=t.clippingPlanes,f=t.clipIntersection,p=t.clipShadows,m=e.get(t);if(!i||d===null||d.length===0||a&&!p)a?u(null):l();else{let e=a?0:r,t=e*4,i=m.clippingState||null;c.value=i,i=u(d,o,t,s);for(let e=0;e!==t;++e)i[e]=n[e];m.clippingState=i,this.numIntersection=f?this.numPlanes:0,this.numPlanes+=e}};function l(){c.value!==n&&(c.value=n,c.needsUpdate=r>0),t.numPlanes=r,t.numIntersection=0}function u(e,n,r,i){let a=e===null?0:e.length,l=null;if(a!==0){if(l=c.value,i!==!0||l===null){let t=r+a*4,i=n.matrixWorldInverse;s.getNormalMatrix(i),(l===null||l.length<t)&&(l=new Float32Array(t));for(let t=0,n=r;t!==a;++t,n+=4)o.copy(e[t]).applyMatrix4(i,s),o.normal.toArray(l,n),l[n+3]=o.constant}c.value=l,c.needsUpdate=!0}return t.numPlanes=a,t.numIntersection=0,l}}var cn=class extends Wt{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},i=[n,n,n,n,n,n];this.texture=new r(i),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new Ye(5,5,5),i=new et({name:`CubemapFromEquirect`,uniforms:Se(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:1,blending:0});i.uniforms.tEquirect.value=t;let a=new V(r,i),o=t.minFilter;return t.minFilter===1008&&(t.minFilter=pe),new re(1,10,this).update(e,a),t.minFilter=o,a.geometry.dispose(),a.material.dispose(),this}clear(e,t=!0,n=!0,r=!0){let i=e.getRenderTarget();for(let i=0;i<6;i++)e.setRenderTarget(this,i),e.clear(t,n,r);e.setRenderTarget(i)}},ln=256,un=3,dn=20,fn=256,pn=16,mn=3,hn=new v,gn=new U,_n=class e{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new re(1,10,null),this._boxMesh=new V(new Ye(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,n=.1,r=100,i={}){let{size:a=256,position:o=hn}=i,s=this._renderer;this._setSize(a);let c=this._allocateTarget(),l=this._getSourceTarget(!0);t>0&&(l.texture.mipmapsAutoUpdate=!1);let u=s.autoClear,d=s.autoClearColor,f=s.autoClearDepth,p=s.autoClearStencil,m=e.background;s.autoClear=!0,s.autoClearColor=!0,s.autoClearDepth=!0,s.autoClearStencil=!0,m===null&&(e.background=s.getClearColor(gn));let h=new re(n,r,l);return h.position.copy(o),h.update(s,e),s.autoClear=u,s.autoClearColor=d,s.autoClearDepth=f,s.autoClearStencil=p,e.background=m,t>0&&(l.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=wn(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Cn(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(ln,b(e))}_fromTexture(e,t){e.mapping===301||e.mapping===302?this._setSize(e.image.length===0?ln:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let n=t||this._allocateTarget();return this._textureToCubemap(e),this._applyPMREM(n),n}_allocateTarget(){let e=this._cubeSize,t=vn(e,!1,!1),n=Math.log2(e)-un;for(let r=0;r<=n;r++)t.texture.mipmaps.push({width:e>>r,height:e>>r});return t.texture.name=`PMREM`,t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==t||e&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=vn(t,!0,e)),this._sourceTarget}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(e,t,n){let r=this._boxMesh,i=this._cubeCamera;r.material=n,i.renderTarget=e,i.activeMipmapLevel=t;let a=e.width>>t;e.viewport.set(0,0,a,a),i.update(this._renderer,r),e.viewport.set(0,0,e.width,e.height)}_textureToCubemap(e){let t;e.mapping===301||e.mapping===302?(this._cubemapMaterial===null&&(this._cubemapMaterial=wn()),t=this._cubemapMaterial,t.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=Cn()),t=this._equirectMaterial),t.uniforms.envMap.value=e,this._renderCube(this._getSourceTarget(),0,t)}_applyPMREM(t){this._ggxMaterial===null&&(this._ggxMaterial=bn(),this._integrationMaterial=xn());let n=this._cubeSize,r=t.texture.mipmaps.length-1,i=this._ggxMaterial.uniforms;i.envMap.value=this._sourceTarget.texture;let a=this._integrationMaterial.uniforms;a.envMap.value=this._sourceTarget.texture,a.sourceLod.value=Math.log2(n/pn);for(let o=0;o<=r;o++){let s=e.lodToRoughness(o,r);if(o>r-mn)a.roughness.value=s,this._renderCube(t,o,this._integrationMaterial);else{let e=s>0?Math.log2(n)+.5*Math.log2(6/(fn*s**4))+.5:0;i.roughness.value=s,i.lodBias.value=e,this._renderCube(t,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=Sn());let n=this._blurMaterial,r=n.uniforms,i=this._sourceTarget;r.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,r.envMap.value=i.texture,this._renderCube(e,0,n),r.envMap.value=e.texture,this._renderCube(i,0,n)}};function vn(e,t,n){return new cn(e,{minFilter:f,generateMipmaps:t,type:Je,colorSpace:he,depthBuffer:n})}function yn(e,t,n){return new et({name:e,uniforms:t,vertexShader:Zt.cube_vert,fragmentShader:n,side:1,blending:0,depthTest:!1,depthWrite:!1})}function bn(){return yn(`PMREMGGXConvolution`,{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${fn}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function xn(){return yn(`PMREMGGXIntegration`,{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:pn}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Sn(){return yn(`PMREMSphericalGaussianBlur`,{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${dn}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function Cn(){return yn(`PMREMEquirectangularToCubemap`,{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function wn(){return yn(`PMREMCubemapToCubemap`,{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function Tn(e){let t=new WeakMap,n=new WeakMap,r=null;function i(e,t=!1){return e==null?null:t?o(e):a(e)}function a(n){if(n&&n.isTexture){let r=n.mapping;if(r===303||r===304){if(t.has(n))return s(t.get(n).texture,n.mapping);{let r=n.image;if(r&&r.height>0){let i=new cn(r.height);return i.fromEquirectangularTexture(e,n),t.set(n,i),n.addEventListener(`dispose`,l),s(i.texture,n.mapping)}return null}}}return n}function o(t){if(t&&t.isTexture&&t.isPMREMTexture!==!0){let i=t.mapping,a=i===303||i===304,o=i===301||i===302;if(a||o){let i=n.get(t),s=i===void 0?0:i.texture.pmremVersion;if(t.isRenderTargetTexture&&t.pmremVersion!==s)return r===null&&(r=new _n(e)),i=a?r.fromEquirectangular(t,i):r.fromCubemap(t,i),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),i.texture;if(i!==void 0)return i.texture;{let s=t.image;return a&&s&&s.height>0||o&&s&&c(s)?(r===null&&(r=new _n(e)),i=a?r.fromEquirectangular(t):r.fromCubemap(t),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),t.addEventListener(`dispose`,u),i.texture):null}}}return t}function s(e,t){return t===303?e.mapping=301:t===304&&(e.mapping=302),e}function c(e){let t=0;for(let n=0;n<6;n++)e[n]!==void 0&&t++;return t===6}function l(e){let n=e.target;n.removeEventListener(`dispose`,l);let r=t.get(n);r!==void 0&&(t.delete(n),r.dispose())}function u(e){let t=e.target;t.removeEventListener(`dispose`,u);let r=n.get(t);r!==void 0&&(n.delete(t),r.dispose())}function d(){t=new WeakMap,n=new WeakMap,r!==null&&(r.dispose(),r=null)}return{get:i,dispose:d}}function En(e){let t={};function n(n){if(t[n]!==void 0)return t[n];let r=e.getExtension(n);return t[n]=r,r}return{has:function(e){return n(e)!==null},init:function(){n(`EXT_color_buffer_float`),n(`WEBGL_clip_cull_distance`),n(`OES_texture_float_linear`),n(`EXT_color_buffer_half_float`),n(`WEBGL_multisampled_render_to_texture`),n(`WEBGL_render_shared_exponent`)},get:function(e){let t=n(e);return t===null&&ce(`WebGLRenderer: `+e+` extension not supported.`),t}}}function Dn(e,t,n,r){let i={},a=new WeakMap,o=new FinalizationRegistry(e=>delete i[e]);function s(e){c(e.target)}function c(e){e.index!==null&&t.remove(e.index);for(let n in e.attributes)t.remove(e.attributes[n]);e.removeEventListener(`dispose`,s),delete i[e.id],o.unregister(e);let c=a.get(e);c&&(t.remove(c),a.delete(e)),r.releaseStatesOfGeometry(e),e.isInstancedBufferGeometry===!0&&delete e._maxInstanceCount,n.memory.geometries--}function l(e,t){return i[t.id]===void 0&&(t.addEventListener(`dispose`,s),i[t.id]=new WeakRef(t),o.register(t,t.id,t),n.memory.geometries++),t}function u(n){let r=n.attributes;for(let n in r)t.update(r[n],e.ARRAY_BUFFER)}function f(e){let n=e.index,r=e.attributes.position,i=0;if(r===void 0)return;let o=n===null?r.array.length/3-1:n.array.length,s=new(r.count>=65535?Ft:d)(Math.ceil(o/3)*6,1),c=s.array;if(n!==null){let e=n.array;i=n.version;for(let t=0,n=0;t<o;t+=3){let r=e[t+0],i=e[t+1],a=e[t+2];c[n++]=r,c[n++]=i,c[n++]=i,c[n++]=a,c[n++]=a,c[n++]=r}}else{i=r.version;for(let e=0,t=0;e<o;e+=3){let n=e+0,r=e+1,i=e+2;c[t++]=n,c[t++]=r,c[t++]=r,c[t++]=i,c[t++]=i,c[t++]=n}}s.version=i;let l=a.get(e);l&&t.remove(l),a.set(e,s)}function p(e){let t=a.get(e);if(t){let n=e.index;n!==null&&t.version<n.version&&f(e)}else f(e);return a.get(e)}function m(){for(let e in i){let t=i[e].deref();t!==void 0&&c(t)}}return{get:l,update:u,getWireframeAttribute:p,dispose:m}}function On(e,t,n){let r,i,a;this.setMode=function(e){r=e},this.setIndex=function(e){i=e.type,a=e.bytesPerElement},this.render=function(t,o){e.drawElements(r,o,i,t*a),n.update(o,r,1)},this.renderInstances=function(t,o,s){s!==0&&(e.drawElementsInstanced(r,o,i,t*a,s),n.update(o,r,s))},this.renderMultiDraw=function(e,a,o){if(o===0)return;t.get(`WEBGL_multi_draw`).multiDrawElementsWEBGL(r,a,0,i,e,0,o);let s=0;for(let e=0;e<o;e++)s+=a[e];n.update(s,r,1)}}function kn(e){let t={geometries:0,textures:0},n={frame:0,calls:0,triangles:0,points:0,lines:0};function r(t,r,i){switch(n.calls++,r){case e.TRIANGLES:n.triangles+=t/3*i;break;case e.LINES:n.lines+=t/2*i;break;case e.LINE_STRIP:n.lines+=i*(t-1);break;case e.LINE_LOOP:n.lines+=i*t;break;case e.POINTS:n.points+=i*t;break;default:Te(`WebGLInfo: Unknown draw mode:`,r)}}function i(){n.calls=0,n.triangles=0,n.points=0,n.lines=0}return{memory:t,render:n,programs:null,autoReset:!0,reset:i,update:r}}function An(e,t,n){let r=new WeakMap,i=new E;function a(a,o,s){let c=a.morphTargetInfluences,l=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,u=l===void 0?0:l.length,d=r.get(o);if(d===void 0||d.count!==u){d!==void 0&&d.texture.dispose();let e=o.morphAttributes.position!==void 0,n=o.morphAttributes.normal!==void 0,a=o.morphAttributes.color!==void 0,s=o.morphAttributes.position||[],c=o.morphAttributes.normal||[],l=o.morphAttributes.color||[],f=0;e===!0&&(f=1),n===!0&&(f=2),a===!0&&(f=3);let p=o.attributes.position.count*f,m=1;p>t.maxTextureSize&&(m=Math.ceil(p/t.maxTextureSize),p=t.maxTextureSize);let h=new Float32Array(p*m*4*u),g=new B(h,p,m,u);g.type=O,g.needsUpdate=!0;let _=f*4;for(let t=0;t<u;t++){let r=s[t],o=c[t],u=l[t],d=p*m*4*t;for(let t=0;t<r.count;t++){let s=t*_;e===!0&&(i.fromBufferAttribute(r,t),h[d+s+0]=i.x,h[d+s+1]=i.y,h[d+s+2]=i.z,h[d+s+3]=0),n===!0&&(i.fromBufferAttribute(o,t),h[d+s+4]=i.x,h[d+s+5]=i.y,h[d+s+6]=i.z,h[d+s+7]=0),a===!0&&(i.fromBufferAttribute(u,t),h[d+s+8]=i.x,h[d+s+9]=i.y,h[d+s+10]=i.z,h[d+s+11]=u.itemSize===4?i.w:1)}}d={count:u,texture:g,size:new H(p,m)},r.set(o,d);function v(){g.dispose(),r.delete(o),o.removeEventListener(`dispose`,v)}o.addEventListener(`dispose`,v)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)s.getUniforms().setValue(e,`morphTexture`,a.morphTexture,n);else{let t=0;for(let e=0;e<c.length;e++)t+=c[e];let n=o.morphTargetsRelative?1:1-t;s.getUniforms().setValue(e,`morphTargetBaseInfluence`,n),s.getUniforms().setValue(e,`morphTargetInfluences`,c)}s.getUniforms().setValue(e,`morphTargetsTexture`,d.texture,n),s.getUniforms().setValue(e,`morphTargetsTextureSize`,d.size)}return{update:a}}function jn(e,t,n,r,i){let a=new WeakMap;function o(r){let o=i.render.frame,s=r.geometry,l=t.get(r,s);if(a.get(l)!==o&&(t.update(l),a.set(l,o)),r.isInstancedMesh&&(r.hasEventListener(`dispose`,c)===!1&&r.addEventListener(`dispose`,c),a.get(r)!==o&&(n.update(r.instanceMatrix,e.ARRAY_BUFFER),r.instanceColor!==null&&n.update(r.instanceColor,e.ARRAY_BUFFER),a.set(r,o))),r.isSkinnedMesh){let e=r.skeleton;a.get(e)!==o&&(e.update(),a.set(e,o))}return l}function s(){a=new WeakMap}function c(e){let t=e.target;t.removeEventListener(`dispose`,c),r.releaseStatesOfObject(t),n.remove(t.instanceMatrix),t.instanceColor!==null&&n.remove(t.instanceColor)}return{update:o,dispose:s}}var Mn={1:`LINEAR_TONE_MAPPING`,2:`REINHARD_TONE_MAPPING`,3:`CINEON_TONE_MAPPING`,4:`ACES_FILMIC_TONE_MAPPING`,6:`AGX_TONE_MAPPING`,7:`NEUTRAL_TONE_MAPPING`,5:`CUSTOM_TONE_MAPPING`};function Nn(e,t,n,r,i,a){let o=new Wt(t,n,{type:e,depthBuffer:i,stencilBuffer:a,samples:r?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),s=null,c=null,l=null,d=new ut;d.setAttribute(`position`,new vt([-1,3,0,-1,-1,0,3,-1,0],3)),d.setAttribute(`uv`,new vt([0,2,0,0,2,0],2));let f=new C({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),p=new V(d,f),m=new F(-1,1,1,-1,0,1),h=null,g=null,_=!1,v,y=null,b=[],x=!1;this.setSize=function(e,t){o.setSize(e,t),s!==null&&s.setSize(e,t),c!==null&&c.setSize(e,t);for(let n=0;n<b.length;n++){let r=b[n];r.setSize&&r.setSize(e,t)}},this.setEffects=function(e){b=e,x=b.length>0&&b[0].isRenderPass===!0;let t=o.width,n=o.height;b.length>0&&s===null&&(s=new Wt(t,n,{type:Je,depthBuffer:!1,stencilBuffer:!1}),c=new Wt(t,n,{type:Je,depthBuffer:!1,stencilBuffer:!1}));let r=i===!0&&b.some(e=>e.needsDepthTexture===!0);r!==(o.depthTexture!==null)&&(r===!0&&l===null&&(l=new Ut(t,n),a===!0&&(l.format=ue,l.type=ie)),o.dispose(),o.depthTexture=r?l:null,o.resolveDepthBuffer=r,o.storeMultisampledDepthBuffer=r);for(let e=0;e<b.length;e++){let i=b[e];i.setSize&&i.setSize(t,n),r&&i.needsDepthTexture===!0&&i.setDepthTexture&&i.setDepthTexture(l)}},this.begin=function(e,t){if(_||e.toneMapping===0&&b.length===0)return!1;if(y=t,t!==null){let e=t.width,n=t.height;(o.width!==e||o.height!==n)&&this.setSize(e,n)}return x===!1&&e.setRenderTarget(o),v=e.toneMapping,e.toneMapping=0,!0},this.hasRenderPass=function(){return x},this.end=function(e,t){e.toneMapping=v,_=!0;let n=o,r=s;for(let i=0;i<b.length;i++){let a=b[i];a.enabled!==!1&&(a.render(e,r,n,t),a.needsSwap!==!1&&(n=r,r=r===s?c:s))}if(h!==e.outputColorSpace||g!==e.toneMapping){h=e.outputColorSpace,g=e.toneMapping,f.defines={},u.getTransfer(h)===`srgb`&&(f.defines.SRGB_TRANSFER=``);let t=Mn[g];t&&(f.defines[t]=``),f.needsUpdate=!0}f.uniforms.tDiffuse.value=n.texture,e.setRenderTarget(y),e.render(p,m),y=null,_=!1},this.isCompositing=function(){return _},this.dispose=function(){o.dispose(),s!==null&&s.dispose(),c!==null&&c.dispose(),d.dispose(),f.dispose()}}var Pn=new G,Fn=new Ut(1,1),In=new it(1),Ln=new B,Rn=new ee,zn=new r,Bn=[],Vn=[],Hn=new Float32Array(16),Un=new Float32Array(9),Wn=new Float32Array(4);function Gn(e,t,n){let r=e[0];if(r<=0||r>0)return e;let i=t*n,a=Bn[i];if(a===void 0&&(a=new Float32Array(i),Bn[i]=a),t!==0){r.toArray(a,0);for(let r=1,i=0;r!==t;++r)i+=n,e[r].toArray(a,i)}return a}function Kn(e,t){if(e.length!==t.length)return!1;for(let n=0,r=e.length;n<r;n++)if(e[n]!==t[n])return!1;return!0}function qn(e,t){for(let n=0,r=t.length;n<r;n++)e[n]=t[n]}function Jn(e,t){let n=Vn[t];n===void 0&&(n=new Int32Array(t),Vn[t]=n);for(let r=0;r!==t;++r)n[r]=e.allocateTextureUnit();return n}function Yn(e,t){let n=this.cache;n[0]!==t&&(e.uniform1f(this.addr,t),n[0]=t)}function Xn(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2f(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(Kn(n,t))return;e.uniform2fv(this.addr,t),qn(n,t)}}function Zn(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3f(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else if(t.r!==void 0)(n[0]!==t.r||n[1]!==t.g||n[2]!==t.b)&&(e.uniform3f(this.addr,t.r,t.g,t.b),n[0]=t.r,n[1]=t.g,n[2]=t.b);else{if(Kn(n,t))return;e.uniform3fv(this.addr,t),qn(n,t)}}function Qn(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4f(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(Kn(n,t))return;e.uniform4fv(this.addr,t),qn(n,t)}}function $n(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(Kn(n,t))return;e.uniformMatrix2fv(this.addr,!1,t),qn(n,t)}else{if(Kn(n,r))return;Wn.set(r),e.uniformMatrix2fv(this.addr,!1,Wn),qn(n,r)}}function er(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(Kn(n,t))return;e.uniformMatrix3fv(this.addr,!1,t),qn(n,t)}else{if(Kn(n,r))return;Un.set(r),e.uniformMatrix3fv(this.addr,!1,Un),qn(n,r)}}function tr(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(Kn(n,t))return;e.uniformMatrix4fv(this.addr,!1,t),qn(n,t)}else{if(Kn(n,r))return;Hn.set(r),e.uniformMatrix4fv(this.addr,!1,Hn),qn(n,r)}}function nr(e,t){let n=this.cache;n[0]!==t&&(e.uniform1i(this.addr,t),n[0]=t)}function rr(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2i(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(Kn(n,t))return;e.uniform2iv(this.addr,t),qn(n,t)}}function ir(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3i(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(Kn(n,t))return;e.uniform3iv(this.addr,t),qn(n,t)}}function ar(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4i(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(Kn(n,t))return;e.uniform4iv(this.addr,t),qn(n,t)}}function or(e,t){let n=this.cache;n[0]!==t&&(e.uniform1ui(this.addr,t),n[0]=t)}function sr(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2ui(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(Kn(n,t))return;e.uniform2uiv(this.addr,t),qn(n,t)}}function cr(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3ui(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(Kn(n,t))return;e.uniform3uiv(this.addr,t),qn(n,t)}}function lr(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4ui(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(Kn(n,t))return;e.uniform4uiv(this.addr,t),qn(n,t)}}function ur(e){return e.version===0&&(e.compareFunction=519,e.needsUpdate=!0),e}function dr(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i);let a;a=this.type===e.SAMPLER_2D_SHADOW?ur(Fn):Pn,n.setTexture2D(t||a,i)}function fr(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture3D(t||Rn,i)}function pr(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i);let a;a=this.type===e.SAMPLER_CUBE_SHADOW?ur(In):zn,n.setTextureCube(t||a,i)}function mr(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture2DArray(t||Ln,i)}function hr(e){switch(e){case 5126:return Yn;case 35664:return Xn;case 35665:return Zn;case 35666:return Qn;case 35674:return $n;case 35675:return er;case 35676:return tr;case 5124:case 35670:return nr;case 35667:case 35671:return rr;case 35668:case 35672:return ir;case 35669:case 35673:return ar;case 5125:return or;case 36294:return sr;case 36295:return cr;case 36296:return lr;case 35678:case 36198:case 36298:case 36306:case 35682:return dr;case 35679:case 36299:case 36307:return fr;case 35680:case 36300:case 36308:case 36293:return pr;case 36289:case 36303:case 36311:case 36292:return mr}}function gr(e,t){e.uniform1fv(this.addr,t)}function _r(e,t){let n=Gn(t,this.size,2);e.uniform2fv(this.addr,n)}function vr(e,t){let n=Gn(t,this.size,3);e.uniform3fv(this.addr,n)}function yr(e,t){let n=Gn(t,this.size,4);e.uniform4fv(this.addr,n)}function br(e,t){let n=Gn(t,this.size,4);e.uniformMatrix2fv(this.addr,!1,n)}function xr(e,t){let n=Gn(t,this.size,9);e.uniformMatrix3fv(this.addr,!1,n)}function Sr(e,t){let n=Gn(t,this.size,16);e.uniformMatrix4fv(this.addr,!1,n)}function Cr(e,t){e.uniform1iv(this.addr,t)}function wr(e,t){e.uniform2iv(this.addr,t)}function Tr(e,t){e.uniform3iv(this.addr,t)}function Er(e,t){e.uniform4iv(this.addr,t)}function Dr(e,t){e.uniform1uiv(this.addr,t)}function Or(e,t){e.uniform2uiv(this.addr,t)}function kr(e,t){e.uniform3uiv(this.addr,t)}function Ar(e,t){e.uniform4uiv(this.addr,t)}function jr(e,t,n){let r=this.cache,i=t.length,a=Jn(n,i);Kn(r,a)||(e.uniform1iv(this.addr,a),qn(r,a));let o;o=this.type===e.SAMPLER_2D_SHADOW?ur(Fn):Pn;for(let e=0;e!==i;++e)n.setTexture2D(t[e]||o,a[e])}function Mr(e,t,n){let r=this.cache,i=t.length,a=Jn(n,i);Kn(r,a)||(e.uniform1iv(this.addr,a),qn(r,a));for(let e=0;e!==i;++e)n.setTexture3D(t[e]||Rn,a[e])}function Nr(e,t,n){let r=this.cache,i=t.length,a=Jn(n,i);Kn(r,a)||(e.uniform1iv(this.addr,a),qn(r,a));let o;o=this.type===e.SAMPLER_CUBE_SHADOW?ur(In):zn;for(let e=0;e!==i;++e)n.setTextureCube(t[e]||o,a[e])}function Pr(e,t,n){let r=this.cache,i=t.length,a=Jn(n,i);Kn(r,a)||(e.uniform1iv(this.addr,a),qn(r,a));for(let e=0;e!==i;++e)n.setTexture2DArray(t[e]||Ln,a[e])}function Fr(e){switch(e){case 5126:return gr;case 35664:return _r;case 35665:return vr;case 35666:return yr;case 35674:return br;case 35675:return xr;case 35676:return Sr;case 5124:case 35670:return Cr;case 35667:case 35671:return wr;case 35668:case 35672:return Tr;case 35669:case 35673:return Er;case 5125:return Dr;case 36294:return Or;case 36295:return kr;case 36296:return Ar;case 35678:case 36198:case 36298:case 36306:case 35682:return jr;case 35679:case 36299:case 36307:return Mr;case 35680:case 36300:case 36308:case 36293:return Nr;case 36289:case 36303:case 36311:case 36292:return Pr}}var Ir=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=hr(t.type)}},Lr=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Fr(t.type)}},Rr=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let r=this.seq;for(let i=0,a=r.length;i!==a;++i){let a=r[i];a.setValue(e,t[a.id],n)}}},zr=/(\w+)(\])?(\[|\.)?/g;function Br(e,t){e.seq.push(t),e.map[t.id]=t}function Vr(e,t,n){let r=e.name,i=r.length;for(zr.lastIndex=0;;){let a=zr.exec(r),o=zr.lastIndex,s=a[1],c=a[2]===`]`,l=a[3];if(c&&(s|=0),l===void 0||l===`[`&&o+2===i){Br(n,l===void 0?new Ir(s,e,t):new Lr(s,e,t));break}{let e=n.map[s];e===void 0&&(e=new Rr(s),Br(n,e)),n=e}}}var Hr=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let r=0;r<n;++r){let n=e.getActiveUniform(t,r);Vr(n,e.getUniformLocation(t,n.name),this)}let r=[],i=[];for(let t of this.seq)t.type===e.SAMPLER_2D_SHADOW||t.type===e.SAMPLER_CUBE_SHADOW||t.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(t):i.push(t);r.length>0&&(this.seq=r.concat(i))}setValue(e,t,n,r){let i=this.map[t];i!==void 0&&i.setValue(e,n,r)}setOptional(e,t,n){let r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let i=0,a=t.length;i!==a;++i){let a=t[i],o=n[a.id];o.needsUpdate!==!1&&a.setValue(e,o.value,r)}}static seqWithValue(e,t){let n=[];for(let r=0,i=e.length;r!==i;++r){let i=e[r];i.id in t&&n.push(i)}return n}};function Ur(e,t,n){let r=e.createShader(t);return e.shaderSource(r,n),e.compileShader(r),r}var Wr=37297,Gr=0;function Kr(e,t){let n=e.split(`
`),r=[],i=Math.max(t-6,0),a=Math.min(t+6,n.length);for(let e=i;e<a;e++){let i=e+1;r.push(`${i===t?`>`:` `} ${i}: ${n[e]}`)}return r.join(`
`)}var qr=new rt;function Jr(e){u._getMatrix(qr,u.workingColorSpace,e);let t=`mat3( ${qr.elements.map(e=>e.toFixed(4))} )`;switch(u.getTransfer(e)){case g:return[t,`LinearTransferOETF`];case pt:return[t,`sRGBTransferOETF`];default:return Fe(`WebGLProgram: Unsupported color space: `,e),[t,`LinearTransferOETF`]}}function Yr(e,t,n){let r=e.getShaderParameter(t,e.COMPILE_STATUS),i=(e.getShaderInfoLog(t)||``).trim();if(r&&i===``)return``;let a=/ERROR: 0:(\d+)/.exec(i);if(a){let r=parseInt(a[1]);return n.toUpperCase()+`

`+i+`

`+Kr(e.getShaderSource(t),r)}return i}function Xr(e,t){let n=Jr(t);return[`vec4 ${e}( vec4 value ) {`,`	return ${n[1]}( vec4( ${n[0]} * value.rgb, value.a ) );`,`}`].join(`
`)}var Zr={1:`Linear`,2:`Reinhard`,3:`Cineon`,4:`ACESFilmic`,6:`AgX`,7:`Neutral`,5:`Custom`};function Qr(e,t){let n=Zr[t];return n===void 0?(Fe(`WebGLProgram: Unsupported toneMapping:`,t),`vec3 `+e+`( vec3 color ) { return LinearToneMapping( color ); }`):`vec3 `+e+`( vec3 color ) { return `+n+`ToneMapping( color ); }`}var $r=new v;function ei(){return u.getLuminanceCoefficients($r),[`float luminance( const in vec3 rgb ) {`,`	const vec3 weights = vec3( ${$r.x.toFixed(4)}, ${$r.y.toFixed(4)}, ${$r.z.toFixed(4)} );`,`	return dot( weights, rgb );`,`}`].join(`
`)}function ti(e){return[e.extensionClipCullDistance?`#extension GL_ANGLE_clip_cull_distance : require`:``,e.extensionMultiDraw?`#extension GL_ANGLE_multi_draw : require`:``].filter(ii).join(`
`)}function ni(e){let t=[];for(let n in e){let r=e[n];r!==!1&&t.push(`#define `+n+` `+r)}return t.join(`
`)}function ri(e,t){let n={},r=e.getProgramParameter(t,e.ACTIVE_ATTRIBUTES);for(let i=0;i<r;i++){let r=e.getActiveAttrib(t,i),a=r.name,o=1;r.type===e.FLOAT_MAT2&&(o=2),r.type===e.FLOAT_MAT3&&(o=3),r.type===e.FLOAT_MAT4&&(o=4),n[a]={type:r.type,location:e.getAttribLocation(t,a),locationSize:o}}return n}function ii(e){return e!==``}function ai(e,t){let n=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return e.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,n).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,t.numLightProbeGrids)}function oi(e,t){return e.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var si=/^[ \t]*#include +<([\w\d./]+)>/gm;function ci(e){return e.replace(si,li)}function li(e,t){let n=Zt[t];if(n===void 0)throw Error(`THREE.WebGLProgram: Can not resolve #include <`+t+`>`);return ci(n)}var ui=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function di(e){return e.replace(ui,fi)}function fi(e,t,n,r){let i=``;for(let e=parseInt(t);e<parseInt(n);e++)i+=r.replace(/\[\s*i\s*\]/g,`[ `+e+` ]`).replace(/UNROLLED_LOOP_INDEX/g,e);return i}function pi(e){let t=`precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;return e.precision===`highp`?t+=`
#define HIGH_PRECISION`:e.precision===`mediump`?t+=`
#define MEDIUM_PRECISION`:e.precision===`lowp`&&(t+=`
#define LOW_PRECISION`),t}var mi={1:`SHADOWMAP_TYPE_PCF`,3:`SHADOWMAP_TYPE_VSM`};function hi(e){return mi[e.shadowMapType]||`SHADOWMAP_TYPE_BASIC`}var gi={302:`ENVMAP_MODE_REFRACTION`};function _i(e){return e.envMap===!1?`ENVMAP_MODE_REFLECTION`:gi[e.envMapMode]||`ENVMAP_MODE_REFLECTION`}var vi={0:`ENVMAP_BLENDING_MULTIPLY`,1:`ENVMAP_BLENDING_MIX`,2:`ENVMAP_BLENDING_ADD`};function yi(e){return e.envMap===!1?`ENVMAP_BLENDING_NONE`:vi[e.combine]||`ENVMAP_BLENDING_NONE`}function bi(e,t,n,r){let i=e.getContext(),a=n.defines,o=n.vertexShader,s=n.fragmentShader,c=hi(n),l=n.envMapPMREM===!0?`ENVMAP_TYPE_PMREM`:`ENVMAP_TYPE_CUBE`,u=_i(n),d=yi(n),f=ti(n),p=ni(a),m=i.createProgram(),h,g,_=n.glslVersion?`#version `+n.glslVersion+`
`:``;n.isRawShaderMaterial?(h=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(ii).join(`
`),h.length>0&&(h+=`
`),g=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(ii).join(`
`),g.length>0&&(g+=`
`)):(h=[pi(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.extensionClipCullDistance?`#define USE_CLIP_DISTANCE`:``,n.batching?`#define USE_BATCHING`:``,n.batchingColor?`#define USE_BATCHING_COLOR`:``,n.instancing?`#define USE_INSTANCING`:``,n.instancingColor?`#define USE_INSTANCING_COLOR`:``,n.instancingMorph?`#define USE_INSTANCING_MORPH`:``,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.map?`#define USE_MAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+u:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.displacementMap?`#define USE_DISPLACEMENTMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.mapUv?`#define MAP_UV `+n.mapUv:``,n.alphaMapUv?`#define ALPHAMAP_UV `+n.alphaMapUv:``,n.lightMapUv?`#define LIGHTMAP_UV `+n.lightMapUv:``,n.aoMapUv?`#define AOMAP_UV `+n.aoMapUv:``,n.emissiveMapUv?`#define EMISSIVEMAP_UV `+n.emissiveMapUv:``,n.bumpMapUv?`#define BUMPMAP_UV `+n.bumpMapUv:``,n.normalMapUv?`#define NORMALMAP_UV `+n.normalMapUv:``,n.displacementMapUv?`#define DISPLACEMENTMAP_UV `+n.displacementMapUv:``,n.metalnessMapUv?`#define METALNESSMAP_UV `+n.metalnessMapUv:``,n.roughnessMapUv?`#define ROUGHNESSMAP_UV `+n.roughnessMapUv:``,n.anisotropyMapUv?`#define ANISOTROPYMAP_UV `+n.anisotropyMapUv:``,n.clearcoatMapUv?`#define CLEARCOATMAP_UV `+n.clearcoatMapUv:``,n.clearcoatNormalMapUv?`#define CLEARCOAT_NORMALMAP_UV `+n.clearcoatNormalMapUv:``,n.clearcoatRoughnessMapUv?`#define CLEARCOAT_ROUGHNESSMAP_UV `+n.clearcoatRoughnessMapUv:``,n.diffuseRoughnessMapUv?`#define DIFFUSE_ROUGHNESSMAP_UV `+n.diffuseRoughnessMapUv:``,n.iridescenceMapUv?`#define IRIDESCENCEMAP_UV `+n.iridescenceMapUv:``,n.iridescenceThicknessMapUv?`#define IRIDESCENCE_THICKNESSMAP_UV `+n.iridescenceThicknessMapUv:``,n.sheenColorMapUv?`#define SHEEN_COLORMAP_UV `+n.sheenColorMapUv:``,n.sheenRoughnessMapUv?`#define SHEEN_ROUGHNESSMAP_UV `+n.sheenRoughnessMapUv:``,n.specularMapUv?`#define SPECULARMAP_UV `+n.specularMapUv:``,n.specularColorMapUv?`#define SPECULAR_COLORMAP_UV `+n.specularColorMapUv:``,n.specularIntensityMapUv?`#define SPECULAR_INTENSITYMAP_UV `+n.specularIntensityMapUv:``,n.transmissionMapUv?`#define TRANSMISSIONMAP_UV `+n.transmissionMapUv:``,n.thicknessMapUv?`#define THICKNESSMAP_UV `+n.thicknessMapUv:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexNormals?`#define HAS_NORMAL`:``,n.vertexColors?`#define USE_COLOR`:``,n.vertexAlphas?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.flatShading?`#define FLAT_SHADED`:``,n.skinning?`#define USE_SKINNING`:``,n.morphTargets?`#define USE_MORPHTARGETS`:``,n.morphNormals&&n.flatShading===!1?`#define USE_MORPHNORMALS`:``,n.morphColors?`#define USE_MORPHCOLORS`:``,n.morphTargetsCount>0?`#define MORPHTARGETS_TEXTURE_STRIDE `+n.morphTextureStride:``,n.morphTargetsCount>0?`#define MORPHTARGETS_COUNT `+n.morphTargetsCount:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.sizeAttenuation?`#define USE_SIZEATTENUATION`:``,n.numLightProbes>0?`#define USE_LIGHT_PROBES`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 modelMatrix;`,`uniform mat4 modelViewMatrix;`,`uniform mat4 projectionMatrix;`,`uniform mat4 viewMatrix;`,`uniform mat3 normalMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,`#ifdef USE_INSTANCING`,`	attribute mat4 instanceMatrix;`,`#endif`,`#ifdef USE_INSTANCING_COLOR`,`	attribute vec3 instanceColor;`,`#endif`,`#ifdef USE_INSTANCING_MORPH`,`	uniform sampler2D morphTexture;`,`#endif`,`attribute vec3 position;`,`attribute vec3 normal;`,`attribute vec2 uv;`,`#ifdef USE_UV1`,`	attribute vec2 uv1;`,`#endif`,`#ifdef USE_UV2`,`	attribute vec2 uv2;`,`#endif`,`#ifdef USE_UV3`,`	attribute vec2 uv3;`,`#endif`,`#ifdef USE_TANGENT`,`	attribute vec4 tangent;`,`#endif`,`#if defined( USE_COLOR_ALPHA )`,`	attribute vec4 color;`,`#elif defined( USE_COLOR )`,`	attribute vec3 color;`,`#endif`,`#ifdef USE_SKINNING`,`	attribute vec4 skinIndex;`,`	attribute vec4 skinWeight;`,`#endif`,`
`].filter(ii).join(`
`),g=[pi(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.alphaToCoverage?`#define ALPHA_TO_COVERAGE`:``,n.map?`#define USE_MAP`:``,n.matcap?`#define USE_MATCAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+l:``,n.envMap?`#define `+u:``,n.envMap?`#define `+d:``,n.envMapPMREM?`#define ENVMAP_MAX_LOD `+n.envMapMaxLod+`.0`:``,n.envMapPMREM?`#define ENVMAP_SIZE `+n.envMapSize+`.0`:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.packedNormalMap?`#define USE_PACKED_NORMALMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoat?`#define USE_CLEARCOAT`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughness?`#define USE_DIFFUSE_ROUGHNESS`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.dispersion?`#define USE_DISPERSION`:``,n.retroreflection?`#define USE_RETROREFLECTION`:``,n.iridescence?`#define USE_IRIDESCENCE`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaTest?`#define USE_ALPHATEST`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.sheen?`#define USE_SHEEN`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexColors||n.instancingColor?`#define USE_COLOR`:``,n.vertexAlphas||n.batchingColor?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.gradientMap?`#define USE_GRADIENTMAP`:``,n.flatShading?`#define FLAT_SHADED`:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.premultipliedAlpha?`#define PREMULTIPLIED_ALPHA`:``,n.numLightProbes>0?`#define USE_LIGHT_PROBES`:``,n.decodeVideoTexture?`#define DECODE_VIDEO_TEXTURE`:``,n.decodeVideoTextureEmissive?`#define DECODE_VIDEO_TEXTURE_EMISSIVE`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 viewMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,n.toneMapping===0?``:`#define TONE_MAPPING`,n.toneMapping===0?``:Zt.tonemapping_pars_fragment,n.toneMapping===0?``:Qr(`toneMapping`,n.toneMapping),n.dithering?`#define DITHERING`:``,n.opaque?`#define OPAQUE`:``,Zt.colorspace_pars_fragment,Xr(`linearToOutputTexel`,n.outputColorSpace),ei(),n.useDepthPacking?`#define DEPTH_PACKING `+n.depthPacking:``,`
`].filter(ii).join(`
`)),o=ci(o),o=ai(o,n),o=oi(o,n),s=ci(s),s=ai(s,n),s=oi(s,n),o=di(o),s=di(s),n.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,h=[f,`#define attribute in`,`#define varying out`,`#define texture2D texture`].join(`
`)+`
`+h,g=[`#define varying in`,n.glslVersion===`300 es`?``:`layout(location = 0) out highp vec4 pc_fragColor;`,n.glslVersion===`300 es`?``:`#define gl_FragColor pc_fragColor`,`#define gl_FragDepthEXT gl_FragDepth`,`#define texture2D texture`,`#define textureCube texture`,`#define texture2DProj textureProj`,`#define texture2DLodEXT textureLod`,`#define texture2DProjLodEXT textureProjLod`,`#define textureCubeLodEXT textureLod`,`#define texture2DGradEXT textureGrad`,`#define texture2DProjGradEXT textureProjGrad`,`#define textureCubeGradEXT textureGrad`].join(`
`)+`
`+g);let v=_+h+o,y=_+g+s,b=Ur(i,i.VERTEX_SHADER,v),x=Ur(i,i.FRAGMENT_SHADER,y);i.attachShader(m,b),i.attachShader(m,x),n.index0AttributeName===void 0?n.hasPositionAttribute===!0&&i.bindAttribLocation(m,0,`position`):i.bindAttribLocation(m,0,n.index0AttributeName),i.linkProgram(m);function S(t){if(e.debug.checkShaderErrors){let n=i.getProgramInfoLog(m)||``,r=i.getShaderInfoLog(b)||``,a=i.getShaderInfoLog(x)||``,o=n.trim(),s=r.trim(),c=a.trim(),l=!0,u=!0;if(i.getProgramParameter(m,i.LINK_STATUS)===!1){if(l=!1,typeof e.debug.onShaderError==`function`)e.debug.onShaderError(i,m,b,x);else{let e=Yr(i,b,`vertex`),n=Yr(i,x,`fragment`);Te(`WebGLProgram: Shader Error `+i.getError()+` - VALIDATE_STATUS `+i.getProgramParameter(m,i.VALIDATE_STATUS)+`

Material Name: `+t.name+`
Material Type: `+t.type+`

Program Info Log: `+o+`
`+e+`
`+n)}}else o===``?(s===``||c===``)&&(u=!1):Fe(`WebGLProgram: Program Info Log:`,o);u&&(t.diagnostics={runnable:l,programLog:o,vertexShader:{log:s,prefix:h},fragmentShader:{log:c,prefix:g}})}i.deleteShader(b),i.deleteShader(x),C=new Hr(i,m),w=ri(i,m)}let C;this.getUniforms=function(){return C===void 0&&S(this),C};let w;this.getAttributes=function(){return w===void 0&&S(this),w};let T=n.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return T===!1&&(T=i.getProgramParameter(m,Wr)),T},this.destroy=function(){r.releaseStatesOfProgram(this),i.deleteProgram(m),this.program=void 0},this.type=n.shaderType,this.name=n.shaderName,this.id=Gr++,this.cacheKey=t,this.usedTimes=1,this.program=m,this.vertexShader=b,this.fragmentShader=x,this}var xi=0,Si=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(n)===!1&&(r.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let e of t)e.usedTimes--,e.usedTimes===0&&this.shaderCache.delete(e.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new Ci(e),t.set(e,n)),n}},Ci=class{constructor(e){this.id=xi++,this.code=e,this.usedTimes=0}};function wi(e){return e===1030||e===37490||e===36285}function Ti(e,t,n,r,i,a){let o=new $e,s=new Si,c=new Set,l=[],d=new Map,f=r.logarithmicDepthBuffer,p={MeshDepthMaterial:`depth`,MeshDistanceMaterial:`distance`,MeshNormalMaterial:`normal`,MeshBasicMaterial:`basic`,MeshLambertMaterial:`lambert`,MeshPhongMaterial:`phong`,MeshToonMaterial:`toon`,MeshStandardMaterial:`physical`,MeshPhysicalMaterial:`physical`,MeshMatcapMaterial:`matcap`,LineBasicMaterial:`basic`,LineDashedMaterial:`dashed`,PointsMaterial:`points`,ShadowMaterial:`shadow`,SpriteMaterial:`sprite`};function m(e){return c.add(e),e===0?`uv`:`uv${e}`}function h(i,o,l,d,h,g){let _=d.fog,v=h.geometry,y=i.isMeshStandardMaterial||i.isMeshLambertMaterial||i.isMeshPhongMaterial?d.environment:null,b=i.isMeshStandardMaterial||i.isMeshLambertMaterial&&!i.envMap||i.isMeshPhongMaterial&&!i.envMap,x=t.get(i.envMap||y,b),S=p[i.type],C=r.precision;i.precision!==null&&(C=r.getMaxPrecision(i.precision),C!==i.precision&&Fe(`WebGLProgram.getParameters:`,i.precision,`not supported, using`,C,`instead.`));let w=v.morphAttributes.position||v.morphAttributes.normal||v.morphAttributes.color,T=w===void 0?0:w.length,E=0;v.morphAttributes.position!==void 0&&(E=1),v.morphAttributes.normal!==void 0&&(E=2),v.morphAttributes.color!==void 0&&(E=3);let D,O,k,A;if(S){let e=Qt[S];D=e.vertexShader,O=e.fragmentShader}else{D=i.vertexShader,O=i.fragmentShader;let e=s.getVertexShaderStage(i),t=s.getFragmentShaderStage(i);s.update(i,e,t),k=e.id,A=t.id}let j=e.getRenderTarget(),M=e.state.buffers.depth.getReversed(),N=h.isInstancedMesh===!0,P=h.isBatchedMesh===!0,F=!!i.map,I=!!i.matcap,L=!!x,ee=L&&x.isPMREMTexture===!0,te=!!i.aoMap,R=!!i.lightMap,z=!!i.bumpMap&&i.wireframe===!1,B=!!i.normalMap,ne=!!i.displacementMap,V=!!i.emissiveMap,re=!!i.metalnessMap,ie=!!i.roughnessMap,ae=i.anisotropy>0,oe=i.clearcoat>0,H=i.diffuseRoughness>0,se=i.dispersion>0,ce=i.retroreflectivity>0,le=i.iridescence>0,ue=i.sheen>0,de=i.transmission>0,fe=ae&&!!i.anisotropyMap,U=oe&&!!i.clearcoatMap,pe=oe&&!!i.clearcoatNormalMap,me=oe&&!!i.clearcoatRoughnessMap,he=H&&!!i.diffuseRoughnessMap,ge=le&&!!i.iridescenceMap,_e=le&&!!i.iridescenceThicknessMap,ve=ue&&!!i.sheenColorMap,ye=ue&&!!i.sheenRoughnessMap,be=!!i.specularMap,xe=!!i.specularColorMap,Se=!!i.specularIntensityMap,Ce=de&&!!i.transmissionMap,we=de&&!!i.thicknessMap,Te=!!i.gradientMap,Ee=!!i.alphaMap,De=i.alphaTest>0,Oe=!!i.alphaHash,ke=!!i.extensions,Ae=0;i.toneMapped&&(j===null||j.isXRRenderTarget===!0)&&(Ae=e.toneMapping);let je=ee?x.isCompressedCubeTexture?x.image[0].mipmaps:x.mipmaps:null,Me={shaderID:S,shaderType:i.type,shaderName:i.name,vertexShader:D,fragmentShader:O,defines:i.defines,customVertexShaderID:k,customFragmentShaderID:A,isRawShaderMaterial:i.isRawShaderMaterial===!0,glslVersion:i.glslVersion,precision:C,batching:P,batchingColor:P&&h._colorsTexture!==null,instancing:N,instancingColor:N&&h.instanceColor!==null,instancingMorph:N&&h.morphTexture!==null,outputColorSpace:j===null?e.outputColorSpace:j.isXRRenderTarget===!0?j.texture.colorSpace:u.workingColorSpace,alphaToCoverage:!!i.alphaToCoverage,map:F,matcap:I,envMap:L,envMapMode:L&&x.mapping,envMapPMREM:ee,envMapMaxLod:ee?je.length-1:null,envMapSize:ee?je[0].width:null,aoMap:te,lightMap:R,bumpMap:z,normalMap:B,displacementMap:ne,emissiveMap:V,normalMapObjectSpace:B&&i.normalMapType===1,normalMapTangentSpace:B&&i.normalMapType===0,packedNormalMap:B&&i.normalMapType===0&&wi(i.normalMap.format),metalnessMap:re,roughnessMap:ie,anisotropy:ae,anisotropyMap:fe,clearcoat:oe,clearcoatMap:U,clearcoatNormalMap:pe,clearcoatRoughnessMap:me,diffuseRoughness:H,diffuseRoughnessMap:he,dispersion:se,retroreflection:ce,iridescence:le,iridescenceMap:ge,iridescenceThicknessMap:_e,sheen:ue,sheenColorMap:ve,sheenRoughnessMap:ye,specularMap:be,specularColorMap:xe,specularIntensityMap:Se,transmission:de,transmissionMap:Ce,thicknessMap:we,gradientMap:Te,opaque:i.transparent===!1&&i.blending===1&&i.alphaToCoverage===!1,alphaMap:Ee,alphaTest:De,alphaHash:Oe,combine:i.combine,mapUv:F&&m(i.map.channel),aoMapUv:te&&m(i.aoMap.channel),lightMapUv:R&&m(i.lightMap.channel),bumpMapUv:z&&m(i.bumpMap.channel),normalMapUv:B&&m(i.normalMap.channel),displacementMapUv:ne&&m(i.displacementMap.channel),emissiveMapUv:V&&m(i.emissiveMap.channel),metalnessMapUv:re&&m(i.metalnessMap.channel),roughnessMapUv:ie&&m(i.roughnessMap.channel),anisotropyMapUv:fe&&m(i.anisotropyMap.channel),clearcoatMapUv:U&&m(i.clearcoatMap.channel),clearcoatNormalMapUv:pe&&m(i.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:me&&m(i.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:he&&m(i.diffuseRoughnessMap.channel),iridescenceMapUv:ge&&m(i.iridescenceMap.channel),iridescenceThicknessMapUv:_e&&m(i.iridescenceThicknessMap.channel),sheenColorMapUv:ve&&m(i.sheenColorMap.channel),sheenRoughnessMapUv:ye&&m(i.sheenRoughnessMap.channel),specularMapUv:be&&m(i.specularMap.channel),specularColorMapUv:xe&&m(i.specularColorMap.channel),specularIntensityMapUv:Se&&m(i.specularIntensityMap.channel),transmissionMapUv:Ce&&m(i.transmissionMap.channel),thicknessMapUv:we&&m(i.thicknessMap.channel),alphaMapUv:Ee&&m(i.alphaMap.channel),vertexTangents:!!v.attributes.tangent&&(B||ae),vertexNormals:!!v.attributes.normal,vertexColors:i.vertexColors,vertexAlphas:i.vertexColors===!0&&!!v.attributes.color&&v.attributes.color.itemSize===4,pointsUvs:h.isPoints===!0&&!!v.attributes.uv&&(F||Ee),fog:!!_,useFog:i.fog===!0,fogExp2:!!_&&_.isFogExp2,flatShading:i.wireframe===!1&&(i.flatShading===!0||v.attributes.normal===void 0&&B===!1&&(i.isMeshLambertMaterial||i.isMeshPhongMaterial||i.isMeshStandardMaterial||i.isMeshPhysicalMaterial)),sizeAttenuation:i.sizeAttenuation===!0,logarithmicDepthBuffer:f,reversedDepthBuffer:M,skinning:h.isSkinnedMesh===!0,hasPositionAttribute:v.attributes.position!==void 0,morphTargets:v.morphAttributes.position!==void 0,morphNormals:v.morphAttributes.normal!==void 0,morphColors:v.morphAttributes.color!==void 0,morphTargetsCount:T,morphTextureStride:E,numSunLights:o.sun.length,numDirLights:o.directional.length,numPointLights:o.point.length,numSpotLights:o.spot.length,numSpotLightMaps:o.spotLightMap.length,numRectAreaLights:o.rectArea.length,numHemiLights:o.hemi.length,numSunLightShadows:o.sunShadowMap.length,numDirLightShadows:o.directionalShadowMap.length,numPointLightShadows:o.pointShadowMap.length,numSpotLightShadows:o.spotShadowMap.length,numSpotLightShadowsWithMaps:o.numSpotLightShadowsWithMaps,numLightProbes:o.numLightProbes,numLightProbeGrids:g.filter(e=>e.texture!==null).length,numClippingPlanes:a.numPlanes,numClipIntersection:a.numIntersection,dithering:i.dithering,shadowMapEnabled:e.shadowMap.enabled&&l.length>0,shadowMapType:e.shadowMap.type,toneMapping:Ae,decodeVideoTexture:F&&i.map.isVideoTexture===!0&&u.getTransfer(i.map.colorSpace)===`srgb`,decodeVideoTextureEmissive:V&&i.emissiveMap.isVideoTexture===!0&&u.getTransfer(i.emissiveMap.colorSpace)===`srgb`,premultipliedAlpha:i.premultipliedAlpha,doubleSided:i.side===2,flipSided:i.side===1,useDepthPacking:i.depthPacking>=0,depthPacking:i.depthPacking||0,index0AttributeName:i.index0AttributeName,extensionClipCullDistance:ke&&i.extensions.clipCullDistance===!0&&n.has(`WEBGL_clip_cull_distance`),extensionMultiDraw:(ke&&i.extensions.multiDraw===!0||P)&&n.has(`WEBGL_multi_draw`),rendererExtensionParallelShaderCompile:n.has(`KHR_parallel_shader_compile`),customProgramCacheKey:i.customProgramCacheKey()};return Me.vertexUv1s=c.has(1),Me.vertexUv2s=c.has(2),Me.vertexUv3s=c.has(3),c.clear(),Me}function g(t){let n=[];if(t.shaderID?n.push(t.shaderID):(n.push(t.customVertexShaderID),n.push(t.customFragmentShaderID)),t.defines!==void 0)for(let e in t.defines)n.push(e),n.push(t.defines[e]);return t.isRawShaderMaterial===!1&&(_(n,t),v(n,t),n.push(e.outputColorSpace)),n.push(t.customProgramCacheKey),n.join()}function _(e,t){e.push(t.precision),e.push(t.outputColorSpace),e.push(t.envMapMode),e.push(t.envMapPMREM),e.push(t.envMapMaxLod),e.push(t.envMapSize),e.push(t.mapUv),e.push(t.alphaMapUv),e.push(t.lightMapUv),e.push(t.aoMapUv),e.push(t.bumpMapUv),e.push(t.normalMapUv),e.push(t.displacementMapUv),e.push(t.emissiveMapUv),e.push(t.metalnessMapUv),e.push(t.roughnessMapUv),e.push(t.anisotropyMapUv),e.push(t.clearcoatMapUv),e.push(t.clearcoatNormalMapUv),e.push(t.clearcoatRoughnessMapUv),e.push(t.diffuseRoughnessMapUv),e.push(t.iridescenceMapUv),e.push(t.iridescenceThicknessMapUv),e.push(t.sheenColorMapUv),e.push(t.sheenRoughnessMapUv),e.push(t.specularMapUv),e.push(t.specularColorMapUv),e.push(t.specularIntensityMapUv),e.push(t.transmissionMapUv),e.push(t.thicknessMapUv),e.push(t.combine),e.push(t.fogExp2),e.push(t.sizeAttenuation),e.push(t.morphTargetsCount),e.push(t.numSunLights),e.push(t.numDirLights),e.push(t.numPointLights),e.push(t.numSpotLights),e.push(t.numSpotLightMaps),e.push(t.numHemiLights),e.push(t.numRectAreaLights),e.push(t.numSunLightShadows),e.push(t.numDirLightShadows),e.push(t.numPointLightShadows),e.push(t.numSpotLightShadows),e.push(t.numSpotLightShadowsWithMaps),e.push(t.numLightProbes),e.push(t.numLightProbeGrids),e.push(t.shadowMapType),e.push(t.toneMapping),e.push(t.numClippingPlanes),e.push(t.numClipIntersection),e.push(t.depthPacking)}function v(e,t){o.disableAll(),t.instancing&&o.enable(0),t.instancingColor&&o.enable(1),t.instancingMorph&&o.enable(2),t.matcap&&o.enable(3),t.envMap&&o.enable(4),t.normalMapObjectSpace&&o.enable(5),t.normalMapTangentSpace&&o.enable(6),t.clearcoat&&o.enable(7),t.iridescence&&o.enable(8),t.alphaTest&&o.enable(9),t.vertexColors&&o.enable(10),t.vertexAlphas&&o.enable(11),t.vertexUv1s&&o.enable(12),t.vertexUv2s&&o.enable(13),t.vertexUv3s&&o.enable(14),t.vertexTangents&&o.enable(15),t.anisotropy&&o.enable(16),t.alphaHash&&o.enable(17),t.batching&&o.enable(18),t.dispersion&&o.enable(19),t.retroreflection&&o.enable(24),t.diffuseRoughness&&o.enable(25),t.batchingColor&&o.enable(20),t.gradientMap&&o.enable(21),t.packedNormalMap&&o.enable(22),t.vertexNormals&&o.enable(23),e.push(o.mask),o.disableAll(),t.fog&&o.enable(0),t.useFog&&o.enable(1),t.flatShading&&o.enable(2),t.logarithmicDepthBuffer&&o.enable(3),t.reversedDepthBuffer&&o.enable(4),t.skinning&&o.enable(5),t.morphTargets&&o.enable(6),t.morphNormals&&o.enable(7),t.morphColors&&o.enable(8),t.premultipliedAlpha&&o.enable(9),t.shadowMapEnabled&&o.enable(10),t.doubleSided&&o.enable(11),t.flipSided&&o.enable(12),t.useDepthPacking&&o.enable(13),t.dithering&&o.enable(14),t.transmission&&o.enable(15),t.sheen&&o.enable(16),t.opaque&&o.enable(17),t.pointsUvs&&o.enable(18),t.decodeVideoTexture&&o.enable(19),t.decodeVideoTextureEmissive&&o.enable(20),t.alphaToCoverage&&o.enable(21),t.numLightProbeGrids>0&&o.enable(22),t.hasPositionAttribute&&o.enable(23),e.push(o.mask)}function y(e){let t=p[e.type],n;if(t){let e=Qt[t];n=me.clone(e.uniforms)}else n=e.uniforms;return n}function b(t,n){let r=d.get(n);return r===void 0?(r=new bi(e,n,t,i),l.push(r),d.set(n,r)):++r.usedTimes,r}function x(e){if(--e.usedTimes===0){let t=l.indexOf(e);l[t]=l[l.length-1],l.pop(),d.delete(e.cacheKey),e.destroy()}}function S(e){s.remove(e)}function C(){s.dispose()}return{getParameters:h,getProgramCacheKey:g,getUniforms:y,acquireProgram:b,releaseProgram:x,releaseShaderCache:S,programs:l,dispose:C}}function Ei(){let e=new WeakMap;function t(t){return e.has(t)}function n(t){let n=e.get(t);return n===void 0&&(n={},e.set(t,n)),n}function r(t){e.delete(t)}function i(t,n,r){e.get(t)[n]=r}function a(){e=new WeakMap}return{has:t,get:n,remove:r,update:i,dispose:a}}function Di(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.material.id===t.material.id?e.materialVariant===t.materialVariant?e.z===t.z?e.id-t.id:e.z-t.z:e.materialVariant-t.materialVariant:e.material.id-t.material.id:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function Oi(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.z===t.z?e.id-t.id:t.z-e.z:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function ki(){let e=[],t=0,n=[],r=[],i=[];function a(){t=0,n.length=0,r.length=0,i.length=0}function o(e){let t=0;return e.isInstancedMesh&&(t+=2),e.isSkinnedMesh&&(t+=1),t}function s(n,r,i,a,s,c){let l=e[t];return l===void 0?(l={id:n.id,object:n,geometry:r,material:i,materialVariant:o(n),groupOrder:a,renderOrder:n.renderOrder,z:s,group:c},e[t]=l):(l.id=n.id,l.object=n,l.geometry=r,l.material=i,l.materialVariant=o(n),l.groupOrder=a,l.renderOrder=n.renderOrder,l.z=s,l.group=c),t++,l}function c(e,t,a,o,c,l,u){u.reversedDepth===!0&&(c=-c);let d=s(e,t,a,o,c,l);a.transmission>0?r.push(d):a.transparent===!0?i.push(d):n.push(d)}function l(e,t,a,o,c,l){let u=s(e,t,a,o,c,l);a.transmission>0?r.unshift(u):a.transparent===!0?i.unshift(u):n.unshift(u)}function u(e,t){n.length>1&&n.sort(e||Di),r.length>1&&r.sort(t||Oi),i.length>1&&i.sort(t||Oi)}function d(){for(let n=t,r=e.length;n<r;n++){let t=e[n];if(t.id===null)break;t.id=null,t.object=null,t.geometry=null,t.material=null,t.group=null}}return{opaque:n,transmissive:r,transparent:i,init:a,push:c,unshift:l,finish:d,sort:u}}function Ai(){let e=new WeakMap;function t(t,n){let r=e.get(t),i;return r===void 0?(i=new ki,e.set(t,[i])):n>=r.length?(i=new ki,r.push(i)):i=r[n],i}function n(){e=new WeakMap}return{get:t,dispose:n}}function ji(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:n={direction:new v,color:new U};break;case`SpotLight`:n={position:new v,direction:new v,color:new U,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case`PointLight`:n={position:new v,color:new U,distance:0,decay:0};break;case`HemisphereLight`:n={direction:new v,skyColor:new U,groundColor:new U};break;case`RectAreaLight`:n={color:new U,position:new v,halfWidth:new v,halfHeight:new v}}return e[t.id]=n,n}}}function Mi(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:case`SpotLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new H};break;case`PointLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new H,shadowCameraNear:1,shadowCameraFar:1e3}}return e[t.id]=n,n}}}var Ni=0;function Pi(e,t){return(t.castShadow?2:0)-(e.castShadow?2:0)+ +!!t.map-!!e.map}function Fi(e){let t=new ji,n=Mi(),r={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let e=0;e<9;e++)r.probe.push(new v);let i=new v,a=new z,o=new z;function s(i){let a=0,o=0,s=0;for(let e=0;e<9;e++)r.probe[e].set(0,0,0);let c=0,l=0,u=0,d=0,f=0,p=0,m=0,h=0,g=0,_=0,v=0,y=0,b=0,x=0;i.sort(Pi);for(let e=0,S=i.length;e<S;e++){let S=i[e],C=S.color,w=S.intensity,T=S.distance,E=null;if(S.shadow&&S.shadow.map&&(E=S.shadow.map.texture.format===1030?S.shadow.map.texture:S.shadow.map.depthTexture||S.shadow.map.texture),S.isAmbientLight)a+=C.r*w,o+=C.g*w,s+=C.b*w;else if(S.isLightProbe){for(let e=0;e<9;e++)r.probe[e].addScaledVector(S.sh.coefficients[e],w);x++}else if(S.isSunLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize.copy(e.mapSize).multiply(e.getFrameExtents()),r.sunShadow[l]=t,r.sunShadowMap[l]=E;let i=e.getViewportCount();for(let t=0;t<i;t++)r.sunShadowMatrix[u+t]=e.getMatrix(t),r.sunShadowCascade[u+t]=e._cascadeData[t];u+=i,l++}r.sun[c]=e,c++}else if(S.isDirectionalLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,r.directionalShadow[d]=t,r.directionalShadowMap[d]=E,r.directionalShadowMatrix[d]=S.shadow.matrix,g++}r.directional[d]=e,d++}else if(S.isSpotLight){let e=t.get(S);e.position.setFromMatrixPosition(S.matrixWorld),e.color.copy(C).multiplyScalar(w),e.distance=T,e.coneCos=Math.cos(S.angle),e.penumbraCos=Math.cos(S.angle*(1-S.penumbra)),e.decay=S.decay,r.spot[p]=e;let i=S.shadow;if(S.map&&(r.spotLightMap[y]=S.map,y++,i.updateMatrices(S),S.castShadow&&b++),r.spotLightMatrix[p]=i.matrix,S.castShadow){let e=n.get(S);e.shadowIntensity=i.intensity,e.shadowBias=i.bias,e.shadowNormalBias=i.normalBias,e.shadowRadius=i.radius,e.shadowMapSize=i.mapSize,r.spotShadow[p]=e,r.spotShadowMap[p]=E,v++}p++}else if(S.isRectAreaLight){let e=t.get(S);e.color.copy(C).multiplyScalar(w),e.halfWidth.set(S.width*.5,0,0),e.halfHeight.set(0,S.height*.5,0),r.rectArea[m]=e,m++}else if(S.isPointLight){let e=t.get(S);if(e.color.copy(S.color).multiplyScalar(S.intensity),e.distance=S.distance,e.decay=S.decay,S.castShadow){let e=S.shadow,t=n.get(S);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,t.shadowCameraNear=e.camera.near,t.shadowCameraFar=e.camera.far,r.pointShadow[f]=t,r.pointShadowMap[f]=E,r.pointShadowMatrix[f]=S.shadow.matrix,_++}r.point[f]=e,f++}else if(S.isHemisphereLight){let e=t.get(S);e.skyColor.copy(S.color).multiplyScalar(w),e.groundColor.copy(S.groundColor).multiplyScalar(w),r.hemi[h]=e,h++}}m>0&&(e.has(`OES_texture_float_linear`)===!0?(r.rectAreaLTC1=Y.LTC_FLOAT_1,r.rectAreaLTC2=Y.LTC_FLOAT_2):(r.rectAreaLTC1=Y.LTC_HALF_1,r.rectAreaLTC2=Y.LTC_HALF_2)),r.ambient[0]=a,r.ambient[1]=o,r.ambient[2]=s;let S=r.hash;(S.sunLength!==c||S.directionalLength!==d||S.pointLength!==f||S.spotLength!==p||S.rectAreaLength!==m||S.hemiLength!==h||S.numSunShadows!==l||S.numDirectionalShadows!==g||S.numPointShadows!==_||S.numSpotShadows!==v||S.numSpotMaps!==y||S.numLightProbes!==x)&&(r.sun.length=c,r.directional.length=d,r.spot.length=p,r.rectArea.length=m,r.point.length=f,r.hemi.length=h,r.sunShadow.length=l,r.sunShadowMap.length=l,r.sunShadowMatrix.length=u,r.sunShadowCascade.length=u,r.directionalShadow.length=g,r.directionalShadowMap.length=g,r.directionalShadowMatrix.length=g,r.pointShadow.length=_,r.pointShadowMap.length=_,r.pointShadowMatrix.length=_,r.spotShadow.length=v,r.spotShadowMap.length=v,r.spotLightMatrix.length=v+y-b,r.spotLightMap.length=y,r.numSpotLightShadowsWithMaps=b,r.numLightProbes=x,S.sunLength=c,S.directionalLength=d,S.pointLength=f,S.spotLength=p,S.rectAreaLength=m,S.hemiLength=h,S.numSunShadows=l,S.numDirectionalShadows=g,S.numPointShadows=_,S.numSpotShadows=v,S.numSpotMaps=y,S.numLightProbes=x,r.version=Ni++)}function c(e,t){let n=0,s=0,c=0,l=0,u=0,d=0,f=t.matrixWorldInverse;for(let t=0,p=e.length;t<p;t++){let p=e[t];if(p.isSunLight){let e=r.sun[n];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),n++}else if(p.isDirectionalLight){let e=r.directional[s];e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),s++}else if(p.isSpotLight){let e=r.spot[l];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),l++}else if(p.isRectAreaLight){let e=r.rectArea[u];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),o.identity(),a.copy(p.matrixWorld),a.premultiply(f),o.extractRotation(a),e.halfWidth.set(p.width*.5,0,0),e.halfHeight.set(0,p.height*.5,0),e.halfWidth.applyMatrix4(o),e.halfHeight.applyMatrix4(o),u++}else if(p.isPointLight){let e=r.point[c];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),c++}else if(p.isHemisphereLight){let e=r.hemi[d];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),d++}}}return{setup:s,setupView:c,state:r}}function Ii(e){let t=new Fi(e),n=[],r=[],i=[];function a(e){u.camera=e,n.length=0,r.length=0,i.length=0}function o(e){e.isLightProbeGrid?i.push(e):n.push(e)}function s(e){r.push(e)}function c(){t.setup(n),i.sort((e,t)=>e.priority-t.priority||e.id-t.id)}function l(e){t.setupView(n,e)}let u={lightsArray:n,shadowsArray:r,lightProbeGridArray:i,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:a,state:u,setupLights:c,setupLightsView:l,pushLight:o,pushShadow:s}}function Li(e){let t=new WeakMap;function n(n,r=0){let i=t.get(n),a;return i===void 0?(a=new Ii(e),t.set(n,[a])):r>=i.length?(a=new Ii(e),i.push(a)):a=i[r],a}function r(){t=new WeakMap}return{get:n,dispose:r}}var Ri=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,zi=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,Bi=[new v(1,0,0),new v(-1,0,0),new v(0,1,0),new v(0,-1,0),new v(0,0,1),new v(0,0,-1)],Vi=[new v(0,-1,0),new v(0,-1,0),new v(0,0,1),new v(0,0,-1),new v(0,-1,0),new v(0,-1,0)],Hi=new z,Ui=new v,Wi=new v;function Gi(e,t,n){let r=new De,a=new H,o=new H,c=new E,l=new y,u=new D,d={},f=n.maxTextureSize,p={0:1,1:0,2:2},m=new et({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new H},radius:{value:4}},vertexShader:Ri,fragmentShader:zi}),h=m.clone();h.defines.HORIZONTAL_PASS=1;let g=new ut;g.setAttribute(`position`,new ht(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let _=new V(g,m),v=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=1;let b=this.type;this.render=function(t,n,l){if(v.enabled===!1||v.autoUpdate===!1&&v.needsUpdate===!1||t.length===0)return;this.type===2&&(Fe(`WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.`),this.type=1);let u=e.getRenderTarget(),d=e.getActiveCubeFace(),p=e.getActiveMipmapLevel(),m=e.state;m.setBlending(0),m.buffers.depth.getReversed()===!0?m.buffers.color.setClear(0,0,0,0):m.buffers.color.setClear(1,1,1,1),m.buffers.depth.setTest(!0),m.setScissorTest(!1);let h=b!==this.type;h&&n.traverse(function(e){e.material&&(Array.isArray(e.material)?e.material.forEach(e=>e.needsUpdate=!0):e.material.needsUpdate=!0)});for(let u=0,d=t.length;u<d;u++){let d=t[u],p=d.shadow;if(p===void 0){Fe(`WebGLShadowMap:`,d,`has no shadow.`);continue}if(p.autoUpdate===!1&&p.needsUpdate===!1)continue;a.copy(p.mapSize);let g=p.getFrameExtents();a.multiply(g),o.copy(p.mapSize),(a.x>f||a.y>f)&&(a.x>f&&(o.x=Math.floor(f/g.x),a.x=o.x*g.x,p.mapSize.x=o.x),a.y>f&&(o.y=Math.floor(f/g.y),a.y=o.y*g.y,p.mapSize.y=o.y));let _=e.state.buffers.depth.getReversed();if(p.camera._reversedDepth=_,p.map===null||h===!0){if(p.map!==null&&(p.map.depthTexture!==null&&(p.map.depthTexture.dispose(),p.map.depthTexture=null),p.map.dispose()),this.type===3){if(d.isPointLight){Fe(`WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.`);continue}p.map=new Wt(a.x,a.y,{format:s,type:Je,minFilter:pe,magFilter:pe,generateMipmaps:!1}),p.map.texture.name=d.name+`.shadowMap`,p.map.depthTexture=new Ut(a.x,a.y,O),p.map.depthTexture.name=d.name+`.shadowMapDepth`,p.map.depthTexture.format=I,p.map.depthTexture.compareFunction=null,p.map.depthTexture.minFilter=Ce,p.map.depthTexture.magFilter=Ce}else d.isPointLight?(p.map=new cn(a.x),p.map.depthTexture=new it(a.x,i)):(p.map=new Wt(a.x,a.y),p.map.depthTexture=new Ut(a.x,a.y,i)),p.map.depthTexture.name=d.name+`.shadowMap`,p.map.depthTexture.format=I,this.type===1?(p.map.depthTexture.compareFunction=_?518:515,p.map.depthTexture.minFilter=pe,p.map.depthTexture.magFilter=pe):(p.map.depthTexture.compareFunction=null,p.map.depthTexture.minFilter=Ce,p.map.depthTexture.magFilter=Ce);p.camera.updateProjectionMatrix()}p.map.isWebGLCubeRenderTarget!==!0&&(p.map.width!==a.x||p.map.height!==a.y)&&p.map.setSize(a.x,a.y);let v=p.map.isWebGLCubeRenderTarget?6:p.getViewportCount();d.isPointLight!==!0&&p.updateMatrices(d,l);let y=p.camera.layers.mask&0xfffffffe?p.camera.layers:l.layers;for(let t=0;t<v;t++){let i=p.getCamera(t);if(d.isPointLight){let e=p.camera,n=p.matrix,r=d.distance||e.far;r!==e.far&&(e.far=r,e.updateProjectionMatrix()),Ui.setFromMatrixPosition(d.matrixWorld),e.position.copy(Ui),Wi.copy(e.position),Wi.add(Bi[t]),e.up.copy(Vi[t]),e.lookAt(Wi),e.updateMatrixWorld(),n.makeTranslation(-Ui.x,-Ui.y,-Ui.z),Hi.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),p._frustum.setFromProjectionMatrix(Hi,e.coordinateSystem,e.reversedDepth)}if(p.map.isWebGLCubeRenderTarget)e.setRenderTarget(p.map,t),e.clear();else{t===0&&(e.setRenderTarget(p.map),e.clear());let n=p.getViewport(t);c.set(o.x*n.x,o.y*n.y,o.x*n.z,o.y*n.w),m.viewport(c)}r=p.getFrustum(t),C(n,l,i,d,y,this.type)}p.isPointLightShadow!==!0&&this.type===3&&x(p,l),p.needsUpdate=!1}b=this.type,v.needsUpdate=!1,e.setRenderTarget(u,d,p)};function x(n,r){let i=t.update(_);m.defines.VSM_SAMPLES!==n.blurSamples&&(m.defines.VSM_SAMPLES=n.blurSamples,h.defines.VSM_SAMPLES=n.blurSamples,m.needsUpdate=!0,h.needsUpdate=!0),n.mapPass===null?n.mapPass=new Wt(a.x,a.y,{format:s,type:Je}):(n.mapPass.width!==n.map.width||n.mapPass.height!==n.map.height)&&n.mapPass.setSize(n.map.width,n.map.height),m.uniforms.shadow_pass.value=n.map.depthTexture,m.uniforms.resolution.value.set(n.map.width,n.map.height),m.uniforms.radius.value=n.radius,e.setRenderTarget(n.mapPass),e.clear(),e.renderBufferDirect(r,null,i,m,_,null),h.uniforms.shadow_pass.value=n.mapPass.texture,h.uniforms.resolution.value.set(n.map.width,n.map.height),h.uniforms.radius.value=n.radius,e.setRenderTarget(n.map),e.clear(),e.renderBufferDirect(r,null,i,h,_,null)}function S(t,n,r,i){let a=null,o=r.isPointLight===!0?t.customDistanceMaterial:t.customDepthMaterial;if(o!==void 0)a=o;else if(a=r.isPointLight===!0?u:l,e.localClippingEnabled&&n.clipShadows===!0&&Array.isArray(n.clippingPlanes)&&n.clippingPlanes.length!==0||n.displacementMap&&n.displacementScale!==0||n.alphaMap&&n.alphaTest>0||n.map&&n.alphaTest>0||n.alphaToCoverage===!0){let e=a.uuid,t=n.uuid,r=d[e];r===void 0&&(r={},d[e]=r);let i=r[t];i===void 0&&(i=a.clone(),r[t]=i,n.addEventListener(`dispose`,w)),a=i}if(a.visible=n.visible,a.wireframe=n.wireframe,i===3?a.side=n.shadowSide===null?n.side:n.shadowSide:a.side=n.shadowSide===null?p[n.side]:n.shadowSide,a.alphaMap=n.alphaMap,a.alphaTest=n.alphaToCoverage===!0?.5:n.alphaTest,a.map=n.map,a.clipShadows=n.clipShadows,a.clippingPlanes=n.clippingPlanes,a.clipIntersection=n.clipIntersection,a.displacementMap=n.displacementMap,a.displacementScale=n.displacementScale,a.displacementBias=n.displacementBias,a.wireframeLinewidth=n.wireframeLinewidth,a.linewidth=n.linewidth,r.isPointLight===!0&&a.isMeshDistanceMaterial===!0){let t=e.properties.get(a);t.light=r}return a}function C(n,i,a,o,s,c){if(n.visible===!1)return;if(n.layers.test(s)&&(n.isMesh||n.isLine||n.isPoints)&&(n.castShadow||n.receiveShadow&&c===3)&&(!n.frustumCulled||n.intersectsFrustum(r))){n.modelViewMatrix.multiplyMatrices(a.matrixWorldInverse,n.matrixWorld);let r=t.update(n),s=n.material;if(Array.isArray(s)){let t=r.groups;for(let l=0,u=t.length;l<u;l++){let u=t[l],d=s[u.materialIndex];if(d&&d.visible){let t=S(n,d,o,c);n.onBeforeShadow(e,n,i,a,r,t,u),e.renderBufferDirect(a,null,r,t,n,u),n.onAfterShadow(e,n,i,a,r,t,u)}}}else if(s.visible){let t=S(n,s,o,c);n.onBeforeShadow(e,n,i,a,r,t,null),e.renderBufferDirect(a,null,r,t,n,null),n.onAfterShadow(e,n,i,a,r,t,null)}}let l=n.children;for(let e=0,t=l.length;e<t;e++)C(l[e],i,a,o,s,c)}function w(e){e.target.removeEventListener(`dispose`,w);for(let t in d){let n=d[t],r=e.target.uuid;r in n&&(n[r].dispose(),delete n[r])}}}function Ki(e,t){function n(){let t=!1,n=new E,r=null,i=new E(0,0,0,0);return{setMask:function(n){r!==n&&!t&&(e.colorMask(n,n,n,n),r=n)},setLocked:function(e){t=e},setClear:function(t,r,a,o,s){s===!0&&(t*=o,r*=o,a*=o),n.set(t,r,a,o),i.equals(n)===!1&&(e.clearColor(t,r,a,o),i.copy(n))},reset:function(){t=!1,r=null,i.set(-1,0,0,0)}}}function r(){let n=!1,r=!1,i=null,a=null,o=null;return{setReversed:function(e){if(r!==e){let n=t.get(`EXT_clip_control`);e?n.clipControlEXT(n.LOWER_LEFT_EXT,n.ZERO_TO_ONE_EXT):n.clipControlEXT(n.LOWER_LEFT_EXT,n.NEGATIVE_ONE_TO_ONE_EXT),r=e;let i=o;o=null,this.setClear(i)}},getReversed:function(){return r},setTest:function(t){t?re(e.DEPTH_TEST):ie(e.DEPTH_TEST)},setMask:function(t){i!==t&&!n&&(e.depthMask(t),i=t)},setFunc:function(t){if(r&&(t=Me[t]),a!==t){switch(t){case 0:e.depthFunc(e.NEVER);break;case 1:e.depthFunc(e.ALWAYS);break;case 2:e.depthFunc(e.LESS);break;case 3:e.depthFunc(e.LEQUAL);break;case 4:e.depthFunc(e.EQUAL);break;case 5:e.depthFunc(e.GEQUAL);break;case 6:e.depthFunc(e.GREATER);break;case 7:e.depthFunc(e.NOTEQUAL);break;default:e.depthFunc(e.LEQUAL)}a=t}},setLocked:function(e){n=e},setClear:function(t){o!==t&&(o=t,r&&(t=1-t),e.clearDepth(t))},reset:function(){n=!1,i=null,a=null,o=null,r=!1}}}function i(){let t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null;return{setTest:function(n){t||(n?re(e.STENCIL_TEST):ie(e.STENCIL_TEST))},setMask:function(r){n!==r&&!t&&(e.stencilMask(r),n=r)},setFunc:function(t,n,o){(r!==t||i!==n||a!==o)&&(e.stencilFunc(t,n,o),r=t,i=n,a=o)},setOp:function(t,n,r){(o!==t||s!==n||c!==r)&&(e.stencilOp(t,n,r),o=t,s=n,c=r)},setLocked:function(e){t=e},setClear:function(t){l!==t&&(e.clearStencil(t),l=t)},reset:function(){t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null}}}let a=new n,o=new r,s=new i,c={},l=new WeakMap,u={},d={},f={},p=new WeakMap,m=[],h=null,g=!1,_=null,v=null,y=null,b=null,x=null,S=null,C=null,w=new U(0,0,0),T=0,D=!1,O=null,k=null,A=null,j=null,M=null,N=e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS),P=!1,F=0,I=e.getParameter(e.VERSION);I.indexOf(`WebGL`)===-1?I.indexOf(`OpenGL ES`)!==-1&&(F=parseFloat(/^OpenGL ES (\d)/.exec(I)[1]),P=F>=2):(F=parseFloat(/^WebGL (\d)/.exec(I)[1]),P=F>=1);let L=null,ee={},te=e.getParameter(e.SCISSOR_BOX),R=e.getParameter(e.VIEWPORT),z=new E().fromArray(te),B=new E().fromArray(R);function ne(t,n,r,i){let a=new Uint8Array(4),o=e.createTexture();e.bindTexture(t,o),e.texParameteri(t,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(t,e.TEXTURE_MAG_FILTER,e.NEAREST);for(let o=0;o<r;o++)t===e.TEXTURE_3D||t===e.TEXTURE_2D_ARRAY?e.texImage3D(n,0,e.RGBA,1,1,i,0,e.RGBA,e.UNSIGNED_BYTE,a):e.texImage2D(n+o,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,a);return o}let V={};V[e.TEXTURE_2D]=ne(e.TEXTURE_2D,e.TEXTURE_2D,1),V[e.TEXTURE_CUBE_MAP]=ne(e.TEXTURE_CUBE_MAP,e.TEXTURE_CUBE_MAP_POSITIVE_X,6),V[e.TEXTURE_2D_ARRAY]=ne(e.TEXTURE_2D_ARRAY,e.TEXTURE_2D_ARRAY,1,1),V[e.TEXTURE_3D]=ne(e.TEXTURE_3D,e.TEXTURE_3D,1,1),a.setClear(0,0,0,1),o.setClear(1),s.setClear(0),re(e.DEPTH_TEST),o.setFunc(3),de(!1),fe(1),re(e.CULL_FACE),le(0);function re(t){u[t]!==!0&&(e.enable(t),u[t]=!0)}function ie(t){u[t]!==!1&&(e.disable(t),u[t]=!1)}function ae(t,n){return f[t]!==n&&(e.bindFramebuffer(t,n),f[t]=n,t===e.DRAW_FRAMEBUFFER&&(f[e.FRAMEBUFFER]=n),t===e.FRAMEBUFFER&&(f[e.DRAW_FRAMEBUFFER]=n),!0)}function oe(t,n){let r=m,i=!1;if(t){r=p.get(n),r===void 0&&(r=[],p.set(n,r));let a=t.textures;if(r.length!==a.length||r[0]!==e.COLOR_ATTACHMENT0){for(let t=0,n=a.length;t<n;t++)r[t]=e.COLOR_ATTACHMENT0+t;r.length=a.length,i=!0}}else r[0]!==e.BACK&&(r[0]=e.BACK,i=!0);i&&e.drawBuffers(r)}function H(t){return h!==t&&(e.useProgram(t),h=t,!0)}let se={100:e.FUNC_ADD,101:e.FUNC_SUBTRACT,102:e.FUNC_REVERSE_SUBTRACT};se[103]=e.MIN,se[104]=e.MAX;let ce={200:e.ZERO,201:e.ONE,202:e.SRC_COLOR,204:e.SRC_ALPHA,210:e.SRC_ALPHA_SATURATE,208:e.DST_COLOR,206:e.DST_ALPHA,203:e.ONE_MINUS_SRC_COLOR,205:e.ONE_MINUS_SRC_ALPHA,209:e.ONE_MINUS_DST_COLOR,207:e.ONE_MINUS_DST_ALPHA,211:e.CONSTANT_COLOR,212:e.ONE_MINUS_CONSTANT_COLOR,213:e.CONSTANT_ALPHA,214:e.ONE_MINUS_CONSTANT_ALPHA};function le(t,n,r,i,a,o,s,c,l,u){if(t===0)g===!0&&(ie(e.BLEND),g=!1);else if(g===!1&&(re(e.BLEND),g=!0),t!==5){if(t!==_||u!==D){if((v!==100||x!==100)&&(e.blendEquation(e.FUNC_ADD),v=100,x=100),u)switch(t){case 1:e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFunc(e.ONE,e.ONE);break;case 3:e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_COLOR,e.ZERO,e.ONE);break;case 4:e.blendFuncSeparate(e.DST_COLOR,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE);break;default:Te(`WebGLState: Invalid blending: `,t)}else switch(t){case 1:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE,e.ONE,e.ONE);break;case 3:Te(`WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true`);break;case 4:Te(`WebGLState: MultiplyBlending requires material.premultipliedAlpha = true`);break;default:Te(`WebGLState: Invalid blending: `,t)}y=null,b=null,S=null,C=null,w.set(0,0,0),T=0,_=t,D=u}}else a=a||n,o=o||r,s=s||i,(n!==v||a!==x)&&(e.blendEquationSeparate(se[n],se[a]),v=n,x=a),(r!==y||i!==b||o!==S||s!==C)&&(e.blendFuncSeparate(ce[r],ce[i],ce[o],ce[s]),y=r,b=i,S=o,C=s),(c.equals(w)===!1||l!==T)&&(e.blendColor(c.r,c.g,c.b,l),w.copy(c),T=l),_=t,D=!1}function ue(t,n){t.side===2?ie(e.CULL_FACE):re(e.CULL_FACE);let r=t.side===1;n&&(r=!r),de(r),t.blending===1&&t.transparent===!1?le(0):le(t.blending,t.blendEquation,t.blendSrc,t.blendDst,t.blendEquationAlpha,t.blendSrcAlpha,t.blendDstAlpha,t.blendColor,t.blendAlpha,t.premultipliedAlpha),o.setFunc(t.depthFunc),o.setTest(t.depthTest),o.setMask(t.depthWrite),a.setMask(t.colorWrite);let i=t.stencilWrite;s.setTest(i),i&&(s.setMask(t.stencilWriteMask),s.setFunc(t.stencilFunc,t.stencilRef,t.stencilFuncMask),s.setOp(t.stencilFail,t.stencilZFail,t.stencilZPass)),me(t.polygonOffset,t.polygonOffsetFactor,t.polygonOffsetUnits),t.alphaToCoverage===!0?re(e.SAMPLE_ALPHA_TO_COVERAGE):ie(e.SAMPLE_ALPHA_TO_COVERAGE)}function de(t){O!==t&&(t?e.frontFace(e.CW):e.frontFace(e.CCW),O=t)}function fe(t){t===0?ie(e.CULL_FACE):(re(e.CULL_FACE),t!==k&&(t===1?e.cullFace(e.BACK):t===2?e.cullFace(e.FRONT):e.cullFace(e.FRONT_AND_BACK))),k=t}function pe(t){t!==A&&(P&&e.lineWidth(t),A=t)}function me(t,n,r){t?(re(e.POLYGON_OFFSET_FILL),(j!==n||M!==r)&&(j=n,M=r,o.getReversed()&&(n=-n,r=-r),e.polygonOffset(n,r))):ie(e.POLYGON_OFFSET_FILL)}function he(t){t?re(e.SCISSOR_TEST):ie(e.SCISSOR_TEST)}function ge(t){t===void 0&&(t=e.TEXTURE0+N-1),L!==t&&(e.activeTexture(t),L=t)}function _e(t,n,r){r===void 0&&(r=L===null?e.TEXTURE0+N-1:L);let i=ee[r];i===void 0&&(i={type:void 0,texture:void 0},ee[r]=i),(i.type!==t||i.texture!==n)&&(L!==r&&(e.activeTexture(r),L=r),e.bindTexture(t,n||V[t]),i.type=t,i.texture=n)}function ve(){let t=ee[L];t!==void 0&&t.type!==void 0&&(e.bindTexture(t.type,null),t.type=void 0,t.texture=void 0)}function ye(){try{e.compressedTexImage2D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function be(){try{e.compressedTexImage3D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function xe(){try{e.texSubImage2D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function Se(){try{e.texSubImage3D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function Ce(){try{e.compressedTexSubImage2D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function we(){try{e.compressedTexSubImage3D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function Ee(){try{e.texStorage2D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function De(){try{e.texStorage3D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function Oe(){try{e.texImage2D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function ke(){try{e.texImage3D(...arguments)}catch(e){Te(`WebGLState:`,e)}}function Ae(t){return d[t]===void 0?e.getParameter(t):d[t]}function je(t,n){d[t]!==n&&(e.pixelStorei(t,n),d[t]=n)}function W(t){z.equals(t)===!1&&(e.scissor(t.x,t.y,t.z,t.w),z.copy(t))}function Ne(t){B.equals(t)===!1&&(e.viewport(t.x,t.y,t.z,t.w),B.copy(t))}function Pe(t,n){let r=l.get(n);r===void 0&&(r=new WeakMap,l.set(n,r));let i=r.get(t);i===void 0&&(i=e.getUniformBlockIndex(n,t.name),e.uniformBlockBinding(n,i,i),r.set(t,i))}function Fe(t,n,r){let i=l.get(n).get(t);c[i]!==r&&(e.bindBufferBase(e.UNIFORM_BUFFER,i,r),c[i]=r)}function Ie(){e.disable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SCISSOR_TEST),e.disable(e.STENCIL_TEST),e.disable(e.SAMPLE_ALPHA_TO_COVERAGE),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ZERO),e.blendFuncSeparate(e.ONE,e.ZERO,e.ONE,e.ZERO),e.blendColor(0,0,0,0),e.colorMask(!0,!0,!0,!0),e.clearColor(0,0,0,0),e.depthMask(!0),e.depthFunc(e.LESS),o.setReversed(!1),e.clearDepth(1),e.stencilMask(0xffffffff),e.stencilFunc(e.ALWAYS,0,0xffffffff),e.stencilOp(e.KEEP,e.KEEP,e.KEEP),e.clearStencil(0),e.cullFace(e.BACK),e.frontFace(e.CCW),e.polygonOffset(0,0),e.activeTexture(e.TEXTURE0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),e.useProgram(null),e.lineWidth(1),e.scissor(0,0,e.canvas.width,e.canvas.height),e.viewport(0,0,e.canvas.width,e.canvas.height),e.pixelStorei(e.PACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL),e.pixelStorei(e.PACK_ROW_LENGTH,0),e.pixelStorei(e.PACK_SKIP_PIXELS,0),e.pixelStorei(e.PACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_ROW_LENGTH,0),e.pixelStorei(e.UNPACK_IMAGE_HEIGHT,0),e.pixelStorei(e.UNPACK_SKIP_PIXELS,0),e.pixelStorei(e.UNPACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_SKIP_IMAGES,0),u={},d={},L=null,ee={},f={},c={},p=new WeakMap,m=[],h=null,g=!1,_=null,v=null,y=null,b=null,x=null,S=null,C=null,w=new U(0,0,0),T=0,D=!1,O=null,k=null,A=null,j=null,M=null,z.set(0,0,e.canvas.width,e.canvas.height),B.set(0,0,e.canvas.width,e.canvas.height),a.reset(),o.reset(),s.reset()}return{buffers:{color:a,depth:o,stencil:s},enable:re,disable:ie,bindFramebuffer:ae,drawBuffers:oe,useProgram:H,setBlending:le,setMaterial:ue,setFlipSided:de,setCullFace:fe,setLineWidth:pe,setPolygonOffset:me,setScissorTest:he,activeTexture:ge,bindTexture:_e,unbindTexture:ve,compressedTexImage2D:ye,compressedTexImage3D:be,texImage2D:Oe,texImage3D:ke,pixelStorei:je,getParameter:Ae,updateUBOMapping:Pe,uniformBlockBinding:Fe,texStorage2D:Ee,texStorage3D:De,texSubImage2D:xe,texSubImage3D:Se,compressedTexSubImage2D:Ce,compressedTexSubImage3D:we,scissor:W,viewport:Ne,reset:Ie}}function qi(e,t,n,r,i,a,o){let s=t.has(`WEBGL_multisampled_render_to_texture`)?t.get(`WEBGL_multisampled_render_to_texture`):null,c=typeof navigator>`u`?!1:/OculusBrowser/g.test(navigator.userAgent),d=new H,p=new WeakMap,m=new Set,h,_=new WeakMap,v=new Set,y=new FinalizationRegistry(e=>v.delete(e)),b=!1;try{b=typeof OffscreenCanvas<`u`&&new OffscreenCanvas(1,1).getContext(`2d`)!==null}catch{}function x(e,t){return b?new OffscreenCanvas(e,t):ve(`canvas`)}function S(e,t,n){let r=1,i=Ee(e);if((i.width>n||i.height>n)&&(r=n/Math.max(i.width,i.height)),r<1){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap||typeof VideoFrame<`u`&&e instanceof VideoFrame){let n=Math.floor(r*i.width),a=Math.floor(r*i.height);h===void 0&&(h=x(n,a));let o=t?x(n,a):h;return o.width=n,o.height=a,o.getContext(`2d`).drawImage(e,0,0,n,a),Fe(`WebGLRenderer: Texture has been resized from (`+i.width+`x`+i.height+`) to (`+n+`x`+a+`).`),o}return`data`in e&&Fe(`WebGLRenderer: Image in DataTexture is too big (`+i.width+`x`+i.height+`).`),e}return e}function C(e){return e.generateMipmaps}function w(t){e.generateMipmap(t)}function E(t){return t.isWebGLCubeRenderTarget?e.TEXTURE_CUBE_MAP:t.isWebGL3DRenderTarget?e.TEXTURE_3D:t.isWebGLArrayRenderTarget||t.isCompressedArrayTexture?e.TEXTURE_2D_ARRAY:e.TEXTURE_2D}function D(n,r,i,a,o,s=!1){if(n!==null){if(e[n]!==void 0)return e[n];Fe(`WebGLRenderer: Attempt to use non-existing WebGL internal format '`+n+`'`)}let c;a&&(c=t.get(`EXT_texture_norm16`),c||Fe(`WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension`));let l=r;if(r===e.RED&&(i===e.FLOAT&&(l=e.R32F),i===e.HALF_FLOAT&&(l=e.R16F),i===e.UNSIGNED_BYTE&&(l=e.R8),i===e.UNSIGNED_SHORT&&c&&(l=c.R16_EXT),i===e.SHORT&&c&&(l=c.R16_SNORM_EXT)),r===e.RED_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.R8UI),i===e.UNSIGNED_SHORT&&(l=e.R16UI),i===e.UNSIGNED_INT&&(l=e.R32UI),i===e.BYTE&&(l=e.R8I),i===e.SHORT&&(l=e.R16I),i===e.INT&&(l=e.R32I)),r===e.RG&&(i===e.FLOAT&&(l=e.RG32F),i===e.HALF_FLOAT&&(l=e.RG16F),i===e.UNSIGNED_BYTE&&(l=e.RG8),i===e.UNSIGNED_SHORT&&c&&(l=c.RG16_EXT),i===e.SHORT&&c&&(l=c.RG16_SNORM_EXT)),r===e.RG_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.RG8UI),i===e.UNSIGNED_SHORT&&(l=e.RG16UI),i===e.UNSIGNED_INT&&(l=e.RG32UI),i===e.BYTE&&(l=e.RG8I),i===e.SHORT&&(l=e.RG16I),i===e.INT&&(l=e.RG32I)),r===e.RGB_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.RGB8UI),i===e.UNSIGNED_SHORT&&(l=e.RGB16UI),i===e.UNSIGNED_INT&&(l=e.RGB32UI),i===e.BYTE&&(l=e.RGB8I),i===e.SHORT&&(l=e.RGB16I),i===e.INT&&(l=e.RGB32I)),r===e.RGBA_INTEGER&&(i===e.UNSIGNED_BYTE&&(l=e.RGBA8UI),i===e.UNSIGNED_SHORT&&(l=e.RGBA16UI),i===e.UNSIGNED_INT&&(l=e.RGBA32UI),i===e.BYTE&&(l=e.RGBA8I),i===e.SHORT&&(l=e.RGBA16I),i===e.INT&&(l=e.RGBA32I)),r===e.RGB&&(i===e.UNSIGNED_SHORT&&c&&(l=c.RGB16_EXT),i===e.SHORT&&c&&(l=c.RGB16_SNORM_EXT),i===e.UNSIGNED_INT_5_9_9_9_REV&&(l=e.RGB9_E5),i===e.UNSIGNED_INT_10F_11F_11F_REV&&(l=e.R11F_G11F_B10F)),r===e.RGBA){let t=s?g:u.getTransfer(o);i===e.FLOAT&&(l=e.RGBA32F),i===e.HALF_FLOAT&&(l=e.RGBA16F),i===e.UNSIGNED_BYTE&&(l=t===`srgb`?e.SRGB8_ALPHA8:e.RGBA8),i===e.UNSIGNED_SHORT&&c&&(l=c.RGBA16_EXT),i===e.SHORT&&c&&(l=c.RGBA16_SNORM_EXT),i===e.UNSIGNED_SHORT_4_4_4_4&&(l=e.RGBA4),i===e.UNSIGNED_SHORT_5_5_5_1&&(l=e.RGB5_A1)}return(l===e.R16F||l===e.R32F||l===e.RG16F||l===e.RG32F||l===e.RGBA16F||l===e.RGBA32F)&&t.get(`EXT_color_buffer_float`),l}function O(t,n){let r;return t?n===null||n===1014||n===1020?r=e.DEPTH24_STENCIL8:n===1015?r=e.DEPTH32F_STENCIL8:n===1012&&(r=e.DEPTH24_STENCIL8,Fe(`DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.`)):n===null||n===1014||n===1020?r=e.DEPTH_COMPONENT24:n===1015?r=e.DEPTH_COMPONENT32F:n===1012&&(r=e.DEPTH_COMPONENT16),r}function A(e,t){return C(e)===!0||e.isFramebufferTexture&&e.minFilter!==1003&&e.minFilter!==1006?Math.log2(Math.max(t.width,t.height))+1:e.mipmaps.length>0?e.mipmaps.length:e.isCompressedTexture&&Array.isArray(e.image)?t.mipmaps.length:1}function j(e){let t=new WeakRef(e);r.get(e).__ref=t,v.add(t),y.register(e,t,t)}function M(e){let t=r.get(e).__ref;t!==void 0&&(v.delete(t),y.unregister(t))}function N(e){I(e.target)}function F(e){L(e.target)}function I(e){e.removeEventListener(`dispose`,N),M(e),ee(e),e.isVideoTexture&&p.delete(e),e.isHTMLTexture&&m.delete(e)}function L(e){e.removeEventListener(`dispose`,F),M(e),R(e)}function ee(e){let t=r.get(e);if(t.__webglInit===void 0)return;let n=e.source,i=_.get(n);if(i){let r=i[t.__cacheKey];r.usedTimes--,r.usedTimes===0&&te(e),Object.keys(i).length===0&&_.delete(n)}r.remove(e)}function te(t){let n=r.get(t);e.deleteTexture(n.__webglTexture);let i=t.source,a=_.get(i);delete a[n.__cacheKey],o.memory.textures--}function R(t){let n=r.get(t);n.__depthDisposeCallback&&n.__depthDisposeCallback();let i=t.depthTexture;if(i&&i.renderTarget===t&&I(i),t.isWebGLCubeRenderTarget)for(let t=0;t<6;t++){if(Array.isArray(n.__webglFramebuffer[t]))for(let r=0;r<n.__webglFramebuffer[t].length;r++)e.deleteFramebuffer(n.__webglFramebuffer[t][r]);else e.deleteFramebuffer(n.__webglFramebuffer[t]);n.__webglDepthbuffer&&e.deleteRenderbuffer(n.__webglDepthbuffer[t])}else{if(Array.isArray(n.__webglFramebuffer))for(let t=0;t<n.__webglFramebuffer.length;t++)e.deleteFramebuffer(n.__webglFramebuffer[t]);else e.deleteFramebuffer(n.__webglFramebuffer);if(n.__webglDepthbuffer&&e.deleteRenderbuffer(n.__webglDepthbuffer),n.__webglMultisampledFramebuffer&&e.deleteFramebuffer(n.__webglMultisampledFramebuffer),n.__webglColorRenderbuffer)for(let t=0;t<n.__webglColorRenderbuffer.length;t++)n.__webglColorRenderbuffer[t]&&e.deleteRenderbuffer(n.__webglColorRenderbuffer[t]);n.__webglDepthRenderbuffer&&e.deleteRenderbuffer(n.__webglDepthRenderbuffer)}let a=t.textures;for(let t=0,n=a.length;t<n;t++){let n=r.get(a[t]);n.__webglTexture&&(e.deleteTexture(n.__webglTexture),o.memory.textures--),r.remove(a[t])}r.remove(t)}let z=0;function B(e){let t=[];return t.push(e.wrapS),t.push(e.wrapT),t.push(e.wrapR||0),t.push(e.magFilter),t.push(e.minFilter),t.push(e.anisotropy),t.push(e.internalFormat),t.push(e.format),t.push(e.type),t.push(e.generateMipmaps),t.push(e.mipmapsAutoUpdate),t.push(e.premultiplyAlpha),t.push(e.flipY),t.push(e.unpackAlignment),t.push(e.colorSpace),t.join()}function ne(t,i){let a=r.get(t);if(t.isVideoTexture&&Se(t),t.isRenderTargetTexture===!1&&t.isExternalTexture!==!0&&t.version>0&&a.__version!==t.version){let e=t.image;if(e===null)Fe(`WebGLRenderer: Texture marked for update but no image data found.`);else if(e.complete===!1)Fe(`WebGLRenderer: Texture marked for update but image is incomplete`);else{de(a,t,i);return}}else t.isExternalTexture&&(a.__webglTexture=t.sourceTexture?t.sourceTexture:null);n.bindTexture(e.TEXTURE_2D,a.__webglTexture,e.TEXTURE0+i)}function V(t,i){let a=r.get(t);t.version>0&&a.__version!==t.version?fe(a,t,i):n.bindTexture(e.TEXTURE_CUBE_MAP,a.__webglTexture,e.TEXTURE0+i)}let re={[k]:e.REPEAT,[Lt]:e.CLAMP_TO_EDGE,[l]:e.MIRRORED_REPEAT},ie={[Ce]:e.NEAREST,[ye]:e.NEAREST_MIPMAP_NEAREST,[T]:e.NEAREST_MIPMAP_LINEAR,[pe]:e.LINEAR,[It]:e.LINEAR_MIPMAP_NEAREST,[f]:e.LINEAR_MIPMAP_LINEAR},ae={512:e.NEVER,519:e.ALWAYS,513:e.LESS,515:e.LEQUAL,514:e.EQUAL,518:e.GEQUAL,516:e.GREATER,517:e.NOTEQUAL};function oe(n,a){if(a.type===1015&&t.has(`OES_texture_float_linear`)===!1&&(a.magFilter===1006||a.magFilter===1007||a.magFilter===1005||a.magFilter===1008||a.minFilter===1006||a.minFilter===1007||a.minFilter===1005||a.minFilter===1008)&&Fe(`WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device.`),e.texParameteri(n,e.TEXTURE_WRAP_S,re[a.wrapS]),e.texParameteri(n,e.TEXTURE_WRAP_T,re[a.wrapT]),(n===e.TEXTURE_3D||n===e.TEXTURE_2D_ARRAY)&&e.texParameteri(n,e.TEXTURE_WRAP_R,re[a.wrapR]),e.texParameteri(n,e.TEXTURE_MAG_FILTER,ie[a.magFilter]),e.texParameteri(n,e.TEXTURE_MIN_FILTER,ie[a.minFilter]),a.compareFunction&&(e.texParameteri(n,e.TEXTURE_COMPARE_MODE,e.COMPARE_REF_TO_TEXTURE),e.texParameteri(n,e.TEXTURE_COMPARE_FUNC,ae[a.compareFunction])),t.has(`EXT_texture_filter_anisotropic`)===!0){if(a.magFilter===1003||a.minFilter!==1005&&a.minFilter!==1008||a.type===1015&&t.has(`OES_texture_float_linear`)===!1)return;if(a.anisotropy>1||r.get(a).__currentAnisotropy){let o=t.get(`EXT_texture_filter_anisotropic`);e.texParameterf(n,o.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(a.anisotropy,i.getMaxAnisotropy())),r.get(a).__currentAnisotropy=a.anisotropy}}}function se(t,n){let r=!1;t.__webglInit===void 0&&(t.__webglInit=!0,n.addEventListener(`dispose`,N),j(n));let i=n.source,a=_.get(i);a===void 0&&(a={},_.set(i,a));let s=B(n);if(s!==t.__cacheKey){a[s]===void 0&&(a[s]={texture:e.createTexture(),usedTimes:0},o.memory.textures++,r=!0),a[s].usedTimes++;let i=a[t.__cacheKey];i!==void 0&&(a[t.__cacheKey].usedTimes--,i.usedTimes===0&&te(n)),t.__cacheKey=s,t.__webglTexture=a[s].texture}return r}function ce(e,t,n){return Math.floor(Math.floor(e/n)/t)}function le(t,r,i,a){let o=t.updateRanges;if(o.length===0)n.texSubImage2D(e.TEXTURE_2D,0,0,0,r.width,r.height,i,a,r.data);else{o.sort((e,t)=>e.start-t.start);let s=0;for(let e=1;e<o.length;e++){let t=o[s],n=o[e],i=t.start+t.count,a=ce(n.start,r.width,4),c=ce(t.start,r.width,4);n.start<=i+1&&a===c&&ce(n.start+n.count-1,r.width,4)===a?t.count=Math.max(t.count,n.start+n.count-t.start):(++s,o[s]=n)}o.length=s+1;let c=n.getParameter(e.UNPACK_ROW_LENGTH),l=n.getParameter(e.UNPACK_SKIP_PIXELS),u=n.getParameter(e.UNPACK_SKIP_ROWS);n.pixelStorei(e.UNPACK_ROW_LENGTH,r.width);for(let t=0,s=o.length;t<s;t++){let s=o[t],c=Math.floor(s.start/4),l=Math.ceil(s.count/4),u=c%r.width,d=Math.floor(c/r.width),f=l;n.pixelStorei(e.UNPACK_SKIP_PIXELS,u),n.pixelStorei(e.UNPACK_SKIP_ROWS,d),n.texSubImage2D(e.TEXTURE_2D,0,u,d,f,1,i,a,r.data)}t.clearUpdateRanges(),n.pixelStorei(e.UNPACK_ROW_LENGTH,c),n.pixelStorei(e.UNPACK_SKIP_PIXELS,l),n.pixelStorei(e.UNPACK_SKIP_ROWS,u)}}function de(t,o,s){let c=e.TEXTURE_2D;(o.isDataArrayTexture||o.isCompressedArrayTexture)&&(c=e.TEXTURE_2D_ARRAY),o.isData3DTexture&&(c=e.TEXTURE_3D);let l=se(t,o),d=o.source;n.bindTexture(c,t.__webglTexture,e.TEXTURE0+s);let f=r.get(d);if(d.version!==f.__version||l===!0){if(n.activeTexture(e.TEXTURE0+s),!(typeof ImageBitmap<`u`&&o.image instanceof ImageBitmap)){let t=u.getPrimaries(u.workingColorSpace),r=o.colorSpace===``?null:u.getPrimaries(o.colorSpace),i=o.colorSpace===``||t===r?e.NONE:e.BROWSER_DEFAULT_WEBGL;n.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,o.flipY),n.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,o.premultiplyAlpha),n.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,i)}n.pixelStorei(e.UNPACK_ALIGNMENT,o.unpackAlignment);let t=S(o.image,!1,i.maxTextureSize);t=we(o,t);let r=a.convert(o.format,o.colorSpace),p=a.convert(o.type),h=D(o.internalFormat,r,p,o.normalized,o.colorSpace,o.isVideoTexture);oe(c,o);let g,_=o.mipmaps,v=o.isVideoTexture!==!0,y=f.__version===void 0||l===!0,b=d.dataReady,x=A(o,t);if(o.isDepthTexture)h=O(o.format===ue,o.type),y&&(v?n.texStorage2D(e.TEXTURE_2D,1,h,t.width,t.height):n.texImage2D(e.TEXTURE_2D,0,h,t.width,t.height,0,r,p,null));else if(o.isDataTexture){if(_.length>0){v&&y&&n.texStorage2D(e.TEXTURE_2D,x,h,_[0].width,_[0].height);for(let t=0,i=_.length;t<i;t++)g=_[t],v?b&&n.texSubImage2D(e.TEXTURE_2D,t,0,0,g.width,g.height,r,p,g.data):n.texImage2D(e.TEXTURE_2D,t,h,g.width,g.height,0,r,p,g.data);o.generateMipmaps=!1}else v?(y&&n.texStorage2D(e.TEXTURE_2D,x,h,t.width,t.height),b&&le(o,t,r,p)):n.texImage2D(e.TEXTURE_2D,0,h,t.width,t.height,0,r,p,t.data)}else if(o.isCompressedTexture){if(o.isCompressedArrayTexture){v&&y&&n.texStorage3D(e.TEXTURE_2D_ARRAY,x,h,_[0].width,_[0].height,t.depth);for(let i=0,a=_.length;i<a;i++)if(g=_[i],o.format!==1023){if(r!==null){if(v){if(b){if(o.layerUpdates.size>0){let t=P(g.width,g.height,o.format,o.type);for(let a of o.layerUpdates){let o=g.data.subarray(a*t/g.data.BYTES_PER_ELEMENT,(a+1)*t/g.data.BYTES_PER_ELEMENT);n.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,i,0,0,a,g.width,g.height,1,r,o)}}else n.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,i,0,0,0,g.width,g.height,t.depth,r,g.data)}}else n.compressedTexImage3D(e.TEXTURE_2D_ARRAY,i,h,g.width,g.height,t.depth,0,g.data,0,0)}else Fe(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`)}else v?b&&n.texSubImage3D(e.TEXTURE_2D_ARRAY,i,0,0,0,g.width,g.height,t.depth,r,p,g.data):n.texImage3D(e.TEXTURE_2D_ARRAY,i,h,g.width,g.height,t.depth,0,r,p,g.data);o.layerUpdates.size>0&&o.clearLayerUpdates()}else{v&&y&&n.texStorage2D(e.TEXTURE_2D,x,h,_[0].width,_[0].height);for(let t=0,i=_.length;t<i;t++)g=_[t],o.format===1023?v?b&&n.texSubImage2D(e.TEXTURE_2D,t,0,0,g.width,g.height,r,p,g.data):n.texImage2D(e.TEXTURE_2D,t,h,g.width,g.height,0,r,p,g.data):r===null?Fe(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`):v?b&&n.compressedTexSubImage2D(e.TEXTURE_2D,t,0,0,g.width,g.height,r,g.data):n.compressedTexImage2D(e.TEXTURE_2D,t,h,g.width,g.height,0,g.data)}}else if(o.isDataArrayTexture){if(v){if(y&&n.texStorage3D(e.TEXTURE_2D_ARRAY,x,h,t.width,t.height,t.depth),b){if(o.layerUpdates.size>0){let i=P(t.width,t.height,o.format,o.type);for(let a of o.layerUpdates){let o=t.data.subarray(a*i/t.data.BYTES_PER_ELEMENT,(a+1)*i/t.data.BYTES_PER_ELEMENT);n.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,a,t.width,t.height,1,r,p,o)}o.clearLayerUpdates()}else n.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,0,t.width,t.height,t.depth,r,p,t.data)}}else n.texImage3D(e.TEXTURE_2D_ARRAY,0,h,t.width,t.height,t.depth,0,r,p,t.data)}else if(o.isData3DTexture)v?(y&&n.texStorage3D(e.TEXTURE_3D,x,h,t.width,t.height,t.depth),b&&n.texSubImage3D(e.TEXTURE_3D,0,0,0,0,t.width,t.height,t.depth,r,p,t.data)):n.texImage3D(e.TEXTURE_3D,0,h,t.width,t.height,t.depth,0,r,p,t.data);else if(o.isFramebufferTexture){if(y){if(v)n.texStorage2D(e.TEXTURE_2D,x,h,t.width,t.height);else{let i=t.width,a=t.height;for(let t=0;t<x;t++)n.texImage2D(e.TEXTURE_2D,t,h,i,a,0,r,p,null),i>>=1,a>>=1}}}else if(o.isHTMLTexture){if(`texElementImage2D`in e){let n=e.canvas;if(n.hasAttribute(`layoutsubtree`)||n.setAttribute(`layoutsubtree`,`true`),t.parentNode!==n){n.appendChild(t),m.add(o),n.onpaint=e=>{let t=e.changedElements;for(let e of m)t.includes(e.image)&&(e.needsUpdate=!0)},n.requestPaint();return}if(e.texElementImage2D.length===3)e.texElementImage2D(e.TEXTURE_2D,e.RGBA8,t);else{let n=e.RGBA,r=e.RGBA,i=e.UNSIGNED_BYTE;e.texElementImage2D(e.TEXTURE_2D,0,n,r,i,t)}e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)}}else if(_.length>0){if(v&&y){let t=Ee(_[0]);n.texStorage2D(e.TEXTURE_2D,x,h,t.width,t.height)}for(let t=0,i=_.length;t<i;t++)g=_[t],v?b&&n.texSubImage2D(e.TEXTURE_2D,t,0,0,r,p,g):n.texImage2D(e.TEXTURE_2D,t,h,r,p,g);o.generateMipmaps=!1}else if(v){if(y){let r=Ee(t);n.texStorage2D(e.TEXTURE_2D,x,h,r.width,r.height)}b&&n.texSubImage2D(e.TEXTURE_2D,0,0,0,r,p,t)}else n.texImage2D(e.TEXTURE_2D,0,h,r,p,t);C(o)&&o.mipmapsAutoUpdate===!0&&w(c),f.__version=d.version,o.onUpdate&&o.onUpdate(o)}t.__version=o.version}function fe(t,o,s){if(o.image.length!==6)return;let c=se(t,o),l=o.source;n.bindTexture(e.TEXTURE_CUBE_MAP,t.__webglTexture,e.TEXTURE0+s);let d=r.get(l);if(l.version!==d.__version||c===!0){n.activeTexture(e.TEXTURE0+s);let t=u.getPrimaries(u.workingColorSpace),r=o.colorSpace===``?null:u.getPrimaries(o.colorSpace),f=o.colorSpace===``||t===r?e.NONE:e.BROWSER_DEFAULT_WEBGL;n.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,o.flipY),n.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,o.premultiplyAlpha),n.pixelStorei(e.UNPACK_ALIGNMENT,o.unpackAlignment),n.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,f);let p=o.isCompressedTexture||o.image[0].isCompressedTexture,m=o.image[0]&&o.image[0].isDataTexture,h=[];for(let e=0;e<6;e++)!p&&!m?h[e]=S(o.image[e],!0,i.maxCubemapSize):h[e]=m?o.image[e].image:o.image[e],h[e]=we(o,h[e]);let g=h[0],_=a.convert(o.format,o.colorSpace),v=a.convert(o.type),y=D(o.internalFormat,_,v,o.normalized,o.colorSpace),b=o.isVideoTexture!==!0,x=d.__version===void 0||c===!0,T=l.dataReady,E=A(o,g);oe(e.TEXTURE_CUBE_MAP,o);let k;if(o.isDepthTexture){if(y=O(o.format===ue,o.type),x){if(b)n.texStorage2D(e.TEXTURE_CUBE_MAP,1,y,g.width,g.height);else for(let t=0;t<6;t++)n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,y,g.width,g.height,0,_,v,null)}}else if(p){b&&x&&n.texStorage2D(e.TEXTURE_CUBE_MAP,E,y,g.width,g.height);for(let t=0;t<6;t++){k=h[t].mipmaps;for(let r=0;r<k.length;r++){let i=k[r];o.format===1023?b?T&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,0,0,i.width,i.height,_,v,i.data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,y,i.width,i.height,0,_,v,i.data):_===null?Fe(`WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()`):b?T&&n.compressedTexSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,0,0,i.width,i.height,_,i.data):n.compressedTexImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r,y,i.width,i.height,0,i.data)}}}else{if(k=o.mipmaps,b&&x){k.length>0&&E++;let t=Ee(h[0]);n.texStorage2D(e.TEXTURE_CUBE_MAP,E,y,t.width,t.height)}for(let t=0;t<6;t++)if(m){b?T&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,0,0,h[t].width,h[t].height,_,v,h[t].data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,y,h[t].width,h[t].height,0,_,v,h[t].data);for(let r=0;r<k.length;r++){let i=k[r].image[t].image;b?T&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,0,0,i.width,i.height,_,v,i.data):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,y,i.width,i.height,0,_,v,i.data)}}else{b?T&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,0,0,_,v,h[t]):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,0,y,_,v,h[t]);for(let r=0;r<k.length;r++){let i=k[r];b?T&&n.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,0,0,_,v,i.image[t]):n.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+t,r+1,y,_,v,i.image[t])}}}C(o)&&o.mipmapsAutoUpdate===!0&&w(e.TEXTURE_CUBE_MAP),d.__version=l.version,o.onUpdate&&o.onUpdate(o)}t.__version=o.version}function U(t,i,o,c,l,u){let d=a.convert(o.format,o.colorSpace),f=a.convert(o.type),p=D(o.internalFormat,d,f,o.normalized,o.colorSpace),m=r.get(i),h=r.get(o);if(h.__renderTarget=i,!m.__hasExternalTextures){let t=Math.max(1,i.width>>u),r=Math.max(1,i.height>>u);l===e.TEXTURE_3D||l===e.TEXTURE_2D_ARRAY?n.texImage3D(l,u,p,t,r,i.depth,0,d,f,null):n.texImage2D(l,u,p,t,r,0,d,f,null)}n.bindFramebuffer(e.FRAMEBUFFER,t),xe(i)?s.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,c,l,h.__webglTexture,0,be(i)):(l===e.TEXTURE_2D||l>=e.TEXTURE_CUBE_MAP_POSITIVE_X&&l<=e.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&e.framebufferTexture2D(e.FRAMEBUFFER,c,l,h.__webglTexture,u),n.bindFramebuffer(e.FRAMEBUFFER,null)}function me(t,n,r){if(e.bindRenderbuffer(e.RENDERBUFFER,t),n.depthBuffer){let i=n.depthTexture,a=i&&i.isDepthTexture?i.type:null,o=O(n.stencilBuffer,a),c=n.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;xe(n)?s.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,be(n),o,n.width,n.height):r?e.renderbufferStorageMultisample(e.RENDERBUFFER,be(n),o,n.width,n.height):e.renderbufferStorage(e.RENDERBUFFER,o,n.width,n.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,c,e.RENDERBUFFER,t)}else{let t=n.textures;for(let i=0;i<t.length;i++){let o=t[i],c=a.convert(o.format,o.colorSpace),l=a.convert(o.type),u=D(o.internalFormat,c,l,o.normalized,o.colorSpace);xe(n)?s.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,be(n),u,n.width,n.height):r?e.renderbufferStorageMultisample(e.RENDERBUFFER,be(n),u,n.width,n.height):e.renderbufferStorage(e.RENDERBUFFER,u,n.width,n.height)}}e.bindRenderbuffer(e.RENDERBUFFER,null)}function he(t,i,a){let o=i.isWebGLCubeRenderTarget===!0;if(n.bindFramebuffer(e.FRAMEBUFFER,t),!(i.depthTexture&&i.depthTexture.isDepthTexture))throw Error(`THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.`);let c=r.get(i.depthTexture);c.__renderTarget=i;let l=o?i.depthTexture.image[0]:i.depthTexture.image;c.__webglTexture&&l.width===i.width&&l.height===i.height||(l.width=i.width,l.height=i.height,i.depthTexture.needsUpdate=!0),o?V(i.depthTexture,0):ne(i.depthTexture,0);let u=c.__webglTexture,d=be(i),f=o?e.TEXTURE_CUBE_MAP_POSITIVE_X+a:e.TEXTURE_2D,p=i.depthTexture.format===1027?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;if(i.depthTexture.format===1026)xe(i)?s.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,p,f,u,0,d):e.framebufferTexture2D(e.FRAMEBUFFER,p,f,u,0);else if(i.depthTexture.format===1027)xe(i)?s.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,p,f,u,0,d):e.framebufferTexture2D(e.FRAMEBUFFER,p,f,u,0);else throw Error(`THREE.WebGLTextures: Unknown depthTexture format.`)}function ge(t){let i=r.get(t),a=t.isWebGLCubeRenderTarget===!0;if(i.__boundDepthTexture!==t.depthTexture){let e=t.depthTexture;if(i.__depthDisposeCallback&&i.__depthDisposeCallback(),e){let t=()=>{delete i.__boundDepthTexture,delete i.__depthDisposeCallback,e.removeEventListener(`dispose`,t)};e.addEventListener(`dispose`,t),i.__depthDisposeCallback=t}i.__boundDepthTexture=e}if(t.depthTexture&&!i.__autoAllocateDepthBuffer){if(a)for(let e=0;e<6;e++)he(i.__webglFramebuffer[e],t,e);else t.texture.mipmaps.length>0?he(i.__webglFramebuffer[0],t,0):he(i.__webglFramebuffer,t,0)}else if(a){i.__webglDepthbuffer=[];for(let r=0;r<6;r++)if(n.bindFramebuffer(e.FRAMEBUFFER,i.__webglFramebuffer[r]),i.__webglDepthbuffer[r]===void 0)i.__webglDepthbuffer[r]=e.createRenderbuffer(),me(i.__webglDepthbuffer[r],t,!1);else{let n=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,a=i.__webglDepthbuffer[r];e.bindRenderbuffer(e.RENDERBUFFER,a),e.framebufferRenderbuffer(e.FRAMEBUFFER,n,e.RENDERBUFFER,a)}}else if(t.texture.mipmaps.length>0?n.bindFramebuffer(e.FRAMEBUFFER,i.__webglFramebuffer[0]):n.bindFramebuffer(e.FRAMEBUFFER,i.__webglFramebuffer),i.__webglDepthbuffer===void 0)i.__webglDepthbuffer=e.createRenderbuffer(),me(i.__webglDepthbuffer,t,!1);else{let n=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,r=i.__webglDepthbuffer;e.bindRenderbuffer(e.RENDERBUFFER,r),e.framebufferRenderbuffer(e.FRAMEBUFFER,n,e.RENDERBUFFER,r)}n.bindFramebuffer(e.FRAMEBUFFER,null)}let _e=[];function be(e){return Math.min(i.maxSamples,e.samples)}function xe(e){let n=r.get(e);return e.samples>0&&t.has(`WEBGL_multisampled_render_to_texture`)===!0&&n.__useRenderToTexture!==!1}function Se(e){let t=o.render.frame;p.get(e)!==t&&(p.set(e,t),e.update())}function we(e,t){let n=e.colorSpace,r=e.format,i=e.type;return e.isCompressedTexture===!0||e.isVideoTexture===!0||n!==`srgb-linear`&&n!==``&&(u.getTransfer(n)===`srgb`?(r!==1023||i!==1009)&&Fe(`WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType.`):Te(`WebGLTextures: Unsupported texture color space:`,n)),t}function Ee(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement?(d.width=e.naturalWidth||e.width,d.height=e.naturalHeight||e.height):typeof VideoFrame<`u`&&e instanceof VideoFrame?(d.width=e.displayWidth,d.height=e.displayHeight):(d.width=e.width,d.height=e.height),d}this.allocateTextureUnit=function(){let e=z;return e>=i.maxTextures&&Fe(`WebGLTextures: Trying to use `+(e+1)+` texture units while this GPU supports only `+i.maxTextures),z+=1,e},this.resetTextureUnits=function(){z=0},this.getTextureUnits=function(){return z},this.setTextureUnits=function(e){z=e},this.setTexture2D=ne,this.setTexture2DArray=function(t,i){let a=r.get(t);t.isRenderTargetTexture===!1&&t.version>0&&a.__version!==t.version?de(a,t,i):(t.isExternalTexture&&(a.__webglTexture=t.sourceTexture?t.sourceTexture:null),n.bindTexture(e.TEXTURE_2D_ARRAY,a.__webglTexture,e.TEXTURE0+i))},this.setTexture3D=function(t,i){let a=r.get(t);t.isRenderTargetTexture===!1&&t.version>0&&a.__version!==t.version?de(a,t,i):n.bindTexture(e.TEXTURE_3D,a.__webglTexture,e.TEXTURE0+i)},this.setTextureCube=V,this.rebindTextures=function(t,n,i){let a=r.get(t);n!==void 0&&U(a.__webglFramebuffer,t,t.texture,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,0),i!==void 0&&ge(t)},this.setupRenderTarget=function(t){let i=t.texture,s=r.get(t),c=r.get(i);t.addEventListener(`dispose`,F),j(t);let l=t.textures,u=t.isWebGLCubeRenderTarget===!0,d=l.length>1;if(d||(c.__webglTexture===void 0&&(c.__webglTexture=e.createTexture()),c.__version=i.version,o.memory.textures++),u){s.__webglFramebuffer=[];for(let t=0;t<6;t++)if(i.mipmaps.length>0){s.__webglFramebuffer[t]=[];for(let n=0;n<i.mipmaps.length;n++)s.__webglFramebuffer[t][n]=e.createFramebuffer()}else s.__webglFramebuffer[t]=e.createFramebuffer()}else{if(i.mipmaps.length>0){s.__webglFramebuffer=[];for(let t=0;t<i.mipmaps.length;t++)s.__webglFramebuffer[t]=e.createFramebuffer()}else s.__webglFramebuffer=e.createFramebuffer();if(d)for(let t=0,n=l.length;t<n;t++){let n=r.get(l[t]);n.__webglTexture===void 0&&(n.__webglTexture=e.createTexture(),o.memory.textures++)}if(t.samples>0&&xe(t)===!1){s.__webglMultisampledFramebuffer=e.createFramebuffer(),s.__webglColorRenderbuffer=[],n.bindFramebuffer(e.FRAMEBUFFER,s.__webglMultisampledFramebuffer);for(let n=0;n<l.length;n++){let r=l[n];s.__webglColorRenderbuffer[n]=e.createRenderbuffer(),e.bindRenderbuffer(e.RENDERBUFFER,s.__webglColorRenderbuffer[n]);let i=a.convert(r.format,r.colorSpace),o=a.convert(r.type),c=D(r.internalFormat,i,o,r.normalized,r.colorSpace,t.isXRRenderTarget===!0),u=be(t);e.renderbufferStorageMultisample(e.RENDERBUFFER,u,c,t.width,t.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+n,e.RENDERBUFFER,s.__webglColorRenderbuffer[n])}e.bindRenderbuffer(e.RENDERBUFFER,null),t.depthBuffer&&(s.__webglDepthRenderbuffer=e.createRenderbuffer(),me(s.__webglDepthRenderbuffer,t,!0)),n.bindFramebuffer(e.FRAMEBUFFER,null)}}if(u){n.bindTexture(e.TEXTURE_CUBE_MAP,c.__webglTexture),oe(e.TEXTURE_CUBE_MAP,i);for(let n=0;n<6;n++)if(i.mipmaps.length>0)for(let r=0;r<i.mipmaps.length;r++)U(s.__webglFramebuffer[n][r],t,i,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+n,r);else U(s.__webglFramebuffer[n],t,i,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+n,0);C(i)?w(e.TEXTURE_CUBE_MAP):i.mipmaps.length>0&&e.texParameteri(e.TEXTURE_CUBE_MAP,e.TEXTURE_MAX_LEVEL,i.mipmaps.length-1),n.unbindTexture()}else if(d){for(let i=0,a=l.length;i<a;i++){let a=l[i],o=r.get(a),c=e.TEXTURE_2D;(t.isWebGL3DRenderTarget||t.isWebGLArrayRenderTarget)&&(c=t.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),n.bindTexture(c,o.__webglTexture),oe(c,a),U(s.__webglFramebuffer,t,a,e.COLOR_ATTACHMENT0+i,c,0),C(a)&&w(c)}n.unbindTexture()}else{let r=e.TEXTURE_2D;if((t.isWebGL3DRenderTarget||t.isWebGLArrayRenderTarget)&&(r=t.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),n.bindTexture(r,c.__webglTexture),oe(r,i),i.mipmaps.length>0)for(let n=0;n<i.mipmaps.length;n++)U(s.__webglFramebuffer[n],t,i,e.COLOR_ATTACHMENT0,r,n);else U(s.__webglFramebuffer,t,i,e.COLOR_ATTACHMENT0,r,0);C(i)?w(r):i.mipmaps.length>0&&e.texParameteri(r,e.TEXTURE_MAX_LEVEL,i.mipmaps.length-1),n.unbindTexture()}t.depthBuffer&&ge(t)},this.updateRenderTargetMipmap=function(e){let t=e.textures;for(let i=0,a=t.length;i<a;i++){let a=t[i];if(C(a)&&a.mipmapsAutoUpdate===!0){let t=E(e),i=r.get(a).__webglTexture;n.bindTexture(t,i),w(t),n.unbindTexture()}}},this.updateMultisampleRenderTarget=function(t){if(t.samples>0){if(xe(t)===!1){let i=t.textures,a=t.width,o=t.height,s=e.COLOR_BUFFER_BIT,l=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,u=r.get(t),d=i.length>1;if(d)for(let t=0;t<i.length;t++)n.bindFramebuffer(e.FRAMEBUFFER,u.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.RENDERBUFFER,null),n.bindFramebuffer(e.FRAMEBUFFER,u.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.TEXTURE_2D,null,0);n.bindFramebuffer(e.READ_FRAMEBUFFER,u.__webglMultisampledFramebuffer),t.texture.mipmaps.length>0?n.bindFramebuffer(e.DRAW_FRAMEBUFFER,u.__webglFramebuffer[0]):n.bindFramebuffer(e.DRAW_FRAMEBUFFER,u.__webglFramebuffer);for(let n=0;n<i.length;n++){if(t.resolveDepthBuffer&&(t.depthBuffer&&(s|=e.DEPTH_BUFFER_BIT),t.stencilBuffer&&t.resolveStencilBuffer&&(s|=e.STENCIL_BUFFER_BIT)),d){e.framebufferRenderbuffer(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,u.__webglColorRenderbuffer[n]);let t=r.get(i[n]).__webglTexture;e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t,0)}e.blitFramebuffer(0,0,a,o,0,0,a,o,s,e.NEAREST),c===!0&&(_e.length=0,_e.push(e.COLOR_ATTACHMENT0+n),t.depthBuffer&&t.storeMultisampledDepthBuffer===!1&&_e.push(l),e.invalidateFramebuffer(e.READ_FRAMEBUFFER,_e))}if(n.bindFramebuffer(e.READ_FRAMEBUFFER,null),n.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),d)for(let t=0;t<i.length;t++){n.bindFramebuffer(e.FRAMEBUFFER,u.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.RENDERBUFFER,u.__webglColorRenderbuffer[t]);let a=r.get(i[t]).__webglTexture;n.bindFramebuffer(e.FRAMEBUFFER,u.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+t,e.TEXTURE_2D,a,0)}n.bindFramebuffer(e.DRAW_FRAMEBUFFER,u.__webglMultisampledFramebuffer)}else if(t.depthBuffer&&t.storeMultisampledDepthBuffer===!1&&c){let n=t.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER,[n])}}},this.setupDepthRenderbuffer=ge,this.setupFrameBufferTexture=U,this.useMultisampledRTT=xe,this.dispose=function(){for(let e of v){let t=e.deref();t!==void 0&&(t.isRenderTarget===!0?L(t):I(t))}v.clear(),m.clear()}}function Ji(e,t){function n(n,r=``){let i,a=u.getTransfer(r);if(n===1009)return e.UNSIGNED_BYTE;if(n===1017)return e.UNSIGNED_SHORT_4_4_4_4;if(n===1018)return e.UNSIGNED_SHORT_5_5_5_1;if(n===35902)return e.UNSIGNED_INT_5_9_9_9_REV;if(n===35899)return e.UNSIGNED_INT_10F_11F_11F_REV;if(n===1010)return e.BYTE;if(n===1011)return e.SHORT;if(n===1012)return e.UNSIGNED_SHORT;if(n===1013)return e.INT;if(n===1014)return e.UNSIGNED_INT;if(n===1015)return e.FLOAT;if(n===1016)return e.HALF_FLOAT;if(n===1021)return e.ALPHA;if(n===1022)return e.RGB;if(n===1023)return e.RGBA;if(n===1026)return e.DEPTH_COMPONENT;if(n===1027)return e.DEPTH_STENCIL;if(n===1028)return e.RED;if(n===1029)return e.RED_INTEGER;if(n===1030)return e.RG;if(n===1031)return e.RG_INTEGER;if(n===1033)return e.RGBA_INTEGER;if(n===33776||n===33777||n===33778||n===33779){if(a===`srgb`){if(i=t.get(`WEBGL_compressed_texture_s3tc_srgb`),i!==null){if(n===33776)return i.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null}else if(i=t.get(`WEBGL_compressed_texture_s3tc`),i!==null){if(n===33776)return i.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null}if(n===35840||n===35841||n===35842||n===35843){if(i=t.get(`WEBGL_compressed_texture_pvrtc`),i!==null){if(n===35840)return i.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===35841)return i.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===35842)return i.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===35843)return i.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null}if(n===36196||n===37492||n===37496||n===37488||n===37489||n===37490||n===37491){if(i=t.get(`WEBGL_compressed_texture_etc`),i!==null){if(n===36196||n===37492)return a===`srgb`?i.COMPRESSED_SRGB8_ETC2:i.COMPRESSED_RGB8_ETC2;if(n===37496)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:i.COMPRESSED_RGBA8_ETC2_EAC;if(n===37488)return i.COMPRESSED_R11_EAC;if(n===37489)return i.COMPRESSED_SIGNED_R11_EAC;if(n===37490)return i.COMPRESSED_RG11_EAC;if(n===37491)return i.COMPRESSED_SIGNED_RG11_EAC}else return null}if(n===37808||n===37809||n===37810||n===37811||n===37812||n===37813||n===37814||n===37815||n===37816||n===37817||n===37818||n===37819||n===37820||n===37821){if(i=t.get(`WEBGL_compressed_texture_astc`),i!==null){if(n===37808)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:i.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===37809)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:i.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===37810)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:i.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===37811)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:i.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===37812)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:i.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===37813)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:i.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===37814)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:i.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===37815)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:i.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===37816)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:i.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===37817)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:i.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===37818)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:i.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===37819)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:i.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===37820)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:i.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===37821)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:i.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null}if(n===36492||n===36494||n===36495){if(i=t.get(`EXT_texture_compression_bptc`),i!==null){if(n===36492)return a===`srgb`?i.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:i.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===36494)return i.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===36495)return i.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null}if(n===36283||n===36284||n===36285||n===36286){if(i=t.get(`EXT_texture_compression_rgtc`),i!==null){if(n===36283)return i.COMPRESSED_RED_RGTC1_EXT;if(n===36284)return i.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===36285)return i.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===36286)return i.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null}return n===1020?e.UNSIGNED_INT_24_8:e[n]===void 0?null:e[n]}return{convert:n}}var Yi=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,Xi=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,Zi=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new we(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new et({vertexShader:Yi,fragmentShader:Xi,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new V(new Ae(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},Qi=class extends ge{constructor(e,t){super();let n=this,r=null,a=1,o=null,s=`local-floor`,l=1,u=null,d=null,f=null,p=null,m=null,g=null,_=typeof XRWebGLBinding<`u`,v=new Zi,y={},b=t.getContextAttributes(),x=null,S=null,C=[],w=[],T=new H,D=null,O=null,k=new j;k.viewport=new E;let A=new j;A.viewport=new E;let M=[k,A],N=new ot,P=null,F=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(e){let t=C[e];return t===void 0&&(t=new c,C[e]=t),t.getTargetRaySpace()},this.getControllerGrip=function(e){let t=C[e];return t===void 0&&(t=new c,C[e]=t),t.getGripSpace()},this.getHand=function(e){let t=C[e];return t===void 0&&(t=new c,C[e]=t),t.getHandSpace()};function L(e){let t=w.indexOf(e.inputSource);if(t===-1)return;let n=C[t];n!==void 0&&(n.update(e.inputSource,e.frame,u||o),n.dispatchEvent({type:e.type,data:e.inputSource}))}function ee(){r.removeEventListener(`select`,L),r.removeEventListener(`selectstart`,L),r.removeEventListener(`selectend`,L),r.removeEventListener(`squeeze`,L),r.removeEventListener(`squeezestart`,L),r.removeEventListener(`squeezeend`,L),r.removeEventListener(`end`,ee),r.removeEventListener(`inputsourceschange`,te);for(let e=0;e<C.length;e++){let t=w[e];t!==null&&(w[e]=null,C[e].disconnect(t))}P=null,F=null,v.reset();for(let e in y)delete y[e];if(e.setRenderTarget(x),m=null,p=null,f=null,r=null,S=null,V.stop(),n.isPresenting=!1,e.setPixelRatio(D),e.setSize(T.width,T.height,!1),O!==null){let e=O.camera;e.fov=O.fov,e.zoom=O.zoom,e.updateProjectionMatrix(),O=null}n.dispatchEvent({type:`sessionend`})}this.setFramebufferScaleFactor=function(e){a=e,n.isPresenting===!0&&Fe(`WebXRManager: Cannot change framebuffer scale while presenting.`)},this.setReferenceSpaceType=function(e){s=e,n.isPresenting===!0&&Fe(`WebXRManager: Cannot change reference space type while presenting.`)},this.getReferenceSpace=function(){return u||o},this.setReferenceSpace=function(e){u=e},this.getBaseLayer=function(){return p===null?m:p},this.getBinding=function(){return f===null&&_&&(f=new XRWebGLBinding(r,t)),f},this.getFrame=function(){return g},this.getSession=function(){return r},this.setSession=async function(c){if(r=c,r!==null){if(x=e.getRenderTarget(),r.addEventListener(`select`,L),r.addEventListener(`selectstart`,L),r.addEventListener(`selectend`,L),r.addEventListener(`squeeze`,L),r.addEventListener(`squeezestart`,L),r.addEventListener(`squeezeend`,L),r.addEventListener(`end`,ee),r.addEventListener(`inputsourceschange`,te),b.xrCompatible!==!0&&await t.makeXRCompatible(),D=e.getPixelRatio(),e.getSize(T),_&&`createProjectionLayer`in XRWebGLBinding.prototype){let n=null,o=null,s=null;b.depth&&(s=b.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,n=b.stencil?ue:I,o=b.stencil?ie:i);let c={colorFormat:t.RGBA8,depthFormat:s,scaleFactor:a};f=this.getBinding(),p=f.createProjectionLayer(c),r.updateRenderState({layers:[p]}),e.setPixelRatio(1),e.setSize(p.textureWidth,p.textureHeight,!1),S=new Wt(p.textureWidth,p.textureHeight,{format:st,type:h,depthTexture:new Ut(p.textureWidth,p.textureHeight,o,void 0,void 0,void 0,void 0,void 0,void 0,n),stencilBuffer:b.stencil,colorSpace:e.outputColorSpace,samples:b.antialias?4:0,resolveDepthBuffer:p.ignoreDepthValues===!1,resolveStencilBuffer:p.ignoreDepthValues===!1,storeMultisampledDepthBuffer:p.ignoreDepthValues===!1,storeMultisampledStencilBuffer:p.ignoreDepthValues===!1})}else{let n={antialias:b.antialias,alpha:!0,depth:b.depth,stencil:b.stencil,framebufferScaleFactor:a};m=new XRWebGLLayer(r,t,n),r.updateRenderState({baseLayer:m}),e.setPixelRatio(1),e.setSize(m.framebufferWidth,m.framebufferHeight,!1),S=new Wt(m.framebufferWidth,m.framebufferHeight,{format:st,type:h,colorSpace:e.outputColorSpace,stencilBuffer:b.stencil,resolveDepthBuffer:m.ignoreDepthValues===!1,resolveStencilBuffer:m.ignoreDepthValues===!1,storeMultisampledDepthBuffer:m.ignoreDepthValues===!1,storeMultisampledStencilBuffer:m.ignoreDepthValues===!1})}S.isXRRenderTarget=!0,this.setFoveation(l),u=null,o=await r.requestReferenceSpace(s),V.setContext(r),V.start(),n.isPresenting=!0,n.dispatchEvent({type:`sessionstart`})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return v.getDepthTexture()};function te(e){for(let t=0;t<e.removed.length;t++){let n=e.removed[t],r=w.indexOf(n);r>=0&&(w[r]=null,C[r].disconnect(n))}for(let t=0;t<e.added.length;t++){let n=e.added[t],r=w.indexOf(n);if(r===-1){for(let e=0;e<C.length;e++)if(e>=w.length){w.push(n),r=e;break}else if(w[e]===null){w[e]=n,r=e;break}if(r===-1)break}let i=C[r];i&&i.connect(n)}}function R(e,t){t===null?e.matrixWorld.copy(e.matrix):e.matrixWorld.multiplyMatrices(t.matrixWorld,e.matrix),e.matrixWorldInverse.copy(e.matrixWorld).invert()}this.updateCamera=function(e){if(r===null)return;let t=e.near,n=e.far;v.texture!==null&&(v.depthNear>0&&(t=v.depthNear),v.depthFar>0&&(n=v.depthFar)),N.near=A.near=k.near=t,N.far=A.far=k.far=n,(P!==N.near||F!==N.far)&&(r.updateRenderState({depthNear:N.near,depthFar:N.far}),P=N.near,F=N.far),N.layers.mask=e.layers.mask|6,k.layers.mask=N.layers.mask&-5,A.layers.mask=N.layers.mask&-3;let i=e.parent,a=N.cameras;R(N,i);for(let e=0;e<a.length;e++)R(a[e],i);N.projectionMatrix.copy(k.projectionMatrix),N.projectionMatrixInverse.copy(k.projectionMatrixInverse),O===null&&e.isPerspectiveCamera&&(O={camera:e,fov:e.fov,zoom:e.zoom}),z(e,N,i)};function z(e,t,n){n===null?e.matrix.copy(t.matrixWorld):(e.matrix.copy(n.matrixWorld),e.matrix.invert(),e.matrix.multiply(t.matrixWorld)),e.matrix.decompose(e.position,e.quaternion,e.scale),e.updateMatrixWorld(!0),e.projectionMatrix.copy(t.projectionMatrix),e.projectionMatrixInverse.copy(t.projectionMatrixInverse),e.isPerspectiveCamera&&(e.fov=ze*2*Math.atan(1/e.projectionMatrix.elements[5]),e.zoom=1)}this.getCamera=function(){return N},this.getFoveation=function(){if(p!==null||m!==null)return l},this.setFoveation=function(e){l=e,p!==null&&(p.fixedFoveation=e),m!==null&&m.fixedFoveation!==void 0&&(m.fixedFoveation=e)},this.hasDepthSensing=function(){return v.texture!==null},this.getDepthSensingMesh=function(){return v.getMesh(N)},this.getCameraTexture=function(e){return y[e]};let B=null;function ne(t,i){if(d=i.getViewerPose(u||o),g=i,d!==null){let t=d.views;m!==null&&(e.setRenderTargetFramebuffer(S,m.framebuffer),e.setRenderTarget(S));let i=!1;t.length!==N.cameras.length&&(N.cameras.length=0,i=!0);for(let n=0;n<t.length;n++){let r=t[n],a=null;if(m!==null)a=m.getViewport(r);else{let t=f.getViewSubImage(p,r);a=t.viewport,n===0&&(e.setRenderTargetTextures(S,t.colorTexture,t.depthStencilTexture),e.setRenderTarget(S))}let o=M[n];o===void 0&&(o=new j,o.layers.enable(n),o.viewport=new E,M[n]=o),o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.projectionMatrix.fromArray(r.projectionMatrix),o.projectionMatrixInverse.copy(o.projectionMatrix).invert(),o.viewport.set(a.x,a.y,a.width,a.height),n===0&&(N.matrix.copy(o.matrix),N.matrix.decompose(N.position,N.quaternion,N.scale)),i===!0&&N.cameras.push(o)}let a=r.enabledFeatures;if(a&&a.includes(`depth-sensing`)&&r.depthUsage==`gpu-optimized`&&_){f=n.getBinding();let e=f.getDepthInformation(t[0]);e&&e.isValid&&e.texture&&v.init(e,r.renderState)}if(a&&a.includes(`camera-access`)&&_){e.state.unbindTexture(),f=n.getBinding();for(let e=0;e<t.length;e++){let n=t[e].camera;if(n){let e=y[n];e||(e=new we,y[n]=e);let t=f.getCameraImage(n);e.sourceTexture=t}}}}for(let e=0;e<C.length;e++){let t=w[e],n=C[e];t!==null&&n!==void 0&&n.update(t,i,u||o)}B&&B(t,i),i.detectedPlanes&&n.dispatchEvent({type:`planesdetected`,data:i}),g=null}let V=new Yt;V.setAnimationLoop(ne),this.setAnimationLoop=function(e){B=e},this.dispose=function(){}}},$i=new z,ea=new rt;ea.set(-1,0,0,0,1,0,0,0,1);function ta(e,t){function n(e,t){e.matrixAutoUpdate===!0&&e.updateMatrix(),t.value.copy(e.matrix)}function r(t,n){n.color.getRGB(t.fogColor.value,bt(e)),n.isFog?(t.fogNear.value=n.near,t.fogFar.value=n.far):n.isFogExp2&&(t.fogDensity.value=n.density)}function i(e,t,n,r,i){t.isNodeMaterial?t.uniformsNeedUpdate=!1:t.isMeshBasicMaterial?a(e,t):t.isMeshLambertMaterial?(a(e,t),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)):t.isMeshToonMaterial?(a(e,t),d(e,t)):t.isMeshPhongMaterial?(a(e,t),u(e,t),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)):t.isMeshStandardMaterial?(a(e,t),f(e,t),t.isMeshPhysicalMaterial&&p(e,t,i)):t.isMeshMatcapMaterial?(a(e,t),m(e,t)):t.isMeshDepthMaterial?a(e,t):t.isMeshDistanceMaterial?(a(e,t),h(e,t)):t.isMeshNormalMaterial?a(e,t):t.isLineBasicMaterial?(o(e,t),t.isLineDashedMaterial&&s(e,t)):t.isPointsMaterial?c(e,t,n,r):t.isSpriteMaterial?l(e,t):t.isShadowMaterial?(e.color.value.copy(t.color),e.opacity.value=t.opacity):t.isShaderMaterial&&(t.uniformsNeedUpdate=!1)}function a(e,r){e.opacity.value=r.opacity,r.color&&e.diffuse.value.copy(r.color),r.emissive&&e.emissive.value.copy(r.emissive).multiplyScalar(r.emissiveIntensity),r.map&&(e.map.value=r.map,n(r.map,e.mapTransform)),r.alphaMap&&(e.alphaMap.value=r.alphaMap,n(r.alphaMap,e.alphaMapTransform)),r.bumpMap&&(e.bumpMap.value=r.bumpMap,n(r.bumpMap,e.bumpMapTransform),e.bumpScale.value=r.bumpScale,r.side===1&&(e.bumpScale.value*=-1)),r.normalMap&&(e.normalMap.value=r.normalMap,n(r.normalMap,e.normalMapTransform),e.normalScale.value.copy(r.normalScale),r.side===1&&e.normalScale.value.negate()),r.displacementMap&&(e.displacementMap.value=r.displacementMap,n(r.displacementMap,e.displacementMapTransform),e.displacementScale.value=r.displacementScale,e.displacementBias.value=r.displacementBias),r.emissiveMap&&(e.emissiveMap.value=r.emissiveMap,n(r.emissiveMap,e.emissiveMapTransform)),r.specularMap&&(e.specularMap.value=r.specularMap,n(r.specularMap,e.specularMapTransform)),r.alphaTest>0&&(e.alphaTest.value=r.alphaTest);let i=t.get(r),a=i.envMap,o=i.envMapRotation;a&&(e.envMap.value=a,e.envMapRotation.value.setFromMatrix4($i.makeRotationFromEuler(o)).transpose(),a.isCubeTexture&&a.isRenderTargetTexture===!1&&e.envMapRotation.value.premultiply(ea),e.reflectivity.value=r.reflectivity,e.ior.value=r.ior,e.refractionRatio.value=r.refractionRatio),r.lightMap&&(e.lightMap.value=r.lightMap,e.lightMapIntensity.value=r.lightMapIntensity,n(r.lightMap,e.lightMapTransform)),r.aoMap&&(e.aoMap.value=r.aoMap,e.aoMapIntensity.value=r.aoMapIntensity,n(r.aoMap,e.aoMapTransform))}function o(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform))}function s(e,t){e.dashSize.value=t.dashSize,e.totalSize.value=t.dashSize+t.gapSize,e.scale.value=t.scale}function c(e,t,r,i){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.size.value=t.size*r,e.scale.value=i*.5,t.map&&(e.map.value=t.map,n(t.map,e.uvTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function l(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.rotation.value=t.rotation,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function u(e,t){e.specular.value.copy(t.specular),e.shininess.value=Math.max(t.shininess,1e-4)}function d(e,t){t.gradientMap&&(e.gradientMap.value=t.gradientMap)}function f(e,t){e.metalness.value=t.metalness,t.metalnessMap&&(e.metalnessMap.value=t.metalnessMap,n(t.metalnessMap,e.metalnessMapTransform)),e.roughness.value=t.roughness,t.roughnessMap&&(e.roughnessMap.value=t.roughnessMap,n(t.roughnessMap,e.roughnessMapTransform)),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)}function p(e,t,r){e.ior.value=t.ior,t.diffuseRoughness>0&&(e.diffuseRoughness.value=t.diffuseRoughness,t.diffuseRoughnessMap&&(e.diffuseRoughnessMap.value=t.diffuseRoughnessMap,n(t.diffuseRoughnessMap,e.diffuseRoughnessMapTransform))),t.sheen>0&&(e.sheenColor.value.copy(t.sheenColor).multiplyScalar(t.sheen),e.sheenRoughness.value=t.sheenRoughness,t.sheenColorMap&&(e.sheenColorMap.value=t.sheenColorMap,n(t.sheenColorMap,e.sheenColorMapTransform)),t.sheenRoughnessMap&&(e.sheenRoughnessMap.value=t.sheenRoughnessMap,n(t.sheenRoughnessMap,e.sheenRoughnessMapTransform))),t.clearcoat>0&&(e.clearcoat.value=t.clearcoat,e.clearcoatRoughness.value=t.clearcoatRoughness,t.clearcoatMap&&(e.clearcoatMap.value=t.clearcoatMap,n(t.clearcoatMap,e.clearcoatMapTransform)),t.clearcoatRoughnessMap&&(e.clearcoatRoughnessMap.value=t.clearcoatRoughnessMap,n(t.clearcoatRoughnessMap,e.clearcoatRoughnessMapTransform)),t.clearcoatNormalMap&&(e.clearcoatNormalMap.value=t.clearcoatNormalMap,n(t.clearcoatNormalMap,e.clearcoatNormalMapTransform),e.clearcoatNormalScale.value.copy(t.clearcoatNormalScale),t.side===1&&e.clearcoatNormalScale.value.negate())),t.dispersion>0&&(e.dispersion.value=t.dispersion),t.retroreflectivity>0&&(e.retroreflectivity.value=t.retroreflectivity),t.iridescence>0&&(e.iridescence.value=t.iridescence,e.iridescenceIOR.value=t.iridescenceIOR,e.iridescenceThicknessMinimum.value=t.iridescenceThicknessMinimum,e.iridescenceThicknessMaximum.value=t.iridescenceThicknessMaximum,t.iridescenceMap&&(e.iridescenceMap.value=t.iridescenceMap,n(t.iridescenceMap,e.iridescenceMapTransform)),t.iridescenceThicknessMap&&(e.iridescenceThicknessMap.value=t.iridescenceThicknessMap,n(t.iridescenceThicknessMap,e.iridescenceThicknessMapTransform))),t.transmission>0&&(e.transmission.value=t.transmission,e.transmissionSamplerMap.value=r.texture,e.transmissionSamplerSize.value.set(r.width,r.height),t.transmissionMap&&(e.transmissionMap.value=t.transmissionMap,n(t.transmissionMap,e.transmissionMapTransform)),e.thickness.value=t.thickness,t.thicknessMap&&(e.thicknessMap.value=t.thicknessMap,n(t.thicknessMap,e.thicknessMapTransform)),e.attenuationDistance.value=t.attenuationDistance,e.attenuationColor.value.copy(t.attenuationColor)),t.anisotropy>0&&(e.anisotropyVector.value.set(t.anisotropy*Math.cos(t.anisotropyRotation),t.anisotropy*Math.sin(t.anisotropyRotation)),t.anisotropyMap&&(e.anisotropyMap.value=t.anisotropyMap,n(t.anisotropyMap,e.anisotropyMapTransform))),e.specularIntensity.value=t.specularIntensity,e.specularColor.value.copy(t.specularColor),t.specularColorMap&&(e.specularColorMap.value=t.specularColorMap,n(t.specularColorMap,e.specularColorMapTransform)),t.specularIntensityMap&&(e.specularIntensityMap.value=t.specularIntensityMap,n(t.specularIntensityMap,e.specularIntensityMapTransform))}function m(e,t){t.matcap&&(e.matcap.value=t.matcap)}function h(e,n){let r=t.get(n).light;e.referencePosition.value.setFromMatrixPosition(r.matrixWorld),e.nearDistance.value=r.shadow.camera.near,e.farDistance.value=r.shadow.camera.far}return{refreshFogUniforms:r,refreshMaterialUniforms:i}}function na(e,t,n,r){let i={},a={};function o(e,t){let n=t.program;r.uniformBlockBinding(e,n,i[e.id])}function s(e,n){let o=i[e.id];o===void 0&&(m(e),o=c(e),i[e.id]=o,e.addEventListener(`dispose`,g));let s=n.program;r.updateUBOMapping(e,s);let u=t.render.frame;a[e.id]!==u&&(l(e),a[e.id]=u)}function c(t){let n=e.createBuffer(),r=t.__size,i=t.usage;return e.bindBuffer(e.UNIFORM_BUFFER,n),e.bufferData(e.UNIFORM_BUFFER,r,i),e.bindBuffer(e.UNIFORM_BUFFER,null),n}function l(t){let n=i[t.id],r=t.uniforms,a=t.__cache;e.bindBuffer(e.UNIFORM_BUFFER,n);for(let e=0,t=r.length;e<t;e++){let t=r[e];if(Array.isArray(t))for(let n=0,r=t.length;n<r;n++)u(t[n],e,n,a);else u(t,e,0,a)}e.bindBuffer(e.UNIFORM_BUFFER,null)}function u(t,n,r,i){if(f(t,n,r,i)===!0){let n=t.__offset,r=t.value;if(Array.isArray(r)){let e=0;for(let n=0;n<r.length;n++){let i=r[n],a=h(i,!0);d(i,t.__data,e),e+=a.storage/Float32Array.BYTES_PER_ELEMENT}}else d(r,t.__data,0);e.bufferSubData(e.UNIFORM_BUFFER,n,t.__data)}}function d(e,t,n){typeof e==`number`||typeof e==`boolean`?t[n]=e:e.isMatrix3?(t[n]=e.elements[0],t[n+1]=e.elements[1],t[n+2]=e.elements[2],t[n+3]=0,t[n+4]=e.elements[3],t[n+5]=e.elements[4],t[n+6]=e.elements[5],t[n+7]=0,t[n+8]=e.elements[6],t[n+9]=e.elements[7],t[n+10]=e.elements[8],t[n+11]=0):ArrayBuffer.isView(e)?t.set(e.subarray(0,t.length-n),n):e.toArray(t,n)}function f(e,t,n,r){let i=e.value,a=t+`_`+n;if(Array.isArray(i)){r[a]===void 0&&(r[a]=[]);let e=r[a],t=!1;for(let n=0;n<i.length;n++)p(i[n],e,n)===!0&&(t=!0);return t}return p(i,r,a)}function p(e,t,n){if(t[n]===void 0)return t[n]=typeof e==`number`||typeof e==`boolean`?e:ArrayBuffer.isView(e)?e.slice():e.clone(),!0;{let r=t[n];if(typeof e==`number`||typeof e==`boolean`){if(r!==e)return t[n]=e,!0}else if(ArrayBuffer.isView(e))return!0;else if(r.equals(e)===!1)return r.copy(e),!0}return!1}function m(e){let t=e.uniforms,n=0;for(let e=0,r=t.length;e<r;e++){let r=Array.isArray(t[e])?t[e]:[t[e]];for(let i=0,a=r.length;i<a;i++){let a=r[i],o=Array.isArray(a.value)?a.value:[a.value],s=Array.isArray(t[e])||Array.isArray(a.value),c=n;for(let e=0,t=o.length;e<t;e++){let t=h(o[e],s),r=n%16,i=r%t.boundary,a=r+i;n+=i,a!==0&&16-a<t.storage&&(n+=16-a),e===0&&(c=n),n+=t.storage}a.__data=new(a.type===`int`?Int32Array:a.type===`uint`?Uint32Array:Float32Array)((n-c)/Float32Array.BYTES_PER_ELEMENT),a.__offset=c}}let r=n%16;return r>0&&(n+=16-r),e.__size=n,e.__cache={},this}function h(e,t){let n={boundary:0,storage:0};return typeof e==`number`||typeof e==`boolean`?(n.boundary=4,n.storage=4):e.isVector2?(n.boundary=8,n.storage=8):e.isVector3||e.isColor?(n.boundary=16,n.storage=12):e.isVector4?(n.boundary=16,n.storage=16):e.isMatrix3?(n.boundary=16,n.storage=48):e.isMatrix4?(n.boundary=16,n.storage=64):e.isTexture?Fe(`WebGLRenderer: Texture samplers can not be part of an uniforms group.`):ArrayBuffer.isView(e)?(n.boundary=16,n.storage=e.byteLength):Fe(`WebGLRenderer: Unsupported uniform value type.`,e),t===!0&&(n.boundary=16,n.storage=Math.ceil(n.storage/16)*16),n}function g(t){let n=t.target;n.removeEventListener(`dispose`,g),e.deleteBuffer(i[n.id]),delete i[n.id],delete a[n.id]}function _(){for(let t in i)e.deleteBuffer(i[t]);i={},a={}}return{bind:o,update:s,dispose:_}}var ra=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),ia=null;function aa(){return ia===null&&(ia=new oe(ra,16,16,s,Je),ia.name=`DFG_LUT`,ia.minFilter=pe,ia.magFilter=pe,ia.wrapS=Lt,ia.wrapT=Lt,ia.generateMipmaps=!1,ia.needsUpdate=!0),ia}var oa=class{constructor(e={}){let{canvas:t=w(),context:n=null,depth:r=!0,stencil:a=!1,alpha:o=!1,antialias:s=!1,premultipliedAlpha:c=!0,preserveDrawingBuffer:l=!1,powerPreference:d=`default`,failIfMajorPerformanceCaveat:p=!1,reversedDepthBuffer:m=!1,outputBufferType:g=h}=e;this.isWebGLRenderer=!0;let _;if(n!==null){if(typeof WebGLRenderingContext<`u`&&n instanceof WebGLRenderingContext)throw Error(`THREE.WebGLRenderer: WebGL 1 is not supported since r163.`);_=n.getContextAttributes().alpha}else _=o;let y=g,b=new Set([At,xe,yt]),x=new Set([h,i,ne,ie,nt,R]),S=new Uint32Array(4),C=new Int32Array(4),T={textures:[],min:[],max:[],resolution:[]},D=null,O=null,k=[],j=[],M=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=0,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let N=this,P=!1,F=null,I=null,L=null,ee=null;this._outputColorSpace=Dt;let te=0,B=0,V=null,re=-1,ae=null,oe=new E,H=new E,se=null,ce=new U(0),le=0,ue=t.width,fe=t.height,pe=1,me=null,he=null,ge=new E(0,0,ue,fe),_e=new E(0,0,ue,fe),ve=!1,ye=new De,be=new Pe,Se=!1,Ce=!1,we=new z,Ee=new v,Oe=new E,Ae={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},je=!1;function Me(){return V===null?pe:1}let W=n;function Ne(e,n){return t.getContext(e,n)}let Ie,Le,G,Re,K,ze,Be,Ve,He,Ue,We,Ge,Ke,qe,Ye,Xe,Ze,Qe,$e,et,tt,rt,it;try{let e={alpha:!0,depth:r,stencil:a,antialias:s,premultipliedAlpha:c,preserveDrawingBuffer:l,powerPreference:d,failIfMajorPerformanceCaveat:p};if(`setAttribute`in t&&t.setAttribute(`data-engine`,`three.js r187`),t.addEventListener(`webglcontextlost`,st,!1),t.addEventListener(`webglcontextrestored`,ct,!1),t.addEventListener(`webglcontextcreationerror`,lt,!1),W===null){let t=`webgl2`;if(W=Ne(t,e),W===null)throw Ne(t)?Error(`THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.`):Error(`THREE.WebGLRenderer: Error creating WebGL context.`)}at()}catch(e){throw t.removeEventListener(`webglcontextlost`,st,!1),t.removeEventListener(`webglcontextrestored`,ct,!1),t.removeEventListener(`webglcontextcreationerror`,lt,!1),Te(`WebGLRenderer: `+e.message),e}function at(){Ie=new En(W),Ie.init(),tt=new Ji(W,Ie),Le=new on(W,Ie,e,tt),G=new Ki(W,Ie),Le.reversedDepthBuffer&&m&&G.buffers.depth.setReversed(!0),I=W.createFramebuffer(),L=W.createFramebuffer(),ee=W.createFramebuffer(),Re=new kn(W),K=new Ei,ze=new qi(W,Ie,G,K,Le,tt,Re),Be=new Tn(N),Ve=new Xt(W),rt=new rn(W,Ve),He=new Dn(W,Ve,Re,rt),Ue=new jn(W,He,Ve,rt,Re),Qe=new An(W,Le,ze),Ye=new sn(K),We=new Ti(N,Be,Ie,Le,rt,Ye),Ge=new ta(N,K),Ke=new Ai,qe=new Li(Ie),Ze=new nn(N,Be,G,Ue,_,c),Xe=new Gi(N,Ue,Le),it=new na(W,Re,Le,G),$e=new an(W,Ie,Re),et=new On(W,Ie,Re),Re.programs=We.programs,N.capabilities=Le,N.extensions=Ie,N.properties=K,N.renderLists=Ke,N.shadowMap=Xe,N.state=G,N.info=Re}y!==1009&&(M=new Nn(y,t.width,t.height,s,r,a));let ot=new Qi(N,W);this.xr=ot,this.getContext=function(){return W},this.getContextAttributes=function(){return W.getContextAttributes()},this.forceContextLoss=function(){let e=Ie.get(`WEBGL_lose_context`);e&&e.loseContext()},this.forceContextRestore=function(){let e=Ie.get(`WEBGL_lose_context`);e&&e.restoreContext()},this.getPixelRatio=function(){return pe},this.setPixelRatio=function(e){e!==void 0&&(pe=e,this.setSize(ue,fe,!1))},this.getSize=function(e){return e.set(ue,fe)},this.setSize=function(e,n,r=!0){ot.isPresenting?Fe(`WebGLRenderer: Can't change size while VR device is presenting.`):(ue=e,fe=n,t.width=Math.floor(e*pe),t.height=Math.floor(n*pe),r===!0&&(t.style.width=e+`px`,t.style.height=n+`px`),M!==null&&M.setSize(t.width,t.height),this.setViewport(0,0,e,n))},this.getDrawingBufferSize=function(e){return e.set(ue*pe,fe*pe).floor()},this.setDrawingBufferSize=function(e,n,r){ue=e,fe=n,pe=r,t.width=Math.floor(e*r),t.height=Math.floor(n*r),this.setViewport(0,0,e,n)},this.setEffects=function(e){if(y===1009)Te(`WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.`);else{if(e){for(let t=0;t<e.length;t++)if(e[t].isOutputPass===!0){Fe(`WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.`);break}}M.setEffects(e||[])}},this.getCurrentViewport=function(e){return e.copy(oe)},this.getViewport=function(e){return e.copy(ge)},this.setViewport=function(e,t,n,r){e.isVector4?ge.set(e.x,e.y,e.z,e.w):ge.set(e,t,n,r),G.viewport(oe.copy(ge).multiplyScalar(Me()).round())},this.getScissor=function(e){return e.copy(_e)},this.setScissor=function(e,t,n,r){e.isVector4?_e.set(e.x,e.y,e.z,e.w):_e.set(e,t,n,r),G.scissor(H.copy(_e).multiplyScalar(Me()).round())},this.getScissorTest=function(){return ve},this.setScissorTest=function(e){G.setScissorTest(ve=e)},this.setOpaqueSort=function(e){me=e},this.setTransparentSort=function(e){he=e},this.getClearColor=function(e){return e.copy(Ze.getClearColor())},this.setClearColor=function(){Ze.setClearColor(...arguments)},this.getClearAlpha=function(){return Ze.getClearAlpha()},this.setClearAlpha=function(){Ze.setClearAlpha(...arguments)},this.clear=function(e=!0,t=!0,n=!0){let r=0;if(e){let e=!1;if(V!==null){let t=V.texture.format;e=b.has(t)}if(e){let e=V.texture.type,t=x.has(e),n=Ze.getClearColor(),r=Ze.getClearAlpha(),i=n.r,a=n.g,o=n.b;t?(S[0]=i,S[1]=a,S[2]=o,S[3]=r,W.clearBufferuiv(W.COLOR,0,S)):(C[0]=i,C[1]=a,C[2]=o,C[3]=r,W.clearBufferiv(W.COLOR,0,C))}else r|=W.COLOR_BUFFER_BIT}t&&(r|=W.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),n&&(r|=W.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(0xffffffff)),r!==0&&W.clear(r)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(e){e.setRenderer(this),F=e},this.dispose=function(){t.removeEventListener(`webglcontextlost`,st,!1),t.removeEventListener(`webglcontextrestored`,ct,!1),t.removeEventListener(`webglcontextcreationerror`,lt,!1),Ze.dispose(),Ke.dispose(),qe.dispose(),ze.dispose(),K.dispose(),Be.dispose(),Ue.dispose(),He.dispose(),rt.dispose(),it.dispose(),We.dispose(),ot.dispose(),ot.removeEventListener(`sessionstart`,ht),ot.removeEventListener(`sessionend`,gt),_t.stop()};function st(e){e.preventDefault(),A(`WebGLRenderer: Context Lost.`),P=!0}function ct(){A(`WebGLRenderer: Context Restored.`),P=!1;let e=Re.autoReset,t=Xe.enabled,n=Xe.autoUpdate,r=Xe.needsUpdate,i=Xe.type;at(),Re.autoReset=e,Xe.enabled=t,Xe.autoUpdate=n,Xe.needsUpdate=r,Xe.type=i}function lt(e){Te(`WebGLRenderer: A WebGL context could not be created. Reason: `,e.statusMessage)}function ut(e){let t=e.target;t.removeEventListener(`dispose`,ut),dt(t)}function dt(e){ft(e),K.remove(e)}function ft(e){let t=K.get(e).programs;t!==void 0&&(t.forEach(function(e){We.releaseProgram(e)}),e.isShaderMaterial&&We.releaseShaderCache(e))}this.renderBufferDirect=function(e,t,n,r,i,a){t===null&&(t=Ae);let o=i.isMesh&&i.matrixWorld.determinantAffine()<0,s=kt(e,t,n,r,i);G.setMaterial(r,o);let c=n.index,l=1;if(r.wireframe===!0){if(c=He.getWireframeAttribute(n),c===void 0)return;l=2}let u=n.drawRange,d=n.attributes.position,f=u.start*l,p=(u.start+u.count)*l;a!==null&&(f=Math.max(f,a.start*l),p=Math.min(p,(a.start+a.count)*l)),c===null?d!=null&&(f=Math.max(f,0),p=Math.min(p,d.count)):(f=Math.max(f,0),p=Math.min(p,c.count));let m=p-f;if(m<0||m===1/0)return;rt.setup(i,r,s,n,c);let h,g=$e;if(c!==null&&(h=Ve.get(c),g=et,g.setIndex(h)),i.isMesh)r.wireframe===!0?(G.setLineWidth(r.wireframeLinewidth*Me()),g.setMode(W.LINES)):g.setMode(W.TRIANGLES);else if(i.isLine){let e=r.linewidth;e===void 0&&(e=1),G.setLineWidth(e*Me()),i.isLineSegments?g.setMode(W.LINES):i.isLineLoop?g.setMode(W.LINE_LOOP):g.setMode(W.LINE_STRIP)}else i.isPoints?g.setMode(W.POINTS):i.isSprite&&g.setMode(W.TRIANGLES);if(i.isBatchedMesh){if(Ie.get(`WEBGL_multi_draw`))g.renderMultiDraw(i._multiDrawStarts,i._multiDrawCounts,i._multiDrawCount);else{let e=i._multiDrawStarts,t=i._multiDrawCounts,n=i._multiDrawCount,a=c?Ve.get(c).bytesPerElement:1,o=K.get(r).currentProgram.getUniforms();for(let r=0;r<n;r++)o.setValue(W,`_gl_DrawID`,r),g.render(e[r]/a,t[r])}}else if(i.isInstancedMesh)g.renderInstances(f,m,i.count);else if(n.isInstancedBufferGeometry){let e=n._maxInstanceCount===void 0?1/0:n._maxInstanceCount,t=Math.min(n.instanceCount,e);g.renderInstances(f,m,t)}else g.render(f,m)};function pt(e,t,n,r){F!==null&&e.isNodeMaterial&&F.setObject(r,e),Se===!0&&Ye.setState(e,n,!1),e.transparent===!0&&e.side===2&&e.forceSinglePass===!1?(e.side=1,e.needsUpdate=!0,wt(e,t,r),e.side=0,e.needsUpdate=!0,wt(e,t,r),e.side=2):wt(e,t,r)}this.compile=function(e,t,n=null){n===null&&(n=e),F!==null&&F.renderStart(e,t,n),O=qe.get(n),O.init(t),j.push(O),n.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(O.pushLight(e),e.castShadow&&O.pushShadow(e))}),e!==n&&e.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(O.pushLight(e),e.castShadow&&O.pushShadow(e))}),O.setupLights(),F!==null&&F.updateLights(O.state.lightsArray),Ce=this.localClippingEnabled,Se=Ye.init(this.clippingPlanes,Ce),Se===!0&&Ye.setGlobalState(this.clippingPlanes,t),F!==null&&Xe.render(O.state.shadowsArray,n,t);let r=new Set;return e.traverse(function(e){if(!(e.isMesh||e.isPoints||e.isLine||e.isSprite))return;let i=e.material;if(i){if(Array.isArray(i))for(let a=0;a<i.length;a++){let o=i[a];pt(o,n,t,e),r.add(o)}else pt(i,n,t,e),r.add(i)}}),O=j.pop(),F!==null&&F.renderEnd(),r},this.compileAsync=function(e,t,n=null){let r=this.compile(e,t,n);return new Promise(t=>{function n(){r.forEach(function(e){let t=K.get(e).currentProgram;(t===void 0||t.isReady())&&r.delete(e)}),r.size===0?t(e):setTimeout(n,10)}Ie.get(`KHR_parallel_shader_compile`)===null?setTimeout(n,10):n()})};let q=null;function mt(e){q&&q(e)}function ht(){_t.stop()}function gt(){_t.start()}let _t=new Yt;_t.setAnimationLoop(mt),typeof self<`u`&&_t.setContext(self),this.setAnimationLoop=function(e){q=e,ot.setAnimationLoop(e),e===null?_t.stop():_t.start()},ot.addEventListener(`sessionstart`,ht),ot.addEventListener(`sessionend`,gt),this.render=function(e,t){if(t!==void 0&&t.isCamera!==!0){Te(`WebGLRenderer.render: camera is not an instance of THREE.Camera.`);return}if(P===!0)return;F!==null&&F.renderStart(e,t);let n=ot.enabled===!0&&ot.isPresenting===!0,r=M!==null&&(V===null||n)&&M.begin(N,V);if(e.matrixWorldAutoUpdate===!0&&e.updateMatrixWorld(),t.parent===null&&t.matrixWorldAutoUpdate===!0&&t.updateMatrixWorld(),ot.enabled===!0&&ot.isPresenting===!0&&(M===null||M.isCompositing()===!1)&&(ot.cameraAutoUpdate===!0&&ot.updateCamera(t),t=ot.getCamera()),e.isScene===!0&&e.onBeforeRender(N,e,t,V),O=qe.get(e,j.length),O.init(t),O.state.textureUnits=ze.getTextureUnits(),j.push(O),we.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),t.isArrayCamera?be.setFromArrayCamera(t):ye.setFromProjectionMatrix(we,de,t.reversedDepth),Ce=this.localClippingEnabled,Se=Ye.init(this.clippingPlanes,Ce),D=Ke.get(e,k.length),D.init(),k.push(D),this.info.render.frame++,ot.enabled===!0&&ot.isPresenting===!0){let e=N.xr.getDepthSensingMesh();e!==null&&vt(e,t,-1/0,N.sortObjects)}vt(e,t,0,N.sortObjects),D.finish(),F!==null&&F.updateLights(O.state.lightsArray),N.sortObjects===!0&&D.sort(me,he),je=ot.enabled===!1||ot.isPresenting===!1||ot.hasDepthSensing()===!1,je&&Ze.addToRenderList(D,e),this.info.autoReset===!0&&this.info.reset(),Se===!0&&Ye.beginShadows();let i=O.state.shadowsArray;if(Xe.render(i,e,t),Se===!0&&Ye.endShadows(),(r&&M.hasRenderPass())===!1){let n=D.opaque,r=D.transmissive;if(O.setupLights(),t.isArrayCamera){let i=t.cameras;if(r.length>0)for(let t=0,a=i.length;t<a;t++)J(n,r,e,i[t]);je&&Ze.render(e);for(let t=0,n=i.length;t<n;t++){let n=i[t];bt(D,e,n,n.viewport)}}else r.length>0&&J(n,r,e,t),je&&Ze.render(e),bt(D,e,t)}V!==null&&B===0&&(ze.updateMultisampleRenderTarget(V),ze.updateRenderTargetMipmap(V)),r&&M.end(N),e.isScene===!0&&e.onAfterRender(N,e,t),rt.resetDefaultState(),re=-1,ae=null,j.pop(),j.length>0?(O=j[j.length-1],ze.setTextureUnits(O.state.textureUnits),Se===!0&&Ye.setGlobalState(N.clippingPlanes,O.state.camera)):O=null,k.pop(),D=k.length>0?k[k.length-1]:null,F!==null&&F.renderEnd()};function vt(e,t,n,r){if(e.visible===!1)return;if(e.layers.test(t.layers)){if(e.isGroup)n=e.renderOrder;else if(e.isLOD)e.autoUpdate===!0&&e.update(t);else if(e.isLight)O.pushLight(e),e.castShadow&&O.pushShadow(e);else if(e.isSprite){let i=t.isArrayCamera?be:ye;if(!e.frustumCulled||e.intersectsFrustum(i)){r&&Oe.setFromMatrixPosition(e.matrixWorld).applyMatrix4(we);let i=Ue.update(e),a=e.material;a.visible&&D.push(e,i,a,n,Oe.z,null,t)}}else if(e.isMesh||e.isLine||e.isPoints){let i=t.isArrayCamera?be:ye;if(!e.frustumCulled||e.intersectsFrustum(i)){let i=Ue.update(e),a=e.material;if(r&&(e.boundingSphere===void 0?(i.boundingSphere===null&&i.computeBoundingSphere(),Oe.copy(i.boundingSphere.center)):(e.boundingSphere===null&&e.computeBoundingSphere(),Oe.copy(e.boundingSphere.center)),Oe.applyMatrix4(e.matrixWorld).applyMatrix4(we)),Array.isArray(a)){let r=i.groups;for(let o=0,s=r.length;o<s;o++){let s=r[o],c=a[s.materialIndex];c&&c.visible&&D.push(e,i,c,n,Oe.z,s,t)}}else a.visible&&D.push(e,i,a,n,Oe.z,null,t)}}}let i=e.children;for(let e=0,a=i.length;e<a;e++)vt(i[e],t,n,r)}function bt(e,t,n,r){let{opaque:i,transmissive:a,transparent:o}=e;O.setupLightsView(n),Se===!0&&Ye.setGlobalState(N.clippingPlanes,n),r&&G.viewport(oe.copy(r)),i.length>0&&xt(i,t,n),a.length>0&&xt(a,t,n),o.length>0&&xt(o,t,n),G.buffers.depth.setTest(!0),G.buffers.depth.setMask(!0),G.buffers.color.setMask(!0),G.setPolygonOffset(!1)}function J(e,t,n,r){if((n.isScene===!0?n.overrideMaterial:null)!==null)return;if(O.state.transmissionRenderTarget[r.id]===void 0){let e=Ie.has(`EXT_color_buffer_half_float`)||Ie.has(`EXT_color_buffer_float`);O.state.transmissionRenderTarget[r.id]=new Wt(1,1,{generateMipmaps:!0,type:e?Je:h,minFilter:f,samples:Math.max(4,Le.samples),stencilBuffer:a,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:u.workingColorSpace})}let i=O.state.transmissionRenderTarget[r.id],o=r.viewport||oe;i.setSize(o.z*N.transmissionResolutionScale,o.w*N.transmissionResolutionScale);let s=N.getRenderTarget(),c=N.getActiveCubeFace(),l=N.getActiveMipmapLevel();N.setRenderTarget(i),N.getClearColor(ce),le=N.getClearAlpha(),le<1&&N.setClearColor(0xffffff,.5),N.clear(),je&&Ze.render(n);let d=N.toneMapping;N.toneMapping=0;let p=r.viewport;if(r.viewport!==void 0&&(r.viewport=void 0),O.setupLightsView(r),Se===!0&&Ye.setGlobalState(N.clippingPlanes,r),xt(e,n,r),ze.updateMultisampleRenderTarget(i),ze.updateRenderTargetMipmap(i),Ie.has(`WEBGL_multisampled_render_to_texture`)===!1){let e=!1;for(let i=0,a=t.length;i<a;i++){let{object:a,geometry:o,material:s,group:c}=t[i];if(s.side===2&&a.layers.test(r.layers)){let t=s.side;s.side=1,s.needsUpdate=!0,St(a,n,r,o,s,c),s.side=t,s.needsUpdate=!0,e=!0}}e===!0&&(ze.updateMultisampleRenderTarget(i),ze.updateRenderTargetMipmap(i))}N.setRenderTarget(s,c,l),N.setClearColor(ce,le),p!==void 0&&(r.viewport=p),N.toneMapping=d}function xt(e,t,n){let r=t.isScene===!0?t.overrideMaterial:null;for(let i=0,a=e.length;i<a;i++){let a=e[i],{object:o,geometry:s,group:c}=a,l=a.material;l.allowOverride===!0&&r!==null&&(l=r),o.layers.test(n.layers)&&St(o,t,n,s,l,c)}}function St(e,t,n,r,i,a){F!==null&&i.isNodeMaterial&&F.setObject(e,i),e.onBeforeRender(N,t,n,r,i,a),e.modelViewMatrix.multiplyMatrices(n.matrixWorldInverse,e.matrixWorld),e.normalMatrix.getNormalMatrix(e.modelViewMatrix),i.onBeforeRender(N,t,n,r,e,a),i.transparent===!0&&i.side===2&&i.forceSinglePass===!1?(i.side=1,i.needsUpdate=!0,N.renderBufferDirect(n,t,r,i,e,a),i.side=0,i.needsUpdate=!0,N.renderBufferDirect(n,t,r,i,e,a),i.side=2):N.renderBufferDirect(n,t,r,i,e,a),e.onAfterRender(N,t,n,r,i,a)}function Ct(e){let t=0;for(let n of e)n.texture!==null&&t++;return t}function wt(e,t,n){t.isScene!==!0&&(t=Ae);let r=K.get(e),i=O.state.lights,a=O.state.shadowsArray,o=i.state.version,s=We.getParameters(e,i.state,a,t,n,O.state.lightProbeGridArray),c=We.getProgramCacheKey(s),l=r.programs;r.environment=e.isMeshStandardMaterial||e.isMeshLambertMaterial||e.isMeshPhongMaterial?t.environment:null,r.fog=t.fog;let u=e.isMeshStandardMaterial||e.isMeshLambertMaterial&&!e.envMap||e.isMeshPhongMaterial&&!e.envMap;r.envMap=Be.get(e.envMap||r.environment,u),r.envMapRotation=r.environment!==null&&e.envMap===null?t.environmentRotation:e.envMapRotation,l===void 0&&(e.addEventListener(`dispose`,ut),l=new Map,r.programs=l,r.programVariants=new Map);let d=l.get(c);if(d!==void 0){if(r.currentProgram===d&&r.lightsStateVersion===o)return Ot(e,s),d}else s.uniforms=We.getUniforms(e),F!==null&&e.isNodeMaterial&&F.build(e,n,s),e.onBeforeCompile(s,N),d=We.acquireProgram(s,c),l.set(c,d),r.uniforms=s.uniforms;let f=r.uniforms;return(!e.isShaderMaterial&&!e.isRawShaderMaterial||e.clipping===!0)&&(f.clippingPlanes=Ye.uniform),Ot(e,s),r.needsLights=Mt(e),r.lightsStateVersion=o,r.needsLights&&(f.ambientLightColor.value=i.state.ambient,f.lightProbe.value=i.state.probe,f.sunLights.value=i.state.sun,f.sunLightShadows.value=i.state.sunShadow,f.directionalLights.value=i.state.directional,f.directionalLightShadows.value=i.state.directionalShadow,f.spotLights.value=i.state.spot,f.spotLightShadows.value=i.state.spotShadow,f.rectAreaLights.value=i.state.rectArea,f.ltc_1.value=i.state.rectAreaLTC1,f.ltc_2.value=i.state.rectAreaLTC2,f.pointLights.value=i.state.point,f.pointLightShadows.value=i.state.pointShadow,f.hemisphereLights.value=i.state.hemi,f.sunShadowMatrix.value=i.state.sunShadowMatrix,f.sunShadowCascade.value=i.state.sunShadowCascade,f.directionalShadowMatrix.value=i.state.directionalShadowMatrix,f.spotLightMatrix.value=i.state.spotLightMatrix,f.spotLightMap.value=i.state.spotLightMap,f.pointShadowMatrix.value=i.state.pointShadowMatrix),r.numLightProbeGrids=Ct(O.state.lightProbeGridArray),r.currentProgram=d,r.uniformsList=null,d}function Tt(e,t,n,r,i){let a=K.get(e),o=a.currentProgram.id+`,`+r+`,`+i,s=a.programVariants.get(o);return s===void 0?(s=wt(e,t,n),a.programVariants.set(o,s)):(a.currentProgram=s,a.uniformsList=null,a.outputColorSpace=r,a.toneMapping=i),s}function Et(e){if(e.uniformsList===null){let t=e.currentProgram.getUniforms();e.uniformsList=Hr.seqWithValue(t.seq,e.uniforms)}return e.uniformsList}function Ot(e,t){let n=K.get(e);n.outputColorSpace=t.outputColorSpace,n.batching=t.batching,n.batchingColor=t.batchingColor,n.instancing=t.instancing,n.instancingColor=t.instancingColor,n.instancingMorph=t.instancingMorph,n.skinning=t.skinning,n.morphTargets=t.morphTargets,n.morphNormals=t.morphNormals,n.morphColors=t.morphColors,n.morphTargetsCount=t.morphTargetsCount,n.numClippingPlanes=t.numClippingPlanes,n.numIntersection=t.numClipIntersection,n.vertexAlphas=t.vertexAlphas,n.vertexTangents=t.vertexTangents,n.toneMapping=t.toneMapping}function kt(e,t,n,r,i){t.isScene!==!0&&(t=Ae),ze.resetTextureUnits();let a=t.fog,o=r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial?t.environment:null,s=V===null?N.outputColorSpace:V.isXRRenderTarget===!0?V.texture.colorSpace:u.workingColorSpace,c=r.isMeshStandardMaterial||r.isMeshLambertMaterial&&!r.envMap||r.isMeshPhongMaterial&&!r.envMap,l=Be.get(r.envMap||o,c),d=r.vertexColors===!0&&!!n.attributes.color&&n.attributes.color.itemSize===4,f=!!n.attributes.tangent&&(!!r.normalMap||r.anisotropy>0),p=!!n.morphAttributes.position,m=!!n.morphAttributes.normal,h=!!n.morphAttributes.color,g=0;r.toneMapped&&(V===null||V.isXRRenderTarget===!0)&&(g=N.toneMapping);let _=n.morphAttributes.position||n.morphAttributes.normal||n.morphAttributes.color,v=_===void 0?0:_.length,y=K.get(r),b=O.state.lights;if(Se===!0&&(Ce===!0||e!==ae)){let t=e===ae&&r.id===re;Ye.setState(r,e,t)}let x=!1,S=!1;r.version===y.__version?y.needsLights&&y.lightsStateVersion!==b.state.version||i.isBatchedMesh&&y.batching===!1||!i.isBatchedMesh&&y.batching===!0||i.isBatchedMesh&&y.batchingColor===!0&&i._colorsTexture===null||i.isBatchedMesh&&y.batchingColor===!1&&i._colorsTexture!==null||i.isInstancedMesh&&y.instancing===!1||!i.isInstancedMesh&&y.instancing===!0||i.isSkinnedMesh&&y.skinning===!1||!i.isSkinnedMesh&&y.skinning===!0||i.isInstancedMesh&&y.instancingColor===!0&&i.instanceColor===null||i.isInstancedMesh&&y.instancingColor===!1&&i.instanceColor!==null||i.isInstancedMesh&&y.instancingMorph===!0&&i.morphTexture===null||i.isInstancedMesh&&y.instancingMorph===!1&&i.morphTexture!==null?x=!0:y.envMap===l?r.fog===!0&&y.fog!==a||y.numClippingPlanes!==void 0&&(y.numClippingPlanes!==Ye.numPlanes||y.numIntersection!==Ye.numIntersection)?x=!0:y.vertexAlphas===d&&y.vertexTangents===f&&y.morphTargets===p&&y.morphNormals===m&&y.morphColors===h&&y.morphTargetsCount===v&&y.numLightProbeGrids===Ct(O.state.lightProbeGridArray)?(y.outputColorSpace!==s||y.toneMapping!==g)&&(S=!0):x=!0:x=!0:(x=!0,y.__version=r.version);let C=y.currentProgram;(x===!0||S===!0)&&(C=S===!0?Tt(r,t,i,s,g):wt(r,t,i),F&&r.isNodeMaterial&&F.onUpdateProgram(r,C,y));let w=!1,E=!1,D=!1,k=C.getUniforms(),A=y.uniforms;if(G.useProgram(C.program)&&(w=!0,E=!0,D=!0),r.id!==re&&(re=r.id,E=!0),w||ae!==e){G.buffers.depth.getReversed()&&e.reversedDepth!==!0&&(e._reversedDepth=!0,e.updateProjectionMatrix()),k.setValue(W,`projectionMatrix`,e.projectionMatrix),k.setValue(W,`viewMatrix`,e.matrixWorldInverse);let t=k.map.cameraPosition;t!==void 0&&t.setValue(W,Ee.setFromMatrixPosition(e.matrixWorld)),Le.logarithmicDepthBuffer&&k.setValue(W,`logDepthBufFC`,2/(Math.log(e.far+1)/Math.LN2)),(r.isMeshPhongMaterial||r.isMeshToonMaterial||r.isMeshLambertMaterial||r.isMeshBasicMaterial||r.isMeshStandardMaterial||r.isShaderMaterial)&&k.setValue(W,`isOrthographic`,e.isOrthographicCamera===!0),ae!==e&&(ae=e,E=!0,D=!0)}if(y.needsLights&&(b.state.sunShadowMap.length>0&&k.setValue(W,`sunShadowMap`,b.state.sunShadowMap,ze),b.state.directionalShadowMap.length>0&&k.setValue(W,`directionalShadowMap`,b.state.directionalShadowMap,ze),b.state.spotShadowMap.length>0&&k.setValue(W,`spotShadowMap`,b.state.spotShadowMap,ze),b.state.pointShadowMap.length>0&&k.setValue(W,`pointShadowMap`,b.state.pointShadowMap,ze)),i.isSkinnedMesh){k.setOptional(W,i,`bindMatrix`),k.setOptional(W,i,`bindMatrixInverse`);let e=i.skeleton;e&&(e.boneTexture===null&&e.computeBoneTexture(),k.setValue(W,`boneTexture`,e.boneTexture,ze))}i.isBatchedMesh&&(k.setOptional(W,i,`batchingTexture`),k.setValue(W,`batchingTexture`,i._matricesTexture,ze),k.setOptional(W,i,`batchingIdTexture`),k.setValue(W,`batchingIdTexture`,i._indirectTexture,ze),k.setOptional(W,i,`batchingColorTexture`),i._colorsTexture!==null&&k.setValue(W,`batchingColorTexture`,i._colorsTexture,ze));let j=n.morphAttributes;if((j.position!==void 0||j.normal!==void 0||j.color!==void 0)&&Qe.update(i,n,C),(E||y.receiveShadow!==i.receiveShadow)&&(y.receiveShadow=i.receiveShadow,k.setValue(W,`receiveShadow`,i.receiveShadow)),(r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial)&&r.envMap===null&&t.environment!==null&&(A.envMapIntensity.value=t.environmentIntensity),A.dfgLUT!==void 0&&(A.dfgLUT.value=aa()),E){if(k.setValue(W,`toneMappingExposure`,N.toneMappingExposure),y.needsLights&&jt(A,D),a&&r.fog===!0&&Ge.refreshFogUniforms(A,a),Ge.refreshMaterialUniforms(A,r,pe,fe,O.state.transmissionRenderTarget[e.id]),y.needsLights&&y.numLightProbeGrids>0){let e=T,t=0;for(let n of O.state.lightProbeGridArray)n.texture!==null&&(e.textures[t]=n.texture,e.min[t]=n.boundingBox.min,e.max[t]=n.boundingBox.max,e.resolution[t]=n.resolution,t++);for(let n in e)e[n].length=t;A.probesSH.value=e.textures,A.probesMin.value=e.min,A.probesMax.value=e.max,A.probesResolution.value=e.resolution}Hr.upload(W,Et(y),A,ze)}if(r.isShaderMaterial&&r.uniformsNeedUpdate===!0&&(Hr.upload(W,Et(y),A,ze),r.uniformsNeedUpdate=!1),r.isSpriteMaterial&&k.setValue(W,`center`,i.center),k.setValue(W,`modelViewMatrix`,i.modelViewMatrix),k.setValue(W,`normalMatrix`,i.normalMatrix),k.setValue(W,`modelMatrix`,i.matrixWorld),r.uniformsGroups!==void 0){let e=r.uniformsGroups;for(let t=0,n=e.length;t<n;t++){let n=e[t];it.update(n,C),it.bind(n,C)}}return C}function jt(e,t){e.ambientLightColor.needsUpdate=t,e.lightProbe.needsUpdate=t,e.sunLights.needsUpdate=t,e.sunLightShadows.needsUpdate=t,e.directionalLights.needsUpdate=t,e.directionalLightShadows.needsUpdate=t,e.pointLights.needsUpdate=t,e.pointLightShadows.needsUpdate=t,e.spotLights.needsUpdate=t,e.spotLightShadows.needsUpdate=t,e.rectAreaLights.needsUpdate=t,e.hemisphereLights.needsUpdate=t}function Mt(e){return e.isMeshLambertMaterial||e.isMeshToonMaterial||e.isMeshPhongMaterial||e.isMeshStandardMaterial||e.isShadowMaterial||e.isShaderMaterial&&e.lights===!0}this.getActiveCubeFace=function(){return te},this.getActiveMipmapLevel=function(){return B},this.getRenderTarget=function(){return V},this.setRenderTargetTextures=function(e,t,n){let r=K.get(e);r.__autoAllocateDepthBuffer=e.resolveDepthBuffer===!1,r.__autoAllocateDepthBuffer===!1&&(r.__useRenderToTexture=!1),K.get(e.texture).__webglTexture=t,K.get(e.depthTexture).__webglTexture=r.__autoAllocateDepthBuffer?void 0:n,r.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(e,t){let n=K.get(e);n.__webglFramebuffer=t,n.__useDefaultFramebuffer=t===void 0},this.setRenderTarget=function(e,t=0,n=0){V=e,te=t,B=n;let r=null,i=!1,a=!1;if(e){let o=K.get(e);if(o.__useDefaultFramebuffer!==void 0){G.bindFramebuffer(W.FRAMEBUFFER,o.__webglFramebuffer),oe.copy(e.viewport),H.copy(e.scissor),se=e.scissorTest,G.viewport(oe),G.scissor(H),G.setScissorTest(se),re=-1;return}if(o.__webglFramebuffer===void 0)ze.setupRenderTarget(e);else if(o.__hasExternalTextures)ze.rebindTextures(e,K.get(e.texture).__webglTexture,K.get(e.depthTexture).__webglTexture);else if(e.depthBuffer){let t=e.depthTexture;if(o.__boundDepthTexture!==t){if(t!==null&&K.has(t)&&(e.width!==t.image.width||e.height!==t.image.height))throw Error(`THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.`);ze.setupDepthRenderbuffer(e)}}let s=e.texture;(s.isData3DTexture||s.isDataArrayTexture||s.isCompressedArrayTexture)&&(a=!0);let c=K.get(e).__webglFramebuffer;e.isWebGLCubeRenderTarget?(r=Array.isArray(c[t])?c[t][n]:c[t],i=!0):r=e.samples>0&&ze.useMultisampledRTT(e)===!1?K.get(e).__webglMultisampledFramebuffer:Array.isArray(c)?c[n]:c,oe.copy(e.viewport),H.copy(e.scissor),se=e.scissorTest}else oe.copy(ge).multiplyScalar(pe).floor(),H.copy(_e).multiplyScalar(pe).floor(),se=ve;if(n!==0&&(r=I),G.bindFramebuffer(W.FRAMEBUFFER,r)&&G.drawBuffers(e,r),G.viewport(oe),G.scissor(H),G.setScissorTest(se),i){let r=K.get(e.texture);W.framebufferTexture2D(W.FRAMEBUFFER,W.COLOR_ATTACHMENT0,W.TEXTURE_CUBE_MAP_POSITIVE_X+t,r.__webglTexture,n)}else if(a){let r=t;for(let t=0;t<e.textures.length;t++){let i=K.get(e.textures[t]);W.framebufferTextureLayer(W.FRAMEBUFFER,W.COLOR_ATTACHMENT0+t,i.__webglTexture,n,r)}}else if(e!==null&&n!==0){let t=K.get(e.texture);W.framebufferTexture2D(W.FRAMEBUFFER,W.COLOR_ATTACHMENT0,W.TEXTURE_2D,t.__webglTexture,n)}re=-1};function Nt(e){let t=K.get(e);return(t.__readFormat!==e.format||t.__readType!==e.type)&&(t.__readFormat=e.format,t.__readType=e.type,t.__formatReadable=Le.textureFormatReadable(e.format),t.__typeReadable=Le.textureTypeReadable(e.type)),t}this.readRenderTargetPixels=function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget)){Te(`WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);return}let c=K.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o],Array.isArray(c)&&(c=c[0])),c){G.bindFramebuffer(W.FRAMEBUFFER,c);try{let o=e.textures[s],c=o.format,l=o.type;e.textures.length>1&&W.readBuffer(W.COLOR_ATTACHMENT0+s);let u=Nt(o);if(u.__formatReadable===!1){Te(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.`);return}if(u.__typeReadable===!1){Te(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.`);return}t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i&&W.readPixels(t,n,r,i,tt.convert(c),tt.convert(l),a)}finally{let e=V===null?null:K.get(V).__webglFramebuffer;G.bindFramebuffer(W.FRAMEBUFFER,e)}}},this.readRenderTargetPixelsAsync=async function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget))throw Error(`THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);let c=K.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o],Array.isArray(c)&&(c=c[0])),c){if(t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i){G.bindFramebuffer(W.FRAMEBUFFER,c);let o=e.textures[s],l=o.format,u=o.type;e.textures.length>1&&W.readBuffer(W.COLOR_ATTACHMENT0+s);let d=Nt(o);if(d.__formatReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.`);if(d.__typeReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.`);let f=W.createBuffer();W.bindBuffer(W.PIXEL_PACK_BUFFER,f),W.bufferData(W.PIXEL_PACK_BUFFER,a.byteLength,W.STREAM_READ),W.readPixels(t,n,r,i,tt.convert(l),tt.convert(u),0),W.bindBuffer(W.PIXEL_PACK_BUFFER,null);let p=V===null?null:K.get(V).__webglFramebuffer;G.bindFramebuffer(W.FRAMEBUFFER,p);let m=W.fenceSync(W.SYNC_GPU_COMMANDS_COMPLETE,0);return W.flush(),await ke(W,m,4),W.bindBuffer(W.PIXEL_PACK_BUFFER,f),W.getBufferSubData(W.PIXEL_PACK_BUFFER,0,a),W.bindBuffer(W.PIXEL_PACK_BUFFER,null),W.deleteBuffer(f),W.deleteSync(m),a}throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.`)}},this.copyFramebufferToTexture=function(e,t=null,n=0){let r=2**-n,i=Math.floor(e.image.width*r),a=Math.floor(e.image.height*r),o=t===null?0:t.x,s=t===null?0:t.y;ze.setTexture2D(e,0),W.copyTexSubImage2D(W.TEXTURE_2D,n,0,0,o,s,i,a),G.unbindTexture()},this.copyTextureToTexture=function(e,t,n=null,r=null,i=0,a=0){let o,s,c,l,u,d,f,p,m,h=e.isCompressedTexture?e.mipmaps[a]:e.image;if(n!==null)o=n.max.x-n.min.x,s=n.max.y-n.min.y,c=n.isBox3?n.max.z-n.min.z:1,l=n.min.x,u=n.min.y,d=n.isBox3?n.min.z:0;else{let t=2**-i;o=Math.floor(h.width*t),s=Math.floor(h.height*t),c=e.isDataArrayTexture?h.depth:e.isData3DTexture?Math.floor(h.depth*t):1,l=0,u=0,d=0}r===null?(f=0,p=0,m=0):(f=r.x,p=r.y,m=r.z);let g=tt.convert(t.format),_=tt.convert(t.type),v;t.isData3DTexture?(ze.setTexture3D(t,0),v=W.TEXTURE_3D):t.isDataArrayTexture||t.isCompressedArrayTexture?(ze.setTexture2DArray(t,0),v=W.TEXTURE_2D_ARRAY):(ze.setTexture2D(t,0),v=W.TEXTURE_2D),G.activeTexture(W.TEXTURE0),G.pixelStorei(W.UNPACK_FLIP_Y_WEBGL,t.flipY),G.pixelStorei(W.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),G.pixelStorei(W.UNPACK_ALIGNMENT,t.unpackAlignment);let y=G.getParameter(W.UNPACK_ROW_LENGTH),b=G.getParameter(W.UNPACK_IMAGE_HEIGHT),x=G.getParameter(W.UNPACK_SKIP_PIXELS),S=G.getParameter(W.UNPACK_SKIP_ROWS),C=G.getParameter(W.UNPACK_SKIP_IMAGES);G.pixelStorei(W.UNPACK_ROW_LENGTH,h.width),G.pixelStorei(W.UNPACK_IMAGE_HEIGHT,h.height),G.pixelStorei(W.UNPACK_SKIP_PIXELS,l),G.pixelStorei(W.UNPACK_SKIP_ROWS,u),G.pixelStorei(W.UNPACK_SKIP_IMAGES,d);let w=e.isDataArrayTexture||e.isData3DTexture,T=t.isDataArrayTexture||t.isData3DTexture;if(e.isDepthTexture){let n=K.get(e),r=K.get(t),h=K.get(n.__renderTarget),g=K.get(r.__renderTarget);G.bindFramebuffer(W.READ_FRAMEBUFFER,h.__webglFramebuffer),G.bindFramebuffer(W.DRAW_FRAMEBUFFER,g.__webglFramebuffer);for(let n=0;n<c;n++)w&&(W.framebufferTextureLayer(W.READ_FRAMEBUFFER,W.COLOR_ATTACHMENT0,K.get(e).__webglTexture,i,d+n),W.framebufferTextureLayer(W.DRAW_FRAMEBUFFER,W.COLOR_ATTACHMENT0,K.get(t).__webglTexture,a,m+n)),W.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,W.DEPTH_BUFFER_BIT,W.NEAREST);G.bindFramebuffer(W.READ_FRAMEBUFFER,null),G.bindFramebuffer(W.DRAW_FRAMEBUFFER,null)}else if(i!==0||e.isRenderTargetTexture||K.has(e)){let n=K.get(e),r=K.get(t);G.bindFramebuffer(W.READ_FRAMEBUFFER,L),G.bindFramebuffer(W.DRAW_FRAMEBUFFER,ee);for(let e=0;e<c;e++)w?W.framebufferTextureLayer(W.READ_FRAMEBUFFER,W.COLOR_ATTACHMENT0,n.__webglTexture,i,d+e):W.framebufferTexture2D(W.READ_FRAMEBUFFER,W.COLOR_ATTACHMENT0,W.TEXTURE_2D,n.__webglTexture,i),T?W.framebufferTextureLayer(W.DRAW_FRAMEBUFFER,W.COLOR_ATTACHMENT0,r.__webglTexture,a,m+e):W.framebufferTexture2D(W.DRAW_FRAMEBUFFER,W.COLOR_ATTACHMENT0,W.TEXTURE_2D,r.__webglTexture,a),i===0?T?W.copyTexSubImage3D(v,a,f,p,m+e,l,u,o,s):W.copyTexSubImage2D(v,a,f,p,l,u,o,s):W.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,W.COLOR_BUFFER_BIT,W.NEAREST);G.bindFramebuffer(W.READ_FRAMEBUFFER,null),G.bindFramebuffer(W.DRAW_FRAMEBUFFER,null)}else T?e.isDataTexture||e.isData3DTexture?W.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h.data):t.isCompressedArrayTexture?W.compressedTexSubImage3D(v,a,f,p,m,o,s,c,g,h.data):W.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h):e.isDataTexture?W.texSubImage2D(W.TEXTURE_2D,a,f,p,o,s,g,_,h.data):e.isCompressedTexture?W.compressedTexSubImage2D(W.TEXTURE_2D,a,f,p,h.width,h.height,g,h.data):W.texSubImage2D(W.TEXTURE_2D,a,f,p,o,s,g,_,h);G.pixelStorei(W.UNPACK_ROW_LENGTH,y),G.pixelStorei(W.UNPACK_IMAGE_HEIGHT,b),G.pixelStorei(W.UNPACK_SKIP_PIXELS,x),G.pixelStorei(W.UNPACK_SKIP_ROWS,S),G.pixelStorei(W.UNPACK_SKIP_IMAGES,C),a===0&&t.generateMipmaps===!0&&t.mipmapsAutoUpdate===!0&&W.generateMipmap(v),G.unbindTexture()},this.initRenderTarget=function(e){K.get(e).__webglFramebuffer===void 0&&ze.setupRenderTarget(e)},this.initTexture=function(e){e.isCubeTexture?ze.setTextureCube(e,0):e.isData3DTexture?ze.setTexture3D(e,0):e.isDataArrayTexture||e.isCompressedArrayTexture?ze.setTexture2DArray(e,0):ze.setTexture2D(e,0),G.unbindTexture()},this.resetState=function(){te=0,B=0,V=null,G.reset(),rt.reset()},typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}get coordinateSystem(){return de}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=u._getDrawingBufferColorSpace(e),t.unpackColorSpace=u._getUnpackColorSpace()}},sa=e({clusterLod:()=>la}),ca=e=>(e.index?e.index.count:e.attributes.position.count)/3;function la(e,t){let n=e.attributes.position,r=e.attributes.normal,i=e.attributes.uv,a=e.index?e.index.array:null,o=a?a.length/3:n.count/3;if(o<=t)return e;let s=0,c=new v,l=new v,u=new v;for(let e=0;e<o;e++){let t=a?a[e*3]:e*3,r=a?a[e*3+1]:e*3+1,i=a?a[e*3+2]:e*3+2;c.fromBufferAttribute(n,t),l.fromBufferAttribute(n,r).sub(c),u.fromBufferAttribute(n,i).sub(c),s+=l.cross(u).length()/2}let d=Math.sqrt(s/Math.max(1,t/2));for(let s=0;s<4;s++){let c=new Map,l=new Int32Array(n.count),u=[],f=[],p=[],m=[];for(let e=0;e<n.count;e++){let t=n.getX(e),a=n.getY(e),o=n.getZ(e),s=Math.floor(t/d)+`,`+Math.floor(a/d)+`,`+Math.floor(o/d),h=c.get(s);h===void 0&&(h=m.length,c.set(s,h),m.push(0),u.push(0,0,0),f.push(0,0,0),p.push(i?i.getX(e):0,i?i.getY(e):0)),m[h]++,u[h*3]+=t,u[h*3+1]+=a,u[h*3+2]+=o,r&&(f[h*3]+=r.getX(e),f[h*3+1]+=r.getY(e),f[h*3+2]+=r.getZ(e)),l[e]=h}let h=[];for(let e=0;e<o;e++){let t=l[a?a[e*3]:e*3],n=l[a?a[e*3+1]:e*3+1],r=l[a?a[e*3+2]:e*3+2];t!==n&&n!==r&&t!==r&&h.push(t,n,r)}if(h.length/3>t*1.6&&s<3){d*=1.35;continue}for(let e=0;e<m.length;e++){for(let t=0;t<3;t++)u[e*3+t]/=m[e];let t=Math.hypot(f[e*3],f[e*3+1],f[e*3+2])||1;for(let n=0;n<3;n++)f[e*3+n]/=t}let g=new ut;return g.setAttribute(`position`,new vt(u,3)),r?g.setAttribute(`normal`,new vt(f,3)):g.computeVertexNormals(),i&&g.setAttribute(`uv`,new vt(p,2)),g.setIndex(h),g.computeBoundingSphere(),g.userData.lodOf=e.uuid,g}return e}function ua(e,t=!1){let n=e[0].index!==null,r=new Set(Object.keys(e[0].attributes)),i=new Set(Object.keys(e[0].morphAttributes)),a={},o={},s=e[0].morphTargetsRelative,c=new ut;c.morphTargetsRelative=s;let l=0;for(let u=0;u<e.length;++u){let d=e[u],f=0,p=0;if(n!==(d.index!==null))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.`),null;for(let e in d.attributes){if(!r.has(e))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure "`+e+`" attribute exists among all geometries, or in none of them.`),null;a[e]===void 0&&(a[e]=[]),a[e].push(d.attributes[e]),f++}if(f!==r.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of attributes.`),null;if(s!==d.morphTargetsRelative)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. .morphTargetsRelative must be consistent throughout all geometries.`),null;for(let t in d.morphAttributes){if(!i.has(t))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`.  .morphAttributes must be consistent throughout all geometries.`),null;if(d.morphAttributes[t].length!==e[0].morphAttributes[t].length)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have the same number of morph targets for the "`+t+`" morph attribute.`),null;o[t]===void 0&&(o[t]=[]),o[t].push(d.morphAttributes[t]),p++}if(p!==i.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of morph attributes.`),null;if(t){let e;if(n)e=d.index.count;else if(d.attributes.position!==void 0)e=d.attributes.position.count;else return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. The geometry must have either an index or a position attribute`),null;c.addGroup(l,e,u),l+=e}}if(n){let t=0,n=[];for(let r=0;r<e.length;++r){let i=e[r].index;for(let e=0;e<i.count;++e)n.push(i.getX(e)+t);t+=e[r].attributes.position.count}c.setIndex(n)}for(let e in a){let t=da(a[e]);if(!t)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` attribute.`),null;c.setAttribute(e,t)}for(let e in o){let t=o[e][0].length;if(t!==0){c.morphAttributes=c.morphAttributes||{},c.morphAttributes[e]=[];for(let n=0;n<t;++n){let t=[];for(let r=0;r<o[e].length;++r)t.push(o[e][r][n]);let r=da(t);if(!r)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` morphAttribute.`),null;c.morphAttributes[e].push(r)}}}return c}function da(e){let t,n,r,i=-1,a=0;for(let o=0;o<e.length;++o){let s=e[o];if(t===void 0&&(t=s.array.constructor),t!==s.array.constructor)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.`),null;if(n===void 0&&(n=s.itemSize),n!==s.itemSize)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.`),null;if(r===void 0&&(r=s.normalized),r!==s.normalized)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.`),null;if(i===-1&&(i=s.gpuType),i!==s.gpuType)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.`),null;a+=s.count*n}let o=new t(a),s=new ht(o,n,r),c=0;for(let t=0;t<e.length;++t){let r=e[t];if(r.isInterleavedBufferAttribute){let e=c/n;for(let t=0,i=r.count;t<i;t++)for(let i=0;i<n;i++){let n=r.getComponent(t,i);s.setComponent(t+e,i,n)}}else o.set(r.array,c);c+=r.count*n}return i!==void 0&&(s.gpuType=i),s}function fa(e,t=1e-4){t=Math.max(t,2**-52);let n={},r=e.getIndex(),i=e.getAttribute(`position`),a=r?r.count:i.count,o=0,s=Object.keys(e.attributes),c=[],l=new Map,u=[],d=[`getX`,`getY`,`getZ`,`getW`],f=t*.5,p=10**Math.log10(1/t),m=f*p;for(let t=0;t<a;t++){let i=r?r.getX(t):t,a=``;for(let t=0,n=s.length;t<n;t++){let n=s[t],r=e.getAttribute(n),o=r.itemSize;for(let e=0;e<o;e++)a+=`${Math.trunc(r[d[e]](i)*p+m)},`}a in n?u.push(n[a]):(c.push(i),n[a]=o,u.push(o),o++)}let h=e.clone();for(let t in e.attributes)h.setAttribute(t,ma(e.attributes[t],c,l));for(let t in e.morphAttributes)h.morphAttributes[t]=e.morphAttributes[t].map(e=>ma(e,c,l));return h.setIndex(u),h}function pa(e,t){if(t===0)return console.warn(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles.`),e;if(t===2||t===1){let n=e.getIndex();if(n===null){let t=[],r=e.getAttribute(`position`);if(r!==void 0){for(let e=0;e<r.count;e++)t.push(e);e.setIndex(t),n=e.getIndex()}else return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.`),e}let r=n.count-2,i=[];if(t===2)for(let e=1;e<=r;e++)i.push(n.getX(0)),i.push(n.getX(e)),i.push(n.getX(e+1));else for(let e=0;e<r;e++)e%2==0?(i.push(n.getX(e)),i.push(n.getX(e+1)),i.push(n.getX(e+2))):(i.push(n.getX(e+2)),i.push(n.getX(e+1)),i.push(n.getX(e)));return i.length/3!==r&&console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.`),e.setIndex(i),e.clearGroups(),e}return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:`,t),e}function ma(e,t,n=new Map){let r=e.isInterleavedBufferAttribute,i=r?e.data:e,a=r?i.stride:e.itemSize,o=r?n.get(i):void 0;if(o===void 0){let s=new i.array.constructor(t.length*a);for(let e=0;e<t.length;e++)for(let n=0;n<a;n++)s[e*a+n]=i.array[t[e]*a+n];o=r?new i.constructor(s,a,i.meshPerAttribute):new e.constructor(s,e.itemSize,e.normalized,e.meshPerAttribute),o.setUsage(i.usage),r&&n.set(i,o)}let s=r?new e.constructor(o,e.itemSize,e.offset,e.normalized):o;return s.name=e.name,r||(s.gpuType=e.gpuType),s}function ha(e){let t=new Map,n=new Map,r=e.clone();return ga(e,r,function(e,r){t.set(r,e),n.set(e,r)}),r.traverse(function(e){if(!e.isSkinnedMesh)return;let r=e,i=t.get(e),a=i.skeleton.bones;r.skeleton=i.skeleton.clone(),r.bindMatrix.copy(i.bindMatrix),r.skeleton.bones=a.map(function(e){return n.get(e)}),r.bind(r.skeleton,r.bindMatrix)}),r}function ga(e,t,n){n(e,t);for(let r=0;r<e.children.length;r++)ga(e.children[r],t.children[r],n)}var _a=class extends m{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(e){return new wa(e)}),this.register(function(e){return new Ta(e)}),this.register(function(e){return new Ea(e)}),this.register(function(e){return new Fa(e)}),this.register(function(e){return new Ia(e)}),this.register(function(e){return new La(e)}),this.register(function(e){return new Oa(e)}),this.register(function(e){return new ka(e)}),this.register(function(e){return new Aa(e)}),this.register(function(e){return new ja(e)}),this.register(function(e){return new Ca(e)}),this.register(function(e){return new Ma(e)}),this.register(function(e){return new Da(e)}),this.register(function(e){return new Pa(e)}),this.register(function(e){return new Na(e)}),this.register(function(e){return new xa(e)}),this.register(function(e){return new Ra(e,ba.EXT_MESHOPT_COMPRESSION)}),this.register(function(e){return new Ra(e,ba.KHR_MESHOPT_COMPRESSION)}),this.register(function(e){return new za(e)})}load(e,t,n,r){let i=this,a;if(this.resourcePath!==``)a=this.resourcePath;else if(this.path!==``){let t=ae.extractUrlBase(e);a=ae.resolveURL(t,this.path)}else a=ae.extractUrlBase(e);this.manager.itemStart(e);let o=function(t){r?r(t):console.error(t),i.manager.itemError(e),i.manager.itemEnd(e)},s=new M(this.manager);s.setPriority(this.priority),s.setCache(this.cache),s.setPath(this.path),s.setResponseType(`arraybuffer`),s.setRequestHeader(this.requestHeader),s.setWithCredentials(this.withCredentials),s.load(e,function(n){try{i.parse(n,a,function(n){t(n),i.manager.itemEnd(e)},o)}catch(e){o(e)}},n,o)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,n,r){let i,a={},o={},s=new TextDecoder;if(typeof e==`string`)i=JSON.parse(e);else if(e instanceof ArrayBuffer){if(s.decode(new Uint8Array(e,0,4))===Ba){try{a[ba.KHR_BINARY_GLTF]=new Ua(e)}catch(e){r&&r(e);return}i=JSON.parse(a[ba.KHR_BINARY_GLTF].content)}else i=JSON.parse(s.decode(e))}else i=e;if(i.asset===void 0||i.asset.version[0]<2){r&&r(Error(`THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported.`));return}let c=new go(i,{path:t||this.resourcePath||``,crossOrigin:this.crossOrigin,priority:this.priority,cache:this.cache,withCredentials:this.withCredentials,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});c.fileLoader.setRequestHeader(this.requestHeader);for(let e=0;e<this.pluginCallbacks.length;e++){let t=this.pluginCallbacks[e](c);t.name||console.error(`THREE.GLTFLoader: Invalid plugin found: missing name`),o[t.name]=t,a[t.name]=!0}if(i.extensionsUsed)for(let e=0;e<i.extensionsUsed.length;++e){let t=i.extensionsUsed[e],n=i.extensionsRequired||[];switch(t){case ba.KHR_MATERIALS_UNLIT:a[t]=new Sa;break;case ba.KHR_DRACO_MESH_COMPRESSION:a[t]=new Wa(i,this.dracoLoader);break;case ba.KHR_TEXTURE_TRANSFORM:a[t]=new Ga;break;case ba.KHR_MESH_QUANTIZATION:a[t]=new Ka;break;default:n.indexOf(t)>=0&&o[t]===void 0&&console.warn(`THREE.GLTFLoader: Unknown extension "`+t+`".`)}}c.setExtensions(a),c.setPlugins(o),c.parse(n,r)}parseAsync(e,t){let n=this;return new Promise(function(r,i){n.parse(e,t,r,i)})}};function va(){let e={};return{get:function(t){return e[t]},add:function(t,n){e[t]=n},remove:function(t){delete e[t]},removeAll:function(){e={}}}}function ya(e,t,n){let r=e.json.materials[t];return r.extensions&&r.extensions[n]?r.extensions[n]:null}var ba={KHR_BINARY_GLTF:`KHR_binary_glTF`,KHR_DRACO_MESH_COMPRESSION:`KHR_draco_mesh_compression`,KHR_LIGHTS_PUNCTUAL:`KHR_lights_punctual`,KHR_MATERIALS_CLEARCOAT:`KHR_materials_clearcoat`,KHR_MATERIALS_DIFFUSE_ROUGHNESS:`KHR_materials_diffuse_roughness`,KHR_MATERIALS_DISPERSION:`KHR_materials_dispersion`,KHR_MATERIALS_IOR:`KHR_materials_ior`,KHR_MATERIALS_SHEEN:`KHR_materials_sheen`,KHR_MATERIALS_SPECULAR:`KHR_materials_specular`,KHR_MATERIALS_TRANSMISSION:`KHR_materials_transmission`,KHR_MATERIALS_IRIDESCENCE:`KHR_materials_iridescence`,KHR_MATERIALS_ANISOTROPY:`KHR_materials_anisotropy`,KHR_MATERIALS_UNLIT:`KHR_materials_unlit`,KHR_MATERIALS_VOLUME:`KHR_materials_volume`,KHR_TEXTURE_BASISU:`KHR_texture_basisu`,KHR_TEXTURE_TRANSFORM:`KHR_texture_transform`,KHR_MESH_QUANTIZATION:`KHR_mesh_quantization`,KHR_MATERIALS_EMISSIVE_STRENGTH:`KHR_materials_emissive_strength`,EXT_MATERIALS_BUMP:`EXT_materials_bump`,EXT_TEXTURE_WEBP:`EXT_texture_webp`,EXT_TEXTURE_AVIF:`EXT_texture_avif`,EXT_MESHOPT_COMPRESSION:`EXT_meshopt_compression`,KHR_MESHOPT_COMPRESSION:`KHR_meshopt_compression`,EXT_MESH_GPU_INSTANCING:`EXT_mesh_gpu_instancing`},xa=class{constructor(e){this.parser=e,this.name=ba.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,t=this.parser.json.nodes||[];for(let n=0,r=t.length;n<r;n++){let r=t[n];r.extensions&&r.extensions[this.name]&&r.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,r.extensions[this.name].light)}}_loadLight(e){let t=this.parser,n=`light:`+e,r=t.cache.get(n);if(r)return r;let i=t.json,a=((i.extensions&&i.extensions[this.name]||{}).lights||[])[e],s,c=new U(0xffffff);a.color!==void 0&&c.setRGB(a.color[0],a.color[1],a.color[2],he);let l=a.range===void 0?0:a.range;switch(a.type){case`directional`:s=new o(c),s.target.position.set(0,0,-1),s.add(s.target);break;case`point`:s=new Ie(c),s.distance=l;break;case`spot`:s=new gt(c),s.distance=l,a.spot=a.spot||{},a.spot.innerConeAngle=a.spot.innerConeAngle===void 0?0:a.spot.innerConeAngle,a.spot.outerConeAngle=a.spot.outerConeAngle===void 0?Math.PI/4:a.spot.outerConeAngle,s.angle=a.spot.outerConeAngle,s.penumbra=1-a.spot.innerConeAngle/a.spot.outerConeAngle,s.target.position.set(0,0,-1),s.add(s.target);break;default:throw Error(`THREE.GLTFLoader: Unexpected light type: `+a.type)}return s.position.set(0,0,0),so(s,a),a.intensity!==void 0&&(s.intensity=a.intensity),s.name=t.createUniqueName(a.name||`light_`+e),r=Promise.resolve(s),t.cache.add(n,r),r}getDependency(e,t){if(e===`light`)return this._loadLight(t)}createNodeAttachment(e){let t=this,n=this.parser,r=n.json.nodes[e],i=(r.extensions&&r.extensions[this.name]||{}).light;return i===void 0?null:this._loadLight(i).then(function(e){return n._getNodeRef(t.cache,i,e)})}},Sa=class{constructor(){this.name=ba.KHR_MATERIALS_UNLIT}getMaterialType(){return se}extendParams(e,t,n){let r=[];e.color=new U(1,1,1),e.opacity=1;let i=t.pbrMetallicRoughness;if(i){if(Array.isArray(i.baseColorFactor)){let t=i.baseColorFactor;e.color.setRGB(t[0],t[1],t[2],he),e.opacity=t[3]}i.baseColorTexture!==void 0&&r.push(n.assignTexture(e,`map`,i.baseColorTexture,Dt))}return Promise.all(r)}},Ca=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);return n===null||n.emissiveStrength!==void 0&&(t.emissiveIntensity=n.emissiveStrength),Promise.resolve()}},wa=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(n.clearcoatFactor!==void 0&&(t.clearcoat=n.clearcoatFactor),n.clearcoatTexture!==void 0&&r.push(this.parser.assignTexture(t,`clearcoatMap`,n.clearcoatTexture)),n.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=n.clearcoatRoughnessFactor),n.clearcoatRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`clearcoatRoughnessMap`,n.clearcoatRoughnessTexture)),n.clearcoatNormalTexture!==void 0&&(r.push(this.parser.assignTexture(t,`clearcoatNormalMap`,n.clearcoatNormalTexture)),n.clearcoatNormalTexture.scale!==void 0)){let e=n.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new H(e,e)}return Promise.all(r)}},Ta=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_DIFFUSE_ROUGHNESS}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.diffuseRoughness=n.diffuseRoughnessFactor===void 0?0:n.diffuseRoughnessFactor,n.diffuseRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`diffuseRoughnessMap`,n.diffuseRoughnessTexture)),Promise.all(r)}},Ea=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_DISPERSION}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);return n===null||(t.dispersion=n.dispersion===void 0?0:n.dispersion),Promise.resolve()}},Da=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.iridescenceFactor!==void 0&&(t.iridescence=n.iridescenceFactor),n.iridescenceTexture!==void 0&&r.push(this.parser.assignTexture(t,`iridescenceMap`,n.iridescenceTexture)),n.iridescenceIor!==void 0&&(t.iridescenceIOR=n.iridescenceIor),n.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessMinimum=n.iridescenceThicknessMinimum),n.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessMaximum=n.iridescenceThicknessMaximum),n.iridescenceThicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,`iridescenceThicknessMap`,n.iridescenceThicknessTexture)),Promise.all(r)}},Oa=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_SHEEN}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(t.sheenColor=new U(0,0,0),t.sheenRoughness=0,t.sheen=1,n.sheenColorFactor!==void 0){let e=n.sheenColorFactor;t.sheenColor.setRGB(e[0],e[1],e[2],he)}return n.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=n.sheenRoughnessFactor),n.sheenColorTexture!==void 0&&r.push(this.parser.assignTexture(t,`sheenColorMap`,n.sheenColorTexture,Dt)),n.sheenRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`sheenRoughnessMap`,n.sheenRoughnessTexture)),Promise.all(r)}},ka=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.transmissionFactor!==void 0&&(t.transmission=n.transmissionFactor),n.transmissionTexture!==void 0&&r.push(this.parser.assignTexture(t,`transmissionMap`,n.transmissionTexture)),Promise.all(r)}},Aa=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_VOLUME}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.thickness=n.thicknessFactor===void 0?0:n.thicknessFactor,n.thicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,`thicknessMap`,n.thicknessTexture)),t.attenuationDistance=n.attenuationDistance||1/0;let i=n.attenuationColor||[1,1,1];return t.attenuationColor=new U().setRGB(i[0],i[1],i[2],he),Promise.all(r)}},ja=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_IOR}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);return n===null||(t.ior=n.ior===void 0?1.5:n.ior,t.ior===0&&(t.ior=1e3)),Promise.resolve()}},Ma=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_SPECULAR}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.specularIntensity=n.specularFactor===void 0?1:n.specularFactor,n.specularTexture!==void 0&&r.push(this.parser.assignTexture(t,`specularIntensityMap`,n.specularTexture));let i=n.specularColorFactor||[1,1,1];return t.specularColor=new U().setRGB(i[0],i[1],i[2],he),n.specularColorTexture!==void 0&&r.push(this.parser.assignTexture(t,`specularColorMap`,n.specularColorTexture,Dt)),Promise.all(r)}},Na=class{constructor(e){this.parser=e,this.name=ba.EXT_MATERIALS_BUMP}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.bumpScale=n.bumpFactor===void 0?1:n.bumpFactor,n.bumpTexture!==void 0&&r.push(this.parser.assignTexture(t,`bumpMap`,n.bumpTexture)),Promise.all(r)}},Pa=class{constructor(e){this.parser=e,this.name=ba.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){return ya(this.parser,e,this.name)===null?null:fe}extendMaterialParams(e,t){let n=ya(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.anisotropyStrength!==void 0&&(t.anisotropy=n.anisotropyStrength),n.anisotropyRotation!==void 0&&(t.anisotropyRotation=n.anisotropyRotation),n.anisotropyTexture!==void 0&&r.push(this.parser.assignTexture(t,`anisotropyMap`,n.anisotropyTexture)),Promise.all(r)}},Fa=class{constructor(e){this.parser=e,this.name=ba.KHR_TEXTURE_BASISU}loadTexture(e){let t=this.parser,n=t.json,r=n.textures[e];if(!r.extensions||!r.extensions[this.name])return null;let i=r.extensions[this.name],a=t.options.ktx2Loader;if(!a){if(n.extensionsRequired&&n.extensionsRequired.indexOf(this.name)>=0)throw Error(`THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures`);return null}return t.loadTextureImage(e,i.source,a)}},Ia=class{constructor(e){this.parser=e,this.name=ba.EXT_TEXTURE_WEBP}loadTexture(e){let t=this.name,n=this.parser,r=n.json,i=r.textures[e];if(!i.extensions||!i.extensions[t])return null;let a=i.extensions[t],o=r.images[a.source],s=n.textureLoader;if(o.uri){let e=n.options.manager.getHandler(o.uri);e!==null&&(s=e)}return n.loadTextureImage(e,a.source,s)}},La=class{constructor(e){this.parser=e,this.name=ba.EXT_TEXTURE_AVIF}loadTexture(e){let t=this.name,n=this.parser,r=n.json,i=r.textures[e];if(!i.extensions||!i.extensions[t])return null;let a=i.extensions[t],o=r.images[a.source],s=n.textureLoader;if(o.uri){let e=n.options.manager.getHandler(o.uri);e!==null&&(s=e)}return n.loadTextureImage(e,a.source,s)}},Ra=class{constructor(e,t){this.name=t,this.parser=e}loadBufferView(e){let t=this.parser.json,n=t.bufferViews[e];if(n.extensions&&n.extensions[this.name]){let e=n.extensions[this.name],r=this.parser.getDependency(`buffer`,e.buffer),i=this.parser.options.meshoptDecoder;if(!i||!i.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw Error(`THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files`);return null}return r.then(function(t){let n=e.byteOffset||0,r=e.byteLength||0,a=e.count,o=e.byteStride,s=new Uint8Array(t,n,r);return i.decodeGltfBufferAsync?i.decodeGltfBufferAsync(a,o,s,e.mode,e.filter).then(function(e){return e.buffer}):i.ready.then(function(){let t=new ArrayBuffer(a*o);return i.decodeGltfBuffer(new Uint8Array(t),a,o,s,e.mode,e.filter),t})})}return null}},za=class{constructor(e){this.name=ba.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let t=this.parser.json,n=t.nodes[e];if(!n.extensions||!n.extensions[this.name]||n.mesh===void 0)return null;let r=t.meshes[n.mesh];for(let e of r.primitives)if(e.mode!==Xa.TRIANGLES&&e.mode!==Xa.TRIANGLE_STRIP&&e.mode!==Xa.TRIANGLE_FAN&&e.mode!==void 0)return null;let i=n.extensions[this.name].attributes,a=[],o={};for(let e in i)a.push(this.parser.getDependency(`accessor`,i[e]).then(t=>(o[e]=t,o[e])));return a.length<1?null:(a.push(this.parser.createNodeMesh(e)),Promise.all(a).then(e=>{let t=e.pop(),n=t.isGroup?t.children:[t],r=e[0].count,i=[];for(let e of n){let t=new z,n=new v,a=new ft,s=new v(1,1,1),c=new Tt(e.geometry,e.material,r);for(let e=0;e<r;e++)o.TRANSLATION&&n.fromBufferAttribute(o.TRANSLATION,e),o.ROTATION&&a.fromBufferAttribute(o.ROTATION,e),o.SCALE&&s.fromBufferAttribute(o.SCALE,e),c.setMatrixAt(e,t.compose(n,a,s));let l=null;for(let e in o)if(e===`_COLOR_0`){let t=o[e];c.instanceColor=new tt(t.array,t.itemSize,t.normalized)}else if(e!==`TRANSLATION`&&e!==`ROTATION`&&e!==`SCALE`){if(l===null){let e=c.geometry;l=new ut,l.name=e.name;for(let t in e.attributes)l.setAttribute(t,e.attributes[t]);for(let t in e.morphAttributes)l.morphAttributes[t]=e.morphAttributes[t];e.index!==null&&l.setIndex(e.index),l.morphTargetsRelative=e.morphTargetsRelative;for(let t of e.groups)l.addGroup(t.start,t.count,t.materialIndex);e.boundingBox!==null&&(l.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(l.boundingSphere=e.boundingSphere.clone()),l.drawRange.start=e.drawRange.start,l.drawRange.count=e.drawRange.count,l.userData=Object.assign({},e.userData),c.geometry=l}let t=o[e];l.setAttribute(e,new tt(t.array,t.itemSize,t.normalized))}x.prototype.copy.call(c,e),this.parser.assignFinalMaterial(c),i.push(c)}return t.isGroup?(t.clear(),t.add(...i),t):i[0]}))}},Ba=`glTF`,Va=12,Ha={JSON:0x4e4f534a,BIN:5130562},Ua=class{constructor(e){this.name=ba.KHR_BINARY_GLTF,this.content=null,this.body=null;let t=new DataView(e,0,Va),n=new TextDecoder;if(this.header={magic:n.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==Ba)throw Error(`THREE.GLTFLoader: Unsupported glTF-Binary header.`);if(this.header.version<2)throw Error(`THREE.GLTFLoader: Legacy binary file detected.`);let r=this.header.length-Va,i=new DataView(e,Va),a=0;for(;a<r;){let t=i.getUint32(a,!0);a+=4;let r=i.getUint32(a,!0);if(a+=4,r===Ha.JSON){let r=new Uint8Array(e,Va+a,t);this.content=n.decode(r)}else if(r===Ha.BIN){let n=Va+a;this.body=e.slice(n,n+t)}a+=t}if(this.content===null)throw Error(`THREE.GLTFLoader: JSON content not found.`)}},Wa=class{constructor(e,t){if(!t)throw Error(`THREE.GLTFLoader: No DRACOLoader instance provided.`);this.name=ba.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){let n=this.json,r=this.dracoLoader,i=e.extensions[this.name].bufferView,a=e.extensions[this.name].attributes,o={},s={},c={};for(let e in a){let t=to[e]||e.toLowerCase();o[t]=a[e]}for(let t in e.attributes){let r=to[t]||t.toLowerCase();if(a[t]!==void 0){let i=n.accessors[e.attributes[t]];c[r]=Za[i.componentType].name,s[r]=i.normalized===!0}}return t.getDependency(`bufferView`,i).then(function(e){return new Promise(function(t,n){r.decodeDracoFile(e,function(e){for(let t in e.attributes){let n=e.attributes[t],r=s[t];r!==void 0&&(n.normalized=r)}t(e)},o,c,he,n)})})}},Ga=class{constructor(){this.name=ba.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){if((t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0)return e;if(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),t.rotation!==void 0){let t=Math.cos(e.rotation),n=Math.sin(e.rotation);e.matrix.set(e.repeat.x*t,e.repeat.y*n,e.offset.x,-e.repeat.x*n,e.repeat.y*t,e.offset.y,0,0,1),e.matrixAutoUpdate=!1}return e.needsUpdate=!0,e}},Ka=class{constructor(){this.name=ba.KHR_MESH_QUANTIZATION}},qa=class extends Ke{constructor(e,t,n,r){super(e,t,n,r)}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,i=e*r*3+r;for(let e=0;e!==r;e++)t[e]=n[i+e];return t}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=o*2,c=o*3,l=r-t,u=(n-t)/l,d=u*u,f=d*u,p=e*c,m=p-c,h=-2*f+3*d,g=f-d,_=1-h,v=g-d+u;for(let e=0;e!==o;e++){let t=a[m+e+o],n=a[m+e+s]*l,r=a[p+e+o],c=a[p+e]*l;i[e]=_*t+v*n+h*r+g*c}return i}},Ja=new ft,Ya=class extends qa{interpolate_(e,t,n,r){let i=super.interpolate_(e,t,n,r);return Ja.fromArray(i).normalize().toArray(i),i}},Xa={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},Za={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},Qa={9728:Ce,9729:pe,9984:ye,9985:It,9986:T,9987:f},$a={33071:Lt,33648:l,10497:k},eo={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},to={POSITION:`position`,NORMAL:`normal`,TANGENT:`tangent`,TEXCOORD_0:`uv`,TEXCOORD_1:`uv1`,TEXCOORD_2:`uv2`,TEXCOORD_3:`uv3`,COLOR_0:`color`,WEIGHTS_0:`skinWeight`,JOINTS_0:`skinIndex`},no={scale:`scale`,translation:`position`,rotation:`quaternion`,weights:`morphTargetInfluences`},ro={CUBICSPLINE:void 0,LINEAR:_t,STEP:Ze},io={OPAQUE:`OPAQUE`,MASK:`MASK`,BLEND:`BLEND`};function ao(e){return e.DefaultMaterial===void 0&&(e.DefaultMaterial=new Gt({color:0xffffff,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:0})),e.DefaultMaterial}function oo(e,t,n){for(let r in n.extensions)e[r]===void 0&&(t.userData.gltfExtensions=t.userData.gltfExtensions||{},t.userData.gltfExtensions[r]=n.extensions[r])}function so(e,t){t.extras!==void 0&&(typeof t.extras==`object`?Object.assign(e.userData,t.extras):console.warn(`THREE.GLTFLoader: Ignoring primitive type .extras, `+t.extras))}function co(e,t,n){let r=!1,i=!1,a=!1;for(let e=0,n=t.length;e<n;e++){let n=t[e];if(n.POSITION!==void 0&&(r=!0),n.NORMAL!==void 0&&(i=!0),n.COLOR_0!==void 0&&(a=!0),r&&i&&a)break}if(!r&&!i&&!a)return Promise.resolve(e);let o=[],s=[],c=[];for(let l=0,u=t.length;l<u;l++){let u=t[l];if(r){let t=u.POSITION===void 0?e.attributes.position:n.getDependency(`accessor`,u.POSITION);o.push(t)}if(i){let t=u.NORMAL===void 0?e.attributes.normal:n.getDependency(`accessor`,u.NORMAL);s.push(t)}if(a){let t=u.COLOR_0===void 0?e.attributes.color:n.getDependency(`accessor`,u.COLOR_0);c.push(t)}}return Promise.all([Promise.all(o),Promise.all(s),Promise.all(c)]).then(function(t){let n=t[0],o=t[1],s=t[2];return r&&(e.morphAttributes.position=n),i&&(e.morphAttributes.normal=o),a&&(e.morphAttributes.color=s),e.morphTargetsRelative=!0,e})}function lo(e,t){if(e.updateMorphTargets(),t.weights!==void 0)for(let n=0,r=t.weights.length;n<r;n++)e.morphTargetInfluences[n]=t.weights[n];if(t.extras&&Array.isArray(t.extras.targetNames)){let n=t.extras.targetNames;if(e.morphTargetInfluences.length===n.length){e.morphTargetDictionary={};for(let t=0,r=n.length;t<r;t++)e.morphTargetDictionary[n[t]]=t}else console.warn(`THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.`)}}function uo(e){let t,n=e.extensions&&e.extensions[ba.KHR_DRACO_MESH_COMPRESSION];if(t=n?`draco:`+n.bufferView+`:`+n.indices+`:`+fo(n.attributes):e.indices+`:`+fo(e.attributes)+`:`+e.mode,e.targets!==void 0)for(let n=0,r=e.targets.length;n<r;n++)t+=`:`+fo(e.targets[n]);return t}function fo(e){let t=``,n=Object.keys(e).sort();for(let r=0,i=n.length;r<i;r++)t+=n[r]+`:`+e[n[r]]+`;`;return t}function po(e){switch(e){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw Error(`THREE.GLTFLoader: Unsupported normalized accessor component type.`)}}function mo(e){return e.search(/\.jpe?g($|\?)/i)>0||e.search(/^data\:image\/jpeg/)===0?`image/jpeg`:e.search(/\.webp($|\?)/i)>0||e.search(/^data\:image\/webp/)===0?`image/webp`:e.search(/\.ktx2($|\?)/i)>0||e.search(/^data\:image\/ktx2/)===0?`image/ktx2`:`image/png`}var ho=new z,go=class{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new va,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let n=!1,r=-1,i=!1,a=-1;if(typeof navigator<`u`&&navigator.userAgent!==void 0){let e=navigator.userAgent;n=/^((?!chrome|android).)*safari/i.test(e)===!0;let t=e.match(/Version\/(\d+)/);r=n&&t?parseInt(t[1],10):-1,i=e.indexOf(`Firefox`)>-1,a=i?e.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>`u`||n&&r<17||i&&a<98?(this.textureLoader=new Nt(this.options.manager),this.textureLoader.setPriority(this.options.priority),this.textureLoader.setCache(this.options.cache)):(this.textureLoader=new Ct(this.options.manager),this.textureLoader.setPriority(this.options.priority),this.textureLoader.setCache(this.options.cache)),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setWithCredentials(this.options.withCredentials),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new M(this.options.manager),this.fileLoader.setPriority(this.options.priority),this.fileLoader.setCache(this.options.cache),this.fileLoader.setResponseType(`arraybuffer`),(this.options.withCredentials||this.options.crossOrigin===`use-credentials`)&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){let n=this,r=this.json,i=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(e){return e._markDefs&&e._markDefs()}),Promise.all(this._invokeAll(function(e){return e.beforeRoot&&e.beforeRoot()})).then(function(){return Promise.all([n.getDependencies(`scene`),n.getDependencies(`animation`),n.getDependencies(`camera`)])}).then(function(t){let a={scene:t[0][r.scene||0],scenes:t[0],animations:t[1],cameras:t[2],asset:r.asset,parser:n,userData:{}};return oo(i,a,r),so(a,r),Promise.all(n._invokeAll(function(e){return e.afterRoot&&e.afterRoot(a)})).then(function(){for(let e of a.scenes)e.updateMatrixWorld();e(a)})}).catch(t)}_markDefs(){let e=this.json.nodes||[],t=this.json.skins||[],n=this.json.meshes||[];for(let n=0,r=t.length;n<r;n++){let r=t[n].joints;for(let t=0,n=r.length;t<n;t++)e[r[t]].isBone=!0}for(let t=0,r=e.length;t<r;t++){let r=e[t];r.mesh!==void 0&&(this._addNodeRef(this.meshCache,r.mesh),r.skin!==void 0&&(n[r.mesh].isSkinnedMesh=!0)),r.camera!==void 0&&this._addNodeRef(this.cameraCache,r.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,n){if(e.refs[t]<=1)return n;let r=n.clone(),i=(e,t)=>{let n=this.associations.get(e);n!=null&&this.associations.set(t,n);for(let[n,r]of e.children.entries())i(r,t.children[n])};return i(n,r),r.name+=`_instance_`+e.uses[t]++,r}_invokeOne(e){let t=Object.values(this.plugins);t.push(this);for(let n=0;n<t.length;n++){let r=e(t[n]);if(r)return r}return null}_invokeAll(e){let t=Object.values(this.plugins);t.unshift(this);let n=[];for(let r=0;r<t.length;r++){let i=e(t[r]);i&&n.push(i)}return n}getDependency(e,t){let n=e+`:`+t,r=this.cache.get(n);if(!r){switch(e){case`scene`:r=this.loadScene(t);break;case`node`:r=this._invokeOne(function(e){return e.loadNode&&e.loadNode(t)});break;case`mesh`:r=this._invokeOne(function(e){return e.loadMesh&&e.loadMesh(t)});break;case`accessor`:r=this.loadAccessor(t);break;case`bufferView`:r=this._invokeOne(function(e){return e.loadBufferView&&e.loadBufferView(t)});break;case`buffer`:r=this.loadBuffer(t);break;case`material`:r=this._invokeOne(function(e){return e.loadMaterial&&e.loadMaterial(t)});break;case`texture`:r=this._invokeOne(function(e){return e.loadTexture&&e.loadTexture(t)});break;case`skin`:r=this.loadSkin(t);break;case`animation`:r=this._invokeOne(function(e){return e.loadAnimation&&e.loadAnimation(t)});break;case`camera`:r=this.loadCamera(t);break;default:if(r=this._invokeOne(function(n){return n!=this&&n.getDependency&&n.getDependency(e,t)}),!r)throw Error(`Unknown type: `+e)}this.cache.add(n,r)}return r}getDependencies(e){let t=this.cache.get(e);if(!t){let n=this,r=this.json[e+(e===`mesh`?`es`:`s`)]||[];t=Promise.all(r.map(function(t,r){return n.getDependency(e,r)})),this.cache.add(e,t)}return t}loadBuffer(e){let t=this.json.buffers[e],n=this.fileLoader;if(t.type&&t.type!==`arraybuffer`)throw Error(`THREE.GLTFLoader: `+t.type+` buffer type is not supported.`);if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[ba.KHR_BINARY_GLTF].body);let r=this.options;return new Promise(function(e,i){n.load(ae.resolveURL(t.uri,r.path),e,void 0,function(){i(Error(`THREE.GLTFLoader: Failed to load buffer "`+t.uri+`".`))})})}loadBufferView(e){let t=this.json.bufferViews[e];return this.getDependency(`buffer`,t.buffer).then(function(e){let n=t.byteLength||0,r=t.byteOffset||0;return e.slice(r,r+n)})}loadAccessor(e){let t=this,n=this.json,r=this.json.accessors[e];if(r.bufferView===void 0&&r.sparse===void 0){let e=eo[r.type],t=Za[r.componentType],n=r.normalized===!0,i=new t(r.count*e);return Promise.resolve(new ht(i,e,n))}let i=[];return r.bufferView===void 0?i.push(null):i.push(this.getDependency(`bufferView`,r.bufferView)),r.sparse!==void 0&&(i.push(this.getDependency(`bufferView`,r.sparse.indices.bufferView)),i.push(this.getDependency(`bufferView`,r.sparse.values.bufferView))),Promise.all(i).then(function(e){let i=e[0],a=eo[r.type],o=Za[r.componentType],s=o.BYTES_PER_ELEMENT,c=s*a,l=r.byteOffset||0,u=r.bufferView===void 0?void 0:n.bufferViews[r.bufferView].byteStride,d=r.normalized===!0,f,p;if(u&&u!==c){let e=Math.floor(l/u),n=`InterleavedBuffer:`+r.bufferView+`:`+r.componentType+`:`+e+`:`+r.count,c=t.cache.get(n);c||(f=new o(i,e*u,r.count*u/s),c=new lt(f,u/s),t.cache.add(n,c)),p=new Mt(c,a,l%u/s,d)}else f=i===null?new o(r.count*a):new o(i,l,r.count*a),p=new ht(f,a,d);if(r.sparse!==void 0){let t=eo.SCALAR,n=Za[r.sparse.indices.componentType],s=r.sparse.indices.byteOffset||0,c=r.sparse.values.byteOffset||0,l=new n(e[1],s,r.sparse.count*t),u=new o(e[2],c,r.sparse.count*a);i!==null&&(p=new ht(p.array.slice(),p.itemSize,p.normalized)),p.normalized=!1;for(let e=0,t=l.length;e<t;e++){let t=l[e];if(p.setX(t,u[e*a]),a>=2&&p.setY(t,u[e*a+1]),a>=3&&p.setZ(t,u[e*a+2]),a>=4&&p.setW(t,u[e*a+3]),a>=5)throw Error(`THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.`)}p.normalized=d}return p})}loadTexture(e){let t=this.json,n=this.options,r=t.textures[e].source,i=t.images[r],a=this.textureLoader;if(i.uri){let e=n.manager.getHandler(i.uri);e!==null&&(a=e)}return this.loadTextureImage(e,r,a)}loadTextureImage(e,t,n){let r=this,i=this.json,a=i.textures[e],o=i.images[t],s=(o.uri||o.bufferView)+`:`+a.sampler;if(this.textureCache[s])return this.textureCache[s];let c=this.loadImageSource(t,n).then(function(t){t.flipY=!1,t.name=a.name||o.name||``,t.name===``&&typeof o.uri==`string`&&o.uri.startsWith(`data:image/`)===!1&&(t.name=o.uri);let n=(i.samplers||{})[a.sampler]||{};return t.magFilter=Qa[n.magFilter]||1006,t.minFilter=Qa[n.minFilter]||1008,t.wrapS=$a[n.wrapS]||1e3,t.wrapT=$a[n.wrapT]||1e3,t.generateMipmaps=!t.isCompressedTexture&&t.minFilter!==1003&&t.minFilter!==1006,r.associations.set(t,{textures:e}),t}).catch(function(){return null});return this.textureCache[s]=c,c}loadImageSource(e,t){let n=this,r=this.json,i=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(e=>e.clone());let a=r.images[e],o=self.URL||self.webkitURL,s=a.uri||``,c=!1,l;if(t.isKTX2Loader===!0&&a.bufferView!==void 0)l=n.getDependency(`bufferView`,a.bufferView).then(function(e){return new Promise(function(n,r){t.parse(e,n,r)})});else{if(a.bufferView!==void 0)s=n.getDependency(`bufferView`,a.bufferView).then(function(e){c=!0;let t=new Blob([e],{type:a.mimeType});return s=o.createObjectURL(t),s});else if(a.uri===void 0)throw Error(`THREE.GLTFLoader: Image `+e+` is missing URI and bufferView`);l=Promise.resolve(s).then(function(e){return new Promise(function(n,r){let a=n;t.isImageBitmapLoader===!0&&(a=function(e){let t=new G(e);t.needsUpdate=!0,n(t)}),t.load(ae.resolveURL(e,i.path),a,void 0,r)})})}let u=l.then(function(e){return c===!0&&o.revokeObjectURL(s),so(e,a),e.userData.mimeType=a.mimeType||mo(a.uri),e}).catch(function(e){throw console.error(`THREE.GLTFLoader: Couldn't load texture`,s),e});return this.sourceCache[e]=u,u}assignTexture(e,t,n,r){let i=this;return this.getDependency(`texture`,n.index).then(function(a){if(!a)return null;if(n.texCoord!==void 0&&n.texCoord>0&&(a=a.clone(),a.channel=n.texCoord),i.extensions[ba.KHR_TEXTURE_TRANSFORM]){let e=n.extensions===void 0?void 0:n.extensions[ba.KHR_TEXTURE_TRANSFORM];if(e){let t=i.associations.get(a);a=i.extensions[ba.KHR_TEXTURE_TRANSFORM].extendTexture(a,e),i.associations.set(a,t)}}return r!==void 0&&(a.colorSpace=r),e[t]=a,a})}assignFinalMaterial(e){let t=e.geometry,r=e.material,i=t.attributes.tangent===void 0,a=t.attributes.color!==void 0,o=t.attributes.normal===void 0;if(e.isPoints){let e=`PointsMaterial:`+r.uuid,t=this.cache.get(e);t||(t=new n,at.prototype.copy.call(t,r),t.color.copy(r.color),t.map=r.map,t.sizeAttenuation=!1,this.cache.add(e,t)),r=t}else if(e.isLine){let e=`LineBasicMaterial:`+r.uuid,t=this.cache.get(e);t||(t=new Ht,at.prototype.copy.call(t,r),t.color.copy(r.color),t.map=r.map,this.cache.add(e,t)),r=t}if(i||a||o){let e=`ClonedMaterial:`+r.uuid+`:`;i&&(e+=`derivative-tangents:`),a&&(e+=`vertex-colors:`),o&&(e+=`flat-shading:`);let t=this.cache.get(e);t||(t=r.clone(),a&&(t.vertexColors=!0),o&&(t.flatShading=!0),i&&(t.normalScale&&(t.normalScale.y*=-1),t.clearcoatNormalScale&&(t.clearcoatNormalScale.y*=-1)),this.cache.add(e,t),this.associations.set(t,this.associations.get(r))),r=t}e.material=r}getMaterialType(){return Gt}loadMaterial(e){let t=this,n=this.json,r=this.extensions,i=n.materials[e],a,o={},s=i.extensions||{},c=[];if(s[ba.KHR_MATERIALS_UNLIT]){let e=r[ba.KHR_MATERIALS_UNLIT];a=e.getMaterialType(),c.push(e.extendParams(o,i,t))}else{let n=i.pbrMetallicRoughness||{};if(o.color=new U(1,1,1),o.opacity=1,Array.isArray(n.baseColorFactor)){let e=n.baseColorFactor;o.color.setRGB(e[0],e[1],e[2],he),o.opacity=e[3]}n.baseColorTexture!==void 0&&c.push(t.assignTexture(o,`map`,n.baseColorTexture,Dt)),o.metalness=n.metallicFactor===void 0?1:n.metallicFactor,o.roughness=n.roughnessFactor===void 0?1:n.roughnessFactor,n.metallicRoughnessTexture!==void 0&&(c.push(t.assignTexture(o,`metalnessMap`,n.metallicRoughnessTexture)),c.push(t.assignTexture(o,`roughnessMap`,n.metallicRoughnessTexture))),a=this._invokeOne(function(t){return t.getMaterialType&&t.getMaterialType(e)}),c.push(Promise.all(this._invokeAll(function(t){return t.extendMaterialParams&&t.extendMaterialParams(e,o)})))}i.doubleSided===!0&&(o.side=2);let l=i.alphaMode||io.OPAQUE;if(l===io.BLEND?(o.transparent=!0,o.depthWrite=!1):(o.transparent=!1,l===io.MASK&&(o.alphaTest=i.alphaCutoff===void 0?.5:i.alphaCutoff)),i.normalTexture!==void 0&&a!==se&&(c.push(t.assignTexture(o,`normalMap`,i.normalTexture)),o.normalScale=new H(1,1),i.normalTexture.scale!==void 0)){let e=i.normalTexture.scale;o.normalScale.set(e,e)}if(i.occlusionTexture!==void 0&&a!==se&&(c.push(t.assignTexture(o,`aoMap`,i.occlusionTexture)),i.occlusionTexture.strength!==void 0&&(o.aoMapIntensity=i.occlusionTexture.strength)),i.emissiveFactor!==void 0&&a!==se){let e=i.emissiveFactor;o.emissive=new U().setRGB(e[0],e[1],e[2],he)}return i.emissiveTexture!==void 0&&a!==se&&c.push(t.assignTexture(o,`emissiveMap`,i.emissiveTexture,Dt)),Promise.all(c).then(function(){let n=new a(o);return i.name&&(n.name=i.name),so(n,i),t.associations.set(n,{materials:e}),i.extensions&&oo(r,n,i),n})}createUniqueName(e){let t=qe.sanitizeNodeName(e||``);return t in this.nodeNamesUsed?t+`_`+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){let t=this,n=this.extensions,r=this.primitiveCache;function i(e){return n[ba.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(e,t).then(function(n){return vo(n,e,t)})}let a=[];for(let n=0,o=e.length;n<o;n++){let o=e[n],s=uo(o),c=r[s];if(c)a.push(c.promise);else{let e;e=o.extensions&&o.extensions[ba.KHR_DRACO_MESH_COMPRESSION]?i(o):vo(new ut,o,t),o.mode===Xa.TRIANGLE_STRIP?e=e.then(e=>pa(e,1)):o.mode===Xa.TRIANGLE_FAN&&(e=e.then(e=>pa(e,2))),r[s]={primitive:o,promise:e},a.push(e)}}return Promise.all(a)}loadMesh(e){let n=this,r=this.json,i=this.extensions,a=r.meshes[e],o=a.primitives,s=[];for(let e=0,t=o.length;e<t;e++){let t=o[e].material===void 0?ao(this.cache):this.getDependency(`material`,o[e].material);s.push(t)}return s.push(n.loadGeometries(o)),Promise.all(s).then(async function(r){let s=r.slice(0,r.length-1),c=r[r.length-1],l=[];for(let t=0,r=c.length;t<r;t++){let r=c[t],u=o[t],d,f=s[t];if(u.mode===Xa.TRIANGLES||u.mode===Xa.TRIANGLE_STRIP||u.mode===Xa.TRIANGLE_FAN||u.mode===void 0){let e=a.isSkinnedMesh===!0,t=r.hasAttribute(`skinIndex`)&&r.hasAttribute(`skinWeight`);e&&t===!1&&console.warn(`THREE.GLTFLoader: Missing skinIndex or skinWeight attributes. Skinning disabled.`),d=e&&t?new jt(r,f):new V(r,f),d.isSkinnedMesh===!0&&d.normalizeSkinWeights()}else if(u.mode===Xa.LINES)d=new zt(r,f);else if(u.mode===Xa.LINE_STRIP)d=new Re(r,f);else if(u.mode===Xa.LINE_LOOP)d=new He(r,f);else if(u.mode===Xa.POINTS)d=new le(r,f);else throw Error(`THREE.GLTFLoader: Primitive mode unsupported: `+u.mode);Object.keys(d.geometry.morphAttributes).length>0&&lo(d,a),d.name=n.createUniqueName(a.name||`mesh_`+e),so(d,a),u.extensions&&oo(i,d,u),n.assignFinalMaterial(d),l.push(d)}for(let t=0,r=l.length;t<r;t++)n.associations.set(l[t],{meshes:e,primitives:t});if(l.length===1)return a.extensions&&oo(i,l[0],a),l[0];let u=new t;a.extensions&&oo(i,u,a),n.associations.set(u,{meshes:e});for(let e=0,t=l.length;e<t;e++)u.add(l[e]);return u})}loadCamera(e){let t,n=this.json.cameras[e],r=n[n.type];if(!r)console.warn(`THREE.GLTFLoader: Missing camera parameters.`);else return n.type===`perspective`?t=new j(a.radToDeg(r.yfov),r.aspectRatio||1,r.znear||1,r.zfar||2e6):n.type===`orthographic`&&(t=new F(-r.xmag,r.xmag,r.ymag,-r.ymag,r.znear,r.zfar)),n.name&&(t.name=this.createUniqueName(n.name)),so(t,n),Promise.resolve(t)}loadSkin(e){let t=this.json.skins[e],n=[];for(let e=0,r=t.joints.length;e<r;e++)n.push(this._loadNodeShallow(t.joints[e]));return t.inverseBindMatrices===void 0?n.push(null):n.push(this.getDependency(`accessor`,t.inverseBindMatrices)),Promise.all(n).then(function(e){let n=e.pop(),r=e,i=[],a=[];for(let e=0,o=r.length;e<o;e++){let o=r[e];if(o){i.push(o);let t=new z;n!==null&&t.fromArray(n.array,e*16),a.push(t)}else console.warn(`THREE.GLTFLoader: Joint "%s" could not be found.`,t.joints[e])}return new ct(i,a)})}loadAnimation(e){let t=this.json,n=this,r=t.animations[e],i=r.name?r.name:`animation_`+e,a=[],o=[],s=[],c=[],l=[];for(let e=0,t=r.channels.length;e<t;e++){let t=r.channels[e],n=r.samplers[t.sampler],i=t.target,u=i.node,d=r.parameters===void 0?n.input:r.parameters[n.input],f=r.parameters===void 0?n.output:r.parameters[n.output];i.node!==void 0&&(a.push(this.getDependency(`node`,u)),o.push(this.getDependency(`accessor`,d)),s.push(this.getDependency(`accessor`,f)),c.push(n),l.push(i))}return Promise.all([Promise.all(a),Promise.all(o),Promise.all(s),Promise.all(c),Promise.all(l)]).then(function(e){let t=e[0],a=e[1],o=e[2],s=e[3],c=e[4],l=[];for(let e=0,r=t.length;e<r;e++){let r=t[e],i=a[e],u=o[e],d=s[e],f=c[e];if(r===void 0)continue;r.updateMatrix&&r.updateMatrix();let p=n._createAnimationTracks(r,i,u,d,f);if(p)for(let e=0;e<p.length;e++)l.push(p[e])}let u=new Ue(i,void 0,l);return so(u,r),u})}createNodeMesh(e){let t=this.json,n=this,r=t.nodes[e];return r.mesh===void 0?null:n.getDependency(`mesh`,r.mesh).then(function(e){let t=n._getNodeRef(n.meshCache,r.mesh,e);return r.weights!==void 0&&t.traverse(function(e){if(e.isMesh)for(let t=0,n=r.weights.length;t<n;t++)e.morphTargetInfluences[t]=r.weights[t]}),t})}loadNode(e){let t=this.json,n=this,r=t.nodes[e],i=n._loadNodeShallow(e),a=[],o=r.children||[];for(let e=0,t=o.length;e<t;e++)a.push(n.getDependency(`node`,o[e]));let s=r.skin===void 0?Promise.resolve(null):n.getDependency(`skin`,r.skin);return Promise.all([i,Promise.all(a),s]).then(function(e){let t=e[0],n=e[1],r=e[2];r!==null&&t.traverse(function(e){e.isSkinnedMesh&&e.bind(r,ho)});for(let e=0,r=n.length;e<r;e++)t.add(n[e]);if(t.userData.pivot!==void 0&&n.length>0){let e=t.userData.pivot,r=n[0];t.pivot=new v().fromArray(e),t.position.x-=e[0],t.position.y-=e[1],t.position.z-=e[2],r.position.set(0,0,0),delete t.userData.pivot}return t})}_loadNodeShallow(e){let n=this.json,r=this.extensions,i=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let a=n.nodes[e],o=a.name?i.createUniqueName(a.name):``,s=[],c=i._invokeOne(function(t){return t.createNodeMesh&&t.createNodeMesh(e)});return c&&s.push(c),a.camera!==void 0&&s.push(i.getDependency(`camera`,a.camera).then(function(e){return i._getNodeRef(i.cameraCache,a.camera,e)})),i._invokeAll(function(t){return t.createNodeAttachment&&t.createNodeAttachment(e)}).forEach(function(e){s.push(e)}),this.nodeCache[e]=Promise.all(s).then(function(n){let s;if(s=a.isBone===!0?new kt:n.length>1?new t:n.length===1?n[0]:new x,s!==n[0])for(let e=0,t=n.length;e<t;e++)s.add(n[e]);if(a.name&&(s.userData.name=a.name,s.name=o),so(s,a),a.extensions&&oo(r,s,a),a.matrix!==void 0){let e=new z;e.fromArray(a.matrix),s.applyMatrix4(e)}else a.translation!==void 0&&s.position.fromArray(a.translation),a.rotation!==void 0&&s.quaternion.fromArray(a.rotation),a.scale!==void 0&&s.scale.fromArray(a.scale);if(!i.associations.has(s))i.associations.set(s,{});else if(a.mesh!==void 0&&i.meshCache.refs[a.mesh]>1){let e=i.associations.get(s);i.associations.set(s,{...e})}return i.associations.get(s).nodes=e,s}),this.nodeCache[e]}loadScene(e){let n=this.extensions,r=this.json.scenes[e],i=this,a=new t;r.name&&(a.name=i.createUniqueName(r.name)),so(a,r),r.extensions&&oo(n,a,r);let o=r.nodes||[],s=[];for(let e=0,t=o.length;e<t;e++)s.push(i.getDependency(`node`,o[e]));return Promise.all(s).then(function(e){for(let t=0,n=e.length;t<n;t++){let n=e[t];n.parent===null?a.add(n):a.add(ha(n))}return i.associations=(e=>{let t=new Map;for(let[e,n]of i.associations)(e instanceof at||e instanceof G)&&t.set(e,n);return e.traverse(e=>{let n=i.associations.get(e);n!=null&&t.set(e,n)}),t})(a),a})}_createAnimationTracks(e,t,n,r,i){let a=[],o=e.name?e.name:e.uuid,s=[];function c(e){e.morphTargetInfluences&&s.push(e.name?e.name:e.uuid)}no[i.path]===no.weights?(c(e),e.isGroup&&e.children.forEach(c)):s.push(o);let l;switch(no[i.path]){case no.weights:l=Ee;break;case no.rotation:l=xt;break;case no.translation:case no.scale:l=L;break;default:l=n.itemSize===1?Ee:L}let u=r.interpolation===void 0?_t:ro[r.interpolation],d=this._getArrayFromAccessor(n);for(let e=0,n=s.length;e<n;e++){let n=new l(s[e]+`.`+no[i.path],t.array,d,u);r.interpolation===`CUBICSPLINE`&&this._createCubicSplineTrackInterpolant(n),a.push(n)}return a}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){let e=po(t.constructor),n=new Float32Array(t.length);for(let r=0,i=t.length;r<i;r++)n[r]=t[r]*e;t=n}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(e){return new(this instanceof xt?Ya:qa)(this.times,this.values,this.getValueSize()/3,e)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function _o(e,t,n){let r=t.attributes,i=new We;if(r.POSITION!==void 0){let e=n.json.accessors[r.POSITION],t=e.min,a=e.max;if(t!==void 0&&a!==void 0){if(i.set(new v(t[0],t[1],t[2]),new v(a[0],a[1],a[2])),e.normalized){let t=po(Za[e.componentType]);i.min.multiplyScalar(t),i.max.multiplyScalar(t)}}else{console.warn(`THREE.GLTFLoader: Missing min/max properties for accessor POSITION.`);return}}else return;let a=t.targets;if(a!==void 0){let e=new v,t=new v;for(let r=0,i=a.length;r<i;r++){let i=a[r];if(i.POSITION!==void 0){let r=n.json.accessors[i.POSITION],a=r.min,o=r.max;if(a!==void 0&&o!==void 0){if(t.setX(Math.max(Math.abs(a[0]),Math.abs(o[0]))),t.setY(Math.max(Math.abs(a[1]),Math.abs(o[1]))),t.setZ(Math.max(Math.abs(a[2]),Math.abs(o[2]))),r.normalized){let e=po(Za[r.componentType]);t.multiplyScalar(e)}e.max(t)}else console.warn(`THREE.GLTFLoader: Missing min/max properties for accessor POSITION.`)}}i.expandByVector(e)}e.boundingBox=i;let o=new Ge;i.getCenter(o.center),o.radius=i.min.distanceTo(i.max)/2,e.boundingSphere=o}function vo(e,t,n){let r=t.attributes,i=[];function a(t,r){return n.getDependency(`accessor`,t).then(function(t){e.setAttribute(r,t)})}for(let t in r){let n=to[t]||t.toLowerCase();n in e.attributes||i.push(a(r[t],n))}if(t.indices!==void 0&&!e.index){let r=n.getDependency(`accessor`,t.indices).then(function(t){e.setIndex(t)});i.push(r)}return u.workingColorSpace!==`srgb-linear`&&`COLOR_0`in r&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${u.workingColorSpace}" not supported.`),so(e,t),_o(e,t,n),Promise.all(i).then(function(){return t.targets===void 0?e:co(e,t.targets,n)})}var yo=Math.PI*2,bo=2.399963,xo={uTime:{value:0},uWind:{value:new v(.8,.6,1)},uGlow:{value:1}},So=(e,t)=>[e[0]+t[0],e[1]+t[1],e[2]+t[2]],Co=(e,t)=>[e[0]-t[0],e[1]-t[1],e[2]-t[2]],wo=(e,t)=>[e[0]*t,e[1]*t,e[2]*t],To=(e,t,n)=>[e[0]+t[0]*n,e[1]+t[1]*n,e[2]+t[2]*n],Eo=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2],Do=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],Oo=e=>{let t=Math.hypot(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]},ko=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],Ao=[0,1,0],jo=new U,X=e=>(jo.setHex(e),[jo.r,jo.g,jo.b]),Mo=ko,No=wo;function Po(e,t){if(t<=e[0][0])return e[0][1];for(let n=1;n<e.length;n++)if(t<=e[n][0]){let r=e[n-1],i=e[n];return Mo(r[1],i[1],(t-r[0])/(i[0]-r[0]))}return e[e.length-1][1]}function Fo(e){let t=Oo(Do(e,Math.abs(e[1])<.9?Ao:[1,0,0]));return[t,Do(e,t)]}function Io(e){let t=0x811c9dc5;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return t>>>0}var Lo=class{constructor(){this.P=[],this.N=[],this.C=[],this.W=[],this.M=[],this.I=[],this.n=0,this.flutter=0,this.phase=0,this.trans=0,this.tint=0,this.glow=0}set(e){for(let t in e)this[t]=e[t];return this}v(e,t,n,r=this.flutter,i=this.glow){let a=Math.hypot(t[0],t[1],t[2])||1;return this.P.push(e[0],e[1],e[2]),this.N.push(t[0]/a,t[1]/a,t[2]/a),this.C.push(n[0],n[1],n[2]),this.W.push(0,r,this.phase),this.M.push(this.trans,this.tint,i),this.n++}tri(e,t,n,r){let i=this.P,a=this.N,o=i[e*3],s=i[e*3+1],c=i[e*3+2],l=i[t*3]-o,u=i[t*3+1]-s,d=i[t*3+2]-c,f=i[n*3]-o,p=i[n*3+1]-s,m=i[n*3+2]-c,h=u*m-d*p,g=d*f-l*m,_=l*p-u*f;if(h*h+g*g+_*_<1e-12)return;let v,y,b;r?(v=r[0],y=r[1],b=r[2]):(v=a[e*3]+a[t*3]+a[n*3],y=a[e*3+1]+a[t*3+1]+a[n*3+1],b=a[e*3+2]+a[t*3+2]+a[n*3+2]),h*v+g*y+_*b<0?this.I.push(e,n,t):this.I.push(e,t,n)}quad(e,t,n,r,i){this.tri(e,t,n,i),this.tri(e,n,r,i)}get tris(){return this.I.length/3}geometry(e){let t=this.n,n=this.W,r=this.P;for(let i=0;i<t;i++){let t=J(r[i*3+1]/e.H,0,1.2);n[i*3]=e.amp*t**+e.pow}let i=new ut;return i.setAttribute(`position`,new vt(this.P,3)),i.setAttribute(`normal`,new vt(this.N,3)),i.setAttribute(`color`,new vt(this.C,3)),i.setAttribute(`aWind`,new vt(this.W,3)),i.setAttribute(`aMat`,new vt(this.M,3)),i.setIndex(t>65535?new Ft(this.I,1):new d(this.I,1)),i.computeBoundingBox(),i.computeBoundingSphere(),i}};function Ro(e,t,n,r,i,a={}){let o=t.length,s=[],c=null;for(let l=0;l<o;l++){let u=Oo(Co(t[Math.min(o-1,l+1)],t[Math.max(0,l-1)]));c=Oo(c?To(c,u,-Eo(c,u)):Do(u,Math.abs(u[1])<.9?Ao:[1,0,0]));let d=Do(u,c),f=l/(o-1),p=n[l],m=a.flutter?a.flutter(f):e.flutter,h=a.glow?a.glow(f):e.glow;if(p<1e-4){s.push([e.v(t[l],l===0?wo(u,-1):u,i(f,l,0),m,h)]);continue}let g=[];for(let n=0;n<r;n++){let o=(a.rot||0)+n/r*yo,s=p*(a.rib&&n&1?1-a.rib:1),u=Math.cos(o),_=Math.sin(o),v=[c[0]*u+d[0]*_,c[1]*u+d[1]*_,c[2]*u+d[2]*_];g.push(e.v(To(t[l],v,s),a.nUp?To(v,Ao,a.nUp):v,i(f,l,n),m,h))}s.push(g)}for(let t=0;t<o-1;t++){let n=s[t],i=s[t+1];if(n.length!==1||i.length!==1)for(let t=0;t<r;t++){let a=(t+1)%r;n.length===1?e.tri(n[0],i[t],i[a]):i.length===1?e.tri(n[t],n[a],i[0]):e.quad(n[t],n[a],i[a],i[t])}}return s}function zo(e,t){let n=t.axis,[r,i]=Fo(n),a=t.n*2,o=wo(n,-1),s=t.rl,c=t.ll,l=t.aj,u=e.v(t.apex,o,t.cf(0,0),0),d=[],f=[],p=[],m=[],h=[],g=t.nMid||[.78,.62],_=t.nLong||[.72,.7],v=t.nShort||[.55,.85];for(let u=0;u<a;u++){let y=!(u&1),b=t.rot+(u+(l?l[u%16]*.3:0))/a*yo,x=[r[0]*Math.cos(b)+i[0]*Math.sin(b),r[1]*Math.cos(b)+i[1]*Math.sin(b),r[2]*Math.cos(b)+i[2]*Math.sin(b)],S=1+(t.asym?t.asym[1]*Math.cos(b-t.asym[0]):0),C=t.R*S*(s?s[u%16]:1)*(y?1:t.shortR),w=t.L*(y?c?c[u%16]:1:t.shortL),T=To(To(t.apex,n,w),x,C);if(h.push(x),f.push(T),t.mid){let r=To(To(t.apex,n,w*t.mid[1]),x,C*t.mid[0]);d.push(r),p.push(e.v(r,So(wo(x,g[0]),wo(o,g[1])),t.cf(1,u),t.flutter*.3))}let E=y?_:v;m.push(e.v(T,So(wo(x,E[0]),wo(o,E[1])),t.cf(y?2:3,u),t.flutter*(y?1:.6)))}for(let n=0;n<a;n++){let r=(n+1)%a,i=So(So(h[n],h[r]),wo(o,1.2));t.mid?(e.tri(u,p[n],p[r],i),n&1?(e.tri(p[n],m[n],p[r],i),e.tri(m[n],m[r],p[r],i)):(e.tri(p[n],m[n],m[r],i),e.tri(p[n],m[r],p[r],i))):e.tri(u,m[n],m[r],i)}return{mid:d,rim:f,E:h,up:o}}var Bo=(()=>{let e={},t=(1+Math.sqrt(5))/2;e.ico={v:[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(Oo),f:[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]};let n=e=>{let t=[[0,1,0]],n=[];for(let n=0;n<e;n++){let r=n/e*yo;t.push(Oo([Math.cos(r),n&1?.22:-.12,Math.sin(r)]))}t.push([0,-1,0]);for(let t=0;t<e;t++){let r=(t+1)%e;n.push([0,1+t,1+r],[e+1,1+t,1+r])}return{v:t,f:n}},r=e=>{let t=[[0,1,0]],n=[];for(let n=0;n<e;n++){let r=n/e*yo;t.push(Oo([Math.cos(r),.5,Math.sin(r)]))}for(let n=0;n<e;n++){let r=(n+.5)/e*yo;t.push(Oo([Math.cos(r),-.42,Math.sin(r)]))}t.push([0,-1,0]);for(let t=0;t<e;t++){let r=(t+1)%e;n.push([0,1+t,1+r],[1+t,1+e+t,1+r],[1+r,1+e+t,1+e+r],[2*e+1,1+e+t,1+e+r])}return{v:t,f:n}};return e.bipy3=n(3),e.bipy4=n(4),e.bipy5=n(5),e.bipy6=n(6),e.drum4=r(4),e.drum5=r(5),e})();function Vo(e,t,n,r){let i=Bo[r.shape||`ico`],a=new Et(r.seed||1),o=Math.cos(r.yaw||0),s=Math.sin(r.yaw||0),c=Math.cos(r.tilt||0),l=Math.sin(r.tilt||0),u=[],d=[];for(let f of i.v){let i=f[1]*c-f[2]*l,p=f[1]*l+f[2]*c,m=[f[0]*o+p*s,i,-f[0]*s+p*o],h=1+(r.disp||0)*(a.next()*2-1),g=[t[0]+m[0]*n[0]*h,t[1]+m[1]*n[1]*h,t[2]+m[2]*n[2]*h],_=Oo([m[0]/n[0],m[1]/n[1],m[2]/n[2]]);r.nc&&r.nb&&(_=ko(_,Oo(Co(g,r.nc)),r.nb)),d.push(m),u.push(e.v(g,_,r.cf(m,g),(r.flutter||0)*(.55+.45*Math.hypot(m[0],m[2]))))}for(let t of i.f)e.tri(u[t[0]],u[t[1]],u[t[2]],So(So(d[t[0]],d[t[1]]),d[t[2]]))}function Ho(e,t,n,r,i,a,o,s,c,l={}){let u=[Math.cos(n),0,Math.sin(n)],d=[-Math.sin(n),0,Math.cos(n)],f=l.flutter??.08,p=l.segs??2,m=l.nUp??.8,h=Oo([-u[0]*i,r,-u[2]*i]),g=Oo(So(wo(Ao,m),wo(h,1-m))),_=[t[0],t[1]-.12,t[2]],v=e.v(To(_,d,-a/2),g,o,0),y=e.v(To(_,d,a/2),g,o,0),b=[t[0]+u[0]*r,t[1]+i,t[2]+u[2]*r];if(p===1){e.tri(v,y,e.v(b,g,c,f),g);return}if(p===0){let t=(l.topW??.3)*a/2,n=e.v(To(b,d,-t),g,c,f),r=e.v(To(b,d,t),g,c,f);e.quad(v,y,r,n,g);return}let x=l.midAt??.55,S=(l.midW??.7)*a/2,C=l.bow??.4,w=[t[0]+u[0]*r*C,t[1]+i*x,t[2]+u[2]*r*C],T=e.v(To(w,d,-S),g,s,f*.35),E=e.v(To(w,d,S),g,s,f*.35);e.quad(v,y,E,T,g),e.tri(T,E,e.v(b,g,c,f),g)}function Uo(e,t,n,r){let i=t.length,a=[];for(let o=0;o<i;o++){let s=Oo(Co(t[Math.min(i-1,o+1)],t[Math.max(0,o-1)])),c=Do(s,Ao);Eo(c,c)<1e-6&&(c=[1,0,0]),c=Oo(c);let l=Oo(Do(c,s)),u=o/(i-1),d=n(u,o),f=r.flutter*u*u;if(o===i-1||d<1e-4){a.push([e.v(t[o],l,r.cf(u,0),f)]);continue}let p=(r.v||0)*d,m=e.v(To(To(t[o],c,-d),l,-p),To(l,c,-.55),r.cf(u,1),f),h=e.v(To(To(t[o],c,d),l,-p),To(l,c,.55),r.cf(u,1),f);r.spine?a.push([m,e.v(t[o],l,r.cf(u,0),f),h]):a.push([m,h])}for(let t=0;t<i-1;t++){let n=a[t],r=a[t+1];if(n.length!==1||r.length!==1){if(r.length===1)for(let t=0;t<n.length-1;t++)e.tri(n[t],n[t+1],r[0]);else if(n.length===1)for(let t=0;t<r.length-1;t++)e.tri(n[0],r[t],r[t+1]);else for(let t=0;t<n.length-1;t++)e.quad(n[t],n[t+1],r[t+1],r[t])}}}function Wo(e,t,n,r,i,a,o,s={}){let[c,l]=Fo(n),u=s.rot||0,d=s.shoulder??.74,f=So(To(t,n,r),So(wo(c,i*(s.tipOff?.[0]??0)),wo(l,i*(s.tipOff?.[1]??0)))),p=(e,r)=>{let i=[];for(let o=0;o<a;o++){let s=u+o/a*yo;i.push(So(To(t,n,e),So(wo(c,Math.cos(s)*r),wo(l,Math.sin(s)*r))))}return i},m=p(-.8,i*.82),h=p(r*d,i),g=s.glow?.[0]??.1,_=s.glow?.[1]??.5,v=s.glow?.[2]??1.2;for(let t=0;t<a;t++){let n=(t+1)%a,r=(t+.5)/a*yo+u,i=So(wo(c,Math.cos(r)),wo(l,Math.sin(r))),s=Oo(Do(Co(m[n],m[t]),Co(h[t],m[t]))),d=Eo(s,i)<0?wo(s,-1):s,p=e.v(m[t],d,o(0,t),0,g),y=e.v(m[n],d,o(0,t),0,g),b=e.v(h[n],d,o(1,t),0,_),x=e.v(h[t],d,o(1,t),0,_);e.quad(p,y,b,x,d);let S=Oo(Do(Co(h[n],h[t]),Co(f,h[t]))),C=Eo(S,i)<0?wo(S,-1):S;e.tri(e.v(h[t],C,o(1,t+1),0,_),e.v(h[n],C,o(1,t+1),0,_),e.v(f,C,o(2,t),0,v),C)}}X(3812386),X(6179385),X(8810586),X(7300956);var Go=[[0,[.105,.135,.185]],[.3,[.25,.295,.31]],[.58,[.54,.58,.49]],[.82,[.86,.87,.69]],[1,[1.1,1.05,.76]]];function Ko(e,t){let n=t.kite?3:5,r=t.apex,i=(e,n)=>t.kite?e[n*2]:e[n],a=e.v(r,[Math.cos(t.az)*.35,1,Math.sin(t.az)*.35],t.cf(0,0),0),o=[],s=[],c=[],l=[],u=[];for(let a=0;a<n;a++){let d=t.az+t.ha*(a/(n-1)*2-1),f=[Math.cos(d),0,Math.sin(d)],p=t.kite?!0:!(a&1),m=t.R*i(t.pat,a),h=t.L*i(t.lp,a),g=[r[0]+f[0]*m,r[1]-h,r[2]+f[2]*m];if(c.push(f),l.push(g),!t.kite){let n=[r[0]+f[0]*m*t.mid[0],r[1]-h*t.mid[1],r[2]+f[2]*m*t.mid[0]];u.push(n),o.push(e.v(n,[f[0]*.78,.62,f[2]*.78],t.cf(1,a),t.flutter*.3))}s.push(e.v(g,p?[f[0]*.7,.72,f[2]*.7]:[f[0]*.5,.86,f[2]*.5],t.cf(p?2:3,a),t.flutter*(p?1:.6)))}for(let r=0;r<n-1;r++){let n=[c[r][0]+c[r+1][0],1.2,c[r][2]+c[r+1][2]];t.kite?e.tri(a,s[r],s[r+1],n):(e.tri(a,o[r],o[r+1],n),r&1?(e.tri(o[r],s[r],o[r+1],n),e.tri(s[r],s[r+1],o[r+1],n)):(e.tri(o[r],s[r],s[r+1],n),e.tri(o[r],s[r+1],o[r+1],n)))}return{rim:l,mid:u,E:c}}function qo(e,t){let n=t.H*e.range(.97,1.03),r=t.R,i=t.crown0*n,a=t.boughs,o=e.range(0,yo),s=t.lean*n*e.range(.4,1),c=e.range(0,yo),l=t.asym*e.range(.5,1),u=n*t.topAt,d=e.range(0,yo),f=[];for(let o=0;o<a;o++){let s=J((o+e.range(-t.hj,t.hj))/(a-1),0,1),p=d+o*bo+e.range(-t.azj,t.azj),m=r*t.profile(s)*e.range(1-t.rvar,1+t.rvar)*(1+l*Math.cos(p-c)),h=()=>e.range(.86,1.12),g=[.84*h(),t.notch*h(),+h(),t.notch*h(),.84*h()],_=[.86*h(),.62*h(),1,.62*h(),.86*h()],v=K(i,u,s),y=Math.min(m*t.droop*e.range(.85,1.2)+t.fall*n,n*.975-v);f.push({snowy:o%2==0,tt:s,az:p,r:m,ha:t.ha*e.range(.85,1.15)*K(1,1.25,s),L:y,yA:v+y,pat:g,lp:_,cj:e.range(-1,1),ph:e.next(),sj:[e.next(),e.next(),e.next(),e.next(),e.next()]})}let p={rot:e.range(0,yo),rl:Array.from({length:16},()=>e.range(.8,1.15)),ll:Array.from({length:16},()=>e.range(.85,1.15)),aj:Array.from({length:16},()=>e.range(-1,1)),ph:e.next()},m=e=>{let t=J(e/n,0,1),r=s*t*t;return[Math.cos(o)*r,e,Math.sin(o)*r]},h=t.col;return{H:n,trunkR:t.trunkR,emit:e=>{let a=new Lo,o=t.trunkR;a.set({trans:0,tint:.35,flutter:0,glow:0,phase:0});let s=(e,t,n)=>No(Mo(h.bark0,h.bark1,J(e*1.4,0,1)),1-(n&1)*.14);e===0?Ro(a,[m(-1.2),m(.7),m(i+(n-i)*.4),m(n*.95)],[o*1.55,o,o*.6,0],5,s):t.cone1?Ro(a,[m(-1.2),m(i+(n-i)*.55)],[o*1.4,0],3,s):t.noTrunk1||Ro(a,[m(-1.2),m(i+(n-i)*.4)],[o*1.4,o*.6],3,s);let c=(e,t)=>{let n=1+t*.09;return[No(Mo(h.in0,h.in1,e),n),No(Mo(h.mid0,h.mid1,e),n),No(Mo(h.tip0,h.tip1,e),n)]};for(let n of f){let[r,i,o]=c(n.tt,n.cj),s=(a,s)=>e===0?a===0?r:a===1?i:a===2?No(o,.94+n.sj[s]*.14):No(Mo(i,o,.25),.9):t.snow&&n.snowy?a===0?h.snow0:s===1?Mo(i,o,.4):Mo(h.snow1,i,.8):No(a===0?Mo(r,i,.5):Mo(i,o,s===1?.5:.3),.8);a.set({trans:t.trans,tint:1,phase:n.ph});let l=m(n.yA),u=Ko(a,{apex:l,az:n.az,ha:n.ha,R:n.r,L:n.L,mid:t.mid,pat:n.pat,lp:n.lp,kite:e===1,flutter:t.flutter,cf:s});if(t.snow&&e===0){a.set({trans:.15,tint:0,phase:n.ph});let e=.12+n.r*.035,r=a.v([l[0],l[1]+e*1.5,l[2]],Ao,h.snow0,0),i=[];for(let r=0;r<5;r++){let o=!(r&1),s=o?K(.4,.8,n.sj[r]):.1,c=ko(u.mid[r],u.rim[r],s);c[1]+=e,i.push(a.v(c,[u.E[r][0]*.35,1,u.E[r][2]*.35],o?h.snow1:h.snow0,t.flutter*(.3+.7*s)*(o?1:.6)))}for(let e=0;e<4;e++)a.tri(r,i[e],i[e+1],Ao)}}{let[i,o,s]=c(1,.4),l=t.snow;a.set({trans:t.trans,tint:l?.3:1,phase:p.ph});let d=r*t.profile(1)*1.25,f=n-u+d*.3;zo(a,{apex:m(n),axis:[0,-1,0],n:e===0&&!t.snow?4:t.cone1?2:3,R:d,L:f,rot:p.rot,rl:p.rl,ll:p.ll,aj:p.aj,shortR:.62,shortL:.7,mid:e===0&&!t.snow?[.5,.55]:null,flutter:t.flutter,cf:e=>e===0?l?h.snow0:Mo(o,s,.5):e===1?o:e===2?s:l?h.snow1:Mo(o,s,.3)})}return a}}}var Jo={bark0:X(3877408),bark1:X(9067064),in0:X(928292),in1:X(1589036),mid0:X(2052402),mid1:X(3832378),tip0:X(5213760),tip1:X(0xa6c456)},Yo={bark0:X(3023902),bark1:X(5916214),in0:X(664616),in1:X(1061428),mid0:X(1197120),mid1:X(2056786),tip0:X(2914408),tip1:X(7319688)},Xo={bark0:X(2761504),bark1:X(5062712),in0:X(531742),in1:X(862760),mid0:X(1194035),mid1:X(1789504),tip0:X(2580300),tip1:X(4425058),snow0:X(0xf4f8ff),snow1:X(0xc4d6ee)},Zo=e=>K(.72,1,q(0,.3,e))*(1-.84*e**1.25),Qo=e=>(1-e)**1.1*.88+.12,$o={cone1:!0,boughs:20,ha:1.12,droop:.4,fall:.045,topAt:.86,notch:.5,mid:[.46,.6],hj:.7,azj:.45,rvar:.2,lean:.03,asym:.22,flutter:.16,trans:.8,trunkR:.42,profile:Zo,col:Jo},es=[{...$o,H:28,R:6.4,crown0:.3},{...$o,H:33,R:5.8,crown0:.38},{...$o,H:23.5,R:6.6,crown0:.24}],ts={noTrunk1:!0,boughs:21,ha:1.36,droop:.5,fall:.05,topAt:.86,notch:.68,mid:[.46,.6],hj:.4,azj:.25,rvar:.1,lean:.012,asym:.08,flutter:.11,trans:.7,trunkR:.34,profile:Qo,col:Yo},ns=[{...ts,H:21,R:4.5,crown0:.07},{...ts,H:25.5,R:5,crown0:.09},{...ts,H:16.5,R:4,crown0:.06,boughs:20}],rs=ns.map(e=>({...e,snow:!0,col:Xo,boughs:18,noTrunk1:!1,droop:.58,flutter:.06,trans:.5}));function is(e,t,n){let r=J((e[1]-n.y0)/(n.y1-n.y0),0,1),i=(e[0]-n.cen[0])/n.rad[0],a=(e[1]-n.cen[1])/n.rad[1],o=(e[2]-n.cen[2])/n.rad[2],s=Math.sqrt(i*i+a*a+o*o),c=t[1]*.5+.5;return .3*r+.26*q(.45,1.05,s)+.44*c*(.55+.45*r)}function as(e,t,n,r){let i=r.occl||t;for(let a of t){e.set({trans:r.trans,tint:1,phase:a.ph,glow:0});let t=a.hue||0,o=[1+.07*t,1+.02*t,1-.13*t];Vo(e,a.c,a.r,{shape:a.shape,yaw:a.yaw,tilt:a.tilt,disp:a.disp??r.disp,seed:a.seed,nc:n.nc,nb:r.nb,flutter:r.flutter,cf:(e,t)=>{let s=9;for(let e of i){if(e===a||e.id===a.id)continue;let n=Math.hypot((t[0]-e.c[0])/e.r[0],(t[1]-e.c[1])/e.r[1],(t[2]-e.c[2])/e.r[2]);n<s&&(s=n)}let c=K(r.ao??.5,1,q(.9,1.5,s)),l=Po(r.ramp||Go,J(is(t,e,n)*a.jit*c+(r.lift||0),r.floor||0,1));return[l[0]*o[0],l[1]*o[1],l[2]*o[2]]}})}}var os=1,ss=(e,t,n,r,i=.8)=>({id:os++,c:t,r:[n,n*i,n],shape:r,yaw:e.range(0,yo),tilt:e.range(-.55,.55),seed:e.int(1,1e9),ph:e.next(),jit:e.range(.86,1.12),hue:e.range(-1,1)});function cs(e,t){let n=t.H*e.range(.96,1.04),r=t.R,i=()=>e.range(-1,1),a=n*t.canopy0,o=n-a,s=n*t.fork*e.range(.92,1.08),c=[i()*.5,s,i()*.5],l=[[0,-1.2,0],[0,.5,0],[c[0]*.4+i()*.3,s*.55,c[2]*.4+i()*.3],c],u=[],d=[],f=[c[0]+i()*r*.08,a+o*.54,c[2]+i()*r*.08];u.push({...ss(e,f,r*.62,`ico`),r:[r*.62,o*.47,r*.62]}),d.push({pts:[c,ko(c,f,.5),f],r:t.trunkR*.55});let p=e.range(0,yo),m=[];for(let n=0;n<t.lobes;n++){let i=p+(n+e.range(-.25,.25))*yo/t.lobes,l=r*e.range(.5,.64),h=r*e.range(.37,.47),g=[f[0]+Math.cos(i)*l,a+o*e.range(.26,.44),f[2]+Math.sin(i)*l],_=ss(e,g,h,n&1?`drum5`:`ico`,.82);if(u.push(_),m.push({B:_,az:i,ext:l+h}),n%2==0&&d.length<=t.limbs){let e=[c[0]+Math.cos(i)*l*.5,K(s,g[1],.4),c[2]+Math.sin(i)*l*.5];d.push({pts:[To(c,Ao,-.3),e,[g[0],g[1]-h*.2,g[2]]],r:t.trunkR*.5})}}for(let n=0;n<t.upper;n++){let i=p+.9+(n+e.range(-.25,.25))*yo/t.upper,s=r*e.range(.24,.38),c=r*e.range(.33,.41);u.push(ss(e,[f[0]+Math.cos(i)*s,a+o*e.range(.64,.74),f[2]+Math.sin(i)*s],c,`ico`,.8))}let h={cen:[f[0],a+o*.4,f[2]],rad:[r*1.02,o*.66,r*1.02],y0:a,y1:n,nc:[f[0],a+o*.1,f[2]]},g=(e,n,r)=>No(Mo(t.bark0,t.bark1,J(e,0,1)),1-(r&1)*.12);return m.sort((e,t)=>t.ext-e.ext),{H:n,trunkR:t.trunkR,emit:e=>{let n=new Lo;n.set({trans:0,tint:0,flutter:0,glow:0,phase:0});let i=t.trunkR;if(e===0){Ro(n,l,[i*1.6,i,i*.82,i*.7],6,g);for(let e of d)Ro(n,e.pts,[e.r*1.15,e.r*.8,e.r*.4],4,(e,t,n)=>g(.6+e*.4,t,n));as(n,u,h,{trans:t.trans,nb:t.nb,flutter:t.flutter,disp:.15})}else{Ro(n,[[0,-1.2,0],ko(c,f,.35)],[i*1.5,i*.7],3,g);let e=m[0],s=m.slice(1).sort((t,n)=>Math.cos(t.az-e.az)-Math.cos(n.az-e.az))[0],l=(e,t)=>({...e.B,shape:t,c:[f[0]+Math.cos(e.az)*r*.4,a+o*.36,f[2]+Math.sin(e.az)*r*.4],r:[r*.6,o*.34,r*.6],disp:.16});as(n,[{...u[0],shape:`drum4`,c:[f[0],a+o*.62,f[2]],r:[r*.68,o*.4,r*.68],disp:.16,hue:0,jit:1},l(e,`drum4`),l(s,`bipy5`)],h,{trans:t.trans,nb:t.nb,flutter:t.flutter,lift:t.lift1??-.04,ao:.6,floor:.2})}return n}}}var ls={fork:.27,canopy0:.36,lobes:6,upper:3,limbs:3,trunkR:.46,trans:.9,nb:.45,flutter:.16,bark0:X(3352351),bark1:X(7034950)},us=[{...ls,H:17.5,R:6},{...ls,H:19.5,R:5.4,fork:.32,canopy0:.42},{...ls,H:15.5,R:6.6,fork:.24,canopy0:.33,lobes:7,upper:2}];function ds(e,t){let n=t.H*e.range(.96,1.04),r=t.R,i=()=>e.range(-1,1),a=[i()*n*.03,i()*n*.03],o=n*.9,s=e=>{let t=Math.sin(e*Math.PI*.9);return[a[0]*t+a[1]*e*e*.6,-1.2+(o+1.2)*e,a[1]*t-a[0]*e*e*.6]},c=e=>s((e+1.2)/(o+1.2)),l=[],u=[];for(let e=0;e<7;e++)l.push(s(e/6));for(let t=0;t<35;t++)u.push(e.next());let d=n*t.canopy0,f=[],p=[],m=n-d,h=e.range(0,yo);[[.3,.6,.24],[.6,.54,.18],[.86,.42,0]].forEach(([t,n,i],a)=>{let s=r*n*e.range(.92,1.08),l=d+m*t,u=c(Math.min(l,o)),p=h+a*2.6;f.push(ss(e,[u[0]+Math.cos(p)*r*i,l,u[2]+Math.sin(p)*r*i],s,`ico`,a===2?1.2:1.05))});let g=t.blobs-3;for(let t=0;t<g;t++){let n=(t+e.range(.1,.9))/g,i=r*K(.4,.28,n)*e.range(.85,1.15),a=d+m*K(0,.8,n),s=c(Math.min(a,o)),l=h+1.3+t*bo+e.range(-.3,.3),u=r*K(.82,.42,n)*e.range(.8,1.05)*(t===0?1.25:1),_=[s[0]+Math.cos(l)*u,a,s[2]+Math.sin(l)*u];f.push(ss(e,_,i,`drum4`,1.1)),p.push({pts:[c(Math.min(a+1.4,o)),[_[0],_[1]+i*.4,_[2]]],r:.08})}f.length;let _=n,v={cen:[0,K(d,_,.5),0],rad:[r*1.05,(_-d)*.58,r*1.05],y0:d,y1:_,nc:[0,K(d,_,.3),0]},y=X(0xe9e5da),b=X(0xb9b3a6),x=X(2828068),S=X(4866875),C=(e,t,n)=>t<=1?Mo(S,b,t*.6):u[(t*5+n)%u.length]<.3?x:Mo(y,b,(n&1)*.5+(u[(t*3+n)%u.length]-.5)*.4);return{H:n,trunkR:t.trunkR,emit:e=>{let n=new Lo;n.set({trans:0,tint:0,flutter:0,glow:0,phase:0});let i=t.trunkR;if(e===0){Ro(n,l,l.map((e,t)=>t===0?i*1.5:t===6?0:i*K(1,.3,t/6)),5,C);for(let e of p)Ro(n,e.pts,[e.r,0],3,()=>b);as(n,f,v,{trans:t.trans,nb:.3,flutter:t.flutter,disp:.16,lift:.03})}else{Ro(n,[l[0],l[5]],[i*1.4,i*.5],3,()=>Mo(y,b,.45));let e=f[0];as(n,[{...f[1],shape:`ico`,c:[0,K(d,_,.58),0],r:[r*.62,(_-d)*.44,r*.62],disp:.22,hue:0,jit:1},{...e,shape:`drum4`,r:wo(e.r,1.2)}],v,{trans:t.trans,nb:.3,flutter:t.flutter,disp:.12,lift:0,floor:.2,ao:.75})}return n}}}var fs={canopy0:.36,blobs:11,trunkR:.2,trans:1,flutter:.22},ps=[{...fs,H:15,R:3.2},{...fs,H:17.5,R:3,canopy0:.42},{...fs,H:12.5,R:3.5,canopy0:.32,blobs:10}];function ms(e,t){let n=t.H*e.range(.94,1.06),r=t.R,i=[],a=r*.74;i.push({...ss(e,[e.range(-.2,.2),n*.5,e.range(-.2,.2)],a,`ico`),r:[a,n*.52,a]});let o=e.range(0,yo);for(let a=0;a<t.n;a++){let s=o+(a+e.range(-.25,.25))*yo/t.n,c=r*e.range(.46,.6),l=r*e.range(.42,.56),u=ss(e,[Math.cos(s)*l,n*e.range(.24,.4),Math.sin(s)*l],c,a<t.drums?`drum4`:`bipy5`);u.r[1]=Math.min(c*.85,n*.42),i.push(u)}let s={cen:[0,n*.3,0],rad:[r*1.05,n*.75,r*1.05],y0:0,y1:n,nc:[0,-n*.25,0]};return{H:n,trunkR:.12,emit:e=>{let a=new Lo;return e===0?as(a,i,s,{trans:t.trans,nb:.5,flutter:t.flutter,disp:.16}):as(a,[{...i[0],shape:`drum4`,c:[0,n*.4,0],r:[r*.98,n*.62,r*.98],disp:.2}],s,{trans:t.trans,nb:.5,flutter:t.flutter,lift:-.02,floor:.18}),a}}}var hs=[{H:2.6,R:2,n:3,drums:3,trans:.85,flutter:.07},{H:3.7,R:2.3,n:3,drums:3,trans:.85,flutter:.08},{H:2.1,R:2.5,n:4,drums:2,trans:.85,flutter:.06}],gs=[[0,X(4015670)],[.4,X(7305822)],[.75,X(0xa3ab85)],[1,X(0xd3d4ad)]];function _s(e,t){let n=t.H*e.range(.92,1.08),r=t.R,i=[],a=[],o=e.range(0,yo);i.push({...ss(e,[0,n*.34,0],r*.74,`ico`),r:[r*.74,n*.5,r*.74]});for(let t=0;t<2;t++){let a=o+t*2.7+e.range(-.4,.4),s=r*e.range(.42,.58),c=r*e.range(.42,.54);i.push({...ss(e,[Math.cos(a)*s,n*e.range(.18,.3),Math.sin(a)*s],c,`drum4`),r:[c,n*e.range(.3,.4),c]})}for(let t=0;t<9;t++){let i=o+t*bo,s=r*Math.sqrt((t+.5)/9)*.7;a.push({yaw:i,d:s,lean:r*e.range(.1,.4),h:n*e.range(.5,.78),w:e.range(.22,.34),ph:e.next()})}let s={cen:[0,n*.25,0],rad:[r,n*.8,r],y0:0,y1:n*.85,nc:[0,-n*.4,0]},c=gs[1][1],l=X(0xe0dfb8);return{H:n,trunkR:.1,emit:e=>{let t=new Lo;if(e===0){as(t,i,s,{trans:.5,nb:.55,flutter:.04,disp:.22,ramp:gs,ao:.6});for(let e of a)t.set({trans:.5,tint:1,phase:e.ph,glow:0}),Ho(t,[Math.cos(e.yaw)*e.d,n*.42*(1-e.d/r*.6),Math.sin(e.yaw)*e.d],e.yaw,e.lean,e.h,e.w,c,c,l,{segs:1,flutter:.07,nUp:.7})}else as(t,[{...i[0],shape:`drum4`,c:[0,n*.3,0],r:[r*.98,n*.62,r*.98],disp:.22}],s,{trans:.5,nb:.55,flutter:.04,ramp:gs,lift:.04,floor:.15});return t}}}var vs=[{H:1.4,R:1.3},{H:1.9,R:1.5},{H:1.1,R:1.6}];function ys(e,t){let n=t.H*e.range(.92,1.08),r=[],i=e.range(0,yo);for(let a=0;a<t.n;a++){let o=a<t.big,s=i+a*(yo/t.n)*1+e.range(-.5,.5)+(o?0:.6);r.push({yaw:s,d:t.spread*e.range(.1,1),lean:n*t.lean*e.range(.5,1.3),h:n*(o?e.range(.75,1):e.range(.45,.7)),w:t.w*e.range(.8,1.2),segs:o?2:1,ph:e.next(),cj:e.range(.9,1.1)})}return{H:n,trunkR:0,emit:()=>{let e=new Lo;for(let n of r)e.set({trans:t.trans,tint:1,phase:n.ph,glow:0}),Ho(e,[Math.cos(n.yaw)*n.d,0,Math.sin(n.yaw)*n.d],n.yaw,n.lean,n.h,n.w,No(t.c0,n.cj),No(t.c1,n.cj),No(t.c2,n.cj),{segs:n.segs,flutter:t.flutter,nUp:t.nUp,bow:t.bow,midW:t.midW});return e}}}var bs=[0,1,2].map(e=>({H:[.8,.95,.65][e],n:6,big:4,spread:.36,lean:.6,w:.32,trans:.9,flutter:.1,nUp:.86,bow:.3,midW:.72,c0:X(3037731),c1:X(6001461),c2:X(0xb5cf5c)})),xs=[0,1,2].map(e=>({H:[1,1.25,.8][e],n:6,big:4,spread:.16,lean:.4,w:.2,trans:.9,flutter:.12,nUp:.86,bow:.42,midW:.6,c0:X(8020786),c1:X(0xc9a24c),c2:X(0xf2dea0)}));function Ss(e,t){let n=t.H*e.range(.92,1.08),r=[],i=e.range(0,yo);for(let a=0;a<7;a++)r.push({yaw:i+yo/7*a+e.range(-.3,.3),len:t.R*e.range(.8,1.15),rise:n*e.range(.75,1.05)*(a%2?.7:1),w:t.w*e.range(.85,1.15),ph:e.next(),cj:e.range(.88,1.1)});let a=X(1985062),o=X(4164154),s=X(0x9fd060);return{H:n,trunkR:0,emit:()=>{let e=new Lo;for(let t of r){e.set({trans:.9,tint:1,phase:t.ph,glow:0});let n=[Math.cos(t.yaw),0,Math.sin(t.yaw)],r=[-n[2],0,n[0]],i=[n[0]*.05,-.1,n[2]*.05],c=[n[0]*t.len*.55,t.rise,n[2]*t.len*.55],l=[n[0]*t.len,t.rise*.45,n[2]*t.len],u=Oo([-n[0]*.3,1,-n[2]*.3]),d=Oo([n[0]*.4,1,n[2]*.4]),f=e.v(i,u,No(a,t.cj),0),p=e.v(To(c,r,-t.w),To(u,r,-.3),No(o,t.cj),.04),m=e.v(To(c,r,t.w),To(u,r,.3),No(o,t.cj),.04),h=e.v(l,d,No(s,t.cj),.1);e.tri(f,p,m,Ao),e.tri(p,m,h,Ao)}return e}}}var Cs=[{H:.85,R:1.1,w:.3},{H:1.05,R:1.3,w:.34},{H:.7,R:1,w:.28}];function ws(e,t){let n=t.H*e.range(.94,1.06),r=[],i=[],a=e.range(0,yo);for(let t=0;t<3;t++)r.push({yaw:a+t*2.1+e.range(-.4,.4),d:e.range(.05,.3),lean:n*e.range(.12,.3),h:n*e.range(.72,.95),w:e.range(.16,.22),ph:e.next()});for(let t=0;t<2;t++)i.push({yaw:a+1+t*2.6+e.range(-.4,.4),d:e.range(.05,.25),lean:n*e.range(.02,.1),h:n*e.range(.9,1)*(t?.86:1),ph:e.next()});let o=X(3824170),s=X(8364104),c=X(0xc8cf7a),l=X(0x9aa05a),u=X(4860952),d=X(8014374);return{H:n,trunkR:0,emit:()=>{let e=new Lo;for(let t of r)e.set({trans:.8,tint:1,phase:t.ph,glow:0}),Ho(e,[Math.cos(t.yaw)*t.d,0,Math.sin(t.yaw)*t.d],t.yaw,t.lean,t.h,t.w,o,s,c,{segs:0,topW:.15,flutter:.14,nUp:.6});for(let t of i){e.set({trans:.3,tint:.3,phase:t.ph,glow:0});let n=[Math.cos(t.yaw)*t.d,0,Math.sin(t.yaw)*t.d],r=t.h*.74;Ho(e,n,t.yaw,t.lean*.74,r,.09,o,l,l,{segs:0,topW:.8,flutter:.08,nUp:.6}),e.set({trans:0,tint:0}),Ho(e,[n[0]+Math.cos(t.yaw)*t.lean*.74,r+.12,n[2]+Math.sin(t.yaw)*t.lean*.74],t.yaw+.9,t.lean*.26,t.h-r,.22,u,d,d,{segs:0,topW:.75,flutter:.1,nUp:.5})}return e}}}var Ts=[{H:2},{H:2.4},{H:1.7}];function Es(e,t){let n=t.H,r=[],i=[],a=e.range(0,yo);for(let n=0;n<3;n++)r.push({yaw:a+n*2.09+e.range(-.3,.3),len:t.R*e.range(.7,1),w:e.range(.5,.7)});for(let r=0;r<5;r++)i.push({az:a+r*bo+e.range(-.3,.3),d:t.R*Math.sqrt((r+.6)/5)*.85,h:n*e.range(.6,1),s:t.dot*e.range(.8,1.25),rot:e.range(0,yo),tx:e.range(-.35,.35),tz:e.range(-.35,.35),ph:e.next(),l:e.range(.85,1.05)});let o=X(2444578),s=X(5212724);return{H:n,trunkR:0,emit:()=>{let e=new Lo;e.set({trans:.6,tint:0,phase:0,glow:0});for(let t of r){let r=[Math.cos(t.yaw),0,Math.sin(t.yaw)],i=[-r[2],0,r[0]],a=[0,1,0],c=e.v([0,-.1,0],a,o,0),l=To([0,n*.45,0],r,t.len);e.tri(c,e.v(To(l,i,-t.w/2),a,s,.03),e.v(To(l,i,t.w/2),a,s,.03),Ao)}for(let t of i){e.set({trans:.4,tint:1,phase:t.ph,glow:.12});let n=[Math.cos(t.az)*t.d,t.h,Math.sin(t.az)*t.d],r=Oo([t.tx,1,t.tz]),[i,a]=Fo(r),o=[1,1,1],s=[.8,.78,.76],c=[];for(let l=0;l<4;l++){let u=t.rot+l*Math.PI/2;c.push(e.v(So(n,So(wo(i,Math.cos(u)*t.s),wo(a,Math.sin(u)*t.s))),To(r,Ao,.5),No(l&1?s:o,t.l),.05))}e.quad(c[0],c[1],c[2],c[3],r)}return e}}}var Ds=[{H:.5,R:1,dot:.24},{H:.6,R:1.2,dot:.26},{H:.42,R:.9,dot:.22}];function Os(e,t){let n=t.H*e.range(.95,1.05),r=t.trunkR,i=()=>e.range(-1,1),a=n*.8,o=[[0,-1.2,0],[0,.6,0]],s=0,c=0;for(let e=1;e<=4;e++)s+=i()*n*.03,c+=i()*n*.03,o.push([s,.6+(a-.6)*e/4,c]);o.push([s+i()*.5,n,c+i()*.5]);let l=[r*1.6,r,r*.86,r*.72,r*.56,r*.36,0],u=e=>{let t=e*4,n=Math.min(3,Math.floor(t));return[ko(o[1+n],o[2+n],t-n),K(l[1+n],l[2+n],t-n)]},d=[],f=e.range(0,yo);for(let r=0;r<t.branches;r++){let a=K(.32,.98,(r+e.range(0,.8))/t.branches),[o,s]=u(a),c=f+r*bo+e.range(-.4,.4),l=n*e.range(.17,.3)*(1.15-a*.45),p=e.range(.25,.95),m=[Math.cos(c),0,Math.sin(c)],h=c+e.range(-.7,.7),g=[Math.cos(h),0,Math.sin(h)],_=So(o,[m[0]*l*.5,l*.22*p,m[2]*l*.5]),v=So(_,[g[0]*l*.32,l*.42*p,g[2]*l*.32]),y=So(v,[g[0]*l*.14+i()*.3,l*.5*p+.3,g[2]*l*.14+i()*.3]),b=[];for(let t=0;t<2;t++){let n=c+(t?1:-1)*e.range(.6,1.2),r=l*e.range(.3,.5),i=t?v:_;b.push({pts:[i,So(i,[Math.cos(n)*r,r*e.range(.3,.9),Math.sin(n)*r])],r:s*(t?.3:.4)})}d.push({pts:[o,_,v,y],r:s*.72,subs:b,len:l})}let p=X(5063224),m=X(9208953),h=X(0xc4bcab),g=X(9071180),_=(e,t,n)=>No(Mo(Mo(p,m,J(e*2.2,0,1)),n%3==0?g:h,J(e*1.2-.3,0,.75)),1-(n&1)*.13),v=(e,t,n)=>No(Mo(m,h,.3+e*.7),1-(n&1)*.15);return{H:n,trunkR:r,emit:e=>{let t=new Lo;if(t.set({trans:0,tint:.5,flutter:0,glow:0,phase:0}),e===0){Ro(t,o,l,5,_);for(let e of d){Ro(t,e.pts,[e.r,e.r*.72,e.r*.42,0],4,v);for(let n of e.subs)Ro(t,n.pts,[n.r,0],3,v)}}else{Ro(t,[o[0],o[3],o[5],o[6]],[r*1.5,r*.8,r*.4,0],3,_);let e=[...d].sort((e,t)=>t.len-e.len).slice(0,5);for(let n of e)Ro(t,[n.pts[0],n.pts[2],n.pts[3]],[n.r*1.25,n.r*.7,0],2,v,{rot:.3})}return t}}}var ks=[{H:15,trunkR:.6,branches:8},{H:17.2,trunkR:.68,branches:9},{H:12.5,trunkR:.58,branches:7}];function As(e,t){let n=t.H*e.range(.95,1.05),r=t.r,i=[],a=e.range(0,yo);for(let o=0;o<t.arms;o++){let s=a+o*(yo/t.arms)+e.range(-.45,.45),c=n*e.range(.3,.52),l=r*e.range(2.7,3.5),u=Math.min(n*.94,c+n*e.range(.22,.42)),d=r*e.range(.6,.74),f=Math.cos(s),p=Math.sin(s);i.push({ar:d,top:u,pts:[[f*r*.3,c,p*r*.3],[f*l*.72,c-d*.1,p*l*.72],[f*l,c+d*1.2,p*l],[f*l,u-d*.5,p*l],[f*l,u,p*l]]})}let o=X(5798468),s=X(9416290),c=X(2771506),l=X(4550212),u=X(6447164),d=X(0xd2d9a4),f=(e,t,r)=>{let i=J(e/n,0,1),a=r?t&1?Mo(c,l,i):Mo(o,s,i):Mo(Mo(o,c,.42),Mo(s,l,.42),i);return Mo(u,a,q(-.02,.12,i))};return{H:n,trunkR:r,emit:e=>{let a=new Lo;if(a.set({trans:.1,tint:1,flutter:0,glow:0,phase:0}),e===0){let e=t.arms>=3?10:12,o=t.arms>=3?6:8,s=[[0,-1.2,0],[0,n*.5,0],[0,n-r*1.2,0],[0,n-r*.3,0],[0,n,0]];Ro(a,s,[r*1.02,r*1.1,r,r*.66,0],e,(e,t,n)=>t===4?d:f(s[t][1],n,!0),{rib:.24});for(let e of i){let t=[e.pts[0],e.pts[1],e.pts[2],e.pts[3],[e.pts[4][0],e.top+e.ar*.35,e.pts[4][2]]];Ro(a,t,[e.ar*.85,e.ar,e.ar,e.ar*.8,0],o,(e,n,r)=>n===4?d:f(t[n][1],r,!0),{rib:.24})}}else{let e=t.arms>=3?4:5,o=[[0,-1.2,0],[0,n-r*.9,0],[0,n,0]];Ro(a,o,[r*.98,r*.95,0],e,(e,t,n)=>f(o[t][1],n,!1));for(let e of i){let t=[e.pts[0],e.pts[2],e.pts[4]];Ro(a,t,[e.ar*.9,e.ar*.92,e.ar*.5],3,(e,n,r)=>f(t[n][1],r,!1))}}return a}}}var js=[{H:8.5,r:.5,arms:2},{H:10.5,r:.56,arms:3},{H:6.5,r:.46,arms:1}];function Ms(e,t){let n=t.H*e.range(.95,1.05),r=t.trunkR,i=()=>e.range(-1,1),a=n*e.range(.34,.44),o=[i()*.35,a,i()*.35],s=[[0,-1,0],[0,.3,0],[o[0]*.6+i()*.2,a*.55,o[2]*.6+i()*.2],o],c=[],l=[],u=[],d=e.range(0,yo),f=(e,t)=>[Math.cos(e)*Math.cos(t),Math.sin(t),Math.sin(e)*Math.cos(t)],p=(t,n,r)=>({p:t,d:n,s:r,rot:e.range(0,yo),ph:e.next(),rl:Array.from({length:16},()=>e.range(.75,1.15)),ll:Array.from({length:16},()=>e.range(.8,1.2)),aj:Array.from({length:16},()=>e.range(-1,1))});for(let a=0;a<t.limbs;a++){let s=d+(a+e.range(-.25,.25))*yo/t.limbs,m=e.range(.55,1.05),h=n*e.range(.22,.3),g=So(To(o,f(s,m),h*.5),[i()*.15,.1,i()*.15]),_=To(o,f(s,m+.25),h),v={pts:[To(o,Ao,-.2),g,_],r:r*.62,kids:[]},y=e.chance(t.fork2)?2:1,b=[];for(let i=0;i<y;i++){let a=s+(y===1?e.range(-.3,.3):(i?1:-1)*e.range(.6,1.1)),o=e.range(.6,1.25),c=n*e.range(.12,.2),u=f(a,o),d=To(_,u,c);v.kids.push({pts:[_,d],r:r*.42});let m=p(d,u,t.head*e.range(.85,1.15));l.push(m),b.push(m)}let x=b.reduce((e,t)=>So(e,t.p),[0,0,0]);u.push({...b[0],p:wo(x,1/y),d:Oo(b.reduce((e,t)=>So(e,t.d),[0,0,0])),s:b[0].s*(y>1?1.5:1.05)}),c.push(v)}let m=X(4865326),h=X(9402970),g=X(0xa8935f),_=X(2046495),v=X(4879924),y=X(0xa9c062),b=(e,t,n)=>No(Mo(m,h,J(e,0,1)),1-(n&1)*.16),x=(e,t,n)=>{e.set({trans:.55,tint:1,phase:t.ph,glow:0});let r=(e,t)=>e===0?v:e===2?Mo(y,g,.5):Mo(_,v,.5),i=(e,n)=>e===0?_:e===2?No(y,1+t.aj[n%16]*.08):Mo(_,v,.6),a=wo(t.d,-1);zo(e,{apex:To(t.p,t.d,t.s*.3),axis:a,n:n?4:5,R:t.s*1.05,L:t.s*.7,rot:t.rot,rl:t.rl,ll:t.ll,aj:t.aj,shortR:n?.4:.3,shortL:.12,mid:null,flutter:.05,cf:r}),n||zo(e,{apex:To(t.p,t.d,-t.s*.15),axis:t.d,n:4,R:t.s*.8,L:t.s*1.05,rot:t.rot+.5,rl:t.rl,ll:t.ll,aj:t.aj,shortR:.3,shortL:.25,mid:null,flutter:.05,cf:i,nLong:[.8,-.6],nShort:[.6,-.8]})};return{H:n,trunkR:r,emit:e=>{let t=new Lo;if(t.set({trans:0,tint:.3,flutter:0,glow:0,phase:0}),e===0){Ro(t,s,[r*1.5,r,r*.9,r*.8],5,b);for(let e of c){Ro(t,e.pts,[e.r*1.1,e.r,e.r*.85],4,(e,t,n)=>b(.5+e*.5,t,n));for(let n of e.kids)Ro(t,n.pts,[n.r*1.2,n.r],3,(e,t,n)=>Mo(b(1,t,n),g,e*.5))}for(let e of l)x(t,e,0)}else Ro(t,[s[0],o],[r*1.4,r*.8],3,b),c.forEach((e,n)=>{t.set({trans:0,tint:.3,phase:0}),Ro(t,[e.pts[0],u[n].p],[e.r,e.r*.6],3,(e,t,n)=>b(.5+e*.5,t,n)),x(t,u[n],1)});return t}}}var Ns=[{H:6.5,trunkR:.3,limbs:3,fork2:.75,head:.95},{H:7.8,trunkR:.34,limbs:3,fork2:.9,head:1},{H:5.2,trunkR:.28,limbs:2,fork2:1,head:.9}];function Ps(e,t){let n=t.H*e.range(.95,1.05),r=e.range(0,yo),i=n*e.range(.08,.2),a=n-t.frond*.34,o=[];for(let e=0;e<6;e++){let t=e/5,n=i*t*t;o.push([Math.cos(r)*n,-1.2+(a+1.2)*t,Math.sin(r)*n])}let s=o[5],c=[],l=t.fronds;for(let n=0;n<l;n++){let r=n/(l-1),i=n*bo+e.range(-.25,.25),a=K(1.15,-.1,r**.9)+e.range(-.1,.1),o=t.frond*K(.8,1.05,Math.sin(r*Math.PI))*e.range(.9,1.08),s=K(.36,.5,r)*e.range(.9,1.1);c.push({fa:i,el:a,len:o,dp:s,f:r,ph:e.next(),cj:e.range(.9,1.08)})}let u=(e,t)=>{let n=[[s[0]+Math.cos(e.fa)*.2,s[1]+.1,s[2]+Math.sin(e.fa)*.2]],r=e.len/t;for(let i=0;i<t;i++){let a=e.el-e.dp*(i+.5)*(5/t),o=n[n.length-1];n.push([o[0]+Math.cos(e.fa)*Math.cos(a)*r,o[1]+Math.sin(a)*r,o[2]+Math.sin(e.fa)*Math.cos(a)*r])}return n},d=X(5194034),f=X(0x9a8566),p=X(7232581),m=X(9416778),h=X(0xc9d46a),g=X(2051882),_=X(4164154),v=X(0xa8964a);return{H:n,trunkR:.33,emit:e=>{let n=new Lo;n.set({trans:0,tint:.2,flutter:0,glow:0,phase:0}),e===0?(Ro(n,o,[.46,.33,.29,.27,.27,.36],5,(e,t,n)=>No(t===0?d:t&1?f:p,1-(n&1)*.12)),n.set({trans:.3,tint:.6}),Vo(n,[s[0],s[1]+.25,s[2]],[.62,.7,.62],{shape:`bipy5`,yaw:r,disp:.1,seed:7,cf:e=>Mo(p,m,e[1]*.5+.5)})):Ro(n,[o[0],o[3],s],[.44,.3,.32],3,(e,t)=>t===0?d:Mo(f,p,.5));let i=e===0?c:c.filter((e,t)=>t%2==0||t===c.length-1).slice(0,7);for(let r of i){n.set({trans:.85,tint:1,phase:r.ph,glow:0});let i=t.width*(e?1.3:1),a=q(.55,1,r.f);Uo(n,u(r,e===0?5:3),(t,n)=>i*Math.sin(Math.PI*(.1+.9*t)**.75)*(e===0&&n&1?.8:1)+.02,{v:.55,spine:e===0,flutter:.3,cf:(t,n)=>No(Mo(e?Mo(Mo(g,_,t),Mo(m,h,t),.45):n?Mo(g,_,t):Mo(m,h,t),v,a*.55+(n?t*t*.25:0)),r.cj)})}return n}}}var Fs=[{H:12,frond:4.6,fronds:11,width:.8},{H:14,frond:5,fronds:12,width:.85},{H:11,frond:4.2,fronds:10,width:.78}];function Is(e,t){let n=t.H*e.range(.94,1.06),r=[],i=e.range(0,yo),a=(t,n,r,i,a,o)=>{let s=e.range(r*.4,r),c=a+e.range(-.4,.4);return{base:[Math.cos(a)*i,0,Math.sin(a)*i],dir:Oo([Math.cos(c)*Math.sin(s),Math.cos(s),Math.sin(c)*Math.sin(s)]),len:t,r:n,sides:o,rot:e.range(0,yo),sh:e.range(.66,.82),tipOff:[e.range(-.5,.5),e.range(-.5,.5)],l:e.range(.85,1.1)}};r.push(a(n,n*.105+.12,.2,0,i,6));for(let o=0;o<t.mid;o++)r.push(a(n*e.range(.42,.72),n*e.range(.06,.085)+.1,.62,n*e.range(.1,.17),i+(o+e.range(-.3,.3))*yo/t.mid,5));for(let o=0;o<t.small;o++)r.push(a(n*e.range(.18,.32),n*e.range(.04,.055)+.08,1,n*e.range(.18,.28),i+.9+(o+e.range(-.3,.3))*yo/t.small,4));let o=[.1,.13,.22],s=[.42,.5,.62],c=[1,1,1];return{H:n,trunkR:n*.16,emit:e=>{let t=new Lo;return t.set({trans:.6,tint:1,flutter:0,phase:0}),(e===0?r:r.slice(0,4)).forEach((n,r)=>{let i=e===0?n.sides:r===0?4:3;Wo(t,n.base,n.dir,n.len,n.r*(e?1.12:1),i,(e,t)=>No(e===0?o:e===1?s:c,n.l*(1-t%2*.22)),{rot:n.rot,shoulder:n.sh,tipOff:n.tipOff,glow:[.08,.55,1.6]})}),t}}}var Ls=[{H:6,mid:4,small:3},{H:9,mid:5,small:3},{H:3.6,mid:3,small:4}];function Rs(e,t){let n=t.H*e.range(.94,1.06),r=[],i=e.range(0,yo);t.set.forEach((t,a)=>{let o=i+a*2.2+e.range(-.4,.4),s=a===0?0:n*e.range(.32,.5),c=e.range(0,yo),l=t.h*n*e.range(.08,.25);r.push({base:[Math.cos(o)*s,0,Math.sin(o)*s],h:n*t.h,R:n*t.r,k:t.k,ss:t.ss,lean:[Math.cos(c)*l,Math.sin(c)*l],rot:e.range(0,yo),ph:e.next(),wob:Array.from({length:8},()=>e.range(.88,1.12))})});let a=[.16,.2,.28],o=[.62,.7,.8],s=[.07,.12,.2],c=[.3,.46,.6],l=[.95,1,1],u=(e,t,n)=>{let r=t.base[0],i=t.base[2],u=t.R*.62,d=t.h-u,f=e=>[r+t.lean[0]*e*e,-.5+(d+.5)*e,i+t.lean[1]*e*e],p=t.R*.17+.03;e.set({trans:.4,tint:.35,phase:t.ph,flutter:0}),n===0?Ro(e,[f(0),f(.5),f(1)],[p*1.5,p,p*.9],t.ss,e=>Mo(a,o,e),{glow:e=>.05+e*.35}):Ro(e,[f(0),f(1)],[p*1.4,p],3,e=>Mo(a,o,e),{glow:e=>.05+e*.35});let m=f(1),h=n===0?t.k:5;e.set({trans:.7,tint:1,phase:t.ph});let g=e.v([m[0],m[1]+u,m[2]],Ao,s,.02,.25),_=[],v=[];for(let r=0;r<h;r++){let i=t.rot+r/h*yo,a=Math.cos(i),o=Math.sin(i),l=t.wob[r%8];n===0&&_.push(e.v([m[0]+a*t.R*.62*l,m[1]+u*.72,m[2]+o*t.R*.62*l],[a*.6,.8,o*.6],Mo(s,c,.45),.03,r&1?.9:.3)),v.push(e.v([m[0]+a*t.R*l,m[1]-u*.12*l,m[2]+o*t.R*l],[a,.25,o],c,.05,1))}for(let t=0;t<h;t++){let r=(t+1)%h;n===0?(e.tri(g,_[t],_[r],Ao),e.quad(_[t],_[r],v[r],v[t])):e.tri(g,v[t],v[r],Ao)}let y=[0,-1,0],b=e.v([m[0],m[1]+u*.2,m[2]],y,l,0,1.3),x=[];for(let n=0;n<h;n++){let r=t.rot+n/h*yo,i=Math.cos(r),a=Math.sin(r),o=t.wob[n%8];x.push(e.v([m[0]+i*t.R*o,m[1]-u*.12*o,m[2]+a*t.R*o],[i*.3,-1,a*.3],No(l,n&1?.7:1),.05,2.2))}for(let t=0;t<h;t++)e.tri(b,x[t],x[(t+1)%h],y)};return{H:n,trunkR:n*.08,emit:e=>{let t=new Lo;return(e===0?r:r.slice(0,2)).forEach(n=>u(t,n,e)),t}}}var zs=[{H:2.1,set:[{h:1,r:.42,k:7,ss:5},{h:.62,r:.3,k:6,ss:4},{h:.36,r:.2,k:5,ss:3}]},{H:2.7,set:[{h:1,r:.36,k:7,ss:5},{h:.7,r:.3,k:6,ss:4},{h:.4,r:.2,k:5,ss:3}]},{H:1.5,set:[{h:1,r:.55,k:7,ss:5},{h:.55,r:.34,k:6,ss:4},{h:.34,r:.22,k:5,ss:3}]}],Bs=2,Vs=0,Hs=[0xffffff,0xf0f6e4,0xdce8dc,0xfff2d2,0xc8dcd0,0xf6e8c8,0xe4f0c8,0xd0d8c0],Us={pine:{cfg:es,make:qo,side:Bs,budget:[320,48],dist:[350,1/0],cull:1/0,collide:`brush`,slope:[0,.42],align:.04,bend:.016,bendPow:1.9,tints:Hs,back:.58},spruce:{cfg:ns,make:qo,side:Bs,budget:[320,48],dist:[350,1/0],cull:1/0,collide:`brush`,slope:[0,.5],align:.04,bend:.013,bendPow:1.9,tints:Hs,back:.55},snowpine:{cfg:rs,make:qo,side:Bs,budget:[320,48],dist:[350,1/0],cull:1/0,collide:`brush`,slope:[0,.5],align:.04,bend:.01,bendPow:1.9,tints:[0xffffff,0xeef3f0,0xe2ebe8,0xf4f4ec],back:.5},broadleaf:{cfg:us,make:cs,side:Vs,budget:[320,48],dist:[350,1/0],cull:1/0,collide:`brush`,slope:[0,.3],align:.03,bend:.018,bendPow:1.8,tintable:!0,tint:7317562,tints:[7317562,6265396,8565830,8037436],autumn:[0xe0a02a,0xd9742a,0xc23f26,0xe8c040,0xa83a2a,0x9aa83a]},birch:{cfg:ps,make:ds,side:Vs,budget:[320,48],dist:[350,1/0],cull:1/0,collide:`brush`,slope:[0,.3],align:.03,bend:.03,bendPow:1.8,tintable:!0,tint:0xa6c048,tints:[0xa6c048,9680448,0xbcc850,0xc4c04a],autumn:[0xf0c030,0xe8a828,0xf2d24a,0xd98a26]},bush:{cfg:hs,make:ms,side:Vs,budget:[80,16],dist:[200,1/0],cull:1800,collide:`brush`,slope:[0,.55],align:.5,bend:.03,bendPow:1.5,tintable:!0,tint:6264376,tints:[6264376,5212726,7774780,6983472],autumn:[0xd9662a,0xc23f26,0xe0a02a,9411124]},fern:{cfg:Cs,make:Ss,side:Bs,budget:[14],dist:[1/0],cull:320,collide:`none`,slope:[0,.5],align:.9,bend:.06,bendPow:1.3,tints:Hs,back:.85},grass:{cfg:bs,make:ys,side:Bs,budget:[14],dist:[1/0],cull:280,collide:`none`,slope:[0,.45],align:.7,bend:.22,bendPow:1.6,tints:[0xffffff,0xeaf2d8,0xfff0c8,0xdcecc8,0xf4e6b4],back:1},reed:{cfg:Ts,make:ws,side:Bs,budget:[14],dist:[1/0],cull:380,collide:`none`,slope:[0,.12],align:0,bend:.14,bendPow:1.7,tints:Hs,back:1},deadtree:{cfg:ks,make:Os,side:Vs,budget:[320,48],dist:[300,1/0],cull:1/0,collide:`solid`,slope:[0,.5],align:.08,bend:.006,bendPow:2,tints:[0xffffff,0xeee6da,0xd8d2c8,0xf4e8d4]},flowers:{cfg:Ds,make:Es,side:Bs,budget:[14],dist:[1/0],cull:320,collide:`none`,slope:[0,.35],align:1,bend:.1,bendPow:1.4,tintable:!0,tint:0xffffff,tints:[0xff7fb0,0xffffff,0xffd84a,0xc79cff,0xff9a5a],back:1,rough:.8},cactus:{cfg:js,make:As,side:Vs,budget:[220,48],dist:[280,1/0],cull:1/0,collide:`solid`,slope:[0,.3],align:0,bend:0,bendPow:2,tints:[0xffffff,0xf0f4dc,0xe2ecd2,0xfaf0d0],rough:.72},joshua:{cfg:Ns,make:Ms,side:Bs,budget:[320,48],dist:[280,1/0],cull:1/0,collide:`brush`,slope:[0,.3],align:.03,bend:.008,bendPow:2,tints:[0xffffff,0xf2f0d8,0xe6ecd0,0xfaf0d2],back:.7},scrub:{cfg:vs,make:_s,side:Bs,budget:[80,16],dist:[180,1/0],cull:1500,collide:`brush`,slope:[0,.55],align:.6,bend:.03,bendPow:1.5,tints:[0xffffff,0xf4eeda,0xe4ead6,0xfff2d0,0xdcd8c0],back:.8},drygrass:{cfg:xs,make:ys,side:Bs,budget:[14],dist:[1/0],cull:280,collide:`none`,slope:[0,.5],align:.7,bend:.26,bendPow:1.6,tints:[0xffffff,0xfff0d0,0xf0e0b8,0xffe2b0],back:1},palm:{cfg:Fs,make:Ps,side:Bs,budget:[320,48],dist:[350,1/0],cull:1/0,collide:`brush`,slope:[0,.2],align:0,bend:.03,bendPow:2,tints:Hs,back:.72},crystal:{cfg:Ls,make:Is,side:Vs,budget:[160,48],dist:[300,1/0],cull:1/0,collide:`solid`,slope:[0,.8],align:.8,bend:0,bendPow:2,tintable:!0,tint:3790591,tints:[3790591,8023295,0xff4fd0,5242800,0xffb347],rough:.22,glowing:!0},glowshroom:{cfg:zs,make:Rs,side:Vs,budget:[120,32],dist:[150,1/0],cull:1200,collide:`brush`,slope:[0,.7],align:.6,bend:.02,bendPow:1.5,tintable:!0,tint:4187848,tints:[4187848,5681407,0xa57bff,8257418],rough:.6,glowing:!0}},Ws=Object.keys(Us),Gs=Object.fromEntries(Ws.map(e=>[e,Us[e].cfg.length])),Ks=`
uniform float uTime;
uniform vec3 uWind;
uniform float uGlow;
uniform vec3 uFloraTint;
attribute vec3 aWind;
attribute vec3 aMat;
varying vec3 vFloraMat;
`,qs=`
	// flora: per-vertex weighted instance tint (bark / snow / stems keep their own colour)
	#ifdef USE_INSTANCING_COLOR
		vColor.rgb = color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, aMat.y );
	#else
		vColor.rgb = color.rgb * mix( vec3( 1.0 ), uFloraTint, aMat.y );
	#endif
	#ifdef USE_INSTANCING
		vec3 floraOrigin = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
	#else
		vec3 floraOrigin = modelMatrix[ 3 ].xyz;
	#endif
	float floraPhase = dot( floraOrigin.xz, vec2( 0.0731, 0.1137 ) );
	vFloraMat = vec3( aMat.x, aMat.y, aMat.z * uGlow * ( 0.84 + 0.16 * sin( uTime * 1.9 + floraPhase * 9.0 + aWind.z * 6.2832 ) ) );
`,Js=`
	// flora: wind (world-space displacement mapped back into instance-local space)
	{
		vec2 fDir = normalize( uWind.xy + vec2( 1e-5, 0.0 ) );
		float fTrav = dot( floraOrigin.xz, fDir ) * 0.018 - uTime * 0.55;
		float fGust = 0.6 + 0.3 * sin( fTrav ) + 0.18 * sin( fTrav * 2.7 + 1.3 );
		float fSway = fGust + 0.28 * sin( uTime * 1.7 + floraPhase * 6.0 );
		vec3 fD = vec3( fDir.x, 0.0, fDir.y ) * ( aWind.x * fSway );
		float fA = uTime * 3.1 + aWind.z * 6.2832 + floraPhase * 4.0;
		float fF = aWind.y * ( 0.45 + 0.55 * fGust );
		float fC = sin( fA * 0.83 + 1.7 ) * 0.55;
		fD += vec3( - fDir.y * fC, sin( fA ), fDir.x * fC ) * fF;
		fD *= uWind.z;
		#ifdef USE_INSTANCING
			vec3 fL = ( fD * mat3( modelMatrix ) ) * mat3( instanceMatrix );
			float fS = length( modelMatrix[ 0 ].xyz ) * length( instanceMatrix[ 0 ].xyz );
		#else
			vec3 fL = fD * mat3( modelMatrix );
			float fS = length( modelMatrix[ 0 ].xyz );
		#endif
		transformed += fL / max( fS, 1e-4 );
	}
`,Ys=`
varying vec3 vFloraMat;
uniform float uFloraBack;
`,Xs=`
vec3 floraSunDir = vec3( 0.0, 0.0, 1.0 );
vec3 floraSunLit = vec3( 0.0 );
float floraShade = 1.0;	// hook: multiply in extra sun occlusion (e.g. terrain shadow) before <lights_fragment_begin>
void RE_Direct_Flora( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	if ( dot( directLight.direction, floraSunDir ) > 0.9995 ) floraSunLit = directLight.color;
	float fNL = dot( geometryNormal, directLight.direction );
	float fWrap = saturate( ( fNL + 0.55 ) / 1.55 ) - saturate( fNL );
	reflectedLight.directDiffuse += directLight.color * material.diffuseColor * ( vFloraMat.x * fWrap * 0.5 * RECIPROCAL_PI );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Flora
`,Zs=`
	#if NUM_DIR_LIGHTS > 0
		floraSunDir = directionalLights[ 0 ].direction;
		vec3 floraSunCol = directionalLights[ 0 ].color;
	#elif NUM_SUN_LIGHTS > 0
		floraSunDir = sunLights[ 0 ].direction;
		vec3 floraSunCol = sunLights[ 0 ].color;
	#else
		vec3 floraSunCol = vec3( 0.0 );
	#endif
`,Qs=`
	if ( vFloraMat.x > 0.0 ) {
		float fNL = dot( geometryNormal, floraSunDir );
		float fVL = saturate( dot( - geometryViewDir, floraSunDir ) );
		// shadow-mapped self-occlusion only dims the glow (leaves transmit), full occluders come through floraShade
		float fVis = mix( 0.4, 1.0, saturate( dot( floraSunLit, vec3( 1.0 ) ) / max( dot( floraSunCol, vec3( 1.0 ) ), 1e-4 ) ) ) * floraShade;
		float fThrough = fVL * fVL * fVL * ( 0.3 + 0.7 * saturate( 0.6 - fNL ) );
		float fRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * saturate( 0.4 - fNL ) * fVL;
		reflectedLight.directDiffuse += floraSunCol * material.diffuseColor * vec3( 1.35, 1.2, 0.5 ) * ( vFloraMat.x * fVis * RECIPROCAL_PI * ( fThrough * 1.45 + fRim * 2.2 ) );
	}
`,$s=`
	#ifdef DOUBLE_SIDED
		if ( ! gl_FrontFacing ) diffuseColor.rgb *= uFloraBack;
	#endif
`,ec=`
	#ifdef DOUBLE_SIDED
		// flora normals are authored as soft volume normals: undo three's back-face flip
		if ( ! gl_FrontFacing ) normal = - normal;
	#endif
`,tc=`
	totalEmissiveRadiance += diffuseColor.rgb * vFloraMat.z;
`;function nc(e,t){let n=new Gt({vertexColors:!0,roughness:e.rough??.9,metalness:0,side:e.side});return n.name=`flora:${t}`,n.userData.floraTint=new U(e.tint??0xffffff),n.userData.floraBack={value:e.back??.6},n.onBeforeCompile=e=>{e.uniforms.uTime=xo.uTime,e.uniforms.uWind=xo.uWind,e.uniforms.uGlow=xo.uGlow,e.uniforms.uFloraTint={value:n.userData.floraTint},e.uniforms.uFloraBack=n.userData.floraBack,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>\n${Ks}`).replace(`#include <color_vertex>`,`#include <color_vertex>\n${qs}`).replace(`#include <begin_vertex>`,`#include <begin_vertex>\n${Js}`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\n${Ys}`).replace(`#include <lights_physical_pars_fragment>`,`#include <lights_physical_pars_fragment>\n${Xs}`).replace(`#include <lights_fragment_begin>`,`${Zs}\n#include <lights_fragment_begin>\n${Qs}`).replace(`#include <color_fragment>`,`#include <color_fragment>\n${$s}`).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>\n${ec}`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>\n${tc}`)},n.customProgramCacheKey=()=>`flora-v1`,n}var rc=new Map;function ic(e,t={}){let n=Us[e];if(!n)throw Error(`flora: unknown species "${e}"`);let r=t.seed??1,i=n.cfg.length,a=((t.variant??0)%i+i)%i,o=`${e}|${r}|${a}`;if(rc.has(o))return rc.get(o);let s=new Et((Io(e)^Math.imul(r|0,0x9e3779b1)^Math.imul(a+1,0x85ebca6b))>>>0),c=n.make(s,n.cfg[a]),l=n.dist.map((t,r)=>{let i=c.emit(r);i.tris>n.budget[r]&&console.warn(`flora: ${e} v${a} lod${r} has ${i.tris} tris (budget ${n.budget[r]})`);let o=i.geometry({amp:n.bend*c.H,H:c.H,pow:n.bendPow});return o.name=`${e}_v${a}_lod${r}`,{geometry:o,maxDist:t,tris:i.tris}}),u=l[0].geometry,d=u.attributes.position,f=0;for(let e=0;e<d.count;e++)f=Math.max(f,Math.hypot(d.getX(e),d.getZ(e)));let p={name:e,seed:r,variant:a,variants:i,lods:l,material:nc(n,e),height:u.boundingBox.max.y,radius:f,trunkRadius:c.trunkR,collide:n.collide,slope:n.slope.slice(),align:n.align,tintable:!!n.tintable,tints:n.tints.slice(),autumnTints:n.autumn?n.autumn.slice():null,cullDist:n.cull};return rc.set(o,p),p}var ac=e({ATMOS:()=>oc}),oc={uniforms:{uAtSunDir:{value:new v(.5,.4,.5).normalize()},uAtSunCol:{value:new U(1,.75,.5)},uAtFogCol:{value:new U(.6,.7,.8)},uAtFog:{value:new E(8e-5,.004,0,.92)},uAtFog2:{value:new E(2e-5,6,.55,0)},uAtMist:{value:new E(0,.02,0,.97)},uAtMistCol:{value:new U(.8,.84,.9)},uAtBand:{value:new E(0,0,1,0)},uAtBand2:{value:new E(0,0,1,0)},uAtBandW:{value:new E(0,0,.0016,0)},tAtSky:{value:null},uAtSky:{value:new E(0,0,0,1)},uAtSkyFar:{value:new H(0,0)},tAtShadow:{value:null},uAtMap:{value:new E(0,0,1,1)},uAtShadow:{value:new E(0,0,4,0)},tAtFar:{value:null},uAtFarMat:{value:new z},uAtFar:{value:new E(0,.1,5e-4,6e-4)},uAtFarC:{value:new E(.5,.5,.001,.003)},tAtLamp:{value:null},uAtLampMat:{value:new z},uAtLamp:{value:new E(0,0,0,0)}}},sc=`
  uniform vec3 uAtSunDir; uniform vec3 uAtSunCol; uniform vec3 uAtFogCol;
  uniform vec4 uAtFog; uniform vec4 uAtFog2; uniform vec4 uAtMist; uniform vec3 uAtMistCol; uniform vec4 uAtBand; uniform vec4 uAtBand2; uniform vec4 uAtBandW; uniform sampler2D tAtSky; uniform vec4 uAtSky; uniform vec2 uAtSkyFar; uniform sampler2D tAtShadow; uniform vec4 uAtMap; uniform vec4 uAtShadow;
  float atSunVis(vec3 wp) {
    if (uAtShadow.x < 0.5) return 1.0;
    vec2 uv = (wp.xz - uAtMap.xy) * uAtMap.zw;
    float S = texture2D(tAtShadow, uv).r + uAtShadow.y;
    float edge = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    float v = smoothstep(S - uAtShadow.z, S + uAtShadow.z * 1.6, wp.y);
    return mix(1.0, v, edge);
  }
  float atErf(float x){ float t = 1.0 / (1.0 + 0.47047 * abs(x)); float y = 1.0 - t * (0.3480242 + t * (-0.0958798 + t * 0.7478556)) * exp(-x * x); return sign(x) * y; }
  float atBH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float atBN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(atBH(i), atBH(i + vec2(1, 0)), u.x), mix(atBH(i + vec2(0, 1)), atBH(i + vec2(1, 1)), u.x), u.y); }
  // optical depth of one band along cam -> wp (dist m, direction rd)
  float atBand(vec4 B, vec3 cam, vec3 rd, float dist) {
    if (B.x <= 0.0) return 0.0;
    float y0 = cam.y, y1 = cam.y + rd.y * dist, dy = y1 - y0, h = B.z;
    // banks: the noise where the ray is nearest the band's centre (two octaves, drifting)
    float k = clamp(0.5 + ((B.y - y0) - 0.5 * dy) * dy / (dy * dy + h * h * 0.25), 0.0, 1.0);   // [karstv2] continuous across the horizon (the switch at |dy| 0.5 drew a hard line at eye level)
    vec2 q = (cam.xz + rd.xz * dist * k + uAtBandW.xy) * uAtBandW.z;
    float n = atBN(q) * 0.65 + atBN(q * 2.7 + 5.3) * 0.35;
    // [karstv2] the band's centre heaves up and down over the land (uAtBandW.w m): no flat cloud floor seen edge-on
    float yc = B.y + uAtBandW.w * (atBN(q * 0.43 + 2.1) * 1.4 + n * 0.6 - 1.0);
    float tau = abs(dy) < 0.5 ? B.x * dist * exp(-pow((0.5 * (y0 + y1) - yc) / h, 2.0))
                              : B.x * dist * 0.886227 * h / dy * (atErf((y1 - yc) / h) - atErf((y0 - yc) / h));
    return max(tau, 0.0) * mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, B.w);
  }
  vec4 atFog(vec3 wp, vec3 cam) {
    vec3 rd = wp - cam; float dist = length(rd); rd /= max(dist, 1e-3);
    float b = uAtFog.y;
    float ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y;
    float hf = uAtFog.x / b * exp(-(cam.y - uAtFog.z) * b) * (1.0 - exp(-dist * ry * b)) / ry;
    float f = 1.0 - exp(-(max(hf, 0.0) + uAtFog2.x * dist));
    f = min(f, uAtFog.w);
    float s = pow(max(dot(rd, uAtSunDir), 0.0), uAtFog2.y);
    vec3 c = mix(uAtFogCol, uAtSunCol, s * uAtFog2.z * (1.0 - uAtFog2.w));   // w = 1: the sun term is added (shadowed) by the post haze pass
    if (uAtMist.x > 0.0) {   // [atmo] the low mist layer, integrated along the ray like the height fog; laid over it
      float mb = uAtMist.y, hm = uAtMist.x / mb * exp(min(-(cam.y - uAtMist.z) * mb, 30.0)) * (1.0 - exp(min(-dist * ry * mb, 60.0))) / ry;
      float fm = min(1.0 - exp(-max(hm, 0.0)), uAtMist.w);
      vec3 mc = mix(uAtMistCol, uAtSunCol, s * uAtFog2.z * 0.6 * (1.0 - uAtFog2.w));
      c = (c * f + mc * fm) / max(f + fm, 1e-4); f = f + fm - f * fm;
    }
    if (uAtBand.x > 0.0) {   // [karst] the cloud bands, mixed in like the mist
      float tb = atBand(uAtBand, cam, rd, dist) + atBand(uAtBand2, cam, rd, dist), fb = 1.0 - exp(-tb);
      vec3 bc = mix(uAtMistCol, uAtSunCol, s * uAtFog2.z * 0.5 * (1.0 - uAtFog2.w));
      c = (c * f + bc * fb) / max(f + fb, 1e-4); f = f + fb - f * fb;
    }
    if (uAtSky.x > 0.0) {
      if (uAtSkyFar.y > 0.0) f = max(f, smoothstep(uAtSkyFar.x, uAtSkyFar.y, dist));
      float az = atan(rd.x, -rd.z) - uAtSky.y;
      vec2 puv = vec2(fract(az / 6.2831853 + 0.5), 0.5 + (0.03 + uAtSky.z) / 3.14159265);
      puv.x = clamp(puv.x, 0.002, 0.998);
      vec3 sk = pow(textureLod(tAtSky, puv, 0.0).rgb, vec3(2.2)) * 1.6 * uAtSky.w;
      c = mix(c, sk, uAtSky.x * smoothstep(0.15, 0.8, f));
    }
    return vec4(c, f);
  }
`,cc=`
  uniform sampler2DShadow tAtFar; uniform mat4 uAtFarMat; uniform vec4 uAtFar; uniform vec4 uAtFarC;
  uniform sampler2DShadow tAtLamp; uniform mat4 uAtLampMat; uniform vec4 uAtLamp;
  float atTap4(sampler2DShadow m, vec3 p, float t) {
    return (texture(m, vec3(p.xy + vec2(-t, -t * 0.4), p.z)) + texture(m, vec3(p.xy + vec2(t * 0.4, -t), p.z))
          + texture(m, vec3(p.xy + vec2(t, t * 0.4), p.z)) + texture(m, vec3(p.xy + vec2(-t * 0.4, t), p.z))) * 0.25;
  }
  // sun shadows beyond the sharp map around the car: soft (texels are ~0.4 m), faded in outside the near box and out at the far edge
  float atFarVis(vec3 wp) {
    if (uAtFar.x < 0.5) return 1.0;
    vec3 p = (uAtFarMat * vec4(wp, 1.0)).xyz;
    vec2 c = abs(p.xy - 0.5), cn = abs(p.xy - uAtFarC.xy);
    float w = smoothstep(uAtFar.y * 0.78, uAtFar.y * 0.98, max(cn.x, cn.y)) * (1.0 - smoothstep(0.43, 0.495, max(c.x, c.y)));
    if (w <= 0.0 || p.z >= 1.0) return 1.0;
    return mix(1.0, atTap4(tAtFar, vec3(p.xy, p.z - uAtFar.w), uAtFar.z * 1.3), w);
  }
  // shadow of the nearest floodlight: only the point light sitting at uAtLamp.xyz is attenuated
  float atLampVis(vec3 lightView, vec3 wp) {
    if (uAtLamp.w <= 0.0) return 1.0;
    vec3 dl = lightView - (viewMatrix * vec4(uAtLamp.xyz, 1.0)).xyz;
    if (dot(dl, dl) > 0.25) return 1.0;
    vec4 sc = uAtLampMat * vec4(wp, 1.0); if (sc.w <= 0.0) return 1.0;
    vec3 p = sc.xyz / sc.w; vec2 c = abs(p.xy - 0.5); float m = max(c.x, c.y);
    if (m >= 0.5 || p.z >= 1.0) return 1.0;
    return mix(1.0, atTap4(tAtLamp, vec3(p.xy, p.z - uAtFarC.w), uAtFarC.z * 1.5), (1.0 - smoothstep(0.38, 0.5, m)) * uAtLamp.w);
  }
`,lc=Zt.lights_fragment_begin.replace(`getDirectionalLightInfo( directionalLight, directLight );`,`getDirectionalLightInfo( directionalLight, directLight );
		directLight.color *= atVis;`).replace(`getPointLightInfo( pointLight, geometryPosition, directLight );`,`getPointLightInfo( pointLight, geometryPosition, directLight );
		directLight.color *= atLampVis( pointLight.position, vAtW );`);function uc(e){e.fragmentShader.includes(`uAtSunDir`)||(Object.assign(e.uniforms,oc.uniforms),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vAtW;`).replace(`#include <fog_vertex>`,`#include <fog_vertex>
	vAtW = cameraPosition + mvPosition.xyz * mat3(viewMatrix);`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 vAtW;
`+sc+cc).replace(`#include <lights_fragment_begin>`,`float atVis = atSunVis(vAtW);
atVis *= atFarVis(vAtW);
`+lc).replace(`#include <fog_fragment>`,`
      #ifdef USE_FOG
        vec4 atF = atFog(vAtW, cameraPosition);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, atF.rgb, atF.a);
      #endif
    `))}var dc=!1;function fc(){dc||(dc=!0,at.prototype.onBeforeCompile=function(e){this.isShaderMaterial||this.isMeshDepthMaterial||this.isMeshDistanceMaterial||this.isSpriteMaterial||this.isPointsMaterial||this.isLineBasicMaterial||uc(e)})}function pc(e,t,n){let r=e.onBeforeCompile,i=e.customProgramCacheKey;return e.onBeforeCompile=function(e,n){r&&r.call(this,e,n),t.call(this,e,n)},e.customProgramCacheKey=function(){return(i?i.call(this):``)+`|`+n},e.needsUpdate=!0,e}function mc(e){let t=oc.uniforms;e.sunDir&&t.uAtSunDir.value.copy(e.sunDir).normalize(),e.fogSun!==void 0&&t.uAtSunCol.value.set(e.fogSun),e.fogColor!==void 0&&t.uAtFogCol.value.set(e.fogColor),t.uAtFog.value.set(e.fogDensity??8e-5,e.fogFalloff??.004,e.fogBase??0,e.fogMax??.92),t.uAtFog2.value.set(e.fogUniform??2e-5,e.fogSunPow??6,e.fogSunAmt??.55,0),t.uAtMist.value.set(e.mist??0,e.mistFall??.02,e.mistBase??0,e.mistMax??.97),t.uAtMistCol.value.set(e.mistColor??e.fogColor??0xc8d0dc);let n=e.bands||[];t.uAtBand.value.set(...n[0]||[0,0,1,0]),t.uAtBand2.value.set(...n[1]||[0,0,1,0]),t.uAtBandW.value.z=e.bandScale??.0016,t.uAtBandW.value.w=e.bandWarp??0,t.uAtSky.value.x=0,t.uAtSkyFar&&t.uAtSkyFar.value.set(...e.fogSkyFar||[0,0])}function hc(e,t=0,n=1){let r=e&&e.image;if(!r||!r.width)return null;let i=document.createElement(`canvas`);i.width=512,i.height=48;let a=e=>.5+(e+t)/Math.PI,o=.3*Math.PI/180,s=(1-a(3.5*Math.PI/180))*r.height,c=(1-a(o))*r.height,l=i.getContext(`2d`,{willReadFrequently:!0});l.drawImage(r,0,s,r.width,Math.max(1,c-s),0,0,512,48);let u=l.getImageData(0,0,512,48).data,d=new Float32Array(1536),f=e=>(e/255)**2.2;for(let e=0;e<512;e++)for(let t=0;t<48;t++)for(let n=0;n<3;n++)d[e*3+n]+=f(u[(t*512+e)*4+n])/48;let p=0;for(let e=0;e<512;e++)p+=(d[e*3]*.2126+d[e*3+1]*.7152+d[e*3+2]*.0722)/512;for(let e=0;e<512;e++){let t=d[e*3]*.2126+d[e*3+1]*.7152+d[e*3+2]*.0722,n=t>p*1.6?p*1.6/t:1;for(let t=0;t<3;t++)d[e*3+t]*=n}let m=new Float32Array(1536);for(let e=0;e<512;e++){let t=0;for(let n=-18;n<=18;n++){let r=Math.exp(-n*n/72),i=(e+n+512)%512;t+=r;for(let t=0;t<3;t++)m[e*3+t]+=d[i*3+t]*r}for(let n=0;n<3;n++)m[e*3+n]/=t}let h=new Uint8Array(2048);for(let e=0;e<512;e++){let t=m[e*3]*.2126+m[e*3+1]*.7152+m[e*3+2]*.0722;for(let r=0;r<3;r++)h[e*4+r]=Math.round(255*Math.max(0,Math.min(1,t+(m[e*3+r]-t)*n))**(1/2.2));h[e*4+3]=255}let g=new oe(h,512,1);return g.wrapS=k,g.magFilter=g.minFilter=pe,g.colorSpace=``,g.needsUpdate=!0,g}var gc=128,_c=new z,vc=new ft,yc=new ft,bc=new v,xc=new v,Sc=new v,Cc=new U,wc=new v(0,1,0),Tc=`
vec3 natCrownN(vec3 p, vec4 c) { return normalize(p - c.xyz + vec3(0.0, 0.3 * c.w, 0.0)); }
float natCrownAO(vec3 p, vec4 c) { vec3 d = p - c.xyz; return mix(0.58, 1.0, smoothstep(0.15, 0.95, length(d) / c.w)) * mix(0.76, 1.0, smoothstep(-0.7, 0.35, d.y / c.w)); }
float natCrownVar(vec3 p, vec4 c) { return fract(sin(dot(floor(p * 1.3 + c.w), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 natBlossom(vec3 col, float v) {
  float pk = smoothstep(0.0, 0.06, col.r - col.g) * smoothstep(0.25, 0.5, col.r), L = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 tgt = v < 0.3 ? mix(vec3(0.92, 0.82, 0.84), vec3(0.9, 0.64, 0.7), v / 0.3) : v < 0.8 ? mix(vec3(0.9, 0.64, 0.7), vec3(0.88, 0.56, 0.64), (v - 0.3) / 0.5) : mix(vec3(0.88, 0.56, 0.64), vec3(0.82, 0.4, 0.54), (v - 0.8) / 0.2);
  return mix(col * (0.88 + 0.24 * v), tgt * clamp(L / 0.42, 0.3, 1.35), pk);
}
// graded blossom (pink, blue over green: not bark, not needles), for the lighting below
float natPink(vec3 c) { float r = max(c.r, 1e-3); return smoothstep(0.08, 0.2, (c.r - c.g) / r) * smoothstep(-0.02, 0.03, (c.b - c.g) / r); }
`,Ec=`
float natH3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float natVN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(natH3(i), natH3(i + vec3(1, 0, 0)), f.x), mix(natH3(i + vec3(0, 1, 0)), natH3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(natH3(i + vec3(0, 0, 1)), natH3(i + vec3(1, 0, 1)), f.x), mix(natH3(i + vec3(0, 1, 1)), natH3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float natSnowCap(sampler2D m, vec2 uv, vec3 P, float cut) {
  vec3 q0 = dFdx(P), q1 = dFdy(P); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  float a00 = dot(q0, q0), a01 = dot(q0, q1), a11 = dot(q1, q1), det = a00 * a11 - a01 * a01;
  if (abs(det) < 1e-14) return 0.0;
  float c0 = (a11 * q0.y - a01 * q1.y) / det, c1 = (a00 * q1.y - a01 * q0.y) / det;   // world up projected on the card = c0 q0 + c1 q1
  float rise = c0 * q0.y + c1 * q1.y; if (rise < 0.15) return 0.0;                   // card lying flat: the normal decides
  vec2 d = (c0 * s0 + c1 * s1) / rise;                                                // uv per metre straight up the card
  float e1 = 1.0 - smoothstep(cut * 0.6, cut, textureGrad(m, uv + d * 0.045, s0, s1).a);
  float e2 = 1.0 - smoothstep(cut * 0.6, cut, textureGrad(m, uv + d * 0.11, s0, s1).a);
  float e3 = 1.0 - smoothstep(cut * 0.6, cut, textureGrad(m, uv + d * 0.24, s0, s1).a);
  return max(e1, max(0.8 * e2, 0.45 * e3));
}
float natSnowEx(vec3 p, vec4 c) {
  if (c.w <= 0.0) return 0.75;
  float f = clamp((c.y + 1.25 * c.w - p.y) / (2.5 * c.w), 0.0, 1.0), r = length(p.xz - c.xz) / (max(0.14, f) * 0.5 * c.w);
  return clamp(smoothstep(0.25, 0.95, r) + 0.35 * (1.0 - f), 0.0, 1.0);
}
float natSnowMask(float cap, float ny, float ex, vec3 w) {
  float cl = natVN(w * 2.8) * 0.65 + natVN(w * 7.1 + 3.7) * 0.35;
  float top = max(cap, smoothstep(0.3, 0.75, ny));
  return clamp(top * smoothstep(0.28, 0.62, cl + 0.22 * ex) * mix(0.5, 1.0, ex) + 0.1 * ex * smoothstep(0.45, 0.8, cl), 0.0, 1.0);
}
// snow colour: sunlit-white on the outside, the lower and inner crown a cooler, darker blue-white
vec3 natSnowCol(float ex, float ao) { return mix(vec3(0.66, 0.75, 0.9), vec3(0.93, 0.95, 0.98), clamp(ex * 0.75 + 0.25, 0.0, 1.0)) * mix(0.78, 1.0, ao); }
`,Dc=`
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.1, 0.93, 0.92), natPkF);
    reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(0.97, 1.0, 1.08), natPkF);`;function Oc(e){e.boundingBox||e.computeBoundingBox();let t=e.boundingBox,n=t.getCenter(new v),r=t.getSize(new v),i=Math.max(r.x,r.z)*.5;return i>1.5?new E(n.x,n.y,n.z,Math.max(i,r.y*.4)):null}var kc={uNatTime:{value:0}},Ac=e=>Number(e).toFixed(4);function jc(e,t,n){if(e.vertexShader.includes(`uNatTime`))return;e.uniforms.uNatTime=kc.uNatTime;let r=!!t.fade,i=t.wind;r&&(e.uniforms.uNatFade={value:n.userData.natFade});let a=e.vertexShader.replace(`#include <common>`,`#include <common>
uniform float uNatTime;`+(r?`
uniform vec4 uNatFade; varying float vNatFade;`:``)),o=`#include <begin_vertex>
  #ifdef USE_INSTANCING
    vec3 natO = instanceMatrix[3].xyz;
  #else
    vec3 natO = modelMatrix[3].xyz;
  #endif
`;i&&(o+=`  { float natH = max(transformed.y, 0.0) / ${Ac(i[1])}; float natPh = natO.x * 0.21 + natO.z * 0.17;
    float natG = sin(uNatTime * 1.15 + natPh) * 0.55 + sin(uNatTime * 2.7 + natPh * 1.9) * 0.3 + 0.35;
    float natF = sin(uNatTime * 5.3 + dot(transformed, vec3(1.7, 2.3, 1.1)) + natPh) * ${Ac(i[2]||0)};
    transformed.xz += vec2(0.82, 0.48) * (natG * ${Ac(i[0])} * min(natH * natH, 2.5)) + vec2(natF, natF * 0.7) * min(natH, 1.0); }\n`),r&&(o+=`  { float natD = distance(cameraPosition.xz, natO.xz); vNatFade = smoothstep(uNatFade.x, uNatFade.y, natD) * (1.0 - smoothstep(uNatFade.z, uNatFade.w, natD));${t.shrink?` transformed *= vNatFade;`:``} }\n`),r&&t.pop&&!t.shrink&&(o+=`  { float natSeed = 0.02 + 0.96 * fract(sin(dot(floor(natO.xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453); vNatFade = step(natSeed, vNatFade); }
`),a=a.replace(`#include <begin_vertex>`,o);let s=!!n.userData.natCrown&&!t.nmap;s&&(e.uniforms.uNatCrown={value:n.userData.natCrown},a=a.replace(`#include <common>`,`#include <common>
uniform vec4 uNatCrown; varying float vNatAO; varying float vNatVar; varying vec3 vNatSN;
`+Tc).replace(`#include <beginnormal_vertex>`,`#include <beginnormal_vertex>
  { vNatAO = natCrownAO(position, uNatCrown); vNatVar = natCrownVar(position, uNatCrown);
    vec3 natSN = natCrownN(position, uNatCrown);
    #ifdef USE_INSTANCING
      natSN = mat3(instanceMatrix) * natSN;
    #endif
    vNatSN = normalize(normalMatrix * natSN); }`)),t.nmap&&(e.uniforms.uNatNrm={value:n.userData.natNrm},a=a.replace(`#include <common>`,`#include <common>
attribute vec3 natU; varying vec3 vNatU;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
  #ifdef USE_INSTANCING
    vNatU = mat3(modelMatrix) * (mat3(instanceMatrix) * natU);
  #else
    vNatU = mat3(modelMatrix) * natU;
  #endif`)),r&&(a=a.replace(`#include <project_vertex>`,`#include <project_vertex>
  if (vNatFade < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`)),e.vertexShader=a;let c=e.fragmentShader,l=`
      #if defined( USE_MAP ) && defined( USE_ALPHATEST )
      { vec2 natTS = vec2(textureSize(map, 0)); vec2 natDx = dFdx(vMapUv) * natTS, natDy = dFdy(vMapUv) * natTS;
        float natLod = max(0.0, 0.5 * log2(max(dot(natDx, natDx), dot(natDy, natDy))));
        diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + ${Ac(t.solid??.32)} * natLod)); }
      #endif`,u=r&&!t.shrink;u&&(c=c.replace(`#include <common>`,`#include <common>
varying float vNatFade; uniform float uNatTime;`)),c=c.replace(`#include <alphatest_fragment>`,l+(u?`
      #ifdef ALPHA_TO_COVERAGE
        #include <alphatest_fragment>
        diffuseColor.a *= vNatFade;
      #else
        if (vNatFade < 0.996 && vNatFade < fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * mod(floor(uNatTime * 60.0), 64.0), vec2(0.06711056, 0.00583715))))) discard;   // pattern moves every frame: temporal AA averages it into a real blend
        #include <alphatest_fragment>
      #endif`:`
      #include <alphatest_fragment>`)),s&&(c=c.replace(`#include <common>`,`#include <common>
varying float vNatAO; varying float vNatVar; varying vec3 vNatSN;
`+Tc).replace(`#include <alphahash_fragment>`,`#include <alphahash_fragment>
    diffuseColor.rgb = natBlossom(diffuseColor.rgb, vNatVar) * vNatAO; float natPkF = natPink(diffuseColor.rgb);`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>`+Dc).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>
    normal = normalize(mix(normal, normalize(vNatSN), 0.62));`)),t.nmap&&(c=c.replace(`#include <common>`,`#include <common>
uniform sampler2D uNatNrm; varying vec3 vNatU;
`+Tc).replace(`#include <alphahash_fragment>`,`#include <alphahash_fragment>
    float natPkF = natPink(diffuseColor.rgb);`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>`+Dc).replace(`#include <color_fragment>`,`#include <color_fragment>
    diffuseColor.a *= smoothstep(0.12, 0.42, abs(dot(normalize(cameraPosition - vAtW), normalize(cross(vNatU, vec3(0.0, 1.0, 0.0))))));`).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>
    { vec3 natB = texture2D(uNatNrm, vMapUv).xyz * 2.0 - 1.0, natU = normalize(vNatU), natF = normalize(cross(natU, vec3(0.0, 1.0, 0.0)));
      if (dot(cameraPosition - vAtW, natF) < 0.0) natF = -natF;
      normal = normalize((viewMatrix * vec4(natB.x * natU + natB.y * vec3(0.0, 1.0, 0.0) + natB.z * natF, 0.0)).xyz); }`).replace(`atVis *= atFarVis(vAtW);`,`atVis *= atFarVis(vAtW);
atVis *= mix(0.2, 1.0, smoothstep(-0.3, 0.35, dot(inverseTransformDirection(normal, viewMatrix), uAtSunDir)));`)),t.snow&&(s&&(e.uniforms.uNatCrownS={value:n.userData.natCrown},e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vNatPO;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
  vNatPO = position;`)),c=c.replace(`#include <common>`,`#include <common>
`+Ec+(s?`varying vec3 vNatPO; uniform vec4 uNatCrownS;
`:``)).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>
    vec3 natN0 = normal;`).replace(`#include <lights_physical_fragment>`,`{ float natNy = inverseTransformDirection(natN0, viewMatrix).y;
      #if defined( USE_MAP ) && defined( USE_ALPHATEST )
        float natCap = natSnowCap(map, vMapUv, vAtW, 0.42);
      #else
        float natCap = 0.0;
      #endif
      float natEx = ${s?`natSnowEx(vNatPO, uNatCrownS)`:`0.75`}, natAO = ${s?`vNatAO`:`1.0`};
      float natSn = natSnowMask(natCap, natNy, natEx, vAtW) * ${Ac(t.snow)};
      diffuseColor.rgb = mix(diffuseColor.rgb * 0.82, natSnowCol(natEx, natAO), natSn);
      normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.55 * natSn)); }
    #include <lights_physical_fragment>`)),t.transl&&(c=c.replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    { vec3 natV = normalize(vAtW - cameraPosition);
      float natBack = pow(max(dot(natV, uAtSunDir), 0.0), 3.0);
      float natThru = max(dot(-inverseTransformDirection(normal, viewMatrix), uAtSunDir), 0.0);
      reflectedLight.directDiffuse += material.diffuseColor * directionalLights[0].color * (atVis * ${Ac(t.transl)} * RECIPROCAL_PI * (0.45 * natThru + 0.75 * natBack)); }
    #endif`)),e.fragmentShader=c}function Mc(e,t){let n=0;for(let[,t]of e)n+=t;let r=t*n;for(let[t,n]of e)if(r-=n,r<=0)return t;return e[0][0]}var Nc=class{constructor(e,n){this.level=e,this.Q=n;let r=e.track;this.nChunks=Math.ceil(r.length/gc),this.keys=new Map,this.group=new t,this.treeGrid=new Map,this.cell=32,this.lastChunk=-999,e.root.add(this.group)}key(e,t,{range:n,lodDist:r=380,cast:i=!0,back:a=240,fx:o=null,dist:s=null,maxInst:c=0}={}){let l=this.keys.get(e);if(!l){let u=t.material;if(!u.userData.atmosChained){let e=(u.name||``).startsWith(`flora:`);if(o&&o.fade&&(u.userData.natFade=new E(...o.fade)),o&&o.transl&&!o.nmap&&t.lods&&t.lods[0]&&t.lods[0].geometry){let e=Oc(t.lods[0].geometry);e&&(u.userData.natCrown=e)}pc(u,t=>{uc(t),e&&(t.fragmentShader=t.fragmentShader.replace(`float atVis = atSunVis(vAtW);`,`float atVis = atSunVis(vAtW); floraShade *= atVis;`)),o&&jc(t,o,u)},(e?`atmosF`:`atmos`)+(o?`|nat2`+JSON.stringify([o.wind||0,o.transl||0,o.snow||0,!!o.fade,o.solid??.32,!!o.shrink,!!o.pop,!!o.nmap,!!u.userData.natCrown]):``)),u.userData.atmosChained=!0}let d=t.lods,f=!1;!s&&d&&d.length===1&&d[0].geometry&&ca(d[0].geometry)>2500&&(d=[d[0],{geometry:la(d[0].geometry,Math.max(300,ca(d[0].geometry)*.12))}],r=Math.min(r,150),f=!0),l={id:e,lods:d,material:u,chunks:Array.from({length:this.nChunks},()=>({list:[],n:0})),cast:i,range:n,lodDist:r,back:a,dist:s,maxInst:c,autoLod:f},this.keys.set(e,l)}return l}add(e,t,n,r,i,a,o,s,c=null,l=0,u=1,d=null){vc.setFromAxisAngle(wc,a),d&&vc.multiply(d),c&&l>0&&(yc.setFromUnitVectors(wc,Sc.copy(wc).lerp(c,l).normalize()),vc.premultiply(yc)),_c.compose(bc.set(n,r,i),vc,xc.set(o,o*u,o));let f=e.chunks[t].list;for(let e=0;e<16;e++)f.push(_c.elements[e]);f.push(s.r,s.g,s.b),e.chunks[t].n++}buildFlora(e){let{track:t,terrain:n}=this.level,r=this.Q,i=(e.density??1)*r.scatter;new Et(977);let a=(e.tints||[0xffffff]).map(e=>new U(e)),o=new Map,s=e=>{if(!o.has(e)){let t=Gs[e]||1,n=[];for(let r=0;r<Math.min(t,3);r++)n.push(ic(e,{seed:11+r*7,variant:r}));o.set(e,n)}return o.get(e)},c=(e,t,n=1)=>{let r=a[Math.floor(e*a.length)%a.length],i=.82+t*.36;return Cc.setRGB(1,1,1).lerp(r,n).multiplyScalar(i)},l=(e,t,r,i,a,{range:o,cast:l=!0,smin:u=.75,smax:d=1.35,tint:f=1,lodDist:p=380,collide:m=!1,sink:h=.25})=>{let g=s(e),_=Math.floor(a.next()*g.length),v=g[_],y=n.height(r,i);n.normal(r,i,Sc,6);let b=1-Sc.y;if(v.slope&&(b<v.slope[0]||b>v.slope[1]))return!1;let x=this.key(e+`:`+_,v,{range:o,cast:l,lodDist:p}),S=u+(d-u)*a.next(),C=v.tintable?c(a.next(),a.next(),1):Cc.setScalar(.86+a.next()*.26);if(this.add(x,t,r,y-h*S,i,a.next()*Math.PI*2,S,C,Sc.clone(),v.align??0,.9+a.next()*.25),m&&v.collide&&v.collide!==`none`){let e=Math.floor(r/this.cell)+`,`+Math.floor(i/this.cell),t=this.treeGrid.get(e);t||this.treeGrid.set(e,t=[]),t.push({x:r,z:i,y,h:v.height*S,r:v.radius*S,tr:(v.trunkRadius||.4)*S,solid:v.collide===`solid`})}return!0},u=r.treeDist,d=Math.min(560,r.treeDist*.4),f=Math.min(400,r.treeDist*.28);for(let r=0;r<this.nChunks;r++){let a=new Et(r*7919+13),o=r*gc,s=o+gc/2,c=t.val(`w`,s),p=t.val(`run`,s),m=t.val(`river`,s);t.val(`riverT`,s);let h=Math.min(c+p*1.2,640),g=(e,n,r)=>{for(let i=e*.5;i<gc;i+=e)for(let s=-n;s<=n;s+=e){let n=o+i+(a.next()-.5)*e,c=s+(a.next()-.5)*e,l=t.heading(n);r(t.x(n)-Math.cos(l)*c,t.z(n)+Math.sin(l)*c,c)}};if(e.trees&&e.trees.length&&g(12.5,h,(t,o,s)=>{let d=n.mask(t,o,1),f=n.mask(t,o,0)<.04?.035:.012;if(a.next()>Math.max(d*.92,f)*i)return;let p=e.snowTrees&&n.height(t,o)>e.snowAbove+(a.next()-.5)*120?e.snowTrees:e.trees;l(Mc(p,a.next()),r,t,o,a,{range:u,tint:e.tintAmt??1,collide:Math.abs(s)<c+70,smin:.8,smax:1.45})}),e.under&&e.under.length&&g(8,Math.min(c+90,h),(t,o)=>{let s=n.mask(t,o,1);n.mask(t,o,2)>.75||a.next()>(.16+s*.5)*i||l(Mc(e.under,a.next()),r,t,o,a,{range:d,cast:!1,tint:e.underTint??.6,lodDist:260,smin:.7,smax:1.3,sink:.1})}),e.grass&&g(5.2,Math.min(c+25,190),(t,o)=>{n.mask(t,o,2)>.85||a.next()>.62*Math.min(1.3,i)||l(e.grass,r,t,o,a,{range:f,cast:!1,tint:e.grassTint??.5,lodDist:1e9,smin:e.grassScale?e.grassScale[0]:1.5,smax:e.grassScale?e.grassScale[1]:3.2,sink:.05})}),e.shore&&m>.5)for(let n=2;n<gc;n+=4)for(let s of[-1,1]){if(a.next()>(e.shoreRate??.55)*i)continue;let c=o+n,u=t.val(`riverT`,c)+s*t.val(`river`,c)*(.92+a.next()*.3)+(a.next()-.5)*3,f=t.heading(c),p=t.x(c)-Math.cos(f)*u,m=t.z(c)+Math.sin(f)*u;l(e.shore,r,p,m,a,{range:d,cast:!1,tint:.3,lodDist:1e9,smin:.9,smax:1.6,sink:.1})}}}addRock(e,t,n,r,i,a,o,s,c,l,u,d={}){let f=this.key(e,t,{range:d.range||this.Q.treeDist,cast:d.cast??!0,lodDist:d.lodDist||1e9,back:d.back??240,fx:d.fx||null,dist:d.dist||null,maxInst:d.maxInst||0});this.add(f,J(Math.floor(n/gc),0,this.nChunks-1),r,i,a,o,s,c,l,u,d.sy||1,d.rot||null)}cull(e,t){let n=0;for(let r of this.keys.values())if(e.test(r.id))for(let e of r.chunks){let r=e.list;if(!r||!e.n)continue;let i=[];for(let e=0;e<r.length;e+=19)if(t(r[e+12],r[e+14]))n++;else for(let t=0;t<19;t++)i.push(r[e+t]);e.list=i,e.n=i.length/19}for(let[e,n]of this.treeGrid)this.treeGrid.set(e,n.filter(e=>!t(e.x,e.z)));return n}finalize(){for(let e of this.keys.values()){for(let t of e.chunks)t.data=new Float32Array(t.list),t.list=null;let t=Math.min(this.nChunks,Math.ceil((e.range+(e.back??240)+20)/gc)+1);e.dist&&(this.hasDist=!0);let n=0;for(let r=0;r<this.nChunks;r++){let i=0;for(let n=r;n<Math.min(this.nChunks,r+t);n++)i+=e.chunks[n].n;i>n&&(n=i)}if(this.level.track.loop){let t=0;for(let n of e.chunks)t+=n.n;n=Math.min(t,n*2)}if(n===0)continue;e.dist&&e.maxInst&&(n=Math.min(n,e.maxInst));let r=(t,r)=>{let i=new Tt(t,e.material,n);return i.instanceColor=new tt(new Float32Array(n*3),3),i.count=0,i.frustumCulled=!1,i.castShadow=r,i.receiveShadow=!0,this.group.add(i),i},i=e.lods.length>1&&e.lodDist<1e8;e.mesh0=r(e.lods[0].geometry,e.cast),e.mesh1=i?r(e.lods[e.lods.length-1].geometry,!!e.autoLod&&e.cast):null,i&&e.autoLod&&(e.meshP=r(e.lods[1].geometry,!1),e.meshP.userData.probeOnly=!0,e.mesh0.userData.noProbe=!0)}this.level.updaters.push((e,t,n)=>{xo.uTime.value=t,kc.uNatTime.value=t,this.update(this.level.focusS||0,!1,n)}),this.level.trees=this,this.update(this.level.track.s0,!0)}update(e,t,n){let r=Math.floor(e/gc),i=r!==this.lastChunk||!!t,a=t||Math.abs(e-(this.lastS??-1e9))>8,o=this.wedge||(this.wedge={on:!1,x:0,z:0,fx:0,fz:1,yaw:1e9,t:0,sx:0,sz:0}),s=performance.now();if(n&&this.hasDist&&this.viewCull!==!1){n.getWorldDirection(bc);let e=Math.atan2(bc.x,bc.z),t=Math.abs(e-o.yaw);t>Math.PI&&(t=2*Math.PI-t);let r=t>.35&&(s-o.t>120||t>.8),i=(n.position.x-o.x)**2+(n.position.z-o.z)**2>64;if(r||i||a||!o.on){let t=Math.hypot(bc.x,bc.z)||1;o.on=!0,o.x=n.position.x,o.z=n.position.z,o.fx=bc.x/t,o.fz=bc.z/t,o.yaw=e,o.t=s,a=!0;let r=this.level.env&&this.level.env.sunDir,i=r?Math.hypot(r.x,r.z):0;o.sx=i>.001?-r.x/i*70:0,o.sz=i>.001?-r.z/i*70:0}}else o.on=!1;if(!i&&!(a&&this.hasDist))return;this.lastChunk=r,a&&(this.lastS=e);let c=this.level.track,l=c.x(e),u=c.z(e),d=.26;for(let t of this.keys.values()){if(!t.mesh0||!t.dist&&!i)continue;let n=Math.max(0,Math.floor((e-(t.back??240))/gc)),r=Math.min(this.nChunks-1,Math.floor((e+t.range)/gc)),a=t.mesh1?Math.floor((e+t.lodDist)/gc):1e9,s=t.autoLod?Math.floor((e-60)/gc):-1e9,f=t.dist?t.dist[0]*t.dist[0]:0,p=t.dist?t.dist[1]*t.dist[1]:0,m=t.mesh0.instanceMatrix.count,h=0,g=0,_=(e,n,r)=>{let i=e.instanceMatrix.array,a=e.instanceColor.array,s=r.data,c=n;for(let e=0;e<r.n;e++){let n=e*19;if(c>=m)break;if(t.dist){let e=s[n+12]-l,t=s[n+14]-u,r=e*e+t*t;if(r<f||r>p)continue;if(o.on){let e=s[n+12]-o.x,t=s[n+14]-o.z,r=e*e+t*t;if(r>2025&&e*o.fx+t*o.fz<d*Math.sqrt(r)){let n=e+o.sx,r=t+o.sz;if(n*o.fx+r*o.fz<d*Math.hypot(n,r))continue}}}for(let e=0;e<16;e++)i[c*16+e]=s[n+e];a[c*3]=s[n+16],a[c*3+1]=s[n+17],a[c*3+2]=s[n+18],c++}return c-n};for(let e=n;e<=r;e++){let n=t.chunks[e];n.n&&(e<=a&&e>=s?h+=_(t.mesh0,h,n):g+=_(t.mesh1,g,n))}if(c.loop&&!t.mesh1)for(let i of[e-c.lapLength,e+c.lapLength]){let e=Math.max(0,Math.floor((i-(t.back??240))/gc)),a=Math.min(this.nChunks-1,Math.floor((i+t.range)/gc));for(let i=e;i<=a;i++){if(i>=n&&i<=r)continue;let e=t.chunks[i];e.n&&(h+=_(t.mesh0,h,e))}}if(t.mesh0.count=h,t.mesh0.instanceMatrix.needsUpdate=!0,t.mesh0.instanceColor.needsUpdate=!0,t.meshP){let e=t.meshP;e.instanceMatrix.array.set(t.mesh0.instanceMatrix.array.subarray(0,h*16)),e.instanceColor.array.set(t.mesh0.instanceColor.array.subarray(0,h*3)),e.count=h,e.instanceMatrix.needsUpdate=!0,e.instanceColor.needsUpdate=!0}t.mesh1&&(t.mesh1.count=g,t.mesh1.instanceMatrix.needsUpdate=!0,t.mesh1.instanceColor.needsUpdate=!0)}}stats(){let e=0,t=0,n=0,r=[];for(let i of this.keys.values())for(let a of[i.mesh0,i.mesh1]){if(!a||!a.count)continue;let o=a.geometry,s=(o.index?o.index.count:o.attributes.position.count)/3*a.count;e+=a.count,t+=s,n++,r.push([i.id,a.count,Math.round(s)])}return r.sort((e,t)=>t[2]-e[2]),{instances:e,tris:Math.round(t),draws:n,top:r.slice(0,12)}}hit(e,t){let n=Math.floor(e.x/this.cell),r=Math.floor(e.z/this.cell);for(let i=-1;i<=1;i++)for(let a=-1;a<=1;a++){let o=this.treeGrid.get(n+a+`,`+(r+i));if(o)for(let n of o){let r=e.y-n.y;if(r<0||r>n.h+1)continue;let i=e.x-n.x,a=e.z-n.z,o=Math.hypot(i,a);if(n.solid&&o<n.tr+t*.5&&r<n.h*.9)return{solid:!0,nx:i/(o||1),nz:a/(o||1)};if(r>n.h*.28&&o<n.r*.8+t*.25)return{solid:!1,nx:i/(o||1),nz:a/(o||1)}}}return null}},Pc=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error(`THREE.Pass: .render() must be implemented in derived pass.`)}dispose(){}},Fc=new F(-1,1,1,-1,0,1),Ic=new class extends ut{constructor(){super(),this.setAttribute(`position`,new vt([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute(`uv`,new vt([0,2,0,0,2,0],2))}},Lc=class{constructor(e){this._mesh=new V(Ic,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Fc)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}},Rc=new Map;function zc(e,t){return Rc.has(e)||Rc.set(e,t()),Rc.get(e)}function Bc(e,t){let n=document.createElement(`canvas`);return n.width=e,n.height=t,n}function Vc(){return zc(`glow`,()=>{let e=Bc(128,128),t=e.getContext(`2d`),n=t.createRadialGradient(64,64,0,64,64,64);n.addColorStop(0,`rgba(255,255,255,1)`),n.addColorStop(.15,`rgba(255,255,255,0.85)`),n.addColorStop(.4,`rgba(255,255,255,0.25)`),n.addColorStop(1,`rgba(255,255,255,0)`),t.fillStyle=n,t.fillRect(0,0,128,128);let r=new Le(e);return r.colorSpace=Dt,r})}function Hc(e=3){return zc(`cloud`+e,()=>{let t=Bc(256,256),n=t.getContext(`2d`),r=n.createImageData(256,256),i=new dt(e);for(let e=0;e<256;e++)for(let t=0;t<256;t++){let n=(t-128)/128,a=(e-128)/128,o=Math.sqrt(n*n+a*a),s=i.fbm2(t/50,e/50,5)*.5+.5,c=Math.max(0,1-o)**1.4*(.35+s*.95);c=Math.max(0,Math.min(1,c*1.5-.08));let l=200+s*55-a*30,u=(e*256+t)*4;r.data[u]=l,r.data[u+1]=l,r.data[u+2]=l,r.data[u+3]=c*255}n.putImageData(r,0,0);let a=new Le(t);return a.colorSpace=Dt,a})}var Uc=class{constructor(){this.uniforms={uTop:{value:new U(1780314)},uHorizon:{value:new U(0xf0a080)},uBottom:{value:new U(2760768)},uSunDir:{value:new v(0,.1,-1).normalize()},uSunColor:{value:new U(1,.8,.6)},uSunSize:{value:1},uSunDisc:{value:1},uSunGlow:{value:1},uStars:{value:0},uNebula:{value:0},uNebulaA:{value:new U(5909130)},uNebulaB:{value:new U(1731226)},uHorizonSharp:{value:3},uTime:{value:0},uBands:{value:0},uNoise:{value:null},uCloud:{value:0},uCloudLit:{value:new U(0xffffff)},uCloudDark:{value:new U(6713480)},uCloudScale:{value:1},uPano:{value:null},uPanoMix:{value:0},uPanoRot:{value:0},uPanoLift:{value:0},uOver:{value:new E(0,1,.02,0)},uSunOver:{value:new E(0,0,0,0)},uGrade:{value:new E(1,1,1,1)},uPanoGrade:{value:new E(1,1,0,0)},tHz:{value:null},uHz:{value:new E(0,.035,0,0)}};let e=new et({uniforms:this.uniforms,side:1,depthWrite:!1,depthTest:!1,fog:!1,vertexShader:`
        varying vec3 vDir;
        void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }
      `,fragmentShader:`
        uniform vec3 uTop, uHorizon, uBottom, uSunDir, uSunColor, uNebulaA, uNebulaB;
        uniform float uSunSize, uSunDisc, uSunGlow, uStars, uNebula, uHorizonSharp, uTime, uBands;
        uniform sampler2D uNoise; uniform float uCloud, uCloudScale; uniform vec3 uCloudLit, uCloudDark;
        uniform sampler2D uPano; uniform float uPanoMix, uPanoRot, uPanoLift; uniform sampler2D tHz; uniform vec4 uHz; uniform vec4 uOver; uniform vec4 uGrade; uniform vec4 uSunOver; uniform vec4 uPanoGrade;
        float cn(vec2 p){ return texture2D(uNoise, p).r; }
        float cfbm(vec2 p){ float s = 0.0, a = 0.55; for (int i = 0; i < 5; i++){ s += a * cn(p); p = p * 2.03 + vec2(0.31, 0.17); a *= 0.42; } return s / 0.93; }
        varying vec3 vDir;
        float hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=0.5;} return s; }
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col;
          if (h > 0.0) col = mix(uHorizon, uTop, pow(clamp(h,0.0,1.0), 1.0/uHorizonSharp) );
          else col = mix(uHorizon, uBottom, pow(clamp(-h*3.0,0.0,1.0), 0.6));
          // high cirrus bands for atmosphere
          if (uBands > 0.0 && h > 0.0) {
            float b = fbm(vec3(d.x*3.0/(h+0.2), d.z*3.0/(h+0.2), uTime*0.01));
            col = mix(col, uHorizon*1.15 + uSunColor*0.15, smoothstep(0.55,0.85,b) * uBands * smoothstep(0.0,0.25,h) * (1.0-smoothstep(0.3,0.9,h)));
          }
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          // painterly cloud layer (projected onto a high plane)
          if (uCloud > 0.0 && h > 0.0) {
            vec2 cp = d.xz / (h + 0.15) * 0.045 * uCloudScale + vec2(uTime * 0.0012, uTime * 0.0005);
            vec2 warp = vec2(cfbm(cp * 0.5 + 3.1), cfbm(cp * 0.5 + 8.7)) - 0.5;
            float dens = cfbm(cp + warp * 0.35);
            float cov = mix(0.62, 0.38, uCloud);
            float c = smoothstep(cov - 0.04, cov + 0.26, dens);
            // light: sample toward the sun
            vec3 sdir = normalize(uSunDir);
            vec2 toSun = normalize(sdir.xz + 1e-4) * 0.018;
            float dens2 = cfbm(cp + warp * 0.35 + toSun);
            float lit = clamp(0.6 + (dens - dens2) * 4.0, 0.0, 1.0) * 0.8 + (1.0 - c) * 0.2;
            vec3 ccol = mix(uCloudDark, uCloudLit, lit);
            float edge = c * (1.0 - smoothstep(0.0, 0.25, c - 0.0)) ;
            ccol += uSunColor * (pow(sd, 5.0) * 1.4 + pow(sd, 40.0) * 2.0) * (1.0 - c * 0.6);
            ccol += uSunColor * smoothstep(0.75, 0.95, sd) * (1.0 - c) * 1.5;
            float fade = smoothstep(0.0, 0.12, h);
            col = mix(col, ccol, c * fade * 0.95);
          }
          col += uSunColor * pow(sd, 6.0) * 0.35 * uSunGlow;
          col += uSunColor * pow(sd, 64.0) * 0.8 * uSunGlow;
          col += uSunColor * smoothstep(0.9994 - 0.0008*uSunSize, 0.9997 - 0.0006*uSunSize, sd) * 6.0 * uSunDisc;
          if (uPanoMix > 0.0) {
            float az = atan(d.x, -d.z) - uPanoRot;
            vec2 puv = vec2(fract(az / 6.2831853 + 0.5), clamp(0.5 + (asin(clamp(d.y, -1.0, 1.0)) + uPanoLift) / 3.14159265, 0.002, 0.998));
            // [cine] the photos are not seamless left to right: the last 4% crossfade into a mirrored copy of the first edge (no hard
            // seam), and the edge columns themselves are never read (they are not clean). The panorama has no mipmaps.
            float sw = smoothstep(0.96, 1.0, puv.x); puv.x = clamp(puv.x, 0.0012, 0.9988);
            vec3 pc = texture2D(uPano, puv).rgb;
            if (sw > 0.0) pc = mix(pc, texture2D(uPano, vec2(1.0 - puv.x, puv.y)).rgb, sw);
            // [coll] the photo's top rows all converge on the zenith (a pinch of radial streaks, a visible ring where the image ends):
            // from ~55 degrees up it dissolves into the mean colour of its own upper rows, so the dome has no seam or point anywhere
            float zk = smoothstep(0.80, 0.985, d.y);
            if (zk > 0.0) { vec3 zc = vec3(0.0); for (int i = 0; i < 12; i++) { float u = (float(i) + 0.5) / 12.0; zc += texture2D(uPano, vec2(u, min(puv.y, 0.9))).rgb + texture2D(uPano, vec2(u, min(puv.y, 0.9) - 0.03)).rgb; } pc = mix(pc, zc / 24.0, zk * zk * (3.0 - 2.0 * zk)); }
            pc = pow(pc, vec3(2.2)) * 1.6 * uPanoGrade.x; // sRGB → linear, lifted for HDR
            pc = max(mix(vec3(dot(pc, vec3(0.2126, 0.7152, 0.0722))), pc, uPanoGrade.y), vec3(0.0));   // [atmo] per-map gain / saturation of the photo
            col = mix(col, pc + uSunColor * pow(sd, 400.0) * 3.0, uPanoMix * max(smoothstep(-0.25, 0.02, h), uSunOver.w));   // [ring5] uSunOver.w (env.panoFull): the photo all round, no procedural lower sky (space seen from inside a station)
            // [sak] the photo dissolves into the haze colour of the far fog (the same blurred horizon strip) over the last degrees
            // above the horizon, and below it the sky is that colour: the land / sea / far clip meet the sky without a line
            if (uHz.x > 0.0) {
              vec3 hz = pow(texture2D(tHz, vec2(fract(az / 6.2831853 + 0.5), 0.5)).rgb, vec3(2.2)) * 1.6 * uPanoGrade.x;
              float w = 1.0 - smoothstep(-0.002, uHz.y, h); col = mix(col, hz, uHz.x * w * w * (3.0 - 2.0 * w));
            }
          }
          // [cc] the sun over a panorama that has none of its own: a hot disc with a soft limb, a tight bloom halo and a wide warm glow
          if (uSunOver.x + uSunOver.y > 0.0) {
            float ang = acos(clamp(sd, -1.0, 1.0)), r = ang / radians(uSunOver.z);
            float disc = (1.0 - smoothstep(0.82, 1.0, r)) * (0.75 + 0.25 * sqrt(max(1.0 - r * r, 0.0)));
            vec3 hot = mix(uSunColor, vec3(1.0, 0.96, 0.86), 0.6);   // the disc and its core burn nearly white, the halo stays gold
            col += (hot * disc * 40.0 * uSunOver.x + (hot * exp(-ang * 60.0) * 3.0 + uSunColor * (exp(-ang * 16.0) * 0.7 + exp(-ang * 6.0) * 0.18)) * uSunOver.y) * smoothstep(-0.01, 0.004, h);
          }
          // [atmo] forward-scattering glow of the air around the sun (Mie aureole): wide, soft, warm; over photo or procedural sky
          if (uPanoGrade.z > 0.0) { float ang = acos(clamp(sd, -1.0, 1.0)), w = radians(max(uPanoGrade.w, 1.0)); col += uSunColor * uPanoGrade.z * (exp(-ang / w) * 0.6 + exp(-ang / (w * 4.0)) * 0.15) * smoothstep(-0.12, 0.02, h); }
          // a thin layer of drifting cloud over the (still) panorama, lit from the sun side: the sky is alive, the photo stays the base
          if (uOver.x > 0.0 && h > 0.0) {
            vec2 op = d.xz / (h + 0.22) * 0.06 * uOver.y + vec2(uTime * uOver.z, uTime * uOver.z * 0.37);
            float od = cfbm(op + (vec2(cfbm(op * 0.6 + 2.3), cfbm(op * 0.6 + 7.1)) - 0.5) * 0.3);
            float oc = smoothstep(0.5, 0.78, od) * smoothstep(0.02, 0.2, h) * (1.0 - smoothstep(0.55, 0.95, h));
            vec3 osd = normalize(uSunDir);
            float olit = clamp(0.55 + (od - cfbm(op + normalize(osd.xz + 1e-4) * 0.02)) * 5.0, 0.0, 1.0);
            vec3 ocol = mix(uCloudDark, uCloudLit, olit) + uSunColor * (pow(sd, 4.0) * 0.9 + pow(sd, 24.0) * 1.6) * (1.0 - oc * 0.5);
            col = mix(col, ocol, oc * uOver.x);
          }
          if (uNebula > 0.0) {
            float n = fbm(d*2.2 + vec3(4.0));
            float n2 = fbm(d*4.0 - vec3(2.0));
            col += mix(uNebulaA, uNebulaB, n2) * pow(smoothstep(0.35,0.85,n),1.5) * uNebula;
          }
          if (uStars > 0.0) {
            vec3 sp = d * 380.0;
            vec3 cell = floor(sp);
            float r = hash(cell);
            vec3 f = fract(sp) - 0.5;
            float star = smoothstep(0.08, 0.0, length(f)) * step(0.985, r);
            float tw = 0.6 + 0.4*sin(uTime*2.0 + r*40.0);
            col += vec3(0.8,0.9,1.0) * star * uStars * tw * 2.5 * smoothstep(-0.1, 0.1, h + uStars*0.5);
          }
          col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uGrade.w) * uGrade.rgb;   // [cine] identity except during the env capture
          gl_FragColor = vec4(col, 1.0);
        }
      `});this.mesh=new V(new Xe(1e3,48,24),e),this.mesh.renderOrder=-100,this.mesh.frustumCulled=!1}set(e){let t=this.uniforms;e.skyTop!==void 0&&t.uTop.value.set(e.skyTop),e.skyHorizon!==void 0&&t.uHorizon.value.set(e.skyHorizon),e.skyBottom!==void 0&&t.uBottom.value.set(e.skyBottom),e.sunDir&&t.uSunDir.value.copy(e.sunDir).normalize(),e.sunColor!==void 0&&t.uSunColor.value.set(e.sunColor),t.uSunSize.value=e.sunSize??1,t.uSunDisc.value=e.sunDisc??1,t.uSunGlow.value=e.sunGlow??1,t.uStars.value=e.stars??0,t.uNebula.value=e.nebula??0,t.uBands.value=e.skyBands??.6,t.uNoise.value=Gc(),t.uCloud.value=e.skyClouds??0,t.uCloudScale.value=e.skyCloudScale??1,e.skyCloudLit!==void 0&&t.uCloudLit.value.set(e.skyCloudLit),e.skyCloudDark!==void 0&&t.uCloudDark.value.set(e.skyCloudDark),t.uHorizonSharp.value=e.horizonSharp??2.5,t.uPanoLift.value=(e.panoLift??0)*Math.PI/180,this.panoYaw=(e.panoYaw??0)*Math.PI/180,this.panoDrift=e.panoDrift??0,t.uOver.value.set(e.cloudOver??0,e.cloudOverScale??1,e.cloudOverSpeed??.004,0),t.uHz.value.y=(e.skyHazeBand??2)*Math.PI/180,t.uPanoGrade.value.set(e.panoGain??1,e.panoSat??1,e.skyAureole??0,e.skyAureoleW??6),t.uSunOver.value.set(e.sunOverPano??0,e.sunOverGlow??e.sunOverPano??0,e.sunOverSize??.55,+!!e.panoFull),e.nebulaA!==void 0&&t.uNebulaA.value.set(e.nebulaA),e.nebulaB!==void 0&&t.uNebulaB.value.set(e.nebulaB)}update(e,t){this.mesh.position.copy(e.position),this.uniforms.uTime.value=t,this.panoDrift&&this._panoRot0!==void 0&&(this.uniforms.uPanoRot.value=this._panoRot0+Math.sin(t*this.panoDrift/.06)*.06)}loadPanorama(e,t){let n=this.uniforms;n.uPanoMix.value=0;let r=this._panoToken=(this._panoToken||0)+1,i=a=>{a.length&&new Nt().load(`./sky/${e}.${a[0]}`,e=>{if(r!==this._panoToken)return;e.colorSpace=``,e.wrapS=k,e.minFilter=pe,e.generateMipmaps=!1;let i=n.uPano.value;n.uPano.value=e,n.uPanoMix.value=1,i&&i!==e&&i.isTexture&&i.image&&i.image.width>4&&i.dispose(),n.uPanoRot.value=Math.atan2(t.x,-t.z)+(this.panoYaw||0),this._panoRot0=n.uPanoRot.value},void 0,()=>i(a.slice(1)))};i([`jpg`,`png`,`webp`])}},Wc=null;function Gc(){if(Wc)return Wc;let e=new Uint8Array(262144),t=new dt(77);for(let n=0;n<256;n++)for(let r=0;r<256;r++){let i=r/256*Math.PI*2,a=n/256*Math.PI*2,o=1.2,s=t.fbm3(Math.cos(i)*o+5,Math.sin(i)*o+Math.cos(a)*o,Math.sin(a)*o,5)*.5+.5,c=t.fbm3(Math.cos(i)*o*2+9,Math.sin(i)*o*2+Math.cos(a)*o*2,Math.sin(a)*o*2,4)*.5+.5,l=(n*256+r)*4;e[l]=s*255,e[l+1]=c*255,e[l+2]=0,e[l+3]=255}return Wc=new oe(e,256,256,st),Wc.wrapS=Wc.wrapT=k,Wc.magFilter=pe,Wc.minFilter=f,Wc.generateMipmaps=!0,Wc.needsUpdate=!0,Wc}var Kc={name:`CopyShader`,uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`},qc=class extends Pc{constructor(e,t=`tDiffuse`){super(),this.textureID=t,this.uniforms=null,this.material=null,e instanceof et?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=me.clone(e.uniforms),this.material=new et({name:e.name===void 0?`unspecified`:e.name,defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this._fsQuad=new Lc(this.material)}render(e,t,n){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=n.texture),this._fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},Jc=class extends Pc{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,n){let r=e.getContext(),i=e.state;i.buffers.color.setMask(!1),i.buffers.depth.setMask(!1),i.buffers.color.setLocked(!0),i.buffers.depth.setLocked(!0);let a,o;this.inverse?(a=0,o=1):(a=1,o=0),i.buffers.stencil.setTest(!0),i.buffers.stencil.setOp(r.REPLACE,r.REPLACE,r.REPLACE),i.buffers.stencil.setFunc(r.ALWAYS,a,0xffffffff),i.buffers.stencil.setClear(o),i.buffers.stencil.setLocked(!0),e.setRenderTarget(n),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),i.buffers.color.setLocked(!1),i.buffers.depth.setLocked(!1),i.buffers.color.setMask(!0),i.buffers.depth.setMask(!0),i.buffers.stencil.setLocked(!1),i.buffers.stencil.setFunc(r.EQUAL,1,0xffffffff),i.buffers.stencil.setOp(r.KEEP,r.KEEP,r.KEEP),i.buffers.stencil.setLocked(!0)}},Yc=class extends Pc{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}},Xc=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let n=e.getSize(new H);this._width=n.width,this._height=n.height,t=new Wt(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Je}),t.texture.name=`EffectComposer.rt1`}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name=`EffectComposer.rt2`,this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new qc(Kc),this.copyPass.material.blending=0,this.timer=new Vt}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){this.timer.update(),e===void 0&&(e=this.timer.getDelta());let t=this.renderer.getRenderTarget(),n=!1;for(let t=0,r=this.passes.length;t<r;t++){let r=this.passes[t];if(r.enabled!==!1){if(r.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(t),r.render(this.renderer,this.writeBuffer,this.readBuffer,e,n),r.needsSwap){if(n){let t=this.renderer.getContext(),n=this.renderer.state.buffers.stencil;n.setFunc(t.NOTEQUAL,1,0xffffffff),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),n.setFunc(t.EQUAL,1,0xffffffff)}this.swapBuffers()}Jc!==void 0&&(r instanceof Jc?n=!0:r instanceof Yc&&(n=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new H);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let n=this._width*this._pixelRatio,r=this._height*this._pixelRatio;this.renderTarget1.setSize(n,r),this.renderTarget2.setSize(n,r);for(let e=0;e<this.passes.length;e++)this.passes[e].setSize(n,r)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}},Zc=class extends Pc{constructor(e,t,n=null,r=null,i=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=n,this.clearColor=r,this.clearAlpha=i,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new U}render(e,t,n){let r=e.autoClear;e.autoClear=!1;let i,a;this.overrideMaterial!==null&&(a=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor,e.getClearAlpha())),this.clearAlpha!==null&&(i=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==1&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:n),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(i),this.overrideMaterial!==null&&(this.scene.overrideMaterial=a),e.autoClear=r}},Qc={name:`LuminosityHighPassShader`,uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new U(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`},$c=class e extends Pc{constructor(e,t=1,n,r){super(),this.strength=t,this.radius=n,this.threshold=r,this.resolution=e===void 0?new H(256,256):new H(e.x,e.y),this.clearColor=new U(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);this.renderTargetBright=new Wt(i,a,{type:Je,depthBuffer:!1}),this.renderTargetBright.texture.name=`UnrealBloomPass.bright`,this.renderTargetBright.texture.generateMipmaps=!1;for(let e=0;e<this.nMips;e++){let t=new Wt(i,a,{type:Je,depthBuffer:!1});t.texture.name=`UnrealBloomPass.h`+e,t.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(t);let n=new Wt(i,a,{type:Je,depthBuffer:!1});n.texture.name=`UnrealBloomPass.v`+e,n.texture.generateMipmaps=!1,this.renderTargetsVertical.push(n),i=Math.round(i/2),a=Math.round(a/2)}let o=Qc;this.highPassUniforms=me.clone(o.uniforms),this.highPassUniforms.luminosityThreshold.value=r,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new et({uniforms:this.highPassUniforms,vertexShader:o.vertexShader,fragmentShader:o.fragmentShader}),this.separableBlurMaterials=[];let s=[6,10,14,18,22];i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);for(let e=0;e<this.nMips;e++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(s[e])),this.separableBlurMaterials[e].uniforms.invSize.value=new H(1/i,1/a),i=Math.round(i/2),a=Math.round(a/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=me.clone(Kc.uniforms),this.blendMaterial=new et({uniforms:this.copyUniforms,vertexShader:Kc.vertexShader,fragmentShader:Kc.fragmentShader,premultipliedAlpha:!0,blending:2,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new U,this._oldClearAlpha=1,this._basic=new se,this._fsQuad=new Lc(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(e,t){let n=Math.round(e/2),r=Math.round(t/2);this.renderTargetBright.setSize(n,r);for(let e=0;e<this.nMips;e++)this.renderTargetsHorizontal[e].setSize(n,r),this.renderTargetsVertical[e].setSize(n,r),this.separableBlurMaterials[e].uniforms.invSize.value=new H(1/n,1/r),n=Math.round(n/2),r=Math.round(r/2)}render(t,n,r,i,a){t.getClearColor(this._oldClearColor),this._oldClearAlpha=t.getClearAlpha();let o=t.autoClear;t.autoClear=!1,t.setClearColor(this.clearColor,0),a&&t.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this._fsQuad.material=this._basic,this._basic.map=r.texture,t.setRenderTarget(null),t.clear(),this._fsQuad.render(t)),this.highPassUniforms.tDiffuse.value=r.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,t.setRenderTarget(this.renderTargetBright),t.clear(),this._fsQuad.render(t);let s=this.renderTargetBright;for(let n=0;n<this.nMips;n++)this._fsQuad.material=this.separableBlurMaterials[n],this.separableBlurMaterials[n].uniforms.colorTexture.value=s.texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionX,t.setRenderTarget(this.renderTargetsHorizontal[n]),t.clear(),this._fsQuad.render(t),this.separableBlurMaterials[n].uniforms.colorTexture.value=this.renderTargetsHorizontal[n].texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionY,t.setRenderTarget(this.renderTargetsVertical[n]),t.clear(),this._fsQuad.render(t),s=this.renderTargetsVertical[n];this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,t.setRenderTarget(this.renderTargetsHorizontal[0]),t.clear(),this._fsQuad.render(t),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,a&&t.state.buffers.stencil.setTest(!0),this.renderToScreen?(t.setRenderTarget(null),this._fsQuad.render(t)):(t.setRenderTarget(r),this._fsQuad.render(t)),t.setClearColor(this._oldClearColor,this._oldClearAlpha),t.autoClear=o}_getSeparableBlurMaterial(e){let t=[],n=e/3;for(let r=0;r<e;r++)t.push(.39894*Math.exp(-.5*r*r/(n*n))/n);let r=[],i=[];for(let n=1;n<e;n+=2){let a=t[n],o=n+1<e?t[n+1]:0,s=a+o;r.push((n*a+(n+1)*o)/s),i.push(s)}return new et({defines:{KERNEL_PAIRS:r.length},uniforms:{colorTexture:{value:null},invSize:{value:new H(.5,.5)},direction:{value:new H(.5,.5)},centerWeight:{value:t[0]},gaussianOffsets:{value:r},gaussianWeights:{value:i}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float centerWeight;
				uniform float gaussianOffsets[KERNEL_PAIRS];
				uniform float gaussianWeights[KERNEL_PAIRS];

				void main() {

					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * centerWeight;

					for ( int i = 0; i < KERNEL_PAIRS; i ++ ) {

						vec2 uvOffset = direction * invSize * gaussianOffsets[ i ];
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * gaussianWeights[ i ];

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`})}_getCompositeMaterial(e){return new et({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`})}};$c.BlurDirectionX=new H(1,0),$c.BlurDirectionY=new H(0,1);var el={name:`OutputShader`,uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#elif defined( NEUTRAL_TONE_MAPPING )

				gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );

			#elif defined( CUSTOM_TONE_MAPPING )

				gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}`},tl=class extends Pc{constructor(){super(),this.isOutputPass=!0,this.uniforms=me.clone(el.uniforms),this.material=new C({name:el.name,uniforms:this.uniforms,vertexShader:el.vertexShader,fragmentShader:el.fragmentShader}),this._fsQuad=new Lc(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,n){this.uniforms.tDiffuse.value=n.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},u.getTransfer(this._outputColorSpace)===`srgb`&&(this.material.defines.SRGB_TRANSFER=``),this._toneMapping===1?this.material.defines.LINEAR_TONE_MAPPING=``:this._toneMapping===2?this.material.defines.REINHARD_TONE_MAPPING=``:this._toneMapping===3?this.material.defines.CINEON_TONE_MAPPING=``:this._toneMapping===4?this.material.defines.ACES_FILMIC_TONE_MAPPING=``:this._toneMapping===6?this.material.defines.AGX_TONE_MAPPING=``:this._toneMapping===7?this.material.defines.NEUTRAL_TONE_MAPPING=``:this._toneMapping===5&&(this.material.defines.CUSTOM_TONE_MAPPING=``),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},nl={name:`FXAAShader`,uniforms:{tDiffuse:{value:null},resolution:{value:new H(1/1024,1/512)}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec2 resolution;
		varying vec2 vUv;

		#define EDGE_STEP_COUNT 6
		#define EDGE_GUESS 8.0
		#define EDGE_STEPS 1.0, 1.5, 2.0, 2.0, 2.0, 4.0
		const float edgeSteps[EDGE_STEP_COUNT] = float[EDGE_STEP_COUNT]( EDGE_STEPS );

		float _ContrastThreshold = 0.0312;
		float _RelativeThreshold = 0.063;
		float _SubpixelBlending = 1.0;

		vec4 Sample( sampler2D  tex2D, vec2 uv ) {

			return texture( tex2D, uv );

		}

		float SampleLuminance( sampler2D tex2D, vec2 uv ) {

			return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );

		}

		float SampleLuminance( sampler2D tex2D, vec2 texSize, vec2 uv, float uOffset, float vOffset ) {

			uv += texSize * vec2(uOffset, vOffset);
			return SampleLuminance(tex2D, uv);

		}

		struct LuminanceData {

			float m, n, e, s, w;
			float ne, nw, se, sw;
			float highest, lowest, contrast;

		};

		LuminanceData SampleLuminanceNeighborhood( sampler2D tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData l;
			l.m = SampleLuminance( tex2D, uv );
			l.n = SampleLuminance( tex2D, texSize, uv,  0.0,  1.0 );
			l.e = SampleLuminance( tex2D, texSize, uv,  1.0,  0.0 );
			l.s = SampleLuminance( tex2D, texSize, uv,  0.0, -1.0 );
			l.w = SampleLuminance( tex2D, texSize, uv, -1.0,  0.0 );

			l.ne = SampleLuminance( tex2D, texSize, uv,  1.0,  1.0 );
			l.nw = SampleLuminance( tex2D, texSize, uv, -1.0,  1.0 );
			l.se = SampleLuminance( tex2D, texSize, uv,  1.0, -1.0 );
			l.sw = SampleLuminance( tex2D, texSize, uv, -1.0, -1.0 );

			l.highest = max( max( max( max( l.n, l.e ), l.s ), l.w ), l.m );
			l.lowest = min( min( min( min( l.n, l.e ), l.s ), l.w ), l.m );
			l.contrast = l.highest - l.lowest;
			return l;

		}

		bool ShouldSkipPixel( LuminanceData l ) {

			float threshold = max( _ContrastThreshold, _RelativeThreshold * l.highest );
			return l.contrast < threshold;

		}

		float DeterminePixelBlendFactor( LuminanceData l ) {

			float f = 2.0 * ( l.n + l.e + l.s + l.w );
			f += l.ne + l.nw + l.se + l.sw;
			f *= 1.0 / 12.0;
			f = abs( f - l.m );
			f = clamp( f / l.contrast, 0.0, 1.0 );

			float blendFactor = smoothstep( 0.0, 1.0, f );
			return blendFactor * blendFactor * _SubpixelBlending;

		}

		struct EdgeData {

			bool isHorizontal;
			float pixelStep;
			float oppositeLuminance, gradient;

		};

		EdgeData DetermineEdge( vec2 texSize, LuminanceData l ) {

			EdgeData e;
			float horizontal =
				abs( l.n + l.s - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.se - 2.0 * l.e ) +
				abs( l.nw + l.sw - 2.0 * l.w );
			float vertical =
				abs( l.e + l.w - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.nw - 2.0 * l.n ) +
				abs( l.se + l.sw - 2.0 * l.s );
			e.isHorizontal = horizontal >= vertical;

			float pLuminance = e.isHorizontal ? l.n : l.e;
			float nLuminance = e.isHorizontal ? l.s : l.w;
			float pGradient = abs( pLuminance - l.m );
			float nGradient = abs( nLuminance - l.m );

			e.pixelStep = e.isHorizontal ? texSize.y : texSize.x;

			if (pGradient < nGradient) {

				e.pixelStep = -e.pixelStep;
				e.oppositeLuminance = nLuminance;
				e.gradient = nGradient;

			} else {

				e.oppositeLuminance = pLuminance;
				e.gradient = pGradient;

			}

			return e;

		}

		float DetermineEdgeBlendFactor( sampler2D  tex2D, vec2 texSize, LuminanceData l, EdgeData e, vec2 uv ) {

			vec2 uvEdge = uv;
			vec2 edgeStep;
			if (e.isHorizontal) {

				uvEdge.y += e.pixelStep * 0.5;
				edgeStep = vec2( texSize.x, 0.0 );

			} else {

				uvEdge.x += e.pixelStep * 0.5;
				edgeStep = vec2( 0.0, texSize.y );

			}

			float edgeLuminance = ( l.m + e.oppositeLuminance ) * 0.5;
			float gradientThreshold = e.gradient * 0.25;

			vec2 puv = uvEdge + edgeStep * edgeSteps[0];
			float pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
			bool pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && !pAtEnd; i++ ) {

				puv += edgeStep * edgeSteps[i];
				pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
				pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			}

			if ( !pAtEnd ) {

				puv += edgeStep * EDGE_GUESS;

			}

			vec2 nuv = uvEdge - edgeStep * edgeSteps[0];
			float nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
			bool nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && !nAtEnd; i++ ) {

				nuv -= edgeStep * edgeSteps[i];
				nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
				nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			}

			if ( !nAtEnd ) {

				nuv -= edgeStep * EDGE_GUESS;

			}

			float pDistance, nDistance;
			if ( e.isHorizontal ) {

				pDistance = puv.x - uv.x;
				nDistance = uv.x - nuv.x;

			} else {

				pDistance = puv.y - uv.y;
				nDistance = uv.y - nuv.y;

			}

			float shortestDistance;
			bool deltaSign;
			if ( pDistance <= nDistance ) {

				shortestDistance = pDistance;
				deltaSign = pLuminanceDelta >= 0.0;

			} else {

				shortestDistance = nDistance;
				deltaSign = nLuminanceDelta >= 0.0;

			}

			if ( deltaSign == ( l.m - edgeLuminance >= 0.0 ) ) {

				return 0.0;

			}

			return 0.5 - shortestDistance / ( pDistance + nDistance );

		}

		vec4 ApplyFXAA( sampler2D  tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData luminance = SampleLuminanceNeighborhood( tex2D, texSize, uv );
			if ( ShouldSkipPixel( luminance ) ) {

				return Sample( tex2D, uv );

			}

			float pixelBlend = DeterminePixelBlendFactor( luminance );
			EdgeData edge = DetermineEdge( texSize, luminance );
			float edgeBlend = DetermineEdgeBlendFactor( tex2D, texSize, luminance, edge, uv );
			float finalBlend = max( pixelBlend, edgeBlend );

			if (edge.isHorizontal) {

				uv.y += edge.pixelStep * finalBlend;

			} else {

				uv.x += edge.pixelStep * finalBlend;

			}

			return Sample( tex2D, uv );

		}

		void main() {

			gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );

		}`},rl=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,il=(e,t,n={})=>new et({vertexShader:rl,fragmentShader:e,uniforms:t,defines:n,depthTest:!1,depthWrite:!1,toneMapped:!1,blending:0}),al=new oe(new Uint8Array(4),1,1);al.needsUpdate=!0;var ol={aces:0,agx:1,neutral:2,filmic:3,cine:4},sl=`
  #define HDR_MAX 30000.0
  bool badC(vec3 c){ return any(isnan(c)) || any(isinf(c)) || !(abs(c.r) + abs(c.g) + abs(c.b) < 1.0e30); }
  vec3 san(vec3 c){ return badC(c) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(HDR_MAX)); }
`,cl=`
  uniform sampler2D tDepth; uniform vec4 uProj;              // tan(fovX/2), tan(fovY/2), near, far
  float rawD(vec2 uv){ return texture2D(tDepth, uv).x; }
  float linD(float d){ return uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z)); }
  vec3 vPos(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  // 4x4 ordered pattern: its period is exactly what the 5-tap blur removes
  float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
`,ll=e=>`
  varying vec2 vUv;
  ${cl}
  uniform vec2 uTexel; uniform mat4 uCamWorld; uniform vec3 uCamPos;
  uniform vec4 uAo;                                           // radius m, intensity, max distance m, frame index (0 = fixed pattern)
  uniform mat4 uAoCarInv; uniform vec3 uAoCarBox;              // [aa] the car's box (photoreal setCar)
  uniform sampler2D tCarMask; uniform float uMaskOn;            // [mb] its silhouette
  uniform vec3 uHazeCol; uniform vec4 uHaze;                  // sun shaft strength, isotropic phase, far m, halo strength
  uniform vec4 uHalo;                                         // halo falloff 1/m, beam shaping 0..1 (downward floodlight cone), shaft range m (fine steps), sky haze cut 0..1 ([ring5] look.hazeSky)
  uniform vec4 uLamp[8]; uniform vec3 uLampCol[8];
  ${e||`uniform vec3 uAtSunDir; uniform vec4 uAtFog; uniform vec4 uAtFog2; float atSunVis(vec3 p){ return 1.0; }`}
  uniform vec4 uRay;                                          // [cine] screen-space sun rays: sun uv, strength (0 = off), metres of air for full effect
  uniform float uAoSun;                                       // [render] share of the light that is direct sun where the sun reaches (AO_SUN)
  uniform vec4 uCs;                                           // [render] contact shadows: ray length m, thickness m, max distance m, strength
  uniform vec4 uHzN;                                          // [atmo] drifting density in the shaft march: amount (0 = even), 1/scale m, wind offset x, z (m)
  #ifdef HZ_NOISE
    // value noise in 3D (two octaves) for the volumetric fog: the shafts go through drifting banks and wisps, not an even veil
    float hzH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float hzV(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hzH(i), hzH(i + vec3(1, 0, 0)), f.x), mix(hzH(i + vec3(0, 1, 0)), hzH(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(hzH(i + vec3(0, 0, 1)), hzH(i + vec3(1, 0, 1)), f.x), mix(hzH(i + vec3(0, 1, 1)), hzH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float hzDen(vec3 p){ vec3 q = (p - vec3(uHzN.z, 0.0, uHzN.w)) * uHzN.y * vec3(1.0, 1.8, 1.0); float n = hzV(q) * 0.65 + hzV(q * 2.7 + 7.3) * 0.35;
      return mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, uHzN.x); }
  #else
    float hzDen(vec3 p){ return 1.0; }
  #endif
  // [atmo] the low mist layer of atmos.js (valley mist, sea fog) takes part in the in-scatter: shafts through the mist
  float hzSig(vec3 p){ float sg = uAtFog.x * exp(-max(p.y - uAtFog.z, -40.0) * uAtFog.y) + uAtFog2.x;
    #ifdef HZ_MIST
      sg += uAtMist.x * exp(-max(p.y - uAtMist.z, -40.0) * uAtMist.y);
    #endif
    return sg; }
  #ifdef SHAFTS
    // god rays through trees, barriers and props: the march also looks into the sun's shadow maps (the sharp one around
    // the car, then the wide one), not only into the baked terrain shadow
    uniform sampler2DShadow tSunSh; uniform mat4 uSunShMat; uniform float uSunShOn;
    uniform sampler2DShadow tAtFar; uniform mat4 uAtFarMat; uniform vec4 uAtFar;
    float shaftVis(vec3 p){
      if (uSunShOn > 0.5) { vec3 q = (uSunShMat * vec4(p, 1.0)).xyz; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 && q.z < 1.0) return texture(tSunSh, vec3(q.xy, q.z - 0.0004)); }
      if (uAtFar.x > 0.5) { vec3 q = (uAtFarMat * vec4(p, 1.0)).xyz; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 && q.z < 1.0) return texture(tAtFar, vec3(q.xy, q.z - uAtFar.w)); }
      return 1.0;
    }
  #else
    float shaftVis(vec3 p){ return 1.0; }
  #endif
  void main(){
    // reconstruct positions only at depth-texel centres: a half-texel slip is centimetres of error on grazing ground
    vec2 uv0 = (floor(vUv / uTexel) + 0.5) * uTexel;
    float d = rawD(uv0), z = linD(d); bool sky = d >= 0.999999;
    float ao = 1.0;
    #if AO_N > 0
    if (!sky && z < uAo.z) {
      vec3 P = vPos(uv0, z);
      vec2 ex = vec2(uTexel.x, 0.0), ey = vec2(0.0, uTexel.y);
      float zr = linD(rawD(uv0 + ex)), zl = linD(rawD(uv0 - ex)), zu = linD(rawD(uv0 + ey)), zd = linD(rawD(uv0 - ey));
      vec3 dx = abs(zr - z) < abs(z - zl) ? vPos(uv0 + ex, zr) - P : P - vPos(uv0 - ex, zl);
      vec3 dy = abs(zu - z) < abs(z - zd) ? vPos(uv0 + ey, zu) - P : P - vPos(uv0 - ey, zd);
      vec3 N = normalize(cross(dx, dy));
      vec2 rUV = min(uAo.x * 0.5 / (z * uProj.xy), vec2(0.1 * uProj.y / uProj.x, 0.1));
      float phi = fract(ign(gl_FragCoord.xy + vec2(uAo.w * 5.588238, uAo.w * 3.141593)) + uAo.w * 0.618034) * 6.2831853, R2 = uAo.x * uAo.x, sum = 0.0;   // [aa] the noise moves each frame: TAA averages it out instead of a fixed diagonal lattice
      for (int i = 0; i < AO_N; i++) {
        float a = (float(i) + 0.5) / float(AO_N), ang = a * 43.9822971 + phi;       // 7 turns
        vec2 suv = (floor((uv0 + vec2(cos(ang), sin(ang)) * a * rUV) / uTexel) + 0.5) * uTexel;
        vec3 v = vPos(suv, linD(rawD(suv))) - P; float vv = dot(v, v), vn = dot(v, N);
        float f = max(R2 - vv, 0.0);
        // angular bias: facet creases of the terrain grid, the road sweep and the gentle curve of a car panel (whose normal is
        // rebuilt from a stepped depth buffer) must not self-occlude: at 0.09 the doors showed a cross-hatch of the sample pattern
        sum += f * f * f * max((vn - 0.17 * sqrt(vv) - 0.004 - 0.001 * z) / (vv + 0.008), 0.0);
      }
      ao = max(0.0, 1.0 - sum * 5.0 / (R2 * R2 * R2 * float(AO_N)) * uAo.y);
      ao = mix(ao, 1.0, smoothstep(uAo.z * 0.55, uAo.z, z));
      // [aa] on the car's own panels the depth-rebuilt normal of a smooth curve is stair-stepped: the sample pattern showed as a
      // cross-hatch on the doors. The car keeps a light touch of it (sills, arches); the ground round it keeps all of it.
      { vec3 lp = (uAoCarInv * (uCamWorld * vec4(P, 1.0))).xyz;
        if (abs(lp.x) < uAoCarBox.x && abs(lp.z) < uAoCarBox.y && lp.y > 0.05 && lp.y < uAoCarBox.z) ao = mix(ao, mix(1.0, ao, 0.3), uMaskOn > 0.5 ? max(texture2D(tCarMask, uv0).r, step(0.45, lp.y)) : 1.0); }
      #if defined( AO_SUN ) && defined( SHAFTS )
      // [render] occlusion takes away sky light, not sunlight: where the sun reaches this surface (facing it, outside the sun's
      // shadow maps and the baked terrain shadow) most of its light is direct, so the occlusion is mostly lifted (uAoSun =
      // the sun's share). Crevices and contact shading stay deep in the shade; sunlit walls, verges and kerbs lose the
      // dirty grey rim that screen-space AO paints into full sun.
      { vec3 Pw = (uCamWorld * vec4(P, 1.0)).xyz, Nw = normalize(mat3(uCamWorld) * N);
        float lit = clamp(dot(Nw, uAtSunDir) * 4.0, 0.0, 1.0); if (lit > 0.0) lit *= shaftVis(Pw + Nw * 0.08) * atSunVis(Pw);
        float occ = 0.0;
        #if CS_N > 0
        // [render] contact shadows: a short march toward the sun through the depth buffer (uCs.x metres, denser near the
        // surface). Whatever stands in front of the ray by less than uCs.y metres casts: tire and sill lines under the car,
        // rail posts, kerb lips, grass clumps and rocks get the crisp contact edge the shadow map (7-15 cm texels) cannot
        // draw. Only where the sun reaches (it removes sunlight, so it scales with the sun's share), off the car's own panels.
        { vec3 lp = (uAoCarInv * vec4(Pw, 1.0)).xyz; bool onCar = abs(lp.x) < uAoCarBox.x && abs(lp.z) < uAoCarBox.y && lp.y > 0.05 && lp.y < uAoCarBox.z && (uMaskOn < 0.5 || texture2D(tCarMask, uv0).r > 0.5 || lp.y > 0.45);
          if (lit > 0.01 && z < uCs.z && !onCar) {
            vec3 Lv = normalize(transpose(mat3(uCamWorld)) * uAtSunDir), Q0 = P + N * (0.015 + 0.0015 * z);
            float jc = fract(ign(gl_FragCoord.xy + vec2(uAo.w * 3.71, uAo.w * 1.93)) + uAo.w * 0.618034);
            for (int i = 0; i < CS_N; i++) {
              float t = (float(i) + jc) / float(CS_N); vec3 Q = Q0 + Lv * (t * t * uCs.x);
              if (-Q.z < uProj.z) break;
              vec2 quv = Q.xy / (-Q.z * uProj.xy) * 0.5 + 0.5;
              if (quv.x < 0.0 || quv.y < 0.0 || quv.x > 1.0 || quv.y > 1.0) break;
              float zs = linD(rawD(quv)), dz = -Q.z - zs;
              if (dz > 0.012 + 0.004 * zs && dz < uCs.y) { occ = 1.0; break; }
            }
            occ *= (1.0 - smoothstep(uCs.z * 0.6, uCs.z, z)) * uCs.w;
          } }
        #endif
        ao = mix(ao, 1.0 - occ, uAoSun * lit); }   // ambient x ao + sun x (1 - contact), normalised to the unoccluded light
      #endif
    }
    #endif
    vec3 haze = vec3(0.0);
    #if HZ_N > 0 || defined(HALOS) || RAY_N > 0
      vec3 rv = normalize(vPos(vUv, 1.0)); vec3 rd = normalize(mat3(uCamWorld) * rv);
      float dist = sky ? uHaze.z * (1.0 - uHalo.w) : min(z / max(-rv.z, 1e-3), uHaze.z);   // [ring5] uHalo.w: less air in front of the sky (space seen through a station's glass stays black)
      float jit = fract(ign(gl_FragCoord.xy) + uAo.w * 0.754878);   // [aa] gradient noise, not a 4x4 Bayer grid: TAA resolves it without a layered pattern
    #endif
    #if HZ_N > 0
    if (uHaze.x > 0.0) {
      float T = 1.0, S = 0.0;
      // [cine] the steps go where shafts can be seen: the first uHalo.z metres (trees, ridges, containers, buildings near the
      // road); the rest of the ray is two coarse samples lit through the baked terrain shadow only
      #ifdef SHAFTS
        float dn = min(dist, uHalo.z);
      #else
        float dn = dist;
      #endif
      for (int i = 0; i < HZ_N; i++) {
        float a0 = float(i) / float(HZ_N), a1 = float(i + 1) / float(HZ_N);
        float ta = dn * a0 * a0, tb = dn * a1 * a1;           // denser steps near the camera
        vec3 p = uCamPos + rd * mix(ta, tb, jit);
        float sig = hzSig(p) * hzDen(p);
        float att = exp(-sig * (tb - ta));
        S += T * (1.0 - att) * atSunVis(p) * shaftVis(p);
        T *= att;
      }
      if (dist > dn) for (int i = 0; i < 2; i++) {
        float ta = mix(dn, dist, float(i) * 0.5), tb = mix(dn, dist, float(i + 1) * 0.5);
        vec3 p = uCamPos + rd * mix(ta, tb, 0.5);
        float sig = hzSig(p);
        float att = exp(-sig * (tb - ta));
        S += T * (1.0 - att) * atSunVis(p);
        T *= att;
      }
      float cs = max(dot(rd, uAtSunDir), 0.0);
      haze += uHazeCol * S * uHaze.x * (uHaze.y + (1.0 - uHaze.y) * pow(cs, uAtFog2.y));
    }
    #endif
    #if RAY_N > 0
    // [cine] crepuscular rays in screen space: march toward the sun on screen counting open sky in the depth buffer. Ridges, trees,
    // containers and buildings break the light into streaks over everything behind and around them; distance-weighted
    // (near objects have little air in front of them), faded away from the sun. The volumetric march above stays the
    // physically based part; this is what makes the shafts read at the size the eye notices them.
    if (uRay.z > 0.0) {
      vec2 dl = (uRay.xy - vUv) / float(RAY_N), sp = vUv + dl * (jit - 0.5);
      float open = 0.0, wsum = 0.0;
      for (int i = 0; i < RAY_N; i++) {
        sp += dl; float w = 1.0 - float(i) / float(RAY_N) * 0.5;
        vec2 q = clamp(sp, vec2(0.002), vec2(0.998));
        open += step(0.999999, rawD(q)) * w; wsum += w;
      }
      float fall = exp(-length((vUv - uRay.xy) * vec2(uProj.x / uProj.y, 1.0)) * 2.8);
      float air = sky ? 1.0 : 1.0 - exp(-dist / uRay.w);
      float o = open / wsum; o *= o;                          // clean lines to the sun carry the light; half-blocked ones fall off fast (streaks, not a veil)
      haze += uHazeCol * o * fall * air * uRay.z;
    }
    #endif
    #ifdef HALOS
    // airlight around point lamps: closed-form in-scatter of an inverse-square source along the view ray
    for (int k = 0; k < 8; k++) {
      if (uLamp[k].w <= 0.0) continue;
      vec3 q = uLamp[k].xyz - uCamPos; float b = dot(q, rd);
      float h = sqrt(max(dot(q, q) - b * b, uLamp[k].w * uLamp[k].w));
      // damp air also absorbs: the glow dies off with the miss distance, leaving a halo instead of a veil
      float beam = uHalo.y > 0.0 ? mix(1.0, smoothstep(-0.25, 0.75, normalize(uCamPos + rd * clamp(b, 0.0, dist) - uLamp[k].xyz + vec3(0.0, -0.001, 0.0)).y * -1.0), uHalo.y) : 1.0;   // floodlights throw their light down: a cone, not a ball
      // [gapE] the ray's end is softened by a few metres: where a hillside or cliff passes through a lamp's glow, the hard cut
      // at the surface depth traced the terrain's contours through the halo as banded layers
      float dS = dist + 1.5 + 0.5 * h;
      haze += uLampCol[k] * ((atan((dS - b) / h) - atan(-b / h)) / h) * exp(-h * uHalo.x) * uHaze.w * beam;
    }
    #endif
    gl_FragColor = vec4(haze, ao);
  }
`,ul=`
  varying vec2 vUv; ${cl}
  uniform sampler2D tSrc; uniform vec2 uDir;
  void main(){
    float zc = linD(rawD(vUv)), tol = 1.0 / (0.09 * zc + 0.06);
    vec4 acc = texture2D(tSrc, vUv) * 0.30; float ws = 0.30;
    for (int i = 1; i <= 2; i++) {
      float g = i == 1 ? 0.23 : 0.12;
      for (int s = -1; s <= 1; s += 2) {
        vec2 uv = vUv + uDir * float(i * s);
        float w = g * max(0.0, 1.0 - abs(linD(rawD(uv)) - zc) * tol);
        acc += texture2D(tSrc, uv) * w; ws += w;
      }
    }
    gl_FragColor = acc / ws;
  }
`,dl=`
  varying vec2 vUv; varying float vExp; uniform sampler2D tSrc; uniform vec2 uTexel; uniform vec4 uBloom;   // threshold, knee, clamp, -
  #ifdef PREFILTER
    vec3 pre(vec3 c){
      c *= vExp;
      if (!(c.r < 1e6 && c.g < 1e6 && c.b < 1e6 && c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0);   // NaN / Inf guard
      float br = max(c.r, max(c.g, c.b));
      c *= min(1.0, uBloom.z / max(br, 1e-4));                                         // clamp peaks (sun glints) keeping hue
      br = min(br, uBloom.z);
      float soft = clamp(br - uBloom.x + uBloom.y, 0.0, 2.0 * uBloom.y); soft = soft * soft / (4.0 * uBloom.y + 1e-4);
      return c * max(soft, br - uBloom.x) / max(br, 1e-4);
    }
    float kw(vec3 c){ return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
    uniform sampler2D tFx;                                                             // [fx] particle layer (premultiplied) blooms with the scene
    vec3 fxOver(vec2 uv){ vec4 f = texture2D(tFx, uv); return texture2D(tSrc, uv).rgb * (1.0 - f.a) + f.rgb; }   // [fx]
    #define S(o) pre(fxOver(vUv + (o) * uTexel))
  #else
    #define S(o) texture2D(tSrc, vUv + (o) * uTexel).rgb
  #endif
  void main(){
    #ifdef PREFILTER
      // 5 bilinear taps, Karis-weighted: a single hot pixel cannot light up the whole chain (no firefly flicker)
      vec3 e = S(vec2(0, 0)), j = S(vec2(-1.5, 1.5)), k = S(vec2(1.5, 1.5)), l = S(vec2(-1.5, -1.5)), m = S(vec2(1.5, -1.5));
      float we = kw(e) * 0.4, wj = kw(j) * 0.15, wk = kw(k) * 0.15, wl = kw(l) * 0.15, wm = kw(m) * 0.15;
      gl_FragColor = vec4((e * we + j * wj + k * wk + l * wl + m * wm) / (we + wj + wk + wl + wm), 1.0);
    #else
      vec3 a = S(vec2(-2, 2)), b = S(vec2(0, 2)), c = S(vec2(2, 2)), d = S(vec2(-2, 0)), e = S(vec2(0, 0)), f = S(vec2(2, 0));
      vec3 g = S(vec2(-2, -2)), h = S(vec2(0, -2)), i = S(vec2(2, -2)), j = S(vec2(-1, 1)), k = S(vec2(1, 1)), l = S(vec2(-1, -1)), m = S(vec2(1, -1));
      gl_FragColor = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
    #endif
  }
`,fl=`
  varying vec2 vUv; uniform sampler2D tSrc, tCur; uniform vec2 uTexel; uniform float uScatter;
  void main(){
    vec2 t = uTexel;
    vec3 up = texture2D(tSrc, vUv).rgb * 4.0;
    up += (texture2D(tSrc, vUv + vec2(t.x, 0.0)).rgb + texture2D(tSrc, vUv - vec2(t.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, t.y)).rgb + texture2D(tSrc, vUv - vec2(0.0, t.y)).rgb) * 2.0;
    up += texture2D(tSrc, vUv + t).rgb + texture2D(tSrc, vUv - t).rgb + texture2D(tSrc, vUv + vec2(t.x, -t.y)).rgb + texture2D(tSrc, vUv + vec2(-t.x, t.y)).rgb;
    gl_FragColor = vec4(mix(texture2D(tCur, vUv).rgb, up * 0.0625, uScatter), 1.0);
  }
`,pl=`varying vec2 vUv; uniform sampler2D tAE; uniform vec4 uAe; uniform float uExposure; varying float vExp; varying vec4 vAE;
  void main(){ vUv = uv; vAE = texture2D(tAE, vec2(0.5));
    vExp = uExposure * clamp(pow(uAe.x / max(vAE.r, 1e-4), uAe.y), uAe.z, uAe.w);
    gl_Position = vec4(position.xy, 0.0, 1.0); }`,ml=(e,t,n={})=>new et({vertexShader:pl,fragmentShader:e,uniforms:t,defines:n,depthTest:!1,depthWrite:!1,toneMapped:!1,blending:0}),hl=`
  varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uStep;
  void main(){
    float s = 0.0;
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
      float l = dot(texture2D(tSrc, vUv + (vec2(float(x), float(y)) - 1.5) * uStep).rgb, vec3(0.2126, 0.7152, 0.0722));
      if (!(l < 1.0e5)) l = 1.0;                                 // NaN / Inf must never reach the adaptation
      s += log2(max(l, 1.0e-4));
    }
    gl_FragColor = vec4(s / 16.0);
  }
`,gl=`
  varying vec2 vUv; ${cl}
  uniform sampler2D tLum, tPrev; uniform vec4 uAd;             // dt, speed toward brighter scene, toward darker scene, reset
  uniform vec4 uSunL; uniform vec4 uLampL[2]; uniform float uAspect;   // sun uv + radius + on; lamp uv + view depth + on
  void main(){
    float s = 0.0, ws = 0.0;
    for (int y = 0; y < 18; y++) for (int x = 0; x < 32; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / vec2(32.0, 18.0);
      float w = 1.0 - 0.65 * smoothstep(0.12, 0.62, length(uv - vec2(0.5, 0.42)));   // centre-weighted, a little below the middle (the road)
      s += texture2D(tLum, uv).r * w; ws += w;
    }
    float target = exp2(s / ws);
    vec4 prev = texture2D(tPrev, vec2(0.5));
    float k = 1.0 - exp(-uAd.x * (target > prev.r ? uAd.y : uAd.z));
    bool fresh = uAd.w > 0.5 || !(prev.r > 0.0) || !(prev.r < 1.0e5);
    float lum = fresh ? target : mix(prev.r, target, k);
    // how much of the sun disc / lamp is unobstructed (drives the lens flare)
    float sv = 1.0;
    if (uSunL.w > 0.5 && uSunL.x > 0.0 && uSunL.x < 1.0 && uSunL.y > 0.0 && uSunL.y < 1.0) {
      sv = 0.0;
      for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; sv += step(0.999999, rawD(uSunL.xy + vec2(cos(a) / uAspect, sin(a)) * uSunL.z * (0.35 + 0.65 * fract(float(i) * 0.618)))); }
      sv /= 8.0;
    }
    vec2 lv = vec2(0.0);
    for (int i = 0; i < 2; i++) if (uLampL[i].w > 0.5) { float v = step(uLampL[i].z - 2.0, linD(rawD(uLampL[i].xy))); if (i == 0) lv.x = v; else lv.y = v; }
    vec3 vis = vec3(sv, lv);
    gl_FragColor = vec4(lum, fresh ? vis : mix(prev.gba, vis, 0.25));
  }
`,_l=`
  uniform mat4 uCamWorld, uPrevVP, uCarInv, uCarToPrev; uniform vec3 uCarBox; uniform vec2 uJitter;
  uniform sampler2D tCarMask; uniform float uMaskOn;
  bool inCar(vec3 wp){ vec3 lp = (uCarInv * vec4(wp, 1.0)).xyz; return abs(lp.x) < uCarBox.x && abs(lp.z) < uCarBox.y && lp.y > 0.05 && lp.y < uCarBox.z; }
  // [mb] the car per pixel: its own silhouette (the merged shadow caster drawn into tCarMask against the scene depth), plus the
  // upper part of its box (glass and cabin are not in the caster; no road reaches 0.45 m above the car's floor). The box alone
  // took in the road round the car: a sharp rectangle in the blur and history dragged with the car.
  float carAt(vec2 uv, vec3 wp){
    vec3 lp = (uCarInv * vec4(wp, 1.0)).xyz;
    bool box = abs(lp.x) < uCarBox.x && abs(lp.z) < uCarBox.y && lp.y > 0.05 && lp.y < uCarBox.z;
    if (!box) return 0.0;
    if (uMaskOn < 0.5) return 1.0;
    return max(texture2D(tCarMask, uv).r, step(0.45, lp.y));
  }
`,vl=`
  varying vec2 vUv; ${cl} ${_l} uniform vec2 uTexel; uniform vec4 uWh[4], uWa[4]; uniform float uMbGain; uniform vec4 uMbShape; uniform vec3 uMbFoe;
  void main(){
    vec2 uv0 = (floor(vUv / uTexel) + 0.5) * uTexel;
    float z = linD(rawD(uv0)); vec2 uvu = uv0 + uJitter;
    vec3 wp = (uCamWorld * vec4(vPos(uvu, z), 1.0)).xyz;
    float car = carAt(vUv, wp);                                   // half-res texel = 2x2 mask pixels: a soft 1-2 px edge
    vec4 pc = uPrevVP * vec4(wp, 1.0);
    vec2 vel = pc.w > 0.0 ? (uvu - (pc.xy / pc.w * 0.5 + 0.5)) * uMbGain : vec2(0.0);
    // [mb] speed blur where the eye feels it: the frame's edges and whatever passes close. uMbShape = (centre weight, near boost,
    // near distance m, aspect): the middle of the frame (the road ahead, where the driver looks) keeps uMbShape.x of its motion,
    // the edges and corners all of it; a surface within a few metres (rails, posts, walls, trees, parked cars) gets up to
    // 1 + uMbShape.y times its own motion, fading out by 4x that distance
    // [gapE] centred on the focus of expansion (where the camera is travelling toward on screen, uMbFoe), not the screen's
    // middle: in a drift the chase camera looks across the car's path, and a screen-centred zone left one side crisp and the
    // other smeared. With no forward travel (uMbFoe.z = 0) the zone sits back in the middle.
    vec2 pe = (uv0 - mix(vec2(0.5), uMbFoe.xy, uMbFoe.z)) * vec2(uMbShape.w, 1.0); float rr = length(pe) / length(vec2(0.5 * uMbShape.w, 0.5));
    float peri = mix(uMbShape.x, 1.0, smoothstep(0.05, 0.55, rr));
    float nearB = 1.0 + uMbShape.y * (1.0 - smoothstep(uMbShape.z, uMbShape.z * 4.0, z));
    // [mb2] the sky and far hills only move by the camera's turn: keep them to a third so a drift swing never smears the sky to mush
    float farK = mix(1.0, 0.35, smoothstep(400.0, 2500.0, z));
    vel *= (1.0 - car) * peri * nearB * farK;
    for (int k = 0; k < 4; k++) {
      if (uWh[k].w <= 0.0) continue;
      vec3 a = uWa[k].xyz, d = wp - uWh[k].xyz; float al = dot(d, a); vec3 rd = d - a * al; float r = length(rd);
      if (abs(al) < 0.2 && r < uWh[k].w) {
        float th = uWa[k].w; vec3 pw = uWh[k].xyz + a * al + rd * cos(th) + cross(a, rd) * sin(th);
        vec4 pp = uPrevVP * (uCarToPrev * vec4(pw, 1.0));
        vel = pp.w > 0.0 ? uvu - (pp.xy / pp.w * 0.5 + 0.5) : vec2(0.0); car = 0.0; break;
      }
    }
    if (!(abs(vel.x) + abs(vel.y) < 4.0)) vel = vec2(0.0);                    // [nan] (pc.w ~ 0 on the car box edge, NaN from a degenerate matrix)
    gl_FragColor = vec4(vel, car, z);
  }
`,yl=`
  varying vec2 vUv; ${cl} ${_l} ${sl}
  uniform sampler2D tCur, tHist, tAH; uniform vec2 uTexel;
  uniform vec4 uTaa;                                           // accumulate weight (burst after a cut, 0 = normal), blend, AO strength, exposure
  vec3 tm(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
  vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1.0e-4); }
  vec3 toY(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
  vec3 fromY(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
  // Catmull-Rom history in 5 bilinear taps: reprojection does not soften the image frame after frame
  vec3 history(vec2 uv){
    vec2 sp = uv / uTexel, tc = floor(sp - 0.5) + 0.5, f = sp - tc;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, t0 = (tc - 1.0) * uTexel, t3 = (tc + 2.0) * uTexel, t12 = (tc + w2 / w12) * uTexel;
    float a = w12.x * w0.y, b = w0.x * w12.y, c = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
    vec3 r = texture2D(tHist, vec2(t12.x, t0.y)).rgb * a + texture2D(tHist, vec2(t0.x, t12.y)).rgb * b + texture2D(tHist, t12).rgb * c
           + texture2D(tHist, vec2(t3.x, t12.y)).rgb * d + texture2D(tHist, vec2(t12.x, t3.y)).rgb * e;
    return san(r / (a + b + c + d + e));                     // [nan] the history is read back finite, whatever it holds
  }
  #ifdef AH_UP
    // [render] joint bilateral upsample of the half-res AO / haze: of the four half-res texels around this pixel, those whose
    // own depth (the full-res depth texel they were computed at) is far from this pixel's depth lose their weight. A plain
    // bilinear fetch blended the foreground's occlusion and the background's in-scatter across every silhouette: a light
    // haze rim round trees, poles and the car against hazy distance, a dark AO rim round them on the road behind.
    uniform vec2 uAhSize;
    vec4 ahTap(vec2 t, vec2 f, vec2 o, float z0, inout float ws){
      vec2 tuv = (t + o + 0.5) / uAhSize;
      float zi = linD(rawD((floor(tuv / uTexel) + 0.5) * uTexel)), r = abs(zi - z0) / (0.02 * z0 + 0.05);
      float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) * (1.0 / (1.0 + 8.0 * r * r) + 1.0e-4);
      ws += w; return texture2D(tAH, tuv) * w;
    }
    vec4 ahAt(vec2 uv){
      vec2 hp = uv * uAhSize - 0.5, t = floor(hp), f = hp - t; float z0 = linD(rawD(uv)), ws = 0.0;
      vec4 a = ahTap(t, f, vec2(0.0, 0.0), z0, ws) + ahTap(t, f, vec2(1.0, 0.0), z0, ws) + ahTap(t, f, vec2(0.0, 1.0), z0, ws) + ahTap(t, f, vec2(1.0, 1.0), z0, ws);
      return a / max(ws, 1.0e-6);
    }
  #else
    vec4 ahAt(vec2 uv){ return texture2D(tAH, uv); }
  #endif
  void main(){
    vec3 cr = texture2D(tCur, vUv).rgb; bool bad0 = badC(cr);
    vec3 c0 = san(cr);
    #ifdef USE_AH
      vec4 ah = ahAt(vUv); ah.rgb = san(ah.rgb); ah.a = ah.a >= 0.0 && ah.a <= 1.0 ? ah.a : 1.0;   // [nan] (NaN fails both tests)
      float aom = mix(1.0, ah.a, uTaa.z * (1.0 - 0.45 * smoothstep(0.35, 1.6, dot(c0, vec3(0.2126, 0.7152, 0.0722)) * uTaa.w)));
    #else
      vec4 ah = vec4(0.0, 0.0, 0.0, 1.0); float aom = 1.0;
    #endif
    #define CUR(o) tm(san(texture2D(tCur, vUv + (o) * uTexel).rgb) * aom + ah.rgb)
    vec3 c = tm(c0 * aom + ah.rgb);
    if (uTaa.x > 0.0) { gl_FragColor = vec4(san(itm(mix(tm(san(texture2D(tHist, vUv).rgb)), c, uTaa.x))), 1.0); return; }
    // neighbourhood statistics of the current frame
    vec3 y0 = toY(c), m1 = y0, m2 = y0 * y0, y;
    y = toY(CUR(vec2(-1.0, 0.0))); m1 += y; m2 += y * y;  y = toY(CUR(vec2(1.0, 0.0))); m1 += y; m2 += y * y;
    y = toY(CUR(vec2(0.0, -1.0))); m1 += y; m2 += y * y;  y = toY(CUR(vec2(0.0, 1.0))); m1 += y; m2 += y * y;
    y = toY(CUR(vec2(-1.0, -1.0))); m1 += y; m2 += y * y; y = toY(CUR(vec2(1.0, -1.0))); m1 += y; m2 += y * y;
    y = toY(CUR(vec2(-1.0, 1.0))); m1 += y; m2 += y * y;  y = toY(CUR(vec2(1.0, 1.0))); m1 += y; m2 += y * y;
    if (bad0) { y0 = (m1 - y0) / 8.0; m1 = m1 - toY(c) + y0; m2 = m2 - toY(c) * toY(c) + y0 * y0; c = fromY(y0); }   // [nan] a bad pixel takes its neighbours' mean
    m1 /= 9.0; vec3 sig = sqrt(max(m2 / 9.0 - m1 * m1, vec3(0.0)));
    // the nearest depth around the pixel decides the motion: silhouettes follow the object in front
    vec2 uvd = vUv; float d = rawD(vUv), dd;
    dd = rawD(vUv + vec2(-uTexel.x, -uTexel.y)); if (dd < d) { d = dd; uvd = vUv + vec2(-uTexel.x, -uTexel.y); }
    dd = rawD(vUv + vec2(uTexel.x, -uTexel.y));  if (dd < d) { d = dd; uvd = vUv + vec2(uTexel.x, -uTexel.y); }
    dd = rawD(vUv + vec2(-uTexel.x, uTexel.y));  if (dd < d) { d = dd; uvd = vUv + vec2(-uTexel.x, uTexel.y); }
    dd = rawD(vUv + vec2(uTexel.x, uTexel.y));   if (dd < d) { d = dd; uvd = vUv + uTexel; }
    vec3 wp = (uCamWorld * vec4(vPos(uvd + uJitter, linD(d)), 1.0)).xyz;
    bool car = carAt(uvd, wp) > 0.5;
    vec4 pc = uPrevVP * (car ? uCarToPrev * vec4(wp, 1.0) : vec4(wp, 1.0));     // the car is reprojected by its own rigid motion
    vec2 mv = (uvd + uJitter) - (pc.xy / pc.w * 0.5 + 0.5), huv = vUv - mv;
    if (!(pc.w > 1.0e-6) || !(huv.x >= 0.0 && huv.y >= 0.0 && huv.x <= 1.0 && huv.y <= 1.0)) { gl_FragColor = vec4(san(itm(c)), 1.0); return; }   // [nan] NaN motion fails these too
    vec3 h = toY(tm(history(huv)));
    // variance clip: history that left the local colour distribution is pulled back (disocclusion, lighting change, smoke)
    // [aa] a wider box where the image is still (sub-pixel crawl, thin highlights and foliage edges settle instead of
    // flickering between two clip results), the tight one where it moves (no ghost trails)
    float still = 1.0 - clamp(length(mv / uTexel) / 6.0, 0.0, 1.0);
    vec3 ext = sig * (1.2 + 0.45 * still) + 1.0e-4, dv = (h - m1) / ext; float ma = max(abs(dv.x), max(abs(dv.y), abs(dv.z)));
    if (ma > 1.0) h = m1 + (h - m1) / ma;
    float w = uTaa.y * (1.0 + 0.45 * clamp(length(mv / uTexel) / 24.0, 0.0, 1.0)) + 0.08 * clamp(ma - 1.0, 0.0, 1.0);   // [aa] keep more history in motion: less shimmer at speed
    gl_FragColor = vec4(san(itm(max(fromY(mix(h, y0, min(w, 0.5))), vec3(0.0)))), 1.0);   // [nan] nothing bad is ever written back
  }
`,bl=`
  varying vec2 vUv; ${cl}
  uniform sampler2D tSrc; uniform vec4 uDof; uniform float uAspect, uPxH, uDofN;     // focus m, CoC scale, max CoC (uv height), pattern seed; taps used (<= DOF_N)
  uniform vec2 uDofBand;                                       // [garage] 1/near, 1/far of the in-focus depth band (both 1/focus: a plane)
  float cocOf(float z){ float iz = 1.0 / z; return min(max(max(iz - uDofBand.x, uDofBand.y - iz), 0.0) * uDof.y, uDof.z); }
  void main(){
    float z0 = linD(rawD(vUv)), c0 = cocOf(z0);
    vec3 s0 = texture2D(tSrc, vUv).rgb, acc = s0; float ws = 1.0;
    if (c0 * uPxH > 0.7) {
      float rot = fract(bayer4(gl_FragCoord.xy) + uDof.w) * 6.2831853;
      for (int i = 0; i < DOF_N; i++) {
        if (float(i) >= uDofN) break;
        float fi = float(i) + 0.5, r = sqrt(fi / uDofN), a = fi * 2.3999632 + rot;
        vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * r * c0;
        float zt = linD(rawD(uv)), ct = cocOf(zt);
        // something nearer and sharper than this pixel (the car in front of a blurred hillside) must not smear into it
        float w = zt > z0 - 0.08 ? 1.0 : smoothstep(r * c0 * 0.55, r * c0, ct);
        vec3 s = texture2D(tSrc, uv).rgb;
        w *= 1.0 + 0.5 * min(dot(s, vec3(0.2126, 0.7152, 0.0722)), 6.0);        // highlights open into discs
        acc += s * w; ws += w;
      }
    }
    gl_FragColor = vec4(acc / ws, 1.0);
  }
`,xl=`
  varying vec2 vUv; ${cl} ${sl}
  uniform sampler2D tSrc, tGeo; uniform vec4 uMb;               // shutter (fraction of the frame), max length (uv), min length (uv), px per uv (height)
  uniform vec4 uShk;                                            // [mb2] crash shake: screen shift (uv), roll (rad), strength 0..1 (the whole view, car included)
  void main(){
    vec4 g0 = texture2D(tGeo, vUv); vec3 c0 = texture2D(tSrc, vUv).rgb;
    vec2 sv = uShk.xy + uShk.z * vec2(-(vUv.y - 0.5), vUv.x - 0.5);
    vec2 v = (g0.b > 0.3 ? vec2(0.0) : g0.rg * uMb.x) + sv; float len = length(v);
    if (!(len < 10.0)) len = 0.0;                                              // [nan] a broken velocity is no motion
    if (len < uMb.z) { gl_FragColor = vec4(c0, 1.0); return; }                 // slow parts of the frame (and the car, unless shaken) stay crisp
    v *= min(1.0, uMb.y / len); len = min(len, uMb.y);
    float fade = smoothstep(uMb.z, uMb.z * 3.0, len);
    float n = clamp(ceil(len * uMb.w / 2.0), 3.0, float(MB_N));   // [mb2] a tap every ~2 px: long streaks stay smooth
    float j = ign(gl_FragCoord.xy) - 0.5, z0 = g0.a;
    vec3 acc = c0; float ws = 1.0;
    for (int i = 0; i < MB_N; i++) {
      if (float(i) >= n) break;
      float t = (float(i) + 0.5 + j) / n - 0.5; vec2 uv = vUv + v * t;
      vec4 g = texture2D(tGeo, uv);
      float w = mix(1.0 - smoothstep(0.1, 0.5, g.b), 1.0, uShk.w) * (1.0 - 0.5 * abs(t) * 2.0 * 0.5);   // never drag the car in; a soft tent (the shutter opens and closes)
      w *= g.a > z0 * 0.7 - 0.3 ? 1.0 : smoothstep(0.0, 0.5, length(g.rg * uMb.x) / max(len, 1e-5));   // a near, slower surface does not smear over a far one
      acc += texture2D(tSrc, uv).rgb * w; ws += w;
    }
    gl_FragColor = vec4(san(mix(c0, acc / ws, fade)), 1.0);
  }
`,Sl=`
  #include <tonemapping_pars_fragment>
  varying vec2 vUv; varying float vExp; varying vec4 vAE;
  uniform sampler2D tScene, tAH, tBloom;
  uniform sampler2D tFx;                                      // [fx] soft particles (src/drift/fx/stage.js), premultiplied, laid over the lit scene
  uniform float uTime, uVignette, uAberration, uGrain, uFlash, uDamage, uRadial, uFade, uAspect;
  uniform vec3 uFlashColor;
  uniform float uBloomStr, uAoStr, uContrast, uSaturation, uLift; uniform int uTone;
  uniform vec3 uShadowTint, uHighTint, uWhite;
  uniform vec2 uSunPos; uniform float uSunVis; uniform vec3 uRayColor; uniform vec4 uFlare;   // flare: sun strength, streak, ghosts, lamp strength
  uniform vec4 uLampF[2]; uniform vec3 uLampFC[2];             // lamp uv (xy), on (w); colour
  uniform int uDebug;                                         // dev: 1 AO, 2 haze, 3 bloom, 4 exposure meter
  uniform vec4 uLook;                                         // [cine] AgX look power, look saturation, vibrance, shadow toe
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  ${sl}
  vec3 sceneAt(vec2 uv){
    vec3 c = san(texture2D(tScene, uv).rgb);                  // [nan] the first post pass without TAA (low tier)
    #ifdef USE_AH
      vec4 ah = texture2D(tAH, uv);
      // occlusion mostly removes ambient: keep it gentle on directly lit, bright pixels
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) * vExp;
      c = c * mix(1.0, ah.a, uAoStr * (1.0 - 0.45 * smoothstep(0.35, 1.6, l))) + ah.rgb;
    #endif
    vec4 fxc = texture2D(tFx, uv); c = c * (1.0 - fxc.a) + fxc.rgb;   // [fx] after AO / haze: neither belongs on smoke
    return c;
  }
  // lateral colour: red / blue shifted along the radius (scene buffer only, the low-frequency AO / haze stay put)
  vec3 fringe(vec3 col, vec2 uv, vec2 off){
    // additive, not a ratio: over a saturated lamp (blue ~ 0) a ratio blew up and turned thin smoke green
    vec3 c0 = texture2D(tScene, uv).rgb; float keep = 1.0 - texture2D(tFx, uv).a;   // [fx] the shift belongs to the scene, not to the particle layer over it
    col.r += (texture2D(tScene, uv + off).r - c0.r) * keep;
    col.b += (texture2D(tScene, uv - off).b - c0.b) * keep;
    return max(col, vec3(0.0));
  }
  // Lens glare: light scattered and reflected inside the lens. Veil and core glow around the source, a faint horizontal
  // streak, and three weak ghosts mirrored through the frame centre. Visibility comes from the depth buffer (vAE.gba).
  vec3 flare(vec2 uv){
    vec3 f = vec3(0.0);
    float sv = uSunVis * vAE.g * uFlare.x;
    if (sv > 0.002) {
      vec2 d = (uv - uSunPos) * vec2(uAspect, 1.0); float r2 = dot(d, d);
      f += uRayColor * sv * (0.05 / (1.0 + r2 * 40.0) + 0.45 * exp(-r2 * 700.0));
      f += uRayColor * vec3(0.7, 0.85, 1.15) * sv * uFlare.y * 0.22 * exp(-abs(d.y) * 110.0) / (1.0 + d.x * d.x * 24.0);
      vec2 ax = vec2(0.5) - uSunPos;
      for (int i = 0; i < 3; i++) {
        float k = i == 0 ? 0.45 : i == 1 ? 1.25 : 1.85, rad = i == 0 ? 0.03 : i == 1 ? 0.075 : 0.045;
        vec3 tint = i == 0 ? vec3(0.5, 1.0, 0.6) : i == 1 ? vec3(1.0, 0.7, 0.4) : vec3(0.5, 0.6, 1.0);
        float gd = length((uv - (vec2(0.5) + ax * k)) * vec2(uAspect, 1.0));
        f += uRayColor * tint * sv * uFlare.z * 0.02 * smoothstep(rad, rad * 0.75, gd) * (0.6 + 0.4 * smoothstep(0.0, rad, gd));
      }
    }
    for (int i = 0; i < 2; i++) {
      float lv = uLampF[i].w * (i == 0 ? vAE.b : vAE.a) * uFlare.w;
      if (lv > 0.002) {
        vec2 d = (uv - uLampF[i].xy) * vec2(uAspect, 1.0);
        f += uLampFC[i] * lv * (0.3 * exp(-dot(d, d) * 2600.0) + 0.1 * exp(-abs(d.y) * 260.0) / (1.0 + d.x * d.x * 90.0));
      }
    }
    return f;
  }
  // [cine] AgX with a look (Wrensch's minimal AgX, linear sRGB in / out): the base curve is flat and grey on its own; the look's
  // power deepens the midtones and its saturation brings back the colour the base curve drains (uLook.x power, uLook.y saturation)
  vec3 agxCurve(vec3 x){ vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
  vec3 agxCine(vec3 v){
    const mat3 M = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
    const mat3 MI = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
    v = clamp(log2(max(M * v, vec3(1e-10))), -12.47393, 4.026069);
    v = clamp(agxCurve((v + 12.47393) / 16.500999), 0.0, 1.0);
    v = pow(v, vec3(uLook.x)); float lp = dot(v, vec3(0.2126, 0.7152, 0.0722));
    v = max(lp + uLook.y * (v - lp), vec3(0.0));
    return pow(max(MI * v, vec3(0.0)), vec3(2.2));
  }
  // Hable / Uncharted 2 curve (kept as a reference operator)
  vec3 hable(vec3 x){ const float A = 0.22, B = 0.30, C = 0.10, D = 0.20, E = 0.01, F = 0.30; return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F; }
  void main(){
    vec2 uv = vUv, c = uv - 0.5;
    float r = length(c * vec2(uAspect, 1.0));
    // (uRadial, the old 8-tap zoom blur, is accepted but ignored here: it stepped visibly; speed now blurs per pixel in the motion pass)
    vec3 col = sceneAt(uv);
    if (uAberration > 0.0005) col = fringe(col, uv, c * uAberration * r);
    col = min(max(col, vec3(0.0)), vec3(6.0e4));
    if (uDebug == 1) col = vec3(texture2D(tAH, uv).a) / vExp * 0.8;
    if (uDebug == 2) col = texture2D(tAH, uv).rgb;
    col *= vExp * uWhite;
    #ifdef USE_BLOOM
      if (uDebug == 3) col = texture2D(tBloom, uv).rgb; else if (uDebug == 0) col += texture2D(tBloom, uv).rgb * uBloomStr;
    #endif
    if (uDebug == 0) col += flare(uv);
    // natural lens falloff (in scene light, before the film curve)
    float vg = r * uVignette; col *= 1.0 / (1.0 + 0.55 * vg * vg * vg * vg + 0.22 * vg * vg);
    if (uTone == 0) col = ACESFilmicToneMapping(col);
    else if (uTone == 1) col = AgXToneMapping(col);
    else if (uTone == 2) col = NeutralToneMapping(col);
    else if (uTone == 4) col = agxCine(col);
    else col = clamp(hable(col * 2.2) / hable(vec3(11.2)), 0.0, 1.0);
    // restrained grade, display-referred
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, uSaturation);
    // [cine] vibrance: dull colours gain, already saturated ones (tail lights, neon, autumn leaves) stay put
    { float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b)); col = max(mix(vec3(l), col, 1.0 + uLook.z * (1.0 - (mx - mn) / max(mx, 1e-4))), vec3(0.0)); }
    // [cine] soft toe: the deepest shadows sink a little (rich, not milky); uLift below keeps them off pure black
    col = col * col / (col + uLook.w) * (1.0 + uLook.w);
    col = 0.18 * pow(max(col, vec3(0.0)) / 0.18, vec3(uContrast));
    col += uShadowTint * (1.0 - smoothstep(0.0, 0.35, l)) + uHighTint * smoothstep(0.4, 1.0, l);
    col = col * (1.0 - uLift) + uLift;
    col = mix(col, vec3(1.0, 0.12, 0.08), uDamage * smoothstep(0.35, 0.95, r) * 0.75);
    col = mix(col, uFlashColor * 1.4, uFlash);
    col *= 1.0 - uFade;
    col = clamp(col, 0.0, 1.0);
    col = mix(pow(col, vec3(0.41666)) * 1.055 - 0.055, col * 12.92, vec3(lessThanEqual(col, vec3(0.0031308))));
    #ifdef FINAL
      float g = hash(uv * 1000.0 + fract(uTime * 7.13)) - 0.5;
      col += g * uGrain * (1.0 - 0.6 * col) + (hash(uv * 811.0 + 0.37) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    #else
      gl_FragColor = vec4(col, dot(col, vec3(0.3, 0.59, 0.11)));          // luma for FXAA
    #endif
  }
`,Cl=`uniform float uTime, uGrain; float ghash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 grain(vec3 col, vec2 uv){ float g = ghash(uv * 1000.0 + fract(uTime * 7.13)) - 0.5; return col + g * uGrain * (1.0 - 0.6 * col) + (ghash(uv * 811.0 + 0.37) - 0.5) / 255.0; }`,wl=nl.fragmentShader.replace(`uniform vec2 resolution;`,`uniform vec2 resolution; `+Cl).replace(`float _SubpixelBlending = 1.0;`,`float _SubpixelBlending = SUBPIX;`).replace(`return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );`,`return Sample( tex2D, uv ).a;`).replace(`gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );`,`gl_FragColor = vec4(grain(ApplyFXAA( tDiffuse, resolution.xy, vUv ).rgb, vUv), 1.0);`),Tl=`
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float uSharp; ${Cl}
  void main(){
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, resolution.y)).rgb, s = texture2D(tDiffuse, vUv - vec2(0.0, resolution.y)).rgb;
    vec3 e = texture2D(tDiffuse, vUv + vec2(resolution.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(resolution.x, 0.0)).rgb;
    vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
    c = clamp(c + (c * 4.0 - n - s - e - w) * uSharp, mn, mx);
    gl_FragColor = vec4(grain(c, vUv), 1.0);
  }
`,El=`
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float uSharp; ${Cl}
  void main(){
    vec2 src = 1.0 / resolution, sp = vUv * src, tc = floor(sp - 0.5) + 0.5, f = sp - tc;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, t0 = (tc - 1.0) * resolution, t3 = (tc + 2.0) * resolution, t12 = (tc + w2 / w12) * resolution;
    float a = w12.x * w0.y, b = w0.x * w12.y, c = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
    vec3 cr = (texture2D(tDiffuse, vec2(t12.x, t0.y)).rgb * a + texture2D(tDiffuse, vec2(t0.x, t12.y)).rgb * b + texture2D(tDiffuse, t12).rgb * c
             + texture2D(tDiffuse, vec2(t3.x, t12.y)).rgb * d + texture2D(tDiffuse, vec2(t12.x, t3.y)).rgb * e) / (a + b + c + d + e);
    ivec2 i0 = ivec2(tc - 0.5); ivec2 mx = textureSize(tDiffuse, 0) - 1;
    vec3 p00 = texelFetch(tDiffuse, clamp(i0, ivec2(0), mx), 0).rgb, p10 = texelFetch(tDiffuse, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).rgb;
    vec3 p01 = texelFetch(tDiffuse, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).rgb, p11 = texelFetch(tDiffuse, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).rgb;
    vec3 lo = min(min(p00, p10), min(p01, p11)), hi = max(max(p00, p10), max(p01, p11));
    vec3 col = clamp(cr, lo, hi);
    col = clamp(col + (col - (p00 + p10 + p01 + p11) * 0.25) * uSharp * 2.0, lo, hi);
    gl_FragColor = vec4(grain(col, vUv), 1.0);
  }
`,Dl=typeof location<`u`?+(new URLSearchParams(location.search).get(`gpuload`)||0):0,Ol=`
  varying vec2 vUv; uniform sampler2D tSrc;
  void main(){ vec3 a = vec3(0.0); vec2 uv = vUv; for (int i = 0; i < 48; i++) { vec3 s = texture2D(tSrc, uv).rgb; a += s; uv = fract(uv + s.rg * 0.37 + 0.011); } gl_FragColor = vec4(a / 48.0, 1.0); }
`,kl=[[.5,.3333],[.25,.6667],[.75,.1111],[.125,.4444],[.625,.7778],[.375,.2222],[.875,.5556],[.0625,.8889]],Al=new v,jl=new v,Ml=new E,Nl=new z,Pl=new ft,Fl=new ft,Il=new v,Ll=new v,Rl=new v,zl=new We,Bl=new v,Vl=class{constructor(e){this.r=e,this.gl=e.gl,this.quad=new Lc(null),this.frame=0,this.lamps=[],this.atmos=null,this.scale=1,this.cw=1,this.ch=1,this.look={exposure:1,tone:ol.agx,ao:1,aoPower:1.6,aoRadius:1.1,aoDist:70,haze:1,hazeIso:.12,hazeFar:2600,shaftFar:320,rays:0,rayAir:120,halo:0,haloFall:.06,haloBeam:0,bloom:[.1,.6,1],bloomClamp:12,bloomKnee:.5,hazeNoise:0,hazeNoiseScale:22,hazeWind:null,ae:0,aeRef:.2,aeMin:.6,aeMax:2.2,aeUp:2.2,aeDown:1,flare:.6,flareStreak:.6,flareGhosts:1,flareLamps:.5,shutter:1/90,sharpen:.06},this.view={menu:!1,showroom:!1,photo:null},this.car={cur:new z,prev:new z,inv:new z,toPrev:new z,box:new v,pos:new v,on:!1,fresh:!0},this.prevVP=new z,this.prevPos=new v,this.prevDir=new v,this.prevFov=0,this.havePrev=!1,this.histValid=!1,this.jit=0,this.dofA=0,this.gpuMs=0,this.autoTimer=!1,this._fq=[];let t={value:null};this.fx={tScene:{value:null},tAH:{value:null},tBloom:{value:null},tAE:{value:null},uTime:{value:0},uVignette:{value:.9},uAberration:{value:0},uGrain:{value:.022},uFlash:{value:0},uFlashColor:{value:new U(.6,.95,1)},uDamage:{value:0},uRadial:{value:0},uFade:{value:0},uAspect:{value:1},uSunPos:{value:new H(.5,.5)},uSunVis:{value:0},uRayColor:{value:new U(1,.85,.6)},uRayStr:{value:0},uRayThr:{value:3},uExposure:{value:1},uAe:{value:new E(.2,0,1,1)},uBloomStr:{value:.1},uAoStr:{value:1},uTone:{value:ol.agx},uWhite:{value:new U(1,1,1)},uFlare:{value:new E(.6,.6,1,.5)},uLampF:{value:[new E,new E]},uLampFC:{value:[new U(0,0,0),new U(0,0,0)]},uDebug:{value:0},uLook:{value:new E(1,1,0,0)},uContrast:{value:1},uSaturation:{value:1},uLift:{value:0},uShadowTint:{value:new U(0,0,0)},uHighTint:{value:new U(0,0,0)}},this.grade=this.fx;let n={value:new E(1,1,.1,1e3)};this.uDepth=t,this.uProj=n;let r={value:new z},i={value:this.prevVP},a={value:new H},o={value:new H},s={uCamWorld:r,uPrevVP:i,uCarInv:{value:this.car.inv},uCarToPrev:{value:this.car.toPrev},uCarBox:{value:this.car.box},uJitter:a,tCarMask:{value:null},uMaskOn:{value:0}};this.carMaskU=s,this.uJitter=a,this.uTexel=o,this.ahU={tDepth:t,uProj:n,uTexel:o,uCamWorld:r,uCamPos:{value:new v},uHalo:{value:new E(.06,0,0,0)},uAo:{value:new E(1.1,1,70,0)},uHazeCol:{value:new U(1,.8,.6)},uHaze:{value:new E(1,.12,2600,0)},uLamp:{value:Array.from({length:8},()=>new E)},uLampCol:{value:Array.from({length:8},()=>new U(0,0,0))},uAtSunDir:{value:new v(0,1,0)},uAtFog:{value:new E},uAtFog2:{value:new E},tSunSh:{value:null},uSunShMat:{value:new z},uSunShOn:{value:0},uRay:{value:new E(.5,.5,0,80)},uHzN:{value:new E(0,.05,0,0)},uAoSun:{value:.7},uCs:{value:new E(.6,.35,40,1)},uAoCarInv:{value:this.car.inv},uAoCarBox:{value:this.car.box},tCarMask:s.tCarMask,uMaskOn:s.uMaskOn},this.hzWind=[0,0],this.sun=null,this.blurU={tDepth:t,uProj:n,tSrc:{value:null},uDir:{value:new H}},this.mBlur=il(ul,this.blurU);let c={tAE:this.fx.tAE,uAe:this.fx.uAe,uExposure:this.fx.uExposure};this.downU={tSrc:{value:null},uTexel:{value:new H},uBloom:{value:new E(1,.5,12,1)},...c},this.mPre=ml(dl,this.downU,{PREFILTER:1}),this.mDown=ml(dl,this.downU),this.upU={tSrc:{value:null},tCur:{value:null},uTexel:{value:new H},uScatter:{value:.6}},this.mUp=il(fl,this.upU),this.mComp=ml(Sl,this.fx),this.prevVPmb=new z,this.prevQ=new ft,this.prevProj=new z,this.geoU={tDepth:t,uProj:n,uTexel:o,...s,uPrevVP:{value:this.prevVPmb},uWh:{value:Array.from({length:4},()=>new E)},uWa:{value:Array.from({length:4},()=>new E)},uMbGain:{value:1},uMbShape:{value:new E(.3,.6,4,16/9)},uMbFoe:{value:new v(.5,.5,0)}},this.carSpeed=0,this.shake=0,this.mGeo=il(vl,this.geoU),this.taaU={tDepth:t,uProj:n,uTexel:o,tCur:{value:null},tHist:{value:null},tAH:this.fx.tAH,uTaa:{value:new E(0,.1,1,1)},uAhSize:{value:new H(1,1)},...s},this.mTaa=il(yl,this.taaU),this.dofU={tDepth:t,uProj:n,tSrc:{value:null},uDof:{value:new E(8,0,.02,0)},uAspect:this.fx.uAspect,uPxH:{value:1080},uDofN:{value:16},uDofBand:{value:new H(1/8,1/8)}},this.mDof=il(bl,this.dofU,{DOF_N:24}),this.mbU={tDepth:t,uProj:n,tSrc:{value:null},tGeo:{value:null},uShk:{value:new E},uMb:{value:new E(.6,.04,.001,0)}},this.mMb=il(xl,this.mbU,{MB_N:8}),this.lumU={tSrc:{value:null},uStep:{value:new H(1/128,1/72)}},this.mLum=il(hl,this.lumU),this.adU={tDepth:t,uProj:n,tLum:{value:null},tPrev:{value:null},uAd:{value:new E(.016,2.2,1,1)},uSunL:{value:new E(.5,.5,.012,0)},uLampL:{value:[new E,new E]},uAspect:this.fx.uAspect},this.mAdapt=il(gl,this.adU),this.fxaaU={tDiffuse:{value:null},resolution:{value:new H},uTime:this.fx.uTime,uGrain:this.fx.uGrain,uSharp:{value:.22}},this.mFxaa=new et({vertexShader:rl,fragmentShader:wl,uniforms:this.fxaaU,defines:{SUBPIX:`0.6`},depthTest:!1,depthWrite:!1,toneMapped:!1,blending:0}),this.mSharp=il(Tl,this.fxaaU),this.mUpscale=il(El,this.fxaaU),this.mAH=null,this.targets=null,this.cfg=null,this.timing=null,this.fx.tFx=this.downU.tFx={value:al},this.fxPass=null;let l=(e={})=>new Wt(1,1,{type:Je,format:st,minFilter:Ce,magFilter:Ce,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1,...e});this.aeT=[l(),l()],this.aeI=0,this.aeFresh=!0,this.lumT=new Wt(32,18,{type:Je,format:st,minFilter:Ce,magFilter:Ce,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1}),this.fx.tAE.value=this.aeT[0].texture}setAtmosphere(e,t){this.atmos=e,this.atmosGlsl=t,this.cfg=null}setLamps(e){this.lamps=e||[]}setSun(e){this.sun=e||null}setBloom(e,t,n){let r=this.look.bloom;r[0]=e,t!==void 0&&(r[1]=t),n!==void 0&&(r[2]=n)}setCarMask(e){let t=this.maskScene||(this.maskScene=new St);this.maskMat||(this.maskMat=new et({uniforms:{tDepth:this.uDepth,uProj:this.uProj,uRes:{value:new H(1,1)}},depthTest:!1,depthWrite:!1,side:2,vertexShader:`varying float vZ; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,fragmentShader:`varying float vZ; uniform vec2 uRes; ${cl} void main(){ if (vZ > linD(rawD(gl_FragCoord.xy / uRes)) + 0.12) discard; gl_FragColor = vec4(1.0); }`})),t.clear(),this.maskMeshes=[];for(let n of e||[]){let e=new V(n.geometry,this.maskMat);e.matrixAutoUpdate=!1,e.matrixWorldAutoUpdate=!1,e.frustumCulled=!1,t.add(e),this.maskMeshes.push([n,e])}}drawCarMask(e){let t=this.targets,n=this.carMaskU,r=this.gl;if(!t||!t.mask){n.uMaskOn.value=0;return}let i=this.maskMeshes||[],a=this.car.on&&i.length>0;if(n.uMaskOn.value=+!!a,n.tCarMask.value=t.mask.texture,!a)return;let o=!1;for(let[e,t]of i)t.visible=e.visible!==!1&&!!e.parent,t.visible&&(t.matrixWorld.copy(e.matrixWorld),o=!0);if(!o){n.uMaskOn.value=0;return}let s=r.autoClear,c=r.getClearAlpha(),l=e.layers.mask;this.maskMat.uniforms.uRes.value.set(t.w,t.h),r.getClearColor(this._mcc||(this._mcc=new U)),r.setClearColor(0,0),r.autoClear=!0,e.layers.enableAll(),r.setRenderTarget(t.mask),r.render(this.maskScene,e),e.layers.mask=l,r.setClearColor(this._mcc,c),r.autoClear=s,r.setRenderTarget(t.scene)}setCar(e,t){let n=this.car;if(!e||!e.elements.every(Number.isFinite)||Math.abs(e.determinant())<1e-9){n.on=!1,n.fresh=!0,n.box.set(0,0,0);return}n.cur.copy(e),n.pos.setFromMatrixPosition(e),(!n.on||n.fresh)&&(n.prev.copy(e),n.fresh=!1),n.on=!0;let r=t||{};n.box.set((r.width||1.9)/2+.22,(r.length||4.6)/2+.3,(r.height||1.35)+.25)}setView(e){Object.assign(this.view,e)}setWheels(e,t,n){let r=this.geoU.uWh.value,i=this.geoU.uWa.value;for(let a=0;a<4;a++){let o=e&&e[a];if(!o||!o.parent||!t||!(n>0)){r[a].w=0;continue}o.userData.mbR||(zl.setFromObject(o).getSize(Bl),o.userData.mbR=Math.max(.2,Bl.y/2)*1.02),o.getWorldPosition(Il),r[a].set(Il.x,Il.y,Il.z,o.userData.mbR),Il.setFromMatrixColumn(o.parent.matrixWorld,0).normalize();let s=Math.max(-1.15,Math.min(1.15,(t[a]||0)*n*1.6));i[a].set(Il.x,Il.y,Il.z,s)}}readMeter(){let e=new Uint16Array(4),t=this.look;this.gl.readRenderTargetPixels(this.aeT[this.aeI],0,0,1,1,e);let n=Array.from(e,e=>_.fromHalfFloat(e));return{lum:+n[0].toFixed(4),sun:+n[1].toFixed(2),lampA:+n[2].toFixed(2),lampB:+n[3].toFixed(2),exposure:+(t.exposure*Math.min(t.aeMax,Math.max(t.aeMin,(t.aeRef/Math.max(n[0],1e-4))**+t.ae))).toFixed(3)}}resetHistory(){this.histValid=!1,this.aeFresh=!0,this.car.fresh=!0}setScale(e){if(e=Math.min(1,Math.max(.5,Math.round(e*20)/20)),e===this.scale)return;this.scale=e;let t=Math.max(1,Math.round(this.cw*e)),n=Math.max(1,Math.round(this.ch*e)),r=this.targets;this.w=t,this.h=n,r&&this.taaOn&&this.histValid&&(this.carry=r.hist[this.hi]);let i=this.spare;this.spare=r,this.targets=null,i&&i.w===t&&i.h===n?(this.targets=i,this.bindSet()):i&&(this.carry&&i.hist.includes(this.carry)&&(this.carry=null),this.freeSet(i)),this.softReset=!0}configure(){let e=this.r.q,t=e.photo||{},n=!!t.taa,r=n?0:t.msaa|0,i=[r,t.ao|0,t.haze|0,t.rays|0,!!t.fxaa,n,t.mb|0,t.dof|0,!!e.bloom,t.bloomMips|0,!!this.atmos,t.packed!==!1,!!t.ahUp,!!t.aoSun,t.contact|0].join();if(this.cfg===i)return!1;this.cfg=i,this.P=t,this.taaOn=n,this.msaa=r;let a=this.atmos;if(a)for(let e of[`uAtSunDir`,`uAtSunCol`,`uAtFogCol`,`uAtFog`,`uAtFog2`,`uAtMist`,`uAtMistCol`,`tAtSky`,`uAtSky`,`tAtShadow`,`uAtMap`,`uAtShadow`])a.uniforms[e]&&(this.ahU[e]=a.uniforms[e]);this.mAH&&this.mAH.dispose(),this.useAH=(t.ao|0)>0||(t.haze|0)>0;let o={AO_N:t.ao|0,HZ_N:a?t.haze|0:0,RAY_N:a&&(t.haze|0)>0?t.rays|0:0};if(a&&(t.haze|0)>0&&(o.HALOS=1),a&&(t.haze|0)>0&&a.uniforms.uAtMist&&(o.HZ_MIST=1),a&&(t.haze|0)>=8&&(o.HZ_NOISE=1),a&&(t.haze|0)>=3&&a.uniforms.tAtFar){o.SHAFTS=1;for(let e of[`tAtFar`,`uAtFarMat`,`uAtFar`])this.ahU[e]=a.uniforms[e]}o.SHAFTS&&o.AO_N>0&&t.aoSun?(o.AO_SUN=1,o.CS_N=t.contact|0):o.CS_N=0,this.mAH=il(ll(a?this.atmosGlsl:null),this.ahU,o);let s={};return this.useAH&&!n&&(s.USE_AH=1),e.bloom&&(s.USE_BLOOM=1),!t.fxaa&&!n&&(s.FINAL=1),this.mComp.defines=s,this.mComp.needsUpdate=!0,this.mTaa.defines=this.useAH?t.ahUp?{USE_AH:1,AH_UP:1}:{USE_AH:1}:{},this.mTaa.needsUpdate=!0,this.mDof.defines={DOF_N:Math.max(8,t.dof|0)},this.mDof.needsUpdate=!0,this.mMb.defines={MB_N:Math.max(4,t.mb|0)},this.mMb.needsUpdate=!0,this.mFxaa.defines.SUBPIX=r?`0.35`:`0.75`,this.mFxaa.needsUpdate=!0,this.disposeTargets(),!0}freeSet(e){for(let t of[e.scene,e.ah,e.ah2,e.ldr,e.geo,e.lens,e.mask,...e.hist||[],...e.down,...e.up])t&&t.dispose();e.scene&&e.scene.depthTexture&&e.scene.depthTexture.dispose()}disposeTargets(){this.targets&&this.freeSet(this.targets),this.spare&&(this.freeSet(this.spare),this.spare=null),this.targets=null,this.histValid=!1,this.carry=null}setSize(e,t){e===this.cw&&t===this.ch&&this.targets||(this.cw=e,this.ch=t,this.w=Math.max(1,Math.round(e*this.scale)),this.h=Math.max(1,Math.round(t*this.scale)),this.disposeTargets())}build(){let{w:e,h:t,P:n}=this,r=this.r.q,i=(e,t,n={})=>new Wt(Math.max(1,e),Math.max(1,t),{type:Je,format:st,minFilter:pe,magFilter:pe,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1,...n}),a=new Ut(e,t);a.minFilter=a.magFilter=Ce;let o=this.targets={down:[],up:[],hist:[]},s=n.packed===!1?{}:{format:te,type:p};o.scene=i(e,t,{depthBuffer:!0,depthTexture:a,samples:this.msaa,...s});let c=Math.ceil(e/2),l=Math.ceil(t/2);if(this.useAH&&(o.ah=i(c,l),o.ah2=i(c,l)),this.taaOn&&(o.hist=[i(e,t),i(e,t)]),(n.mb|0)>0&&(o.geo=i(c,l)),(this.taaOn||(n.mb|0)>0||this.useAH)&&(o.mask=new Wt(e,t,{type:h,minFilter:pe,magFilter:pe,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1})),((n.mb|0)>0||(n.dof|0)>0)&&(o.lens=i(e,t)),r.bloom){let e=Math.max(2,Math.min(n.bloomMips||6,Math.floor(Math.log2(Math.min(c,l)))-1));for(let t=0,n=c,r=l;t<e;t++,n=Math.ceil(n/2),r=Math.ceil(r/2))o.down.push(i(n,r)),t<e-1&&o.up.push(i(n,r))}(n.fxaa||this.taaOn)&&(o.ldr=new Wt(e,t,{type:h,minFilter:pe,magFilter:pe,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1})),o.w=e,o.h=t,this.bindSet()}bindSet(){let e=this.targets,t=e.w,n=e.h;if(this.uDepth.value=e.scene.depthTexture,this.uTexel.value.set(1/t,1/n),this.fxaaU.resolution.value.set(1/t,1/n),this.dofU.uPxH.value=n,e.ah&&this.taaU.uAhSize.value.set(e.ah.width,e.ah.height),this.histValid=!1,this.hi=0,this.carry&&e.hist.length){this.mCopy||(this.mCopy=il(`varying vec2 vUv; uniform sampler2D tSrc; void main(){ gl_FragColor = texture2D(tSrc, vUv); }`,{tSrc:{value:null}}));let t=this.gl.getRenderTarget();this.mCopy.uniforms.tSrc.value=this.carry.texture,this.pass(this.mCopy,e.hist[0]),this.gl.setRenderTarget(t),this.histValid=!0}this.carry=null}pass(e,t){let n=this.gl;this.quad.material=e,n.setRenderTarget(t),this.quad.render(n)}mark(e){let t=this.timing;if(!t)return;let n=this.gl.getContext();if(t.open&&n.endQuery(t.ext.TIME_ELAPSED_EXT),t.open=!1,e===null)return;let r=n.createQuery();n.beginQuery(t.ext.TIME_ELAPSED_EXT,r),t.open=!0,t.queries.push([e,r])}profile(e){let t=this.gl.getContext();if(e){let e=t.getExtension(`EXT_disjoint_timer_query_webgl2`);return this.timing=e?{ext:e,queries:[],open:!1,frames:0}:null,!!e}let n=this.timing;return this.timing=null,n?(t.flush(),new Promise(e=>{let r={},i=0,a=()=>{for(let e=n.queries.length-1;e>=0;e--){let[i,a]=n.queries[e];t.getQueryParameter(a,t.QUERY_RESULT_AVAILABLE)&&(r[i]=(r[i]||0)+t.getQueryParameter(a,t.QUERY_RESULT)/1e6,t.deleteQuery(a),n.queries.splice(e,1))}if(n.queries.length&&i++<60)setTimeout(a,30);else{for(let e in r)r[e]=+(r[e]/Math.max(1,n.frames)).toFixed(2);e(r)}};a()})):Promise.resolve(null)}occPrepass(e,t){let n=this.gl,r=this.occ||(this.occ={mat:new y({colorWrite:!1,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:4}),layer:29});for(let e of this.occluders)e.layers.enable(r.layer);let i=t.layers.mask,a=e.overrideMaterial,o=e.background,s=n.shadowMap.autoUpdate,c=e.onAfterRender;n.clear(!0,!0,!1),t.layers.set(r.layer),e.overrideMaterial=r.mat,e.background=null,n.shadowMap.autoUpdate=!1,e.onAfterRender=()=>{},n.autoClear=!1;try{n.render(e,t)}finally{t.layers.mask=i,e.overrideMaterial=a,e.background=o,n.shadowMap.autoUpdate=s,e.onAfterRender=c}}frameTimer(e){if(!this.autoTimer||this.timing)return;let t=this.gl.getContext(),n=this._ext===void 0?this._ext=t.getExtension(`EXT_disjoint_timer_query_webgl2`):this._ext;if(n){if(e){if(this._q)return;for(let e=this._fq.length-1;e>=0;e--){let r=this._fq[e];if(t.getQueryParameter(r,t.QUERY_RESULT_AVAILABLE)){let i=t.getQueryParameter(r,t.QUERY_RESULT)/1e6;t.getParameter(n.GPU_DISJOINT_EXT)||(this.gpuMs=this.gpuMs?this.gpuMs*.9+i*.1:i),t.deleteQuery(r),this._fq.splice(e,1)}}this._fq.length<6?(this._q=t.createQuery(),t.beginQuery(n.TIME_ELAPSED_EXT,this._q)):this._q=null}else this._q&&(t.endQuery(n.TIME_ELAPSED_EXT),this._fq.push(this._q),this._q=null)}}calibSet(){if(!this._cal){let e=new Uint8Array(16384),t=12345;for(let n=0;n<e.length;n++)t=t*0x41c64e6d+12345&0x7fffffff,e[n]=t>>16&255;let n=new oe(e,64,64);n.wrapS=n.wrapT=k,n.magFilter=n.minFilter=pe,n.needsUpdate=!0,this._cal={rt:new Wt(1024,1024,{depthBuffer:!1}),mat:il(Ol,{tSrc:{value:n}})}}return this._cal}gpuLoad(){let e=+(typeof window<`u`&&window.__gpuload!==void 0?window.__gpuload:Dl)||0;if(e<=0)return;let t=this.calibSet(),n=this.w|0,r=this.h|0;t.load?(t.load.width!==n||t.load.height!==r)&&t.load.setSize(n,r):t.load=new Wt(n,r,{depthBuffer:!1});for(let n=0;n<e;n++)this.pass(t.mat,t.load)}async calibrate(e=6){let t=this.gl,n=t.getContext(),r=n.getExtension(`EXT_disjoint_timer_query_webgl2`);if(!r||this.timing)return null;this.calibSet();let i=this.autoTimer;this.autoTimer=!1;let a=t.getRenderTarget(),o=[];this.pass(this._cal.mat,this._cal.rt);for(let t=0;t<e;t++){let e=n.createQuery();n.beginQuery(r.TIME_ELAPSED_EXT,e),this.pass(this._cal.mat,this._cal.rt),n.endQuery(r.TIME_ELAPSED_EXT),o.push(e)}t.setRenderTarget(a),n.flush();let s=[];for(let e=0;e<60&&o.length;e++){await new Promise(e=>setTimeout(e,25));for(let e=o.length-1;e>=0;e--)n.getQueryParameter(o[e],n.QUERY_RESULT_AVAILABLE)&&(s.push(n.getQueryParameter(o[e],n.QUERY_RESULT)/1e6),n.deleteQuery(o[e]),o.splice(e,1))}return this.autoTimer=i,s.sort((e,t)=>e-t),s.length?+s[s.length>>1].toFixed(3):null}render(e,t){let n=this.r,r=this.gl,i=n.worldCamera,o=n.worldScene;if(!i||!o)return;this.configure(),this.targets||this.build();let s=this.targets,c=this.look,l=n.q,u=this.fx,d=this.P,f=this.taaOn,p=this.atmos,m=this.car;this.frame++,this._q||this.frameTimer(!0),this.timing&&(this.timing.frames++,this.mark(`scene`)),p&&(p.uniforms.uAtFog2.value.w=+((d.haze|0)>0&&c.haze>0)),i.updateMatrixWorld();let h=Al.setFromMatrixPosition(i.matrixWorld),g=i.getWorldDirection(jl),_=!this.havePrev||f&&!this.histValid;if(this.havePrev){let e=this.prevStep||(this.prevStep=new v),t=Ml.set(h.x-this.prevPos.x-e.x,h.y-this.prevPos.y-e.y,h.z-this.prevPos.z-e.z,0);(Math.hypot(t.x,t.y,t.z)>.9+1.5*e.length()||g.dot(this.prevDir)<.92||Math.abs(i.fov-this.prevFov)>8)&&(_=!0),e.set(h.x-this.prevPos.x,h.y-this.prevPos.y,h.z-this.prevPos.z),_&&e.set(0,0,0)}_&&(this.aeFresh=!0,this.havePrev||this.prevVP.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse));let y=Math.tan(a.degToRad(i.fov)*.5)/(i.zoom||1);if(this.uProj.value.set(y*i.aspect,y,i.near,i.far),this.ahU.uCamWorld.value.copy(i.matrixWorld),this.ahU.uCamPos.value.copy(h),m.on?(m.inv.copy(m.cur).invert(),m.toPrev.multiplyMatrices(m.prev,m.inv)):(m.inv.identity(),m.toPrev.identity()),m.on&&e>0){let t=Ll.setFromMatrixPosition(m.cur).distanceTo(Il.setFromMatrixPosition(m.prev))/e;this.carSpeed+=((t<120?t:this.carSpeed)-this.carSpeed)*Math.min(1,e*8)}let b=this.view,x=(d.dof|0)>0&&s.lens&&(b.photo||b.menu)&&m.on;this.dofA+=((x?b.photo?b.photo.aperture??.09:b.showroom?.018:.03:0)-this.dofA)*(_?1:Math.min(1,e*4));let S=this.dofA>.002&&s.lens;if(S){let e=b.photo&&b.photo.focus||Math.max(1.5,h.distanceTo(Ml.set(m.pos.x,m.pos.y+.6,m.pos.z,0)));this.dofU.uDof.value.set(e,this.dofA/(2*y),.028,f?this.frame%16/16:0);{let t=b.showroom&&!b.photo?2.8:0;this.dofU.uDofBand.value.set(1/Math.max(.3,e-t),1/(e+t))}this.dofU.uDofN.value=Math.max(8,Math.min(d.dof|0,b.photo?64:16))}let C=r.autoClear,w=r.shadowMap.autoUpdate,T=i.projectionMatrix.elements,E=T[8],D=T[9],O=f&&_&&!this.softReset?Math.max(1,d.taaBurst??1):1;this.softReset=!1;let k=s.scene;for(let t=0;t<O;t++){if(f){this.jit=(this.jit+1)%kl.length;let e=kl[this.jit];T[8]=E+(e[0]-.5)*2/this.w,T[9]=D+(e[1]-.5)*2/this.h,this.uJitter.value.set((e[0]-.5)/this.w,(e[1]-.5)/this.h)}else this.uJitter.value.set(0,0);if(t>0&&(r.shadowMap.autoUpdate=!1),r.setRenderTarget(s.scene),r.autoClear=!0,this.occluders&&this.occluders.length&&(this.occPrepass(o,i),r.autoClear=!1),r.render(o,i),this.drawCarMask(i),n.overlayEnabled&&(r.autoClear=!1,r.clearDepth(),r.render(n.overlayScene,n.overlayCamera)),r.autoClear=!1,T[8]=E,T[9]=D,t===O-1&&(this.fxPass?(this.mark(`fx`),u.tFx.value=this.fxPass.render(r,i,this)||al):u.tFx.value=al),this.mark(`aoHaze`),this.useAH&&t===0){let t=this.ahU;t.uAo.value.set(c.aoRadius,c.aoPower,c.aoDist,f&&!_?this.frame%64:0),t.uAoSun.value=c.aoSun??.7;let n=!!p&&(d.haze|0)>0;n&&t.uHazeCol.value.copy(p.uniforms.uAtSunCol.value).multiplyScalar(p.uniforms.uAtFog2.value.z),t.uHaze.value.set(n?c.haze:0,c.hazeIso,c.hazeFar,n?c.halo:0),t.uHalo.value.x=c.haloFall,t.uHalo.value.y=c.haloBeam,t.uHalo.value.z=c.shaftFar,t.uHalo.value.w=1-Math.min(1,Math.max(0,c.hazeSky??1));{let n=c.hazeWind||[1.4,.5],r=Math.min(e||0,.1);this.hzWind[0]+=n[0]*r,this.hzWind[1]+=n[1]*r,t.uHzN.value.set(c.hazeNoise||0,1/Math.max(c.hazeNoiseScale||22,1),this.hzWind[0],this.hzWind[1])}{let e=t.uRay.value;if(e.z=0,n&&c.rays>0&&(d.rays|0)>0){let t=p.uniforms.uAtSunDir.value;if(Ml.set(h.x+t.x*5e3,h.y+t.y*5e3,h.z+t.z*5e3,1).applyMatrix4(Nl.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse)),Ml.w>0&&t.y>-.02){let n=Ml.x/Ml.w*.5+.5,r=Ml.y/Ml.w*.5+.5,i=Math.max(0,Math.abs(n-.5)-.5,Math.abs(r-.5)-.5);e.set(n,r,c.rays*Math.max(0,1-i/.6)*Math.min(1,(t.y+.02)/.06),c.rayAir)}}}this.pickLamps(h,n);{let e=this.sun&&this.sun.castShadow&&this.sun.shadow.map?this.sun.shadow:null;t.tSunSh.value=e?e.map.depthTexture:null,t.uSunShOn.value=+!!e,e&&t.uSunShMat.value.copy(e.matrix)}this.pass(this.mAH,s.ah);let r=this.blurU;r.tSrc.value=s.ah.texture,r.uDir.value.set(1/s.ah.width,0),this.pass(this.mBlur,s.ah2),r.tSrc.value=s.ah2.texture,r.uDir.value.set(0,1/s.ah.height),this.pass(this.mBlur,s.ah),u.tAH.value=s.ah.texture,u.uAoStr.value=c.ao}let a=s.scene;if(S&&(this.mark(`lens`),this.dofU.tSrc.value=s.scene.texture,this.pass(this.mDof,s.lens),a=s.lens),f){this.mark(`taa`);let e=this.taaU,n=s.hist[this.hi],r=s.hist[1-this.hi];e.tCur.value=a.texture,e.tHist.value=n.texture,e.uTaa.value.set(_?1/(t+1):0,d.taaBlend??.1,c.ao,c.exposure),this.pass(this.mTaa,r),this.hi=1-this.hi,k=r}else k=a}r.shadowMap.autoUpdate=w,this.histValid=f,this.mark(`expose`),this.lumU.tSrc.value=k.texture,this.pass(this.mLum,this.lumT);{let t=this.adU,n=this.aeT[this.aeI],r=this.aeT[1-this.aeI];t.tLum.value=this.lumT.texture,t.tPrev.value=n.texture,t.uAd.value.set(e||.016,c.aeUp,c.aeDown,+!!this.aeFresh),t.uSunL.value.set(u.uSunPos.value.x,u.uSunPos.value.y,.012,+(c.flare>0)),this.flareLamps(i,h),this.pass(this.mAdapt,r),this.aeI=1-this.aeI,u.tAE.value=r.texture,this.aeFresh=!1,u.uExposure.value=c.exposure,u.uAe.value.set(c.aeRef,c.ae,c.aeMin,c.aeMax),u.uFlare.value.set(c.flare,c.flareStreak,c.flareGhosts,c.flareLamps)}let A=k,j=Math.min(1,(c.shutter||0)/Math.max(e||.016,.001)),M=this.carSpeed*3.6>(c.mbMinKmh??30)||(this.shake||0)>.01;if(s.geo&&M&&!S&&!_&&!b.menu&&!b.showroom&&!b.photo&&j>.01&&this.havePrev){this.mark(`lens`);{let e=c.mbRot??.45;i.matrixWorld.decompose(Ll,Fl,Rl),Pl.copy(this.prevQ).slerp(Fl,1-e),Nl.compose(this.prevPos,Pl,Rl.set(1,1,1)),Nl.invert(),this.prevVPmb.multiplyMatrices(this.prevProj,Nl)}this.pass(this.mGeo,s.geo);{let e=this.carSpeed*3.6,t=(t,n)=>{let r=Math.min(1,Math.max(0,(e-t)/(n-t)));return r*r*(3-2*r)};this.geoU.uMbGain.value=(c.mbSpeedGain===!1?1:t(30,150)+.6*t(150,280))*(c.mbStrength??4)*(d.mbScale??1)}{let e=this.geoU.uMbFoe.value;Ll.setFromMatrixPosition(i.matrixWorld);let t=Ll.x-this.prevPos.x,n=Ll.y-this.prevPos.y,r=Ll.z-this.prevPos.z,a=Math.hypot(t,n,r),o=0;a>.001&&(Rl.set(Ll.x+t/a*200,Ll.y+n/a*200,Ll.z+r/a*200).project(i),Rl.z<1&&(e.x+=(Math.min(1.3,Math.max(-.3,Rl.x*.5+.5))-e.x)*.25,e.y+=(Math.min(1.3,Math.max(-.3,Rl.y*.5+.5))-e.y)*.25,o=1)),e.z+=(o-e.z)*.15}this.geoU.uMbShape.value.set(c.mbCentre??.75,c.mbNear??2.6,c.mbNearM??9,this.w/Math.max(1,this.h));let e=this.mbU;e.tSrc.value=k.texture,e.tGeo.value=s.geo.texture,e.uMb.value.set(j,c.mbMax??.28,2/this.h,this.h);{let t=Math.min(1,this.shake||0),n=Math.random()*6.2832;e.uShk.value.set(Math.cos(n)*t*.028,Math.sin(n)*t*.028,(Math.random()-.5)*t*.08,Math.min(1,t*2))}this.pass(this.mMb,s.lens),A=s.lens}if(this.mark(`bloom`),l.bloom&&s.down.length){let e=this.downU,t=s.down.length;e.uBloom.value.set(c.bloom[2],c.bloomKnee,c.bloomClamp,0),e.tSrc.value=A.texture,e.uTexel.value.set(1/this.w,1/this.h),this.pass(this.mPre,s.down[0]);for(let n=1;n<t;n++)e.tSrc.value=s.down[n-1].texture,e.uTexel.value.set(1/s.down[n-1].width,1/s.down[n-1].height),this.pass(this.mDown,s.down[n]);let n=this.upU;n.uScatter.value=c.bloom[1];let r=s.down[t-1];for(let e=t-2;e>=0;e--)n.tSrc.value=r.texture,n.tCur.value=s.down[e].texture,n.uTexel.value.set(1/r.width,1/r.height),this.pass(this.mUp,s.up[e]),r=s.up[e];u.tBloom.value=r.texture,u.uBloomStr.value=c.bloom[0]}if(this.mark(`composite`),u.tScene.value=A.texture,u.uTime.value=t,u.uTone.value=c.tone,s.ldr){this.pass(this.mComp,s.ldr),this.mark(`final`),this.fxaaU.tDiffuse.value=s.ldr.texture,this.fxaaU.uSharp.value=(b.showroom&&!b.photo?Math.max(c.sharpen,.16):c.sharpen)*(1+(1-this.scale)*1.2);let e=f&&n.upscaled;e&&r.setViewport(0,0,n.outW/n.gl.getPixelRatio(),n.outH/n.gl.getPixelRatio()),this.pass(e?this.mUpscale:f?this.mSharp:this.mFxaa,null),e&&r.setViewport(0,0,n.width,n.height)}else this.pass(this.mComp,null);(Dl||typeof window<`u`&&window.__gpuload)&&(this.mark(`gpuload`),this.gpuLoad(),r.setRenderTarget(null)),this.mark(null),r.autoClear=C,this.prevVP.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this.prevPos.copy(h),this.prevDir.copy(g),this.prevFov=i.fov,this.havePrev=!0,i.matrixWorld.decompose(Al,this.prevQ,jl),this.prevProj.copy(i.projectionMatrix),m.on&&m.prev.copy(m.cur),this.frameTimer(!1)}flareLamps(e,t){let n=this.adU.uLampL.value,r=this.fx.uLampF.value,i=this.fx.uLampFC.value,a=this.lamps,o=0;if(this.look.flareLamps>0&&a.length){let t=Nl.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),s=[];for(let e of a){if(Ml.set(e.position.x,e.position.y,e.position.z,1).applyMatrix4(t),Ml.w<=.5)continue;let n=Ml.x/Ml.w*.5+.5,r=Ml.y/Ml.w*.5+.5;n<-.05||n>1.05||r<-.05||r>1.05||s.push({l:e,u:n,v:r,w:Ml.w})}s.sort((e,t)=>e.w-t.w);let c=s.length>2?s[2].w:1/0;for(;o<2&&o<s.length;o++){let e=s[o],t=c===1/0?1:Math.min(1,Math.max(0,(c-e.w)/(.3*c+2))),a=Math.min(1,60/e.w)*t*t*(3-2*t);n[o].set(e.u,e.v,e.w,1),r[o].set(e.u,e.v,0,a),i[o].copy(e.l.color)}}for(;o<2;o++)n[o].set(0,0,0,0),r[o].set(0,0,0,0)}pickLamps(e,t=!0){let n=this.ahU,r=this.lamps,i=r.length;if(i>8){for(let t of r)t._d=t.position.distanceToSquared(e);r.sort((e,t)=>e._d-t._d)}let a=i>8?Math.sqrt(r[8]._d):1/0;for(let e of this._hwSet||[])e._hw=0;let o=this._hwSet||(this._hwSet=[]);o.length=0;for(let e=0;e<8;e++){let i=r[e];if(i){let r=1;if(a!==1/0){let e=Math.min(1,Math.max(0,(a-Math.sqrt(i._d))/(.3*a+2)));r=e*e*(3-2*e)}i._hw=t&&(this.look.halo||0)>0?r:0,o.push(i),n.uLamp.value[e].set(i.position.x,i.position.y,i.position.z,i.radius||.35),n.uLampCol.value[e].copy(i.color).multiplyScalar(r)}else n.uLamp.value[e].set(0,0,0,0)}}},Hl={uniforms:{tDiffuse:{value:null},uTime:{value:0},uVignette:{value:.9},uAberration:{value:0},uGrain:{value:.035},uFlash:{value:0},uFlashColor:{value:new U(.6,.95,1)},uDamage:{value:0},uRadial:{value:0},uFade:{value:0},uAspect:{value:1},uSunPos:{value:new H(.5,.5)},uSunVis:{value:0},uRayColor:{value:new U(1,.85,.6)},uRayStr:{value:0},uRayThr:{value:3}},vertexShader:`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uAberration, uGrain, uFlash, uDamage, uRadial, uFade, uAspect;
    uniform vec3 uFlashColor;
    uniform vec2 uSunPos; uniform float uSunVis, uRayStr, uRayThr; uniform vec3 uRayColor;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r = length(c * vec2(uAspect, 1.0));
      vec3 col;
      if (uRadial > 0.001) {
        vec3 acc = vec3(0.0);
        float tot = 0.0;
        for (int i = 0; i < 8; i++) {
          float s = 1.0 - uRadial * 0.06 * float(i) * r;
          float w = 1.0 - float(i) / 8.0;
          acc += texture2D(tDiffuse, 0.5 + c * s).rgb * w;
          tot += w;
        }
        col = acc / tot;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }
      if (uAberration > 0.0005) {
        vec2 off = c * uAberration * r;
        col.r = texture2D(tDiffuse, uv + off).r;
        col.b = texture2D(tDiffuse, uv - off).b;
      }
      // god rays: march toward the sun, accumulating bright (unoccluded sky) samples
      #if RAY_SAMPLES > 0
      if (uSunVis > 0.001) {
        vec2 delta = (uSunPos - uv) / float(RAY_SAMPLES) * 0.9;
        vec2 sp = uv;
        float illum = 0.0, decay = 1.0;
        float jitter = fract(sin(dot(uv, vec2(12.9898,78.233))) * 43758.5453);
        sp += delta * jitter;
        for (int i = 0; i < RAY_SAMPLES; i++) {
          sp += delta;
          vec3 c = texture2D(tDiffuse, sp).rgb;
          float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)) - uRayThr, 0.0);
          illum += min(l, 4.0) * decay;
          decay *= 0.94;
        }
        illum /= float(RAY_SAMPLES);
        float fall = 1.0 - smoothstep(0.0, 0.75, length((uv - uSunPos) * vec2(uAspect, 1.0)));
        col += uRayColor * illum * uRayStr * uSunVis * fall * 0.35;
      }
      #endif
      // vignette
      float v = smoothstep(1.05, 0.25, r * uVignette);
      col *= mix(0.55, 1.0, v);
      // damage edge tint
      col = mix(col, vec3(1.0, 0.12, 0.08), uDamage * smoothstep(0.35, 0.95, r) * 0.75);
      // flash
      col = mix(col, uFlashColor * 1.4, uFlash);
      // grain
      float g = hash(uv * 1000.0 + fract(uTime * 7.13)) - 0.5;
      col += g * uGrain;
      col *= 1.0 - uFade;
      gl_FragColor = vec4(col, 1.0);
    }
  `},Ul={uniforms:{tDiffuse:{value:null},uContrast:{value:1.08},uSaturation:{value:1.12},uShadowTint:{value:new U(0,.03,.06)},uHighTint:{value:new U(.05,.02,-.03)},uLift:{value:0}},vertexShader:`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,fragmentShader:`
    uniform sampler2D tDiffuse; uniform float uContrast, uSaturation, uLift; uniform vec3 uShadowTint, uHighTint; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.5) * uContrast + 0.5;
      c += uShadowTint * (1.0 - smoothstep(0.0, 0.5, l)) + uHighTint * smoothstep(0.45, 1.0, l);
      c = c * (1.0 - uLift) + uLift;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`},Wl={low:{pixelRatio:.75,bloom:!1,antialias:!1,bloomScale:.25,drawDistance:.6,particles:.4,shadows:!1,rays:0,photo:{taa:!1,msaa:0,fxaa:!0,ao:0,haze:0,mb:6,dof:0,bloomMips:4,probe:0,probeSize:64,planar:0,farShadow:0,lampShadow:0}},medium:{pixelRatio:1.1,bloom:!0,antialias:!1,bloomScale:.35,drawDistance:.8,particles:.7,shadows:!0,shadowSize:1024,shadowExtent:300,rays:12,photo:{taa:!0,msaa:0,fxaa:!0,ao:4,haze:3,rays:0,mb:14,dof:16,bloomMips:4,probe:1,probeSize:192,probeEvery:2,farStep:64,reflectSmall:!1,planar:.35,planarEvery:2,farShadow:1024,lampShadow:512,ahUp:1,aoSun:1,shadowAhead:.45,contact:6}},mhigh:{pixelRatio:1.25,bloom:!0,antialias:!1,bloomScale:.4,drawDistance:.9,particles:.85,shadows:!0,shadowSize:2048,shadowExtent:360,rays:16,photo:{taa:!0,msaa:0,fxaa:!0,ao:6,haze:6,rays:8,mb:16,dof:20,bloomMips:5,probe:1,probeSize:256,probeEvery:2,farStep:64,reflectSmall:!1,planar:.4,planarEvery:2,farShadow:1024,lampShadow:512,ahUp:1,aoSun:1,shadowAhead:.45,contact:8,upscale:1}},high:{pixelRatio:1.5,bloom:!0,antialias:!0,bloomScale:.5,drawDistance:1,particles:1,shadows:!0,shadowSize:2048,shadowExtent:520,rays:24,photo:{taa:!0,msaa:4,fxaa:!0,ao:8,haze:10,rays:14,mb:20,dof:24,bloomMips:6,probe:1,probeSize:256,planar:.5,farShadow:2048,lampShadow:1024,ahUp:1,aoSun:1,shadowAhead:.45,contact:10,upscale:1}},ultra:{pixelRatio:2,bloom:!0,antialias:!0,bloomScale:.5,drawDistance:1,particles:1,shadows:!0,shadowSize:4096,shadowExtent:700,rays:32,photo:{taa:!0,msaa:4,fxaa:!0,ao:12,haze:16,rays:20,mb:24,dof:40,bloomMips:7,probe:2,probeSize:512,planar:.6,farShadow:2048,lampShadow:1024,ahUp:1,aoSun:1,shadowAhead:.45,contact:12,upscale:1}}},Gl=[`low`,`medium`,`mhigh`,`high`,`ultra`];function Kl(e=``){let t=String(e).toLowerCase();return/swiftshader|llvmpipe|softpipe|software|basic render/.test(t)?`soft`:/apple m\d|apple gpu/.test(t)?`apple`:/adreno|mali|powervr|apple a\d/.test(t)?`mobile`:/intel/.test(t)&&!/\barc\b/.test(t)||/radeon(\(tm\))? graphics|radeon vega|vega \d+ graphics|radeon \d{3}m\b|amd custom gpu/.test(t)?`igpu`:/nvidia|geforce|quadro|rtx|gtx|radeon|firepro|\barc\b/.test(t)?`dgpu`:`unknown`}var ql=typeof location<`u`?new URLSearchParams(location.search):new Map;if(ql.has(`dev`))for(let e in Wl)Wl[e].photo.taaBurst=6;if(ql.get(`aa`))for(let e in Wl){let t=Wl[e].photo,n=ql.get(`aa`);t.taa=n===`taa`,t.msaa=n===`msaa`?4:0,t.fxaa=n===`fxaa`||n===`msaa`}var Jl=class{constructor(e,t=`high`,n={}){this.canvas=e,this.qualityName=t,this.q=Wl[t]||Wl.high,this.photoreal=!!n.photoreal&&!(typeof location<`u`&&/[?&]legacyfx\b/.test(location.search)),this.gl=new oa({canvas:e,antialias:!this.photoreal&&this.q.antialias,powerPreference:`high-performance`,stencil:!1}),this.gl.toneMapping=this.photoreal?0:4,this.gl.toneMappingExposure=1,this.gl.outputColorSpace=Dt,this.gl.setClearColor(0,1);{let e=this.gl.capabilities;e.maxTextureSizeHW=e.maxTextureSize,e.maxTextureSize=Math.min(e.maxTextureSize,2048)}this.worldScene=null,this.worldCamera=null,this.overlayScene=new St,this.overlayCamera=new j(70,1,.02,20),this.overlayEnabled=!1,this.photoreal?(this.pipe=new Vl(this),this.fx=this.pipe.fx,this.grade=this.pipe.grade):(this.composer=new Xc(this.gl),this.worldPass=new Zc(new St,new j),this.overlayPass=new Zc(this.overlayScene,this.overlayCamera),this.overlayPass.clear=!1,this.overlayPass.clearDepth=!0,this.bloomPass=new $c(new H(256,256),.6,.55,.82),this.finalPass=new qc(Hl),this.outputPass=new tl,this.gradePass=new qc(Ul),this.grade=this.gradePass.uniforms,this.composer.addPass(this.worldPass),this.composer.addPass(this.overlayPass),this.composer.addPass(this.bloomPass),this.composer.addPass(this.finalPass),this.composer.addPass(this.outputPass),this.composer.addPass(this.gradePass),this.fx=this.finalPass.uniforms),this.drs={on:this.photoreal&&(ql.get(`drs`)===`1`||!ql.has(`dev`))&&ql.get(`drs`)!==`0`,target:1e3/60*.82,min:.6,hold:0,slow:0},this.photoreal&&(this.pipe.autoTimer=this.drs.on),this.lost=!1,e.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),this.lost=!0;try{this.onLost&&this.onLost()}catch{}clearTimeout(this.lostT),this.lostT=setTimeout(()=>{this.lost&&location.reload()},4e3)},!1),e.addEventListener(`webglcontextrestored`,()=>{this.lost=!1,clearTimeout(this.lostT),this.photoreal&&(this.pipe.cfg=null,this.pipe.disposeTargets(),this.pipe.resetHistory()),this.resize();try{this.onRestored&&this.onRestored()}catch{}},!1),this.applyQuality(t),window.addEventListener(`resize`,()=>this.resize()),window.visualViewport&&window.visualViewport.addEventListener(`resize`,()=>this.resize()),this.resize()}applyQuality(e){this.qualityName=e;let t=Wl[e]||Wl.high;this.q={...t,photo:{...t.photo||{}}},this.applyOverrides(),this._showroom&&(this._prPrev=this.q.pixelRatio,this.q.pixelRatio=Math.max(this.q.pixelRatio,Math.min(2,window.devicePixelRatio||1))),this.photoreal||(this.bloomPass.enabled=this.q.bloom,this.finalPass.material.defines.RAY_SAMPLES=this.q.rays||0,this.finalPass.material.needsUpdate=!0),this.resize()}setOverrides(e={}){return this.overrides={...e},this.applyQuality(this.qualityName),this.q}applyOverrides(){let e=this.overrides||{},t=this.q,n=t.photo,r=e=>e!=null&&e!==`auto`,i=r(e.scale)&&+e.scale>0;i&&(t.pixelRatio=Math.min(2,Math.max(.5,+e.scale))),this.drs&&(this.drs.user=i,i&&this.pipe&&this.pipe.setScale(1)),r(e.aa)&&(n.taa=e.aa===`taa`,n.msaa=e.aa===`msaa`?4:0,n.fxaa=e.aa===`fxaa`||e.aa===`msaa`),r(e.shadows)&&(e.shadows===`off`?(t.shadows=!1,n.farShadow=0,n.lampShadow=0):e.shadows===`low`?(t.shadows=!0,t.shadowSize=1024,n.farShadow=0,n.lampShadow=0):e.shadows===`medium`?(t.shadows=!0,t.shadowSize=2048,n.farShadow=1024,n.lampShadow=0):(t.shadows=!0,t.shadowSize=Math.max(2048,t.shadowSize||0),n.farShadow=2048,n.lampShadow=1024)),r(e.reflections)&&(e.reflections===`off`?(n.probe=0,n.planar=0):e.reflections===`low`?(n.probe=1,n.probeSize=128,n.planar=.35,n.probeEvery=2,n.reflectSmall=!1):e.reflections===`medium`?(n.probe=1,n.probeSize=256,n.planar=.5,n.probeEvery=1,n.reflectSmall=!0):(n.probeEvery=1,n.reflectSmall=!0,n.probe=Math.max(2,n.probe|0),n.probeSize=Math.max(256,n.probeSize|0),n.planar=Math.max(.5,n.planar||0))),r(e.motionBlur)&&(n.mb=e.motionBlur===`off`?0:e.motionBlur===`low`?6:e.motionBlur===`medium`?14:20),n.mbScale=e.motionBlur===`low`?.5:e.motionBlur===`medium`?.8:e.motionBlur===`high`?1.3:1}setWorld(e,t){this.worldScene=e,this.worldCamera=t,this.photoreal||(this.worldPass.scene=e,this.worldPass.camera=t),this.resize()}setBloom(e,t,n){this.photoreal?this.pipe.setBloom(e,t,n):(this.bloomPass.strength=e,t!==void 0&&(this.bloomPass.radius=t),n!==void 0&&(this.bloomPass.threshold=n))}setLook(e){if(!this.photoreal)return;let t=this.pipe.look,n=this.fx;t.exposure=e.exposure??1,t.tone=ol[e.tone]??ol.agx,t.ao=(e.ao??1)*.85;{let n=e.sunIntensity??(e.sunDir?3:0),r=(e.ambient??1)+2*(e.envIntensity??.5);t.aoSun=e.aoSun??Math.min(.85,Math.max(0,n/(n+2.5*r)))}t.aoPower=e.aoPower??1.6,t.aoRadius=e.aoRadius??1.1,t.aoDist=e.aoDist??70,t.haze=e.haze??1,t.hazeIso=e.hazeIso??.12,t.hazeFar=e.hazeFar??2600,t.hazeSky=e.hazeSky??1,t.shaftFar=e.shaftFar??320,t.rays=e.sunRays??0,t.rayAir=e.rayAir??120,t.halo=e.halo??0,t.haloFall=e.haloFall??.06,t.haloBeam=e.haloBeam??0,t.hazeNoise=e.hazeNoise??0,t.hazeNoiseScale=e.hazeNoiseScale??22,t.hazeWind=e.hazeWind||null,t.bloomClamp=e.bloomClamp??12,t.bloomKnee=e.bloomKnee??.5,t.ae=e.ae??0,t.aeRef=e.aeRef??.2,t.aeMin=e.aeMin??.6,t.aeMax=e.aeMax??2.2,t.aeUp=e.aeUp??2.2,t.aeDown=e.aeDown??1,t.flare=e.flare??.6,t.flareStreak=e.flareStreak??.6,t.flareGhosts=e.flareGhosts??1,t.flareLamps=e.flareLamps??.5,t.shutter=e.shutter??1/120,t.mbRot=e.mbRot??.45,t.sharpen=Math.min(e.sharpen??.06,.08),this.pipe.resetHistory();let r=e.whiteBalance||[1,1,1];n.uWhite.value.setRGB(r[0],r[1],r[2]),n.uGrain.value=Math.min(e.grain??.007,.01),n.uLook.value.set(1+((e.lookPower??1)-1)*.7,e.lookSat??1,e.vibrance??0,(e.toe??0)*.5),e.vignette!==void 0&&(n.uVignette.value=e.vignette)}setAtmosphere(e,t){this.photoreal&&this.pipe.setAtmosphere(e,t)}setLamps(e){this.photoreal&&this.pipe.setLamps(e)}setSun(e){this.photoreal&&this.pipe.setSun(e)}setView(e){this.photoreal&&this.pipe.setView(e)}async benchmarkTier(e=10,t=!1){if(!this.photoreal||!t&&typeof document<`u`&&document.visibilityState!==`visible`)return null;let n=this.gl.getContext(),r=n.getExtension(`EXT_disjoint_timer_query_webgl2`),i=this.pipe,a=i.autoTimer;i.autoTimer=!1;let o=null;try{o=this.benchView?this.benchView():null}catch{o=null}let s=()=>{o&&o.pre&&o.pre(),i.render(1/60,0)},c=null,l=null,u=r?`timer`:`clock`;try{r&&(l=await i.calibrate(4));for(let e=0;e<4;e++)s();let t=[];if(r){let i=[];for(let t=0;t<e;t++){let e=n.createQuery();n.beginQuery(r.TIME_ELAPSED_EXT,e),s(),n.endQuery(r.TIME_ELAPSED_EXT),i.push(e)}n.flush();for(let e=0;e<80&&i.length;e++){await new Promise(e=>setTimeout(e,25));for(let e=i.length-1;e>=0;e--)n.getQueryParameter(i[e],n.QUERY_RESULT_AVAILABLE)&&(t.push(n.getQueryParameter(i[e],n.QUERY_RESULT)/1e6),n.deleteQuery(i[e]),i.splice(e,1))}}if(!t.length){u=`clock`;let r=new Uint8Array(4),i=()=>n.readPixels(0,0,1,1,n.RGBA,n.UNSIGNED_BYTE,r),a=Math.max(3,e>>1);for(let e=0;e<3;e++){i();let e=performance.now();for(let e=0;e<a;e++)s();i(),t.push((performance.now()-e)/a),await new Promise(e=>setTimeout(e,0))}}t.length&&(t.sort((e,t)=>e-t),c=t[t.length>>1])}finally{try{o&&o.restore&&o.restore()}catch{}i.autoTimer=a}if(c===null)return null;let d=e=>Math.min(window.devicePixelRatio||1,Wl[e].pixelRatio)**2,f=d(this.qualityName)||1,p=(e,t)=>c*d(e)/f*t,m={low:.45,medium:.68,mhigh:.82,high:1,ultra:1.15},h=m[this.qualityName]||1,g=`low`;for(let e of[`ultra`,`high`,`mhigh`,`medium`]){let t=p(e,m[e]/h);if((e===`medium`||e===`mhigh`)&&(t*=.6),t<=13.333333333333336*(e===`ultra`?.65:1)){g=e;break}}return{tier:g,ms:+c.toFixed(2),calib:l,how:u}}gpuInfo(){if(this._gpu)return this._gpu;let e=``;try{let t=this.gl.getContext(),n=t.getExtension(`WEBGL_debug_renderer_info`);e=String(n&&t.getParameter(n.UNMASKED_RENDERER_WEBGL)||t.getParameter(t.RENDERER)||``)}catch{e=``}return this._gpu={name:e,cls:Kl(e)}}autoTier(e,t=!1){let n=this.gpuInfo().cls,r=e&&e.tier,i=e=>Gl.indexOf(e),a=(e,t,n)=>Gl[Math.max(i(t),Math.min(i(n),i(e)<0?i(t):i(e)))];return n===`soft`?`low`:t||n===`mobile`?r?a(r,`low`,`high`):`medium`:n===`apple`?/\bapple m\d+\s*(pro|max|ultra)\b/i.test(this.gpuInfo().name)?a(r||`high`,`high`,`ultra`):a(r||`mhigh`,`medium`,`high`):n===`igpu`?a(r||`mhigh`,`mhigh`,`high`):n===`dgpu`?a(r||`high`,`mhigh`,`ultra`):r?a(r,`medium`,`ultra`):`high`}resize(){let e=window.innerWidth,t=window.innerHeight,n=Math.min(window.devicePixelRatio||1,this.q.pixelRatio);this.gl.setPixelRatio(n),this.gl.setSize(e,t,!1);{let r=this.q.photo||{},i=Math.min(window.devicePixelRatio||1,2),a=this.canvas;this.upscaled=!!(this.photoreal&&r.upscale&&r.taa&&i>n*1.05),this.upscaled&&(a.width=Math.round(e*i),a.height=Math.round(t*i)),this.outW=a.width,this.outH=a.height}if(this.photoreal)this.pipe.setSize(Math.max(1,Math.floor(e*n)),Math.max(1,Math.floor(t*n)));else{this.composer.setPixelRatio(n),this.composer.setSize(e,t);let r=this.q.bloomScale;this.bloomPass.resolution.set(e*n*r,t*n*r),this.bloomPass.setSize(Math.floor(e*n*r),Math.floor(t*n*r))}this.worldCamera&&(this.worldCamera.aspect=e/t,this.worldCamera.updateProjectionMatrix()),this.overlayCamera.aspect=e/t,this.overlayCamera.updateProjectionMatrix(),this.fx.uAspect.value=e/t,this.width=e,this.height=t}render(e,t){this.lost||(this.photoreal?(this.pipe.render(e,t),this.drs.on&&!this.drs.user&&this.autoScale(this.frameDt||e),this.frameDt=0):(this.fx.uTime.value=t,this.overlayPass.enabled=this.overlayEnabled,this.composer.render(e)))}setShowroom(e){e=!!e,e!==!!this._showroom&&(this._showroom=e,e?(this._prPrev=this.q.pixelRatio,this.q.pixelRatio=Math.max(this.q.pixelRatio,Math.min(2,window.devicePixelRatio||1)),this.pipe&&(this._scalePrev=this.pipe.scale,this.pipe.setScale(1))):(this._prPrev&&(this.q.pixelRatio=this._prPrev),this.pipe&&this._scalePrev&&this._scalePrev<1&&this.pipe.setScale(this._scalePrev)),this.resize())}autoScale(e){if(this._showroom)return;let t=this.drs,n=this.pipe,r=t.ladder||(t.ladder=[1,.9,.8,.7,.6]);if(typeof document<`u`&&document.hidden||!(e>0)||e>.2){t.n=0,t.acc=0;return}if(t.n=(t.n||0)+1,t.acc=(t.acc||0)+e,t.cool=Math.max(0,(t.cool||0)-e),t.clock=(t.clock||0)+e,t.acc<.5||t.n<12)return;let i=t.acc/t.n*1e3,a=n.gpuMs||0;t.n=0,t.acc=0,t.avg=i,t.hz||(t.hz=60),i<10.4&&t.hz!==120&&!t.no120&&(t.hz=120);let o=1e3/t.hz,s=o*.82,c=t.hz===120?.9:.7,l=t.hz===120?.9:t.tierFloor?Math.max(t.min,.6):c,u=r.indexOf(n.scale);u<0&&(u=0);let d=i>o*1.1||a>s*1.1;if(d&&t.upAt!==void 0&&!t.noBack&&(t.back=t.clock-t.upAt<3?Math.min(60,(t.back||4)*2):(t.back||0)/2,t.upAt=void 0),d&&u<r.length-1&&r[u+1]>=l)u+=1,t.cool=Math.max(4,t.back||0),t.stuck=0;else if(d){if(t.stuck=(t.stuck||0)+1,t.stuck<3)return;if(t.stuck=0,t.hz===120)t.hz=60,t.no120=!0,u=0,t.cool=4;else if(!t.tierFloor&&(t.slowR=this.onSlow?this.onSlow():!1)===!0)u=0,t.cool=6;else if(t.slowR===`defer`){if(u<r.length-1&&r[u+1]>=.6)u+=1,t.cool=4;else return}else if(t.tierFloor)this.onSlow&&this.onSlow(!0)===!0&&(u=0,t.cool=6);else{t.tierFloor=!0;return}}else if(u>0&&t.cool<=0&&i<o*1.04&&(!a||a*(r[u-1]/r[u])**2<s*.85))u--,t.cool=a?2.5:8,t.stuck=0,t.upAt=t.clock;else{t.stuck=0;return}n.setScale(r[u]),n.gpuMs=0}},Yl=`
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
`,Xl={rock:`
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
    }`,cliff:`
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
    }`,ground:`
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
    }`,masonry:`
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
    }`,metal:`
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
    }`,snow:`
    void main(){
      vec2 p = vUv;
      float drift = fbm(p*4.0 + fbm(p*2.0,2.0,3)*0.6, 4.0, 5);
      float sparkle = step(0.997, hash12(floor(p*900.0)));
      float height = drift*0.8 + fbm(p*40.0,40.0,3)*0.2;
      float alb = 0.9 + drift*0.1 + sparkle*0.4;
      gl_FragColor = vec4(vec3(alb), height);
    }`,sand:`
    void main(){
      vec2 p = vUv;
      float warp = fbm(p*3.0, 3.0, 3);
      float ripple = sin((p.x*0.6 + p.y + warp*0.35) * 6.2831 * 22.0)*0.5+0.5;
      float grain = hash12(floor(p*1024.0));
      float height = ripple*0.5 + warp*0.4 + grain*0.05;
      float alb = 0.78 + ripple*0.1 + warp*0.12 + (grain-0.5)*0.1;
      gl_FragColor = vec4(vec3(alb), height);
    }`},Zl=`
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
}`,Ql=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,$l={},eu=null,tu={};function nu(e){return new Promise(t=>{let n=new Image;n.onload=()=>t(n.naturalWidth>0?n:null),n.onerror=()=>t(null),n.src=e})}async function ru(){let e=Object.keys(Xl);return await Promise.all(e.map(async e=>{for(let t of[`jpg`,`png`,`webp`]){let n=await nu(`./textures/${e}.${t}`);if(n){tu[e]=n;break}}})),Object.keys(tu)}var iu=`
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
}`;function au(e){let t=document.createElement(`canvas`);t.width=t.height=16;let n=t.getContext(`2d`);n.drawImage(e,0,0,16,16);let r=n.getImageData(0,0,16,16).data,i=0,a=0,o=0;for(let e=0;e<r.length;e+=4)i+=r[e],a+=r[e+1],o+=r[e+2];let s=r.length/4*255;return new v(i/s,a/s,o/s)}function ou(e){eu=e}function su(e){let t=new Wt(e,e,{type:h,format:st,wrapS:k,wrapT:k,minFilter:f,magFilter:pe,generateMipmaps:!0,depthBuffer:!1});return t.texture.anisotropy=8,t}function cu(e,t=1024,n=6){let r=e+t;if($l[r])return $l[r];let i=eu,a=new St,o=new Qe,s=new V(new Ae(2,2));a.add(s);let c=su(t);if(tu[e]){let t=new G(tu[e]);t.needsUpdate=!0,t.wrapS=t.wrapT=k,s.material=new et({vertexShader:Ql,fragmentShader:iu,uniforms:{uImg:{value:t},uMean:{value:au(tu[e])}}})}else s.material=new et({vertexShader:Ql,fragmentShader:Yl+Xl[e],uniforms:{uSeed:{value:e.length*3.1}}});let l=i.getRenderTarget(),u=i.toneMapping;i.toneMapping=0,i.setRenderTarget(c),i.render(a,o);let d=su(t);return s.material=new et({vertexShader:Ql,fragmentShader:Zl,uniforms:{uH:{value:c.texture},uStrength:{value:n},uTexel:{value:1/t}}}),i.setRenderTarget(d),i.render(a,o),i.setRenderTarget(l),i.toneMapping=u,c.texture.colorSpace=``,$l[r]={map:c.texture,normal:d.texture},$l[r]}var lu={normals:!0,samples:`full`},uu={vertPars:`
    varying vec3 vTPos; varying vec3 vTNrm;
  `,vertMain:`
    vec4 tWorld = modelMatrix * vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      tWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      vTNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
    #else
      vTNrm = normalize(mat3(modelMatrix) * objectNormal);
    #endif
    vTPos = tWorld.xyz;
  `,fragPars:`
    varying vec3 vTPos; varying vec3 vTNrm;
    uniform sampler2D tA0; uniform sampler2D tN0; uniform sampler2D tA1; uniform sampler2D tN1;
    uniform float uScale0, uScale1, uSlopeLo, uSlopeHi, uNStr, uMacro, uDetailAmt;
    vec3 triW(vec3 n){ vec3 b = pow(abs(n), vec3(6.0)); return b / (b.x+b.y+b.z+1e-5); }
    vec4 triA(sampler2D t, vec3 p, vec3 w){
      return texture2D(t, p.zy)*w.x + texture2D(t, p.xz)*w.y + texture2D(t, p.xy)*w.z;
    }
    vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 w, float str){
      vec3 tx = texture2D(t, p.zy).xyz*2.0-1.0; vec3 ty = texture2D(t, p.xz).xyz*2.0-1.0; vec3 tz = texture2D(t, p.xy).xyz*2.0-1.0;
      tx.xy *= str; ty.xy *= str; tz.xy *= str;
      tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x);
      ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y);
      tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
      return normalize(tx.zyx*w.x + ty.xzy*w.y + tz.xyz*w.z);
    }
  `,fragColor:`
    vec3 tN = normalize(vTNrm);
    vec3 tW = triW(tN);
    float tSlope = 1.0 - clamp(tN.y, 0.0, 1.0);
    float tMix = smoothstep(uSlopeLo, uSlopeHi, tSlope);
    vec3 p0 = vTPos * uScale0, p1 = vTPos * uScale1;
    vec4 a0 = triA(tA0, p0, tW);
    vec4 a1 = triA(tA1, p1, tW);
    // macro variation breaks visible tiling
    float macro = texture2D(tA0, vTPos.xz * uScale0 * 0.071).r * 0.6 + texture2D(tA1, vTPos.zx * uScale1 * 0.043).r * 0.4;
    vec3 detail = mix(a1.rgb, a0.rgb, tMix);
    detail *= mix(1.0, 0.7 + macro * 0.6, uMacro);
    diffuseColor.rgb *= mix(vec3(1.0), detail * 1.35, uDetailAmt);
    float tCavity = mix(a1.a, a0.a, tMix);
  `,fragNormal:`
    #ifdef TRI_NORMALS
    {
      vec3 wn0 = triN(tN0, p0, tN, tW, uNStr);
      vec3 wn1 = triN(tN1, p1, tN, tW, uNStr * 0.8);
      vec3 wn = normalize(mix(wn1, wn0, tMix));
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
    }
    #endif
  `,fragRough:`
    roughnessFactor = clamp(roughnessFactor * (0.85 + (1.0 - tCavity) * 0.3), 0.04, 1.0);
  `},du={terrain:{t0:`rock`,t1:`ground`,s0:.012,s1:.06,lo:.28,hi:.5,nstr:1},snowfield:{t0:`rock`,t1:`snow`,s0:.012,s1:.03,lo:.32,hi:.55,nstr:1},desert:{t0:`rock`,t1:`sand`,s0:.01,s1:.035,lo:.25,hi:.45,nstr:1.1},rock:{t0:`rock`,t1:`rock`,s0:.02,s1:.06,lo:.3,hi:.6,nstr:1.1},stone:{t0:`masonry`,t1:`rock`,s0:.028,s1:.03,lo:0,hi:1e-4,nstr:.9},metal:{t0:`metal`,t1:`metal`,s0:.05,s1:.05,lo:0,hi:1,nstr:.6},concrete:{t0:`ground`,t1:`ground`,s0:.08,s1:.08,lo:0,hi:1,nstr:.5}};function fu(e,t=`terrain`,n={}){let r={...du[t]||du.terrain,...n},i=cu(r.t0),a=cu(r.t1),o=lu.normals&&!e.flatShading,s=e.onBeforeCompile,c=e.customProgramCacheKey?e.customProgramCacheKey.bind(e):null;e.onBeforeCompile=(t,n)=>{s&&s.call(e,t,n),Object.assign(t.uniforms,{tA0:{value:i.map},tN0:{value:i.normal},tA1:{value:a.map},tN1:{value:a.normal},uScale0:{value:r.s0},uScale1:{value:r.s1},uSlopeLo:{value:r.lo},uSlopeHi:{value:r.hi},uNStr:{value:r.nstr},uMacro:{value:r.macro??1},uDetailAmt:{value:r.detail??1}}),o&&(t.defines={...t.defines||{},TRI_NORMALS:``}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
`+uu.vertPars).replace(`#include <worldpos_vertex>`,`#include <worldpos_vertex>
`+uu.vertMain),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
`+uu.fragPars).replace(`#include <color_fragment>`,`#include <color_fragment>
`+uu.fragColor).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>
`+uu.fragNormal).replace(`#include <roughnessmap_fragment>`,`#include <roughnessmap_fragment>
`+uu.fragRough)};let l=`tri-`+t+(o?`n`:``)+JSON.stringify(n);return e.customProgramCacheKey=()=>(c?c():``)+l,e.userData.triplanar=t,e.needsUpdate=!0,e}function pu(e=`terrain`,t={},n={}){return fu(new Gt({vertexColors:!0,roughness:.9,metalness:0,...t}),e,n)}var mu=0,hu=()=>typeof document<`u`&&document.hidden||globalThis.__DL_FAST?Promise.resolve():performance.now()-mu<50?new Promise(e=>setTimeout(e,0)):new Promise(e=>requestAnimationFrame(()=>setTimeout(()=>{mu=performance.now(),e()},0))),gu=class{constructor(e,t=3e3){this.max=t,this.pos=new Float32Array(t*3),this.vel=new Float32Array(t*3),this.col=new Float32Array(t*3),this.size=new Float32Array(t),this.life=new Float32Array(t),this.maxLife=new Float32Array(t),this.drag=new Float32Array(t),this.grav=new Float32Array(t),this.alpha=new Float32Array(t),this.cursor=0;let n=new ut;n.setAttribute(`position`,new ht(this.pos,3).setUsage(be)),n.setAttribute(`color`,new ht(this.col,3).setUsage(be)),n.setAttribute(`size`,new ht(this.size,1).setUsage(be)),n.setAttribute(`alpha`,new ht(this.alpha,1).setUsage(be));let r=new et({uniforms:{uMap:{value:Vc()},uScale:{value:600}},transparent:!0,depthWrite:!1,blending:2,vertexShader:`attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = clamp(size * uScale / -mv.z, 0.0, 256.0); gl_Position = projectionMatrix*mv; }`,fragmentShader:`uniform sampler2D uMap; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vC * t.a * vA, 1.0); }`});this.points=new le(n,r),this.points.frustumCulled=!1,this.points.renderOrder=10,e.add(this.points),this.mat=r}setViewportHeight(e){this.mat.uniforms.uScale.value=e*.9}emit(e,t,n,r,i,{drag:a=.5,grav:o=0}={}){let s=this.cursor;this.cursor=(this.cursor+1)%this.max,this.pos[s*3]=e.x,this.pos[s*3+1]=e.y,this.pos[s*3+2]=e.z,this.vel[s*3]=t.x,this.vel[s*3+1]=t.y,this.vel[s*3+2]=t.z;let c=n.isColor?n:_u.set(n);this.col[s*3]=c.r,this.col[s*3+1]=c.g,this.col[s*3+2]=c.b,this.size[s]=r,this.life[s]=i,this.maxLife[s]=i,this.drag[s]=a,this.grav[s]=o}burst(e,t,n,{speed:r=40,size:i=3,life:a=1.2,drag:o=1.5,grav:s=0,baseVel:c=null,spread:l=1}={}){for(let u=0;u<t;u++)vu.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(r*(.3+Math.random()*.7)*l),c&&vu.add(c),this.emit(e,vu,n,i*(.6+Math.random()*.8),a*(.6+Math.random()*.6),{drag:o,grav:s})}update(e){let t=this.max;for(let n=0;n<t;n++){if(this.life[n]<=0){this.alpha[n]=0;continue}this.life[n]-=e;let t=Math.exp(-this.drag[n]*e);this.vel[n*3]*=t,this.vel[n*3+1]=this.vel[n*3+1]*t-this.grav[n]*e,this.vel[n*3+2]*=t,this.pos[n*3]+=this.vel[n*3]*e,this.pos[n*3+1]+=this.vel[n*3+1]*e,this.pos[n*3+2]+=this.vel[n*3+2]*e;let r=this.life[n]/this.maxLife[n];this.alpha[n]=Math.max(0,r)*Math.min(1,(1-r)*8)}let n=this.points.geometry;n.attributes.position.needsUpdate=!0,n.attributes.alpha.needsUpdate=!0,n.attributes.color.needsUpdate=!0,n.attributes.size.needsUpdate=!0}clear(){this.life.fill(0),this.alpha.fill(0)}},_u=new U,vu=new v,yu=class{constructor(e,t=40,n=.6,r=0xffffff){this.n=t,this.points=Array.from({length:t},()=>new v),this.widths=new Float32Array(t);let i=new Float32Array(t*2*3),a=new Float32Array(t*2),o=[];for(let e=0;e<t-1;e++){let t=e*2;o.push(t,t+1,t+2,t+1,t+3,t+2)}let s=new ut;s.setAttribute(`position`,new ht(i,3).setUsage(be)),s.setAttribute(`alpha`,new ht(a,1).setUsage(be)),s.setIndex(o),this.mat=new et({uniforms:{uColor:{value:new U(r)},uOpacity:{value:1}},transparent:!0,depthWrite:!1,blending:2,side:2,vertexShader:`attribute float alpha; varying float vA; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vA = alpha * smoothstep(10.0, 34.0, -mv.z); gl_Position = projectionMatrix*mv;} `,fragmentShader:`uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * uOpacity, 1.0);} `}),this.mesh=new V(s,this.mat),this.mesh.frustumCulled=!1,this.width=n,this.intensity=0,e.add(this.mesh),this.initd=!1}reset(e){for(let t of this.points)t.copy(e);this.initd=!0}push(e,t,n){this.initd||this.reset(e);for(let e=this.n-1;e>0;e--)this.points[e].copy(this.points[e-1]),this.widths[e]=this.widths[e-1];this.points[0].copy(e),this.widths[0]=n;let r=this.mesh.geometry.attributes.position.array,i=this.mesh.geometry.attributes.alpha.array;for(let e=0;e<this.n;e++){let n=this.points[e],a=this.points[Math.min(e+1,this.n-1)];bu.subVectors(e===this.n-1?this.points[e-1]:n,e===this.n-1?n:a),xu.subVectors(t,n),Su.crossVectors(bu,xu).normalize().multiplyScalar(this.width*(1-e/this.n*.6)),r[e*6]=n.x+Su.x,r[e*6+1]=n.y+Su.y,r[e*6+2]=n.z+Su.z,r[e*6+3]=n.x-Su.x,r[e*6+4]=n.y-Su.y,r[e*6+5]=n.z-Su.z;let o=(1-e/(this.n-1))*this.widths[e];i[e*2]=o,i[e*2+1]=o}this.mesh.geometry.attributes.position.needsUpdate=!0,this.mesh.geometry.attributes.alpha.needsUpdate=!0}},bu=new v,xu=new v,Su=new v,Cu=class{constructor(e,t=160){this.count=t,this.offsets=[];let n=new Float32Array(t*2*3),r=new ut;r.setAttribute(`position`,new ht(n,3).setUsage(be));let i=new Float32Array(t*2);for(let e=0;e<t;e++)i[e*2]=1,i[e*2+1]=0;r.setAttribute(`alpha`,new ht(i,1)),this.mat=new et({uniforms:{uOpacity:{value:0},uColor:{value:new U(0xcff6ff)}},transparent:!0,depthWrite:!1,blending:2,vertexShader:`attribute float alpha; varying float vA; void main(){ vA=alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,fragmentShader:`uniform float uOpacity; uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor*vA*uOpacity,1.0);} `}),this.lines=new zt(r,this.mat),this.lines.frustumCulled=!1,e.add(this.lines);for(let e=0;e<t;e++)this.offsets.push(this._rand(new v,!0))}_rand(e,t){let n=Math.random()*Math.PI*2,r=6+Math.random()*30;return e.set(Math.cos(n)*r,Math.sin(n)*r*.7,t?-Math.random()*160:-160),e}update(e,t,n,r){if(this.mat.uniforms.uOpacity.value=r,this.lines.visible=r>.01,!this.lines.visible)return;let i=this.lines.geometry.attributes.position.array,a=n.length(),o=wu.copy(t.quaternion).invert(),s=Tu.copy(n).applyQuaternion(o),c=Math.min(30,a*.06),l=Eu.copy(s).normalize();for(let n=0;n<this.count;n++){let r=this.offsets[n];r.addScaledVector(s,-e),(r.z>2||r.lengthSq()>4e4)&&this._rand(r,!1),Du.copy(r).applyQuaternion(t.quaternion).add(t.position),Ou.copy(r).addScaledVector(l,-c).applyQuaternion(t.quaternion).add(t.position),i[n*6]=Du.x,i[n*6+1]=Du.y,i[n*6+2]=Du.z,i[n*6+3]=Ou.x,i[n*6+4]=Ou.y,i[n*6+5]=Ou.z}this.lines.geometry.attributes.position.needsUpdate=!0}},wu=new ft,Tu=new v,Eu=new v,Du=new v,Ou=new v,ku=class{constructor(e){this.scene=e,this.N=2600,this.box=220;let t=new Float32Array(this.N*3);for(let e=0;e<this.N*3;e++)t[e]=(Math.random()-.5)*this.box*2;let n=new ut;n.setAttribute(`position`,new ht(t,3)),this.uniforms={uCam:{value:new v},uBox:{value:this.box},uTime:{value:0},uColor:{value:new U(0xffffff)},uSize:{value:1.5},uFall:{value:new v(0,-8,0)},uOpacity:{value:.8},uScale:{value:600},uStretch:{value:0}},this.mat=new et({uniforms:this.uniforms,transparent:!0,depthWrite:!1,blending:2,vertexShader:`uniform vec3 uCam, uFall; uniform float uBox, uTime, uSize, uScale; varying float vA;
        void main(){
          vec3 p = position + uFall * uTime;
          p = mod(p - uCam + uBox, uBox*2.0) - uBox + uCam;
          vec4 mv = viewMatrix * vec4(p,1.0);
          float d = -mv.z;
          vA = smoothstep(uBox, uBox*0.4, length(p-uCam)) * smoothstep(1.0, 6.0, d);
          gl_PointSize = clamp(uSize * uScale / d, 1.0, 40.0);
          gl_Position = projectionMatrix * mv;
        }`,fragmentShader:`uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main(){ vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5,0.1,length(c)); gl_FragColor = vec4(uColor*a*vA*uOpacity,1.0); }`}),this.points=new le(n,this.mat),this.points.frustumCulled=!1,this.points.visible=!1,this.points.renderOrder=8,e.add(this.points),this.t=0}set(e,t){this.type=e;let n=this.uniforms;if(this.points.visible=!!e,!e)return;let r={snow:{color:0xffffff,size:1.3,fall:[3,-9,1],opacity:.9},rain:{color:0x9fc8ff,size:.9,fall:[0,-70,4],opacity:.5},dust:{color:0xffb070,size:1.1,fall:[22,-1,6],opacity:.45},embers:{color:0xff8040,size:1,fall:[2,6,1],opacity:.8},motes:{color:0xbfe8ff,size:.8,fall:[0,.5,0],opacity:.5},petals:{color:0xffc0e0,size:1.4,fall:[6,-3,2],opacity:.7}},i=r[e]||r.motes;n.uColor.value.set(t??i.color),n.uSize.value=i.size,n.uFall.value.set(...i.fall),n.uOpacity.value=i.opacity}setViewportHeight(e){this.uniforms.uScale.value=e*.9}update(e,t){this.t+=e,this.uniforms.uTime.value=this.t,this.uniforms.uCam.value.copy(t.position)}},Au=class{constructor(e){this.scene=e,this.list=[],this.geo=new Oe(.9,1,64)}spawn(e,t,n=4646655,r=120,i=1.2){let a=new V(this.geo,new se({color:n,transparent:!0,blending:2,depthWrite:!1,side:2}));a.position.copy(e),t&&a.quaternion.copy(t),this.scene.add(a),this.list.push({m:a,t:0,dur:i,maxR:r})}update(e){for(let t=this.list.length-1;t>=0;t--){let n=this.list[t];n.t+=e;let r=n.t/n.dur;n.m.scale.setScalar(1+r*n.maxR),n.m.material.opacity=(1-r)*.9,r>=1&&(this.scene.remove(n.m),n.m.material.dispose(),this.list.splice(t,1))}}},ju={w:70,rim:260,run:170,river:14,spires:0,terrace:0,mamp:1,fly:55,meander:.35,rough:1,rw:0,bank:0,dropL:0,dropR:0,cliffW:24,gap:0,bore:0},Mu=Object.keys(ju),Nu=Math.PI/180;function Pu(e,t,n=2){let r=e.length,i=e,a=new Float32Array(r);for(let o=0;o<n;o++){let n=0;for(let e=-t;e<=t;e++)n+=i[Math.min(r-1,Math.max(0,e))];for(let e=0;e<r;e++)a[e]=n/(2*t+1),n+=i[Math.min(r-1,e+t+1)]-i[Math.max(0,e-t)];let o=i;i=a,a=o===e?new Float32Array(r):o}return i}var Fu=class{constructor(e){let t=this.ds=e.ds||8;if(e.loop){this._loop(e);return}let n=e.lead??900,r=e.tail??900,i=[{len:n,turn:0,dy:0,_pad:!0},...e.segs,{len:r,turn:0,dy:0,_pad:!0}],a=0;for(let e of i)a+=e.len;let o=this.n=Math.ceil(a/t)+1;this.length=(o-1)*t,this.s0=n,this.s1=this.length-r;let s=new Float32Array(o),c=new Float32Array(o),l={};for(let e of Mu)l[e]=new Float32Array(o);this.tags=[];let u={...ju,...e.defaults||{}},d=0,f=0,p=(e.start.heading||0)*Nu;for(let e of i){for(let t of Mu)e[t]!==void 0&&(u[t]=e[t]);let n=Math.max(1,Math.round(e.len/t)),r=-(e.turn||0)*Nu/n,i=(e.dy||0)/e.len;e.tag&&this.tags.push({tag:e.tag,s0:f,s1:f+e.len,seg:e});for(let e=0;e<n&&d<o;e++,d++){p+=r,s[d]=p,c[d]=i;for(let e of Mu)l[e][d]=u[e]}f+=e.len}for(;d<o;d++){s[d]=p,c[d]=0;for(let e of Mu)l[e][d]=u[e]}let m=Math.max(2,Math.round((e.smooth||110)/t));this.head=Pu(s,m);let h=Pu(c,m);this.ch={};for(let e of Mu)this.ch[e]=Pu(l[e],m);this.px=new Float32Array(o),this.py=new Float32Array(o),this.pz=new Float32Array(o);let g=e.start.x||0,_=e.start.y||0,v=e.start.z||0;for(let e=0;e<o;e++)this.px[e]=g,this.py[e]=_,this.pz[e]=v,g+=Math.sin(this.head[e])*t,v+=Math.cos(this.head[e])*t,_+=h[e]*t;this.riverT=new Float32Array(o);for(let n=0;n<o;n++){let r=n*t;this.riverT[n]=(e.riverSide??0)*(this.ch.w[n]+this.ch.river[n])+(Math.sin(r*.0041+1.3)*.6+Math.sin(r*.0093+4.1)*.4)*this.ch.w[n]*this.ch.meander[n]}this.bounds={minX:1/0,maxX:-1/0,minZ:1/0,maxZ:-1/0,minY:1/0,maxY:-1/0};for(let e=0;e<o;e++){let t=this.bounds;t.minX=Math.min(t.minX,this.px[e]),t.maxX=Math.max(t.maxX,this.px[e]),t.minZ=Math.min(t.minZ,this.pz[e]),t.maxZ=Math.max(t.maxZ,this.pz[e]),t.minY=Math.min(t.minY,this.py[e]),t.maxY=Math.max(t.maxY,this.py[e])}}_loop(e){let t=this.period=e.period||0,n=this.ds,r=e.segs.map(e=>({...e})),i=Math.max(2,Math.round((e.smooth||110)/n)),a=[];r.forEach((e,t)=>{e.fit&&!e.turn&&a.push(t)});let o=(e,t,n=2)=>{let r=e.length,i=e,a=new Float32Array(r);for(let o=0;o<n;o++){let n=0;for(let e=-t;e<=t;e++)n+=i[(e%r+r)%r];for(let e=0;e<r;e++)a[e]=n/(2*t+1),n+=i[(e+t+1)%r]-i[((e-t)%r+r)%r];let o=i;i=a,a=o===e?new Float32Array(r):o}return i},s=null,c=()=>{let a=r.map(e=>Math.max(1,Math.round(e.len/n))),s=0;for(let e of a)s+=e;let c=new Float32Array(s),l=new Float32Array(s),u={},d=new Int32Array(s);for(let e of Mu)u[e]=new Float32Array(s);let f={...ju,...e.defaults||{}},p=0,m=0;r.forEach((e,t)=>{for(let t of Mu)e[t]!==void 0&&(f[t]=e[t]);let n=-(e.turn||0)*Nu/a[t],r=(e.dy||0)/e.len;m+=n*a[t];for(let e=0;e<a[t];e++,p++){c[p]=n,l[p]=r,d[p]=t;for(let e of Mu)u[e][p]=f[e]}});let h=t?0:Math.sign(m||1)*Math.PI*2,g=(h-m)/s;Math.abs(h-m)>.02&&console.warn(`[track] loop turns ${(m/Nu).toFixed(1)} deg, not ${t?0:360}: spreading the difference`);for(let e=0;e<s;e++)c[e]+=g;let _=o(c,i),v=o(l,i),y=0;for(let e=0;e<s;e++)y+=v[e];y/=s;let b=new Float32Array(s+1),x=new Float32Array(s+1),S=new Float32Array(s+1),C=new Float32Array(s+1),w=(e.start.heading||0)*Nu,T=e.start.x||0,E=e.start.z||0,D=e.start.y||0;for(let e=0;e<=s;e++)w+=_[e%s],b[e]=w,x[e]=T,S[e]=E,C[e]=D,T+=Math.sin(w)*n,E+=Math.cos(w)*n,D+=(v[e%s]-y)*n;let O={};for(let e of Mu)O[e]=o(u[e],i);return{N:s,cnts:a,head:b,px:x,pz:S,py:C,ch:O,lapTurn:h,segAt:d,ex:x[s]-x[0]-t,ez:S[s]-S[0]}};if(s=c(),a.length>=2)for(let e=0;e<12&&Math.hypot(s.ex,s.ez)>n*.75;e++){let e=a.slice(0,2).map(e=>{let t=0;for(let n=0;n<e;n++)t+=s.cnts[n];let n=t+(s.cnts[e]>>1);return[Math.sin(s.head[n]),Math.cos(s.head[n])]}),t=e[0][0]*e[1][1]-e[0][1]*e[1][0];if(Math.abs(t)<.05){console.warn(`[track] loop: the two fit straights are nearly parallel`);break}let i=(-s.ex*e[1][1]+s.ez*e[1][0])/t,o=(-e[0][0]*s.ez+e[0][1]*s.ex)/t;r[a[0]].len=Math.max(n*4,r[a[0]].len+i),r[a[1]].len=Math.max(n*4,r[a[1]].len+o),s=c()}let l=s.N,u=Math.hypot(s.ex,s.ez);u>n*3&&console.warn(`[track] loop does not close: ${u.toFixed(1)} m left over (mark two straights { fit: true })`),this.closeError=u,this.fitLengths=a.map(e=>r[e].len);for(let e=0;e<=l;e++)s.px[e]-=s.ex*e/l,s.pz[e]-=s.ez*e/l;let d=Math.round((e.overlap??160)/n),f=this.n=l+2*d+1;this.loop=!0,this.lapN=l,this.lapLength=l*n,this.length=(f-1)*n,this.s0=d*n,this.s1=this.s0+l*n,this.lapTurn=s.lapTurn,this.head=new Float32Array(f),this.px=new Float32Array(f),this.py=new Float32Array(f),this.pz=new Float32Array(f),this.ch={};for(let e of Mu)this.ch[e]=new Float32Array(f);this.riverT=new Float32Array(f);for(let n=0;n<f;n++){let r=n-d,i=Math.floor(r/l),a=r-i*l;this.head[n]=s.head[a]+i*s.lapTurn,this.px[n]=s.px[a]+i*t,this.py[n]=s.py[a],this.pz[n]=s.pz[a];for(let e of Mu)this.ch[e][n]=s.ch[e][a];let o=a/l*Math.PI*2;this.riverT[n]=(e.riverSide??0)*(this.ch.w[n]+this.ch.river[n])+(Math.sin(o*3+1.3)*.6+Math.sin(o*7+4.1)*.4)*this.ch.w[n]*this.ch.meander[n]}this.tags=[];let p=this.s0;r.forEach((e,t)=>{let r=s.cnts[t]*n;e.tag&&this.tags.push({tag:e.tag,s0:p,s1:p+r,seg:e}),p+=r}),this.bounds={minX:1/0,maxX:-1/0,minZ:1/0,maxZ:-1/0,minY:1/0,maxY:-1/0};for(let e=0;e<f;e++){let t=this.bounds;t.minX=Math.min(t.minX,this.px[e]),t.maxX=Math.max(t.maxX,this.px[e]),t.minZ=Math.min(t.minZ,this.pz[e]),t.maxZ=Math.max(t.maxZ,this.pz[e]),t.minY=Math.min(t.minY,this.py[e]),t.maxY=Math.max(t.maxY,this.py[e])}}wrap(e){if(!this.loop)return e;let t=this.lapLength;return this.s0+((e-this.s0)%t+t)%t}_idx(e){let t=Math.min(this.n-1.001,Math.max(0,e/this.ds)),n=Math.floor(t);return[n,t-n]}x(e){let[t,n]=this._idx(e);return this.px[t]+(this.px[t+1]-this.px[t])*n}y(e){let[t,n]=this._idx(e);return this.py[t]+(this.py[t+1]-this.py[t])*n}z(e){let[t,n]=this._idx(e);return this.pz[t]+(this.pz[t+1]-this.pz[t])*n}heading(e){let[t,n]=this._idx(e);return this.head[t]+(this.head[t+1]-this.head[t])*n}val(e,t){let n=e===`riverT`?this.riverT:this.ch[e],[r,i]=this._idx(t);return n[r]+(n[r+1]-n[r])*i}grade(e){let[t]=this._idx(e);return(this.py[t+1]-this.py[t])/this.ds}curvature(e){let[t]=this._idx(e);return(this.head[t+1]-this.head[t])/this.ds}point(e,t=0,n=0,r=new v){let i=this.heading(e);return r.set(this.x(e)-Math.cos(i)*t,this.y(e)+n,this.z(e)+Math.sin(i)*t)}tangent(e,t=new v){let n=this.heading(e),r=this.grade(e);return t.set(Math.sin(n),r,Math.cos(n)).normalize()}right(e,t=new v){let n=this.heading(e);return t.set(-Math.cos(n),0,Math.sin(n))}quat(e,t=new ft){let n=this.heading(e),r=Math.atan(this.grade(e));return t.setFromEuler(new S(-r,n,0,`YXZ`))}project(e,t,n=-1,r={}){let i=this.n,a=this.ds,o=0,s=i-2;if(n>=0){let e=Math.floor(n/a);o=Math.max(0,e-40),s=Math.min(i-2,e+60)}let c=1/0,l=o,u=n>=0?1:4;for(let n=o;n<=s;n+=u){let r=e-this.px[n],i=t-this.pz[n],a=r*r+i*i;a<c&&(c=a,l=n)}if(u>1)for(let n=Math.max(0,l-4);n<=Math.min(i-2,l+4);n++){let r=e-this.px[n],i=t-this.pz[n],a=r*r+i*i;a<c&&(c=a,l=n)}let d=l*a,f=0,p=1/0;for(let n=Math.max(0,l-1);n<=Math.min(i-2,l);n++){let r=this.px[n],i=this.pz[n],o=this.px[n+1]-r,s=this.pz[n+1]-i,c=((e-r)*o+(t-i)*s)/(o*o+s*s);c=Math.min(1,Math.max(0,c));let l=r+o*c,u=i+s*c,m=e-l,h=t-u,g=Math.hypot(m,h);g<p&&(p=g,d=(n+c)*a,f=m*-s+h*o>0?g:-g)}return r.s=d,r.t=f,r.d=p,r}},Iu={wallK:2.2,wallRough:15,micro:1.5,floorBump:5,riverDepth:5,terraceH:38,terraceLedge:.5,mtnFreq:1/2600,mtnAmp:620,mtnSeed:[0,0],spireCell:180,spireH:[70,190],spireR:[12,26],tree:{thresh:.42,slopeMax:.4,line:340},layers:{rock:`cliff`,ground:`ground`,cover:`snow`},pal:{rock1:9077624,rock2:7301730,rock3:0xa39a8a,grnd1:5598004,grnd2:8029250,cover:0xf4f7ff,scree:8090726,wet:3815988,forest:2044704},rockLo:.3,rockHi:.5,coverAlt:1e6,coverSoft:80,coverSlope:.5,coverGloss:.5,strataScale:.035,strataAmt:.4,forestAmt:.6,tex:[.022,.085,.045,1]},Lu=`
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  vec3 noised(vec2 x){
    vec2 p = floor(x), f = fract(x);
    vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0), du = 30.0*f*f*(f*(f-2.0)+1.0);
    float a = hash12(p), b = hash12(p+vec2(1,0)), c = hash12(p+vec2(0,1)), d = hash12(p+vec2(1,1));
    return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
  }
  const mat2 M2 = mat2(0.8,-0.6,0.6,0.8);
  float fbm(vec2 p, int oct){ float a = 0.0, b = 0.5, t = 0.0; for(int i=0;i<8;i++){ if(i>=oct) break; a += b*noised(p).x; t += b; b *= 0.5; p = M2*p*2.03; } return a/t; }
  float eroded(vec2 p){ float a = 0.0, b = 1.0; vec2 d = vec2(0.0); for(int i=0;i<11;i++){ vec3 n = noised(p); d += n.yz; a += b*n.x/(1.0+dot(d,d)); b *= 0.5; p = M2*p*2.0; } return a; }
  float ridged(vec2 p){ float a = 0.0, b = 0.5, t = 0.0; for(int i=0;i<5;i++){ float n = 1.0-abs(noised(p).x*2.0-1.0); a += b*n*n; t += b; b *= 0.5; p = M2*p*2.1; } return a/t; }
`,Ru=`
  uniform vec4 uCity;    // block size (m), street gap (m), min height, max height
  uniform vec4 uCity2;   // density, style (1 neon city, 2 station), origin x, origin z
  vec4 cityLot(vec2 wp, out float r3, out vec2 centre){
    float B = uCity.x; vec2 g = (wp - uCity2.zw) / B; vec2 id = floor(g); vec2 f = (g - id) * B;
    float r0 = hash12(id + 3.1);
    vec2 ls = vec2(B); vec2 lf = f; vec2 lid = id; vec2 lo = id * B;
    if (r0 < 0.38) { float k = floor(f.x / (B*0.5)); ls.x = B*0.5; lf.x = f.x - k*B*0.5; lid = id*2.0 + vec2(k, 0.37); lo.x += k*B*0.5; }
    else if (r0 < 0.72) { float k = floor(f.y / (B*0.5)); ls.y = B*0.5; lf.y = f.y - k*B*0.5; lid = id*2.0 + vec2(0.61, k); lo.y += k*B*0.5; }
    centre = uCity2.zw + lo + ls*0.5;
    float inset = min(min(lf.x, ls.x - lf.x), min(lf.y, ls.y - lf.y));
    r3 = hash12(lid + 41.3);
    return vec4(inset, min(ls.x, ls.y), hash12(lid + 7.7), hash12(lid + 19.3));
  }
  float cityHeightRel(vec4 L, float r3, float far01){
    if (r3 > uCity2.x) return 0.0;
    float tall = mix(uCity.z, uCity.w, pow(L.z, 2.4)) * mix(0.45, 1.0, far01);
    float g = uCity.y * 0.5;
    float h = step(g, L.x) * tall;
    h += step(g + L.y*0.16, L.x) * tall * 0.3 * step(0.4, L.w);
    h += step(L.y*0.36, L.x) * tall * 0.22 * step(0.72, L.w);
    return h;
  }
`,zu=`
  uniform sampler2D tField; uniform sampler2D tParam;
  uniform vec2 uOrigin; uniform float uFieldCell; uniform float uFieldR; uniform float uBaseY;
  uniform vec2 uParam;   // ds between param texels, texel count
  uniform float uWarp; uniform float uLoop; uniform vec2 uEnds;
  // noise coordinate that runs along the course: wrapped onto a circle on a closed lap, so there is no scar where it closes
  vec2 alongP(float s, float k, float ox, float oy){
    if (uLoop > 0.0) { float a = s / uLoop * 6.2831853, r = uLoop * k / 6.2831853; return vec2(cos(a) * r + ox, sin(a) * r + oy); }
    return vec2(s * k + ox, oy);
  }
  struct Valley { float d; float t; float s; float x; float floorY; float w; float rim; float run; float rv; float dRiver; float ch; float far; vec4 P1; vec4 P2; vec4 P3; };
  vec4 fieldAt(vec2 wp){
    vec2 fp = (wp - uOrigin) / uFieldCell - 0.5;
    vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tField, 0) - 1;
    vec4 a = texelFetch(tField, clamp(i0, ivec2(0), mx), 0), b = texelFetch(tField, clamp(i0+ivec2(1,0), ivec2(0), mx), 0);
    vec4 c = texelFetch(tField, clamp(i0+ivec2(0,1), ivec2(0), mx), 0), d = texelFetch(tField, clamp(i0+ivec2(1,1), ivec2(0), mx), 0);
    vec4 r = mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
    vec4 n = a; if (abs(b.r) < abs(n.r)) n = b; if (abs(c.r) < abs(n.r)) n = c; if (abs(d.r) < abs(n.r)) n = d;
    float ds = max(max(abs(a.g-n.g), abs(b.g-n.g)), max(abs(c.g-n.g), abs(d.g-n.g)));
    if (ds > 300.0) return n;
    return r;
  }
  void params(float s, out vec4 P0, out vec4 P1, out vec4 P2){
    float f = clamp(s / uParam.x, 0.0, uParam.y - 1.001); int i = int(f); float fr = f - float(i);
    P0 = mix(texelFetch(tParam, ivec2(i,0), 0), texelFetch(tParam, ivec2(i+1,0), 0), fr);
    P1 = mix(texelFetch(tParam, ivec2(i,1), 0), texelFetch(tParam, ivec2(i+1,1), 0), fr);
    P2 = mix(texelFetch(tParam, ivec2(i,2), 0), texelFetch(tParam, ivec2(i+1,2), 0), fr);
  }
  vec4 param3(float s){ float f = clamp(s / uParam.x, 0.0, uParam.y - 1.001); int i = int(f); return mix(texelFetch(tParam, ivec2(i,3), 0), texelFetch(tParam, ivec2(i+1,3), 0), f - float(i)); }   // [td] dropL, dropR, cliffW, gap
  Valley valley(vec2 wp){
    Valley v; vec4 f = fieldAt(wp); vec4 P0, P1, P2; params(f.g, P0, P1, P2);
    v.t = f.r; v.s = f.g; v.d = abs(f.r);
    if (uEnds.y > 0.5) P2.z *= 1.0 - smoothstep(6.0, 50.0, max(-f.g, f.g - uEnds.x));      // no road bed past the ends of the course
    v.P1 = P1; v.P2 = P2; v.P3 = param3(f.g);
    v.far = smoothstep(uFieldR*0.6, uFieldR*0.97, v.d);
    v.floorY = mix(f.b, uBaseY, v.far);
    v.w = P0.x; v.rim = P0.y; v.run = P0.z; v.rv = P0.w;
    float wa = fbm(wp*0.0033 + 11.3, 4) - 0.5;
    float wb = fbm(wp*0.016 + 3.7, 3) - 0.5;
    float dd = v.d + (wa*(v.w*0.45 + 30.0) + wb*16.0) * uWarp;
    float side = sign(f.r) * 37.0;
    float sw = v.s + wa*260.0;                                   // slightly sheared so flutes are not perfectly radial
    float butt = (ridged(alongP(sw, 0.0042, side, 1.7)) - 0.5) * v.run * 0.34 + (fbm(alongP(sw, 0.017, side, 5.0), 3) - 0.5) * v.run * 0.16;
    float trib = smoothstep(0.80, 0.94, fbm(alongP(v.s, 0.0016, side*0.7, 9.3), 2) * 1.25);
    dd += butt * P2.x * smoothstep(v.w*0.5, v.w + v.run*0.3, v.d) - trib * uWarp * v.run * 0.55 * smoothstep(v.w*0.8, v.w*1.2, v.d);
    v.x = max(dd - v.w, 0.0) / v.run;
    v.dRiver = abs(f.r - P1.w + wb*v.rv*0.9*uWarp);
    v.ch = v.rv > 0.5 ? 1.0 - smoothstep(v.rv*0.55, v.rv*1.3, v.dRiver) : 0.0;
    return v;
  }
`,Bu=Ru+`
#ifdef TG_SINK
  uniform vec4 uSink, uSink2;   // [isl4] the baked field's bounds (x0, z0, x1, z1); the sea floor it sinks to, the width of the fall (m)
#endif
#ifdef TG_VOLC
  uniform vec4 uVolc;    // centre x, z, summit height above the foot (m), -
  uniform vec4 uVolc2;   // crater radius (share of the foot radius), crater depth (m), gully depth (m), profile exponent
  uniform float uVolR[64];
  float volcR(float a){ float f = (a / 6.2831853 + 0.5) * 64.0; float fl = floor(f); int i = int(fl); int i0 = i - (i / 64) * 64, i1 = (i + 1) - ((i + 1) / 64) * 64; return mix(uVolR[i0], uVolR[i1], f - fl); }
  #ifdef TG_VOLC_DEM
  uniform sampler2D tVolDem; uniform vec4 uVolD;   // [isl] real volcano heights (0..1); foot radius as a share of the model's half-width, rotation (rad)
  float demAt(vec2 q){
    ivec2 sz = textureSize(tVolDem, 0); vec2 fp = (q * 0.5 + 0.5) * vec2(sz) - 0.5; vec2 fl = floor(fp), f = fp - fl; ivec2 i0 = ivec2(fl), mx = sz - 1;
    float a = texelFetch(tVolDem, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tVolDem, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r;
    float c = texelFetch(tVolDem, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r, d = texelFetch(tVolDem, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
  #endif
  #ifdef TG_VOLC_E
  uniform sampler2D tVolE; uniform vec4 uVolE;   // [isl2] smooth road-height surface (Terrain._roadSurface): origin x, z, cell (m), -
  float volE(vec2 wp){
    vec2 fp = (wp - uVolE.xy) / uVolE.z; ivec2 sz = textureSize(tVolE, 0); fp = clamp(fp, vec2(0.0), vec2(sz) - 1.001);
    vec2 fl = floor(fp), f = fp - fl; ivec2 i0 = ivec2(fl); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(texelFetch(tVolE, i0, 0).r, texelFetch(tVolE, i0 + ivec2(1, 0), 0).r, f.x), mix(texelFetch(tVolE, i0 + ivec2(0, 1), 0).r, texelFetch(tVolE, i0 + ivec2(1, 1), 0).r, f.x), f.y);
  }
  #endif
  float smin1(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float volcano(vec2 wp){
    vec2 d = wp - uVolc.xy; float r = length(d), a = atan(d.y, d.x); vec2 dir = d / max(r, 0.001);
    float R = volcR(a) * (1.0 + (fbm(dir * 2.6 + 7.0, 3) - 0.5) * 0.14);
    float u = r / R; if (u >= 1.0) return 0.0;
    float H = uVolc.z, p = uVolc2.w;
    #ifdef TG_VOLC_DEM
    float cs = cos(uVolD.y), sn = sin(uVolD.y); vec2 q = mat2(cs, sn, -sn, cs) * (dir * u) * uVolD.x;
    float h = H * demAt(q) * (1.0 - smoothstep(0.5, 1.0, u)) * (1.0 - smoothstep(0.86, 1.0, u));   // the real mountain, tapered into the foot so it meets the coast plain
    #else
    float h = H * pow(1.0 - u, p);
    #endif
    // gullies: V-shaped, deepest on the mid flanks; the finer set only starts lower down, where the slope gathers more water
    float wa = (fbm(dir * 3.3 + r * 0.0021, 3) - 0.5) * 5.5 + (fbm(wp * 0.0042 + 3.0, 3) - 0.5) * 3.0;
    float g1 = abs(sin(a * 19.0 + wa)), g2 = abs(sin(a * 47.0 + wa * 1.6 + 2.0)), g3 = abs(sin(a * 103.0 + wa * 2.3 + 5.0));
    float amp = 0.55 + 0.9 * fbm(dir * 6.0 + 21.0, 2);
    float env = smoothstep(uVolc2.x * 1.1, 0.3, u) * (1.0 - smoothstep(0.62, 0.97, u));
    float gul = (1.0 - g1) * 0.55 + (1.0 - g2) * 0.3 * smoothstep(0.25, 0.5, u) + (1.0 - g3) * 0.15 * smoothstep(0.4, 0.65, u);
    h -= uVolc2.z * amp * env * (gul - 0.35) * (0.4 + 0.6 * pow(1.0 - u, 0.6));
    // crater: a bowl under an uneven rim, breached on one side
    #ifndef TG_VOLC_DEM
    float uc = uVolc2.x * (1.0 + (fbm(dir * 2.2 + 3.0, 2) - 0.5) * 0.35);
    float rimH = H * pow(1.0 - uc, p);
    float bowl = rimH - uVolc2.y * (1.0 - pow(min(u / uc, 1.6), 2.2));
    h = smin1(h, bowl, 9.0);
    h -= uVolc2.y * 0.45 * smoothstep(0.55, 0.98, dot(dir, normalize(vec2(0.62, -0.78)))) * (1.0 - smoothstep(uc * 0.8, uc * 2.4, u));
    #endif
    // parasitic cinder cones
    for (int k = 0; k < 4; k++) {
      float ka = float(k) * 1.71 - 2.2, ku = 0.5 + 0.22 * fract(float(k) * 0.618 + 0.3);
      vec2 c = uVolc.xy + vec2(cos(ka), sin(ka)) * volcR(ka) * ku;
      float cr = 46.0 + 22.0 * fract(float(k) * 0.37), dc = length(wp - c) / cr;
      if (dc < 1.0) { float ch = (18.0 + 14.0 * fract(float(k) * 0.71)) * pow(1.0 - dc, 1.4) - 7.0 * (1.0 - smoothstep(0.0, 0.3, dc)); h += max(ch, 0.0); }
    }
    // blocky lava lumps, strongest low down where the flows ended
    h += (fbm(wp * 0.021 + 9.0, 4) - 0.5) * 7.0 * smoothstep(0.15, 0.6, u) * (1.0 - smoothstep(0.85, 1.0, u));
    return max(h, 0.0);
  }
#endif

  uniform vec4 uWall;    // k, roughness, micro, floor bump
  uniform vec4 uTerr;    // terrace height, ledge fraction, river depth, rim far
  uniform vec4 uMtn;     // freq, amp, seed x, seed y
  uniform vec4 uSpire;   // cell, hmin, hmax, rmin
  uniform float uSpireR; // rmax
  uniform vec2 uMtnRamp; // valley coordinate where the mountains start to rise, and where they are at full height
  
#ifdef TG_SIDE
  uniform sampler2D tSide; uniform vec4 uSideMap;   // origin x, z, cell (m), -
  uniform vec4 uSide2;   // cut bank slope (rise per m), fill bank slope, shoulder (m beyond the paved edge), slope detail (m)
  #ifdef TG_CRUMBLE
  uniform vec4 uSide3;   // [cc2] crumbling sea bluff: how far slumps bite into the brow (m), their spacing (m), talus apron (m), -
  #endif
  float sideM(vec2 wp){
    vec2 fp = (wp - uSideMap.xy) / uSideMap.z; ivec2 sz = textureSize(tSide, 0); fp = clamp(fp, vec2(0.0), vec2(sz) - 1.001);
    vec2 fl = floor(fp), f = fp - fl; ivec2 i0 = ivec2(fl);
    float a = texelFetch(tSide, i0, 0).r, b = texelFetch(tSide, i0 + ivec2(1, 0), 0).r, c = texelFetch(tSide, i0 + ivec2(0, 1), 0).r, d = texelFetch(tSide, i0 + ivec2(1, 1), 0).r;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float heightSide(vec2 wp, Valley v){
    float M = sideM(wp);
    float open = smoothstep(v.P2.z + 6.0, v.P2.z + 60.0, v.d);
    // spurs and gullies running down the slope, lumps, and a fine break-up nearer the road
    float face = clamp(v.P1.x, 0.0, 1.0);   // [gapB] 'face' segments (the spires channel: side maps have none): stacked switchbacks on one even slope
    M += ((ridged(wp * 0.0042 + 3.0) - 0.45) * uSide2.w * open + (fbm(wp * 0.013 + 7.0, 4) - 0.5) * uSide2.w * 0.55 * open) * (1.0 - 0.85 * face) + (fbm(wp * 0.06 + 2.0, 3) - 0.5) * 1.6 * smoothstep(v.P2.z + 3.0, v.P2.z + 14.0, v.d);
    #ifdef TG_BENCHFLY
    float bench = v.P2.y;                                                      // [outback] side.benchFly: the bench width per position (the track's fly channel)
    #else
    float bench = uSide2.z;
    #endif
    float bore = v.P2.w, e0 = v.P2.z + mix(bench, 6.0, bore), x = max(v.d - e0, 0.0);   // the trench stands well clear of the tunnel shell (coarse clipmap rings must not poke through the lining)
    float dr = v.t < 0.0 ? v.P3.x : v.P3.y, cliff = smoothstep(0.5, 6.0, dr) * (1.0 - v.far);
    float kUp = mix(uSide2.x * (0.85 + 0.5 * fbm(wp * 0.02 + 5.0, 2)), 60.0, bore), kDn = mix(mix(uSide2.y, 4.5, cliff), 60.0, bore);
    kUp = mix(kUp, 0.52, face); kDn = mix(kDn, 0.52, face);   // [gapB] a face: the ramps off each leg meet the next leg's halfway, no benches and walls
    float h = v.floorY + clamp(M - v.floorY, -x * kDn, x * kUp);
    #ifdef TG_BENCHFLY
    // [outback] an escarpment on the right of the road where the track's rough channel carries its height (m): a sandstone
    // cliff band a little way up the cut bank, its foot and lip wandering, ledges in the face
    if (v.P2.x > 0.1 && v.t > 0.0) {
      float c0 = 7.0 + 9.0 * fbm(wp * 0.012 + 3.0, 2), wv = 3.0 + 4.0 * fbm(wp * 0.04 + 1.0, 2);
      float kc = smoothstep(c0, c0 + wv, x), led = smoothstep(c0 + wv * 0.45, c0 + wv * 0.55, x) * 0.12;
      h += v.P2.x * (0.7 + 0.6 * fbm(wp * 0.008 + 7.0, 3)) * (kc * 0.88 + led) * (1.0 - v.far);
    }
    #endif
    float hNat = h;                                                            // [gapB] the ground before the cliff caps it (see below)
    if (cliff > 0.0) {                                                         // a sheer face of at least dr metres, then the slope below
      float cw = max(v.P3.z, 4.0), d2 = x + (fbm(wp * 0.05 + 61.0, 3) - 0.5) * 2.4;
      #ifdef TG_CRUMBLE
      // [cc2] a sea bluff never has a clean edge: slump scars bite back into the brow, rills notch it, and the top metre or
      // two is soft terrace sand rounded over the rock (a convex lip, then the sheer bedded face)
      float slump = pow(1.0 - abs(noised(wp / uSide3.y + 31.0).x * 2.0 - 1.0), 3.0), rill = pow(1.0 - abs(fbm(wp * 0.21 + 5.0, 2) * 2.0 - 1.0), 6.0);
      d2 += slump * uSide3.x + rill * 0.9 + (fbm(wp * 0.33 + 17.0, 2) - 0.5) * 0.8;
      // [gapE] uSide3.w: metres beyond the paved edge that stay solid ground (the guardrail's posts stand in it): the brow
      // and its slumps begin past it, easing in over 2.5 m
      if (uSide3.w > 0.0) d2 = min(d2, 0.3 + 40.0 * smoothstep(uSide3.w, uSide3.w + 2.5, v.d - v.P2.z));
      #endif
      float k = smoothstep(0.3, 0.3 + dr / 4.5, d2) * (1.0 - smoothstep(cw + dr * 1.5, cw + dr * 3.0, x));
      float crag = (ridged(wp * 0.07 + 7.0) - 0.5) * min(dr * 0.1, 3.0) * k * (1.0 - k) * 4.0;
      #ifdef TG_CRUMBLE
      k = mix(k, sqrt(k), 0.35 * smoothstep(0.0, 0.25, k) * (1.0 - smoothstep(0.25, 0.6, k)));          // rounded soft lip over the rock
      crag += (fbm(wp * 0.16 + 3.0, 3) - 0.5) * 2.2 * k * (1.0 - k) * 4.0;                                // blocky bedded face
      float apron = uSide3.z * smoothstep(0.85, 1.0, k) * (0.6 + 0.8 * fbm(wp * 0.09 + 2.0, 2));            // fallen blocks and sand at the foot
      h = min(h, v.floorY - dr * k * cliff + crag + apron * cliff);
      #else
      h = min(h, v.floorY - dr * k * cliff + crag);
      #endif
    }
    // [gapB] the cliff's cap (nothing above the road on the drop side) ends some way out instead of holding the ground at road
    // level wherever this leg is the nearest: past the foot of the face plus 30-110 m the natural slope comes back, with a
    // wandering edge. It used to stop only where another leg became the nearest one, so the hill rose there as one vertical
    // wall along a straight line (Coastal Cliffs: two sheer slabs either side of a flat by the bridge, "a perfect cut").
    if (cliff > 0.0) { float far0 = max(v.P3.z, 4.0) + dr * 3.0 + 30.0 + (fbm(wp * 0.012 + 44.0, 3) - 0.5) * 40.0; h = mix(h, max(h, hNat), smoothstep(far0, far0 + 80.0, x)); }
    if (v.P3.w > 0.01) { float gd = max(v.P3.x, v.P3.y) + (fbm(wp * 0.03 + 9.0, 3) - 0.5) * 8.0; h = mix(h, min(h, v.floorY - gd), v.P3.w * (1.0 - smoothstep(TG_GORGE0, TG_GORGE1, v.d)) * (1.0 - v.far)); }   // a gorge under a bridge
    if (uEnds.y > 0.5) h = mix(h, M, smoothstep(60.0, 300.0, max(-v.s, v.s - uEnds.x)));   // no bench along the path field's run-out past the ends
    h += (fbm(wp * 0.11 + 40.0, 3) - 0.5) * uWall.z * smoothstep(0.0, 4.0, x);
    if (v.P2.z > 0.1) h -= 0.3 * (1.0 - smoothstep(v.P2.z + 0.2, v.P2.z + 1.6, v.d));
    return h;
  }
#endif

  float heightOf(vec2 wp, Valley v){
    #ifdef TG_SIDE
    return heightSide(wp, v);
    #endif
    #ifdef TG_VOLC_E
    float fRoad = v.floorY;                                                    // [isl2] the road's own height: sea cliffs drop from it
    v.floorY = mix(v.floorY, volE(wp), smoothstep(v.P2.z + 2.5, v.P2.z + 12.0, v.d) * (1.0 - smoothstep(140.0, 260.0, v.d)));   // [isl2] legs at different heights: the ground between them is one smooth surface, not a step on the halfway line
    #endif
    float xc = clamp(v.x, 0.0, 1.0);
    float xt = xc*xc/(xc+0.05);                          // soft toe where wall meets floor
    float prof = 1.0 - pow(1.0 - min(xt, 1.0), uWall.x);
    float n1 = fbm(wp*0.0017 + 5.1, 3);
    float rim = mix(v.rim*(0.72+0.56*n1), uTerr.w, smoothstep(1.4, 4.0, v.x));
    float rel = prof * rim;
    // mountains beyond the rim
    float m = eroded(wp*uMtn.x + uMtn.zw);
    float mf = smoothstep(uMtnRamp.x, uMtnRamp.y, v.x);
    rel += uMtn.y * v.P1.z * m * mf;
    // wall roughness (buttresses, gullies)
    float rg = ridged(wp*0.0065 + 2.0);
    rel += (rg - 0.45) * uWall.y * 2.2 * v.P2.x * smoothstep(0.03, 0.4, v.x);
    rel += (fbm(wp*0.03, 4) - 0.5) * uWall.y * v.P2.x * smoothstep(0.0, 0.25, v.x);
    // stepped strata
    float terr = v.P1.y * smoothstep(0.02, 0.14, xc);
    if (terr > 0.001) {
      float T = uTerr.x * (0.7 + 0.6*fbm(wp*0.004 + 9.0, 2));
      float k = rel / T; float fk = fract(k);
      float st = (floor(k) + smoothstep(uTerr.y, 1.0 - uTerr.y*0.25, fk)) * T;
      rel = mix(rel, st, terr);
    }
    float h = v.floorY + rel;
    // valley floor: meadows + river channel
    float bank = smoothstep(0.0, 1.0, v.dRiver / (v.rv*2.5 + 1.0));
    float offRoad = v.P2.z > 0.1 ? smoothstep(v.P2.z + 1.0, v.P2.z + 7.0, v.d) : 1.0;
    h += (fbm(wp*0.011 + 17.0, 4) - 0.5) * uWall.w * bank * (1.0 - xc) * offRoad;
    if (v.P2.z > 0.1) h -= 0.3 * (1.0 - smoothstep(v.P2.z + 0.2, v.P2.z + 1.6, v.d));
    h -= v.ch * uTerr.z * (1.0 - smoothstep(0.0, 0.2, v.x));
    // rock towers standing on the valley floor
    if (v.P1.x > 0.01 && v.far < 0.5) {
      vec2 g = wp / uSpire.x; vec2 id = floor(g);
      for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
        vec2 c = id + vec2(float(i), float(j)); vec2 r2 = hash22(c + 3.3);
        if (hash12(c + 71.7) > v.P1.x) continue;
        vec2 p = (c + 0.2 + r2*0.6) * uSpire.x;
        float rad = mix(uSpire.w, uSpireR, hash12(c + 9.1));
        float hgt = mix(uSpire.y, uSpire.z, hash12(c + 23.5));
        float dist = length(wp - p) + (fbm(wp*0.05, 2) - 0.5) * rad * 0.7;
        float q = 1.0 - smoothstep(rad*0.45, rad*1.9, dist);     // flared base
        float shaft = 1.0 - smoothstep(rad*0.55, rad*0.95, dist);
        float cap = 1.0 - smoothstep(rad*0.75, rad*1.15, dist);
        float sp = q*q*hgt*0.22 + shaft*hgt*0.6 + cap*hgt*0.18*step(0.5, hash12(c + 51.0)) + shaft*hgt*0.18;
        float inside = 1.0 - smoothstep(v.w*0.75, v.w*1.05, v.d);
        float clearRiver = smoothstep(v.rv*1.2, v.rv*2.2 + 6.0, v.dRiver);
        h = max(h, v.floorY + sp*inside*clearRiver);
      }
    }
    h += (fbm(wp*0.11 + 40.0, 3) - 0.5) * uWall.z * smoothstep(0.0, 0.1, v.x + (1.0 - bank)*0.0) * offRoad;
    if (uCity.x > 0.0) {
      float r3; vec2 c; vec4 Lt = cityLot(wp, r3, c);
      vec4 fc = fieldAt(c); vec4 Q0, Q1, Q2; params(fc.g, Q0, Q1, Q2);
      float dc = abs(fc.r);
      if (dc > Q0.x * 0.6 + Lt.y * 0.5 && abs(fc.r - Q1.w) > Q0.w * 1.3 + Lt.y * 0.6) {
        float base = mix(fc.b, uBaseY, smoothstep(uFieldR*0.6, uFieldR*0.97, dc));
        float ch = cityHeightRel(Lt, r3, smoothstep(Q0.x, Q0.x + Q0.z, dc));
        if (ch > 0.0) h = max(h, base + 2.0 + ch);
      }
    }
    #ifdef TG_VOLC
    h += volcano(wp) * smoothstep(v.P2.z + 7.0, v.P2.z + 42.0, v.d);          // [isl] the island's stratovolcano, kept off every leg of the road
    #endif
    float dr = v.t < 0.0 ? v.P3.x : v.P3.y;                                    // [td] one-sided drop: flat to the shoulder, then a steep face down
    if (dr > 0.01) {
      float e0 = v.P2.z + 4.5, cw = max(v.P3.z, 4.0);
      float d2 = v.d + (fbm(wp*0.021 + 61.0, 3) - 0.5) * cw * 0.5;             // the cliff edge wanders, never inside the shoulder
      float k = max(smoothstep(e0 + cw*0.25, e0 + cw*1.25, d2), v.P3.w * smoothstep(0.0, 2.0, dr));
      float crag = (ridged(wp*0.045 + 7.0) - 0.5) * min(dr*0.12, 5.0) * k * (1.0 - k) * 4.0;
      #ifdef TG_VOLC_E
      h = mix(h, min(h, fRoad), k) - dr*k + crag - min(max(v.d - e0 - cw*1.25, 0.0) * 0.08, 6.0) * k;
      #else
      h = mix(h, min(h, v.floorY), k) - dr*k + crag - min(max(v.d - e0 - cw*1.25, 0.0) * 0.08, 6.0) * k;
      #endif
    }
    #ifdef TG_SINK
    // [isl4] an island: whatever the field holds at its edge goes down under the sea before it gets there (the clipmap
    // repeats the edge out to the horizon: land at the edge became endless flats awash at sea level, fighting the water)
    { vec2 e2 = min(wp - uSink.xy, uSink.zw - wp); float de = min(e2.x, e2.y) + (fbm(wp * 0.006 + 13.0, 3) - 0.5) * uSink2.y * 0.6;
      h = mix(uSink2.x, h, smoothstep(uSink2.y * 0.15, uSink2.y, de)); }
    #endif
    return h;
  }
`,Vu=`
  uniform sampler2D tH, tHB; uniform float uOutCell; uniform vec4 uShA, uShB, uShC;
  #ifdef TG_LEDGE
  uniform vec4 uShD;   // [rr] tread share on gentle ground, tread share on steep walls, joint spacing (m), how far the riser jogs at a joint
  #endif
  #ifdef TG_RIBS
  uniform vec4 uShE;   // [gp] buttress relief (m, horizontal), buttress spacing (m), crag size (m), crag relief (m, horizontal)
  #endif
  // uShA: band height (m), grade of the wooded benches, share of a band's width that is bench, how much of the wall is banded at least (0..1)
  // uShB: metres the bands wander, dip of the beds, flute depth (m), flute spacing (m)
  // uShC: gully depth (m), grade where shaping starts, grade where it is complete, surface roughness (m)
  float hT(ivec2 p){ return texelFetch(tH, clamp(p, ivec2(0), textureSize(tH, 0) - 1), 0).r; }
  float hB(ivec2 p){ return texelFetch(tHB, clamp(p, ivec2(0), textureSize(tHB, 0) - 1), 0).r; }
  float smin(float a, float b, float e){ float h = max(e - abs(a - b), 0.0) / e; return min(a, b) - h * h * e * 0.25; }
  float smax(float a, float b, float e){ float h = max(e - abs(a - b), 0.0) / e; return max(a, b) + h * h * e * 0.25; }
  void main(){
    ivec2 p = ivec2(gl_FragCoord.xy); vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp);
    float h0 = hT(p);
    float w = v.P2.z > 0.1 ? smoothstep(v.P2.z + 8.0, v.P2.z + 19.0, v.d) : 1.0;
    if (v.rv > 0.5) w *= smoothstep(v.rv * 1.3 + 2.0, v.rv * 1.3 + 12.0, v.dRiver);
    if (w < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
    // everything below is built on a 5 m low-pass of the surface and from features several cells wide, so no edge can
    // follow the facets of the path field or alias on the height grid
    int g3 = int(max(1.0, floor(3.0 / uOutCell + 0.5)));
    float hb = hB(p);
    vec2 gr = vec2(hB(p + ivec2(g3, 0)) - hB(p - ivec2(g3, 0)), hB(p + ivec2(0, g3)) - hB(p - ivec2(0, g3))) / (2.0 * float(g3) * uOutCell);
    float g0 = length(gr);
    float steep = smoothstep(uShC.y, uShC.z, g0) * w;
    if (steep < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
    // bands of cliff over wooded talus slopes. They wander and dip (never level contour lines), fade in and out along
    // the wall, and give way to a rubble cone wherever a gully comes down.
    float wl = (fbm(wp * 0.0045 + 3.1, 3) - 0.5) * 2.0;
    float off = wl * uShB.x + dot(wp, vec2(0.7, 0.5)) * uShB.y;
    float rg = 1.0 - abs(noised(wp * 0.017 + 17.0).x * 2.0 - 1.0); float chute = rg * rg * rg;
    float banded = max(uShA.w, smoothstep(0.4, 0.64, fbm(wp * 0.0052 + 61.0, 3))) * (1.0 - smoothstep(0.3, 0.8, chute));
    banded *= mix(1.0 - smoothstep(1.1, 2.1, v.x), 1.0, uShA.w);        // the high faces behind the valley rim stay plain slopes (stacked bands read as stripes from afar)
    float T = uShA.x * (0.75 + 0.5 * fbm(wp * 0.0031 + 27.0, 2));
    #ifdef TG_LEDGE
    // [rr] canyon-country ledges (Red Rock): every bed is a near-level tread of talus and pavement ending in a short sheer
    // riser. On gentle ground the treads are broad and the risers steep (the stair-stepped benches of the Colorado Plateau),
    // on steep walls the faces take most of the height. The riser line jogs in and out along two sets of vertical joints.
    float k = (hb - uBaseY + off) / T + 64.0; float id = floor(k), f = k - id;
    vec2 jw = wp + vec2(fbm(wp * 0.02 + 8.0, 2), fbm(wp * 0.02 + 19.0, 2)) * 7.0;
    vec2 ja = vec2(dot(jw, vec2(0.866, 0.5)), dot(jw, vec2(-0.5, 0.866))) / uShD.z;           // joint sets ~N60E and N30W
    vec2 jc = floor(ja), jf = fract(ja); vec2 js = smoothstep(0.0, 0.12, jf) * (1.0 - smoothstep(0.88, 1.0, jf));
    float jog = mix(hash12(jc + id * 1.7) - 0.5, hash12(jc + vec2(0.5) + id * 1.7) - 0.5, 0.35) * js.x * js.y;
    float u = clamp(mix(uShD.x, uShD.y, smoothstep(0.25, 1.4, g0)) + (hash12(vec2(id, 7.3)) - 0.5) * 0.1 + jog * uShD.w, 0.3, 0.95);
    float q = mix(1.0, min(uShA.y / max(g0, 0.05), 1.0), banded);
    q = mix(q, 1.0, step(hash12(vec2(id, 4.1)), 0.3) * 0.8);          // about a third of the beds are slope-formers (shale): no ledge
    float S = (1.0 - u * q) / (1.0 - u), e = 0.035;
    float o = smax(f * q, u * q + (f - u) * S, e);
    o = smin(o, 1.0 - (1.0 - f) * q, e);
    o = smin(o, f * S, e) + e * 0.25;
    o += 0.09 * pow(smoothstep(u - 0.3, u + 0.01, f), 2.0) * (1.0 - smoothstep(u, 1.0, f)) * banded;   // talus wedge banked against the foot
    o -= 0.04 * (1.0 - js.x * js.y) * smoothstep(u, u + 0.05, f);                                     // joints notch the faces
    float h = (id + o - 64.0) * T - off + uBaseY;
    float face = smoothstep(u - 0.03, u + 0.03, f) * banded + (1.0 - banded) * 0.6;
    #else
    float k = (hb - uBaseY + off) / T + 64.0; float id = floor(k), f = k - id;
    float u = clamp(uShA.z + (hash12(vec2(id, 7.3)) - 0.5) * 0.3 + (fbm(wp * 0.013 + 5.0, 2) - 0.5) * 0.3, 0.3, 0.85);
    float q = mix(1.0, min(uShA.y / max(g0, 0.05), 1.0), banded);
    float S = (1.0 - u * q) / (1.0 - u), e = 0.14;
    float o = smax(f * q, u * q + (f - u) * S, e);            // rounded foot of the face
    o = smin(o, 1.0 - (1.0 - f) * q, e);                      // rounded brow, approaching the next bench
    o = smin(o, f * S, e) + e * 0.25;                         // ... and just past it
    float h = (id + o - 64.0) * T - off + uBaseY;
    float face = smoothstep(u - 0.1, u + 0.1, f) * banded + (1.0 - banded) * 0.6;
    #endif
    // flutes and buttresses on the faces, the gullies themselves, and broad lumps: all smooth and wider than 4 cells
    h += (fbm(wp / uShB.w + 4.0, 3) - 0.5) * 2.0 * uShB.z * face;
    h += (0.18 - chute) * uShC.x + (fbm(wp * 0.011 + 41.0, 3) - 0.5) * uShC.x * 1.4;
    h += (fbm(wp * 0.15 + 3.0, 2) - 0.5) * 2.0 * uShC.w * mix(0.35, 1.0, face);
    #ifdef TG_RIBS
    {
      // [gp] Glacier Pass: big walls are never planar. Buttresses and couloirs (domain-warped ridged noise, ~46 m apart)
      // with crags on them; offsets are horizontal metres (scaled by the grade), so a 70 deg wall
      // gets as much relief as a 40 deg one and its brow wanders. Fixed world axes (a frame turning with the local slope
      // swirled into marbling on the domes); calmer on the far walls, where the grid is coarse.
      float gk = clamp(g0, 0.6, 3.5) * (1.0 - 0.6 * smoothstep(260.0, 560.0, v.d));
      vec2 rp = (wp + vec2(fbm(wp * 0.006 + 2.0, 2), fbm(wp * 0.006 + 9.0, 2)) * 40.0) / uShE.y;
      float rb = 1.0 - abs(fbm(rp + 11.0, 3) * 2.0 - 1.0);
      h += (rb * rb - 0.4) * 2.0 * uShE.x * gk;
      h += (fbm(wp / uShE.z + 7.0, 3) - 0.5) * 2.0 * uShE.w * gk * (0.5 + rb);
    }
    #endif
    gl_FragColor = vec4(mix(h0, h, steep), 0.0, 0.0, 1.0);
  }
`,Hu=new Float32Array(256).map((e,t)=>{let n=t/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});function Uu(e,t,n,r){let i=e.length,a=t*t*4,o=new Uint8Array(a*i),s=new Uint8Array(a*i),c=[],l=[],u=document.createElement(`canvas`);u.width=u.height=t;let d=u.getContext(`2d`,{willReadFrequently:!0}),p=e=>(d.setTransform(1,0,0,-1,0,t),d.drawImage(e,0,0,t,t),d.getImageData(0,0,t,t).data);e.forEach((e,r)=>{let i=p(e.col),u=p(e.arm),d=p(e.nrm),f=e.h?p(e.h):null,m=r*a,h=0,g=0,_=0,v=0;for(let e=0;e<a;e+=4)o[m+e]=i[e],o[m+e+1]=i[e+1],o[m+e+2]=i[e+2],o[m+e+3]=u[e+1],s[m+e]=d[e],s[m+e+1]=d[e+1],s[m+e+2]=u[e],s[m+e+3]=n?u[e+2]:f?f[e]:u[e],g+=Hu[i[e]],_+=Hu[i[e+1]],v+=Hu[i[e+2]];h=g*.2126+_*.7152+v*.0722,c.push(h/(t*t)),l.push([g/(t*t),_/(t*t),v/(t*t)])});let m=(e,n)=>{let a=new B(e,t,t,i);return a.format=st,a.type=h,a.colorSpace=n?Dt:``,a.wrapS=a.wrapT=k,a.magFilter=pe,a.minFilter=f,a.generateMipmaps=!0,a.anisotropy=r,a.needsUpdate=!0,a};return{col:m(o,!0),nrm:m(s,!1),mean:c,meanCol:l}}var Wu=`
  uniform sampler2D tH; uniform float uCell;
  float hAt(vec2 wp){
    vec2 fp = (wp - uOrigin) / uCell - 0.5;
    vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tH, 0) - 1;
    float a = texelFetch(tH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tH, clamp(i0+ivec2(1,0), ivec2(0), mx), 0).r;
    float c = texelFetch(tH, clamp(i0+ivec2(0,1), ivec2(0), mx), 0).r, d = texelFetch(tH, clamp(i0+ivec2(1,1), ivec2(0), mx), 0).r;
    return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
  }
`,Gu=`void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;function Ku(e,t,{type:n=O,format:r=st,depth:i=!1,linear:a=!1,mips:o=!1}={}){let s=a?pe:Ce,c=new Wt(e,t,{type:n,format:r,depthBuffer:i,magFilter:s,minFilter:o?f:s,generateMipmaps:o,wrapS:Lt,wrapT:Lt});return c.texture.colorSpace=``,c}function qu(e,t,n){let r=[],i=[],a=(e,t,n)=>(r.push(e,t,n),r.length/3-1);for(let r=0;r<n;r++){let n=e*(1<<r),o=t/2,s=2*t+1,c=new Int32Array(s*s).fill(-1),l=(e,r)=>{let i=(r+t)*s+(e+t);return c[i]<0&&(c[i]=a(e*n,0,r*n)),c[i]},u=(e,t)=>r>0&&e>=-o&&e<o&&t>=-o&&t<o,d=n*3+4,f=(e,t,r,o)=>{let s=l(e,t),c=l(r,o),u=a(e*n,d,t*n),f=a(r*n,d,o*n);i.push(s,u,c,c,u,f)};for(let e=-t;e<t;e++)for(let n=-t;n<t;n++){if(u(n,e))continue;let a=l(n,e),o=l(n,e+1),s=l(n+1,e),c=l(n+1,e+1);i.push(a,o,s,s,o,c),n===-t&&f(n,e,n,e+1),n===t-1&&f(n+1,e,n+1,e+1),e===-t&&f(n,e,n+1,e),e===t-1&&f(n,e+1,n+1,e+1),r>0&&(u(n+1,e)&&f(n+1,e,n+1,e+1),u(n-1,e)&&f(n,e,n,e+1),u(n,e+1)&&f(n,e+1,n+1,e+1),u(n,e-1)&&f(n,e,n+1,e))}}let o=new ut;o.setAttribute(`position`,new vt(r,3));let s=new Float32Array(r.length);for(let e=1;e<s.length;e+=3)s[e]=1;return o.setAttribute(`normal`,new ht(s,3)),o.setIndex(new ht(new Uint32Array(i),1)),o.boundingSphere=new Ge(new v,1e6),o}var Ju=class{constructor(e,t,n,r={}){this.gl=e,this.track=t,this.biome={...Iu,...n,pal:{...Iu.pal,...n.pal||{}},tree:{...Iu.tree,...n.tree||{}},layers:{...Iu.layers,...n.layers||{}}},this.sunDir=(r.sunDir||new v(.4,.35,.5)).clone().normalize();let i=r.maxTexels||8e6,a=r.margin||1500,o=t.bounds,s=o.maxX-o.minX+a*2,c=o.maxZ-o.minZ+a*2,l=Math.min(e.capabilities.maxTextureSizeHW||e.capabilities.maxTextureSize,8192),u=Math.max(r.cell||4,Math.sqrt(s*c/i),s/l,c/l);u=Math.ceil(u*4)/4,this.cell=u,this.nx=Math.ceil(s/u/4)*4,this.nz=Math.ceil(c/u/2)*2,this.ox=o.minX-a,this.oz=o.minZ-a,this.sx=this.nx*u,this.sz=this.nz*u,this.baseY=n.baseY??(o.minY+o.maxY)/2,this.fieldR=r.fieldR||1700,this.smoothFar=!!r.smoothFar,this.margin=a,this.extendEnds=r.extendEnds??!!n.ground,this.clipN=r.clipN||128,this.clipLevels=r.clipLevels||6,this.tier=r.tier??(this.clipN<=80?0:this.clipN<=104?1:2),n.ground&&!r.keepClip&&(this.clipN=this.clipN>=160?128:this.tier===2?96:this.tier===1?80:64)}bake(){let e=this.gl,t=this.track,n=this.biome,{nx:r,nz:i,cell:a,ox:o,oz:s}=this,c=e.getRenderTarget(),l=e.toneMapping,u=e.autoClear,d=e.getClearColor(new U),f=e.getClearAlpha();e.toneMapping=0,e.autoClear=!0;let p=new St,m=new Qe,g=new V(new ut);g.geometry.setAttribute(`position`,new vt([-1,-1,0,3,-1,0,-1,3,0],3)),g.frustumCulled=!1,p.add(g);let _=(t,n,r,i)=>{g.material=new et({vertexShader:Gu,fragmentShader:n,uniforms:r,defines:i||{},depthTest:!1,depthWrite:!1,blending:0}),e.setRenderTarget(t),e.render(p,m),g.material.dispose()},y=r/2,b=i/2,x=a*2,S=this.fieldR,C=Ku(y,b,{depth:!0});{let n=[-1,-.59,-.31,-.153,-.076,-.035,-.015,0,.015,.035,.076,.153,.31,.59,1].map(e=>e*S),r=Math.max(1,Math.round(Math.min(16,S/100)/t.ds)),i=n.length,a=[],c=t.n-1,l=!!(t.loop&&t.lapLength>0),u=l?Math.round(t.s0/t.ds):0,d=l?Math.min(c,Math.round(t.s1/t.ds)):c;for(let e=u;e<d;e+=r)a.push([t.px[e],t.pz[e],t.py[e],t.head[e],e*t.ds,0]);a.push([t.px[d],t.pz[d],t.py[d],t.head[d],d*t.ds,0]);let f=Math.hypot(t.px[u]-t.px[d],t.pz[u]-t.pz[d]);if(this.loop=l?t.lapLength:t.closed||f<Math.max(6,t.ds*3)?c*t.ds+f:0,this.ends=null,this.loop)f>.01&&a.push([t.px[u],t.pz[u],t.py[u],t.head[u],d*t.ds+f,0]);else if(this.extendEnds){let e=this.margin*2.2,n=r*t.ds,i=Math.min(c,Math.max(1,Math.round(30/t.ds))),o=Math.max(-.05,Math.min(.05,(t.py[i]-t.py[0])/(i*t.ds))),s=Math.max(-.05,Math.min(.05,(t.py[c]-t.py[c-i])/(i*t.ds))),l=[],u=[];for(let r=n;r<=e;r+=n){let e=t.head[0],n=t.head[c],i=Math.min(r*.8,220);l.unshift([t.px[0]-Math.sin(e)*r,t.pz[0]-Math.cos(e)*r,t.py[0]-o*r,e,-r,i]),u.push([t.px[c]+Math.sin(n)*r,t.pz[c]+Math.cos(n)*r,t.py[c]+s*r,n,c*t.ds+r,i])}a.unshift(...l),a.push(...u),this.ends={ext:e,g0:o,g1:s}}let p=a.length,h=new Float32Array(p*i*3),_=new Float32Array(p*i*3),y=[];for(let e=0;e<p;e++){let t=a[e],r=-Math.cos(t[3]),o=Math.sin(t[3]);for(let a=0;a<i;a++){let s=(e*i+a)*3,c=n[a];h[s]=t[0]+r*c,h[s+1]=t[1]+o*c,h[s+2]=Math.min(Math.abs(c)+t[5],S),_[s]=c,_[s+1]=t[4],_[s+2]=t[2]}if(e<p-1)for(let t=0;t<i-1;t++){let n=e*i+t,r=n+1,a=n+i,o=a+1;y.push(n,a,r,r,a,o)}}let b=new ut;b.setAttribute(`position`,new ht(h,3)),b.setAttribute(`aData`,new ht(_,3)),b.setIndex(y);let x=new et({uniforms:{uMap:{value:new E(o,s,1/this.sx,1/this.sz)},uR:{value:S}},vertexShader:`attribute vec3 aData; varying vec3 vData; uniform vec4 uMap; uniform float uR; void main(){ vData = aData; vec2 uv = (position.xy - uMap.xy) * uMap.zw; gl_Position = vec4(uv*2.0-1.0, position.z/uR*1.8-0.95, 1.0); }`,fragmentShader:`varying vec3 vData; void main(){ gl_FragColor = vec4(vData, 1.0); }`,side:2,blending:0,depthTest:!0,depthWrite:!0}),w=new V(g.geometry,new et({uniforms:{uFar:{value:new v(S*1.5,0,this.baseY)}},vertexShader:`void main(){ gl_Position = vec4(position.xy, 0.999, 1.0); }`,fragmentShader:`uniform vec3 uFar; void main(){ gl_FragColor = vec4(uFar, 1.0); }`,blending:0}));w.frustumCulled=!1;let T=new V(b,x);T.frustumCulled=!1;let D=new St;D.add(w),D.add(T),e.setRenderTarget(C),e.setClearColor(0,1),e.clear(),e.render(D,m),b.dispose(),x.dispose(),w.material.dispose()}let w=Math.min(t.n,4096),T=t.length/(w-1),D=new Float32Array(w*4*4);for(let e=0;e<w;e++){let n=e*T,r=e=>t.val(e,n);D.set([r(`w`),r(`rim`),r(`run`),r(`river`)],e*4),D.set([r(`spires`),r(`terrace`),r(`mamp`),t.val(`riverT`,n)],(w+e)*4),D.set([r(`rough`),r(`fly`),r(`rw`),r(`bore`)],(2*w+e)*4),D.set([r(`dropL`),r(`dropR`),r(`cliffW`),r(`gap`)],(3*w+e)*4)}let k=new oe(D,w,4,st,O);k.needsUpdate=!0;let A={tField:{value:C.texture},tParam:{value:k},uOrigin:{value:new H(o,s)},uFieldCell:{value:x},uFieldR:{value:S},uBaseY:{value:this.baseY},uParam:{value:new H(T,w)},uCell:{value:a},uOutCell:{value:a},uWarp:{value:n.warp??1},uLoop:{value:this.loop||0},uEnds:{value:new H(t.length,+!!this.ends)},uWall:{value:new E(n.wallK,n.wallRough,n.micro,n.floorBump)},uTerr:{value:new E(n.terraceH,n.terraceLedge,n.riverDepth,n.rimFar??280)},uMtn:{value:new E(n.mtnFreq,n.mtnAmp,n.mtnSeed[0],n.mtnSeed[1])},uSpire:{value:new E(n.spireCell,n.spireH[0],n.spireH[1],n.spireR[0])},uSpireR:{value:n.spireR[1]},uMtnRamp:{value:new H(...n.mtnRamp||[.08,1.6])},tH:{value:null},uCity:{value:new E(n.city?n.city.block*a:0,n.city?n.city.gap*a:0,n.city?n.city.h[0]:0,n.city?n.city.h[1]:0)},uCity2:{value:new E(n.city?n.city.density:0,n.city?n.city.style:0,o,s)}},j=null;if(this.volcano=null,n.volcano&&t.loop){let e=n.volcano,c=Math.round(t.s0/t.ds),l=Math.round(t.s1/t.ds),u=0,d=0,f=0;for(let e=c;e<l;e+=2)u+=t.px[e],d+=t.pz[e],f++;u/=f,d/=f,u+=(e.shift||[0,0])[0],d+=(e.shift||[0,0])[1];let p=new Float32Array(64).fill(1e9);for(let e=c;e<l;e++){let n=t.px[e]-u,r=t.pz[e]-d,i=Math.min(63,Math.floor((Math.atan2(r,n)/(Math.PI*2)+.5)*64));p[i]=Math.min(p[i],Math.hypot(n,r))}let m=Float32Array.from(p,(e,t)=>Math.min(p[(t+64-1)%64],p[t],p[(t+1)%64])),h=Float32Array.from(m,(t,n)=>{let r=0,i=0;for(let e=-3;e<=3;e++){let t=Math.exp(-e*e/4);r+=Math.min(m[(n+e+64)%64],2e3)*t,i+=t}return Math.max(60,Math.min(r/i,m[n])-(e.clear??30))});if(A.uVolc={value:new E(u,d,e.h,0)},A.uVolc2={value:new E(e.crater??.09,e.craterDepth??40,e.gully??14,e.profile??1.7)},A.uVolR={value:Array.from(h)},j={TG_VOLC:1},e.smoothRoad){let e=this._roadSurface(t,c,l,o,s,r*a,i*a),n=new oe(e.data,e.w,e.h,N,O);n.needsUpdate=!0,A.tVolE={value:n},A.uVolE={value:new E(o,s,e.cell,0)},j.TG_VOLC_E=1,this._volETex=n,A.uKeepCliff={value:1}}this.volcano={x:u,z:d,R:h},n.sea&&n.sinkEdge&&(j.TG_SINK=1,A.uSink={value:new E(o,s,o+r*a,s+i*a)},A.uSink2={value:new E(n.sinkEdge.floor??-30,n.sinkEdge.w??180,0,0)});{let e=0,n=0;for(let r=c;r<l;r++)e+=t.py[r],n++;e/=n;let r=0,i=0,a=0,o=[];for(let n=c;n<l;n+=2)t.py[n]>e+7&&(r+=t.px[n],i+=t.pz[n],a++,o.push(n));if(a){r/=a,i/=a;let n=0;for(let e of o)n=Math.max(n,Math.hypot(t.px[e]-r,t.pz[e]-i));this.volcano.climb={x:r,z:i,r:n+40,y:e+5}}}{let e=(t.tags||[]).filter(e=>e.tag===`canyon`);if(e.length){let n=Math.round(Math.min(...e.map(e=>e.s0))/t.ds),r=Math.round(Math.max(...e.map(e=>e.s1))/t.ds),i=[t.px[n],t.pz[n]],a=[t.px[r],t.pz[r]],o=a[0]-i[0],s=a[1]-i[1],c=o*o+s*s||1,l=0;for(let e=n;e<=r;e++){let n=Math.max(0,Math.min(1,((t.px[e]-i[0])*o+(t.pz[e]-i[1])*s)/c));l=Math.max(l,Math.hypot(t.px[e]-i[0]-o*n,t.pz[e]-i[1]-s*n))}this.volcano.lava={a:i,b:a,r:l+75}}}let g=e.demData;if(g&&g.h&&g.n){let t=new Float32Array(g.n*g.n);for(let e=0;e<t.length;e++)t[e]=g.h[e]/65535;let n=new oe(t,g.n,g.n,N,O);if(n.needsUpdate=!0,A.tVolDem={value:n},A.uVolD={value:new E((e.footM??4300)/g.radius,(e.turn??0)*Math.PI/180,0,0)},j.TG_VOLC_DEM=1,this._demTex=n,e.craterPx){let t=e.craterPx[0]/(g.n/2),n=e.craterPx[1]/(g.n/2),r=A.uVolD.value.x,i=A.uVolD.value.y,a=Math.cos(i),o=Math.sin(i),s=(a*t+o*n)/r,c=(a*n-o*t)/r,l=(Math.atan2(c,s)/(Math.PI*2)+.5)*64,f=Math.floor(l)%64,p=h[f]+(h[(f+1)%64]-h[f])*(l-Math.floor(l));this.volcano.crater={x:u+s*p,z:d+c*p}}}}if(n.side){let e=n.side.surface?n.side.surface(this,n.side):this._sideSurface(n.side),t=new oe(e.data,e.w,e.h,N,O);t.needsUpdate=!0,A.tSide={value:t},A.uSideMap={value:new E(e.ox,e.oz,e.cell,0)},A.uSide2={value:new E(n.side.cut??1.1,n.side.fill??.9,n.side.shoulder??2.2,n.side.detail??14)},j={...j||{},TG_SIDE:1,TG_GORGE0:(n.side.gorge?n.side.gorge[0]:30).toFixed(1),TG_GORGE1:(n.side.gorge?n.side.gorge[1]:90).toFixed(1)},this._sideTex=t,this.side=e,n.side.benchFly&&(j.TG_BENCHFLY=1),n.side.crumble&&(A.uSide3={value:new E(...n.side.crumble)},j.TG_CRUMBLE=1)}let M=Ku(r,i,{format:N});if(_(M,Lu+zu+Bu+`
      uniform float uOutCell;
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); gl_FragColor = vec4(heightOf(wp, v), 0.0, 0.0, 1.0); }`,A,j),A.tH.value=M.texture,this.smoothFar){let e=Ku(r,i,{format:N});_(e,Lu+zu+`uniform sampler2D tH; uniform float uOutCell; uniform float uKeepCliff;
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tH, 0) - 1;
          float h0 = texelFetch(tH, p, 0).r; float w = smoothstep(v.P2.z + 7.0, v.P2.z + 26.0, v.d);
          w *= 1.0 - uKeepCliff * 0.85 * smoothstep(18.0, 36.0, v.t < 0.0 ? v.P3.x : v.P3.y) * (1.0 - smoothstep(60.0, 110.0, v.d));   // [isl2] the high sea cliffs keep their face
          if (w < 0.002) { gl_FragColor = vec4(h0, 0.0, 0.0, 1.0); return; }
          float acc = 0.0, tot = 0.0;
          for (int j = -5; j <= 5; j++) for (int i = -5; i <= 5; i++) { float g = exp(-float(i*i + j*j) / 13.0); acc += texelFetch(tH, clamp(p + ivec2(i, j) * 2, ivec2(0), mx), 0).r * g; tot += g; }
          gl_FragColor = vec4(mix(h0, acc / tot, w), 0.0, 0.0, 1.0); }`,A),M.dispose(),M=e,A.tH.value=M.texture}if(n.shape){let e=n.shape,t=Math.max(1,Math.round(1.6/a)),o=Ku(r,i,{format:N}),s=Ku(r,i,{format:N}),c=`uniform sampler2D tH; uniform ivec2 uDir;
        void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tH, 0) - 1; float acc = 0.0, tot = 0.0;
          for (int i = -5; i <= 5; i++) { float g = exp(-float(i * i) / 12.0); acc += texelFetch(tH, clamp(p + uDir * i, ivec2(0), mx), 0).r * g; tot += g; }
          gl_FragColor = vec4(acc / tot, 0.0, 0.0, 1.0); }`;_(o,c,{tH:A.tH,uDir:{value:new H(t,0)}}),_(s,c,{tH:{value:o.texture},uDir:{value:new H(0,t)}});let l=Ku(r,i,{format:N});_(l,Lu+zu+Vu,{...A,tHB:{value:s.texture},uShA:{value:new E(e.band,e.benchGrade,e.benchShare,e.banded)},uShB:{value:new E(e.warp,e.tilt,e.flute,e.fluteGap)},uShC:{value:new E(e.gully,e.steepLo,e.steepHi,e.rough)},uShD:{value:new E(...e.ledge||[0,0,1,0])},uShE:{value:new E(...e.ribs||[0,1,1,0])}},e.ledge||e.ribs?{...e.ledge?{TG_LEDGE:1}:{},...e.ribs?{TG_RIBS:1}:{}}:void 0),_(o,`uniform sampler2D tH, tA, tB;
        void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tA, 0) - 1; float acc = 0.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) acc += texelFetch(tA, clamp(p + ivec2(i, j), ivec2(0), mx), 0).r * float((2 - abs(i)) * (2 - abs(j)));
          float a = texelFetch(tA, p, 0).r; float changed = clamp(abs(a - texelFetch(tB, p, 0).r) * 2.0, 0.0, 1.0);
          gl_FragColor = vec4(mix(a, acc / 16.0, changed * 0.8), 0.0, 0.0, 1.0); }`,{tA:{value:l.texture},tB:A.tH}),M.dispose(),l.dispose(),s.dispose(),M=o,A.tH.value=M.texture}if(n.roadCap){let e=n.roadCap,c=e.slope??4,l=e.shoulder??1.6,u=e.reach??40,d=new Float32Array(r*i).fill(1e9),f=t.ch.rw,p=t.ch.bank,m=a*.5;for(let e=0;e<t.n-1;e++){let n=f[e];if(!(n>0))continue;let h=Math.max(1,Math.ceil(t.ds/m)),g=Math.abs(Math.tan(p?p[e]:0));for(let f=0;f<h;f++){let p=f/h,_=t.px[e]+(t.px[e+1]-t.px[e])*p,v=t.pz[e]+(t.pz[e+1]-t.pz[e])*p,y=t.py[e]+(t.py[e+1]-t.py[e])*p,b=t.head[e],x=Math.cos(b),S=-Math.sin(b),C=n+l+u;for(let e=-C;e<=C;e+=m){let t=Math.abs(e),u=y-.3-t*g+(t<=n?0:t<=n+l?(t-n)*.2:l*.2+(t-n-l)*c),f=Math.round((_+x*e-o)/a-.5),p=Math.round((v+S*e-s)/a-.5);if(f<0||p<0||f>=r||p>=i)continue;let m=p*r+f;u<d[m]&&(d[m]=u)}}}for(let e of t.holes||[])if(e.t0!=null&&e.depth)for(let n=e.i0-1;n<=e.i1+1;n++)for(let c=0;c<4;c++){let l=c/4,u=t.px[n]+(t.px[n+1]-t.px[n])*l,f=t.pz[n]+(t.pz[n+1]-t.pz[n])*l,p=t.head[n],h=Math.cos(p),g=-Math.sin(p);for(let c=e.t0-.6;c<=e.t1+.6;c+=m){let l=Math.round((u+h*c-o)/a-.5),p=Math.round((f+g*c-s)/a-.5);if(l<0||p<0||l>=r||p>=i)continue;let m=p*r+l,_=t.py[n]-e.depth;_<d[m]&&(d[m]=_)}}let h=new oe(d,r,i,N,O);h.needsUpdate=!0;let g=Ku(r,i,{format:N});_(g,`uniform sampler2D tH, tC; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); gl_FragColor = vec4(min(texelFetch(tH, p, 0).r, texelFetch(tC, p, 0).r), 0.0, 0.0, 1.0); }`,{tH:A.tH,tC:{value:h}}),M.dispose(),M=g,A.tH.value=M.texture,h.dispose(),this.roadCapped=!0}if(this.hMips=0,n.ground&&e.extensions.has(`OES_texture_float_linear`)){let e=new Wt(r,i,{type:O,format:N,depthBuffer:!1,magFilter:Ce,minFilter:ye,generateMipmaps:!0,wrapS:Lt,wrapT:Lt});e.texture.colorSpace=``,_(e,`uniform sampler2D tH; void main(){ gl_FragColor = vec4(texelFetch(tH, ivec2(gl_FragCoord.xy), 0).r, 0.0, 0.0, 1.0); }`,{tH:A.tH}),M.dispose(),M=e,A.tH={value:M.texture},this.hMips=Math.min(this.clipLevels-1,Math.floor(Math.log2(Math.min(r,i)))-2)}{let t=r/4,n=Ku(t,256),a=new Float32Array(t*256*4);this.heights=new Float32Array(r*i);let o={value:0};for(let s=0;s<i;s+=256){o.value=s,_(n,`uniform sampler2D tH; uniform int uRow;
          void main(){ ivec2 p = ivec2(int(gl_FragCoord.x)*4, int(gl_FragCoord.y) + uRow); ivec2 mx = textureSize(tH,0)-1;
            gl_FragColor = vec4(texelFetch(tH, min(p, mx), 0).r, texelFetch(tH, min(p+ivec2(1,0), mx), 0).r, texelFetch(tH, min(p+ivec2(2,0), mx), 0).r, texelFetch(tH, min(p+ivec2(3,0), mx), 0).r); }`,{tH:A.tH,uRow:o});let c=Math.min(256,i-s);e.readRenderTargetPixels(n,0,0,t,c,a),this.heights.set(a.subarray(0,c*r),s*r)}n.dispose()}if(this.volcano){let e=-1e9,t=0,n=this.volcano,r=Math.min(...n.R)*.3;for(let i=-r;i<=r;i+=3)for(let a=-r;a<=r;a+=3){let r=this.height(n.x+a,n.z+i);r>e&&(e=r,t=Math.hypot(a,i))}n.top=e,n.rimR=t,n.floor=this.height(n.x,n.z)}let P=this.sunDir,F=Math.hypot(P.x,P.z),I=Ku(r/2,i/2,{type:Je,format:N,linear:!0});_(I,`uniform vec2 uOrigin; ${Wu} uniform float uOutCell; uniform vec2 uDir; uniform float uTan; uniform float uBaseY;
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; float S = -1e5; float tt = uCell*1.5;
        for (int i=0;i<150;i++){ float hh = hAt(wp + uDir*tt); S = max(S, hh - tt*uTan); tt += uCell*(1.0 + float(i)*0.05); }
        gl_FragColor = vec4(S - uBaseY, 0.0, 0.0, 1.0); }`,{...A,uOutCell:{value:a*2},uDir:{value:new H(P.x/F,P.z/F)},uTan:{value:P.y/F}});let L=Ku(r,i,{type:h,linear:!0,mips:!0});L.texture.anisotropy=4,_(L,Lu+`uniform vec2 uOrigin; ${Wu}
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uCell; float h = hAt(wp);
        float hl = hAt(wp - vec2(uCell,0.0)), hr = hAt(wp + vec2(uCell,0.0)), hd = hAt(wp - vec2(0.0,uCell)), hu = hAt(wp + vec2(0.0,uCell));
        vec3 n = normalize(vec3(hl - hr, 2.0*uCell, hd - hu));
        float occ = 0.0;
        for (int k=0;k<8;k++){ float a = float(k)*0.7853982 + 0.3; vec2 dir = vec2(cos(a), sin(a)); float mx = 0.0;
          for (int j=0;j<5;j++){ float r = uCell*(1.5 + float(j*j)*2.6); mx = max(mx, (hAt(wp + dir*r) - h) / r); }
          occ += mx / sqrt(1.0 + mx*mx); }
        float ao = clamp(1.0 - occ/8.0*1.25, 0.0, 1.0);
        gl_FragColor = vec4(n.xz*0.5+0.5, ao, fbm(wp*0.0013 + 1.7, 4)); }`,A);let ee=null;if(n.ground){let e=Ku(r/2,i/2,{type:h,linear:!0});_(e,`uniform vec2 uOrigin; ${Wu} uniform float uOutCell;
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; float e = max(uCell, 1.5);
          vec2 g = vec2(hAt(wp + vec2(e,0.0)) - hAt(wp - vec2(e,0.0)), hAt(wp + vec2(0.0,e)) - hAt(wp - vec2(0.0,e))) / (2.0 * e);
          gl_FragColor = vec4(smoothstep(0.75, 1.5, length(g)), 0.0, 0.0, 1.0); }`,{...A,uOutCell:{value:a*2}}),ee=Ku(r/2,i/2,{type:h,linear:!0}),_(ee,`uniform sampler2D tS; uniform float uStep;
        void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec2 mx = textureSize(tS, 0) - 1; float acc = 0.0, tot = 0.0;
          for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { float g = exp(-float(i*i + j*j) / 5.0); acc += texelFetch(tS, clamp(p + ivec2(vec2(float(i), float(j)) * uStep), ivec2(0), mx), 0).r * g; tot += g; }
          gl_FragColor = vec4(acc / tot, 0.0, 0.0, 1.0); }`,{tS:{value:e.texture},uStep:{value:Math.max(1,1.6/a)}}),e.dispose()}A.tCliff={value:ee?ee.texture:null};let te=Ku(r/2,i/2,{type:h,linear:!0});_(te,Lu+zu+Wu+Ru+(ee?`#define TG_CLIFF
uniform sampler2D tCliff;
`:``)+`uniform float uOutCell; uniform vec3 uTree;
      void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uOutCell; Valley v = valley(wp); float h = hAt(wp); float e = uCell*1.5;
        float hl = hAt(wp - vec2(e,0.0)), hr = hAt(wp + vec2(e,0.0)), hd = hAt(wp - vec2(0.0,e)), hu = hAt(wp + vec2(0.0,e));
        vec3 n = normalize(vec3(hl - hr, 2.0*e, hd - hu)); float slope = 1.0 - n.y; float yRel = h - v.floorY;
        float patches = smoothstep(uTree.x, uTree.x + 0.2, fbm(wp*0.0052 + 31.0, 4));
        float forest = patches * (1.0 - smoothstep(uTree.y, uTree.y + 0.1, slope)) * (1.0 - smoothstep(uTree.z - 50.0, uTree.z + 50.0, yRel + (fbm(wp*0.004, 3) - 0.5)*160.0));
        float wet = 0.0;
        if (v.rv > 0.5) { forest *= smoothstep(v.rv*1.25, v.rv*1.25 + 12.0, v.dRiver); wet = 1.0 - smoothstep(v.rv*0.9, v.rv*2.2 + 8.0, v.dRiver); }
        if (v.P2.z > 0.1) { forest *= smoothstep(v.P2.z + 4.0, v.P2.z + 11.0, v.d); wet = max(wet, 1.0 - smoothstep(v.P2.z + 0.8, v.P2.z + 4.5, v.d)); }
        float e2 = uCell*3.0;
        float curv = (hAt(wp - vec2(e2,0.0)) + hAt(wp + vec2(e2,0.0)) + hAt(wp - vec2(0.0,e2)) + hAt(wp + vec2(0.0,e2)))*0.25 - h;
        if (uCity.x > 0.0) forest = step(v.floorY + 14.0, h);
        #ifdef TG_CLIFF
        forest *= 1.0 - smoothstep(0.3, 0.55, texture2D(tCliff, gl_FragCoord.xy / vec2(textureSize(tCliff, 0))).r);
        #endif
        gl_FragColor = vec4(clamp(v.x*0.5, 0.0, 1.0), forest, wet, clamp(0.5 + curv*0.05, 0.0, 1.0)); }`,{...A,uOutCell:{value:a*2},uTree:{value:new v(n.tree.thresh,n.tree.slopeMax,n.tree.line)}}),this.maskW=r/2,this.maskH=i/2,this.masks=new Uint8Array(this.maskW*this.maskH*4),e.readRenderTargetPixels(te,0,0,this.maskW,this.maskH,this.masks);let R=null;n.ground&&(R=Ku(r,i,{type:h,linear:!0,mips:!0}),R.texture.anisotropy=4,_(R,Lu+zu+`uniform sampler2D tCliff; uniform float uCell;
        void main(){ vec2 wp = uOrigin + gl_FragCoord.xy * uCell; Valley v = valley(wp);
          float cliff = texture2D(tCliff, gl_FragCoord.xy / vec2(textureSize(tCliff, 0) * 2)).r;
          float road = v.P2.z > 0.1 ? clamp((v.d - v.P2.z) / 24.0, 0.0, 1.0) : 1.0;
          float river = v.rv > 0.5 ? 1.0 - smoothstep(v.rv * 0.9, v.rv * 1.5 + 7.0, v.dRiver) : 0.0;
          float pn = fbm(wp * 0.034 + 13.0, 4) * 0.62 + fbm(wp * 0.15 + 2.0, 3) * 0.38;
          gl_FragColor = vec4(road, cliff, river, clamp((pn - 0.5) * 1.9 + 0.5, 0.0, 1.0)); }`,A),ee.dispose()),e.setRenderTarget(c),e.toneMapping=l,e.autoClear=u,e.setClearColor(d,f),C.dispose(),k.dispose(),this._sideTex&&(this._sideTex.dispose(),this._sideTex=null),this.hRT=M,this.sRT=I,this.nRT=L,this.mRT=te,this.gRT=R;let z=oc.uniforms;return z.tAtShadow.value=I.texture,z.uAtMap.value.set(o,s,1/this.sx,1/this.sz),z.uAtShadow.value.set(1,this.baseY,this.biome.shadowSoft??5,0),this.buildMesh(),this}_roadSurface(e,t,n,r,i,a,o){let s=Math.ceil(a/8)+1,c=Math.ceil(o/8)+1,l=[],u=[];for(let r=t;r<n;r+=3)l.push(e.px[r],e.pz[r],e.py[r]),u.push(e.py[r]);let d=l.length/3,f=u.sort((e,t)=>e-t)[u.length>>1],p=new Map,m=(e,t)=>e*65536+t;for(let e=0;e<d;e++){let t=m(Math.floor(l[e*3]/100),Math.floor(l[e*3+1]/100));p.has(t)||p.set(t,[]),p.get(t).push(e)}let h=new Float32Array(s*c),g=1/144400**2;for(let e=0;e<c;e++)for(let t=0;t<s;t++){let n=r+t*8,a=i+e*8,o=Math.floor(n/100),c=Math.floor(a/100),u=g,d=g*f;for(let e=-5;e<=5;e++)for(let t=-5;t<=5;t++){let r=p.get(m(o+t,c+e));if(r)for(let e of r){let t=l[e*3]-n,r=l[e*3+1]-a,i=t*t+r*r;if(i>176400)continue;let o=Math.sqrt(i),s=o<260?1:1-(o-260)/160,c=s*s/((i+225)*(i+225));u+=c,d+=c*l[e*3+2]}}h[e*s+t]=d/u}return{data:h,w:s,h:c,cell:8}}_sideSurface(e){let t=this.track,n=e.cell||8,r=Math.ceil(this.sx/n)+1,i=Math.ceil(this.sz/n)+1,a=this.ox,o=this.oz,s=Math.hypot(e.up[0],e.up[1])||1,c=e.up[0]/s,l=e.up[1]/s,u=e.rise??.45,d=e.fall??.6,f=e.crest??160,p=e.floor??t.bounds.minY-200,m=[],h=[],g=[],_=[];for(let e=0;e<t.n;e+=2)m.push(t.px[e]),h.push(t.pz[e]),g.push(t.py[e]),_.push(e*t.ds);let v=t.n-1;if(!t.loop)for(let e=8;e<1600;e+=8)for(let[n,r]of[[0,-1],[v,1]]){let i=t.head[n];m.push(t.px[n]+Math.sin(i)*e*r),h.push(t.pz[n]+Math.cos(i)*e*r),g.push(t.py[n]),_.push(n*t.ds+e*r)}let y=m.length,b=Math.ceil(this.sx/48)+1,x=Math.ceil(this.sz/48)+1,S=Array.from({length:b*x},()=>[]);for(let e=0;e<y;e++){let t=Math.floor((m[e]-a)/48),n=Math.floor((h[e]-o)/48);t>=0&&n>=0&&t<b&&n<x&&S[n*b+t].push(e)}let C=(e,t)=>{let n=Math.floor((e-a)/48),r=Math.floor((t-o)/48),i=1e18,s=-1;for(let a=0;a<Math.max(b,x)&&!(s>=0&&(a-1)*48>Math.sqrt(i));a++)for(let o=r-a;o<=r+a;o++)for(let c=n-a;c<=n+a;c++)if(!(Math.max(Math.abs(c-n),Math.abs(o-r))!==a||c<0||o<0||c>=b||o>=x))for(let n of S[o*b+c]){let r=e-m[n],a=t-h[n],o=r*r+a*a;o<i&&(i=o,s=n)}if(s<0)for(let n=0;n<y;n++){let r=e-m[n],a=t-h[n],o=r*r+a*a;o<i&&(i=o,s=n)}return s},w=new Float32Array(r*i),T=new Float32Array(r*i),E=new Float32Array(r*i),D=(e,t,n)=>-Math.log(Math.exp(-e/n)+Math.exp(-t/n))*n,O=null;if(e.flanks){let t=-l,n=c,r=[],i=1e9,a=-1e9;for(let e=0;e<y;e++){let t=m[e]*c+h[e]*l;t<i&&(i=t),t>a&&(a=t)}for(let e=0;e<64;e++)r.push([1e9,-1e9]);let o=e=>Math.max(0,Math.min(63,Math.floor((e-i)/(a-i+.001)*64)));for(let i=0;i<y;i++){let a=m[i]*c+h[i]*l,s=m[i]*t+h[i]*n,u=e.flanks.reach??120;for(let e=o(a-u);e<=o(a+u);e++)s<r[e][0]&&(r[e][0]=s),s>r[e][1]&&(r[e][1]=s)}O=(a,s)=>{let u=a*c+s*l,d=a*t+s*n,f=r[o(u)];return f[0]>f[1]?0:Math.max(0,f[0]-d,d-f[1])*(e.flanks.rate??.4)*Math.min(1,Math.max(0,(u-i+60)/160))}}for(let e=0;e<i;e++)for(let t=0;t<r;t++){let i=a+t*n,s=o+e*n,v=C(i,s),y=i-m[v],b=s-h[v],x=y*c+b*l,S=e*r+t,k=g[v]+(x>0?f*Math.tanh(x*u/f):x*d);O&&(k-=O(i,s)),k=-D(-k,-p,25),w[S]=k,T[S]=Math.hypot(y,b),E[S]=_[v]}let k=(e,t)=>{let n=[],a=0;for(let e=-t;e<=t;e++){let r=Math.exp(-e*e/(t*t*.5));n.push(r),a+=r}let o=new Float32Array(r*i),s=new Float32Array(r*i);for(let s=0;s<i;s++)for(let i=0;i<r;i++){let c=0;for(let a=-t;a<=t;a++)c+=e[s*r+Math.min(r-1,Math.max(0,i+a))]*n[a+t];o[s*r+i]=c/a}for(let e=0;e<i;e++)for(let c=0;c<r;c++){let l=0;for(let a=-t;a<=t;a++)l+=o[Math.min(i-1,Math.max(0,e+a))*r+c]*n[a+t];s[e*r+c]=l/a}return s},A=Math.max(2,Math.round((e.blur??36)/n)),j=k(w,A),M=k(j,A*3),N=k(M,A*7),P=new Float32Array(r*i),F=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)};for(let e=0;e<r*i;e++){let t=T[e],n=w[e]+(j[e]-w[e])*F(10,28,t);n+=(M[e]-n)*F(36,130,t),n+=(N[e]-n)*F(150,420,t),P[e]=n}if(e.peaks)for(let t=0;t<i;t++)for(let i=0;i<r;i++){let s=a+i*n,c=o+t*n,l=0;for(let[t,n,r,i]of e.peaks){let e=Math.hypot(s-t,c-n)/i;e<2.5&&(l+=r*Math.exp(-e*e*1.6)*(1+.18*Math.sin(Math.atan2(c-n,s-t)*5+e*3)))}l>0&&(P[t*r+i]+=l*Math.min(1,Math.max(0,(T[t*r+i]-30)/90)))}if(e.edge)for(let t=0;t<i;t++)for(let a=0;a<r;a++){let o=t*r+a,s=F(e.edge,24,Math.min(a,t,r-1-a,i-1-t)*n);s>0&&(P[o]+=((e.edgeY??p-40)-P[o])*s)}typeof e.basin==`function`&&e.basin(P,{w:r,h:i,ox:a,oz:o,cell:n,tr:t});let I=(t.tags||[]).filter(e=>e.tag===`tunnel`),L=[];for(let e of I){let t=L[L.length-1];t&&e.s0<=t.s1+1?t.s1=e.s1:L.push({s0:e.s0,s1:e.s1})}if(L.length){let n=e.spur??15,a=new Float32Array(r*i);for(let e=0;e<r*i;e++)for(let r of L){let i=E[e],o=Math.min(1,Math.max(0,(i-(r.s0-34))/34)),s=Math.min(1,Math.max(0,(r.s1+34-i)/34)),c=Math.min(o,s);if(c<=0)continue;let l=1-Math.min(1,Math.max(0,(T[e]-30)/70)),u=t.y(i)+n*c*c*(3-2*c)*(l*l*(3-2*l));u>a[e]&&(a[e]=u)}let o=k(a,2);for(let e=0;e<r*i;e++)o[e]>P[e]&&(P[e]=o[e])}return{data:P,w:r,h:i,ox:a,oz:o,cell:n}}height(e,t){let{nx:n,nz:r,cell:i,heights:a}=this,o=(e-this.ox)/i-.5,s=(t-this.oz)/i-.5;o=o<0?0:o>n-1.001?n-1.001:o,s=s<0?0:s>r-1.001?r-1.001:s;let c=o|0,l=s|0,u=o-c,d=s-l,f=l*n+c,p=a[f],m=a[f+1],h=a[f+n],g=a[f+n+1];return(p+(m-p)*u)*(1-d)+(h+(g-h)*u)*d}normal(e,t,n,r=0){r=r||this.cell;let i=this.height(e-r,t),a=this.height(e+r,t),o=this.height(e,t-r),s=this.height(e,t+r);return n.set(i-a,2*r,o-s).normalize()}mask(e,t,n){let r=this.cell*2,i=(e-this.ox)/r|0,a=(t-this.oz)/r|0;return i=i<0?0:i>=this.maskW?this.maskW-1:i,a=a<0?0:a>=this.maskH?this.maskH-1:a,this.masks[(a*this.maskW+i)*4+n]/255}raycast(e,t,n=2e3,r=6){let i=e.x,a=e.y,o=e.z,s=a-this.height(i,o);for(let e=r;e<=n;e+=r){i+=t.x*r,a+=t.y*r,o+=t.z*r;let n=a-this.height(i,o);if(n<0)return e-r*(n/(n-s));s=n,e>200&&(r*=1.06)}return-1}buildMesh(){let e=this.biome,t=e.pal,n=t=>e.layerTex&&e.layerTex[t]||cu(t),r=!!(e.ground&&this.gRT&&typeof document<`u`),i=!!e.layerTex&&!r,a=n(i?`rock`:e.layers.rock),o=n(i?`ground`:e.layers.ground),s=n(i?`cover`:e.layers.cover),c=e=>({value:new U(e)}),l=this.uniforms={tTH:{value:this.hRT.texture},uMapV:{value:new E(this.ox,this.oz,1/this.cell,0)},uClip:{value:new H(this.clipN*this.cell,this.hMips||0)},tTN:{value:this.nRT.texture},tTM:{value:this.mRT.texture},tNoise:{value:Gc()},tRockA:{value:a.map},tRockN:{value:a.normal},tGrndA:{value:o.map},tGrndN:{value:o.normal},tCovA:{value:s.map},tCovN:{value:s.normal},uMap:{value:new E(this.ox,this.oz,1/this.sx,1/this.sz)},uRock1:c(t.rock1),uRock2:c(t.rock2),uRock3:c(t.rock3),uGrnd1:c(t.grnd1),uGrnd2:c(t.grnd2),uCover:c(t.cover),uScree:c(t.scree),uWetC:c(t.wet),uForestC:c(t.forest),uLayer:{value:new E(e.rockLo,e.rockHi,e.coverAlt,e.coverSoft)},uLayer2:{value:new E(e.coverSlope,e.strataScale,e.strataAmt,e.forestAmt)},uTex:{value:new E(...e.tex)},uCoverGloss:{value:e.coverGloss},uTreeFar:{value:new H(700,1500)},uCity:{value:new E(e.city?e.city.block*this.cell:0,e.city?e.city.gap*this.cell:0,e.city?e.city.h[0]:0,e.city?e.city.h[1]:0)},uCity2:{value:new E(e.city?e.city.density:0,e.city?e.city.style:0,this.ox,this.oz)},uTime:{value:0}},u=!!e.city;if(r){let t=e.ground,n=this.tier,r=(e,t)=>Array.from({length:6},(n,r)=>t(e[Math.min(r,e.length-1)])),i=this.layerArr=Uu(t.layers,n===0?512:1024,!!t.metalInH,n===0?2:n===1?8:16),a=e=>({value:new v(e[0],e[1],e[2])});Object.assign(l,{tLA:{value:i.col},tLN:{value:i.nrm},tGM:{value:this.gRT.texture},uLS:{value:r(t.tile,e=>1/e)},uLT:{value:r(t.tint,e=>new v(e[0],e[1],e[2]))},uLM:{value:r(i.mean,e=>Math.max(e,.01))},uLC:{value:r(i.meanCol,e=>new v(e[0],e[1],e[2]))},uGA:{value:new E(t.rockLo,t.rockHi,t.scree??1,t.alt??1)},uGB:{value:new E(t.shoulder?t.shoulder[0]:2,t.shoulder?t.shoulder[1]:1.5,t.coverAlt??1e6,t.coverSoft??30)},uGC:{value:new E(t.coverSlope??.4,t.strata??0,t.strataScale??.05,t.streak??0)},uGD:{value:new E(t.sparkle??1,t.wet??0,t.litter??1,t.normal??1.2)},uVarA:a(t.varA||[1,1,1]),uVarB:a(t.varB||[1,1,1]),uStrA:a(t.strA||[1,1,1]),uStrB:a(t.strB||[1,1,1])}),t.coast&&(l.uGJ={value:new E(e.sea?e.sea.level:0,t.coast.beach??2.5,t.coast.terrace??1,t.coast.dip??.05)}),t.dust&&(l.uGDu={value:new E(t.dust.amount??.6,t.dust.alt??0,t.dust.soft??40,t.dust.sparkle??1)}),t.beach&&Object.assign(l,{uGE:{value:new E(e.sea?e.sea.level:0,t.beach.h??3,t.beach.ash?t.beach.ash[0]:1e6,t.beach.ash?t.beach.ash[1]:30)},uGF:{value:new E(t.beach.black??0,t.beach.wet??.9,this.volcano?this.volcano.x:0,this.volcano?this.volcano.z:0)},uGG:{value:this.volcano&&this.volcano.climb?new E(this.volcano.climb.x,this.volcano.climb.z,this.volcano.climb.r,this.volcano.climb.y):new E(0,0,1,1e6)},uGH:{value:this.volcano&&this.volcano.lava?new E(...this.volcano.lava.a,...this.volcano.lava.b):new E(0,0,0,0)},uGI:{value:new E(this.volcano&&this.volcano.lava?this.volcano.lava.r:-1,0,0,0)}})}let d=this.material=new Gt({roughness:1,metalness:0,side:2,envMapIntensity:.35});d.onBeforeCompile=t=>{uc(t),Object.assign(t.uniforms,l),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
          uniform sampler2D tTH; uniform vec4 uMapV; uniform vec2 uClip;
          float terrH(vec2 w){
            // [tg] ring L of the clipmap reads mip L of the heights (uClip.y = 0: always the full-resolution level)
            int lv = int(min(uClip.y, ceil(log2(max(max(abs(position.x), abs(position.z)) / uClip.x, 1.0)))));
            ivec2 sz = textureSize(tTH, lv); vec2 fp = (w - uMapV.xy) * uMapV.z * vec2(sz) / vec2(textureSize(tTH, 0)) - 0.5;
            vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = sz - 1;
            float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), lv).r, b = texelFetch(tTH, clamp(i0+ivec2(1,0), ivec2(0), mx), lv).r;
            float c = texelFetch(tTH, clamp(i0+ivec2(0,1), ivec2(0), mx), lv).r, d = texelFetch(tTH, clamp(i0+ivec2(1,1), ivec2(0), mx), lv).r;
            return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }`).replace(`#include <begin_vertex>`,`vec3 transformed = vec3(position.x, terrH(position.xz + modelMatrix[3].xz) - position.y, position.z);`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
`+(r?`#define TG_KIND ${e.ground.kind|0}\n#define TG_Q ${this.tier}\n`+(e.ground.beach?`#define TG_BEACH
`:``)+(e.ground.dust?`#define TG_DUST
`:``)+(e.ground.coast?`#define TG_COAST
`:``)+(e.ground.scree3?`#define TG_SCREE3
`:``)+(e.ground.feather?`#define TG_FEATHER
`:``)+(e.ground.mow?`#define TG_MOW `+(e.ground.mow===!0?.2:+e.ground.mow).toFixed(3)+`
`:``)+(e.ground.rockVar?`#define TG_ROCKVAR
`:``)+$u:(i?`#define TERRAIN_REAL
`:``)+Yu+(u?Zu:``))).replace(`#include <map_fragment>`,r?ed:Xu+(u?Qu:`vec3 cityEm = vec3(0.0); float tMetal = 0.0;`)).replace(`#include <metalnessmap_fragment>`,`float metalnessFactor = tMetal;`).replace(`#include <emissivemap_fragment>`,`totalEmissiveRadiance += cityEm;`).replace(`#include <normal_fragment_maps>`,`normal = normalize(mat3(viewMatrix) * tNf);`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = tRough;`).replace(`#include <aomap_fragment>`,`reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= tAO * tAO; reflectedLight.directDiffuse *= mix(1.0, tAO, 0.4);`)},d.customProgramCacheKey=()=>`terrain-v5`+(u?`-city`:``)+(i?`-real`:``)+(r?`-pbr${e.ground.kind}q${this.tier}`+(e.ground.beach?`-beach`:``)+(e.ground.coast?`-coast`:``)+(e.ground.scree3?`-s3`:``)+(e.ground.feather?`-fe`:``)+(e.ground.mow?`-mow`+e.ground.mow:``)+(e.ground.dust?`-dust`:``)+(e.ground.rockVar?`-rv`:``):``);let f=qu(this.cell,this.clipN,this.clipLevels);this.mesh=new V(f,d),this.mesh.frustumCulled=!1,this.mesh.receiveShadow=!0,this.mesh.castShadow=!1,(r||u)&&(this.mesh.renderOrder=1),this.mesh.matrixAutoUpdate=!0,this.snap=this.cell*(1<<this.clipLevels-1)}update(e,t=0){this.uniforms.uTime.value=t;let n=this.snap;this.mesh.position.set(Math.round(e.position.x/n)*n,0,Math.round(e.position.z/n)*n)}dispose(){for(let e of[this.hRT,this.sRT,this.nRT,this.mRT,this.gRT])e&&e.dispose();this.layerArr&&(this.layerArr.col.dispose(),this.layerArr.nrm.dispose(),this.layerArr=null),this.mesh&&(this.mesh.geometry.dispose(),this.material.dispose()),oc.uniforms.uAtShadow.value.x=0,this.heights=null,this.masks=null}},Yu=`
  uniform sampler2D tTN, tTM, tNoise, tRockA, tRockN, tGrndA, tGrndN, tCovA, tCovN;
  uniform vec4 uMap; uniform vec3 uRock1, uRock2, uRock3, uGrnd1, uGrnd2, uCover, uScree, uWetC, uForestC;
  uniform vec4 uLayer, uLayer2, uTex; uniform float uCoverGloss; uniform vec2 uTreeFar;
`,Xu=`
  vec2 tuv = (vAtW.xz - uMap.xy) * uMap.zw;
  vec4 tn = texture2D(tTN, tuv);
  vec4 tm = texture2D(tTM, tuv);
  vec3 tNw; tNw.xz = tn.rg * 2.0 - 1.0; tNw.y = sqrt(max(1.0 - dot(tNw.xz, tNw.xz), 0.0004));
  float tAO = tn.b; float macro = tn.a;
  float camD = length(vAtW - cameraPosition);
  float nearF = 1.0 - smoothstep(160.0, 1100.0, camD);
  vec2 nzv = texture2D(tNoise, vAtW.xz * 0.0031).rg;
  float nz = nzv.r, nz2 = texture2D(tNoise, vAtW.xz * 0.023).g;
  float slope = 1.0 - tNw.y;
  float rockW = smoothstep(uLayer.x, uLayer.y, slope + (nz - 0.5) * 0.2 + (nz2 - 0.5) * 0.1);
  // ---- rock: two side projections
  vec3 an = abs(tNw); float wx = an.x / (an.x + an.z + 1e-4); wx = smoothstep(0.2, 0.8, wx);
  vec2 uvx = vAtW.zy * uTex.x, uvz = vAtW.xy * uTex.x;
  vec4 rA = texture2D(tRockA, uvx) * wx + texture2D(tRockA, uvz) * (1.0 - wx);
  vec3 rAf = texture2D(tRockA, uvx * 0.23).rgb * wx + texture2D(tRockA, uvz * 0.23).rgb * (1.0 - wx);
  #ifdef TERRAIN_REAL
  // photo rock: fine detail modulated by the same photo at a much larger scale, so it neither tiles nor goes flat with distance
  vec3 rT = mix(rAf, rA.rgb * (0.55 + 2.2 * rAf), 0.45 + 0.45 * nearF) * 1.9;
  #else
  vec3 rT = mix(vec3(1.0), rAf * 1.35, 0.8) * mix(vec3(1.0), rA.rgb * 1.35, nearF);
  #endif
  float sy = vAtW.y * uLayer2.y + (nz - 0.5) * 0.55 + (macro - 0.5) * 1.6;
  float band = texture2D(tNoise, vec2(sy * 0.61, 0.37)).r;
  float band2 = texture2D(tNoise, vec2(sy * 0.173, 0.71)).g;
  vec3 rockC = mix(uRock1, uRock2, smoothstep(0.38, 0.62, band));
  rockC = mix(rockC, uRock3, smoothstep(0.5, 0.72, band2) * 0.8);
  rockC = mix(mix(uRock1, uRock2, smoothstep(0.3, 0.7, macro)), rockC, uLayer2.z);
  float sLine = texture2D(tNoise, vec2(sy * 3.1, 0.13)).r;
  float sLine2 = texture2D(tNoise, vec2(sy * 9.7, 0.57)).g;
  rockC *= mix(1.0, 0.62 + 0.62 * sLine, uLayer2.z) * mix(1.0, 0.8 + 0.4 * sLine2, uLayer2.z * nearF);
  #ifndef TERRAIN_REAL
  float streak = texture2D(tNoise, vec2(dot(vAtW.xz, vec2(0.71, 0.69)) * 0.021, vAtW.y * 0.0017)).g;
  rockC *= mix(1.0, 0.7 + 0.5 * streak, smoothstep(0.45, 0.8, slope));
  #endif
  rockC *= 0.84 + 0.32 * nz2;
  // ---- ground
  vec2 uvg = vAtW.xz * uTex.y;
  vec3 gA = texture2D(tGrndA, uvg).rgb; vec3 gAf = texture2D(tGrndA, uvg * 0.097).rgb;
  #ifdef TERRAIN_REAL
  vec3 gT = mix(gAf, gA * (0.5 + 4.6 * gAf), 0.45 + 0.45 * nearF) * 2.4;
  #else
  vec3 gT = gAf * 1.45 * mix(vec3(1.0), gA * 1.5, nearF * 0.85);
  #endif
  vec3 grndC = mix(uGrnd1, uGrnd2, smoothstep(0.3, 0.7, macro * 0.55 + nz * 0.45));
  float screeW = smoothstep(uLayer.x * 0.45, uLayer.x * 0.95, slope + (nz2 - 0.5) * 0.12) * (0.55 + 0.45 * smoothstep(0.5, 0.42, tm.a));
  grndC = mix(grndC, uScree, screeW);
  float forestW = tm.g * uLayer2.w;
  grndC = mix(grndC, uForestC, forestW * (0.55 + 0.45 * smoothstep(uTreeFar.x, uTreeFar.y, camD)));
  grndC = mix(grndC, uWetC, tm.b * 0.75);
  vec3 tCol = mix(grndC * gT, rockC * rT, rockW);
  // ---- cover (snow / drift sand)
  float cov = smoothstep(uLayer.z - uLayer.w, uLayer.z + uLayer.w, vAtW.y + (macro - 0.5) * 300.0 + (nz - 0.5) * 110.0 - (tm.a - 0.5) * 120.0)
            * (1.0 - smoothstep(uLayer2.x - 0.13, uLayer2.x + 0.1, slope + (nz2 - 0.5) * 0.14));
  vec2 uvc = vAtW.xz * uTex.z;
  vec3 cA = texture2D(tCovA, uvc).rgb;
  tCol = mix(tCol, uCover * (0.72 + 0.4 * cA), cov);
  diffuseColor.rgb = tCol;
  // ---- detail normal
  vec3 nrx = texture2D(tRockN, uvx).xyz * 2.0 - 1.0; vec3 nrz = texture2D(tRockN, uvz).xyz * 2.0 - 1.0;
  vec3 dR = vec3(0.0, nrx.y, nrx.x) * wx + vec3(nrz.x, nrz.y, 0.0) * (1.0 - wx);
  #ifdef TERRAIN_REAL
  vec3 fx2 = texture2D(tRockN, uvx * 0.23).xyz * 2.0 - 1.0; vec3 fz2 = texture2D(tRockN, uvz * 0.23).xyz * 2.0 - 1.0;
  dR = dR * 0.8 + (vec3(0.0, fx2.y, fx2.x) * wx + vec3(fz2.x, fz2.y, 0.0) * (1.0 - wx)) * 1.1;   // big crags from the far-scale sample
  #endif
  vec3 ng = texture2D(tGrndN, uvg).xyz * 2.0 - 1.0;
  vec3 nc = texture2D(tCovN, uvc).xyz * 2.0 - 1.0;
  vec3 dN = mix(vec3(ng.x, 0.0, ng.y) * 0.7, dR * 1.25, rockW);
  dN = mix(dN, vec3(nc.x, 0.0, nc.y) * 0.45, cov);
  vec3 tNf = normalize(tNw + dN * uTex.w * mix(0.25, 1.0, nearF));
  float tRough = mix(mix(0.96, 0.88, rockW), mix(0.9, 0.5, uCoverGloss), cov);
  tRough = mix(tRough, 0.45, tm.b * 0.6 * (1.0 - cov));
  tAO = mix(tAO, 1.0, cov * 0.25);
`,Zu=`
  uniform float uTime;
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`+Ru,Qu=`
  vec3 cityEm = vec3(0.0); float tMetal = 0.0;
  {
    float facade = smoothstep(0.42, 0.58, slope);
    vec2 hn = tNw.xz / max(length(tNw.xz), 1e-3);
    float r3c; vec2 cc;
    vec4 Lc = cityLot(vAtW.xz - hn * uCity.y * 0.9 * facade, r3c, cc);
    float roof = (1.0 - facade) * smoothstep(0.35, 0.65, tm.g);
    float bld = max(facade, roof);
    float seed = Lc.w, seed2 = Lc.z;
    float along = an.x > an.z ? vAtW.z : vAtW.x;
    float aa = 1.0 - smoothstep(450.0, 1700.0, camD);
    vec3 alb; float rgh; vec3 em = vec3(0.0);
    if (uCity2.y < 1.5) {
      // ---- neon megacity: glass towers, lit windows, light bands and signs
      vec2 wuv = vec2(along / 3.4, vAtW.y / 4.0); vec2 wid = floor(wuv), wf = fract(wuv);
      float win = step(0.16, wf.x) * step(wf.x, 0.84) * step(0.25, wf.y) * step(wf.y, 0.8);
      float lit = step(0.6, hash12(wid * vec2(1.0, 1.7) + seed * 91.0)) * step(0.22, hash12(vec2(wid.y, seed * 7.0)));
      vec3 wc = mix(vec3(1.0, 0.74, 0.4), vec3(0.5, 0.78, 1.0), step(0.55, hash12(vec2(seed * 31.0, floor(wid.y / 6.0)))));
      float wl = mix(0.17, win * lit, aa);
      vec3 neon = seed < 0.25 ? vec3(1.0, 0.1, 0.55) : seed < 0.5 ? vec3(0.08, 0.9, 1.0) : seed < 0.75 ? vec3(1.0, 0.5, 0.08) : vec3(0.55, 0.28, 1.0);
      vec3 neon2 = seed2 < 0.5 ? vec3(0.08, 0.9, 1.0) : vec3(1.0, 0.1, 0.55);
      float band = step(0.95, fract(vAtW.y / (28.0 + seed2 * 46.0) + seed)) * step(0.3, seed2);
      float edge = (1.0 - smoothstep(0.0, 1.6, Lc.x + 0.6)) * step(0.62, seed) * 0.0;
      vec2 sg = vec2(floor(along / 18.0), floor(vAtW.y / 26.0)); vec2 sf = vec2(fract(along / 18.0), fract(vAtW.y / 26.0));
      float sgn = step(0.94, hash12(sg + seed * 17.0)) * step(0.08, sf.x) * step(sf.x, 0.92) * step(0.1, sf.y) * step(sf.y, 0.9);
      float glyph = step(0.45, hash12(floor(vec2(along, vAtW.y) / 1.6) + sg * 3.0));
      float flick = 0.8 + 0.2 * sin(uTime * (3.0 + seed * 9.0) + sg.x * 5.0);
      em = wc * wl * 0.75 * (1.0 - sgn) + neon * band * 1.5 + neon2 * sgn * mix(0.4, 0.25 + 0.75 * glyph, aa) * 1.0 * flick + neon * edge;
      alb = mix(vec3(0.03, 0.035, 0.05), vec3(0.09, 0.09, 0.1), seed2) * (0.75 + 0.5 * nz2);
      rgh = mix(0.18, 0.45, seed2);
      tMetal = 0.5 * facade;
      // roofs: dark with a rim light and the odd warning beacon
      float beacon = step(0.985, hash12(floor(vAtW.xz / 6.0) + seed)) * (0.5 + 0.5 * sin(uTime * 3.0 + seed * 40.0));
      vec3 roofEm = vec3(1.0, 0.12, 0.08) * beacon * 2.0 + neon * (1.0 - smoothstep(0.0, 2.5, Lc.x - uCity.y * 0.5)) * 0.45 * step(0.5, seed2);
      em = em * facade + roofEm * roof;
      alb = mix(alb, vec3(0.045, 0.047, 0.055) * (0.7 + 0.6 * nz2), roof);
      rgh = mix(rgh, 0.8, roof);
    } else {
      // ---- orbital station: panelled hull with sparse running lights
      vec2 puv = vec2(along / 9.0, vAtW.y / 7.0); vec2 pid = floor(puv), pf = fract(puv);
      float seam = (1.0 - step(0.03, pf.x) * step(pf.x, 0.97) * step(0.04, pf.y) * step(pf.y, 0.96));
      float tone = 0.75 + 0.5 * hash12(pid + seed * 13.0);
      alb = tCol * tone * (1.0 - seam * 0.5);
      vec2 luv = vec2(along / 4.0, vAtW.y / 5.0); vec2 lid2 = floor(luv), lf2 = fract(luv);
      float lamp = step(0.955, hash12(lid2 + seed * 57.0)) * step(0.3, lf2.x) * step(lf2.x, 0.7) * step(0.4, lf2.y) * step(lf2.y, 0.6);
      vec3 lc = hash12(lid2.yx + seed) < 0.75 ? vec3(0.55, 0.9, 1.0) : vec3(1.0, 0.3, 0.15);
      float strip = step(0.985, fract(vAtW.y / (46.0 + seed2 * 30.0) + seed)) * step(0.55, seed2);
      em = (lc * mix(0.06, lamp, aa) * 2.6 + vec3(0.3, 0.85, 1.0) * strip * 1.3) * facade;
      float rl = step(0.99, hash12(floor(vAtW.xz / 5.0) + seed)) * (0.5 + 0.5 * sin(uTime * 2.0 + seed * 30.0));
      em += vec3(0.4, 0.9, 1.0) * rl * 1.2 * roof;
      rgh = 0.42 + 0.3 * hash12(pid + 3.0);
      tMetal = 0.45;
    }
    tCol = mix(tCol, alb, bld); diffuseColor.rgb = tCol;
    tRough = mix(tRough, rgh, bld);
    tNf = normalize(mix(tNf, tNw, bld * 0.85));
    tMetal *= bld;
    cityEm = em * bld;
    // street level: lane lights in the gaps between lots, a faint grid on the open floor
    if (uCity2.y < 1.5) {
      float r3g; vec2 cg; vec4 Lg = cityLot(vAtW.xz, r3g, cg);
      float street = (1.0 - bld) * (1.0 - step(uCity.y * 0.5, Lg.x)) * step(0.02, tm.r);
      float dash = step(0.5, fract((vAtW.x + vAtW.z) / 9.0));
      vec2 gg = abs(fract(vAtW.xz / 28.0) - 0.5);
      float grid = (1.0 - smoothstep(0.0, 0.012, min(gg.x, gg.y))) * (1.0 - bld) * (1.0 - smoothstep(300.0, 900.0, camD));
      cityEm += vec3(1.0, 0.6, 0.25) * street * dash * 0.35 + vec3(0.1, 0.7, 1.0) * grid * 0.22 * (1.0 - tm.b);
      tRough = mix(tRough, 0.35, (1.0 - bld) * 0.8);
    }
  }
`,$u=`
  uniform sampler2D tTN, tTM, tGM, tNoise; uniform highp sampler2DArray tLA, tLN;
  uniform vec4 uMap; uniform float uLS[6]; uniform vec3 uLT[6]; uniform float uLM[6]; uniform vec3 uLC[6];
  float tgFar;                                    // 0 near .. ~0.8 far: photos settle toward their mean colour so no repeat shows from the air
  uniform vec4 uGA, uGB, uGC, uGD; uniform vec3 uVarA, uVarB, uStrA, uStrB; uniform float uTime;
  #ifdef TG_COAST
  uniform vec4 uGJ;        // [cc2] sea level, beach height, terrace cap, bed dip
  #endif
  #ifdef TG_DUST
  uniform vec4 uGDu;       // [atmo] snow dusting: amount, altitude where it starts, its softness (m), sparkle
  #endif
  #ifdef TG_BEACH
  uniform vec4 uGE, uGF, uGG, uGH, uGI;   // [isl3] uGH, uGI: the lava flow (capsule ends, radius); [isl2] uGG: the climb's centre x, z, radius, height where the cinder starts; sea level, beach height, bare-ash altitude, its softness | black-sand share, wet-sand band (m), -, -
  #endif
  const mat2 TGR = mat2(0.8, -0.6, 0.6, 0.8);
  float tgLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  float tgHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  // flat-projected layer: the photo at its real size up close, a 4.3x larger rotated copy beyond; up close the large
  // copy still modulates brightness, so no repeat is visible at any distance
  void tgTop(float L, vec2 p, vec2 dpx, vec2 dpy, float nearW, out vec4 A, out vec4 N){
    int li = int(L + 0.5); float s = uLS[li], s2 = s * 0.23;
    vec2 uf = TGR * p * s2 + 0.37, fx = TGR * dpx * s2, fy = TGR * dpy * s2;
    vec4 Af = textureGrad(tLA, vec3(uf, L), fx, fy);
    #if TG_Q >= 1
    vec4 Nf = textureGrad(tLN, vec3(uf, L), fx, fy); Nf.xy = (Nf.xy - 0.5) * TGR * 1.3 + 0.5;
    #else
    vec4 Nf = vec4(0.5, 0.5, 1.0, 0.5);
    #endif
    if (nearW > 0.004) {
      vec3 uv = vec3(p * s, L);
      vec4 An = textureGrad(tLA, uv, dpx * s, dpy * s), Nn = textureGrad(tLN, uv, dpx * s, dpy * s);
      An.rgb *= mix(1.0, tgLum(Af.rgb) / uLM[li], 0.5);
      A = mix(Af, An, nearW); N = mix(Nf, Nn, nearW);
    } else { A = Af; N = Nf; }
    A.rgb = mix(A.rgb, uLC[li], tgFar);
  }
  // one side (or top) projection of the rock layer: mid scale + a 4.8x larger copy that carries the big crags
  void tgSide(vec2 p, vec2 dpx, vec2 dpy, float nearW, out vec4 A, out vec4 N){
    float s = uLS[0], s2 = s * 0.21;
    vec3 uf = vec3(p * s2 + 0.19, 0.0);
    vec4 Af = textureGrad(tLA, uf, dpx * s2, dpy * s2);
    #if TG_Q >= 1
    vec4 Nf = textureGrad(tLN, uf, dpx * s2, dpy * s2); Nf.xy = (Nf.xy - 0.5) * 1.25 + 0.5;
    #else
    vec4 Nf = vec4(0.5, 0.5, 1.0, 0.5);
    #endif
    if (nearW > 0.004) {
      vec3 uv = vec3(p * s, 0.0);
      vec4 An = textureGrad(tLA, uv, dpx * s, dpy * s), Nn = textureGrad(tLN, uv, dpx * s, dpy * s);
      An.rgb *= mix(1.0, tgLum(Af.rgb) / uLM[0], 0.7);
      Nn.xy += Nf.xy - 0.5; Nn.z *= mix(1.0, Nf.z, 0.7); Nn.w = Nn.w * 0.45 + Nf.w * 0.55;
      A = mix(Af, An, nearW); N = mix(Nf, Nn, nearW);
    } else { A = Af; N = Nf; }
    A.rgb = mix(A.rgb, uLC[0], tgFar * 0.35);
  }
`,ed=`
  vec2 tuv = (vAtW.xz - uMap.xy) * uMap.zw;
  vec4 tn = texture2D(tTN, tuv); vec4 tm = texture2D(tTM, tuv); vec4 gm = texture2D(tGM, tuv);
  vec3 tNw; tNw.xz = tn.rg * 2.0 - 1.0; tNw.y = sqrt(max(1.0 - dot(tNw.xz, tNw.xz), 0.0004));
  float tAO = tn.b; float macro = tn.a; float tMetal = 0.0; vec3 cityEm = vec3(0.0);
  float camD = length(vAtW - cameraPosition);
  vec3 dPx = dFdx(vAtW), dPy = dFdy(vAtW);
  float nzA = texture2D(tNoise, vAtW.xz * 0.0031).r, nzB = texture2D(tNoise, vAtW.xz * 0.023).g, nzC = texture2D(tNoise, vAtW.xz * 0.17).r;
  // where layers go is decided on a wider footprint than the shading normal: borders follow the land, not the height grid
  vec2 tnS = texture2D(tTN, tuv, 1.6).rg * 2.0 - 1.0;
  float slope = 1.0 - sqrt(max(1.0 - dot(tnS, tnS), 0.0004));
  tAO = 0.25 + 0.75 * tAO;                                        // light bounced between the walls: canyon floors are never black
  float roadD = gm.r * 24.0, cliff = gm.g, riverW = gm.b, patchN = gm.a;
  #if TG_Q == 0
  float nearG = 1.0 - smoothstep(14.0, 40.0, camD), nearR = 1.0 - smoothstep(30.0, 110.0, camD);
  #else
  float nearG = 1.0 - smoothstep(22.0, 70.0, camD), nearR = 1.0 - smoothstep(45.0, 190.0, camD);
  #endif
  vec4 cA, cN; vec3 col, dN; vec2 nT; float rgh, aoD, hAcc, bl, bx;
  tgFar = smoothstep(110.0, 420.0, camD) * 0.8;
  #define TG_BLEND(WGT, HGT) (bx = (WGT) + ((HGT) - hAcc) * 2.2 * (WGT) * (1.0 - (WGT)), smoothstep(0.33, 0.67, bx))
  #define TG_OVER(LYR, WGT) if ((WGT) > 0.004) { tgTop(LYR, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN); bl = TG_BLEND(WGT, cN.w); col = mix(col, cA.rgb * uLT[int(LYR)], bl); rgh = mix(rgh, cA.a, bl); nT = mix(nT, cN.xy * 2.0 - 1.0, bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl); }
#if TG_KIND <= 2
  // ---- where each layer belongs
  float brk = (nzB - 0.5) * 0.14 + (nzC - 0.5) * 0.07;
  float wRock = smoothstep(uGA.x, uGA.y, slope + brk * 1.3 + cliff * 0.16);                          // faces; ledges inside a cliff band lean to rock too
  float foot = (1.0 - tAO) * 0.32 + max(tm.a - 0.5, 0.0) * 0.6;            // hemmed in and concave: where rubble collects
  float wScree = smoothstep(uGA.x * 0.68, uGA.x * 1.0, slope + brk + foot) * uGA.z;
  float flatW = 1.0 - smoothstep(0.2, 0.36, slope);
  float wShould = (1.0 - smoothstep(uGB.x, uGB.x + uGB.y, roadD + (nzC - 0.5) * 1.0 + (patchN - 0.5) * 1.6)) * flatW;
  float wAlt, wCover;
  vec3 baseTint = uLT[2] * mix(uVarA, uVarB, smoothstep(0.3, 0.7, macro * 0.5 + nzA * 0.5));
  #ifdef TG_MOW
  // [polishN] a mown venue: stripes of light and dark turf parallel to the track (the mower's passes, ~2.5 m wide) across the
  // run-off grass, fading out past ~20 m and before the shoulder; softened with distance so they never shimmer
  { float mw = (1.0 - smoothstep(16.0, 22.0, roadD)) * smoothstep(uGB.x + 0.6, uGB.x + 2.2, roadD) * flatW * (1.0 - tgFar);
    float st = smoothstep(0.3, 0.7, abs(fract(roadD / 5.0 + (nzC - 0.5) * 0.04) - 0.5) * 2.0);
    baseTint *= 1.0 + mw * (st - 0.5) * TG_MOW; }
  #endif
  #if TG_KIND == 0
    wScree = max(wScree, riverW * smoothstep(0.3, 0.55, patchN * 0.6 + riverW * 0.5) * uGA.z);          // gravel bars along the river
    float worn = (1.0 - smoothstep(uGB.x + 0.5, uGB.x + 5.0, roadD)) * 0.45;                             // thin, trodden grass behind the shoulder
    wAlt = clamp(smoothstep(0.64, 0.8, patchN + tm.g * 0.16 + slope * 0.7) + worn, 0.0, 1.0) * uGA.w;
    wCover = smoothstep(0.45, 0.8, tm.g * 0.75 + (patchN - 0.5) * 0.7 + (nzC - 0.5) * 0.3) * uGD.z;       // leaf litter in drifts under the trees
    #ifdef TG_FEATHER
    // [highland] patches that feather into each other: a wide, noisy transition (three noise scales) with streaks that run down
    // the fall line (bands constant along the slope's direction, varying across it), so heather and grass interfinger
    { vec2 fl = tnS / max(length(tnS), 1e-3); float across = dot(vAtW.xz, vec2(-fl.y, fl.x));
      float streak = (sin(across * 0.55 + nzB * 7.0) * 0.5 + 0.5) * smoothstep(0.08, 0.35, slope);
      float f = patchN + tm.g * 0.12 + slope * 0.55 + (nzB - 0.5) * 0.5 + (nzC - 0.5) * 0.35 + (streak - 0.5) * 0.3;
      wAlt = clamp(smoothstep(0.5, 0.95, f) + worn, 0.0, 1.0) * uGA.w;
      wCover = smoothstep(0.4, 0.95, tm.g * 0.75 + (patchN - 0.5) * 0.6 + (nzB - 0.5) * 0.45 + (nzC - 0.5) * 0.3 - slope * 0.6) * uGD.z; }
    #endif
    #ifdef TG_BEACH
    float ySea = vAtW.y - uGE.x, bNz = (nzA - 0.5) * 1.8 + (nzB - 0.5) * 0.9 + (macro - 0.5) * 1.2;
    float wBeach = (1.0 - smoothstep(uGE.y * 0.6, uGE.y, ySea + bNz)) * (1.0 - smoothstep(0.28, 0.5, slope - max(0.0, 1.2 - ySea) * 0.25));   // [isl] sand from the waterline up the gentle shore
    float wAsh = smoothstep(uGE.z - uGE.w, uGE.z + uGE.w, vAtW.y + (macro - 0.5) * 70.0 + (nzA - 0.5) * 40.0 + (patchN - 0.5) * 18.0);   // [isl] bare cinder and ash above the vegetation line
    wAsh = max(wAsh, (1.0 - smoothstep(uGG.z * 0.65, uGG.z, length(vAtW.xz - uGG.xy) + (macro - 0.5) * 40.0)) * smoothstep(uGG.w, uGG.w + 9.0, vAtW.y + (nzA - 0.5) * 8.0 + (patchN - 0.5) * 6.0) * (1.0 - smoothstep(uGG.w + 45.0, uGG.w + 75.0, vAtW.y + (macro - 0.5) * 30.0)) * 0.96);   // [isl2] the climb: dark cinder and basalt round the road up the flank
    // [isl3] the climb and the ash: outcrops of the basalt breaking through the cinder in broad irregular patches (mixed
    // materials, never one texture over a whole hillside)
    float outc = smoothstep(0.58, 0.7, texture2D(tNoise, vAtW.xz * 0.0105 + vec2(0.17, 0.43)).r * 0.65 + nzB * 0.25 + (macro - 0.5) * 0.3 + slope * 0.35);
    wRock = max(wRock, outc * wAsh * 0.95);
    // [isl3] the canyon's lava flow: young aa, bare and black, rubble on every flat, the cut faces sheer
    vec2 lvU = uGH.zw - uGH.xy, lvP = vAtW.xz - uGH.xy; float lvD = length(lvP - lvU * clamp(dot(lvP, lvU) / max(dot(lvU, lvU), 1.0), 0.0, 1.0));
    float wLava = uGI.x > 0.0 ? (1.0 - smoothstep(uGI.x * 0.62, uGI.x, lvD + (macro - 0.5) * 50.0 + (nzA - 0.5) * 30.0 + (patchN - 0.5) * 14.0)) * (1.0 - wBeach) : 0.0;
    wRock = max(wRock, wLava * smoothstep(0.16, 0.4, slope + brk + (nzC - 0.5) * 0.12));
    wScree = max(wScree * mix(0.3, 1.0, wAsh), max(wAsh, wLava)); wAlt *= 1.0 - max(wAsh, wLava); wCover *= 1.0 - max(wAsh, wLava * 0.92);   // below the ash line steep jungle slopes stay green
    #endif
    #ifdef TG_COAST
    // [cc2] pocket beaches and cobble at the foot of the bluffs: sand from the tide line up the gentle ground, cobbles where it steepens
    float ySeaC = vAtW.y - uGJ.x, cNz = (nzA - 0.5) * 1.4 + (nzB - 0.5) * 0.8 + (macro - 0.5) * 1.0;
    float wBeachC = (1.0 - smoothstep(uGJ.y * 0.55, uGJ.y, ySeaC + cNz)) * (1.0 - smoothstep(0.3, 0.55, slope));
    wScree = max(wScree, (1.0 - smoothstep(uGJ.y * 0.8, uGJ.y * 1.8, ySeaC + cNz)) * smoothstep(0.2, 0.42, slope) * 0.9);
    wAlt *= 1.0 - wBeachC; wCover *= 1.0 - wBeachC;
    #endif
  #elif TG_KIND == 1
    wAlt = smoothstep(0.6, 0.74, patchN) * uGA.w;
    float snowLine = smoothstep(uGB.z - uGB.w, uGB.z + uGB.w, vAtW.y + (macro - 0.5) * 60.0 + (nzA - 0.5) * 30.0);
    float gpFarS = smoothstep(200.0, 750.0, camD);   // [gp] far off the snow edge on the stepped faces softens into patches instead of crisp contour rings (marbling)
    wCover = snowLine * (1.0 - smoothstep(uGC.x - 0.1 - 0.22 * gpFarS, uGC.x + 0.08 + 0.22 * gpFarS, slope + brk * 1.2 - max(tm.a - 0.5, 0.0) * 0.5
      + ((nzA - 0.5) * 0.3 + (nzB - 0.5) * 0.2) * smoothstep(120.0, 420.0, camD)));
  #else
    // [rr] canyon country: talus over every bench and slope (rubble shed by the risers), clay pans in the hollows of the
    // flats, red drift sand banked in the lee and in long tongues, desert pavement between
    wScree = max(wScree, smoothstep(0.035, 0.11, slope + brk * 0.6 + foot * 0.5) * uGA.z);
    wAlt = smoothstep(0.56, 0.7, patchN * 0.7 + max(tm.a - 0.5, 0.0) * 0.8 + (nzA - 0.5) * 0.4) * (1.0 - smoothstep(0.02, 0.07, slope)) * uGA.w;
    wCover = smoothstep(0.58, 0.74, nzB * 0.4 + nzA * 0.3 + macro * 0.3 + max(tm.a - 0.5, 0.0) * 1.2) * (1.0 - smoothstep(0.05, 0.14, slope));
    // slickrock: bare sandstone breaking through the floor in broad sheets, kept off the shoulder
    float slick = texture2D(tNoise, vAtW.xz * 0.0047 + vec2(0.13, 0.71)).g * 0.6 + nzB * 0.25 + (macro - 0.5) * 0.3 + (tm.a - 0.5) * -0.4;
    float wSlick = smoothstep(0.515, 0.54, slick) * smoothstep(uGB.x + 4.0, uGB.x + 12.0, roadD) * (1.0 - wCover);
    wRock = max(wRock, wSlick); wAlt *= 1.0 - wSlick;
  #endif
  // ---- flat-projected layers
  tgTop(2.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
  col = cA.rgb * baseTint; rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; hAcc = cN.w;
  TG_OVER(3.0, wAlt)
  #ifdef TG_SCREE3
  // [cut2] scree projected three ways on the steep cut faces (a top-down projection smears it into streaks on a 45-50 degree
  // road cut): weights from the normal, as the rock's (ground.scree3)
  if (wScree > 0.004) {
    vec3 sw = abs(tNw); sw *= sw; sw *= sw; sw *= step(vec3(0.04), sw / (sw.x + sw.y + sw.z)); sw /= (sw.x + sw.y + sw.z);
    vec4 sA = vec4(0.0), sN = vec4(0.0);
    if (sw.y > 0.0) { tgTop(1.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN); sA += cA * sw.y; sN += cN * sw.y; }
    if (sw.x > 0.0) { tgTop(1.0, vAtW.zy + 7.1, dPx.zy, dPy.zy, nearG, cA, cN); sA += cA * sw.x; sN += cN * sw.x; }
    if (sw.z > 0.0) { tgTop(1.0, vAtW.xy + 3.3, dPx.xy, dPy.xy, nearG, cA, cN); sA += cA * sw.z; sN += cN * sw.z; }
    bl = TG_BLEND(wScree, sN.w); col = mix(col, sA.rgb * uLT[1], bl); rgh = mix(rgh, sA.a, bl); nT = mix(nT, (sN.xy * 2.0 - 1.0) * sw.y + (sN.xy * 2.0 - 1.0) * 0.5 * (1.0 - sw.y), bl); aoD = mix(aoD, sN.z, bl); hAcc = mix(hAcc, sN.w, bl);
  }
  #else
  TG_OVER(1.0, wScree)
  #endif
  dN = vec3(nT.x, 0.0, nT.y);
  // ---- rock
  if (wRock > 0.004) {
    vec3 tw = abs(tNw); tw *= tw; tw *= tw; tw *= tw; tw *= step(vec3(0.03), tw / (tw.x + tw.y + tw.z)); tw /= (tw.x + tw.y + tw.z);
    vec4 rA = vec4(0.0), rN = vec4(0.0); vec3 rD = vec3(0.0); vec2 n2;
    if (tw.x > 0.0) { tgSide(vAtW.zy, dPx.zy, dPy.zy, nearR, cA, cN); rA += cA * tw.x; rN += cN * tw.x; n2 = cN.xy * 2.0 - 1.0; rD += vec3(0.0, n2.y, n2.x) * tw.x; }
    if (tw.z > 0.0) { tgSide(vAtW.xy + 13.7, dPx.xy, dPy.xy, nearR, cA, cN); rA += cA * tw.z; rN += cN * tw.z; n2 = cN.xy * 2.0 - 1.0; rD += vec3(n2.x, n2.y, 0.0) * tw.z; }
    if (tw.y > 0.0) { tgSide(vAtW.xz + 31.3, dPx.xz, dPy.xz, nearR, cA, cN); rA += cA * tw.y; rN += cN * tw.y; n2 = cN.xy * 2.0 - 1.0; rD += vec3(n2.x, 0.0, n2.y) * tw.y; }
    vec3 rc = rA.rgb * uLT[0];
    // bedding colour (sandstone) and run-off streaks down the faces
    float sy = vAtW.y * uGC.z + (nzA - 0.5) * 0.6 + (macro - 0.5) * 1.2;
    float band = texture2D(tNoise, vec2(sy * 0.61, 0.37)).r, band2 = texture2D(tNoise, vec2(sy * 2.3, 0.71)).g;
    rc *= mix(vec3(1.0), mix(uStrB, uStrA, smoothstep(0.36, 0.64, band)) * (0.84 + 0.32 * band2), uGC.y);
    float stX = texture2D(tNoise, vec2(vAtW.z * 0.085, vAtW.y * 0.0055)).g, stZ = texture2D(tNoise, vec2(vAtW.x * 0.085, vAtW.y * 0.0055 + 0.5)).g;
    float st = (stX * tw.x + stZ * tw.z) / max(tw.x + tw.z, 1e-3);
    #if TG_KIND == 2
    {
      // [rr] sandstone: thick lithologic units by height (pale bleached caprock, Navajo orange, deep Kayenta red-brown) that
      // wander with the beds; thin cross-bedded laminae; desert varnish hanging in dark streaks from every brow; open
      // vertical joints. Replaces the generic strata / streak below.
      float uy = vAtW.y * 0.045 + (macro - 0.5) * 0.9 + (nzA - 0.5) * 0.5;
      float un = texture2D(tNoise, vec2(uy * 0.37, 0.61)).r;
      vec3 unitC = mix(vec3(0.78, 0.6, 0.56), vec3(1.0), smoothstep(0.3, 0.45, un));                     // red-brown siltstone below ...
      unitC = mix(unitC, vec3(1.28, 1.12, 1.0), smoothstep(0.66, 0.8, un));                              // ... bleached caprock above
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float xb = texture2D(tNoise, vec2(vAtW.y * 0.9 + hx * 0.22, hx * 0.013)).g;                       // cross-bed laminae dipping across the face
      float lam = texture2D(tNoise, vec2(vAtW.y * 0.31 + (nzB - 0.5) * 0.4, 0.17)).r;
      vec3 sc = rA.rgb * unitC * (0.92 + 0.16 * smoothstep(0.3, 0.7, lam)) * (0.95 + 0.1 * xb);
      float jt = texture2D(tNoise, vec2(hx * 0.043, vAtW.y * 0.0017)).r;                                 // joints: thin dark verticals
      float jl = 1.0 - smoothstep(0.006, 0.03, abs(jt - 0.5));
      float vs = texture2D(tNoise, vec2(hx * 0.29, vAtW.y * 0.006 + 0.3)).g * 0.6 + texture2D(tNoise, vec2(hx * 0.9, vAtW.y * 0.02)).r * 0.4;
      float vband = smoothstep(0.4, 0.56, texture2D(tNoise, vec2(hx * 0.013, 0.83)).r);                 // varnish curtains come and go along a wall
      float varn = smoothstep(0.49, 0.63, vs) * vband * smoothstep(0.28, 0.55, slope) * uGC.w;            // desert varnish streaks hanging down the faces
      sc = mix(sc, vec3(tgLum(sc)) * vec3(0.4, 0.3, 0.27), varn * 0.7);
      sc *= 1.0 - jl * 0.5 * smoothstep(0.3, 0.55, slope) * (1.0 - tgFar);
      rc = mix(rc, sc * uLT[0], uGC.y);
    }
    #else
    rc *= mix(1.0, mix(0.7, 1.08, smoothstep(0.36, 0.62, st)), uGC.w * smoothstep(0.35, 0.6, slope));
    #endif
    #if TG_KIND == 1 || defined(TG_ROCKVAR)   // [polishN] ground.rockVar: the alpine wall variation on another kind (Skyreach Valley)
    {
      // [gp] alpine faces: tone and hue drift at two big scales (warm gneiss / cool limestone, sun-bleached / lichen-dark
      // patches) so no stretch of wall repeats the photo; dipping beds of darker and paler rock; dark seep lines below brows
      float m1 = texture2D(tNoise, vAtW.xz * 0.0013 + 0.21).r, m2 = texture2D(tNoise, (vAtW.xz + vAtW.y * 0.8) * 0.0072 + 0.53).g;
      rc *= mix(vec3(1.08, 1.0, 0.9), vec3(0.86, 0.93, 1.04), smoothstep(0.32, 0.68, m1)) * (0.8 + 0.36 * smoothstep(0.22, 0.78, m2));
      float bedK = vAtW.y * 0.085 + dot(vAtW.xz, vec2(0.019, -0.012)) + (nzA - 0.5) * 1.4 + (macro - 0.5) * 1.8;
      float bed = texture2D(tNoise, vec2(bedK * 0.37, 0.29)).r, bedF = texture2D(tNoise, vec2(bedK * 1.9, 0.61)).g;
      rc *= mix(1.0, mix(0.86, 1.08, smoothstep(0.3, 0.7, bed)) * (0.94 + 0.12 * bedF), 1.0 - tgFar);   // beds only up close: far off they read as marbling
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float seep = smoothstep(0.55, 0.7, texture2D(tNoise, vec2(hx * 0.21, vAtW.y * 0.008 + 0.4)).r * 0.7 + texture2D(tNoise, vec2(hx * 0.8, vAtW.y * 0.03)).g * 0.3);
      rc *= 1.0 - 0.35 * seep * smoothstep(0.45, 0.7, slope) * (1.0 - tgFar);
    }
    #endif
    #if defined(TG_BEACH) && TG_KIND == 0
    {
      // [isl3] volcanic faces: stacked lava-flow units (dense dark cores, red-brown rubbly clinker between them) that wander
      // and pinch out along a face, tone drifting at two big scales, gullies streaking down the fall line, so no stretch
      // of the volcano's flanks repeats the photo
      float m1 = texture2D(tNoise, vAtW.xz * 0.0013 + 0.21).r, m2 = texture2D(tNoise, (vAtW.xz + vAtW.y * 0.8) * 0.0072 + 0.53).g;
      rc *= mix(vec3(1.06, 0.95, 0.88), vec3(0.8, 0.82, 0.86), smoothstep(0.32, 0.68, m1)) * (0.76 + 0.42 * smoothstep(0.2, 0.8, m2));
      float bedK = vAtW.y * 0.2 + dot(vAtW.xz, vec2(0.011, -0.007)) + (nzA - 0.5) * 1.6 + (macro - 0.5) * 2.4;
      float bed = texture2D(tNoise, vec2(bedK * 0.37, 0.29)).r, bedF = texture2D(tNoise, vec2(bedK * 2.1, 0.61)).g;
      float clink = smoothstep(0.56, 0.7, bed) * (1.0 - tgFar * 0.6);
      rc = mix(rc, rc * vec3(1.3, 0.86, 0.68) * (0.8 + 0.4 * bedF), clink * 0.65);
      rc *= mix(1.0, 0.9 + 0.2 * bedF, 1.0 - tgFar);
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float gul = smoothstep(0.58, 0.74, texture2D(tNoise, vec2(hx * 0.047, vAtW.y * 0.0042 + 0.2)).r * 0.75 + texture2D(tNoise, vec2(hx * 0.21, vAtW.y * 0.017)).g * 0.25);
      rc *= 1.0 - 0.38 * gul * smoothstep(0.3, 0.6, slope);
      rN.z *= 1.0 - 0.3 * clink;
    }
    #endif
    #if defined(TG_COAST) && TG_KIND == 0
    {
      // [cc2] California sea bluffs (Big Sur, Malibu): the photo is orange Navajo sandstone, graded here to buff sandstone and
      // grey Monterey shale in dipping beds; a crumbly orange-brown cap of marine-terrace sand and cobbles under the brow;
      // dark seep streaks and green algae where water runs down; tafoni hollows; wet rock, black barnacles and weed at the tide line
      float lum = tgLum(rc);
      float bedK = vAtW.y * 0.34 + dot(vAtW.xz, vec2(0.6, 0.35)) * uGJ.w + (nzA - 0.5) * 1.3 + (macro - 0.5) * 1.6;
      float bed = texture2D(tNoise, vec2(bedK * 0.37, 0.29)).r, bedF = texture2D(tNoise, vec2(bedK * 2.3, 0.61)).g;
      vec3 sandC = mix(vec3(lum), rc, 0.28) * vec3(1.12, 1.01, 0.86), shaleC = vec3(lum) * vec3(0.8, 0.78, 0.76);
      vec3 cc = mix(sandC, shaleC, smoothstep(0.5, 0.66, bed) * 0.85) * (0.86 + 0.28 * bedF);
      float m1 = texture2D(tNoise, vAtW.xz * 0.0016 + 0.41).r;
      cc *= mix(vec3(1.06, 1.0, 0.92), vec3(0.9, 0.92, 0.96), smoothstep(0.35, 0.65, m1));                   // warm sandstone headlands, greyer shale ones
      float hx = (vAtW.x * tw.z + vAtW.z * tw.x) / max(tw.x + tw.z, 1e-3);
      float cap = uGJ.z * (1.0 - smoothstep(5.0, 9.5, roadD + (nzB - 0.5) * 3.0)) * smoothstep(0.3, 0.55, slope);   // under the brow, beside the road
      vec3 terr = vec3(lum) * vec3(1.32, 0.98, 0.7) * (0.8 + 0.4 * texture2D(tNoise, vAtW.xz * 0.37 + vAtW.y * 0.21).g);
      cc = mix(cc, terr, cap * 0.85);
      float seep = smoothstep(0.6, 0.74, texture2D(tNoise, vec2(hx * 0.11, vAtW.y * 0.006 + 0.2)).r * 0.75 + texture2D(tNoise, vec2(hx * 0.5, vAtW.y * 0.02)).g * 0.25) * smoothstep(0.4, 0.7, slope);
      cc = mix(cc, cc * vec3(0.55, 0.6, 0.5), seep * 0.6);
      float taf = smoothstep(0.66, 0.8, texture2D(tNoise, vAtW.xz * 0.21 + vAtW.y * 0.17).r) * smoothstep(0.45, 0.7, slope) * (1.0 - tgFar);
      cc *= 1.0 - 0.3 * taf;
      float yS = vAtW.y - uGJ.x, sw = 0.25 * sin(uTime * 0.55 + dot(vAtW.xz, vec2(0.031, 0.022)) + nzA * 6.0) + (nzC - 0.5) * 0.6;
      float wetR = 1.0 - smoothstep(0.6, 4.5, yS - sw);
      cc *= mix(1.0, 0.5, wetR);
      cc = mix(cc, vec3(0.05, 0.048, 0.044) * (0.8 + 0.4 * nzC), (1.0 - smoothstep(0.1, 1.5, yS - sw * 0.5)) * 0.8);
      cc = mix(cc, vec3(0.07, 0.1, 0.045), (1.0 - smoothstep(-0.8, 0.2, yS)) * 0.6);
      rc = mix(rc, cc * uLT[0], 1.0); rA.a = mix(rA.a, 0.18, wetR * 0.85);
    }
    #endif
    rc *= mix(0.8, 1.0, rN.z) * (0.9 + 0.2 * nzB) * (0.8 + 0.4 * macro);         // grime in the cracks, tone drifting across a face and across the range                              // grime in the cracks, broad tone drift
    bl = TG_BLEND(wRock, rN.w); col = mix(col, rc, bl); rgh = mix(rgh, rA.a, bl); dN = mix(dN, rD, bl); aoD = mix(aoD, rN.z, bl); hAcc = mix(hAcc, rN.w, bl);
  }
  #if TG_KIND == 1
  if (wRock > 0.004) {
    // [gp] snow held on the faces: on every ledge and crack where the rock's own relief faces up, and in lines along the
    // beds; none on the sheerest walls, broken up by noise, only where it is cold enough to lie
    vec3 rnU = normalize(tNw + dN * 1.6);
    float bedS = texture2D(tNoise, vec2((vAtW.y * 0.085 + dot(vAtW.xz, vec2(0.019, -0.012)) + (nzA - 0.5) * 1.4 + (macro - 0.5) * 1.8) * 1.3, 0.83)).g;
    float hold = (1.0 - smoothstep(0.8, 0.96, slope)) * smoothstep(0.32, 0.6, nzB * 0.7 + nzC * 0.3 + 0.25 * macro);
    float ls = max(smoothstep(0.6, 0.85, rnU.y), smoothstep(0.66, 0.74, bedS) * smoothstep(0.45, 0.7, nzA + 0.3 * nzB) * 0.75 * (1.0 - smoothstep(50.0, 160.0, camD))) * hold * smoothstep(uGB.z - uGB.w * 3.0, uGB.z, vAtW.y + (macro - 0.5) * 60.0);
    wCover = max(wCover, ls * wRock * 0.92);
  }
  #endif
  #if defined(TG_BEACH) && TG_KIND == 0
  {
    // [isl] the bare upper volcano: ash streaked down the fall line (radial about the summit), rust-red oxidised patches
    vec2 vd = vAtW.xz - uGF.zw; float va = atan(vd.y, vd.x), vr = length(vd);
    float strk = texture2D(tNoise, vec2(va * 1.59, vr * 0.0017)).r * 0.6 + texture2D(tNoise, vec2(va * 4.77, vr * 0.0043 + 0.3)).g * 0.4;
    float rust = smoothstep(0.56, 0.76, texture2D(tNoise, vAtW.xz * 0.0019 + 0.61).g + (nzB - 0.5) * 0.15);
    vec3 ashC = col * mix(0.7, 1.28, smoothstep(0.32, 0.68, strk));
    ashC = mix(ashC, vec3(tgLum(ashC)) * vec3(1.42, 0.9, 0.68), rust * 0.55);
    // [isl3] macro variation at three scales: red-brown scoria, black cinder and grey ash drift across the slope in tongues
    // and fans (no stretch of the flank repeats), finer patches of each inside them
    float m1 = texture2D(tNoise, vAtW.xz * 0.0021 + vec2(0.71, 0.13)).g, m2 = texture2D(tNoise, vAtW.xz * 0.0093 + vec2(0.29, 0.57)).r, m3 = nzB;
    vec3 tint = mix(vec3(1.18, 0.86, 0.7), vec3(0.6, 0.6, 0.62), smoothstep(0.35, 0.65, m1));
    tint = mix(tint, vec3(1.12, 1.1, 1.06), smoothstep(0.55, 0.75, m2) * 0.7) * (0.86 + 0.28 * m3);
    ashC *= mix(vec3(1.0), tint, wAsh);
    // [isl3] rills and gullies cut down the fall line (radial about the summit) at three spacings, shaded as relief: the
    // flanks read as eroded ground at every distance instead of one smooth sheet
    float rA = va * 650.0 + (texture2D(tNoise, vec2(vr * 0.0021, va * 0.31)).g - 0.5) * 9.0, rT = vr * 0.0004;   // constant angle: straight radial rills, wandering a little
    float r1 = texture2D(tNoise, vec2(rA * 0.0105, rT)).r, r2 = texture2D(tNoise, vec2(rA * 0.043 + 0.3, rT * 2.6)).g, r3 = texture2D(tNoise, vec2(rA * 0.17 + 0.7, rT * 7.0)).r;
    float e = 0.6, r1b = texture2D(tNoise, vec2((rA + e) * 0.0105, rT)).r, r2b = texture2D(tNoise, vec2((rA + e) * 0.043 + 0.3, rT * 2.6)).g, r3b = texture2D(tNoise, vec2((rA + e) * 0.17 + 0.7, rT * 7.0)).r;
    float rill = r1 * 0.5 + r2 * 0.32 + r3 * 0.18, dRill = ((r1b - r1) * 0.5 + (r2b - r2) * 0.32 * (1.0 - tgFar) + (r3b - r3) * 0.18 * (1.0 - smoothstep(60.0, 200.0, camD))) / e;
    vec3 across = normalize(vec3(-vd.y, 0.0, vd.x) + 1e-4);
    float kR = wAsh * smoothstep(0.08, 0.3, slope) * (1.0 - wBeach);
    dN += across * dRill * 6.0 * kR;
    ashC *= mix(1.0, 0.9 + 0.2 * smoothstep(0.3, 0.7, rill), kR);
    col = mix(col, ashC, wAsh);
    // fine relief that the 1 m height grid cannot carry: pebbles and rills up close (a bump read off two octaves of noise)
    if (camD < 60.0) {
      vec2 q1 = vAtW.xz * 1.9, q2 = vAtW.xz * 6.1 + 3.3; float e1 = 0.02;
      float b0 = texture2D(tNoise, q1 * 0.05).r * 0.6 + texture2D(tNoise, q2 * 0.05).g * 0.4;
      float bx1 = texture2D(tNoise, (q1 + vec2(e1 * 20.0, 0.0)) * 0.05).r * 0.6 + texture2D(tNoise, (q2 + vec2(e1 * 20.0, 0.0)) * 0.05).g * 0.4;
      float bz1 = texture2D(tNoise, (q1 + vec2(0.0, e1 * 20.0)) * 0.05).r * 0.6 + texture2D(tNoise, (q2 + vec2(0.0, e1 * 20.0)) * 0.05).g * 0.4;
      float kB = max(wAsh, wLava) * (1.0 - smoothstep(25.0, 60.0, camD)) * 2.2;
      dN += vec3(b0 - bx1, 0.0, b0 - bz1) * kB; aoD *= 1.0 - 0.25 * kB * smoothstep(0.45, 0.7, b0);
    }
    // [isl3] the climb's cut banks are human work: the faces right above the road shotcreted grey, with weep holes in rows
    {
      float cutF = wAsh * (1.0 - smoothstep(4.5, 8.5, roadD + (nzC - 0.5) * 1.5)) * smoothstep(0.4, 0.6, slope) * (1.0 - wBeach);
      vec2 hz = vec2(vAtW.x * 0.7071 + vAtW.z * 0.7071, vAtW.y);
      vec2 wc = fract(hz / vec2(2.6, 1.9)) - 0.5; float weep = 1.0 - smoothstep(0.035, 0.06, length(wc * vec2(2.6, 1.9)) / 2.0);
      vec3 shot = vec3(0.47, 0.46, 0.44) * (0.88 + 0.16 * nzC + 0.1 * (texture2D(tNoise, vAtW.xz * 0.31).r - 0.5));
      shot *= 1.0 - 0.3 * smoothstep(0.55, 0.75, texture2D(tNoise, vec2(hz.x * 0.4, hz.y * 0.05)).g);   // dark run-off streaks down the spray
      col = mix(col, mix(shot, vec3(0.05), weep * 0.9), cutF); rgh = mix(rgh, 0.88, cutF); dN *= 1.0 - 0.65 * cutF;
    }
    // [isl3] the lava flow: black-brown aa, rust where it has weathered, a faint blue-violet sheen on the fresh glassy crust
    if (wLava > 0.004) {
      float ox = smoothstep(0.55, 0.78, texture2D(tNoise, vAtW.xz * 0.013 + 0.37).g + (nzC - 0.5) * 0.2);
      vec3 lc = vec3(tgLum(col)) * mix(vec3(0.92, 0.84, 0.78), vec3(1.2, 0.84, 0.64), ox * 0.6) * (0.85 + 0.35 * nzB);
      lc += vec3(0.012, 0.012, 0.02) * smoothstep(0.6, 0.9, nzC);
      col = mix(col, lc, wLava * 0.8); rgh = mix(rgh, 0.8, wLava * 0.5); dN *= 1.0 + 0.6 * wLava;
    }
    float moss = (1.0 - max(wAsh, wLava)) * smoothstep(uGG.z * 0.8, uGG.z * 1.3, length(vAtW.xz - uGG.xy)) * (1.0 - smoothstep(0.8, 1.15, slope)) * smoothstep(0.38, 0.62, nzA * 0.6 + macro * 0.4) * 0.65;   // below the ash line the lava faces are furred with moss and ferns
    col = mix(col, vec3(tgLum(col)) * vec3(0.62, 0.95, 0.42) * 1.15, moss);
  }
  #endif
  // ---- cover, then the road shoulder on top
  float covAmt = 0.0; vec2 nc;
  if (wCover > 0.004) {
    tgTop(5.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
    #if TG_KIND == 1
    bx = wCover + (0.5 - hAcc) * 2.0 * wCover * (1.0 - wCover); bl = smoothstep(0.3 - 0.22 * gpFarS, 0.7 + 0.22 * gpFarS, bx);          // snow fills the low spots first
    #else
    bl = TG_BLEND(wCover, cN.w);
    #endif
    nc = cN.xy * 2.0 - 1.0; covAmt = bl;
    col = mix(col, cA.rgb * uLT[5], bl); rgh = mix(rgh, cA.a, bl); dN = mix(dN, vec3(nc.x, 0.0, nc.y), bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
  }
  #if defined(TG_BEACH) && TG_KIND == 0
  wShould = max(wShould, wBeach);
  #endif
  #ifdef TG_COAST
  wShould = max(wShould, wBeachC);
  #endif
  if (wShould > 0.004) {
    tgTop(4.0, vAtW.xz, dPx.xz, dPy.xz, nearG, cA, cN);
    bl = TG_BLEND(wShould, cN.w); nc = cN.xy * 2.0 - 1.0;
    #if defined(TG_BEACH) && TG_KIND == 0
    float blk = max(smoothstep(0.44, 0.6, texture2D(tNoise, vAtW.xz * 0.0009 + vec2(0.31, 0.77)).r + (nzA - 0.5) * 0.12) * uGF.x, max(wLava, wAsh));   // [isl] black volcanic sand along part of the shore; [isl3] crushed cinder on the shoulders of the climb and the canyon
    cA.rgb = mix(cA.rgb * uLT[4], vec3(tgLum(cA.rgb)) * vec3(0.3, 0.29, 0.28), blk); cA.rgb /= uLT[4];
    #endif
    col = mix(col, cA.rgb * uLT[4], bl); rgh = mix(rgh, cA.a, bl); dN = mix(dN, vec3(nc.x, 0.0, nc.y), bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
    #if TG_KIND == 1
    covAmt = max(covAmt, bl);
    #endif
  }
  #if defined(TG_BEACH) && TG_KIND == 0
  {
    float swash = 0.18 * sin(uTime * 0.55 + dot(vAtW.xz, vec2(0.031, 0.022)) + nzA * 6.0) + 0.1 * sin(uTime * 0.23 + vAtW.x * 0.013);   // [isl] the wet band breathes with the swash
    float wetS = 1.0 - smoothstep(uGF.y * 0.35, uGF.y, ySea - swash + (nzC - 0.5) * 0.25);
    col *= mix(1.0, 0.52, wetS); rgh = mix(rgh, 0.16, wetS * 0.9); dN *= 1.0 - wetS * 0.55; aoD = mix(aoD, 1.0, wetS * 0.3);
  }
  #endif
  #ifdef TG_COAST
  {
    float swC = 0.2 * sin(uTime * 0.55 + dot(vAtW.xz, vec2(0.031, 0.022)) + nzA * 6.0) + 0.1 * sin(uTime * 0.23 + vAtW.x * 0.013);   // [cc2] the wet band breathes with the swash
    float wetS = 1.0 - smoothstep(0.35, 1.4, ySeaC - swC + (nzC - 0.5) * 0.25);
    col *= mix(1.0, 0.55, wetS); rgh = mix(rgh, 0.14, wetS * 0.9); dN *= 1.0 - wetS * 0.5;
  }
  #endif
  #if defined(TG_DUST) && TG_KIND == 0
  {
    // [atmo] a dusting of fresh snow (Sakura Pass): it settles on the gentler, up-facing ground above a soft altitude line,
    // fills the hollows first while tufts, stones and the steep rock poke through dark, thins under the trees' litter, and
    // up close single crystals glint in the low sun
    float up = smoothstep(0.62, 0.92, tNw.y), alt = smoothstep(uGDu.y - uGDu.z, uGDu.y + uGDu.z, vAtW.y + (nzA - 0.5) * 50.0 + (macro - 0.5) * 40.0);
    float th = up * alt * uGDu.x * (1.0 - wRock * 0.8) * (1.0 - wCover * 0.5);
    th *= smoothstep(uGB.x + 1.5, uGB.x + 9.0, roadD + (nzC - 0.5) * 3.0);   // [gapB] none on the road's flat shoulder and verge (it read as white strips along the edges): it starts in the land beyond
    float dust = smoothstep(0.42, 0.78, th + (nzC - 0.5) * 0.45 + (nzB - 0.5) * 0.35 + (0.5 - hAcc) * 0.55) * smoothstep(0.05, 0.25, th);
    col = mix(col, vec3(0.82, 0.85, 0.9) * (0.92 + 0.12 * nzC), dust * 0.9); rgh = mix(rgh, 0.8, dust); dN *= 1.0 - dust * 0.65; aoD = mix(aoD, 1.0, dust * 0.45);
    #if TG_Q >= 1
    if (dust > 0.3 && camD < 32.0) {
      vec3 gp = floor(vAtW * 140.0); float gh = tgHash(gp.xz + gp.y * 7.31);
      if (gh > 0.988) {
        vec3 gn = normalize(tNw + (vec3(tgHash(gp.xz + 3.1), tgHash(gp.zx + 5.7), tgHash(gp.xz + 9.2)) - 0.5) * 1.7);
        float sp = pow(max(dot(gn, normalize(normalize(cameraPosition - vAtW) + uAtSunDir)), 0.0), 160.0);
        cityEm += vec3(1.0, 0.97, 0.92) * sp * 4.0 * uGDu.w * dust * (1.0 - smoothstep(14.0, 32.0, camD)) * atSunVis(vAtW + tNw * 0.3);
      }
    }
    #endif
  }
  #endif
  #if TG_KIND == 1
  // snow stays bright in the hollows, and up close single crystals catch the sun
  tAO = mix(tAO, 1.0, covAmt * 0.35); aoD = mix(aoD, 1.0, covAmt * 0.4);
  #if TG_Q >= 1
  if (covAmt > 0.3 && camD < 40.0) {
    vec3 gp = floor(vAtW * 150.0); float gh = tgHash(gp.xz + gp.y * 7.31);
    if (gh > 0.986) {
      vec3 gn = normalize(tNw + (vec3(tgHash(gp.xz + 3.1), tgHash(gp.zx + 5.7), tgHash(gp.xz + 9.2)) - 0.5) * 1.7);
      float sp = pow(max(dot(gn, normalize(normalize(cameraPosition - vAtW) + uAtSunDir)), 0.0), 180.0);
      cityEm += vec3(1.0, 0.98, 0.95) * sp * 5.0 * uGD.x * covAmt * (1.0 - smoothstep(18.0, 40.0, camD)) * atSunVis(vAtW + tNw * 0.3);
    }
  }
  #endif
  #else
  float wetK = riverW * uGD.y;                                                   // damp ground by the water
  col *= mix(1.0, 0.6, wetK); rgh = mix(rgh, 0.35, wetK * 0.7);
  #endif
#elif TG_KIND == 3
  // ---- cast concrete apron: sound and cracked slabs in broad patches, grime, damp hollows that mirror the lamps
  vec3 uvp = vec3(vAtW.xz * uLS[0], 0.0);
  cA = texture(tLA, uvp); cN = texture(tLN, uvp);
  if (slope > 0.45) { vec2 sp = abs(tNw.x) > abs(tNw.z) ? vAtW.zy : vAtW.xy, sx = abs(tNw.x) > abs(tNw.z) ? dPx.zy : dPx.xy, sy = abs(tNw.x) > abs(tNw.z) ? dPy.zy : dPy.xy;   // retaining faces
    cA = textureGrad(tLA, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN = textureGrad(tLN, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN.xy = vec2(0.5); }
  col = cA.rgb * uLT[0]; rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; hAcc = cN.w;
  float wCr = smoothstep(0.52, 0.66, patchN * 0.55 + nzB * 0.45);
  if (wCr > 0.004) {
    uvp = vec3(vAtW.xz * uLS[1] + 0.31, 1.0); cA = texture(tLA, uvp); cN = texture(tLN, uvp);
    bl = TG_BLEND(wCr, 1.0 - cN.w); col = mix(col, cA.rgb * uLT[1], bl); rgh = mix(rgh, cA.a, bl); nT = mix(nT, cN.xy * 2.0 - 1.0, bl); aoD = mix(aoD, cN.z, bl); hAcc = mix(hAcc, cN.w, bl);
  }
  col *= (0.84 + 0.32 * nzA) * (1.0 - 0.34 * smoothstep(0.55, 0.8, nzC * 0.55 + nzB * 0.45));
  float streakP = texture2D(tNoise, vec2(vAtW.x * 0.31, vAtW.z * 0.011)).g;                            // run-off toward the drains
  col *= 1.0 - 0.07 * smoothstep(0.55, 0.75, streakP);
  float pud = smoothstep(0.5, 0.64, patchN * 0.5 + macro * 0.25 + nzB * 0.25) * uGD.y;
  float pudIn = pud * (1.0 - smoothstep(0.35, 0.75, hAcc));
  col *= mix(1.0, 0.62, pud); rgh = mix(rgh, mix(0.34, 0.07, pudIn), pud); nT *= 1.0 - pudIn * 0.85;
  dN = vec3(nT.x, 0.0, nT.y);
#else
  // ---- station hull: sheets of ceramic-coated plates; 32 m sections each from their own batch, split by structural joints
  vec3 uvp = vec3(vAtW.xz * uLS[0], 0.0);
  cA = texture(tLA, uvp); cN = texture(tLN, uvp);
  if (slope > 0.45) { vec2 sp = abs(tNw.x) > abs(tNw.z) ? vAtW.zy : vAtW.xy, sx = abs(tNw.x) > abs(tNw.z) ? dPx.zy : dPx.xy, sy = abs(tNw.x) > abs(tNw.z) ? dPy.zy : dPy.xy;   // the faces of deck steps are plated walls
    cA = textureGrad(tLA, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN = textureGrad(tLN, vec3(sp * uLS[0], 0.0), sx * uLS[0], sy * uLS[0]); cN.xy = vec2(0.5); }
  float farH = smoothstep(40.0, 160.0, camD);                                                           // far off the plates merge into sections
  vec2 sec = vAtW.xz / 32.0; vec2 sid = floor(sec), sf = sec - sid;
  float sTone = tgHash(sid + 2.3), sKind = tgHash(sid + 9.1);
  col = mix(cA.rgb, vec3(uLM[0]) * vec3(1.0, 1.02, 1.06), farH * 0.7) * uLT[0] * (0.88 + 0.24 * sTone) * (0.9 + 0.2 * nzA);
  col = mix(col, col * vec3(0.78, 0.81, 0.88), step(0.8, sKind));                                       // the odd darker replacement section
  rgh = cA.a; nT = cN.xy * 2.0 - 1.0; aoD = cN.z; tMetal = cN.w * 0.3; hAcc = 0.5;
  float jd = min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y)) * 32.0, jw = fwidth(jd) + 0.004;
  float trench = 1.0 - smoothstep(0.06 - jw, 0.06 + jw, jd), lip = (1.0 - smoothstep(0.06, 0.16, jd)) * (1.0 - trench);
  col = mix(col, vec3(0.012, 0.013, 0.016), trench * (1.0 - farH * 0.5)); col = mix(col, vec3(0.34, 0.35, 0.37), lip * 0.8); tMetal = max(tMetal * (1.0 - trench), lip * 0.9); rgh = mix(rgh, 0.42, lip);
  aoD *= 1.0 - trench * 0.85;
  // dust, micrometeorite peppering and long scorch marks from thruster wash
  float scorch = texture2D(tNoise, vec2(vAtW.x * 0.013 + 0.2, vAtW.z * 0.21)).r;
  col *= 1.0 - 0.2 * smoothstep(0.58, 0.8, scorch) - 0.1 * smoothstep(0.6, 0.85, nzC);
  rgh = clamp(rgh + (nzC - 0.5) * 0.22 + (nzB - 0.5) * 0.12, 0.12, 1.0);
  dN = vec3(nT.x, 0.0, nT.y);
#endif
  diffuseColor.rgb = min(col, vec3(0.93));
  vec3 tNf = normalize(tNw + dN * uGD.w);
  float tRough = clamp(rgh, 0.06, 1.0);
  tAO *= mix(1.0, aoD, 0.7);
`,td=1.3;function nd(e,t,n,r){if(!t)return null;let i={shallow:4171680,deep:997962,foam:0xffffff,flow:1,bed:7037520,...r.water||{},...r.ground&&r.ground.water||{}},a=e.n-1,o=[],s=[-1,-.6,-.25,0,.25,.6,1],c=s.length;for(let t=0,n=Math.floor(a/2)+1;t<n;t++){let n=Math.min(a,t*2);o.push([e.px[n],e.pz[n],e.py[n],n,n*e.ds,n<a?(e.py[n+1]-e.py[n])/e.ds:0])}let l=t.ends;if(l){let t=e.head[0],n=e.head[a],r=[];for(let i=8;i<=l.ext;i+=8)r.unshift([e.px[0]-Math.sin(t)*i,e.pz[0]-Math.cos(t)*i,e.py[0]-l.g0*i,0,-i,l.g0]),o.push([e.px[a]+Math.sin(n)*i,e.pz[a]+Math.cos(n)*i,e.py[a]+l.g1*i,a,a*e.ds+i,l.g1]);o.unshift(...r)}let u=o.length,d=new Float32Array(u*c*3),f=new Float32Array(u*c*3),p=[],m=!1;for(let t=0;t<u;t++){let n=o[t],r=n[3],i=e.ch.river[r],a=i>.5?i*1.4+9:0,l=e.riverT[r],h=e.head[r],g=-Math.cos(h),_=Math.sin(h);a>0&&(m=!0);for(let e=0;e<c;e++){let r=(t*c+e)*3,i=l+s[e]*a;d[r]=n[0]+g*i,d[r+1]=n[2]-td,d[r+2]=n[1]+_*i,f[r]=n[4],f[r+1]=s[e]*a,f[r+2]=-n[5]}if(t<u-1&&a>0)for(let e=0;e<c-1;e++){let n=t*c+e,r=n+1,i=n+c,a=i+1;p.push(n,r,i,i,r,a)}}let h=r.sea;if(!m&&!h)return null;let g=new ut;if(h){let e=h.reach??6e3,n=t.ox-e,r=t.ox+t.sx+e,i=t.oz-e,a=t.oz+t.sz+e,o=h.level;g.setAttribute(`position`,new ht(new Float32Array([n,o,i,r,o,i,n,o,a,r,o,a]),3)),g.setAttribute(`aST`,new ht(new Float32Array([i,n,0,i,r,0,a,n,0,a,r,0]),3)),p.length=0,p.push(0,2,1,1,2,3)}else g.setAttribute(`position`,new ht(d,3)),g.setAttribute(`aST`,new ht(f,3));let _=new Float32Array(g.attributes.position.count*3);for(let e=1;e<_.length;e+=3)_[e]=1;g.setAttribute(`normal`,new ht(_,3)),g.setIndex(p),g.computeBoundingSphere();let y=e=>({value:new U(e)}),b={uTime:{value:0},tNoise:{value:Gc()},tTH:{value:t.hRT.texture},uMapV:{value:new E(t.ox,t.oz,1/t.cell,0)},uShallow:y(i.shallow),uDeep:y(i.deep),uFoam:y(i.foam),uBed:y(i.bed),uSunCol:y(n.sunColor),uWallCol:y(i.wall??(r.pal?r.pal.rock2:5592405)),uAmb:y(n.hemiSky),uWallGlow:y(i.glow||0),uFlow:{value:i.flow},uSurf:{value:i.surf??0},uSunI:{value:(n.sunIntensity??3)/3},uSunDirW:{value:(n.sunDir?n.sunDir.clone():new v(0,.3,-1)).normalize()},uRefl:{value:new E(i.reflSat??0,...i.reflTint||[1,1,1])},uGlit:{value:new E(...h&&h.glitter?[h.glitter.amp??1,h.glitter.spark??1,h.glitter.rough??.16,0]:[0,0,0,0])}},x=new Gt({color:0xffffff,roughness:.08,metalness:0,envMapIntensity:i.env??1});x.onBeforeCompile=e=>{uc(e),Object.assign(e.uniforms,b),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec3 aST; varying vec3 vST;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
 vST = aST;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
        varying vec3 vST;
        uniform float uTime, uFlow, uSunI, uSurf; uniform sampler2D tNoise, tTH; uniform vec4 uMapV;
        uniform vec3 uShallow, uDeep, uFoam, uBed, uSunCol, uWallCol, uAmb, uWallGlow; uniform vec3 uSunDirW; uniform vec4 uGlit; uniform vec4 uRefl;   // [isl4] uRefl
        float wTerrH(vec2 w){ vec2 fp = (w - uMapV.xy) * uMapV.z - 0.5; vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tTH, 0) - 1;
          float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tTH, clamp(i0+ivec2(1,0), ivec2(0), mx), 0).r;
          float c = texelFetch(tTH, clamp(i0+ivec2(0,1), ivec2(0), mx), 0).r, d = texelFetch(tTH, clamp(i0+ivec2(1,1), ivec2(0), mx), 0).r;
          return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
        float wHgt(vec2 uv){ return texture2D(tNoise, uv).r; }
        float wNear(vec2 w){ ivec2 ip = ivec2((w - uMapV.xy) * uMapV.z); ivec2 mx = textureSize(tTH, 0) - 1; return texelFetch(tTH, clamp(ip, ivec2(0), mx), 0).r; }`).replace(`#include <map_fragment>`,`
        float wDepth = vAtW.y - wTerrH(vAtW.xz);
        if (wDepth < -0.6) discard;
        float wSpeed = (0.9 + vST.z * 30.0) * uFlow;
        vec2 fuv = vec2(vST.y, vST.x);
        // three ripple trains carried downstream at different speeds, plus a cross chop
        vec2 u1 = fuv * 0.021 + vec2(0.0, -uTime * 0.045 * wSpeed);
        vec2 u2 = fuv * 0.057 + vec2(uTime * 0.012, -uTime * 0.085 * wSpeed);
        vec2 u3 = vAtW.xz * 0.19 + vec2(uTime * 0.05, -uTime * 0.04);
        vec2 u4 = fuv * 0.31 + vec2(-uTime * 0.03, -uTime * 0.21 * wSpeed);
        float we = 0.012;
        float h1 = wHgt(u1), h2 = wHgt(u2), h3 = wHgt(u3), h4 = wHgt(u4);
        vec2 wg = (vec2(wHgt(u1 + vec2(we,0.0)) - h1, wHgt(u1 + vec2(0.0,we)) - h1) * 1.2
                 + vec2(wHgt(u2 + vec2(we,0.0)) - h2, wHgt(u2 + vec2(0.0,we)) - h2) * 0.9
                 + vec2(wHgt(u3 + vec2(we,0.0)) - h3, wHgt(u3 + vec2(0.0,we)) - h3) * 0.5
                 + vec2(wHgt(u4 + vec2(we,0.0)) - h4, wHgt(u4 + vec2(0.0,we)) - h4) * 0.35) / we;
        float wCamD = length(vAtW - cameraPosition);
        float wDz = max(wDepth, 0.0);
        // calmer in the deep pools, livelier over the shallows; ripples flatten with distance instead of sparkling
        wg *= 0.03 * (1.0 + vST.z * 25.0) * mix(1.5, 0.8, smoothstep(0.2, 2.0, wDz)) / (1.0 + wCamD * 0.004);
        vec3 wN = normalize(vec3(-wg.x, 1.0, -wg.y));
        #ifdef TD_GLIT
        // [cc] the open Pacific: a long swell and two chops whose slopes hold with distance (so the sun's path on the water
        // widens toward the horizon instead of shrinking to a line), roughness rising with distance for the same reason
        vec2 sp = vAtW.xz; float se = 0.01;
        vec2 q1 = sp * 0.0042 + vec2(uTime * 0.006, uTime * 0.0025), q2 = sp * 0.013 + vec2(-uTime * 0.011, uTime * 0.014), q3 = sp * 0.047 + vec2(uTime * 0.03, -uTime * 0.021), q4 = sp * 0.16 + vec2(-uTime * 0.05, -uTime * 0.07);
        float a1 = wHgt(q1), a2 = wHgt(q2), a3 = wHgt(q3), a4 = wHgt(q4);
        vec2 sg = vec2(wHgt(q1 + vec2(se, 0.0)) - a1, wHgt(q1 + vec2(0.0, se)) - a1) * 0.0042 * 26.0
                + vec2(wHgt(q2 + vec2(se, 0.0)) - a2, wHgt(q2 + vec2(0.0, se)) - a2) * 0.013 * 12.0
                + vec2(wHgt(q3 + vec2(se, 0.0)) - a3, wHgt(q3 + vec2(0.0, se)) - a3) * 0.047 * 3.2
                + vec2(wHgt(q4 + vec2(se, 0.0)) - a4, wHgt(q4 + vec2(0.0, se)) - a4) * 0.16 * 0.7 * (1.0 - smoothstep(60.0, 400.0, wCamD));
        sg = sg / se * uGlit.x * mix(1.0, 0.6, smoothstep(150.0, 2500.0, wCamD));
        wN = normalize(vec3(-sg.x, 1.0, -sg.y));
        float wGl = a3 * 0.6 + a4 * 0.4;   // sparkle seed
        #endif
        // what is seen through the surface: the bed up close to the bank, green-brown depth further out
        vec3 wBody = mix(uShallow, uDeep, 1.0 - exp(-wDz * 0.55));
        wBody = mix(uBed * (0.75 + 0.4 * h3), wBody, 1.0 - exp(-wDz * 1.7));
        // foam: laps along the bank, streaks where the bed steepens, and specks carried on the current
        float lap = sin(wDz * 9.0 - uTime * 1.6 + h3 * 6.0) * 0.5 + 0.5;
        float shore = (1.0 - smoothstep(0.0, 0.35, wDz)) * (0.25 + 0.75 * lap) * smoothstep(0.42, 0.7, h3 * 0.6 + h2 * 0.5);
        shore = max(shore, uSurf * (1.0 - smoothstep(0.2, 2.4, wDz)) * smoothstep(0.25, 0.75, sin(wDz * 3.2 - uTime * 1.1 + h3 * 7.0) * 0.5 + 0.5 + h2 * 0.3 - 0.15));   // [td] surf: wide rolling bands against a sea cliff (0 on rivers)
        float rap = smoothstep(0.02, 0.09, vST.z) * smoothstep(0.6, 0.82, wHgt(fuv * vec2(0.13, 0.035) + vec2(0.0, -uTime * 0.25 * wSpeed)) * 0.7 + h3 * 0.45) * 0.8;
        float fleck = smoothstep(0.7, 0.86, h4 * 0.6 + h2 * 0.5) * 0.25 * (1.0 - smoothstep(0.4, 2.5, wDz));
        float wFoam = clamp(shore + rap + fleck, 0.0, 1.0);
        diffuseColor.rgb = mix(wBody, uFoam, wFoam * 0.9);
        float wRough = mix(0.07, 0.75, wFoam) + smoothstep(60.0, 400.0, wCamD) * 0.1;
        #ifdef TD_GLIT
        wRough = mix(mix(0.05, uGlit.z, smoothstep(80.0, 1800.0, wCamD)), 0.75, wFoam);
        #endif
        wN = normalize(mix(wN, vec3(0.0, 1.0, 0.0), wFoam * 0.6));`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = wRough;`).replace(`#include <normal_fragment_maps>`,`normal = normalize(mat3(viewMatrix) * wN);`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
        if (uRefl.x > 0.0) { vec3 is = reflectedLight.indirectSpecular; float l = dot(is, vec3(0.2126, 0.7152, 0.0722)); reflectedLight.indirectSpecular = mix(is, l * uRefl.yzw, uRefl.x); }   // [isl4]
        #ifdef TD_GLIT
        {
          // [cc] glitter: hot points where a facet throws the low sun straight at the eye, densest on the sun's path
          vec3 gV = normalize(cameraPosition - vAtW), gR = reflect(-gV, wN); float gA = max(dot(gR, normalize(uSunDirW)), 0.0);
          float gS = smoothstep(0.62, 0.9, fract(wGl * 7.3 + uTime * 0.35) * 0.5 + wGl * 0.6) * pow(gA, 900.0) * 60.0 + pow(gA, 90.0) * 1.2;
          reflectedLight.directSpecular += uSunCol * uSunI * gS * uGlit.y * (1.0 - wFoam);
        }
        #endif
        #ifndef TD_SEA
        {
          // the valley walls and banks in the mirror: march the reflected ray over the baked height field
          vec3 wV = normalize(cameraPosition - vAtW); vec3 wR = reflect(-wV, wN); wR.y = abs(wR.y);
          vec3 wRm = normalize(vec3(wR.x, max(wR.y, 0.03), wR.z)); float wt = 6.0, wHit = 0.0; vec3 wq = vAtW;
          for (int i = 0; i < 12; i++) {
            wq = vAtW + wRm * wt;
            if (wNear(wq.xz) > wq.y) { vec3 qm = vAtW + wRm * (wt / 1.6 + wt) * 0.5; if (wNear(qm.xz) > qm.y) wq = qm; wHit = 1.0; break; }
            wt *= 1.6;
          }
          if (wHit > 0.5) {
            float wF = 0.02 + 0.98 * pow(1.0 - max(dot(wN, wV), 0.0), 5.0);
            vec3 wc = uWallCol * (uAmb * 0.5 + uSunCol * uSunI * 0.5 * atSunVis(wq));
            vec2 gc = floor(wq.xz / 22.0); float gh = fract(sin(dot(gc, vec2(12.9898, 78.233))) * 43758.5453);
            wc += uWallGlow * (0.25 + 1.2 * gh) * mix(vec3(1.0, 0.25, 0.7), vec3(0.2, 0.8, 1.0), fract(gh * 7.31));
            vec4 wf = atFog(wq, vAtW); wc = mix(wc, wf.rgb, wf.a);
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, wc * wF, (1.0 - wFoam) * 0.92);
          }
        }
        #endif`)},h&&(x.defines={...x.defines,TD_SEA:1},x.polygonOffset=!0,x.polygonOffsetFactor=-1,x.polygonOffsetUnits=-4),h&&h.glitter&&(x.defines={...x.defines,TD_GLIT:1}),x.customProgramCacheKey=()=>h?h.glitter?`tg-water-v2-sea-glit`:`tg-water-v2-sea`:`tg-water-v2`;let S=new V(g,x);return S.frustumCulled=!1,S.receiveShadow=!0,S.castShadow=!1,S.userData.update=e=>{b.uTime.value=e},S}var rd={gate:{radius:24,color:4646655},boost:{radius:21,color:0xffa238},checkpoint:{radius:30,color:0xffe07a},finish:{radius:44,color:0xffffff}},id={idle:.28,after:.5,next:1,passed:.06,missed:.12},ad=null,od=null,sd=null,cd=null;function ld(){ad||(ad=new Ve(1,.045,8,72),sd=new Ve(.93,.016,6,72),od=new Ye(.07,.26,.16),cd=new Oe(0,.93,48,1))}var ud=new Gt({color:2106926,metalness:.85,roughness:.35});function dd(e,n){ld();let r=rd[e],i=n||r.radius,a=new t,o=new V(ad,ud);o.scale.setScalar(i),o.castShadow=!0,a.add(o);let s=e===`finish`?12:e===`checkpoint`?8:6;for(let e=0;e<s;e++){let t=e/s*Math.PI*2+Math.PI/s,n=new V(od,ud);n.scale.setScalar(i),n.position.set(Math.cos(t)*i*1.08,Math.sin(t)*i*1.08,0),n.rotation.z=t-Math.PI/2,n.castShadow=!0,a.add(n)}let c=new U(r.color),l=new se({color:c.clone(),fog:!1,toneMapped:!1}),u=new V(sd,l);u.scale.setScalar(i),a.add(u);let d=new et({uniforms:{uColor:{value:c.clone()},uTime:{value:0},uAmt:{value:.3}},vertexShader:`varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`varying vec2 vP; uniform vec3 uColor; uniform float uTime, uAmt;
      void main(){ float r = length(vP) / 0.93; float a = atan(vP.y, vP.x);
        float rim = smoothstep(0.55, 1.0, r); float pulse = 0.5 + 0.5 * sin(r * 26.0 - uTime * 7.0);
        float spokes = smoothstep(0.92, 1.0, sin(a * 12.0 + uTime * 1.5) * 0.5 + 0.5) * smoothstep(0.35, 1.0, r);
        float al = (rim * rim * (0.35 + 0.5 * pulse) + spokes * 0.35 + 0.035) * uAmt;
        gl_FragColor = vec4(uColor * al * 2.2, al); }`,transparent:!0,depthWrite:!1,side:2,blending:2}),f=new V(cd,d);f.scale.setScalar(i),f.renderOrder=5,a.add(f);let p={group:a,kind:e,radius:i,color:r.color,glowMat:l,discMat:d,base:c,level:.3,want:.3,state:`idle`,passed:!1};return p.setState=e=>{p.state=e,p.want=id[e]??.3,e===`missed`?p.tint=0xff4030:p.tint=null},p.update=(e,t)=>{p.level+=(p.want-p.level)*Math.min(1,e*6);let n=p.level*(p.state===`next`?1+.25*Math.sin(t*6):1);l.color.copy(p.tint?fd.set(p.tint):p.base).multiplyScalar(.25+n*3.2),d.uniforms.uTime.value=t,d.uniforms.uAmt.value=p.state===`next`?1:p.state===`after`?.4:p.state===`idle`?.18:0,f.visible=d.uniforms.uAmt.value>.01},p}var fd=new U;function pd(e,n={}){let{track:r,terrain:i}=e,a=new Et((n.seed||7)*131+5),o=n.spacing||340,s=[],c=new t,l=(t,n)=>{let a=r.heading(r.project(t.x,t.z,-1).s);for(let e of[1.15,.6])for(let r=0;r<12;r++){let o=r/12*Math.PI*2,s=t.x-Math.cos(a)*Math.cos(o)*n*e,c=t.z+Math.sin(a)*Math.cos(o)*n*e,l=t.y+Math.sin(o)*n*e;if(i.height(s,c)>l-3)return!1;for(let t of[-60,60])if(e>1&&i.height(s+Math.sin(a)*t,c+Math.cos(a)*t)>l-3)return!1}return i.height(t.x,t.z)>t.y-n*.5?!1:!(e.bvh&&e.blocked&&e.blocked(t,n*.8))},u=new _e,d=new v,f=(t,n)=>{d.copy(n).sub(t);let a=d.length();if(a<1)return!0;d.multiplyScalar(1/a);for(let e=20;e<a-10;e+=14){let n=t.x+d.x*e,a=t.y+d.y*e,o=t.z+d.z*e;if(i.height(n,o)>a-14)return!1;let s=r.heading(r.project(n,o,-1).s);for(let e of[-13,13])if(i.height(n-Math.cos(s)*e,o+Math.sin(s)*e)>a-6)return!1}if(e.bvh){for(let n of[[0,0],[0,7],[0,-7]])if(u.origin.copy(t),u.origin.y+=n[1],u.direction.copy(d),e.bvh.raycastFirst(u,2,0,a-6))return!1;let n=r.heading(r.project(t.x,t.z,-1).s);for(let r of[-11,11])if(u.origin.set(t.x-Math.cos(n)*r,t.y,t.z+Math.sin(n)*r),u.direction.copy(d),e.bvh.raycastFirst(u,2,0,a-6))return!1}return!0},p=[],m=(t,n,i)=>{if(!e.bvh)return!0;if(e.blocked(t,i*.7))return!1;let a=r.tangent(n),o=r.right(n);for(let[n,r]of[[0,0],[.6,0],[-.6,0],[0,.55],[0,-.55]])if(u.origin.copy(t).addScaledVector(o,n*i).addScaledVector(a,-90),u.origin.y+=r*i,u.direction.copy(a),e.bvh.raycastFirst(u,2,0,180))return!1;return!0};for(let t of e.setpieces&&e.setpieces.passages||[]){if(t.s<=r.s0+120||t.s>=r.s1-150)continue;let e=[t,...t.alts||[]].find(e=>m(e.pos,e.s,Math.min(e.r||24,26)));e&&p.push({s:e.s,pos:e.pos,lat:e.t,r:e.r})}p.sort((e,t)=>e.s-t.s);for(let e=p.length-1;e>0;e--)p[e].s-p[e-1].s<110&&p.splice(e,1);let h=p.slice(),g=Math.floor((r.s1-r.s0-260)/o);for(let e=0;e<g;e++){let t=r.s0+260+e*o+a.range(-40,40);h.every(e=>Math.abs(e.s-t)>175)&&p.push({s:t})}p.sort((e,t)=>e.s-t.s),p.push({s:r.s1,last:!0});let _=0,y=0,b=a.range(0,6),x=r.s0,C=r.point(r.s0-200,0,r.val(`fly`,r.s0));for(let e=0;e<p.length;e++){let t=p[e],n=!!t.last,o=t.s,u=n?`finish`:e%6==5?`checkpoint`:e%7==3?`boost`:`gate`;t.pos&&u===`checkpoint`&&t.r&&t.r<26&&(u=`gate`);let d=t.pos&&t.r?J(t.r,17,rd[u].radius):rd[u].radius,m=r.val(`w`,o),h=r.val(`fly`,o),g=null;if(t.pos)g=t.pos.clone(),_=t.lat??0;else{let t=Math.max(0,m*.62-d*.5),s=Math.max(60,(o-x)*.3),c=n?0:J(Math.sin(e*.9+b)*t*.8+a.range(-1,1)*t*.35,-t,t),u=J(c,_-s,_+s),p=n?h+10:h+Math.sin(e*.63+b*2)*16+a.range(-8,8),v=[[0,0],[0,18],[-u*.5,10],[-u,10],[-u,30],[40,20],[-40,20],[0,45],[0,-20],[80,15],[-80,15],[-u+60,40],[-u-60,40],[120,30],[-120,30]],y=null;for(let[e,t]of v){if(Math.abs(u+e)>m*.9)continue;let n=r.point(o,u+e,Math.max(p+t,d+14));if(l(n,d)&&(y||(y=[n,u+e]),f(C,n))){g=n,_=u+e;break}}if(n){let e=i.height(r.x(o),r.z(o));g=r.point(o,0,0),g.y=Math.max(r.y(o)+h+10,e+72.5),_=0}if(!g)continue}x=o,C=g;let S=dd(u,d);S.s=o,S.pos=g,S.index=y++,S.fwd=r.tangent(o),S.fwd.y*=.5,S.fwd.normalize(),S.group.position.copy(g),S.group.quaternion.setFromUnitVectors(new v(0,0,1),S.fwd),c.add(S.group),s.push(S)}let w=[r.point(r.s0-500,0,r.val(`fly`,r.s0-500))];for(let e of s)w.push(e.pos.clone());w.push(r.point(r.s1+400,0,r.val(`fly`,r.s1)+60));let T=new Bt(w,!1,`centripetal`),E=T.getLength(),D=Math.floor(E/42),O=new Be;O.moveTo(0,1.6),O.lineTo(2.4,-.8),O.lineTo(2.4,-1.9),O.lineTo(0,.5),O.lineTo(-2.4,-1.9),O.lineTo(-2.4,-.8),O.closePath();let k=new mt(O);k.rotateX(-Math.PI/2),k.rotateY(Math.PI);let A=new Float32Array(D),j=new et({uniforms:{uS:{value:0},uTime:{value:0},uColor:{value:new U(8057599)}},vertexShader:`attribute float aS; varying float vA; uniform float uS, uTime;
      void main(){ float ds = aS - uS;
        vA = smoothstep(20.0, 90.0, ds) * (1.0 - smoothstep(700.0, 1300.0, ds)) * (0.45 + 0.55 * (0.5 + 0.5 * sin(aS * 0.05 - uTime * 6.0)));
        vec4 wp = modelMatrix * instanceMatrix * vec4(position * (1.0 + 0.0009 * clamp(ds, 0.0, 1300.0) * 1.6), 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp; }`,fragmentShader:`varying float vA; uniform vec3 uColor; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uColor * vA * 1.6, vA); }`,transparent:!0,depthWrite:!1,blending:2,side:2}),M=new Tt(k,j,D),N=new z,P=new ft,F=new v,I=new v,L=new v(1,1,1);for(let e=0;e<D;e++){let t=(e+.5)/D;T.getPointAt(t,I),T.getTangentAt(t,F);let n=Math.atan2(F.x,F.z),i=Math.asin(J(F.y,-1,1));P.setFromEuler(new S(-i,n,0,`YXZ`)),N.compose(I,P,L),M.setMatrixAt(e,N),A[e]=r.project(I.x,I.z,-1).s}return k.setAttribute(`aS`,new tt(A,1)),M.frustumCulled=!1,M.renderOrder=4,c.add(M),e.root.add(c),e.gates=s,e.line=T,e.updaters.push((t,n)=>{for(let e of s)e.update(t,n);j.uniforms.uTime.value=n,j.uniforms.uS.value=e.focusS||0}),s}var md=1.25,hd=65535,gd=2**-24,_d=Symbol(`SKIP_GENERATION`),vd={strategy:0,maxDepth:40,targetLeafSize:10,useSharedArrayBuffer:!1,setBoundingBox:!0,onProgress:null,indirect:!1,verbose:!0,range:null,[_d]:!1};function yd(e,t,n){return n.min.x=t[e],n.min.y=t[e+1],n.min.z=t[e+2],n.max.x=t[e+3],n.max.y=t[e+4],n.max.z=t[e+5],n}function bd(e){let t=-1,n=-1/0;for(let r=0;r<3;r++){let i=e[r+3]-e[r];i>n&&(n=i,t=r)}return t}function xd(e,t,n){for(let r=0;r<3;r++){let i=t[e+2*r],a=t[e+2*r+1],o=i-a,s=i+a;o<n[r]&&(n[r]=o),s>n[r+3]&&(n[r+3]=s)}}function Sd(e){let t=e[3]-e[0],n=e[4]-e[1],r=e[5]-e[2];return 2*(t*n+n*r+r*t)}function Cd(e,t){return t[e+15]===hd}function wd(e,t){return t[e+6]}function Td(e,t){return t[e+14]}function Ed(e){return e+8}function Dd(e,t){return e+t[e+6]*8}function Od(e,t){return t[e+7]}function kd(e){return e}function Ad(e,t,n,r,i){let a=1/0,o=1/0,s=1/0,c=-1/0,l=-1/0,u=-1/0,d=1/0,f=1/0,p=1/0,m=-1/0,h=-1/0,g=-1/0,_=e.offset||0;for(let r=(t-_)*6,i=(t+n-_)*6;r<i;r+=6){let t=e[r+0],n=e[r+1],i=t-n,_=t+n;i<a&&(a=i),_>c&&(c=_),t<d&&(d=t),t>m&&(m=t);let v=e[r+2],y=e[r+3],b=v-y,x=v+y;b<o&&(o=b),x>l&&(l=x),v<f&&(f=v),v>h&&(h=v);let S=e[r+4],C=e[r+5],w=S-C,T=S+C;w<s&&(s=w),T>u&&(u=T),S<p&&(p=S),S>g&&(g=S)}r[0]=a,r[1]=o,r[2]=s,r[3]=c,r[4]=l,r[5]=u,i[0]=d,i[1]=f,i[2]=p,i[3]=m,i[4]=h,i[5]=g}var jd=8,Md=8,Nd=new Int32Array(jd),Pd=new Float32Array(48),Fd=new Float32Array(48),Id=new Float32Array(6),Ld=new Float32Array(6),Rd=new Int32Array(Md),zd=new Float32Array(48);function Bd(e,t,n,r){for(let i=0;i<3;i++){let a=t[e+2*i],o=t[e+2*i+1],s=a-o,c=a+o;s<n[r+i]&&(n[r+i]=s),c>n[r+i+3]&&(n[r+i+3]=c)}}function Vd(e,t){let n=e[t+3]-e[t],r=e[t+4]-e[t+1],i=e[t+5]-e[t+2];return 2*(n*r+r*i+i*n)}function Hd(e,t,n,r,i,a){let o=-1,s=0;if(a===0)o=bd(t),o!==-1&&(s=(t[o]+t[o+3])/2);else if(a===1)o=bd(e),o!==-1&&(s=Ud(n,r,i,o));else if(a===2){let a=Sd(e),c=md*i,l=n.offset||0,u=(r-l)*6,d=(r+i-l)*6;for(let e=0;e<3;e++){let r=t[e],l=(t[e+3]-r)/jd;if(i<Md){for(let t=0;t<i;t++){let r=u+t*6,i=n[r+2*e],a=t;for(;a>0&&n[Rd[a-1]+2*e]>i;)Rd[a]=Rd[a-1],a--;Rd[a]=r}for(let e=0;e<3;e++)Id[e]=1/0,Id[e+3]=-1/0,Ld[e]=1/0,Ld[e+3]=-1/0;for(let e=i-1;e>=0;e--)xd(Rd[e],n,Ld),zd.set(Ld,e*6);for(let t=0;t<i-1;t++){xd(Rd[t],n,Id);let r=n[Rd[t+1]+2*e];if(n[Rd[t]+2*e]===r)continue;let l=t+1,u=i-l,d=Sd(Id)/a,f=Vd(zd,l*6)/a,p=1+md*(d*l+f*u);p<c&&(o=e,c=p,s=r)}}else{for(let e=0;e<jd;e++){Nd[e]=0;for(let t=0;t<3;t++)Pd[e*6+t]=1/0,Pd[e*6+t+3]=-1/0}for(let t=u;t<d;t+=6){let i=~~((n[t+2*e]-r)/l);i>=jd&&(i=7),Nd[i]++,Bd(t,n,Pd,i*6)}for(let e=0;e<6;e++)Fd[42+e]=Pd[42+e];for(let e=6;e>=0;e--){let t=e*6,n=t+6;for(let e=0;e<3;e++)Fd[t+e]=Math.min(Pd[t+e],Fd[n+e]),Fd[t+e+3]=Math.max(Pd[t+e+3],Fd[n+e+3])}let t=0;for(let n=0;n<7;n++){let u=n*6,d=Nd[n];if(d!==0)for(let e=0;e<3;e++)t===0?(Id[e]=Pd[u+e],Id[e+3]=Pd[u+e+3]):(Id[e]=Math.min(Id[e],Pd[u+e]),Id[e+3]=Math.max(Id[e+3],Pd[u+e+3]));t+=d;let f=0,p=0;t!==0&&(f=Sd(Id)/a);let m=i-t;m!==0&&(p=Vd(Fd,u+6)/a);let h=1+md*(f*t+p*m);h<c&&(o=e,c=h,s=r+l+n*l)}}}}else typeof a==`function`?{axis:o,pos:s}=a(e,t,n,r,i,n.offset):console.warn(`BVH: Invalid build strategy value ${a} used.`);return{axis:o,pos:s}}function Ud(e,t,n,r){let i=0,a=e.offset;for(let o=t,s=t+n;o<s;o++)i+=e[(o-a)*6+r*2];return i/n}function Wd(e,t,n,r,i,a){let o=r,s=r+i-1,c=a.pos,l=a.axis*2,u=n.offset||0;for(;;){for(;o<=s&&n[(o-u)*6+l]<c;)o++;for(;o<=s&&n[(s-u)*6+l]>=c;)s--;if(o<s){for(let n=0;n<t;n++){let r=e[o*t+n];e[o*t+n]=e[s*t+n],e[s*t+n]=r}for(let e=0;e<6;e++){let t=o-u,r=s-u,i=n[t*6+e];n[t*6+e]=n[r*6+e],n[r*6+e]=i}o++,s--}else return o}}var Gd=2**32,Kd=new Float32Array(6),qd=new Float32Array(6);function Jd(e,t,n,r,i,a){let{maxDepth:o,verbose:s,targetLeafSize:c,_strictLeafSize:l=1/0,strategy:u,onProgress:d,useSharedArrayBuffer:f=!1}=i,p=e.primitiveBuffer,m=e.primitiveBufferStride,h=new(f?SharedArrayBuffer:ArrayBuffer)(32*Math.max(1,2*Math.ceil(r)-1)),g=new Float32Array(h),_=new Uint32Array(h),v=new Uint16Array(h),y=0,b=!1;return Ad(t,n,r,Kd,qd),C(n,r,0),h.slice(0,y*32);function x(e){d&&d((e-a.offset)/a.count)}function S(e,t,n){let r=e*2;_[e+6]=t,v[r+14]=n,v[r+15]=hd,x(t+n)}function C(e,n,r){let i=y++,a=i*8;g.set(Kd,a),!b&&r>=o&&(b=!0,s&&console.warn(`BVH: Max depth of ${o} reached when generating BVH. Consider increasing maxDepth.`));let d=n>l;if(n<=c&&!d||r>=o){S(a,e,n);return}let f=Hd(Kd,qd,t,e,n,u),h=f.axis===-1?-1:Wd(p,m,t,e,n,f);if(f.axis===-1||h===e||h===e+n){if(!d){S(a,e,n);return}f.axis=Math.max(0,bd(Kd)),h=e+Math.max(1,Math.floor(n/2))}_[a+7]=f.axis;let v=h-e;Ad(t,e,v,Kd,qd),C(e,v,r+1);let x=y-i;if(x>Gd)throw Error(`MeshBVH: Cannot store relative child node offset greater than 32 bits.`);_[a+6]=x;let w=n-v;Ad(t,h,w,Kd,qd),C(h,w,r+1)}}function Yd(e,t){let n=e.getRootRanges(t.range),r=n[0],i=n[n.length-1],a={offset:r.offset,count:i.offset+i.count-r.offset},o=new Float32Array(6*a.count);o.offset=a.offset,e.computePrimitiveBounds(a.offset,a.count,o),e._roots=n.map(n=>Jd(e,o,n.offset,n.count,t,a))}var Xd=class{constructor(e){this._getNewPrimitive=e,this._primitives=[]}getPrimitive(){let e=this._primitives;return e.length===0?this._getNewPrimitive():e.pop()}releasePrimitive(e){this._primitives.push(e)}},Zd=new class{constructor(){this.float32Array=null,this.uint16Array=null,this.uint32Array=null;let e=[],t=null;this.setBuffer=n=>{t&&e.push(t),t=n,this.float32Array=new Float32Array(n),this.uint16Array=new Uint16Array(n),this.uint32Array=new Uint32Array(n)},this.clearBuffer=()=>{t=null,this.float32Array=null,this.uint16Array=null,this.uint32Array=null,e.length!==0&&this.setBuffer(e.pop())}}},Qd,$d,ef=[],tf=new Xd(()=>new We);function nf(e,t,n,r,i,a){Qd=tf.getPrimitive(),$d=tf.getPrimitive(),ef.push(Qd,$d),Zd.setBuffer(e._roots[t]);let o=rf(0,e.geometry,n,r,i,a);Zd.clearBuffer(),tf.releasePrimitive(Qd),tf.releasePrimitive($d),ef.pop(),ef.pop();let s=ef.length;return s>0&&($d=ef[s-1],Qd=ef[s-2]),o}function rf(e,t,n,r,i=null,a=0,o=0){let{float32Array:s,uint16Array:c,uint32Array:l}=Zd,u=e*2;if(Cd(u,c)){let t=wd(e,l),n=Td(u,c);return yd(kd(e),s,Qd),r(t,n,!1,o,a+e/8,Qd)}{let u=Ed(e),d=Dd(e,l),f=u,p=d,m,h,g,_;if(i&&(g=Qd,_=$d,yd(kd(f),s,g),yd(kd(p),s,_),m=i(g),h=i(_),h<m)){f=d,p=u;let e=m;m=h,h=e,g=_}g||(g=Qd,yd(kd(f),s,g));let v=Cd(f*2,c),y=n(g,v,m,o+1,a+f/8),b;if(y===2){let e=w(f);b=r(e,T(f)-e,!0,o+1,a+f/8,g)}else b=y&&rf(f,t,n,r,i,a,o+1);if(b)return!0;_=$d,yd(kd(p),s,_);let x=Cd(p*2,c),S=n(_,x,h,o+1,a+p/8),C;if(S===2){let e=w(p);C=r(e,T(p)-e,!0,o+1,a+p/8,_)}else C=S&&rf(p,t,n,r,i,a,o+1);return!!C;function w(e){let{uint16Array:t,uint32Array:n}=Zd,r=e*2;for(;!Cd(r,t);)e=Ed(e),r=e*2;return wd(e,n)}function T(e){let{uint16Array:t,uint32Array:n}=Zd,r=e*2;for(;!Cd(r,t);)e=Dd(e,n),r=e*2;return wd(e,n)+Td(r,t)}}}var af=new Zd.constructor,of=new Zd.constructor,sf=new Xd(()=>new We),cf=new We,lf=new We,uf=new We,df=new We,ff=!1;function pf(e,t,n,r){if(ff)throw Error(`MeshBVH: Recursive calls to bvhcast not supported.`);ff=!0;let i=e._roots,a=t._roots,o,s=0,c=0,l=new z().copy(n).invert();for(let e=0,t=i.length;e<t;e++){af.setBuffer(i[e]),c=0;let t=sf.getPrimitive();yd(kd(0),af.float32Array,t),t.applyMatrix4(l);for(let e=0,i=a.length;e<i&&(of.setBuffer(a[e]),o=mf(0,0,n,l,r,s,c,0,0,t),of.clearBuffer(),c+=a[e].byteLength/32,!o);e++);if(sf.releasePrimitive(t),af.clearBuffer(),s+=i[e].byteLength/32,o)break}return ff=!1,o}function mf(e,t,n,r,i,a=0,o=0,s=0,c=0,l=null,u=!1){let d,f;u?(d=of,f=af):(d=af,f=of);let p=d.float32Array,m=d.uint32Array,h=d.uint16Array,g=f.float32Array,_=f.uint32Array,v=f.uint16Array,y=e*2,b=t*2,x=Cd(y,h),S=Cd(b,v),C=!1;if(S&&x)C=u?i(wd(t,_),Td(t*2,v),wd(e,m),Td(e*2,h),c,o+t/8,s,a+e/8):i(wd(e,m),Td(e*2,h),wd(t,_),Td(t*2,v),s,a+e/8,c,o+t/8);else if(S){let l=sf.getPrimitive();yd(kd(t),g,l),l.applyMatrix4(n);let d=Ed(e),f=Dd(e,m);yd(kd(d),p,cf),yd(kd(f),p,lf);let h=l.intersectsBox(cf),_=l.intersectsBox(lf);C=h&&mf(t,d,r,n,i,o,a,c,s+1,l,!u)||_&&mf(t,f,r,n,i,o,a,c,s+1,l,!u),sf.releasePrimitive(l)}else{let d=Ed(t),f=Dd(t,_);yd(kd(d),g,uf),yd(kd(f),g,df);let h=l.intersectsBox(uf),v=l.intersectsBox(df);if(h&&v)C=mf(e,d,n,r,i,a,o,s,c+1,l,u)||mf(e,f,n,r,i,a,o,s,c+1,l,u);else if(h){if(x)C=mf(e,d,n,r,i,a,o,s,c+1,l,u);else{let t=sf.getPrimitive();t.copy(uf).applyMatrix4(n);let l=Ed(e),f=Dd(e,m);yd(kd(l),p,cf),yd(kd(f),p,lf);let h=t.intersectsBox(cf),g=t.intersectsBox(lf);C=h&&mf(d,l,r,n,i,o,a,c,s+1,t,!u)||g&&mf(d,f,r,n,i,o,a,c,s+1,t,!u),sf.releasePrimitive(t)}}else if(v){if(x)C=mf(e,f,n,r,i,a,o,s,c+1,l,u);else{let t=sf.getPrimitive();t.copy(df).applyMatrix4(n);let l=Ed(e),d=Dd(e,m);yd(kd(l),p,cf),yd(kd(d),p,lf);let h=t.intersectsBox(cf),g=t.intersectsBox(lf);C=h&&mf(f,l,r,n,i,o,a,c,s+1,t,!u)||g&&mf(f,d,r,n,i,o,a,c,s+1,t,!u),sf.releasePrimitive(t)}}}return C}var hf=new class{constructor(){let e=null,t=null,n=null,r=!1;this.root=null,this.buffer=null,this.uint32Array=null,this.uint16Array=null,this.setBVH=(i,a)=>{if(r)throw Error(`BVHTraversalHelper: cannot call setBVH during an active traversal.`);this.root=a,this.buffer=e=i._roots[a],this.uint16Array=n=new Uint16Array(e),this.uint32Array=t=new Uint32Array(e)},this.reset=()=>{this.root=null,this.buffer=e=null,this.uint16Array=n=null,this.uint32Array=t=null},this.getRangeStart=e=>{let r=e*2;for(;!Cd(r,n);)e=Ed(e),r=e*2;return wd(e,t)},this.getRangeEnd=e=>{let r=e*2;for(;!Cd(r,n);)e=Dd(e,t),r=e*2;return wd(e,t)+Td(r,n)};let i=(e,r,a)=>{let o=Cd(r*2,n);if(!e(a,o,r)&&!o){let n=Ed(r),o=Dd(r,t);i(e,n,a+1),i(e,o,a+1)}};this.traverseBuffer=e=>{if(r)throw Error(`BVHTraversalHelper: cannot start a traversal during an active traversal.`);r=!0;try{i(e,0,0)}finally{r=!1}},this.traverse=r=>{this.traverseBuffer((i,a,o)=>{if(a){let s=o*2,c=t[o+6],l=n[s+14];return r(i,a,new Float32Array(e,o*4,6),c,l)}{let n=Od(o,t);return r(i,a,new Float32Array(e,o*4,6),n)}})}}},gf=`0.10.0`,_f=new We,vf=new Float32Array(6);typeof window<`u`&&(window.__THREE_MESH_BVH__?console.warn(`three-mesh-bvh: Multiple instances of three-mesh-bvh being imported.`):window.__THREE_MESH_BVH__=gf);var yf=class{constructor(){this._roots=null,this.primitiveBuffer=null,this.primitiveBufferStride=null}init(e){e={...vd,...e},Yd(this,e)}getRootRanges(){throw Error(`BVH: getRootRanges() not implemented`)}writePrimitiveBounds(){throw Error(`BVH: writePrimitiveBounds() not implemented`)}writePrimitiveRangeBounds(e,t,n,r){let i=1/0,a=1/0,o=1/0,s=-1/0,c=-1/0,l=-1/0;for(let n=e,r=e+t;n<r;n++){this.writePrimitiveBounds(n,vf,0);let[e,t,r,u,d,f]=vf;e<i&&(i=e),u>s&&(s=u),t<a&&(a=t),d>c&&(c=d),r<o&&(o=r),f>l&&(l=f)}return n[r+0]=i,n[r+1]=a,n[r+2]=o,n[r+3]=s,n[r+4]=c,n[r+5]=l,n}computePrimitiveBounds(e,t,n){let r=n.offset||0;for(let i=e,a=e+t;i<a;i++){this.writePrimitiveBounds(i,vf,0);let[e,t,a,o,s,c]=vf,l=(e+o)/2,u=(t+s)/2,d=(a+c)/2,f=(o-e)/2,p=(s-t)/2,m=(c-a)/2,h=(i-r)*6;n[h+0]=l,n[h+1]=f+(Math.abs(l)+f)*gd,n[h+2]=u,n[h+3]=p+(Math.abs(u)+p)*gd,n[h+4]=d,n[h+5]=m+(Math.abs(d)+m)*gd}return n}shiftPrimitiveOffsets(e){let t=this._indirectBuffer;if(t){if(t.BYTES_PER_ELEMENT===2&&t.some(t=>t+e>=2**16)){let e=t.buffer.constructor;t=new Uint32Array(new e(4*t.length)),t.set(this._indirectBuffer),this._indirectBuffer=t}for(let n=0,r=t.length;n<r;n++)t[n]+=e}else{let t=this._roots;for(let n=0;n<t.length;n++){let r=t[n],i=new Uint32Array(r),a=new Uint16Array(r),o=r.byteLength/32;for(let t=0;t<o;t++){let n=8*t;Cd(2*n,a)&&(i[n+6]+=e)}}}}traverse(e,t=0){hf.setBVH(this,t),hf.traverse(e),hf.reset()}refit(){let e=this._roots;for(let t=0,n=e.length;t<n;t++){let n=e[t],r=new Uint32Array(n),i=new Uint16Array(n),a=new Float32Array(n),o=n.byteLength/32;for(let e=o-1;e>=0;e--){let t=e*8,n=t*2;if(Cd(n,i)){let e=wd(t,r),o=Td(n,i);this.writePrimitiveRangeBounds(e,o,vf,0),a.set(vf,t)}else{let e=Ed(t),n=Dd(t,r);for(let r=0;r<3;r++){let i=a[e+r],o=a[e+r+3],s=a[n+r],c=a[n+r+3];a[t+r]=i<s?i:s,a[t+r+3]=o>c?o:c}}}}}getBoundingBox(e){return e.makeEmpty(),this._roots.forEach(t=>{yd(0,new Float32Array(t),_f),e.union(_f)}),e}shapecast(e){let{boundsTraverseOrder:t,intersectsBounds:n,intersectsRange:r,intersectsPrimitive:i,scratchPrimitive:a,iterate:o}=e;if(r&&i){let e=r;r=(t,n,r,s,c)=>e(t,n,r,s,c)?!0:o(t,n,this,i,r,s,a)}else r||(r=i?(e,t,n,r)=>o(e,t,this,i,n,r,a):(e,t,n)=>n);let s=!1,c=0,l=this._roots;for(let e=0,i=l.length;e<i;e++){let i=l[e];if(s=nf(this,e,n,r,t,c),s)break;c+=i.byteLength/32}return s}bvhcast(e,t,n){let{intersectsRanges:r}=n;return pf(this,e,t,r)}};function bf(){return typeof SharedArrayBuffer<`u`}function xf(e){return e.index?e.index.count:e.attributes.position.count}function Sf(e){return xf(e)/3}function Cf(e,t=ArrayBuffer){return e>65535?new Uint32Array(new t(4*e)):new Uint16Array(new t(2*e))}function wf(e,t){if(!e.index){let n=e.attributes.position.count,r=Cf(n,t.useSharedArrayBuffer?SharedArrayBuffer:ArrayBuffer);e.setIndex(new ht(r,1));for(let e=0;e<n;e++)r[e]=e}}function Tf(e,t,n){let r=xf(e)/n,i=t||e.drawRange,a=i.start/n,o=(i.start+i.count)/n,s=Math.max(0,a),c=Math.min(r,o)-s;return{offset:Math.floor(s),count:Math.floor(c)}}function Ef(e,t){return e.groups.map(e=>({offset:e.start/t,count:e.count/t}))}function Df(e,t,n){let r=Tf(e,t,n),i=Ef(e,n);if(!i.length)return[r];let a=[],o=r.offset,s=r.offset+r.count,c=xf(e)/n,l=[];for(let e of i){let{offset:t,count:n}=e,r=t,i=t+(isFinite(n)?n:c-t);r<s&&i>o&&(l.push({pos:Math.max(o,r),isStart:!0}),l.push({pos:Math.min(s,i),isStart:!1}))}l.sort((e,t)=>e.pos===t.pos?e.type===`end`?-1:1:e.pos-t.pos);let u=0,d=null;for(let e of l){let t=e.pos;u!==0&&t!==d&&a.push({offset:d,count:t-d}),u+=e.isStart?1:-1,d=t}return a}function Of(e,t){let n=e[e.length-1],r=n.offset+n.count>2**16,i=e.reduce((e,t)=>e+t.count,0),a=r?4:2,o=t?new SharedArrayBuffer(i*a):new ArrayBuffer(i*a),s=r?new Uint32Array(o):new Uint16Array(o),c=0;for(let t=0;t<e.length;t++){let{offset:n,count:r}=e[t];for(let e=0;e<r;e++)s[c+e]=n+e;c+=r}return s}var kf=class extends yf{get indirect(){return!!this._indirectBuffer}get primitiveStride(){return null}get primitiveBufferStride(){return this.indirect?1:this.primitiveStride}set primitiveBufferStride(e){}get primitiveBuffer(){return this.indirect?this._indirectBuffer:this.geometry.index.array}set primitiveBuffer(e){}constructor(e,t={}){if(!e.isBufferGeometry)throw Error(`BVH: Only BufferGeometries are supported.`);if(e.index&&e.index.isInterleavedBufferAttribute)throw Error(`BVH: InterleavedBufferAttribute is not supported for the index attribute.`);if(t.useSharedArrayBuffer&&!bf())throw Error(`BVH: SharedArrayBuffer is not available.`);super(),this.geometry=e,this.resolvePrimitiveIndex=t.indirect?e=>this._indirectBuffer[e]:e=>e,this.primitiveBuffer=null,this.primitiveBufferStride=null,this._indirectBuffer=null,t={...vd,...t},t[_d]||this.init(t)}init(e){let{geometry:t,primitiveStride:n}=this;if(e.indirect){let r=Of(Df(t,e.range,n),e.useSharedArrayBuffer);this._indirectBuffer=r}else wf(t,e);super.init(e),!t.boundingBox&&e.setBoundingBox&&(t.boundingBox=this.getBoundingBox(new We))}getRootRanges(e){return this.indirect?[{offset:0,count:this._indirectBuffer.length}]:Df(this.geometry,e,this.primitiveStride)}raycastObject3D(){throw Error(`BVH: raycastObject3D() not implemented`)}},Af=class{constructor(){this.min=1/0,this.max=-1/0}setFromPointsField(e,t){let n=1/0,r=-1/0;for(let i=0,a=e.length;i<a;i++){let a=e[i][t];n=a<n?a:n,r=a>r?a:r}this.min=n,this.max=r}setFromPoints(e,t){let n=1/0,r=-1/0;for(let i=0,a=t.length;i<a;i++){let a=t[i],o=e.dot(a);n=o<n?o:n,r=o>r?o:r}this.min=n,this.max=r}isSeparated(e){return this.min>e.max||e.min>this.max}};Af.prototype.setFromBox=(function(){let e=new v;return function(t,n){let r=n.min,i=n.max,a=1/0,o=-1/0;for(let n=0;n<=1;n++)for(let s=0;s<=1;s++)for(let c=0;c<=1;c++){e.x=r.x*n+i.x*(1-n),e.y=r.y*s+i.y*(1-s),e.z=r.z*c+i.z*(1-c);let l=t.dot(e);a=Math.min(l,a),o=Math.max(l,o)}this.min=a,this.max=o}})();var jf=(function(){let e=new v,t=new v,n=new v;return function(r,i,a){let o=r.start,s=e,c=i.start,l=t;n.subVectors(o,c),e.subVectors(r.end,r.start),t.subVectors(i.end,i.start);let u=n.dot(l),d=l.dot(s),f=l.dot(l),p=n.dot(s),m=s.dot(s)*f-d*d,h,g;h=m===0?0:(u*d-p*f)/m,g=(u+h*d)/f,a.x=h,a.y=g}})(),Mf=(function(){let e=new H,t=new v,n=new v;return function(r,i,a,o){jf(r,i,e);let s=e.x,c=e.y;if(s>=0&&s<=1&&c>=0&&c<=1)r.at(s,a),i.at(c,o);else if(s>=0&&s<=1)c<0?i.at(0,o):i.at(1,o),r.closestPointToPoint(o,!0,a);else if(c>=0&&c<=1)s<0?r.at(0,a):r.at(1,a),i.closestPointToPoint(a,!0,o);else{let e;e=s<0?r.start:r.end;let l;l=c<0?i.start:i.end;let u=t,d=n;if(r.closestPointToPoint(l,!0,t),i.closestPointToPoint(e,!0,n),u.distanceToSquared(l)<=d.distanceToSquared(e)){a.copy(u),o.copy(l);return}a.copy(e),o.copy(d);return}}})(),Nf=(function(){let e=new v,t=new v,n=new Ne,r=new Pt;return function(i,a){let{radius:o,center:s}=i,{a:c,b:l,c:u}=a;if(r.start=c,r.end=l,r.closestPointToPoint(s,!0,e).distanceTo(s)<=o||(r.start=c,r.end=u,r.closestPointToPoint(s,!0,e).distanceTo(s)<=o)||(r.start=l,r.end=u,r.closestPointToPoint(s,!0,e).distanceTo(s)<=o))return!0;let d=a.getPlane(n);if(Math.abs(d.distanceToPoint(s))<=o){let e=d.projectPoint(s,t);if(a.containsPoint(e))return!0}return!1}})(),Pf=[`x`,`y`,`z`],Ff=1e-15,If=Ff*Ff;function Lf(e){return Math.abs(e)<Ff}var Rf=class extends Rt{constructor(...e){super(...e),this.isExtendedTriangle=!0,this.satAxes=[,,,,].fill().map(()=>new v),this.satBounds=[,,,,].fill().map(()=>new Af),this.points=[this.a,this.b,this.c],this.plane=new Ne,this.isDegenerateIntoSegment=!1,this.isDegenerateIntoPoint=!1,this.degenerateSegment=new Pt,this.needsUpdate=!0}intersectsSphere(e){return Nf(e,this)}update(){let e=this.a,t=this.b,n=this.c,r=this.points,i=this.satAxes,a=this.satBounds,o=i[0],s=a[0];this.getNormal(o),s.setFromPoints(o,r);let c=i[1],l=a[1];c.subVectors(e,t),l.setFromPoints(c,r);let u=i[2],d=a[2];u.subVectors(t,n),d.setFromPoints(u,r);let f=i[3],p=a[3];f.subVectors(n,e),p.setFromPoints(f,r);let m=c.length(),h=u.length(),g=f.length();this.isDegenerateIntoPoint=!1,this.isDegenerateIntoSegment=!1,m<Ff?h<Ff||g<Ff?this.isDegenerateIntoPoint=!0:(this.isDegenerateIntoSegment=!0,this.degenerateSegment.start.copy(e),this.degenerateSegment.end.copy(n)):h<Ff?g<Ff?this.isDegenerateIntoPoint=!0:(this.isDegenerateIntoSegment=!0,this.degenerateSegment.start.copy(t),this.degenerateSegment.end.copy(e)):g<Ff&&(this.isDegenerateIntoSegment=!0,this.degenerateSegment.start.copy(n),this.degenerateSegment.end.copy(t)),this.plane.setFromNormalAndCoplanarPoint(o,e),this.needsUpdate=!1}};Rf.prototype.closestPointToSegment=(function(){let e=new v,t=new v,n=new Pt;return function(r,i=null,a=null){this.needsUpdate&&this.update();let{start:o,end:s}=r,c=this.points,l,u=1/0;if(this.plane.distanceToPoint(o)*this.plane.distanceToPoint(s)<0&&this.plane.intersectLine(r,e)!==null&&this.containsPoint(e))return i&&i.copy(e),a&&a.copy(e),0;for(let o=0;o<3;o++){let s=(o+1)%3;n.start.copy(c[o]),n.end.copy(c[s]),Mf(n,r,e,t),l=e.distanceToSquared(t),l<u&&(u=l,i&&i.copy(e),a&&a.copy(t))}return this.closestPointToPoint(o,e),l=o.distanceToSquared(e),l<u&&(u=l,i&&i.copy(e),a&&a.copy(o)),this.closestPointToPoint(s,e),l=s.distanceToSquared(e),l<u&&(u=l,i&&i.copy(e),a&&a.copy(s)),Math.sqrt(u)}})(),Rf.prototype.intersectsTriangle=(function(){let e=new Rf,t=new Af,n=new Af,r=new v,i=new v,a=new v,o=new v,s=new Pt,c=new Pt,l=new v,u=new H,d=new H;function f(e,i,a,s){let c=r;!e.isDegenerateIntoPoint&&!e.isDegenerateIntoSegment?c.copy(e.plane.normal):c.copy(i.plane.normal);let l=e.satBounds,u=e.satAxes;for(let r=1;r<4;r++){let a=l[r],s=u[r];if(t.setFromPoints(s,i.points),a.isSeparated(t)||(o.copy(c).cross(s),t.setFromPoints(o,e.points),n.setFromPoints(o,i.points),t.isSeparated(n)))return!1}let d=i.satBounds,f=i.satAxes;for(let r=1;r<4;r++){let a=d[r],s=f[r];if(t.setFromPoints(s,e.points),a.isSeparated(t)||(o.crossVectors(c,s),t.setFromPoints(o,e.points),n.setFromPoints(o,i.points),t.isSeparated(n)))return!1}return a&&(s||console.warn(`ExtendedTriangle.intersectsTriangle: Triangles are coplanar which does not support an output edge. Setting edge to 0, 0, 0.`),a.start.set(0,0,0),a.end.set(0,0,0)),!0}function p(e,t,n,r,i,a,o,s,c,l,u){let d=o/(o-s);l.x=r+(i-r)*d,u.start.subVectors(t,e).multiplyScalar(d).add(e),d=o/(o-c),l.y=r+(a-r)*d,u.end.subVectors(n,e).multiplyScalar(d).add(e)}function m(e,t,n,r,i,a,o,s,c,l,u){if(i>0)p(e.c,e.a,e.b,r,t,n,c,o,s,l,u);else if(a>0)p(e.b,e.a,e.c,n,t,r,s,o,c,l,u);else if(s*c>0||o!=0)p(e.a,e.b,e.c,t,n,r,o,s,c,l,u);else if(s!=0)p(e.b,e.a,e.c,n,t,r,s,o,c,l,u);else if(c!=0)p(e.c,e.a,e.b,r,t,n,c,o,s,l,u);else return!0;return!1}function h(e,t,n,i){let a=t.degenerateSegment,o=e.plane.distanceToPoint(a.start),s=e.plane.distanceToPoint(a.end);return Lf(o)?Lf(s)?f(e,t,n,i):(n&&(n.start.copy(a.start),n.end.copy(a.start)),e.containsPoint(a.start)):Lf(s)?(n&&(n.start.copy(a.end),n.end.copy(a.end)),e.containsPoint(a.end)):e.plane.intersectLine(a,r)!=null&&(n&&(n.start.copy(r),n.end.copy(r)),e.containsPoint(r))}function g(e,t,n){let r=t.a;return Lf(e.plane.distanceToPoint(r))&&e.containsPoint(r)?(n&&(n.start.copy(r),n.end.copy(r)),!0):!1}function _(e,t,n){let i=e.degenerateSegment,a=t.a;return i.closestPointToPoint(a,!0,r),a.distanceToSquared(r)<If&&(n&&(n.start.copy(a),n.end.copy(a)),!0)}function y(e,t,n,o){if(e.isDegenerateIntoSegment){if(t.isDegenerateIntoSegment){let o=e.degenerateSegment,s=t.degenerateSegment,c=i,l=a;o.delta(c),s.delta(l);let u=r.subVectors(s.start,o.start),d=c.x*l.y-c.y*l.x;if(Lf(d))return!1;let f=(u.x*l.y-u.y*l.x)/d,p=-(c.x*u.y-c.y*u.x)/d;return f<0||f>1||p<0||p>1?!1:Lf(o.start.z+c.z*f-(s.start.z+l.z*p))?(n&&(n.start.copy(o.start).addScaledVector(c,f),n.end.copy(o.start).addScaledVector(c,f)),!0):!1}return t.isDegenerateIntoPoint?_(e,t,n):h(t,e,n,o)}if(e.isDegenerateIntoPoint)return t.isDegenerateIntoPoint?t.a.distanceToSquared(e.a)<If&&(n&&(n.start.copy(e.a),n.end.copy(e.a)),!0):t.isDegenerateIntoSegment?_(t,e,n):g(t,e,n);if(t.isDegenerateIntoPoint)return g(e,t,n);if(t.isDegenerateIntoSegment)return h(e,t,n,o)}return function(t,n=null,r=!1){this.needsUpdate&&this.update(),t.isExtendedTriangle?t.needsUpdate&&t.update():(e.copy(t),e.update(),t=e);let o=y(this,t,n,r);if(o!==void 0)return o;let p=this.plane,h=t.plane,g=h.distanceToPoint(this.a),_=h.distanceToPoint(this.b),v=h.distanceToPoint(this.c);Lf(g)&&(g=0),Lf(_)&&(_=0),Lf(v)&&(v=0);let b=g*_,x=g*v;if(b>0&&x>0)return!1;let S=p.distanceToPoint(t.a),C=p.distanceToPoint(t.b),w=p.distanceToPoint(t.c);Lf(S)&&(S=0),Lf(C)&&(C=0),Lf(w)&&(w=0);let T=S*C,E=S*w;if(T>0&&E>0)return!1;i.copy(p.normal),a.copy(h.normal);let D=i.cross(a),O=0,k=Math.abs(D.x),A=Math.abs(D.y);A>k&&(k=A,O=1),Math.abs(D.z)>k&&(O=2);let j=Pf[O],M=this.a[j],N=this.b[j],P=this.c[j],F=t.a[j],I=t.b[j],L=t.c[j];if(m(this,M,N,P,b,x,g,_,v,u,s)||m(t,F,I,L,T,E,S,C,w,d,c))return f(this,t,n,r);if(u.y<u.x){let e=u.y;u.y=u.x,u.x=e,l.copy(s.start),s.start.copy(s.end),s.end.copy(l)}if(d.y<d.x){let e=d.y;d.y=d.x,d.x=e,l.copy(c.start),c.start.copy(c.end),c.end.copy(l)}return u.y<d.x||d.y<u.x?!1:(n&&(d.x>u.x?n.start.copy(c.start):n.start.copy(s.start),d.y<u.y?n.end.copy(c.end):n.end.copy(s.end)),!0)}})(),Rf.prototype.distanceToPoint=(function(){let e=new v;return function(t){return this.closestPointToPoint(t,e),t.distanceTo(e)}})(),Rf.prototype.distanceToTriangle=(function(){let e=new v,t=new v,n=[`a`,`b`,`c`],r=new Pt,i=new Pt;return function(a,o=null,s=null){let c=o||s?r:null;if(this.intersectsTriangle(a,c,!0))return(o||s)&&(o&&c.getCenter(o),s&&c.getCenter(s)),0;let l=1/0;for(let t=0;t<3;t++){let r,i=n[t],c=a[i];this.closestPointToPoint(c,e),r=c.distanceToSquared(e),r<l&&(l=r,o&&o.copy(e),s&&s.copy(c));let u=this[i];a.closestPointToPoint(u,e),r=u.distanceToSquared(e),r<l&&(l=r,o&&o.copy(u),s&&s.copy(e))}for(let c=0;c<3;c++){let u=n[c],d=n[(c+1)%3];r.set(this[u],this[d]);for(let c=0;c<3;c++){let u=n[c],d=n[(c+1)%3];i.set(a[u],a[d]),Mf(r,i,e,t);let f=e.distanceToSquared(t);f<l&&(l=f,o&&o.copy(e),s&&s.copy(t))}}return Math.sqrt(l)}})();var zf=class{constructor(e,t,n){this.isOrientedBox=!0,this.min=new v,this.max=new v,this.matrix=new z,this.invMatrix=new z,this.points=Array(8).fill().map(()=>new v),this.satAxes=[,,,].fill().map(()=>new v),this.satBounds=[,,,].fill().map(()=>new Af),this.alignedSatBounds=[,,,].fill().map(()=>new Af),this.needsUpdate=!1,e&&this.min.copy(e),t&&this.max.copy(t),n&&this.matrix.copy(n)}set(e,t,n){this.min.copy(e),this.max.copy(t),this.matrix.copy(n),this.needsUpdate=!0}copy(e){this.min.copy(e.min),this.max.copy(e.max),this.matrix.copy(e.matrix),this.needsUpdate=!0}};zf.prototype.update=(function(){return function(){let e=this.matrix,t=this.min,n=this.max,r=this.points;for(let i=0;i<=1;i++)for(let a=0;a<=1;a++)for(let o=0;o<=1;o++){let s=r[+i|2*a|4*o];s.x=i?n.x:t.x,s.y=a?n.y:t.y,s.z=o?n.z:t.z,s.applyMatrix4(e)}let i=this.satBounds,a=this.satAxes,o=r[0];for(let e=0;e<3;e++){let t=a[e],n=i[e],s=r[1<<e];t.subVectors(o,s),n.setFromPoints(t,r)}let s=this.alignedSatBounds;s[0].setFromPointsField(r,`x`),s[1].setFromPointsField(r,`y`),s[2].setFromPointsField(r,`z`),this.invMatrix.copy(this.matrix).invert(),this.needsUpdate=!1}})(),zf.prototype.intersectsBox=(function(){let e=new Af;return function(t){this.needsUpdate&&this.update();let n=t.min,r=t.max,i=this.satBounds,a=this.satAxes,o=this.alignedSatBounds;if(e.min=n.x,e.max=r.x,o[0].isSeparated(e)||(e.min=n.y,e.max=r.y,o[1].isSeparated(e))||(e.min=n.z,e.max=r.z,o[2].isSeparated(e)))return!1;for(let n=0;n<3;n++){let r=a[n],o=i[n];if(e.setFromBox(r,t),o.isSeparated(e))return!1}return!0}})(),zf.prototype.intersectsTriangle=(function(){let e=new Rf,t=[,,,],n=new Af,r=new Af,i=new v;return function(a){this.needsUpdate&&this.update(),a.isExtendedTriangle?a.needsUpdate&&a.update():(e.copy(a),e.update(),a=e);let o=this.satBounds,s=this.satAxes;t[0]=a.a,t[1]=a.b,t[2]=a.c;for(let e=0;e<3;e++){let r=o[e],i=s[e];if(n.setFromPoints(i,t),r.isSeparated(n))return!1}let c=a.satBounds,l=a.satAxes,u=this.points;for(let e=0;e<3;e++){let t=c[e],r=l[e];if(n.setFromPoints(r,u),t.isSeparated(n))return!1}for(let e=0;e<3;e++){let a=s[e];for(let e=0;e<4;e++){let o=l[e];if(i.crossVectors(a,o),n.setFromPoints(i,t),r.setFromPoints(i,u),n.isSeparated(r))return!1}}return!0}})(),zf.prototype.closestPointToPoint=(function(){return function(e,t){return this.needsUpdate&&this.update(),t.copy(e).applyMatrix4(this.invMatrix).clamp(this.min,this.max).applyMatrix4(this.matrix),t}})(),zf.prototype.distanceToPoint=(function(){let e=new v;return function(t){return this.closestPointToPoint(t,e),t.distanceTo(e)}})(),zf.prototype.distanceToBox=(function(){let e=[`x`,`y`,`z`],t=Array(12).fill().map(()=>new Pt),n=Array(12).fill().map(()=>new Pt),r=new v,i=new v;return function(a,o=0,s=null,c=null){if(this.needsUpdate&&this.update(),this.intersectsBox(a))return(s||c)&&(a.getCenter(i),this.closestPointToPoint(i,r),a.clampPoint(r,i),s&&s.copy(r),c&&c.copy(i)),0;let l=o*o,u=a.min,d=a.max,f=this.points,p=1/0;for(let e=0;e<8;e++){let t=f[e];i.copy(t).clamp(u,d);let n=t.distanceToSquared(i);if(n<p&&(p=n,s&&s.copy(t),c&&c.copy(i),n<l))return Math.sqrt(n)}let m=0;for(let r=0;r<3;r++)for(let i=0;i<=1;i++)for(let a=0;a<=1;a++){let o=(r+1)%3,s=(r+2)%3,c=i<<o|a<<s,l=1<<r|i<<o|a<<s,p=f[c],h=f[l];t[m].set(p,h);let g=e[r],_=e[o],v=e[s],y=n[m],b=y.start,x=y.end;b[g]=u[g],b[_]=i?u[_]:d[_],b[v]=a?u[v]:d[v],x[g]=d[g],x[_]=i?u[_]:d[_],x[v]=a?u[v]:d[v],m++}for(let e=0;e<=1;e++)for(let t=0;t<=1;t++)for(let n=0;n<=1;n++){i.x=e?d.x:u.x,i.y=t?d.y:u.y,i.z=n?d.z:u.z,this.closestPointToPoint(i,r);let a=i.distanceToSquared(r);if(a<p&&(p=a,s&&s.copy(r),c&&c.copy(i),a<l))return Math.sqrt(a)}for(let e=0;e<12;e++){let a=t[e];for(let e=0;e<12;e++){Mf(a,n[e],r,i);let t=r.distanceToSquared(i);if(t<p&&(p=t,s&&s.copy(r),c&&c.copy(i),t<l))return Math.sqrt(t)}}return Math.sqrt(p)}})();var Bf=new class extends Xd{constructor(){super(()=>new Rf)}},Vf=new v,Hf=new v;function Uf(e,t,n={},r=0,i=1/0){let a=r*r,o=i*i,s=1/0,c=null;if(e.shapecast({boundsTraverseOrder:e=>(Vf.copy(t).clamp(e.min,e.max),Vf.distanceToSquared(t)),intersectsBounds:(e,t,n)=>n<s&&n<o,intersectsTriangle:(e,n)=>{e.closestPointToPoint(t,Vf);let r=t.distanceToSquared(Vf);return r<s&&(Hf.copy(Vf),s=r,c=n),r<a}}),s===1/0)return null;let l=Math.sqrt(s);return n.point?n.point.copy(Hf):n.point=Hf.clone(),n.distance=l,n.faceIndex=c,n}var Wf=!0,Gf=new v,Kf=new v,qf=new v,Jf=new H,Yf=new H,Xf=new H,Zf=new v,Qf=new v,$f=new v,ep=new v;function tp(e,t,n,r,i,a,o,s){let c;if(c=a===1?e.intersectTriangle(r,n,t,!0,i):e.intersectTriangle(t,n,r,a!==2,i),c===null)return null;let l=e.origin.distanceTo(i);return l<o||l>s?null:{distance:l,point:i.clone()}}function np(e,t,n,r,i,a,o,s,c,l,u){Gf.fromBufferAttribute(t,a),Kf.fromBufferAttribute(t,o),qf.fromBufferAttribute(t,s);let d=tp(e,Gf,Kf,qf,ep,c,l,u);if(d){if(r){Jf.fromBufferAttribute(r,a),Yf.fromBufferAttribute(r,o),Xf.fromBufferAttribute(r,s),d.uv=new H;let e=Rt.getInterpolation(ep,Gf,Kf,qf,Jf,Yf,Xf,d.uv);Wf||(d.uv=e)}if(i){Jf.fromBufferAttribute(i,a),Yf.fromBufferAttribute(i,o),Xf.fromBufferAttribute(i,s),d.uv1=new H;let e=Rt.getInterpolation(ep,Gf,Kf,qf,Jf,Yf,Xf,d.uv1);Wf||(d.uv1=e)}if(n){Zf.fromBufferAttribute(n,a),Qf.fromBufferAttribute(n,o),$f.fromBufferAttribute(n,s),d.normal=new v;let t=Rt.getInterpolation(ep,Gf,Kf,qf,Zf,Qf,$f,d.normal);d.normal.dot(e.direction)>0&&d.normal.multiplyScalar(-1),Wf||(d.normal=t)}let t={a,b:o,c:s,normal:new v,materialIndex:0};if(Rt.getNormal(Gf,Kf,qf,t.normal),d.face=t,d.faceIndex=a,Wf){let e=new v;Rt.getBarycoord(ep,Gf,Kf,qf,e),d.barycoord=e}}return d}function rp(e){return e&&e.isMaterial?e.side:e}function ip(e,t,n,r,i,a,o){let s=r*3,c=s+0,l=s+1,u=s+2,{index:d,groups:f}=e;e.index&&(c=d.getX(c),l=d.getX(l),u=d.getX(u));let{position:p,normal:m,uv:h,uv1:g}=e.attributes;if(Array.isArray(t)){let e=r*3;for(let s=0,d=f.length;s<d;s++){let{start:d,count:_,materialIndex:v}=f[s];if(e>=d&&e<d+_){let e=rp(t[v]),s=np(n,p,m,h,g,c,l,u,e,a,o);if(s){if(s.faceIndex=r,s.face.materialIndex=v,i)i.push(s);else return s}}}}else{let e=rp(t),s=np(n,p,m,h,g,c,l,u,e,a,o);if(s){if(s.faceIndex=r,s.face.materialIndex=0,i)i.push(s);else return s}}return null}function ap(e,t,n,r){let i=e.a,a=e.b,o=e.c,s=t,c=t+1,l=t+2;n&&(s=n.getX(s),c=n.getX(c),l=n.getX(l)),i.x=r.getX(s),i.y=r.getY(s),i.z=r.getZ(s),a.x=r.getX(c),a.y=r.getY(c),a.z=r.getZ(c),o.x=r.getX(l),o.y=r.getY(l),o.z=r.getZ(l)}function op(e,t,n,r,i,a,o,s){let{geometry:c,_indirectBuffer:l}=e;for(let e=r,l=r+i;e<l;e++)ip(c,t,n,e,a,o,s)}function sp(e,t,n,r,i,a,o){let{geometry:s,_indirectBuffer:c}=e,l=1/0,u=null;for(let e=r,c=r+i;e<c;e++){let r;r=ip(s,t,n,e,null,a,o),r&&r.distance<l&&(u=r,l=r.distance)}return u}function cp(e,t,n,r,i,a,o){let{geometry:s}=n,{index:c}=s,l=s.attributes.position;for(let n=e,s=t+e;n<s;n++){let e;if(e=n,ap(o,e*3,c,l),o.needsUpdate=!0,r(o,e,i,a))return!0}return!1}function lp(e,t=null){t&&Array.isArray(t)&&(t=new Set(t));let n=e.geometry,r=n.index?n.index.array:null,i=n.attributes.position,a,o,s,c,l=0,u=e._roots;for(let e=0,t=u.length;e<t;e++)a=u[e],o=new Uint32Array(a),s=new Uint16Array(a),c=new Float32Array(a),d(0,l),l+=a.byteLength;function d(e,n,a=!1){let l=e*2;if(Cd(l,s)){let t=wd(e,o),n=Td(l,s),a=1/0,u=1/0,d=1/0,f=-1/0,p=-1/0,m=-1/0;for(let e=3*t,o=3*(t+n);e<o;e++){let t=r[e],n=i.getX(t),o=i.getY(t),s=i.getZ(t);n<a&&(a=n),n>f&&(f=n),o<u&&(u=o),o>p&&(p=o),s<d&&(d=s),s>m&&(m=s)}return c[e+0]!==a||c[e+1]!==u||c[e+2]!==d||c[e+3]!==f||c[e+4]!==p||c[e+5]!==m?(c[e+0]=a,c[e+1]=u,c[e+2]=d,c[e+3]=f,c[e+4]=p,c[e+5]=m,!0):!1}{let r=Ed(e),i=Dd(e,o),s=a,l=!1,u=!1;if(t){if(!s){let e=r/8+n/32,a=i/8+n/32;l=t.has(e),u=t.has(a),s=!l&&!u}}else l=!0,u=!0;let f=s||l,p=s||u,m=!1;f&&(m=d(r,n,s));let h=!1;p&&(h=d(i,n,s));let g=m||h;if(g)for(let t=0;t<3;t++){let n=r+t,a=i+t,o=c[n],s=c[n+3],l=c[a],u=c[a+3];c[e+t]=o<l?o:l,c[e+t+3]=s>u?s:u}return g}}}function up(e,t,n,r,i){let a,o,s,c,l,u,d=1/n.direction.x,f=1/n.direction.y,p=1/n.direction.z,m=n.origin.x,h=n.origin.y,g=n.origin.z,_=t[e],v=t[e+3],y=t[e+1],b=t[e+3+1],x=t[e+2],S=t[e+3+2];return d>=0?(a=(_-m)*d,o=(v-m)*d):(a=(v-m)*d,o=(_-m)*d),f>=0?(s=(y-h)*f,c=(b-h)*f):(s=(b-h)*f,c=(y-h)*f),a>c||s>o||((s>a||isNaN(a))&&(a=s),(c<o||isNaN(o))&&(o=c),p>=0?(l=(x-g)*p,u=(S-g)*p):(l=(S-g)*p,u=(x-g)*p),a>u||l>o)?!1:((l>a||a!==a)&&(a=l),(u<o||o!==o)&&(o=u),a<=i&&o>=r)}function dp(e,t,n,r,i,a,o,s){let{geometry:c,_indirectBuffer:l}=e;for(let e=r,u=r+i;e<u;e++)ip(c,t,n,l?l[e]:e,a,o,s)}function fp(e,t,n,r,i,a,o){let{geometry:s,_indirectBuffer:c}=e,l=1/0,u=null;for(let e=r,d=r+i;e<d;e++){let r;r=ip(s,t,n,c?c[e]:e,null,a,o),r&&r.distance<l&&(u=r,l=r.distance)}return u}function pp(e,t,n,r,i,a,o){let{geometry:s}=n,{index:c}=s,l=s.attributes.position;for(let s=e,u=t+e;s<u;s++){let e;if(e=n.resolveTriangleIndex(s),ap(o,e*3,c,l),o.needsUpdate=!0,r(o,e,i,a))return!0}return!1}function mp(e,t,n,r,i,a,o){Zd.setBuffer(e._roots[t]),up(0,Zd.float32Array,r,a,o)&&hp(0,e,n,r,i,a,o),Zd.clearBuffer()}function hp(e,t,n,r,i,a,o){let{float32Array:s,uint16Array:c,uint32Array:l}=Zd,u=e*2;if(Cd(u,c))op(t,n,r,wd(e,l),Td(u,c),i,a,o);else{let c=Ed(e);up(c,s,r,a,o)&&hp(c,t,n,r,i,a,o);let u=Dd(e,l);up(u,s,r,a,o)&&hp(u,t,n,r,i,a,o)}}var gp=[`x`,`y`,`z`];function _p(e,t,n,r,i,a){Zd.setBuffer(e._roots[t]);let o=null;return up(0,Zd.float32Array,r,i,a)&&(o=vp(0,e,n,r,i,a)),Zd.clearBuffer(),o}function vp(e,t,n,r,i,a){let{float32Array:o,uint16Array:s,uint32Array:c}=Zd,l=e*2;if(Cd(l,s))return sp(t,n,r,wd(e,c),Td(l,s),i,a);{let s=Od(e,c),l=gp[s],u=r.direction[l]>=0,d,f;u?(d=Ed(e),f=Dd(e,c)):(d=Dd(e,c),f=Ed(e));let p=up(d,o,r,i,a)?vp(d,t,n,r,i,a):null;if(p){let e=p.point[l];if(u?e<=o[f+s]:e>=o[f+s+3])return p}let m=up(f,o,r,i,a)?vp(f,t,n,r,i,a):null;return p&&m?p.distance<=m.distance?p:m:p||m||null}}var yp=new We,bp=new Rf,xp=new Rf,Sp=new z,Cp=new zf,wp=new zf;function Tp(e,t,n,r){Zd.setBuffer(e._roots[t]);let i=Ep(0,e,n,r);return Zd.clearBuffer(),i}function Ep(e,t,n,r,i=null){let{float32Array:a,uint16Array:o,uint32Array:s}=Zd,c=e*2;if(i===null&&(n.boundingBox||n.computeBoundingBox(),Cp.set(n.boundingBox.min,n.boundingBox.max,r),i=Cp),Cd(c,o)){let i=t.geometry,l=i.index,u=i.attributes.position,d=n.index,f=n.attributes.position,p=wd(e,s),m=Td(c,o);if(Sp.copy(r).invert(),n.boundsTree)return yd(kd(e),a,wp),wp.matrix.copy(Sp),wp.needsUpdate=!0,n.boundsTree.shapecast({intersectsBounds:e=>wp.intersectsBox(e),intersectsTriangle:e=>{e.a.applyMatrix4(r),e.b.applyMatrix4(r),e.c.applyMatrix4(r),e.needsUpdate=!0;for(let t=p*3,n=(m+p)*3;t<n;t+=3)if(ap(xp,t,l,u),xp.needsUpdate=!0,e.intersectsTriangle(xp))return!0;return!1}});{let e=Sf(n);for(let t=p*3,n=(m+p)*3;t<n;t+=3){ap(bp,t,l,u),bp.a.applyMatrix4(Sp),bp.b.applyMatrix4(Sp),bp.c.applyMatrix4(Sp),bp.needsUpdate=!0;for(let t=0,n=e*3;t<n;t+=3)if(ap(xp,t,d,f),xp.needsUpdate=!0,bp.intersectsTriangle(xp))return!0}}}else{let o=Ed(e),c=Dd(e,s);return yd(kd(o),a,yp),!!(i.intersectsBox(yp)&&Ep(o,t,n,r,i)||(yd(kd(c),a,yp),i.intersectsBox(yp)&&Ep(c,t,n,r,i)))}}var Dp=new z,Op=new zf,kp=new zf,Ap=new v,jp=new v,Mp=new v,Np=new v;function Pp(e,t,n,r={},i={},a=0,o=1/0){t.boundingBox||t.computeBoundingBox(),Op.set(t.boundingBox.min,t.boundingBox.max,n),Op.needsUpdate=!0;let s=e.geometry,c=s.attributes.position,l=s.index,u=t.attributes.position,d=t.index,f=Bf.getPrimitive(),p=Bf.getPrimitive(),m=Ap,h=jp,g=null,_=null;i&&(g=Mp,_=Np);let v=1/0,y=null,b=null;return Dp.copy(n).invert(),kp.matrix.copy(Dp),e.shapecast({boundsTraverseOrder:e=>Op.distanceToBox(e),intersectsBounds:(e,t,n)=>n<v&&n<o&&(t&&(kp.min.copy(e.min),kp.max.copy(e.max),kp.needsUpdate=!0),!0),intersectsRange:(e,r)=>{if(t.boundsTree)return t.boundsTree.shapecast({boundsTraverseOrder:e=>kp.distanceToBox(e),intersectsBounds:(e,t,n)=>n<v&&n<o,intersectsRange:(t,i)=>{for(let o=t,s=t+i;o<s;o++){ap(p,3*o,d,u),p.a.applyMatrix4(n),p.b.applyMatrix4(n),p.c.applyMatrix4(n),p.needsUpdate=!0;for(let t=e,n=e+r;t<n;t++){ap(f,3*t,l,c),f.needsUpdate=!0;let e=f.distanceToTriangle(p,m,g);if(e<v&&(h.copy(m),_&&_.copy(g),v=e,y=t,b=o),e<a)return!0}}}});{let i=Sf(t);for(let t=0,o=i;t<o;t++){ap(p,3*t,d,u),p.a.applyMatrix4(n),p.b.applyMatrix4(n),p.c.applyMatrix4(n),p.needsUpdate=!0;for(let n=e,i=e+r;n<i;n++){ap(f,3*n,l,c),f.needsUpdate=!0;let e=f.distanceToTriangle(p,m,g);if(e<v&&(h.copy(m),_&&_.copy(g),v=e,y=n,b=t),e<a)return!0}}}}}),Bf.releasePrimitive(f),Bf.releasePrimitive(p),v===1/0?null:(r.point?r.point.copy(h):r.point=h.clone(),r.distance=v,r.faceIndex=y,i&&(i.point?i.point.copy(_):i.point=_.clone(),i.point.applyMatrix4(Dp),h.applyMatrix4(Dp),i.distance=h.sub(i.point).length(),i.faceIndex=b),r)}function Fp(e,t=null){t&&Array.isArray(t)&&(t=new Set(t));let n=e.geometry,r=n.index?n.index.array:null,i=n.attributes.position,a,o,s,c,l=0,u=e._roots;for(let e=0,t=u.length;e<t;e++)a=u[e],o=new Uint32Array(a),s=new Uint16Array(a),c=new Float32Array(a),d(0,l),l+=a.byteLength;function d(n,a,l=!1){let u=n*2;if(Cd(u,s)){let t=wd(n,o),a=Td(u,s),l=1/0,d=1/0,f=1/0,p=-1/0,m=-1/0,h=-1/0;for(let n=t,o=t+a;n<o;n++){let t=3*e.resolveTriangleIndex(n);for(let e=0;e<3;e++){let n=t+e;n=r?r[n]:n;let a=i.getX(n),o=i.getY(n),s=i.getZ(n);a<l&&(l=a),a>p&&(p=a),o<d&&(d=o),o>m&&(m=o),s<f&&(f=s),s>h&&(h=s)}}return c[n+0]!==l||c[n+1]!==d||c[n+2]!==f||c[n+3]!==p||c[n+4]!==m||c[n+5]!==h?(c[n+0]=l,c[n+1]=d,c[n+2]=f,c[n+3]=p,c[n+4]=m,c[n+5]=h,!0):!1}{let e=Ed(n),r=Dd(n,o),i=l,s=!1,u=!1;if(t){if(!i){let n=e/8+a/32,o=r/8+a/32;s=t.has(n),u=t.has(o),i=!s&&!u}}else s=!0,u=!0;let f=i||s,p=i||u,m=!1;f&&(m=d(e,a,i));let h=!1;p&&(h=d(r,a,i));let g=m||h;if(g)for(let t=0;t<3;t++){let i=e+t,a=r+t,o=c[i],s=c[i+3],l=c[a],u=c[a+3];c[n+t]=o<l?o:l,c[n+t+3]=s>u?s:u}return g}}}function Ip(e,t,n,r,i,a,o){Zd.setBuffer(e._roots[t]),up(0,Zd.float32Array,r,a,o)&&Lp(0,e,n,r,i,a,o),Zd.clearBuffer()}function Lp(e,t,n,r,i,a,o){let{float32Array:s,uint16Array:c,uint32Array:l}=Zd,u=e*2;if(Cd(u,c))dp(t,n,r,wd(e,l),Td(u,c),i,a,o);else{let c=Ed(e);up(c,s,r,a,o)&&Lp(c,t,n,r,i,a,o);let u=Dd(e,l);up(u,s,r,a,o)&&Lp(u,t,n,r,i,a,o)}}var Rp=[`x`,`y`,`z`];function zp(e,t,n,r,i,a){Zd.setBuffer(e._roots[t]);let o=null;return up(0,Zd.float32Array,r,i,a)&&(o=Bp(0,e,n,r,i,a)),Zd.clearBuffer(),o}function Bp(e,t,n,r,i,a){let{float32Array:o,uint16Array:s,uint32Array:c}=Zd,l=e*2;if(Cd(l,s))return fp(t,n,r,wd(e,c),Td(l,s),i,a);{let s=Od(e,c),l=Rp[s],u=r.direction[l]>=0,d,f;u?(d=Ed(e),f=Dd(e,c)):(d=Dd(e,c),f=Ed(e));let p=up(d,o,r,i,a)?Bp(d,t,n,r,i,a):null;if(p){let e=p.point[l];if(u?e<=o[f+s]:e>=o[f+s+3])return p}let m=up(f,o,r,i,a)?Bp(f,t,n,r,i,a):null;return p&&m?p.distance<=m.distance?p:m:p||m||null}}var Vp=new We,Hp=new Rf,Up=new Rf,Wp=new z,Gp=new zf,Kp=new zf;function qp(e,t,n,r){Zd.setBuffer(e._roots[t]);let i=Jp(0,e,n,r);return Zd.clearBuffer(),i}function Jp(e,t,n,r,i=null){let{float32Array:a,uint16Array:o,uint32Array:s}=Zd,c=e*2;if(i===null&&(n.boundingBox||n.computeBoundingBox(),Gp.set(n.boundingBox.min,n.boundingBox.max,r),i=Gp),Cd(c,o)){let i=t.geometry,l=i.index,u=i.attributes.position,d=n.index,f=n.attributes.position,p=wd(e,s),m=Td(c,o);if(Wp.copy(r).invert(),n.boundsTree)return yd(kd(e),a,Kp),Kp.matrix.copy(Wp),Kp.needsUpdate=!0,n.boundsTree.shapecast({intersectsBounds:e=>Kp.intersectsBox(e),intersectsTriangle:e=>{e.a.applyMatrix4(r),e.b.applyMatrix4(r),e.c.applyMatrix4(r),e.needsUpdate=!0;for(let n=p,r=m+p;n<r;n++)if(ap(Up,3*t.resolveTriangleIndex(n),l,u),Up.needsUpdate=!0,e.intersectsTriangle(Up))return!0;return!1}});{let e=Sf(n);for(let n=p,r=m+p;n<r;n++){ap(Hp,3*t.resolveTriangleIndex(n),l,u),Hp.a.applyMatrix4(Wp),Hp.b.applyMatrix4(Wp),Hp.c.applyMatrix4(Wp),Hp.needsUpdate=!0;for(let t=0,n=e*3;t<n;t+=3)if(ap(Up,t,d,f),Up.needsUpdate=!0,Hp.intersectsTriangle(Up))return!0}}}else{let o=Ed(e),c=Dd(e,s);return yd(kd(o),a,Vp),!!(i.intersectsBox(Vp)&&Jp(o,t,n,r,i)||(yd(kd(c),a,Vp),i.intersectsBox(Vp)&&Jp(c,t,n,r,i)))}}var Yp=new z,Xp=new zf,Zp=new zf,Qp=new v,$p=new v,em=new v,tm=new v;function nm(e,t,n,r={},i={},a=0,o=1/0){t.boundingBox||t.computeBoundingBox(),Xp.set(t.boundingBox.min,t.boundingBox.max,n),Xp.needsUpdate=!0;let s=e.geometry,c=s.attributes.position,l=s.index,u=t.attributes.position,d=t.index,f=Bf.getPrimitive(),p=Bf.getPrimitive(),m=Qp,h=$p,g=null,_=null;i&&(g=em,_=tm);let v=1/0,y=null,b=null;return Yp.copy(n).invert(),Zp.matrix.copy(Yp),e.shapecast({boundsTraverseOrder:e=>Xp.distanceToBox(e),intersectsBounds:(e,t,n)=>n<v&&n<o&&(t&&(Zp.min.copy(e.min),Zp.max.copy(e.max),Zp.needsUpdate=!0),!0),intersectsRange:(r,i)=>{if(t.boundsTree){let s=t.boundsTree;return s.shapecast({boundsTraverseOrder:e=>Zp.distanceToBox(e),intersectsBounds:(e,t,n)=>n<v&&n<o,intersectsRange:(t,o)=>{for(let x=t,S=t+o;x<S;x++){let t=s.resolveTriangleIndex(x);ap(p,3*t,d,u),p.a.applyMatrix4(n),p.b.applyMatrix4(n),p.c.applyMatrix4(n),p.needsUpdate=!0;for(let t=r,n=r+i;t<n;t++){let n=e.resolveTriangleIndex(t);ap(f,3*n,l,c),f.needsUpdate=!0;let r=f.distanceToTriangle(p,m,g);if(r<v&&(h.copy(m),_&&_.copy(g),v=r,y=t,b=x),r<a)return!0}}}})}{let o=Sf(t);for(let t=0,s=o;t<s;t++){ap(p,3*t,d,u),p.a.applyMatrix4(n),p.b.applyMatrix4(n),p.c.applyMatrix4(n),p.needsUpdate=!0;for(let n=r,o=r+i;n<o;n++){let r=e.resolveTriangleIndex(n);ap(f,3*r,l,c),f.needsUpdate=!0;let i=f.distanceToTriangle(p,m,g);if(i<v&&(h.copy(m),_&&_.copy(g),v=i,y=n,b=t),i<a)return!0}}}}}),Bf.releasePrimitive(f),Bf.releasePrimitive(p),v===1/0?null:(r.point?r.point.copy(h):r.point=h.clone(),r.distance=v,r.faceIndex=y,i&&(i.point?i.point.copy(_):i.point=_.clone(),i.point.applyMatrix4(Yp),h.applyMatrix4(Yp),i.distance=h.sub(i.point).length(),i.faceIndex=b),r)}function rm(e,t,n){return e===null?null:(e.point.applyMatrix4(t.matrixWorld),e.distance=e.point.distanceTo(n.ray.origin),e.object=t,e)}var im=new zf,am=new _e,om=new v,sm=new z,cm=new v,lm=[`getX`,`getY`,`getZ`],um=class e extends kf{static serialize(e,t={}){t={cloneBuffers:!0,...t};let n=e.geometry,r=e._roots,i=e._indirectBuffer,a=n.getIndex(),o={version:1,roots:null,index:null,indirectBuffer:null};return t.cloneBuffers?(o.roots=r.map(e=>e.slice()),o.index=a?a.array.slice():null,o.indirectBuffer=i?i.slice():null):(o.roots=r,o.index=a?a.array:null,o.indirectBuffer=i),o}static deserialize(t,n,r={}){r={setIndex:!0,indirect:!!t.indirectBuffer,...r};let{index:i,roots:a,indirectBuffer:o}=t;t.version||(console.warn(`MeshBVH.deserialize: Serialization format has been changed and will be fixed up. It is recommended to regenerate any stored serialized data.`),c(a));let s=new e(n,{...r,[_d]:!0});if(s._roots=a,s._indirectBuffer=o||null,r.setIndex){let e=n.getIndex();if(e===null){let e=new ht(t.index,1,!1);n.setIndex(e)}else e.array!==i&&(e.array.set(i),e.needsUpdate=!0)}return s;function c(e){for(let t=0;t<e.length;t++){let n=e[t],r=new Uint32Array(n),i=new Uint16Array(n);for(let e=0,t=n.byteLength/32;e<t;e++){let t=8*e;Cd(2*t,i)||(r[t+6]=r[t+6]/8-e)}}}}get primitiveStride(){return 3}get resolveTriangleIndex(){return this.resolvePrimitiveIndex}shiftTriangleOffsets(e){return super.shiftPrimitiveOffsets(e)}writePrimitiveBounds(e,t,n){let r=this.geometry,i=this._indirectBuffer,a=r.attributes.position,o=r.index?r.index.array:null,s=(i?i[e]:e)*3,c=s+0,l=s+1,u=s+2;o&&(c=o[c],l=o[l],u=o[u]);for(let e=0;e<3;e++){let r=a[lm[e]](c),i=a[lm[e]](l),o=a[lm[e]](u),s=r;i<s&&(s=i),o<s&&(s=o);let d=r;i>d&&(d=i),o>d&&(d=o),t[n+e]=s,t[n+e+3]=d}return t}computePrimitiveBounds(e,t,n){let r=this.geometry,i=this._indirectBuffer,a=r.attributes.position,o=r.index?r.index.array:null,s=a.normalized;if(e<0||t+e-n.offset>n.length/6)throw Error(`MeshBVH: compute triangle bounds range is invalid.`);let c=a.array,l=a.offset||0,u=3;a.isInterleavedBufferAttribute&&(u=a.data.stride);let d=[`getX`,`getY`,`getZ`],f=n.offset;for(let r=e,p=e+t;r<p;r++){let e=(i?i[r]:r)*3,t=(r-f)*6,p=e+0,m=e+1,h=e+2;o&&(p=o[p],m=o[m],h=o[h]),s||(p=p*u+l,m=m*u+l,h=h*u+l);for(let e=0;e<3;e++){let r,i,o;s?(r=a[d[e]](p),i=a[d[e]](m),o=a[d[e]](h)):(r=c[p+e],i=c[m+e],o=c[h+e]);let l=r;i<l&&(l=i),o<l&&(l=o);let u=r;i>u&&(u=i),o>u&&(u=o);let f=(u-l)/2,g=e*2;n[t+g+0]=l+f,n[t+g+1]=f+(Math.abs(l)+f)*gd}}return n}raycastObject3D(e,t,n=[]){let{material:r}=e;if(r===void 0)return;sm.copy(e.matrixWorld).invert(),am.copy(t.ray).applyMatrix4(sm),cm.setFromMatrixScale(e.matrixWorld),om.copy(am.direction).multiply(cm);let i=om.length(),a=t.near/i,o=t.far/i;if(t.firstHitOnly===!0){let i=this.raycastFirst(am,r,a,o);i=rm(i,e,t),i&&n.push(i)}else{let i=this.raycast(am,r,a,o);for(let r=0,a=i.length;r<a;r++){let a=rm(i[r],e,t);a&&n.push(a)}}return n}refit(e=null){return(this.indirect?Fp:lp)(this,e)}raycast(e,t=0,n=0,r=1/0){let i=this._roots,a=[],o=this.indirect?Ip:mp;for(let s=0,c=i.length;s<c;s++)o(this,s,t,e,a,n,r);return a}raycastFirst(e,t=0,n=0,r=1/0){let i=this._roots,a=null,o=this.indirect?zp:_p;for(let s=0,c=i.length;s<c;s++){let i=o(this,s,t,e,n,r);i!=null&&(a==null||i.distance<a.distance)&&(a=i)}return a}intersectsGeometry(e,t){let n=!1,r=this._roots,i=this.indirect?qp:Tp;for(let a=0,o=r.length;a<o&&(n=i(this,a,e,t),!n);a++);return n}shapecast(e){let t=Bf.getPrimitive(),n=super.shapecast({...e,intersectsPrimitive:e.intersectsTriangle,scratchPrimitive:t,iterate:this.indirect?pp:cp});return Bf.releasePrimitive(t),n}bvhcast(t,n,r){let{intersectsRanges:i,intersectsTriangles:a}=r,o=Bf.getPrimitive(),s=this.geometry.index,c=this.geometry.attributes.position,l=Bf.getPrimitive(),u=t.geometry.index,d=t.geometry.attributes.position;if(a){if(!(t instanceof e))throw Error(`MeshBVH: "intersectsTriangles" callback can only be used with another MeshBVH.`);let r=(e,r,i,f,p,m,h,g)=>{for(let _=i,v=i+f;_<v;_++){let i=t.resolveTriangleIndex(_);ap(l,i*3,u,d),l.a.applyMatrix4(n),l.b.applyMatrix4(n),l.c.applyMatrix4(n),l.needsUpdate=!0;for(let t=e,n=e+r;t<n;t++){let e=this.resolveTriangleIndex(t);if(ap(o,e*3,s,c),o.needsUpdate=!0,a(o,l,e,i,p,m,h,g))return!0}}return!1};if(i){let e=i;i=function(t,n,i,a,o,s,c,l){return e(t,n,i,a,o,s,c,l)?!0:r(t,n,i,a,o,s,c,l)}}else i=r}return super.bvhcast(t,n,{intersectsRanges:i})}intersectsBox(e,t){return im.set(e.min,e.max,t),im.needsUpdate=!0,this.shapecast({intersectsBounds:e=>im.intersectsBox(e),intersectsTriangle:e=>im.intersectsTriangle(e)})}intersectsSphere(e){return this.shapecast({intersectsBounds:t=>e.intersectsBox(t),intersectsTriangle:t=>t.intersectsSphere(e)})}closestPointToGeometry(e,t,n={},r={},i=0,a=1/0){return(this.indirect?nm:Pp)(this,e,t,n,r,i,a)}closestPointToPoint(e,t={},n=0,r=1/0){return Uf(this,e,t,n,r)}},dm=e({Soup:()=>xm,blocky:()=>vm,boulder:()=>Mm,caveShell:()=>Jm,cliffChunk:()=>Hm,demoRings:()=>qm,hash3:()=>Z,makeParts:()=>Cm,makeRock:()=>Em,mergeGeos:()=>Sm,meshToGeometry:()=>bm,overhang:()=>Um,polygonize:()=>ym,rockArch:()=>Am,rockBridge:()=>Pm,rockFin:()=>Vm,rockPillar:()=>zm,rubble:()=>Nm,smax:()=>hm,smin:()=>mm,stalactites:()=>Km}),fm=Math.PI,pm=fm*2;function Z(e,t,n,r){let i=Math.imul(e,374761393)^Math.imul(t,668265263)^Math.imul(n,0x55dec49b)^Math.imul(r,962287);return i=Math.imul(i^i>>>13,0x4bf19f61),i^=i>>>16,(i>>>0)/4294967296}var mm=(e,t,n)=>{let r=n-Math.abs(e-t);return r>0?Math.min(e,t)-r*r*.25/n:Math.min(e,t)},hm=(e,t,n)=>{let r=n-Math.abs(e-t);return r>0?Math.max(e,t)+r*r*.25/n:Math.max(e,t)},gm=(e,t,n,r,i,a)=>{let o=Math.abs(e)-r,s=Math.abs(t)-i,c=Math.abs(n)-a,l=o>0?o:0,u=s>0?s:0,d=c>0?c:0,f=o>s?o>c?o:c:s>c?s:c;return Math.sqrt(l*l+u*u+d*d)+(f<0?f:0)},_m=(e,t,n,r,i,a)=>{let o=e/r,s=t/i,c=n/a,l=Math.sqrt(o*o+s*s+c*c),u=o/r,d=s/i,f=c/a,p=Math.sqrt(u*u+d*d+f*f);return p>1e-9?l*(l-1)/p:-Math.min(r,i,a)};function vm(e,t,n,r,i,a,o){e-=.5,t-=.5,n-=.5;let s=Math.floor(e),c=Math.floor(t),l=Math.floor(n),u=e-s,d=t-c,f=n-l,p=u<=.5-r?0:u>=.5+r?1:q(.5-r,.5+r,u),m=d<=.5-i?0:d>=.5+i?1:q(.5-i,.5+i,d),h=f<=.5-a?0:f>=.5+a?1:q(.5-a,.5+a,f),g=0;for(let e=0;e<8;e++){let t=e&1?p:1-p;if(t===0)continue;let n=e&2?m:1-m;if(n===0)continue;let r=e&4?h:1-h;r!==0&&(g+=t*n*r*Z(s+(e&1),c+(e>>1&1),l+(e>>2),o))}return g}function ym(e,t,n,r,i={}){let a=i.slack??0,o=i.lip??1.35,s=t[0],c=t[1],l=t[2],u=Math.max(2,Math.ceil((n[0]-s)/r)),d=Math.max(2,Math.ceil((n[1]-c)/r)),f=Math.max(2,Math.ceil((n[2]-l)/r)),p=s+u*r,m=c+d*r,h=l+f*r,g=r*.6,_=(t,n,r)=>{let i=e(t,n,r),a=s-t,o=t-p;return o>a&&(a=o),o=c-n,o>a&&(a=o),o=n-m,o>a&&(a=o),o=l-r,o>a&&(a=o),o=r-h,o>a&&(a=o),a+=g,i>a?i:a},v=u+1,y=d+1,b=v*y,x=new Float32Array(v*y*(f+1)).fill(NaN),S=new Int32Array(u*d*f).fill(-1),C=(e,t,n)=>{let i=e+v*t+b*n,a=x[i];return a!==a&&(a=_(s+e*r,c+t*r,l+n*r),a===0&&(a=1e-7),x[i]=a),a},w=[],T=[],E=new Map,D=r*.01,O=r*.03,k=(e,t,n,i)=>{let a=(e+v*t+b*n)*3+i,o=E.get(a);if(o!==void 0)return o;let u=+(i===0),d=+(i===1),f=+(i===2),p=C(e,t,n),m=C(e+u,t+d,n+f),h=s+e*r,g=c+t*r,y=l+n*r,x=0,S=p,k=1,A=m,j=S/(S-A);for(let e=0;e<3;e++){let e=j*r,t=_(h+u*e,g+d*e,y+f*e);if(Math.abs(t)<D)break;t<0==S<0?(x=j,S=t):(k=j,A=t);let n=x+(k-x)*S/(S-A),i=x+(k-x)*.1,a=k-(k-x)*.1;j=n<i?i:n>a?a:n}let M=h+u*j*r,N=g+d*j*r,P=y+f*j*r,F=_(M+O,N-O,P-O),I=_(M-O,N-O,P+O),L=_(M-O,N+O,P-O),ee=_(M+O,N+O,P+O),te=F-I-L+ee,R=-F-I+L+ee,z=-F+I-L+ee,B=Math.sqrt(te*te+R*R+z*z)||1;return te/=B,R/=B,z/=B,o=T.length/5,w.push(M,N,P,te,R,z),T.push(e,t,n,i,p<0?1:-1),E.set(a,o),o},A=[],j=[],M=[0,0,0,0,0,1,0,0,0,0,1,0,0,1,1,0,0,0,0,1,1,0,0,1,0,0,1,1,1,0,1,1,0,0,0,2,1,0,0,2,0,1,0,2,1,1,0,2],N=new Int32Array(12),P=(e,t,n)=>{let i=e+u*(t+d*n),a=S[i];if(a!==-1)return a;let o=0;for(let r=0;r<8;r++)C(e+(r&1),t+(r>>1&1),n+(r>>2))<0&&o++;if(o===0||o===8)return S[i]=-2,-2;let f=0;for(let r=0;r<48;r+=4){let i=e+M[r],a=t+M[r+1],o=n+M[r+2],s=M[r+3],c=C(i,a,o),l=C(i+ +(s===0),a+ +(s===1),o+ +(s===2));c<0!=l<0&&(N[f++]=k(i,a,o,s))}let p=0,m=0,h=0,g=0,_=0,v=0;for(let e=0;e<f;e++){let t=N[e]*6;p+=w[t],m+=w[t+1],h+=w[t+2],g+=w[t+3],_+=w[t+4],v+=w[t+5]}p/=f,m/=f,h/=f;let y=.12,b=0,x=0,T=.12,E=0,D=.12,O=0,P=0,F=0;for(let e=0;e<f;e++){let t=N[e]*6,n=w[t+3],r=w[t+4],i=w[t+5],a=n*(w[t]-p)+r*(w[t+1]-m)+i*(w[t+2]-h);y+=n*n,b+=n*r,x+=n*i,T+=r*r,E+=r*i,D+=i*i,O+=n*a,P+=r*a,F+=i*a}let I=T*D-E*E,L=x*E-b*D,ee=b*E-x*T,te=y*I+b*L+x*ee,R=p,z=m,B=h;if(Math.abs(te)>1e-9){let i=y*D-x*x,a=b*x-y*E,o=y*T-b*b;R+=(I*O+L*P+ee*F)/te,z+=(L*O+i*P+a*F)/te,B+=(ee*O+a*P+o*F)/te;let u=s+e*r,d=c+t*r,f=l+n*r,g=r*.08;if(R<u-g||R>u+r+g||z<d-g||z>d+r+g||B<f-g||B>f+r+g){let e=1,t=(t,n,i)=>{let a=t-n;a>1e-9?e=Math.min(e,(i+r-n)/a):a<-1e-9&&(e=Math.min(e,(i-n)/a))};t(R,p,u),t(z,m,d),t(B,h,f),e=Math.max(0,e)*.6,R=p+(R-p)*e,z=m+(z-m)*e,B=h+(B-h)*e}}a=A.length/3,A.push(R,z,B);let ne=Math.sqrt(g*g+_*_+v*v)||1;return j.push(g/ne,_/ne,v/ne),S[i]=a,a},F=r*1.74*o+a;for(let e=0;e<f;e+=2)for(let t=0;t<d;t+=2)for(let n=0;n<u;n+=2){let r=Math.min(n+1,u),i=Math.min(t+1,d),a=Math.min(e+1,f);if(Math.abs(C(r,i,a))>F)continue;let o=Math.min(n+2,u),s=Math.min(t+2,d),c=Math.min(e+2,f);for(let r=e;r<c;r++)for(let e=t;e<s;e++)for(let t=n;t<o;t++)P(t,e,r)}let I=[],L=A;for(let e=0,t=T.length/5;e<t;e++){let t=T[e*5],n=T[e*5+1],r=T[e*5+2],i=T[e*5+3],a=T[e*5+4],o,s,c,l;if(i===0?(o=P(t,n-1,r-1),s=P(t,n,r-1),c=P(t,n,r),l=P(t,n-1,r)):i===1?(o=P(t-1,n,r-1),s=P(t-1,n,r),c=P(t,n,r),l=P(t,n,r-1)):(o=P(t-1,n-1,r),s=P(t,n-1,r),c=P(t,n,r),l=P(t-1,n,r)),o<0||s<0||c<0||l<0)continue;if(a<0){let e=s;s=l,l=e}let u=L[o*3]-L[c*3],d=L[o*3+1]-L[c*3+1],f=L[o*3+2]-L[c*3+2],p=L[s*3]-L[l*3],m=L[s*3+1]-L[l*3+1],h=L[s*3+2]-L[l*3+2];u*u+d*d+f*f<=p*p+m*m+h*h?(o!==s&&s!==c&&o!==c&&I.push(o,s,c),o!==c&&c!==l&&o!==l&&I.push(o,c,l)):(o!==s&&s!==l&&o!==l&&I.push(o,s,l),s!==c&&c!==l&&s!==l&&I.push(s,c,l))}let ee=A.length/3,te=new Float32Array(ee),R=I;if(i.islands!==!1&&I.length){let e=new Int32Array(ee);for(let t=0;t<ee;t++)e[t]=t;let t=t=>{for(;e[t]!==t;)e[t]=e[e[t]],t=e[t];return t};for(let n=0;n<I.length;n+=3){let r=t(I[n]),i=t(I[n+1]),a=t(I[n+2]);i!==r&&(e[i]=r),a!==r&&(e[t(a)]=r)}let n=new Int32Array(ee),r=0;for(let e=0;e<I.length;e+=3){let i=t(I[e]);++n[i]>r&&(r=n[i])}let a=Math.max(i.minIsland??40,r*(i.islandFrac??.1));R=[];for(let e=0;e<I.length;e+=3)n[t(I[e])]>=a&&R.push(I[e],I[e+1],I[e+2])}let z=r*(i.ao1??1.1),B=r*(i.ao2??3.6);for(let t=0;t<ee;t++){let n=A[t*3],r=A[t*3+1],i=A[t*3+2],a=j[t*3],o=j[t*3+1],s=j[t*3+2],c=e(n+a*z,r+o*z,i+s*z),l=e(n+a*B,r+o*B,i+s*B),u=.45*J(1-c/z,0,1)+.55*J(1-l/B,0,1);te[t]=1-u}return{pos:new Float32Array(A),idx:new Uint32Array(R),nrm:new Float32Array(j),ao:te}}function bm(e,t=40,n=null){let{pos:r,idx:i}=e,a=r.length/3,o=i.length/3,s=Math.cos(t*fm/180),c=new Float32Array(o*3),l=new Float32Array(o*3),u=new Uint32Array(a+1);for(let e=0;e<o;e++){let t=i[e*3]*3,n=i[e*3+1]*3,a=i[e*3+2]*3,o=r[n]-r[t],s=r[n+1]-r[t+1],d=r[n+2]-r[t+2],f=r[a]-r[t],p=r[a+1]-r[t+1],m=r[a+2]-r[t+2],h=s*m-d*p,g=d*f-o*m,_=o*p-s*f,v=Math.sqrt(h*h+g*g+_*_)||1e-12;c[e*3]=h,c[e*3+1]=g,c[e*3+2]=_,l[e*3]=h/v,l[e*3+1]=g/v,l[e*3+2]=_/v,u[i[e*3]+1]++,u[i[e*3+1]+1]++,u[i[e*3+2]+1]++}for(let e=0;e<a;e++)u[e+1]+=u[e];let d=u.slice(0,a),f=new Uint32Array(o*3);for(let e=0;e<o*3;e++)f[d[i[e]]++]=e;let p=[],m=[],h=[],g=new Uint32Array(o*3),_=[],v=[],y=[];for(let e=0;e<a;e++){_.length=0,v.length=0,y.length=0;for(let t=u[e];t<u[e+1];t++){let n=f[t],r=(n/3|0)*3,i=l[r],a=l[r+1],o=l[r+2],u=-1;for(let e=0;e<y.length;e++)if(v[e*3]*i+v[e*3+1]*a+v[e*3+2]*o>s){u=e;break}u<0&&(u=y.length,y.push(h.length),h.push(e),v.push(i,a,o),_.push(0,0,0)),_[u*3]+=c[r],_[u*3+1]+=c[r+1],_[u*3+2]+=c[r+2],g[n]=y[u]}for(let t=0;t<y.length;t++){let n=_[t*3],i=_[t*3+1],a=_[t*3+2],o=Math.sqrt(n*n+i*i+a*a)||1;p.push(r[e*3],r[e*3+1],r[e*3+2]),m.push(n/o,i/o,a/o)}}let b=h.length,x=new Float32Array(b*3),S=[1,1,1];for(let t=0;t<b;t++)if(n){let r=h[t];n(p[t*3],p[t*3+1],p[t*3+2],m[t*3],m[t*3+1],m[t*3+2],e.ao?e.ao[r]:1,S,r),x[t*3]=J(S[0],.2,1.6),x[t*3+1]=J(S[1],.2,1.6),x[t*3+2]=J(S[2],.2,1.6)}else x[t*3]=x[t*3+1]=x[t*3+2]=1;let C=new ut;return C.setAttribute(`position`,new ht(new Float32Array(p),3)),C.setAttribute(`normal`,new ht(new Float32Array(m),3)),C.setAttribute(`color`,new ht(x,3)),C.setIndex(new ht(g,1)),C}var xm=class{constructor(){this.p=[],this.c=[]}get tris(){return this.p.length/9}tri(e,t,n,r,i=r,a=r){this.p.push(e[0],e[1],e[2],t[0],t[1],t[2],n[0],n[1],n[2]),this.c.push(r[0],r[1],r[2],i[0],i[1],i[2],a[0],a[1],a[2])}quad(e,t,n,r,i,a=i,o=a,s=i){this.tri(e,t,n,i,a,o),this.tri(e,n,r,i,o,s)}hexa(e,t,n=t,r=n,i=!1,a=!1){for(let r=0;r<4;r++){let i=r+1&3;this.quad(e[r],e[i],e[i+4],e[r+4],t,t,n,n)}a||this.quad(e[4],e[5],e[6],e[7],r),i||this.quad(e[3],e[2],e[1],e[0],t)}loft(e,t,n,r=n,i=!1,a=!1){let o=e.length;for(let i=0;i<o;i++){let a=(i+1)%o;this.quad(e[i],e[a],t[a],t[i],n,n,r,r)}if(a)for(let e=1;e<o-1;e++)this.tri(t[0],t[e],t[e+1],r);if(i)for(let t=1;t<o-1;t++)this.tri(e[0],e[t+1],e[t],n)}append(e,t=null){if(t){let n=t.elements;for(let t=0;t<e.p.length;t+=3){let r=e.p[t],i=e.p[t+1],a=e.p[t+2];this.p.push(n[0]*r+n[4]*i+n[8]*a+n[12],n[1]*r+n[5]*i+n[9]*a+n[13],n[2]*r+n[6]*i+n[10]*a+n[14])}}else for(let t=0;t<e.p.length;t++)this.p.push(e.p[t]);for(let t=0;t<e.c.length;t++)this.c.push(e.c[t])}build(e=30,t=null){let n=this.p,r=this.c,i=n.length/3;if(!i)return null;let a=1<<Math.ceil(Math.log2(i*2+16)),o=new Int32Array(a).fill(-1),s=[],c=new Uint32Array(i);for(let e=0;e<i;e++){let t=n[e*3],r=n[e*3+1],i=n[e*3+2],l=Math.round(t*500),u=Math.round(r*500),d=Math.round(i*500),f=(Math.imul(l,73856093)^Math.imul(u,19349663)^Math.imul(d,83492791))&a-1;for(;;){let n=o[f];if(n<0){o[f]=s.length/3,c[e]=s.length/3,s.push(t,r,i);break}if(Math.round(s[n*3]*500)===l&&Math.round(s[n*3+1]*500)===u&&Math.round(s[n*3+2]*500)===d){c[e]=n;break}f=f+1&a-1}}let l=[];for(let e=0;e<i/3;e++){let t=c[e*3],n=c[e*3+1],r=c[e*3+2];t!==n&&n!==r&&t!==r&&l.push(e)}let u=new Uint32Array(l.length*3);for(let e=0;e<l.length;e++){let t=l[e];u[e*3]=c[t*3],u[e*3+1]=c[t*3+1],u[e*3+2]=c[t*3+2]}let d=bm({pos:new Float32Array(s),idx:u},e,null),f=d.attributes.position.array,p=d.attributes.normal.array,m=d.index.array,h=new Map,g=[],_=[],v=[],y=new Uint32Array(m.length),b=[1,1,1];for(let e=0;e<l.length;e++)for(let n=0;n<3;n++){let i=l[e]*3+n,a=m[e*3+n];b[0]=r[i*3],b[1]=r[i*3+1],b[2]=r[i*3+2],t&&t(f[a*3],f[a*3+1],f[a*3+2],p[a*3],p[a*3+1],p[a*3+2],b);let o=Math.round(J(b[0],0,2)*40),s=Math.round(J(b[1],0,2)*40),c=Math.round(J(b[2],0,2)*40),u=a*1048576+o*1e4+s*100+c,d=h.get(u);d===void 0&&(d=g.length/3,h.set(u,d),g.push(f[a*3],f[a*3+1],f[a*3+2]),_.push(p[a*3],p[a*3+1],p[a*3+2]),v.push(o/40,s/40,c/40)),y[e*3+n]=d}let x=new ut;return x.setAttribute(`position`,new ht(new Float32Array(g),3)),x.setAttribute(`normal`,new ht(new Float32Array(_),3)),x.setAttribute(`color`,new ht(new Float32Array(v),3)),x.setIndex(new ht(y,1)),x}};function Sm(e){let t=e.filter(Boolean);return t.length?t.length===1?t[0]:ua(t,!1):null}function Cm(e,t={}){let n=[];for(let t of Object.keys(e)){let[r,i]=t.split(`:`),a=Sm([].concat(e[t]));a&&(a.computeBoundingBox(),a.computeBoundingSphere(),n.push({geometry:a,mat:r,solid:i!==`deco`}))}return n.info=t,n}function wm(e,t,n,r,i,a){let o=.2,s=Math.ceil((n-t)/o)+8,c=new Float32Array(s),l=new Float32Array(s),u=new Float32Array(s),d=new Float32Array(s),f=0,p=e.chance(.5);for(;f<s;){let t=p?e.chance(.25):e.chance(.8),n=e.range(r,i)*(t?1:.8);t&&e.chance(.22)&&(n*=2.4);let m=t?e.range(.78,1):e.range(0,.5),h=Math.max(2,Math.round(n/o)),g=t?e.range(.84,1):e.range(.66,.9),_=e.next(),v=e.range(-1,1);for(let e=0;e<h&&f+e<s;e++){let n=e/h;c[f+e]=t?a*((1-m)*.35+.22*q(.75,1,n)):a*(.4+.6*(1-m))*n**.55,d[f+e]=t?1:.25;let r=g;_<.1?r=1:_<.2&&(r=.6),t||(r*=.9+.1*Math.sin(n*9)),l[f+e]=r,u[f+e]=v}f+=h,p=t}let m=new Float32Array(s);for(let e=0;e<s;e++){let t=0,n=0;for(let r=-1;r<=1;r++){let i=e+r;i>=0&&i<s&&(t+=c[i],n++)}m[e]=t/n}return{inset:m,tint:l,warm:u,hard:d,y0:t,inv:1/o,n:s}}function Tm(e,t,n){let r=(n-t.y0)*t.inv;if(r<=0)return e[0];if(r>=t.n-1)return e[t.n-1];let i=r|0,a=r-i;return e[i]+(e[i+1]-e[i])*a}function Em(e,t,n,r,i){let a=new dt(t*31+7),o=new Et(t*131+5),s=e===`granite`||e===`ice`?e:`sandstone`,c={style:s,s:n,sx:a,mat:s===`ice`?`ice`:`rock`};if(s===`sandstone`){let e=.5*n,t=.22*n,s=wm(o,r-4*n,i+4*n,.3*n,1.15*n,e),l=o.range(-.05,.05),u=o.range(-.04,.04),d=1/(9*n),f=1/(1.3*n),p=(e,t,r)=>t+l*e+u*r+.4*n*a.noise2(e*d,r*d);return c.maxDisp=e+t+.25*n,c.avgDisp=.37*n,c.crease=46,c.disp=(e,r,i)=>{let o=p(e,r,i),c=Tm(s.hard,s,o),l=.5+.5*a.noise3(e*f,r*f*.16,i*f),u=.5+.5*a.noise3(e*f*.23+9,r*f*.23,i*f*.23);return Tm(s.inset,s,o)+t*c*l*l+.25*n*u},c.color=(e,t,r,i,o,c,l,u)=>{let d=p(e,t,r)+.12*n*a.noise3(e*f*2,t*f*2,r*f*2),m=Tm(s.tint,s,d),h=Tm(s.warm,s,d),g=1-Math.abs(o),_=a.noise3(e*f*1.7+31,t*f*.09,r*f*1.7);m*=1-.3*q(.2,.75,_)*q(.35,.8,g),m*=.42+.58*l,o<-.15&&(m*=1-.3*q(-.15,-.8,o));let v=q(.5,.85,o);m=K(m,.98*(.75+.25*l),v*.7),h=K(h,.6,v),u[0]=m*(1+.035*h),u[1]=m,u[2]=m*(1-.05*h)},c}let l=s===`ice`,u=o.range(0,fm),d=o.range(-.14,.14)*(l?2:1),f=o.range(-.14,.14)*(l?2:1),p=Math.cos(u),m=Math.sin(u),h=l?[.85*n,3.2*n,.85*n]:[1.5*n,1.15*n,1.5*n],g=l?.42:.36,_=(l?.62:.55)*n,v=(l?.2:.17)*n,y=.22*n,b=(l?.03:.04)*n,x=t*7+1,S=t*7+2,C=(e,t,n,r)=>{let i=p*e+m*n+d*t,o=-m*e+p*n+f*t,s=i/h[0],c=t/h[1],u=o/h[2],g=Math.floor(c);s+=.37*a.noise2(s*.31,g*.7+3)+(l?0:.5*Z(g,0,0,x)),u+=.37*a.noise2(u*.31+11,g*.7),c+=.25*a.noise2(i/(h[0]*5),o/(h[2]*5)),r[0]=s,r[1]=c,r[2]=u},w=[0,0,0];return c.maxDisp=_+v+y,c.avgDisp=.47*n,c.crease=l?24:36,c.disp=(e,t,r)=>{C(e,t,r,w);let i=w[0],o=w[1],s=w[2],c=_*vm(i,o,s,b/h[0],b/h[1],b/h[2],x);return c+=v*vm(i/g+.3,o/g,s/g+.7,b/(h[0]*g),b/(h[1]*g),b/(h[2]*g),S),c+=y*(.5+.5*a.noise3(e/(4*n),t/(4*n),r/(4*n))),c},c.color=(e,t,r,i,o,s,c,u)=>{C(e,t,r,w);let d=w[0]-.5,f=w[1]-.5,p=w[2]-.5,m=Z(Math.round(d),Math.round(f),Math.round(p),x+9),h=Math.abs(d-Math.round(d)),g=Math.abs(f-Math.round(f)),_=Math.abs(p-Math.round(p)),v=Math.max(h,g,_),y=1-Math.abs(o);if(l){let e=.8+.2*m,t=(1-c)*.9+q(.42,.5,v)*.25,n=q(.45,.85,o),r=e*(1-.6*t),i=e*(1-.34*t),a=e*(1-.1*t);if(r=K(r,1,n*.85),i=K(i,1,n*.85),a=K(a,1,n*.85),o<-.2){let e=.25*q(-.2,-.8,o);r*=1-e*1.4,i*=1-e*.8,a*=1-e*.3}u[0]=r,u[1]=i,u[2]=a;return}let b=.8+.2*m;b*=1-.22*q(.4,.5,v);let S=a.noise3(e/(.9*n)+31,t/(11*n),r/(.9*n));b*=1-.22*q(.25,.8,S)*q(.4,.8,y),b*=.4+.6*c,o<-.15&&(b*=1-.28*q(-.15,-.8,o));let T=q(.55,.9,o);b=K(b,.97*(.7+.3*c),T*.6);let E=(m-.5)*1.2;u[0]=b*(1+.025*E),u[1]=b,u[2]=b*(1-.03*E)},c}function Dm(e,t,n,r,i,a=null,o={}){let s=ym(t,n,r,i,{slack:e.maxDisp+(o.slack||0),lip:o.lip,ao1:o.ao1,ao2:o.ao2});if(o.map){let e=s.pos,t=[0,0,0];s.local=e.slice();for(let n=0;n<e.length;n+=3)o.map(e[n],e[n+1],e[n+2],t),e[n]=t[0],e[n+1]=t[1],e[n+2]=t[2]}let c=s.local;return bm(s,o.crease??e.crease,(t,n,r,i,o,s,l,u,d)=>{e.color(t,n,r,i,o,s,l,u),a&&(c?a(c[d*3],c[d*3+1],c[d*3+2],i,o,s,l,u):a(t,n,r,i,o,s,l,u))})}function Om(e,t,n,r=.5){let i=Math.ceil((t-e)/r)+2,a=new Float32Array(i),o=1/r;for(let t=0;t<i;t++)a[t]=n(e+t*r);return{at:t=>{let n=(t-e)*o;if(n<=0)return a[0];if(n>=i-1)return a[i-1];let r=n|0;return a[r]+(a[r+1]-a[r])*(n-r)},slope:t=>{let n=(t-e)*o,r=n<=0?0:n>=i-2?i-2:n|0;return(a[r+1]-a[r])*o}}}function km(e,t,n){let r=e.length/2,i=1e30,a=1;for(let o=0,s=r-1;o<r;s=o,o++){let r=e[o*2],c=e[o*2+1],l=e[s*2],u=e[s*2+1],d=l-r,f=u-c,p=t-r,m=n-c,h=(p*d+m*f)/(d*d+f*f);h=h<0?0:h>1?1:h;let g=p-d*h,_=m-f*h,v=g*g+_*_;v<i&&(i=v);let y=n>=c,b=n<u,x=d*m>f*p;(y&&b&&x||!y&&!b&&!x)&&(a=-a)}return a*Math.sqrt(i)}function Am(e={}){let{span:t=160,height:n=110,thickness:r=28,depth:i=40,style:a=`sandstone`,seed:o=1,detail:s=1}=e,c=new Et(o*7919+13),l=new dt(o*17+101),u=t,d=n,f=r,p=i,m=u*.35,h=Math.max(.2*(d+f),18),g=u*.75,_=a!==`sandstone`,v=Em(a,o,J(f*.3,4,14),-h,d*1.6+f),y=c.range(2.1,2.9),b=c.range(-.22,.22)*m,x=[];for(let e=0;e<=26;e++){let t=fm*e/26,n=Math.cos(t),r=Math.sin(t),i=Math.sign(n)*Math.abs(n)**(2/y),a=Math.abs(r)**(2/y);x.push(m*i+b*a*a,d*a)}x.push(-m*1.04,-h-12,m*1.04,-h-12);let S=c.sign(),C=(S<0?c.range(.22,.5):c.range(-.3,0))*d,w=(S>0?c.range(.22,.5):c.range(-.3,0))*d,T=c.range(.05,.14),E=e=>{let t=e/m,n=Math.min(t*t,1.6);return(d+f)*(1-T*n)+C*q(.8,1.75,-t)+w*q(.8,1.75,t)+f*.3*l.noise2(e*.021,3.3)+f*.12*l.noise2(e*.09,7.1)},D=f*(_?.14:.36),O=[];for(let e of[-1,1]){let t=c.int(2,3);for(let n=0;n<t;n++){let t=e*K(m+.28*(g-m),g,c.next()),n=c.range(.3,.8)*(d+f)*(e===S?1.15:.8);O.push({x:t,y:n*.5-h*.5,z:c.sign()*p*c.range(.55,1.15),rx:c.range(.1,.17)*u,ry:n*.5+h*.5,rz:p*c.range(.4,.7)})}}let k=[],A=c.int(2,4);for(let e=0;e<A;e++){let e=c.sign();k.push({x:e*(m+c.range(.1,.55)*(u/2-m)+6),y:c.range(.08,.5)*d,z:c.sign()*p*c.range(.5,.75),rx:c.range(.05,.085)*u,ry:c.range(.07,.14)*d,rz:p*c.range(.25,.4)})}let j=c.range(.1,.22)*p,M=c.range(0,10),N=c.range(.72,.9),P=Om(-g-4,g+4,E),F=Om(-g-4,g+4,e=>j*l.noise2(e*.011+M,.5),1),I=(e,t,n)=>{let r=Math.abs(e),i=P.at(e),a=P.slope(e),o=(t-i)/Math.sqrt(1+a*a),s,c=r-m*1.25,l=t-d*1.05;s=c>22||l>22?Math.max(c,l):km(x,e,t);let u=hm(o,-s,D*.6),_=F.at(e),y=p*.5*(N+(1-N)*q(0,m,r))+p*.95*q(m*.85,g,r)+p*.4*q(.3*d,-h,t)*q(m*.7,m*1.15,r),b=hm(u,Math.abs(n-_)-y,D);for(let r=0;r<O.length;r++){let i=O[r],a=e-i.x,o=t-i.y,s=n-i.z;Math.abs(a)>i.rx+14||Math.abs(s)>i.rz+14||(b=mm(b,gm(a,o,s,i.rx-5,i.ry-5,i.rz-5)-5,f*.3))}b=Math.max(b,-s);for(let r=0;r<k.length;r++){let i=k[r],a=e-i.x,o=t-i.y,s=n-i.z;Math.abs(a)>i.rx+8||Math.abs(s)>i.rz+8||(b=hm(b,-_m(a,o,s,i.rx,i.ry,i.rz),3))}return b+v.disp(e,t,n)},L=d+f+Math.max(C,w,0)+f*.5+6,ee=p*2.1,te=Math.max(u,d)/40/Math.sqrt(s),R=Dm(v,I,[-g,-h,-ee],[g,L,ee],te,(e,t,n,r,i,a,o,s)=>{let c=1;Math.abs(e)<m*1.05&&t<d+4&&(c*=.8+.2*q(-.6,.2,i)),c*=.82+.18*q(-4,.16*d,t),s[0]*=c,s[1]*=c,s[2]*=c});return Cm({[v.mat]:R},{opening:{halfWidth:m,height:d,apexX:b},bury:h,extentX:g,top:L})}function jm(e,t,n,r,i=0){let a=new Et(n*911+3),o=new dt(n*5+77),s=e,c=[a.range(.85,1.1),a.range(.55,.9),a.range(.7,1)],l=a.int(7,10),u=[];for(let e=0;e<l;e++){let t=1-2*(e+.5)/l,n=Math.sqrt(1-t*t),r=e*2.39996+a.range(-.5,.5),i=n*Math.cos(r)+a.range(-.3,.3),o=t+a.range(-.3,.3),c=n*Math.sin(r)+a.range(-.3,.3),d=Math.hypot(i,o,c);i/=d,o/=d,c/=d,u.push(i,o,c,s*(a.chance(.25)?a.range(.45,.62):a.range(.72,.98)))}let d=[];for(let e=a.int(1,2);e>0;e--){let e=a.range(0,pm),t=a.range(-.2,.9),n=Math.cos(e)*Math.cos(t),r=Math.sin(t),i=Math.sin(e)*Math.cos(t),o=-i,c=n;d.push(n,r,i,s*a.range(.42,.62),o*.6+n*.2,.75,c*.6+i*.2,s*a.range(.12,.34))}let f=t===`ice`,p=s*(f?.012:.025),m=s*c[1]*.42,h=n*3+5,g=(e,t,n)=>{e/=c[0],t=(t-m)/c[1],n/=c[2];let r=-1e9;for(let i=0;i<u.length;i+=4)r=hm(r,u[i]*e+u[i+1]*t+u[i+2]*n-u[i+3],p);for(let i=0;i<d.length;i+=8){let a=Math.min(-(d[i]*e+d[i+1]*t+d[i+2]*n-d[i+3]),-(d[i+4]*e+d[i+5]*t+d[i+6]*n-d[i+7]));r=Math.max(r,-a)}return r+=i?s*.05:s*.1*vm(e/(s*.6)+3,t/(s*.45),n/(s*.6),.06,.06,.06,h),r+=s*.02*o.noise3(e/s*1.3,t/s*1.3,n/s*1.3),r*.8},_;for(;;){let e=2.3*s/r;if(_=ym(g,[-1.15*s,m-1.15*s*c[1]-e,-1.15*s],[1.15*s,m+1.15*s*c[1]+e,1.15*s],e,{slack:s*.15,islands:!1}),!i||_.idx.length/3<=i||r<=3)break;r--}let v=a.range(.86,1),y=a.range(-1,1);return bm(_,f?20:28,(e,t,n,r,i,a,c,l)=>{let u=v*(.5+.5*c)*(.9+.1*o.noise3(e/s*2+5,t/s*2,n/s*2));u*=.72+.28*q(-.05*s,.5*s,t),i<-.1&&(u*=.8),u=K(u,.97,q(.55,.9,i)*.5),f?(l[0]=u*.86,l[1]=u*.95,l[2]=u*1.05):(l[0]=u*(1+.03*y),l[1]=u,l[2]=u*(1-.04*y))})}function Mm(e={}){let{radius:t=6,style:n=`granite`,seed:r=1,detail:i=1,lod:a=0}=e,o=a?jm(t,n,r,6,120):jm(t,n,r,Math.round(10*Math.sqrt(i)));return Cm({[n===`ice`?`ice`:`rock`]:o},{radius:t})}function Nm(e={}){let{radius:t=14,count:n=7,style:r=`granite`,seed:i=1}=e,a=new Et(i*577+9),o=[],s=new z,c=new ft,l=new S;for(let e=0;e<n;e++){let u=e/Math.max(1,n-1),d=t*K(.42,.14,u**.6)*a.range(.85,1.15),f=jm(d,r,i*100+e,e<2?8:6,Math.floor(780/n)),p=e*2.4+a.range(-.5,.5),m=e===0?0:t*(.24+.5*u)*a.range(.8,1.05),h=e>2&&m<t*.55?t*.16*a.range(.4,1):0;l.set(a.range(-.4,.4),a.range(0,pm),a.range(-.4,.4)),s.compose(new v(Math.cos(p)*m,h-d*.15,Math.sin(p)*m),c.setFromEuler(l),new v(1,1,1)),f.applyMatrix4(s),o.push(f)}return Cm({[r===`ice`?`ice`:`rock`]:o},{radius:t})}function Pm(e={}){let{span:t=220,thickness:n=22,width:r=45,style:i=`sandstone`,seed:a=1,detail:o=1}=e,s=t,c=n,l=r,u=e.sag??t*.07,d=new Et(a*4409+3),f=new dt(a*13+55),p=s*.7,m=c*.12,h=Em(i,a,J(c*.36,4,11),-u-3*c,3*c),g=d.range(.7,1.5),_=d.range(.7,1.5),v=d.range(.25,.8),y=d.range(.25,.8),b=e=>{let t=Math.min(Math.abs(e)/(s/2),1.5);return-u*t**2.2-c*(e<0?g:_)*q(s*.42,p,Math.abs(e))},x=d.range(0,50),S=d.range(0,50),C=d.range(-.3,.3),w=a*3+8,T=J(c*.9,10,26),E=(e,t)=>c*(1+.14*f.noise2(e*.012+x,t*.02))+h.avgDisp+c*(e<0?v:y)*q(s*.26,p,Math.abs(e))+C*c*(e/s)+c*.32*vm(e/T+.4*f.noise2(t*.02,S),.5,t/(T*1.6),.5/T,.1,.5/T,w),D=d.chance(.6)?{x:d.sign()*d.range(.14,.3)*s,r:l*d.range(.1,.16),z:0}:null,O=.5*c,k=a*11+4,A=J(c*.5,6,14),j=(e,t,n)=>{let r=Math.abs(e),i=b(e),a=E(e,n),o=l*.16*f.noise2(e*.009+S,.3),u=t-i,d=n>o?1:2,g=l*.5*(.74+.26*f.noise2(e*.014,x+d*9))*(1+.95*q(s*.3,p,r))-l*.14*q(c*.6,-c*.2,u)-l*.16*vm(e/(T*1.3)+d*7.3,t/(c*.8),d,.6/T,.08,.1,w+3)+h.avgDisp,_=hm(hm(t-a,i-t,m),Math.abs(n-o)-g,m);if(D){let t=e-D.x,r=n-o-D.z;_=hm(_,D.r-Math.sqrt(t*t+r*r),3)}let v=q(c*.6,0,u);return v>0&&(_+=O*v*vm(e/A+.5*Z(Math.floor(n/A),0,0,k),t/(A*2.5),n/A,.3/A,.1,.3/A,k)),_+h.disp(e,t,n)},M=s/62/Math.sqrt(o),N=Dm(h,j,[-p,-u-c*1.5-3,-l*1.05],[p,c*2+6,l*1.05],M,(e,t,n,r,i,a,o,s)=>{let c=.72+.28*q(-.7,.1,i);s[0]*=c,s[1]*=c,s[2]*=c},{slack:O});return Cm({[h.mat]:N},{sag:u,extentX:p,underside:`y >= -sag*(|x|/(span/2))^2.2`,top:c*1.6})}function Fm(e,t,n){let r=.25,i=Math.ceil((t-e)/r)+2,a=new Float32Array(i),o=new Float32Array(i);for(let t=0;t<i;t++)a[t]=n(e+t*r);for(let e=0;e<i;e++)o[e]=(a[Math.max(0,e-1)]+a[e]+a[Math.min(i-1,e+1)])/3;return{tab:o,y0:e,inv:1/r,n:i}}var Im=(e,t)=>{let n=(t-e.y0)*e.inv;if(n<=0)return e.tab[0];if(n>=e.n-1)return e.tab[e.n-1];let r=n|0;return e.tab[r]+(e.tab[r+1]-e.tab[r])*(n-r)};function Lm(e,t,n,r,i=1){let a=[],o=-r;for(;o<t;){let n=e.chance(.42),r=t*e.range(.035,.1)*(n?.7:1.2);a.push({y0:o,y1:o+r,f:n?e.range(.9,1.08):e.range(.58,.78),hard:n}),o+=r}let s=e.range(.82,.88),c=s+e.range(.055,.09),l=e.range(.8,1.05)*i,u=e.chance(.5);return Fm(-r-2,t+3,e=>{let r=e/t;if(r>=1)return 0;let i=a[a.length-1];for(let t=0;t<a.length;t++)if(e<a[t].y1){i=a[t];break}let o=(e-i.y0)/(i.y1-i.y0),d=n*(.52+.48*(1-J(r,0,1))**1.25)*(i.hard?i.f:i.f+(1-i.f)*.5*Math.abs(2*o-1)**2);if(r>s-.07&&r<s&&(d*=K(1,.62,q(s-.07,s-.015,r))),r>=s&&r<c){let e=(r-s)/(c-s);d=n*l*Math.sqrt(1-.45*e*e)}if(r>=c){let e=(r-c)/(1-c);d=u&&e<.45?n*l*.5*(1-.3*e):n*.3*(1-e)**.7}return e<.16*t&&(d+=n*.8*Math.min(1.6,1-e/(.16*t))**2),d})}function Rm(e,t,n,r,i){let a=[];for(let o=0;o<r;o++){let r=o===0,s=o*2.4+e.range(-.6,.6),c=r?0:n*e.range(.5,.92),l=r?t:t*(o<3?e.range(.58,.84):e.range(.26,.55)),u=r?n*e.range(.6,.7):n*e.range(.3,.46),d=i?e.int(3,5):e.int(4,7),f=e.range(0,pm),p=[];for(let t=0;t<d;t++){let n=f+(t+e.range(-.25,.25))*pm/d;p.push(Math.cos(n),Math.sin(n),e.range(.7,1))}let m=r?.03:i?.1:.05;a.push({bx:Math.cos(s)*c,bz:Math.sin(s)*c,lx:e.range(-m,m)+(r?0:Math.cos(s)*m*.6),lz:e.range(-m,m)+(r?0:Math.sin(s)*m*.6),h:l,r:u,sides:p,pw:r?e.range(1,1.4):e.range(.8,1.2),tx:e.range(-.9,.9),tz:e.range(-.9,.9)})}return a}function zm(e={}){let{height:t=180,radius:n=22,style:r=`spire`,seed:i=1,detail:a=1}=e,o=t,s=n,c=Math.max(.18*o,12),l=new Et(i*6007+21),u=new dt(i*19+3);if(r===`column`)return Bm(o,s,c,l,u,i);let d=Math.max(o/62,s/9)/Math.sqrt(a),f,p,m=s*2.3,h=o+4,g,_=s*.5;if(r===`hoodoo`){g=`sandstone`,f=Em(g,i,J(s*.2,2.5,7),-c,o);let e=[{cx:0,cz:0,H:o,R:s,P:Lm(l,o,s,c)}];for(let t=l.int(1,3);t>0;t--){let t=l.range(0,pm),n=o*l.range(.28,.62),r=s*l.range(.45,.7),i=s*l.range(.95,1.45);e.push({cx:Math.cos(t)*i,cz:Math.sin(t)*i,H:n,R:r,P:Lm(l,n,r,c,1.1)})}for(let t of e)t.wx=l.range(0,30),t.wz=l.range(0,30),t.wa=t.R*.3;p=(t,n,r)=>{let i=1e9;for(let a=0;a<e.length;a++){let o=e[a];if(n>o.H+2)continue;let c=t-o.cx-o.wa*u.noise2(n/(o.H*.45),o.wx),l=r-o.cz-o.wa*u.noise2(n/(o.H*.45),o.wz),d=Math.sqrt(c*c+l*l)-o.R*.14*u.noise3(c/(o.R*1.1),n/(o.R*2.4)+a*7,l/(o.R*1.1));i=mm(i,(d-Im(o.P,n))*.75,s*.22)}return i+f.disp(t,n,r)*.6}}else if(r===`stack`){g=`granite`,f=Em(g,i,J(s*.16,2,6),-c,o);let e=[],t=-c,n=0,r=0,a=0,u=l.range(0,fm),d=l.range(-.05,.05),m=l.range(-.05,.05);for(;t<o-s*.1;){let i=J(t/o,0,1),c=t>o*.78?2:n===0?0:l.chance(.3)?1:l.chance(.3)?3:0,f=s*(1.15-.55*i)*l.range(.7,1.15),p=s*(c===1?l.range(.1,.18):l.range(.3,.7))*(n===0?1.5:1);c===1&&(f*=l.range(1.15,1.45)),c===2?(f=s*l.range(.8,1.05),p=Math.max(s*.35,(o-t)/2)):t+2*p>o*.8&&(p=Math.max((o*.8-t)/2+.5,s*.1)),r=r*.6+l.range(-.3,.3)*f+d*2*p,a=a*.6+l.range(-.3,.3)*f+m*2*p;let h=J(Math.min(p,f)*.45,.8,5),g=(n,i,o,s)=>e.push({x:r+n,y:t+p*s,z:a+i,hx:f*o*l.range(.78,1),hy:p*s,hz:f*o*l.range(.62,1),c:Math.cos(u+l.range(-.22,.22)),s:Math.sin(u+l.range(-.22,.22)),tl:l.range(-.07,.07),rr:Math.min(h,p*s*.9)});if(c===3){let e=u+l.range(-.3,.3);g(Math.cos(e)*f*.52,Math.sin(e)*f*.52,.6,1),g(-Math.cos(e)*f*.5,-Math.sin(e)*f*.5,.52,l.range(.6,.9))}else g(0,0,1,1);t+=2*p-h*.5,n++}for(let t=l.int(3,5);t>0;t--){let t=l.range(0,pm),n=s*l.range(1,1.6),r=s*l.range(.3,.55);e.push({x:Math.cos(t)*n,y:-c*.5+r*.3,z:Math.sin(t)*n,hx:r,hy:c*.5+r*l.range(.4,.9),hz:r*l.range(.6,1),c:Math.cos(t),s:Math.sin(t),tl:l.range(-.15,.15),rr:1.8})}p=(t,n,r)=>{let i=1e9;for(let a=0;a<e.length;a++){let o=e[a],s=n-o.y;if(Math.abs(s)>o.hy+6)continue;let c=t-o.x,l=r-o.z,u=o.c*c+o.s*l,d=-o.s*c+o.c*l,f=s+o.tl*u;i=mm(i,gm(u,f,d,o.hx-o.rr,o.hy-o.rr,o.hz-o.rr)-o.rr,.5)}return i+f.disp(t,n,r)*.42},_=4}else{let e=r===`ice`;g=e?`ice`:`granite`,f=Em(g,i,J(s*.2,2.5,7),-c,o);let t=Rm(l,o,s,e?l.int(6,9):l.int(5,7),e),n=s*(e?.03:.1),a=.2*o,u=e?.5:.7;p=(r,i,o)=>{let s=1e9,c=0;for(let l=0;l<t.length;l++){let u=t[l];if(i>u.h+4)continue;let d=r-u.bx-u.lx*i,f=o-u.bz-u.lz*i,p=i/u.h,m=u.r*((p<1?1-p:0)**u.pw*.94+.06);if(i<a){let t=Math.min(1.5,1-i/a);m+=u.r*(e?.35:.75)*t*t}let h=-1e9,g=u.sides;for(let e=0;e<g.length;e+=3){let t=g[e]*d+g[e+1]*f-m*g[e+2];t>h&&(h=t)}let _=(i-u.h+(u.tx*d+u.tz*f))*.7,v=(h>_?h:_)*.85;v<s&&(c=m),s=mm(s,v,n)}return s+f.disp(r,i,o)*u*J(c/(f.maxDisp*2.2),.12,1)},_=s*.3}let v=Dm(f,p,[-m,-c,-m],[m,h,m],d,(e,t,n,r,i,a,s,c)=>{let l=.78+.22*q(-.05*o,.14*o,t);c[0]*=l,c[1]*=l,c[2]*=l},{slack:_});return Cm({[f.mat]:v},{bury:c,style:g,footprint:s*1.8})}function Bm(e,t,n,r,i,a){let o=new xm,s=J(t/6.5,2.4,4.2),c=s*.8660254,l=s/Math.sqrt(3),u=Math.ceil(t*1.35/s)+1,d=new Map,f=(e,t)=>(e+512)*4096+(t+512),p=r.range(0,40),m=r.range(0,40),h=[];h.push(r.range(-.12,.12)*t,r.range(-.12,.12)*t,1,.66);for(let e=r.int(2,4),n=r.range(0,pm);e>0;e--){let i=n+e*2.2+r.range(-.4,.4),a=t*r.range(.42,.68);h.push(Math.cos(i)*a,Math.sin(i)*a,r.range(.3,.78),r.range(.36,.52))}let g=(e,t)=>[(e+(t&1?.5:0))*s,t*c];for(let o=-u;o<=u;o++)for(let s=-u;s<=u;s++){let[c,l]=g(s,o),u=Math.atan2(l,c),_=Math.hypot(c,l),v=t*(.86+.2*i.noise2(Math.cos(u)*.9+p,Math.sin(u)*.9));if(_>v*1.28)continue;let y=0;for(let e=0;e<h.length;e+=4){let t=Math.hypot(c-h[e],l-h[e+1])/(v*h[e+3]);y=Math.max(y,h[e+2]*Math.max(0,1-t**2.2)**.5)}y*=.84+.16*i.noise2(c*.045+m,l*.045);let b=_>v?-n*.35+(v*1.28-_)*1.6*(.4+.6*Z(s,o,1,a)):e*(.05+.07*Z(s>>1,o>>1,3,a)+.88*y);b=Math.round(b/1.4)*1.4+(Z(s,o,0,a)-.5)*1.6,Z(s,o,2,a)<.07&&(b-=r.range(4,14)),d.set(f(s,o),Math.min(b,e))}let _=[[1,0],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1]],y=[r.range(-.05,.05),r.range(-.05,.05)],b=r.sign()*r.range(.25,.6),x=(n,r,i)=>{let a=Math.max(0,r)/e;return[n+(y[0]*r+b*t*a*a),r,i+y[1]*r]};for(let e=-u;e<=u;e++)for(let t=-u;t<=u;t++){let r=d.get(f(t,e));if(r===void 0)continue;let[i,s]=g(t,e),c=.74+.26*Z(t,e,5,a),u=[];for(let e=0;e<6;e++){let t=fm/6+e*fm/3;u.push([i+Math.cos(t)*l,s+Math.sin(t)*l])}let p=(Z(t,e,7,a)-.5)*.5,m=(Z(t,e,8,a)-.5)*.5,h=e=>r+p*(u[e][0]-i)+m*(u[e][1]-s),v=[+c,+c,c*.98],y=x(i,r+.12,s);for(let e=0;e<6;e++){let t=(e+1)%6;o.tri(y,x(u[t][0],h(t),u[t][1]),x(u[e][0],h(e),u[e][1]),v)}for(let r=0;r<6;r++){let i=_[(r+1)%6],a=t+i[0]+(i[1]!==0&&e&1?1:0),s=e+i[1],l=d.get(f(a,s)),p=l===void 0?-n:l-.8,m=(r+1)%6,g=Math.min(h(r),h(m));if(p>=g-.05)continue;let v=Math.max(1,Math.min(4,Math.round((g-p)/14)));for(let e=0;e<v;e++){let t=K(p,1,0)+e/v*(h(r)-p),n=p+(e+1)/v*(h(r)-p),i=p+e/v*(h(m)-p),a=p+(e+1)/v*(h(m)-p),s=e=>{let t=c*(.55+.42*e**.6)*(l===void 0?1.05:1);return[t,t,t*1.02]};o.quad(x(u[r][0],t,u[r][1]),x(u[r][0],n,u[r][1]),x(u[m][0],a,u[m][1]),x(u[m][0],i,u[m][1]),s(e/v),s((e+1)/v),s((e+1)/v),s(e/v))}}}let C=new z,w=new S,T=new ft;for(let e=r.int(9,14);e>0;e--){let e=new xm,n=r.range(4,11),i=l*r.range(.85,1.05),a=[],s=[];for(let e=0;e<6;e++){let t=e*fm/3;a.push([Math.cos(t)*i,-n/2,-Math.sin(t)*i]),s.push([Math.cos(t)*i,n/2,-Math.sin(t)*i])}let c=r.range(.55,.8);e.loft(a,s,[c*.8,c*.8,c*.8],[c,c,c],!0,!0);let u=r.range(0,pm),d=t*r.range(1.05,1.7);w.set(r.range(1.1,1.9),r.range(0,pm),r.range(-.4,.4)),C.compose(new v(Math.cos(u)*d,i*r.range(-.2,.5),Math.sin(u)*d),T.setFromEuler(w),new v(1,1,1)),o.append(e,C)}return Cm({rock:o.build(25,(t,n,r,a,o,s,c)=>{let l=(.8+.2*q(-2,.12*e,n))*(.92+.08*i.noise3(t*.2,n*.05,r*.2));c[0]*=l,c[1]*=l,c[2]*=l})},{bury:n,style:`granite`,footprint:t*1.7})}function Vm(e={}){let{length:t=140,height:n=120,thickness:r=14,style:i=`sandstone`,seed:a=1,detail:o=1}=e,s=t,c=n,l=r,u=Math.max(.18*c,12),d=new Et(a*3301+17),f=new dt(a*23+9),p=Em(i,a,J(l*.24,2.2,7),-u,c*1.1),m=[],h={x:d.range(-.18,.18)*s,y:d.range(.3,.42)*c,rx:d.range(.1,.14)*s,ry:d.range(.16,.22)*c};m.push(h);for(let e=d.int(1,3),t=0;e>0&&t<40;t++){let t={x:d.range(-.4,.4)*s,y:d.range(.25,.72)*c,rx:d.range(.035,.07)*s,ry:d.range(.05,.1)*c};m.every(e=>Math.hypot((e.x-t.x)/(e.rx+t.rx+.05*s),(e.y-t.y)/(e.ry+t.ry+.06*c))>1)&&(m.push(t),e--)}for(let e of m)e.ph=d.range(0,20),e.tilt=d.range(-.3,.3);let g=d.range(0,50),_=d.range(0,50),v=d.range(0,50),y=d.range(-.25,.25)*s,b=[];for(let e=d.int(2,3);e>0;e--)b.push(d.range(-.42,.42)*s,d.range(.03,.06)*s,d.range(.12,.3)*c);let x=e=>{let t=Math.abs(e)/(s/2),n=c*(.62+.38*Math.exp(-(((e-y)/(.38*s))**2)));n*=.82+.18*f.noise2(e*.02+g,1.5)+.07*f.noise2(e*.07+g,4.5);for(let t=0;t<b.length;t+=3){let r=(e-b[t])/b[t+1];n-=b[t+2]*Math.exp(-r*r)}for(let t=0;t<m.length;t++){let r=m[t],i=Math.abs(e-r.x)/(r.rx*1.5);i<1&&(n=Math.max(n,r.y+r.ry+(.1*c+.5*r.ry)*(1-i*i)))}return n*Math.max(0,1-t**3.2)**.42},S=l*.3,C=Om(-s*.5-12,s*.5+12,x),w=(e,t,n)=>{let r=C.at(e),i=C.slope(e),a=(t-r)/Math.sqrt(1+i*i),o=J(t/Math.max(r,1),-.5,1),d=l*.5*(.55+.45*(1-Math.max(o,0)))+p.avgDisp+l*1.3*q(.2*c,-u,t)+l*.16*f.noise3(e*.03+_,t*.02,.5),h=l*.6*f.noise2(e*.012+v,.5)+l*.35*f.noise2(e*.03,t*.02+v),g=hm(a-p.avgDisp,Math.abs(n-h)-d,S);g=hm(g,Math.abs(e)-s*.5,S);for(let r=0;r<m.length;r++){let i=m[r],a=e-i.x,o=t-i.y;if(Math.abs(a)>i.rx*1.6+6||Math.abs(o)>i.ry*1.6+6)continue;a+=i.tilt*o;let s=Math.sqrt(a*a/(i.rx*i.rx)+o*o/(i.ry*i.ry)),c=Math.atan2(o,a),u=1+.16*f.noise2(Math.cos(c)*1.3+i.ph,Math.sin(c)*1.3)+.08*Math.abs(n-h)/l;g=hm(g,-(s-u)*Math.min(i.rx,i.ry),2.5)}return g+p.disp(e,t,n)},T=Math.max(s,c)/48/Math.sqrt(o),E=Dm(p,w,[-s*.5-T*2,-u,-l*2.6],[s*.5+T*2,c*1.12+4,l*2.6],T,(e,t,n,r,i,a,o,s)=>{let l=.8+.2*q(-.03*c,.14*c,t);s[0]*=l,s[1]*=l,s[2]*=l});return Cm({[p.mat]:E},{bury:u,windows:m.map(e=>({x:e.x,y:e.y,rx:e.rx*.84,ry:e.ry*.84}))})}function Hm(e={}){let{width:t=60,height:n=80,depth:r=30,style:i=`sandstone`,seed:a=1,detail:o=1,lod:s=0}=e,c=t,l=n,u=r,d=Math.max(.18*l,10),f=.6*u,p=new Et(a*2203+41),m=new dt(a*29+1),h=i!==`sandstone`,g=Em(i,a,J(Math.min(c,l)*(h?.06:.085),2.5,h?6.5:9),-d,l*1.1),_=g.avgDisp,v=J(Math.round(c/16),2,6),y=[];for(let e=0;e<v;e++){let t=(-.5+(e+.5)/v)*c*.86+p.range(-.1,.1)*c/v,n=Math.abs(t)/(c/2),r=u*p.range(.5,1)*(1-.55*n*n),i=l*p.range(.55,1)*(1-.2*n),a=p.range(-.3,.3);y.push({x:t,y:(i-d)/2,z:(r-f)/2,hx:c/v*p.range(.42,.7),hy:(i+d)/2,hz:(r+f)/2,c:Math.cos(a),s:Math.sin(a),rr:h?1.2:3})}let b=[];for(let e of[p.range(.28,.48),p.range(.62,.86)]){let t=p.range(-.25,.25)*c,n=c*p.range(.2,.42);b.push({x:t,y:e*l,hx:n,hy:l*p.range(.025,.045)*(h?1.8:1),zf:u*p.range(.7,1.05)*(1-.5*(Math.abs(t)/(c/2))**2)})}let x=u*(h?.06:.14),S=(e,t,n)=>{let r=l*(.5+.22*vm(e/(c*.3)+3.3,.5,.5,.04,.1,.1,a+5)),i=gm(e,t-(r-d)/2,n+f*.5-u*.06,c*.5,(r+d)/2,f*.5+u*.06);for(let r=0;r<y.length;r++){let a=y[r],o=e-a.x,s=n-a.z,c=a.c*o+a.s*s,l=-a.s*o+a.c*s;i=mm(i,gm(c,t-a.y,l,a.hx-a.rr,a.hy-a.rr,a.hz-a.rr)-a.rr-_,x)}for(let r=0;r<b.length;r++){let a=b[r];i=mm(i,gm(e-a.x,t-a.y,n-(a.zf-f)/2,a.hx-1,a.hy-1,(a.zf+f)/2-1)-1-_*.7,1.5)}let o=u*1.12*(1-Math.min(1,Math.abs(e)/(c*.5))**2.6)+u*.1*m.noise2(e*.05,t*.03);return i=hm(i,n-o,3),i+(s?g.avgDisp:g.disp(e,t,n))},C=(e,t,n,r,i,a,o,s)=>{let c=.8+.2*q(-.03*l,.14*l,t);s[0]*=c,s[1]*=c,s[2]*=c},w,T=s?Math.max(c,l,u*2)/7.5:Math.max(c,l)/40/Math.sqrt(o);for(;w=Dm(g,S,[-c*.5-T,-d,-f],[c*.5+T,l+4,u*1.15+2],T,C,s?{crease:50,slack:T}:{}),!(!s||w.index.count/3<=300);)T*=1.15;return Cm({[g.mat]:w},{bury:d,back:f})}function Um(e={}){let{width:t=80,reach:n=45,thickness:r=14,style:i=`sandstone`,seed:a=1,detail:o=1}=e,s=t,c=n,l=r,u=Math.max(.4*c,12),d=new Et(a*1307+77),f=new dt(a*37+5),p=Em(i,a,J(l*.3,2.2,7),-3*l,2.5*l),m=d.range(0,40),h=d.range(-.2,.2)*s,g=e=>{let t=Math.min(1,Math.abs(e-h*(1-Math.abs(e)/(s/2)))/(s/2));return c*(1-t**2.6)*(.86+.14*f.noise2(e*.045+m,2))},_=.34*l,v=J(l*.45,3,9),y=a*5+3,b=l*.22,x=(e,t,n)=>{let r=l*(1+.3*J(1-e/c,0,1.6))+l*.12*f.noise2(e*.04,n*.04+m),i=l*.62*q(.35*c,c,e)-l*1.7*J(1-e/(.42*c),0,1.25)**1.6,a=hm(hm(t-r,i-t,b),e-g(n),b),o=q(l*.55,0,t-i);return o>0&&(a+=_*o*vm(e/v,t/(v*2),n/v+.5*Z(Math.floor(e/v),0,0,y),.3/v,.1,.3/v,y)),a+p.disp(e,t,n)},S=Math.max(s,c)/44/Math.sqrt(o),C=Dm(p,x,[-u,-l*2.4,-s*.5-S],[c*1.06+S,l*1.9+3,s*.5+S],S,(e,t,n,r,i,a,o,s)=>{let c=.72+.28*q(-.7,.1,i);s[0]*=c,s[1]*=c,s[2]*=c},{slack:_});return Cm({[p.mat]:C},{buryX:u,rootDrop:1.7*l,top:1.5*l})}function Wm(e,t=1){let{width:n=30,depth:r=20,maxLength:i=24,count:a=14,seed:o=1}=e,s=new Et(o*811+29),c=new dt(o*41+13),l=i,u=[],d=[];for(let e=0;e<2;e++)d.push(s.range(-.3,.3)*n,s.range(-.3,.3)*r,s.range(0,fm));for(let e=0;e<a;e++){let t=e%3==2?-1:e%2*3,i,a;if(t<0)i=s.range(-.42,.42)*n,a=s.range(-.42,.42)*r;else{let e=s.range(-.45,.45)*Math.min(n,r*1.6);i=J(d[t]+Math.cos(d[t+2])*e,-.44*n,.44*n),a=J(d[t+1]+Math.sin(d[t+2])*e,-.44*r,.44*r)}let o=l*(e===0?1:e<3?s.range(.6,.9):s.range(.2,.6));u.push({x:i,z:a,l:o,r:o*s.range(.055,.095)+l*.022,lx:s.range(-.08,.08),lz:s.range(-.08,.08),ph:s.range(0,9),pw:s.range(1.2,2.2)})}let f=l*.3,p=s.range(0,30),m=(e,t,i)=>{let a=e/(n*.5),o=i/(r*.5),s=(Math.sqrt(a*a+o*o)-1)*Math.min(n,r)*.5,d=Math.max(l*(.1+.07*c.noise2(e/(l*.4)+p,i/(l*.4)))-t,s);for(let n=0;n<u.length;n++){let r=u[n],a=e-r.x-r.lx*t,o=i-r.z-r.lz*t;if(Math.abs(a)>r.r*2.2+3||Math.abs(o)>r.r*2.2+3)continue;let s=-t/r.l,f=Math.sqrt(a*a+o*o),p;if(s>=1){let e=-r.l-t;p=Math.sqrt(f*f+e*e)-.05}else{let e=s<0?0:s,n=r.r*((.8*(1-e)**r.pw+.2*(1-e))*(1+.1*Math.sin(t*7/r.r*.35+r.ph))+.03)+(s<0?t*.9:0);n*=1+.16*c.noise3(a/r.r*.9+r.ph,t*.03,o/r.r*.9),p=(f-n)*.8}d=mm(d,p,l*.045)}return d},h=l/30*t;return{m:ym(m,[-n*.5-h,-l-h*2,-r*.5-h],[n*.5+h,f,r*.5+h],h,{slack:l*.05}),ML:l,sx:c}}function Gm(e,t,n){return(r,i,a,o,s,c,l,u)=>{let d=(.5+.5*l)*(.72+.28*q(-e,0,i));d*=.86+.14*t.noise3(r*.5,i*.04,a*.5),n?(u[0]=d*.8,u[1]=d*.93,u[2]=d*1.05):(u[0]=+d,u[1]=d*.985,u[2]=d*.95)}}function Km(e={}){let{style:t=`sandstone`}=e,{m:n,ML:r,sx:i}=Wm(e,1/Math.sqrt(e.detail??1)),a=t===`ice`;return Cm({[a?`ice`:`rock`]:bm(n,a?26:48,Gm(r,i,a))},{rootTop:r*.3})}function qm(e=1,t=9,n=40){let r=new Et(e*97+1),i=[],a=0,o=0,s=0;for(let e=0;e<t;e++){s+=r.range(-.16,.16);let e=new v(Math.sin(s),0,Math.cos(s));i.push({c:new v(a,0,o),right:new v(-e.z,0,e.x).multiplyScalar(-1),up:new v(0,1,0),halfWidth:48+r.range(-8,10),height:78+r.range(-10,12)}),a+=e.x*n,o+=e.z*n}return i}function Jm(e={}){let{seed:t=1,style:n=`granite`,detail:r=1,plunge:i=30,crystals:a=!0}=e,o=e.rings??qm(t),s=o.length,c=[0];for(let e=1;e<s;e++)c.push(c[e-1]+Math.hypot(o[e].c.x-o[e-1].c.x,o[e].c.y-o[e-1].c.y,o[e].c.z-o[e-1].c.z));let l=c[s-1],u=new Et(t*5501+7),d=new dt(t*43+2),f=e=>{let t=0,n=s-2;for(;t<n;){let r=t+n+1>>1;c[r]<=e?t=r:n=r-1}return t},p=Math.ceil(l)+2,m=new Float32Array(p),h=new Float32Array(p),g=0,_=0,y=0,b=0;for(let e=0;e<p;e++){let t=Math.min(e,l),n=f(t),r=J((t-c[n])/Math.max(1e-6,c[n+1]-c[n]),0,1),i=r*r*(3-2*r);m[e]=K(o[n].halfWidth,o[n+1].halfWidth,i),h[e]=K(o[n].height,o[n+1].height,i),g+=m[e]/p,_+=h[e]/p,y=Math.max(y,m[e]),b=Math.max(b,h[e])}let x=new v().subVectors(o[1].c,o[0].c).normalize(),S=new v().subVectors(o[s-1].c,o[s-2].c).normalize(),C=(e,t,n,r)=>{let i=J(n,0,l),a=f(i),s=J((i-c[a])/Math.max(1e-6,c[a+1]-c[a]),0,1),u=o[a],d=o[a+1],p=K(u.right.x,d.right.x,s),m=K(u.right.y,d.right.y,s),h=K(u.right.z,d.right.z,s),g=K(u.up.x,d.up.x,s),_=K(u.up.y,d.up.y,s),v=K(u.up.z,d.up.z,s),y=Math.hypot(p,m,h)||1,b=Math.hypot(g,_,v)||1;p/=y,m/=y,h/=y,g/=b,_/=b,v/=b;let C=n-i,w=C<0?x:S;r[0]=K(u.c.x,d.c.x,s)+p*e+g*t+w.x*C,r[1]=K(u.c.y,d.c.y,s)+m*e+_*t+w.y*C,r[2]=K(u.c.z,d.c.z,s)+h*e+v*t+w.z*C},w=Math.min(g,_),T=J(.3*_,12,34),E=4*_+4*i+3.2*g+100,D=J(Math.sqrt(2*E*(l+2*T)/(10800*r)),2.5,7.5),O=Em(n,t,J(D*2.2,5,12),-i,b+80),k=Math.max(J(.34*g,12,30),1.4*O.maxDisp+9),A=Math.max(J(.3*_,14,34),1.4*O.maxDisp+9),j=[];for(let e=u.range(20,45);e<l-12;e+=u.range(32,70))j.push(e,u.range(6,12),u.range(.5,1));let M=1/(.5*w),N=u.range(0,40),P=u.range(0,40),F=e=>{let t=J(e,0,l),n=t|0;return m[n]+(m[n+1]-m[n])*(t-n)},I=e=>{let t=J(e,0,l),n=t|0;return h[n]+(h[n+1]-h[n])*(t-n)},L=e=>2.7+.5*d.noise2(e/120,7.7+N),ee=(e,t)=>{let n=L(t),r=Math.min(.999,Math.abs(e)/(F(t)*1.08));return I(t)*1.08*(1-r**+n)**(1/n)},te=(e,t)=>{let n=L(t),r=Math.min(.999,Math.max(e,0)/(I(t)*1.08));return F(t)*1.08*(1-r**+n)**(1/n)},R=[];for(let e=u.range(12,30);e<l-10;e+=u.range(16,34)){let t=F(e),n=I(e),r=u.range(-.86,.86)*t,i=ee(r,e),a=Math.min(u.range(.1,.24)*n,Math.abs(r)<.74*t?i-.8*n:.3*n);a>5&&R.push({a:r,s:e,y0:i+a*.35,y1:i-a,r:J(a*u.range(.2,.3),2.5,9),la:u.range(-.1,.1),ls:u.range(-.1,.1)})}for(let e=u.range(10,30);e<l-8;e+=u.range(14,30)){let t=F(e),n=I(e),r=u.sign(),i=u.range(.08,.26)*n,a=J(i*u.range(.28,.42),3,.13*t);R.push({a:r*t*u.range(.92,1.04),s:e,y0:-14,y1:i,r:a,la:-r*u.range(0,.12),ls:u.range(-.08,.08)})}let z=[],B=e.skylights??Math.round(l/170);for(let e=0;e<B;e++)z.push({a:u.range(-.3,.3)*g,s:l*(e+u.range(.3,.7))/B,r:u.range(.14,.22)*g,ph:u.range(0,9)});let ne=(e,t,n)=>{let r=F(n),i=I(n),a=Math.abs(e),o=t>0?t:0,s=Math.min(n,l-n),c=1.08*(1+.16*Math.exp(-Math.max(s,0)/(.5*r))),u=d.noise3(e*M,t*M,n*M),f=0;for(let e=0;e<j.length;e+=3){let t=(n-j[e])/j[e+1];t>-3&&t<3&&(f+=j[e+2]*Math.exp(-t*t))}let p=L(n),m=Math.min(r,i),h=r*c-(.07*f+.045*u)*m,g=i*c-(.05*f+.045*u)*m,_=(((a/h)**+p+(o/g)**+p)**(1/p)-1)*Math.min(h,g)*.85,v=d.noise2(n/70+P,e/70),y=Math.exp(-Math.max(s,0)/30),b=r*1.08+k*(1+.3*d.noise2(n/60,11+N)+.4*y)+.35*(t<0?-t:0),x=i*1.08+A*(1+.35*v+.5*y),S=((a/b)**2.3+(o/x)**2.3)**(1/2.3),C=O.disp(e,t,n),w=Math.max((S-1)*Math.min(b,x)*.85+C*.5,C*.9-_);for(let r=0;r<R.length;r++){let i=R[r],a=n-i.s;if(a>i.r+8||a<-i.r-8)continue;let o=(t-i.y0)/(i.y1-i.y0),s=e-i.a-i.la*(t-i.y0),c=a-i.ls*(t-i.y0),l=Math.sqrt(s*s+c*c),u;if(o>=1){let e=t-i.y1;u=Math.sqrt(l*l+e*e)-.6}else{let e=o<0?0:o;u=(l-i.r*(.85*(1-e)**1.3+.15*(1-e))-.6)*.8,o<-.15&&(u=Math.max(u,(i.y1>i.y0?i.y0-t:t-i.y0)-4))}w=mm(w,u,3.5)}let E=t/i-.42,D=7*d.noise2(e/17+N,t/17),ee=7*d.noise2(e/17+P+30,t/17);w=hm(w,-T*1.6*E+D-n,6),w=hm(w,n-(l+T*1.6*E-ee),6);for(let r=0;r<z.length;r++){let a=z[r],o=e-a.a,s=n-a.s;t>i*.5&&Math.abs(s)<a.r*2&&(w=hm(w,a.r*(1+.25*d.noise2(Math.atan2(s,o)*.8+a.ph,t/20))-Math.sqrt(o*o+s*s),4))}let te=Math.max(a-.72*r,t-.77*i);return w>-te?w:-te},V=k*1.8+.35*i,re=[-(y*1.08+V),-i,-T*1.3-10],ie=[y*1.08+V,b*1.08+A*2.1+4,l+T*1.3+10],ae=[],oe=J(w/48,.7,1.8),H=[0,0,0],se=(e,t,n,r,i,a)=>{let o=0;for(;o<a&&ne(e+r*o,t+i*o,n)>0;)o+=.6;return o},ce=new xm;if(a)for(let e=u.range(18,40);e<l-15;e+=u.range(26,60)){let t=u.sign(),n=I(e),r=u.range(.06,.62)*n,i=t*(te(r,e)-3),a=-i,o=.45*n-r,s=Math.hypot(a,o);a/=s,o/=s;let c=se(i,r,e,-a,-o,16);i-=a*c;let l=r-o*c,d=u.chance(.25),f=u.range(.8,1.2);ae.push({a:i,b:l,s:e,r:u.range(11,18),c:d?[.75,.5,1.3]:[.35,1.05,1.3]});for(let t=u.int(5,9);t>0;t--){let n=u.range(3,8)*oe*(t===1?1.5:1),r=n*u.range(.1,.16),s=a+u.range(-.7,.7),c=o+u.range(-.5,.8),p=u.range(-.7,.7),m=Math.hypot(s,c,p);s/=m,c/=m,p/=m;let h=-c,g=s,_=Math.hypot(h,g,0);_<.001&&(h=1,g=0,_=1),h/=_,g/=_;let v=c*0-p*g,y=p*h-s*0,b=s*g-c*h,x=i-s*1.2+u.range(-1.5,1.5),S=l-c*1.2+u.range(-1.5,1.5),w=e-p*1.2+u.range(-2,2),T=(e,t)=>{let n=[];for(let r=0;r<6;r++){let i=r*fm/3,a=Math.cos(i)*t,o=Math.sin(i)*t,l=[0,0,0];C(x+s*e+h*a+v*o,S+c*e+g*a+y*o,w+p*e+0*a+b*o,l),n.push(l)}return n},E=d?[.28*f,.14*f,.6*f]:[.08*f,.42*f,.6*f],D=d?[.8*f,.55*f,1.25*f]:[.45*f,1.1*f,1.25*f],O=T(0,r),k=T(n*.78,r*.8),A=[0,0,0];C(x+s*n,S+c*n,w+p*n,A),ce.loft(O,k,E,D);for(let e=0;e<6;e++)ce.tri(k[e],k[(e+1)%6],A,D,D,[D[0]*1.2,D[1]*1.2,D[2]*1.2])}}let le=[Dm(O,ne,re,ie,D,(e,t,n,r,i,a,o,s)=>{let c=F(n),u=I(n),d=+(Math.abs(e)<c*1.2&&t<u*1.2),f=Math.min(n,l-n),p=d?K(.96,.8,q(-10,60,f)):1;if(d)for(let t=0;t<z.length;t++){let r=Math.hypot(e-z[t].a,n-z[t].s)/(z[t].r*3.2);r<1&&(p=Math.max(p,K(1,p,r)))}let m=s[0]*p,h=s[1]*p,g=s[2]*p;for(let r=0;r<ae.length;r++){let i=ae[r],a=n-i.s;if(a>i.r*2.5||a<-i.r*2.5)continue;let o=e-i.a,s=t-i.b,c=.55/(1+(o*o+s*s+a*a)/(i.r*i.r*.22));m+=i.c[0]*c*.5,h+=i.c[1]*c*.5,g+=i.c[2]*c*.5}s[0]=m,s[1]=h,s[2]=g},{slack:4,map:C})],ue=e.clusters??Math.max(1,Math.round(l/60));for(let e=0;e<ue;e++){let n=J(l*(e+u.range(.25,.75))/ue,14,l-14),r=F(n),i=I(n),a=u.range(-.55,.55)*r,o=ee(a,n),s=se(a,o-2,n,0,1,20),c=Math.min(.2*i,o-.8*i);if(c<6)continue;let{m:d,sx:f}=Wm({width:J(.4*r,14,30),depth:u.range(14,24),maxLength:c,count:8,seed:t*50+e},2.7),p=d.pos,m=o-2+s+1.5;for(let e=0;e<p.length;e+=3)C(a+p[e],m+p[e+1],n+p[e+2],H),p[e]=H[0],p[e+1]=H[1],p[e+2]=H[2];let h=[0,0,0];le.push(bm(d,O.crease+6,(e,t,n,r,i,a,o,s)=>{O.color(e,t,n,r,i,a,o,h);let c=.7*(.55+.45*o);s[0]=h[0]*c,s[1]=h[1]*c,s[2]=h[2]*c}))}let de={[O.mat]:le},fe=ce.build(30);return fe&&(de[`glow:deco`]=fe),Cm(de,{length:l,plunge:i,clear:{halfWidthFrac:.7,heightFrac:.75},mouthOverhang:T,style:O.style})}var Ym=e({chainSpan:()=>Eh,colossusRing:()=>Ch,holoSign:()=>$h,obelisk:()=>tg,pipeRun:()=>Xh,pylon:()=>Th,relayBeacon:()=>qh,relayGate:()=>wh,ruinTower:()=>eg,ruinWall:()=>Sh,skyBridge:()=>Zh,stationArch:()=>Yh,viaduct:()=>xh,wreckRibs:()=>Jh}),Q=Math.PI,Xm=Q*2,Zm=[.3,1,1.2],Qm=(e,t)=>[e[0]*t,e[1]*t,e[2]*t],$m=(e,t=0)=>[e*(1+.03*t),e*.99,e*(.955-.03*t)],eh=(e,t=0)=>[e*(1+.05*t),e,e*(1.04-.06*t)];function th(e,t,n,r,i,a,o,s,c,l){if(!l){e.quad(t,n,r,i,a,o,s,c);return}let u=J(Math.ceil(Math.hypot(n[0]-t[0],n[1]-t[1],n[2]-t[2])/l),1,20),d=J(Math.ceil(Math.hypot(i[0]-t[0],i[1]-t[1],i[2]-t[2])/l),1,20);if(u===1&&d===1){e.quad(t,n,r,i,a,o,s,c);return}let f=(e,a)=>{let o=[0,0,0];for(let s=0;s<3;s++)o[s]=(t[s]*(1-e)+n[s]*e)*(1-a)+(i[s]*(1-e)+r[s]*e)*a;return o},p=(e,t)=>{let n=[0,0,0];for(let r=0;r<3;r++)n[r]=(a[r]*(1-e)+o[r]*e)*(1-t)+(c[r]*(1-e)+s[r]*e)*t;return n};for(let t=0;t<d;t++)for(let n=0;n<u;n++){let r=n/u,i=(n+1)/u,a=t/d,o=(t+1)/d;e.quad(f(r,a),f(i,a),f(i,o),f(r,o),p(r,a),p(i,a),p(i,o),p(r,o))}}var nh=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];function rh(e,t,n,r=n,i=0){let a=0,o=0,s=0;for(let e=0;e<8;e++)a+=t[e][0]/8,o+=t[e][1]/8,s+=t[e][2]/8;for(let c=0;c<6;c++){let l=nh[c],u=t[l[0]],d=t[l[1]],f=t[l[2]],p=t[l[3]],m=f[0]-u[0],h=f[1]-u[1],g=f[2]-u[2],_=p[0]-d[0],v=p[1]-d[1],y=p[2]-d[2],b=h*y-g*v,x=g*_-m*y,S=m*v-h*_,C=(u[0]+d[0]+f[0]+p[0])/4-a,w=(u[1]+d[1]+f[1]+p[1])/4-o,T=(u[2]+d[2]+f[2]+p[2])/4-s,E=e=>e<4?n:r;b*C+x*w+S*T>=0?th(e,u,d,f,p,E(l[0]),E(l[1]),E(l[2]),E(l[3]),i):th(e,u,p,f,d,E(l[0]),E(l[3]),E(l[2]),E(l[1]),i)}}function ih(e,t,n,r,i,a,o,s,c={}){let l=Math.cos(c.yaw||0),u=Math.sin(c.yaw||0),d=[],f=c.taperX??1,p=c.taperZ??1;for(let e=0;e<2;e++)for(let[s,c]of[[-1,-1],[1,-1],[1,1],[-1,1]]){let m=s*i*(e?f:1),h=c*o*(e?p:1);d.push([t+l*m+u*h,n+(e?a:-a),r-u*m+l*h])}rh(e,d,Qm(s,c.foot??.86),s,c.maxLen||0)}var ah=new z,oh=new ft,sh=new S,ch=new v,lh=new v(1,1,1);function uh(e,t,n,r,i,a,o,s,c,l,u){ah.compose(ch.set(t,n,r),oh.setFromEuler(sh.set(s,c,l)),lh);let d=ah.elements,f=[];for(let e=0;e<2;e++)for(let[t,n]of[[-1,-1],[1,-1],[1,1],[-1,1]]){let r=t*i,s=e?a:-a,c=n*o;f.push([d[0]*r+d[4]*s+d[8]*c+d[12],d[1]*r+d[5]*s+d[9]*c+d[13],d[2]*r+d[6]*s+d[10]*c+d[14]])}rh(e,f,Qm(u,.85),u)}function dh(e,t,n,r,i,a,o=[0,1,0]){let s=n[0]-t[0],c=n[1]-t[1],l=n[2]-t[2],u=Math.hypot(s,c,l)||1;s/=u,c/=u,l/=u;let d=c*o[2]-l*o[1],f=l*o[0]-s*o[2],p=s*o[1]-c*o[0],m=Math.hypot(d,f,p);m<1e-4&&(d=1,f=0,p=0,m=1),d/=m,f/=m,p/=m;let h=f*l-p*c,g=p*s-d*l,_=d*c-f*s,v=[];for(let e of[t,n])for(let[t,n]of[[-1,-1],[1,-1],[1,1],[-1,1]])v.push([e[0]+d*t*r/2+h*n*i/2,e[1]+f*t*r/2+g*n*i/2,e[2]+p*t*r/2+_*n*i/2]);rh(e,v,a,a)}function fh(e,t,n,r,i=r,a=!1,o=!1,s=null){let c=t.length,l=0,u=0,d=0;for(let e=0;e<c;e++)l+=(t[e][0]+n[e][0])/(2*c),u+=(t[e][1]+n[e][1])/(2*c),d+=(t[e][2]+n[e][2])/(2*c);let f=0;for(let e=0;e<c;e++){let r=(e+1)%c,i=t[e],a=t[r],o=n[r],s=(a[1]-i[1])*(o[2]-i[2])-(a[2]-i[2])*(o[1]-i[1]),p=(a[2]-i[2])*(o[0]-i[0])-(a[0]-i[0])*(o[2]-i[2]),m=(a[0]-i[0])*(o[1]-i[1])-(a[1]-i[1])*(o[0]-i[0]);f+=s*((i[0]+o[0])/2-l)+p*((i[1]+o[1])/2-u)+m*((i[2]+o[2])/2-d)>0?1:-1}let p=Array.isArray(r[0])?e=>r[e]:()=>r,m=Array.isArray(i[0])?e=>i[e]:()=>i;for(let r=0;r<c;r++){let i=(r+1)%c;f>=0?e.quad(t[r],t[i],n[i],n[r],p(r),p(i),m(i),m(r)):e.quad(t[i],t[r],n[r],n[i],p(i),p(r),m(r),m(i))}let h=(t,n,r)=>{let i=s||Array.from({length:c-2},(e,t)=>[0,t+1,t+2]),a=0,o=0,l=0,u=0,d=0,f=0;for(let e=0;e<c;e++)a+=r[e][0]/c,o+=r[e][1]/c,l+=r[e][2]/c,u+=t[e][0]/c,d+=t[e][1]/c,f+=t[e][2]/c;for(let r of i){let i=t[r[0]],s=t[r[1]],c=t[r[2]],p=(s[1]-i[1])*(c[2]-i[2])-(s[2]-i[2])*(c[1]-i[1]),m=(s[2]-i[2])*(c[0]-i[0])-(s[0]-i[0])*(c[2]-i[2]),h=(s[0]-i[0])*(c[1]-i[1])-(s[1]-i[1])*(c[0]-i[0]);p*(u-a)+m*(d-o)+h*(f-l)>=0?e.tri(i,s,c,n(r[0]),n(r[1]),n(r[2])):e.tri(i,c,s,n(r[0]),n(r[2]),n(r[1]))}};a&&h(t,p,n),o&&h(n,m,t)}var ph=e=>wt.triangulateShape(e.map(e=>new H(e[0],e[1])),[]),mh=(e,t,n,r=1,i=0,a=0,o=r)=>{let s=Math.cos(n),c=Math.sin(n);return e.map(e=>[i+(t+e[0]*r)*s,a+(t+e[0]*r)*c,e[1]*o])};function hh(e,t=0,n=100){return(r,i,a,o,s,c,l)=>{let u=1-Math.abs(s),d=.9+.1*e.noise3(r*.021,i*.021,a*.021);d*=1-.24*q(.15,.75,e.noise3(r*.11+5,i*.012,a*.11))*u,d*=.8+.2*q(t-2,t+.12*n,i),s<-.4?d*=.68:s>.7&&(d*=1.07);let f=.5*e.noise3(r*.04+9,i*.04,a*.04);l[0]*=d*(1+.03*f),l[1]*=d,l[2]*=d*(1-.04*f)}}function gh(e){return(t,n,r,i,a,o,s)=>{let c=e.noise3(t*.06,n*.06,r*.06),l=q(.2,.7,e.noise3(t*.13+7,n*.03,r*.13)),u=.86+.14*c;a<-.4&&(u*=.7),s[0]*=u*(1+.14*l),s[1]*=u*(1-.04*l),s[2]*=u*(1-.16*l)}}function _h(e,t,n){let r=[],i=e;for(let e=0;e<n.length;e+=2){let a=n[e],o=n[e+1];if(!(o<=i)&&(a>=t||(a>i&&r.push(i,a),i=Math.max(i,o),i>=t)))break}return i<t&&r.push(i,t),r}function vh(e,t,n,r,i,a,o=8){let s=[];for(let e=0;e<t.length-1;e++)s.push(i((t[e]+t[e+1])/2,e));for(let i=0;i<s.length;i++){let c=t[i],l=t[i+1],u=s[i],d=s[i+1]||[],f=s[i-1]||[];for(let t=0;t<u.length;t+=2){let s=u[t],p=u[t+1];if(p-s<.05)continue;let m=Math.max(1,Math.ceil((p-s)/o));for(let t=0;t<m;t++){let o=s+(p-s)*t/m,u=s+(p-s)*(t+1)/m,d=a(o,c,i,t),f=a(u,c,i,t+1);e.quad([u,c,n],[o,c,n],[o,l,n],[u,l,n],Qm(f,.97),Qm(d,.97),d,f),e.quad([o,c,r],[u,c,r],[u,l,r],[o,l,r],Qm(d,.97),Qm(f,.97),f,d)}let h=Qm(a(s,c,i,0),.82);e.quad([s,c,n],[s,c,r],[s,l,r],[s,l,n],h),e.quad([p,c,r],[p,c,n],[p,l,n],[p,l,r],h);let g=_h(s,p,d),_=_h(s,p,f);for(let t=0;t<g.length;t+=2)e.quad([g[t],l,n],[g[t],l,r],[g[t+1],l,r],[g[t+1],l,n],Qm(h,1.25));for(let t=0;t<_.length;t+=2)e.quad([_[t],c,r],[_[t],c,n],[_[t+1],c,n],[_[t+1],c,r],Qm(h,.75))}}return s}var yh=(e,t,n=0)=>{for(let r=0;r<e.length;r+=2)if(t>=e[r]+n&&t<=e[r+1]-n)return!0;return!1};function bh(e,t,n,r,i,a,o){let{tA:s=4.6,tB:c=6.4,proud:l=.6,seed:u=1,skip:d=null,base:f=.92,sweep:p=[0,Q]}=o,m=Math.max(9,Math.round(Q*(r+i)/2/(o.pitch||3.4))|1);for(let h=0;h<m;h++){let g=K(p[0],p[1],h/m),_=K(p[0],p[1],(h+1)/m),v=(g+_)/2;if(d&&d(t+r*Math.cos(v),n+i*Math.sin(v),v))continue;let y=h===(m-1)/2,b=y?c+(o.keyExtra??2.2):h&1?s:c,x=y?l+.8:l+.15*Z(h,3,0,u),S=$m(f*(.86+.14*Z(h,1,0,u)),Z(h,2,0,u)-.5),C=(e,a,o)=>[t+(r+a)*Math.cos(e),n+(i+a)*Math.sin(e),o];rh(e,[C(g,0,-a-x),C(_,0,-a-x),C(_,0,a+x),C(g,0,a+x),C(g,b,-a-x),C(_,b,-a-x),C(_,b,a+x),C(g,b,a+x)],Qm(S,.72),S)}return m}function xh(e={}){let{span:t=260,height:n=170,deckWidth:r=22,ruin:i=.3,seed:a=1}=e,o=t,s=n,c=r/2,l=new Et(a*9176+11),u=new dt(a*53+4),d=new xm,f=new xm,p=new xm,m=Math.max(.2*s,20),h=J(.16*o,20,48),g=Math.max(1,Math.round(e.arches??3)),_,v;for(;_=o/g,v=J(_*.22,12,26),!(_-v>=46||g===1);)g--;let y=_-v,b=y/2,x=J(s*.035,4,7),S=3.2,C=s>=135,w=C?J(s*.15,18,30):0,T=4.6,E=6.4,D=s-x,O=D-w,k=O-E-3,A=Math.min(b,k*.5),j=k-A,M=-o/2-h,N=o/2+h,P=[];for(let e=0;e<g;e++)P.push(-o/2+(e+.5)*_);let F=.93,I=(e,t,n=0)=>$m(F*(.9+.1*Z(Math.floor(e/6.5+(n&1)*.5),n,7,a)),Z(Math.floor(e/6.5),n,9,a)-.5),L=[],ee=i<.15?0:i<.55?1:Math.min(g,2),te=P.map((e,t)=>t).sort((e,t)=>Z(e,1,0,a)-Z(t,1,0,a));for(let e=0;e<ee;e++){let t=te[e];L.push({k:t,x:P[t]+l.range(-.18,.18)*y,yCut:K(k+2,j+A*.45,J((i-.15)/.7,0,1)*l.range(.6,1)),slopeL:l.range(.35,.8),slopeR:l.range(.35,.8),w0:l.range(3,8)})}let R=5.6,z=(e,t)=>{let n=[];for(let r of L){if(e<r.yCut)continue;let i=r.x-r.w0-(e-r.yCut)*r.slopeL,o=r.x+r.w0+(e-r.yCut)*r.slopeR,s=(t&1)*.5;i=(Math.floor(i/R+s+(Z(t,11,r.k,a)-.5)*1.4)-s)*R,o=(Math.ceil(o/R+s+(Z(t,12,r.k,a)-.5)*1.4)-s)*R,n.push(i,o)}return n},B=(e,t)=>{for(let n of L)if(t>=n.yCut&&e>n.x-n.w0-(t-n.yCut)*n.slopeL-1&&e<n.x+n.w0+(t-n.yCut)*n.slopeR+1)return!0;return!1},ne=J(o/300,1,2.2),V=C?_/Math.max(3,Math.round(_/(13.5*Math.sqrt(ne)))):0,re=V*.56,ie=O+3.2,ae=D-2.4,oe=ae-(ae-ie)*.34,H=(e,t)=>{let n=[];if(e<k+T*.5){let t=T*.5,r=(e-j)/(A+t);if(r<1){let e=(b+t)*Math.sqrt(1-Math.max(r,0)**2);for(let t of P)n.push(t-e,t+e)}}if(C&&e>ie&&e<ae){let t=e<oe?1:1-.8*Math.ceil((e-oe)/(ae-oe)*3)/3,r=re*.5*t;if(r>.4)for(let e=M+(o/2+h)%V+V*.5-V;e<N;e+=V)Math.abs(e)>o/2-2||n.push(e-r,e+r)}n=n.concat(z(e,t));let r=[];for(let e=0;e<n.length;e+=2)r.push([n[e],n[e+1]]);r.sort((e,t)=>e[0]-t[0]);let i=[];for(let e of r)i.length&&e[0]<=i[i.length-1]?i[i.length-1]=Math.max(i[i.length-1],e[1]):i.push(e[0],e[1]);return i},se=(e,t)=>_h(M,N,H(e,t)),ce=Math.max(4,Math.round((D-j)/(3.4*Math.sqrt(ne)))),le=[];for(let e=0;e<=ce;e++)le.push(K(j,D,e/ce));vh(d,le,-c,c,se,(e,t,n)=>I(e,t,n),7.5*ne),vh(d,[D,D+x*.45,s],-c-1.4,c+1.4,(e,t)=>_h(M,N,z(e+3,t+40)),(e,t,n)=>Qm(I(e,t,n+3),1.03),9);let ue=e=>i>.05&&u.noise2(e*.03,4.4+i)>.62-i*.9;for(let e of[-1,1]){let t=e*(c+.2),n=e*(c+1.3);vh(d,[s,s+S*.5,s+S],Math.min(t,n),Math.max(t,n),(t,n)=>{let r=z(t+6,n+50).slice();for(let t=M;t<N;t+=R)ue(t+e*17+n*3.1)&&r.push(t,t+R);let i=[];for(let e=0;e<r.length;e+=2)i.push([r[e],r[e+1]]);i.sort((e,t)=>e[0]-t[0]);let a=[];for(let e of i)a.length&&e[0]<=a[a.length-1]?a[a.length-1]=Math.max(a[a.length-1],e[1]):a.push(e[0],e[1]);return _h(M,N,a)},(e,t,n)=>I(e,t,n+5),9);for(let t=M+2;t<N;t+=4.6*ne)B(t,D+2)||ih(d,t,D-1,e*(c+.65),.75,1,.65,I(t,0,9),{foot:.6});for(let t=M;t<N-.1;t+=R){if(B(t+R/2,O+1.5)||B(t,O+1.5)||B(t+R,O+1.5))continue;ih(d,t+R/2,O+.3,e*(c+.4),R/2,1.1,.45,Qm(I(t,0,11),1.04),{foot:.7});let n=e*(c+.9);p.quad([t,O+.05,n],[t+R,O+.05,n],[t+R,O+.55,n],[t,O+.55,n],e<0?Zm:Qm(Zm,.999)),p.quad([t+R,O+.05,n],[t,O+.05,n],[t,O+.55,n],[t+R,O+.55,n],Zm)}for(let t=0;t<46;t++){let t=l.int(1,ce-2),n=(le[t]+le[t+1])/2,r=(Math.floor(l.range(M,N)/R)+(t&1)*.5)*R+R/2;yh(se(n,t),r,R*.55)&&!B(r,n+4)&&ih(d,r,n,e*(c+.12),R/2-.12,(le[t+1]-le[t])/2-.1,l.range(.2,.42),Qm(I(r,n,t),l.range(.96,1.08)),{foot:.9})}}let de=[];P.forEach((e,t)=>{let n=L.find(e=>e.k===t);if(bh(d,e,j,b,A,c,{tA:T,tB:E,seed:a+t*31,base:F,skip:n?(e,t)=>B(e,t+1.5):null}),!n){let t=j+A+E*.5+1.2;for(let n of[-1,1]){let r=n*(c+1.6);ih(f,e,t,n*(c+1.35),1.5,2.6,.22,eh(.8),{foot:.8});let i=[[e,t-1.7,r],[e+.75,t,r],[e,t+1.7,r],[e-.75,t,r]];n>0?p.quad(i[0],i[1],i[2],i[3],Zm):p.quad(i[3],i[2],i[1],i[0],Zm)}}{let t=n?Math.min(18,j*.4):0,r=j+.55*A;de.push({shape:`rect`,x:e,y:(t+r)/2,rx:b-.035*j-3.5,ry:(r-t)/2,halfWidth:b,spring:j,crown:k,broken:!!n})}});let fe=.035;for(let e=0;e<=g;e++){let t=-o/2+e*_,n=e===0||e===g,r=e===0?-1:1,i=v/2,l=c+1.6,u=[-m,.11*j,.42*j,.72*j,j];for(let o=0;o<u.length-1;o++){let s=u[o],c=u[o+1],f=o===0?2.2:0,p=i+fe*(j-s)+f,m=i+fe*(j-c)+f,h=l+fe*1.4*(j-s)+f,g=l+fe*1.4*(j-c)+f,_=n&&r<0?M:t-p,v=n&&r>0?N:t+p,y=n&&r<0?M:t-m,b=n&&r>0?N:t+m,x=$m(F*(.9+.06*Z(e,o,3,a)),Z(e,o,4,a)-.5);rh(d,[[_,s,-h],[v,s,-h],[v,s,h],[_,s,h],[y,c,-g],[b,c,-g],[b,c,g],[y,c,g]],Qm(x,.88),x,8*ne);let S=m+.9,C=g+.9,w=n&&r<0?M:t-S,T=n&&r>0?N:t+S,E=Qm(x,1.05);rh(d,[[w,c-1.3,-C],[T,c-1.3,-C],[T,c-1.3,C],[w,c-1.3,C],[w,c+1.3,-C],[T,c+1.3,-C],[T,c+1.3,C],[w,c+1.3,C]],Qm(E,.8),E,9*ne)}if(n){let e=r<0?M:t+i-.01,n=r<0?t-i+.01:N,a=$m(F*.92);rh(d,[[e,j,-c-3],[n,j,-c-3],[n,j,c+3],[e,j,c+3],[e,s,-c-3],[n,s,-c-3],[n,s,c+3],[e,s,c+3]].map(e=>[r<0?Math.min(e[0],-o/2-6):Math.max(e[0],o/2+6),e[1],e[2]]),Qm(a,.9),a,9)}for(let e of[-1,1]){if(!n){let n=.46*j,r=l+fe*1.4*(j+m)+2.2,a=l+fe*1.4*(j-n),o=i+fe*(j+m)+1.6,s=i+fe*(j-n)-.6,c=o*1.15,u=s*1.05,p=$m(F*.9,.3),h=t=>e*t,g=[[t-o,-m,h(r-.5)],[t+o,-m,h(r-.5)],[t,-m,h(r+c)]],_=[[t-s,n,h(a-.5)],[t+s,n,h(a-.5)],[t,n,h(a+u)]];fh(d,g,_,Qm(p,.8),p,!1,!1);let v=[t,n+s*1.5,h(a-.4)];for(let t=0;t<3;t++){let n=_[t],r=_[(t+1)%3];e>0==(t!==0)?d.tri(n,r,v,Qm(p,1.05)):d.tri(r,n,v,Qm(p,1.05))}ih(f,t,n+.5,h(a+u*.45),s*.5,.5,u*.5,eh(.7),{taperX:.2})}let r=Math.min(v*.3,4.2),a=n?j:.46*j+2,o=e*(c+1.3);if(!B(t,D+2)){let n=$m(F*.96);ih(d,t,(a+D)/2,o,r,(D-a)/2,1.3,n,{maxLen:9}),ih(d,t,D-1.2,o+e*.5,r+.9,1.2,1.8,Qm(n,1.04)),ih(d,t,s+S*.5+2.2,e*(c+.9),r+.5,3.8000000000000003+x*.3,1.9,Qm(n,1.02)),ih(f,t,s+S+5,e*(c+.9),r+.2,.7,1.6,eh(.75),{taperX:.55,taperZ:.4});let i=e*(c+2.62),l=Math.max(a+6,j+3),u=D-4;e>0?p.quad([t-.35,l,i],[t+.35,l,i],[t+.35,u,i],[t-.35,u,i],Qm(Zm,.7),Qm(Zm,.7),Zm,Zm):p.quad([t+.35,l,i],[t-.35,l,i],[t-.35,u,i],[t+.35,u,i],Qm(Zm,.7),Qm(Zm,.7),Zm,Zm)}}}for(let e of L)for(let t=0;t<7;t++){let t=l.sign(),n=K(e.yCut+4,D,l.next()),r=t<0?e.x-e.w0-(n-e.yCut)*e.slopeL-l.range(1,6):e.x+e.w0+(n-e.yCut)*e.slopeR+l.range(1,6),i=Math.round((n-j)/((D-j)/ce)),a=j+i*(D-j)/ce;a>D-1||!yh(se(a-1.7,i-1),r,1.5)||uh(d,r,a+1.3,l.range(-c*.7,c*.7),l.range(1.6,2.8),1.3,l.range(1.4,2.4),l.range(-.1,.1),l.range(0,Q),l.range(-.25,.25),$m(F*l.range(.8,.95)))}let U=new Fh,pe=new Fh;for(let e of[-1,1])for(let t=M+1;t<N-R;t+=R){if(B(t-1,s+3)||B(t+R+1,s+3)||B(t+R/2,s+3)||u.noise2(t*.013+e*7,2.2)>.75-i*.9)continue;let n=e*(c+1.46),r=D+x*.56,a=r+Math.min(.55,x*.12);pe.quadH([t+.2,r,n],[t+R-.2,r,n],[t+R-.2,a,n],[t+.2,a,n],[0,0,e],Vh)}for(let e of L){let t=Math.round(14+i*22);for(let n=0;n<t;n++){let t=n<5,r=Math.sqrt(l.next()),i=l.range(0,Xm),a=e.x+Math.cos(i)*r*y*.36,o=Math.sin(i)*r*(c+16),s=t?l.range(3.2,5):l.range(1.4,3),u=(1-r)*(1-r)*9,d=$m(F*l.range(.72,.93),l.range(-.5,.5));U.at(Bh(a,u*l.range(.3,1)+s*.25,o,l.range(-.55,.55),l.range(0,Q),l.range(-.55,.55)),()=>{t&&n<3?U.prism([[s*1.3,s*.9],[s*1.3,-s*.9],[-s*1.3,-s*.6],[-s*1.3,s*.6]],-s*.7,s*.7,{b:.25,col:d,g0:.8}):U.box(0,0,0,s*1.25,s*.62,s*.85,{b:t?.25:0,col:d,g0:.8})})}}return Cm({stone:[d.build(28,hh(u,0,s)),U.build(hh(u,0,s))],metal:f.build(28,gh(u)),"glow:deco":[p.build(20),pe.build(null,!0)]},{openings:de,deckY:s,top:s+S+6,bury:m,extentX:o/2+h,arches:g,fly:[de[0].x,Math.min(60,j*.6)]})}function Sh(e={}){let{length:t=120,height:n=60,thickness:r=8,ruin:i=.5,seed:a=1}=e,o=t,s=Math.max(n,56),c=r/2,l=Math.max(.2*s,15),u=new Et(a*733+5),d=new dt(a*59+6),f=new xm,p=new xm,m=new xm,h=J(s/18,2.4,3.6),g=Math.round(s/h),_=h*1.7,v=.93,y=Math.max(1,Math.round(e.openings??2));for(;y>1&&o/y<52;)y--;let b=[];for(let e=0;e<y;e++){let t=J(s*u.range(.66,.78),46,s-8),n=J(o/y*u.range(.3,.34),17.5,Math.min(30,t*.55)),r=Math.min(n,t*.5);b.push({x:-o/2+(e+.5)*o/y+u.range(-.04,.04)*o/y,R:n,rise:r,spring:t-r,crown:t})}let x=i>.35?{x:u.range(-.35,.35)*o,w:o*u.range(.06,.12)*(.6+i)}:null,S=e=>{let t=s*(1-i*(.12+.62*(.5+.5*d.noise2(e*.018+3,1.1))**1.6)-i*.14*d.noise2(e*.07,7.7));x&&(t=Math.min(t,s*(.12+.9*Math.min(1,Math.abs(e-x.x)/x.w)**1.5)));for(let n of b)Math.abs(e-n.x)<n.R+7&&(t=Math.max(t,n.crown+7.5+(i<.75?0:-3)));return t*Math.max(0,1-(Math.abs(e)/(o/2))**8)**.3},C=(e,t,n=0)=>$m(v*(.88+.12*Z(Math.floor(e/_+(n&1)*.5),n,7,a)),Z(Math.floor(e/_),n,9,a)-.5),w=2.6,T=(e,t)=>{let n=(t&1)*.5,r=[],i=null;for(let s=Math.floor(-o/2/_)-1;s*_<o/2+_;s++){let c=(s-n)*_,l=S(c+_/2)+(Z(s,t,3,a)-.5)*h*1.2>e&&c+_/2>-o/2&&c+_/2<o/2;l&&i===null&&(i=c),!l&&i!==null&&(r.push(i,c),i=null)}i!==null&&r.push(i,o/2);let s=[];for(let t of b)if(e<t.spring)s.push(t.x-t.R,t.x+t.R);else{let n=w*.5,r=(e-t.spring)/(t.rise+n);if(r<1){let e=(t.R+n)*Math.sqrt(1-r*r);s.push(t.x-e,t.x+e)}}let c=[];for(let e=0;e<r.length;e+=2){let t=_h(r[e],r[e+1],s);for(let e of t)c.push(e)}return c},E=[];for(let e=0;e<=g;e++)E.push(e*h);let D=vh(f,E,-c,c,T,(e,t,n)=>C(e,t,n),7),O=T(h*.5,0);for(let e=0;e<O.length;e+=2){let t=O[e]-.8,n=O[e+1]+.8,r=$m(v*.86);rh(f,[[t,-l,-c-1.6],[n,-l,-c-1.6],[n,-l,c+1.6],[t,-l,c+1.6],[t,h*.9,-c-1.2],[n,h*.9,-c-1.2],[n,h*.9,c+1.2],[t,h*.9,c+1.2]],Qm(r,.85),r,8)}for(let e of b){bh(f,e.x,e.spring,e.R,e.rise,c,{tA:w,tB:3.7,pitch:2.4,proud:.45,keyExtra:1.2,seed:a+Math.round(e.x),base:v,skip:(e,t)=>t+2>S(e)});for(let t of[-1,1])for(let n=0;n*h<e.spring-.1;n++){let r=n&1?1.5:2.4;ih(f,e.x+t*(e.R+r/2-.02),(n+.5)*h,0,r/2,h/2-.06,c+.4,C(e.x+t*50,0,n+3),{foot:.9})}}let k=Math.round(g*.6)*h;for(let e=-o/2+o/(2*Math.round(o/30));e<o/2;e+=o/Math.round(o/30)){if(b.some(t=>Math.abs(e-t.x)<t.R+5))continue;let t=Math.min(S(e)-2,s*.74);if(!(t<8))for(let n of[-1,1]){let r=$m(v*.9);if(rh(f,[[e-3.4,-l,n*c],[e+3.4,-l,n*c],[e+3.4,-l,n*(c+5)],[e-3.4,-l,n*(c+5)],[e-2.4,t,n*c],[e+2.4,t,n*c],[e+2.4,t,n*(c+1.4)],[e-2.4,t,n*(c+1.4)]],Qm(r,.82),r,8),ih(f,e,t+.6,n*(c+.9),2.9,.6,1.3,Qm(r,1.05)),t>k+4){let r=n*(c+1.5+3.6*(1-(k+2)/(t+l)));ih(m,e,k+2,r,.35,1.6,.12,Zm,{foot:.7})}}}for(let e of[-1,1]){for(let t=-o/2;t<o/2;t+=_){if(S(t+_/2)<k+h*1.6||S(t)<k+h||S(t+_)<k+h||!yh(D[Math.round(k/h)]||[],t+_/2,_*.5))continue;ih(f,t+_/2,k+.2,e*(c+.35),_/2,.9,.4,Qm(C(t,0,21),1.05),{foot:.7});let n=e*(c+.8);ih(m,t+_/2,k+.25,n,_/2,.22,.04,Zm,{foot:1})}for(let t=0;t<o*s/260;t++){let t=u.int(1,g-2),n=(t+.5)*h,r=(Math.floor(u.range(-o/2,o/2)/_)+(t&1)*.5)*_+_/2;yh(D[t],r,_*.55)&&yh(D[t+1]||[],r,_*.5)&&ih(f,r,n,e*(c+.1),_/2-.1,h/2-.08,u.range(.18,.4),Qm(C(r,n,t),u.range(.96,1.08)),{foot:.9})}}for(let e=0;e<6+i*14;e++){let e=u.range(-o/2+4,o/2-4),t=Math.floor((S(e)-.3*h)/h);t<1||!yh(D[t-1]||[],e,1.5)||uh(f,e,t*h+h*.42,u.range(-c*.5,c*.5),_*u.range(.3,.5),h*.42,c*u.range(.4,.8),u.range(-.08,.08),u.range(-.5,.5),u.range(-.2,.2),$m(v*u.range(.78,.94)))}return Cm({stone:f.build(28,hh(d,0,s)),metal:p.build(28,gh(d)),"glow:deco":m.build(20)},{openings:b.map(e=>({shape:`rect`,x:e.x,y:(e.spring+.55*e.rise)/2,rx:.83*e.R,ry:(e.spring+.55*e.rise)/2,halfWidth:e.R,spring:e.spring,crown:e.crown})),bury:l,top:s,fly:[b[0].x,22]})}function Ch(e={}){let{radius:t=60,tube:n=9,ruin:r=.2,seed:i=1}=e,a=t,o=n,s=n*.82,c=new Et(i*1223+3),l=new dt(i*67+2),u=new xm,d=new xm,f=new xm,p=[[-o,-s*.55],[-o*.72,-s],[o*.55,-s],[o,-s*.6],[o,s*.6],[o*.55,s],[-o*.72,s],[-o,s*.55],[-o,s*.24],[-o*.78,s*.24],[-o*.78,-s*.24],[-o,-s*.24]],m=ph(p),h=Math.max(16,Math.round(Xm*a/(o*1.35)/2)*2),g=Xm/h,_=.93,v=new Set,y=Math.round(r*h*.42),b=Math.round(h*c.range(.08,.3));for(let e=0;e<y;e++)v.add((b+e)%h);if(r>.55){let e=Math.round(h*c.range(.34,.44));for(let t=0;t<Math.round(r*2.5);t++)v.add((e+t)%h)}for(let e=0;e<h;e++){let t=(e+.5)*g;Math.sin(t)<-.45&&v.delete(e)}let x=[];for(let e=0;e<h;e++){if(v.has(e))continue;let t=e*g,n=t+g,r=!(e&1),l=r?1:.92,y=$m(_*(.86+.14*Z(e,1,0,i)),Z(e,2,0,i)-.5),b=p.map((e,t)=>t>=8?Qm(y,.5):e[0]<0?Qm(y,.8):y),S=v.has((e+h-1)%h),C=v.has((e+1)%h);if(S||C){for(let e of[0,1]){let r=e?[[0,-s],[o*.55,-s],[o,-s*.6],[o,s*.6],[o*.55,s],[0,s]]:[[-o,-s*.55],[-o*.72,-s],[0,-s],[0,s],[-o*.72,s],[-o,s*.55]],i=c.range(.25,.95),d=S?n-(n-t)*i:t,f=C?t+(n-t)*i:n,p=Qm(y,e?1:.85),m=mh(r,a,d,l);for(let e=1;e<=2;e++){let t=mh(r,a,K(d,f,e/2),l);fh(u,m,t,p,p,e===1,e===2),m=t}}continue}x.push(e);let w=mh(p,a,t,l);for(let e=1;e<=3;e++){let r=mh(p,a,K(t,n,e/3),l);fh(u,w,r,b,b,e===1,e===3,m),w=r}let T=(t+n)/2,E=Math.cos(T),D=Math.sin(T),O=(e,t,n)=>[E*e-D*t,D*e+E*t,n];if(r&&e%4==0){let e=a*g*.3,t=a+o*.9,n=a+o*1.42,r=Qm(y,1.04);rh(u,[O(t,-e,-s*.5),O(t,e,-s*.5),O(t,e,s*.5),O(t,-e,s*.5),O(n,-e*.7,-s*.36),O(n,e*.7,-s*.36),O(n,e*.7,s*.36),O(n,-e*.7,s*.36)],Qm(r,.8),r)}for(let e of[-1,1])if(r){let r=[[o*.12,0],[o*.34,0],[o*.34,.22],[o*.12,.22]].map(t=>[t[0],e*(s*l+t[1]-.02)]),i=t+g*.08,c=n-g*.08,u=eh(.8,.2);fh(d,mh(r,a,i,1,0,0,1),mh(r,a,(i+c)/2,1,0,0,1),u,u,!0,!1),fh(d,mh(r,a,(i+c)/2,1,0,0,1),mh(r,a,c,1,0,0,1),u,u,!1,!0)}else{let t=e*(s*l+.06),n=a-o*.42,r=a-o*.2,i=a*g*.22,c=[O(n,-i,t),O(n,i,t),O(r,i*.6,t),O(r,-i*.6,t)];e>0?f.quad(c[0],c[1],c[2],c[3],Qm(Zm,.85)):f.quad(c[3],c[2],c[1],c[0],Qm(Zm,.85))}}for(let e of x){if((v.has((e+h-2)%h)||v.has((e+2)%h))&&r>0)continue;let t=e&1?.92:1,n=a-o*.78*t-.08,i=s*.2*t,c=e*g,l=c+g;for(let e=0;e<3;e++){let t=K(c,l,e/3),r=K(c,l,(e+1)/3);f.quad([Math.cos(t)*n,Math.sin(t)*n,-i],[Math.cos(t)*n,Math.sin(t)*n,i],[Math.cos(r)*n,Math.sin(r)*n,i],[Math.cos(r)*n,Math.sin(r)*n,-i],Zm)}}let S=p.slice(0,8).map(e=>[e[0]*1.07,e[1]*1.09]);for(let e=0;e<h;e+=4){if(v.has(e)||v.has((e+h-1)%h))continue;let t=e*g,n=.9/a,r=eh(.74,.3);fh(d,mh(S,a,t-n,1),mh(S,a,t+n,1),r,r,!0,!0)}let C=-1.9*a,w=-.38*a,T=a+o*.98,E=a/60,D=new Fh,O=new Fh,k=new Fh,A=Math.max(8,Math.round((w-C)/J(a*.105,4.5,7.5))),j=(w-C)/A,M=e=>e<.24?0:e<.46?1:e<.7?2:3;for(let e=0;e<A;e++){let t=C+e*j,n=t+j,r=M((e+.5)/A),o=e===A-1||M((e+1.5)/A)!==r,c=a*[1.64,1.52,1.4,1.3][r]+(o?.6*E:0),l=s*[2.3,1.9,1.5,1.18][r]+(o?.6*E:0),u=$m(_*(.84+.1*Z(e,21,0,i))*(o?1.06:1),Z(e,22,0,i)-.5),d={b:.45*E,col:u,sub:10*E,g0:.9};if(n<=-T+.01)D.box(0,(t+n)/2,0,c,j/2,l,d);else{t<-T&&D.box(0,(t-T)/2,0,c,(-T-t)/2,l,d);let e=Math.max(t,-T),r=Math.sqrt(Math.max(0,T*T-n*n))-.7*E;for(let t of[-1,1])D.box(t*(r+c)/2,(e+n)/2,0,(c-r)/2,(n-e)/2,l,d)}if(o)for(let e of[-1,1])for(let r of[-1,1]){let i=e*(l+.08*E),o=n>-T?Math.sqrt(Math.max(0,T*T-n*n))+2*E:.1*a,s=t+j*.32;c-3*E>o&&k.quadH([r*o,s,i],[r*(c-3*E),s,i],[r*(c-3*E),s+.36*E,i],[r*o,s+.36*E,i],[0,0,e],$(Vh,.85))}}for(let e of[-1,1]){let t=Math.sqrt(T*T-w*w),n=1.3*a;D.box(e*(t+n)/2+e*.01*a,w+.025*a,0,(n-t)/2*.8,.025*a,+s,{b:.35*E,col:$m(_*.97),g0:.95}),O.box(e*(t+.01*a),w+.04*a,0,.07*a,.085*a,s*1.3,{b:.4*E,cv:.5*E,col:.55,g0:.8}),O.prism(Ph(.035*a,.035*a,.01*a,e*(t+n)/2,0),w+.05*a,w+.3*a,{taper:.3,col:.6,cap0:!1}),k.revolve([[0,w+.32*a],[.02*a,w+.35*a],[0,w+.4*a]],4,{cx:e*(t+n)/2,col:Vh});for(let n of[-1,1])k.quadH([e*(t+.01*a)-.035*a,w+0*a,n*(s*1.3+.06)],[e*(t+.01*a)+.035*a,w+0*a,n*(s*1.3+.06)],[e*(t+.01*a)+.02*a,w+.09*a,n*(s*1.3+.06)],[e*(t+.01*a)-.02*a,w+.09*a,n*(s*1.3+.06)],[0,0,n],Vh)}return Cm({stone:[u.build(30,hh(l,C+.4*a,a)),D.build(hh(l,C+.45*a,1.6*a))],metal:[d.build(30,gh(l)),O.build(Gh(l,{rust:.1}))],"glow:deco":[f.build(20),k.build(null,!0)]},{openings:[{shape:`ellipse`,x:0,y:0,rx:a-o,ry:a-o}],clearRadius:a-o,footY:C,groundRange:[-1.6*a,-1.15*a],groundY:-1.25*a,fly:[0,0]})}function wh(e={}){let{radius:t=26,seed:n=1}=e,r=t,i=r*.07,a=i*.5,o=i*.78,s=J(Math.round(e.fins??4),3,4),c=new dt(n*71+1),l=new xm,u=new xm,d=[[-a,-o*.5],[-a*.35,-o],[a*.45,-o],[a,-o*.3],[a,o*.3],[a*.45,o],[-a*.35,o],[-a,o*.5]],f=.105,p=s===4?Q/4:Q/2,m=e=>eh(e,-.3);for(let e=0;e<s;e++){let t=p+e*Xm/s,n=t+f,c=t+Xm/s-f,h=Math.round((c-n)/.05),g=null;for(let e=0;e<=h;e++){let t=e/h,i=K(n,c,t),a=Math.min(t,1-t)*(c-n),o=mh(d,r,i,.42+.58*q(0,.09,a)),s=.82+.1*(Math.floor(t*6)&1),u=d.map(e=>e[0]<0?m(s*.75):m(s));g&&fh(l,g,o,u,u,e===1,e===h),g=o}for(let e=0;e<h;e++){let t=K(n,c,e/h),i=K(n,c,(e+1)/h),s=r-a-.06,l=o*.36;Math.min(e,h-1-e)<1||u.quad([Math.cos(t)*s,Math.sin(t)*s,-l],[Math.cos(t)*s,Math.sin(t)*s,l],[Math.cos(i)*s,Math.sin(i)*s,l],[Math.cos(i)*s,Math.sin(i)*s,-l],Zm)}let _=[[0,-o*.13],[0,o*.13],[1,o*.05],[1,-o*.05]],v=null;for(let e=0;e<=12;e++){let t=e/12,o=K(n+.12,c-.12,t),s=i*(.35+.75*Math.sin(t*Q)**.6),u=Math.cos(o),d=Math.sin(o),f=_.map(e=>[u*(r+a*.9+e[0]*s),d*(r+a*.9+e[0]*s),e[1]]);v&&fh(l,v,f,m(.7),m(.7),e===1,e===12),v=f}for(let e of[.25,.5,.75]){let t=K(n,c,e),s=Math.cos(t),u=Math.sin(t),d=(e,t,n)=>[s*e-u*t,u*e+s*t,n],f=i*.42;rh(l,[d(r-a*1.12,-f,-o*1.12),d(r-a*1.12,f,-o*1.12),d(r-a*1.12,f,o*1.12),d(r-a*1.12,-f,o*1.12),d(r+a*1.12,-f,-o*1.12),d(r+a*1.12,f,-o*1.12),d(r+a*1.12,f,o*1.12),d(r+a*1.12,-f,o*1.12)],m(.62),m(.72))}let y=Math.cos(t),b=Math.sin(t),x=(e,t,n)=>[y*e-b*t,b*e+y*t,n],S=r*.085,C=r*.06,w=o*1.5,T=[[-C,-w*.6],[-C*.5,-w],[C*.6,-w],[C,-w*.5],[C,w*.5],[C*.6,w],[-C*.5,w],[-C,w*.6]],E=(e,t)=>T.map(n=>x(r+n[0]*t,e,n[1]*t));fh(l,E(-S,.8),E(-S*.6,1),m(.66),m(.8),!0,!1),fh(l,E(-S*.6,1),E(S*.6,1),m(.8),m(.8)),fh(l,E(S*.6,1),E(S,.8),m(.8),m(.66),!1,!0);let D=[[r+C*.6,-S*1.15],[r+r*.14,-S*.85],[r+r*.38,-S*.12],[r+r*.38,S*.12],[r+r*.14,S*.85],[r+C*.6,S*1.15]],O=i*.34;D.map(e=>x(e[0],e[1]*.8,0));for(let e of[-1,1]){let t=D.map(e=>x(e[0],e[1],0)),n=D.map(t=>x(K(t[0],r+r*.2,.12),t[1]*.72,e*O));fh(l,t,n,m(.62),m(.84));for(let t=1;t<n.length-1;t++)e>0?l.tri(n[0],n[t],n[t+1],m(.84)):l.tri(n[0],n[t+1],n[t],m(.84));for(let t=0;t<3;t++){let n=r+r*(.115+.075*t),i=S*(.62-.17*t),a=e*(O+.05),o=r*.022,s=r*.035,c=Qm(Zm,1-.12*t),l=[x(n-s,0,a),x(n-s+o,0,a),x(n+o,i,a),x(n,i,a)],d=[x(n-s,0,a),x(n,-i,a),x(n+o,-i,a),x(n-s+o,0,a)];e>0?(u.quad(l[0],l[1],l[2],l[3],c),u.quad(d[0],d[1],d[2],d[3],c)):(u.quad(l[3],l[2],l[1],l[0],c),u.quad(d[3],d[2],d[1],d[0],c))}}let k=r*.03,A=r-C*.9,j=r-C-r*.075,M=[];for(let e=0;e<6;e++){let t=e*Q/3;M.push(x(A,Math.cos(t)*k,Math.sin(t)*k))}let N=x(j,0,0);for(let e=0;e<6;e++)u.tri(M[e],N,M[(e+1)%6],Qm(Zm,.8),Qm(Zm,1.25),Qm(Zm,.8));for(let e of[-1,1]){let t=e*(w+.04),n=[x(r-C*.3,-S*.45,t),x(r-C*.3,S*.45,t),x(r+C*.3,S*.45,t),x(r+C*.3,-S*.45,t)];e>0?u.quad(n[0],n[1],n[2],n[3],Zm):u.quad(n[3],n[2],n[1],n[0],Zm)}}return Cm({metal:l.build(38,gh(c)),"glow:deco":u.build(20)},{openings:[{shape:`ellipse`,x:0,y:0,rx:r-a*1.15,ry:r-a*1.15}],clearRadius:r-a*1.15,outerRadius:r*1.38,groundY:-1.6*r,fly:[0,0]})}function Th(e={}){let{height:t=140,seed:n=1}=e,r=t,i=Math.max(.2*r,15),a=new Et(n*451+3),o=new dt(n*73+3),s=new xm,c=new xm,l=new xm,u=new Fh,d=new Fh,f=new Fh,p=a.range(0,Xm),m=.92,h=(e,t,n,r=p)=>{let i=[];for(let a=0;a<e;a++){let o=r+a*Xm/e;i.push([Math.cos(o)*t,n,Math.sin(o)*t])}return i},g=[[.085,-i,.02],[.066,.02,.045],[.05,.045,.07]];for(let[e,t,n]of g){let i=$m(m*a.range(.86,.96));fh(s,h(6,e*r*1.06,t<0?t:t*r),h(6,e*r,n*r),Qm(i,.8),i,!1,!0)}let _=e=>r*.03*(1-.62*e/r)+.6,v=.05*r,y=.9*r;for(let e=0;e<3;e++){let t=p+e*Xm/3+Q/6,n=Math.cos(t),a=Math.sin(t);for(let t=0;t<9;t++){let r=K(v,y,t/9),i=K(v,y,(t+1)/9),o=eh(.7+.14*(t+e&1),-.2),s=e=>{let t=_(e),r=t*.5,i=.35+t*.12;return[[n*(t-i)-a*r,e,a*(t-i)+n*r],[n*(t+i*1.6)-a*r*.25,e,a*(t+i*1.6)+n*r*.25],[n*(t+i*1.6)+a*r*.25,e,a*(t+i*1.6)-n*r*.25],[n*(t-i)+a*r,e,a*(t-i)-n*r]]};fh(c,s(r),s(i),Qm(o,.85),o,t===0,t===8)}let o=r*.075,s=eh(.62,.2),l=_(v)+.5;rh(c,[[n*l-a*.5,v,a*l+n*.5],[n*o-a*.5,v,a*o+n*.5],[n*o+a*.5,v,a*o-n*.5],[n*l+a*.5,v,a*l-n*.5],[n*l-a*.35,.26*r,a*l+n*.35],[n*(l+.8)-a*.35,.26*r,a*(l+.8)+n*.35],[n*(l+.8)+a*.35,.26*r,a*(l+.8)-n*.35],[n*l+a*.35,.26*r,a*l-n*.35]],Qm(s,.8),s);let h=r*.2,g=_(.4*r)+.2,b=Math.max(1.8,r*.016),x=$m(m*(.88+.06*e),.2),S=[[h+.02*r,-i],[h+.02*r,.02*r],[g+.012*r,.46*r],[g,.46*r],[g,.35*r],[h-.03*r,.05*r],[h-.03*r,-i]];u.at(Ih().makeRotationY(-t).multiply(zh(Q/2)),()=>u.prism(S.map(([e,t])=>[e,-t]),-b/2,b/2,{b:.3,col:x,g0:1,top:.94,bot:.94,sub:9})),u.at(Ih().makeRotationY(-t),()=>{u.box(h-.005*r,-i/2+.012*r,0,.04*r,i/2+.012*r,b*1.6,{b1:.4,cv:.4,col:$(x,.95),cap0:!1}),u.box(g+.004*r,.47*r,0,.014*r,.012*r,b*.8,{b:.25,col:$(x,1.05)}),d.box(g+.02*r,.405*r,0,.012*r,.05*r,b*.62,{b:.2,col:.55})}),d.cyl([h*.55*n,.24*r,h*.55*a],[n*(_(.66*r)+.3),.66*r,a*(_(.66*r)+.3)],Math.max(.3,r*.0028),6,{col:.5});{let e=(e,t,r)=>[n*e-a*r,t,a*e+n*r],t=b/2+.06;for(let i of[-1,1])f.quadH(e(K(h,g,.25),K(.03*r,.4*r,.25),i*t),e(K(h,g,.25)+.5,K(.03*r,.4*r,.25),i*t),e(K(h,g,.8)+.5,K(.03*r,.4*r,.8),i*t),e(K(h,g,.8),K(.03*r,.4*r,.8),i*t),[-a*i,0,n*i],$(Vh,.8))}}fh(l,h(6,.75,v+1),h(6,.5,y),Qm(Zm,.75),Zm,!1,!1);for(let e=1;e<=6;e++){let t=K(v,y,e/6.4),n=_(t)+1.1,r=eh(.8,-.1);fh(c,h(6,n,t-.7),h(6,n,t+.7),Qm(r,.8),r,!0,!0),fh(l,h(6,n+.05,t-1.05),h(6,n+.05,t-.78),Zm,Zm)}let b=.9*r,x=r*.055,S=[[-.5,-.45],[.5,-.45],[.5,.45],[-.5,.45]],C=null;for(let e=0;e<=18;e++){let t=p+e*Xm/18,n=S.map(e=>[Math.cos(t)*(x+e[0]),b+e[1],Math.sin(t)*(x+e[0])]);C&&fh(c,C,n,eh(.8),eh(.8)),C=n}for(let e=0;e<18;e++){let t=p+e*Xm/18,n=t+Xm/18,r=x-.56;l.quad([Math.cos(t)*r,b-.3,Math.sin(t)*r],[Math.cos(n)*r,b-.3,Math.sin(n)*r],[Math.cos(n)*r,b+.3,Math.sin(n)*r],[Math.cos(t)*r,b+.3,Math.sin(t)*r],Zm)}for(let e=0;e<3;e++){let t=p+e*Xm/3+Q/6;dh(c,[Math.cos(t)*1.2,b-3.5,Math.sin(t)*1.2],[Math.cos(t)*x,b,Math.sin(t)*x],.6,.6,eh(.7))}fh(c,h(6,1.5,b-1),h(6,.28,r),eh(.72),eh(.9),!0,!0);for(let e=0;e<3;e++){let t=K(b+2,r-3,e/2.6),n=x*(.75-.2*e),i=p+e*1.05;dh(c,[-Math.cos(i)*n,t,-Math.sin(i)*n],[Math.cos(i)*n,t,Math.sin(i)*n],.4,.4,eh(.75));for(let e of[-1,1])ih(l,e*Math.cos(i)*n,t,e*Math.sin(i)*n,.36,.36,.36,Zm,{foot:1})}let w=h(4,.9,r+.6),T=[0,r+2.4,0],E=[0,r-1.2,0];for(let e=0;e<4;e++)l.tri(w[e],T,w[(e+1)%4],Zm,Qm(Zm,1.3),Zm),l.tri(w[(e+1)%4],E,w[e],Zm);return Cm({stone:[s.build(28,hh(o,0,r)),u.build(hh(o,0,r))],metal:[c.build(30,gh(o)),d.build(Gh(o,{rust:.08}))],"glow:deco":[l.build(20),f.build(null,!0)]},{openings:[],bury:i,footprint:r*.23,top:r+2.4,fly:[r*.3,r*.45]})}function Eh(e={}){let{span:t=240,sag:n=40,link:r=6,seed:i=1,danglers:a=2}=e,o=t,s=r,c=s*.17,l=s*.62,u=new Et(i*677+1),d=new dt(i*79+5),f=new xm,p=new xm,m=[],h=(l-c)/2,g=(s-l)/2,_=o/s>55?4:6;for(let e=0;e<=_;e++){let t=-Q/2+Q*e/_;m.push([g+Math.cos(t)*h,Math.sin(t)*h])}for(let e=0;e<=_;e++){let t=Q/2+Q*e/_;m.push([-g+Math.cos(t)*h,Math.sin(t)*h])}let v=(e,t,n,r,i,a=1)=>{let o=m.length,s=null,l=null;for(let u=0;u<=o;u++){let d=m[u%o],f=m[(u+1)%o],h=m[(u+o-1)%o],g=f[0]-h[0],_=f[1]-h[1],v=Math.hypot(g,_);g/=v,_/=v;let y=[];for(let i=0;i<6;i++){let o=i*Q/3,s=Math.cos(o)*c*.5*a,l=Math.sin(o)*c*.5*a,u=d[0]*a+-_*s,f=d[1]*a+g*s;y.push([e[0]+t[0]*u+n[0]*f+r[0]*l,e[1]+t[1]*u+n[1]*f+r[1]*l,e[2]+t[2]*u+n[2]*f+r[2]*l])}u===0&&(s=y);let b=u===o?s:y;if(l)for(let e=0;e<6;e++){let t=(e+1)%6;p.quad(l[e],l[t],b[t],b[e],i)}l=b}},y=e=>-n*(1-(2*e/o)**2),b=s-2*c*1.02,x=[],S=-o/2+s*.2,C=S,w=y(S);for(x.push([C,w]);S<o/2;){S+=.05;let e=y(S);Math.hypot(S-C,e-w)>=b&&(C=S,w=e,x.push([C,w]))}let T=e=>eh(.62+.26*Z(e,5,0,i),Z(e,6,0,i)*.8),E=new Set;for(let e=0;e<a;e++)E.add(u.int(Math.round(x.length*.2),Math.round(x.length*.8)));for(let e=0;e<x.length;e++){let t=x[Math.max(0,e-1)],n=x[Math.min(x.length-1,e+1)],r=n[0]-t[0],a=n[1]-t[1],o=Math.hypot(r,a);r/=o,a/=o;let c=[r,a,0],l=[-a,r,0],d=[0,0,1],f=(Z(e,7,0,i)-.5)*.24,m=Math.cos(f),h=Math.sin(f),g=e&1?d:l,_=e&1?[a,-r,0]:d,y=[g[0]*m+_[0]*h,g[1]*m+_[1]*h,g[2]*m+_[2]*h],S=[_[0]*m-g[0]*h,_[1]*m-g[1]*h,_[2]*m-g[2]*h];if(v([x[e][0],x[e][1],0],c,y,S,T(e)),E.has(e)){let t=u.int(3,7),n=x[e][1]-b*.9;for(let r=0;r<t;r++,n-=b*.93){let t=r&1?0:Q/2+u.range(-.2,.2);v([x[e][0],n,0],[0,-1,0],[Math.cos(t),0,Math.sin(t)],[-Math.sin(t),0,Math.cos(t)],T(e*31+r),.86)}uh(p,x[e][0],n-s*.1,0,s*.3,s*.42,s*.3,u.range(-.1,.1),u.range(0,Q),u.range(-.1,.1),eh(.55,.6))}}let D=J(.055*o,9,20),O=Math.max(18,.14*o),k=new Fh,A=new Fh,j=new Fh,M=D/12;for(let e of[-1,1]){let t=Ih().makeScale(e,1,1);k.push(t),A.push(t),j.push(t);let n=o/2+s*.5,r=n+.42*D,a=r+O,c=(t,n=1)=>$m(.92*n*(.86+.1*Z(t,e+2,40,i)),Z(t,e+2,41,i)-.5);k.at(Lh(-Q/2),()=>{k.prism(Ph(D*.62,D*.56,D*.16),n,r+.5*D,{b0:.5*M,col:c(0,1.03),g0:1}),k.prism(Ph(D*1.13,D*.98,D*.14),r,r+.3*D,{b:.45*M,col:c(1,1.05),g0:1}),k.prism(Ph(D,D*.85,D*.1),r+.3*D,a,{col:c(2),sub:8,g0:1,cap0:!1})});for(let e=0;e<3;e++){let t=r+.3*D+(e+1)*.3*D,n=D*.85*(1-.13*(e+1));if(t>a-3)break;k.box((t+a)/2,-D-(e+.5)*.42*D,0,(a-t)/2,.21*D,n,{b:.35*M,col:c(3+e,.96),g0:.8})}for(let e=0;e<2;e++){let t=r+.3*D+(e+1)*.36*D,n=D*.85*(1-.18*(e+1));if(t>a-3)break;k.box((t+a)/2,D+(e+.5)*.3*D,0,(a-t)/2,.15*D,n,{b:.3*M,col:c(6+e,1.04)})}A.at(Lh(-Q/2),()=>{A.prism(Ph(D*.47,D*.42,D*.13),n-.3*M,n+.05,{b0:.1*M,col:.5,g0:1})});for(let[e,t]of[[-1,-1],[1,-1],[1,1],[-1,1]])A.cyl([n-.6*M,e*D*.33,t*D*.29],[n,e*D*.33,t*D*.29],D*.07,6,{col:.68});for(let e=0;e<8;e++){let t=(e+.5)*Q/4,n=D*.74,i=D*.92,a=.06*D,o=Math.cos(t),s=Math.sin(t),c=r-.06;Math.abs(s)*i>D*.9||j.quadH([c,o*n-s*a,s*n*.86+o*a],[c,o*n+s*a,s*n*.86-o*a],[c,o*i+s*a,s*i*.86-o*a],[c,o*i-s*a,s*i*.86+o*a],[-1,0,0],$(Vh,.85))}for(let e of[-1,1]){let t=e*(D*.85+.02),n=r+.6*D,i=Math.min(a-2,o/2+O*.9);A.box((n+i)/2,0,e*D*.85,(i-n)/2,.09*D,.22*M,{col:.5}),j.quadH([n+.3,-.03*D,t+e*.26*M],[i-.3,-.03*D,t+e*.26*M],[i-.3,.03*D,t+e*.26*M],[n+.3,.03*D,t+e*.26*M],[0,0,e],$(Vh,.8))}k.pop(),A.pop(),j.pop(),v([e*(o/2+s*.35),0,0],[1,0,0],[0,0,1],[0,-1,0],eh(.6,.5),1.6)}let N=D*2.3;return Cm({stone:[f.build(28,hh(d,-N,N*2)),k.build(hh(d,-N*1.2,N*2.4))],metal:[p.build(62,gh(d)),A.build(Gh(d,{rust:.2}))],"glow:deco":j.build(null,!0)},{openings:[],sag:n,lowest:-n-l,links:x.length,extentX:o/2+s*.5+.42*D+O,anchorHalf:[D*1.13,D*.98],band:{yMin:-n-l*.6,yMax:l*.6},groundY:-n-90,fly:[0,-n-28]})}var Dh=new U,Oh=(e,t=1.7)=>(Dh.set(e??1630463),[Dh.r*t+.06,Dh.g*t+.06,Dh.b*t+.06]),$=(e,t)=>typeof e==`number`?e*t:[e[0]*t,e[1]*t,e[2]*t],kh=(e,t)=>Math.abs(e[0]-t[0])+Math.abs(e[1]-t[1])+Math.abs(e[2]-t[2])<1e-6,Ah=e=>{let t=0;for(let n=0,r=e.length;n<r;n++){let i=e[(n+1)%r];t+=e[n][0]*i[1]-i[0]*e[n][1]}return t/2};function jh(e,t){let n=e.length,r=Ah(e)>0?1:-1,i=[];for(let a=0;a<n;a++){let o=e[(a+n-1)%n],s=e[a],c=e[(a+1)%n],l=s[0]-o[0],u=s[1]-o[1],d=c[0]-s[0],f=c[1]-s[1],p=Math.hypot(l,u)||1,m=Math.hypot(d,f)||1;l/=p,u/=p,d/=m,f/=m;let h=-u*r,g=l*r,_=-f*r,v=d*r,y=t/Math.max(.35,1+h*_+g*v);i.push([s[0]+(h+_)*y,s[1]+(g+v)*y])}return i}function Mh(e,t){let n=[];for(let r=0,i=e.length;r<i;r++){let a=e[r],o=e[(r+1)%i],s=Math.max(1,Math.ceil(Math.hypot(o[0]-a[0],o[1]-a[1])/t));for(let e=0;e<s;e++)n.push([a[0]+(o[0]-a[0])*e/s,a[1]+(o[1]-a[1])*e/s])}return n}var Nh=(e,t,n=0,r=t)=>{let i=[];for(let a=0;a<e;a++){let o=n+a*Xm/e;i.push([Math.cos(o)*t,-Math.sin(o)*r])}return i},Ph=(e,t,n=0,r=0,i=0)=>n>0?[[r+e,i+t-n],[r+e,i-t+n],[r+e-n,i-t],[r-e+n,i-t],[r-e,i-t+n],[r-e,i+t-n],[r-e+n,i+t],[r+e-n,i+t]]:[[r+e,i+t],[r+e,i-t],[r-e,i-t],[r-e,i+t]],Fh=class{constructor(){this.p=[],this.n=[],this.c=[],this.ix=[],this.nv=0,this.e=null,this.flip=!1,this.st=[]}get tris(){return this.ix.length/3}push(e){this.st.push(this.e,this.flip);let t=this.e?new z().fromArray(this.e).multiply(e):e;return this.e=Array.from(t.elements),this.flip=t.determinant()<0,this}pop(){return this.flip=this.st.pop(),this.e=this.st.pop(),this}at(e,t){return this.push(e),t(this),this.pop(),this}tp(e){let t=this.e;if(!t)return e;let n=e[0],r=e[1],i=e[2];return[t[0]*n+t[4]*r+t[8]*i+t[12],t[1]*n+t[5]*r+t[9]*i+t[13],t[2]*n+t[6]*r+t[10]*i+t[14]]}_v(e,t,n,r,i){return this.p.push(e[0],e[1],e[2]),this.n.push(t,n,r),typeof i==`number`?this.c.push(i,i,i):this.c.push(i[0],i[1],i[2]),this.nv++}quad(e,t,n,r,i=1,a=i,o=a,s=i){if(this.e&&(e=this.tp(e),t=this.tp(t),n=this.tp(n),r=this.tp(r)),this.flip){let e=t;t=r,r=e,e=a,a=s,s=e}let c=n[0]-e[0],l=n[1]-e[1],u=n[2]-e[2],d=r[0]-t[0],f=r[1]-t[1],p=r[2]-t[2],m=l*p-u*f,h=u*d-c*p,g=c*f-l*d,_=Math.hypot(m,h,g);if(_<1e-10)return;m/=_,h/=_,g/=_;let v=this._v(e,m,h,g,i);this._v(t,m,h,g,a),this._v(n,m,h,g,o),this._v(r,m,h,g,s),!kh(e,t)&&!kh(t,n)&&this.ix.push(v,v+1,v+2),!kh(n,r)&&!kh(r,e)&&this.ix.push(v,v+2,v+3)}quadH(e,t,n,r,i,a=1,o=a,s=o,c=a){let l=n[0]-e[0],u=n[1]-e[1],d=n[2]-e[2],f=r[0]-t[0],p=r[1]-t[1],m=r[2]-t[2];(u*m-d*p)*i[0]+(d*f-l*m)*i[1]+(l*p-u*f)*i[2]>=0?this.quad(e,t,n,r,a,o,s,c):this.quad(e,r,n,t,a,c,s,o)}tri(e,t,n,r=1,i=r,a=r){if(this.e&&(e=this.tp(e),t=this.tp(t),n=this.tp(n)),this.flip){let e=t;t=n,n=e,e=i,i=a,a=e}let o=t[0]-e[0],s=t[1]-e[1],c=t[2]-e[2],l=n[0]-e[0],u=n[1]-e[1],d=n[2]-e[2],f=s*d-c*u,p=c*l-o*d,m=o*u-s*l,h=Math.hypot(f,p,m);if(h<1e-10)return;f/=h,p/=h,m/=h;let g=this._v(e,f,p,m,r);this._v(t,f,p,m,i),this._v(n,f,p,m,a),this.ix.push(g,g+1,g+2)}poly(e,t=1,n=null){let r=e.length;if(r<3)return;let i=0,a=0,o=0;for(let t=0;t<r;t++){let n=e[t],s=e[(t+1)%r];i+=(n[1]-s[1])*(n[2]+s[2]),a+=(n[2]-s[2])*(n[0]+s[0]),o+=(n[0]-s[0])*(n[1]+s[1])}n&&i*n[0]+a*n[1]+o*n[2]<0&&(e=e.slice().reverse(),i=-i,a=-a,o=-o);let s=!0;for(let t=0;t<r&&s;t++){let n=e[t],c=e[(t+1)%r],l=e[(t+2)%r],u=c[0]-n[0],d=c[1]-n[1],f=c[2]-n[2],p=l[0]-c[0],m=l[1]-c[1],h=l[2]-c[2];(d*h-f*m)*i+(f*p-u*h)*a+(u*m-d*p)*o<-1e-7&&(s=!1)}if(s){for(let n=1;n<r-1;n++)this.tri(e[0],e[n],e[n+1],t);return}let c=Math.abs(i),l=Math.abs(a),u=Math.abs(o),d=e.map(e=>c>=l&&c>=u?new H(e[1],e[2]):l>=u?new H(e[2],e[0]):new H(e[0],e[1]));for(let n of wt.triangulateShape(d,[])){let r=e[n[0]],s=e[n[1]],c=e[n[2]],l=s[0]-r[0],u=s[1]-r[1],d=s[2]-r[2],f=c[0]-r[0],p=c[1]-r[1],m=c[2]-r[2];(u*m-d*p)*i+(d*f-l*m)*a+(l*p-u*f)*o>=0?this.tri(r,s,c,t):this.tri(r,c,s,t)}}grid(e,t={}){let n=e.length,r=e[0].length,i=t.closeU?r:r-1,a=t.closeV?n:n-1;if(i<1||a<1)return;let o=t.smoothU!==!1,s=t.smoothV!==!1,c=Math.cos((t.crease??38)*Q/180),l=!!t.inv!==this.flip,u=this.e?e.map(e=>e.map(e=>this.tp(e))):e,d=new Float32Array(i*a*3),f=new Float32Array(i*a*3);for(let e=0;e<a;e++)for(let t=0;t<i;t++){let a=u[e][t],o=u[e][(t+1)%r],s=u[(e+1)%n][(t+1)%r],c=u[(e+1)%n][t],p=s[0]-a[0],m=s[1]-a[1],h=s[2]-a[2],g=c[0]-o[0],_=c[1]-o[1],v=c[2]-o[2],y=m*v-h*_,b=h*g-p*v,x=p*_-m*g;l&&(y=-y,b=-b,x=-x);let S=Math.hypot(y,b,x),C=(e*i+t)*3;d[C]=y,d[C+1]=b,d[C+2]=x,S>1e-12&&(f[C]=y/S,f[C+1]=b/S,f[C+2]=x/S)}let p=typeof t.col==`function`?t.col:null,m=p?1:t.col??1,h=[[0,0],[0,1],[1,1],[1,0]];for(let e=0;e<a;e++)for(let g=0;g<i;g++){let _=(e*i+g)*3,v=f[_],y=f[_+1],b=f[_+2];if(v===0&&y===0&&b===0)continue;let x=this.nv,S=[];for(let l=0;l<4;l++){let x=h[l][0],C=h[l][1],w=e+x,T=g+C,E=d[_],D=d[_+1],O=d[_+2],k=!1,A=!1,j=C?g+1:g-1,M=x?e+1:e-1;if(t.closeU&&(j=(j+i)%i),t.closeV&&(M=(M+a)%a),o&&j>=0&&j<i){let t=(e*i+j)*3;f[t]*v+f[t+1]*y+f[t+2]*b>c&&(E+=d[t],D+=d[t+1],O+=d[t+2],k=!0)}if(s&&M>=0&&M<a){let e=(M*i+g)*3;f[e]*v+f[e+1]*y+f[e+2]*b>c&&(E+=d[e],D+=d[e+1],O+=d[e+2],A=!0)}if(k&&A){let e=(M*i+j)*3;f[e]*v+f[e+1]*y+f[e+2]*b>c&&(E+=d[e],D+=d[e+1],O+=d[e+2])}let N=Math.hypot(E,D,O)||1,P=u[w%n][T%r];S.push(P),this._v(P,E/N,D/N,O/N,p?p(w%n,T%r):m)}let C=x,w=x+1,T=x+2,E=x+3;l?(!kh(S[0],S[1])&&!kh(S[1],S[2])&&this.ix.push(C,T,w),!kh(S[2],S[3])&&!kh(S[3],S[0])&&this.ix.push(C,E,T)):(!kh(S[0],S[1])&&!kh(S[1],S[2])&&this.ix.push(C,w,T),!kh(S[2],S[3])&&!kh(S[3],S[0])&&this.ix.push(C,T,E))}}prism(e,t,n,r={}){let i=Ah(e)>0?e.slice().reverse():e;r.sub&&(i=Mh(i,r.sub));let a=Math.min(r.b0??r.b??0,(n-t)*.45),o=Math.min(r.b1??r.b??0,(n-t)*.45),s=r.taper??1,c=typeof s==`number`?s:s[0],l=typeof s==`number`?s:s[1],u=0,d=0;if(r.ctr)u=r.ctr[0],d=r.ctr[1];else for(let e of i)u+=e[0]/i.length,d+=e[1]/i.length;let f=r.col??.85,p=r.g0??.88,m=r.g1??1,h=r.shear||null,g=(e,r)=>{let a=(e-t)/(n-t),o=1+(c-1)*a,s=1+(l-1)*a,f=i.map(e=>[u+(e[0]-u)*o+(h?h[0]*a:0),d+(e[1]-d)*s+(h?h[1]*a:0)]);return r>0&&(f=jh(f,r)),f.map(t=>[t[0],e,t[1]])},_=[],v=[];a>0&&(_.push(g(t,a)),v.push(0));let y=t+a,b=n-o,x=r.sub?Math.max(1,Math.ceil((b-y)/r.sub)):1;for(let e=0;e<=x;e++){let r=K(y,b,e/x);_.push(g(r,0)),v.push((r-t)/(n-t))}o>0&&(_.push(g(n,o)),v.push(1)),this.grid(_,{closeU:!0,smoothU:!!r.smooth,smoothV:!0,crease:r.crease??30,col:e=>$(f,K(p,m,v[e]))}),r.cap1!==!1&&this.poly(_[_.length-1],$(f,r.top??1.05),[0,1,0]),r.cap0!==!1&&this.poly(_[0],$(f,r.bot??.6),[0,-1,0])}box(e,t,n,r,i,a,o={}){this.prism(Ph(r,a,o.cv??0,e,n),t-i,t+i,o)}along(e,t,n,r=null){let i=t[0]-e[0],a=t[1]-e[1],o=t[2]-e[2],s=Math.hypot(i,a,o)||1e-6;i/=s,a/=s,o/=s;let c=r||(Math.abs(a)<.95?[0,1,0]:[1,0,0]),l=a*c[2]-o*c[1],u=o*c[0]-i*c[2],d=i*c[1]-a*c[0],f=Math.hypot(l,u,d);f<1e-5&&(c=[0,0,1],l=a*c[2]-o*c[1],u=o*c[0]-i*c[2],d=i*c[1]-a*c[0],f=Math.hypot(l,u,d)||1),l/=f,u/=f,d/=f;let p=u*o-d*a,m=d*i-l*o,h=l*a-u*i;this.push(new z().set(l,i,p,e[0],u,a,m,e[1],d,o,h,e[2],0,0,0,1)),n(s,this),this.pop()}beam(e,t,n,r,i={}){this.along(e,t,e=>this.prism(Ph(n/2,r/2,i.cv??0),0,e,{g0:1,top:1,bot:1,...i}),i.up)}cyl(e,t,n,r=8,i={}){this.along(e,t,e=>this.prism(Nh(r,n,i.phase??0),0,e,{smooth:r>6,g0:1,top:1,bot:1,...i}),i.up)}revolve(e,t,n={}){let r=n.cx??0,i=n.cz??0,a=n.phase??0,o=n.ez??1,s=e.map(([e,n])=>{let s=[];for(let c=0;c<t;c++){let l=a+c*Xm/t;s.push([r+Math.cos(l)*e,n,i-Math.sin(l)*e*o])}return s}),c=n.col??.85,l=typeof c==`function`?c:null;this.grid(s,{closeU:!0,smoothU:n.smooth??t>10,smoothV:!0,crease:n.crease??30,col:l||c}),n.cap1!==!1&&e[e.length-1][0]>1e-4&&this.poly(s[s.length-1],l?l(s.length-1,0):$(c,1.04),[0,1,0]),n.cap0!==!1&&e[0][0]>1e-4&&this.poly(s[0],l?l(0,0):$(c,.6),[0,-1,0])}sweep(e,t,n={}){let r=e.length,i=!!n.closed,a=Ah(t)<0?t.slice().reverse():t,o=[],s=null,c=null,l=null;for(let t=0;t<r;t++){let u=e[i?(t+r-1)%r:Math.max(0,t-1)],d=e[i?(t+1)%r:Math.min(r-1,t+1)],f=d[0]-u[0],p=d[1]-u[1],m=d[2]-u[2],h=Math.hypot(f,p,m)||1;f/=h,p/=h,m/=h;let g=n.side?typeof n.side==`function`?n.side(t):n.side:s||(Math.abs(p)<.9?[0,1,0]:[1,0,0]),_=g[0],v=g[1],y=g[2],b=_*f+v*p+y*m;_-=b*f,v-=b*p,y-=b*m;let x=Math.hypot(_,v,y)||1;_/=x,v/=x,y/=x,s=[_,v,y],t===0&&(c=[-f,-p,-m]),l=[f,p,m];let S=p*y-m*v,C=m*_-f*y,w=f*v-p*_,T=1,E=1;if(n.scale){let e=n.scale(r>1?t/(r-1):0,t);typeof e==`number`?T=E=e:(T=e[0],E=e[1])}let D=n.twist?n.twist(r>1?t/(r-1):0,t):0,O=Math.cos(D),k=Math.sin(D),A=e[t];o.push(a.map(([e,t])=>{let n=(e*O-t*k)*T,r=(e*k+t*O)*E;return[A[0]+_*n+S*r,A[1]+v*n+C*r,A[2]+y*n+w*r]}))}if(this.grid(o,{closeU:!0,closeV:i,smoothU:n.smoothU!==!1,smoothV:!0,crease:n.crease,col:n.col??.8}),!i&&n.caps!==!1){let e=typeof n.col==`function`?e=>n.col(e,0):()=>n.col??.8;this.poly(o[0],$(e(0),.85),c),this.poly(o[r-1],$(e(r-1),.85),l)}}tube(e,t,n=8,r={}){let i=[];for(let e=0;e<n;e++){let a=(r.phase??0)+e*Xm/n;i.push([Math.cos(a)*t,Math.sin(a)*t])}this.sweep(e,i,{crease:50,...r})}ring(e,t,n,r,i={}){let a=Math.abs(n-t)>=Xm-1e-6,o=i.cx??0,s=i.cy??0,c=e.map(([e,t])=>[e,-t]);Ah(c)<0&&c.reverse();let l=[],u=a?r:r+1;for(let e=0;e<u;e++){let a=e/r,u=K(t,n,a),d=Math.cos(u),f=Math.sin(u);l.push(c.map(([t,n])=>{let r=t,c=-n;if(i.map){let o=i.map(t,-n,a,e);r=o[0],c=o[1]}return[o+r*d,s+r*f,c]}))}if(this.grid(l,{closeU:!0,closeV:a,smoothU:i.smoothU!==!1,smoothV:!0,crease:i.crease??30,col:i.col??.8}),!a&&i.caps!==!1){let e=typeof i.col==`function`?e=>i.col(e,0):()=>i.col??.8;this.poly(l[0],$(e(0),.8),[Math.sin(t),-Math.cos(t),0]),this.poly(l[u-1],$(e(u-1),.8),[-Math.sin(n),Math.cos(n),0])}}sector(e,t,n,r,i,a,o={}){let s=o.cx??0,c=o.cy??0,l=o.bz0??o.b??0,u=o.bz1??o.b??0,d=o.eb??Math.min(l,u),f=(e+t)/2,p=[[e,i+l],[e+l,i],[t-l,i],[t,i+l],[t,a-u],[t-u,a],[e+u,a],[e,a-u]],m=[];for(let e of p)(!m.length||Math.abs(e[0]-m[m.length-1][0])+Math.abs(e[1]-m[m.length-1][1])>1e-6)&&m.push(e);let h=m.map(([e,t])=>[e,-t]);Ah(h)<0&&h.reverse();let g=o.steps??Math.max(1,Math.ceil((r-n)*t/(o.seg??7))),_=[],v=[],y=d>0?Math.min(d/f,(r-n)*.3):0;d>0&&(_.push(n),v.push(d));for(let e=0;e<=g;e++)_.push(K(n+y,r-y,e/g)),v.push(0);d>0&&(_.push(r),v.push(d));let b=o.col??.85,x=o.cIn??.86,S=_.map((e,t)=>{let n=Math.cos(e),r=Math.sin(e);return(v[t]>0?jh(h,v[t]):h).map(([e,t])=>[s+e*n,c+e*r,-t])}),C=h.map(([n])=>$(b,K(x,1,J((n-e)/(t-e),0,1))));this.grid(S,{closeU:!0,smoothU:!1,smoothV:!0,crease:24,col:(e,t)=>C[t]}),this.poly(S[0],$(b,.8),[Math.sin(n),-Math.cos(n),0]),this.poly(S[S.length-1],$(b,.8),[-Math.sin(r),Math.cos(r),0])}hexa(e,t=.85,n=t){let r=0,i=0,a=0;for(let t=0;t<8;t++)r+=e[t][0]/8,i+=e[t][1]/8,a+=e[t][2]/8;for(let o of nh){let s=e[o[0]],c=e[o[1]],l=e[o[2]],u=e[o[3]],d=e=>e<4?t:n;this.quadH(s,c,l,u,[(s[0]+c[0]+l[0]+u[0])/4-r,(s[1]+c[1]+l[1]+u[1])/4-i,(s[2]+c[2]+l[2]+u[2])/4-a],d(o[0]),d(o[1]),d(o[2]),d(o[3]))}}build(e=null,t=!1){if(!this.ix.length)return null;let n=new Float32Array(this.p),r=new Float32Array(this.n),i=new Float32Array(this.c);if(e){let t=[0,0,0];for(let a=0;a<n.length;a+=3)t[0]=i[a],t[1]=i[a+1],t[2]=i[a+2],e(n[a],n[a+1],n[a+2],r[a],r[a+1],r[a+2],t),i[a]=t[0],i[a+1]=t[1],i[a+2]=t[2]}if(!t)for(let e=0;e<i.length;e++)i[e]=i[e]<.1?.1:i[e]>1.3?1.3:i[e];let a=new ut;return a.setAttribute(`position`,new ht(n,3)),a.setAttribute(`normal`,new ht(r,3)),a.setAttribute(`color`,new ht(i,3)),a.setIndex(new ht(new Uint32Array(this.ix),1)),a}},Ih=()=>new z,Lh=e=>Ih().makeRotationZ(e),Rh=e=>Ih().makeRotationY(e),zh=e=>Ih().makeRotationX(e),Bh=(e,t,n,r=0,i=0,a=0,o=1)=>Ih().compose(new v(e,t,n),new ft().setFromEuler(new S(r,i,a)),new v(o,o,o)),Vh=[.35,1.5,1.9],Hh=[1.7,1.75,1.6],Uh=[2,1.1,.25],Wh=[2,.28,.2];function Gh(e,t={}){let n=t.rust??.14,r=t.y0??-1e9,i=t.H??1;return(t,a,o,s,c,l,u)=>{let d=e.noise3(t*.05,a*.05,o*.05),f=q(.15,.7,e.noise3(t*.11+7,a*.028,o*.11)),p=.84+.16*d;c<-.4?p*=.66:c>.6&&(p*=1.07),p*=1-.2*f*(1-Math.abs(c)),r>-1e8&&(p*=.72+.28*q(r-1,r+.12*i,a)),u[0]*=p*(1+n*f),u[1]*=p*(1-.04*f*n*7),u[2]*=p*(1-n*1.15*f)}}var Kh=(e,t,n,r,i,a={})=>Cm({stone:e?e.build(r.stone):null,metal:t?t.build(r.metal):null,"glow:deco":n?n.build(null,!0):null,...a},i);function qh(e={}){let{radius:t=34,seed:n=1}=e,r=t,i=new dt(n*97+3),a=new Fh,o=new Fh,s=new Fh,c=r*.075,l=r*.27,u=r*.15,d=r+l,f=r*.07,p=.92,m=r/34,h=(e,t,n)=>[e*Math.cos(t),e*Math.sin(t),n],g=u*.86,_=c*.42,v=g*.16,y=g*.46,b=c*.3,x=[[r,-g+b],[r,-y-v],[r+_,-y-v],[r+_,-y+v],[r,-y+v],[r,y-v],[r+_,y-v],[r+_,y+v],[r,y+v],[r,g-b],[r+b,g],[r+c,g],[r+c,-g],[r+b,-g]];o.ring(x,0,Xm,96,{col:e=>.6+.12*(e>>2&1),crease:30});for(let e=0;e<96;e++){let t=e*Xm/96,n=t+Xm/96,i=(t+n)/2,a=r+_-.05*m,o=[-Math.cos(i),-Math.sin(i),0];for(let e of[-1,1])s.quadH(h(a,t,e*y-v*.8),h(a,t,e*y+v*.8),h(a,n,e*y+v*.8),h(a,n,e*y-v*.8),o,Vh)}let S=Xm/24;for(let e=0;e<24;e++){let t=(e-.5)*S+.006,i=(e+.5)*S-.006,f=e*S,g=!(e&1),_=$m(p*(.86+.14*Z(e,1,0,n)),Z(e,2,0,n)-.5),v=u*(g?1:.88),y=d-(g?0:r*.025);a.sector(r+c*.55,y,t,i,-v,v,{b:.42*m,col:_,steps:2,cIn:.78});for(let a of[-1,1])if(g){let e=a>0?v-.05:-v-.22*m,n=a>0?v+.22*m:-v+.05,c=r+l*.52,u=r+l*.7;o.sector(c,u,t+S*.1,i-S*.1,e,n,{col:.55,steps:2});let d=a*(v+.26*m),f=r+l*.585,p=r+l*.635;s.quadH(h(f,t+S*.16,d),h(p,t+S*.16,d),h(p,i-S*.16,d),h(f,i-S*.16,d),[0,0,a],$(Vh,.8))}else{let t=a*(v+.08*m),i=Math.cos(f),o=Math.sin(f),c=(e,n)=>[i*e-o*n,o*e+i*n,t],u=(e,t,n,r,i=1)=>s.quadH(c(e,n),c(t,n),c(t,r),c(e,r),[0,0,a],$(Vh,i)),d=.012*r,p=Z(e,5,0,n);u(r+l*.34,r+l*.8,-d,d),u(r+l*(.42+.2*p),r+l*(.42+.2*p)+2*d,d,d+.05*r,.8),u(r+l*(.7-.2*p),r+l*(.7-.2*p)+2*d,-d-.035*r,-d,.8)}}let C=[0,1,2,3,4,5].map(e=>Q/6+e*Q/3),w=(e,t)=>{let n=(e-t)%Xm;return n>Q&&(n-=Xm),n<-Q&&(n+=Xm),Math.abs(n)};for(let e=0;e<72;e++){let t=(e+.5)*Xm/72;if(C.some(e=>w(t,e)<.12)||w(t,-Q/2)<.62)continue;let r=e%3==0,i=$m(p*(.9+.1*Z(e,7,0,n)));a.sector(d-.4*m,d+f*(r?1:.55),t-Xm/72*.36,t+Xm/72*.36,-u*.62,u*.62,{col:i,steps:1,b:r?.2*m:0})}let T=r*.085,E=u*.6,D=r+l*1.08,O=d+.62*r,k=.36;C.forEach((e,t)=>{let i=t===4,f=Lh(e-Q/2);o.push(f),a.push(f),s.push(f),o.box(0,r+l*.64,0,r*.12,l*.52,u*1.22,{b:.45*m,cv:.6*m,col:.6,g0:.8});for(let e of[-1,1])o.box(e*r*.165,r+l*.78,0,r*.045,l*.3,u*.95,{b:.3*m,col:.5,g0:.8});for(let e of[-1,1])s.quadH([-r*.06,r+l*.5,e*(u*1.22+.06)],[r*.06,r+l*.5,e*(u*1.22+.06)],[r*.035,r+l*.86,e*(u*1.22+.06)],[-r*.035,r+l*.86,e*(u*1.22+.06)],[0,0,e],Vh);if(o.sector(r+.02*m,r+c+.35*m,Q/2-.045,Q/2+.045,-g-.4*m,g+.4*m,{col:.5,b:.15*m,steps:1}),!i){let e=$m(p*(.9+.08*Z(t,11,0,n)),.2);a.prism(Ph(T,E,.5*m),D,O,{taper:k,col:e,b:.3*m,sub:9*m,g0:.82}),o.prism(Ph(T*k*1.25,E*k*1.25,.2*m),O-.03*r,O+.03*r,{col:.6,b:.12*m}),o.prism(Ph(T*k,E*k,.15*m),O+.03*r,O+.13*r,{taper:.12,col:.72,cap0:!1}),s.revolve([[0,O+.16*r],[.034*r,O+.215*r],[0,O+.3*r]],4,{col:Hh,phase:Q/4});for(let e of[-1,1]){let t=t=>e*(E*(1+-.64*(t-D)/(O-D))+.07*m),n=D+.03*r,i=O-.05*r,a=.011*r;s.quadH([-a,n,t(n)],[a,n,t(n)],[a,i,t(i)],[-a,i,t(i)],[0,0,e],$(Vh,.75),$(Vh,.75),Vh,Vh);for(let a=0;a<3;a++){let o=K(n,i,.16+a*.2),c=T*(1+-.64*(o-D)/(O-D))*.72,l=.014*r,u=.03*r,d=t(o);for(let t of[-1,1])s.quadH([0,o-u,d],[0,o-u+l,d],[t*c,o+l,d],[t*c,o,d],[0,0,e],$(Vh,.9))}}for(let e of[-1,1])o.beam([e*T*1.25,r+l*.95,0],[e*T*2.5,d+.2*r,0],.03*r,.022*r,{col:.62,up:[0,0,1]}),o.beam([e*T*2.5,d+.2*r,0],[e*T*2.05,d+.36*r,0],.024*r,.018*r,{col:.66,up:[0,0,1]}),s.box(e*T*2.05,d+.375*r,0,.012*r,.012*r,.012*r,{col:Vh,g0:1,top:1,bot:1})}o.pop(),a.pop(),s.pop()});let A=d+.3*r,j=.03*r,M=j*.62,N=[[A-j,0],[A-j*.5,-M],[A+j*.5,-M],[A+j,0],[A+j*.5,M],[A-j*.5,M]];for(let e of[5,0,1,2]){let t=C[e]+.16,n=C[e]+Q/3-.16;o.ring(N,t,n,12,{col:.66,crease:25});for(let e of[t+.13,(t+n)/2,n-.13])o.beam(h(d-.3*m,e,0),h(A-j*.5,e,0),.02*r,.016*r,{col:.55,up:[0,0,1]});for(let e=0;e<12;e++){let r=K(t,n,e/12),i=K(t,n,(e+1)/12);for(let e of[-1,1])s.quadH(h(A-j*.3,r,e*(M+.04)),h(A+j*.3,r,e*(M+.04)),h(A+j*.3,i,e*(M+.04)),h(A-j*.3,i,e*(M+.04)),[0,0,e],Vh)}}let P=-(2*r+Math.max(16,.5*r)),F=-1.05*r,I=Math.max(6,Math.round((F-P)/J(r*.13,4,6.5))),L=(F-P)/I,ee=d+f*.4;for(let e=0;e<I;e++){let t=P+e*L,i=t+L,o=(e+.5)/I,c=o<.3?0:o<.55?1:o<.8?2:3,l=c!==((e+1.5)/I<.3?0:(e+1.5)/I<.55?1:(e+1.5)/I<.8?2:3)||e===I-1,d=r*[1.7,1.42,1.18,1][c]+(l?.5*m:0),f=u*[2.7,2.15,1.65,1.28][c]+(l?.5*m:0),h=$m(p*(.84+.1*Z(e,21,0,n))*(l?1.06:1),Z(e,22,0,n)-.5),g={b:.4*m,col:h,sub:10*m,g0:.9};if(i<=-ee+.01)a.box(0,(t+i)/2,0,d,L/2,f,g);else{let e=Math.sqrt(Math.max(0,ee*ee-i*i))-.5*m;if(t<-ee&&a.box(0,(t-ee)/2,0,d,(-ee-t)/2,f,g),e<d-1.5*m)for(let n of[-1,1])a.box(n*(e+d)/2,(Math.max(t,-ee)+i)/2,0,(d-e)/2,(i-Math.max(t,-ee))/2,f,g)}if(l&&c>0)for(let e of[-1,1])for(let n of[-1,1]){let a=e*(f+.08*m),o=n*.14*r,c=n*(d-2.5*m),l=t+L*.3;i>-ee&&Math.abs(o)<Math.sqrt(Math.max(0,ee*ee-i*i))||s.quadH([o,l,a],[c,l,a],[c,l+.3*m,a],[o,l+.3*m,a],[0,0,e],$(Vh,.85))}}for(let e of[-1,1])o.box(e*.86*r,F+.02*r,0,.1*r,.07*r,u*1.42,{b:.4*m,cv:.4*m,col:.56,g0:.8});o.at(Lh(Q),()=>o.prism(Ph(r*.1,u*1.28+.7*m,.4*m),r+l*1.1,d+.7*r,{taper:[.3,1],col:.6,b:.3*m,sub:9*m}));for(let e of[-1,1]){let t=e*(u*1.28+.8*m),n=.012*r,i=-(r+l*1.25),a=-(d+.6*r);s.quadH([-n,i,t],[n,i,t],[n,a,t],[-n,a,t],[0,0,e],Vh,Vh,$(Vh,.7),$(Vh,.7))}return Kh(a,o,s,{stone:hh(i,-1.7*r,2.4*r),metal:Gh(i,{rust:.06})},{openings:[{shape:`ellipse`,x:0,y:0,rx:r,ry:r}],clearRadius:r,outerRadius:d+.92*r,footY:P,halfWidth:1.7*r,groundY:-1.5*r,fly:[0,0]})}function Jh(e={}){let{count:t=7,radius:n=70,spacing:r=45,seed:i=1}=e,a=n,o=new Et(i*2939+7),s=new dt(i*83+9),c=new Fh,l=new Fh,u=new Fh,d=a*.09,f=a*.075,p=(t-1)/2,m=o.range(-.04,.04),h=(e,t=0)=>eh(e,t),g=[];for(let e=0;e<t;e++){let t=p>0?Math.abs(e-p)/p:0,n=1-.1*t*t,i=!(e&1),s={i:e,z:(e-p)*r,Rx:a*n*o.range(1,1.04),Ry:a*n*o.range(.98,1.05),y0:a*.12*n,d:d*(i?1:.8),f:f*(i?1:.8),tilt:o.range(-.06,.06),cuts:[],major:i},c=o.next(),l=o.chance(.5);if(e!==Math.round(p)){if(c<.24){let e=o.range(.2,.36)*Q,t=o.range(.1,.2)*Q;s.cuts.push(l?[e,e+t]:[Q-e-t,Q-e])}else if(c<.44){let e=o.range(.56,.7)*Q,t=o.range(.84,.93)*Q;s.cuts.push(l?[e,t]:[Q-t,Q-e])}}g.push(s)}let _=(e,t,n,r=0)=>{let i=(e.Rx+n)*Math.cos(t),a=e.y0+(e.Ry+n)*Math.sin(t),o=Math.cos(e.tilt),s=Math.sin(e.tilt);return[i,a*o-r*s,e.z+a*s+r*o]},v=(e,t)=>!e.cuts.some(e=>t>e[0]-.03&&t<e[1]+.03),y=(e,t,n,r,i)=>[[-t/2,e/2],[t/2,e/2],[t/2,e/2-r],[n/2,e/2-r*1.5],[n/2,-e/2+r*1.5],[i*t/2,-e/2+r],[i*t/2,-e/2],[-i*t/2,-e/2],[-i*t/2,-e/2+r],[-n/2,-e/2+r*1.5],[-n/2,e/2-r*1.5],[-t/2,e/2-r]];for(let e of g){let t=[0,-Math.sin(e.tilt),Math.cos(e.tilt)],n=y(e.d,e.f,e.d*.17,e.d*.15,.72),r=e.major?.74:.66,s=e=>.82+.3*Math.max(0,Math.sin(J(e,0,Q)))**2,u=(o,l,u,d)=>{let f=Math.max(3,Math.round((l-o)/.075)),p=[],m=[];for(let t=0;t<=f;t++){let n=K(o,l,t/f),r=Math.max(u?Math.max(0,1-t/3):0,d?Math.max(0,1-(f-t)/3):0),i=_(e,n,e.d*.5),a=r*r*e.d*1.1;i[0]+=Math.cos(n)*a,i[1]+=Math.sin(n)*a-r*r*e.d*.5,i[2]+=r*r*e.d*.8*(e.i&1?1:-1),p.push(i),m.push(r)}c.sweep(p,n,{side:t,crease:35,scale:(e,t)=>{let n=s(K(o,l,e))*(1-.3*m[t]);return[1-.25*m[t],n]},twist:(e,t)=>m[t]*m[t]*.7*(u&&t<4?1:-1),col:(t,n)=>{let a=K(o,l,t/f),s=Math.max(0,Math.sin(J(a,0,Q)));return h(r*(.78+.22*s)*(.9+.1*Z(t>>1,e.i,3,i))*(n>=4&&n<=9?.8:1)*(1-.35*m[t]),.5-.6*s+m[t])}});for(let t=Math.ceil((o+.08)/.2)*.2;t<l-.08;t+=.2){if(t<.02||t>Q-.02)continue;let n=s(t),i=_(e,t,e.d*(.5-.36*n)),o=_(e,t,e.d*(.5+.36*n)),l=_(e,t-.01,e.d*.5),u=_(e,t+.01,e.d*.5);c.beam(i,o,e.f*.84,.014*a,{up:[u[0]-l[0],u[1]-l[1],u[2]-l[2]],col:h(r*.72,.2)})}},d=[],f=-.42;for(let t of e.cuts.slice().sort((e,t)=>e[0]-t[0]))t[0]>f&&d.push([f,t[0],f>-.42,!0]),f=t[1];d.push([f,Q+.42,f>-.42,!1]);for(let e of d)u(e[0],e[1],e[2],e[3]);for(let[n,i]of[[Q/3,1.1],[2*Q/3,1.1],[Q/2,1.32]]){if(!v(e,n))continue;let u=s(n),d=i>1.2?.05:.026;if(c.sweep([_(e,n-d,e.d*.5),_(e,n+d,e.d*.5)],Ph(e.f*.5*i,e.d*.5*u*i,.012*a),{side:t,col:h(r*.62,.1),crease:30}),i>1.2&&o.chance(.6)){let t=-e.d*.5*u*i-.05,r=(r,i)=>_(e,n+i,e.d*.5+t,r);l.quadH(r(-e.f*.3,-.02),r(e.f*.3,-.02),r(e.f*.3,.02),r(-e.f*.3,.02),[0,-1,0],$(Vh,o.range(.5,1)))}}for(let t of[0,1])if(o.chance(.3)){let n=t?.56*Q:.22*Q,r=n+.2*Q;if(!v(e,n)||!v(e,r)||!v(e,(n+r)/2))continue;let i=o.range(.45,1);for(let t=0;t<8;t++){let a=K(n,r,t/8),o=K(n,r,(t+1)/8),c=e.d*(.5-.5*s(a))-.06,u=e.d*(.5-.5*s(o))-.06;l.quadH(_(e,a,c,-.3),_(e,a,c,.3),_(e,o,u,.3),_(e,o,u,-.3),[-Math.cos(a),-Math.sin(a),0],$(Vh,i))}}}let b=a*.085,x=a*.11,S=t>3?o.int(1,t-3):-1,C=[[-b,0],[-b*1.2,x*.4],[-b*.55,x*.85],[-b*.17,x*.9],[-b*.1,x*1.55],[b*.1,x*1.55],[b*.17,x*.9],[b*.55,x*.85],[b*1.2,x*.4],[b,0]].map(e=>[e[0],e[1]-x*.2]),w=g.map(e=>_(e,Q/2,e.d*1.06)),T=[],E=[];for(let e=0;e<t;e++)E.push(e),e===S&&(T.push(E),E=[]);E.length&&T.push(E),T.forEach((e,t)=>{let n=[],s=[],l=e[0],u=e[e.length-1],d=(e,t,n)=>{let i=w[e],s=r*(n?o.range(.3,.5):.62),c=[];for(let e=1;e<=3;e++){let r=e/3;c.push([[i[0]+(n?o.range(-.02,.02)*a*r:0),i[1]-r*r*s*(n?.55:.3),i[2]+t*s*r],1-(n?.35:.55)*r])}return c},f=d(l,-1,t>0).reverse();for(let[e,t]of f)n.push(e),s.push(t);for(let t=0;t<e.length;t++){let r=w[e[t]];if(n.push(r),s.push(1),t<e.length-1){let i=w[e[t+1]];for(let e of[1/3,2/3])n.push([K(r[0],i[0],e),K(r[1],i[1],e)-.012*a,K(r[2],i[2],e)]),s.push(.94)}}for(let[e,t]of d(u,1,u===S))n.push(e),s.push(t);c.sweep(n,C,{side:[1,0,0],crease:32,scale:(e,t)=>s[t],col:(e,n)=>h((.6+.12*((e+t)%3==0))*(n===4||n===5?1.1:1)*(.9+.1*Z(e,t,9,i)),.2)})});for(let e=0;e<t-1;e++){if(e===S||!o.chance(.8))continue;let t=g[e],n=g[e+1],r=_(t,Q/2,-t.d*.12),i=_(n,Q/2,-n.d*.12);if(c.beam(r,i,.05*a,.035*a,{col:h(.55,.3),cv:.006*a}),o.chance(.6)){let e=o.range(.1,.4),t=o.range(.6,.95),n=o.range(.05,.12)*a,s=[];for(let o=0;o<=7;o++){let c=K(e,t,o/7);s.push([K(r[0],i[0],c)+(o-3.5)*.1,K(r[1],i[1],c)-.02*a-n*Math.sin(Q*o/7),K(r[2],i[2],c)])}u.tube(s,.004*a,4,{col:.35,caps:!1})}}let D=[.11,.24,.37,.63,.76,.89].map(e=>e*Q),O=.022*a;for(let e=0;e<t-1;e++){let t=g[e],n=g[e+1],i=[];D.forEach((e,a)=>{let s=v(t,e),l=v(n,e),u=_(t,e,t.d*.5),d=_(n,e,n.d*.5),f=[Math.cos(e),Math.sin(e),0],p=h(.6,.3);if(i[a]=!1,s&&l)o.chance(.86)&&(c.beam(u,d,O,O,{up:f,col:p,cv:O*.22}),i[a]=!0);else if(s||l){let e=o.range(.3,.62),t=s?u:d,n=s?d:u;c.beam(t,[K(t[0],n[0],e),K(t[1],n[1],e)-r*.12*e,K(t[2],n[2],e)],O*.9,O*.9,{up:f,col:$(p,.8)})}});for(let e of[0,1,3,4])if(i[e]&&i[e+1]&&o.chance(.4)){let r=D[e],i=D[e+1],a=[Math.cos(r),Math.sin(r),0];c.beam(_(t,r,t.d*.5),_(n,i,n.d*.5),O*.55,O*.55,{up:a,col:h(.52,.4)}),o.chance(.6)&&c.beam(_(t,i,t.d*.5),_(n,r,n.d*.5),O*.55,O*.55,{up:a,col:h(.52,.4)})}for(let e of[-.1,Q+.1])o.chance(.85)&&c.beam(_(t,e,t.d*.45),_(n,e,n.d*.45),.055*a,.045*a,{up:[0,1,0],col:h(.5,.5),cv:.008*a})}let k=(e,t,n)=>s.noise2(e*.21+t*40+3.3,n*.19+i*.7)+.35*s.noise2(e*.6+t*11,n*.55)>-.02;for(let e=0;e<t-1;e++)for(let t of[0,1])for(let n=0;n<3;n++)for(let r=0;r<13;r++){let o=e*3+n;if(!k(o,t,r))continue;let s=g[e],l=g[e+1],u=e=>{let n=K(.03,.47,e/13)*Q;return t?Q-n:n};if(!v(s,u(r+.5))||!v(l,u(r+.5)))continue;let d=!k(o-1,t,r)||!k(o+1,t,r)||!k(o,t,r-1)||!k(o,t,r+1),f=(c,f,p)=>{let m=(Z(e*3+c,f,t,i)-.5)*.012*a,h=d?.012*a*Z(e*3+c,f,7+t,i):0,g=c,v=f;if(d&&!k(o+(c>n?1:-1),t,r)&&!k(o,t,r+(f>r?1:-1))){let a=.45+.4*Z(e*3+c,f,19+t,i);g=K(c,n+.5,a),v=K(f,r+.5,a)}let y=u(v),b=g/3,x=_(s,y,s.d*1.07+p+m+h),S=_(l,y,l.d*1.07+p+m+h);return[K(x[0],S[0],b),K(x[1],S[1],b),K(x[2],S[2],b)]},p=h((.62+.2*Z(o,r,31+t,i))*(d?.78:1),d?.7:-.1),m=.009*a;c.hexa([f(n,r,0),f(n+1,r,0),f(n+1,r+1,0),f(n,r+1,0),f(n,r,m),f(n+1,r,m),f(n+1,r+1,m),f(n,r+1,m)],$(p,.6),p)}if(t>=3){let e=o.sign(),n=o.int(0,t-2),r=.4*a;for(let i=n;i<Math.min(t-1,n+2);i++){let t=g[i],n=g[i+1],s=t=>{let n=Math.asin(J((r-t.y0)/t.Ry,-1,1));return e>0?n:Q-n};if(!v(t,s(t))||!v(n,s(n)))continue;let l=_(t,s(t),0),u=_(n,s(n),0);for(let t=0;t<3;t++){let n=t/3,r=(t+1)/3,i=e*a*o.range(.64,.8),s=.016*a,d=e=>[K(l[0],u[0],e),K(l[1],u[1],e),K(l[2],u[2],e)],f=d(n),p=d(r),m=h(.58+.1*o.next(),.2);c.hexa([[i,f[1]-s,f[2]],[f[0],f[1]-s,f[2]],[p[0],p[1]-s,p[2]],[i,p[1]-s,p[2]],[i,f[1],f[2]],[f[0],f[1],f[2]],[p[0],p[1],p[2]],[i,p[1],p[2]]],$(m,.6),m)}for(let[r,i]of[[t,l],[n,u]])c.beam([i[0]-e*.02*a,i[1]-.13*a,i[2]],[e*.72*a,i[1]-.02*a,i[2]],.016*a,.022*a,{col:h(.5,.4)})}}let A=c.build(Gh(s,{rust:.22,y0:0,H:a})),j=l.build(null,!0),M=u.build(Gh(s,{rust:.1}));for(let e of[A,j,M])e&&e.rotateZ(m);return Cm({metal:A,"metal:deco":M,"glow:deco":j},{openings:[{shape:`rect`,x:0,y:.38*a,rx:.6*a,ry:.34*a}],clear:{halfWidth:.6*a,height:.72*a},bury:.27*a,length:(t-1)*r,top:1.35*a,fly:[0,.35*a]})}function Yh(e={}){let{span:t=150,height:n=90,depth:r=26,seed:i=1}=e,a=t,o=n,s=r,c=new Et(i*1543+9),l=new dt(i*101+5),u=new Fh,d=new Fh,f=J(o/90,.8,1.8),p=.34*a,m=.74*o,h=a/2+14,g=Math.max(15,.2*o),_=.03*(a+o),v=s/2,y=v*.8,b=e=>Ih().makeScale(e,1,1),x=e=>Ih().makeScale(1,1,e),S=(e,t,n,r,i,a=.5*f,o=.5*f)=>d.quadH([e-a,t-o,n],[e+a,t-o,n],[e+a,t+o,n],[e-a,t+o,n],[0,0,r],i);for(let e of[-1,1]){u.push(b(e)),d.push(b(e)),u.box((p+1.5*f+h)/2,(o-g)/2,0,(h-p-1.5*f)/2,(o+g)/2,y,{b:.5*f,cv:.8*f,col:.5,sub:11*f,g0:.8}),u.box((p+h)/2-.6*f,(5*f-g)/2,0,(h-p)/2+.6*f,(5*f+g)/2,y+1.6*f,{b:+f,cv:+f,col:.46,sub:11*f}),u.box((p+h)/2-.5*f,6.2*f,0,(h-p)/2-.2*f,1.2*f,y+.9*f,{b:.4*f,cv:.6*f,col:.62});let t=7.4*f,n=m-_,r=Math.max(3,Math.round((n-t)/(12*f))),a=(n-t)/r;for(let e=0;e<r;e++){let n=t+(e+.5)*a,r=e&1,i=(r?3.3:2.5)*f,o=v*(r?1:.9);if(u.box(p+i/2,n,0,i/2,a/2-.3*f,o,{b:.35*f,cv:.4*f,col:r?.7:.6,g0:.9}),u.box(p+1.4*f,t+e*a,0,+f,.32*f,v*.86,{col:.3}),e<2)for(let e=0;e<6;e++)u.box(p-.12*f,n,K(-o*.8,o*.8,e/5),.14*f,a*.3,o*.11,{col:e&1?.28:1,g0:1});for(let t of[-1,1])u.box(p+1.1*f,n+a*.2,t*(o+.2*f),.9*f,1.3*f,.3*f,{b:.12*f,col:.35}),S(p+1.1*f,n+a*.2,t*(o+.56*f),t,e%3==1?Wh:Uh,.5*f,.8*f)}for(let r of[-1,1]){u.push(x(r)),d.push(x(r));let a=p+3.4*f+3.2*f,s=1.5*f,c=y+2*f,l=t+2*f,m=K(l,n-3*f,.56),g=n-3*f;u.box(a,l-.6*f,y+1.2*f,2.3*f,1.5*f,1.9*f,{b:.35*f,col:.42}),u.cyl([a,l,c],[a,m,c],s,10,{col:.66,b:.25*f});for(let e of[.08,.5,.94])u.cyl([a,K(l,m,e)-.35*f,c],[a,K(l,m,e)+.35*f,c],s*1.22,10,{col:.5,b:.12*f});u.cyl([a,m,c],[a,g,c],s*.5,8,{col:.92}),u.box(a,g+.9*f,y+1.2*f,2*f,1.3*f,1.9*f,{b:.35*f,col:.42});let _=a+3.6*f,v=[[_,_+(h-_)*.44],[_+(h-_)*.44+4.2*f,h-1.5*f]],b=Math.max(4,Math.round((o-8*f)/(14*f))),C=(o-8*f)/b;v.forEach(([t,n],a)=>{if(!(n-t<3*f))for(let o=0;o<b;o++){let s=8*f+(o+.5)*C,c=(t+n)/2,l=(n-t)/2,d=C/2-.45*f,p=Z(o,a+(e>0?2:0),r>0?5:9,i),m=.56+.16*Z(o,a,3,i);if(p<.3&&l>2.2*f){let e=.7*f;u.box(c,s+d-e/2,y+.35*f,l,e/2,.55*f,{b:.15*f,col:m}),u.box(c,s-d+e/2,y+.35*f,l,e/2,.55*f,{b:.15*f,col:m});for(let t of[-1,1])u.box(c+t*(l-e/2),s,y+.35*f,e/2,d-e,.55*f,{col:m});u.quadH([c-l+e,s-d+e,y+.06],[c+l-e,s-d+e,y+.06],[c+l-e,s+d-e,y+.06],[c-l+e,s+d-e,y+.06],[0,0,1],.14);let t=Math.max(3,Math.round((2*d-2*e)/(1.5*f)));for(let n=0;n<t;n++){let r=s-d+e+(n+.5)*(2*d-2*e)/t;u.at(Bh(c,r,y+.42*f,-.6,0,0),()=>u.box(0,0,0,l-e,.09*f,.5*f,{col:m*.9,g0:.7}))}}else if(p<.62)u.box(c,s,y+.25*f,l,d,.4*f,{b:.25*f,cv:.5*f,col:m}),u.box(c-l*.15,s,y+.7*f,l*.55,d*.72,.25*f,{b:.18*f,cv:.7*f,col:m*1.12}),u.box(c+l*.68,s+d*.5,y+.75*f,.5*f,.9*f,.2*f,{col:.3}),S(c+l*.68,s+d*.5,y+1*f,1,Z(o,a,8,i)>.6?Wh:Vh,.3*f,.6*f);else{u.box(c,s,y+.2*f,l,d,.32*f,{b:.2*f,cv:.35*f,col:m});for(let e=0;e<3;e++)u.box(c,s+(e-1)*d*.56,y+.62*f,l*.86,d*.13,.22*f,{b:.1*f,col:m*1.1})}}});let w=v[0][1]+2.1*f;[[w-.9*f,.95*f],[w+1.1*f,.6*f]].forEach(([e,t],n)=>{let r=[[t,0]],a=o-3*f,s=0;for(;s<a;){let e=(9+5*Z(n,Math.round(s),4,i))*f,o=Math.min(a,s+e);r.push([t,o-.5*f],[t*1.45,o-.5*f],[t*1.45,o],[t,o]),s=o}u.at(Bh(e,-1,y+t+.5*f),()=>u.revolve(r,10,{col:e=>.58+.14*(e>>2&1),smooth:!0,cap0:!1}));for(let n=14*f;n<a;n+=16*f)u.box(e,n,y+(t+.5*f)/2,t*1.3,.5*f,(t+.5*f)/2+t*.6,{col:.4})}),u.pop(),d.pop()}let s=[p+.2*f,m-_],c=[p-_,m+.2*f];u.at(zh(Q/2),()=>u.prism([[s[0],-s[1]],[c[0],-c[1]],[p+3*f,-(m+3*f)]],-v*.62,v*.62,{col:.5,g0:1,top:1,bot:1})),u.beam([s[0],s[1]-1.5*f,0],[c[0]-1.5*f,c[1],0],1.1*f,v*1.7,{up:[0,0,1],col:.68,b:.25*f}),u.pop(),d.pop()}let C=m,w=o,T=v*.6,E=v*.78;u.box(0,(C+w)/2,0,p+3*f,(w-C)/2-.6*f,T,{col:.4,sub:11*f,g0:.85}),u.box(0,C+1.7*f,0,p-_*.3,1.7*f,v*.9,{b:.5*f,cv:.5*f,col:.66,sub:12*f}),u.box(0,w-1.5*f,0,h,1.5*f,v*.94,{b:.5*f,cv:.5*f,col:.7,sub:12*f});let D=w-C-6.4*f,O=Math.max(4,Math.round(2*p/(D*1.25))&-2),k=2*p/O,A=C+3.4*f,j=w-3*f;for(let e of[-1,1]){u.push(x(e)),d.push(x(e));for(let e=0;e<=O;e++){let t=-p+e*k;u.box(t,(A+j)/2,(T+E)/2+.2*f,.8*f,(j-A)/2,(E-T)/2+.3*f,{cv:.2*f,col:.62}),e<O&&e!==O/2-1&&e!==O/2&&(u.beam([t+.6*f,A,E-.3*f],[t+k-.6*f,j,E-.3*f],.9*f,.7*f,{up:[0,0,1],col:.56}),u.beam([t+.6*f,j,E-.9*f],[t+k-.6*f,A,E-.9*f],.9*f,.7*f,{up:[0,0,1],col:.5}),u.box(t+k/2,(A+j)/2,E-.3*f,1.3*f,1.3*f,.5*f,{b:.15*f,cv:.3*f,col:.72})),S(t,w-1.5*f,v*.94+.05,1,e%2?Wh:$(Wh,.5),.35*f,.35*f)}let t=Math.min(k*.92,D*.62),n=(A+j)/2,r=E+.2*f;u.box(0,n,(T+r)/2,k,(j-A)/2,(r-T)/2,{cv:1.2*f,col:.52}),u.ring([[t*.78,r],[t,r],[t,r+1.1*f],[t*.88,r+1.5*f],[t*.78,r+1.1*f]],0,Xm,24,{cy:n,col:e=>.7-.12*(e>>1&1),crease:30});for(let e=0;e<8;e++)u.sector(t*.3,t*.76,e*Xm/8+.04,(e+1)*Xm/8-.04,r,r+(e&1?.75:.45)*f,{cy:n,col:e&1?.6:.44,steps:2,b:.1*f});for(let e=0;e<12;e++){let i=e*Xm/12,a=i+Xm/12,o=t*.26,s=r+.5*f;d.tri([0,n,s],[Math.cos(i)*o,n+Math.sin(i)*o,s],[Math.cos(a)*o,n+Math.sin(a)*o,s],Hh,Vh,Vh)}u.pop(),d.pop()}for(let e=0;e<=O;e++){let t=-p+e*k;if(Math.abs(t)<p-_-1&&u.box(t,C-.5*f,0,.9*f,.8*f,v*.86,{b:.25*f,col:.5}),e<O&&Math.abs(t+k/2)<p-_-k*.3)for(let e of[-1,1])d.quadH([t+k*.22,C-.06,e*v*.2],[t+k*.78,C-.06,e*v*.2],[t+k*.78,C-.06,e*v*.5],[t+k*.22,C-.06,e*v*.5],[0,-1,0],$(Hh,.8))}for(let e=0;e<12;e++){let e=c.range(-h+6*f,h-6*f),t=c.range(-.5,.5)*v,n=c.range(2,6)*f,r=c.range(.8,2.6)*f,i=c.range(1.5,4)*f;Math.abs(t)<v*.2&&Math.abs(e)<p||(u.box(e,w+r,t,n,r,i,{b:.3*f,cv:.4*f,col:c.range(.45,.72)}),c.chance(.5)&&u.box(e+c.range(-.4,.4)*n,w+2*r+.5*f,t,n*.4,.5*f,i*.6,{b:.15*f,col:.4}))}{let e=1.15*f,t=[[e,0]],n=0,r=2*p;for(;n<r;){let i=Math.min(r,n+c.range(10,18)*f);t.push([e,i-.5*f],[e*1.35,i-.5*f],[e*1.35,i],[e,i]),n=i}u.along([-p,w+e+.9*f,0],[p,w+e+.9*f,0],()=>u.revolve(t,10,{col:e=>.6+.12*(e>>2&1),smooth:!0}));for(let t=-p+5*f;t<p;t+=14*f)u.box(t,w+.5*f,0,.8*f,.6*f,e*1.5,{col:.4})}for(let e of[-1,1]){let t=e*(p+6*f),n=-v*.4*e,r=w+(9+5*c.next())*f;u.cyl([t,w,n],[t,r,n],.45*f,6,{col:.6,taper:.5}),u.box(t,w+3*f,n,1.4*f,.25*f,.25*f,{col:.5}),d.box(t,r+.3*f,n,.3*f,.3*f,.3*f,{col:Wh,g0:1,top:1,bot:1})}return Cm({metal:u.build(Gh(l,{rust:.03,y0:0,H:o})),"glow:deco":d.build(null,!0)},{openings:[{shape:`rect`,x:0,y:.35*o,rx:.3*a,ry:.35*o}],frame:{halfWidth:p,height:m},bury:g,top:w+14*f,halfSpan:h,fly:[0,.3*o]})}function Xh(e={}){let{span:t=160,radius:n=5,seed:r=1}=e,i=J(Math.round(e.count??3),1,4),a=t,o=n,s=new Et(r*2281+3),c=new dt(r*103+1),l=new Fh,u=new Fh,d=a/2+14,f=[[[0,0,1]],[[-1.12,.1,1],[.95,-.25,.74]],[[-.95,-.5,1],[1,-.62,.72],[.22,.95,.6]],[[-1.05,-.62,1],[1.02,-.72,.8],[-.7,1.05,.58],[.95,.95,.66]]][i-1].map(([e,t,n])=>({z:e*o,y:t*o,r:o*n})),p=0,m=0,h=0;for(let e of f)p=Math.min(p,e.y-e.r*1.3),m=Math.max(m,e.y+e.r*1.3),h=Math.max(h,Math.abs(e.z)+e.r*1.3);let g=J(a/170,1,2.4)*(i>3?1.2:1),_=i>2||a>260?12:14;f.forEach((e,t)=>{let n=[[e.r,0]],r=[.6],o=0,c=t===1||i===1;for(;o<2*d;){let t=e.r*s.range(2.6,4.2)*g,i=Math.min(2*d,o+t),l=Math.min(.9,e.r*.16),f=c&&s.chance(.45),p=e.r*(f?1.09:1),m=f?.82:.56+.14*s.next();if(f&&(n.push([e.r,o+.3],[p,o+.5]),r.push(m,m)),n.push([p,i-l*2.2]),r.push(m),f&&(n.push([e.r,i-l*2]),r.push(m)),n.push([e.r*1.24,i-l*2],[e.r*1.24,i-l],[e.r*1.1,i-l],[e.r*1.1,i-l*.6],[e.r*1.24,i-l*.6],[e.r*1.24,i+l*.4],[e.r,i+l*.4]),r.push(.44,.44,.3,.3,.44,.44,.6),s.chance(.3)&&i<2*d-4&&Math.abs(i-d)<a/2-6){let t=i-d-l*.8,n=s.chance(.3)?Uh:Vh;u.along([t-.18,e.y,e.z],[t+.18,e.y,e.z],t=>u.revolve([[e.r*1.27,0],[e.r*1.27,t]],16,{col:n,cap0:!1,cap1:!1,smooth:!0}))}o=i}l.along([-d,e.y,e.z],[d,e.y,e.z],()=>l.revolve(n,_,{smooth:!0,crease:35,col:e=>r[e]}))});let v=J(Math.round(a/42),2,6),y=h+1.2,b=p-1,x=m+1,S=Math.min(y,(x-b)/2)*.42,C=Math.max(.9,o*.2),w=[[y,x-S],[y,b+S],[y-S,b],[-y+S,b],[-y,b+S],[-y,x-S],[-y+S,x],[y-S,x]];for(let e=0;e<v;e++){let t=-a/2+(e+.5)*a/v+s.range(-3,3);l.sweep(w.map(([e,n])=>[t,n,e]),Ph(C*.9,C*.5,C*.15),{closed:!0,side:[1,0,0],col:.5,crease:30});for(let e of f)l.box(t,(e.y+(e.y>0?x:b))/2,e.z,C*.35,Math.abs((e.y>0?x:b)-e.y)/2,e.r*.5,{col:.42}),l.along([t-C*.7,e.y,e.z],[t+C*.7,e.y,e.z],t=>l.revolve([[e.r*1.16,0],[e.r*1.16,t]],14,{smooth:!0,col:.38}));for(let e of[-1,1])l.box(t,x+C*.9,e*(y-S)*.6,C*.5,C*.5,C*.5,{b:C*.1,col:.4}),u.box(t,x+C*1.55,e*(y-S)*.6,C*.28,C*.16,C*.28,{col:Wh,g0:1,top:1,bot:1});l.at(zh(Q/2),()=>{l.prism([[t-C*2.4,-x+.1],[t+C*2.4,-x+.1],[t+C*.6,-(x+C*2.2)],[t-C*.6,-(x+C*2.2)]],-C*.22,C*.22,{col:.55,g0:1,top:1,bot:1}),l.prism([[t-C*2.4,-b-.1],[t+C*2.4,-b-.1],[t+C*.6,-(b-C*2.2)],[t-C*.6,-(b-C*2.2)]],-C*.22,C*.22,{col:.5,g0:1,top:1,bot:1})})}let T=Math.max(.55,o*.13);for(let e=0;e<2;e++){let t=h*.55*(e?-1:1),n=e?b+T*1.2:x-T*1.2+(i===1?0:-o*.1),r=[],c=s.range(-.3,.3)*a,u=o*s.range(1.2,1.9),f=o*1.6,p=e?-1:1,m=(e,i)=>r.push([e,n+p*i,t]);m(-d,0),m(c-f-T*2,0);for(let e=0;e<=4;e++){let t=e/4*Q/2;m(c-f-T*2+Math.sin(t)*T*2,(1-Math.cos(t))*T*2)}m(c-f,u-T*2);for(let e=0;e<=4;e++){let t=e/4*Q/2;m(c-f+(1-Math.cos(t))*T*2,u-T*2+Math.sin(t)*T*2)}m(c+f-T*2,u);for(let e=0;e<=4;e++){let t=e/4*Q/2;m(c+f-T*2+Math.sin(t)*T*2,u-(1-Math.cos(t))*T*2)}m(c+f,T*2);for(let e=0;e<=4;e++){let t=e/4*Q/2;m(c+f+(1-Math.cos(t))*T*2,T*2-Math.sin(t)*T*2)}m(d,0),l.tube(r,T,8,{col:e?.74:.5,side:[0,0,1]});for(let e of[c-f,c+f])l.box(e,n+p*u*.5,t,T*1.5,T*.5,T*1.5,{col:.4})}{let e=f[0],t=s.range(-.25,.25)*a,n=e.y>=0||i===1?1:-1;l.at(Bh(t,e.y,e.z),()=>{l.box(0,0,0,e.r*.9,e.r*1.3,e.r*1.3,{b:e.r*.14,cv:e.r*.3,col:.46}),l.cyl([0,n*e.r*1.2,0],[0,n*e.r*2.5,0],e.r*.5,10,{col:.6,b:e.r*.06}),l.cyl([0,n*e.r*2.5,0],[0,n*e.r*2.75,0],e.r*.72,10,{col:.42,b:e.r*.05}),l.at(Bh(0,n*e.r*3.05,0,Q/2,0,0),()=>{l.ring([[e.r*.86,-e.r*.07],[+e.r,-e.r*.07],[+e.r,e.r*.07],[e.r*.86,e.r*.07]],0,Xm,16,{col:.72});for(let t=0;t<3;t++){let n=t*Q/3;l.beam([Math.cos(n)*e.r*.9,Math.sin(n)*e.r*.9,0],[-Math.cos(n)*e.r*.9,-Math.sin(n)*e.r*.9,0],e.r*.1,e.r*.1,{up:[0,0,1],col:.6})}}),l.cyl([0,n*e.r*2.75,0],[0,n*e.r*3.1,0],e.r*.14,6,{col:.5})}),u.box(t,e.y,e.z+e.r*1.3+.08,e.r*.3,e.r*.5,.04,{col:Uh,g0:1,top:1,bot:1})}for(let e of[-1,1])l.at(Bh(e*(a/2+7),(b+x)/2,0,0,0,-Q/2),()=>{l.prism(Ph((x-b)/2+2.2,y+2.2,S*.9+1),-7,7,{b:.6,col:.48,sub:9}),l.prism(Ph((x-b)/2+1,y+1,S*.9+.5),-8.2,-7,{b:.3,col:.62}),l.prism(Ph((x-b)/2+1,y+1,S*.9+.5),7,8.2,{b:.3,col:.62})});return Cm({metal:l.build(Gh(c,{rust:.04})),"glow:deco":u.build(null,!0)},{openings:[],band:{yMin:b-C*2.3,yMax:x+Math.max(C*2.3,o*2.2),zHalf:y+C},halfSpan:d,groundY:-60,fly:[0,b-22]})}function Zh(e={}){let{span:t=180,height:n=0,deck:r=10,seed:i=1,color:a}=e,o=t,s=r,c=new Et(i*3413+7),l=new dt(i*107+9),u=new Fh,d=new Fh,f=Oh(a??0xff2a8c,1.9),p=[f[1],f[2],f[0]],m=o/2+14,h=s/2,g=-.34*s,_=.6*s,v=.82*s,y=s/10,b=[.15,.2,.27],x=(e,t,n,r,i={})=>{let a=Math.max(1,Math.round(Math.abs(r-n)/(i.step??1e9))),o=[];for(let e=0;e<=a;e++)o.push([K(n,r,e/a),0,0]);e.sweep(o,t.map(([e,t])=>[e,-t]),{side:[0,0,1],crease:30,...i})},S=Math.max(4,Math.round(o/(.72*s))),C=o/S,w=o/2-.6*s;x(u,[[-h,.2*y],[-h,g*.45],[-h*.62,g],[h*.62,g],[h,g*.45],[h,.2*y]],-m,m,{step:C*2,col:e=>.5+.1*(e&1)}),x(u,[[-h*.93,0],[-h*.93,_],[h*.93,_],[h*.93,0]],-m,m,{step:C*2,col:b}),x(u,[[-h*1.04,_-.45*y],[-h*1.04,_],[-h*.6,v],[h*.6,v],[h*1.04,_],[h*1.04,_-.45*y]],-m,m,{step:C*2,col:e=>.56+.1*(e+1&1)});for(let e of[-1,1])for(let t of[.05*y,_-.3*y])u.beam([-w,t,e*(h+.1*y)],[w,t,e*(h+.1*y)],.7*y,.7*y,{cv:.15*y,col:.62,sub:C*2});for(let e=0;e<=S;e++){let t=-o/2+e*C,n=e%4==0,r=(n?.5:.3)*y,a=(n?.55:.32)*y;if(Math.abs(t)<w+.1){let e=[[h+a,g*.4],[h+a,_],[h*.62,v+a],[-h*.62,v+a],[-h-a,_],[-h-a,g*.4],[-h*.6,g-a],[h*.6,g-a]];u.sweep(e.map(([e,n])=>[t,n,e]),Ph(r,(n?.36:.26)*y),{closed:!0,side:[1,0,0],col:n?.7:.6,crease:30}),n&&(u.box(t,v+.9*y,0,.5*y,.7*y,h*.5,{b:.15*y,col:.5}),d.quadH([t-.5*y,g-a-.05,-.5*y],[t+.5*y,g-a-.05,-.5*y],[t+.5*y,g-a-.05,.5*y],[t-.5*y,g-a-.05,.5*y],[0,-1,0],Hh))}if(e===S)break;let c=t,l=t+C;if(!(c<-w-.1||l>w+.1))for(let t of[-1,1]){let n=t*(h+.12*y),r=e&1;u.beam([c+.3*y,r?_-.5*y:.4*y,n],[l-.3*y,r?.4*y:_-.5*y,n],.5*y,.5*y,{up:[0,0,1],col:.66});let a=t*(h*.93+.05),o=Z(e,t+2,1,i);if(o>.22){let n=.35+.65*Z(e,t+2,2,i),r=$(o>.8?[.6,.9,1.2]:[1.25,.95,.55],n);d.quadH([c+.5*y,.2*s,a],[l-.5*y,.2*s,a],[l-.5*y,.44*s,a],[c+.5*y,.44*s,a],[0,0,t],r)}Z(e,t+2,3,i)>.5&&d.quadH([c+.5*y,.05*s,a],[l-.5*y,.05*s,a],[l-.5*y,.09*s,a],[c+.5*y,.09*s,a],[0,0,t],$(p,.5));let m=t*(h+.06);d.quadH([c+.4*y,g*.45+.02*s,m],[l-.4*y,g*.45+.02*s,m],[l-.4*y,g*.45+.085*s,m],[c+.4*y,g*.45+.085*s,m],[0,0,t],f),d.quadH([c+.4*y,g-.05,t*h*.44],[l-.4*y,g-.05,t*h*.44],[l-.4*y,g-.05,t*h*.58],[c+.4*y,g-.05,t*h*.58],[0,-1,0],f),d.quadH([c+.4*y,_+.02,t*(h*1.04+.05)],[l-.4*y,_+.02,t*(h*1.04+.05)],[l-.4*y,_-.4*y,t*(h*1.04+.05)],[c+.4*y,_-.4*y,t*(h*1.04+.05)],[0,0,t],$(p,.7))}}for(let e=0;e<Math.round(o/16);e++){let e=c.range(-w+3*y,w-3*y),t=c.range(1.2,3.4)*y,n=c.range(.4,1.3)*y,r=c.range(.8,h*.5/y)*y,i=c.range(-.25,.25)*h;u.box(e,v+n,i,t,n,r,{b:.18*y,cv:.25*y,col:c.range(.42,.68)}),c.chance(.4)&&u.cyl([e,v+2*n,i],[e,v+2*n+.5*y,i],Math.min(t,r)*.6,8,{col:.36})}u.cyl([-w,v+.45*y,-h*.42],[w,v+.45*y,-h*.42],.42*y,8,{col:.6});for(let e of[-.31,.24]){let t=e*o,n=v+c.range(4,7)*y;u.cyl([t,v,h*.3],[t,n,h*.3],.3*y,6,{col:.6,taper:.5}),d.box(t,n+.25*y,h*.3,.25*y,.25*y,.25*y,{col:Wh,g0:1,top:1,bot:1})}let T=c.chance(.6)?[c.range(-.3,-.1),c.range(.12,.32)]:[c.range(-.25,.25)],E=g-.4*y;for(let e of T){let t=e*o,n=c.range(1.2,1.9)*s,r=c.range(.5,.7)*s,a=g-.45*s,l=a-r/2,m=c.chance(.5)?f:p;E=Math.min(E,a-r-.3*y);for(let e of[-1,1])u.box(t+e*n*.36,(g+a)/2,0,.3*y,(g-a)/2+.2*y,.3*y,{col:.5});u.box(t,l,0,n/2,r/2,.4*y,{b:.15*y,cv:.3*y,col:.26});for(let e of[-1,1]){let a=e*(.4*y+.06),o=5+(c.next()*4|0),s=(n-1.2*y)/o;for(let c=0;c<o;c++){let o=r*(.2+.6*Z(c,Qh(t),5,i))*.5;Z(c,Qh(t),6,i)<.18||d.quadH([t-n/2+.6*y+c*s+s*.12,l-r*.36,a],[t-n/2+.6*y+(c+1)*s-s*.12,l-r*.36,a],[t-n/2+.6*y+(c+1)*s-s*.12,l-r*.36+o*2*.72,a],[t-n/2+.6*y+c*s+s*.12,l-r*.36+o*2*.72,a],[0,0,e],m)}d.quadH([t-n/2+.6*y,l+r*.34,a],[t+n/2-.6*y,l+r*.34,a],[t+n/2-.6*y,l+r*.42,a],[t-n/2+.6*y,l+r*.42,a],[0,0,e],Hh)}}let D=(e,t,n,r)=>[[-e,t+r],[-e+r,t],[e-r,t],[e,t+r],[e,n-r],[e-r,n],[-e+r,n],[-e,n-r]];for(let e of[-1,1]){x(u,D(h+1.5*y,g-1.5*y,v+1.5*y,1.6*y),e*w,e*m,{col:.5,step:6*y}),x(u,D(h+2.3*y,g-2.3*y,v+2.3*y,2*y),e*(w+.25*s),e*(w+.42*s),{col:.66}),x(u,D(h+2.6*y,g-2.6*y,v+2.6*y,2.2*y),e*(o/2-.05*s),e*m,{col:.44,step:6*y});for(let t of[-1,1]){u.beam([e*(w-1.5*s),g*.8,t*h*.72],[e*(o/2+2),g-1.25*s,t*h*.72],.9*y,.9*y,{cv:.2*y,col:.56}),u.box(e*(w-1.5*s),g*.85,t*h*.72,.9*y,.6*y,.7*y,{b:.15*y,col:.42});for(let n=0;n<3;n++){let r=e*(w+.55*s+n*.5*y*2.4),i=t*(h+1.5*y+.06);Math.abs(r)>o/2-.8*y||d.quadH([r-.3*y,g*.2,i],[r+.3*y,g*.2,i],[r+.3*y,_*.9,i],[r-.3*y,_*.9,i],[0,0,t],n===1?p:f)}}}let O=u.build(Gh(l,{rust:.03})),k=d.build(null,!0);if(n)for(let e of[O,k])e&&e.translate(0,n,0);return Cm({metal:O,"glow:deco":k},{openings:[],band:{yMin:n+E,yMax:n+v+7.5*y,zHalf:h+3*y},floorY:n,halfSpan:m,groundY:n-70,fly:[0,n+E-20]})}var Qh=e=>Math.round(e*16)|0;function $h(e={}){let{width:t=60,height:n=34,seed:r=1,color:i}=e,a=t,o=n,s=new Et(r*4177+3),c=new dt(r*109+3),l=new Fh,u=new Fh,d=Oh(i??1630463,1.9),f=[d[1],d[2],d[0]],p=.26*a,m=Math.hypot(a/2,p),h=J(o/34,.7,1.6);for(let e of[-1,1]){let t=-e*a/2/m,n=p/m,i=e*p/m,c=a/2/m,g=Ih().set(t,0,i,e*a/2,0,1,0,0,n,0,c,0,0,0,0,1);l.push(g),u.push(g),l.box(m/2,0,-.5*h,m/2-.5*h,o/2-.5*h,.3*h,{col:.2,sub:12*h});for(let e of[-1,1])l.box(m/2,e*(o/2-.5*h),-.1*h,m/2,.8*h,.9*h,{b:.22*h,col:.52,sub:12*h});for(let e of[.8*h,m-.8*h])l.box(e,0,-.1*h,.8*h,o/2-1.2*h,.9*h,{cv:.22*h,col:.46});let _=Math.max(3,Math.round(m/(9*h)));for(let e=0;e<=_;e++){let t=K(1.2*h,m-1.2*h,e/_);if(l.box(t,0,-1.6*h,.35*h,o/2-.4*h,.9*h,{col:.4}),e<_){let n=K(1.2*h,m-1.2*h,(e+1)/_);l.beam([t,(e&1?1:-1)*(o/2-1.5*h),-2.1*h],[n,(e&1?-1:1)*(o/2-1.5*h),-2.1*h],.5*h,.5*h,{up:[0,0,1],col:.36})}}for(let e of[-o*.28,o*.28])l.box(m/2,e,-2.2*h,m/2-.6*h,.4*h,.4*h,{col:.42});l.box(m/2,-o/2-.6*h,1.3*h,m/2-h,.2*h,1.3*h,{col:.4,sub:12*h});for(let e=0;e<=_;e++){let t=K(1.5*h,m-1.5*h,e/_);l.beam([t,-o/2-2.4*h,.2*h],[t,-o/2-.7*h,2.4*h],.3*h,.3*h,{col:.36}),l.beam([t,o/2+.3*h,0],[t,o/2+1.6*h,2.2*h],.3*h,.3*h,{col:.4}),l.box(t,o/2+1.6*h,2.5*h,.7*h,.25*h,.5*h,{col:.3}),u.quadH([t-.5*h,o/2+1.33*h,2.1*h],[t+.5*h,o/2+1.33*h,2.1*h],[t+.5*h,o/2+1.33*h,2.9*h],[t-.5*h,o/2+1.33*h,2.9*h],[0,-1,0],Hh)}let v=.02,y=(e,t,n,r,i)=>u.quadH([e,t,.12000000000000001],[n,t,.12000000000000001],[n,r,.12000000000000001],[e,r,.12000000000000001],[0,0,1],i);u.quadH([1.7*h,-o/2+1.4*h,v],[m-1.7*h,-o/2+1.4*h,v],[m-1.7*h,o/2-1.4*h,v],[1.7*h,o/2-1.4*h,v],[0,0,1],$(d,.05));let b=3*h,x=m-3*h,S=o/2-3*h,C=-o/2+3*h,w=(S-C)*.56,T=w/5,E=e>0?0:50,D=T*1.6,O=S;for(let e=0;e<3;e++){let e=s.next()*3|0,t=O-D,n=D*.18;e===0?y(b,t,b+D,O,Hh):e===1?(y(b,t,b+D,t+n,Hh),y(b,O-n,b+D,O,Hh),y(b,t+n,b+n,O-n,Hh),y(b+D-n,t+n,b+D,O-n,Hh)):(y(b,t,b+D,t+n,Hh),y(b+D*.41,t+n,b+D*.59,O,Hh)),O=t-D*.35}let k=b+D+T*1.2,A=Math.max(2,Math.floor((x-k+T)/(T*4)));for(let e=0;e<A;e++){let t=[],n=0;for(let i=0;i<15;i++){let a=Z(e+E,i,11,r)<.62||i%3==(e+(r|0))%3&&Z(e+E,i,12,r)<.9;t.push(a),n+=+!!a}for(let n=0;n<5;n++){let r=-1;for(let i=0;i<=3;i++){let a=i<3&&t[n*3+i];a&&r<0&&(r=i),!a&&r>=0&&(y(k+(e*4+r)*T+T*.06,S-(n+1)*T+T*.08,k+(e*4+i)*T-T*.06,S-n*T-T*.08,d),r=-1)}}}let j=S-w-T*.9,M=Math.max(6,Math.round((x-b)/(T*1.3))),N=(x-b)/M,P=.35+.5*s.next();for(let e=0;e<M;e++){let t=e/M<P;y(b+e*N+N*.1,j-T*.85,b+(e+1)*N-N*.1,j,t?f:$(f,.16))}let F=j-T*1.5;for(let e=0;e<M*2;e++){let t=T*(.25+.75*Z(e,E,14,r));Z(e,E,15,r)<.25||y(b+e*N/2+N*.08,F-t,b+(e+1)*N/2-N*.08,F,$(Hh,.85))}y(b,C,x,C+T*.22,d),y(x-T*3,C+T*.5,x,C+T*1.1,f),l.pop(),u.pop();for(let t of[-o*.3,o*.3]){let n=e*a*.44,r=p*.12-1.5*h;l.beam([n,t,r],[n,t,-20],1.1*h,1.1*h,{cv:.25*h,col:.46,sub:10}),l.box(n,t,r-.5*h,1.1*h,1.1*h,.9*h,{b:.2*h,col:.36})}l.beam([e*a*.44,-o*.3,-1*h],[e*a*.44,o*.3,-8],.6*h,.6*h,{col:.4}),l.beam([e*a*.44,o*.3,-1*h],[e*a*.44,-o*.3,-8],.6*h,.6*h,{col:.4}),l.beam([e*a*.2,0,p*.55],[e*a*.2,0,-20],.9*h,.9*h,{cv:.2*h,col:.44,sub:10})}l.beam([-a*.44,o*.3,-6],[a*.44,o*.3,-6],.7*h,.7*h,{col:.42,sub:12}),l.beam([-a*.44,-o*.3,-6],[a*.44,-o*.3,-6],.7*h,.7*h,{col:.42,sub:12});let g=p+.5*h,_=o/2+9*h,v=-o/2-6*h;l.revolve([[+h,v],[1.25*h,v+1*h],[1.25*h,-o/2],[1.5*h,-o/2],[1.5*h,-o/2+1*h],[1.2*h,-o/2+1*h],[1.2*h,o/2-h],[1.5*h,o/2-h],[1.5*h,o/2],[+h,o/2+.6*h],[.5*h,_-+h],[.5*h,_]],8,{cz:g,col:e=>.5+.12*(e%3==0)}),u.revolve([[0,_+.2*h],[.7*h,_+.9*h],[0,_+1.6*h]],6,{cz:g,col:Wh});for(let e of[-o*.25,0,o*.25])u.revolve([[1.27*h,e-.2*h],[1.27*h,e+.2*h]],8,{cz:g,col:f,cap0:!1,cap1:!1});return l.beam([0,0,g-+h],[0,0,-20],+h,+h,{cv:.2*h,col:.44,sub:10}),Cm({metal:l.build(Gh(c,{rust:.05})),"glow:deco":u.build(null,!0)},{openings:[],band:{yMin:v,yMax:_+2*h},extent:{halfWidth:a/2,zMin:-20,zMax:g+1.6*h},groundY:-o/2-50,fly:[0,-o/2-24]})}function eg(e={}){let{height:t=120,radius:n=14,ruin:r=.5,seed:i=1}=e,a=t,o=n,s=new Et(i*3571+9),c=new dt(i*61+8),l=new Fh,u=new Fh,d=new Fh,f=Math.max(.2*a,15),p=s.range(0,Xm),m=.92,h=o/14,g=Xm/8,_=Math.cos(Q/8),v=.15*a,y=.7*a,b=J(a/36,2.8,3.8),x=s.range(0,Xm),S=.5+r*.9,C=(e,t)=>{let n=(e-t)%Xm;return n>Q&&(n-=Xm),n<-Q&&(n+=Xm),n},w=e=>o*(1-.1*J((e-v)/(y-v),0,1)),T=(e,t,n=1)=>$m(m*n*(.86+.12*Z(e,t,1,i)),Z(e,t,2,i)-.5),E=e=>[Math.cos(e),0,-Math.sin(e)];l.prism(Nh(8,o*1.75,p),-f,.03*a,{taper:.98,col:T(0,90,.95),b1:.5*h,sub:8*h,cap0:!1}),l.prism(Nh(8,o*1.6,p),.03*a,v,{taper:.6875,col:T(1,90),b1:.4*h,sub:7*h,g0:.8,cap0:!1}),l.prism(Nh(8,o*1.18,p),v-.3*h,v+2.2*h,{col:T(2,90,1.06),b:.45*h}),l.prism(Nh(8,o,p),v+2.2*h,y,{taper:.9,col:$m(m*.93),sub:7*h,cap0:!1,cap1:!1,g0:.94});for(let e of[.36,.54]){let t=e*a;l.prism(Nh(8,w(t)+.75*h,p),t-+h,t+1*h,{col:T(3,e*100|0,1.05),b:.35*h})}let D=[Math.cos(Q/2+Q/8),Math.sin(Q/2+Q/8)],O=[Math.cos(Q/8),Math.sin(Q/8)],k=2*b,A=Math.floor((y-6.5*h-(v+2.2*h))/k);for(let e=0;e<8;e++)for(let t=0;t<A;t++){let n=v+2.2*h+t*k,r=w(n+k/2),i=(t+e&1?1.9:3.3)*h,a=.38*h,o=.7*h,s=(e,t)=>[r+D[0]*i+O[0]*t,e*(D[1]*i+O[1]*t)];l.at(Rh(p+e*g),()=>l.prism([s(1,a),[r+a/_,0],s(-1,a),s(-1,-o),[r-o/_,0],s(1,-o)],n+.08*h,n+k-.08*h,{b:.22*h,col:T(e,t,1.02),g0:.93}))}let j=(e,t,n,r,i)=>l.at(Rh(p+(e+.5)*g),()=>{let a=i*_,o=T(e,t|0,1.03);l.quadH([a+.05,t-n/2,-r/2],[a+.05,t-n/2,r/2],[a+.05,t+n/2,r/2],[a+.05,t+n/2,-r/2],[1,0,0],.1);for(let e of[-1,1])l.box(a+.1*h,t,e*(r/2+.6*h),.55*h,n/2+.3*h,.6*h,{b:.15*h,col:o});l.box(a+.2*h,t+n/2+.9*h,0,.7*h,.9*h,r/2+1.7*h,{b:.2*h,col:$(o,1.04)}),l.box(a+.3*h,t-n/2-.6*h,0,.85*h,.6*h,r/2+1.5*h,{b:.2*h,col:o,taper:[.7,1]})});for(let e=0;e<6;e++){let t=K(v+12*h,y-16*h,(e+s.range(.1,.9))/6);j((e*3+(i|0))%8,t,7*h,1.1*h,w(t))}let M=o*.82,N=w(y)*_,P=N+3.2*h,F=P/_,I=M*.6,L=y+1.6*h,ee=(e,t=.75)=>r>.15&&Math.abs(C(e,x))<S*t;for(let e=0;e<8;e++){let t=p+(e+.5)*g;if(ee(t))continue;let n=p+e*g,r=n+g,i=(e,t)=>[Math.cos(e)*t,-Math.sin(e)*t],a=T(e,70);l.prism([i(n,F),i(r,F),i(r,I),i(n,I)],y,L,{b:.3*h,col:$(a,1.04)}),l.at(Rh(t),()=>{let e=2*P*Math.tan(Q/8);for(let t of[-.34,0,.34])l.box(N+.6*h,y-2.7*h,t*e,.9*h,.9*h,.6*h,{col:$(a,.94),g0:.75}),l.box(N+1.2*h,y-.9*h,t*e,1.5*h,.9*h,.72*h,{col:a,g0:.75,b:.12*h});l.box(P-.65*h,L+1.1*h,0,.6*h,1.1*h,e/2-.15*h,{col:a,b1:.15*h,cap0:!1});for(let t of[-.3,.3])l.box(P-.65*h,L+2.9*h,t*e,.62*h,.75*h,e*.13,{col:$(a,1.03),b1:.15*h})})}{let e=y-6*h;u.prism(Nh(8,w(e)+.55*h,p),e-.7*h,e+.7*h,{b:.2*h,col:.52});for(let t=0;t<8;t++){let n=p+(t+.5)*g,r=(w(e)+.55*h)*_+.06;d.at(Rh(n),()=>d.quadH([r,e-.25*h,-1.6*h],[r,e-.25*h,1.6*h],[r,e+.25*h,1.6*h],[r,e+.25*h,-1.6*h],[1,0,0],$(Vh,.8)))}let t=0,n=-1;for(let e=0;e<8;e++){let r=Math.abs(C(p+(e+.5)*g,x+Q));(n<0||r<n)&&(n=r,t=e)}let r=v+3*h,i=e-.7*h,a=w(r)*_,o=w(i)*_;for(let e of[u,d])e.push(Rh(p+(t+.5)*g));u.beam([a+.15*h,r,-2.6*h],[o+.15*h,i,-2.6*h],.5*h,1.3*h,{up:[0,0,1],col:.5,sub:9}),d.quadH([a+.43*h,r+1,-2.85*h],[a+.43*h,r+1,-2.35*h],[o+.43*h,i-1,-2.35*h],[o+.43*h,i-1,-2.85*h],[1,0,0],$(Vh,.7),$(Vh,.7),Vh,Vh);for(let e of[u,d])e.pop()}let te=(M-.2*o)/M,R=L,z=[];for(let e=0;e<=16;e++){let t=p+(e>>1)*g,n=t+g,r=[Math.cos(t)*M,-Math.sin(t)*M],i=[Math.cos(n)*M,-Math.sin(n)*M];z.push(e&1?[(r[0]+i[0])/2,(r[1]+i[1])/2]:r)}let B=[];for(let e=0;e<16;e++){let t=p+(e+.5)*g/2,n=r*(.04+.9*Math.exp(-((C(t,x)/S)**2)))+r*.14*(.5+.5*c.noise2(Math.cos(t)*1.7,Math.sin(t)*1.7+3)),i=a-(a-y)*1.25*n;B.push(i>=a-b*.5?a:Math.max(R,R+Math.round((i-R)/b)*b))}let ne=(e,t)=>[z[e][0],t,z[e][1]],V=(e,t)=>[z[e][0]*te,t,z[e][1]*te];for(let e=0;e<16;e++){let t=B[e],n=(z[e][0]+z[e+1][0])/2,r=(z[e][1]+z[e+1][1])/2,i=[n,0,r],o=[-n,0,-r];if(t>R+.01){for(let n=R,r=0;n<t-.01;n+=b,r++){let a=Math.min(t,n+b),s=T(e,r+40,.98),c=$(s,.97);l.quadH(ne(e,n),ne(e+1,n),ne(e+1,a),ne(e,a),i,c,c,s,s),l.quadH(V(e,n),V(e+1,n),V(e+1,a),V(e,a),o,.4,.4,.5,.5)}if(l.quadH(ne(e,t),ne(e+1,t),V(e+1,t),V(e,t),[0,1,0],t>=a?.95:.74),t>=a){let t=1.07,n=.99,r=a-2.3*b,i=a-1.5*b,o=(e,t,n)=>[z[e][0]*n,t,z[e][1]*n];if(l.hexa([o(e,r,n),o(e+1,r,n),o(e+1,r,t),o(e,r,t),o(e,i,n),o(e+1,i,n),o(e+1,i,t),o(e,i,t)],T(e,60,.9),T(e,60,1.05)),e&1){let t=(t,n,r)=>[K(z[e][0],z[e+1][0],t)*r,n,K(z[e][1],z[e+1][1],t)*r];l.hexa([t(.12,a,te),t(.88,a,te),t(.88,a,1.02),t(.12,a,1.02),t(.12,a+1.3*b,te),t(.88,a+1.3*b,te),t(.88,a+1.3*b,1.02),t(.12,a+1.3*b,1.02)],T(e,61),T(e,61,1.05))}}}let s=(e+1)%16,c=B[s],u=Math.min(t,c),d=Math.max(t,c);if(d-u>.01){let i=(z[s][0]+z[s+1][0])/2,a=(z[s][1]+z[s+1][1])/2,o=t>c?1:-1;l.quadH(ne(e+1,u),V(e+1,u),V(e+1,d),ne(e+1,d),[(i-n)*o,0,(a-r)*o],.62,.5,.6,.72)}}l.prism(z.slice(0,16).map(e=>[e[0]*te,e[1]*te]),R-.4*h,R+.25*h,{col:.5,cap0:!1});for(let e=0;e<4;e++){let t=(e*2+1+(i|0))%8;p+(t+.5)*g;let n=R+(a-R)*.45;Math.min(B[t*2],B[t*2+1])>n+6*h&&j(t,n,6*h,+h,M)}{let e=a*(1.13-.3*r*r),t=+h;if(u.revolve([[t*1.6,R],[t*1.6,R+2*h],[t,R+3*h],[t*.8,K(R,e,.5)],[t*1.3,K(R,e,.5)],[t*1.3,K(R,e,.5)+1.2*h],[t*.75,K(R,e,.5)+1.2*h],[t*.45,e-1.5*h],[t*.9,e-1.5*h],[t*.9,e-.6*h],[t*.3,e]],6,{col:e=>.5+.14*(e%3==1),phase:p}),r<.8){d.revolve([[0,e+.4*h],[+h,e+1.8*h],[0,e+3.6*h]],4,{col:Vh,phase:p});for(let n of[K(R,e,.5)+.6*h])d.revolve([[t*1.34,n-.2*h],[t*1.34,n+.2*h]],6,{col:Vh,phase:p,cap0:!1,cap1:!1})}}let re=Math.round(10+r*28),ie=E(x);for(let e=0;e<re;e++){let t=x+s.range(-1,1)*(.45+S*.6),n=o*(1.25+2*s.next()**1.3),r=s.range(.6,1.25)*(e<5?1.7:1)*h,i=Math.max(0,1-(n-o*1.2)/(o*1.6)),a=Math.max(0,K(0,v*.5,i*i)*(n<o*1.7?1:.3))*s.range(.4,1)+r*.6;l.at(Bh(Math.cos(t)*n,a,-Math.sin(t)*n,s.range(-.5,.5),s.range(0,Q),s.range(-.5,.5)),()=>l.box(0,0,0,2.4*r,1.3*r,1.6*r,{b:e<8?.22*r:0,col:$m(m*s.range(.72,.92),s.range(-.5,.5)),g0:.8}))}return Kh(l,u,d,{stone:hh(c,0,a),metal:Gh(c,{rust:.1})},{openings:[],bury:f,breach:ie,breachAngle:x,footprint:o*1.75,rubbleRadius:o*3.3,top:a*1.16,fly:[o*3.5,a*.4]})}function tg(e={}){let{height:t=90,ruin:n=.15,seed:r=1}=e,i=t,a=Math.max(.2*i,15),o=new Et(r*389+1),s=new dt(r*89+7),c=new Fh,l=new Fh,u=new Fh,d=.93,f=i/90,p=i*.064,m=i*.036,h=Rh(o.range(0,Q/2));for(let e of[c,l,u])e.push(h);let g=(e,t=1)=>$m(d*t*(.87+.12*Z(e,3,0,r)),Z(e,4,0,r)-.5);[[2.5,-a,.022*i],[1.95,.022*i,.048*i],[1.5,.048*i,.078*i]].forEach(([e,t,n],r)=>c.box(0,(t+n)/2,0,p*e,(n-t)/2,p*e,{b1:.4*f,cv:.5*f,col:g(r,.95),sub:8*f,cap0:!1,g0:r?.9:.8}));let _=.078*i,v=.15*i,y=p*1.16;c.box(0,(_+v)/2,0,y,(v-_)/2,y,{b:.35*f,cv:.7*f,col:g(5),g0:.92}),l.box(0,K(_,v,.5),0,y+.12*f,.5*f,y+.12*f,{cv:.75*f,col:.5,cap0:!1,cap1:!1}),c.box(0,v+.5*f,0,y*.93,.5*f,y*.93,{b:.25*f,cv:.5*f,col:g(6,1.05)});let b=v+1*f,x=.9*i,S=[0];for(let e=1;e<6;e++)S.push(e/6+o.range(-.04,.04));S.push(1);let C=n>.5?Math.max(2,6-Math.round((n-.35)*5)):6,w=e=>K(p,m,(e-b)/(x-b)),T=b;for(let e=0;e<C;e++){let t=K(b,x,S[e])+.1*f,i=e===C-1&&C<6,a=i?K(b,x,K(S[e],S[e+1],.55)):K(b,x,S[e+1])-.1*f,o=w(t),s=w(a),d=[0,1,2,3].map(t=>(.3+(Z(e,t,6,r)<.3+n*.5?.6+1.6*Z(e,t,7,r)*(.6+n):.25*Z(e,t,8,r)))*f),p=[[o,o-d[0]],[o,-o+d[1]],[o-d[1],-o],[-o+d[2],-o],[-o,-o+d[2]],[-o,o-d[3]],[-o+d[3],o],[o-d[0],o]],m=(Z(e,2,0,r)-.5)*.3*f*(1+n*3),h=(Z(e,3,1,r)-.5)*.3*f*(1+n*3);c.at(Bh(m,0,h,0,(Z(e,1,0,r)-.5)*.03*(1+n*3),0),()=>{c.prism(p,t,a,{taper:s/o,ctr:[0,0],b:.22*f,col:g(10+e),sub:7*f,g0:.95,top:i?.7:1}),c.box(0,t-.1*f,0,o-.45*f,.12*f,o-.45*f,{col:.4,cap0:!1,cap1:!1});for(let n=0;n<4;n++){let i=Rh(n*Q/2);c.push(i),l.push(i),u.push(i);let d=(e,n,r=.06*f)=>[K(o,s,(e-t)/(a-t))+r,e,n],p=t+.8*f,m=a-.8*f,h=.3*f;u.quadH(d(p,-h),d(p,h),d(m,h),d(m,-h),[1,0,0],$(Vh,.75),$(Vh,.75),Vh,Vh);for(let e of[-1,1])l.hexa([d(p,e*h*1.3,-.05),d(p,e*h*2.3,-.05),d(p,e*h*2.3,.14*f),d(p,e*h*1.3,.14*f),d(m,e*h*1.3,-.05),d(m,e*h*2.3,-.05),d(m,e*h*2.3,.14*f),d(m,e*h*1.3,.14*f)],.5,.56);let g=2+(Z(e,n,20,r)*3|0);for(let t=0;t<g;t++){let i=K(p,m,(t+.3+.5*Z(e,n,t+21,r))/g),a=Z(e,n,t+31,r)>.5?1:-1,o=s*(.25+.35*Z(e,n,t+41,r)),c=.22*f,l=a*h*2.6,_=a*(h*2.6+o);if(u.quadH(d(i,l),d(i,_),d(i+c,_),d(i+c,l),[1,0,0],$(Vh,.8)),Z(e,n,t+51,r)>.4){let e=.55*f;u.quadH(d(i-e+c/2,_),d(i-e+c/2,_+a*e*2),d(i+e+c/2,_+a*e*2),d(i+e+c/2,_),[1,0,0],Vh)}else u.quadH(d(i,_),d(i,_-a*c),d(i+1.6*f,_-a*c),d(i+1.6*f,_),[1,0,0],$(Vh,.8))}c.pop(),l.pop(),u.pop()}}),T=a}for(let e=0;e<4;e++)u.at(Rh(e*Q/2),()=>{let e=y+.07*f,t=K(_,v,.5);for(let n of[-1,1]){let r=n*y*.5,i=.9*f,a=.2*f;u.quadH([e,t+.9*f,r-i],[e,t+.9*f,r+i],[e,t+.9*f+a,r+i],[e,t+.9*f+a,r-i],[1,0,0],$(Vh,.8)),u.quadH([e,t-.9*f-a,r-i],[e,t-.9*f-a,r+i],[e,t-.9*f,r+i],[e,t-.9*f,r-i],[1,0,0],$(Vh,.8))}});C===6&&(l.box(0,x+.35*f,0,m*1.1,.45*f,m*1.1,{b:.15*f,cv:.4*f,col:.52}),l.prism(Ph(m*1.02,m*1.02,.35*f),x+.8*f,i,{taper:.04,col:.68,cap0:!1,g0:.8}),u.revolve([[0,i+.008*i],[.014*i,i+.03*i],[0,i+.062*i]],4,{col:Vh,phase:Q/4}));for(let e of[c,l,u])e.pop();let E=Math.round(4+n*12);for(let e=0;e<E;e++){let t=o.range(0,Xm),n=p*o.range(2.9,5),r=o.range(.4,1)*(C<6&&e<3?2.2:1)*f;c.at(Bh(Math.cos(t)*n,r*.7,Math.sin(t)*n,o.range(-.5,.5),o.range(0,Q),o.range(-.5,.5)),()=>c.box(0,0,0,2.2*r,1.2*r,1.5*r,{b:.2*r,col:$m(d*o.range(.74,.92)),g0:.8}))}return Kh(c,l,u,{stone:hh(s,0,i),metal:Gh(s,{rust:.06})},{openings:[],bury:a,footprint:p*2.5,top:C===6?i*1.062:T,fly:[i*.4,i*.45]})}var ng={...dm,...Ym},rg=new v(0,1,0);function ig(e){let t=e.pal||{};return{rock:pu(`rock`,{color:new U(t.rock1??0x9a8a7c).lerp(new U(t.rock2??7825759),.45).multiplyScalar(e.rockGain??.82),roughness:.92},{t0:`cliff`,t1:`cliff`,s0:.03,s1:.03,nstr:1.15}),stone:pu(`stone`,{color:new U(e.stoneTint??0xd6ccb8),roughness:.9},{s0:.05,s1:.05}),metal:pu(`metal`,{color:new U(e.metalTint??8225934),roughness:.5,metalness:.7}),ice:new Gt({vertexColors:!0,color:0xbfe4ff,roughness:.18,metalness:0,emissive:1718874,emissiveIntensity:.5,envMapIntensity:1.6}),wood:new Gt({vertexColors:!0,color:6965808,roughness:.9}),dark:new Gt({vertexColors:!0,color:526603,roughness:1}),glow:new se({vertexColors:!0,toneMapped:!1})}}var ag=class{constructor(e){this.level=e,this.group=new t,e.root.add(this.group),this.mats=ig(e.def.biome),this.solid=[],this.count=0,this.tris=0,this.placed=[],this.passages=[],this.spans=[]}has(e){return typeof ng[e]==`function`}floor(e,t=0){let n=this.level.track.point(e,t,0);return this.level.terrain.height(n.x,n.z)}walls(e,t,n=700){let{track:r,terrain:i}=this.level,a=r.y(e)+t,o=r.heading(e),s=r.x(e),c=r.z(e),l={l:-n,r:n};for(let e of[-1,1])for(let t=6;t<n;t+=4)if(i.height(s-Math.cos(o)*t*e,c+Math.sin(o)*t*e)>a){e<0?l.l=-t:l.r=t;break}return l}narrow(e,t,n=90){let r=this.level.track,i=e,a=1e9;for(let o=e-n;o<=e+n;o+=26){if(o<r.s0+60||o>r.s1-60)continue;let e=this.walls(o,t),n=e.r-e.l+Math.abs(e.l+e.r)*.6;n<a&&(a=n,i=o)}return i}matrix(e,t,n,r=0,i=1){let a=this.level.track,o=a.point(e,t,0);return o.y=n,new z().compose(o,new ft().setFromAxisAngle(rg,a.heading(e)+r),new v(i,i,i))}pass(e,t,n,r,i){let a=new v(n,r,0).applyMatrix4(t),o=this.level.track.project(a.x,a.z,e);this.passages.push({s:o.s,pos:a,t:o.t,r:i})}openings(e){let t=e&&e.info&&e.info.openings||[],n=[];for(let e of t){let t=e.rx??e.halfWidth??20,r=e.crown===void 0?e.y??30:Math.max(e.crown*.5,(e.spring??e.crown*.6)*.7),i=e.crown===void 0?Math.min(t,e.ry??t)*.8:Math.min(t*.82,e.crown*.42);n.push({x:e.x,y:r,r:i,score:t-Math.abs(e.x)*.25-(e.broken?12:0)})}return n.sort((e,t)=>t.score-e.score),n}passAny(e,t,n){let r=n.map(n=>{let r=new v(n.x,n.y,0).applyMatrix4(t),i=this.level.track.project(r.x,r.z,e);return{s:i.s,pos:r,t:i.t,r:n.r}});r.length&&this.passages.push({...r[0],alts:r.slice(1)})}passAt(e,t,n,r){let i=this.level.track.point(e,t,n);this.passages.push({s:e,pos:i,t,r})}opening(e,t,n,r){let i=e&&e.info&&e.info.openings;if(i&&i.length){let e=null,t=-1e9;for(let n of i){let r=(n.rx??n.halfWidth??20)-Math.abs(n.x)*.25;r>t&&(t=r,e=n)}return e.crown===void 0?[e.x,e.y??n,Math.min(e.rx??r,e.ry??r)*.8]:[e.x,Math.max(e.crown*.5,(e.spring??e.crown*.6)*.7),Math.min((e.halfWidth??24)*.82,e.crown*.42)]}return[t,n,r]}add(e,t,n,r){if(e&&e.length){for(let n of e){let e=n.geometry;if(!e||!e.attributes.position||e.attributes.position.count===0)continue;let r=String(n.mat||`rock`).split(`:`)[0],i=this.mats[r]||this.mats.rock,a=new V(e,i);a.matrixAutoUpdate=!1,a.matrix.copy(t),a.matrixWorld.copy(t);let o=r===`glow`;a.castShadow=!o,a.receiveShadow=!o,e.boundingSphere||e.computeBoundingSphere(),this.group.add(a),this.tris+=(e.index?e.index.count:e.attributes.position.count)/3,n.solid!==!1&&!o&&this.addSolid(e,t)}this.count++,this.placed.push({s:r,type:n})}}addSolid(e,t){let n=e.index?e.toNonIndexed():e,r=n.attributes.position.array,i=new Float32Array(r.length),a=t.elements;for(let e=0;e<r.length;e+=3){let t=r[e],n=r[e+1],o=r[e+2];i[e]=a[0]*t+a[4]*n+a[8]*o+a[12],i[e+1]=a[1]*t+a[5]*n+a[9]*o+a[13],i[e+2]=a[2]*t+a[6]*n+a[10]*o+a[14]}this.solid.push(i),n!==e&&n.dispose()}build(e){let{track:t}=this.level,n=e.s,r=new Et(Math.floor(n*13+(e.seed||0)*977)),i=Math.floor(r.next()*1e6),a=this.level.def.biome.rockStyle||`granite`;if([`arch`,`bridge`,`viaduct`,`chain`,`wall`,`skybridge`,`stationArch`,`pipes`].includes(e.type)){if(n=this.narrow(n,t.val(`fly`,n)+20),this.spans.some(e=>Math.abs(e-n)<200))return!1;this.spans.push(n)}else if([`ring`,`ribs`,`beacon`].includes(e.type)){if(this.spans.some(e=>Math.abs(e-n)<170))return!1;this.spans.push(n)}let o=t.y(n),s=t.val(`fly`,n),c=(e,t)=>this.has(e)?ng[e]({seed:i,...t}):null;switch(e.type){case`arch`:{let t=e.height||J(s+50+r.range(-10,30),80,150),i=this.walls(n,t*.55),l=J((i.r-i.l)*1+30,120,520),u=this.matrix(n,(i.l+i.r)/2,Math.min(o,this.floor(n,(i.l+i.r)/2))-3);return this.add(c(`rockArch`,{span:l,height:t,thickness:22+l*.05,depth:34+l*.06,style:e.style||a}),u,`arch`,n),this.pass(n,u,0,t*.46,Math.min(l*.3,t*.42)),!0}case`bridge`:{let t=e.height||s+70+r.range(0,40),i=this.walls(n,t+8),l=J(i.r-i.l+20,120,560);return this.add(c(`rockBridge`,{span:l,thickness:18+l*.03,width:36+r.range(0,20),style:e.style||a}),this.matrix(n,(i.l+i.r)/2,o+t),`bridge`,n),this.passAt(n,J((i.l+i.r)/2,-40,40),Math.max(34,t-l*.07-40),30),!0}case`pillar`:{let i=e.t??r.range(-.5,.5)*t.val(`w`,n);return this.add(c(`rockPillar`,{height:e.height||r.range(120,230),radius:e.radius||r.range(16,28),style:e.style||(a===`sandstone`?r.pick([`hoodoo`,`spire`,`stack`]):a===`ice`?`ice`:r.pick([`spire`,`column`,`stack`]))}),this.matrix(n,i,this.floor(n,i)-2,r.range(0,6.28)),`pillar`,n),!0}case`fin`:{let i=e.side||r.sign(),o=this.walls(n,40),s=i>0?o.r-30:o.l+30,l=J(t.val(`w`,n)*.9,80,190);return this.add(c(`rockFin`,{length:l,height:r.range(90,150),thickness:14,style:e.style||a}),this.matrix(n,s-i*l*.3,this.floor(n,s)-2,r.range(-.25,.25)),`fin`,n),!0}case`overhang`:{let t=e.side||r.sign(),i=s+30+r.range(0,40),l=this.walls(n,i),u=t>0?l.r:l.l,d=r.range(40,70);return this.add(c(`overhang`,{width:r.range(70,120),reach:d,thickness:14,style:e.style||a}),this.matrix(n,u,o+i,t>0?0:Math.PI),`overhang`,n),!0}case`cave`:{let n=e.s,r=e.s1,i=[];for(let a=n;a<=r+1;a+=26){let n=this.walls(a,45),r=J((n.r-n.l)/2+26,70,190),o=t.point(a,(n.l+n.r)/2,-4);i.push({c:o,right:t.right(a),up:rg.clone(),halfWidth:r,height:e.height||J(s+62,100,150)})}this.add(c(`caveShell`,{rings:i,style:e.style||a}),new z,`cave`,(n+r)/2);for(let t=n+30;t<r;t+=190){let n=this.walls(t,45);this.passAt(t,(n.l+n.r)/2,(e.height||J(s+62,100,150))*.42,30)}return!0}case`viaduct`:{let i=e.height||J(s+85+r.range(0,40),130,210),a=this.walls(n,i*.8),l=J(a.r-a.l+40,200,620),u=Math.max(2,Math.round(l/150)),d=this.matrix(n,(a.l+a.r)/2,o-2),f=c(`viaduct`,{span:l,height:i,arches:u,deckWidth:22,ruin:e.ruin??r.range(.1,.55)});if(this.add(f,d,`viaduct`,n),f){let e=this.openings(f),r=f.info&&f.info.top||i+14;r+34<Math.max(120,t.val(`rim`,n)*.66)-12&&e.push({x:0,y:r+34,r:30}),e.length&&this.passAny(n,d,e)}return!0}case`ring`:{let i=e.radius||r.range(48,66),a=e.t??r.range(-.25,.25)*t.val(`w`,n),o=this.matrix(n,a,this.floor(n,a)+i+14),s=c(`colossusRing`,{radius:i,tube:i*.15,ruin:e.ruin??r.range(.05,.4)});return this.add(s,o,`ring`,n),s&&this.pass(n,o,0,0,i*.85*.8),!0}case`beacon`:{let t=e.radius||48;return this.add(c(`relayBeacon`,{radius:t}),this.matrix(n,0,Math.max(o+s+10,this.floor(n,0)+t*1.45)),`beacon`,n),!0}case`tower`:case`pylon`:case`obelisk`:{let i=e.side||r.sign(),a=t.val(`w`,n),o=e.t??i*r.range(.62,.95)*a;if(this.spans.some(e=>Math.abs(e-n)<170))return!1;let s=e.type===`tower`?`ruinTower`:e.type,l=e.type===`tower`?{height:r.range(90,150),radius:r.range(12,17),ruin:r.range(.2,.7)}:e.type===`pylon`?{height:r.range(120,180)}:{height:r.range(70,120)};return this.add(c(s,l),this.matrix(n,o,this.floor(n,o)-1.5,r.range(0,6.28)),e.type,n),!0}case`chain`:{let t=e.height||s+62+r.range(0,30),i=this.walls(n,t),a=J(i.r-i.l+16,120,520),l=J(a*.12,18,46),u=c(`chainSpan`,{span:a,sag:l,link:a>300?9:7});return this.add(u,this.matrix(n,(i.l+i.r)/2,o+t),`chain`,n),u&&this.passAt(n,J((i.l+i.r)/2,-30,30),Math.max(32,t-l-34),30),!0}case`ribs`:{let r=J(t.val(`w`,n)*.62,70,120),i=c(`wreckRibs`,{count:e.count||8,radius:r,spacing:46});return this.add(i,this.matrix(n,0,o-3),`ribs`,n),i&&(this.passAt(n+20,0,r*.4,28),this.passAt(n+(e.count||8)*46-40,0,r*.4,28)),!0}case`wall`:{let e=this.walls(n,30),t=J(e.r-e.l+20,120,420),i=r.range(62,88),a=this.matrix(n,(e.l+e.r)/2,o-2),s=c(`ruinWall`,{length:t,height:i,thickness:9,openings:Math.max(1,Math.round(t/120)),ruin:r.range(.2,.6)});if(this.add(s,a,`wall`,n),s){let t=s.info&&s.info.openings&&s.info.openings.length?this.opening(s,0,28,17):null;t&&t[2]>=25?this.pass(n,a,t[0],t[1],t[2]):this.passAt(n,J((e.l+e.r)/2,-30,30),i+42,30)}return!0}case`skybridge`:{let t=e.height||s+r.pick([-34,44,62,85]),i=this.walls(n,Math.max(20,t)),a=c(`skyBridge`,{span:J(i.r-i.l+14,80,420),deck:15,color:r.pick([0xff2a8c,1630463,0xffa020,0x9a5cff])});return this.add(a,this.matrix(n,(i.l+i.r)/2,o+t),`skybridge`,n),a&&this.passAt(n,J((i.l+i.r)/2,-40,40),t>s?Math.max(30,t-42):t+44,30),!0}case`sign`:{let t=e.side||r.sign(),i=s+r.range(-10,70),a=this.walls(n,i),l=t>0?a.r-6:a.l+6;return this.add(c(`holoSign`,{width:r.range(46,80),height:r.range(28,44),color:r.pick([0xff2a8c,1630463,0xffa020,0x9a5cff])}),this.matrix(n,l,o+i,t>0?Math.PI/2:-Math.PI/2),`sign`,n),!0}case`stationArch`:{let e=this.walls(n,50),t=J(e.r-e.l+30,120,420),r=J(s+70,110,170),i=this.matrix(n,(e.l+e.r)/2,o-2),a=c(`stationArch`,{span:t,height:r,depth:26});if(this.add(a,i,`stationArch`,n),a){let[e,t,o]=this.opening(a,0,r*.38,28);this.pass(n,i,e,t,o)}return!0}case`pipes`:{let t=e.height||s+r.pick([-36,46,70]),i=this.walls(n,Math.max(16,t)),a=c(`pipeRun`,{span:J(i.r-i.l+16,100,420),radius:r.range(3.5,6),count:r.int(2,4)});return this.add(a,this.matrix(n,(i.l+i.r)/2,o+t),`pipes`,n),a&&this.passAt(n,J((i.l+i.r)/2,-40,40),t>s?Math.max(30,t-40):t+42,30),!0}default:return!1}}async buildAll(e,t){let n=0,r=performance.now();for(let i of e){try{this.build(i)}catch(e){console.warn(`set-piece failed`,i.type,e)}n++,performance.now()-r>60&&(t&&t(n/e.length),await hu(),r=performance.now())}}finish(){let e=this.level,t=0;for(let e of this.solid)t+=e.length;if(!t){e.bvh=null,e.blocked=()=>!1;return}let n=new Float32Array(t),r=0;for(let e of this.solid)n.set(e,r),r+=e.length;this.solid=null;let i=new ut;i.setAttribute(`position`,new ht(n,3)),e.bvh=new um(i,{maxLeafTris:8});let a={};e.blocked=(t,n)=>!!e.bvh.closestPointToPoint(t,a,0,n)}},og={gorge:{fill:[`arch`,`viaduct`,`ring`,`chain`,`bridge`,`tower`,`pylon`,`obelisk`,`overhang`,`wall`],w:[3,2.2,1.6,1.2,1.4,1.2,1,.8,1.2,.8]},heights:{fill:[`arch`,`bridge`,`viaduct`,`chain`,`pylon`,`ring`,`overhang`,`pillar`,`tower`],w:[2.6,2.2,1.8,1.2,1.2,1.2,1.4,1.2,.8]},wastes:{fill:[`arch`,`fin`,`bridge`,`pillar`,`overhang`,`obelisk`,`chain`,`ring`],w:[3.4,1.6,2,2,1.6,.8,.8,.8]},quarter:{fill:[`skybridge`,`sign`,`pylon`,`ring`,`skybridge`,`sign`],w:[3,2.4,.8,.8,2,2]},ring:{fill:[`stationArch`,`pipes`,`pylon`,`stationArch`,`pipes`,`ribs`],w:[2.6,2.6,.8,2,2,.6]}};function sg(e){let t=e.track,n=e.def,r=og[n.id]||og.gorge,i=new Et((n.seed||1)*7717+3),a=[],o=[],s=(e,t)=>o.every(([n,r])=>e+t<n||e-t>r),c=(e,t=90)=>{a.push(e),o.push([e.s-t,(e.s1||e.s)+t])},l=!n.biome.city;for(let e of t.tags){let r=(e.s0+e.s1)/2;if(e.tag===`cave`&&l&&c({type:`cave`,s:e.s0+120,s1:e.s1-160},60),e.tag===`cave`&&!l)for(let t=e.s0+80;t<e.s1-60;t+=170)c({type:n.id===`ring`?`stationArch`:`skybridge`,s:t},40);e.tag===`ark`&&c({type:`ribs`,s:r-180,count:9},230),e.tag===`lake`&&l&&(c({type:`ring`,s:r,t:0,radius:64},120),c({type:`viaduct`,s:e.s1-150},80)),e.tag===`lake`&&n.id===`quarter`&&c({type:`ring`,s:r,t:0,radius:60},120),e.tag===`slot`&&l&&(c({type:`arch`,s:e.s0+160},80),c({type:`bridge`,s:r+40},80)),e.tag===`finish`&&c({type:`beacon`,s:t.s1,radius:50},160)}let u=t.s0+420,d=0;for(let e of r.w)d+=e;let f=``;for(;u<t.s1-260;){if(s(u,110)){let e=i.next()*d,n=r.fill[0];for(let t=0;t<r.fill.length;t++)if(e-=r.w[t],e<=0){n=r.fill[t];break}n===f&&(n=r.fill[(r.fill.indexOf(n)+1+i.int(0,2))%r.fill.length]),f=n;let a=t.val(`w`,u);(n===`ring`||n===`wall`||n===`ribs`)&&a<100&&(n=l?`arch`:r.fill[0]),n===`fin`&&a<110&&(n=`overhang`),n===`pillar`&&(a<120||t.val(`spires`,u)>.2)&&(n=`overhang`),c({type:n,s:u},100)}u+=i.range(350,480)}let p=a.map(e=>e.s1?(e.s+e.s1)/2:e.s).sort((e,t)=>e-t);for(let e=0;e+1<p.length;e++){if(p[e+1]-p[e]<380)continue;let t=(p[e]+p[e+1])/2;l&&i.chance(.7)&&a.push({type:i.pick([`pylon`,`obelisk`,`tower`]),s:t+i.range(-20,20),seed:5}),!l&&n.id===`quarter`&&i.chance(.9)&&a.push({type:`sign`,s:t+i.range(-30,30),seed:5}),!l&&n.id===`ring`&&i.chance(.5)&&a.push({type:`pylon`,s:t,seed:5})}return a.sort((e,t)=>e.s-t.s),a}function cg(e,t,n){let r=n.mats,i=new z,a=new ft,o=new v,s=new v,{track:c,terrain:l,def:u}=e,d=u.biome;if(d.city||!l||typeof ng.boulder!=`function`)return;let f=d.rockStyle||`granite`,p=new Et(4242+(u.seed||1)),m=e=>e&&e.find(e=>e.mat===`rock`||e.mat===`ice`),h=(e,t,n)=>{let i=[];for(let a=0;a<t;a++){let t=m(ng[e](n(a,0))),o=null;try{o=m(ng[e](n(a,1)))}catch{o=null}t&&i.push({lods:o&&o.geometry!==t.geometry?[{geometry:t.geometry},{geometry:o.geometry}]:[{geometry:t.geometry}],material:r.rock})}return i},g=h(`boulder`,4,(e,t)=>({radius:1,style:f,seed:31+e*17,lod:t})),_=typeof ng.cliffChunk==`function`?h(`cliffChunk`,3,(e,t)=>({width:60,height:80,depth:30,style:f,seed:77+e*13,lod:t})):[],y=new U,b=new v,x=e.q.scatter;for(let e=0;e<c.length;e+=9){let r=c.val(`w`,e),u=c.val(`run`,e),d=c.heading(e);for(let n=0;n<3;n++)if(g.length&&p.chance(.6*x)){let n=p.sign()*(p.chance(.75)?r*p.range(.85,1.25):r*p.range(.2,.85)),i=c.x(e)-Math.cos(d)*n,a=c.z(e)+Math.sin(d)*n;if(l.mask(i,a,2)<.5){let o=l.height(i,a);l.normal(i,a,b,6);let s=p.chance(.16)?p.range(7,15):p.range(2.2,6.5),c=p.int(0,g.length-1);if(y.setScalar(.8+p.next()*.3),t.addRock(`boulder`+c,g[c],e,i,o-s*.3,a,p.range(0,6.28),s,y,b.clone(),.6,{lodDist:420,sy:p.range(.7,1.1)}),s>3&&Math.abs(n)<r+40){let e=Math.floor(i/t.cell)+`,`+Math.floor(a/t.cell),n=t.treeGrid.get(e);n||t.treeGrid.set(e,n=[]),n.push({x:i,z:a,y:o-s*.3,h:s*1.5,r:s*.9,tr:s*.85,solid:!0})}}}for(let f=0;f<2;f++)if(_.length&&p.chance(.34*x)){let f=p.sign(),m=p.range(10,Math.min(190,c.val(`rim`,e)*.7)),h=c.y(e)+m,g=0;for(g=r*.6;g<r+u*1.6&&!(l.height(c.x(e)-Math.cos(d)*g*f,c.z(e)+Math.sin(d)*g*f)>h);g+=5);let v=c.x(e)-Math.cos(d)*g*f,x=c.z(e)+Math.sin(d)*g*f;if(l.normal(v,x,b,10),b.y<.82){let c=Math.atan2(b.x,b.z),l=p.range(.45,1.25)*J(r/110,.45,1),u=p.int(0,_.length-1);y.setScalar(.85+p.next()*.25);let d=v-b.x*4*l,f=h-34*l,m=x-b.z*4*l;t.addRock(`chunk`+u,_[u],e,d,f,m,c,l,y,null,0,{lodDist:520});let g=_[u].lods[_[u].lods.length-1].geometry;n.addSolid(g,i.compose(o.set(d,f,m),a.setFromAxisAngle(rg,c),s.set(l,l,l)))}}}}async function lg(e,t){let{track:n,terrain:r,def:i,env:a}=e,o=nd(n,r,a,i.biome);o&&(e.root.add(o),e.water=o,e.updaters.push((e,t)=>o.userData.update(t))),e.waterY=(e,t,r)=>n.val(`river`,r)>.5?n.y(r)-td:-1e9,e.bvh=null,e.trees=null,e.blocked=()=>!1,t(.55,`Raising the ruins`),await hu();let s=e.setpieces=new ag(e);await s.buildAll(sg(e),e=>t(.55+e*.2,`Raising the ruins`));let c=e.scatter=new Nc(e,e.q);cg(e,c,s),s.finish(),pd(e,{seed:i.seed||1}),t(.8,`Growing the forests`),await hu(),i.biome.flora&&c.buildFlora(i.biome.flora),c.finalize()}var ug=new v,dg=new v,fg=new v,pg=new E,mg=new v(0,1,0),hg=new z,gg=new z,_g={low:{maxTexels:3e6,clipN:80,clipLevels:6,scatter:.35,treeDist:900,lodK:.6},medium:{maxTexels:6e6,clipN:104,clipLevels:6,scatter:.65,treeDist:1300,lodK:.7},mhigh:{maxTexels:1e7,clipN:128,clipLevels:6,scatter:1,treeDist:1800,lodK:.8},high:{maxTexels:1e7,clipN:128,clipLevels:6,scatter:1,treeDist:1800},ultra:{maxTexels:13e6,clipN:160,clipLevels:6,scatter:1.3,treeDist:2400}},vg=class e{constructor(e){fc(),this.renderer=e,e.setAtmosphere&&e.setAtmosphere(oc,`
  uniform vec3 uAtSunDir; uniform vec3 uAtSunCol; uniform vec3 uAtFogCol;
  uniform vec4 uAtFog; uniform vec4 uAtFog2; uniform vec4 uAtMist; uniform vec3 uAtMistCol; uniform vec4 uAtBand; uniform vec4 uAtBand2; uniform vec4 uAtBandW; uniform sampler2D tAtSky; uniform vec4 uAtSky; uniform vec2 uAtSkyFar; uniform sampler2D tAtShadow; uniform vec4 uAtMap; uniform vec4 uAtShadow;
  float atSunVis(vec3 wp) {
    if (uAtShadow.x < 0.5) return 1.0;
    vec2 uv = (wp.xz - uAtMap.xy) * uAtMap.zw;
    float S = texture2D(tAtShadow, uv).r + uAtShadow.y;
    float edge = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    float v = smoothstep(S - uAtShadow.z, S + uAtShadow.z * 1.6, wp.y);
    return mix(1.0, v, edge);
  }
  float atErf(float x){ float t = 1.0 / (1.0 + 0.47047 * abs(x)); float y = 1.0 - t * (0.3480242 + t * (-0.0958798 + t * 0.7478556)) * exp(-x * x); return sign(x) * y; }
  float atBH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float atBN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(atBH(i), atBH(i + vec2(1, 0)), u.x), mix(atBH(i + vec2(0, 1)), atBH(i + vec2(1, 1)), u.x), u.y); }
  // optical depth of one band along cam -> wp (dist m, direction rd)
  float atBand(vec4 B, vec3 cam, vec3 rd, float dist) {
    if (B.x <= 0.0) return 0.0;
    float y0 = cam.y, y1 = cam.y + rd.y * dist, dy = y1 - y0, h = B.z;
    // banks: the noise where the ray is nearest the band's centre (two octaves, drifting)
    float k = clamp(0.5 + ((B.y - y0) - 0.5 * dy) * dy / (dy * dy + h * h * 0.25), 0.0, 1.0);   // [karstv2] continuous across the horizon (the switch at |dy| 0.5 drew a hard line at eye level)
    vec2 q = (cam.xz + rd.xz * dist * k + uAtBandW.xy) * uAtBandW.z;
    float n = atBN(q) * 0.65 + atBN(q * 2.7 + 5.3) * 0.35;
    // [karstv2] the band's centre heaves up and down over the land (uAtBandW.w m): no flat cloud floor seen edge-on
    float yc = B.y + uAtBandW.w * (atBN(q * 0.43 + 2.1) * 1.4 + n * 0.6 - 1.0);
    float tau = abs(dy) < 0.5 ? B.x * dist * exp(-pow((0.5 * (y0 + y1) - yc) / h, 2.0))
                              : B.x * dist * 0.886227 * h / dy * (atErf((y1 - yc) / h) - atErf((y0 - yc) / h));
    return max(tau, 0.0) * mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, B.w);
  }
  vec4 atFog(vec3 wp, vec3 cam) {
    vec3 rd = wp - cam; float dist = length(rd); rd /= max(dist, 1e-3);
    float b = uAtFog.y;
    float ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y;
    float hf = uAtFog.x / b * exp(-(cam.y - uAtFog.z) * b) * (1.0 - exp(-dist * ry * b)) / ry;
    float f = 1.0 - exp(-(max(hf, 0.0) + uAtFog2.x * dist));
    f = min(f, uAtFog.w);
    float s = pow(max(dot(rd, uAtSunDir), 0.0), uAtFog2.y);
    vec3 c = mix(uAtFogCol, uAtSunCol, s * uAtFog2.z * (1.0 - uAtFog2.w));   // w = 1: the sun term is added (shadowed) by the post haze pass
    if (uAtMist.x > 0.0) {   // [atmo] the low mist layer, integrated along the ray like the height fog; laid over it
      float mb = uAtMist.y, hm = uAtMist.x / mb * exp(min(-(cam.y - uAtMist.z) * mb, 30.0)) * (1.0 - exp(min(-dist * ry * mb, 60.0))) / ry;
      float fm = min(1.0 - exp(-max(hm, 0.0)), uAtMist.w);
      vec3 mc = mix(uAtMistCol, uAtSunCol, s * uAtFog2.z * 0.6 * (1.0 - uAtFog2.w));
      c = (c * f + mc * fm) / max(f + fm, 1e-4); f = f + fm - f * fm;
    }
    if (uAtBand.x > 0.0) {   // [karst] the cloud bands, mixed in like the mist
      float tb = atBand(uAtBand, cam, rd, dist) + atBand(uAtBand2, cam, rd, dist), fb = 1.0 - exp(-tb);
      vec3 bc = mix(uAtMistCol, uAtSunCol, s * uAtFog2.z * 0.5 * (1.0 - uAtFog2.w));
      c = (c * f + bc * fb) / max(f + fb, 1e-4); f = f + fb - f * fb;
    }
    if (uAtSky.x > 0.0) {
      if (uAtSkyFar.y > 0.0) f = max(f, smoothstep(uAtSkyFar.x, uAtSkyFar.y, dist));
      float az = atan(rd.x, -rd.z) - uAtSky.y;
      vec2 puv = vec2(fract(az / 6.2831853 + 0.5), 0.5 + (0.03 + uAtSky.z) / 3.14159265);
      puv.x = clamp(puv.x, 0.002, 0.998);
      vec3 sk = pow(textureLod(tAtSky, puv, 0.0).rgb, vec3(2.2)) * 1.6 * uAtSky.w;
      c = mix(c, sk, uAtSky.x * smoothstep(0.15, 0.8, f));
    }
    return vec4(c, f);
  }
`),this.scene=new St,this.scene.fog=new je(0x9a8aa0,1e-4),this.sky=new Uc,this.scene.add(this.sky.mesh),this.sun=new o(0xffffff,3),this.scene.add(this.sun),this.scene.add(this.sun.target),this.scene.onAfterRender=()=>{let e=this._xs;if(e&&e.due&&!this._xsHold){e.due=!1;try{this.updateExtraShadows(e.focus,e.camera)}catch(e){this.farOn=this.lampOn=!1,oc.uniforms.uAtFar.value.x=0,oc.uniforms.uAtLamp.value.w=0,this._xsWarned||(this._xsWarned=!0,console.warn(`[level] extra shadow maps disabled`,e))}}},e.setSun&&e.setSun(this.sun),this.hemi=new Ot(8952268,3351074,1),this.scene.add(this.hemi),this.weather=new ku(this.scene),this.root=null,this.def=null,this.env={},this.updaters=[]}dispose(){if(this.terrain&&(this.terrain.dispose(),this.terrain=null),this.root){this.scene.remove(this.root);let e=new Set,t=new Set,n=e=>{e&&e.isTexture&&!e.isRenderTargetTexture&&t.add(e)};this.root.traverse(t=>{t.geometry&&t.geometry.dispose(),(t.isInstancedMesh||t.isBatchedMesh)&&t.dispose&&t.dispose(),t.material&&(Array.isArray(t.material)?t.material:[t.material]).forEach(t=>e.add(t))}),e.forEach(e=>{for(let t in e)n(e[t]);if(e.uniforms)for(let t in e.uniforms){let r=e.uniforms[t];r&&r.value&&(Array.isArray(r.value)?r.value.forEach(n):n(r.value))}e.dispose()}),t.forEach(e=>e.dispose()),this.root=null}this.setupExtraShadows(null,0),this.lamps=[],this.lampHeads=[],this.updaters=[]}async load(e,n,r,i=()=>{}){this.dispose(),this.def=e;let a=this.q=(this.renderer&&this.renderer.qualityName===`mhigh`&&n===`high`?_g.mhigh:_g[n])||_g.high;this.root=new t,this.scene.add(this.root),i(.05,`Charting the line`),await hu(),this.track=new Fu(e.track),e.track.post&&e.track.post(this.track),this.setEnvironment(e.env),i(.15,`Raising the mountains`),await hu(),this.terrain=new Ju(this.renderer.gl,this.track,e.biome,{sunDir:this.env.sunDir,maxTexels:a.maxTexels,clipN:a.clipN,clipLevels:a.clipLevels,...e.terrain||{}}).bake(),this.root.add(this.terrain.mesh),i(.5,`Filling the valley`),await hu(),await(e.buildContent||lg)(this,i),this.setupShadows(r),this.buildEnvironmentMap(),i(1,`Ready`)}polish(e=this.renderer.q){let t=this.renderer;if(!t.photoreal)return;let n=!!(e&&e.photo&&e.photo.msaa&&!e.photo.taa);this.scene.traverse(e=>{let t=e.material;if(t){for(let e of Array.isArray(t)?t:[t])e.alphaTest>0&&!e.transparent&&e.alphaToCoverage!==n&&(e.alphaToCoverage=n,e.needsUpdate=!0);e.castShadow&&!Array.isArray(t)&&t.name===`grasscards`&&(e.castShadow=!1)}});let r=this.env.haloGain??1,i=this.lampHeads&&this.lampHeads.length?this.lampHeads:null;if(!i){let e=(this.solids||[]).filter(e=>e.r!==void 0);i=(this.lamps||[]).map(t=>{let n=null,r=900;for(let i of e){let e=(i.x-t.position.x)**2+(i.z-t.position.z)**2;e<r&&(r=e,n=i)}return{position:n?new v(n.x,t.position.y+1,n.z):t.position,color:t.color}})}t.setLamps(i.map(e=>({position:e.position,radius:e.radius||.45,color:new U(e.color??0xfff0d4).multiplyScalar(r)})))}setEnvironment(e){let t=this.env={...e};t.sunDir=t.sunDir.clone().normalize(),this.sky.set(t),this.sun.color.set(t.sunColor??0xffffff),this.sun.intensity=t.sunIntensity??3,this.hemi.color.set(t.hemiSky??8952268),this.hemi.groundColor.set(t.hemiGround??4469538),this.hemi.intensity=t.ambient??1,mc(t),oc.uniforms.uAtFog.value.z=this.track?this.track.bounds.minY:0,oc.uniforms.uAtMist.value.z=(this.track?this.track.bounds.minY:0)+(t.mistBase??0);let n=this.renderer;n.fx.uRayStr.value=t.rays??.8,n.fx.uRayColor.value.set(t.rayColor??0xffffff),n.grade.uContrast.value=t.contrast??1.08,n.grade.uSaturation.value=t.saturation??1.1,t.shadowTint&&n.grade.uShadowTint.value.setRGB(...t.shadowTint),t.highTint&&n.grade.uHighTint.value.setRGB(...t.highTint),t.bloom&&n.setBloom(...t.bloom),n.setLook&&n.setLook(t),this.weather.set(t.weather&&t.weather!==`none`?t.weather:null,t.weatherColor)}buildEnvironmentMap(){let e=this.renderer.gl;this.pmrem||(this.pmrem=new _n(e));let t=new St;t.add(new V(this.sky.mesh.geometry,this.sky.mesh.material));let n=e.toneMapping;this.envRT&&this.envRT.dispose();let r=this.sky.uniforms.uGrade&&this.sky.uniforms.uGrade.value,i=this.env.envTint||[1,1,1];r&&r.set(i[0],i[1],i[2],this.env.envSat??1),this.envRT=this.pmrem.fromScene(t,.03,.1,5e3),r&&r.set(1,1,1,1),e.toneMapping=n,this.scene.environment=this.envRT.texture,this.scene.environmentIntensity=this.env.envIntensity??.5}setupShadows(e){this.polish(e);let t=!!(e&&e.shadows)&&!((this.env&&this.env.shadowMinSize||0)>(e&&e.shadowSize||0)),n=this.renderer.gl;if(n.shadowMap.enabled=t,n.shadowMap.type=1,this.sun.castShadow=t,!t){this.setupExtraShadows(null,0);return}let r=this.sun.shadow,i=e.shadowSize||2048;r.mapSize.set(i,i),r.map&&(r.map.dispose(),r.map=null);let a=this.shadowExtent=this.def&&this.def.shadowExtent?this.def.shadowExtent:Math.min(e.shadowExtent||500,420);r.camera.left=-a,r.camera.right=a,r.camera.top=a,r.camera.bottom=-a;let o=!!(this.def&&this.def.shadowExtent),s=o&&this.renderer.photoreal;this.shadowDist=s?450:2500,r.camera.near=s?1:10,r.camera.far=s?900:5e3,r.camera.updateProjectionMatrix(),this.setupExtraShadows(e,a),r.bias=s?-6e-5:o?-25e-5:-4e-4,r.normalBias=s?.045:o?.06:1,r.radius=o?this.renderer.photoreal?2.2*i/2048:1.6:2.5}shadowPlaceholder(){if(e._shPh)return e._shPh.depthTexture;let t=new Ut(1,1);t.compareFunction=515;let n=e._shPh=new Wt(1,1,{depthBuffer:!0,depthTexture:t}),r=this.renderer&&this.renderer.gl;if(r){let e=r.getRenderTarget();r.setRenderTarget(n),r.clear(!0,!0,!1),r.setRenderTarget(e)}return t}setupExtraShadows(e,t){let n=oc.uniforms,r=e&&e.photo||{};for(let e of[`farSun`,`lampSpot`]){let t=this[e];t&&t.shadow.map&&(t.shadow.map.depthTexture&&t.shadow.map.depthTexture.dispose(),t.shadow.map.dispose(),t.shadow.map=null)}let i=this.shadowPlaceholder();if(n.uAtFar.value.x=0,n.tAtFar.value=i,n.uAtLamp.value.w=0,n.tAtLamp.value=i,this.farOn=!1,this.lampOn=!1,e&&this.renderer.photoreal&&this.def&&this.def.shadowExtent){if((r.farShadow|0)>0&&(this.env.farShadow??1)>0&&(this.env.sunIntensity??3)>1){let e=this.farSun||(this.farSun=new o),i=e.shadow,a=this.farExtent=this.env.farShadowExtent??400;e.castShadow=!0,i.mapSize.set(r.farShadow,r.farShadow),i.autoUpdate=!1,i.needsUpdate=!0,i.camera.left=-a,i.camera.right=a,i.camera.top=a,i.camera.bottom=-a,i.camera.near=1,i.camera.far=1400,i.camera.updateProjectionMatrix(),n.uAtFar.value.set(0,t/(2*a),1/r.farShadow,9e-4),this.farOn=!0,this.farC=null}if((r.lampShadow|0)>0&&this.lamps&&this.lamps.length&&(this.env.lampShadow??1)>0){let e=this.lampSpot||(this.lampSpot=new gt),t=e.shadow;e.castShadow=!0,t.mapSize.set(r.lampShadow,r.lampShadow),n.uAtFarC.value.z=1/r.lampShadow,n.uAtFarC.value.w=.004,this.lampOn=!0}}}updateExtraShadows(e,t){let n=this.renderer.gl,r=oc.uniforms;if(n.shadowMap.enabled&&this.sun.shadow&&this.sun.shadow.map){if(this.farOn){let i=this.farSun,a=i.shadow,o=this.farExtent,s=this.env.sunDir,c=2*o/a.mapSize.x*(this.renderer.q.photo&&this.renderer.q.photo.farStep||41),l=hg.lookAt(ug.set(0,0,0),dg.copy(s).negate(),mg),u=gg.copy(l).invert(),d=fg.copy(e);t.getWorldDirection(dg),dg.y=0,dg.lengthSq()>1e-4&&d.addScaledVector(dg.normalize(),o*.45),d.applyMatrix4(u),d.x=Math.round(d.x/c)*c,d.y=Math.round(d.y/c)*c,(!this.farC||Math.abs(d.x-this.farC.x)>.001||Math.abs(d.y-this.farC.y)>.001||a.needsUpdate)&&(this.farC=this.farC||new v,this.farC.copy(d),d.applyMatrix4(l),i.target.position.copy(d),i.position.copy(d).addScaledVector(s,700),i.updateMatrixWorld(),i.target.updateMatrixWorld(),a.needsUpdate=!0,n.shadowMap.needsUpdate=!0,n.shadowMap.render([i],this.scene,t),a.needsUpdate=!1,r.tAtFar.value=a.map?a.map.depthTexture:this.shadowPlaceholder(),r.uAtFarMat.value.copy(a.matrix),r.uAtFar.value.x=+!!a.map,this.farRenders=(this.farRenders||0)+1),pg.set(this.sun.target.position.x,this.sun.target.position.y,this.sun.target.position.z,1).applyMatrix4(a.matrix),r.uAtFarC.value.x=pg.x,r.uAtFarC.value.y=pg.y}if(this.lampOn){let i=null,a=1e18,o=1e18;for(let t of this.lamps){if(!t.isPointLight||!t.visible||t.intensity<=0)continue;let n=t.position.distanceToSquared(e);n<a?(o=a,a=n,i=t):n<o&&(o=n)}a=Math.sqrt(a),o=Math.sqrt(o);let s=i?Math.min(1,Math.max(0,(o-a)/14))*Math.min(1,Math.max(0,(170-a)/40)):0;if(s>.01){let o=this.lampSpot,c=o.shadow;o.position.copy(i.position),o.target.position.copy(e),o.target.position.y+=.5,o.angle=Math.atan(8/Math.max(a,9)),o.distance=a+30,c.camera.near=Math.max(.5,a-30),c.camera.updateProjectionMatrix(),o.updateMatrixWorld(),o.target.updateMatrixWorld(),n.shadowMap.needsUpdate=!0,n.shadowMap.render([o],this.scene,t),r.tAtLamp.value=c.map?c.map.depthTexture:this.shadowPlaceholder(),r.uAtLampMat.value.copy(c.matrix),r.uAtLamp.value.set(i.position.x,i.position.y,i.position.z,c.map?s*(this.env.lampShadow??1):0)}else r.uAtLamp.value.w=0}}}updateShadowCamera(e,t=null){let n=this.env.sunDir;if(!this.sun.castShadow){this.sun.position.copy(e).addScaledVector(n,1e3),this.sun.target.position.copy(e),this.sun.target.updateMatrixWorld();return}let r=this.sun.shadow,i=this.shadowExtent*2/r.mapSize.x,a=hg.lookAt(ug.set(0,0,0),dg.copy(n).negate(),mg),o=gg.copy(a).invert(),s=fg.copy(e),c=t&&this.renderer.photoreal&&this.renderer.q.photo&&this.renderer.q.photo.shadowAhead||0;c>0&&(t.getWorldDirection(ug),ug.y=0,ug.lengthSq()>1e-4&&s.addScaledVector(ug.normalize(),this.shadowExtent*c)),s.applyMatrix4(o),s.x=Math.floor(s.x/i)*i,s.y=Math.floor(s.y/i)*i,s.applyMatrix4(a),this.sun.target.position.copy(s),this.sun.position.copy(s).addScaledVector(n,this.shadowDist||2500),this.sun.target.updateMatrixWorld()}update(e,t,n,r){this.sky.update(n,t);{let e=this.sky.uniforms,t=oc.uniforms.uAtSky,n=this.env&&this.env.fogFromSky||0,r=n>0&&e.uPano.value&&e.uPanoMix.value>.5,i=r?e.uPano.value:null;if(r&&this.env.fogStrip){let t=i.uuid+`:`+e.uPanoLift.value+`:`+e.uPanoGrade.value.y;if(this._hzKey!==t){let n=hc(i,e.uPanoLift.value,e.uPanoGrade.value.y);n&&(this._hzTex&&this._hzTex.dispose(),this._hzTex=n,this._hzKey=t)}this._hzTex&&this._hzKey===t&&(i=this._hzTex,e.tHz.value=i,e.uHz.value.x=1)}else e.uHz&&(e.uHz.value.x=0);oc.uniforms.tAtSky.value=i,t.value.set(r?n:0,e.uPanoRot.value,e.uPanoLift.value,e.uPanoGrade?e.uPanoGrade.value.x:1)}if(this.weather.update(e,n),this.terrain&&this.terrain.update(n,t),this.updateShadowCamera(r||n.position,n),this.farOn||this.lampOn){let e=this._xs||(this._xs={focus:new v,camera:null,due:!1});e.focus.copy(r||n.position),e.camera=n,e.due=!0}for(let r of this.updaters)r(e,t,n)}sunScreen(e,t={}){ug.copy(e.position).addScaledVector(this.env.sunDir,1e3).project(e);let n=dg.set(0,0,-1).applyQuaternion(e.quaternion).dot(this.env.sunDir);t.x=ug.x*.5+.5,t.y=ug.y*.5+.5;let r=n>0?a.smoothstep(n,.1,.6):0;return r>0&&this.terrain&&this.terrain.raycast(e.position,this.env.sunDir,3e3,24)>0&&(r*=.25),t.vis=r,t}},yg=(e,t)=>{let n=e*Math.PI/180,r=t*Math.PI/180;return new v(Math.sin(n)*Math.cos(r),Math.sin(r),Math.cos(n)*Math.cos(r))},bg={gorge:{id:`gorge`,name:`SKYREACH GORGE`,sub:`Follow the river to the first relay`,song:`hub`,seed:1,env:{sunDir:yg(-14,25),sunColor:0xffc08a,sunIntensity:4.2,skyTop:2572414,skyHorizon:0xffb891,skyBottom:0xc9a3b5,sunSize:.9,sunGlow:.5,stars:.12,skyClouds:.62,skyCloudLit:0xffd9c4,skyCloudDark:8019084,skyBands:.5,hemiSky:0xa4baff,hemiGround:0xa07a56,ambient:1.85,envIntensity:.65,fogColor:0xc9b6bf,fogSun:0xffc48e,fogDensity:16e-5,fogFalloff:.0045,fogUniform:22e-6,fogSunAmt:.75,fogSunPow:7,rays:.36,rayColor:0xffc890,contrast:1.1,saturation:1.16,shadowTint:[.03,0,.075],highTint:[.06,.025,-.025],bloom:[.32,.5,.95],weather:`none`},biome:{wallK:1.7,wallRough:20,micro:1.6,floorBump:6,riverDepth:5,mtnFreq:1/2400,mtnAmp:560,mtnSeed:[3.1,7.7],terraceH:44,terraceLedge:.45,tree:{thresh:.36,slopeMax:.4,line:300},layers:{rock:`cliff`,ground:`ground`,cover:`ground`},pal:{rock1:0x9a8a7c,rock2:7825759,rock3:0xb39b84,grnd1:5204526,grnd2:8816956,cover:7309882,scree:8417375,wet:3881520,forest:1913632},rockLo:.3,rockHi:.48,coverAlt:1e6,strataScale:.03,strataAmt:.55,forestAmt:.7,flora:{trees:[[`broadleaf`,.5],[`birch`,.2],[`pine`,.3]],tints:[7317562,9416768,6198840,8367678,0xd8a52e,0xd9862a,0xb8552a,8826948],density:1,under:[[`bush`,.6],[`fern`,.3],[`flowers`,.1]],shore:`reed`,grass:`grass`},water:{shallow:4171680,deep:997962,foam:0xffffff,flow:1},rockStyle:`granite`},track:{start:{x:0,z:0,y:420,heading:0},lead:700,tail:1200,defaults:{w:125,rim:250,run:280,river:16,fly:55,terrace:.45},segs:[{len:900,dy:-10},{len:800,turn:38,dy:-14},{len:700,turn:-52,dy:-10,w:94},{len:600,turn:14,dy:-30,w:70,rim:330,run:168,tag:`slot`},{len:700,turn:55,dy:-16,w:65,rim:340,run:161},{len:900,turn:-40,dy:-12,w:148,rim:240,run:308,river:22,spires:.25,tag:`pillars`},{len:1100,turn:-48,dy:-8,w:256,rim:220,run:364,river:150,tag:`lake`},{len:700,turn:30,dy:-40,w:101,rim:300,run:210,river:15,terrace:.5},{len:800,turn:62,dy:-22,w:78,rim:340,run:175,terrace:.7,tag:`slot`},{len:900,turn:-30,dy:-12,w:86,rim:330,run:182,terrace:.6,tag:`cave`},{len:800,turn:-58,dy:-18,w:122,rim:260,run:252,terrace:.2,spires:.35},{len:1e3,turn:24,dy:-10,w:176,rim:230,run:322,river:26,spires:.5,tag:`pillars`},{len:700,turn:50,dy:-34,w:81,rim:320,run:175,river:14,terrace:.5},{len:900,turn:-66,dy:-16,w:68,rim:350,run:154,terrace:.8,tag:`slot`},{len:1200,turn:20,dy:-10,w:230,rim:230,run:350,river:120,terrace:.1,tag:`lake`},{len:800,turn:44,dy:-26,w:94,rim:300,run:210,river:15,spires:.2},{len:900,turn:-36,dy:-14,w:84,rim:320,run:189,terrace:.5},{len:1100,turn:0,dy:-8,w:135,rim:260,run:280,river:18,tag:`finish`}]}},heights:{id:`heights`,name:`THE HEIGHTS`,sub:`Drop from the glacier to the valley floor`,song:`heights`,seed:2,env:{sunDir:yg(34,40),sunColor:0xfff0d6,sunIntensity:3.3,skyTop:2778824,skyHorizon:0xcfe4f8,skyBottom:0xdce9f5,sunSize:.9,sunGlow:.7,stars:0,skyClouds:.5,skyCloudLit:0xffffff,skyCloudDark:9281725,skyBands:.3,hemiSky:0xb9d4ff,hemiGround:0xa9b0c0,ambient:2.05,envIntensity:.8,fogColor:0xcfe0f2,fogSun:0xfff3da,fogDensity:13e-5,fogFalloff:.0032,fogUniform:18e-6,fogSunAmt:.6,fogSunPow:8,rays:.4,rayColor:0xfff2dc,contrast:1.1,saturation:1.08,shadowTint:[0,.02,.07],highTint:[.035,.02,0],bloom:[.24,.5,.97],weather:`snow`},biome:{wallK:1.55,wallRough:24,micro:1.8,floorBump:7,riverDepth:5,mtnFreq:1/2900,mtnAmp:900,mtnSeed:[11.4,2.3],rimFar:380,terraceH:60,terraceLedge:.4,tree:{thresh:.34,slopeMax:.42,line:210},layers:{rock:`cliff`,ground:`ground`,cover:`snow`},pal:{rock1:0xa6a9b2,rock2:8554127,rock3:0xbcb6aa,grnd1:4875832,grnd2:7306564,cover:0xd3dbea,scree:8159110,wet:3422268,forest:1715234},rockLo:.32,rockHi:.5,coverAlt:960,coverSoft:120,coverSlope:.56,coverGloss:.6,strataScale:.022,strataAmt:.3,forestAmt:.75,flora:{trees:[[`spruce`,.45],[`pine`,.35],[`snowpine`,.2]],tints:[6195770,7313984,5208628],snowAbove:960,snowTrees:[[`snowpine`,.8],[`deadtree`,.2]],density:1,under:[[`bush`,.5],[`fern`,.5]],shore:`reed`,grass:`grass`,grassTint:.4},water:{shallow:5223364,deep:800080,foam:0xffffff,flow:1.3,bed:6975608},rockStyle:`granite`},track:{start:{x:0,z:0,y:1150,heading:20},lead:700,tail:1200,defaults:{w:150,rim:380,run:330,river:0,fly:60,terrace:.25,mamp:1},segs:[{len:800,dy:-20,w:190,run:380},{len:900,turn:-34,dy:-60,w:140},{len:700,turn:46,dy:-70,w:90,rim:440,run:200,tag:`slot`},{len:800,turn:30,dy:-40,w:80,rim:460,run:190,terrace:.5},{len:1100,turn:-58,dy:-30,w:260,rim:340,run:420,river:170,tag:`lake`},{len:700,turn:-20,dy:-80,w:100,rim:420,run:220,river:14,tag:`falls`},{len:900,turn:64,dy:-60,w:85,rim:450,run:190,terrace:.6,tag:`slot`},{len:900,turn:10,dy:-40,w:150,rim:380,run:300,river:18,spires:.3,tag:`pillars`},{len:800,turn:-55,dy:-50,w:100,rim:420,run:220,tag:`cave`},{len:1e3,turn:-20,dy:-30,w:200,rim:340,run:380,river:22},{len:800,turn:60,dy:-60,w:90,rim:440,run:200,river:14,terrace:.5,tag:`slot`},{len:900,turn:26,dy:-40,w:130,rim:400,run:280,spires:.4,tag:`pillars`},{len:1100,turn:-62,dy:-20,w:280,rim:330,run:420,river:190,tag:`lake`},{len:800,turn:-18,dy:-50,w:110,rim:400,run:240,river:16},{len:900,turn:44,dy:-40,w:95,rim:430,run:210,terrace:.4,tag:`slot`},{len:1e3,turn:-30,dy:-20,w:160,rim:360,run:320,river:20},{len:1100,turn:0,dy:-10,w:180,rim:340,run:360,river:22,tag:`finish`}]}},wastes:{id:`wastes`,name:`THE WASTES`,sub:`Thread the red canyon to the fallen ark`,song:`wastes`,seed:3,env:{sunDir:yg(-48,54),sunColor:0xffdcaa,sunIntensity:3.8,skyTop:4163268,skyHorizon:0xf0c79c,skyBottom:0xe2b48a,sunSize:1,sunGlow:.8,stars:0,skyClouds:.3,skyCloudLit:0xffe8cc,skyCloudDark:0xa87a5c,skyBands:.4,hemiSky:0xcbd9ee,hemiGround:0xd9925c,ambient:2.3,envIntensity:.7,fogColor:0xe2bc94,fogSun:0xffdcae,fogDensity:15e-5,fogFalloff:.004,fogUniform:26e-6,fogSunAmt:.6,fogSunPow:6,rays:.4,rayColor:0xffc890,contrast:1.04,saturation:1.12,shadowTint:[.03,.01,.04],highTint:[.06,.03,-.03],bloom:[.34,.5,.93],weather:`dust`},biome:{wallK:2.5,wallRough:14,micro:1.3,floorBump:4,riverDepth:4,mtnFreq:1/3200,mtnAmp:260,mtnSeed:[5.5,13.1],rimFar:300,terraceH:34,terraceLedge:.55,spireCell:150,spireH:[80,230],spireR:[10,24],tree:{thresh:.55,slopeMax:.3,line:60},layers:{rock:`cliff`,ground:`sand`,cover:`sand`},pal:{rock1:0xc96a3e,rock2:0xa85232,rock3:0xe6ab74,grnd1:0xc98a55,grnd2:0xdfae78,cover:0xe8c08c,scree:0xa9623c,wet:7226668,forest:9071162},rockLo:.26,rockHi:.44,coverAlt:-1e6,coverSoft:10,coverSlope:.12,coverGloss:.1,strataScale:.045,strataAmt:.95,forestAmt:.25,flora:{trees:[[`joshua`,.45],[`cactus`,.4],[`deadtree`,.15]],tints:[9280082,0xa8a45a,8161866],density:.55,under:[[`scrub`,.8],[`cactus`,.2]],shore:`palm`,grass:`drygrass`,grassTint:.2,shoreRate:.08},water:{shallow:6272936,deep:1396814,foam:0xfff4e0,flow:.6,bed:0xa9764a},rockStyle:`sandstone`},track:{start:{x:0,z:0,y:600,heading:-40},lead:700,tail:1200,defaults:{w:125,rim:260,run:168,river:0,fly:55,terrace:.9,mamp:1,rough:.8},segs:[{len:800,dy:-6,w:150,run:170,spires:.25},{len:800,turn:42,dy:-10,w:110},{len:700,turn:-60,dy:-10,w:92,rim:300,run:126,tag:`slot`},{len:600,turn:50,dy:-8,w:79,rim:320,run:112,tag:`slot`},{len:1e3,turn:20,dy:-8,w:240,rim:240,run:190,spires:.75,tag:`pillars`},{len:700,turn:-66,dy:-14,w:106,rim:300,run:140,river:10},{len:900,turn:-30,dy:-8,w:190,rim:250,run:170,river:90,spires:.2,tag:`lake`},{len:700,turn:58,dy:-12,w:84,rim:320,run:119,tag:`slot`},{len:800,turn:40,dy:-10,w:95,rim:310,run:126,tag:`cave`},{len:1100,turn:-48,dy:-8,w:260,rim:240,run:200,spires:.85,tag:`pillars`},{len:700,turn:-52,dy:-16,w:92,rim:310,run:126,river:9,tag:`slot`},{len:900,turn:36,dy:-10,w:130,rim:270,run:140,river:12,spires:.3},{len:700,turn:62,dy:-12,w:82,rim:330,run:112,tag:`slot`},{len:1e3,turn:-24,dy:-8,w:220,rim:250,run:190,spires:.6,tag:`ark`},{len:800,turn:-50,dy:-10,w:106,rim:300,run:140,tag:`slot`},{len:900,turn:30,dy:-8,w:120,rim:270,run:140,spires:.35},{len:1100,turn:0,dy:-6,w:170,rim:250,run:170,tag:`finish`}]}},quarter:{id:`quarter`,name:`THE QUARTER`,sub:`Run the canal through the sleeping megacity`,song:`quarter`,seed:4,env:{sunDir:yg(60,42),sunColor:0x9db2ff,sunIntensity:1.1,skyTop:263437,skyHorizon:3872328,skyBottom:1706532,sunSize:1.6,sunGlow:.5,stars:1,skyClouds:.45,skyCloudLit:8010378,skyCloudDark:1443874,skyBands:.2,hemiSky:4872872,hemiGround:6957682,ambient:1,envIntensity:.9,fogColor:1838636,fogSun:4860522,fogDensity:11e-5,fogFalloff:.004,fogUniform:22e-6,fogSunAmt:.5,fogSunPow:6,fogMax:.9,rays:.25,rayColor:0xd8c8ff,contrast:1.12,saturation:1.25,shadowTint:[.03,0,.065],highTint:[.03,0,.04],bloom:[.5,.6,.86],weather:`rain`},biome:{wallK:2,wallRough:0,micro:.2,floorBump:1.5,riverDepth:6,mtnFreq:1/2600,mtnAmp:0,rimFar:0,shadowSoft:6,city:{block:14,gap:2,h:[46,380],density:.9,style:1},tree:{thresh:2,slopeMax:0,line:0},layers:{rock:`metal`,ground:`ground`,cover:`ground`},pal:{rock1:1842726,rock2:1316124,rock3:2500658,grnd1:1382172,grnd2:1974310,cover:1711138,scree:1711138,wet:789778,forest:1053206},rockLo:.3,rockHi:.5,coverAlt:1e6,strataAmt:0,forestAmt:0,water:{shallow:1450556,deep:263436,foam:5925530,flow:.5,bed:1053208,glow:8018586},warp:0,rockStyle:`granite`},track:{start:{x:0,z:0,y:60,heading:10},lead:700,tail:1200,defaults:{w:120,rim:4,run:260,river:34,fly:70,terrace:0,mamp:0,rough:0,meander:.12},segs:[{len:900},{len:800,turn:40,w:105},{len:700,turn:-56,w:90},{len:900,turn:-20,w:150,river:60},{len:700,turn:62,w:85,tag:`slot`},{len:800,turn:30,w:80},{len:1100,turn:-64,w:200,river:120,tag:`lake`},{len:700,turn:-30,w:90,river:30},{len:800,turn:58,w:80,tag:`slot`},{len:900,turn:12,w:130,river:44},{len:800,turn:-60,w:86,river:28},{len:900,turn:-18,w:100},{len:800,turn:66,w:82,tag:`slot`},{len:1100,turn:20,w:190,river:110,tag:`lake`},{len:800,turn:-48,w:90,river:30},{len:900,turn:30,w:100},{len:1100,turn:0,w:140,river:46,tag:`finish`}]}},ring:{id:`ring`,name:`THE RING`,sub:`Dive the trench of the Vael station`,song:`ring`,seed:5,env:{sunDir:yg(-70,63),sunColor:0xfff4e6,sunIntensity:3.2,skyTop:66055,skyHorizon:263695,skyBottom:66055,sunSize:.7,sunGlow:.5,stars:1,nebula:1,nebulaA:5909146,nebulaB:1735306,skyClouds:0,skyBands:0,horizonSharp:1,hemiSky:9347288,hemiGround:5924488,ambient:2.6,envIntensity:1,fogColor:329487,fogSun:1054760,fogDensity:1e-6,fogFalloff:.004,fogUniform:6e-6,fogSunAmt:.3,fogSunPow:8,fogMax:.6,rays:.7,rayColor:0xffffff,contrast:1.14,saturation:1.06,shadowTint:[0,.012,.05],highTint:[.02,.015,0],bloom:[.45,.55,.88],weather:`none`},biome:{wallK:5,wallRough:0,micro:0,floorBump:0,riverDepth:0,mtnFreq:1/1800,mtnAmp:0,rimFar:150,shadowSoft:3,terraceH:46,terraceLedge:.62,city:{block:10,gap:2,h:[16,130],density:.92,style:2},tree:{thresh:2,slopeMax:0,line:0},layers:{rock:`metal`,ground:`metal`,cover:`metal`},pal:{rock1:6186095,rock2:4672598,rock3:7238784,grnd1:4080460,grnd2:5264735,cover:5528164,scree:4606804,wet:2369325,forest:3685444},warp:0,rockLo:.3,rockHi:.5,coverAlt:1e6,strataAmt:.25,strataScale:.02,forestAmt:0,tex:[.03,.03,.03,.7],rockStyle:`granite`},track:{start:{x:0,z:0,y:300,heading:-15},lead:700,tail:1200,defaults:{w:95,rim:170,run:46,river:0,fly:60,terrace:1,mamp:1,rough:0,meander:0},segs:[{len:900},{len:700,turn:-44,w:80},{len:700,turn:60,w:66,rim:200,tag:`slot`},{len:900,turn:20,dy:-40,w:150,rim:150},{len:700,turn:-66,dy:-30,w:70,rim:210,tag:`slot`},{len:800,turn:-24,w:64,rim:220,tag:`cave`},{len:1e3,turn:58,dy:30,w:190,rim:140,tag:`lake`},{len:700,turn:40,dy:40,w:76,rim:200},{len:800,turn:-62,w:62,rim:220,tag:`slot`},{len:900,turn:-10,dy:-50,w:120,rim:170},{len:700,turn:64,w:66,rim:210,tag:`slot`},{len:800,turn:-40,dy:-20,w:70,rim:210,tag:`cave`},{len:1e3,turn:-44,w:180,rim:150,tag:`lake`},{len:700,turn:56,dy:30,w:70,rim:210,tag:`slot`},{len:900,turn:24,w:100,rim:180},{len:1100,turn:0,w:130,rim:160,tag:`finish`}]}}},xg=[`gorge`,`heights`,`wastes`,`quarter`,`ring`],Sg=`driftline2.roomcode`,Cg={get:e=>{try{return sessionStorage.getItem(e)}catch{return null}},set:(e,t)=>{try{sessionStorage.setItem(e,t)}catch{}}},wg=class{constructor(){this.link=null,this.transport=null,this.code=null,this.pads=0,this.state={p:0,r:0,thr:.6,b:!1,br:!1},this.trig={roll:0,cam:!1,pause:!1,recenter:!1},this.last=0,this.listeners=new Set,this.hudT=0}on(e){return this.listeners.add(e),()=>this.listeners.delete(e)}emit(e){for(let t of this.listeners)t(e,this)}get info(){return this.transport&&this.transport.kind===`ws`?this.transport.info:null}get kind(){return this.transport?this.transport.kind:null}get available(){return!!this.transport}get connected(){return this.pads>0}get active(){return this.pads>0&&performance.now()-this.last<800}async probe(){return this.transport=await qt(),this.transport}setPads(e){let t=this.pads;this.pads=e,e>t?this.emit(`join`):e<t&&this.emit(`leave`)}onMsg(e){e.t===`in`?this.onState(e):e.t===`ev`?(e.e===`roll`&&(this.trig.roll=e.d),e.e===`cam`&&(this.trig.cam=!0),e.e===`pause`&&(this.trig.pause=!0),e.e===`recenter`&&(this.trig.recenter=!0),this.last=performance.now()):e.t===`room`?(this.code=e.code,Cg.set(Sg,e.code),this.setPads(e.pads||0),this.emit(`room`)):(e.t===`pad-join`||e.t===`pad-left`)&&this.setPads(e.pads)}onState(e){this.state.p=e.p??0,this.state.r=e.r??0,this.state.thr=e.thr??this.state.thr,this.state.b=!!e.b,this.state.br=!!e.br,this.last=performance.now(),(this.kind===`room`||this.kind===`net`)&&this.pads===0&&this.setPads(1)}async connect(){if(this.link||!this.transport)return;let e=Cg.get(Sg)||``;(this.kind===`room`||this.kind===`net`)&&(e=e||Jt(),this.code=e,Cg.set(Sg,e));let t={onMsg:e=>this.onMsg(e),onPeers:e=>this.setPads(e),onState:e=>this.onState(e)};try{this.link=await Kt(this.transport,`host`,e,t),(this.kind===`room`||this.kind===`net`)&&this.emit(`room`)}catch(e){this.link=null,this.linkError=e&&e.code,this.emit(`room`)}}poll(){this.link&&this.link.poll&&this.link.poll()}async refreshInfo(){if(this.kind!==`ws`)return!1;try{let e=await fetch(`./api/info`,{cache:`no-store`});if(!e.ok)return!1;let t=await e.json(),n=t.publicUrl!==this.transport.info.publicUrl;return this.transport.info=t,n}catch{return!1}}padUrl(){if(!this.code)return null;if(this.kind===`ws`){if(this.info.publicUrl)return`${this.info.publicUrl}/?pad=${this.code}`;let e=this.info.lan&&this.info.lan[0]?this.info.lan[0].address:location.hostname;if(this.info.httpsPort)return`https://${e}:${this.info.httpsPort}/?pad=${this.code}`;let t=location.port?`:`+location.port:``;return`${location.protocol}//${e}${t}/?pad=${this.code}`}return this.kind===`net`?`${location.origin}${location.pathname}?pad=${this.code}`:null}send(e){this.link&&this.pads>0&&this.link.send(e)}hud(e,t){this.hudT-=e,this.hudT>0||!this.link||this.pads===0||(this.hudT=.12,this.hudSeq=(this.hudSeq||0)+1,this.link.setState({...t,seq:this.hudSeq}))}haptic(e){this.send({t:`haptic`,ms:e})}};export{pc as A,Qt as B,Ec as C,sc as D,oc as E,la as F,cn as H,sa as I,ca as L,ha as M,ua as N,uc as O,fa as P,_n as R,kc as S,Oc as T,oa as U,Y as V,Gc as _,vg as a,Lc as b,gu as c,Cu as d,hu as f,Jl as g,ru as h,_g as i,_a as j,ac as k,yu as l,ou as m,bg as n,td as o,lu as p,xg as r,nd as s,wg as t,Au as u,Hc as v,Nc as w,Tc as x,Vc as y,Zt as z};