import * as THREE from 'three';
import { SILENT_AUDIO } from '../audio/audio-simulator.js';

/**
 * world-base.js
 * Responsabilidade: a base comum dos cinco universos.
 *  - cena, descarte completo de recursos (geometrias, materiais, texturas)
 *  - suavização dos dados de áudio (ataque rápido, queda lenta)
 *  - detecção de "batida" de pico (peakHit)
 *  - ajuste de detalhe pela qualidade do dispositivo
 *
 * Cada mundo estende BaseWorld e implementa build() (cria o cenário) e
 * animate(delta, audio) (reage ao áudio). O contrato com o SceneManager
 * (init, update, resize, dispose) já vem pronto aqui.
 */

// Funções de ruído compartilhadas pelos shaders dos mundos
export const GLSL_NOISE = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  vec2 hash22(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm2(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise2(p);
      p = p * 2.03 + vec2(17.0, 9.0);
      amplitude *= 0.5;
    }
    return value;
  }
`;

export const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** Aproxima `current` de `target` independentemente da taxa de quadros. */
export const follow = (current, target, rate, delta) =>
  current + (target - current) * (1 - Math.exp(-rate * delta));

/** Gerador pseudoaleatório com semente: o cenário é sempre igual a cada visita. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ATTACK_RATE = 14; // sobe rápido para acompanhar a batida...
const RELEASE_RATE = 3.2; // ...e desce devagar para não tremer

export class BaseWorld {
  constructor(config) {
    this.config = config;
    this.scene = new THREE.Scene();
    this.audio = { ...SILENT_AUDIO };
    this.time = 0;
    this.motion = 1;
    this.detail = 1;
    this.peakHit = false;
    this.pixelRatioUniforms = [];
    this.previousPeak = 0;

    let seed = 7;
    for (const char of config.id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
    this.random = createRandom(seed);
  }

  async init({ renderer, quality, reducedMotion }) {
    this.quality = quality;
    this.reducedMotion = reducedMotion;
    // Com movimento reduzido, a reação à música é mais contida (sem pulsos fortes)
    this.motion = reducedMotion ? 0.45 : 1;
    this.pixelRatio = renderer.getPixelRatio();
    // 0.28 (celular fraco) a 1 (desktop): escala quantidades de elementos
    this.detail = Math.min(1, quality.particleCount / 3200);
    this.build();
  }

  /** Implementado por cada mundo: cria o cenário. */
  build() {
    throw new Error('build() não implementado');
  }

  /** Implementado por cada mundo: reage ao áudio a cada quadro. */
  animate() {}

  update(frame) {
    this.time += frame.delta;
    this.#smoothAudio(frame.audio ?? SILENT_AUDIO, frame.delta);
    this.animate(frame.delta, this.audio, frame);
  }

  resize({ pixelRatio }) {
    this.pixelRatio = pixelRatio;
    for (const uniform of this.pixelRatioUniforms) uniform.value = pixelRatio;
  }

  /** Quantidade ajustada ao detalhe do dispositivo (nunca menor que `min`). */
  count(amount, min = 3) {
    return Math.max(min, Math.round(amount * this.detail));
  }

  add(...objects) {
    this.scene.add(...objects);
  }

  /** Registra um uniform de pixel ratio para ser atualizado em resize(). */
  usePixelRatio(uniform) {
    uniform.value = this.pixelRatio;
    this.pixelRatioUniforms.push(uniform);
    return uniform;
  }

  dispose() {
    const seen = new Set();
    const disposeMaterial = (material) => {
      if (!material || seen.has(material)) return;
      seen.add(material);
      for (const uniform of Object.values(material.uniforms ?? {})) {
        const value = uniform.value;
        if (value?.isTexture) value.dispose();
      }
      material.map?.dispose();
      material.dispose();
    };

    this.scene.traverse((object) => {
      if (object.geometry && !seen.has(object.geometry)) {
        seen.add(object.geometry);
        object.geometry.dispose();
      }
      if (object.isInstancedMesh) object.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(disposeMaterial);
    });

    this.scene.clear();
    this.pixelRatioUniforms.length = 0;
  }

  #smoothAudio(raw, delta) {
    const audio = this.audio;
    const motion = this.motion;
    for (const key of ['bass', 'mid', 'treble', 'level']) {
      const target = clamp01(raw[key] ?? 0) * motion;
      const rate = target > audio[key] ? ATTACK_RATE : RELEASE_RATE;
      audio[key] = follow(audio[key], target, rate, delta);
    }
    const peak = clamp01(raw.peak ?? 0) * motion;
    audio.peak = Math.max(peak, audio.peak * Math.exp(-3 * delta));
    audio.progress = clamp01(raw.progress ?? 0);

    // Verdadeiro somente no quadro em que um pico começa
    this.peakHit = peak > 0.6 && this.previousPeak <= 0.6;
    this.previousPeak = peak;
  }
}
