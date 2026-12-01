import * as THREE from 'three';
import { BaseWorld, GLSL_NOISE } from './world-base.js';
import { createSkyDome, createParticleField, createFogLayer, createBillboards } from './world-kit.js';
import { hexToVec3 } from '../gateway/space-particles.js';

/**
 * WORLD 04 — NO. 1 PARTY ANTHEM (Arctic Monkeys)
 * Uma rua noturna de asfalto molhado: prédios com janelas, letreiros de neon,
 * postes, névoa e reflexos no chão.
 *
 * Reatividade:
 *   graves  -> letreiros e postes pulsam
 *   médias  -> janelas e luzes cintilam, a névoa se move
 *   agudos  -> pequenos flashes e reflexos no asfalto
 *   volume  -> a iluminação geral da cidade varia
 */

const MAX_LIGHTS = 12;
const STREET_Y = -3.4;

const SKY_FRAGMENT = /* glsl */ `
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
`;

const BUILDING_VERTEX = /* glsl */ `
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
`;

const BUILDING_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

const WORLD_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// Asfalto molhado: reflexos alongados das fontes de luz
const GROUND_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
  uniform vec3 uLightPos[${MAX_LIGHTS}];
  uniform vec3 uLightColor[${MAX_LIGHTS}];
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
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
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
`;

const SIGN_FRAGMENT = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uPulse;
  uniform float uFlicker;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(uTex, vUv);
    gl_FragColor = vec4(t.rgb * (0.9 + uPulse * 0.7) * uFlicker, t.a);
  }
`;

const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uPulse;
  uniform float uFlicker;
  varying vec2 vUv;
  void main() {
    vec2 q = abs(vUv - 0.5) * 2.0;
    float g = exp(-pow(max(q.x * 0.9, q.y * 1.2), 2.0) * 2.5);
    gl_FragColor = vec4(uColor, g * (0.18 + uPulse * 0.5) * uFlicker);
  }
`;

const LAMP_FRAGMENT = /* glsl */ `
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
`;

const SIGNS = [
  { text: 'BAR', color: '#ffb347', side: -1, z: -6, y: 4.5 },
  { text: 'OPEN', color: '#ff6a2b', side: 1, z: -14, y: 6.5 },
  { text: 'HOTEL', color: '#2ec4d6', side: -1, z: -24, y: 7.5 },
  { text: 'No. 1', color: '#9b5de5', side: 1, z: -34, y: 5 },
  { text: 'DINER', color: '#ffb347', side: -1, z: -46, y: 8 },
  { text: 'CLUB', color: '#ff6a2b', side: 1, z: -58, y: 6 },
];

/** Desenha um letreiro de neon em um canvas. Sem canvas (testes), usa pixel branco. */
function makeNeonTexture(text, color) {
  let texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 256);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let size = 150;
      ctx.font = `700 ${size}px Arial, Helvetica, sans-serif`;
      const width = ctx.measureText(text).width;
      if (width > 440) {
        size = Math.floor((size * 440) / width);
        ctx.font = `700 ${size}px Arial, Helvetica, sans-serif`;
      }
      ctx.shadowColor = color;
      ctx.shadowBlur = 28;
      ctx.lineWidth = 10;
      ctx.strokeStyle = color;
      ctx.strokeText(text, 256, 128);
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#fff4e0';
      ctx.fillText(text, 256, 128);
      ctx.shadowBlur = 20;
      ctx.lineWidth = 8;
      ctx.strokeRect(14, 14, 484, 228);
      texture = new THREE.CanvasTexture(canvas);
    }
  }
  if (!texture) {
    texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    texture.needsUpdate = true;
  }
  return texture;
}

export class PartyAnthemWorld extends BaseWorld {
  build() {
    const warm = hexToVec3('#ffb35c');
    const cool = hexToVec3('#2ec4d6');
    const purple = hexToVec3('#5b2a86');
    const fogColor = hexToVec3('#140a22');

    this.shared = {
      uTime: { value: 0 },
      uCity: { value: 0.8 },
      uMid: { value: 0 },
      uTreble: { value: 0 },
      uFogColor: { value: fogColor },
    };
    this.pulse = { value: 0 };
    this.lights = []; // { position, color, kind }

    this.sky = createSkyDome(this, SKY_FRAGMENT, {
      uPurple: { value: purple },
      uBlack: { value: hexToVec3('#02020a') },
      uOrange: { value: hexToVec3('#c4601b') },
      uCity: this.shared.uCity,
    });

    this.#buildGround();
    this.#buildBuildings(warm, cool, purple);
    this.#buildLamps();
    this.#buildSigns();
    this.#registerGroundLights();

    // névoa urbana ao longo da rua
    this.haze = [-12, -30, -55].map((z, i) =>
      createFogLayer(this, {
        width: 80,
        height: 26,
        position: new THREE.Vector3(0, 3, z),
        light: hexToVec3('#6b4a8a'),
        shade: hexToVec3('#142634'),
        coverage: 0.45,
        alpha: 0.22,
        seed: i * 2.3,
      }),
    );

    this.dust = createParticleField(this, {
      count: this.count(900, 50),
      box: [30, 18, 70],
      center: [0, 2, -25],
      flow: [0, -0.15, 0],
      colorA: hexToVec3('#ffb35c'),
      colorB: hexToVec3('#6fd0e0'),
      size: 0.8,
      alpha: 0.8,
    });
    this.phase = 0;
    this.hazePhase = 0;
  }

  animate(delta, audio) {
    const city = 0.75 + audio.level * 0.6; // mudanças de intensidade alteram a cidade
    this.shared.uTime.value = this.time;
    this.shared.uCity.value = city;
    this.shared.uMid.value = audio.mid;
    this.shared.uTreble.value = audio.treble;
    this.pulse.value = audio.bass;

    // graves: letreiros e postes pulsam; agudos: flashes discretos
    this.lampBillboards.uniforms.uPulse.value = audio.bass * 0.35;
    this.#updateSignFlicker();
    this.#updateGroundLights(audio);

    this.hazePhase += delta * (0.25 + audio.mid * 0.5);
    for (const layer of this.haze) {
      layer.uniforms.uPhase.value = this.hazePhase;
      layer.uniforms.uAlpha.value = 0.18 + audio.level * 0.12;
    }

    this.phase += delta * (0.8 + audio.mid * 1.2);
    this.dust.uniforms.uPhase.value = this.phase;
    this.dust.uniforms.uTreble.value = audio.treble;
    this.dust.uniforms.uPeak.value = audio.peak;
  }

  #buildGround() {
    this.groundUniforms = {
      uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3(0, 0, 9999)) },
      uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
      uTime: this.shared.uTime,
      uCity: this.shared.uCity,
      uTreble: this.shared.uTreble,
      uBase: { value: hexToVec3('#0b0d18') },
      uFogColor: this.shared.uFogColor,
      uLine: { value: hexToVec3('#ffb35c') },
    };
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.ShaderMaterial({
        vertexShader: WORLD_VERTEX,
        fragmentShader: GROUND_FRAGMENT,
        uniforms: this.groundUniforms,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = STREET_Y;
    ground.frustumCulled = false;
    this.add(ground);
  }

  #buildBuildings(warm, cool, purple) {
    const rng = this.random;
    const placements = [];
    for (const side of [-1, 1]) {
      let z = 10;
      while (z > -95) {
        const depth = 7 + rng() * 4;
        const width = 6 + rng() * 3;
        const height = 14 + rng() * 24;
        placements.push({
          x: side * (8.5 + width / 2),
          y: STREET_Y + height / 2,
          z: z - depth / 2,
          width,
          height,
          depth,
          seed: rng(),
        });
        z -= depth;
      }
    }

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const seeds = new Float32Array(placements.length);
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: BUILDING_VERTEX,
        fragmentShader: BUILDING_FRAGMENT,
        uniforms: {
          uTime: this.shared.uTime,
          uCity: this.shared.uCity,
          uMid: this.shared.uMid,
          uBase: { value: hexToVec3('#10122a') },
          uWarm: { value: warm },
          uCool: { value: cool },
          uPurple: { value: purple },
          uFogColor: this.shared.uFogColor,
        },
      }),
      placements.length,
    );
    const matrix = new THREE.Matrix4();
    placements.forEach((b, i) => {
      matrix.compose(
        new THREE.Vector3(b.x, b.y, b.z),
        new THREE.Quaternion(),
        new THREE.Vector3(b.width, b.height, b.depth),
      );
      mesh.setMatrixAt(i, matrix);
      seeds[i] = b.seed;
    });
    mesh.instanceMatrix.needsUpdate = true;
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    mesh.frustumCulled = false;
    this.add(mesh);
  }

  #buildLamps() {
    const lampZ = [0, -22, -44];
    const poleGeometry = new THREE.CylinderGeometry(0.07, 0.09, 7.5, 6);
    poleGeometry.translate(0, 3.75, 0);
    const poles = new THREE.InstancedMesh(poleGeometry, new THREE.MeshBasicMaterial({ color: 0x0a0a12 }), lampZ.length * 2);
    const matrix = new THREE.Matrix4();
    const items = [];
    const lampColor = hexToVec3('#ffb35c');
    let index = 0;
    for (const side of [-1, 1]) {
      for (const z of lampZ) {
        const x = side * 6.6;
        matrix.makeTranslation(x, STREET_Y, z);
        poles.setMatrixAt(index++, matrix);
        items.push({ position: new THREE.Vector3(x, STREET_Y + 7.6, z), scale: 3.2, color: lampColor, seed: this.random() });
        this.lights.push({ x, z, color: lampColor, kind: 'lamp' });
      }
    }
    poles.instanceMatrix.needsUpdate = true;
    poles.frustumCulled = false;
    this.add(poles);

    this.lampBillboards = createBillboards(this, {
      items,
      fragment: LAMP_FRAGMENT,
      additive: true,
    });
  }

  #buildSigns() {
    this.signs = SIGNS.map((def, i) => {
      const color = hexToVec3(def.color);
      const uniforms = {
        uTex: { value: makeNeonTexture(def.text, def.color) },
        uPulse: this.pulse,
        uFlicker: { value: 1 },
      };
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 2.3),
        new THREE.ShaderMaterial({
          vertexShader: PLANE_VERTEX,
          fragmentShader: SIGN_FRAGMENT,
          uniforms,
          transparent: true,
          depthWrite: false,
        }),
      );
      const x = def.side * 7.2;
      sign.position.set(x, def.y, def.z);
      sign.rotation.y = def.side * -0.6; // gira levemente em direção ao centro da rua

      const glowUniforms = { uColor: { value: color }, uPulse: this.pulse, uFlicker: uniforms.uFlicker };
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.ShaderMaterial({
          vertexShader: PLANE_VERTEX,
          fragmentShader: GLOW_FRAGMENT,
          uniforms: glowUniforms,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      glow.scale.set(9, 5, 1);
      glow.position.z = -0.05;
      sign.add(glow);
      sign.frustumCulled = false;
      glow.frustumCulled = false;
      this.add(sign);

      this.lights.push({ x, z: def.z, color, kind: 'sign', index: i });
      return { flicker: uniforms.uFlicker, seed: i * 1.9 };
    });
  }

  #registerGroundLights() {
    this.lights = this.lights.slice(0, MAX_LIGHTS);
    this.lights.forEach((light, i) => {
      this.groundUniforms.uLightPos.value[i].set(light.x, 0, light.z);
      this.groundUniforms.uLightColor.value[i].copy(light.color).multiplyScalar(0.6);
    });
  }

  #updateGroundLights(audio) {
    const colors = this.groundUniforms.uLightColor.value;
    this.lights.forEach((light, i) => {
      const base = light.kind === 'lamp' ? 0.7 + audio.bass * 0.9 : 0.6 + audio.bass * 0.7 + audio.treble * 0.3;
      const drift = 0.9 + 0.1 * Math.sin(this.time * 0.7 + i * 1.7) * (0.5 + audio.mid);
      colors[i].copy(light.color).multiplyScalar(base * drift);
    });
  }

  /** Um letreiro "falha" de vez em quando; a queda é discreta (nunca pisca forte). */
  #updateSignFlicker() {
    this.signs.forEach((sign, i) => {
      let value = 1;
      if (!this.reducedMotion && i === 2) {
        const cycle = Math.sin(this.time * 1.3 + sign.seed) * Math.sin(this.time * 7.1);
        if (cycle > 0.85) value = 0.72;
      }
      sign.flicker.value = value;
    });
  }
}

const PLANE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
