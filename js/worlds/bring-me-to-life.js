import * as THREE from 'three';
import { BaseWorld, GLSL_NOISE, clamp01, follow } from './world-base.js';
import { createSkyDome, createParticleField, createFogLayer, createLightShafts } from './world-kit.js';
import { hexToVec3 } from '../gateway/space-particles.js';

/**
 * WORLD 05 — BRING ME TO LIFE (Evanescence)
 * Uma catedral gótica adormecida: nave com colunas e arcos ogivais, vitral
 * monumental ao fundo, névoa, feixes de luz e fragmentos de pedra no chão.
 * O mundo DESPERTA conforme a música evolui (progress): começa escuro e
 * quase parado, e termina luminoso, com os fragmentos flutuando.
 *
 * Reatividade:
 *   graves  -> ondas de energia percorrem a nave
 *   médias  -> estruturas (fragmentos) e partículas se movem
 *   agudos  -> vitral e feixes de luz se intensificam
 *   picos   -> expansão luminosa a partir do vitral
 */

const FLOOR_Y = -6;
const COLUMN_X = 7;
const COLUMN_TOP = 14;
const BAYS = 10;
const BAY_SPACING = 8;
const FIRST_Z = 2;
const WINDOW_Z = -78;

const SKY_FRAGMENT = /* glsl */ `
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
`;

const STONE_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 wp = m * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormal = normalize(mat3(m) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Pedra escura iluminada por trás (contra o vitral): brilho nas bordas + ondas de energia
const STONE_FRAGMENT = /* glsl */ `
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
`;

const WORLD_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FLOOR_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

const PLANE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Vitral: janela em arco ogival, vidro fragmentado (voronoi), chumbo escuro e rosácea
const WINDOW_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

// Brilho ao redor do vitral + anel de luz que se expande nos picos
const HALO_FRAGMENT = /* glsl */ `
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
`;

// Fragmentos de pedra: no início repousam no chão; ao despertar, flutuam e giram
const SHARD_VERTEX = /* glsl */ `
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
`;

const SHARD_FRAGMENT = /* glsl */ `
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
`;

export class BringMeToLifeWorld extends BaseWorld {
  build() {
    this.awake = 0.1; // 0 = adormecido, 1 = desperto
    this.expansion = 0; // expansão luminosa depois de um pico (1 -> 0)
    this.waveCooldown = 0;
    this.previousBass = 0;
    this.spinPhase = 0;
    this.particlePhase = 0;
    this.fogPhase = 0;
    this.sleepFog = hexToVec3('#050814');
    this.awakeFog = hexToVec3('#14306e');

    this.shared = {
      uAwake: { value: this.awake },
      uLevel: { value: 0 },
      uTime: { value: 0 },
      uWaves: { value: new THREE.Vector3(-999, -999, -999) },
      uWaveStr: { value: new THREE.Vector3() },
      uRim: { value: hexToVec3('#4f7bff') },
      uFogColor: { value: this.sleepFog.clone() },
    };
    this.waves = [0, 1, 2].map(() => ({ active: false, z: 0, strength: 0 }));

    this.sky = createSkyDome(this, SKY_FRAGMENT, {
      uDeep: { value: hexToVec3('#02030a') },
      uGlow: { value: hexToVec3('#1c3a8a') },
      uAwake: this.shared.uAwake,
    });

    this.#buildNave();
    this.#buildWindow();
    this.#buildShards();

    this.shafts = createLightShafts(this, {
      count: this.count(12, 5),
      color: hexToVec3('#9db8ff'),
      x: [-9, 9],
      y: [4, 8],
      z: [-60, -8],
      width: [2.5, 6],
      length: [26, 36],
      tilt: [-0.5, 0.5],
    });

    this.fog = [-5, -20, -38, -58].map((z, i) =>
      createFogLayer(this, {
        width: 44,
        height: 24,
        position: new THREE.Vector3(0, 2, z),
        light: hexToVec3('#7fa4ff'),
        shade: hexToVec3('#0a1230'),
        coverage: 0.5,
        alpha: 0.2,
        seed: i * 2.1,
      }),
    );

    this.particles = createParticleField(this, {
      count: this.count(1300, 60),
      box: [24, 30, 80],
      center: [0, 4, -30],
      flow: [0.05, 0.3, 0],
      colorA: hexToVec3('#9db8ff'),
      colorB: hexToVec3('#ffffff'),
      size: 1.0,
      alpha: 0.4,
    });
  }

  animate(delta, audio) {
    // O despertar acompanha a evolução da música (e um pouco o volume)
    const target = clamp01(0.1 + audio.progress * 1.6 + audio.level * 0.25);
    this.awake = follow(this.awake, target, 0.7, delta);
    const awake = this.awake;

    this.expansion = Math.max(0, this.expansion - delta / 1.6);
    if (this.peakHit) this.expansion = 1;

    const shared = this.shared;
    shared.uAwake.value = awake;
    shared.uTime.value = this.time;
    shared.uLevel.value = audio.level + this.expansion * 0.5; // a expansão ilumina o ambiente
    shared.uFogColor.value.lerpVectors(this.sleepFog, this.awakeFog, awake);

    this.#updateWaves(delta, audio);

    // agudos: vitral e feixes de luz; picos: anel de luz se expande
    this.glassUniforms.uGlass.value = (0.2 + awake * 0.9) * (1 + audio.treble * 0.7 + audio.peak * 0.8);
    this.haloUniforms.uIntensity.value = (0.15 + awake * 0.7) * (1 + audio.treble * 0.5);
    this.haloUniforms.uRing.value.set((1 - this.expansion) * 1.4, this.expansion * 0.8 * awake);

    this.shafts.update(delta, 0.03 + awake * (0.3 + audio.treble * 0.8 + audio.peak * 0.5));
    if (this.peakHit) this.shafts.trigger(1);

    // médias: fragmentos e partículas
    this.spinPhase += delta * (0.15 + audio.mid * 0.9);
    this.shardUniforms.uSpin.value = this.spinPhase;
    this.shardUniforms.uAwake.value = awake;
    this.shardUniforms.uTime.value = this.time;

    this.particlePhase += delta * (0.6 + audio.mid * 1.4);
    const particles = this.particles.uniforms;
    particles.uPhase.value = this.particlePhase;
    particles.uTreble.value = audio.treble;
    particles.uPeak.value = audio.peak;
    particles.uAlpha.value = 0.25 + awake * 0.9;

    this.fogPhase += delta * (0.2 + audio.mid * 0.4);
    for (const layer of this.fog) {
      layer.uniforms.uPhase.value = this.fogPhase;
      layer.uniforms.uAlpha.value = 0.18 + awake * 0.15;
    }
  }

  /** Graves (ou picos) disparam uma onda de energia que viaja do vitral até o espectador. */
  #updateWaves(delta, audio) {
    this.waveCooldown = Math.max(0, this.waveCooldown - delta);
    const bassHit = audio.bass > 0.62 && this.previousBass <= 0.62;
    this.previousBass = audio.bass;

    if ((bassHit || this.peakHit) && this.waveCooldown === 0) {
      const wave = this.waves.find((w) => !w.active);
      if (wave) {
        wave.active = true;
        wave.z = WINDOW_Z + 2;
        wave.strength = 0.6 + audio.bass * 0.5;
        this.waveCooldown = 0.45;
      }
    }

    this.waves.forEach((wave, i) => {
      if (wave.active) {
        wave.z += delta * 34;
        if (wave.z > 20) wave.active = false;
      }
      this.shared.uWaves.value.setComponent(i, wave.active ? wave.z : -999);
      this.shared.uWaveStr.value.setComponent(i, wave.active ? wave.strength : 0);
    });
  }

  #stoneMaterial() {
    return new THREE.ShaderMaterial({
      vertexShader: STONE_VERTEX,
      fragmentShader: STONE_FRAGMENT,
      uniforms: {
        uAwake: this.shared.uAwake,
        uLevel: this.shared.uLevel,
        uWaves: this.shared.uWaves,
        uWaveStr: this.shared.uWaveStr,
        uRim: this.shared.uRim,
        uFogColor: this.shared.uFogColor,
      },
    });
  }

  #buildNave() {
    const stone = this.#stoneMaterial();
    const matrix = new THREE.Matrix4();
    const bayZ = Array.from({ length: BAYS }, (_, i) => FIRST_Z - i * BAY_SPACING);

    // colunas e capitéis (dois por baia)
    const shaftGeometry = new THREE.CylinderGeometry(0.9, 1.1, 20, 12);
    shaftGeometry.translate(0, 4, 0);
    const capitalGeometry = new THREE.CylinderGeometry(1.5, 1.0, 1.2, 12);
    capitalGeometry.translate(0, COLUMN_TOP + 0.6, 0);
    const columns = new THREE.InstancedMesh(shaftGeometry, stone, BAYS * 2);
    const capitals = new THREE.InstancedMesh(capitalGeometry, stone, BAYS * 2);
    let index = 0;
    for (const z of bayZ) {
      for (const side of [-1, 1]) {
        matrix.makeTranslation(side * COLUMN_X, 0, z);
        columns.setMatrixAt(index, matrix);
        capitals.setMatrixAt(index, matrix);
        index++;
      }
    }

    // arcos ogivais: dois arcos de circunferência que se encontram no ápice
    const archRadius = 2 * COLUMN_X;
    const rightArch = new THREE.TorusGeometry(archRadius, 0.5, 8, 16, Math.PI / 3);
    rightArch.translate(-COLUMN_X, COLUMN_TOP, 0);
    const leftArch = new THREE.TorusGeometry(archRadius, 0.5, 8, 16, Math.PI / 3);
    leftArch.rotateZ((2 * Math.PI) / 3);
    leftArch.translate(COLUMN_X, COLUMN_TOP, 0);
    const rightArches = new THREE.InstancedMesh(rightArch, stone, BAYS);
    const leftArches = new THREE.InstancedMesh(leftArch, stone, BAYS);
    bayZ.forEach((z, i) => {
      matrix.makeTranslation(0, 0, z);
      rightArches.setMatrixAt(i, matrix);
      leftArches.setMatrixAt(i, matrix);
    });

    for (const mesh of [columns, capitals, rightArches, leftArches]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      this.add(mesh);
    }

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 300),
      new THREE.ShaderMaterial({
        vertexShader: WORLD_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
        uniforms: {
          uAwake: this.shared.uAwake,
          uLevel: this.shared.uLevel,
          uWaves: this.shared.uWaves,
          uWaveStr: this.shared.uWaveStr,
          uRim: this.shared.uRim,
          uFogColor: this.shared.uFogColor,
        },
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.frustumCulled = false;
    this.add(floor);
  }

  #buildWindow() {
    this.glassUniforms = {
      uGlass: { value: 0.3 },
      uDeepBlue: { value: hexToVec3('#0a1a6a') },
      uBlue: { value: hexToVec3('#2a56ff') },
      uWhite: { value: hexToVec3('#e6f0ff') },
      uSilver: { value: hexToVec3('#aab6d0') },
    };
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 40),
      new THREE.ShaderMaterial({
        vertexShader: PLANE_VERTEX,
        fragmentShader: WINDOW_FRAGMENT,
        uniforms: this.glassUniforms,
      }),
    );
    glass.position.set(0, 14, WINDOW_Z);

    this.haloUniforms = {
      uColor: { value: hexToVec3('#6f95ff') },
      uIntensity: { value: 0.2 },
      uRing: { value: new THREE.Vector2(0, 0) },
    };
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 90),
      new THREE.ShaderMaterial({
        vertexShader: PLANE_VERTEX,
        fragmentShader: HALO_FRAGMENT,
        uniforms: this.haloUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.set(0, 14, WINDOW_Z - 1);
    glass.frustumCulled = false;
    halo.frustumCulled = false;
    this.add(halo, glass);
  }

  #buildShards() {
    const count = this.count(26, 8);
    const rng = this.random;
    const geometry = new THREE.OctahedronGeometry(1, 0);
    const seeds = new Float32Array(count);

    this.shardUniforms = {
      uAwake: { value: this.awake },
      uSpin: { value: 0 },
      uTime: { value: 0 },
      uRim: this.shared.uRim,
      uFogColor: this.shared.uFogColor,
    };
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: SHARD_VERTEX,
        fragmentShader: SHARD_FRAGMENT,
        uniforms: this.shardUniforms,
      }),
      count,
    );

    const matrix = new THREE.Matrix4();
    const identity = new THREE.Quaternion();
    for (let i = 0; i < count; i++) {
      const width = 0.5 + rng() * 1.1;
      matrix.compose(
        new THREE.Vector3(-5 + rng() * 10, FLOOR_Y + 0.6, -60 + rng() * 52),
        identity,
        new THREE.Vector3(width, width * (1.2 + rng() * 1.4), width * 0.6),
      );
      mesh.setMatrixAt(i, matrix);
      seeds[i] = rng();
    }
    mesh.instanceMatrix.needsUpdate = true;
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    mesh.frustumCulled = false;
    this.add(mesh);
  }
}
