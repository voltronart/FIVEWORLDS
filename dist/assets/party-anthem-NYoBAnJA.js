import{a as e,i as t,n,o as r,s as i,t as a}from"./world-kit-BRlIykYX.js";import{A as o,E as s,S as c,a as l,b as u,c as d,h as f,i as p,l as m,m as h,r as g,t as _,u as v,v as y,w as b,y as x}from"./index-D-b5uBCn.js";var S=12,C=-3.4,w=`
  uniform vec3 uPurple;
  uniform vec3 uBlack;
  uniform vec3 uOrange;
  uniform float uCity;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uPurple * 0.5, uBlack, smoothstep(0.0, 0.7, h));
    float glow = exp(-abs(h) * 7.0) * smoothstep(-0.2, 0.9, -d.z);
    col += uOrange * glow * 0.55 * uCity;
    gl_FragColor = vec4(col, 1.0);
  }
`,T=`
  attribute float aSeed;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vSeed;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 wp = m * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormalW = normalize(mat3(m) * normal);
    vSeed = aSeed;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`,E=`
  ${i}
  uniform float uTime;
  uniform float uCity;
  uniform float uMid;
  uniform vec3 uBase;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uPurple;
  uniform vec3 uFogColor;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vSeed;
  void main() {
    vec3 n = normalize(vNormalW);
    vec2 uvw = vWorld.xz;
    float facing = 0.0;
    if (abs(n.x) > 0.5) { uvw = vec2(vWorld.z, vWorld.y); facing = 1.0; }
    else if (abs(n.z) > 0.5) { uvw = vec2(vWorld.x, vWorld.y); facing = 1.0; }

    vec2 cellSize = vec2(1.7, 2.3);
    vec2 id = floor(uvw / cellSize);
    vec2 f = fract(uvw / cellSize);
    float h = hash21(id + vSeed * 37.0);

    // retângulo da janela dentro de cada célula
    float window = step(0.18, f.x) * step(f.x, 0.78) * step(0.22, f.y) * step(f.y, 0.8);
    float lit = step(0.55, h) * facing * window;
    float flicker = 0.75 + 0.25 * sin(uTime * (0.6 + h * 2.0 + uMid * 2.0) + h * 50.0);
    vec3 windowColor = mix(mix(uWarm, uCool, step(0.8, h)), uPurple, step(0.94, h));

    vec3 col = uBase * (0.6 + 0.4 * smoothstep(-3.0, 30.0, vWorld.y));
    col += uWarm * 0.05 * (1.0 - smoothstep(-3.4, 6.0, vWorld.y)) * facing; // luz da rua na base
    col += windowColor * lit * flicker * (0.7 + uCity * 0.9);

    float dist = distance(vWorld, cameraPosition);
    col = mix(col, uFogColor, smoothstep(18.0, 110.0, dist));
    gl_FragColor = vec4(col, 1.0);
  }
`,D=`
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,O=`
  ${i}
  uniform vec3 uLightPos[${S}];
  uniform vec3 uLightColor[${S}];
  uniform float uTime;
  uniform float uCity;
  uniform float uTreble;
  uniform vec3 uBase;
  uniform vec3 uFogColor;
  uniform vec3 uLine;
  varying vec3 vWorld;
  void main() {
    vec2 q = vWorld.xz;
    float puddle = fbm2(q * 0.35 + 3.0);
    float wet = 0.55 + 0.45 * smoothstep(0.35, 0.7, puddle);
    float ripple = fbm2(vec2(q.x * 2.5, q.y * 0.6 - uTime * 0.05));

    vec3 col = uBase * (0.8 + 0.4 * puddle);
    vec3 reflection = vec3(0.0);
    for (int i = 0; i < ${S}; i++) {
      vec3 L = uLightPos[i];
      float dz = q.y - L.z; // positivo = mais perto da câmera
      float spread = 0.5 + max(dz, 0.0) * 0.05;
      float a = (q.x - L.x) / spread;
      float across = exp(-a * a);
      float along = smoothstep(-1.0, 1.5, dz) * exp(-max(dz, 0.0) * 0.045);
      reflection += uLightColor[i] * across * along * (0.45 + 0.9 * ripple);
    }
    col += reflection * wet * uCity;

    // agudos: pequenos reflexos cintilantes
    float glint = pow(noise2(q * 6.0 + uTime * 0.6), 8.0) * uTreble;
    col += vec3(1.0, 0.85, 0.6) * glint * 0.5 * wet;

    // faixa central tracejada
    float dash = step(0.5, fract(q.y * 0.08)) * (1.0 - smoothstep(0.0, 0.18, abs(q.x)));
    col += uLine * dash * 0.12;

    float dist = distance(vWorld, cameraPosition);
    col = mix(col, uFogColor, smoothstep(25.0, 120.0, dist));
    gl_FragColor = vec4(col, 1.0);
  }
`,k=`
  uniform sampler2D uTex;
  uniform float uPulse;
  uniform float uFlicker;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(uTex, vUv);
    gl_FragColor = vec4(t.rgb * (0.9 + uPulse * 0.7) * uFlicker, t.a);
  }
`,A=`
  uniform vec3 uColor;
  uniform float uPulse;
  uniform float uFlicker;
  varying vec2 vUv;
  void main() {
    vec2 q = abs(vUv - 0.5) * 2.0;
    float g = exp(-pow(max(q.x * 0.9, q.y * 1.2), 2.0) * 2.5);
    gl_FragColor = vec4(uColor, g * (0.18 + uPulse * 0.5) * uFlicker);
  }
`,j=`
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vSeed;
  varying float vDepth;
  void main() {
    float r = length((vUv - 0.5) * 2.0);
    float g = exp(-r * r * 5.0);
    float fade = 1.0 - smoothstep(60.0, 130.0, vDepth);
    gl_FragColor = vec4(vColor, g * 0.9 * fade);
  }
`,M=[{text:`BAR`,color:`#ffb347`,side:-1,z:-6,y:4.5},{text:`OPEN`,color:`#ff6a2b`,side:1,z:-14,y:6.5},{text:`HOTEL`,color:`#2ec4d6`,side:-1,z:-24,y:7.5},{text:`No. 1`,color:`#9b5de5`,side:1,z:-34,y:5},{text:`DINER`,color:`#ffb347`,side:-1,z:-46,y:8},{text:`CLUB`,color:`#ff6a2b`,side:1,z:-58,y:6}];function N(e,t){let n;if(typeof document<`u`){let r=document.createElement(`canvas`);r.width=512,r.height=256;let i=r.getContext(`2d`);if(i){i.clearRect(0,0,512,256),i.textAlign=`center`,i.textBaseline=`middle`;let a=150;i.font=`700 ${a}px Arial, Helvetica, sans-serif`;let o=i.measureText(e).width;o>440&&(a=Math.floor(a*440/o),i.font=`700 ${a}px Arial, Helvetica, sans-serif`),i.shadowColor=t,i.shadowBlur=28,i.lineWidth=10,i.strokeStyle=t,i.strokeText(e,256,128),i.shadowBlur=8,i.fillStyle=`#fff4e0`,i.fillText(e,256,128),i.shadowBlur=20,i.lineWidth=8,i.strokeRect(14,14,484,228),n=new d(r)}}return n||(n=new v(new Uint8Array([255,255,255,255]),1,1),n.needsUpdate=!0),n}var P=new WeakSet,F=class extends r{constructor(...e){super(...e),p(this,P)}build(){let r=_(`#ffb35c`),i=_(`#2ec4d6`),a=_(`#5b2a86`),s=_(`#140a22`);this.shared={uTime:{value:0},uCity:{value:.8},uMid:{value:0},uTreble:{value:0},uFogColor:{value:s}},this.pulse={value:0},this.lights=[],this.sky=e(this,w,{uPurple:{value:a},uBlack:{value:_(`#02020a`)},uOrange:{value:_(`#c4601b`)},uCity:this.shared.uCity}),g(P,this,I).call(this),g(P,this,L).call(this,r,i,a),g(P,this,R).call(this),g(P,this,z).call(this),g(P,this,B).call(this),this.haze=[-12,-30,-55].map((e,t)=>n(this,{width:80,height:26,position:new o(0,3,e),light:_(`#6b4a8a`),shade:_(`#142634`),coverage:.45,alpha:.22,seed:t*2.3})),this.dust=t(this,{count:this.count(900,50),box:[30,18,70],center:[0,2,-25],flow:[0,-.15,0],colorA:_(`#ffb35c`),colorB:_(`#6fd0e0`),size:.8,alpha:.8}),this.phase=0,this.hazePhase=0}animate(e,t){let n=.75+t.level*.6;this.shared.uTime.value=this.time,this.shared.uCity.value=n,this.shared.uMid.value=t.mid,this.shared.uTreble.value=t.treble,this.pulse.value=t.bass,this.lampBillboards.uniforms.uPulse.value=t.bass*.35,g(P,this,H).call(this),g(P,this,V).call(this,t),this.hazePhase+=e*(.25+t.mid*.5);for(let e of this.haze)e.uniforms.uPhase.value=this.hazePhase,e.uniforms.uAlpha.value=.18+t.level*.12;this.phase+=e*(.8+t.mid*1.2),this.dust.uniforms.uPhase.value=this.phase,this.dust.uniforms.uTreble.value=t.treble,this.dust.uniforms.uPeak.value=t.peak}};function I(){this.groundUniforms={uLightPos:{value:Array.from({length:S},()=>new o(0,0,9999))},uLightColor:{value:Array.from({length:S},()=>new o)},uTime:this.shared.uTime,uCity:this.shared.uCity,uTreble:this.shared.uTreble,uBase:{value:_(`#0b0d18`)},uFogColor:this.shared.uFogColor,uLine:{value:_(`#ffb35c`)}};let e=new x(new c(400,400),new s({vertexShader:D,fragmentShader:O,uniforms:this.groundUniforms}));e.rotation.x=-Math.PI/2,e.position.y=C,e.frustumCulled=!1,this.add(e)}function L(e,t,n){let r=this.random,i=[];for(let e of[-1,1]){let t=10;for(;t>-95;){let n=7+r()*4,a=6+r()*3,o=14+r()*24;i.push({x:e*(8.5+a/2),y:C+o/2,z:t-n/2,width:a,height:o,depth:n,seed:r()}),t-=n}}let a=new l(1,1,1),c=new Float32Array(i.length),u=new f(a,new s({vertexShader:T,fragmentShader:E,uniforms:{uTime:this.shared.uTime,uCity:this.shared.uCity,uMid:this.shared.uMid,uBase:{value:_(`#10122a`)},uWarm:{value:e},uCool:{value:t},uPurple:{value:n},uFogColor:this.shared.uFogColor}}),i.length),d=new y;i.forEach((e,t)=>{d.compose(new o(e.x,e.y,e.z),new b,new o(e.width,e.height,e.depth)),u.setMatrixAt(t,d),c[t]=e.seed}),u.instanceMatrix.needsUpdate=!0,a.setAttribute(`aSeed`,new h(c,1)),u.frustumCulled=!1,this.add(u)}function R(){let e=[0,-22,-44],t=new m(.07,.09,7.5,6);t.translate(0,3.75,0);let n=new f(t,new u({color:657938}),e.length*2),r=new y,i=[],s=_(`#ffb35c`),c=0;for(let t of[-1,1])for(let a of e){let e=t*6.6;r.makeTranslation(e,C,a),n.setMatrixAt(c++,r),i.push({position:new o(e,4.199999999999999,a),scale:3.2,color:s,seed:this.random()}),this.lights.push({x:e,z:a,color:s,kind:`lamp`})}n.instanceMatrix.needsUpdate=!0,n.frustumCulled=!1,this.add(n),this.lampBillboards=a(this,{items:i,fragment:j,additive:!0})}function z(){this.signs=M.map((e,t)=>{let n=_(e.color),r={uTex:{value:N(e.text,e.color)},uPulse:this.pulse,uFlicker:{value:1}},i=new x(new c(4.6,2.3),new s({vertexShader:U,fragmentShader:k,uniforms:r,transparent:!0,depthWrite:!1})),a=e.side*7.2;i.position.set(a,e.y,e.z),i.rotation.y=e.side*-.6;let o={uColor:{value:n},uPulse:this.pulse,uFlicker:r.uFlicker},l=new x(new c(1,1),new s({vertexShader:U,fragmentShader:A,uniforms:o,transparent:!0,depthWrite:!1,blending:2}));return l.scale.set(9,5,1),l.position.z=-.05,i.add(l),i.frustumCulled=!1,l.frustumCulled=!1,this.add(i),this.lights.push({x:a,z:e.z,color:n,kind:`sign`,index:t}),{flicker:r.uFlicker,seed:t*1.9}})}function B(){this.lights=this.lights.slice(0,S),this.lights.forEach((e,t)=>{this.groundUniforms.uLightPos.value[t].set(e.x,0,e.z),this.groundUniforms.uLightColor.value[t].copy(e.color).multiplyScalar(.6)})}function V(e){let t=this.groundUniforms.uLightColor.value;this.lights.forEach((n,r)=>{let i=n.kind===`lamp`?.7+e.bass*.9:.6+e.bass*.7+e.treble*.3,a=.9+.1*Math.sin(this.time*.7+r*1.7)*(.5+e.mid);t[r].copy(n.color).multiplyScalar(i*a)})}function H(){this.signs.forEach((e,t)=>{let n=1;!this.reducedMotion&&t===2&&Math.sin(this.time*1.3+e.seed)*Math.sin(this.time*7.1)>.85&&(n=.72),e.flicker.value=n})}var U=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;export{F as PartyAnthemWorld};