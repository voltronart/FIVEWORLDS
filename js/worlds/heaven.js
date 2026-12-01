import * as THREE from 'three';
import { BaseWorld, GLSL_NOISE } from './world-base.js';
import { createSkyDome, createFogLayer, createParticleField } from './world-kit.js';
import { hexToVec3 } from '../gateway/space-particles.js';

/**
 * WORLD 01 — HEAVEN (Bryan Adams)
 * Um céu dourado e infinito, com mar de nuvens, raios solares e partículas.
 *
 * Reatividade:
 *   graves  -> as nuvens se expandem e se adensam
 *   médias  -> o vento das nuvens e das partículas varia suavemente
 *   agudos  -> os raios solares se intensificam
 *   picos   -> as partículas douradas se espalham
 */

const SKY_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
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
`;

const CAMERA_Z = 14;
const HALF_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(27.5));

export class HeavenWorld extends BaseWorld {
  build() {
    this.sky = createSkyDome(this, SKY_FRAGMENT, {
      uTime: { value: 0 },
      uRays: { value: 0.6 },
      uSun: { value: 0.6 },
      uZenith: { value: hexToVec3('#c9b08a') },
      uMid: { value: hexToVec3('#e0b66b') },
      uHorizon: { value: hexToVec3('#e8a33d') },
      uBelow: { value: hexToVec3('#6a4414') },
      uSunColor: { value: hexToVec3('#fff1c9') },
    });

    this.#buildClouds();

    this.motes = createParticleField(this, {
      count: this.count(1400, 60),
      box: [60, 30, 70],
      center: [0, 2, -20],
      flow: [0.15, 0.35, 0],
      colorA: hexToVec3('#ffd98a'),
      colorB: hexToVec3('#fff6dc'),
      size: 1.2,
      sway: 0.6,
    });

    this.cloudPhase = 0;
    this.motePhase = 0;
  }

  animate(delta, audio) {
    // médias: o vento varia; graves: as nuvens se expandem e se adensam
    this.cloudPhase += delta * (0.35 + audio.mid * 1.1);
    for (const layer of this.layers) {
      layer.uniforms.uPhase.value = this.cloudPhase * layer.speed;
      layer.uniforms.uCoverage.value = layer.baseCoverage - audio.bass * 0.09;
      layer.mesh.scale.y = layer.height * (1 + audio.bass * 0.12);
    }

    // agudos: raios solares; picos: brilho do sol
    const sky = this.sky.material.uniforms;
    sky.uTime.value = this.time;
    sky.uRays.value = 0.5 + audio.treble * 1.1 + audio.peak * 0.7;
    sky.uSun.value = 0.55 + audio.level * 0.5 + audio.peak * 0.6;

    // picos: as partículas douradas se espalham (aceleram e crescem)
    this.motePhase += delta * (0.8 + audio.mid * 1.5 + audio.peak * 3);
    const motes = this.motes.uniforms;
    motes.uPhase.value = this.motePhase;
    motes.uTreble.value = audio.treble;
    motes.uPeak.value = audio.peak;
  }

  #buildClouds() {
    this.layers = [];
    const light = hexToVec3('#fff4dc');
    const shade = hexToVec3('#c98f3f');
    const lerp = THREE.MathUtils.lerp;

    const addLayer = ({ distance, v, height, alpha, coverage, speed, seed, lightColor = light }) => {
      const half = distance * HALF_FOV_TAN;
      const layer = createFogLayer(this, {
        width: distance * 3.4,
        height: height * 2 * half,
        position: new THREE.Vector3(0, v * half, CAMERA_Z - distance),
        light: lightColor,
        shade,
        coverage,
        alpha,
        seed,
      });
      this.layers.push({ ...layer, baseCoverage: coverage, speed });
    };

    // mar de nuvens abaixo do horizonte: do fundo (nebuloso) à frente (nítido)
    const below = this.count(5, 3);
    for (let i = 0; i < below; i++) {
      const t = below > 1 ? i / (below - 1) : 0;
      addLayer({
        distance: lerp(72, 20, t),
        v: lerp(-0.12, -0.6, t),
        height: lerp(0.5, 0.85, t),
        alpha: lerp(0.55, 0.8, t),
        coverage: 0.44,
        speed: lerp(0.5, 1.0, t),
        seed: i * 1.7,
      });
    }

    // fiapos no alto e uma névoa de primeiro plano, para dar profundidade
    addLayer({ distance: 85, v: 0.5, height: 0.45, alpha: 0.35, coverage: 0.5, speed: 0.4, seed: 11, lightColor: hexToVec3('#ffe9b8') });
    addLayer({ distance: 70, v: 0.62, height: 0.45, alpha: 0.3, coverage: 0.52, speed: 0.5, seed: 17, lightColor: hexToVec3('#ffe9b8') });
    addLayer({ distance: 9, v: -0.95, height: 0.5, alpha: 0.3, coverage: 0.46, speed: 1.6, seed: 23 });
  }
}
