import{a as e,i as t,n,o as r,s as i}from"./world-kit-BRlIykYX.js";import{A as a,_ as o,i as s,r as c,t as l}from"./index-D-b5uBCn.js";var u=`
  ${i}
  uniform float uTime;
  uniform float uRays;
  uniform float uSun;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uBelow;
  uniform vec3 uSunColor;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;

    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.35, h));
    col = mix(col, uZenith, smoothstep(0.3, 0.95, h));
    col = mix(col, uBelow, smoothstep(0.0, 0.5, -h));

    // sol no horizonte, à frente
    vec3 sunDir = normalize(vec3(0.0, 0.07, -1.0));
    float s = max(dot(d, sunDir), 0.0);
    float glow = pow(s, 36.0) * 0.95 + pow(s, 6.0) * 0.35;
    col += uSunColor * glow * (0.55 + uSun * 0.6);

    // raios solares: padrão angular periódico (sem emenda) em torno do sol
    if (d.z < -0.05) {
      vec2 q = d.xy / -d.z - vec2(0.0, 0.07);
      float ang = atan(q.y, q.x + 0.0001);
      float r = length(q);
      vec2 dirA = vec2(cos(ang * 3.0), sin(ang * 3.0));
      vec2 dirB = vec2(cos(ang * 7.0), sin(ang * 7.0));
      float beams = fbm2(dirA * 1.4 + uTime * 0.03) * 0.65 + fbm2(dirB * 1.7 - uTime * 0.02) * 0.35;
      float rays = pow(smoothstep(0.38, 0.85, beams), 2.0) * exp(-r * 0.85);
      col += uSunColor * rays * uRays * 0.55;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`,d=14,f=Math.tan(o.degToRad(27.5)),p=new WeakSet,m=class extends r{constructor(...e){super(...e),s(this,p)}build(){this.sky=e(this,u,{uTime:{value:0},uRays:{value:.6},uSun:{value:.6},uZenith:{value:l(`#c9b08a`)},uMid:{value:l(`#e0b66b`)},uHorizon:{value:l(`#e8a33d`)},uBelow:{value:l(`#6a4414`)},uSunColor:{value:l(`#fff1c9`)}}),c(p,this,h).call(this),this.motes=t(this,{count:this.count(1400,60),box:[60,30,70],center:[0,2,-20],flow:[.15,.35,0],colorA:l(`#ffd98a`),colorB:l(`#fff6dc`),size:1.2,sway:.6}),this.cloudPhase=0,this.motePhase=0}animate(e,t){this.cloudPhase+=e*(.35+t.mid*1.1);for(let e of this.layers)e.uniforms.uPhase.value=this.cloudPhase*e.speed,e.uniforms.uCoverage.value=e.baseCoverage-t.bass*.09,e.mesh.scale.y=e.height*(1+t.bass*.12);let n=this.sky.material.uniforms;n.uTime.value=this.time,n.uRays.value=.5+t.treble*1.1+t.peak*.7,n.uSun.value=.55+t.level*.5+t.peak*.6,this.motePhase+=e*(.8+t.mid*1.5+t.peak*3);let r=this.motes.uniforms;r.uPhase.value=this.motePhase,r.uTreble.value=t.treble,r.uPeak.value=t.peak}};function h(){this.layers=[];let e=l(`#fff4dc`),t=l(`#c98f3f`),r=o.lerp,i=({distance:r,v:i,height:o,alpha:s,coverage:c,speed:l,seed:u,lightColor:p=e})=>{let m=r*f,h=n(this,{width:r*3.4,height:o*2*m,position:new a(0,i*m,d-r),light:p,shade:t,coverage:c,alpha:s,seed:u});this.layers.push({...h,baseCoverage:c,speed:l})},s=this.count(5,3);for(let e=0;e<s;e++){let t=s>1?e/(s-1):0;i({distance:r(72,20,t),v:r(-.12,-.6,t),height:r(.5,.85,t),alpha:r(.55,.8,t),coverage:.44,speed:r(.5,1,t),seed:e*1.7})}i({distance:85,v:.5,height:.45,alpha:.35,coverage:.5,speed:.4,seed:11,lightColor:l(`#ffe9b8`)}),i({distance:70,v:.62,height:.45,alpha:.3,coverage:.52,speed:.5,seed:17,lightColor:l(`#ffe9b8`)}),i({distance:9,v:-.95,height:.5,alpha:.3,coverage:.46,speed:1.6,seed:23})}export{m as HeavenWorld};