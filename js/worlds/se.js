import * as THREE from 'three';
import { BaseWorld, GLSL_NOISE } from './world-base.js';
import { createSkyDome, createParticleField, createLightShafts, createFogLayer, createBillboards } from './world-kit.js';
import { hexToVec3 } from '../gateway/space-particles.js';

/**
 * WORLD 03 — SE (Djavan)
 * Um jardim tropical surreal: moldura de folhagem, flores suspensas, raios de
 * sol atravessando as árvores e partículas luminosas.
 *
 * Reatividade:
 *   graves  -> pulsação do ambiente (folhas e flores "respiram")
 *   médias  -> folhas e flores balançam mais
 *   agudos  -> partículas luminosas são liberadas
 *   volume  -> a luz do ambiente varia
 */

const SKY_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

const LEAF_VERTEX = /* glsl */ `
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
`;

const LEAF_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

const FLOWER_FRAGMENT = /* glsl */ `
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
`;

const CAMERA_Z = 14;
const HALF_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(27.5));

export class SeWorld extends BaseWorld {
  build() {
    const deep = hexToVec3('#06301f');
    const leaf = hexToVec3('#1fa66a');
    const gold = hexToVec3('#ffd37a');
    const fogColor = hexToVec3('#0c4a30');

    this.sky = createSkyDome(this, SKY_FRAGMENT, {
      uDeep: { value: hexToVec3('#052415') },
      uMid: { value: hexToVec3('#1b6b45') },
      uGold: { value: hexToVec3('#f2a64a') },
      uLight: { value: 1 },
    });

    this.#buildLeaves(deep, leaf, gold, fogColor);
    this.#buildFlowers();

    // raios de sol atravessando as árvores (inclinados, vindos do alto à esquerda)
    this.shafts = createLightShafts(this, {
      count: this.count(10, 4),
      color: hexToVec3('#ffd98a'),
      x: [-16, 16],
      y: [3, 6],
      z: [-35, -4],
      width: [3, 7],
      length: [30, 38],
      tilt: [0.25, 0.4],
    });

    // névoa quente entre as árvores
    for (const [z, seed] of [[-30, 3], [-15, 9]]) {
      this.fogLayers = this.fogLayers ?? [];
      this.fogLayers.push(
        createFogLayer(this, {
          width: 90,
          height: 26,
          position: new THREE.Vector3(0, -2, z),
          light: hexToVec3('#bff0a8'),
          shade: hexToVec3('#2f7a4a'),
          coverage: 0.48,
          alpha: 0.22,
          seed,
        }),
      );
    }

    // pólen contínuo + partículas luminosas que só aparecem com os agudos
    this.pollen = createParticleField(this, {
      count: this.count(1200, 60),
      box: [50, 30, 60],
      center: [0, 0, -15],
      flow: [0.1, 0.25, 0.05],
      colorA: hexToVec3('#ffd37a'),
      colorB: hexToVec3('#ff9f45'),
      size: 1.0,
      alpha: 0.7,
    });
    this.sparks = createParticleField(this, {
      count: this.count(500, 30),
      box: [44, 26, 50],
      center: [0, 0, -12],
      flow: [0.0, 0.5, 0.0],
      colorA: hexToVec3('#fff1a8'),
      colorB: hexToVec3('#b6ff8a'),
      size: 1.6,
      alpha: 0.05,
    });
    this.phase = 0;
    this.fogPhase = 0;
  }

  animate(delta, audio) {
    const light = 0.85 + audio.level * 0.35; // variações de intensidade alteram a iluminação
    this.sky.material.uniforms.uLight.value = light;

    // graves: pulsação; médias: balanço de folhas e flores
    const sway = 0.5 + audio.mid * 1.5;
    const leaves = this.leafUniforms;
    leaves.uTime.value = this.time;
    leaves.uSway.value = sway;
    leaves.uPulse.value = audio.bass;
    leaves.uLight.value = light;

    const flowers = this.flowers.uniforms;
    flowers.uTime.value = this.time;
    flowers.uPulse.value = audio.bass * 0.15;
    flowers.uBob.value = 0.3 + audio.mid * 0.5;
    flowers.uLight.value = light;

    this.shafts.update(delta, 0.4 + audio.level * 0.3 + audio.treble * 0.5);

    this.fogPhase += delta * (0.3 + audio.mid * 0.5);
    for (const layer of this.fogLayers) layer.uniforms.uPhase.value = this.fogPhase;

    // agudos liberam partículas luminosas
    this.phase += delta * (0.8 + audio.mid * 1.2);
    for (const field of [this.pollen, this.sparks]) {
      field.uniforms.uPhase.value = this.phase;
      field.uniforms.uTreble.value = audio.treble;
      field.uniforms.uPeak.value = audio.peak;
    }
    this.sparks.uniforms.uAlpha.value = 0.05 + audio.treble * 1.6 + audio.peak * 0.6;
  }

  #buildLeaves(deep, leaf, gold, fogColor) {
    const count = this.count(220, 70);
    const geometry = new THREE.PlaneGeometry(1, 1, 1, 4);
    geometry.translate(0, 0.5, 0); // base da folha na origem
    const seeds = new Float32Array(count);
    const tints = new Float32Array(count);

    this.leafUniforms = {
      uTime: { value: 0 },
      uSway: { value: 0.5 },
      uPulse: { value: 0 },
      uLight: { value: 1 },
      uDeep: { value: deep },
      uLeaf: { value: leaf },
      uGold: { value: gold },
      uFogColor: { value: fogColor },
    };
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: LEAF_VERTEX,
        fragmentShader: LEAF_FRAGMENT,
        uniforms: this.leafUniforms,
        side: THREE.DoubleSide,
      }),
      count,
    );

    const rng = this.random;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      // folhas emolduram a cena: ficam nas bordas de cada profundidade, apontando para o centro
      const z = THREE.MathUtils.lerp(-34, 5, rng());
      const distance = CAMERA_Z - z;
      const halfHeight = distance * HALF_FOV_TAN;
      const halfWidth = halfHeight * 1.25;
      const theta = rng() * Math.PI * 2;
      const spread = 0.8 + rng() * 0.5;
      position.set(Math.cos(theta) * halfWidth * spread, Math.sin(theta) * halfHeight * spread, z);

      const towardCenter = Math.atan2(position.x, -position.y) + (rng() - 0.5) * 1.2;
      euler.set((rng() - 0.5) * 0.5, (rng() - 0.5) * 0.8, towardCenter);
      quaternion.setFromEuler(euler);

      const size = 0.7 + distance * 0.025;
      scale.set((1.6 + rng() * 2.2) * size, (4 + rng() * 6) * size, 1);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
      seeds[i] = rng();
      tints[i] = rng();
    }
    mesh.instanceMatrix.needsUpdate = true;
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 1));
    mesh.frustumCulled = false;
    this.add(mesh);
  }

  #buildFlowers() {
    const palette = ['#ff8a3d', '#ffd36b', '#ff7aa8', '#fff1d6'].map(hexToVec3);
    const rng = this.random;
    const items = [];
    const count = this.count(36, 12);
    for (let i = 0; i < count; i++) {
      items.push({
        position: new THREE.Vector3(-16 + rng() * 32, -8 + rng() * 16, -30 + rng() * 30),
        scale: 0.9 + rng() * 1.3,
        color: palette[Math.floor(rng() * palette.length)],
        seed: rng(),
      });
    }
    this.flowers = createBillboards(this, {
      items,
      fragment: FLOWER_FRAGMENT,
      uniforms: { uLight: { value: 1 } },
    });
  }
}
