import{a as e,i as t,n,o as r,r as i,s as a,t as o}from"./world-kit-BRlIykYX.js";import{A as s,E as c,S as l,_ as u,d,h as f,i as p,m,r as h,t as g,v as _,w as v}from"./index-D-b5uBCn.js";var y=`
  ${a}
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uGold;
  uniform float uLight;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uMid, uDeep, smoothstep(0.0, 0.8, h));
    col = mix(col, uDeep * 0.5, smoothstep(0.0, 0.6, -h));
    vec3 sun = normalize(vec3(-0.25, 0.4, -1.0));
    float s = max(dot(d, sun), 0.0);
    col += uGold * (pow(s, 10.0) * 0.8 + pow(s, 40.0) * 0.8);
    col *= 0.85 + 0.3 * fbm2(d.xy * 3.0);
    gl_FragColor = vec4(col * uLight, 1.0);
  }
`,b=`
  attribute float aSeed;
  attribute float aTint;
  uniform float uTime;
  uniform float uSway;
  uniform float uPulse;
  varying vec2 vUv;
  varying float vTint;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec3 p = position; // base da folha em y=0, ponta em y=1
    float bend = p.y * p.y;
    p.x += sin(uTime * 0.9 + aSeed * 20.0 + p.y * 2.0) * 0.22 * bend * uSway;
    p.z += cos(uTime * 0.7 + aSeed * 13.0) * 0.18 * bend * uSway;
    p *= 1.0 + uPulse * 0.06;
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    vUv = uv;
    vTint = aTint;
    vSeed = aSeed;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`,x=`
  ${a}
  uniform vec3 uDeep;
  uniform vec3 uLeaf;
  uniform vec3 uGold;
  uniform vec3 uFogColor;
  uniform float uLight;
  varying vec2 vUv;
  varying float vTint;
  varying float vSeed;
  varying float vDepth;
  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float v = clamp(vUv.y, 0.001, 1.0);
    float hw = pow(max(sin(3.14159265 * pow(v, 0.75)), 0.0), 0.9);
    float inside = 1.0 - smoothstep(hw - 0.07, hw, abs(x));
    if (inside < 0.45) discard;

    float vein = 1.0 - smoothstep(0.0, 0.05, abs(x));
    float n = noise2(vec2(x * 2.0, v * 6.0) + vSeed * 20.0);
    vec3 base = mix(uDeep, uLeaf, 0.35 + v * 0.5 + n * 0.25);
    base = mix(base, uGold, vTint * 0.35 * v);
    vec3 col = base + vec3(0.9, 0.8, 0.4) * vein * 0.12;
    col += uGold * smoothstep(hw - 0.35, hw, abs(x)) * 0.18 * v; // luz do sol na borda
    col *= uLight;

    float fog = smoothstep(18.0, 70.0, vDepth);
    gl_FragColor = vec4(mix(col, uFogColor, fog * 0.8), 1.0);
  }
`,S=`
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vSeed;
  varying float vDepth;
  uniform float uLight;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float ang = atan(p.y, p.x + 0.0001);
    float petalRadius = 0.62 + 0.3 * cos(5.0 * ang + vSeed * 6.2831853);
    float inside = 1.0 - smoothstep(petalRadius - 0.05, petalRadius, r);
    float center = 1.0 - smoothstep(0.12, 0.2, r);
    vec3 col = mix(vColor * 0.55, vColor, smoothstep(0.1, petalRadius, r));
    col = mix(col, vec3(1.0, 0.82, 0.35), center);
    float halo = exp(-r * r * 3.0) * 0.25;
    float fade = 1.0 - smoothstep(20.0, 60.0, vDepth);
    gl_FragColor = vec4(col * uLight, max(inside * 0.95, halo) * fade);
  }
`,C=14,w=Math.tan(u.degToRad(27.5)),T=new WeakSet,E=class extends r{constructor(...e){super(...e),p(this,T)}build(){let r=g(`#06301f`),a=g(`#1fa66a`),o=g(`#ffd37a`),c=g(`#0c4a30`);this.sky=e(this,y,{uDeep:{value:g(`#052415`)},uMid:{value:g(`#1b6b45`)},uGold:{value:g(`#f2a64a`)},uLight:{value:1}}),h(T,this,D).call(this,r,a,o,c),h(T,this,O).call(this),this.shafts=i(this,{count:this.count(10,4),color:g(`#ffd98a`),x:[-16,16],y:[3,6],z:[-35,-4],width:[3,7],length:[30,38],tilt:[.25,.4]});for(let[e,t]of[[-30,3],[-15,9]])this.fogLayers=this.fogLayers??[],this.fogLayers.push(n(this,{width:90,height:26,position:new s(0,-2,e),light:g(`#bff0a8`),shade:g(`#2f7a4a`),coverage:.48,alpha:.22,seed:t}));this.pollen=t(this,{count:this.count(1200,60),box:[50,30,60],center:[0,0,-15],flow:[.1,.25,.05],colorA:g(`#ffd37a`),colorB:g(`#ff9f45`),size:1,alpha:.7}),this.sparks=t(this,{count:this.count(500,30),box:[44,26,50],center:[0,0,-12],flow:[0,.5,0],colorA:g(`#fff1a8`),colorB:g(`#b6ff8a`),size:1.6,alpha:.05}),this.phase=0,this.fogPhase=0}animate(e,t){let n=.85+t.level*.35;this.sky.material.uniforms.uLight.value=n;let r=.5+t.mid*1.5,i=this.leafUniforms;i.uTime.value=this.time,i.uSway.value=r,i.uPulse.value=t.bass,i.uLight.value=n;let a=this.flowers.uniforms;a.uTime.value=this.time,a.uPulse.value=t.bass*.15,a.uBob.value=.3+t.mid*.5,a.uLight.value=n,this.shafts.update(e,.4+t.level*.3+t.treble*.5),this.fogPhase+=e*(.3+t.mid*.5);for(let e of this.fogLayers)e.uniforms.uPhase.value=this.fogPhase;this.phase+=e*(.8+t.mid*1.2);for(let e of[this.pollen,this.sparks])e.uniforms.uPhase.value=this.phase,e.uniforms.uTreble.value=t.treble,e.uniforms.uPeak.value=t.peak;this.sparks.uniforms.uAlpha.value=.05+t.treble*1.6+t.peak*.6}};function D(e,t,n,r){let i=this.count(220,70),a=new l(1,1,1,4);a.translate(0,.5,0);let o=new Float32Array(i),p=new Float32Array(i);this.leafUniforms={uTime:{value:0},uSway:{value:.5},uPulse:{value:0},uLight:{value:1},uDeep:{value:e},uLeaf:{value:t},uGold:{value:n},uFogColor:{value:r}};let h=new f(a,new c({vertexShader:b,fragmentShader:x,uniforms:this.leafUniforms,side:2}),i),g=this.random,y=new _,S=new v,T=new d,E=new s,D=new s;for(let e=0;e<i;e++){let t=u.lerp(-34,5,g()),n=C-t,r=n*w,i=r*1.25,a=g()*Math.PI*2,s=.8+g()*.5;E.set(Math.cos(a)*i*s,Math.sin(a)*r*s,t);let c=Math.atan2(E.x,-E.y)+(g()-.5)*1.2;T.set((g()-.5)*.5,(g()-.5)*.8,c),S.setFromEuler(T);let l=.7+n*.025;D.set((1.6+g()*2.2)*l,(4+g()*6)*l,1),y.compose(E,S,D),h.setMatrixAt(e,y),o[e]=g(),p[e]=g()}h.instanceMatrix.needsUpdate=!0,a.setAttribute(`aSeed`,new m(o,1)),a.setAttribute(`aTint`,new m(p,1)),h.frustumCulled=!1,this.add(h)}function O(){let e=[`#ff8a3d`,`#ffd36b`,`#ff7aa8`,`#fff1d6`].map(g),t=this.random,n=[],r=this.count(36,12);for(let i=0;i<r;i++)n.push({position:new s(-16+t()*32,-8+t()*16,-30+t()*30),scale:.9+t()*1.3,color:e[Math.floor(t()*e.length)],seed:t()});this.flowers=o(this,{items:n,fragment:S,uniforms:{uLight:{value:1}}})}export{E as SeWorld};