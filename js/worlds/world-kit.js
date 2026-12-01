import * as THREE from 'three';
import { GLSL_NOISE } from './world-base.js';

/**
 * world-kit.js
 * Responsabilidade: peças visuais reutilizáveis pelos universos. Todas rodam
 * na GPU (shaders) e são descartadas pela BaseWorld.dispose().
 * Cores nos shaders são vec3 em sRGB (use hexToVec3 de space-particles.js).
 */

// --- Domo de céu ---------------------------------------------------------

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Esfera que envolve a cena. `fragment` deve declarar `varying vec3 vDir;`. */
export function createSkyDome(world, fragment, uniforms) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(120, 32, 16),
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: fragment,
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  world.add(dome);
  return dome;
}

// --- Campo de partículas -------------------------------------------------

const FIELD_VERTEX = /* glsl */ `
  uniform float uPhase;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uTreble;
  uniform float uPeak;
  uniform float uSway;
  uniform float uAlpha;
  uniform vec3 uBox;
  uniform vec3 uCenter;
  uniform vec3 uFlow;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec2 uDepthFade;

  attribute float aSeed;
  attribute float aScale;
  attribute float aSpeed;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    // posição em [0,1) que circula pela caixa: ao sair de um lado, entra pelo outro
    vec3 p01 = fract(position + uFlow / uBox * aSpeed * uPhase);
    vec3 world = (p01 - 0.5) * uBox + uCenter;
    world.x += sin(uPhase * 0.6 + aSeed * 31.0) * uSway;
    world.y += cos(uPhase * 0.5 + aSeed * 17.0) * uSway * 0.7;
    world.z += sin(uPhase * 0.4 + aSeed * 11.0) * uSway;

    vec4 viewPosition = modelViewMatrix * vec4(world, 1.0);
    float depth = -viewPosition.z;
    gl_Position = projectionMatrix * viewPosition;

    gl_PointSize = clamp(
      aScale * uSize * uPixelRatio * (1.0 + uPeak * 1.2) * (40.0 / max(depth, 0.1)),
      1.0 * uPixelRatio,
      28.0 * uPixelRatio
    );

    vec3 edge = min(p01, 1.0 - p01);
    float edgeFade = smoothstep(0.0, 0.12, min(edge.x, min(edge.y, edge.z)));
    float twinkle = 0.5 + 0.5 * sin(uPhase * (1.2 + uTreble * 4.0) + aSeed * 60.0);
    float depthFade = (1.0 - smoothstep(uDepthFade.x, uDepthFade.y, depth)) * smoothstep(0.5, 3.0, depth);

    vAlpha = uAlpha * (0.3 + 0.7 * twinkle) * (1.0 + uTreble * 0.8 + uPeak * 1.4) * edgeFade * depthFade;
    vColor = mix(uColorA, uColorB, aSeed);
  }
`;

const FIELD_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = 1.0 - smoothstep(0.0, 0.5, d);
    gl_FragColor = vec4(vColor, soft * soft * vAlpha);
  }
`;

/**
 * Partículas em uma caixa, derivando continuamente (poeira, bolhas, pólen, brasas).
 * Anime `uniforms.uPhase` (tempo acumulado), `uTreble`, `uPeak` e `uAlpha`.
 */
export function createParticleField(
  world,
  { count, box, center, flow, colorA, colorB, size = 1, sway = 0.5, alpha = 1, depthFade = [35, 100] },
) {
  const rng = world.random;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const scales = new Float32Array(count);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = rng();
    positions[i * 3 + 1] = rng();
    positions[i * 3 + 2] = rng();
    seeds[i] = rng();
    scales[i] = 0.5 + Math.pow(rng(), 3) * 1.8;
    speeds[i] = 0.5 + rng();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

  const uniforms = {
    uPhase: { value: 0 },
    uPixelRatio: world.usePixelRatio({ value: 1 }),
    uSize: { value: size },
    uTreble: { value: 0 },
    uPeak: { value: 0 },
    uSway: { value: sway },
    uAlpha: { value: alpha },
    uBox: { value: new THREE.Vector3(...box) },
    uCenter: { value: new THREE.Vector3(...center) },
    uFlow: { value: new THREE.Vector3(...flow) },
    uColorA: { value: colorA.clone() },
    uColorB: { value: colorB.clone() },
    uDepthFade: { value: new THREE.Vector2(...depthFade) },
  };

  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      vertexShader: FIELD_VERTEX,
      fragmentShader: FIELD_FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  points.frustumCulled = false;
  world.add(points);
  return { points, uniforms };
}

// --- Camada de névoa / nuvem ---------------------------------------------

const PLANE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FOG_FRAGMENT = /* glsl */ `
  ${GLSL_NOISE}
  uniform float uPhase;
  uniform float uCoverage;
  uniform float uAlpha;
  uniform float uSeed;
  uniform float uSoft;
  uniform vec2 uScale;
  uniform vec3 uLight;
  uniform vec3 uShade;
  varying vec2 vUv;

  void main() {
    vec2 p = vec2(vUv.x * uScale.x + uSeed * 13.0 + uPhase * 0.12, vUv.y * uScale.y + uSeed * 7.0);
    float warp = fbm2(p * 0.6 + vec2(uPhase * 0.05, 0.0));
    float n = fbm2(p + vec2(warp * 1.3, warp * 0.7));
    float density = smoothstep(uCoverage, uCoverage + uSoft, n);
    float vFade = smoothstep(0.0, 0.4, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float hFade = smoothstep(0.0, 0.1, vUv.x) * (1.0 - smoothstep(0.9, 1.0, vUv.x));
    float lit = smoothstep(0.3, 0.9, n + (vUv.y - 0.5) * 0.6);
    gl_FragColor = vec4(mix(uShade, uLight, lit), density * vFade * hFade * uAlpha);
  }
`;

/**
 * Plano de nuvem/névoa com bordas suaves, voltado para a câmera.
 * Anime `uniforms.uPhase`, `uCoverage` (menor = mais denso) e `uAlpha`.
 */
export function createFogLayer(
  world,
  { width, height, position, light, shade, coverage = 0.45, alpha = 0.5, seed = 0, scale = [6, 2.2], soft = 0.28 },
) {
  const uniforms = {
    uPhase: { value: 0 },
    uCoverage: { value: coverage },
    uAlpha: { value: alpha },
    uSeed: { value: seed },
    uSoft: { value: soft },
    uScale: { value: new THREE.Vector2(...scale) },
    uLight: { value: light.clone() },
    uShade: { value: shade.clone() },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      vertexShader: PLANE_VERTEX,
      fragmentShader: FOG_FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.scale.set(width, height, 1);
  mesh.position.copy(position);
  mesh.frustumCulled = false;
  world.add(mesh);
  return { mesh, uniforms, width, height };
}

// --- Feixes de luz -------------------------------------------------------

const SHAFT_VERTEX = /* glsl */ `
  attribute vec4 aParams; // x largura, y comprimento, z inclinação, w posição relativa (0..1)
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float s = sin(aParams.z);
    float c = cos(aParams.z);
    vec2 local = position.xy * aParams.xy;
    vec2 rotated = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
    vec4 mv = center + vec4(rotated, 0.0, 0.0);
    gl_Position = projectionMatrix * mv;
    vUv = uv;
    vSeed = aParams.w;
    vDepth = -center.z;
  }
`;

const SHAFT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  uniform vec2 uPulse;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;
  void main() {
    float across = (vUv.x - 0.5) * 2.0;
    float profile = exp(-across * across * 3.5);
    float along = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float flicker = 0.65 + 0.35 * sin(uTime * (0.5 + vSeed * 0.9) + vSeed * 60.0);
    float d = (vSeed - uPulse.x) * 5.0;
    float pulse = exp(-d * d) * uPulse.y;
    float depthFade = 1.0 - smoothstep(40.0, 110.0, vDepth);
    float a = profile * along * (flicker + pulse * 1.6) * uIntensity * depthFade;
    gl_FragColor = vec4(uColor, a);
  }
`;

/**
 * Feixes de luz verticais/inclinados (aditivos), sempre voltados para a câmera.
 * update(delta, intensity) anima; trigger() dispara uma onda de brilho que
 * varre os feixes da esquerda para a direita (picos de intensidade).
 */
export function createLightShafts(world, { count, color, x, y, z, width, length, tilt }) {
  const rng = world.random;
  const range = ([min, max]) => min + (max - min) * rng();

  const geometry = new THREE.PlaneGeometry(1, 1);
  const params = new Float32Array(count * 4);
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      vertexShader: SHAFT_VERTEX,
      fragmentShader: SHAFT_FRAGMENT,
      uniforms: {
        uColor: { value: color.clone() },
        uIntensity: { value: 0.5 },
        uTime: { value: 0 },
        uPulse: { value: new THREE.Vector2(-5, 0) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    count,
  );

  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const px = range(x);
    matrix.makeTranslation(px, range(y), range(z));
    mesh.setMatrixAt(i, matrix);
    params[i * 4] = range(width);
    params[i * 4 + 1] = range(length);
    params[i * 4 + 2] = range(tilt);
    params[i * 4 + 3] = (px - x[0]) / (x[1] - x[0]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  geometry.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
  mesh.frustumCulled = false;
  world.add(mesh);

  const uniforms = mesh.material.uniforms;
  const wave = { active: false, position: 0, strength: 1 };

  return {
    mesh,
    uniforms,
    update(delta, intensity) {
      uniforms.uTime.value = world.time;
      uniforms.uIntensity.value = intensity;
      if (wave.active) {
        wave.position += delta * 0.8;
        uniforms.uPulse.value.set(wave.position, wave.strength);
        if (wave.position > 1.4) {
          wave.active = false;
          uniforms.uPulse.value.set(-5, 0);
        }
      }
    },
    trigger(strength = 1) {
      wave.active = true;
      wave.position = -0.3;
      wave.strength = strength;
    },
  };
}

// --- Billboards (flores, halos de luz) -----------------------------------

const BILLBOARD_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSeed;
  uniform float uTime;
  uniform float uPulse;
  uniform float uBob;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float scale = length(instanceMatrix[0].xyz);
    center.y += sin(uTime * 0.6 + aSeed * 10.0) * uBob;
    vec4 c = modelViewMatrix * vec4(center, 1.0);
    c.xy += position.xy * scale * (1.0 + uPulse);
    gl_Position = projectionMatrix * c;
    vUv = uv;
    vColor = aColor;
    vSeed = aSeed;
    vDepth = -c.z;
  }
`;

/**
 * Quadrados que sempre encaram a câmera. `fragment` deve declarar os varyings
 * vUv, vColor, vSeed e vDepth. `items`: [{ position, scale, color: Vector3, seed }].
 * Anime `uniforms.uTime`, `uPulse` (escala extra) e `uBob` (flutuação).
 */
export function createBillboards(world, { items, fragment, uniforms = {}, additive = false }) {
  const count = items.length;
  const geometry = new THREE.PlaneGeometry(1, 1);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count);

  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      vertexShader: BILLBOARD_VERTEX,
      fragmentShader: fragment,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uBob: { value: 0 },
        ...uniforms,
      },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }),
    count,
  );

  const matrix = new THREE.Matrix4();
  const identity = new THREE.Quaternion();
  items.forEach((item, i) => {
    matrix.compose(item.position, identity, new THREE.Vector3(item.scale, item.scale, item.scale));
    mesh.setMatrixAt(i, matrix);
    colors.set([item.color.x, item.color.y, item.color.z], i * 3);
    seeds[i] = item.seed;
  });
  mesh.instanceMatrix.needsUpdate = true;
  geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  mesh.frustumCulled = false;
  world.add(mesh);
  return { mesh, uniforms: mesh.material.uniforms };
}
