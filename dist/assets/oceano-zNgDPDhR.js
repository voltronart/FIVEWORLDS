import{a as e,i as t,o as n,r,s as i}from"./world-kit-BRlIykYX.js";import{D as a,E as o,S as s,f as c,g as l,i as u,p as d,r as f,s as p,t as m,y as h}from"./index-D-b5uBCn.js";var g=`
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform float uLight;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uDeep, uMid, smoothstep(-0.9, 0.35, h));
    col = mix(col, uHorizon, exp(-abs(h) * 6.0) * 0.75);
    gl_FragColor = vec4(col * uLight, 1.0);
  }
`,_=`
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,v=`
  ${i}
  uniform float uPhase;
  uniform float uAmp;
  uniform float uTreble;
  uniform vec3 uDeep;
  uniform vec3 uBright;
  uniform vec3 uHorizon;
  varying vec3 vWorld;
  void main() {
    vec2 p = vWorld.xz * 0.06;
    vec2 warp = vec2(fbm2(p * 2.0 + uPhase * 0.25), fbm2(p * 2.0 + 7.3 - uPhase * 0.2)) - 0.5;
    float w = fbm2(p * 3.0 + warp * uAmp * 2.5 + uPhase * 0.15);
    float glint = pow(smoothstep(0.55, 0.9, w), 2.0);
    vec3 col = mix(uDeep, uBright, 0.25 + w * 0.55 * (0.6 + uAmp * 0.5));
    col += uBright * glint * (0.35 + uTreble * 0.8);
    float dist = distance(vWorld, cameraPosition);
    col = mix(col, uHorizon, smoothstep(30.0, 150.0, dist));
    gl_FragColor = vec4(col, 1.0);
  }
`,y=`
  ${i}
  uniform float uPhase;
  uniform float uTreble;
  uniform vec3 uDeep;
  uniform vec3 uBright;
  uniform vec3 uHorizon;
  varying vec3 vWorld;
  void main() {
    vec2 p = vWorld.xz * 0.12;
    float n = fbm2(p * 2.4 + vec2(uPhase * 0.2, -uPhase * 0.15));
    float caustic = pow(1.0 - abs(n * 2.0 - 1.0), 6.0);
    vec3 col = uDeep * 1.4 + uBright * caustic * (0.18 + uTreble * 0.55);
    float dist = distance(vWorld, cameraPosition);
    col = mix(col, uHorizon, smoothstep(25.0, 120.0, dist));
    gl_FragColor = vec4(col, 1.0);
  }
`,b=`
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vHeight;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    vHeight = position.y;
    gl_Position = projectionMatrix * mv;
  }
`,x=`
  uniform float uGlow;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying float vHeight;
  void main() {
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.0);
    float a = (fresnel * 0.85 + 0.1) * uGlow * (0.4 + 0.6 * vHeight);
    gl_FragColor = vec4(mix(uColorA, uColorB, fresnel), a);
  }
`,S=`
  uniform float uTime;
  uniform float uSway;
  attribute float aT;
  attribute float aPhase;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 1.6 + aT * 5.0 + aPhase) * 0.3 * aT * uSway;
    p.z += cos(uTime * 1.3 + aT * 4.0 + aPhase * 1.7) * 0.3 * aT * uSway;
    vAlpha = (1.0 - aT) * 0.7;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`,C=`
  uniform vec3 uColor;
  uniform float uGlow;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(uColor, vAlpha * uGlow);
  }
`,w=14,T=-14,E=new WeakSet,D=class extends n{constructor(...e){super(...e),u(this,E)}build(){let n=m(`#021a2b`),i=m(`#0a7f95`),a=m(`#b8f4ff`);this.sky=e(this,g,{uDeep:{value:n},uMid:{value:m(`#07607a`)},uHorizon:{value:i},uLight:{value:1}}),this.surfaceUniforms={uPhase:{value:0},uAmp:{value:.5},uTreble:{value:0},uDeep:{value:m(`#05566b`)},uBright:{value:a},uHorizon:{value:i}};let c=new h(new s(500,500),new o({vertexShader:_,fragmentShader:v,uniforms:this.surfaceUniforms,side:2}));c.rotation.x=Math.PI/2,c.position.y=w,c.frustumCulled=!1,this.floorUniforms={uPhase:this.surfaceUniforms.uPhase,uTreble:this.surfaceUniforms.uTreble,uDeep:{value:m(`#031f33`)},uBright:{value:a},uHorizon:{value:i}};let l=new h(new s(500,500),new o({vertexShader:_,fragmentShader:y,uniforms:this.floorUniforms,side:2}));l.rotation.x=-Math.PI/2,l.position.y=T,l.frustumCulled=!1,this.add(c,l),this.shafts=r(this,{count:this.count(18,6),color:a,x:[-45,45],y:[3,5],z:[-70,-6],width:[3,9],length:[30,42],tilt:[-.22,.22]}),f(E,this,O).call(this),this.plankton=t(this,{count:this.count(1600,80),box:[70,40,80],center:[0,0,-20],flow:[.05,.25,0],colorA:m(`#7fe8ff`),colorB:m(`#e8fcff`),size:1,sway:.5}),this.planktonPhase=0}animate(e,t){this.surfaceUniforms.uPhase.value+=e*(.5+t.bass*1.5),this.surfaceUniforms.uAmp.value=.45+t.bass*1.1,this.surfaceUniforms.uTreble.value=t.treble+t.peak*.5,this.sky.material.uniforms.uLight.value=.85+t.level*.3+t.peak*.15,this.shafts.update(e,.45+t.treble*1+t.level*.3),this.peakHit&&this.shafts.trigger(1),this.planktonPhase+=e*(.7+t.mid*1.4);let n=this.plankton.uniforms;n.uPhase.value=this.planktonPhase,n.uTreble.value=t.treble,n.uPeak.value=t.peak,f(E,this,k).call(this,e,t)}};function O(){let e=new a(1,20,12,0,Math.PI*2,0,Math.PI/2);this.bellMaterial=new o({vertexShader:b,fragmentShader:x,uniforms:{uGlow:{value:.7},uColorA:{value:m(`#2ec4d6`)},uColorB:{value:m(`#e8fcff`)}},transparent:!0,depthWrite:!1,blending:2,side:2});let t=[],n=[],r=[];for(let e=0;e<12;e++){let i=e/12*Math.PI*2;for(let e=0;e<8;e++)for(let a of[e/8,(e+1)/8]){let e=.85*(1-a*.5);t.push(Math.cos(i)*e,-a*2.6,Math.sin(i)*e),n.push(a),r.push(i)}}let i=new p;i.setAttribute(`position`,new c(t,3)),i.setAttribute(`aT`,new c(n,1)),i.setAttribute(`aPhase`,new c(r,1)),this.tentacleMaterial=new o({vertexShader:S,fragmentShader:C,uniforms:{uTime:{value:0},uSway:{value:1},uGlow:{value:.7},uColor:{value:m(`#9bf0ff`)}},transparent:!0,depthWrite:!1,blending:2}),this.jellies=[];let s=this.random,u=this.count(8,3);for(let t=0;t<u;t++){let t=new d,n=new h(e,this.bellMaterial),r=new l(i,this.tentacleMaterial);n.frustumCulled=!1,r.frustumCulled=!1,t.add(n,r);let a=1.2+s()*1.8;t.scale.setScalar(a),t.position.set(-16+s()*32,-12+s()*24,-38+s()*36),this.add(t),this.jellies.push({group:t,bell:n,size:a,rise:.3+s()*.4,phase:s()*10,driftX:(s()-.5)*.6})}}function k(e,t){let n=.6+t.treble*.6;this.bellMaterial.uniforms.uGlow.value=n,this.tentacleMaterial.uniforms.uGlow.value=n,this.tentacleMaterial.uniforms.uTime.value=this.time,this.tentacleMaterial.uniforms.uSway.value=.8+t.mid*1.2;for(let n of this.jellies){let r=n.group;r.position.y+=e*n.rise*(.7+t.mid),r.position.x+=Math.sin(this.time*.3+n.phase)*e*.5+n.driftX*e*.3,r.position.y>13&&(r.position.y=-13),n.bell.scale.y=.8+.2*Math.sin(this.time*1.4+n.phase)+t.bass*.35,n.bell.scale.x=n.bell.scale.z=1-t.bass*.08}}export{D as OceanoWorld};