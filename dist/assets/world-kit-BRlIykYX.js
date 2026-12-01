import{A as e,C as t,D as n,E as r,S as i,T as a,h as o,i as s,k as c,m as l,n as u,o as d,r as f,s as p,v as m,w as h,y as g}from"./index-D-b5uBCn.js";var _=`
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  vec2 hash22(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm2(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise2(p);
      p = p * 2.03 + vec2(17.0, 9.0);
      amplitude *= 0.5;
    }
    return value;
  }
`,v=e=>Math.min(1,Math.max(0,e)),y=(e,t,n,r)=>e+(t-e)*(1-Math.exp(-n*r));function b(e){let t=e>>>0;return()=>{t=t+0x6d2b79f5|0;let e=Math.imul(t^t>>>15,1|t);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var x=14,S=3.2,C=new WeakSet,w=class{constructor(e){s(this,C),this.config=e,this.scene=new a,this.audio={...u},this.time=0,this.motion=1,this.detail=1,this.peakHit=!1,this.pixelRatioUniforms=[],this.previousPeak=0;let t=7;for(let n of e.id)t=t*31+n.charCodeAt(0)>>>0;this.random=b(t)}async init({renderer:e,quality:t,reducedMotion:n}){this.quality=t,this.reducedMotion=n,this.motion=n?.45:1,this.pixelRatio=e.getPixelRatio(),this.detail=Math.min(1,t.particleCount/3200),this.build()}build(){throw Error(`build() não implementado`)}animate(){}update(e){this.time+=e.delta,f(C,this,T).call(this,e.audio??u,e.delta),this.animate(e.delta,this.audio,e)}resize({pixelRatio:e}){this.pixelRatio=e;for(let t of this.pixelRatioUniforms)t.value=e}count(e,t=3){return Math.max(t,Math.round(e*this.detail))}add(...e){this.scene.add(...e)}usePixelRatio(e){return e.value=this.pixelRatio,this.pixelRatioUniforms.push(e),e}dispose(){let e=new Set,t=t=>{if(t&&!e.has(t)){e.add(t);for(let e of Object.values(t.uniforms??{})){let t=e.value;t?.isTexture&&t.dispose()}t.map?.dispose(),t.dispose()}};this.scene.traverse(n=>{n.geometry&&!e.has(n.geometry)&&(e.add(n.geometry),n.geometry.dispose()),n.isInstancedMesh&&n.dispose(),(Array.isArray(n.material)?n.material:[n.material]).forEach(t)}),this.scene.clear(),this.pixelRatioUniforms.length=0}};function T(e,t){let n=this.audio,r=this.motion;for(let i of[`bass`,`mid`,`treble`,`level`]){let a=v(e[i]??0)*r,o=a>n[i]?x:S;n[i]=y(n[i],a,o,t)}let i=v(e.peak??0)*r;n.peak=Math.max(i,n.peak*Math.exp(-3*t)),n.progress=v(e.progress??0),this.peakHit=i>.6&&this.previousPeak<=.6,this.previousPeak=i}var E=`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;function D(e,t,i){let a=new g(new n(120,32,16),new r({vertexShader:E,fragmentShader:t,uniforms:i,side:1,depthWrite:!1}));return a.renderOrder=-10,a.frustumCulled=!1,e.add(a),a}var O=`
  uniform float uPhase;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uTreble;
  uniform float uPeak;
  uniform float uSway;
  uniform float uAlpha;
  uniform vec3 uBox;
  uniform vec3 uCenter;
  uniform vec3 uFlow;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec2 uDepthFade;

  attribute float aSeed;
  attribute float aScale;
  attribute float aSpeed;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    // posição em [0,1) que circula pela caixa: ao sair de um lado, entra pelo outro
    vec3 p01 = fract(position + uFlow / uBox * aSpeed * uPhase);
    vec3 world = (p01 - 0.5) * uBox + uCenter;
    world.x += sin(uPhase * 0.6 + aSeed * 31.0) * uSway;
    world.y += cos(uPhase * 0.5 + aSeed * 17.0) * uSway * 0.7;
    world.z += sin(uPhase * 0.4 + aSeed * 11.0) * uSway;

    vec4 viewPosition = modelViewMatrix * vec4(world, 1.0);
    float depth = -viewPosition.z;
    gl_Position = projectionMatrix * viewPosition;

    gl_PointSize = clamp(
      aScale * uSize * uPixelRatio * (1.0 + uPeak * 1.2) * (40.0 / max(depth, 0.1)),
      1.0 * uPixelRatio,
      28.0 * uPixelRatio
    );

    vec3 edge = min(p01, 1.0 - p01);
    float edgeFade = smoothstep(0.0, 0.12, min(edge.x, min(edge.y, edge.z)));
    float twinkle = 0.5 + 0.5 * sin(uPhase * (1.2 + uTreble * 4.0) + aSeed * 60.0);
    float depthFade = (1.0 - smoothstep(uDepthFade.x, uDepthFade.y, depth)) * smoothstep(0.5, 3.0, depth);

    vAlpha = uAlpha * (0.3 + 0.7 * twinkle) * (1.0 + uTreble * 0.8 + uPeak * 1.4) * edgeFade * depthFade;
    vColor = mix(uColorA, uColorB, aSeed);
  }
`,k=`
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = 1.0 - smoothstep(0.0, 0.5, d);
    gl_FragColor = vec4(vColor, soft * soft * vAlpha);
  }
`;function A(n,{count:i,box:a,center:o,flow:s,colorA:l,colorB:u,size:f=1,sway:m=.5,alpha:h=1,depthFade:g=[35,100]}){let _=n.random,v=new Float32Array(i*3),y=new Float32Array(i),b=new Float32Array(i),x=new Float32Array(i);for(let e=0;e<i;e++)v[e*3]=_(),v[e*3+1]=_(),v[e*3+2]=_(),y[e]=_(),b[e]=.5+_()**3*1.8,x[e]=.5+_();let S=new p;S.setAttribute(`position`,new d(v,3)),S.setAttribute(`aSeed`,new d(y,1)),S.setAttribute(`aScale`,new d(b,1)),S.setAttribute(`aSpeed`,new d(x,1));let C={uPhase:{value:0},uPixelRatio:n.usePixelRatio({value:1}),uSize:{value:f},uTreble:{value:0},uPeak:{value:0},uSway:{value:m},uAlpha:{value:h},uBox:{value:new e(...a)},uCenter:{value:new e(...o)},uFlow:{value:new e(...s)},uColorA:{value:l.clone()},uColorB:{value:u.clone()},uDepthFade:{value:new c(...g)}},w=new t(S,new r({vertexShader:O,fragmentShader:k,uniforms:C,transparent:!0,depthWrite:!1,blending:2}));return w.frustumCulled=!1,n.add(w),{points:w,uniforms:C}}var j=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,M=`
  ${_}
  uniform float uPhase;
  uniform float uCoverage;
  uniform float uAlpha;
  uniform float uSeed;
  uniform float uSoft;
  uniform vec2 uScale;
  uniform vec3 uLight;
  uniform vec3 uShade;
  varying vec2 vUv;

  void main() {
    vec2 p = vec2(vUv.x * uScale.x + uSeed * 13.0 + uPhase * 0.12, vUv.y * uScale.y + uSeed * 7.0);
    float warp = fbm2(p * 0.6 + vec2(uPhase * 0.05, 0.0));
    float n = fbm2(p + vec2(warp * 1.3, warp * 0.7));
    float density = smoothstep(uCoverage, uCoverage + uSoft, n);
    float vFade = smoothstep(0.0, 0.4, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float hFade = smoothstep(0.0, 0.1, vUv.x) * (1.0 - smoothstep(0.9, 1.0, vUv.x));
    float lit = smoothstep(0.3, 0.9, n + (vUv.y - 0.5) * 0.6);
    gl_FragColor = vec4(mix(uShade, uLight, lit), density * vFade * hFade * uAlpha);
  }
`;function N(e,{width:t,height:n,position:a,light:o,shade:s,coverage:l=.45,alpha:u=.5,seed:d=0,scale:f=[6,2.2],soft:p=.28}){let m={uPhase:{value:0},uCoverage:{value:l},uAlpha:{value:u},uSeed:{value:d},uSoft:{value:p},uScale:{value:new c(...f)},uLight:{value:o.clone()},uShade:{value:s.clone()}},h=new g(new i(1,1),new r({vertexShader:j,fragmentShader:M,uniforms:m,transparent:!0,depthWrite:!1}));return h.scale.set(t,n,1),h.position.copy(a),h.frustumCulled=!1,e.add(h),{mesh:h,uniforms:m,width:t,height:n}}var P=`
  attribute vec4 aParams; // x largura, y comprimento, z inclinação, w posição relativa (0..1)
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float s = sin(aParams.z);
    float c = cos(aParams.z);
    vec2 local = position.xy * aParams.xy;
    vec2 rotated = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
    vec4 mv = center + vec4(rotated, 0.0, 0.0);
    gl_Position = projectionMatrix * mv;
    vUv = uv;
    vSeed = aParams.w;
    vDepth = -center.z;
  }
`,F=`
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  uniform vec2 uPulse;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;
  void main() {
    float across = (vUv.x - 0.5) * 2.0;
    float profile = exp(-across * across * 3.5);
    float along = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float flicker = 0.65 + 0.35 * sin(uTime * (0.5 + vSeed * 0.9) + vSeed * 60.0);
    float d = (vSeed - uPulse.x) * 5.0;
    float pulse = exp(-d * d) * uPulse.y;
    float depthFade = 1.0 - smoothstep(40.0, 110.0, vDepth);
    float a = profile * along * (flicker + pulse * 1.6) * uIntensity * depthFade;
    gl_FragColor = vec4(uColor, a);
  }
`;function I(e,{count:t,color:n,x:a,y:s,z:u,width:d,length:f,tilt:p}){let h=e.random,g=([e,t])=>e+(t-e)*h(),_=new i(1,1),v=new Float32Array(t*4),y=new o(_,new r({vertexShader:P,fragmentShader:F,uniforms:{uColor:{value:n.clone()},uIntensity:{value:.5},uTime:{value:0},uPulse:{value:new c(-5,0)}},transparent:!0,depthWrite:!1,blending:2}),t),b=new m;for(let e=0;e<t;e++){let t=g(a);b.makeTranslation(t,g(s),g(u)),y.setMatrixAt(e,b),v[e*4]=g(d),v[e*4+1]=g(f),v[e*4+2]=g(p),v[e*4+3]=(t-a[0])/(a[1]-a[0])}y.instanceMatrix.needsUpdate=!0,_.setAttribute(`aParams`,new l(v,4)),y.frustumCulled=!1,e.add(y);let x=y.material.uniforms,S={active:!1,position:0,strength:1};return{mesh:y,uniforms:x,update(t,n){x.uTime.value=e.time,x.uIntensity.value=n,S.active&&(S.position+=t*.8,x.uPulse.value.set(S.position,S.strength),S.position>1.4&&(S.active=!1,x.uPulse.value.set(-5,0)))},trigger(e=1){S.active=!0,S.position=-.3,S.strength=e}}}var L=`
  attribute vec3 aColor;
  attribute float aSeed;
  uniform float uTime;
  uniform float uPulse;
  uniform float uBob;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float scale = length(instanceMatrix[0].xyz);
    center.y += sin(uTime * 0.6 + aSeed * 10.0) * uBob;
    vec4 c = modelViewMatrix * vec4(center, 1.0);
    c.xy += position.xy * scale * (1.0 + uPulse);
    gl_Position = projectionMatrix * c;
    vUv = uv;
    vColor = aColor;
    vSeed = aSeed;
    vDepth = -c.z;
  }
`;function R(t,{items:n,fragment:a,uniforms:s={},additive:c=!1}){let u=n.length,d=new i(1,1),f=new Float32Array(u*3),p=new Float32Array(u),g=new o(d,new r({vertexShader:L,fragmentShader:a,uniforms:{uTime:{value:0},uPulse:{value:0},uBob:{value:0},...s},transparent:!0,depthWrite:!1,blending:c?2:1}),u),_=new m,v=new h;return n.forEach((t,n)=>{_.compose(t.position,v,new e(t.scale,t.scale,t.scale)),g.setMatrixAt(n,_),f.set([t.color.x,t.color.y,t.color.z],n*3),p[n]=t.seed}),g.instanceMatrix.needsUpdate=!0,d.setAttribute(`aColor`,new l(f,3)),d.setAttribute(`aSeed`,new l(p,1)),g.frustumCulled=!1,t.add(g),{mesh:g,uniforms:g.material.uniforms}}export{D as a,v as c,A as i,y as l,N as n,w as o,I as r,_ as s,R as t};