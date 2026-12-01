import * as THREE from 'three';

/**
 * space-particles.js
 * Responsabilidade: poeira estelar do ambiente do Gateway (Etapa 01),
 * isolada do gateway.js. Todo o movimento acontece na GPU.
 */

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uBoost;
  uniform vec3 uCool;
  uniform vec3 uWarm;

  attribute float aSeed;
  attribute float aScale;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec3 p = position;
    float t = uTime * 0.15;

    p.x += sin(t + aSeed * 6.2831) * 0.9;
    p.y += cos(t * 1.3 + aSeed * 12.566) * 0.7 + sin(uTime * 0.05 + position.x * 0.1) * 0.3;
    p.z += sin(t * 0.8 + aSeed * 9.0) * 0.8;

    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    float depth = -viewPosition.z;
    gl_Position = projectionMatrix * viewPosition;

    gl_PointSize = clamp(aScale * (1.0 + uBoost * 1.5) * uPixelRatio * (uSize / max(depth, 0.1)), 1.2 * uPixelRatio, 26.0 * uPixelRatio);

    float twinkle = 0.5 + 0.5 * sin(uTime * (0.4 + aSeed * 1.2) + aSeed * 40.0);
    float farFade = 1.0 - smoothstep(25.0, 70.0, depth);
    float nearFade = smoothstep(1.0, 4.0, depth);
    vAlpha = (0.3 + 0.7 * twinkle) * farFade * nearFade * (1.0 + uBoost * 1.2);

    float warm = smoothstep(0.86, 1.0, fract(aSeed * 7.13));
    vColor = mix(uCool, uWarm, warm);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float distanceToCenter = length(gl_PointCoord - 0.5);
    float softCircle = 1.0 - smoothstep(0.0, 0.5, distanceToCenter);
    gl_FragColor = vec4(vColor, softCircle * softCircle * vAlpha);
  }
`;

const VOLUME = { x: 48, y: 28, zNear: 10, zFar: -70 };

/** Converte '#rrggbb' em vec3 (sRGB, 0..1), o espaço em que estes shaders pintam. */
export function hexToVec3(hex) {
  const value = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

const DEFAULT_COLORS = {
  cool: new THREE.Vector3(0.62, 0.72, 1.0),
  warm: new THREE.Vector3(1.0, 0.76, 0.48),
};

export class SpaceParticles {
  /**
   * @param {number} count
   * @param {{cool?: THREE.Vector3, warm?: THREE.Vector3}} [colors] cores das partículas
   */
  constructor(count, colors = DEFAULT_COLORS) {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const scales = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * VOLUME.x;
      positions[i * 3 + 1] = (Math.random() * 2 - 1) * VOLUME.y;
      positions[i * 3 + 2] = VOLUME.zFar + Math.random() * (VOLUME.zNear - VOLUME.zFar);
      seeds[i] = Math.random();
      scales[i] = 0.5 + Math.pow(Math.random(), 3) * 1.8;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uSize: { value: 40 },
        uBoost: { value: 0 },
        uCool: { value: colors.cool.clone() },
        uWarm: { value: colors.warm.clone() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
  }

  update(elapsed) {
    this.points.material.uniforms.uTime.value = elapsed;
  }

  /** 0 = normal, 1 = surto de energia (maiores e mais brilhantes). */
  setBoost(value) {
    this.points.material.uniforms.uBoost.value = value;
  }

  setPixelRatio(pixelRatio) {
    this.points.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
