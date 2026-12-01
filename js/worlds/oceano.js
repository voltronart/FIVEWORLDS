import * as THREE from 'three';
import { BaseWorld, GLSL_NOISE } from './world-base.js';
import { createSkyDome, createParticleField, createLightShafts } from './world-kit.js';
import { hexToVec3 } from '../gateway/space-particles.js';

/**
 * WORLD 02 — OCEANO (Djavan)
 * Mergulho em um oceano profundo: superfície ondulante acima, feixes de luz,
 * águas-vivas, plâncton e o fundo com cáusticas.
 *
 * Reatividade:
 *   graves  -> ondas da superfície e pulsar das águas-vivas
 *   médias  -> deriva do plâncton e das águas-vivas
 *   agudos  -> reflexos luminosos (cáusticas e feixes)
 *   picos   -> uma onda de luz varre os feixes
 */

const SKY_FRAGMENT = /* glsl */ `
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
`;

const WORLD_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// Superfície vista de baixo: faixas de luz ondulando
const SURFACE_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

// Fundo do mar com cáusticas
const FLOOR_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

const BELL_VERTEX = /* glsl */ `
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
`;

const BELL_FRAGMENT = /* glsl */ `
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
`;

const TENTACLE_VERTEX = /* glsl */ `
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
`;

const TENTACLE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uGlow;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(uColor, vAlpha * uGlow);
  }
`;

const SURFACE_Y = 14;
const FLOOR_Y = -14;

export class OceanoWorld extends BaseWorld {
  build() {
    const deep = hexToVec3('#021a2b');
    const horizon = hexToVec3('#0a7f95');
    const bright = hexToVec3('#b8f4ff');

    this.sky = createSkyDome(this, SKY_FRAGMENT, {
      uDeep: { value: deep },
      uMid: { value: hexToVec3('#07607a') },
      uHorizon: { value: horizon },
      uLight: { value: 1 },
    });

    // Superfície (teto de luz) e fundo do mar
    this.surfaceUniforms = {
      uPhase: { value: 0 },
      uAmp: { value: 0.5 },
      uTreble: { value: 0 },
      uDeep: { value: hexToVec3('#05566b') },
      uBright: { value: bright },
      uHorizon: { value: horizon },
    };
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.ShaderMaterial({
        vertexShader: WORLD_VERTEX,
        fragmentShader: SURFACE_FRAGMENT,
        uniforms: this.surfaceUniforms,
        side: THREE.DoubleSide,
      }),
    );
    surface.rotation.x = Math.PI / 2;
    surface.position.y = SURFACE_Y;
    surface.frustumCulled = false;

    this.floorUniforms = {
      uPhase: this.surfaceUniforms.uPhase,
      uTreble: this.surfaceUniforms.uTreble,
      uDeep: { value: hexToVec3('#031f33') },
      uBright: { value: bright },
      uHorizon: { value: horizon },
    };
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.ShaderMaterial({
        vertexShader: WORLD_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
        uniforms: this.floorUniforms,
        side: THREE.DoubleSide,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.frustumCulled = false;
    this.add(surface, floor);

    // Feixes de luz que descem da superfície
    this.shafts = createLightShafts(this, {
      count: this.count(18, 6),
      color: bright,
      x: [-45, 45],
      y: [3, 5],
      z: [-70, -6],
      width: [3, 9],
      length: [30, 42],
      tilt: [-0.22, 0.22],
    });

    this.#buildJellyfish();

    this.plankton = createParticleField(this, {
      count: this.count(1600, 80),
      box: [70, 40, 80],
      center: [0, 0, -20],
      flow: [0.05, 0.25, 0],
      colorA: hexToVec3('#7fe8ff'),
      colorB: hexToVec3('#e8fcff'),
      size: 1.0,
      sway: 0.5,
    });
    this.planktonPhase = 0;
  }

  animate(delta, audio) {
    // graves: ondas da superfície; picos: onda de luz nos feixes
    this.surfaceUniforms.uPhase.value += delta * (0.5 + audio.bass * 1.5);
    this.surfaceUniforms.uAmp.value = 0.45 + audio.bass * 1.1;
    this.surfaceUniforms.uTreble.value = audio.treble + audio.peak * 0.5;
    this.sky.material.uniforms.uLight.value = 0.85 + audio.level * 0.3 + audio.peak * 0.15;

    // agudos: reflexos luminosos nos feixes
    this.shafts.update(delta, 0.45 + audio.treble * 1.0 + audio.level * 0.3);
    if (this.peakHit) this.shafts.trigger(1);

    // médias: plâncton e águas-vivas à deriva
    this.planktonPhase += delta * (0.7 + audio.mid * 1.4);
    const plankton = this.plankton.uniforms;
    plankton.uPhase.value = this.planktonPhase;
    plankton.uTreble.value = audio.treble;
    plankton.uPeak.value = audio.peak;

    this.#animateJellyfish(delta, audio);
  }

  #buildJellyfish() {
    const bellGeometry = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    this.bellMaterial = new THREE.ShaderMaterial({
      vertexShader: BELL_VERTEX,
      fragmentShader: BELL_FRAGMENT,
      uniforms: {
        uGlow: { value: 0.7 },
        uColorA: { value: hexToVec3('#2ec4d6') },
        uColorB: { value: hexToVec3('#e8fcff') },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // tentáculos: segmentos de linha balançando no shader
    const tentacles = 12;
    const segments = 8;
    const positions = [];
    const along = [];
    const phases = [];
    for (let k = 0; k < tentacles; k++) {
      const angle = (k / tentacles) * Math.PI * 2;
      for (let s = 0; s < segments; s++) {
        for (const t of [s / segments, (s + 1) / segments]) {
          const radius = 0.85 * (1 - t * 0.5);
          positions.push(Math.cos(angle) * radius, -t * 2.6, Math.sin(angle) * radius);
          along.push(t);
          phases.push(angle);
        }
      }
    }
    const tentacleGeometry = new THREE.BufferGeometry();
    tentacleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    tentacleGeometry.setAttribute('aT', new THREE.Float32BufferAttribute(along, 1));
    tentacleGeometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    this.tentacleMaterial = new THREE.ShaderMaterial({
      vertexShader: TENTACLE_VERTEX,
      fragmentShader: TENTACLE_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSway: { value: 1 },
        uGlow: { value: 0.7 },
        uColor: { value: hexToVec3('#9bf0ff') },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.jellies = [];
    const rng = this.random;
    const count = this.count(8, 3);
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const bell = new THREE.Mesh(bellGeometry, this.bellMaterial);
      const tentacle = new THREE.LineSegments(tentacleGeometry, this.tentacleMaterial);
      bell.frustumCulled = false;
      tentacle.frustumCulled = false;
      group.add(bell, tentacle);
      const size = 1.2 + rng() * 1.8;
      group.scale.setScalar(size);
      group.position.set(-16 + rng() * 32, -12 + rng() * 24, -38 + rng() * 36);
      this.add(group);
      this.jellies.push({ group, bell, size, rise: 0.3 + rng() * 0.4, phase: rng() * 10, driftX: (rng() - 0.5) * 0.6 });
    }
  }

  #animateJellyfish(delta, audio) {
    const glow = 0.6 + audio.treble * 0.6;
    this.bellMaterial.uniforms.uGlow.value = glow;
    this.tentacleMaterial.uniforms.uGlow.value = glow;
    this.tentacleMaterial.uniforms.uTime.value = this.time;
    this.tentacleMaterial.uniforms.uSway.value = 0.8 + audio.mid * 1.2;

    for (const jelly of this.jellies) {
      const g = jelly.group;
      g.position.y += delta * jelly.rise * (0.7 + audio.mid);
      g.position.x += Math.sin(this.time * 0.3 + jelly.phase) * delta * 0.5 + jelly.driftX * delta * 0.3;
      if (g.position.y > 13) g.position.y = -13;
      // graves fazem o sino pulsar; há também um pulsar próprio, lento
      jelly.bell.scale.y = 0.8 + 0.2 * Math.sin(this.time * 1.4 + jelly.phase) + audio.bass * 0.35;
      jelly.bell.scale.x = jelly.bell.scale.z = 1 - audio.bass * 0.08;
    }
  }
}
