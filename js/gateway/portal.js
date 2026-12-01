import * as THREE from 'three';

/**
 * portal.js
 * Responsabilidade: UM portal do Gateway. Cada portal é uma "passagem
 * dimensional" composta por:
 *   - superfície em shader (túnel com padrão próprio de cada mundo)
 *   - anel sólido + anel tracejado giratório
 *   - halo de luz (glow aditivo)
 *   - partículas que orbitam o portal
 *   - malha invisível maior, usada só para detectar mouse/toque
 *
 * O Gateway apenas diz "destaque" (hoverTarget) e "apagar" (dimTarget);
 * a suavização de todos os valores acontece aqui, em update().
 */

// Todos os smoothstep abaixo usam edge0 < edge1 (comportamento definido pela spec GLSL).

const COMMON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const DISC_FRAGMENT = /* glsl */ `
  uniform float uPhase;
  uniform float uHover;
  uniform float uDim;
  uniform float uStyle;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uBright;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p = p * 2.03 + vec2(17.0, 9.0);
      amplitude *= 0.5;
    }
    return value;
  }

  // x = distância à célula mais próxima, y = à segunda mais próxima, z = id da célula
  vec3 voronoi(vec2 x, float ph) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    float d1 = 8.0;
    float d2 = 8.0;
    float id = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.5 * sin(ph * 0.5 + 6.2831853 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = hash21(n + g);
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    return vec3(sqrt(d1), sqrt(d2), id);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    vec2 dir = p / max(r, 0.001);
    float ang = atan(p.y, p.x);
    float depth = 1.0 / (r + 0.18); // ilusão de túnel: o centro fica "longe"
    float ph = uPhase;

    float v = 0.0;          // mistura entre cor profunda e cor média
    float hl = 0.0;         // realces
    vec3 hlColor = uBright;

    if (uStyle < 0.5) {
      // HEAVEN: nuvens atravessadas por raios dourados
      float clouds = fbm(dir * 1.3 + vec2(depth * 0.45 - ph * 0.3, ph * 0.05));
      float rays = pow(0.5 + 0.5 * sin(ang * 9.0 + ph * 0.25), 3.0);
      v = clouds;
      hl = rays * (1.0 - r) * 0.8 + smoothstep(0.62, 0.9, clouds) * 0.35;
    } else if (uStyle < 1.5) {
      // OCEANO: cáusticas de luz e feixes vindos da superfície
      float n = fbm(p * 2.6 + vec2(ph * 0.2, -ph * 0.15));
      float caustic = pow(1.0 - abs(n * 2.0 - 1.0), 6.0);
      float beam = pow(noise(vec2(p.x * 4.0, ph * 0.2)), 3.0) * (p.y * 0.5 + 0.5);
      v = fbm(dir * 1.2 + vec2(depth * 0.4 - ph * 0.2, 0.0)) * 0.8;
      hl = caustic * 0.8 + beam * 0.6;
    } else if (uStyle < 2.5) {
      // SE: folhagem orgânica com manchas de luz dourada
      vec2 b = dir * 1.5 + vec2(depth * 0.5 - ph * 0.2, 0.0);
      vec2 q = vec2(fbm(b), fbm(b + vec2(3.1, ph * 0.1)));
      float n = fbm(dir * 1.8 + q * 2.0 + vec2(depth * 0.3, 0.0));
      v = n;
      hl = smoothstep(0.6, 0.92, n) * 0.9;
    } else if (uStyle < 3.5) {
      // PARTY ANTHEM: luzes de cidade desfocadas e chuva
      vec2 g = p * 5.0 + vec2(0.0, ph * 0.15);
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float h = hash21(id);
      vec2 off = (hash22(id + 3.0) - 0.5) * 0.3;
      float bokeh = (1.0 - smoothstep(0.0, 0.1 + 0.3 * h, length(f + off))) * step(0.45, h);
      bokeh *= 0.6 + 0.4 * sin(ph + h * 20.0);
      float streak = pow(noise(vec2(p.x * 30.0, p.y * 1.5 + ph * 1.5)), 6.0);
      v = fbm(p * 1.5 + vec2(0.0, ph * 0.05)) * 0.5 + (1.0 - r) * 0.3;
      hl = bokeh + streak * 0.4;
      hlColor = mix(uMid, uBright, h);
    } else {
      // BRING ME TO LIFE: vitral fragmentado em simetria radial + pulso de energia
      float sector = 6.2831853 / 10.0;
      float a = mod(ang, sector);
      a = abs(a - sector * 0.5);
      vec2 k = vec2(cos(a), sin(a)) * r;
      vec3 vor = voronoi(k * 4.5 + vec2(0.0, depth * 0.1), ph);
      float edge = 1.0 - smoothstep(0.0, 0.09, vor.y - vor.x);
      float pulse = 1.0 - smoothstep(0.0, 0.04, abs(r - fract(ph * 0.12)));
      v = vor.z * 0.7;
      hl = edge + pulse * 0.6;
    }

    vec3 col = mix(uDeep, uMid, clamp(v, 0.0, 1.0));
    col += hlColor * hl * (0.55 + 0.6 * uHover);

    // luz ao fundo do túnel
    float core = pow(1.0 - r, 2.0);
    col += uBright * core * (0.3 + 0.5 * uHover);

    // a superfície "reage" ao destaque com ondas que saem do centro
    float ripple = sin(r * 22.0 - ph * 5.0) * (1.0 - smoothstep(0.2, 1.0, r)) * uHover * 0.12;
    col *= 1.0 + ripple;

    // escurece levemente perto da borda para dar profundidade
    col *= mix(0.55, 1.0, 1.0 - smoothstep(0.78, 1.0, r));

    // destaque e esmaecimento controlados pelo Gateway
    col *= (0.5 + 0.9 * uHover) * (1.0 - 0.72 * uDim);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export const HALO_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    float r = length(vUv * 2.0 - 1.0);
    float a = 1.0 - smoothstep(0.0, 1.0, r);
    a = a * a * a;
    gl_FragColor = vec4(uColor, a * uIntensity);
    #include <colorspace_fragment>
  }
`;

export const DASH_RING_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uPhase;
  varying vec3 vPos;

  void main() {
    float ang = atan(vPos.y, vPos.x);
    float seg = fract(ang / 6.2831853 * 8.0 + uPhase * 0.04);
    float dash = smoothstep(0.0, 0.08, seg) * (1.0 - smoothstep(0.5, 0.58, seg));
    gl_FragColor = vec4(uColor, dash * uIntensity);
    #include <colorspace_fragment>
  }
`;

export const ORBIT_VERTEX = /* glsl */ `
  uniform float uPhase;
  uniform float uHover;
  uniform float uDim;
  uniform float uPixelRatio;

  attribute float aSeed;
  attribute float aRadius;
  attribute float aSize;

  varying float vAlpha;

  void main() {
    float direction = aSeed > 0.5 ? 1.0 : -1.0;
    float angle = aSeed * 6.2831853 + uPhase * (0.25 + aSeed * 0.35) * direction;
    float radius = (1.12 + aRadius * 0.9) * (1.0 + uHover * 0.35); // abrem com o destaque
    float lift = sin(uPhase * 0.8 + aSeed * 20.0) * 0.35 * (1.0 + uHover);

    vec4 viewPosition = modelViewMatrix * vec4(cos(angle) * radius, sin(angle) * radius, lift, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = aSize * uPixelRatio * (70.0 / max(-viewPosition.z, 0.1)) * (1.0 + uHover * 0.6);

    float twinkle = 0.5 + 0.5 * sin(uPhase * 1.5 + aSeed * 50.0);
    vAlpha = (0.35 + 0.65 * twinkle) * (0.6 + 0.8 * uHover) * (1.0 - 0.75 * uDim);
  }
`;

export const ORBIT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = 1.0 - smoothstep(0.0, 0.5, d);
    gl_FragColor = vec4(uColor, soft * soft * vAlpha);
    #include <colorspace_fragment>
  }
`;

/** Aproxima `current` de `target` de forma independente da taxa de quadros. */
function ease(current, target, rate, delta) {
  return current + (target - current) * (1 - Math.exp(-rate * delta));
}

export class Portal {
  constructor(world, index, { quality, reducedMotion }) {
    this.world = world;
    this.index = index;
    this.reducedMotion = reducedMotion;

    this.hover = 0;
    this.hoverTarget = 0;
    this.dim = 0;
    this.dimTarget = 0;
    this.phase = index * 7.3; // cada portal começa em um ponto diferente da animação
    this.baseScale = 1;
    this.baseY = 0;

    const deep = new THREE.Color(world.palette.deep);
    const mid = new THREE.Color(world.palette.mid);
    const bright = new THREE.Color(world.palette.bright);
    this.ringColor = mid.clone().lerp(bright, 0.5);

    this.group = new THREE.Group();

    // Superfície do portal
    this.disc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64),
      new THREE.ShaderMaterial({
        vertexShader: COMMON_VERTEX,
        fragmentShader: DISC_FRAGMENT,
        uniforms: {
          uPhase: { value: 0 },
          uHover: { value: 0 },
          uDim: { value: 0 },
          uStyle: { value: world.style },
          uDeep: { value: deep },
          uMid: { value: mid },
          uBright: { value: bright },
        },
      }),
    );

    // Anel sólido
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.03, 0.04, 16, 128),
      new THREE.MeshBasicMaterial({ color: this.ringColor.clone(), toneMapped: false }),
    );

    // Anel tracejado giratório
    this.dashRing = new THREE.Mesh(
      new THREE.RingGeometry(1.16, 1.19, 128, 1),
      new THREE.ShaderMaterial({
        vertexShader: COMMON_VERTEX,
        fragmentShader: DASH_RING_FRAGMENT,
        uniforms: {
          uColor: { value: this.ringColor.clone() },
          uIntensity: { value: 0 },
          uPhase: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );

    // Halo de luz atrás do portal
    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 4.6),
      new THREE.ShaderMaterial({
        vertexShader: COMMON_VERTEX,
        fragmentShader: HALO_FRAGMENT,
        uniforms: {
          uColor: { value: mid.clone() },
          uIntensity: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.halo.position.z = -0.1;

    // Partículas orbitais
    this.orbit = this.#createOrbit(Math.max(30, Math.round(quality.particleCount / 22)), bright);

    // Área de detecção do mouse/toque (invisível, um pouco maior que o portal)
    this.hitMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.25, 24),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.hitMesh.userData.portalIndex = index;

    this.group.add(this.halo, this.disc, this.ring, this.dashRing, this.orbit, this.hitMesh);
  }

  setPixelRatio(pixelRatio) {
    this.orbit.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  update(delta, elapsed) {
    this.hover = ease(this.hover, this.hoverTarget, 6, delta);
    this.dim = ease(this.dim, this.dimTarget, 4, delta);

    const speed = this.reducedMotion ? 0.3 : 1;
    this.phase += delta * (1 + this.hover * 1.8) * speed;

    this.group.scale.setScalar(this.baseScale * (1 + 0.07 * this.hover));
    this.group.position.y =
      this.baseY + (this.reducedMotion ? 0 : Math.sin(elapsed * 0.6 + this.index * 1.3) * 0.12);

    const lightness = (1 - 0.7 * this.dim);

    const disc = this.disc.material.uniforms;
    disc.uPhase.value = this.phase;
    disc.uHover.value = this.hover;
    disc.uDim.value = this.dim;

    this.ring.material.color
      .copy(this.ringColor)
      .multiplyScalar((0.35 + 0.9 * this.hover) * lightness);

    const dash = this.dashRing.material.uniforms;
    dash.uPhase.value = this.phase;
    dash.uIntensity.value = (0.25 + 0.9 * this.hover) * lightness;

    this.halo.material.uniforms.uIntensity.value = (0.22 + 0.6 * this.hover) * lightness;

    const orbit = this.orbit.material.uniforms;
    orbit.uPhase.value = this.phase;
    orbit.uHover.value = this.hover;
    orbit.uDim.value = this.dim;
  }

  dispose() {
    this.group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) object.material.dispose();
    });
  }

  #createOrbit(count, color) {
    const seeds = new Float32Array(count);
    const radii = new Float32Array(count);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i] = Math.random();
      radii[i] = Math.random();
      sizes[i] = 1 + Math.random() * 1.6;
    }

    const geometry = new THREE.BufferGeometry();
    // O shader calcula a posição final; este atributo existe só para o Three.js saber a contagem
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: ORBIT_VERTEX,
        fragmentShader: ORBIT_FRAGMENT,
        uniforms: {
          uPhase: { value: 0 },
          uHover: { value: 0 },
          uDim: { value: 0 },
          uPixelRatio: { value: 1 },
          uColor: { value: color.clone() },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    points.frustumCulled = false;
    return points;
  }
}
