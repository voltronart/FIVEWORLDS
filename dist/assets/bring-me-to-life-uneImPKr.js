import{a as e,c as t,i as n,l as r,n as i,o as a,r as o,s}from"./world-kit-BRlIykYX.js";import{A as c,E as l,O as u,S as d,h as f,i as p,k as m,l as h,m as g,r as _,t as v,v as y,w as b,x,y as S}from"./index-D-b5uBCn.js";var C=-6,w=7,T=14,E=10,D=8,O=2,k=-78,A=`
  uniform vec3 uDeep;
  uniform vec3 uGlow;
  uniform float uAwake;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uDeep * 1.5, uDeep, smoothstep(0.0, 0.8, h));
    float glow = exp(-abs(h) * 5.0) * smoothstep(-0.3, 0.9, -d.z);
    col += uGlow * glow * uAwake * 0.6;
    gl_FragColor = vec4(col, 1.0);
  }
`,j=`
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 wp = m * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormal = normalize(mat3(m) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`,M=`
  uniform float uAwake;
  uniform float uLevel;
  uniform vec3 uWaves;
  uniform vec3 uWaveStr;
  uniform vec3 uRim;
  uniform vec3 uFogColor;
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(cameraPosition - vWorld);
    float rim = pow(1.0 - abs(dot(n, v)), 2.5);
    float glow = (0.25 + uAwake * 0.9) * (0.6 + uLevel * 0.6);

    vec3 col = vec3(0.03, 0.04, 0.07) + vec3(0.04, 0.05, 0.09) * (0.5 + 0.5 * n.x);
    col += uRim * rim * glow * 0.6;

    float energy = 0.0;
    for (int i = 0; i < 3; i++) {
      float dz = (vWorld.z - uWaves[i]) / 3.5;
      energy += exp(-dz * dz) * uWaveStr[i];
    }
    col += uRim * energy * (0.35 + 0.65 * rim) * uAwake * 1.2;

    col *= 0.55 + 0.45 * smoothstep(-6.0, 12.0, vWorld.y);
    float fog = 1.0 - exp(-distance(vWorld, cameraPosition) * 0.014);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  }
`,N=`
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,P=`
  ${s}
  uniform float uAwake;
  uniform float uLevel;
  uniform vec3 uWaves;
  uniform vec3 uWaveStr;
  uniform vec3 uRim;
  uniform vec3 uFogColor;
  varying vec3 vWorld;
  void main() {
    vec2 q = vWorld.xz;
    vec2 f = abs(fract(q / 6.0) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.015, min(0.5 - f.x, 0.5 - f.y)); // juntas das placas
    float marble = fbm2(q * 0.15);

    vec3 col = vec3(0.02, 0.03, 0.05) + vec3(0.03, 0.04, 0.07) * marble;
    col += uRim * line * 0.08 * (0.3 + uAwake);

    // reflexo do vitral: faixa ao longo do eixo da nave
    float beam = exp(-pow(q.x / 7.0, 2.0)) * smoothstep(-80.0, -20.0, q.y);
    col += uRim * beam * (0.05 + 0.25 * uAwake) * (0.6 + uLevel);

    float energy = 0.0;
    for (int i = 0; i < 3; i++) {
      float dz = (q.y - uWaves[i]) / 3.0;
      energy += exp(-dz * dz) * uWaveStr[i];
    }
    col += uRim * energy * 0.5 * uAwake * (0.4 + line * 1.5);

    float fog = smoothstep(20.0, 110.0, distance(vWorld, cameraPosition));
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  }
`,F=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,I=`
  ${s}
  uniform float uGlass;
  uniform vec3 uDeepBlue;
  uniform vec3 uBlue;
  uniform vec3 uWhite;
  uniform vec3 uSilver;
  varying vec2 vUv;

  vec3 voronoi(vec2 x) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    float d1 = 8.0;
    float d2 = 8.0;
    float id = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 r = g + hash22(n + g) - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; id = hash21(n + g); }
        else if (d < d2) { d2 = d; }
      }
    }
    return vec3(sqrt(d1), sqrt(d2), id);
  }

  void main() {
    vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float t = clamp((p.y - 0.55) / 0.45, 0.0, 1.0);
    float halfWidth = 1.0 - pow(t, 1.7); // arco ogival no topo
    float inside = 1.0 - smoothstep(halfWidth - 0.03, halfWidth, abs(p.x));
    if (inside < 0.01) discard;

    vec3 vor = voronoi(vec2(p.x * 3.2, p.y * 7.0));
    float lead = 1.0 - smoothstep(0.0, 0.08, vor.y - vor.x);
    float h = fract(vor.z * 7.13);
    vec3 glass = mix(uDeepBlue, uBlue, h);
    glass = mix(glass, uWhite, smoothstep(0.7, 1.0, h));
    glass = mix(glass, uSilver, smoothstep(0.35, 0.5, h) * (1.0 - smoothstep(0.5, 0.6, h)));

    // rosácea: anel e raios
    vec2 rc = vec2(p.x, p.y - 0.68);
    float rr = length(rc);
    float ang = atan(rc.y, rc.x + 0.0001);
    float ring = 1.0 - smoothstep(0.0, 0.025, abs(rr - 0.38));
    float spokes = (1.0 - smoothstep(0.0, 0.03, abs(sin(ang * 6.0)) * 0.1)) * step(rr, 0.38);
    lead = max(lead, max(ring, spokes));

    vec3 col = glass * (1.0 - lead * 0.92) * uGlass;
    col *= 1.0 - smoothstep(halfWidth - 0.12, halfWidth, abs(p.x)) * 0.6; // moldura de pedra
    col += uWhite * exp(-pow(length(p - vec2(0.0, 0.7)), 2.0) * 3.0) * 0.25 * uGlass;
    gl_FragColor = vec4(col, 1.0);
  }
`,L=`
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform vec2 uRing; // x raio, y força
  varying vec2 vUv;
  void main() {
    float r = length((vUv - 0.5) * 2.0 * vec2(1.0, 1.1));
    float g = exp(-r * r * 2.2);
    float dr = (r - uRing.x) / 0.09;
    float ring = exp(-dr * dr) * uRing.y;
    gl_FragColor = vec4(uColor, g * uIntensity + ring);
  }
`,R=`
  attribute float aSeed;
  uniform float uAwake;
  uniform float uSpin;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormal;

  vec3 rotateAxis(vec3 v, vec3 axis, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
  }

  void main() {
    vec3 base = instanceMatrix[3].xyz;
    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vec3 axis = normalize(vec3(sin(aSeed * 12.0) + 0.3, cos(aSeed * 7.0), sin(aSeed * 5.0) + 0.2));
    float angle = uSpin * (0.4 + aSeed) + aSeed * 6.2831853;

    vec3 local = rotateAxis(position * sc, axis, angle);
    vec3 n = rotateAxis(normal, axis, angle);

    vec3 center = base;
    center.xz *= 1.0 + uAwake * 0.7;
    center.y += uAwake * (3.0 + aSeed * 9.0) + sin(uTime * 0.4 + aSeed * 10.0) * 0.4 * uAwake;

    vec4 wp = modelMatrix * vec4(center + local, 1.0);
    vWorld = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`,z=`
  uniform float uAwake;
  uniform vec3 uRim;
  uniform vec3 uFogColor;
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(cameraPosition - vWorld);
    float facet = abs(dot(n, normalize(vec3(0.3, 0.8, -0.5))));
    float rim = pow(1.0 - abs(dot(n, v)), 2.0);
    vec3 col = vec3(0.04, 0.05, 0.09) * (0.5 + facet);
    col += uRim * rim * (0.3 + uAwake * 1.2);
    float fog = 1.0 - exp(-distance(vWorld, cameraPosition) * 0.014);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  }
`,B=new WeakSet,V=class extends a{constructor(...e){super(...e),p(this,B)}build(){this.awake=.1,this.expansion=0,this.waveCooldown=0,this.previousBass=0,this.spinPhase=0,this.particlePhase=0,this.fogPhase=0,this.sleepFog=v(`#050814`),this.awakeFog=v(`#14306e`),this.shared={uAwake:{value:this.awake},uLevel:{value:0},uTime:{value:0},uWaves:{value:new c(-999,-999,-999)},uWaveStr:{value:new c},uRim:{value:v(`#4f7bff`)},uFogColor:{value:this.sleepFog.clone()}},this.waves=[0,1,2].map(()=>({active:!1,z:0,strength:0})),this.sky=e(this,A,{uDeep:{value:v(`#02030a`)},uGlow:{value:v(`#1c3a8a`)},uAwake:this.shared.uAwake}),_(B,this,W).call(this),_(B,this,G).call(this),_(B,this,K).call(this),this.shafts=o(this,{count:this.count(12,5),color:v(`#9db8ff`),x:[-9,9],y:[4,8],z:[-60,-8],width:[2.5,6],length:[26,36],tilt:[-.5,.5]}),this.fog=[-5,-20,-38,-58].map((e,t)=>i(this,{width:44,height:24,position:new c(0,2,e),light:v(`#7fa4ff`),shade:v(`#0a1230`),coverage:.5,alpha:.2,seed:t*2.1})),this.particles=n(this,{count:this.count(1300,60),box:[24,30,80],center:[0,4,-30],flow:[.05,.3,0],colorA:v(`#9db8ff`),colorB:v(`#ffffff`),size:1,alpha:.4})}animate(e,n){let i=t(.1+n.progress*1.6+n.level*.25);this.awake=r(this.awake,i,.7,e);let a=this.awake;this.expansion=Math.max(0,this.expansion-e/1.6),this.peakHit&&(this.expansion=1);let o=this.shared;o.uAwake.value=a,o.uTime.value=this.time,o.uLevel.value=n.level+this.expansion*.5,o.uFogColor.value.lerpVectors(this.sleepFog,this.awakeFog,a),_(B,this,H).call(this,e,n),this.glassUniforms.uGlass.value=(.2+a*.9)*(1+n.treble*.7+n.peak*.8),this.haloUniforms.uIntensity.value=(.15+a*.7)*(1+n.treble*.5),this.haloUniforms.uRing.value.set((1-this.expansion)*1.4,this.expansion*.8*a),this.shafts.update(e,.03+a*(.3+n.treble*.8+n.peak*.5)),this.peakHit&&this.shafts.trigger(1),this.spinPhase+=e*(.15+n.mid*.9),this.shardUniforms.uSpin.value=this.spinPhase,this.shardUniforms.uAwake.value=a,this.shardUniforms.uTime.value=this.time,this.particlePhase+=e*(.6+n.mid*1.4);let s=this.particles.uniforms;s.uPhase.value=this.particlePhase,s.uTreble.value=n.treble,s.uPeak.value=n.peak,s.uAlpha.value=.25+a*.9,this.fogPhase+=e*(.2+n.mid*.4);for(let e of this.fog)e.uniforms.uPhase.value=this.fogPhase,e.uniforms.uAlpha.value=.18+a*.15}};function H(e,t){this.waveCooldown=Math.max(0,this.waveCooldown-e);let n=t.bass>.62&&this.previousBass<=.62;if(this.previousBass=t.bass,(n||this.peakHit)&&this.waveCooldown===0){let e=this.waves.find(e=>!e.active);e&&(e.active=!0,e.z=-76,e.strength=.6+t.bass*.5,this.waveCooldown=.45)}this.waves.forEach((t,n)=>{t.active&&(t.z+=e*34,t.z>20&&(t.active=!1)),this.shared.uWaves.value.setComponent(n,t.active?t.z:-999),this.shared.uWaveStr.value.setComponent(n,t.active?t.strength:0)})}function U(){return new l({vertexShader:j,fragmentShader:M,uniforms:{uAwake:this.shared.uAwake,uLevel:this.shared.uLevel,uWaves:this.shared.uWaves,uWaveStr:this.shared.uWaveStr,uRim:this.shared.uRim,uFogColor:this.shared.uFogColor}})}function W(){let e=_(B,this,U).call(this),t=new y,n=Array.from({length:E},(e,t)=>O-t*D),r=new h(.9,1.1,20,12);r.translate(0,4,0);let i=new h(1.5,1,1.2,12);i.translate(0,14.6,0);let a=new f(r,e,20),o=new f(i,e,20),s=0;for(let e of n)for(let n of[-1,1])t.makeTranslation(n*w,0,e),a.setMatrixAt(s,t),o.setMatrixAt(s,t),s++;let c=new u(14,.5,8,16,Math.PI/3);c.translate(-7,T,0);let p=new u(14,.5,8,16,Math.PI/3);p.rotateZ(2*Math.PI/3),p.translate(w,T,0);let m=new f(c,e,E),g=new f(p,e,E);n.forEach((e,n)=>{t.makeTranslation(0,0,e),m.setMatrixAt(n,t),g.setMatrixAt(n,t)});for(let e of[a,o,m,g])e.instanceMatrix.needsUpdate=!0,e.frustumCulled=!1,this.add(e);let v=new S(new d(300,300),new l({vertexShader:N,fragmentShader:P,uniforms:{uAwake:this.shared.uAwake,uLevel:this.shared.uLevel,uWaves:this.shared.uWaves,uWaveStr:this.shared.uWaveStr,uRim:this.shared.uRim,uFogColor:this.shared.uFogColor}}));v.rotation.x=-Math.PI/2,v.position.y=C,v.frustumCulled=!1,this.add(v)}function G(){this.glassUniforms={uGlass:{value:.3},uDeepBlue:{value:v(`#0a1a6a`)},uBlue:{value:v(`#2a56ff`)},uWhite:{value:v(`#e6f0ff`)},uSilver:{value:v(`#aab6d0`)}};let e=new S(new d(18,40),new l({vertexShader:F,fragmentShader:I,uniforms:this.glassUniforms}));e.position.set(0,14,k),this.haloUniforms={uColor:{value:v(`#6f95ff`)},uIntensity:{value:.2},uRing:{value:new m(0,0)}};let t=new S(new d(80,90),new l({vertexShader:F,fragmentShader:L,uniforms:this.haloUniforms,transparent:!0,depthWrite:!1,blending:2}));t.position.set(0,14,-79),e.frustumCulled=!1,t.frustumCulled=!1,this.add(t,e)}function K(){let e=this.count(26,8),t=this.random,n=new x(1,0),r=new Float32Array(e);this.shardUniforms={uAwake:{value:this.awake},uSpin:{value:0},uTime:{value:0},uRim:this.shared.uRim,uFogColor:this.shared.uFogColor};let i=new f(n,new l({vertexShader:R,fragmentShader:z,uniforms:this.shardUniforms}),e),a=new y,o=new b;for(let n=0;n<e;n++){let e=.5+t()*1.1;a.compose(new c(-5+t()*10,-5.4,-60+t()*52),o,new c(e,e*(1.2+t()*1.4),e*.6)),i.setMatrixAt(n,a),r[n]=t()}i.instanceMatrix.needsUpdate=!0,n.setAttribute(`aSeed`,new g(r,1)),i.frustumCulled=!1,this.add(i)}export{V as BringMeToLifeWorld};